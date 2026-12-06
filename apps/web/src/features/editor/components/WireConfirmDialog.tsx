import type { Project, Wire } from '@circuitforge/netlist'
import { useEffect, useId, useRef } from 'react'
import { formatComponentName, formatPinLabel } from '@/features/nexo/spanishLabels'
import { useDialogFocus } from '@/ui/useDialogFocus'
import './WireConfirmDialog.css'

export interface WireConfirmDialogProps {
  wire: Wire | null
  project: Project | null
  onCancel: () => void
  onConfirm: (wireId: string) => void
}

function componentLabel(project: Project | null, componentId: string): string {
  const comp = project?.components.find((c) => c.id === componentId)
  return formatComponentName(comp, componentId)
}

export function WireConfirmDialog({ wire, project, onCancel, onConfirm }: WireConfirmDialogProps) {
  const titleId = useId()
  const descId = useId()
  const cancelRef = useRef<HTMLButtonElement | null>(null)
  const confirmRef = useRef<HTMLButtonElement | null>(null)

  const dialogRef = useRef<HTMLDivElement | null>(null)
  useDialogFocus(Boolean(wire), dialogRef, onCancel)

  useEffect(() => {
    if (!wire) return
    const frame = window.requestAnimationFrame(() => {
      cancelRef.current?.focus()
    })
    return () => window.cancelAnimationFrame(frame)
  }, [wire])

  if (!wire) return null

  const handleKeyDown = (event: React.KeyboardEvent<HTMLDivElement>) => {
    if (event.key === 'Escape') {
      event.preventDefault()
      event.stopPropagation()
      onCancel()
      return
    }
    if (event.key === 'Tab') {
      const cancelEl = cancelRef.current
      const confirmEl = confirmRef.current
      if (!cancelEl || !confirmEl) return
      if (event.shiftKey && document.activeElement === cancelEl) {
        event.preventDefault()
        confirmEl.focus()
      } else if (!event.shiftKey && document.activeElement === confirmEl) {
        event.preventDefault()
        cancelEl.focus()
      }
    }
  }

  return (
    <div className="cf-wire-dialog-backdrop">
      <div
        ref={dialogRef}
        className="cf-wire-dialog"
        role="alertdialog"
        aria-modal="true"
        aria-labelledby={titleId}
        aria-describedby={descId}
        tabIndex={-1}
        onKeyDown={handleKeyDown}
      >
        <div className="cf-wire-dialog__header">
          <span className="cf-wire-dialog__badge" aria-hidden="true">
            <svg
              aria-hidden="true"
              width="18"
              height="18"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
            >
              <path d="M18 6 6 18M6 6l12 12" strokeLinecap="round" />
            </svg>
          </span>
          <h2 id={titleId} className="cf-wire-dialog__title">
            ¿Desconectar este cable?
          </h2>
        </div>

        <p id={descId} className="cf-wire-dialog__lead">
          Se eliminará la conexión <strong>{wire.id}</strong> entre los siguientes terminales:
        </p>

        <dl className="cf-wire-dialog__details">
          <div>
            <dt>Componente origen</dt>
            <dd>{componentLabel(project, wire.from.componentId)}</dd>
          </div>
          <div>
            <dt>Terminal de origen</dt>
            <dd>{formatPinLabel(wire.from.pinId)}</dd>
          </div>
          <div>
            <dt>Componente destino</dt>
            <dd>{componentLabel(project, wire.to.componentId)}</dd>
          </div>
          <div>
            <dt>Terminal de destino</dt>
            <dd>{formatPinLabel(wire.to.pinId)}</dd>
          </div>
        </dl>

        <p className="cf-wire-dialog__impact">
          La conexión dejará de formar parte del circuito. Esta acción puede modificar los resultados
          de validación ERC y de simulación (puedes revertirla con Deshacer · Ctrl+Z).
        </p>

        <div className="cf-wire-dialog__actions">
          <button
            ref={cancelRef}
            type="button"
            className="nx-button nx-button-secondary cf-btn--compact"
            onClick={onCancel}
          >
            Cancelar
          </button>
          <button
            ref={confirmRef}
            type="button"
            className="nx-button cf-btn--compact cf-wire-dialog__confirm"
            onClick={() => onConfirm(wire.id)}
          >
            Desconectar cable
          </button>
        </div>
      </div>
    </div>
  )
}
