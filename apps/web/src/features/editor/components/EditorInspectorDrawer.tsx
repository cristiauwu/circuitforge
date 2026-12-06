import {
  BREADBOARD_TYPE_ID,
  type Component,
  type PinEndpoint,
  type Project,
} from '@circuitforge/netlist'
import { AnimatePresence, motion } from 'motion/react'
import { type FC, memo, type RefObject, useEffect, useMemo, useState } from 'react'
import { AnimatedTabs } from '@/components/ui/AnimatedTabs'
import type { ProjectController } from '@/features/nexo/projectController'
import { formatComponentName } from '@/features/nexo/spanishLabels'
import { CATALOG_INDEX, type CatalogFixture } from '@/lib/fixtures/components'
import { CodeWorkbenchPanel, ExpandIcon } from './CodeWorkbenchPanel'
import { InspectorPinsTab, InspectorSpecTab, InspectorSummaryTab } from './InspectorTabs'
import './EditorInspectorDrawer.css'

export type InspectorSectionTab = 'resumen' | 'pines' | 'ficha'

export interface EditorInspectorDrawerProps {
  toolsOpen: boolean
  onClose: () => void
  toolsRef: RefObject<HTMLElement | null>
  tool: 'part' | 'project'
  onToolChange: (tool: 'part' | 'project') => void
  selected: Component | null
  fixture?: CatalogFixture | undefined
  inspectedCatalogTypeId?: string | null | undefined
  onStartCatalogPlacement?: ((typeId: string) => void) | undefined
  project: Project | null
  controller: ProjectController | null | undefined
  setMessage: (msg: string) => void
  snapshotPendingWiring?: { componentId: string; pinId: string } | null | undefined
  onPin: (endpoint: PinEndpoint) => void
  notes: string
  onNotesChange: (notes: string) => void
  windowWidth: number
  onWireRemove: (wireId: string) => void
  isSimRunning?: boolean | undefined
  simError?: string | null | undefined
  onToggleSim?: (() => void) | undefined
  onOpenComponentConfig?: ((componentId: string) => void) | undefined
}

function resolveDrawerTitle(
  activeTab: InspectorSectionTab,
  selected: Component | null,
  activeFixture: CatalogFixture | undefined,
): string {
  if (activeTab === 'pines') return 'Distribución de pines'
  if (activeTab === 'ficha') return 'Ficha técnica'
  if (selected) return formatComponentName(selected)
  return activeFixture?.name ?? 'Componentes en el editor'
}

const EditorInspectorDrawerComponent: FC<EditorInspectorDrawerProps> = ({
  toolsOpen,
  toolsRef,
  selected,
  fixture,
  inspectedCatalogTypeId,
  project,
  controller,
  setMessage,
  snapshotPendingWiring,
  onPin,
  isSimRunning = false,
  simError = null,
  onToggleSim,
  onOpenComponentConfig,
}) => {
  const [activeTab, setActiveTab] = useState<InspectorSectionTab>('resumen')
  const [expandedPane, setExpandedPane] = useState<'none' | 'top' | 'try'>('none')
  const [activeSpecCompId, setActiveSpecCompId] = useState<string | null>(null)

  const components = project?.components ?? []
  const catalogFixture =
    !selected && inspectedCatalogTypeId ? CATALOG_INDEX.get(inspectedCatalogTypeId) : undefined
  const activeFixture = fixture ?? catalogFixture

  const specComponents = useMemo(
    () => components.filter((c) => c.typeId !== BREADBOARD_TYPE_ID),
    [components],
  )

  const resolvedSpecComp = useMemo(() => {
    if (selected && selected.typeId !== BREADBOARD_TYPE_ID) {
      const exact = specComponents.find((c) => c.id === activeSpecCompId)
      return exact ?? selected
    }
    return (
      specComponents.find((c) => c.id === activeSpecCompId) ??
      specComponents[0] ??
      components[0] ??
      null
    )
  }, [activeSpecCompId, components, selected, specComponents])

  useEffect(() => {
    if (selected) setActiveSpecCompId(selected.id)
  }, [selected])

  const toggleExpand = (target: 'top' | 'try') => {
    setExpandedPane((prev) => (prev === target ? 'none' : target))
  }

  const pinTargets = selected ? [selected] : components.slice(0, 4)

  return (
    <aside
      id="editor-tools"
      ref={toolsRef as RefObject<HTMLElement>}
      tabIndex={-1}
      className="nx-editor-tools cf-insp"
      data-open={toolsOpen}
      aria-label="Inspector del circuito y pruebas ESP32"
    >
      {expandedPane !== 'try' && (
        <div className="cf-insp-tabs" role="tablist" aria-label="Secciones del inspector">
          <AnimatedTabs
            activeId={activeTab}
            onValueChange={(id) => setActiveTab(id as InspectorSectionTab)}
          >
            <button type="button" role="tab" data-id="resumen" className="cf-insp-tab">
              Resumen
            </button>
            <button type="button" role="tab" data-id="pines" className="cf-insp-tab">
              Pines
            </button>
            <button type="button" role="tab" data-id="ficha" className="cf-insp-tab">
              Ficha Técnica
            </button>
          </AnimatedTabs>
        </div>
      )}

      <div
        className={`cf-insp-top${expandedPane === 'top' ? ' is-expanded' : ''}${expandedPane === 'try' ? ' is-collapsed' : ''}`}
      >
        <div className="cf-insp-head-row">
          <h2 className="cf-insp-title">{resolveDrawerTitle(activeTab, selected, activeFixture)}</h2>
          <button
            type="button"
            className="cf-insp-icon-btn"
            aria-label={expandedPane === 'top' ? 'Restaurar altura' : 'Expandir sección'}
            title={expandedPane === 'top' ? 'Restaurar' : 'Expandir'}
            onClick={() => toggleExpand('top')}
          >
            <ExpandIcon />
          </button>
        </div>

        <AnimatePresence mode="wait" initial={false}>
          <motion.div
            key={activeTab}
            initial={{ opacity: 0, y: 4 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -4 }}
            transition={{ duration: 0.14, ease: [0.23, 1, 0.32, 1] }}
          >
            {activeTab === 'resumen' && (
              <InspectorSummaryTab
                components={components}
                wireCount={(project?.wires ?? []).length}
                selectedId={selected?.id ?? null}
                controller={controller}
                onOpenComponentConfig={onOpenComponentConfig}
              />
            )}

            {activeTab === 'pines' && (
              <InspectorPinsTab
                project={project}
                pinTargets={pinTargets}
                snapshotPendingWiring={snapshotPendingWiring}
                onPin={onPin}
              />
            )}

            {activeTab === 'ficha' && (
              <InspectorSpecTab
                specComponents={specComponents}
                resolvedSpecComp={resolvedSpecComp}
                onSelectSpecComp={setActiveSpecCompId}
              />
            )}
          </motion.div>
        </AnimatePresence>
      </div>

      <CodeWorkbenchPanel
        components={components}
        isExpanded={expandedPane === 'try'}
        isCollapsed={expandedPane === 'top'}
        onToggleExpand={() => toggleExpand('try')}
        isSimRunning={isSimRunning}
        simError={simError}
        onToggleSim={onToggleSim}
        setMessage={setMessage}
      />
    </aside>
  )
}

export const EditorInspectorDrawer = memo(EditorInspectorDrawerComponent)
