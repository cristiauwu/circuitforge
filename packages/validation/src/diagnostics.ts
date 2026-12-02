/**
 * Diagnósticos eléctricos accionables para CircuitForge (Fase 2 / Sección 10).
 * Complementa las reglas V-1..V-6 con mensajes específicos y acción correctiva.
 */

import {
  BREADBOARD_TYPE_ID,
  getMcuPinSpec,
  recomputeNets,
  type Project,
} from '@circuitforge/netlist'
import type { Catalog, Severity } from './rules.js'

export interface CircuitDiagnostic {
  readonly code:
    | 'LED_NO_RESISTOR'
    | 'MISSING_COMMON_GND'
    | 'BUTTON_SHORTED_TERMINALS'
    | 'GPIO_INPUT_ONLY'
    | 'GPIO_STRAPPING_WARNING'
    | 'BREADBOARD_ISOLATED_ROW'
  readonly severity: Severity
  readonly componentId?: string
  readonly message: string
  readonly fix: string
}

const MCU_TYPES = new Set(['esp32', 'arduino_uno'])
const SOURCE_TYPES = new Set(['dc_source', 'battery_9v', 'lipo_3s'])

export function diagnoseCircuit(input: Project, _catalog?: Catalog): CircuitDiagnostic[] {
  let project = input
  if (
    (project.mounts?.length ?? 0) > 0 ||
    project.components.some((c) => c.typeId === BREADBOARD_TYPE_ID)
  ) {
    try {
      project = recomputeNets(project)
    } catch {
      // Keep input if recompute fails
    }
  }

  const diagnostics: CircuitDiagnostic[] = []
  const netById = new Map(project.nets.map((n) => [n.id, n]))
  const compById = new Map(project.components.map((c) => [c.id, c]))

  // 1. LED sin resistencia limitadora en serie con GPIO o fuente directa
  for (const comp of project.components) {
    if (comp.typeId !== 'led') continue
    const anodeNetId = comp.pins.find((p) => p.pinId === 'anode')?.netId
    const cathodeNetId = comp.pins.find((p) => p.pinId === 'cathode')?.netId
    if (!anodeNetId) continue
    const anodeNet = netById.get(anodeNetId)
    const cathodeNet = cathodeNetId ? netById.get(cathodeNetId) : undefined

    const directDriver = anodeNet?.pins.some((ep) => {
      const peer = compById.get(ep.componentId)
      if (!peer) return false
      if (SOURCE_TYPES.has(peer.typeId) && ep.pinId === 'positive') return true
      if (MCU_TYPES.has(peer.typeId)) {
        const spec = getMcuPinSpec(peer.typeId, ep.pinId)
        return spec?.type === 'gpio' || ep.pinId === '3V3' || ep.pinId === '5V'
      }
      return false
    })

    const hasSeriesResistor =
      anodeNet?.pins.some((ep) => compById.get(ep.componentId)?.typeId === 'resistor') ||
      cathodeNet?.pins.some((ep) => compById.get(ep.componentId)?.typeId === 'resistor')

    if (directDriver && !hasSeriesResistor) {
      diagnostics.push({
        code: 'LED_NO_RESISTOR',
        severity: 'warning',
        componentId: comp.id,
        message: `El LED (${comp.id}) está conectado directamente a la salida sin resistencia limitadora.`,
        fix: 'Añade una resistencia de 220 Ω a 330 Ω en serie con el ánodo o cátodo del LED.',
      })
    }
  }

  // 2. Botón pulsador con ambos terminales en el mismo nodo
  for (const comp of project.components) {
    if (comp.typeId !== 'pushbutton') continue
    const aNet = comp.pins.find((p) => p.pinId === 'a')?.netId
    const bNet = comp.pins.find((p) => p.pinId === 'b')?.netId
    if (aNet && bNet && aNet === bNet) {
      diagnostics.push({
        code: 'BUTTON_SHORTED_TERMINALS',
        severity: 'error',
        componentId: comp.id,
        message: `Ambos terminales del botón (${comp.id}) están conectados al mismo nodo. El botón no puede cambiar el estado de la entrada.`,
        fix: 'Conecta un terminal del botón al GPIO de entrada y el otro a GND.',
      })
    }
  }

  // 3. Ausencia de GND común entre MCU y cargas/botón
  const mcus = project.components.filter((c) => MCU_TYPES.has(c.typeId))
  if (mcus.length > 0) {
    const mcuGndNets = new Set(
      mcus.flatMap((m) => m.pins.filter((p) => p.type === 'gnd' && p.netId).map((p) => p.netId as string)),
    )
    const hasConnectedLoads = project.components.some(
      (c) => (c.typeId === 'led' || c.typeId === 'buzzer' || c.typeId === 'pushbutton') && c.pins.some((p) => p.netId),
    )
    if (hasConnectedLoads && mcuGndNets.size === 0) {
      diagnostics.push({
        code: 'MISSING_COMMON_GND',
        severity: 'warning',
        message: 'No existe una referencia de tierra (GND) compartida entre el microcontrolador y los componentes.',
        fix: 'Conecta el pin GND del microcontrolador al retorno negativo del LED, buzzer y botón.',
      })
    }

    // 4. Pines strapping conectados en ESP32
    for (const mcu of mcus) {
      for (const pin of mcu.pins) {
        if (!pin.netId) continue
        const spec = getMcuPinSpec(mcu.typeId, pin.pinId)
        if (spec?.strapping) {
          diagnostics.push({
            code: 'GPIO_STRAPPING_WARNING',
            severity: 'warning',
            componentId: mcu.id,
            message: `${mcu.id}.${pin.pinId} es un pin strapping de arranque.`,
            fix: 'Evita forzar un nivel externo durante el encendido o usa GPIO18/19/23 si necesitas arranque limpio.',
          })
        }
      }
    }
  }

  return diagnostics
}
