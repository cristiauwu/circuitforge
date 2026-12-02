import type { Component } from '@circuitforge/netlist'
import { useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { logoutSession, useAuthStore } from '@/core/authClient'
import { CATALOG, CATALOG_INDEX } from '@/lib/fixtures/components'

export interface LabHotspotsOverlayProps {
  components: readonly Component[]
  selectedComponentId: string | null
  errorComponentIds: ReadonlySet<string>
  warningComponentIds: ReadonlySet<string>
  isRunning: boolean
  activeLessonTitle: string
  hotspotsVisible: boolean
  onToggleHotspots: () => void
  onResetView: () => void
  onTopView: () => void
  onSelectComponent: (id: string) => void
  catalogOpen: boolean
  onOpenCatalog: () => void
  onCloseCatalog: () => void
  onPickCatalogPart: (typeId: string) => void
}

const HOTSPOT_HINTS: Record<string, string> = {
  resistor: 'Limita la corriente para proteger el LED.',
  led: 'Emite luz cuando pasa corriente en la dirección correcta.',
  arduino_uno: 'Cerebro del circuito que ejecuta tu código.',
  esp32: 'Microcontrolador con Wi-Fi y pines GPIO de 3.3 V.',
  breadboard: 'Protoboard de 830 puntos para montar sin soldar.',
  ldr: 'Sensor de luz cuya resistencia varía con la claridad.',
  relay_spdt: 'Interruptor controlado eléctricamente (SPDT).',
}

const CATEGORIES: readonly { id: string; label: string }[] = [
  { id: 'all', label: 'Todos' },
  { id: 'passive', label: 'Pasivos' },
  { id: 'semiconductor', label: 'Semiconductores' },
  { id: 'power', label: 'Fuentes' },
  { id: 'sensor', label: 'Sensores' },
  { id: 'actuator', label: 'Actuadores' },
]

export function LabHotspotsOverlay({
  components,
  selectedComponentId,
  errorComponentIds,
  warningComponentIds,
  isRunning,
  activeLessonTitle,
  hotspotsVisible,
  onToggleHotspots,
  onResetView,
  onTopView,
  onSelectComponent,
  catalogOpen,
  onOpenCatalog,
  onCloseCatalog,
  onPickCatalogPart,
}: LabHotspotsOverlayProps) {
  const user = useAuthStore((s) => s.user)
  const [menuOpen, setMenuOpen] = useState(false)
  const [search, setSearch] = useState('')
  const [cat, setCat] = useState<string>('all')

  const filteredCatalog = useMemo(() => {
    const q = search.trim().toLowerCase()
    return CATALOG.filter((item) => {
      if (cat !== 'all' && item.category !== cat) return false
      if (!q) return true
      return item.name.toLowerCase().includes(q) || item.typeId.toLowerCase().includes(q)
    }).slice(0, 40)
  }, [cat, search])

  const initial = (user?.name?.[0] || user?.email?.[0] || 'C').toUpperCase()

  return (
    <>
      {/* D. Navegación mínima en laboratorio */}
      <div className="cf-lab-topbar">
        <div className="cf-lab-topbar-group">
          <Link to="/dashboard" className="cf-lab-logo-pill" aria-label="CircuitForge, volver al dashboard">
            <span>⚡ CircuitForge</span>
          </Link>
          <span className="cf-lab-breadcrumb">Lecciones · {activeLessonTitle}</span>
        </div>

        <div className="cf-lab-avatar-wrap">
          <button
            type="button"
            className="cf-lab-avatar-btn"
            aria-label="Menú de usuario"
            aria-expanded={menuOpen}
            onClick={() => setMenuOpen((o) => !o)}
          >
            {initial}
          </button>
          {menuOpen && (
            <div className="cf-lab-avatar-menu" role="menu">
              <Link to="/proyectos" role="menuitem" onClick={() => setMenuOpen(false)}>
                Mis proyectos
              </Link>
              <Link to="/biblioteca" role="menuitem" onClick={() => setMenuOpen(false)}>
                Biblioteca
              </Link>
              <button
                type="button"
                role="menuitem"
                onClick={() => {
                  setMenuOpen(false)
                  void logoutSession()
                }}
              >
                Cerrar sesión
              </button>
            </div>
          )}
        </div>
      </div>

      {/* Controles flotantes esquina superior izquierda */}
      <div className="cf-lab-float-controls">
        <button
          type="button"
          className="cf-lab-icon-btn"
          title="Restablecer vista (R)"
          aria-label="Reset vista"
          onClick={onResetView}
        >
          ↺
        </button>
        <button
          type="button"
          className="cf-lab-icon-btn"
          title="Vista cenital"
          aria-label="Vista cenital"
          onClick={onTopView}
        >
          ⌖
        </button>
        <button
          type="button"
          className="cf-lab-icon-btn"
          title="Mostrar u ocultar hotspots (H)"
          aria-label="Toggle hotspots"
          aria-pressed={hotspotsVisible}
          onClick={onToggleHotspots}
        >
          ◉
        </button>
      </div>

      {/* Hotspots inteligentes sobre componentes colocados */}
      {hotspotsVisible && components.length > 0 && (
        <div className="cf-lab-hotspots">
          {components.slice(0, 6).map((comp) => {
            const def = CATALOG_INDEX.get(comp.typeId)
            const name = def?.name ?? comp.typeId
            const hint = HOTSPOT_HINTS[comp.typeId] ?? def?.description ?? 'Componente del circuito.'
            const hasErr = errorComponentIds.has(comp.id)
            const hasWarn = warningComponentIds.has(comp.id)
            const isLedActive = isRunning && comp.typeId === 'led'
            return (
              <button
                key={comp.id}
                type="button"
                title={hint}
                aria-label={`${name}: ${hint}`}
                aria-pressed={selectedComponentId === comp.id}
                className={`cf-hotspot-pill${hasErr ? ' is-error' : hasWarn ? ' is-warn' : isLedActive ? ' is-active' : ''}`}
                onClick={() => onSelectComponent(comp.id)}
              >
                <span className="cf-hotspot-dot" aria-hidden="true" />
                <span>{name}</span>
              </button>
            )
          })}
        </div>
      )}

      {/* Empty state cuando la protoboard está vacía */}
      {components.length === 0 && (
        <div className="cf-lab-empty-overlay">
          <div className="cf-lab-empty-card">
            <strong>Tu mesa de trabajo está lista</strong>
            <p style={{ margin: '6px 0 0' }}>
              Arrastra componentes aquí o usa <strong>+ Agregar componente</strong> para empezar tu
              primer circuito.
            </p>
          </div>
        </div>
      )}

      {/* Botón flotante Agregar componente */}
      <button
        type="button"
        className="cf-lab-add-btn"
        onClick={() => (catalogOpen ? onCloseCatalog() : onOpenCatalog())}
      >
        + Agregar componente
      </button>

      {/* Panel lateral colapsable de Biblioteca (280px) */}
      {catalogOpen && (
        <aside className="cf-lab-catalog-drawer" aria-label="Biblioteca de componentes">
          <div className="cf-lab-catalog-head">
            <h3>Biblioteca</h3>
            <button
              type="button"
              className="cf-lab-icon-btn"
              aria-label="Cerrar biblioteca"
              onClick={onCloseCatalog}
            >
              ×
            </button>
          </div>
          <input
            type="search"
            aria-label="Buscar componente"
            placeholder="Buscar resistencia, LED, ESP32..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            style={{
              padding: '7px 10px',
              borderRadius: '8px',
              border: '1px solid #cbd5e1',
              fontSize: '12px',
            }}
          />
          <div className="cf-lab-catalog-chips">
            {CATEGORIES.map((c) => (
              <button
                key={c.id}
                type="button"
                className={`cf-lab-chip${cat === c.id ? ' is-active' : ''}`}
                onClick={() => setCat(c.id)}
              >
                {c.label}
              </button>
            ))}
          </div>
          <div className="cf-lab-catalog-list">
            {filteredCatalog.map((item) => (
              <button
                key={item.typeId}
                type="button"
                className="cf-lab-catalog-item"
                onClick={() => {
                  onPickCatalogPart(item.typeId)
                  onCloseCatalog()
                }}
              >
                <strong>{item.name}</strong>
                <span style={{ color: '#64748b', fontSize: '11px' }}>{item.category}</span>
              </button>
            ))}
          </div>
        </aside>
      )}

      {/* Barra inferior de hint (solo texto) */}
      <div className="cf-lab-hint-bar">
        Arrastra para rotar · WASD mover · Q/E rotar · Z zoom · Scroll zoom · Clic en pin para conectar
      </div>
    </>
  )
}
