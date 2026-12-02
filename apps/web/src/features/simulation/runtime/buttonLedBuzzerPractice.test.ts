import {
  COMPONENT_DEFINITIONS,
  connectPins,
  createEmptyProject,
  ESP32_DEVKIT_PINOUT,
  getDefaultParameters,
  getMcuPinSpec,
  type Project,
} from '@circuitforge/netlist'
import { canConnect, type Catalog, diagnoseCircuit } from '@circuitforge/validation'
import { describe, expect, it } from 'vitest'
import { findCircuitTemplate } from '@/core/templates'
import { compileArduinoSketch } from './arduinoRuntime'
import { FirmwareCoSimulator } from './firmwareSimulation'

const CATALOG: Catalog = new Map(
  COMPONENT_DEFINITIONS.map((def) => [
    def.typeId,
    {
      typeId: def.typeId,
      category: def.category,
      pins: def.pins.map((pin) => ({
        id: pin.id,
        type: pin.type,
        ...(pin.powerRole ? { powerRole: pin.powerRole } : {}),
      })),
    },
  ]),
)

function makeComponent(id: string, typeId: string, overrides: Record<string, unknown> = {}) {
  const def = COMPONENT_DEFINITIONS.find((d) => d.typeId === typeId)
  if (!def) throw new Error(`Unknown typeId: ${typeId}`)
  return {
    id,
    typeId,
    position: { x: 0, y: 0, rotation: 0 as const },
    pins: def.pins.map((p) => ({ pinId: p.id, type: p.type, netId: null })),
    params: { ...getDefaultParameters(typeId), ...overrides } as Record<string, string | number | boolean>,
  }
}

describe('Práctica funcional: ESP32 + Protoboard + Botón + LED + Buzzer', () => {
  it('verifica pinout real de ESP32 DevKit V4 (solo entrada, strapping, alimentación)', () => {
    expect(ESP32_DEVKIT_PINOUT.logicVoltage).toBe(3.3)
    expect(getMcuPinSpec('esp32', 'GPIO34')?.inputOnly).toBe(true)
    expect(getMcuPinSpec('esp32', 'GPIO2')?.strapping).toBe(true)
    expect(getMcuPinSpec('esp32', 'GPIO18')?.capabilities).toContain('Interrupciones')
  })

  it('ejecuta el código C++ y enciende LED y Buzzer solo al presionar el botón', () => {
    const tpl = findCircuitTemplate('esp32-protoboard-led-buzzer')
    expect(tpl).toBeDefined()
    if (!tpl) return

    const coSim = new FirmwareCoSimulator()
    const initial = coSim.compileAndStart(tpl.project, tpl.code)
    expect(initial.ok).toBe(true)
    expect(initial.serialLines[0]).toContain('ESP32 listo')

    // 1. Botón liberado -> LED apagado y Buzzer desactivado
    const released = coSim.step(tpl.project)
    expect(released.ok).toBe(true)
    expect(released.buzzerActive).toBe(false)
    expect(Math.abs(released.result?.ok ? released.result.currents['D1_vd'] ?? 0 : 0)).toBeLessThan(0.0005)

    // 2. Presionar el botón -> digitalRead(18) == LOW -> LED encendido + Buzzer activo
    const pressedProject = structuredClone(tpl.project)
    const sw = pressedProject.components.find((c) => c.id === 'SW1')
    expect(sw).toBeDefined()
    if (!sw) return
    sw.params.pressed = true
    const pressed = coSim.step(pressedProject)
    expect(pressed.ok).toBe(true)
    expect(pressed.buzzerActive).toBe(true)
    expect(Math.abs(pressed.result?.ok ? pressed.result.currents['D1_vd'] ?? 0 : 0)).toBeGreaterThan(0.002)

    // 3. Liberar el botón nuevamente -> LED apagado y Buzzer desactivado
    const releasedAgain = coSim.step(tpl.project)
    expect(releasedAgain.ok).toBe(true)
    expect(releasedAgain.buzzerActive).toBe(false)
    expect(Math.abs(releasedAgain.result?.ok ? releasedAgain.result.currents['D1_vd'] ?? 0 : 0)).toBeLessThan(0.0005)
  })

  it('rechaza código con errores de sintaxis y bloquea GPIO34 solo entrada como OUTPUT', () => {
    const badSyntax = compileArduinoSketch('void setup() { pinMode(18, OUTPUT) ')
    expect(badSyntax.ok).toBe(false)

    const tpl = findCircuitTemplate('esp32-protoboard-led-buzzer')
    expect(tpl).toBeDefined()
    if (!tpl) return
    const coSim = new FirmwareCoSimulator()
    const badGpio = coSim.compileAndStart(
      tpl.project,
      'void setup() { pinMode(34, OUTPUT); } void loop() {}',
    )
    expect(badGpio.ok).toBe(false)
    expect(badGpio.error).toContain('solo entrada')
  })

  it('detecta diagnósticos negativos: LED sin resistencia, botón en corto, sin GND común y cortocircuito 3V3-GND', () => {
    let p: Project = {
      ...createEmptyProject('neg', 'Negativos'),
      components: [
        makeComponent('U1', 'esp32'),
        makeComponent('D1', 'led'),
        makeComponent('SW1', 'pushbutton'),
      ],
    }
    // LED directo a GPIO23 sin resistencia, SW1 con ambos pines en GPIO18, sin GND conectado
    p = connectPins(p, { componentId: 'U1', pinId: 'GPIO23' }, { componentId: 'D1', pinId: 'anode' })
    p = connectPins(p, { componentId: 'U1', pinId: 'GPIO18' }, { componentId: 'SW1', pinId: 'a' })
    p = connectPins(p, { componentId: 'U1', pinId: 'GPIO18' }, { componentId: 'SW1', pinId: 'b' })

    const diags = diagnoseCircuit(p, CATALOG)
    const codes = diags.map((d) => d.code)
    expect(codes).toContain('LED_NO_RESISTOR')
    expect(codes).toContain('BUTTON_SHORTED_TERMINALS')
    expect(codes).toContain('MISSING_COMMON_GND')

    const shortCheck = canConnect(
      p,
      { componentId: 'U1', pinId: '3V3' },
      { componentId: 'U1', pinId: 'GND' },
      CATALOG,
    )
    expect(shortCheck.allowed).toBe(false)
    expect(shortCheck.violation?.rule).toBe('V-1')
  })
})
