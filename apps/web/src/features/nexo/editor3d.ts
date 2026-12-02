import {
  BREADBOARD_CONTACTS,
  BREADBOARD_TYPE_ID,
  type Component,
  getMountFootprint,
  type ParamValue,
  type PinEndpoint,
  resolveMountPreview,
  type Rotation,
} from '@circuitforge/netlist'
import type { SolverResult } from '@circuitforge/solver'
import * as THREE from 'three'
import type { OrbitControls } from 'three/addons/controls/OrbitControls.js'
import { playMechanicalClick } from './audioFeedback'
import { frameCameraBounds } from './cameraFraming'
import { isEditableType } from './capabilities'
import { pickBreadboardContact } from './contactPicking'
import {
  isProjectPositionFree,
  projectRotationToWorld,
  projectToWorld,
  worldToProject,
} from './editorProjection'
import { resolveInstancePose } from './instancePose'
import { createProjectModel, type ProjectModel } from './models'
import { createMountedGeometry, type MountedGeometry } from './mountedGeometry'
import type { ProjectSnapshot } from './projectController'
import { projectWireConnections, resolveWireColor } from './wireConnections'

export { projectWireConnections }

interface ProjectLayerOptions {
  scene: THREE.Scene
  camera: THREE.PerspectiveCamera
  canvas: HTMLCanvasElement
  controls: OrbitControls
  invalidate: () => void
  onSelect: (id: string | null) => void
  onSelectWire?: (wireId: string | null) => void
  onPin: (endpoint: PinEndpoint) => void
  onDragStart: (id: string) => void
  onDragPreview: (position: { x: number; y: number }) => void
  onDragCommit: () => void
  onDragCancel: () => void
  onPinHover?: ((endpoint: PinEndpoint | null, screenPos?: { x: number; y: number } | null) => void) | undefined
  onUpdateParameter?: ((componentId: string, key: string, value: ParamValue) => void) | undefined
  onAutoMount?: ((componentId: string, target: MountTarget) => void) | undefined
}

export interface MountTarget {
  boardId: string
  anchorContactId: string
  rotation: Rotation
}

export interface PlacementPreviewResult {
  position: { x: number; y: number }
  valid: boolean
  mountTarget?: MountTarget | undefined
}

export interface ProjectLayer {
  update(snapshot: ProjectSnapshot): void
  updateSimulation(result: SolverResult | null): void
  setActive(active: boolean): void
  setTool?(tool: 'select' | 'wire' | 'probe'): void
  cancelGesture(): void
  screenToProject(clientX: number, clientY: number): { x: number; y: number } | null
  setPlacementPreview(
    typeId: string | null,
    clientX?: number,
    clientY?: number,
    rotation?: Rotation,
  ): PlacementPreviewResult | null
  bounds(id?: string): THREE.Box3
  frameProject(): void
  locate(id: string): void
  dispose(): void
}

interface ModelEntry {
  model: ProjectModel
  typeId: string
  pinSignature: string
  modelSignature: string
  mounted?: MountedGeometry
  terminals: THREE.Group
  posed?: boolean
}

interface Gesture {
  pointerId: number
  componentId: string
  pin: PinEndpoint | null
  startX: number
  startY: number
  offset: THREE.Vector3
  dragging: boolean
  moved: boolean
  controlsEnabled: boolean
  preview: { x: number; y: number } | null
  elevation: number
}

const compare = (a: string, b: string) => (a < b ? -1 : a > b ? 1 : 0)

function isSamePin(a: PinEndpoint, b: PinEndpoint): boolean {
  return a.componentId === b.componentId && a.pinId === b.pinId
}

interface ComponentPickHit {
  distance: number
  object: { userData: { componentId?: string; pinEndpoint?: PinEndpoint } }
}

/** Hits must be distance-sorted, as returned by THREE.Raycaster. */
export function resolveComponentPick(hits: readonly ComponentPickHit[]): {
  componentId: string
  pin: PinEndpoint | null
} | null {
  const nearest = hits.find((hit) => typeof hit.object.userData.componentId === 'string')
  if (!nearest) return null
  const componentId = nearest.object.userData.componentId as string
  // A terminal lead may sit just in front of its hit sphere (R1.b: 0.03 units).
  // Do not promote pins through a component body, such as the LED's raised dome.
  const terminal = hits.find(
    (hit) =>
      hit.object.userData.componentId === componentId &&
      hit.object.userData.pinEndpoint &&
      hit.distance - nearest.distance <= 0.06,
  )
  return { componentId, pin: terminal?.object.userData.pinEndpoint ?? null }
}

/** Owned project geometry and gestures only; the host retains its renderer and controls. */
export function createProjectLayer(options: ProjectLayerOptions): ProjectLayer {
  const { scene, camera, canvas, controls, invalidate } = options
  const root = new THREE.Group()
  root.name = 'Nexo · proyecto editable'
  root.visible = false
  scene.add(root)
  const componentsRoot = new THREE.Group()
  const wiresRoot = new THREE.Group()
  root.add(componentsRoot, wiresRoot)
  const models = new Map<string, ModelEntry>()
  let lastSimulationResult: SolverResult | null = null
  const INTERACTIVE_TYPES = new Set([
    'pushbutton',
    'switch_spst',
    'switch_spdt',
    'reed_switch',
    'dip_switch_4',
    'potentiometer',
  ])
  const markerGeometry = new THREE.SphereGeometry(0.09, 12, 8)
  const hitGeometry = new THREE.SphereGeometry(0.18, 10, 8)
  const markerMaterial = new THREE.MeshStandardMaterial({
    color: '#f0ca78',
    roughness: 0.32,
    metalness: 0.55,
  })
  const hitMaterial = new THREE.MeshBasicMaterial({
    transparent: true,
    opacity: 0,
    depthWrite: false,
    colorWrite: false,
  })
  const wireMaterials = new Map<string, THREE.MeshPhysicalMaterial>()
  function getWireMaterial(
    colorHex: string,
    mode: 'normal' | 'hover' | 'selected',
  ): THREE.MeshPhysicalMaterial {
    const key = `${colorHex}:${mode}`
    const cached = wireMaterials.get(key)
    if (cached) return cached
    const mat = new THREE.MeshPhysicalMaterial({
      color: colorHex,
      roughness: mode === 'normal' ? 0.36 : 0.26,
      metalness: 0.05,
      clearcoat: 0.35,
      clearcoatRoughness: 0.25,
      emissive: mode === 'selected' ? '#f59e0b' : colorHex,
      emissiveIntensity: mode === 'selected' ? 0.55 : mode === 'hover' ? 0.32 : 0,
    })
    wireMaterials.set(key, mat)
    return mat
  }
  const dupontCapGeo = new THREE.CylinderGeometry(0.052, 0.052, 0.16, 10)
  const dupontCollarGeo = new THREE.CylinderGeometry(0.036, 0.036, 0.06, 10)
  const dupontCapMat = new THREE.MeshStandardMaterial({ color: '#18181b', roughness: 0.55 })
  const dupontCollarMat = new THREE.MeshStandardMaterial({
    color: '#cbd5e1',
    metalness: 0.85,
    roughness: 0.25,
  })
  const UP_AXIS = new THREE.Vector3(0, 1, 0)
  let selectedWireId: string | null = null
  let hoveredWireId: string | null = null
  // At most one conductive strip is emphasized, in one draw call and without animation.
  const contactGeometry = new THREE.RingGeometry(0.035, 0.063, 16)
  contactGeometry.rotateX(-Math.PI / 2)
  const contactMaterial = new THREE.MeshBasicMaterial({
    color: '#e1c79b',
    transparent: true,
    opacity: 0.7,
    depthWrite: false,
  })
  const contactHighlight = new THREE.InstancedMesh(contactGeometry, contactMaterial, 60)
  contactHighlight.count = 0
  contactHighlight.raycast = () => {}
  contactHighlight.frustumCulled = false
  root.add(contactHighlight)
  const contactMatrix = new THREE.Matrix4()
  const selection = new THREE.BoxHelper(new THREE.Object3D(), '#f2bd78')
  selection.visible = false
  selection.material.depthTest = false
  selection.material.transparent = true
  selection.material.opacity = 0.8
  selection.renderOrder = 10
  root.add(selection)

  // Cable dinámico en curso de trazado (Rubberband live wire)
  const activeWireGroup = new THREE.Group()
  activeWireGroup.name = 'Cable interactivo dinámico'
  activeWireGroup.visible = false
  root.add(activeWireGroup)

  const activeWireMaterial = new THREE.MeshStandardMaterial({
    color: '#d4eb91',
    roughness: 0.32,
    metalness: 0.25,
    emissive: new THREE.Color('#84cc16'),
    emissiveIntensity: 0.45,
  })
  const activeTipMaterial = new THREE.MeshStandardMaterial({
    color: '#ffffff',
    roughness: 0.2,
    metalness: 0.8,
    emissive: new THREE.Color('#d4eb91'),
    emissiveIntensity: 0.8,
  })
  const activeTipMesh = new THREE.Mesh(new THREE.SphereGeometry(0.065, 14, 10), activeTipMaterial)
  let activeWireMesh: THREE.Mesh | null = null
  activeWireGroup.add(activeTipMesh)

  // Halo indicador de atracción magnética y hover en pines
  const snapRingGeometry = new THREE.RingGeometry(0.07, 0.14, 24)
  snapRingGeometry.rotateX(-Math.PI / 2)
  const snapRingMaterial = new THREE.MeshBasicMaterial({
    color: '#10b981',
    transparent: true,
    opacity: 0.9,
    side: THREE.DoubleSide,
    depthTest: false,
  })
  const snapRingMesh = new THREE.Mesh(snapRingGeometry, snapRingMaterial)
  snapRingMesh.visible = false
  snapRingMesh.renderOrder = 20
  root.add(snapRingMesh)

  const raycaster = new THREE.Raycaster()
  const pointer = new THREE.Vector2()
  const ground = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0)
  let snapshot: ProjectSnapshot | null = null
  let active = false
  let disposed = false
  let placementMode = false
  let activeTool: 'select' | 'wire' | 'probe' = 'select'
  let gesture: Gesture | null = null
  let wireSignature = ''
  const smoothTargets = new Map<THREE.Object3D, THREE.Vector3>()
  let smoothFrame: number | null = null

  function stopSmoothMoves() {
    if (smoothFrame !== null && typeof cancelAnimationFrame === 'function') {
      cancelAnimationFrame(smoothFrame)
    }
    smoothFrame = null
    smoothTargets.clear()
  }

  function stepSmoothMoves() {
    smoothFrame = null
    if (disposed) {
      smoothTargets.clear()
      return
    }
    let hasPending = false
    for (const [obj, target] of smoothTargets) {
      obj.position.lerp(target, 0.35)
      if (obj.position.distanceToSquared(target) < 1e-5) {
        obj.position.copy(target)
        smoothTargets.delete(obj)
      } else {
        hasPending = true
      }
    }
    refreshSelection()
    invalidate()
    if (hasPending && typeof requestAnimationFrame === 'function') {
      smoothFrame = requestAnimationFrame(stepSmoothMoves)
    }
  }

  function scheduleSmoothMove(obj: THREE.Object3D, target: THREE.Vector3, immediate = false) {
    if (immediate || typeof requestAnimationFrame !== 'function') {
      smoothTargets.delete(obj)
      obj.position.copy(target)
      return
    }
    smoothTargets.set(obj, target)
    if (smoothFrame === null) {
      smoothFrame = requestAnimationFrame(stepSmoothMoves)
    }
  }

  function setRayCoords(clientX: number, clientY: number): boolean {
    const bounds = canvas.getBoundingClientRect()
    if (!bounds.width || !bounds.height) return false
    pointer.set(
      ((clientX - bounds.left) / bounds.width) * 2 - 1,
      (-(clientY - bounds.top) / bounds.height) * 2 + 1,
    )
    camera.updateMatrixWorld()
    raycaster.setFromCamera(pointer, camera)
    return true
  }

  function setRay(event: PointerEvent): boolean {
    return setRayCoords(event.clientX, event.clientY)
  }

  function planePointCoords(clientX: number, clientY: number): THREE.Vector3 | null {
    if (!setRayCoords(clientX, clientY)) return null
    return raycaster.ray.intersectPlane(ground, new THREE.Vector3())
  }

  function planePoint(event: PointerEvent): THREE.Vector3 | null {
    return planePointCoords(event.clientX, event.clientY)
  }

  const ghostRoot = new THREE.Group()
  ghostRoot.visible = false
  root.add(ghostRoot)
  const ghostValidMat = new THREE.MeshStandardMaterial({
    color: '#55b5b7',
    emissive: '#075c66',
    emissiveIntensity: 0.3,
    transparent: true,
    opacity: 0.42,
    depthWrite: false,
  })
  const ghostInvalidMat = new THREE.MeshStandardMaterial({
    color: '#ef4444',
    emissive: '#dc2626',
    emissiveIntensity: 0.35,
    transparent: true,
    opacity: 0.48,
    depthWrite: false,
  })
  let ghostModel: ProjectModel | null = null
  let ghostTypeId: string | null = null
  let ghostSignature = ''

  function clearPlacementGhost() {
    if (ghostModel) {
      ghostRoot.remove(ghostModel.group)
      ghostModel.dispose()
      ghostModel = null
      ghostTypeId = null
    }
    if (ghostRoot.visible || snapRingMesh.visible) {
      ghostRoot.visible = false
      snapRingMesh.visible = false
      ghostSignature = ''
      invalidate()
    }
  }

  function pick(event: PointerEvent): { componentId: string; pin: PinEndpoint | null } | null {
    if (!setRay(event)) return null
    root.updateWorldMatrix(true, true)
    const hits = raycaster.intersectObjects(componentsRoot.children, true)
    const bodyDistance = hits[0]?.distance ?? Number.POSITIVE_INFINITY
    let contactPick: { componentId: string; pin: PinEndpoint; distance: number } | null = null
    for (const [componentId, entry] of models) {
      if (entry.typeId !== BREADBOARD_TYPE_ID) continue
      const contact = pickBreadboardContact(
        raycaster.ray,
        entry.model.group,
        entry.model.anchors,
        bodyDistance,
      )
      if (contact && (!contactPick || contact.distance < contactPick.distance)) {
        contactPick = {
          componentId,
          pin: { componentId, pinId: contact.pinId },
          distance: contact.distance,
        }
      }
    }
    if (contactPick) return { componentId: contactPick.componentId, pin: contactPick.pin }
    return resolveComponentPick(hits)
  }

  function addTerminals(entry: ModelEntry, component: Component) {
    entry.terminals.clear()
    if (component.typeId === BREADBOARD_TYPE_ID) return
    for (const pin of component.pins) {
      const anchor = entry.model.anchors[pin.pinId]
      if (!anchor) continue
      const endpoint: PinEndpoint = { componentId: component.id, pinId: pin.pinId }
      const marker = new THREE.Mesh(markerGeometry, markerMaterial)
      marker.position.copy(anchor)
      marker.userData = { componentId: component.id, pinEndpoint: endpoint }
      const hit = new THREE.Mesh(hitGeometry, hitMaterial)
      hit.position.copy(anchor)
      hit.userData = { componentId: component.id, pinEndpoint: endpoint }
      entry.terminals.add(marker, hit)
    }
  }

  function applyPose(entry: ModelEntry, component: Component) {
    const preview =
      gesture?.componentId === component.id && gesture.preview
        ? gesture.preview
        : snapshot?.preview?.componentId === component.id
          ? snapshot.preview.position
          : null
    if (!snapshot) return
    const instancePreview = gesture?.preview
      ? { componentId: gesture.componentId, position: gesture.preview }
      : snapshot.preview
    const pose = resolveInstancePose(
      snapshot.project,
      component,
      instancePreview ?? (preview ? { componentId: component.id, position: preview } : null),
    )
    const isActiveDrag = gesture?.componentId === component.id && gesture.moved
    const targetY = gesture?.componentId === component.id ? gesture.elevation : pose.y
    const targetVec = new THREE.Vector3(pose.x, targetY, pose.z)
    if (
      isActiveDrag ||
      (entry.posed && entry.model.group.position.distanceToSquared(targetVec) > 1e-6)
    ) {
      scheduleSmoothMove(entry.model.group, targetVec)
    } else {
      smoothTargets.delete(entry.model.group)
      entry.model.group.position.copy(targetVec)
    }
    entry.posed = true
    entry.model.group.rotation.y = pose.rotation
  }

  function anchorPoint(endpoint: PinEndpoint): THREE.Vector3 | null {
    const entry = models.get(endpoint.componentId)
    const component = snapshot?.project.components.find((item) => item.id === endpoint.componentId)
    const anchor = entry?.model.anchors[endpoint.pinId]
    if (!entry || !anchor) return null
    if (
      component?.typeId !== BREADBOARD_TYPE_ID &&
      !component?.pins.some((pin) => pin.pinId === endpoint.pinId)
    ) {
      return null
    }
    return root.worldToLocal(entry.model.group.localToWorld(anchor.clone()))
  }

  function updateActiveWire(targetPoint: THREE.Vector3 | null) {
    const pending = snapshot?.wiring.pending
    if (!pending || !targetPoint) {
      activeWireGroup.visible = false
      return
    }
    const from = anchorPoint(pending)
    if (!from) {
      activeWireGroup.visible = false
      return
    }
    const to = targetPoint
    const dist = from.distanceTo(to)
    if (dist < 0.04) {
      activeWireGroup.visible = false
      return
    }
    const lift = Math.max(from.y, to.y) + Math.min(1.8, 0.35 + dist * 0.16)
    const curve = new THREE.CubicBezierCurve3(
      from,
      new THREE.Vector3(from.x, lift, from.z),
      new THREE.Vector3(to.x, lift, to.z),
      to,
    )
    if (activeWireMesh) {
      activeWireMesh.geometry.dispose()
      activeWireMesh.geometry = new THREE.TubeGeometry(curve, 28, 0.04, 8, false)
    } else {
      activeWireMesh = new THREE.Mesh(
        new THREE.TubeGeometry(curve, 28, 0.04, 8, false),
        activeWireMaterial,
      )
      activeWireGroup.add(activeWireMesh)
    }
    activeTipMesh.position.copy(to)
    activeWireGroup.visible = true
    invalidate()
  }

  function addDupontCap(
    parent: THREE.Group,
    point: THREE.Vector3,
    tangent: THREE.Vector3,
    wireId: string,
  ) {
    const dir = tangent.clone().normalize()
    if (dir.lengthSq() < 1e-6) return
    const cap = new THREE.Mesh(dupontCapGeo, dupontCapMat)
    cap.position.copy(point).addScaledVector(dir, 0.09)
    cap.quaternion.setFromUnitVectors(UP_AXIS, dir)
    cap.userData = { wireId, isDupontCap: true }
    cap.castShadow = true
    parent.add(cap)

    const collar = new THREE.Mesh(dupontCollarGeo, dupontCollarMat)
    collar.position.copy(point).addScaledVector(dir, 0.02)
    collar.quaternion.setFromUnitVectors(UP_AXIS, dir)
    collar.userData = { wireId, isDupontCap: true }
    parent.add(collar)
  }

  function clearWires() {
    for (const item of [...wiresRoot.children]) {
      wiresRoot.remove(item)
      item.traverse((child) => {
        if (child instanceof THREE.Mesh && !child.userData.isDupontCap) {
          child.geometry.dispose()
        }
      })
    }
  }

  function refreshWires() {
    if (!snapshot) return
    root.updateWorldMatrix(true, true)
    const segments: { netId: string; color: string; from: THREE.Vector3; to: THREE.Vector3 }[] = []
    for (const connection of projectWireConnections(snapshot.project)) {
      const from = anchorPoint(connection.from)
      const to = anchorPoint(connection.to)
      if (from && to) {
        segments.push({
          netId: connection.id,
          color: resolveWireColor(connection, snapshot.project),
          from,
          to,
        })
      }
    }
    const signature = JSON.stringify(
      segments.map((segment) => [
        segment.netId,
        segment.color,
        segment.from.toArray(),
        segment.to.toArray(),
      ]),
    )
    if (signature === wireSignature) return
    wireSignature = signature
    clearWires()
    for (const { netId, color, from, to } of segments) {
      if (from.distanceToSquared(to) < 1e-10) continue
      const lift = Math.max(from.y, to.y) + Math.min(2.0, 0.45 + from.distanceTo(to) * 0.14)
      const curve = new THREE.CubicBezierCurve3(
        from,
        new THREE.Vector3(from.x, lift, from.z),
        new THREE.Vector3(to.x, lift, to.z),
        to,
      )
      const mode =
        selectedWireId === netId ? 'selected' : hoveredWireId === netId ? 'hover' : 'normal'
      const wireGroup = new THREE.Group()
      wireGroup.name = `Cable · ${netId}`
      wireGroup.userData = { wireId: netId, wireColor: color }

      const wire = new THREE.Mesh(
        new THREE.TubeGeometry(curve, 36, 0.036, 10, false),
        getWireMaterial(color, mode),
      )
      wire.name = `Aislante · ${netId}`
      wire.userData = { wireId: netId, wireColor: color }
      wire.castShadow = true
      wireGroup.add(wire)

      addDupontCap(wireGroup, from, curve.getTangent(0), netId)
      addDupontCap(wireGroup, to, curve.getTangent(1).negate(), netId)

      const hitWire = new THREE.Mesh(new THREE.TubeGeometry(curve, 18, 0.145, 6, false), hitMaterial)
      hitWire.name = `Hit cable · ${netId}`
      hitWire.userData = { wireId: netId, isWireHit: true }
      wireGroup.add(hitWire)

      wiresRoot.add(wireGroup)
    }
  }

  function highlightContact(entry: ModelEntry, pinId: string, selectedPinId: string) {
    const anchor = entry.model.anchors[pinId]
    if (!anchor) return
    const point = root.worldToLocal(entry.model.group.localToWorld(anchor.clone()))
    contactMatrix.makeTranslation(point.x, point.y + 0.006, point.z)
    const index = contactHighlight.count++
    contactHighlight.setMatrixAt(index, contactMatrix)
    contactHighlight.setColorAt(
      index,
      new THREE.Color(pinId === selectedPinId ? '#ffbd65' : '#bdba9c'),
    )
  }

  function refreshContactHighlight() {
    contactHighlight.count = 0
    const pending = snapshot?.wiring.pending
    if (!pending) return
    const entry = models.get(pending.componentId)
    if (!entry || entry.typeId !== BREADBOARD_TYPE_ID) return
    const selectedContact = BREADBOARD_CONTACTS.find((contact) => contact.pinId === pending.pinId)
    if (!selectedContact) return
    for (const contact of BREADBOARD_CONTACTS) {
      if (contact.groupId !== selectedContact.groupId) continue
      highlightContact(entry, contact.pinId, pending.pinId)
    }
    contactHighlight.instanceMatrix.needsUpdate = true
    if (contactHighlight.instanceColor) contactHighlight.instanceColor.needsUpdate = true
  }

  function refreshSelection() {
    refreshContactHighlight()
    const selected = snapshot?.selectedId ? models.get(snapshot.selectedId) : undefined
    selection.visible = Boolean(selected)
    if (selected) {
      // Box3 includes invisible objects, so detach hit spheres while measuring.
      selected.model.group.remove(selected.terminals)
      selection.setFromObject(selected.model.group)
      selected.model.group.add(selected.terminals)
    }
  }

  function refreshMountedGeometry() {
    if (!snapshot) return
    root.updateWorldMatrix(true, true)
    for (const mount of snapshot.project.mounts ?? []) {
      const entry = models.get(mount.componentId)
      const board = models.get(mount.boardId)
      const component = snapshot.project.components.find((item) => item.id === mount.componentId)
      if (!entry?.mounted || !board || !component) continue
      const targets: Record<string, THREE.Vector3> = {}
      for (const contact of mount.contacts) {
        const anchor = board.model.anchors[contact.contactId]
        if (!anchor) continue
        targets[contact.pinId] = entry.model.group.worldToLocal(
          board.model.group.localToWorld(anchor.clone()),
        )
      }
      if (entry.mounted.update(targets)) addTerminals(entry, component)
    }
  }

  function refreshGeometry() {
    for (const component of snapshot?.project.components ?? []) {
      const entry = models.get(component.id)
      if (entry) applyPose(entry, component)
    }
    refreshMountedGeometry()
    refreshWires()
    refreshSelection()
    invalidate()
  }

  /** Fresh world bounds of physical geometry, never selection helpers or invisible hit targets. */
  function bounds(id?: string): THREE.Box3 {
    const result = new THREE.Box3()
    if (disposed) return result
    root.updateWorldMatrix(true, true)
    const entries = id === undefined ? [...models.values()] : [models.get(id)]
    for (const entry of entries) {
      if (!entry) continue
      entry.model.group.children
        .filter((child) => child !== entry.terminals)
        .forEach((child) => {
          result.expandByObject(child)
        })
    }
    if (id === undefined) result.expandByObject(wiresRoot)
    return result
  }

  function releaseGesture(current: Gesture) {
    // Clear first: releasing capture can synchronously emit lostpointercapture.
    gesture = null
    controls.enabled = current.controlsEnabled
    if (canvas.hasPointerCapture(current.pointerId)) canvas.releasePointerCapture(current.pointerId)
  }

  function setCanvasCursor(cursor: string) {
    if (canvas.style) {
      canvas.style.cursor = cursor
    }
  }

  function cancelGesture() {
    activeWireGroup.visible = false
    snapRingMesh.visible = false
    setCanvasCursor('')
    options.onPinHover?.(null)
    const current = gesture
    if (!current) return
    releaseGesture(current)
    if (current.dragging) options.onDragCancel()
    refreshGeometry()
  }

  function pickWire(event: PointerEvent): string | null {
    if (!setRay(event)) return null
    root.updateWorldMatrix(true, true)
    const wireHits = raycaster.intersectObjects(wiresRoot.children, true)
    const first = wireHits[0]?.object
    return first && typeof first.userData.wireId === 'string' ? first.userData.wireId : null
  }

  function applyWireHighlight(wireId: string | null, nextHoverId: string | null = hoveredWireId) {
    selectedWireId = wireId
    hoveredWireId = nextHoverId
    wiresRoot.traverse((child) => {
      if (
        child instanceof THREE.Mesh &&
        !child.userData.isWireHit &&
        !child.userData.isDupontCap &&
        typeof child.userData.wireColor === 'string'
      ) {
        const id = child.userData.wireId as string
        const mode = id === wireId ? 'selected' : id === nextHoverId ? 'hover' : 'normal'
        child.material = getWireMaterial(child.userData.wireColor, mode)
      }
    })
    invalidate()
  }

  function pointerDown(event: PointerEvent) {
    if (!active || disposed || placementMode || gesture || event.button !== 0 || !event.isPrimary)
      return
    const hit = pick(event)
    if (activeTool !== 'wire' && activeTool !== 'probe' && !(snapshot?.wiring.pending && hit?.pin)) {
      const wireId = pickWire(event)
      if (wireId) {
        event.preventDefault()
        event.stopImmediatePropagation()
        applyWireHighlight(wireId)
        options.onSelectWire?.(wireId)
        options.onSelect(null)
        return
      }
    }
    if (!hit) {
      applyWireHighlight(null)
      options.onSelectWire?.(null)
      options.onSelect(null)
      return // A blank canvas still belongs to OrbitControls.
    }
    applyWireHighlight(null)
    options.onSelectWire?.(null)
    const entry = models.get(hit.componentId)
    const point = planePoint(event)
    if (!entry || !point) return
    event.preventDefault()
    event.stopImmediatePropagation()

    if (activeTool === 'probe') {
      options.onSelect(hit.componentId)
      return
    }

    if (activeTool === 'wire') {
      if (hit.pin) {
        options.onPin(hit.pin)
      } else {
        options.onSelect(hit.componentId)
      }
      return
    }

    if (snapshot?.wiring.pending && hit.pin) {
      options.onPin(hit.pin)
      activeWireGroup.visible = false
      snapRingMesh.visible = false
      return
    }

    gesture = {
      pointerId: event.pointerId,
      componentId: hit.componentId,
      pin: hit.pin,
      startX: event.clientX,
      startY: event.clientY,
      offset: point.sub(entry.model.group.getWorldPosition(new THREE.Vector3())),
      dragging: false,
      moved: false,
      controlsEnabled: controls.enabled,
      preview: null,
      elevation: 0,
    }
    controls.enabled = false
    canvas.setPointerCapture(event.pointerId)
    options.onSelect(hit.componentId)

    if (hit.pin) {
      options.onPin(hit.pin)
    }
  }

  function handlePinDragMove(event: PointerEvent, current: Gesture) {
    const hit = pick(event)
    if (hit?.pin && current.pin && !isSamePin(current.pin, hit.pin)) {
      const pinPos = anchorPoint(hit.pin)
      if (pinPos) {
        snapRingMesh.position.copy(pinPos)
        snapRingMesh.position.y += 0.015
        snapRingMesh.visible = true
        snapRingMaterial.color.set('#10b981')
        setCanvasCursor('crosshair')
        updateActiveWire(pinPos)
        options.onPinHover?.(hit.pin)
        return
      }
    }
    snapRingMesh.visible = false
    options.onPinHover?.(null)
    const point = planePoint(event)
    if (point) {
      updateActiveWire(root.worldToLocal(point))
    }
  }

  function findBoardMountAtCursor(
    clientX: number,
    clientY: number,
    typeId: string,
    rotation: Rotation,
    ignoreComponentId?: string,
  ): {
    boardId: string
    anchorContactId: string
    rotation: Rotation
    pose: { x: number; y: number; rotation: Rotation; elevation: number }
    contactPoint: THREE.Vector3
  } | null {
    if (!snapshot || !getMountFootprint(typeId) || !setRayCoords(clientX, clientY)) return null
    root.updateWorldMatrix(true, true)
    for (const [boardId, entry] of models) {
      if (entry.typeId !== BREADBOARD_TYPE_ID) continue
      const hits = raycaster.intersectObject(entry.model.group, true)
      const contact = pickBreadboardContact(
        raycaster.ray,
        entry.model.group,
        entry.model.anchors,
        hits[0]?.distance,
      )
      if (!contact) continue
      const previewRes = resolveMountPreview(
        snapshot.project,
        typeId,
        boardId,
        contact.pinId,
        rotation,
        ignoreComponentId,
      )
      if (!previewRes.ok) continue
      const anchor = entry.model.anchors[contact.pinId]
      const contactPoint = anchor
        ? root.worldToLocal(entry.model.group.localToWorld(anchor.clone()))
        : new THREE.Vector3()
      return {
        boardId,
        anchorContactId: contact.pinId,
        rotation,
        pose: previewRes.pose,
        contactPoint,
      }
    }
    return null
  }

  function isCursorOverBreadboard(
    clientX: number,
    clientY: number,
    ignoreComponentId?: string,
  ): boolean {
    if (!setRayCoords(clientX, clientY)) return false
    root.updateWorldMatrix(true, true)
    for (const [boardId, entry] of models) {
      if (entry.typeId !== BREADBOARD_TYPE_ID || boardId === ignoreComponentId) continue
      if (raycaster.intersectObject(entry.model.group, true).length > 0) return true
    }
    return false
  }

  function handleComponentDragMove(event: PointerEvent, current: Gesture) {
    if (snapshot?.project.mounts?.some((mount) => mount.componentId === current.componentId)) {
      if (!current.dragging) {
        current.dragging = true
        options.onDragStart(current.componentId)
      }
      return
    }
    const point = planePoint(event)
    if (!point) return
    if (!current.dragging) {
      current.dragging = true
      options.onDragStart(current.componentId)
      if (gesture !== current) return
    }
    const comp = snapshot?.project.components.find((c) => c.id === current.componentId)
    const boardMatch = comp
      ? findBoardMountAtCursor(
          event.clientX,
          event.clientY,
          comp.typeId,
          comp.position.rotation,
          current.componentId,
        )
      : null
    const overBoard =
      Boolean(boardMatch) ||
      (comp?.typeId !== BREADBOARD_TYPE_ID &&
        isCursorOverBreadboard(event.clientX, event.clientY, current.componentId))
    const nextElevation = boardMatch ? boardMatch.pose.elevation : overBoard ? 0.44 : 0
    if (boardMatch) {
      snapRingMesh.position.copy(boardMatch.contactPoint)
      snapRingMesh.position.y += 0.015
      snapRingMaterial.color.set('#10b981')
      snapRingMesh.visible = true
      invalidate()
    } else if (snapRingMesh.visible) {
      snapRingMesh.visible = false
    }
    const position = boardMatch
      ? { x: boardMatch.pose.x, y: boardMatch.pose.y }
      : worldToProject(point.sub(current.offset))
    if (
      current.preview?.x === position.x &&
      current.preview.y === position.y &&
      current.elevation === nextElevation
    )
      return
    current.preview = position
    current.elevation = nextElevation
    refreshGeometry()
    options.onDragPreview(position)
  }

  function pointerMove(event: PointerEvent) {
    const current = gesture
    if (!active || !current || current.pointerId !== event.pointerId) return
    event.preventDefault()
    event.stopImmediatePropagation()
    if (
      !current.moved &&
      Math.hypot(event.clientX - current.startX, event.clientY - current.startY) < 5
    )
      return
    current.moved = true
    if (current.pin) {
      handlePinDragMove(event, current)
      return
    }
    handleComponentDragMove(event, current)
  }

  function handleInteractiveClick(componentId: string) {
    const comp = snapshot?.project.components.find((item) => item.id === componentId)
    if (!comp) return
    if (comp.typeId === 'pushbutton') {
      const next = !(comp.params.pressed === true)
      playMechanicalClick(next ? 'press' : 'release')
      options.onUpdateParameter?.(comp.id, 'pressed', next)
    } else if (comp.typeId === 'switch_spst') {
      const next = !(comp.params.closed === true)
      playMechanicalClick('toggle')
      options.onUpdateParameter?.(comp.id, 'closed', next)
    } else if (comp.typeId === 'switch_spdt') {
      const next = comp.params.position === 'throw_b' ? 'throw_a' : 'throw_b'
      playMechanicalClick('toggle')
      options.onUpdateParameter?.(comp.id, 'position', next)
    } else if (comp.typeId === 'reed_switch') {
      const next = !(comp.params.closed === true)
      playMechanicalClick('toggle')
      options.onUpdateParameter?.(comp.id, 'closed', next)
    } else if (comp.typeId === 'dip_switch_4') {
      const currentMask = typeof comp.params.closedMask === 'number' ? comp.params.closedMask : 0
      const next = (currentMask + 1) % 16
      playMechanicalClick('toggle')
      options.onUpdateParameter?.(comp.id, 'closedMask', next)
    }
  }

  function applyLedSimulation(result: SolverResult | null) {
    for (const [id, entry] of models) {
      if (entry.typeId === 'buzzer') {
        const currentA = result ? Math.abs(result.currents[id] ?? 0) : 0
        const isActive = currentA > 0.001
        entry.model.group.traverse((child) => {
          if (child instanceof THREE.Mesh && child.material instanceof THREE.MeshStandardMaterial) {
            child.material.emissive.set(isActive ? '#55b5b7' : '#000000')
            child.material.emissiveIntensity = isActive ? 0.55 : 0
          }
        })
        continue
      }
      if (entry.typeId !== 'led') continue
      const currentIf = result ? Math.abs(result.currents[`${id}_vd`] ?? 0) : 0
      const isLit = currentIf > 0.0001
      const intensity = isLit ? Math.min(2.5, Math.max(0.6, currentIf / 0.015)) : 0.02
      entry.model.group.traverse((child) => {
        if (child instanceof THREE.Mesh && child.material instanceof THREE.MeshPhysicalMaterial) {
          child.material.emissiveIntensity = intensity
          child.material.color.set(isLit ? '#ff7436' : '#e26835')
        }
        if (
          child instanceof THREE.Mesh &&
          child.material instanceof THREE.MeshStandardMaterial &&
          child.name === 'Dado emisor'
        ) {
          child.material.emissiveIntensity = isLit ? 2.0 : 0
        }
        if (child instanceof THREE.PointLight) {
          child.intensity = isLit ? 0.8 : 0
        }
      })
    }
    invalidate()
  }

  function pointerUp(event: PointerEvent) {
    const current = gesture
    if (!current || current.pointerId !== event.pointerId) return
    event.preventDefault()
    event.stopImmediatePropagation()
    releaseGesture(current)
    if (current.dragging) {
      options.onDragCommit()
      snapRingMesh.visible = false
      const comp = snapshot?.project.components.find((c) => c.id === current.componentId)
      if (comp) {
        const boardMatch = findBoardMountAtCursor(
          event.clientX,
          event.clientY,
          comp.typeId,
          comp.position.rotation,
          current.componentId,
        )
        if (boardMatch) {
          options.onAutoMount?.(current.componentId, {
            boardId: boardMatch.boardId,
            anchorContactId: boardMatch.anchorContactId,
            rotation: boardMatch.rotation,
          })
        }
      }
    } else if (current.pin && current.moved) {
      const dropHit = pick(event)
      if (dropHit?.pin && !isSamePin(current.pin, dropHit.pin)) {
        options.onPin(dropHit.pin)
        activeWireGroup.visible = false
        snapRingMesh.visible = false
        options.onPinHover?.(null)
      }
    } else if (!current.moved && !current.pin && current.componentId) {
      handleInteractiveClick(current.componentId)
    }
    refreshGeometry()
  }

  function updateHoveredPin(pin: PinEndpoint, pending: PinEndpoint | null | undefined): boolean {
    const pinPos = anchorPoint(pin)
    if (!pinPos) return false
    snapRingMesh.position.copy(pinPos)
    snapRingMesh.position.y += 0.015
    snapRingMesh.visible = true
    if (pending) {
      const isOrigin = isSamePin(pending, pin)
      snapRingMaterial.color.set(isOrigin ? '#f59e0b' : '#10b981')
      updateActiveWire(pinPos)
    } else {
      snapRingMaterial.color.set('#38bdf8')
    }
    setCanvasCursor('crosshair')
    const projected = pinPos.clone().project(camera)
    const rect = canvas.getBoundingClientRect()
    const screenPos = {
      x: rect.left + ((projected.x + 1) / 2) * rect.width,
      y: rect.top + ((-projected.y + 1) / 2) * rect.height,
    }
    options.onPinHover?.(pin, screenPos)
    invalidate()
    return true
  }

  function handleHoverMove(event: PointerEvent) {
    if (!active || disposed || placementMode || gesture) return
    const hit = pick(event)
    const pending = snapshot?.wiring.pending

    if (hit?.pin && updateHoveredPin(hit.pin, pending)) {
      return
    }

    snapRingMesh.visible = false
    options.onPinHover?.(null)

    if (pending) {
      setCanvasCursor('crosshair')
      const point = planePoint(event)
      if (point) {
        updateActiveWire(root.worldToLocal(point))
      }
    } else {
      if (activeTool !== 'probe' && activeTool !== 'wire') {
        const wireId = pickWire(event)
        if (wireId !== hoveredWireId) {
          applyWireHighlight(selectedWireId, wireId)
        }
        if (wireId) {
          setCanvasCursor('pointer')
          return
        }
      } else if (hoveredWireId !== null) {
        applyWireHighlight(selectedWireId, null)
      }
      if (hit?.componentId) {
        if (activeTool === 'probe') {
          setCanvasCursor('help')
          return
        }
        const comp = snapshot?.project.components.find((c) => c.id === hit.componentId)
        if (comp && INTERACTIVE_TYPES.has(comp.typeId)) {
          setCanvasCursor('pointer')
          return
        }
      }
      setCanvasCursor('')
    }
  }

  function pointerCancelled(event: PointerEvent) {
    if (gesture?.pointerId === event.pointerId) cancelGesture()
  }

  canvas.addEventListener('pointerdown', pointerDown, true)
  canvas.addEventListener('pointermove', pointerMove, true)
  canvas.addEventListener('pointermove', handleHoverMove, false)
  canvas.addEventListener('pointerup', pointerUp, true)
  canvas.addEventListener('pointercancel', pointerCancelled, true)
  canvas.addEventListener('lostpointercapture', pointerCancelled, true)

  return {
    update(next) {
      if (disposed) return
      snapshot = next
      if (!next.wiring.pending) {
        activeWireGroup.visible = false
        snapRingMesh.visible = false
        setCanvasCursor('')
        options.onPinHover?.(null)
      }
      const present = new Set(next.project.components.map((component) => component.id))
      if (
        gesture &&
        (!present.has(gesture.componentId) ||
          !next.project.components.some(
            (component) =>
              component.id === gesture?.componentId && isEditableType(component.typeId),
          ))
      ) {
        cancelGesture()
      }
      const previousPositions = new Map<string, THREE.Vector3>()
      for (const [id, entry] of models) {
        const component = next.project.components.find((item) => item.id === id)
        const isMounted = component
          ? next.project.mounts?.some((mount) => mount.componentId === component.id)
          : false
        const signature = component
          ? JSON.stringify([
              component.typeId,
              Object.entries(component.params).sort(([a], [b]) => compare(a, b)),
              Boolean(isMounted),
            ])
          : ''
        if (!component || signature !== entry.modelSignature) {
          if (component && entry.posed && component.typeId === entry.typeId) {
            previousPositions.set(id, entry.model.group.position.clone())
          }
          componentsRoot.remove(entry.model.group)
          entry.mounted?.dispose()
          entry.model.dispose()
          models.delete(id)
        }
      }
      for (const component of next.project.components) {
        if (!isEditableType(component.typeId)) continue
        const pinSignature = JSON.stringify(component.pins.map((pin) => pin.pinId).sort(compare))
        let entry = models.get(component.id)
        if (!entry) {
          const model = createProjectModel(component.typeId, component.params)
          const prevPos = previousPositions.get(component.id)
          if (prevPos) model.group.position.copy(prevPos)
          model.group.traverse((child) => {
            child.userData.componentId = component.id
            // The analytic plane handles these dense contacts in one query.
            if (component.typeId === BREADBOARD_TYPE_ID && child instanceof THREE.InstancedMesh) {
              child.raycast = () => {}
            }
          })
          const terminals = new THREE.Group()
          model.group.add(terminals)
          const mount = next.project.mounts?.find((item) => item.componentId === component.id)
          entry = {
            model,
            terminals,
            typeId: component.typeId,
            pinSignature: '',
            modelSignature: JSON.stringify([
              component.typeId,
              Object.entries(component.params).sort(([a], [b]) => compare(a, b)),
              Boolean(mount),
            ]),
            posed: Boolean(prevPos),
            ...(mount ? { mounted: createMountedGeometry(model) } : {}),
          }
          models.set(component.id, entry)
          componentsRoot.add(model.group)
        }
        if (entry.pinSignature !== pinSignature) {
          entry.pinSignature = pinSignature
          addTerminals(entry, component)
        }
      }
      refreshGeometry()
      applyLedSimulation(lastSimulationResult)
    },
    updateSimulation(result) {
      if (disposed) return
      lastSimulationResult = result
      applyLedSimulation(result)
    },
    setActive(value) {
      if (disposed) return
      if (!value) cancelGesture()
      active = value
      root.visible = value
      invalidate()
    },
    setTool(tool) {
      if (disposed) return
      activeTool = tool
      if (tool !== 'select' && gesture) cancelGesture()
    },
    cancelGesture,
    screenToProject(clientX, clientY) {
      if (disposed || !active) return null
      const hit = planePointCoords(clientX, clientY)
      return hit ? worldToProject(hit) : null
    },
    setPlacementPreview(typeId, clientX, clientY, rotation = 0) {
      placementMode = Boolean(typeId) && !disposed && active
      if (disposed || !active || !typeId || clientX === undefined || clientY === undefined) {
        clearPlacementGhost()
        return null
      }
      const boardMatch = findBoardMountAtCursor(clientX, clientY, typeId, rotation)
      const hit = boardMatch ? null : planePointCoords(clientX, clientY)
      if (!boardMatch && !hit) {
        clearPlacementGhost()
        return null
      }
      const overBoard =
        Boolean(boardMatch) ||
        (typeId !== BREADBOARD_TYPE_ID && isCursorOverBreadboard(clientX, clientY))
      const position = boardMatch
        ? { x: boardMatch.pose.x, y: boardMatch.pose.y }
        : worldToProject(hit as THREE.Vector3)
      const effectiveRotation = boardMatch ? boardMatch.pose.rotation : rotation
      const elevation = boardMatch ? boardMatch.pose.elevation : overBoard ? 0.44 : 0.02
      const valid = boardMatch
        ? true
        : isProjectPositionFree(snapshot?.project.components ?? [], typeId, position, rotation)
      const wasVisible = ghostRoot.visible && ghostTypeId === typeId
      if (ghostTypeId !== typeId) {
        if (ghostModel) {
          ghostRoot.remove(ghostModel.group)
          ghostModel.dispose()
        }
        ghostModel = createProjectModel(typeId)
        ghostTypeId = typeId
        ghostModel.group.traverse((child) => {
          child.raycast = () => {}
          if (child instanceof THREE.Mesh) child.castShadow = false
        })
        ghostRoot.add(ghostModel.group)
      }
      const nextSig = `${typeId}:${position.x}:${position.y}:${effectiveRotation}:${elevation}:${valid}`
      if (nextSig !== ghostSignature && ghostModel) {
        ghostSignature = nextSig
        const worldPos = projectToWorld(position)
        scheduleSmoothMove(
          ghostModel.group,
          new THREE.Vector3(worldPos.x, elevation, worldPos.z),
          !wasVisible,
        )
        ghostModel.group.rotation.y = projectRotationToWorld(effectiveRotation)
        const ghostMat = valid ? ghostValidMat : ghostInvalidMat
        ghostModel.group.traverse((child) => {
          if (child instanceof THREE.Mesh) child.material = ghostMat
        })
        if (boardMatch) {
          snapRingMesh.position.copy(boardMatch.contactPoint)
          snapRingMesh.position.y += 0.015
        } else {
          snapRingMesh.position.set(worldPos.x, 0.015, worldPos.z)
        }
        snapRingMaterial.color.set(valid ? '#55b5b7' : '#ef4444')
        snapRingMesh.visible = true
        ghostRoot.visible = true
        invalidate()
      }
      return {
        position,
        valid,
        ...(boardMatch
          ? {
              mountTarget: {
                boardId: boardMatch.boardId,
                anchorContactId: boardMatch.anchorContactId,
                rotation,
              },
            }
          : {}),
      }
    },
    bounds,
    frameProject() {
      if (disposed || !active) return
      frameCameraBounds(camera, controls, bounds())
      invalidate()
    },
    locate(id) {
      if (disposed || !active || !models.has(id)) return
      cancelGesture()
      frameCameraBounds(camera, controls, bounds(id))
      invalidate()
    },
    dispose() {
      if (disposed) return
      stopSmoothMoves()
      cancelGesture()
      disposed = true
      canvas.removeEventListener('pointerdown', pointerDown, true)
      canvas.removeEventListener('pointermove', pointerMove, true)
      canvas.removeEventListener('pointermove', handleHoverMove, false)
      canvas.removeEventListener('pointerup', pointerUp, true)
      canvas.removeEventListener('pointercancel', pointerCancelled, true)
      canvas.removeEventListener('lostpointercapture', pointerCancelled, true)
      root.removeFromParent()
      clearWires()
      for (const entry of models.values()) {
        entry.mounted?.dispose()
        entry.model.dispose()
      }
      models.clear()
      markerGeometry.dispose()
      hitGeometry.dispose()
      markerMaterial.dispose()
      hitMaterial.dispose()
      for (const mat of wireMaterials.values()) mat.dispose()
      wireMaterials.clear()
      dupontCapGeo.dispose()
      dupontCollarGeo.dispose()
      dupontCapMat.dispose()
      dupontCollarMat.dispose()
      contactHighlight.dispose()
      contactGeometry.dispose()
      contactMaterial.dispose()
      selection.geometry.dispose()
      selection.material.dispose()
      activeWireMaterial.dispose()
      activeTipMaterial.dispose()
      activeTipMesh.geometry.dispose()
      activeWireMesh?.geometry.dispose()
      snapRingGeometry.dispose()
      snapRingMaterial.dispose()
      clearPlacementGhost()
      ghostValidMat.dispose()
      ghostInvalidMat.dispose()
      snapshot = null
    },
  }
}
