import { createEmptyProject } from '@circuitforge/netlist'
import { motion } from 'motion/react'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { SpotlightCard } from '@/components/ui/SpotlightCard'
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
import {
  ProgressRing,
  ProjectCardMenu,
  SoftButton,
  SoftSurface,
} from '@/ui/soft/SoftPrimitives'
import './ProjectsPage.css'

type ProjectFilter = 'all' | 'saved' | 'templates'

export function ProjectsPage() {
  const navigate = useNavigate()
  const activeProject = useEditorStore((state) => state.project)
  const [savedProjects, setSavedProjects] = useState<ProjectSummary[]>([])
  const [statusMessage, setStatusMessage] = useState<string | null>(null)
  const [searchQuery, setSearchQuery] = useState('')
  const [filter, setFilter] = useState<ProjectFilter>('all')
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
      channel = new BroadcastChannel(PROJECT_UPDATES_CHANNEL)
      channel.onmessage = () => void refreshList()
    }

    return () => {
      window.removeEventListener('focus', onFocus)
      document.removeEventListener('visibilitychange', onVisibility)
      channel?.close()
    }
  }, [refreshList])

  const normalizedQuery = searchQuery.trim().toLowerCase()

  const filteredSaved = useMemo(() => {
    if (!normalizedQuery) return savedProjects
    return savedProjects.filter((item) => item.name.toLowerCase().includes(normalizedQuery))
  }, [normalizedQuery, savedProjects])

  const filteredTemplates = useMemo(() => {
    if (!normalizedQuery) return CIRCUIT_TEMPLATES
    return CIRCUIT_TEMPLATES.filter(
      (tpl) =>
        tpl.name.toLowerCase().includes(normalizedQuery) ||
        tpl.summary.toLowerCase().includes(normalizedQuery) ||
        tpl.badge.toLowerCase().includes(normalizedQuery),
    )
  }, [normalizedQuery])

  const activeConnectionRatio = useMemo(() => {
    const pins = activeProject.components.flatMap((c) => c.pins)
    if (pins.length === 0) return 100
    const connected = pins.filter((p) => Boolean(p.netId)).length
    return Math.round((connected / pins.length) * 100)
  }, [activeProject])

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
    navigate('/laboratorio')
  }

  async function handleOpenSaved(id: string) {
    const bundle = await loadProjectBundle(id)
    if (!bundle) return
    setActiveProjectId(id)
    useSimulationStore.getState().reset()
    useEditorStore.getState().loadProject(bundle.project)
    useNexoSession.getState().setCode(bundle.firmwareCode)
    useNexoSession.getState().setNotes(bundle.notes)
    navigate('/laboratorio')
  }

  async function handleDuplicateSaved(id: string) {
    const bundle = await loadProjectBundle(id)
    if (!bundle) return
    const copyId = `proj-${Date.now().toString(36)}`
    const copyProject = { ...bundle.project, id: copyId, name: `${bundle.project.name} (copia)` }
    await saveProjectBundle(createProjectBundle(copyProject, bundle.firmwareCode, bundle.notes))
    setStatusMessage(`Proyecto "${copyProject.name}" duplicado.`)
    await refreshList()
  }

  async function handleExportSaved(id: string) {
    const bundle = await loadProjectBundle(id)
    if (!bundle) return
    const blob = new Blob([JSON.stringify(bundle, null, 2)], { type: 'application/json' })
    const url = URL.createObjectURL(blob)
    const link = document.createElement('a')
    link.href = url
    link.download = `${bundle.project.name.toLowerCase().replace(/[^a-z0-9]+/gi, '-') || 'circuito'}.circuitforge.json`
    link.click()
    URL.revokeObjectURL(url)
    setStatusMessage(`Exportado ${link.download}`)
  }

  async function handleDeleteSaved(id: string, name: string) {
    await deleteProjectBundle(id)
    setStatusMessage(`Proyecto "${name}" eliminado.`)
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
    navigate('/laboratorio')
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
    navigate('/laboratorio')
  }

  return (
    <div className="nx-page cf-projects-hub cf-projects-desktop">
      <header className="nx-page-heading cf-hub-header">
        <div>
          <h1>Project Hub</h1>
          <p className="nx-muted">
            Espacios de trabajo multiproyecto guardados en IndexedDB y plantillas reales simulables.
          </p>
        </div>
        <div className="nx-page-actions" style={{ margin: 0 }}>
          <SoftButton variant="primary" onClick={handleCreateNew}>
            + Nuevo proyecto
          </SoftButton>
          <SoftButton variant="secondary" onClick={() => fileInputRef.current?.click()}>
            Importar .circuitforge.json
          </SoftButton>
          <input
            ref={fileInputRef}
            type="file"
            accept=".json,.circuitforge.json"
            hidden
            onChange={handleImportFile}
          />
        </div>
      </header>

      <SoftSurface className="cf-projects-toolbar">
        <input
          type="search"
          className="nx-input cf-projects-search"
          placeholder="Buscar proyecto o plantilla…"
          aria-label="Buscar proyecto o plantilla"
          value={searchQuery}
          onChange={(e) => setSearchQuery(e.target.value)}
        />
        <fieldset
          className="cf-projects-filters"
          aria-label="Filtrar proyectos"
          style={{ border: 0, margin: 0, padding: 0 }}
        >
          <SoftButton
            variant={filter === 'all' ? 'accent' : 'ghost'}
            onClick={() => setFilter('all')}
          >
            Todos
          </SoftButton>
          <SoftButton
            variant={filter === 'saved' ? 'accent' : 'ghost'}
            onClick={() => setFilter('saved')}
          >
            Guardados ({savedProjects.length})
          </SoftButton>
          <SoftButton
            variant={filter === 'templates' ? 'accent' : 'ghost'}
            onClick={() => setFilter('templates')}
          >
            Plantillas ({CIRCUIT_TEMPLATES.length})
          </SoftButton>
        </fieldset>
      </SoftSurface>

      {statusMessage && (
        <p className="nx-muted" role="status" style={{ marginBottom: '14px' }}>
          {statusMessage}
        </p>
      )}

      <SoftSurface className="cf-session-hero" aria-labelledby="session-title">
        <div className="cf-session-hero__left">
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
        <div className="cf-session-hero__right">
          <ProgressRing
            value={activeConnectionRatio}
            size={62}
            label={`Integridad de pines conectados: ${activeConnectionRatio}%`}
          />
          <Link className="cf-soft-btn cf-soft-btn--secondary" to="/biblioteca">
            Explorar biblioteca
          </Link>
        </div>
      </SoftSurface>

      {filter !== 'templates' && (
        <section className="cf-hub-section" aria-labelledby="saved-projects-title">
          <h2 className="nx-section-title" id="saved-projects-title" style={{ fontSize: '24px' }}>
            Mis proyectos guardados ({filteredSaved.length})
          </h2>
          {filteredSaved.length === 0 ? (
            <p className="nx-muted" style={{ marginTop: '8px' }}>
              {normalizedQuery
                ? 'No hay proyectos guardados que coincidan con la búsqueda.'
                : 'Aún no hay proyectos guardados en IndexedDB. Crea uno nuevo o abre una plantilla inferior.'}
            </p>
          ) : (
            <ul className="cf-bento-grid">
              {filteredSaved.map((item) => {
                const isEmpty = item.componentCount === 0
                return (
                  <li key={item.id}>
                    <SpotlightCard className="h-full rounded-[20px]">
                      <SoftSurface className="cf-bento-card" style={{ height: '100%' }}>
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
                        <div className="cf-bento-card__foot">
                          <SoftButton variant="primary" onClick={() => void handleOpenSaved(item.id)}>
                            Abrir
                          </SoftButton>
                          <ProjectCardMenu
                            label={`Más acciones para ${item.name}`}
                            items={[
                              { label: 'Duplicar', onClick: () => void handleDuplicateSaved(item.id) },
                              { label: 'Exportar JSON', onClick: () => void handleExportSaved(item.id) },
                              {
                                label: 'Eliminar',
                                danger: true,
                                onClick: () => void handleDeleteSaved(item.id, item.name),
                              },
                            ]}
                          />
                        </div>
                      </SoftSurface>
                    </SpotlightCard>
                  </li>
                )
              })}
            </ul>
          )}
        </section>
      )}

      {filter !== 'saved' && (
        <section className="cf-hub-section" aria-labelledby="examples-title">
          <h2 className="nx-section-title" id="examples-title" style={{ fontSize: '24px' }}>
            Plantillas reales simulables (ERC + MNA)
          </h2>
          <p className="nx-muted" style={{ marginTop: '4px' }}>
            Circuitos completos validados con reglas ERC y listos para simular en 1 clic.
          </p>
          <motion.ul
            className="cf-bento-grid"
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.3, ease: [0.23, 1, 0.32, 1] }}
          >
            {filteredTemplates.map((tpl) => (
              <li key={tpl.id}>
                <SpotlightCard className="h-full rounded-[20px]">
                  <SoftSurface className="cf-bento-card" style={{ height: '100%' }}>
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
                    <div className="cf-bento-card__foot">
                      <SoftButton variant="primary" onClick={() => void handleLaunchTemplate(tpl.id)}>
                        Usar plantilla
                      </SoftButton>
                      <Link className="cf-soft-btn cf-soft-btn--ghost" to={`/compartido/${tpl.id}`}>
                        Ver ficha
                      </Link>
                    </div>
                  </SoftSurface>
                </SpotlightCard>
              </li>
            ))}
          </motion.ul>
        </section>
      )}
    </div>
  )
}
