import { type RefObject, useEffect } from 'react'

/**
 * Accesibilidad estándar para diálogos modales (Modern Web Guidance):
 * mueve el foco al diálogo al abrir, restaura el foco previo al cerrar,
 * bloquea el scroll subyacente y cierra con Escape.
 */
export function useDialogFocus(
  open: boolean,
  containerRef: RefObject<HTMLElement | null>,
  onClose?: () => void,
): void {
  useEffect(() => {
    if (!open) return
    const previousFocus = document.activeElement instanceof HTMLElement ? document.activeElement : null
    const prevOverflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'

    const focusTarget =
      containerRef.current?.querySelector<HTMLElement>(
        'button:not(:disabled), [href], input, select, textarea, [tabindex]:not([tabindex="-1"])',
      ) ?? containerRef.current
    focusTarget?.focus({ preventScroll: true })

    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape' && onClose) {
        event.preventDefault()
        onClose()
      }
    }
    window.addEventListener('keydown', onKeyDown)

    return () => {
      window.removeEventListener('keydown', onKeyDown)
      document.body.style.overflow = prevOverflow
      previousFocus?.focus({ preventScroll: true })
    }
  }, [open, containerRef, onClose])
}
