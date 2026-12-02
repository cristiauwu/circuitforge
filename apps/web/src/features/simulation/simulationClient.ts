/**
 * @circuitforge/web — Cliente asíncrono para el Web Worker de simulación y co-simulación MCU.
 */

import type { Project } from '@circuitforge/netlist'
import type { DCResult } from '@circuitforge/solver'
import { FirmwareCoSimulator, type FirmwareStepOutput } from './runtime/firmwareSimulation'
import type { SimulationWorkerRequest, SimulationWorkerResponse } from './simulationWorker'

export interface SimulationExecution {
  result: DCResult
  durationMs: number
}

export interface FirmwareSimulationExecution {
  output: FirmwareStepOutput
  durationMs: number
}

const SOLVE_TIMEOUT_MS = 15_000

interface PendingEntry {
  resolve: (res: SimulationWorkerResponse) => void
  timer: ReturnType<typeof setTimeout>
  startedAt: number
}

class SimulationClient {
  private worker: Worker | null = null
  private nextId = 1
  private pending = new Map<number, PendingEntry>()
  private fallbackCoSim = new FirmwareCoSimulator()

  constructor() {
    this.initWorker()
  }

  private initWorker(): void {
    if (typeof Worker === 'undefined') return
    try {
      const worker = new Worker(new URL('./simulationWorker.ts', import.meta.url), {
        type: 'module',
      })
      worker.onmessage = (event: MessageEvent<SimulationWorkerResponse>) => {
        const entry = this.pending.get(event.data.id)
        if (!entry) return
        clearTimeout(entry.timer)
        this.pending.delete(event.data.id)
        entry.resolve(event.data)
      }
      worker.onerror = (event) => {
        const msg = event.message || 'Error inesperado en el worker de simulación.'
        this.failAllPending(msg)
        worker.terminate()
        this.worker = null
      }
      worker.onmessageerror = () => {
        this.failAllPending('No se pudo deserializar la respuesta del worker de simulación.')
      }
      this.worker = worker
    } catch {
      this.worker = null
    }
  }

  private failAllPending(error: string): void {
    for (const [id, entry] of this.pending) {
      clearTimeout(entry.timer)
      this.pending.delete(id)
      entry.resolve({
        id,
        type: 'SOLVE_DC_RESULT',
        result: { ok: false, error },
        durationMs: performance.now() - entry.startedAt,
      })
    }
  }

  private dispatch(req: SimulationWorkerRequest): Promise<SimulationWorkerResponse> {
    return new Promise((resolve) => {
      const startedAt = performance.now()
      const timer = setTimeout(() => {
        const entry = this.pending.get(req.id)
        if (!entry) return
        this.pending.delete(req.id)
        resolve({
          id: req.id,
          type: 'SOLVE_DC_RESULT',
          result: { ok: false, error: 'La simulación superó el tiempo límite (15 s).' },
          durationMs: performance.now() - startedAt,
        })
      }, SOLVE_TIMEOUT_MS)

      this.pending.set(req.id, { resolve, timer, startedAt })
      try {
        this.worker?.postMessage(req)
      } catch (err) {
        clearTimeout(timer)
        this.pending.delete(req.id)
        resolve({
          id: req.id,
          type: 'SOLVE_DC_RESULT',
          result: {
            ok: false,
            error: err instanceof Error ? err.message : 'No se pudo enviar el circuito al worker.',
          },
          durationMs: performance.now() - startedAt,
        })
      }
    })
  }

  async solve(project: Project): Promise<SimulationExecution> {
    if (!this.worker && typeof Worker !== 'undefined') this.initWorker()
    if (this.worker) {
      const res = await this.dispatch({ id: this.nextId++, type: 'SOLVE_DC', project })
      if (res.type === 'SOLVE_DC_RESULT') return { result: res.result, durationMs: res.durationMs }
    }
    const { solveDC } = await import('@circuitforge/solver')
    const t0 = performance.now()
    try {
      return { result: solveDC(project), durationMs: performance.now() - t0 }
    } catch (err) {
      return {
        result: { ok: false, error: err instanceof Error ? err.message : 'Error inesperado al simular.' },
        durationMs: performance.now() - t0,
      }
    }
  }

  async startFirmware(project: Project, code: string): Promise<FirmwareSimulationExecution> {
    if (!this.worker && typeof Worker !== 'undefined') this.initWorker()
    if (this.worker) {
      const res = await this.dispatch({ id: this.nextId++, type: 'FIRMWARE_START', project, code })
      if (res.type === 'FIRMWARE_RESULT') return { output: res.output, durationMs: res.durationMs }
    }
    const t0 = performance.now()
    return { output: this.fallbackCoSim.compileAndStart(project, code), durationMs: performance.now() - t0 }
  }

  async stepFirmware(project: Project): Promise<FirmwareSimulationExecution> {
    if (this.worker) {
      const res = await this.dispatch({ id: this.nextId++, type: 'FIRMWARE_STEP', project })
      if (res.type === 'FIRMWARE_RESULT') return { output: res.output, durationMs: res.durationMs }
    }
    const t0 = performance.now()
    return { output: this.fallbackCoSim.step(project), durationMs: performance.now() - t0 }
  }

  stopFirmware(): void {
    if (this.worker) {
      this.worker.postMessage({ id: this.nextId++, type: 'FIRMWARE_STOP' } satisfies SimulationWorkerRequest)
    } else {
      this.fallbackCoSim.stop()
    }
  }

  terminate(): void {
    this.failAllPending('Simulación cancelada.')
    if (this.worker) {
      this.worker.terminate()
      this.worker = null
    }
  }
}

export const simulationClient = new SimulationClient()
