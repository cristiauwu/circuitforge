import {
  BREADBOARD_CONTACTS,
  BREADBOARD_TYPE_ID,
  type PinEndpoint,
  type Project,
} from '@circuitforge/netlist'

const compare = (a: string, b: string) => (a < b ? -1 : a > b ? 1 : 0)

export interface WireColorPreset {
  readonly hex: string
  readonly label: string
}

export const WIRE_COLOR_PRESETS: readonly WireColorPreset[] = [
  { hex: '#dc2626', label: 'Rojo (+VCC)' },
  { hex: '#1e293b', label: 'Negro (GND)' },
  { hex: '#2563eb', label: 'Azul (Señal)' },
  { hex: '#16a34a', label: 'Verde (Datos)' },
  { hex: '#eab308', label: 'Amarillo (PWM)' },
  { hex: '#ea580c', label: 'Naranja' },
  { hex: '#9333ea', label: 'Morado' },
  { hex: '#e2e8f0', label: 'Blanco' },
] as const

const FALLBACK_WIRE_PALETTE = ['#2563eb', '#16a34a', '#ea580c', '#9333ea', '#0891b2', '#db2777']

export interface ProjectedWireConnection {
  id: string
  from: PinEndpoint
  to: PinEndpoint
  color?: string
}

/** Determina el color técnico del cable: color explícito del usuario o inferido por función del pin. */
export function resolveWireColor(
  connection: Pick<ProjectedWireConnection, 'id' | 'from' | 'to' | 'color'>,
  project: Pick<Project, 'components'>,
): string {
  if (connection.color) return connection.color
  const endpoints = [connection.from, connection.to]
  for (const ep of endpoints) {
    const comp = project.components.find((c) => c.id === ep.componentId)
    const pin = comp?.pins.find((p) => p.pinId === ep.pinId)
    if (pin?.type === 'gnd') return '#1e293b'
    if (pin?.type === 'power') return '#dc2626'
    if (pin?.type === 'pwm') return '#eab308'
  }
  let hash = 0
  for (let i = 0; i < connection.id.length; i++) {
    hash = (hash * 31 + connection.id.charCodeAt(i)) | 0
  }
  return FALLBACK_WIRE_PALETTE[Math.abs(hash) % FALLBACK_WIRE_PALETTE.length] ?? '#2563eb'
}

/** Physical cables are authoritative; conductive net membership is not a cable route. */
export function projectWireConnections(
  project: Pick<Project, 'components' | 'wires' | 'nets'>,
): ProjectedWireConnection[] {
  if (project.wires !== undefined) return project.wires
  const connections: ProjectedWireConnection[] = []
  for (const net of project.nets.toSorted((a, b) => compare(a.id, b.id))) {
    const endpoints = net.pins.toSorted(
      (a, b) => compare(a.componentId, b.componentId) || compare(a.pinId, b.pinId),
    )
    const unique = endpoints.filter(
      (pin, index) =>
        index === 0 ||
        pin.componentId !== endpoints[index - 1]?.componentId ||
        pin.pinId !== endpoints[index - 1]?.pinId,
    )
    const from = unique[0]
    if (!from) continue
    for (const to of unique.slice(1)) {
      const component = project.components.find((item) => item.id === from.componentId)
      const fromGroup = BREADBOARD_CONTACTS.find((contact) => contact.pinId === from.pinId)?.groupId
      const toGroup = BREADBOARD_CONTACTS.find((contact) => contact.pinId === to.pinId)?.groupId
      if (
        component?.typeId === BREADBOARD_TYPE_ID &&
        from.componentId === to.componentId &&
        fromGroup !== undefined &&
        fromGroup === toGroup
      )
        continue
      connections.push({ id: net.id, from, to })
    }
  }
  return connections
}
