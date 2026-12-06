/**
 * SpotlightCard — Adaptado de 21st.dev (#47560, infiniterraetincelle / PrequelUI Animate [MIT]).
 * Superficie interactiva con gradiente radial spring que sigue el puntero en GPU.
 */

import {
  motion,
  useMotionTemplate,
  useMotionValue,
  useReducedMotion,
  useSpring,
} from 'motion/react'
import * as React from 'react'
import { cn } from '@/lib/utils'

const subscribe = () => () => {}

function useHydratedReducedMotion() {
  const reduce = useReducedMotion() ?? false
  const mounted = React.useSyncExternalStore(
    subscribe,
    () => true,
    () => false,
  )
  return mounted ? reduce : false
}

export type SpotlightCardProps = React.ComponentProps<'div'> & {
  color?: string
  size?: number
  intensity?: number
  alwaysOn?: boolean
}

export function SpotlightCard({
  color = 'rgba(14, 165, 168, 0.14)',
  size = 300,
  intensity = 1,
  alwaysOn = false,
  className,
  children,
  style,
  onPointerMove,
  onPointerEnter,
  onPointerLeave,
  ...props
}: SpotlightCardProps) {
  const ref = React.useRef<HTMLDivElement>(null)
  const reduce = useHydratedReducedMotion()
  const pointerX = useMotionValue(0)
  const pointerY = useMotionValue(0)
  const springX = useSpring(pointerX, { stiffness: 240, damping: 32, mass: 0.5 })
  const springY = useSpring(pointerY, { stiffness: 240, damping: 32, mass: 0.5 })
  const [active, setActive] = React.useState(alwaysOn)

  const gradient = useMotionTemplate`radial-gradient(${size}px circle at ${springX}px ${springY}px, ${color}, transparent 68%)`

  const place = React.useCallback(
    (clientX: number, clientY: number) => {
      const node = ref.current
      if (!node) return
      const rect = node.getBoundingClientRect()
      pointerX.set(clientX - rect.left)
      pointerY.set(clientY - rect.top)
    },
    [pointerX, pointerY],
  )

  return (
    <div
      ref={ref}
      className={cn('relative overflow-hidden', className)}
      style={style}
      onPointerMove={(e) => {
        if (!reduce) place(e.clientX, e.clientY)
        onPointerMove?.(e)
      }}
      onPointerEnter={(e) => {
        if (!reduce) {
          place(e.clientX, e.clientY)
          setActive(true)
        }
        onPointerEnter?.(e)
      }}
      onPointerLeave={(e) => {
        if (!alwaysOn) setActive(false)
        onPointerLeave?.(e)
      }}
      {...props}
    >
      {!reduce && (
        <motion.div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 z-0 transition-opacity duration-200"
          style={{
            background: gradient,
            opacity: active ? intensity : 0,
          }}
        />
      )}
      <div className="relative z-10 h-full">{children}</div>
    </div>
  )
}
