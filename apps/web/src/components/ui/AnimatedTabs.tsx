/**
 * AnimatedTabs — Adaptado de 21st.dev (#1115, ibelick / Motion Primitives).
 * Indicador compartido con `layoutId` y `AnimatePresence` sobre `motion/react`.
 */

import { AnimatePresence, motion, type Transition } from 'motion/react'
import { Children, cloneElement, type ReactElement, useId } from 'react'
import { cn } from '@/lib/utils'

export interface AnimatedTabsProps {
  children: ReactElement<Record<string, unknown>>[] | ReactElement<Record<string, unknown>>
  activeId: string | null
  onValueChange?: ((newActiveId: string) => void) | undefined
  indicatorClassName?: string | undefined
  transition?: Transition | undefined
}

const DEFAULT_TRANSITION: Transition = {
  type: 'spring',
  stiffness: 420,
  damping: 32,
  mass: 0.7,
}

export function AnimatedTabs({
  children,
  activeId,
  onValueChange,
  indicatorClassName,
  transition = DEFAULT_TRANSITION,
}: AnimatedTabsProps) {
  const uniqueId = useId()

  return Children.map(children, (child) => {
    const id = String(child.props['data-id'] ?? '')
    const isActive = activeId === id
    const existingClassName = typeof child.props.className === 'string' ? child.props.className : undefined
    const existingOnClick = typeof child.props.onClick === 'function' ? child.props.onClick : undefined

    return cloneElement(
      child,
      {
        key: id || undefined,
        className: cn('relative', existingClassName),
        'aria-selected': isActive,
        'data-checked': isActive ? 'true' : 'false',
        onClick: (event: unknown) => {
          if (existingOnClick) {
            ;(existingOnClick as (e: unknown) => void)(event)
          }
          if (id) onValueChange?.(id)
        },
      },
      <>
        <AnimatePresence initial={false}>
          {isActive && (
            <motion.span
              aria-hidden="true"
              layoutId={`cf-tab-indicator-${uniqueId}`}
              className={cn(
                'pointer-events-none absolute inset-x-1.5 bottom-0 h-[2.5px] rounded-t-sm bg-[var(--cf-accent-signal,#0ea5a8)]',
                indicatorClassName,
              )}
              transition={transition}
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
            />
          )}
        </AnimatePresence>
        <span className="relative z-10">{child.props.children as React.ReactNode}</span>
      </>,
    )
  })
}
