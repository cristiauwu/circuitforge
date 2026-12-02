import type { Project } from '@circuitforge/netlist'
import { memo, useEffect, useMemo, useState } from 'react'

export type CircuitPreviewInput = Pick<Project, 'components' | 'wires' | 'nets' | 'mounts'>

export interface CircuitThumbnailProps {
  project: CircuitPreviewInput
  label?: string
  className?: string
}

function computeSignature(project: CircuitPreviewInput): string {
  const comps = project.components
    .map(
      (c) =>
        `${c.id}:${c.typeId}:${c.position.x.toFixed(1)},${c.position.y.toFixed(1)},${c.position.rotation},${c.elevation ?? 0}`,
    )
    .join('|')
  const wires = (project.wires ?? [])
    .map((w) => `${w.id}:${w.from.componentId}.${w.from.pinId}->${w.to.componentId}.${w.to.pinId}`)
    .join('|')
  const mounts = (project.mounts ?? []).map((m) => `${m.componentId}@${m.boardId}`).join('|')
  return `${comps}#${wires}#${mounts}`
}

function CircuitThumbnailComponent({ project, label, className }: CircuitThumbnailProps) {
  const isEmpty = project.components.length === 0
  const signature = useMemo(() => (isEmpty ? '' : computeSignature(project)), [isEmpty, project])
  const [render3d, setRender3d] = useState<{ signature: string; url: string } | null>(null)

  useEffect(() => {
    if (isEmpty) return
    let cancelled = false
    void import('@/features/nexo/thumbnail3d')
      .then(({ renderCircuitThumbnail3D }) => renderCircuitThumbnail3D(project))
      .then((url) => {
        if (!cancelled && url) {
          setRender3d({ signature, url })
        }
      })
      .catch(() => {
        // Sin WebGL disponible: mantener placeholder 3D estilizado de marca.
      })
    return () => {
      cancelled = true
    }
  }, [isEmpty, project, signature])

  const active3dUrl = render3d?.signature === signature ? render3d.url : null

  if (isEmpty) {
    return (
      <div
        className={`cf-circuit-thumb cf-circuit-thumb--empty${className ? ` ${className}` : ''}`}
        role="img"
        aria-label={label ?? 'Circuito vacío sin componentes'}
      >
        <div className="cf-circuit-thumb__placeholder">
          <svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" strokeWidth="1.6" aria-hidden="true">
            <path d="M12 5v14M5 12h14" strokeLinecap="round" />
          </svg>
          <span>Sin componentes</span>
        </div>
      </div>
    )
  }

  return (
    <div
      className={`cf-circuit-thumb${className ? ` ${className}` : ''}`}
      data-preview-mode="3d"
    >
      {active3dUrl ? (
        <img
          src={active3dUrl}
          alt={label ?? `Vista 3D del circuito con ${project.components.length} componentes`}
          className="cf-circuit-thumb__img"
          draggable={false}
        />
      ) : (
        <div
          className="cf-circuit-thumb__placeholder"
          role="img"
          aria-label={label ?? `Vista 3D del circuito con ${project.components.length} componentes`}
        >
          <svg viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" strokeWidth="1.6" aria-hidden="true">
            <path d="M12 3 4 7.5v9L12 21l8-4.5v-9L12 3Z" strokeLinejoin="round" />
            <path d="M12 12 20 7.5M12 12v9M12 12 4 7.5" strokeLinejoin="round" />
          </svg>
          <span>Vista 3D · {project.components.length} piezas</span>
        </div>
      )}
    </div>
  )
}

export const CircuitThumbnail = memo(CircuitThumbnailComponent)
