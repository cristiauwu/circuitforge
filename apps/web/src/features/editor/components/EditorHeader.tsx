/**
 * @circuitforge/web — Cabecera de cristal del editor (Apple HIG & Emil Design Eng).
 *
 * Reúne la identidad del proyecto, el selector de vista con SegmentedControl iOS,
 * los controles de simulación MNA, el badge de reglas ERC y los disparadores de herramientas.
 */

import React, { lazy, Suspense, useEffect, useRef, useState } from 'react'
import { SegmentedControl, type SegmentedOption } from './SegmentedControl'

const EditorSettingsMenu = lazy(() =>
  import('./EditorSettingsMenu').then((m) => ({ default: m.EditorSettingsMenu })),
)

export interface EditorHeaderProps {
  projectName: string
  onRenameProject?: ((name: string) => void) | undefined
  stats: {
    pieces: number
    wires: number
    nets: number
  }
  view: 'mount' | 'code' | 'split'
  onViewChange: (view: 'mount' | 'code' | 'split') => void
  canSplit: boolean
  isSimRunning: boolean
  simError: string | null
  onToggleSim: () => void
  diagnosticsOpen: boolean
  onToggleDiagnostics: () => void
  ercViolationsCount: number
  hasErcError: boolean
  leftDockOpen?: boolean | undefined
  onToggleLeftDock?: (() => void) | undefined
  toolsOpen: boolean
  onToggleTools: (trigger: HTMLButtonElement) => void
  onOpenCommandPalette?: (() => void) | undefined
  onUndo: () => void
  onRedo: () => void
  canUndoState?: boolean | undefined
  canRedoState?: boolean | undefined
  wiringPending?: { componentId: string; pinId: string } | null | undefined
  onCancelWiring?: (() => void) | undefined
  toolsTriggerRef?: React.RefObject<HTMLButtonElement | null> | undefined
}

const ProjectTitleEditor: React.FC<{
  projectName: string
  onRenameProject?: ((name: string) => void) | undefined
}> = ({ projectName, onRenameProject }) => {
  const [editingName, setEditingName] = useState(false)
  const [draftName, setDraftName] = useState(projectName)
  const renameInputRef = useRef<HTMLInputElement | null>(null)

  useEffect(() => {
    if (editingName) renameInputRef.current?.focus()
  }, [editingName])

  function commitRename() {
    setEditingName(false)
    const trimmed = draftName.trim()
    if (trimmed && trimmed !== projectName) onRenameProject?.(trimmed)
  }

  if (editingName && onRenameProject) {
    return (
      <input
        ref={renameInputRef}
        className="cf-inline-rename"
        type="text"
        value={draftName}
        aria-label="Nombre del proyecto"
        onChange={(e) => setDraftName(e.target.value)}
        onBlur={commitRename}
        onKeyDown={(e) => {
          if (e.key === 'Enter') commitRename()
          if (e.key === 'Escape') {
            setDraftName(projectName)
            setEditingName(false)
          }
        }}
      />
    )
  }

  return (
    <button
      type="button"
      className="cf-project-name-btn"
      title={onRenameProject ? 'Haz clic para renombrar el proyecto' : undefined}
      onClick={() => {
        if (!onRenameProject) return
        setDraftName(projectName)
        setEditingName(true)
      }}
    >
      <span className="nx-project-name">{projectName}</span>
    </button>
  )
}

const ErcStatusButton: React.FC<{
  diagnosticsOpen: boolean
  onToggleDiagnostics: () => void
  ercViolationsCount: number
  hasErcError: boolean
}> = ({ diagnosticsOpen, onToggleDiagnostics, ercViolationsCount, hasErcError }) => {
  const dotColor = hasErcError ? '#ef4444' : ercViolationsCount > 0 ? '#f59e0b' : '#10b981'
  return (
    <button
      type="button"
      className="nx-button cf-erc-trigger"
      data-active={diagnosticsOpen}
      onClick={onToggleDiagnostics}
      aria-expanded={diagnosticsOpen}
      aria-controls="erc-overlay-panel"
      title="Ver reglas eléctricas ERC"
    >
      <span
        aria-hidden="true"
        style={{ width: 6, height: 6, borderRadius: '50%', background: dotColor }}
      />
      <span>ERC</span>
      {ercViolationsCount > 0 && (
        <span className="cf-erc-count" data-error={hasErcError}>
          {ercViolationsCount}
        </span>
      )}
    </button>
  )
}

const EditorHeaderComponent: React.FC<EditorHeaderProps> = ({
  projectName,
  onRenameProject,
  stats: _stats,
  view,
  onViewChange,
  canSplit,
  isSimRunning,
  simError,
  onToggleSim,
  diagnosticsOpen,
  onToggleDiagnostics,
  ercViolationsCount,
  hasErcError,
  leftDockOpen,
  onToggleLeftDock,
  toolsOpen,
  onToggleTools,
  onOpenCommandPalette,
  onUndo,
  onRedo,
  canUndoState,
  canRedoState,
  wiringPending,
  onCancelWiring,
  toolsTriggerRef,
}) => {
  const [settingsOpen, setSettingsOpen] = useState(false)
  const [accountOpen, setAccountOpen] = useState(false)
  const settingsRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    if (!settingsOpen) return
    const onPointerDown = (e: MouseEvent) => {
      if (settingsRef.current && !settingsRef.current.contains(e.target as Node)) {
        setSettingsOpen(false)
      }
    }
    window.addEventListener('mousedown', onPointerDown)
    return () => window.removeEventListener('mousedown', onPointerDown)
  }, [settingsOpen])

  const viewOptions: readonly SegmentedOption<'mount' | 'code' | 'split'>[] = [
    {
      value: 'mount',
      label: '3D',
      title: 'Montaje 3D (1)',
      icon: (
        <svg viewBox="0 0 16 16" width="13" height="13" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
          <path d="M8 2l6 3.5v5L8 14l-6-3.5v-5L8 2z" />
          <path d="M8 2v12" />
        </svg>
      ),
    },
    {
      value: 'code',
      label: 'C++',
      title: 'Firmware C++ (2)',
      icon: (
        <svg viewBox="0 0 16 16" width="13" height="13" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
          <path d="M5 4L2 8l3 4M11 4l3 4-3 4" />
        </svg>
      ),
    },
    {
      value: 'split',
      label: 'Dividida',
      disabled: !canSplit,
      title: !canSplit
        ? 'Amplía la ventana para ver simultáneamente el montaje 3D y el código'
        : 'Vista dividida 3D + Firmware C++ (3)',
      icon: (
        <svg viewBox="0 0 16 16" width="13" height="13" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
          <rect x="2" y="2" width="12" height="12" rx="2" />
          <path d="M8 2v12" />
        </svg>
      ),
    },
  ]

  return (
    <header className="nx-header cf-cad-header">
      <div className="nx-brand">
        <div className="nx-project-info">
          <ProjectTitleEditor projectName={projectName} onRenameProject={onRenameProject} />
        </div>
      </div>

      <div className="nx-header-center">
        <SegmentedControl
          options={viewOptions}
          value={view}
          onChange={onViewChange}
          ariaLabel="Modo de visualización del editor"
        />

        {onOpenCommandPalette && (
          <button
            type="button"
            className="cf-cmdk-trigger"
            onClick={onOpenCommandPalette}
            title="Paleta de comandos e inserción (Ctrl+K)"
            aria-label="Abrir paleta de comandos (Ctrl+K)"
          >
            <svg viewBox="0 0 16 16" width="12" height="12" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
              <circle cx="7" cy="7" r="4.5" />
              <path d="M10.5 10.5L14 14" />
            </svg>
            <kbd className="cf-kbd">Ctrl+K</kbd>
          </button>
        )}

        {wiringPending && (
          <div className="nx-toolbar-status-badge">
            <span>Conectando {wiringPending.componentId}.{wiringPending.pinId}</span>
            {onCancelWiring && (
              <button
                type="button"
                onClick={onCancelWiring}
                className="nx-cancel-wiring-btn"
              >
                Esc
              </button>
            )}
          </div>
        )}
      </div>

      <div className="nx-actions">
        <button
          type="button"
          className={`nx-button nx-button-primary nx-sim-toolbar-btn${simError ? ' is-error' : isSimRunning ? ' active' : ''}`}
          onClick={onToggleSim}
          title="Ejecutar o pausar simulación DC MNA (F5)"
          aria-pressed={isSimRunning}
        >
          <span
            className="nx-sim-dot"
            data-status={simError ? 'error' : isSimRunning ? 'active' : 'idle'}
            aria-hidden="true"
          />
          <span>{simError ? 'Error MNA' : isSimRunning ? 'Simulando' : 'Simular DC'}</span>
        </button>

        <button
          type="button"
          className="nx-button nx-button-secondary cf-icon-btn"
          onClick={onUndo}
          disabled={canUndoState === false}
          title="Deshacer (Ctrl+Z)"
          aria-label="Deshacer último cambio"
        >
          <svg viewBox="0 0 16 16" width="14" height="14" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden="true">
            <path d="M4 6H11a3 3 0 1 1 0 6H7" />
            <path d="M6.5 3.5L4 6l2.5 2.5" />
          </svg>
        </button>

        <button
          type="button"
          className="nx-button nx-button-secondary cf-icon-btn"
          onClick={onRedo}
          disabled={canRedoState === false}
          title="Rehacer (Ctrl+Y)"
          aria-label="Rehacer último cambio"
        >
          <svg viewBox="0 0 16 16" width="14" height="14" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden="true">
            <path d="M12 6H5a3 3 0 1 0 0 6h4" />
            <path d="M9.5 3.5L12 6l-2.5 2.5" />
          </svg>
        </button>

        <ErcStatusButton
          diagnosticsOpen={diagnosticsOpen}
          onToggleDiagnostics={onToggleDiagnostics}
          ercViolationsCount={ercViolationsCount}
          hasErcError={hasErcError}
        />

        {onToggleLeftDock && (
          <button
            type="button"
            className="nx-button"
            data-active={leftDockOpen}
            onClick={onToggleLeftDock}
            aria-expanded={leftDockOpen}
            title="Alternar dock izquierdo ([)"
          >
            Catálogo
          </button>
        )}

        <button
          ref={toolsTriggerRef as React.RefObject<HTMLButtonElement>}
          type="button"
          className="nx-button"
          data-active={toolsOpen}
          onClick={(e) => onToggleTools(e.currentTarget)}
          aria-expanded={toolsOpen}
          aria-controls="editor-tools"
          title="Alternar inspector derecho (])"
        >
          Inspector
        </button>

        <div className="cf-settings-wrap" ref={settingsRef}>
          <button
            type="button"
            className="nx-button nx-button-secondary cf-icon-btn cf-settings-trigger"
            data-active={settingsOpen}
            onClick={() => setSettingsOpen((prev) => !prev)}
            aria-label="Configuración"
            aria-haspopup="menu"
            aria-expanded={settingsOpen}
            title="Configuración y cuenta"
          >
            <svg viewBox="0 0 20 20" width="15" height="15" fill="none" stroke="currentColor" strokeWidth="1.75" aria-hidden="true">
              <circle cx="10" cy="10" r="2.75" />
              <path d="M10 2.5v2M10 15.5v2M2.5 10h2M15.5 10h2M4.7 4.7l1.4 1.4M13.9 13.9l1.4 1.4M15.3 4.7l-1.4 1.4M6.1 13.9l-1.4 1.4" strokeLinecap="round" />
            </svg>
          </button>

          {(settingsOpen || accountOpen) && (
            <Suspense fallback={null}>
              <EditorSettingsMenu
                settingsOpen={settingsOpen}
                accountOpen={accountOpen}
                onCloseMenu={() => setSettingsOpen(false)}
                onOpenAccount={() => setAccountOpen(true)}
                onCloseAccount={() => setAccountOpen(false)}
              />
            </Suspense>
          )}
        </div>
      </div>
    </header>
  )
}

export const EditorHeader = React.memo(EditorHeaderComponent)
