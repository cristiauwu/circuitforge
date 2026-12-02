/**
 * @circuitforge/web — Store de simulación eléctrica + co-simulación de firmware MCU en Web Worker.
 */

import type { Project } from '@circuitforge/netlist'
import type { DCResult, SolverResult } from '@circuitforge/solver'
import { create } from 'zustand'
import { compileArduinoSketch, type CompileDiagnostic } from './runtime/arduinoRuntime'
import { buzzerAudio } from './runtime/buzzerAudio'
import type { FirmwarePinSnapshot } from './runtime/firmwareSimulation'
import { simulationClient } from './simulationClient'

export interface TelemetryMetrics {
  readonly mainVoltage: number
  readonly totalCurrentA: number
  readonly totalPowerW: number
}

const byStr = (a: string, b: string) => (a < b ? -1 : a > b ? 1 : 0)

export function computeElectricalFingerprint(project: Project): string {
  const components = [...project.components]
    .sort((a, b) => byStr(a.id, b.id))
    .map((c) => ({
      id: c.id,
      typeId: c.typeId,
      params: Object.entries(c.params).sort(([ka], [kb]) => byStr(ka, kb)),
      pins: [...c.pins]
        .sort((a, b) => byStr(a.pinId, b.pinId))
        .map((p) => [p.pinId, p.type, p.netId]),
    }))
  const wires = [...(project.wires ?? [])]
    .sort((a, b) => byStr(a.id, b.id))
    .map((w) => [w.id, w.from.componentId, w.from.pinId, w.to.componentId, w.to.pinId])
  const nets = [...project.nets]
    .sort((a, b) => byStr(a.id, b.id))
    .map((n) => ({
      id: n.id,
      pins: [...n.pins]
        .sort((a, b) => byStr(a.componentId, b.componentId) || byStr(a.pinId, b.pinId))
        .map((p) => `${p.componentId}.${p.pinId}`),
    }))
  const mounts = [...(project.mounts ?? [])]
    .sort((a, b) => byStr(a.componentId, b.componentId))
    .map((m) => ({
      componentId: m.componentId,
      boardId: m.boardId,
      anchorContactId: m.anchorContactId,
      rotation: m.rotation,
      contacts: [...m.contacts]
        .sort((a, b) => byStr(a.pinId, b.pinId))
        .map((c) => `${c.pinId}->${c.contactId}`),
    }))
  return JSON.stringify({ components, wires, nets, mounts })
}

function sumSourceCurrent(result: SolverResult, sourceSet: Set<string> | null): number {
  const entries = sourceSet?.size
    ? [...sourceSet].map((id) => result.currents[id] ?? 0)
    : Object.values(result.currents)
  let total = 0
  for (const current of entries) {
    if (current < 0) total += Math.abs(current)
  }
  return total
}

function sumLoadPower(result: SolverResult, sourceSet: Set<string> | null): number {
  let total = 0
  for (const [id, p] of Object.entries(result.power)) {
    if (!sourceSet?.has(id) && p > 0) total += p
  }
  return total
}

export function computeTelemetryMetrics(result: SolverResult | null): TelemetryMetrics {
  if (!result?.ok) {
    return { mainVoltage: 0, totalCurrentA: 0, totalPowerW: 0 }
  }
  const maxVoltage = Math.max(0, ...Object.values(result.voltages))
  const sourceSet = result.sourceIds ? new Set(result.sourceIds) : null
  return {
    mainVoltage: maxVoltage,
    totalCurrentA: sumSourceCurrent(result, sourceSet),
    totalPowerW: sumLoadPower(result, sourceSet),
  }
}

export interface SimulationState {
  isRunning: boolean
  isSolving: boolean
  hasFirmware: boolean
  result: SolverResult | null
  metrics: TelemetryMetrics
  error: string | null
  compileErrors: readonly CompileDiagnostic[]
  serialLines: readonly string[]
  gpioStates: Readonly<Record<string, FirmwarePinSnapshot>>
  buzzerActive: boolean
  buzzerHz: number
  durationMs: number

  verifyCode: (code: string) => { ok: boolean; errors: readonly CompileDiagnostic[] }
  toggleRunning: () => void
  toggleSimulation: (project: Project, code?: string) => void
  setRunning: (running: boolean) => void
  execute: (project: Project) => Promise<DCResult>
  startFirmwareSimulation: (project: Project, code: string) => Promise<boolean>
  stepFirmwareSimulation: (project: Project) => Promise<void>
  stopSimulation: () => void
  reset: () => void
}

let activeRunId = 0
let firmwareTimer: ReturnType<typeof setInterval> | null = null
let latestProjectRef: Project | null = null

function clearFirmwareLoop() {
  if (firmwareTimer !== null) {
    clearInterval(firmwareTimer)
    firmwareTimer = null
  }
}

export const useSimulationStore = create<SimulationState>((set, get) => ({
  isRunning: false,
  isSolving: false,
  hasFirmware: false,
  result: null,
  metrics: { mainVoltage: 0, totalCurrentA: 0, totalPowerW: 0 },
  error: null,
  compileErrors: [],
  serialLines: [],
  gpioStates: {},
  buzzerActive: false,
  buzzerHz: 0,
  durationMs: 0,

  verifyCode: (code: string) => {
    const res = compileArduinoSketch(code)
    if (res.ok) {
      set({ compileErrors: [], error: null })
      return { ok: true, errors: [] }
    }
    set({ compileErrors: res.errors, error: res.errors[0]?.message ?? 'Error de compilación' })
    return { ok: false, errors: res.errors }
  },

  toggleRunning: () => {
    const nextRunning = !get().isRunning
    if (!nextRunning) {
      get().stopSimulation()
    } else {
      set({ isRunning: true })
    }
  },

  toggleSimulation: (project: Project, code?: string) => {
    const nextRunning = !get().isRunning
    if (!nextRunning) {
      get().stopSimulation()
      return
    }
    const hasMcu = project.components.some((c) => c.typeId === 'esp32' || c.typeId === 'arduino_uno')
    if (hasMcu && code !== undefined) {
      void get().startFirmwareSimulation(project, code)
    } else {
      set({ isRunning: true, hasFirmware: false })
      void get().execute(project)
    }
  },

  setRunning: (running: boolean) => {
    if (!running) {
      get().stopSimulation()
      return
    }
    set({ isRunning: true })
  },

  execute: async (project: Project): Promise<DCResult> => {
    latestProjectRef = project
    if (get().hasFirmware && get().isRunning) {
      await get().stepFirmwareSimulation(project)
      return get().result ?? { ok: false, error: get().error ?? 'Error en co-simulación' }
    }
    const runId = ++activeRunId
    set({ isSolving: true })
    try {
      const { result, durationMs } = await simulationClient.solve(project)
      if (runId !== activeRunId) return result
      if (result.ok) {
        set({
          isSolving: false,
          result,
          metrics: computeTelemetryMetrics(result),
          error: null,
          durationMs,
        })
      } else {
        set({
          isSolving: false,
          result: null,
          metrics: { mainVoltage: 0, totalCurrentA: 0, totalPowerW: 0 },
          error: result.error,
          durationMs,
        })
      }
      return result
    } catch (err) {
      const errorMsg = err instanceof Error ? err.message : 'Error desconocido en simulación'
      if (runId !== activeRunId) return { ok: false, error: errorMsg }
      set({
        isSolving: false,
        result: null,
        metrics: { mainVoltage: 0, totalCurrentA: 0, totalPowerW: 0 },
        error: errorMsg,
        durationMs: 0,
      })
      return { ok: false, error: errorMsg }
    }
  },

  startFirmwareSimulation: async (project: Project, code: string): Promise<boolean> => {
    clearFirmwareLoop()
    latestProjectRef = project
    const runId = ++activeRunId
    set({ isSolving: true, compileErrors: [], error: null, serialLines: [] })

    const { output, durationMs } = await simulationClient.startFirmware(project, code)
    if (runId !== activeRunId) return false

    if (!output.ok) {
      buzzerAudio.stop()
      set({
        isRunning: false,
        isSolving: false,
        hasFirmware: false,
        result: null,
        compileErrors: output.compileErrors,
        serialLines: output.serialLines,
        gpioStates: {},
        buzzerActive: false,
        buzzerHz: 0,
        error: output.error ?? output.compileErrors[0]?.message ?? 'Error al iniciar firmware.',
        durationMs,
      })
      return false
    }

    const solvedResult = output.result?.ok ? output.result : null
    buzzerAudio.update(output.buzzerActive, output.buzzerHz)
    set({
      isRunning: true,
      isSolving: false,
      hasFirmware: true,
      result: solvedResult,
      metrics: computeTelemetryMetrics(solvedResult),
      compileErrors: [],
      serialLines: output.serialLines,
      gpioStates: output.gpioStates,
      buzzerActive: output.buzzerActive,
      buzzerHz: output.buzzerHz,
      error: null,
      durationMs,
    })

    if (typeof window !== 'undefined') {
      firmwareTimer = setInterval(() => {
        if (get().isRunning && get().hasFirmware && latestProjectRef && !get().isSolving) {
          void get().stepFirmwareSimulation(latestProjectRef)
        }
      }, 90)
    }
    return true
  },

  stepFirmwareSimulation: async (project: Project): Promise<void> => {
    latestProjectRef = project
    const runId = activeRunId
    const { output, durationMs } = await simulationClient.stepFirmware(project)
    if (runId !== activeRunId || !get().isRunning) return

    if (!output.ok) {
      clearFirmwareLoop()
      buzzerAudio.stop()
      set({
        isRunning: false,
        isSolving: false,
        compileErrors: output.compileErrors,
        error: output.error ?? 'Error en ejecución de firmware.',
        buzzerActive: false,
        buzzerHz: 0,
        durationMs,
      })
      return
    }

    const solvedResult = output.result?.ok ? output.result : null
    buzzerAudio.update(output.buzzerActive, output.buzzerHz)
    set((state) => ({
      isSolving: false,
      result: solvedResult,
      metrics: computeTelemetryMetrics(solvedResult),
      serialLines: output.serialLines.length
        ? [...state.serialLines.slice(-60), ...output.serialLines]
        : state.serialLines,
      gpioStates: output.gpioStates,
      buzzerActive: output.buzzerActive,
      buzzerHz: output.buzzerHz,
      error: null,
      durationMs,
    }))
  },

  stopSimulation: () => {
    activeRunId += 1
    clearFirmwareLoop()
    simulationClient.stopFirmware()
    buzzerAudio.stop()
    set({
      isRunning: false,
      isSolving: false,
      hasFirmware: false,
      buzzerActive: false,
      buzzerHz: 0,
      error: null,
    })
  },

  reset: () => {
    activeRunId += 1
    clearFirmwareLoop()
    simulationClient.stopFirmware()
    buzzerAudio.stop()
    set({
      isRunning: false,
      isSolving: false,
      hasFirmware: false,
      result: null,
      metrics: { mainVoltage: 0, totalCurrentA: 0, totalPowerW: 0 },
      error: null,
      compileErrors: [],
      serialLines: [],
      gpioStates: {},
      buzzerActive: false,
      buzzerHz: 0,
      durationMs: 0,
    })
  },
}))
