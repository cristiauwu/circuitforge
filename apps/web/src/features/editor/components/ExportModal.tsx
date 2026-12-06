import type { Project } from '@circuitforge/netlist'
import { exportBomCsv, exportSpiceNetlist } from '@circuitforge/solver'
import type React from 'react'
import { useMemo, useRef, useState } from 'react'
import { createProjectBundle } from '@/core/projectRepository'
import { useDialogFocus } from '@/ui/useDialogFocus'

export interface ExportModalProps {
  open: boolean
  onClose: () => void
  project: Project
  firmwareCode: string
  notes: string
}

function downloadText(filename: string, content: string, mime: string) {
  const blob = new Blob([content], { type: mime })
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = filename
  a.click()
  URL.revokeObjectURL(url)
}

export const ExportModal: React.FC<ExportModalProps> = ({
  open,
  onClose,
  project,
  firmwareCode,
  notes,
}) => {
  const [tab, setTab] = useState<'cir' | 'bom' | 'json'>('cir')
  const panelRef = useRef<HTMLDivElement>(null)
  useDialogFocus(open, panelRef, onClose)

  const previewText = useMemo(() => {
    if (!open) return ''
    if (tab === 'cir') return exportSpiceNetlist(project).netlist
    if (tab === 'bom') return exportBomCsv(project)
    return JSON.stringify(createProjectBundle(project, firmwareCode, notes), null, 2)
  }, [open, tab, project, firmwareCode, notes])

  if (!open) return null

  const slug =
    project.name
      .toLowerCase()
      .replace(/[^a-z0-9]+/gi, '-')
      .replace(/^-|-$/g, '') || 'circuito'

  return (
    <div
      className="cf-cmdk-backdrop"
      role="dialog"
      aria-modal="true"
      aria-label="Exportar proyecto de ingeniería"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose()
      }}
    >
      <div ref={panelRef} className="cf-shortcuts-panel" tabIndex={-1} style={{ width: 'min(720px, 94vw)' }}>
        <div className="cf-shortcuts-head">
          <h2>Exportar ingeniería ({project.name})</h2>
          <button type="button" className="nx-button" onClick={onClose}>
            Cerrar
          </button>
        </div>

        <div className="cf-dock-tabs" style={{ padding: '0 0 10px', borderBottom: 0 }}>
          <button
            type="button"
            className={`cf-dock-tab${tab === 'cir' ? ' is-active' : ''}`}
            onClick={() => setTab('cir')}
          >
            SPICE (.cir)
          </button>
          <button
            type="button"
            className={`cf-dock-tab${tab === 'bom' ? ' is-active' : ''}`}
            onClick={() => setTab('bom')}
          >
            Lista de materiales (.csv)
          </button>
          <button
            type="button"
            className={`cf-dock-tab${tab === 'json' ? ' is-active' : ''}`}
            onClick={() => setTab('json')}
          >
            Bundle (.circuitforge.json)
          </button>
        </div>

        <pre
          style={{
            margin: 0,
            padding: '12px',
            borderRadius: '8px',
            background: '#0f172a',
            color: '#e2e8f0',
            fontSize: '12px',
            maxHeight: '300px',
            overflow: 'auto',
          }}
        >
          {previewText}
        </pre>

        <div className="nx-page-actions" style={{ marginTop: '12px', justifyContent: 'flex-end' }}>
          <button
            type="button"
            className="nx-button nx-button-primary"
            onClick={() => {
              if (tab === 'cir') downloadText(`${slug}.cir`, previewText, 'text/plain;charset=utf-8')
              else if (tab === 'bom') downloadText(`${slug}-bom.csv`, previewText, 'text/csv;charset=utf-8')
              else downloadText(`${slug}.circuitforge.json`, previewText, 'application/json')
            }}
          >
            Descargar {tab === 'cir' ? '.cir' : tab === 'bom' ? '.csv' : '.circuitforge.json'}
          </button>
        </div>
      </div>
    </div>
  )
}
