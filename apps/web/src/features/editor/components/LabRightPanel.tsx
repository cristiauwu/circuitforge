import type { Component } from '@circuitforge/netlist'
import type React from 'react'
import { useEffect, useMemo, useRef, useState } from 'react'
import {
  LAB_LESSONS,
  type LabLesson,
  type LessonCategory,
  useProgressStore,
} from '@/features/simulation/useProgressStore'
import { useSimulationStore } from '@/features/simulation/useSimulationStore'
import { CATALOG_INDEX } from '@/lib/fixtures/components'
import './LabRightPanel.css'

export type LabTab = 'resumen' | 'pines' | 'editor' | 'especificaciones'

export interface SerialEntry {
  id: number
  ts: string
  level: 'info' | 'warn' | 'error'
  text: string
}

export interface LabRightPanelProps {
  projectName: string
  onRenameProject: (name: string) => void
  selectedComponent: Component | null
  code: string
  onCodeChange: (code: string) => void
  isCodeRunning: boolean
  onRunCode: () => void
  onStopCode: () => void
  serialEntries: readonly SerialEntry[]
  onClearSerial: () => void
  onSelectLesson: (lesson: LabLesson) => void
  onExportNetlist: () => void
  onExportCpp: () => void
  onSaveProject: () => void
}

const TABS: readonly { id: LabTab; label: string }[] = [
  { id: 'resumen', label: 'Resumen' },
  { id: 'pines', label: 'Pines' },
  { id: 'editor', label: 'Editor' },
  { id: 'especificaciones', label: 'Especificaciones' },
]

function formatClock(date: Date): string {
  return date.toTimeString().slice(0, 8)
}

export function LabRightPanel({
  projectName,
  onRenameProject,
  selectedComponent,
  code,
  onCodeChange,
  isCodeRunning,
  onRunCode,
  onStopCode,
  serialEntries,
  onClearSerial,
  onSelectLesson,
  onExportNetlist,
  onExportCpp,
  onSaveProject,
}: LabRightPanelProps) {
  const [activeTab, setActiveTab] = useState<LabTab>('resumen')
  const [editingTitle, setEditingTitle] = useState(false)
  const [draftTitle, setDraftTitle] = useState(projectName)
  const [clock, setClock] = useState(() => formatClock(new Date()))
  const [lessonCat, setLessonCat] = useState<'Todos' | LessonCategory>('Todos')
  const [tourLine, setTourLine] = useState<number | null>(null)
  const serialRef = useRef<HTMLDivElement | null>(null)

  const isSimRunning = useSimulationStore((s) => s.isRunning)
  const simError = useSimulationStore((s) => s.error)
  const activeLessonId = useProgressStore((s) => s.activeLessonId)
  const inProgressIds = useProgressStore((s) => s.inProgressIds)
  const completedIds = useProgressStore((s) => s.completedIds)

  useEffect(() => {
    setDraftTitle(projectName)
  }, [projectName])

  useEffect(() => {
    const id = window.setInterval(() => setClock(formatClock(new Date())), 1000)
    return () => window.clearInterval(id)
  }, [])

  useEffect(() => {
    if (serialRef.current) {
      serialRef.current.scrollTop = serialRef.current.scrollHeight
    }
  }, [serialEntries])

  const partDef = selectedComponent ? CATALOG_INDEX.get(selectedComponent.typeId) : undefined
  const lineCount = useMemo(() => Math.max(1, code.split('\n').length), [code])
  const filteredLessons = useMemo(
    () =>
      lessonCat === 'Todos'
        ? LAB_LESSONS
        : LAB_LESSONS.filter((l) => l.category === lessonCat),
    [lessonCat],
  )

  const badgeState =
    simError
      ? { cls: 'is-error', label: 'Error', serial: 'Error' }
      : isCodeRunning || isSimRunning
        ? { cls: 'is-running', label: 'Ejecutando', serial: 'Running' }
        : { cls: '', label: 'Detenido', serial: 'Stopped' }

  const handleTabKeyDown = (e: React.KeyboardEvent<HTMLDivElement>) => {
    const idx = TABS.findIndex((t) => t.id === activeTab)
    if (e.key === 'ArrowRight') {
      e.preventDefault()
      setActiveTab(TABS[(idx + 1) % TABS.length]?.id ?? 'resumen')
    } else if (e.key === 'ArrowLeft') {
      e.preventDefault()
      setActiveTab(TABS[(idx - 1 + TABS.length) % TABS.length]?.id ?? 'resumen')
    }
  }

  const commitRename = () => {
    setEditingTitle(false)
    const clean = draftTitle.trim()
    if (clean && clean !== projectName) {
      onRenameProject(clean)
    } else {
      setDraftTitle(projectName)
    }
  }

  return (
    <aside className="cf-lab-panel" aria-label="Panel de control del laboratorio">
      {/* B1. Cabecera del panel */}
      <header className="cf-lab-panel-header">
        {editingTitle ? (
          <input
            type="text"
            className="cf-lab-title-input"
            aria-label="Nombre del proyecto"
            value={draftTitle}
            onChange={(e) => setDraftTitle(e.target.value)}
            onBlur={commitRename}
            onKeyDown={(e) => {
              if (e.key === 'Enter') commitRename()
              if (e.key === 'Escape') {
                setDraftTitle(projectName)
                setEditingTitle(false)
              }
            }}
          />
        ) : (
          <button
            type="button"
            className="cf-lab-title-btn"
            title="Haz clic para renombrar el proyecto"
            onClick={() => setEditingTitle(true)}
          >
            {projectName}
          </button>
        )}

        <div className="cf-lab-header-meta">
          <time className="cf-lab-clock" title="Reloj en vivo">
            {clock}
          </time>
          <span
            className={`cf-lab-status-badge ${badgeState.cls}`}
            role="status"
            aria-live="assertive"
          >
            {badgeState.label}
          </span>
        </div>
      </header>

      {/* B2. Cuatro pestañas principales */}
      <div
        className="cf-lab-tabs"
        role="tablist"
        aria-label="Secciones de información"
        onKeyDown={handleTabKeyDown}
      >
        {TABS.map((tab) => (
          <button
            key={tab.id}
            type="button"
            role="tab"
            id={`lab-tab-${tab.id}`}
            aria-selected={activeTab === tab.id}
            aria-controls={`lab-panel-${tab.id}`}
            className={`cf-lab-tab${activeTab === tab.id ? ' is-active' : ''}`}
            onClick={() => setActiveTab(tab.id)}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {/* B3. Contenido pestaña activa */}
      <div
        key={activeTab}
        id={`lab-panel-${activeTab}`}
        role="tabpanel"
        aria-labelledby={`lab-tab-${activeTab}`}
        className="cf-lab-tab-body"
      >
        {activeTab === 'resumen' && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '8px', fontSize: '12px' }}>
            {partDef && selectedComponent ? (
              <>
                <strong style={{ fontSize: '14px', color: '#111827' }}>{partDef.name}</strong>
                <p style={{ margin: 0, color: '#475569', lineHeight: 1.5 }}>{partDef.description}</p>
                <ul style={{ margin: 0, paddingLeft: '16px', color: '#334155', lineHeight: 1.55 }}>
                  <li>Categoría: {partDef.category}</li>
                  <li>Pines disponibles: {selectedComponent.pins.length}</li>
                  <li>Identificador: {selectedComponent.id}</li>
                </ul>
              </>
            ) : (
              <p style={{ margin: 0, color: '#475569', lineHeight: 1.55 }}>
                Selecciona un componente en el visor 3D o agrega uno desde la biblioteca para ver sus
                detalles.
              </p>
            )}
            <p style={{ margin: 0, fontSize: '11px', color: '#64748b', lineHeight: 1.45 }}>
              <abbr title="Revisión automática de errores eléctricos">ERC</abbr> ·{' '}
              <abbr title="Formato estándar para simular circuitos">SPICE</abbr> ·{' '}
              <abbr title="Lista de conexiones del circuito en texto">Netlist</abbr> ·{' '}
              <abbr title="Pines de entrada/salida de la placa">GPIO</abbr>
            </p>
          </div>
        )}

        {activeTab === 'pines' && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '6px', fontSize: '12px' }}>
            {partDef && selectedComponent ? (
              <ul style={{ margin: 0, paddingLeft: '16px', color: '#334155', lineHeight: 1.6 }}>
                {selectedComponent.pins.map((pin) => (
                  <li key={pin.pinId}>
                    <strong>{pin.pinId}</strong> — {pin.netId ? `Conectado a ${pin.netId}` : 'Pin libre'}
                  </li>
                ))}
              </ul>
            ) : (
              <p style={{ margin: 0, color: '#475569', lineHeight: 1.55 }}>
                Protoboard de 830 puntos: filas internas A–E y F–J conectadas verticalmente, y rieles
                laterales (+ rojo / - azul) para alimentación. Haz clic en un componente para ver sus
                pines.
              </p>
            )}
          </div>
        )}

        {activeTab === 'editor' && (
          <div className="cf-lab-code-wrap">
            <div className="cf-lab-code-box">
              <div className="cf-lab-line-nums" aria-hidden="true">
                {Array.from({ length: lineCount }, (_, idx) => (
                  <div
                    // biome-ignore lint/suspicious/noArrayIndexKey: número de línea secuencial estable
                    key={`ln-${idx + 1}`}
                    style={{
                      color: tourLine === idx + 1 ? '#60a5fa' : undefined,
                      fontWeight: tourLine === idx + 1 ? 700 : undefined,
                    }}
                  >
                    {idx + 1}
                  </div>
                ))}
              </div>
              <textarea
                aria-label="Editor de código C++ Arduino"
                className="cf-lab-code-textarea"
                spellCheck={false}
                value={code}
                onChange={(e) => onCodeChange(e.target.value)}
              />
            </div>
            <div className="cf-lab-editor-actions">
              <button
                type="button"
                className="cf-lab-run-btn"
                onClick={onRunCode}
                title="Ejecutar simulación (Ctrl+Enter)"
              >
                ▶ Ejecutar
              </button>
              {isCodeRunning && (
                <button type="button" className="cf-lab-stop-btn" onClick={onStopCode}>
                  ■ Detener
                </button>
              )}
              <button
                type="button"
                className="cf-lab-chip"
                title="Tour guiado línea por línea"
                onClick={() =>
                  setTourLine((prev) => (prev === null || prev >= lineCount ? 1 : prev + 1))
                }
              >
                📖 {tourLine ? `Línea ${tourLine}` : 'Tour'}
              </button>
            </div>
          </div>
        )}

        {activeTab === 'especificaciones' && (
          <div style={{ fontSize: '12px', color: '#334155' }}>
            {partDef && selectedComponent ? (
              <table style={{ width: '100%', borderCollapse: 'collapse' }}>
                <tbody>
                  <tr>
                    <td style={{ padding: '4px 0', color: '#64748b' }}>Identificador</td>
                    <td style={{ padding: '4px 0', fontWeight: 600 }}>{partDef.typeId}</td>
                  </tr>
                  <tr>
                    <td style={{ padding: '4px 0', color: '#64748b' }}>Categoría</td>
                    <td style={{ padding: '4px 0', fontWeight: 600 }}>{partDef.category}</td>
                  </tr>
                  <tr>
                    <td style={{ padding: '4px 0', color: '#64748b' }}>Pines</td>
                    <td style={{ padding: '4px 0', fontWeight: 600 }}>
                      {selectedComponent.pins.length}
                    </td>
                  </tr>
                </tbody>
              </table>
            ) : (
              <p style={{ margin: 0, color: '#475569', lineHeight: 1.55 }}>
                Base estándar: 5 V / 3.3 V DC · paso 2.54 mm · simulación eléctrica en tiempo real con
                motor SPICE y verificación ERC.
              </p>
            )}
          </div>
        )}
      </div>

      {/* B4. Monitor serial integrado (siempre visible) */}
      <section className="cf-lab-serial" aria-label="Monitor serial integrado">
        <header className="cf-lab-serial-head">
          <span>
            Serial Monitor · <strong>{badgeState.serial}</strong>
          </span>
          <button type="button" className="cf-lab-serial-clear" onClick={onClearSerial}>
            Limpiar
          </button>
        </header>
        <div ref={serialRef} className="cf-lab-serial-log" role="log" aria-live="polite">
          {serialEntries.length === 0 ? (
            <span style={{ color: '#94a3b8' }}>
              Esperando ejecución... Presiona Ejecutar en el editor para ver la salida.
            </span>
          ) : (
            serialEntries.map((entry) => (
              <div
                key={entry.id}
                style={{
                  color:
                    entry.level === 'error'
                      ? '#fca5a5'
                      : entry.level === 'warn'
                        ? '#fcd34d'
                        : '#e2e8f0',
                }}
              >
                <span style={{ color: '#64748b' }}>[{entry.ts}]</span> {entry.text}
              </div>
            ))
          )}
        </div>
      </section>

      {/* B5. Lista de lecciones debajo del serial */}
      <section className="cf-lab-lessons" aria-label="Lecciones guiadas">
        <header className="cf-lab-lessons-head">
          <span>
            Lecciones ({completedIds.length}/{LAB_LESSONS.length})
          </span>
          <select
            aria-label="Filtrar lecciones por categoría"
            value={lessonCat}
            onChange={(e) => setLessonCat(e.target.value as 'Todos' | LessonCategory)}
            style={{
              fontSize: '11px',
              borderRadius: '6px',
              border: '1px solid #cbd5e1',
              padding: '2px 6px',
            }}
          >
            <option value="Todos">Todos</option>
            <option value="Básico">Básico</option>
            <option value="Sensores">Sensores</option>
            <option value="Motores">Motores</option>
            <option value="IoT">IoT</option>
          </select>
        </header>
        <ul className="cf-lab-lessons-list">
          {filteredLessons.map((lesson) => {
            const isCompleted = completedIds.includes(lesson.id)
            const isInProgress = inProgressIds.includes(lesson.id)
            const isActive = activeLessonId === lesson.id
            const statusSymbol = isCompleted ? '✓' : isInProgress ? '◐' : '○'
            const statusColor = isCompleted ? '#10b981' : isInProgress ? '#2563eb' : '#9ca3af'
            return (
              <li key={lesson.id}>
                <button
                  type="button"
                  className="cf-lab-lesson-btn"
                  aria-current={isActive ? 'true' : undefined}
                  onClick={() => {
                    onSelectLesson(lesson)
                    setActiveTab('editor')
                  }}
                >
                  <span>
                    {lesson.number}. {lesson.title}
                  </span>
                  <span style={{ display: 'inline-flex', alignItems: 'center', gap: '6px' }}>
                    {lesson.number === 1 && !isCompleted && !isInProgress && (
                      <span
                        style={{
                          fontSize: '10px',
                          background: '#eff6ff',
                          color: '#1d4ed8',
                          padding: '1px 5px',
                          borderRadius: '4px',
                        }}
                      >
                        Empieza aquí
                      </span>
                    )}
                    <span style={{ color: statusColor, fontWeight: 700 }}>{statusSymbol}</span>
                  </span>
                </button>
              </li>
            )
          })}
        </ul>
      </section>

      {/* B6. Acciones rápidas pie del panel */}
      <footer className="cf-lab-footer-actions">
        <button type="button" onClick={onExportNetlist} title="Exportar Netlist SPICE">
          Exportar Netlist
        </button>
        <button type="button" onClick={onExportCpp} title="Descargar código C++ (.ino)">
          Exportar C++
        </button>
        <button type="button" onClick={onSaveProject} title="Guardar proyecto (Ctrl+S)">
          Guardar Proyecto
        </button>
      </footer>
    </aside>
  )
}
