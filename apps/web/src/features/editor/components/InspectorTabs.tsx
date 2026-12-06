import {
  COMPONENT_INDEX,
  type Component,
  type PinEndpoint,
  type PinType,
  type Project,
} from '@circuitforge/netlist'
import type { FC } from 'react'
import type { ProjectController } from '@/features/nexo/projectController'
import {
  formatComponentName,
  formatEndpointLabel,
  formatPinLabel,
} from '@/features/nexo/spanishLabels'
import { CATALOG_INDEX, CATEGORY_LABELS } from '@/lib/fixtures/components'

function describePinRole(type: PinType, pinId: string): string {
  if (pinId === 'positive') return 'Entrega energía positiva (+V) al circuito'
  if (pinId === 'negative' || pinId === 'gnd' || type === 'gnd') return 'Referencia negativa / tierra (0 V)'
  if (pinId === 'anode') return 'Entrada positiva (+) del diodo o LED'
  if (pinId === 'cathode') return 'Salida (−) hacia resistencia o tierra'
  if (type === 'power') return 'Suministra alimentación positiva'
  if (type === 'passive') return 'Permite el paso de corriente en la rama'
  if (type === 'analog') return 'Lee o entrega señal analógica variable'
  if (type === 'pwm') return 'Señal modulada (PWM) para brillo o motor'
  return 'Entrada o salida de señal digital'
}

function findPinConnection(
  project: Project | null,
  componentId: string,
  pinId: string,
): string {
  if (!project) return 'Sin conexión'
  const wire = (project.wires ?? []).find(
    (w) =>
      (w.from.componentId === componentId && w.from.pinId === pinId) ||
      (w.to.componentId === componentId && w.to.pinId === pinId),
  )
  if (wire) {
    const other =
      wire.from.componentId === componentId && wire.from.pinId === pinId ? wire.to : wire.from
    return formatEndpointLabel(project, other)
  }
  const comp = project.components.find((c) => c.id === componentId)
  const pin = comp?.pins.find((p) => p.pinId === pinId)
  return pin?.netId ? `Conectado en red ${pin.netId}` : 'Sin conexión'
}

export interface InspectorSummaryTabProps {
  components: Component[]
  wireCount: number
  selectedId: string | null
  controller: ProjectController | null | undefined
  onOpenComponentConfig?: ((componentId: string) => void) | undefined
}

export const InspectorSummaryTab: FC<InspectorSummaryTabProps> = ({
  components,
  wireCount,
  selectedId,
  controller,
  onOpenComponentConfig,
}) => (
  <>
    <p className="cf-insp-desc">
      {components.length === 0
        ? 'Aún no hay piezas en la mesa. Agrega componentes desde el catálogo para inspeccionar su función y ajustar sus parámetros.'
        : `Hay ${components.length} componente${components.length === 1 ? '' : 's'} y ${wireCount} cable${wireCount === 1 ? '' : 's'} en el circuito. Pulsa cualquier pieza para abrir sus ajustes en el panel izquierdo.`}
    </p>

    {components.length > 0 && (
      <div className="cf-insp-summary-list">
        {components.map((comp) => {
          const fix = CATALOG_INDEX.get(comp.typeId)
          return (
            <button
              key={comp.id}
              type="button"
              className={`cf-insp-summary-item${selectedId === comp.id ? ' is-selected' : ''}`}
              onClick={() => {
                if (onOpenComponentConfig) {
                  onOpenComponentConfig(comp.id)
                } else {
                  controller?.select(comp.id)
                }
              }}
            >
              <span className="cf-insp-summary-badge">{comp.id}</span>
              <span className="cf-insp-summary-text">
                <strong>{fix?.name ?? formatComponentName(comp)}</strong>
                <span>{fix?.description ?? `${comp.pins.length} terminales disponibles`}</span>
              </span>
            </button>
          )
        })}
      </div>
    )}
  </>
)

export interface InspectorPinsTabProps {
  project: Project | null
  pinTargets: Component[]
  snapshotPendingWiring?: { componentId: string; pinId: string } | null | undefined
  onPin: (endpoint: PinEndpoint) => void
}

export const InspectorPinsTab: FC<InspectorPinsTabProps> = ({
  project,
  pinTargets,
  snapshotPendingWiring,
  onPin,
}) => (
  <>
    <p className="cf-insp-desc">
      Conexiones distribuidas por pin. Haz clic en cualquier terminal para iniciar o completar un cable.
    </p>
    {pinTargets.length === 0 ? (
      <p className="cf-insp-desc">Coloca al menos un componente para ver su mapa de pines.</p>
    ) : (
      <div className="cf-insp-pin-table">
        <div className="cf-insp-pin-head">
          <span>Pin</span>
          <span>Se conecta a</span>
          <span>Qué hace</span>
        </div>
        {pinTargets.flatMap((comp) =>
          comp.pins.slice(0, 8).map((pin) => {
            const isPending =
              snapshotPendingWiring?.componentId === comp.id &&
              snapshotPendingWiring?.pinId === pin.pinId
            const dotClass =
              pin.type === 'power'
                ? ' is-power'
                : pin.type === 'gnd'
                  ? ' is-gnd'
                  : ''
            return (
              <div className="cf-insp-pin-row" key={`${comp.id}-${pin.pinId}`}>
                <button
                  type="button"
                  className={`cf-insp-pin-pill${isPending ? ' is-pending' : ''}`}
                  onClick={() => onPin({ componentId: comp.id, pinId: pin.pinId })}
                  title={`Cablear ${formatComponentName(comp)} · ${formatPinLabel(pin.pinId)}`}
                >
                  <span className={`cf-insp-dot${dotClass}`} aria-hidden="true" />
                  <span>
                    {pinTargets.length > 1
                      ? `${comp.id} · ${formatPinLabel(pin.pinId)}`
                      : formatPinLabel(pin.pinId)}
                  </span>
                </button>
                <span>{findPinConnection(project, comp.id, pin.pinId)}</span>
                <span>{describePinRole(pin.type, pin.pinId)}</span>
              </div>
            )
          }),
        )}
      </div>
    )}
  </>
)

export interface InspectorSpecTabProps {
  specComponents: Component[]
  resolvedSpecComp: Component | null
  onSelectSpecComp: (id: string) => void
}

export const InspectorSpecTab: FC<InspectorSpecTabProps> = ({
  specComponents,
  resolvedSpecComp,
  onSelectSpecComp,
}) => {
  const specDef = resolvedSpecComp ? COMPONENT_INDEX.get(resolvedSpecComp.typeId) : undefined
  const specFixture = resolvedSpecComp ? CATALOG_INDEX.get(resolvedSpecComp.typeId) : undefined

  return (
    <>
      {specComponents.length > 1 && (
        <fieldset
          className="cf-insp-spec-pills"
          aria-label="Seleccionar componente para ficha técnica"
          style={{ border: 0, margin: '0 0 12px', padding: 0 }}
        >
          {specComponents.map((comp) => {
            const fix = CATALOG_INDEX.get(comp.typeId)
            const isActive = resolvedSpecComp?.id === comp.id
            return (
              <button
                key={comp.id}
                type="button"
                className={`cf-insp-spec-pill${isActive ? ' is-active' : ''}`}
                onClick={() => onSelectSpecComp(comp.id)}
              >
                {fix?.name ?? comp.typeId} ({comp.id})
              </button>
            )
          })}
        </fieldset>
      )}

      {resolvedSpecComp && specDef ? (
        <>
          <p className="cf-insp-desc">
            {specFixture?.description ?? specDef.name}
          </p>
          <div className="cf-insp-spec-grid">
            <div className="cf-insp-spec-cell">
              <small>Componente</small>
              <span>{specFixture?.name ?? specDef.name}</span>
            </div>
            <div className="cf-insp-spec-cell">
              <small>Categoría</small>
              <span>{CATEGORY_LABELS[specDef.category] ?? specDef.category}</span>
            </div>
            <div className="cf-insp-spec-cell">
              <small>Terminales</small>
              <span>{resolvedSpecComp.pins.length} pines</span>
            </div>
            <div className="cf-insp-spec-cell">
              <small>Posición / Rotación</small>
              <span>
                ({Math.round(resolvedSpecComp.position.x)}, {Math.round(resolvedSpecComp.position.y)}) ·{' '}
                {resolvedSpecComp.position.rotation}°
              </span>
            </div>
            {Object.entries(resolvedSpecComp.params).map(([key, value]) => (
              <div className="cf-insp-spec-cell" key={key}>
                <small>{key}</small>
                <span>{String(value)}</span>
              </div>
            ))}
          </div>
        </>
      ) : (
        <p className="cf-insp-desc">
          Agrega componentes al lienzo para consultar su ficha técnica detallada.
        </p>
      )}
    </>
  )
}
