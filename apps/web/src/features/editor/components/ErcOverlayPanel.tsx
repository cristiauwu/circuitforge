import type { Project } from '@circuitforge/netlist'
import type { Violation } from '@circuitforge/validation'
import type React from 'react'
import { memo, useEffect, useMemo, useRef, useState } from 'react'
import { formatComponentName } from '@/features/nexo/spanishLabels'
import { useSimulationStore } from '@/features/simulation/useSimulationStore'
import { ProgressRing } from '@/ui/soft/SoftPrimitives'
import {
  IconErrorOctagon,
  IconLocateTarget,
  IconShieldCheck,
  IconWarningTriangle,
} from '@/ui/TechnicalIcons'
import './ErcOverlayPanel.css'

export interface ErcOverlayPanelProps {
  open: boolean
  onClose: (restoreFocus?: boolean) => void
  violations: readonly Violation[]
  project: Project | null
  selectedId: string | null
  onLocateComponent: (componentId: string) => void
  triggerRef?: React.RefObject<HTMLElement | null>
}

const RULE_TITLES: Record<Violation['rule'], string> = {
  'V-1': 'Cortocircuito de alimentación',
  'V-2': 'Incompatibilidad de terminales',
  'V-3': 'Conexión o terminal flotante',
  'V-4': 'Polaridad invertida',
  'V-5': 'Circuito incompleto',
  'V-6': 'Sobretensión detectada',
}

const RULE_ADVICE: Record<Violation['rule'], string> = {
  'V-1': 'Separa VCC y GND o intercala una carga/resistencia limitadora entre ambos nodos.',
  'V-2': 'Conecta este terminal únicamente con pines compatibles según su rol eléctrico.',
  'V-3': 'Completa la conexión hacia un nodo activo o desconecta el cable suelto.',
  'V-4': 'Invierte la orientación del componente polarizado (ánodo hacia mayor potencial, cátodo hacia GND).',
  'V-5': 'Conecta los terminales requeridos faltantes para cerrar el lazo de corriente.',
  'V-6': 'Reduce la tensión de la fuente o añade un divisor/regulador para no superar el límite.',
}

function resolveTargetComponent(v: Violation, project: Project | null): string | null {
  if (v.componentId) return v.componentId
  if (!v.netId || !project) return null
  const net = project.nets.find((n) => n.id === v.netId)
  return net?.pins[0]?.componentId ?? null
}

const ErcOverlayPanelComponent: React.FC<ErcOverlayPanelProps> = ({
  open,
  onClose,
  violations,
  project,
  selectedId,
  onLocateComponent,
  triggerRef,
}) => {
  const [filter, setFilter] = useState<'all' | 'error' | 'warning'>('all')
  const [activeIndex, setActiveIndex] = useState<number | null>(null)
  const panelRef = useRef<HTMLElement | null>(null)
  const closeBtnRef = useRef<HTMLButtonElement | null>(null)
  const wasOpenRef = useRef(false)

  useEffect(() => {
    if (open && !wasOpenRef.current) {
      wasOpenRef.current = true
      setActiveIndex(null)
      requestAnimationFrame(() => {
        closeBtnRef.current?.focus({ preventScroll: true })
      })
    } else if (!open && wasOpenRef.current) {
      wasOpenRef.current = false
      requestAnimationFrame(() => {
        triggerRef?.current?.focus({ preventScroll: true })
      })
    }
  }, [open, triggerRef])

  const isSimRunning = useSimulationStore((s) => s.isRunning)
  const simError = useSimulationStore((s) => s.error)
  const metrics = useSimulationStore((s) => s.metrics)
  const liveMetrics = isSimRunning && !simError

  const { errors, warnings, ordered } = useMemo(() => {
    const errs = violations.filter((v) => v.severity === 'error')
    const warns = violations.filter((v) => v.severity === 'warning')
    const sorted = [...errs, ...warns]
    const visible =
      filter === 'all' ? sorted : sorted.filter((v) => v.severity === filter)
    return { errors: errs.length, warnings: warns.length, ordered: visible }
  }, [violations, filter])

  if (!open) return null

  const handlePanelKeyDown = (e: React.KeyboardEvent<HTMLElement>) => {
    if (e.key === 'Escape') {
      e.preventDefault()
      e.stopPropagation()
      onClose(true)
      return
    }
    if (e.key !== 'Tab' || !panelRef.current) return
    const focusables = panelRef.current.querySelectorAll<HTMLElement>(
      'button:not(:disabled), [href], input, select, textarea, [tabindex]:not([tabindex="-1"])',
    )
    if (focusables.length === 0) return
    const first = focusables[0]
    const last = focusables[focusables.length - 1]
    if (!first || !last) return
    if (e.shiftKey && document.activeElement === first) {
      e.preventDefault()
      last.focus()
    } else if (!e.shiftKey && document.activeElement === last) {
      e.preventDefault()
      first.focus()
    }
  }

  return (
    <div
      className="cf-erc-backdrop"
      onPointerDown={(e) => {
        if (e.target === e.currentTarget) {
          e.stopPropagation()
          onClose(true)
        }
      }}
    >
      <section
        id="erc-overlay-panel"
        ref={panelRef}
        className="cf-erc-panel"
        role="dialog"
        aria-modal="true"
        aria-labelledby="erc-overlay-title"
        aria-describedby="erc-overlay-desc"
        onKeyDown={handlePanelKeyDown}
      >
        <header className="cf-erc-header">
          <div>
            <h2 id="erc-overlay-title">Verificación Eléctrica (ERC)</h2>
            <p id="erc-overlay-desc">
              Análisis continuo de reglas V-1..V-6 sobre el circuito actual.
            </p>
          </div>
          <button
            ref={closeBtnRef}
            type="button"
            className="nx-button nx-button-ghost cf-btn--icon"
            aria-label="Cerrar panel ERC"
            title="Cerrar (Esc)"
            onClick={() => onClose(true)}
          >
            ×
          </button>
        </header>

        <div className="cf-erc-summary">
          <div className="cf-erc-pills">
            <span className="cf-erc-stat is-error">
              <IconErrorOctagon size={13} />
              {errors} {errors === 1 ? 'Error' : 'Errores'}
            </span>
            <span className="cf-erc-stat is-warn">
              <IconWarningTriangle size={13} />
              {warnings} {warnings === 1 ? 'Advertencia' : 'Advertencias'}
            </span>
          </div>

          {violations.length > 0 && (
            <fieldset
              className="cf-erc-filters"
              aria-label="Filtrar por severidad"
              style={{ border: 0, margin: 0, padding: 0 }}
            >
              <button
                type="button"
                className={`cf-erc-filter${filter === 'all' ? ' is-active' : ''}`}
                onClick={() => setFilter('all')}
              >
                Todas ({violations.length})
              </button>
              <button
                type="button"
                className={`cf-erc-filter${filter === 'error' ? ' is-active' : ''}`}
                onClick={() => setFilter('error')}
              >
                Errores ({errors})
              </button>
              <button
                type="button"
                className={`cf-erc-filter${filter === 'warning' ? ' is-active' : ''}`}
                onClick={() => setFilter('warning')}
              >
                Avisos ({warnings})
              </button>
            </fieldset>
          )}
        </div>

        <div className="cf-erc-body">
          <div
            style={{
              display: 'grid',
              gridTemplateColumns: 'auto repeat(4, minmax(0, 1fr))',
              alignItems: 'center',
              gap: '10px',
              marginBottom: '12px',
              padding: '10px 12px',
              borderRadius: '14px',
              background: '#f7f8f6',
              border: '1px solid rgba(255, 255, 255, 0.9)',
              fontSize: '12px',
            }}
          >
            <ProgressRing
              value={violations.length === 0 ? 100 : Math.max(15, 100 - violations.length * 18)}
              size={46}
              tone={errors > 0 ? 'petrol' : 'teal'}
              label={`Salud eléctrica del circuito: ${violations.length === 0 ? '100%' : `${Math.max(15, 100 - violations.length * 18)}%`}`}
            />
            <div>
              <small style={{ display: 'block', color: '#52565d', fontSize: '10px', fontWeight: 700 }}>
                VOLTAJE
              </small>
              <strong>{(liveMetrics ? metrics.mainVoltage : 0).toFixed(2)} V</strong>
            </div>
            <div>
              <small style={{ display: 'block', color: '#52565d', fontSize: '10px', fontWeight: 700 }}>
                CORRIENTE
              </small>
              <strong>{(liveMetrics ? metrics.totalCurrentA * 1000 : 0).toFixed(2)} mA</strong>
            </div>
            <div>
              <small style={{ display: 'block', color: '#52565d', fontSize: '10px', fontWeight: 700 }}>
                POTENCIA
              </small>
              <strong>{(liveMetrics ? metrics.totalPowerW * 1000 : 0).toFixed(2)} mW</strong>
            </div>
            <div>
              <small style={{ display: 'block', color: '#52565d', fontSize: '10px', fontWeight: 700 }}>
                CONEXIONES
              </small>
              <strong>
                {(project?.wires ?? []).length} cables · {project?.nets.length ?? 0} redes
              </strong>
            </div>
          </div>

          {violations.length === 0 ? (
            <div className="cf-erc-empty" role="status">
              <span className="cf-erc-empty-icon">
                <IconShieldCheck size={20} />
              </span>
              <div>
                <strong>Circuito válido — sin incidencias</strong>
                <p>
                  Se cumplen todas las reglas ERC: continuidad (V-3), polaridad (V-4),
                  cortocircuitos (V-1) y límites de tensión (V-6).
                </p>
              </div>
            </div>
          ) : ordered.length === 0 ? (
            <p className="cf-erc-none">No hay incidencias en el filtro seleccionado.</p>
          ) : (
            <ul className="cf-erc-list">
              {ordered.map((v, idx) => {
                const targetComp = resolveTargetComponent(v, project)
                const compObj = targetComp
                  ? project?.components.find((c) => c.id === targetComp)
                  : undefined
                const targetName = targetComp
                  ? formatComponentName(compObj, targetComp)
                  : null
                const compObjById = v.componentId
                  ? project?.components.find((c) => c.id === v.componentId)
                  : undefined
                const componentLabel = v.componentId
                  ? formatComponentName(compObjById, v.componentId)
                  : null
                const isSelected = activeIndex === idx || (targetComp !== null && selectedId === targetComp)
                return (
                  <li
                    key={`${v.rule}-${v.componentId ?? v.netId ?? idx}`}
                    className={`cf-erc-card is-${v.severity}${isSelected ? ' is-selected' : ''}`}
                  >
                    <div className="cf-erc-card-top">
                      <span className={`cf-erc-rule-badge is-${v.severity}`}>
                        {v.severity === 'error' ? (
                          <IconErrorOctagon size={12} />
                        ) : (
                          <IconWarningTriangle size={12} />
                        )}
                        {v.rule}
                      </span>
                      <strong className="cf-erc-rule-title">{RULE_TITLES[v.rule]}</strong>
                      <span className="cf-erc-severity-tag">
                        {v.severity === 'error' ? 'Error' : 'Advertencia'}
                      </span>
                    </div>

                    <p className="cf-erc-message">{v.message}</p>

                    {(componentLabel || v.netId) && (
                      <div className="cf-erc-targets">
                        {componentLabel && <span className="cf-erc-chip">Pieza: {componentLabel}</span>}
                        {v.netId && <span className="cf-erc-chip">Conexión del circuito</span>}
                      </div>
                    )}

                    <p className="cf-erc-advice">
                      <strong>Recomendación:</strong> {RULE_ADVICE[v.rule]}
                    </p>

                    {targetComp && targetName && (
                      <div className="cf-erc-card-actions">
                        <button
                          type="button"
                          className="nx-button nx-button-secondary cf-btn--compact"
                          onClick={() => {
                            setActiveIndex(idx)
                            onLocateComponent(targetComp)
                          }}
                        >
                          <IconLocateTarget size={13} />
                          <span>Enfocar {targetName} en lienzo</span>
                        </button>
                      </div>
                    )}
                  </li>
                )
              })}
            </ul>
          )}
        </div>
      </section>
    </div>
  )
}

export const ErcOverlayPanel = memo(ErcOverlayPanelComponent)
