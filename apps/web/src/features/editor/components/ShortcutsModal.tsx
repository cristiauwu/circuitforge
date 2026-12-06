import type React from 'react'
import { useRef } from 'react'
import { useDialogFocus } from '@/ui/useDialogFocus'

export interface ShortcutsModalProps {
  open: boolean
  onClose: () => void
}

const SHORTCUTS = [
  { keys: 'Ctrl+K', desc: 'Abrir paleta de comandos e inserción rápida' },
  { keys: '1 / 2 / 3', desc: 'Cambiar perspectiva: 3D Montaje / C++ / Split' },
  { keys: 'F5', desc: 'Iniciar / pausar simulación DC (MNA)' },
  { keys: '[ / ]', desc: 'Mostrar u ocultar dock izquierdo / derecho' },
  { keys: 'Ctrl+J', desc: 'Mostrar u ocultar bandeja inferior de telemetría' },
  { keys: 'Ctrl+\\', desc: 'Modo Zen (ocultar todos los docks)' },
  { keys: 'V / W / P', desc: 'Herramientas: Seleccionar / Cablear / Sonda' },
  { keys: 'A', desc: 'Abrir catálogo / insertar componente' },
  { keys: 'R', desc: 'Rotar componente seleccionado 90°' },
  { keys: 'F', desc: 'Encuadrar proyecto o pieza seleccionada en 3D' },
  { keys: 'Ctrl+Z / Ctrl+Y', desc: 'Deshacer / Rehacer' },
  { keys: 'Esc', desc: 'Cancelar cableado o cerrar modal' },
] as const

export const ShortcutsModal: React.FC<ShortcutsModalProps> = ({ open, onClose }) => {
  const panelRef = useRef<HTMLDivElement>(null)
  useDialogFocus(open, panelRef, onClose)

  if (!open) return null

  return (
    <div
      className="cf-cmdk-backdrop"
      role="dialog"
      aria-modal="true"
      aria-label="Atajos de teclado de CircuitForge"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose()
      }}
    >
      <div ref={panelRef} className="cf-shortcuts-panel" tabIndex={-1}>
        <div className="cf-shortcuts-head">
          <h2>Atajos de teclado CAD</h2>
          <button type="button" className="nx-button" onClick={onClose}>
            Cerrar
          </button>
        </div>
        <dl className="cf-shortcuts-grid">
          {SHORTCUTS.map((item) => (
            <div key={item.keys} className="cf-shortcut-row">
              <dt>
                <kbd className="cf-kbd">{item.keys}</kbd>
              </dt>
              <dd>{item.desc}</dd>
            </div>
          ))}
        </dl>
      </div>
    </div>
  )
}
