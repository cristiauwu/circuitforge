/**
 * EngineeringTooltip — Basado en @radix-ui/react-tooltip.
 * Tooltips accesibles de precisión con etiqueta de atajo de teclado opcional.
 */

import * as Tooltip from '@radix-ui/react-tooltip'
import type { ReactNode } from 'react'

export const EngineeringTooltipProvider = Tooltip.Provider

export interface EngineeringTooltipProps {
  readonly label: string
  readonly shortcut?: string | undefined
  readonly side?: 'top' | 'right' | 'bottom' | 'left' | undefined
  readonly children: ReactNode
}

export function EngineeringTooltip({
  label,
  shortcut,
  side = 'top',
  children,
}: EngineeringTooltipProps) {
  return (
    <Tooltip.Root>
      <Tooltip.Trigger asChild>{children}</Tooltip.Trigger>
      <Tooltip.Portal>
        <Tooltip.Content
          side={side}
          sideOffset={6}
          className="z-50 inline-flex items-center gap-2 rounded-lg border border-slate-700/80 bg-[#0d151a] px-2.5 py-1.5 text-[11.5px] font-medium text-slate-100 shadow-lg"
        >
          <span>{label}</span>
          {shortcut && (
            <kbd className="rounded bg-slate-800 px-1.5 py-0.5 font-mono text-[10px] font-semibold text-slate-300">
              {shortcut}
            </kbd>
          )}
          <Tooltip.Arrow className="fill-[#0d151a]" />
        </Tooltip.Content>
      </Tooltip.Portal>
    </Tooltip.Root>
  )
}
