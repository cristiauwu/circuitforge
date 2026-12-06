import { COMPONENT_DEFINITIONS } from '@circuitforge/netlist'
import type React from 'react'
import { useEffect, useMemo, useRef, useState } from 'react'
import { CIRCUIT_TEMPLATES } from '@/core/templates'
import { useDialogFocus } from '@/ui/useDialogFocus'

export interface CommandItem {
  id: string
  group: 'Acción' | 'Plantilla' | 'Componente' | 'Navegación'
  label: string
  hint?: string
  shortcut?: string
  keywords?: string
  run: () => void
}

export interface CommandPaletteProps {
  open: boolean
  onClose: () => void
  onAddComponent: (typeId: string) => void
  onLoadTemplate: (templateId: string) => void
  onToggleSim: () => void
  onSetView: (view: 'mount' | 'code' | 'split') => void
  onToggleLeftDock: () => void
  onToggleRightDock: () => void
  onToggleBottomDock: () => void
  onToggleZen: () => void
  onUndo: () => void
  onRedo: () => void
  onFrame: () => void
  onOpenExport?: (() => void) | undefined
  onNavigate: (to: string) => void
}

export function filterCommands(items: readonly CommandItem[], query: string): CommandItem[] {
  const q = query.trim().toLowerCase()
  if (!q) return items.slice(0, 24)
  return items
    .filter((item) => {
      const hay = `${item.label} ${item.hint ?? ''} ${item.keywords ?? ''} ${item.group}`.toLowerCase()
      return hay.includes(q)
    })
    .slice(0, 24)
}

export const CommandPalette: React.FC<CommandPaletteProps> = ({
  open,
  onClose,
  onAddComponent,
  onLoadTemplate,
  onToggleSim,
  onSetView,
  onToggleLeftDock,
  onToggleRightDock,
  onToggleBottomDock,
  onToggleZen,
  onUndo,
  onRedo,
  onFrame,
  onOpenExport,
  onNavigate,
}) => {
  const [query, setQuery] = useState('')
  const [activeIndex, setActiveIndex] = useState(0)
  const inputRef = useRef<HTMLInputElement | null>(null)
  const panelRef = useRef<HTMLDivElement | null>(null)
  useDialogFocus(open, panelRef, onClose)

  useEffect(() => {
    if (!open) return
    setQuery('')
    setActiveIndex(0)
    const timer = window.setTimeout(() => inputRef.current?.focus(), 10)
    return () => window.clearTimeout(timer)
  }, [open])

  const allCommands = useMemo<CommandItem[]>(() => {
    const actions: CommandItem[] = [
      {
        id: 'act-sim',
        group: 'Acción',
        label: 'Simular DC / Pausar simulación',
        shortcut: 'F5',
        keywords: 'mna spice run',
        run: onToggleSim,
      },
      {
        id: 'act-zen',
        group: 'Acción',
        label: 'Alternar Modo Zen (ocultar paneles)',
        shortcut: 'Ctrl+\\',
        keywords: 'zen fullscreen focus',
        run: onToggleZen,
      },
      {
        id: 'act-left-dock',
        group: 'Acción',
        label: 'Mostrar / ocultar dock izquierdo (Catálogo & Outliner)',
        shortcut: '[',
        run: onToggleLeftDock,
      },
      {
        id: 'act-right-dock',
        group: 'Acción',
        label: 'Mostrar / ocultar dock derecho (Inspector)',
        shortcut: ']',
        run: onToggleRightDock,
      },
      {
        id: 'act-bottom-dock',
        group: 'Acción',
        label: 'Mostrar / ocultar bandeja de telemetría',
        shortcut: 'Ctrl+J',
        run: onToggleBottomDock,
      },
      {
        id: 'act-view-mount',
        group: 'Acción',
        label: 'Vista: Montaje 3D',
        shortcut: '1',
        run: () => onSetView('mount'),
      },
      {
        id: 'act-view-code',
        group: 'Acción',
        label: 'Vista: Firmware C++',
        shortcut: '2',
        run: () => onSetView('code'),
      },
      {
        id: 'act-view-split',
        group: 'Acción',
        label: 'Vista: Dividida 3D + C++',
        shortcut: '3',
        run: () => onSetView('split'),
      },
      {
        id: 'act-frame',
        group: 'Acción',
        label: 'Encuadrar circuito en el viewport 3D',
        shortcut: 'F',
        run: onFrame,
      },
      {
        id: 'act-undo',
        group: 'Acción',
        label: 'Deshacer última edición',
        shortcut: 'Ctrl+Z',
        run: onUndo,
      },
      {
        id: 'act-redo',
        group: 'Acción',
        label: 'Rehacer edición',
        shortcut: 'Ctrl+Y',
        run: onRedo,
      },
      ...(onOpenExport
        ? [
            {
              id: 'act-export',
              group: 'Acción' as const,
              label: 'Exportar SPICE (.cir), BOM (.csv) o JSON',
              keywords: 'spice cir bom csv export',
              run: onOpenExport,
            },
          ]
        : []),
    ]

    const templates: CommandItem[] = CIRCUIT_TEMPLATES.map((tpl) => ({
      id: `tpl-${tpl.id}`,
      group: 'Plantilla',
      label: `Cargar plantilla: ${tpl.name}`,
      hint: tpl.badge,
      keywords: tpl.summary,
      run: () => onLoadTemplate(tpl.id),
    }))

    const navs: CommandItem[] = [
      {
        id: 'nav-projects',
        group: 'Navegación',
        label: 'Ir a Proyectos (Project Hub)',
        run: () => onNavigate('/proyectos'),
      },
      {
        id: 'nav-library',
        group: 'Navegación',
        label: 'Ir a Biblioteca de Componentes',
        run: () => onNavigate('/biblioteca'),
      },
    ]

    const components: CommandItem[] = COMPONENT_DEFINITIONS.map((def) => ({
      id: `add-${def.typeId}`,
      group: 'Componente',
      label: `Añadir ${def.name}`,
      hint: def.typeId,
      keywords: `${def.category} ${def.description}`,
      run: () => onAddComponent(def.typeId),
    }))

    return [...actions, ...templates, ...navs, ...components]
  }, [
    onAddComponent,
    onFrame,
    onLoadTemplate,
    onNavigate,
    onRedo,
    onSetView,
    onToggleBottomDock,
    onToggleLeftDock,
    onToggleRightDock,
    onToggleSim,
    onToggleZen,
    onUndo,
    onOpenExport,
  ])

  const filtered = useMemo(() => filterCommands(allCommands, query), [allCommands, query])

  if (!open) return null

  function handleKeyDown(event: React.KeyboardEvent<HTMLInputElement>) {
    if (event.key === 'Escape') {
      event.preventDefault()
      onClose()
      return
    }
    if (event.key === 'ArrowDown') {
      event.preventDefault()
      setActiveIndex((prev) => (filtered.length ? (prev + 1) % filtered.length : 0))
      return
    }
    if (event.key === 'ArrowUp') {
      event.preventDefault()
      setActiveIndex((prev) =>
        filtered.length ? (prev - 1 + filtered.length) % filtered.length : 0,
      )
      return
    }
    if (event.key === 'Enter' && filtered[activeIndex]) {
      event.preventDefault()
      filtered[activeIndex].run()
      onClose()
    }
  }

  return (
    <div
      className="cf-cmdk-backdrop"
      role="dialog"
      aria-modal="true"
      aria-label="Paleta de comandos de CircuitForge"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose()
      }}
    >
      <div ref={panelRef} className="cf-cmdk-panel" tabIndex={-1}>
        <div className="cf-cmdk-input-wrap">
          <svg
            viewBox="0 0 20 20"
            width="16"
            height="16"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
            aria-hidden="true"
          >
            <circle cx="9" cy="9" r="6" />
            <path d="M13.5 13.5L17 17" />
          </svg>
          <input
            ref={inputRef}
            className="cf-cmdk-input"
            type="search"
            value={query}
            onChange={(e) => {
              setQuery(e.target.value)
              setActiveIndex(0)
            }}
            onKeyDown={handleKeyDown}
            placeholder="Buscar acción, componente (resistor, esp32, led...) o plantilla..."
          />
          <kbd className="cf-kbd">Esc</kbd>
        </div>

        <ul className="cf-cmdk-list">
          {filtered.length === 0 ? (
            <li className="cf-cmdk-empty">Sin coincidencias para «{query}»</li>
          ) : (
            filtered.map((item, idx) => (
              <li key={item.id}>
                <button
                  type="button"
                  className={`cf-cmdk-item${idx === activeIndex ? ' is-active' : ''}`}
                  aria-current={idx === activeIndex ? 'true' : undefined}
                  onMouseEnter={() => setActiveIndex(idx)}
                  onClick={() => {
                    item.run()
                    onClose()
                  }}
                >
                  <span className="cf-cmdk-group">{item.group}</span>
                  <span className="cf-cmdk-label">{item.label}</span>
                  {item.hint && <span className="cf-cmdk-hint">{item.hint}</span>}
                  {item.shortcut && <kbd className="cf-kbd">{item.shortcut}</kbd>}
                </button>
              </li>
            ))
          )}
        </ul>
      </div>
    </div>
  )
}
