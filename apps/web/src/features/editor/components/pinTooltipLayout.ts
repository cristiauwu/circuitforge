export interface PinScreenPoint {
  readonly x: number
  readonly y: number
}

export interface RectBox {
  readonly left: number
  readonly top: number
  readonly right: number
  readonly bottom: number
}

export interface TooltipPlacementResult {
  readonly left: number
  readonly top: number
  readonly placement: 'right' | 'left' | 'bottom' | 'top'
}

function intersects(a: RectBox, b: RectBox): boolean {
  return !(a.right <= b.left || a.left >= b.right || a.bottom <= b.top || a.top >= b.bottom)
}

/**
 * Posicionamiento inteligente con detección de colisiones:
 * 1. Derecha del pin -> 2. Izquierda -> 3. Abajo -> 4. Arriba.
 * Evita tapar el pin, paneles laterales, barras de herramientas y bordes del viewport.
 */
export function computeSmartTooltipPosition(
  pin: PinScreenPoint,
  tooltipSize: { width: number; height: number },
  viewport: { width: number; height: number },
  obstacles: readonly RectBox[] = [],
  margin = 12,
  gap = 18,
): TooltipPlacementResult {
  const candidates: Array<{ placement: TooltipPlacementResult['placement']; left: number; top: number }> = [
    {
      placement: 'right',
      left: pin.x + gap,
      top: pin.y - tooltipSize.height / 2,
    },
    {
      placement: 'left',
      left: pin.x - gap - tooltipSize.width,
      top: pin.y - tooltipSize.height / 2,
    },
    {
      placement: 'bottom',
      left: pin.x - tooltipSize.width / 2,
      top: pin.y + gap,
    },
    {
      placement: 'top',
      left: pin.x - tooltipSize.width / 2,
      top: pin.y - gap - tooltipSize.height,
    },
  ]

  const pinBox: RectBox = {
    left: pin.x - 10,
    top: pin.y - 10,
    right: pin.x + 10,
    bottom: pin.y + 10,
  }

  for (const cand of candidates) {
    const clampedLeft = Math.max(margin, Math.min(viewport.width - tooltipSize.width - margin, cand.left))
    const clampedTop = Math.max(margin, Math.min(viewport.height - tooltipSize.height - margin, cand.top))
    const box: RectBox = {
      left: clampedLeft,
      top: clampedTop,
      right: clampedLeft + tooltipSize.width,
      bottom: clampedTop + tooltipSize.height,
    }
    if (intersects(box, pinBox)) continue
    if (obstacles.some((obs) => intersects(box, obs))) continue
    return { left: clampedLeft, top: clampedTop, placement: cand.placement }
  }

  // Fallback clamped inside viewport without covering the pin
  const fallback = candidates[0] ?? {
    placement: 'right' as const,
    left: pin.x + gap,
    top: pin.y - tooltipSize.height / 2,
  }
  return {
    left: Math.max(margin, Math.min(viewport.width - tooltipSize.width - margin, fallback.left)),
    top: Math.max(margin, Math.min(viewport.height - tooltipSize.height - margin, fallback.top)),
    placement: fallback.placement,
  }
}
