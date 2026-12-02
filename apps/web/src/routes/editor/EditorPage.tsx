import type { Category, PinEndpoint, Rotation } from '@circuitforge/netlist'
import {
  type CSSProperties,
  lazy,
  Suspense,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react'
import { useLocation, useNavigate } from 'react-router-dom'
import { CIRCUIT_TEMPLATES, findCircuitTemplate, instantiateTemplateProject } from '@/core/templates'
import { useAutoSaveProject } from '@/core/useAutoSaveProject'
import { resolveShortcut, toKeyEventLike } from '@/features/editor/canvas/keyboardShortcuts'
import { EditorCatalogDrawer } from '@/features/editor/components/EditorCatalogDrawer'
import { EditorFloatingDock } from '@/features/editor/components/EditorFloatingDock'
import { EditorHeader } from '@/features/editor/components/EditorHeader'
import { EditorStatusBar } from '@/features/editor/components/EditorStatusBar'
import { type CadTool, EditorToolRail } from '@/features/editor/components/EditorToolRail'

const EditorInspectorDrawer = lazy(() =>
  import('@/features/editor/components/EditorInspectorDrawer').then((m) => ({
    default: m.EditorInspectorDrawer,
  })),
)
import { WorkspaceSplit } from '@/features/editor/workspace/WorkspaceSplit'
import { canShowSplit, clampSplitWidth } from '@/features/editor/workspace/workspaceLayout'
import { isEditableType } from '@/features/nexo/capabilities'
import { NexoScene, type ProjectSceneActions, type SceneAPI } from '@/features/nexo/NexoScene'
import { createProjectController, type ProjectSnapshot } from '@/features/nexo/projectController'
import { useNexoSession } from '@/features/nexo/session'
import { generateFirmwareDefines } from '@/features/simulation/firmwareBridge'
import { useErcStore } from '@/features/simulation/useErcStore'
import {
  computeElectricalFingerprint,
  useSimulationStore,
} from '@/features/simulation/useSimulationStore'
import { useEditorStore } from '@/lib/editor/useEditorStore'
import { CATALOG, CATALOG_INDEX } from '@/lib/fixtures/components'
import './EditorWorkspaceBase.css'
import './EditorPage.css'

const CommandPalette = lazy(() =>
  import('@/features/editor/components/CommandPalette').then((m) => ({
    default: m.CommandPalette,
  })),
)
const ShortcutsModal = lazy(() =>
  import('@/features/editor/components/ShortcutsModal').then((m) => ({
    default: m.ShortcutsModal,
  })),
)
const TelemetryDashboardTray = lazy(() =>
  import('@/features/editor/components/TelemetryDashboardTray').then((m) => ({
    default: m.TelemetryDashboardTray,
  })),
)
const ExportModal = lazy(() =>
  import('@/features/editor/components/ExportModal').then((m) => ({
    default: m.ExportModal,
  })),
)
const ErcOverlayPanel = lazy(() =>
  import('@/features/editor/components/ErcOverlayPanel').then((m) => ({
    default: m.ErcOverlayPanel,
  })),
)
const SimulationOverlayPanel = lazy(() =>
  import('@/features/editor/components/SimulationOverlayPanel').then((m) => ({
    default: m.SimulationOverlayPanel,
  })),
)
const ActuatorControlHUD = lazy(() =>
  import('@/features/editor/components/ActuatorControlHUD').then((m) => ({
    default: m.ActuatorControlHUD,
  })),
)
const WireConfirmDialog = lazy(() =>
  import('@/features/editor/components/WireConfirmDialog').then((m) => ({
    default: m.WireConfirmDialog,
  })),
)
const WireBarHUD = lazy(() =>
  import('@/features/editor/components/WireBarHUD').then((m) => ({
    default: m.WireBarHUD,
  })),
)
const ProbeCalloutHUD = lazy(() =>
  import('@/features/editor/components/ProbeCalloutHUD').then((m) => ({
    default: m.ProbeCalloutHUD,
  })),
)
const WiringGuideOverlay = lazy(() =>
  import('@/features/editor/components/WiringGuideOverlay').then((m) => ({
    default: m.WiringGuideOverlay,
  })),
)

function isEditableTarget(target: EventTarget | null): boolean {
  const el = target as HTMLElement | null
  const tag = el?.tagName
  return tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || Boolean(el?.isContentEditable)
}

export function EditorPage() {
  useAutoSaveProject()
  const navigate = useNavigate()
  const [snapshot, setSnapshot] = useState<ProjectSnapshot | null>(null)
  const controllerRef = useRef<ReturnType<typeof createProjectController> | null>(null)
  const sceneRef = useRef<SceneAPI | null>(null)
  const centerRef = useRef<HTMLDivElement>(null)
  const [centerWidth, setCenterWidth] = useState(800)
  const [windowWidth, setWindowWidth] = useState(() => window.innerWidth)
  const [query, setQuery] = useState('')
  const [category, setCategory] = useState<Category | 'all'>('all')
  const [tool, setTool] = useState<'part' | 'project'>('part')
  const [activeCadTool, setActiveCadTool] = useState<CadTool>('select')
  const [catalogOpen, setCatalogOpen] = useState(() => window.innerWidth >= 1024)
  const [leftTab, setLeftTab] = useState<'catalog' | 'outliner'>('catalog')
  const [toolsOpen, setToolsOpen] = useState(true)
  const [zenMode, setZenMode] = useState(false)
  const [commandPaletteOpen, setCommandPaletteOpen] = useState(false)
  const [shortcutsOpen, setShortcutsOpen] = useState(false)
  const [exportModalOpen, setExportModalOpen] = useState(false)
  const [selectedWireId, setSelectedWireId] = useState<string | null>(null)
  const [pendingWireDisconnectId, setPendingWireDisconnectId] = useState<string | null>(null)
  const [inspectedCatalogTypeId, setInspectedCatalogTypeId] = useState<string | null>(null)
  const [pendingPlacement, setPendingPlacement] = useState<{
    typeId: string
    rotation: Rotation
    valid: boolean
  } | null>(null)
  const [draggingCatalogTypeId, setDraggingCatalogTypeId] = useState<string | null>(null)
  const draggingCatalogTypeRef = useRef<string | null>(null)
  const lastPointerRef = useRef<{ x: number; y: number } | null>(null)
  const placementDownRef = useRef<{ x: number; y: number } | null>(null)
  const [projectionMode, setProjectionMode] = useState<'perspective' | 'orthographic'>('perspective')
  const catalogRef = useRef<HTMLElement>(null)
  const toolsRef = useRef<HTMLElement>(null)
  const catalogTriggerRef = useRef<HTMLButtonElement | null>(null)
  const toolsTriggerRef = useRef<HTMLButtonElement | null>(null)
  const location = useLocation()
  const [hoveredPin, setHoveredPin] = useState<PinEndpoint | null>(null)

  const closeDrawer = useCallback((drawer: 'catalog' | 'tools', restoreFocus = true) => {
    const panel = drawer === 'catalog' ? catalogRef.current : toolsRef.current
    const trigger = drawer === 'catalog' ? catalogTriggerRef.current : toolsTriggerRef.current
    const responsive = window.innerWidth <= (drawer === 'catalog' ? 650 : 1000)
    if (restoreFocus && responsive && panel?.contains(document.activeElement)) {
      const fallback = document.querySelector<HTMLButtonElement>(
        '.nx-center-toolbar button[aria-controls="editor-tools"]',
      )
      ;(trigger ?? fallback)?.focus({ preventScroll: true })
    }
    if (drawer === 'catalog') setCatalogOpen(false)
    else setToolsOpen(false)
  }, [])

  const toggleDrawer = (drawer: 'catalog' | 'tools', trigger: HTMLButtonElement) => {
    useNexoSession.getState().continueWork()
    if (drawer === 'catalog') {
      catalogTriggerRef.current = trigger
      setToolsOpen(false)
      if (catalogOpen) closeDrawer('catalog')
      else setCatalogOpen(true)
    } else {
      toolsTriggerRef.current = trigger
      setCatalogOpen(false)
      if (toolsOpen) closeDrawer('tools')
      else setToolsOpen(true)
    }
  }

  useEffect(() => {
    if (catalogOpen && window.innerWidth <= 650) catalogRef.current?.focus()
    if (toolsOpen && window.innerWidth <= 1000) toolsRef.current?.focus()
  }, [catalogOpen, toolsOpen])

  useEffect(() => {
    if (new URLSearchParams(location.search).get('help') !== 'idea') return
    setTool('project')
    setCatalogOpen(false)
    setToolsOpen(true)
    const frame = requestAnimationFrame(() => {
      document.getElementById('nexo-notes')?.focus({ preventScroll: true })
    })
    return () => cancelAnimationFrame(frame)
  }, [location])

  const [diagnosticsOpen, setDiagnosticsOpen] = useState(false)
  const [ercOpen, setErcOpen] = useState(false)
  const ercTriggerRef = useRef<HTMLElement | null>(null)
  const [simOpen, setSimOpen] = useState(false)
  const simTriggerRef = useRef<HTMLElement | null>(null)
  const [message, setMessage] = useState('')
  const [cameraView, setCameraView] = useState<'perspective' | 'top'>('perspective')
  const [copiedCode, setCopiedCode] = useState(false)

  useEffect(() => {
    if (!message) return
    const timer = window.setTimeout(() => setMessage(''), 4500)
    return () => window.clearTimeout(timer)
  }, [message])

  const code = useNexoSession((s) => s.code)
  const notes = useNexoSession((s) => s.notes)
  const view = useNexoSession((s) => s.view)
  const ratio = useNexoSession((s) => s.splitRatio)

  const isSimRunning = useSimulationStore((s) => s.isRunning)
  const simError = useSimulationStore((s) => s.error)
  const toggleSimulation = useSimulationStore((s) => s.toggleSimulation)
  const executeSimulation = useSimulationStore((s) => s.execute)

  const ercViolations = useErcStore((s) => s.violations)
  const ercViolationsCount = useErcStore((s) => s.violationsCount)
  const hasErcError = useErcStore((s) => s.hasError)

  const lastSolvedRef = useRef<{
    fingerprint: string
    voltages: Readonly<Record<string, number>>
  } | null>(null)
  const electricalFingerprint = useMemo(
    () => (snapshot?.project ? computeElectricalFingerprint(snapshot.project) : ''),
    [snapshot?.project],
  )

  // Sincronización atómica desacoplada de proyecto y simulación con el store ERC
  useEffect(() => {
    let cancelled = false
    const proj = snapshot?.project ?? null
    if (!proj) {
      lastSolvedRef.current = null
      useErcStore.getState().syncWithProject(null)
      return
    }

    if (!isSimRunning) {
      lastSolvedRef.current = null
      useErcStore.getState().syncWithProject(proj)
      return
    }

    if (lastSolvedRef.current?.fingerprint === electricalFingerprint) {
      useErcStore.getState().syncWithProject(proj, lastSolvedRef.current.voltages)
      return
    }

    void executeSimulation(proj).then((res) => {
      if (cancelled) return
      if (res.ok) {
        lastSolvedRef.current = { fingerprint: electricalFingerprint, voltages: res.voltages }
        useErcStore.getState().syncWithProject(proj, res.voltages)
      } else {
        lastSolvedRef.current = null
        useErcStore.getState().syncWithProject(proj)
      }
    })
    return () => {
      cancelled = true
    }
  }, [isSimRunning, electricalFingerprint, snapshot?.project, executeSimulation])

  const setCode = useNexoSession((s) => s.setCode)
  const setNotes = useNexoSession((s) => s.setNotes)
  const setView = useNexoSession((s) => s.setView)
  const setSplitRatio = useNexoSession((s) => s.setSplitRatio)
  const split = view === 'split' && canShowSplit(centerWidth)
  const showMount = true
  const showCode = false
  const schematicWidth = clampSplitWidth(centerWidth * ratio, centerWidth)
  const project = snapshot?.project
  const selected = project?.components.find((c) => c.id === snapshot?.selectedId)
  const fixture = selected ? CATALOG_INDEX.get(selected.typeId) : undefined
  const wires = project?.wires ?? []
  const canSplitWithAutoCollapse = canShowSplit(centerWidth + (catalogOpen ? 256 : 0))

  const catalog = CATALOG.filter(
    (item) =>
      isEditableType(item.typeId) &&
      (category === 'all' || item.category === category) &&
      `${item.name} ${item.typeId} ${item.description}`
        .toLocaleLowerCase('es')
        .includes(query.toLocaleLowerCase('es')),
  )

  useEffect(() => {
    const controller = createProjectController(setSnapshot, setMessage)
    controllerRef.current = controller
    setSnapshot(controller.getSnapshot())
    return () => {
      controller.cancel()
      controller.dispose()
      controllerRef.current = null
    }
  }, [])

  useEffect(() => {
    const center = centerRef.current
    if (!center) return
    const update = () => {
      setCenterWidth(center.clientWidth)
      setWindowWidth(window.innerWidth)
    }
    update()
    const observer = new ResizeObserver(update)
    observer.observe(center)
    window.addEventListener('resize', update)
    return () => {
      observer.disconnect()
      window.removeEventListener('resize', update)
    }
  }, [])

  const addPiece = useCallback((pTypeId: string) => {
    useNexoSession.getState().continueWork()
    controllerRef.current?.add(pTypeId)
  }, [])

  const selectCatalogPart = useCallback((typeId: string) => {
    useNexoSession.getState().continueWork()
    controllerRef.current?.select(null)
    setSelectedWireId(null)
    setInspectedCatalogTypeId(typeId)
    setTool('part')
    setToolsOpen(true)
  }, [])

  const cancelPlacement = useCallback(() => {
    setPendingPlacement(null)
    sceneRef.current?.setPlacementPreview(null)
  }, [])

  const startPlacement = useCallback((typeId: string) => {
    useNexoSession.getState().continueWork()
    controllerRef.current?.cancel()
    setInspectedCatalogTypeId(typeId)
    setPendingPlacement({ typeId, rotation: 0, valid: true })
    const name = CATALOG_INDEX.get(typeId)?.name ?? typeId
    setMessage(`Modo colocación: haz clic en el lienzo 3D para situar ${name} (R rota, Esc cancela).`)
  }, [])

  const requestWireDisconnect = useCallback((wireId: string) => {
    useNexoSession.getState().continueWork()
    setPendingWireDisconnectId(wireId)
  }, [])

  const confirmWireDisconnect = useCallback((wireId: string) => {
    useNexoSession.getState().continueWork()
    controllerRef.current?.removeWire(wireId)
    setPendingWireDisconnectId(null)
    setSelectedWireId((prev) => (prev === wireId ? null : prev))
    setMessage(`Cable ${wireId} desconectado.`)
  }, [])

  const cancel = useCallback(() => {
    useNexoSession.getState().continueWork()
    controllerRef.current?.cancel()
  }, [])

  const pin = useCallback((endpoint: PinEndpoint) => {
    useNexoSession.getState().continueWork()
    controllerRef.current?.pin(endpoint)
  }, [])

  const loadTemplateById = useCallback((templateId: string) => {
    const tpl = findCircuitTemplate(templateId)
    if (!tpl) return
    const instance = instantiateTemplateProject(tpl)
    useSimulationStore.getState().reset()
    useEditorStore.getState().loadProject(instance.project)
    useNexoSession.getState().setCode(instance.code)
    useNexoSession.getState().setNotes(instance.notes)
    useNexoSession.getState().continueWork()
    sceneRef.current?.frameProject()
  }, [])

  useEffect(() => {
    const tplParam = new URLSearchParams(location.search).get('tpl')
    if (!tplParam) return
    loadTemplateById(tplParam)
    navigate('/editor', { replace: true })
  }, [location.search, loadTemplateById, navigate])

  useEffect(() => {
    if (selectedWireId && !wires.some((w) => w.id === selectedWireId)) {
      setSelectedWireId(null)
    }
  }, [selectedWireId, wires])

  useEffect(() => {
    if (snapshot?.selectedId) {
      setInspectedCatalogTypeId(null)
    }
  }, [snapshot?.selectedId])

  useEffect(() => {
    const plainKeyHandlers: Record<string, () => void> = {
      '1': () => setView('mount'),
      '2': () => setView('code'),
      '3': () => {
        if (!canSplitWithAutoCollapse) return
        if ((!canShowSplit(centerWidth) || centerWidth < 1050) && catalogOpen) setCatalogOpen(false)
        setView('split')
      },
      '[': () => setCatalogOpen((prev) => !prev),
      ']': () => setToolsOpen((prev) => !prev),
      v: () => setActiveCadTool('select'),
      w: () => setActiveCadTool('wire'),
      p: () => setActiveCadTool('probe'),
      a: () => setCatalogOpen(true),
      f: () => sceneRef.current?.frameProject(),
      '?': () => setShortcutsOpen((prev) => !prev),
    }

    const onKeyDown = (event: KeyboardEvent) => {
      const mod = event.ctrlKey || event.metaKey
      if (mod && event.key.toLowerCase() === 'k') {
        event.preventDefault()
        setCommandPaletteOpen((prev) => !prev)
        return
      }
      if (event.key === 'F5') {
        event.preventDefault()
        useNexoSession.getState().continueWork()
        const activeProject = useEditorStore.getState().project
        setErcOpen(false)
        if (!useSimulationStore.getState().isRunning) {
          if (activeProject) toggleSimulation(activeProject)
          setSimOpen(true)
        } else {
          setSimOpen((prev) => !prev)
        }
        return
      }
      if (mod && event.key.toLowerCase() === 'j') {
        event.preventDefault()
        setDiagnosticsOpen((prev) => !prev)
        return
      }
      if (mod && event.key === '\\') {
        event.preventDefault()
        setZenMode((prev) => !prev)
        return
      }
      if (event.defaultPrevented || isEditableTarget(event.target)) return
      if (event.key === 'Escape') {
        event.preventDefault()
        if (pendingWireDisconnectId) {
          setPendingWireDisconnectId(null)
          return
        }
        if (commandPaletteOpen) {
          setCommandPaletteOpen(false)
          return
        }
        if (exportModalOpen) {
          setExportModalOpen(false)
          return
        }
        if (shortcutsOpen) {
          setShortcutsOpen(false)
          return
        }
        if (ercOpen) {
          setErcOpen(false)
          return
        }
        if (simOpen) {
          setSimOpen(false)
          return
        }
        if (pendingPlacement) {
          cancelPlacement()
          setMessage('Colocación cancelada.')
          return
        }
        if (snapshot?.wiring.pending) {
          controllerRef.current?.cancel()
          return
        }
        if (selectedWireId) {
          setSelectedWireId(null)
          return
        }
        controllerRef.current?.cancel()
        return
      }
      if (!mod && !event.altKey && event.key.toLowerCase() === 'r' && pendingPlacement) {
        event.preventDefault()
        const nextRotation = ((pendingPlacement.rotation + 90) % 360) as Rotation
        const preview = sceneRef.current?.setPlacementPreview(
          pendingPlacement.typeId,
          lastPointerRef.current?.x,
          lastPointerRef.current?.y,
          nextRotation,
        )
        setPendingPlacement((prev) =>
          prev ? { ...prev, rotation: nextRotation, valid: preview?.valid ?? prev.valid } : null,
        )
        return
      }
      if (
        !mod &&
        !event.altKey &&
        (event.key === 'Delete' || event.key === 'Backspace') &&
        selectedWireId &&
        !snapshot?.selectedId
      ) {
        event.preventDefault()
        requestWireDisconnect(selectedWireId)
        return
      }
      const plainHandler = !mod && !event.altKey ? plainKeyHandlers[event.key.toLowerCase()] : undefined
      if (plainHandler) {
        plainHandler()
        return
      }
      const action = resolveShortcut(toKeyEventLike(event), {
        hasSelection: Boolean(snapshot?.selectedId),
      })
      if (action.kind === 'none') return

      useNexoSession.getState().continueWork()
      switch (action.kind) {
        case 'undo':
          event.preventDefault()
          controllerRef.current?.undo()
          break
        case 'redo':
          event.preventDefault()
          controllerRef.current?.redo()
          break
        case 'rotate':
          event.preventDefault()
          controllerRef.current?.rotate()
          break
        case 'delete':
          event.preventDefault()
          controllerRef.current?.remove()
          break
      }
    }
    const onBlur = () => {
      controllerRef.current?.cancel()
    }
    const onPointerCancel = () => {
      controllerRef.current?.cancel()
    }
    window.addEventListener('keydown', onKeyDown)
    window.addEventListener('blur', onBlur)
    window.addEventListener('pointercancel', onPointerCancel)
    return () => {
      window.removeEventListener('keydown', onKeyDown)
      window.removeEventListener('blur', onBlur)
      window.removeEventListener('pointercancel', onPointerCancel)
    }
  }, [
    snapshot?.selectedId,
    snapshot?.wiring.pending,
    centerWidth,
    setView,
    toggleSimulation,
    commandPaletteOpen,
    exportModalOpen,
    shortcutsOpen,
    ercOpen,
    pendingWireDisconnectId,
    pendingPlacement,
    cancelPlacement,
    selectedWireId,
    requestWireDisconnect,
    canSplitWithAutoCollapse,
    catalogOpen,
  ])

  const actions: ProjectSceneActions = useMemo(
    () => ({
      onSelect: (id) => controllerRef.current?.select(id),
      onSelectWire: (wireId) => setSelectedWireId(wireId),
      onPin: (endpoint) => controllerRef.current?.pin(endpoint),
      onDragStart: (id) => controllerRef.current?.beginDrag(id),
      onDragPreview: (pos) => controllerRef.current?.previewDrag(pos),
      onDragCommit: () => controllerRef.current?.commitDrag(),
      onDragCancel: () => controllerRef.current?.cancelDrag(),
      onPinHover: (endpoint) => setHoveredPin(endpoint),
      onUpdateParameter: (componentId, key, value) => {
        controllerRef.current?.updateParameter(componentId, key, value)
      },
      onAutoMount: (componentId, target) => {
        const res = controllerRef.current?.mountComponent(
          componentId,
          target.boardId,
          target.anchorContactId,
          target.rotation,
        )
        if (res?.ok) {
          setMessage(`${componentId} encajado en ${target.boardId}.${target.anchorContactId}.`)
        }
      },
    }),
    [],
  )

  const onSceneReady = useCallback((api: SceneAPI | null) => {
    sceneRef.current = api
  }, [])

  const handleToggleSim = useCallback(() => {
    useNexoSession.getState().continueWork()
    simTriggerRef.current = document.activeElement as HTMLElement | null
    setErcOpen(false)
    if (!isSimRunning) {
      if (project) toggleSimulation(project)
      setSimOpen(true)
    } else {
      setSimOpen((prev) => !prev)
    }
  }, [isSimRunning, project, toggleSimulation])

  return (
    <div className={`nexo-app nexo-app-editor${zenMode ? ' is-zen' : ''}`} data-theme="light">
      <EditorHeader
        projectName={project?.name ?? 'Circuito sin título'}
        onRenameProject={(name) => useEditorStore.getState().renameProject(name)}
        stats={{
          pieces: project?.components.length ?? 0,
          wires: wires.length,
          nets: project?.nets.length ?? 0,
        }}
        view={view}
        onViewChange={(newView) => {
          useNexoSession.getState().continueWork()
          if (newView === 'split' && (!canShowSplit(centerWidth) || centerWidth < 1050) && catalogOpen) {
            setCatalogOpen(false)
          }
          setView(newView)
        }}
        canSplit={canSplitWithAutoCollapse}
        isSimRunning={isSimRunning}
        simError={simError}
        onToggleSim={handleToggleSim}
        diagnosticsOpen={ercOpen}
        onToggleDiagnostics={() => {
          useNexoSession.getState().continueWork()
          ercTriggerRef.current = document.activeElement as HTMLElement | null
          setSimOpen(false)
          setErcOpen((prev) => !prev)
        }}
        ercViolationsCount={ercViolationsCount}
        hasErcError={hasErcError}
        leftDockOpen={catalogOpen}
        onToggleLeftDock={() => setCatalogOpen((prev) => !prev)}
        toolsOpen={toolsOpen}
        onToggleTools={(trigger) => toggleDrawer('tools', trigger)}
        onOpenCommandPalette={() => setCommandPaletteOpen(true)}
        onUndo={() => {
          useNexoSession.getState().continueWork()
          controllerRef.current?.undo()
        }}
        onRedo={() => {
          useNexoSession.getState().continueWork()
          controllerRef.current?.redo()
        }}
        canUndoState={snapshot?.canUndo}
        canRedoState={snapshot?.canRedo}
        wiringPending={snapshot?.wiring.pending}
        onCancelWiring={cancel}
        toolsTriggerRef={toolsTriggerRef}
      />

      {/* Tabs compactos en mobile */}
      <div className="nx-compact-tabs">
        <button
          type="button"
          className="nx-button"
          onClick={(event) => toggleDrawer('catalog', event.currentTarget)}
          aria-expanded={catalogOpen}
          aria-controls="editor-catalog"
        >
          Componentes
        </button>
        <button
          type="button"
          className="nx-button"
          onClick={(event) => toggleDrawer('tools', event.currentTarget)}
          aria-expanded={toolsOpen}
          aria-controls="editor-tools"
        >
          Inspector
        </button>
      </div>

      <div className="nx-workspace">
        {!zenMode && (
          <EditorToolRail
            activeTool={activeCadTool}
            onSelectTool={setActiveCadTool}
            onOpenInsert={() => setCommandPaletteOpen(true)}
            onRotateSelected={() => {
              if (!snapshot?.selectedId) return
              controllerRef.current?.rotate()
            }}
            canRotate={Boolean(snapshot?.selectedId)}
            onOpenShortcuts={() => setShortcutsOpen(true)}
          />
        )}

        <EditorCatalogDrawer
          catalogOpen={!zenMode && catalogOpen}
          onClose={() => closeDrawer('catalog')}
          catalogRef={catalogRef}
          query={query}
          onQueryChange={(q) => {
            useNexoSession.getState().continueWork()
            setQuery(q)
          }}
          category={category}
          onCategoryChange={(c) => {
            useNexoSession.getState().continueWork()
            setCategory(c)
          }}
          catalog={catalog}
          onSelectCatalogPart={selectCatalogPart}
          onStartPlacement={startPlacement}
          inspectedTypeId={inspectedCatalogTypeId}
          placingTypeId={pendingPlacement?.typeId ?? null}
          draggingTypeId={draggingCatalogTypeId}
          onCatalogDragStart={(typeId) => {
            draggingCatalogTypeRef.current = typeId
            setDraggingCatalogTypeId(typeId)
          }}
          onCatalogDragEnd={() => {
            draggingCatalogTypeRef.current = null
            setDraggingCatalogTypeId(null)
            sceneRef.current?.setPlacementPreview(null)
          }}
          windowWidth={windowWidth}
          project={project ?? null}
          selectedId={snapshot?.selectedId ?? null}
          onSelectComponent={(id) => {
            cancelPlacement()
            controllerRef.current?.select(id)
          }}
          onFocusComponent={(id) => sceneRef.current?.locateProject(id)}
          activeTab={leftTab}
          onTabChange={setLeftTab}
          selected={selected ?? null}
          fixture={fixture}
          controller={controllerRef.current}
          setMessage={setMessage}
          snapshotPendingWiring={snapshot?.wiring.pending}
          onPin={pin}
        />

        <div className="nx-editor-center" ref={centerRef}>
          <div className="nx-split">
            <section
              id="workspace-schematic"
              className={`nx-mount${draggingCatalogTypeId ? ' is-drop-target' : ''}${pendingPlacement ? ' is-placing' : ''}`}
              hidden={!showMount}
              style={split ? ({ flex: `0 0 ${schematicWidth}px` } as CSSProperties) : undefined}
              aria-label="Montaje 3D interactivo"
              onPointerMove={(e) => {
                lastPointerRef.current = { x: e.clientX, y: e.clientY }
                if (pendingPlacement) {
                  const res = sceneRef.current?.setPlacementPreview(
                    pendingPlacement.typeId,
                    e.clientX,
                    e.clientY,
                    pendingPlacement.rotation,
                  )
                  if (res && res.valid !== pendingPlacement.valid) {
                    setPendingPlacement((prev) => (prev ? { ...prev, valid: res.valid } : null))
                  }
                }
              }}
              onPointerLeave={() => {
                if (pendingPlacement) {
                  sceneRef.current?.setPlacementPreview(null)
                }
              }}
              onContextMenu={(e) => {
                if (!pendingPlacement) return
                e.preventDefault()
                cancelPlacement()
                setMessage('Colocación cancelada.')
              }}
              onPointerDown={(e) => {
                if (pendingPlacement && e.button === 0) {
                  placementDownRef.current = { x: e.clientX, y: e.clientY }
                } else {
                  placementDownRef.current = null
                }
              }}
              onPointerUp={(e) => {
                if (!pendingPlacement || e.button !== 0 || !placementDownRef.current) return
                const dist = Math.hypot(
                  e.clientX - placementDownRef.current.x,
                  e.clientY - placementDownRef.current.y,
                )
                placementDownRef.current = null
                if (dist > 6) return
                const target = e.target as HTMLElement
                if (
                  target.closest(
                    'button, a, input, select, textarea, .cf-placement-hud, .cf-wire-bar, .nx-mount-hud-top, .nx-floating-dock',
                  )
                ) {
                  return
                }
                e.stopPropagation()
                const res = sceneRef.current?.setPlacementPreview(
                  pendingPlacement.typeId,
                  e.clientX,
                  e.clientY,
                  pendingPlacement.rotation,
                )
                if (res?.valid) {
                  controllerRef.current?.add(
                    pendingPlacement.typeId,
                    res.position,
                    pendingPlacement.rotation,
                    res.mountTarget,
                  )
                  cancelPlacement()
                } else {
                  setMessage(
                    'Posición ocupada o fuera del lienzo. Mueve el cursor o pulsa Esc para cancelar.',
                  )
                }
              }}
              onDragOver={(e) => {
                const activeDrag = draggingCatalogTypeRef.current
                if (activeDrag || e.dataTransfer.types.includes('text/circuitforge-type')) {
                  e.preventDefault()
                  e.dataTransfer.dropEffect = 'copy'
                  if (activeDrag) {
                    lastPointerRef.current = { x: e.clientX, y: e.clientY }
                    sceneRef.current?.setPlacementPreview(activeDrag, e.clientX, e.clientY, 0)
                  }
                }
              }}
              onDragLeave={(e) => {
                if (!e.currentTarget.contains(e.relatedTarget as Node | null)) {
                  sceneRef.current?.setPlacementPreview(null)
                }
              }}
              onDrop={(e) => {
                const droppedType =
                  e.dataTransfer.getData('text/circuitforge-type') || draggingCatalogTypeRef.current
                draggingCatalogTypeRef.current = null
                setDraggingCatalogTypeId(null)
                if (!droppedType) {
                  sceneRef.current?.setPlacementPreview(null)
                  return
                }
                e.preventDefault()
                const res = sceneRef.current?.setPlacementPreview(droppedType, e.clientX, e.clientY, 0)
                sceneRef.current?.setPlacementPreview(null)
                if (res?.valid) {
                  controllerRef.current?.add(droppedType, res.position, 0, res.mountTarget)
                } else {
                  setMessage('Suelta el componente sobre una zona libre del lienzo 3D.')
                }
              }}
            >
              <div className="nx-mount-hud-top">
                <div
                  className="nx-feature-chip"
                  style={{
                    background: 'rgba(255, 255, 255, 0.92)',
                    backdropFilter: 'blur(20px)',
                    WebkitBackdropFilter: 'blur(20px)',
                    color: '#0f172a',
                    border: '1px solid rgba(0, 0, 0, 0.06)',
                    boxShadow: '0 2px 8px rgba(0, 0, 0, 0.04)',
                  }}
                >
                  <span className="nx-hud-badge-dot" />
                  <span>
                    {(project?.components.length ?? 0) === 0
                      ? 'Lienzo 3D listo · Añade componentes o pulsa Ctrl+K'
                      : `${project?.components.length ?? 0} piezas · ${wires.length} cables · Snap magnético`}
                  </span>
                </div>

                <span className="nx-hud-badge">
                  <span>PBR 60 FPS</span>
                </span>
              </div>

              {(snapshot?.wiring.pending || snapshot?.wiring.error) && (
                <Suspense fallback={null}>
                  <WiringGuideOverlay
                    pending={snapshot?.wiring.pending}
                    hoveredPin={hoveredPin}
                    onCancel={cancel}
                    error={snapshot?.wiring.error}
                    totalWires={wires.length}
                  />
                </Suspense>
              )}

              {!snapshot?.wiring.pending && (project?.components.length ?? 0) === 0 && (
                <section className="cf-cad-empty-strip" aria-label="Inicio rápido">
                  <span className="cf-cad-empty-msg">
                    Arrastra piezas del catálogo, pulsa <kbd className="cf-kbd">Ctrl+K</kbd> o inicia con una plantilla:
                  </span>
                  <div className="cf-cad-empty-actions">
                    <button
                      type="button"
                      className="nx-button nx-button-primary"
                      onClick={() => addPiece('esp32')}
                    >
                      + ESP32
                    </button>
                    {CIRCUIT_TEMPLATES.slice(0, 3).map((tpl) => (
                      <button
                        key={tpl.id}
                        type="button"
                        className="nx-button"
                        onClick={() => loadTemplateById(tpl.id)}
                      >
                        {tpl.name}
                      </button>
                    ))}
                  </div>
                </section>
              )}

              {!snapshot?.wiring.pending && selected && (
                <Suspense fallback={null}>
                  <ActuatorControlHUD
                    selectedComponent={selected}
                    onUpdateParameter={(componentId, key, value) => {
                      controllerRef.current?.updateParameter(componentId, key, value)
                    }}
                    onDeselect={() => controllerRef.current?.select(null)}
                  />
                </Suspense>
              )}

              {activeCadTool === 'probe' && !snapshot?.wiring.pending && (
                <Suspense fallback={null}>
                  <ProbeCalloutHUD component={selected ?? null} active />
                </Suspense>
              )}

              {pendingPlacement && (
                <div className="cf-placement-hud" role="status" aria-live="polite">
                  <span
                    className={`cf-placement-hud__dot${pendingPlacement.valid ? '' : ' is-invalid'}`}
                  />
                  <span>
                    Colocando{' '}
                    <strong>
                      {CATALOG_INDEX.get(pendingPlacement.typeId)?.name ?? pendingPlacement.typeId}
                    </strong>
                    {' · '}Clic en lienzo · <kbd className="cf-kbd">R</kbd> rotar (
                    {pendingPlacement.rotation}°) · <kbd className="cf-kbd">Esc</kbd> cancelar
                  </span>
                  <button
                    type="button"
                    className="nx-button cf-btn--compact"
                    onClick={() => {
                      cancelPlacement()
                      setMessage('Colocación cancelada.')
                    }}
                  >
                    Cancelar
                  </button>
                </div>
              )}

              {selectedWireId && (
                <Suspense fallback={null}>
                  <WireBarHUD
                    wireId={selectedWireId}
                    wire={wires.find((w) => w.id === selectedWireId)}
                    project={project ?? null}
                    onSelectColor={(id, color) => {
                      useNexoSession.getState().continueWork()
                      controllerRef.current?.setWireColor(id, color)
                    }}
                    onDisconnect={requestWireDisconnect}
                  />
                </Suspense>
              )}

              <NexoScene
                mode="lab"
                activeTool={activeCadTool}
                {...(snapshot ? { snapshot } : {})}
                actions={actions}
                onReady={onSceneReady}
                className="nx-scene-host"
              />

              <EditorFloatingDock
                cameraView={cameraView}
                onPerspectiveClick={() => {
                  setCameraView('perspective')
                  sceneRef.current?.setView('perspective')
                }}
                onTopClick={() => {
                  setCameraView('top')
                  sceneRef.current?.setView('top')
                }}
                projectionMode={projectionMode}
                onToggleProjection={() => {
                  const next = projectionMode === 'perspective' ? 'orthographic' : 'perspective'
                  setProjectionMode(next)
                  sceneRef.current?.setProjectionMode(next)
                }}
                onFrameClick={() => {
                  sceneRef.current?.frameProject()
                }}
                onResetClick={() => {
                  sceneRef.current?.reset()
                }}
              />
            </section>

            {split && (
              <WorkspaceSplit
                width={centerWidth}
                value={schematicWidth}
                onChange={(w) => setSplitRatio(centerWidth > 0 ? w / centerWidth : 0.5)}
              />
            )}

            <section
              id="workspace-code"
              className="nx-code-panel"
              hidden={!showCode}
              aria-label="Firmware C++"
            >
              <header className="nx-code-header">
                <div style={{ minWidth: 0 }}>
                  <h2>Firmware C++</h2>
                  <p>Código fuente embebido para microcontroladores (Arduino UNO / ESP32).</p>
                </div>
                <div className="nx-code-actions">
                  <button
                    type="button"
                    className="nx-code-btn nx-code-btn--ghost"
                    onClick={() => {
                      if (!project) return
                      const header = generateFirmwareDefines(project)
                      setCode(code ? `${header}\n${code}` : header)
                    }}
                  >
                    Insertar #define
                  </button>
                  <button
                    type="button"
                    className="nx-code-btn"
                    onClick={() => setExportModalOpen(true)}
                  >
                    Exportar .cir / .csv
                  </button>
                  <button
                    type="button"
                    className="nx-code-btn nx-code-btn--ghost"
                    onClick={() => {
                      navigator.clipboard?.writeText(code).catch(() => {})
                      setCopiedCode(true)
                      window.setTimeout(() => setCopiedCode(false), 1800)
                    }}
                  >
                    {copiedCode ? 'Copiado ✓' : 'Copiar'}
                  </button>
                  <button
                    type="button"
                    className="nx-code-btn nx-code-btn--primary"
                    onClick={() => {
                      const blob = new Blob([code], { type: 'text/plain;charset=utf-8' })
                      const url = URL.createObjectURL(blob)
                      const anchor = document.createElement('a')
                      anchor.href = url
                      anchor.download = 'main.cpp'
                      anchor.click()
                      URL.revokeObjectURL(url)
                    }}
                  >
                    Descargar main.cpp
                  </button>
                  {split && (
                    <button
                      type="button"
                      className="nx-code-btn nx-code-btn--ghost"
                      title="Contraer panel C++ y volver a Solo 3D"
                      onClick={() => setView('mount')}
                    >
                      Ocultar
                    </button>
                  )}
                </div>
              </header>

              <textarea
                className="nx-code-textarea"
                aria-label="Código fuente C++ de firmware"
                value={code}
                onChange={(e) => {
                  useNexoSession.getState().continueWork()
                  setCode(e.target.value)
                }}
                placeholder="// Escribe aquí el sketch de Arduino o ESP32..."
                spellCheck={false}
              />
            </section>
          </div>
        </div>

        <Suspense fallback={null}>
          <EditorInspectorDrawer
            toolsOpen={!zenMode && toolsOpen}
            onClose={() => closeDrawer('tools')}
            toolsRef={toolsRef}
            tool={tool}
            onToolChange={(t) => {
              useNexoSession.getState().continueWork()
              setTool(t)
            }}
            selected={selected ?? null}
            fixture={fixture}
            inspectedCatalogTypeId={!selected ? inspectedCatalogTypeId : null}
            onStartCatalogPlacement={startPlacement}
            project={project ?? null}
            controller={controllerRef.current}
            setMessage={setMessage}
            snapshotPendingWiring={snapshot?.wiring.pending}
            onPin={pin}
            notes={notes}
            onNotesChange={(n) => {
              useNexoSession.getState().continueWork()
              setNotes(n)
            }}
            windowWidth={windowWidth}
            onWireRemove={(id) => requestWireDisconnect(id)}
            isSimRunning={isSimRunning}
            simError={simError}
            onToggleSim={handleToggleSim}
            onOpenComponentConfig={(id) => {
              controllerRef.current?.select(id)
              setCatalogOpen(true)
              setLeftTab('outliner')
            }}
          />
        </Suspense>
      </div>

      {!zenMode && diagnosticsOpen && (
        <Suspense fallback={null}>
          <TelemetryDashboardTray
            open={diagnosticsOpen}
            onToggle={() => {
              useNexoSession.getState().continueWork()
              setDiagnosticsOpen(!diagnosticsOpen)
            }}
            project={project ?? null}
            wiringError={snapshot?.wiring.error}
            onSelectComponent={(id) => {
              controllerRef.current?.select(id)
              sceneRef.current?.locateProject(id)
            }}
          />
        </Suspense>
      )}

      {!zenMode && (
        <EditorStatusBar
          activeTool={activeCadTool}
          selectedId={snapshot?.selectedId ?? null}
          selectedLabel={selected ? (CATALOG_INDEX.get(selected.typeId)?.name ?? selected.id) : null}
          hasPendingWire={Boolean(snapshot?.wiring.pending)}
          ercViolationsCount={ercViolationsCount}
          hasErcError={hasErcError}
          ercOpen={ercOpen}
          bottomDockOpen={diagnosticsOpen}
          onToggleBottomDock={() => {
            useNexoSession.getState().continueWork()
            setDiagnosticsOpen((prev) => !prev)
          }}
          onToggleDiagnostics={() => {
            useNexoSession.getState().continueWork()
            ercTriggerRef.current = document.activeElement as HTMLElement | null
            setErcOpen((prev) => !prev)
          }}
        />
      )}

      <Suspense fallback={null}>
        {ercOpen && (
          <ErcOverlayPanel
            open={ercOpen}
            onClose={() => setErcOpen(false)}
            violations={ercViolations}
            project={project ?? null}
            selectedId={snapshot?.selectedId ?? null}
            onLocateComponent={(id) => {
              controllerRef.current?.select(id)
              sceneRef.current?.locateProject(id)
            }}
            triggerRef={ercTriggerRef}
          />
        )}
        {simOpen && (
          <SimulationOverlayPanel
            open={simOpen}
            onClose={() => setSimOpen(false)}
            project={project ?? null}
            selectedId={snapshot?.selectedId ?? null}
            onLocateComponent={(id) => {
              controllerRef.current?.select(id)
              sceneRef.current?.locateProject(id)
            }}
            onToggleSimulation={() => {
              useNexoSession.getState().continueWork()
              if (project) toggleSimulation(project)
            }}
            triggerRef={simTriggerRef}
          />
        )}
        {commandPaletteOpen && (
          <CommandPalette
            open={commandPaletteOpen}
            onClose={() => setCommandPaletteOpen(false)}
            onAddComponent={addPiece}
            onLoadTemplate={loadTemplateById}
            onToggleSim={() => {
              useNexoSession.getState().continueWork()
              setErcOpen(false)
              if (!isSimRunning) {
                if (project) toggleSimulation(project)
                setSimOpen(true)
              } else {
                setSimOpen((prev) => !prev)
              }
            }}
            onSetView={(newView) => {
              useNexoSession.getState().continueWork()
              setView(newView)
            }}
            onToggleLeftDock={() => setCatalogOpen((prev) => !prev)}
            onToggleRightDock={() => setToolsOpen((prev) => !prev)}
            onToggleBottomDock={() => setDiagnosticsOpen((prev) => !prev)}
            onToggleZen={() => setZenMode((prev) => !prev)}
            onUndo={() => controllerRef.current?.undo()}
            onRedo={() => controllerRef.current?.redo()}
            onFrame={() => sceneRef.current?.frameProject()}
            onOpenExport={() => setExportModalOpen(true)}
            onNavigate={(to) => navigate(to)}
          />
        )}
        {shortcutsOpen && (
          <ShortcutsModal open={shortcutsOpen} onClose={() => setShortcutsOpen(false)} />
        )}
        {exportModalOpen && project && (
          <ExportModal
            open={exportModalOpen}
            onClose={() => setExportModalOpen(false)}
            project={project}
            firmwareCode={code}
            notes={notes}
          />
        )}
        {pendingWireDisconnectId && (
          <WireConfirmDialog
            wire={wires.find((w) => w.id === pendingWireDisconnectId) ?? null}
            project={project ?? null}
            onCancel={() => setPendingWireDisconnectId(null)}
            onConfirm={confirmWireDisconnect}
          />
        )}
      </Suspense>
    </div>
  )
}
