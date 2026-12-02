import {
  BREADBOARD_TYPE_ID,
  COMPONENT_INDEX,
  type Component,
  type PinEndpoint,
  type PinType,
  type Project,
} from '@circuitforge/netlist'
import { type FC, memo, type RefObject, useEffect, useMemo, useRef, useState } from 'react'
import type { ProjectController } from '@/features/nexo/projectController'
import { useNexoSession } from '@/features/nexo/session'
import {
  formatComponentName,
  formatEndpointLabel,
  formatPinLabel,
} from '@/features/nexo/spanishLabels'
import { CATALOG_INDEX, CATEGORY_LABELS, type CatalogFixture } from '@/lib/fixtures/components'
import { useSimulationStore } from '@/features/simulation/useSimulationStore'
import { highlightCpp } from './cppHighlight'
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

function ExpandIcon() {
  return (
    <svg viewBox="0 0 16 16" width="13" height="13" fill="none" stroke="currentColor" strokeWidth="1.6" aria-hidden="true">
      <path d="M5.5 2.5H2.5v3M10.5 2.5h3v3M5.5 13.5H2.5v-3M10.5 13.5h3v-3" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  )
}

function CopyIcon({ copied }: { copied: boolean }) {
  if (copied) {
    return (
      <svg viewBox="0 0 16 16" width="13" height="13" fill="none" stroke="var(--cf-accent, #075c66)" strokeWidth="2" aria-hidden="true">
        <path d="M3.5 8.5 6.5 11.5 12.5 4.5" strokeLinecap="round" strokeLinejoin="round" />
      </svg>
    )
  }
  return (
    <svg viewBox="0 0 16 16" width="13" height="13" fill="none" stroke="currentColor" strokeWidth="1.6" aria-hidden="true">
      <rect x="5.5" y="5.5" width="8" height="8" rx="1.5" />
      <path d="M10.5 5.5V3.5a1 1 0 0 0-1-1h-6a1 1 0 0 0-1 1v6a1 1 0 0 0 1 1h2" />
    </svg>
  )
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
  const code = useNexoSession((s) => s.code)
  const setCode = useNexoSession((s) => s.setCode)
  const [activeTab, setActiveTab] = useState<InspectorSectionTab>('resumen')
  const [expandedPane, setExpandedPane] = useState<'none' | 'top' | 'try'>('none')
  const [activeSpecCompId, setActiveSpecCompId] = useState<string | null>(null)
  const [copied, setCopied] = useState(false)
  const [codeWarning, setCodeWarning] = useState<string | null>(null)
  const [serialVisible, setSerialVisible] = useState(false)
  const [serialPhase, setSerialPhase] = useState<'idle' | 'uploading' | 'running'>('idle')
  const linesRef = useRef<HTMLPreElement>(null)
  const highlightRef = useRef<HTMLPreElement>(null)
  const storeSerialLines = useSimulationStore((s) => s.serialLines)
  const compileErrors = useSimulationStore((s) => s.compileErrors)
  const verifyCode = useSimulationStore((s) => s.verifyCode)
  const serialLines = useMemo(() => {
    if (compileErrors.length > 0) {
      return compileErrors.map((e) => `[COMPILACIÓN L${e.line}] ${e.message}`)
    }
    if (simError) {
      return [...storeSerialLines, `[ERROR] ${simError}`]
    }
    return [...storeSerialLines]
  }, [compileErrors, simError, storeSerialLines])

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

  useEffect(() => {
    if (compileErrors.length > 0) {
      setSerialVisible(true)
      setSerialPhase('idle')
      return
    }
    if (!isSimRunning) {
      setSerialPhase('idle')
      return
    }
    setSerialVisible(true)
    setSerialPhase('running')
  }, [compileErrors.length, isSimRunning])

  const codeLineCount = useMemo(() => Math.max(8, code.split('\n').length), [code])

  const handleCopyCode = async () => {
    try {
      await navigator.clipboard.writeText(code)
      setCopied(true)
      window.setTimeout(() => setCopied(false), 1400)
    } catch {
      setMessage('No se pudo copiar el código.')
    }
  }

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

      <section
        className={`cf-insp-try${expandedPane === 'try' ? ' is-expanded' : ''}${expandedPane === 'top' ? ' is-collapsed' : ''}`}
        aria-label="Probar componentes y monitor serial"
      >
        <div className="cf-insp-try-head">
          <span className="cf-insp-try-title">Probar componentes</span>
          <div className="cf-insp-try-actions">
            <button
              type="button"
              className="cf-insp-icon-btn"
              aria-label={expandedPane === 'try' ? 'Restaurar editor' : 'Expandir editor'}
              title={expandedPane === 'try' ? 'Restaurar' : 'Expandir'}
              onClick={() => toggleExpand('try')}
            >
              <ExpandIcon />
            </button>
            <button
              type="button"
              className="cf-insp-icon-btn"
              aria-label="Verificar código C++"
              title="Verificar sintaxis del código"
              onClick={() => {
                const res = verifyCode(code)
                if (res.ok) {
                  setCodeWarning(null)
                  setMessage('Código C++ verificado sin errores de sintaxis.')
                } else {
                  const errMsg = `Línea ${res.errors[0]?.line ?? 1}: ${res.errors[0]?.message ?? 'Error de compilación'}`
                  setCodeWarning(errMsg)
                  setMessage(errMsg)
                }
              }}
            >
              ✓
            </button>
            <button
              type="button"
              className="cf-insp-icon-btn"
              aria-label="Cargar código a dispositivo físico USB"
              title="Cargar a placa física (USB / Web Serial)"
              onClick={() => {
                const mcu = components.find((c) => c.typeId === 'esp32' || c.typeId === 'arduino_uno')
                const mcuTypeId = mcu?.typeId ?? 'esp32'
                void import('@/features/hardware/hardwareUpload').then(({ uploadFirmwareToHardware }) =>
                  uploadFirmwareToHardware({
                    mcuTypeId,
                    code,
                    onProgress: (_stage, msg) => setMessage(msg),
                  }).then((res) => {
                    if (!res.ok) setCodeWarning(res.message)
                    else setCodeWarning(null)
                    setMessage(res.message)
                  }),
                )
              }}
            >
              ⇪
            </button>
            <button
              type="button"
              className="cf-insp-icon-btn"
              aria-label="Copiar código"
              title="Copiar código"
              onClick={() => void handleCopyCode()}
            >
              <CopyIcon copied={copied} />
            </button>
            {onToggleSim && (
              <button
                type="button"
                className={`cf-play-orange${isSimRunning ? ' is-running' : ''}`}
                onClick={() => {
                  if (!isSimRunning && !code.trim()) {
                    const msg = 'Falta código para compilación. Escribe un sketch antes de ejecutar.'
                    setCodeWarning(msg)
                    setMessage(msg)
                    return
                  }
                  setCodeWarning(null)
                  onToggleSim()
                }}
                aria-pressed={isSimRunning}
                aria-label={isSimRunning ? 'Detener programa' : 'Cargar y ejecutar en ESP32'}
                title={isSimRunning ? 'Detener (F5)' : 'Cargar código y ejecutar (F5)'}
              >
                {isSimRunning ? '■' : '▶'}
              </button>
            )}
          </div>
        </div>

        {codeWarning && (
          <div className="cf-insp-code-alert" role="alert">
            {codeWarning}
          </div>
        )}

        <div className="cf-insp-code-wrap">
          <pre ref={linesRef} className="cf-insp-lines" aria-hidden="true" style={{ margin: 0 }}>
            {Array.from({ length: codeLineCount }, (_, idx) => idx + 1).join('\n')}
          </pre>
          <div className="cf-insp-code-stage">
            <pre ref={highlightRef} className="cf-insp-highlight" aria-hidden="true">
              {highlightCpp(code)}
              {code.endsWith('\n') ? ' ' : ''}
            </pre>
            <textarea
              className="cf-insp-textarea"
              aria-label="Código para probar componentes en ESP32"
              value={code}
              onScroll={(e) => {
                if (linesRef.current) linesRef.current.scrollTop = e.currentTarget.scrollTop
                if (highlightRef.current) {
                  highlightRef.current.scrollTop = e.currentTarget.scrollTop
                  highlightRef.current.scrollLeft = e.currentTarget.scrollLeft
                }
              }}
              onChange={(e) => {
                useNexoSession.getState().continueWork()
                if (codeWarning && e.target.value.trim()) setCodeWarning(null)
                setCode(e.target.value)
              }}
              spellCheck={false}
            />
          </div>
        </div>

        {serialVisible && (
          <section className="cf-insp-serial" aria-label="Monitor serie">
            <div className="cf-insp-serial-head">
              <span className="cf-insp-serial-status">
                <span
                  className={`cf-insp-serial-dot${serialPhase === 'uploading' ? ' is-uploading' : serialPhase === 'running' ? ' is-running' : ''}`}
                  aria-hidden="true"
                />
                <span>
                  Monitor serie ·{' '}
                  {serialPhase === 'uploading'
                    ? 'Subiendo'
                    : serialPhase === 'running'
                      ? 'En marcha'
                      : 'Detenido'}
                </span>
              </span>
              <button
                type="button"
                className="cf-insp-icon-btn"
                style={{ width: '20px', height: '20px', fontSize: '11px' }}
                aria-label="Cerrar monitor serie"
                onClick={() => setSerialVisible(false)}
              >
                ✕
              </button>
            </div>
            <pre className="cf-insp-serial-log" role="log" aria-live="polite" style={{ margin: 0 }}>
              {serialLines.join('\n')}
            </pre>
          </section>
        )}
      </section>
    </aside>
  )
}

export const EditorInspectorDrawer = memo(EditorInspectorDrawerComponent)
