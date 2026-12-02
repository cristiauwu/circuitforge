import { COMPONENT_DEFINITIONS } from '@circuitforge/netlist'
import { solveDC } from '@circuitforge/solver'
import { type Catalog, validateCircuit } from '@circuitforge/validation'
import { describe, expect, it } from 'vitest'
import { CIRCUIT_TEMPLATES, findCircuitTemplate, instantiateTemplateProject } from './templates'

const TEST_CATALOG: Catalog = new Map(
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

describe('CIRCUIT_TEMPLATES', () => {
  it('provides the single ESP32 + Protoboard + Button + LED + Buzzer presentation template with valid ERC, DC and C++ code', () => {
    expect(CIRCUIT_TEMPLATES).toHaveLength(1)

    const template = findCircuitTemplate('esp32-protoboard-led-buzzer')
    expect(template).toBeDefined()
    if (!template) return

    const typeIds = template.project.components.map((c) => c.typeId)
    expect(typeIds).toEqual(
      expect.arrayContaining(['esp32', 'breadboard', 'pushbutton', 'resistor', 'led', 'buzzer']),
    )
    expect((template.project.mounts ?? []).length).toBe(2)
    expect((template.project.wires ?? []).length).toBe(7)

    expect(template.code).toContain('void setup()')
    expect(template.code).toContain('void loop()')
    expect(template.code).toContain('BUTTON_PIN = 18')
    expect(template.code).toContain('LED_PIN = 23')
    expect(template.code).toContain('BUZZER_PIN = 19')

    const violations = validateCircuit(template.project, TEST_CATALOG)
    const errors = violations.filter((v) => v.severity === 'error')
    expect(errors, `ERC errors in ${template.id}: ${JSON.stringify(errors)}`).toEqual([])

    const sim = solveDC(template.project)
    expect(sim.ok, `solveDC failed in ${template.id}`).toBe(true)

    const instance = instantiateTemplateProject(template)
    expect(instance.code).toBe(template.code)
    expect(instance.project.id).not.toBe(template.project.id)
  })
})
