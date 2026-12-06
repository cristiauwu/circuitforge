/**
 * LoadCardsSkeleton — Inspirado en Bencho (`bencho.dev/blocks/load-cards`, MIT).
 * Esqueleto estructural del laboratorio 3D durante la carga diferida del editor.
 */

import { motion } from 'motion/react'

export function LoadCardsSkeleton() {
  return (
    <div
      className="flex h-screen w-screen flex-col bg-[var(--cf-bg,#edf1f2)] p-3"
      role="status"
      aria-label="Cargando espacio de trabajo 3D de CircuitForge"
    >
      <div className="mb-3 flex h-11 items-center justify-between rounded-xl border border-[var(--cf-border-subtle)] bg-[var(--cf-surface)] px-4">
        <div className="h-3.5 w-36 animate-pulse rounded-md bg-[var(--cf-grid,#d5dde1)]" />
        <div className="h-7 w-24 animate-pulse rounded-lg bg-[var(--cf-grid,#d5dde1)]" />
        <div className="flex gap-2">
          <div className="h-7 w-16 animate-pulse rounded-lg bg-[var(--cf-grid,#d5dde1)]" />
          <div className="h-7 w-7 animate-pulse rounded-lg bg-[var(--cf-grid,#d5dde1)]" />
        </div>
      </div>
      <div className="grid min-h-0 flex-1 grid-cols-[240px_1fr_320px] gap-3">
        <div className="flex flex-col gap-2.5 rounded-2xl border border-[var(--cf-border-subtle)] bg-[var(--cf-surface)] p-3">
          <div className="h-8 w-full animate-pulse rounded-lg bg-[var(--cf-grid,#d5dde1)]" />
          <div className="h-14 w-full animate-pulse rounded-xl bg-[var(--cf-bg,#edf1f2)]" />
          <div className="h-14 w-full animate-pulse rounded-xl bg-[var(--cf-bg,#edf1f2)]" />
          <div className="h-14 w-full animate-pulse rounded-xl bg-[var(--cf-bg,#edf1f2)]" />
        </div>
        <motion.div
          initial={{ opacity: 0.55 }}
          animate={{ opacity: 1 }}
          transition={{ repeat: Number.POSITIVE_INFINITY, repeatType: 'reverse', duration: 1.1 }}
          className="flex flex-col items-center justify-center gap-3 rounded-2xl border border-[var(--cf-border-subtle)] bg-[var(--cf-surface-raised,#ffffff)]/70"
        >
          <div className="h-10 w-10 animate-spin rounded-full border-2 border-[var(--cf-accent-signal,#0ea5a8)] border-t-transparent" />
          <span className="text-xs font-semibold tracking-wide text-[var(--cf-text,#174c54)]">
            Inicializando laboratorio 3D y motor MNA…
          </span>
        </motion.div>
        <div className="flex flex-col gap-3 rounded-2xl border border-[var(--cf-border-subtle)] bg-[var(--cf-surface)] p-3">
          <div className="h-8 w-full animate-pulse rounded-lg bg-[var(--cf-grid,#d5dde1)]" />
          <div className="h-32 w-full animate-pulse rounded-xl bg-[var(--cf-bg,#edf1f2)]" />
          <div className="min-h-0 flex-1 animate-pulse rounded-xl bg-[var(--cf-surface-raised,#ffffff)]" />
        </div>
      </div>
    </div>
  )
}
