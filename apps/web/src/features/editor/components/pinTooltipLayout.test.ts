import { describe, expect, it } from 'vitest'
import { computeSmartTooltipPosition } from './pinTooltipLayout'

describe('computeSmartTooltipPosition', () => {
  const size = { width: 248, height: 140 }
  const viewport = { width: 1440, height: 900 }

  it('positions to the right when space is available', () => {
    const res = computeSmartTooltipPosition({ x: 500, y: 450 }, size, viewport)
    expect(res.placement).toBe('right')
    expect(res.left).toBeGreaterThan(500)
  })

  it('flips to the left near the right edge or right sidebar', () => {
    const res = computeSmartTooltipPosition(
      { x: 1050, y: 450 },
      size,
      viewport,
      [{ left: 1080, top: 60, right: 1440, bottom: 860 }],
    )
    expect(res.placement).toBe('left')
    expect(res.left + size.width).toBeLessThan(1050)
  })

  it('stays inside viewport near top, bottom, and left edges without covering the pin', () => {
    const topLeft = computeSmartTooltipPosition({ x: 20, y: 20 }, size, viewport)
    expect(topLeft.left).toBeGreaterThanOrEqual(12)
    expect(topLeft.top).toBeGreaterThanOrEqual(12)

    const bottomRight = computeSmartTooltipPosition({ x: 1420, y: 880 }, size, viewport)
    expect(bottomRight.left + size.width).toBeLessThanOrEqual(viewport.width - 12)
    expect(bottomRight.top + size.height).toBeLessThanOrEqual(viewport.height - 12)
  })
})
