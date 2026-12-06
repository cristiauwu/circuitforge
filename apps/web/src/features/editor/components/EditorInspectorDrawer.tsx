import {
  BREADBOARD_TYPE_ID,
  COMPONENT_INDEX,
  type Component,
  type PinEndpoint,
  type PinType,
  type Project,
} from '@circuitforge/netlist'
import { type FC, memo, type RefObject, useEffect, useMemo, useState } from 'react'
import type { ProjectController } from '@/features/nexo/projectController'
import {
  formatComponentName,
  formatEndpointLabel,
  formatPinLabel,
} from '@/features/nexo/spanishLabels'
import { CATALOG_INDEX, CATEGORY_LABELS, type CatalogFixture } from '@/lib/fixtures/components'
import { CodeWorkbenchPanel, ExpandIcon } from './CodeWorkbenchPanel'
import './EditorInspectorDrawer.css'

export type InspectorSectionTab = 'resumen' | 'pines' | 'ficha'

export interface EditorInspectorDrawerProps {
  toolsOpen: boolean
  onClose: () => void
  toolsRef: RefObject<HTMLElement | null>
  tool: 'part' | 'project'
  onToolChange: (tool: 'part' | 'project') => void
  selected: Component | null
  fixture?: CatalogFixture | undefined
  inspectedCatalogTypeId?: string | null | undefined
  onStartCatalogPlacement?: ((typeId: string) => void) | undefined
  project: Project | null
  controller: ProjectController | null | undefined
  setMessage: (msg: string) => void
  snapshotPendingWiring?: { componentId: string; pinId: string } | null | undefined
  onPin: (endpoint: PinEndpoint) => void
  notes: string
  onNotesChange: (notes: string) => void
  windowWidth: number
  onWireRemove: (wireId: string) => void
  isSimRunning?: boolean | undefined
  simError?: string | null | undefined
  onToggleSim?: (() => void) | undefined
  onOpenComponentConfig?: ((componentId: string) => void) | undefined
}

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

const EditorInspectorDrawerComponent: FC<EditorInspectorDrawerProps> = ({
  toolsOpen,
  toolsRef,
  selected,
  fixture,
  inspectedCatalogTypeId,
  project,
  controller,
  setMessage,
  snapshotPendingWiring,
  onPin,
  isSimRunning = false,
  simError = null,
  onToggleSim,
  onOpenComponentConfig,
}) => {
  const [activeTab, setActiveTab] = useState<InspectorSectionTab>('resumen')
  const [expandedPane, setExpandedPane] = useState<'none' | 'top' | 'try'>('none')
  const [activeSpecCompId, setActiveSpecCompId] = useState<string | null>(null)

  const components = project?.components ?? []
  const catalogFixture =
    !selected && inspectedCatalogTypeId ? CATALOG_INDEX.get(inspectedCatalogTypeId) : undefined
  const activeFixture = fixture ?? catalogFixture

  const specComponents = useMemo(
    () => components.filter((c) => c.typeId !== BREADBOARD_TYPE_ID),
    [components],
  )

  const resolvedSpecComp = useMemo(() => {
    if (selected && selected.typeId !== BREADBOARD_TYPE_ID) {
      const exact = specComponents.find((c) => c.id === activeSpecCompId)
      return exact ?? selected
    }
    return (
      specComponents.find((c) => c.id === activeSpecCompId) ??
      specComponents[0] ??
      components[0] ??
      null
    )
  }, [activeSpecCompId, components, selected, specComponents])

  useEffect(() => {
    if (selected) setActiveSpecCompId(selected.id)
  }, [selected])

  const toggleExpand = (target: 'top' | 'try') => {
    setExpandedPane((prev) => (prev === target ? 'none' : target))
  }

  const specDef = resolvedSpecComp ? COMPONENT_INDEX.get(resolvedSpecComp.typeId) : undefined
  const specFixture = resolvedSpecComp ? CATALOG_INDEX.get(resolvedSpecComp.typeId) : undefined

  const pinTargets = selected ? [selected] : components.slice(0, 4)

  return (
    <aside
      id="editor-tools"
      ref={toolsRef as RefObject<HTMLElement>}
      tabIndex={-1}
      className="nx-editor-tools cf-insp"
      data-open={toolsOpen}
      aria-label="Inspector del circuito y pruebas ESP32"
    >
      {expandedPane !== 'try' && (
        <div className="cf-insp-tabs" role="tablist" aria-label="Secciones del inspector">
          <button
            type="button"
            role="tab"
            className="cf-insp-tab"
            aria-selected={activeTab === 'resumen'}
            onClick={() => setActiveTab('resumen')}
          >
            Resumen
          </button>
          <button
            type="button"
            role="tab"
            className="cf-insp-tab"
            aria-selected={activeTab === 'pines'}
            onClick={() => setActiveTab('pines')}
          >
            Pines
          </button>
          <button
            type="button"
            role="tab"
            className="cf-insp-tab"
            aria-selected={activeTab === 'ficha'}
            onClick={() => setActiveTab('ficha')}
          >
            Ficha Técnica
          </button>
        </div>
      )}

      <div
        className={`cf-insp-top${expandedPane === 'top' ? ' is-expanded' : ''}${expandedPane === 'try' ? ' is-collapsed' : ''}`}
      >
        <div className="cf-insp-head-row">
          <h2 className="cf-insp-title">
            {activeTab === 'resumen' &&
              (selected
                ? formatComponentName(selected)
                : activeFixture
                  ? activeFixture.name
                  : 'Componentes en el editor')}
            {activeTab === 'pines' && 'Distribución de pines'}
            {activeTab === 'ficha' && 'Ficha técnica'}
          </h2>
          <button
            type="button"
            className="cf-insp-icon-btn"
            aria-label={expandedPane === 'top' ? 'Restaurar altura' : 'Expandir sección'}
            title={expandedPane === 'top' ? 'Restaurar' : 'Expandir'}
            onClick={() => toggleExpand('top')}
          >
            <ExpandIcon />
          </button>
        </div>

        {activeTab === 'resumen' && (
          <>
            <p className="cf-insp-desc">
              {components.length === 0
                ? 'Aún no hay piezas en la mesa. Agrega componentes desde el catálogo para inspeccionar su función y ajustar sus parámetros.'
                : `Hay ${components.length} componente${components.length === 1 ? '' : 's'} y ${(project?.wires ?? []).length} cable${(project?.wires ?? []).length === 1 ? '' : 's'} en el circuito. Pulsa cualquier pieza para abrir sus ajustes en el panel izquierdo.`}
            </p>

            {components.length > 0 && (
              <div className="cf-insp-summary-list">
                {components.map((comp) => {
                  const fix = CATALOG_INDEX.get(comp.typeId)
                  return (
                    <button
                      key={comp.id}
                      type="button"
                      className={`cf-insp-summary-item${selected?.id === comp.id ? ' is-selected' : ''}`}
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
        )}

        {activeTab === 'pines' && (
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
        )}

        {activeTab === 'ficha' && (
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
                      onClick={() => setActiveSpecCompId(comp.id)}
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
        )}
      </div>

      <CodeWorkbenchPanel
        components={components}
        isExpanded={expandedPane === 'try'}
        isCollapsed={expandedPane === 'top'}
        onToggleExpand={() => toggleExpand('try')}
        isSimRunning={isSimRunning}
        simError={simError}
        onToggleSim={onToggleSim}
        setMessage={setMessage}
      />
    </aside>
  )
}

export const EditorInspectorDrawer = memo(EditorInspectorDrawerComponent)
