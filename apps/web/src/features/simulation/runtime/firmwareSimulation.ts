import {
  getBoardPinout,
  getMcuPinSpec,
  resolveMcuPinIdByGpio,
  type Project,
} from '@circuitforge/netlist'
import { solveDC, type DCResult, type McuPinDrive } from '@circuitforge/solver'
import {
  ArduinoRuntime,
  compileArduinoSketch,
  type CompileDiagnostic,
  type PinModeValue,
} from './arduinoRuntime'

const MCU_TYPES = new Set(['esp32', 'arduino_uno'])

export interface FirmwarePinSnapshot {
  readonly pinId: string
  readonly mode: PinModeValue
  readonly high: boolean
  readonly toneHz: number
}

export interface FirmwareStepOutput {
  readonly ok: boolean
  readonly result: DCResult | null
  readonly compileErrors: readonly CompileDiagnostic[]
  readonly serialLines: readonly string[]
  readonly gpioStates: Readonly<Record<string, FirmwarePinSnapshot>>
  readonly buzzerActive: boolean
  readonly buzzerHz: number
  readonly elapsedMs: number
  readonly error?: string
}

export class FirmwareCoSimulator {
  private runtime: ArduinoRuntime | null = null
  private mcuId: string | null = null
  private mcuTypeId: string | null = null
  private logicVoltage = 3.3
  private lastResult: DCResult | null = null
  private serialQueue: string[] = []
  private currentProject: Project | null = null

  compileAndStart(project: Project, code: string): FirmwareStepOutput {
    const compiled = compileArduinoSketch(code)
    if (!compiled.ok) {
      return {
        ok: false,
        result: null,
        compileErrors: compiled.errors,
        serialLines: [],
        gpioStates: {},
        buzzerActive: false,
        buzzerHz: 0,
        elapsedMs: 0,
        error: compiled.errors[0]?.message ?? 'Error de compilación en el código.',
      }
    }

    const mcu = project.components.find((c) => MCU_TYPES.has(c.typeId))
    this.currentProject = project
    this.mcuId = mcu?.id ?? null
    this.mcuTypeId = mcu?.typeId ?? 'esp32'
    const board = getBoardPinout(this.mcuTypeId)
    this.logicVoltage = board?.logicVoltage ?? 3.3
    this.lastResult = null
    this.serialQueue = []

    const runtime = new ArduinoRuntime(compiled.program, {
      isInputOnly: (gpio) => {
        if (!this.mcuTypeId) return false
        const pinId = resolveMcuPinIdByGpio(this.mcuTypeId, gpio)
        if (!pinId) return false
        return Boolean(getMcuPinSpec(this.mcuTypeId, pinId)?.inputOnly)
      },
      supportsPullup: (gpio) => {
        if (!this.mcuTypeId) return true
        const pinId = resolveMcuPinIdByGpio(this.mcuTypeId, gpio)
        if (!pinId) return true
        return getMcuPinSpec(this.mcuTypeId, pinId)?.supportsPullup !== false
      },
      readDigitalPin: (gpio, mode) => this.readPinFromLatestMna(gpio, mode),
      onSerial: (line) => {
        this.serialQueue.push(line)
      },
    })

    this.runtime = runtime
    try {
      runtime.runSetup()
      return this.solveAndSnapshot(project)
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Error en setup() del microcontrolador.'
      this.runtime = null
      return {
        ok: false,
        result: null,
        compileErrors: [{ line: 1, message }],
        serialLines: [...this.serialQueue],
        gpioStates: {},
        buzzerActive: false,
        buzzerHz: 0,
        elapsedMs: 0,
        error: message,
      }
    }
  }

  step(project: Project): FirmwareStepOutput {
    if (!this.runtime) {
      return {
        ok: false,
        result: null,
        compileErrors: [],
        serialLines: [],
        gpioStates: {},
        buzzerActive: false,
        buzzerHz: 0,
        elapsedMs: 0,
        error: 'El runtime de firmware no está iniciado.',
      }
    }
    this.currentProject = project
    // First solve with updated project (e.g. pushbutton pressed/released) so digitalRead sees live MNA voltage!
    this.solveCurrentDrives(project)

    try {
      this.runtime.runLoopTick()
      return this.solveAndSnapshot(project)
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Error en loop() del microcontrolador.'
      return {
        ok: false,
        result: this.lastResult,
        compileErrors: [{ line: 1, message }],
        serialLines: this.drainSerial(),
        gpioStates: {},
        buzzerActive: false,
        buzzerHz: 0,
        elapsedMs: this.runtime.getElapsedMs(),
        error: message,
      }
    }
  }

  stop(): void {
    this.runtime = null
    this.lastResult = null
    this.serialQueue = []
  }

  private readPinFromLatestMna(gpio: number, mode: PinModeValue): boolean {
    if (!this.currentProject || !this.mcuId || !this.mcuTypeId) {
      return mode === 'INPUT_PULLUP'
    }
    const pinId = resolveMcuPinIdByGpio(this.mcuTypeId, gpio)
    if (!pinId) return mode === 'INPUT_PULLUP'
    const comp = this.currentProject.components.find((c) => c.id === this.mcuId)
    const netId = comp?.pins.find((p) => p.pinId === pinId)?.netId
    if (!netId || !this.lastResult?.ok) {
      return mode === 'INPUT_PULLUP'
    }
    const v = this.lastResult.voltages[netId]
    if (typeof v !== 'number') return mode === 'INPUT_PULLUP'
    return v >= this.logicVoltage * 0.5
  }

  private buildPinDrives(): Record<string, McuPinDrive> {
    const drives: Record<string, McuPinDrive> = {}
    if (!this.runtime || !this.mcuId || !this.mcuTypeId) return drives
    for (const [gpio, st] of this.runtime.getPinsSnapshot()) {
      const pinId = resolveMcuPinIdByGpio(this.mcuTypeId, gpio)
      if (!pinId) continue
      drives[`${this.mcuId}.${pinId}`] = {
        mode: st.mode,
        voltage: st.mode === 'INPUT_PULLUP' ? this.logicVoltage : st.outputHigh ? this.logicVoltage : 0,
      }
    }
    return drives
  }

  private solveCurrentDrives(project: Project): DCResult {
    const drives = this.buildPinDrives()
    const result = solveDC(project, { mcuPinDrives: drives })
    this.lastResult = result
    return result
  }

  private drainSerial(): string[] {
    const out = [...this.serialQueue]
    this.serialQueue = []
    return out
  }

  private solveAndSnapshot(project: Project): FirmwareStepOutput {
    const result = this.solveCurrentDrives(project)
    const gpioStates: Record<string, FirmwarePinSnapshot> = {}
    let runtimeToneHz = 0

    if (this.runtime && this.mcuTypeId) {
      for (const [gpio, st] of this.runtime.getPinsSnapshot()) {
        const pinId = resolveMcuPinIdByGpio(this.mcuTypeId, gpio)
        if (!pinId) continue
        gpioStates[pinId] = {
          pinId,
          mode: st.mode,
          high: st.outputHigh,
          toneHz: st.toneHz,
        }
        if (st.outputHigh && st.toneHz > 0) runtimeToneHz = st.toneHz
      }
    }

    // Buzzer is active ONLY when real MNA current flows through a buzzer component (> 1 mA)
    let buzzerActive = false
    if (result.ok) {
      for (const comp of project.components) {
        if (comp.typeId !== 'buzzer') continue
        const currentA = Math.abs(result.currents[comp.id] ?? 0)
        if (currentA > 0.001) {
          buzzerActive = true
          break
        }
      }
    }

    return {
      ok: result.ok,
      result,
      compileErrors: [],
      serialLines: this.drainSerial(),
      gpioStates,
      buzzerActive,
      buzzerHz: buzzerActive ? runtimeToneHz || 880 : 0,
      elapsedMs: this.runtime?.getElapsedMs() ?? 0,
      ...(result.ok ? {} : { error: result.error }),
    }
  }
}
