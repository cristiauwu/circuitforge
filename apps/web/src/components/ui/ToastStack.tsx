/**
 * ToastStack — Inspirado en Bencho (`bencho.dev/blocks/toast-stack`, licencia MIT).
 * Pila de notificaciones que permanecen agrupadas con efecto abanico (peek) y se
 * despliegan en lista legible al pasar el cursor o enfocar con teclado.
 */

import { AlertCircle, CheckCircle2, Info, X } from 'lucide-react'
import { AnimatePresence, motion } from 'motion/react'
import { useState } from 'react'

export interface ToastItem {
  readonly id: string
  readonly text: string
  readonly tone: 'info' | 'success' | 'warning'
}

export interface ToastStackProps {
  readonly toasts: readonly ToastItem[]
  readonly onDismiss: (id: string) => void
}

function classifyTone(text: string): ToastItem['tone'] {
  const lower = text.toLowerCase()
  if (
    lower.includes('error') ||
    lower.includes('falta') ||
    lower.includes('ocupada') ||
    lower.includes('cancelad') ||
    lower.includes('desconectado')
  ) {
    return 'warning'
  }
  if (
    lower.includes('encajado') ||
    lower.includes('conectado') ||
    lower.includes('copiado') ||
    lower.includes('actualizado') ||
    lower.includes('compil') ||
    lower.includes('listo') ||
    lower.includes('guardado')
  ) {
    return 'success'
  }
  return 'info'
}

export function createToastItem(text: string): ToastItem {
  return {
    id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    text,
    tone: classifyTone(text),
  }
}

const TONE_META = {
  success: { Icon: CheckCircle2, iconClass: 'text-[var(--cf-success,#10b981)]' },
  warning: { Icon: AlertCircle, iconClass: 'text-[var(--cf-warning,#f59e0b)]' },
  info: { Icon: Info, iconClass: 'text-[var(--cf-accent-signal,#0ea5a8)]' },
} as const

export function ToastStack({ toasts, onDismiss }: ToastStackProps) {
  const [expanded, setExpanded] = useState(false)

  if (toasts.length === 0) return null

  const visible = toasts.slice(-3)

  return (
    <div
      className="pointer-events-none fixed bottom-12 right-6 z-40 flex flex-col items-end"
      role="status"
      aria-live="polite"
      onMouseEnter={() => setExpanded(true)}
      onMouseLeave={() => setExpanded(false)}
      onFocusCapture={() => setExpanded(true)}
      onBlurCapture={() => setExpanded(false)}
    >
      <div className="relative flex w-[340px] flex-col items-end">
        <AnimatePresence initial={false}>
          {visible.map((toast, idx) => {
            const fromFront = visible.length - 1 - idx
            const yOffset = expanded ? -fromFront * 58 : -fromFront * 8
            const scale = expanded ? 1 : 1 - fromFront * 0.045
            const opacity = expanded ? 1 : 1 - fromFront * 0.16
            const { Icon, iconClass } = TONE_META[toast.tone]

            return (
              <motion.div
                key={toast.id}
                layout
                initial={{ opacity: 0, y: 18, scale: 0.94 }}
                animate={{ opacity, y: yOffset, scale }}
                exit={{ opacity: 0, y: 12, scale: 0.94 }}
                transition={{ type: 'spring', stiffness: 420, damping: 30, mass: 0.7 }}
                style={{ zIndex: 10 + idx }}
                className="pointer-events-auto absolute bottom-0 right-0 flex w-full items-center gap-2.5 rounded-[14px] border border-[var(--cf-border-subtle,rgba(23,76,84,0.14))] bg-[var(--cf-surface-raised,#ffffff)]/95 px-3.5 py-2.5 text-[12.5px] font-medium text-[var(--cf-text-strong,#05444c)] shadow-[var(--cf-shadow-elevated)] backdrop-blur-md"
              >
                <Icon className={`h-4 w-4 shrink-0 ${iconClass}`} aria-hidden="true" />
                <span className="min-w-0 flex-1 leading-snug">{toast.text}</span>
                <button
                  type="button"
                  aria-label="Cerrar notificación"
                  onClick={() => onDismiss(toast.id)}
                  className="inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-md text-[var(--cf-text-secondary)] transition-colors hover:bg-black/5 hover:text-[var(--cf-text-strong)]"
                >
                  <X className="h-3.5 w-3.5" aria-hidden="true" />
                </button>
              </motion.div>
            )
          })}
        </AnimatePresence>
      </div>
    </div>
  )
}
