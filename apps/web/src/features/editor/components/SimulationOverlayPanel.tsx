import type { Component, Project } from '@circuitforge/netlist'
import type React from 'react'
import { memo, useEffect, useMemo, useRef } from 'react'
import { formatPinLabel } from '@/features/nexo/spanishLabels'
import {
  type SimulationState,
  useSimulationStore,
} from '@/features/simulation/useSimulationStore'
import { CATALOG_INDEX } from '@/lib/fixtures/components'
import {
  IconErrorOctagon,
  IconLocateTarget,
  IconShieldCheck,
} from '@/ui/TechnicalIcons'
import './ErcOverlayPanel.css'

export type SimulationSnapshotView = Pick<
  SimulationState,
  'isRunning' | 'isSolving' | 'result' | 'metrics' | 'error' | 'durationMs'
>

export interface SimulationOverlayPanelProps {
  open: boolean
  onClose: (restoreFocus?: boolean) => void
  project: Project | null
  selectedId: string | null
  onLocateComponent: (componentId: string) => void
  onToggleSimulation: () => void
  triggerRef?: React.RefObject<HTMLElement | null>
  snapshotOverride?: SimulationSnapshotView
}

function formatPower(watts: number): string {
  const abs = Math.abs(watts)
  if (abs < 1e-3) return `${(watts * 1e6).toFixed(1)} µW`
  if (abs < 1) return `${(watts * 1000).toFixed(1)} mW`
  return `${watts.toFixed(2)} W`
}

function formatCurrent(amperes: number): string {
  const abs = Math.abs(amperes)
  if (abs < 1e-3) return `${(amperes * 1e6).toFixed(1)} µA`
  if (abs < 1) return `${(amperes * 1000).toFixed(2)} mA`
  return `${amperes.toFixed(3)} A`
}

function getErrorAdvice(error: string): string {
  const lower = error.toLowerCase()
  if (lower.includes('gnd') || lower.includes('tierra')) {
    return 'Añade un componente Tierra (GND) o una fuente DC conectada al circuito para fijar la referencia de 0 V.'
  }
  if (lower.includes('corto') || lower.includes('singular') || lower.includes('flotante')) {
    return 'Revisa el panel ERC para detectar nodos flotantes, bucles abiertos o cortocircuitos entre fuentes.'
  }
  return 'Verifica las conexiones y valores de los componentes antes de volver a ejecutar la simulación.'
}

function getStatusLabel(sim: SimulationSnapshotView): string {
  if (sim.isSolving) return 'Calculando…'
  if (sim.error) return 'Error MNA'
  if (sim.isRunning) return 'En ejecución'
  if (sim.result) return 'Pausada'
  return 'Detenida'
}

function handleDialogKeyDown(
  e: React.KeyboardEvent<HTMLElement>,
  panelEl: HTMLElement | null,
  onClose: (restoreFocus?: boolean) => void,
) {
  if (e.key === 'Escape') {
    e.preventDefault()
    e.stopPropagation()
    onClose(true)
    return
  }
  if (e.key !== 'Tab' || !panelEl) return
  const focusables = panelEl.querySelectorAll<HTMLElement>(
    'button:not(:disabled), [href], input, select, textarea, [tabindex]:not([tabindex="-1"])',
  )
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

const SimulationComponentCard: React.FC<{
  comp: Component
  selected: boolean
  voltages: Readonly<Record<string, number>>
  currents: Readonly<Record<string, number>>
  power: Readonly<Record<string, number>>
  onLocate: (id: string) => void
}> = ({ comp, selected, voltages, currents, power, onLocate }) => {
  const componentPower = power[comp.id]
  const currentKey = Object.keys(currents).find((k) => k.startsWith(comp.id))
  const componentCurrent = currentKey ? currents[currentKey] : undefined
  const catalogName = CATALOG_INDEX.get(comp.typeId)?.name ?? comp.typeId

  return (
    <li className={`cf-erc-card${selected ? ' is-selected' : ''}`}>
      <div className="cf-erc-card-top">
        <strong className="cf-erc-rule-title">{catalogName}</strong>
        {selected && <span className="cf-erc-severity-tag">Seleccionado</span>}
      </div>

      {(componentPower !== undefined || componentCurrent !== undefined) && (
        <div className="cf-erc-targets">
          {componentPower !== undefined && (
            <span className="cf-erc-chip">Potencia: {formatPower(componentPower)}</span>
          )}
          {componentCurrent !== undefined && (
            <span className="cf-erc-chip">Corriente: {formatCurrent(componentCurrent)}</span>
          )}
          {comp.typeId === 'led' && componentCurrent !== undefined && (
            <span className="cf-erc-chip">
              {Math.abs(componentCurrent) > 0.001
                ? `Encendido (${(Math.min(1, Math.abs(componentCurrent) / 0.02) * 100).toFixed(0)}%)`
                : 'Apagado'}
            </span>
          )}
        </div>
      )}

      {comp.pins.length > 0 && (
        <div className="cf-erc-targets">
          {comp.pins.map((pin) => {
            const v = pin.netId && voltages[pin.netId] !== undefined ? voltages[pin.netId] : undefined
            return (
              <span key={pin.pinId} className="cf-erc-chip">
                {formatPinLabel(pin.pinId)}: {v !== undefined ? `${v.toFixed(2)} V` : '—'}
              </span>
            )
          })}
        </div>
      )}

      <div className="cf-erc-card-actions">
        <button
          type="button"
          className="nx-button nx-button-secondary cf-btn--compact"
          onClick={() => onLocate(comp.id)}
        >
          <IconLocateTarget size={13} />
          <span>Enfocar {catalogName} en lienzo</span>
        </button>
      </div>
    </li>
  )
}

const SimulationOverlayBody: React.FC<{
  sim: SimulationSnapshotView
  components: readonly Component[]
  selectedId: string | null
  onLocateComponent: (id: string) => void
}> = ({ sim, components, selectedId, onLocateComponent }) => {
  if (sim.error) {
    return (
      <ul className="cf-erc-list">
        <li className="cf-erc-card is-error" role="alert">
          <div className="cf-erc-card-top">
            <span className="cf-erc-rule-badge is-error">
              <IconErrorOctagon size={12} />
              MNA
            </span>
            <strong className="cf-erc-rule-title">No se pudo resolver el circuito</strong>
            <span className="cf-erc-severity-tag">Error</span>
          </div>
          <p className="cf-erc-message">{sim.error}</p>
          <p className="cf-erc-advice">
            <strong>Recomendación:</strong> {getErrorAdvice(sim.error)}
          </p>
        </li>
      </ul>
    )
  }

  if (sim.isSolving && !sim.result) {
    return (
      <div className="cf-erc-empty" role="status">
        <span className="cf-erc-empty-icon">
          <IconShieldCheck size={20} />
        </span>
        <div>
          <strong>Calculando punto de operación DC…</strong>
          <p>Resolviendo sistema matricial MNA en el worker de simulación.</p>
        </div>
      </div>
    )
  }

  if (!sim.result) {
    return (
      <div className="cf-erc-empty" role="status">
        <span className="cf-erc-empty-icon">
          <IconShieldCheck size={20} />
        </span>
        <div>
          <strong>Simulación en espera</strong>
          <p>
            Pulsa <strong>Simular DC</strong> (<kbd>F5</kbd>) para calcular tensiones, corrientes y
            potencias de todo el circuito.
          </p>
        </div>
      </div>
    )
  }

  if (components.length === 0) {
    return <p className="cf-erc-none">No hay componentes en el circuito actual.</p>
  }

  return (
    <ul className="cf-erc-list">
      {components.map((comp) => (
        <SimulationComponentCard
          key={comp.id}
          comp={comp}
          selected={selectedId === comp.id}
          voltages={sim.result?.voltages ?? {}}
          currents={sim.result?.currents ?? {}}
          power={sim.result?.power ?? {}}
          onLocate={onLocateComponent}
        />
      ))}
    </ul>
  )
}

const SimulationOverlayPanelComponent: React.FC<SimulationOverlayPanelProps> = ({
  open,
  onClose,
  project,
  selectedId,
  onLocateComponent,
  onToggleSimulation,
  triggerRef,
  snapshotOverride,
}) => {
  const isRunning = useSimulationStore((s) => s.isRunning)
  const isSolving = useSimulationStore((s) => s.isSolving)
  const result = useSimulationStore((s) => s.result)
  const metrics = useSimulationStore((s) => s.metrics)
  const error = useSimulationStore((s) => s.error)
  const durationMs = useSimulationStore((s) => s.durationMs)

  const sim: SimulationSnapshotView = snapshotOverride ?? {
    isRunning,
    isSolving,
    result,
    metrics,
    error,
    durationMs,
  }

  const panelRef = useRef<HTMLElement | null>(null)
  const closeBtnRef = useRef<HTMLButtonElement | null>(null)
  const wasOpenRef = useRef(false)

  useEffect(() => {
    if (open && !wasOpenRef.current) {
      wasOpenRef.current = true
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

  const components = useMemo(() => {
    const list = project?.components ?? []
    if (!selectedId) return list
    return list.toSorted((a, b) => (a.id === selectedId ? -1 : b.id === selectedId ? 1 : 0))
  }, [project?.components, selectedId])

  if (!open) return null

  const statusLabel = getStatusLabel(sim)
  const statClass = sim.error ? 'is-error' : sim.isRunning ? 'is-ok' : 'is-warn'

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
        id="sim-overlay-panel"
        ref={panelRef}
        className="cf-erc-panel"
        role="dialog"
        aria-modal="true"
        aria-labelledby="sim-overlay-title"
        aria-describedby="sim-overlay-desc"
        onKeyDown={(e) => handleDialogKeyDown(e, panelRef.current, onClose)}
      >
        <header className="cf-erc-header">
          <div>
            <h2 id="sim-overlay-title">Simulación DC (MNA)</h2>
            <p id="sim-overlay-desc">
              Análisis nodal modificado y telemetría eléctrica del circuito.
            </p>
          </div>
          <button
            ref={closeBtnRef}
            type="button"
            className="nx-button nx-button-ghost cf-btn--icon"
            aria-label="Cerrar panel de simulación"
            title="Cerrar (Esc)"
            onClick={() => onClose(true)}
          >
            ×
          </button>
        </header>

        <div className="cf-erc-summary">
          <div className="cf-erc-pills" style={{ justifyContent: 'space-between', width: '100%' }}>
            <div className="cf-erc-pills">
              <span className={`cf-erc-stat ${statClass}`}>
                {sim.error ? <IconErrorOctagon size={13} /> : <IconShieldCheck size={13} />}
                {statusLabel}
              </span>
              {sim.result && !sim.error && (
                <>
                  <span className="cf-erc-chip">{sim.metrics.mainVoltage.toFixed(2)} V</span>
                  <span className="cf-erc-chip">{formatCurrent(sim.metrics.totalCurrentA)}</span>
                  <span className="cf-erc-chip">{formatPower(sim.metrics.totalPowerW)}</span>
                  <span className="cf-erc-chip">{sim.durationMs.toFixed(1)} ms</span>
                </>
              )}
            </div>

            <button
              type="button"
              className="nx-button nx-button-secondary cf-btn--compact"
              onClick={onToggleSimulation}
              disabled={!project}
            >
              {sim.error || sim.isRunning ? 'Detener' : 'Simular DC'}
            </button>
          </div>
        </div>

        <div className="cf-erc-body">
          <SimulationOverlayBody
            sim={sim}
            components={components}
            selectedId={selectedId}
            onLocateComponent={onLocateComponent}
          />
        </div>
      </section>
    </div>
  )
}

export const SimulationOverlayPanel = memo(SimulationOverlayPanelComponent)
