import type { Rotation } from '@circuitforge/netlist'
import { type Dispatch, type MutableRefObject, type SetStateAction, useEffect } from 'react'
import { resolveShortcut, toKeyEventLike } from '@/features/editor/canvas/keyboardShortcuts'
import type { CadTool } from '@/features/editor/components/EditorToolRail'
import type { ProjectController, ProjectSnapshot } from '@/features/nexo/projectController'
import type { SceneAPI } from '@/features/nexo/scene'
import { useNexoSession } from '@/features/nexo/session'
import { canShowSplit } from '@/features/editor/workspace/workspaceLayout'

function isEditableTarget(target: EventTarget | null): boolean {
  const el = target as HTMLElement | null
  const tag = el?.tagName
  return tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || Boolean(el?.isContentEditable)
}

export interface UseEditorShortcutsOptions {
  readonly controllerRef: MutableRefObject<ProjectController | null>
  readonly sceneRef: MutableRefObject<SceneAPI | null>
  readonly lastPointerRef: MutableRefObject<{ x: number; y: number } | null>
  readonly snapshot: ProjectSnapshot | null
  readonly centerWidth: number
  readonly catalogOpen: boolean
  readonly canSplitWithAutoCollapse: boolean
  readonly commandPaletteOpen: boolean
  readonly exportModalOpen: boolean
  readonly shortcutsOpen: boolean
  readonly ercOpen: boolean
  readonly simOpen: boolean
  readonly pendingWireDisconnectId: string | null
  readonly selectedWireId: string | null
  readonly pendingPlacement: { typeId: string; rotation: Rotation; valid: boolean } | null
  readonly setView: (view: 'mount' | 'code' | 'split') => void
  readonly setCatalogOpen: Dispatch<SetStateAction<boolean>>
  readonly setToolsOpen: Dispatch<SetStateAction<boolean>>
  readonly setActiveCadTool: Dispatch<SetStateAction<CadTool>>
  readonly setShortcutsOpen: Dispatch<SetStateAction<boolean>>
  readonly setCommandPaletteOpen: Dispatch<SetStateAction<boolean>>
  readonly setExportModalOpen: Dispatch<SetStateAction<boolean>>
  readonly setErcOpen: Dispatch<SetStateAction<boolean>>
  readonly setSimOpen: Dispatch<SetStateAction<boolean>>
  readonly setDiagnosticsOpen: Dispatch<SetStateAction<boolean>>
  readonly setZenMode: Dispatch<SetStateAction<boolean>>
  readonly setPendingWireDisconnectId: Dispatch<SetStateAction<string | null>>
  readonly setSelectedWireId: Dispatch<SetStateAction<string | null>>
  readonly setPendingPlacement: Dispatch<
    SetStateAction<{ typeId: string; rotation: Rotation; valid: boolean } | null>
  >
  readonly setMessage: (msg: string) => void
  readonly handleToggleSim: () => void
  readonly cancelPlacement: () => void
  readonly requestWireDisconnect: (wireId: string) => void
}

export function useEditorShortcuts(opts: UseEditorShortcutsOptions): void {
  const {
    controllerRef,
    sceneRef,
    lastPointerRef,
    snapshot,
    centerWidth,
    catalogOpen,
    canSplitWithAutoCollapse,
    commandPaletteOpen,
    exportModalOpen,
    shortcutsOpen,
    ercOpen,
    simOpen,
    pendingWireDisconnectId,
    selectedWireId,
    pendingPlacement,
    setView,
    setCatalogOpen,
    setToolsOpen,
    setActiveCadTool,
    setShortcutsOpen,
    setCommandPaletteOpen,
    setExportModalOpen,
    setErcOpen,
    setSimOpen,
    setDiagnosticsOpen,
    setZenMode,
    setPendingWireDisconnectId,
    setSelectedWireId,
    setPendingPlacement,
    setMessage,
    handleToggleSim,
    cancelPlacement,
    requestWireDisconnect,
  } = opts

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

    const handleEscape = () => {
      if (pendingWireDisconnectId) return setPendingWireDisconnectId(null)
      if (commandPaletteOpen) return setCommandPaletteOpen(false)
      if (exportModalOpen) return setExportModalOpen(false)
      if (shortcutsOpen) return setShortcutsOpen(false)
      if (ercOpen) return setErcOpen(false)
      if (simOpen) return setSimOpen(false)
      if (pendingPlacement) {
        cancelPlacement()
        setMessage('Colocación cancelada.')
        return
      }
      if (snapshot?.wiring.pending) {
        controllerRef.current?.cancel()
        return
      }
      if (selectedWireId) return setSelectedWireId(null)
      controllerRef.current?.cancel()
    }

    const onKeyDown = (event: KeyboardEvent) => {
      if (event.defaultPrevented) return
      const mod = event.ctrlKey || event.metaKey
      if (mod && event.key.toLowerCase() === 'k') {
        event.preventDefault()
        setCommandPaletteOpen((prev) => !prev)
        return
      }
      if (event.key === 'F5') {
        event.preventDefault()
        handleToggleSim()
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
      if (isEditableTarget(event.target)) return
      if (event.key === 'Escape') {
        event.preventDefault()
        handleEscape()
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
      event.preventDefault()
      if (action.kind === 'undo') controllerRef.current?.undo()
      else if (action.kind === 'redo') controllerRef.current?.redo()
      else if (action.kind === 'rotate') controllerRef.current?.rotate()
      else if (action.kind === 'delete') controllerRef.current?.remove()
    }

    const cancelActive = () => controllerRef.current?.cancel()
    window.addEventListener('keydown', onKeyDown)
    window.addEventListener('blur', cancelActive)
    window.addEventListener('pointercancel', cancelActive)
    return () => {
      window.removeEventListener('keydown', onKeyDown)
      window.removeEventListener('blur', cancelActive)
      window.removeEventListener('pointercancel', cancelActive)
    }
  }, [
    controllerRef,
    sceneRef,
    lastPointerRef,
    snapshot?.selectedId,
    snapshot?.wiring.pending,
    centerWidth,
    catalogOpen,
    canSplitWithAutoCollapse,
    commandPaletteOpen,
    exportModalOpen,
    shortcutsOpen,
    ercOpen,
    simOpen,
    pendingWireDisconnectId,
    selectedWireId,
    pendingPlacement,
    setView,
    setCatalogOpen,
    setToolsOpen,
    setActiveCadTool,
    setShortcutsOpen,
    setCommandPaletteOpen,
    setExportModalOpen,
    setErcOpen,
    setSimOpen,
    setDiagnosticsOpen,
    setZenMode,
    setPendingWireDisconnectId,
    setSelectedWireId,
    setPendingPlacement,
    setMessage,
    handleToggleSim,
    cancelPlacement,
    requestWireDisconnect,
  ])
}
