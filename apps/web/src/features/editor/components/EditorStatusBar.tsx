import type React from 'react'
import { NumberTicker } from '@/components/ui/NumberTicker'
import { useSimulationStore } from '@/features/simulation/useSimulationStore'
import type { CadTool } from './EditorToolRail'

export interface EditorStatusBarProps {
  activeTool: CadTool
  selectedId: string | null
  selectedLabel?: string | null
  hasPendingWire: boolean
  ercViolationsCount: number
  hasErcError: boolean
  ercOpen?: boolean
  bottomDockOpen?: boolean
  onToggleBottomDock?: () => void
  onToggleDiagnostics: () => void
}

export const EditorStatusBar: React.FC<EditorStatusBarProps> = ({
  activeTool,
  selectedId,
  selectedLabel,
  hasPendingWire,
  ercViolationsCount,
  hasErcError,
  ercOpen = false,
  onToggleDiagnostics,
}) => {
  const isRunning = useSimulationStore((s) => s.isRunning)
  const simError = useSimulationStore((s) => s.error)
  const simResult = useSimulationStore((s) => s.result)
  const metrics = useSimulationStore((s) => s.metrics)
  const showLiveMetrics = isRunning && !simError

  let hint = 'Clic en pin para cablear · Ctrl+K paleta · F5 simular · [ / ] docks'
  if (hasPendingWire) {
    hint = 'Cable activo: haz clic en el terminal destino o pulsa Esc para cancelar'
  } else if (activeTool === 'probe') {
    hint = 'Modo Sonda: selecciona un componente o abre ERC para inspeccionar conexiones y voltajes'
  } else if (selectedId) {
    hint = `${selectedLabel ?? selectedId} seleccionado · R rotar · F encuadrar · Supr eliminar`
  }

  return (
    <footer className="cf-statusbar">
      <div className="cf-status-metrics">
        <span className={`cf-status-pill${simError ? ' is-error' : isRunning ? ' is-live' : ''}`}>
          <span className="cf-status-dot" />
          {simError ? 'Error MNA' : isRunning ? 'DC ON' : simResult ? 'Pausa' : 'Detenida'}
        </span>
        <span className="cf-status-metric">
          <strong>V</strong>{' '}
          <NumberTicker value={showLiveMetrics ? metrics.mainVoltage : 0} decimals={2} suffix=" V" />
        </span>
        <span className="cf-status-metric">
          <strong>I</strong>{' '}
          <NumberTicker
            value={showLiveMetrics ? metrics.totalCurrentA * 1000 : 0}
            decimals={2}
            suffix=" mA"
          />
        </span>
        <span className="cf-status-metric">
          <strong>P</strong>{' '}
          <NumberTicker
            value={showLiveMetrics ? metrics.totalPowerW * 1000 : 0}
            decimals={2}
            suffix=" mW"
          />
        </span>
        <button
          type="button"
          className={`cf-status-erc${hasErcError ? ' is-error' : ercViolationsCount > 0 ? ' is-warn' : ''}${ercOpen ? ' is-open' : ''}`}
          onClick={onToggleDiagnostics}
          aria-expanded={ercOpen}
          aria-controls="erc-overlay-panel"
          aria-label={`Verificación ERC: ${ercViolationsCount === 0 ? 'sin incidencias' : `${ercViolationsCount} incidencias`}`}
        >
          ERC: {ercViolationsCount === 0 ? 'OK' : `${ercViolationsCount}`}
        </button>
      </div>

      <p className="cf-status-hint">{hint}</p>
    </footer>
  )
}
