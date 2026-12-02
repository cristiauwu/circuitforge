/**
 * @circuitforge/web — Web Worker para la simulación eléctrica MNA y firmware MCU en segundo plano.
 *
 * Corre en un hilo aislado para no bloquear el hilo principal ni degradar los 60 FPS del render 3D.
 */

import type { Project } from '@circuitforge/netlist'
import { solveDC, type DCResult } from '@circuitforge/solver'
import { FirmwareCoSimulator, type FirmwareStepOutput } from './runtime/firmwareSimulation'

export type SimulationWorkerRequest =
  | { id: number; type: 'SOLVE_DC'; project: Project }
  | { id: number; type: 'FIRMWARE_START'; project: Project; code: string }
  | { id: number; type: 'FIRMWARE_STEP'; project: Project }
  | { id: number; type: 'FIRMWARE_STOP' }

export type SimulationWorkerResponse =
  | { id: number; type: 'SOLVE_DC_RESULT'; result: DCResult; durationMs: number }
  | { id: number; type: 'FIRMWARE_RESULT'; output: FirmwareStepOutput; durationMs: number }

const coSim = new FirmwareCoSimulator()

self.onmessage = (event: MessageEvent<SimulationWorkerRequest>) => {
  const req = event.data
  const t0 = performance.now()

  if (req.type === 'SOLVE_DC') {
    let result: DCResult
    try {
      result = solveDC(req.project)
    } catch (err) {
      result = {
        ok: false,
        error: err instanceof Error ? err.message : 'Error interno en el worker de simulación.',
      }
    }
    self.postMessage({
      id: req.id,
      type: 'SOLVE_DC_RESULT',
      result,
      durationMs: performance.now() - t0,
    } satisfies SimulationWorkerResponse)
    return
  }

  if (req.type === 'FIRMWARE_START') {
    const output = coSim.compileAndStart(req.project, req.code)
    self.postMessage({
      id: req.id,
      type: 'FIRMWARE_RESULT',
      output,
      durationMs: performance.now() - t0,
    } satisfies SimulationWorkerResponse)
    return
  }

  if (req.type === 'FIRMWARE_STEP') {
    const output = coSim.step(req.project)
    self.postMessage({
      id: req.id,
      type: 'FIRMWARE_RESULT',
      output,
      durationMs: performance.now() - t0,
    } satisfies SimulationWorkerResponse)
    return
  }

  if (req.type === 'FIRMWARE_STOP') {
    coSim.stop()
  }
}
