/**
 * @circuitforge/web — Cajón lateral del catálogo de piezas (Apple HIG & Emil Design Eng).
 */

import { X } from 'lucide-react'
import React, { useState } from 'react'
import { AnimatedTabs } from '@/components/ui/AnimatedTabs'
import {
  BREADBOARD_TYPE_ID,
  type Category,
  type Component,
  type PinEndpoint,
  type Project,
} from '@circuitforge/netlist'
import { BreadboardContacts } from '@/features/nexo/BreadboardContacts'
import { BreadboardMountPanel } from '@/features/nexo/BreadboardMountPanel'
import { ComponentParameters } from '@/features/nexo/ComponentParameters'
import { ComponentPreview } from '@/features/nexo/ComponentPreview'
import type { ProjectController } from '@/features/nexo/projectController'
import { useNexoSession } from '@/features/nexo/session'
import { formatComponentName, formatPinLabel } from '@/features/nexo/spanishLabels'
import { isEditableType } from '@/features/nexo/capabilities'
import { CATALOG, CATEGORIES, CATEGORY_LABELS, type CatalogFixture } from '@/lib/fixtures/components'

export interface EditorCatalogDrawerProps {
  catalogOpen: boolean
  onClose: () => void
  catalogRef: React.RefObject<HTMLElement | null>
  query: string
  onQueryChange: (query: string) => void
  category: Category | 'all'
  onCategoryChange: (category: Category | 'all') => void
  catalog: readonly CatalogFixture[]
  onSelectCatalogPart: (typeId: string) => void
  onStartPlacement: (typeId: string) => void
  inspectedTypeId?: string | null | undefined
  placingTypeId?: string | null | undefined
  draggingTypeId?: string | null | undefined
  onCatalogDragStart?: ((typeId: string) => void) | undefined
  onCatalogDragEnd?: (() => void) | undefined
  windowWidth: number
  project?: Project | null | undefined
  selectedId?: string | null | undefined
  onSelectComponent?: ((id: string) => void) | undefined
  onFocusComponent?: ((id: string) => void) | undefined
  activeTab?: 'catalog' | 'outliner' | undefined
  onTabChange?: ((tab: 'catalog' | 'outliner') => void) | undefined
  selected?: Component | null | undefined
  fixture?: CatalogFixture | undefined
  controller?: ProjectController | null | undefined
  setMessage?: ((msg: string) => void) | undefined
  snapshotPendingWiring?: { componentId: string; pinId: string } | null | undefined
  onPin?: ((endpoint: PinEndpoint) => void) | undefined
}

const EditorCatalogDrawerComponent: React.FC<EditorCatalogDrawerProps> = ({
  catalogOpen,
  onClose,
  catalogRef,
  query,
  onQueryChange,
  category,
  onCategoryChange,
  catalog,
  onSelectCatalogPart,
  onStartPlacement,
  inspectedTypeId,
  placingTypeId,
  draggingTypeId,
  onCatalogDragStart,
  onCatalogDragEnd,
  windowWidth,
  project,
  selectedId: _selectedId,
  onSelectComponent: _onSelectComponent,
  onFocusComponent: _onFocusComponent,
  activeTab: controlledTab,
  onTabChange,
  selected = null,
  fixture,
  controller,
  setMessage,
  snapshotPendingWiring,
  onPin,
}) => {
  const [internalTab, setInternalTab] = useState<'catalog' | 'outliner'>('catalog')
  const activeTab = controlledTab ?? internalTab
  const setActiveTab = (tab: 'catalog' | 'outliner') => {
    setInternalTab(tab)
    onTabChange?.(tab)
  }
  const countByType = new Map<string, number>()
  for (const comp of project?.components ?? []) {
    countByType.set(comp.typeId, (countByType.get(comp.typeId) ?? 0) + 1)
  }

  return (
    <aside
      id="editor-catalog"
      ref={catalogRef as React.RefObject<HTMLElement>}
      tabIndex={-1}
      className="nx-editor-catalog cf-left-dock"
      data-open={catalogOpen}
      hidden={!catalogOpen}
      aria-hidden={!catalogOpen}
      aria-label="Catálogo y Outliner"
      onBlur={(event) => {
        if (windowWidth <= 650 && !event.currentTarget.contains(event.relatedTarget)) {
          onClose()
        }
      }}
    >
      <div className="cf-dock-tabs">
        <div role="tablist" aria-label="Vistas del panel izquierdo" style={{ display: 'flex', flex: 1, gap: '4px', minWidth: 0 }}>
          <AnimatedTabs
            activeId={activeTab}
            onValueChange={(id) => setActiveTab(id as 'catalog' | 'outliner')}
          >
            <button
              id="tab-catalog"
              data-id="catalog"
              type="button"
              role="tab"
              aria-controls="panel-catalog"
              className={`cf-dock-tab${activeTab === 'catalog' ? ' is-active' : ''}`}
            >
              Catálogo
            </button>
            <button
              id="tab-outliner"
              data-id="outliner"
              type="button"
              role="tab"
              aria-controls="panel-outliner"
              className={`cf-dock-tab${activeTab === 'outliner' ? ' is-active' : ''}`}
            >
              Ajustes
            </button>
          </AnimatedTabs>
        </div>
        <button
          type="button"
          className="nx-catalog-close cf-dock-close inline-flex items-center justify-center"
          aria-label="Ocultar panel izquierdo"
          onClick={onClose}
        >
          <X className="h-3.5 w-3.5" aria-hidden="true" />
        </button>
      </div>

      {activeTab === 'outliner' ? (
        <div
          id="panel-outliner"
          role="tabpanel"
          aria-labelledby="tab-outliner"
          style={{ display: 'flex', flexDirection: 'column', flex: 1, minHeight: 0, overflowY: 'auto', padding: selected ? '12px' : 0 }}
        >
          {selected ? (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
              {fixture && (
                <ComponentPreview
                  typeId={fixture.typeId}
                  name={fixture.name}
                  size="detail"
                  className="nx-inspector-preview"
                />
              )}
              <div className="nx-instance-actions">
                <button
                  type="button"
                  className="nx-button nx-button-secondary cf-btn--compact"
                  disabled={project?.mounts?.some((mount) => mount.componentId === selected.id)}
                  onClick={() => {
                    useNexoSession.getState().continueWork()
                    controller?.rotate()
                  }}
                >
                  Rotar 90°
                </button>
                <button
                  type="button"
                  className="nx-button nx-button-destructive cf-btn--compact"
                  onClick={() => {
                    useNexoSession.getState().continueWork()
                    controller?.remove()
                  }}
                >
                  Eliminar
                </button>
              </div>
              <ComponentParameters
                component={selected}
                onUpdate={(key, value) => {
                  useNexoSession.getState().continueWork()
                  const res = controller?.updateParameter(selected.id, key, value) ?? {
                    ok: false,
                    error: 'El proyecto aún no está disponible.',
                  }
                  if (res.ok) {
                    setMessage?.(`Parámetro de ${formatComponentName(selected)} actualizado.`)
                  } else if (res.error) {
                    setMessage?.(res.error)
                  }
                  return res
                }}
              />
              {project && (
                <BreadboardMountPanel
                  key={selected.id}
                  project={project}
                  component={selected}
                  onMount={(boardId, anchor, rotation) => {
                    useNexoSession.getState().continueWork()
                    const res = controller?.mountComponent(
                      selected.id,
                      boardId,
                      anchor,
                      rotation,
                    ) ?? { ok: false, error: 'El proyecto aún no está disponible.' }
                    if (res.ok) {
                      setMessage?.(
                        `${formatComponentName(selected)} montado en Protoboard (${formatPinLabel(anchor)}).`,
                      )
                    }
                    return res
                  }}
                  onUnmount={() => {
                    useNexoSession.getState().continueWork()
                    const res = controller?.unmountComponent(selected.id) ?? {
                      ok: false,
                      error: 'El proyecto aún no está disponible.',
                    }
                    if (res.ok) {
                      setMessage?.(`${formatComponentName(selected)} desmontado de la protoboard.`)
                    }
                    return res
                  }}
                />
              )}
              {selected.typeId === BREADBOARD_TYPE_ID && onPin && (
                <BreadboardContacts
                  key={selected.id}
                  component={selected}
                  pending={snapshotPendingWiring ?? null}
                  onPin={(componentId, pinId) => onPin({ componentId, pinId })}
                />
              )}
            </div>
          ) : (
            <div style={{ padding: '16px 8px', textAlign: 'center', color: 'var(--cf-ink-muted, #64748b)', fontSize: '12.5px', lineHeight: 1.5 }}>
              Selecciona una pieza en el lienzo 3D o en <strong>Resumen</strong> para configurar sus parámetros.
            </div>
          )}
        </div>
      ) : (
        <div
          id="panel-catalog"
          role="tabpanel"
          aria-labelledby="tab-catalog"
          style={{ display: 'flex', flexDirection: 'column', flex: 1, minHeight: 0 }}
        >
          <div className="nx-palette-header cf-palette-compact-head">
            <input
              id="editor-piece-search"
              className="nx-input cf-compact-search"
              type="search"
              aria-label="Buscar componente en catálogo"
              placeholder="Buscar pieza (resistor, led, esp32)…"
              autoCapitalize="none"
              enterKeyHint="search"
              value={query}
              onChange={(e) => onQueryChange(e.target.value)}
            />

            <div className="cf-cat-select-row">
              <select
                id="editor-piece-category"
                className="nx-input cf-compact-select"
                aria-label="Filtrar por categoría"
                value={category}
                style={{ colorScheme: 'light' }}
                onChange={(e) => onCategoryChange(e.target.value as Category | 'all')}
              >
                <option value="all">
                  Todas las categorías ({CATALOG.filter((p) => isEditableType(p.typeId)).length})
                </option>
                {CATEGORIES.filter((item) =>
                  CATALOG.some((part) => part.category === item && isEditableType(part.typeId)),
                ).map((item) => (
                  <option key={item} value={item}>
                    {CATEGORY_LABELS[item]}
                  </option>
                ))}
              </select>
              <span className="cf-cat-count" role="status">
                {catalog.length}
              </span>
            </div>
          </div>

          <div className="nx-palette-list cf-compact-list">
            {catalog.length === 0 ? (
              <div className="nx-palette-empty" role="status">
                <p>Sin coincidencias.</p>
                <button
                  type="button"
                  className="nx-button nx-button-secondary nx-palette-reset"
                  onClick={() => {
                    onQueryChange('')
                    onCategoryChange('all')
                  }}
                >
                  Restablecer
                </button>
              </div>
            ) : (
              catalog.map((part) => {
                const isSelected = inspectedTypeId === part.typeId
                const isPlacing = placingTypeId === part.typeId
                const isDragging = draggingTypeId === part.typeId
                const placedCount = countByType.get(part.typeId) ?? 0
                const rowClasses = [
                  'cf-catalog-row',
                  isSelected ? 'is-selected' : '',
                  isPlacing ? 'is-placing' : '',
                  isDragging ? 'is-dragging' : '',
                ]
                  .filter(Boolean)
                  .join(' ')

                return (
                  <div key={part.typeId} className={rowClasses}>
                    <button
                      type="button"
                      className="cf-row-info"
                      aria-pressed={isSelected}
                      draggable
                      onDragStart={(e) => {
                        e.dataTransfer.setData('text/circuitforge-type', part.typeId)
                        e.dataTransfer.effectAllowed = 'copy'
                        onCatalogDragStart?.(part.typeId)
                      }}
                      onDragEnd={() => onCatalogDragEnd?.()}
                      style={{
                        border: 0,
                        background: 'transparent',
                        textAlign: 'left',
                        padding: 0,
                        cursor: 'pointer',
                        display: 'flex',
                        alignItems: 'center',
                        gap: '10px',
                        flex: 1,
                        minWidth: 0,
                      }}
                      title={`${part.name} — Clic para ver especificaciones; arrastra o pulsa + para colocar`}
                      onClick={() => onSelectCatalogPart(part.typeId)}
                    >
                      <ComponentPreview
                        typeId={part.typeId}
                        name={part.name}
                        size="compact"
                        className="cf-row-thumb"
                      />
                      <span style={{ display: 'flex', flexDirection: 'column', minWidth: 0, flex: 1 }}>
                        <span className="cf-row-name">
                          {part.name}
                          {placedCount > 0 && (
                            <span className="cf-row-count" title={`${placedCount} en escena`}>
                              ×{placedCount}
                            </span>
                          )}
                        </span>
                      </span>
                    </button>
                    <button
                      type="button"
                      className={`cf-row-add${isPlacing ? ' is-placing' : ''}`}
                      title={`Colocar ${part.name} en el lienzo`}
                      aria-label={`Colocar ${part.name} en el lienzo`}
                      aria-pressed={isPlacing}
                      onClick={(e) => {
                        e.stopPropagation()
                        onStartPlacement(part.typeId)
                      }}
                    >
                      +
                    </button>
                  </div>
                )
              })
            )}
          </div>
        </div>
      )}
    </aside>
  )
}

export const EditorCatalogDrawer = React.memo(EditorCatalogDrawerComponent)
