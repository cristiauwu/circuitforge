import type { Category, PinEndpoint, Rotation } from '@circuitforge/netlist'
import {
  lazy,
  Suspense,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react'
import { useLocation, useNavigate } from 'react-router-dom'
import { findCircuitTemplate, instantiateTemplateProject } from '@/core/templates'
import { useAutoSaveProject } from '@/core/useAutoSaveProject'
import { resolveShortcut, toKeyEventLike } from '@/features/editor/canvas/keyboardShortcuts'
import type { CadTool, } from '@/features/editor/components/EditorToolRail'
import { canShowSplit, } from '@/features/editor/workspace/workspaceLayout'
import { NexoScene, type ProjectSceneActions, type SceneAPI } from '@/features/nexo/NexoScene'
import { createProjectController, type ProjectSnapshot } from '@/features/nexo/projectController'
import { useNexoSession } from '@/features/nexo/session'
import {
  LAB_LESSONS,
  type LabLesson,
  useProgressStore,
} from '@/features/simulation/useProgressStore'
import type { SerialEntry } from '@/features/editor/components/LabRightPanel'
import { useErcStore } from '@/features/simulation/useErcStore'
import {
  computeElectricalFingerprint,
  useSimulationStore,
} from '@/features/simulation/useSimulationStore'
import { useEditorStore } from '@/lib/editor/useEditorStore'
import { CATALOG_INDEX } from '@/lib/fixtures/components'
import './EditorWorkspaceBase.css'
import './EditorPage.css'

const LabRightPanel = lazy(() =>
  import('@/features/editor/components/LabRightPanel').then((m) => ({
    default: m.LabRightPanel,
  })),
)
const LabHotspotsOverlay = lazy(() =>
  import('@/features/editor/components/LabHotspotsOverlay').then((m) => ({
    default: m.LabHotspotsOverlay,
  })),
)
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
const WireConfirmDialog = lazy(() =>
  import('@/features/editor/components/WireConfirmDialog').then((m) => ({
    default: m.WireConfirmDialog,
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
  const [_windowWidth, setWindowWidth] = useState(() => window.innerWidth)
  const [_query, _setQuery] = useState('')
  const [_category, _setCategory] = useState<Category | 'all'>('all')
  const [_tool, setTool] = useState<'part' | 'project'>('part')
  const [activeCadTool, setActiveCadTool] = useState<CadTool>('select')
  const [catalogOpen, setCatalogOpen] = useState(() => window.innerWidth >= 1024)
  const [toolsOpen, setToolsOpen] = useState(() => window.innerWidth >= 1180)
  const [zenMode, setZenMode] = useState(false)
  const [commandPaletteOpen, setCommandPaletteOpen] = useState(false)
  const [shortcutsOpen, setShortcutsOpen] = useState(false)
  const [exportModalOpen, setExportModalOpen] = useState(false)
  const [selectedWireId, setSelectedWireId] = useState<string | null>(null)
  const [pendingWireDisconnectId, setPendingWireDisconnectId] = useState<string | null>(null)
  const [_inspectedCatalogTypeId, setInspectedCatalogTypeId] = useState<string | null>(null)
  const [pendingPlacement, setPendingPlacement] = useState<{
    typeId: string
    rotation: Rotation
    valid: boolean
  } | null>(null)
  const [draggingCatalogTypeId, _setDraggingCatalogTypeId] = useState<string | null>(null)
  const lastPointerRef = useRef<{ x: number; y: number } | null>(null)
  const placementDownRef = useRef<{ x: number; y: number } | null>(null)
  const [_projectionMode, _setProjectionMode] = useState<'perspective' | 'orthographic'>('perspective')
  const catalogRef = useRef<HTMLElement>(null)
  const toolsRef = useRef<HTMLElement>(null)
  const location = useLocation()
  const [_hoveredPin, setHoveredPin] = useState<PinEndpoint | null>(null)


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

  const [_diagnosticsOpen, setDiagnosticsOpen] = useState(false)
  const [ercOpen, setErcOpen] = useState(false)
  const ercTriggerRef = useRef<HTMLElement | null>(null)
  const [simOpen, setSimOpen] = useState(false)
  const simTriggerRef = useRef<HTMLElement | null>(null)
  const [message, setMessage] = useState('')
  const [_cameraView, _setCameraView] = useState<'perspective' | 'top'>('perspective')
  const [_copiedCode, _setCopiedCode] = useState(false)

  useEffect(() => {
    if (!message) return
    const timer = window.setTimeout(() => setMessage(''), 4500)
    return () => window.clearTimeout(timer)
  }, [message])

  const code = useNexoSession((s) => s.code)
  const notes = useNexoSession((s) => s.notes)

  const isSimRunning = useSimulationStore((s) => s.isRunning)
  const toggleSimulation = useSimulationStore((s) => s.toggleSimulation)
  const executeSimulation = useSimulationStore((s) => s.execute)

  const ercViolations = useErcStore((s) => s.violations)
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
  const setView = useNexoSession((s) => s.setView)
  const project = snapshot?.project
  const selected = project?.components.find((c) => c.id === snapshot?.selectedId)
  const wires = project?.wires ?? []
  const canSplitWithAutoCollapse = canShowSplit(centerWidth + (catalogOpen ? 256 : 0))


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
    catalogOpen, simOpen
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

  const [hotspotsVisible, setHotspotsVisible] = useState(true)
  const [labCatalogOpen, setLabCatalogOpen] = useState(false)
  const [isCodeRunning, setIsCodeRunning] = useState(false)
  const [serialEntries, setSerialEntries] = useState<SerialEntry[]>([])
  const [labToast, setLabToast] = useState('')
  const serialIdRef = useRef(1)
  const activeLessonId = useProgressStore((s) => s.activeLessonId)
  const activeLesson = useMemo(
    () => LAB_LESSONS.find((l) => l.id === activeLessonId) ?? LAB_LESSONS[0],
    [activeLessonId],
  )

  const appendSerial = useCallback((level: SerialEntry['level'], text: string) => {
    const now = new Date()
    const ts = `${now.toTimeString().slice(0, 8)}.${String(now.getMilliseconds()).padStart(3, '0')}`
    setSerialEntries((prev) => [...prev.slice(-99), { id: serialIdRef.current++, ts, level, text }])
  }, [])

  const showLabToast = useCallback((msg: string) => {
    setLabToast(msg)
    window.setTimeout(() => setLabToast(''), 2500)
  }, [])

  const errorComponentIds = useMemo(() => {
    const ids = new Set<string>()
    for (const v of ercViolations) {
      if (v.severity === 'error' && v.componentId) ids.add(v.componentId)
    }
    return ids
  }, [ercViolations])

  const warningComponentIds = useMemo(() => {
    const ids = new Set<string>()
    for (const v of ercViolations) {
      if (v.severity !== 'error' && v.componentId) ids.add(v.componentId)
    }
    return ids
  }, [ercViolations])

  const handleRunCode = useCallback(() => {
    setIsCodeRunning(true)
    if (project) toggleSimulation(project)
    sceneRef.current?.setLed(true)
    appendSerial('info', `Ejecutando ${activeLesson?.title ?? 'sketch'}...`)
    if (activeLesson) {
      activeLesson.serialLines.forEach((line, idx) => {
        window.setTimeout(() => {
          appendSerial(line.includes('[WARN]') ? 'warn' : 'info', line)
        }, (idx + 1) * 280)
      })
    }
    if (!hasErcError && activeLesson) {
      useProgressStore.getState().markCompleted(activeLesson.id)
      showLabToast('Lección completada · Progreso actualizado')
    }
  }, [activeLesson, appendSerial, hasErcError, project, showLabToast, toggleSimulation])

  const handleStopCode = useCallback(() => {
    setIsCodeRunning(false)
    sceneRef.current?.setLed(false)
    appendSerial('warn', 'Simulación detenida por el usuario.')
  }, [appendSerial])

  const handleSelectLesson = useCallback(
    (lesson: LabLesson) => {
      useProgressStore.getState().setActiveLesson(lesson.id)
      setCode(lesson.code)
      loadTemplateById(lesson.templateId)
      appendSerial('info', `Lección ${lesson.number} cargada: ${lesson.title}`)
    },
    [appendSerial, loadTemplateById, setCode],
  )

  const handleExportCpp = useCallback(() => {
    const blob = new Blob([code], { type: 'text/plain;charset=utf-8' })
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    a.download = `${(project?.name ?? 'circuito').replace(/\s+/g, '_').toLowerCase()}.ino`
    a.click()
    URL.revokeObjectURL(url)
    showLabToast('Archivo .ino exportado')
  }, [code, project?.name, showLabToast])

  return (
    <div className={`nexo-app nexo-app-editor${zenMode ? ' is-zen' : ''}`} data-theme="light">
      <div className="cf-lab-mobile-guard">
        <strong>Laboratorio 3D requiere pantalla grande</strong>
        <p style={{ margin: 0, maxWidth: '34ch', color: '#475569', fontSize: '14px' }}>
          Usa una tablet o computadora (≥ 768 px) para manipular la protoboard y el código en vivo.
        </p>
        <button type="button" className="nx-button nx-button-primary" onClick={() => navigate('/proyectos')}>
          Ir a mis proyectos
        </button>
      </div>

      <div className="cf-lab-shell">
        <section
          className={`cf-lab-viewport${draggingCatalogTypeId ? ' is-drop-target' : ''}${pendingPlacement ? ' is-placing' : ''}`}
          aria-label="Visor 3D del circuito"
          // biome-ignore lint/a11y/noNoninteractiveTabindex: el visor 3D recibe atajos de teclado WASD/R/H/Esc al enfocarse
          tabIndex={0}
          onKeyDown={(e) => {
            if (isEditableTarget(e.target)) return
            if ((e.key === 'r' || e.key === 'R') && !pendingPlacement) sceneRef.current?.frameProject()
            if (e.key === 'h' || e.key === 'H') setHotspotsVisible((v) => !v)
            if (e.key === 'Escape') {
              setLabCatalogOpen(false)
              cancelPlacement()
              controllerRef.current?.select(null)
            }
            if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 's') {
              e.preventDefault()
              showLabToast('Proyecto guardado')
            }
            if ((e.ctrlKey || e.metaKey) && e.key === 'Enter') {
              e.preventDefault()
              handleRunCode()
            }
          }}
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
          onWheelCapture={(e) => {
            if (!pendingPlacement || !e.shiftKey) return
            e.preventDefault()
            e.stopPropagation()
            const delta = e.deltaY >= 0 ? 90 : 270
            const nextRotation = ((pendingPlacement.rotation + delta) % 360) as Rotation
            const preview = sceneRef.current?.setPlacementPreview(
              pendingPlacement.typeId,
              e.clientX,
              e.clientY,
              nextRotation,
            )
            setPendingPlacement((prev) =>
              prev ? { ...prev, rotation: nextRotation, valid: preview?.valid ?? prev.valid } : null,
            )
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
            if (target.closest('button, a, input, select, textarea, aside')) return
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
            }
          }}
        >
          <Suspense fallback={null}>
            <LabHotspotsOverlay
              components={project?.components ?? []}
              selectedComponentId={snapshot?.selectedId ?? null}
              errorComponentIds={errorComponentIds}
              warningComponentIds={warningComponentIds}
              isRunning={isCodeRunning || isSimRunning}
              activeLessonTitle={activeLesson?.title ?? 'Laboratorio libre'}
              hotspotsVisible={hotspotsVisible}
              onToggleHotspots={() => setHotspotsVisible((v) => !v)}
              onResetView={() => sceneRef.current?.frameProject()}
              onTopView={() => sceneRef.current?.setView('top')}
              onSelectComponent={(id) => {
                cancelPlacement()
                controllerRef.current?.select(id)
                sceneRef.current?.locateProject(id)
              }}
              catalogOpen={labCatalogOpen}
              onOpenCatalog={() => setLabCatalogOpen(true)}
              onCloseCatalog={() => setLabCatalogOpen(false)}
              onPickCatalogPart={startPlacement}
            />
          </Suspense>

          {pendingPlacement && (
            <div
              className={`cf-lab-placing-banner${pendingPlacement.valid ? '' : ' is-invalid'}`}
              role="status"
              aria-live="polite"
            >
              <span>
                {pendingPlacement.valid
                  ? `Colocando pieza (${pendingPlacement.rotation}°) · Clic para fijar · R rotar · Esc/clic derecho cancelar`
                  : 'Espacio ocupado o colisión — mueve el cursor a una zona libre'}
              </span>
              <button type="button" className="cf-lab-placing-cancel" onClick={cancelPlacement}>
                Cancelar
              </button>
            </div>
          )}

          <NexoScene
            mode="lab"
            activeTool={activeCadTool}
            {...(snapshot ? { snapshot } : {})}
            actions={actions}
            onReady={onSceneReady}
            className="nx-scene-host"
          />
        </section>

        <Suspense fallback={null}>
          <LabRightPanel
            projectName={project?.name ?? 'Circuito sin título'}
            onRenameProject={(name) => useEditorStore.getState().renameProject(name)}
            selectedComponent={selected ?? null}
            code={code}
            onCodeChange={setCode}
            isCodeRunning={isCodeRunning}
            onRunCode={handleRunCode}
            onStopCode={handleStopCode}
            serialEntries={serialEntries}
            onClearSerial={() => setSerialEntries([])}
            onSelectLesson={handleSelectLesson}
            onExportNetlist={() => setExportModalOpen(true)}
            onExportCpp={handleExportCpp}
            onSaveProject={() => showLabToast('Proyecto guardado')}
          />
        </Suspense>
      </div>

      {labToast && (
        <div
          role="status"
          aria-live="polite"
          style={{
            position: 'fixed',
            bottom: '18px',
            right: '18px',
            zIndex: 80,
            padding: '10px 14px',
            borderRadius: '8px',
            background: '#10b981',
            color: '#ffffff',
            fontSize: '13px',
            fontWeight: 600,
            boxShadow: '0 10px 20px rgba(0,0,0,0.14)',
          }}
        >
          {labToast}
        </div>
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
