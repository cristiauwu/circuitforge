/**
 * NumberTicker — Inspirado en 21st.dev `Number Ticker`.
 * Anima valores numéricos de telemetría con `tabular-nums` y resorte físico.
 */

import { useReducedMotion, useSpring } from 'motion/react'
import { useEffect, useState } from 'react'

export interface NumberTickerProps {
  readonly value: number
  readonly decimals?: number | undefined
  readonly suffix?: string | undefined
  readonly className?: string | undefined
}

export function NumberTicker({
  value,
  decimals = 2,
  suffix = '',
  className,
}: NumberTickerProps) {
  const reduce = useReducedMotion()
  const spring = useSpring(value, { stiffness: 180, damping: 24, mass: 0.6 })
  const [display, setDisplay] = useState(() => value.toFixed(decimals))

  useEffect(() => {
    if (reduce) {
      setDisplay(value.toFixed(decimals))
      return
    }
    spring.set(value)
    const unsubscribe = spring.on('change', (latest) => {
      setDisplay(latest.toFixed(decimals))
    })
    return () => unsubscribe()
  }, [decimals, reduce, spring, value])

  return (
    <span className={className} style={{ fontVariantNumeric: 'tabular-nums' }}>
      {display}
      {suffix}
    </span>
  )
}
