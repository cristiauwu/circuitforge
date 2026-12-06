/**
 * DynamicStatusIsland — Píldora flotante animada (inspirada en Bencho / Dynamic Island).
 * Siempre visible en el lienzo 3D: muestra estado del circuito/simulación y se expande
 * con resorte cuando llega una notificación activa.
 */

import { Activity, Cpu, Sparkles } from 'lucide-react'
import { AnimatePresence, motion } from 'motion/react'
import type { ToastItem } from './ToastStack'

export interface DynamicStatusIslandProps {
  readonly isSimRunning: boolean
  readonly pieceCount: number
  readonly wireCount: number
  readonly latestToast?: ToastItem | undefined
}

export function DynamicStatusIsland({
  isSimRunning,
  pieceCount,
  wireCount,
  latestToast,
}: DynamicStatusIslandProps) {
  return (
    <motion.div
      layout
      transition={{ type: 'spring', stiffness: 420, damping: 30, mass: 0.65 }}
      className="pointer-events-auto inline-flex max-w-[460px] items-center gap-2.5 rounded-full border border-[var(--cf-border-subtle,rgba(23,76,84,0.14))] bg-[#0d151a]/92 px-3.5 py-1.5 text-[11.5px] font-medium text-slate-100 shadow-[0_10px_28px_rgba(13,21,26,0.22)] backdrop-blur-md"
    >
      <span className="inline-flex items-center gap-1.5 shrink-0">
        {isSimRunning ? (
          <>
            <span className="h-2 w-2 animate-pulse rounded-full bg-emerald-400 shadow-[0_0_8px_#34d399]" />
            <Activity className="h-3.5 w-3.5 text-emerald-400" aria-hidden="true" />
            <span className="font-semibold text-emerald-300">Simulando</span>
          </>
        ) : (
          <>
            <Cpu className="h-3.5 w-3.5 text-[#38bdf8]" aria-hidden="true" />
            <span className="text-slate-200">
              {pieceCount} {pieceCount === 1 ? 'pieza' : 'piezas'} · {wireCount}{' '}
              {wireCount === 1 ? 'cable' : 'cables'}
            </span>
          </>
        )}
      </span>

      <AnimatePresence mode="wait">
        {latestToast ? (
          <motion.span
            key={latestToast.id}
            initial={{ opacity: 0, x: 8 }}
            animate={{ opacity: 1, x: 0 }}
            exit={{ opacity: 0, x: -6 }}
            transition={{ duration: 0.18 }}
            className="inline-flex min-w-0 items-center gap-1.5 border-l border-slate-700/80 pl-2.5 text-slate-200"
          >
            <Sparkles className="h-3 w-3 shrink-0 text-[#38bdf8]" aria-hidden="true" />
            <span className="truncate">{latestToast.text}</span>
          </motion.span>
        ) : null}
      </AnimatePresence>
    </motion.div>
  )
}
