import {
  COMPONENT_DEFINITIONS,
  COMPONENT_INDEX,
  getBoardPinout,
  getMcuPinSpec,
  type PinEndpoint,
  type Project,
} from '@circuitforge/netlist'
import { canConnect, type Catalog } from '@circuitforge/validation'
import { type FC, memo } from 'react'
import { formatComponentName, formatPinLabel } from '@/features/nexo/spanishLabels'
import { computeSmartTooltipPosition, type PinScreenPoint, type RectBox } from './pinTooltipLayout'
import './PinTooltip.css'

const TOOLTIP_CATALOG: Catalog = new Map(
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

export interface PinTooltipProps {
  readonly project: Project | null
  readonly hoveredPin: PinEndpoint | null
  readonly screenPos: PinScreenPoint | null
  readonly pendingWiring?: PinEndpoint | null
  readonly compatibility?: { allowed: boolean; reason?: string } | null
}

function collectEditorObstacles(): RectBox[] {
  if (typeof document === 'undefined') return []
  const selectors = ['.cf-cad-header', '.cf-tool-rail', '.cf-dock-left', '.cf-dock-right', '.cf-statusbar']
  const boxes: RectBox[] = []
  for (const sel of selectors) {
    const el = document.querySelector(sel)
    if (!el) continue
    const r = el.getBoundingClientRect()
    if (r.width > 0 && r.height > 0) {
      boxes.push({ left: r.left, top: r.top, right: r.right, bottom: r.bottom })
    }
  }
  return boxes
}

const PinTooltipComponent: FC<PinTooltipProps> = ({
  project,
  hoveredPin,
  screenPos,
  pendingWiring,
  compatibility,
}) => {
  if (!project || !hoveredPin || !screenPos) return null

  const comp = project.components.find((c) => c.id === hoveredPin.componentId)
  if (!comp) return null

  const mcuSpec = getMcuPinSpec(comp.typeId, hoveredPin.pinId)
  const board = getBoardPinout(comp.typeId)
  const def = COMPONENT_INDEX.get(comp.typeId)
  const pinRef = comp.pins.find((p) => p.pinId === hoveredPin.pinId)
  const wireCount = (project.wires ?? []).filter(
    (w) =>
      (w.from.componentId === hoveredPin.componentId && w.from.pinId === hoveredPin.pinId) ||
      (w.to.componentId === hoveredPin.componentId && w.to.pinId === hoveredPin.pinId),
  ).length

  const title = mcuSpec?.name ?? formatPinLabel(hoveredPin.pinId)
  const subtitle = board
    ? `${board.boardName} · ${mcuSpec?.direction === 'input' ? 'Solo entrada' : mcuSpec?.type === 'power' ? 'Alimentación' : mcuSpec?.type === 'ground' ? 'Tierra común' : 'Entrada / Salida'}`
    : `${formatComponentName(comp)} · ${def?.name ?? comp.typeId}`
  const voltageBadge = mcuSpec
    ? mcuSpec.type === 'ground'
      ? '0 V'
      : `${mcuSpec.voltage.nominal} V`
    : pinRef?.type === 'gnd'
      ? '0 V'
      : pinRef?.type === 'power'
        ? '+V'
        : 'Señal'
  const capabilities = mcuSpec?.capabilities.slice(0, 4) ?? [
    pinRef?.type === 'passive' ? 'Terminal pasivo' : pinRef?.type === 'gnd' ? 'Referencia GND' : 'Terminal eléctrico',
  ]
  const restriction = mcuSpec?.restrictions?.[0]

  const viewport =
    typeof window !== 'undefined'
      ? { width: window.innerWidth, height: window.innerHeight }
      : { width: 1440, height: 900 }
  const pos = computeSmartTooltipPosition(
    screenPos,
    { width: 248, height: restriction ? 168 : 138 },
    viewport,
    collectEditorObstacles(),
  )

  const isTargetOfWiring =
    Boolean(pendingWiring) &&
    (pendingWiring?.componentId !== hoveredPin.componentId || pendingWiring?.pinId !== hoveredPin.pinId)

  const resolvedCompatibility =
    compatibility ??
    (isTargetOfWiring && pendingWiring
      ? (() => {
          const check = canConnect(project, pendingWiring, hoveredPin, TOOLTIP_CATALOG)
          return { allowed: check.allowed, reason: check.violation?.message }
        })()
      : null)

  return (
    <aside
      className="cf-pin-tooltip"
      role="status"
      aria-label={`Información de ${title}`}
      style={{ left: `${pos.left}px`, top: `${pos.top}px` }}
      data-placement={pos.placement}
    >
      <div className="cf-pin-tooltip__head">
        <span className="cf-pin-tooltip__title">{title}</span>
        <span className="cf-pin-tooltip__volt">{voltageBadge}</span>
      </div>
      <p className="cf-pin-tooltip__sub">{subtitle}</p>
      <div className="cf-pin-tooltip__caps">
        {capabilities.map((cap) => (
          <span key={cap} className="cf-pin-tooltip__cap">
            {cap}
          </span>
        ))}
      </div>
      {restriction && <p className="cf-pin-tooltip__warn">{restriction}</p>}
      {isTargetOfWiring && resolvedCompatibility && (
        <p className={`cf-pin-tooltip__compat ${resolvedCompatibility.allowed ? 'is-ok' : 'is-bad'}`}>
          {resolvedCompatibility.allowed
            ? '✓ Destino válido para conexión'
            : `✕ Incompatible: ${resolvedCompatibility.reason ?? 'conexión no permitida'}`}
        </p>
      )}
      <div className="cf-pin-tooltip__foot">
        <span>{wireCount > 0 ? `Estado: ${wireCount} ${wireCount === 1 ? 'conexión' : 'conexiones'}` : 'Estado: Sin conectar'}</span>
        <span>{comp.id}</span>
      </div>
    </aside>
  )
}

export const PinTooltip = memo(PinTooltipComponent)
