import { createEmptyProject } from '@circuitforge/netlist'
import { useCallback, useEffect, useRef, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import {
  createProjectBundle,
  deleteProjectBundle,
  listProjectSummaries,
  loadProjectBundle,
  PROJECT_UPDATES_CHANNEL,
  type ProjectSummary,
  parseProjectBundleJson,
  saveProjectBundle,
  setActiveProjectId,
} from '@/core/projectRepository'
import { CIRCUIT_TEMPLATES, instantiateTemplateProject } from '@/core/templates'
import { CircuitThumbnail } from '@/features/projects/CircuitThumbnail'
import { useNexoSession } from '@/features/nexo/session'
import { useSimulationStore } from '@/features/simulation/useSimulationStore'
import { useEditorStore } from '@/lib/editor/useEditorStore'

export function ProjectsPage() {
  const navigate = useNavigate()
  const activeProject = useEditorStore((state) => state.project)
  const [savedProjects, setSavedProjects] = useState<ProjectSummary[]>([])
  const [statusMessage, setStatusMessage] = useState<string | null>(null)
  const fileInputRef = useRef<HTMLInputElement | null>(null)

  const refreshList = useCallback(async () => {
    const items = await listProjectSummaries()
    setSavedProjects(items)
  }, [])

  useEffect(() => {
    void refreshList()
    const onFocus = () => void refreshList()
    const onVisibility = () => {
      if (document.visibilityState === 'visible') void refreshList()
    }
    window.addEventListener('focus', onFocus)
    document.addEventListener('visibilitychange', onVisibility)

    let channel: BroadcastChannel | null = null
    if (typeof BroadcastChannel !== 'undefined') {
      try {
        channel = new BroadcastChannel(PROJECT_UPDATES_CHANNEL)
        channel.onmessage = () => void refreshList()
      } catch {
        channel = null
      }
    }

    return () => {
      window.removeEventListener('focus', onFocus)
      document.removeEventListener('visibilitychange', onVisibility)
      channel?.close()
    }
  }, [refreshList])

  async function handleCreateNew() {
    const id = `proj-${Date.now().toString(36)}`
    const fresh = createEmptyProject(id, 'Nuevo circuito')
    const bundle = createProjectBundle(fresh, '', '')
    await saveProjectBundle(bundle)
    setActiveProjectId(id)
    useSimulationStore.getState().reset()
    useEditorStore.getState().loadProject(fresh)
    useNexoSession.getState().setCode('')
    useNexoSession.getState().setNotes('')
    navigate('/editor')
  }

  async function handleOpenSaved(id: string) {
    const bundle = await loadProjectBundle(id)
    if (!bundle) {
      setStatusMessage('No se pudo cargar el proyecto seleccionado.')
      return
    }
    setActiveProjectId(bundle.project.id)
    useSimulationStore.getState().reset()
    useEditorStore.getState().loadProject(bundle.project)
    useNexoSession.getState().setCode(bundle.firmwareCode)
    useNexoSession.getState().setNotes(bundle.notes)
    navigate('/editor')
  }

  async function handleDuplicateSaved(id: string) {
    const bundle = await loadProjectBundle(id)
    if (!bundle) return
    const copyId = `proj-${Date.now().toString(36)}`
    const clonedProject = structuredClone(bundle.project)
    clonedProject.id = copyId
    clonedProject.name = `${bundle.project.name} (copia)`
    await saveProjectBundle(createProjectBundle(clonedProject, bundle.firmwareCode, bundle.notes))
    setStatusMessage(`Proyecto duplicado como «${clonedProject.name}».`)
    await refreshList()
  }

  async function handleExportSaved(id: string) {
    const bundle = await loadProjectBundle(id)
    if (!bundle) return
    const blob = new Blob([JSON.stringify(bundle, null, 2)], { type: 'application/json' })
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    a.download = `${bundle.project.name.toLowerCase().replace(/[^a-z0-9]+/gi, '-') || 'proyecto'}.circuitforge.json`
    a.click()
    URL.revokeObjectURL(url)
  }

  async function handleDeleteSaved(id: string, name: string) {
    await deleteProjectBundle(id)
    setStatusMessage(`Proyecto «${name}» eliminado.`)
    await refreshList()
  }

  async function handleImportFile(event: React.ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0]
    event.target.value = ''
    if (!file) return
    const text = await file.text()
    const parsed = parseProjectBundleJson(text)
    if (!parsed.ok) {
      setStatusMessage(parsed.error)
      return
    }
    const newId = `proj-${Date.now().toString(36)}`
    const importedProject = { ...parsed.bundle.project, id: newId }
    const bundle = createProjectBundle(
      importedProject,
      parsed.bundle.firmwareCode,
      parsed.bundle.notes,
    )
    await saveProjectBundle(bundle)
    setActiveProjectId(newId)
    useSimulationStore.getState().reset()
    useEditorStore.getState().loadProject(importedProject)
    useNexoSession.getState().setCode(bundle.firmwareCode)
    useNexoSession.getState().setNotes(bundle.notes)
    navigate('/editor')
  }

  async function handleLaunchTemplate(templateId: string) {
    const tpl = CIRCUIT_TEMPLATES.find((t) => t.id === templateId)
    if (!tpl) return
    const instance = instantiateTemplateProject(tpl)
    await saveProjectBundle(createProjectBundle(instance.project, instance.code, instance.notes))
    setActiveProjectId(instance.project.id)
    useSimulationStore.getState().reset()
    useEditorStore.getState().loadProject(instance.project)
    useNexoSession.getState().setCode(instance.code)
    useNexoSession.getState().setNotes(instance.notes)
    navigate('/editor')
  }

  return (
    <div className="nx-page cf-projects-hub">
      <header className="nx-page-heading cf-hub-header">
        <div>
          <nav className="cf-breadcrumb" aria-label="Ruta de navegación">
            <Link to="/dashboard">Dashboard</Link>
            <span aria-hidden="true">/</span>
            <span aria-current="page">Proyectos</span>
          </nav>
          <h1>Project Hub</h1>
          <p className="nx-muted">
            Espacios de trabajo multiproyecto guardados en IndexedDB y plantillas reales simulables.
          </p>
        </div>
        <div className="nx-page-actions" style={{ margin: 0 }}>
          <button type="button" className="nx-button nx-button-primary" onClick={handleCreateNew}>
            + Nuevo proyecto
          </button>
          <button
            type="button"
            className="nx-button nx-button-secondary"
            onClick={() => fileInputRef.current?.click()}
          >
            Importar .circuitforge.json
          </button>
          <input
            ref={fileInputRef}
            type="file"
            accept=".json,.circuitforge.json"
            hidden
            onChange={handleImportFile}
          />
        </div>
      </header>

      {statusMessage && (
        <p className="nx-muted" role="status">
          {statusMessage}
        </p>
      )}

      <section className="nx-project-session" aria-labelledby="session-title">
        <div style={{ display: 'flex', alignItems: 'center', gap: '18px', minWidth: 0, flex: '1 1 320px' }}>
          <CircuitThumbnail
            project={activeProject}
            label={`Vista previa de sesión activa: ${activeProject.name}`}
            className="cf-circuit-thumb--compact"
          />
          <div style={{ minWidth: 0 }}>
            <span className="nx-badge">Sesión activa</span>
            <h2 className="nx-section-title" id="session-title" style={{ fontSize: '22px', marginTop: '6px' }}>
              {activeProject.name}
            </h2>
            <p className="cf-project-card__meta">
              <span>{activeProject.components.length} componentes</span>
              <span>·</span>
              <span>{activeProject.nets.length} redes</span>
              <span>·</span>
              <span>Autoguardado IndexedDB</span>
            </p>
          </div>
        </div>
        <div className="cf-project-card__actions-group">
          <Link className="nx-button nx-button-primary" to="/laboratorio">
            Abrir en laboratorio 3D
          </Link>
          <Link className="nx-button nx-button-secondary" to="/biblioteca">
            Explorar biblioteca
          </Link>
        </div>
      </section>

      <section className="cf-hub-section" aria-labelledby="saved-projects-title">
        <h2 className="nx-section-title" id="saved-projects-title" style={{ fontSize: '24px' }}>
          Mis proyectos guardados ({savedProjects.length})
        </h2>
        {savedProjects.length === 0 ? (
          <p className="nx-muted" style={{ marginTop: '8px' }}>
            Aún no hay proyectos guardados en IndexedDB. Crea uno nuevo o abre una plantilla inferior.
          </p>
        ) : (
          <ul className="cf-project-grid">
            {savedProjects.map((item) => {
              const isEmpty = item.componentCount === 0
              return (
                <li className="cf-project-card" key={item.id}>
                  <CircuitThumbnail
                    project={item.preview}
                    label={`Circuito guardado: ${item.name}`}
                  />
                  <div className="cf-project-card__body">
                    <div className="cf-project-card__top">
                      <h3 className="cf-project-card__title" title={item.name}>
                        {item.name}
                      </h3>
                      <span className="nx-badge">{isEmpty ? 'Vacío' : 'Guardado'}</span>
                    </div>
                    <p className="cf-project-card__meta">
                      <span>{item.componentCount} piezas</span>
                      <span>·</span>
                      <span>{item.wireCount} cables</span>
                      <span>·</span>
                      <span>{item.netCount} redes</span>
                    </p>
                    <p className="cf-project-card__meta">
                      <span>Modificado: {new Date(item.updatedAt).toLocaleString('es')}</span>
                    </p>
                  </div>
                  <div className="cf-project-card__actions">
                    <div className="cf-project-card__actions-group">
                      <button
                        type="button"
                        className="nx-button nx-button-primary cf-btn--compact"
                        onClick={() => void handleOpenSaved(item.id)}
                      >
                        Abrir
                      </button>
                      <button
                        type="button"
                        className="nx-button nx-button-secondary cf-btn--compact"
                        onClick={() => void handleDuplicateSaved(item.id)}
                      >
                        Duplicar
                      </button>
                      <button
                        type="button"
                        className="nx-button nx-button-ghost cf-btn--compact"
                        onClick={() => void handleExportSaved(item.id)}
                      >
                        Exportar
                      </button>
                    </div>
                    <button
                      type="button"
                      className="nx-button nx-button-destructive cf-btn--compact"
                      onClick={() => void handleDeleteSaved(item.id, item.name)}
                    >
                      Eliminar
                    </button>
                  </div>
                </li>
              )
            })}
          </ul>
        )}
      </section>

      <section className="cf-hub-section" aria-labelledby="examples-title">
        <h2 className="nx-section-title" id="examples-title" style={{ fontSize: '24px' }}>
          Plantillas reales simulables (ERC + MNA)
        </h2>
        <p className="nx-muted" style={{ marginTop: '4px' }}>
          Circuitos completos validados con reglas ERC y listos para simular DC en 1 clic.
        </p>
        <ul className="cf-project-grid">
          {CIRCUIT_TEMPLATES.map((tpl) => (
            <li className="cf-project-card" key={tpl.id}>
              <CircuitThumbnail
                project={tpl.project}
                label={`Plantilla de circuito: ${tpl.name}`}
              />
              <div className="cf-project-card__body">
                <div className="cf-project-card__top">
                  <span className="nx-badge">{tpl.badge}</span>
                  <span className="cf-project-card__meta" style={{ margin: 0 }}>
                    {tpl.difficulty}
                  </span>
                </div>
                <h3 className="cf-project-card__title" title={tpl.name}>
                  {tpl.name}
                </h3>
                <p className="cf-project-card__summary">{tpl.summary}</p>
                <p className="cf-project-card__meta">
                  <span>{tpl.project.components.length} componentes</span>
                  <span>·</span>
                  <span>{(tpl.project.wires ?? []).length} cables</span>
                  <span>·</span>
                  <span>{tpl.project.nets.length} redes</span>
                </p>
              </div>
              <div className="cf-project-card__actions">
                <button
                  type="button"
                  className="nx-button nx-button-primary cf-btn--compact"
                  onClick={() => void handleLaunchTemplate(tpl.id)}
                >
                  Abrir y simular
                </button>
                <Link className="nx-button nx-button-ghost cf-btn--compact" to={`/compartido/${tpl.id}`}>
                  Ver ficha
                </Link>
              </div>
            </li>
          ))}
        </ul>
      </section>
    </div>
  )
}
