import { Link } from 'react-router-dom'
import { useAuthStore } from '@/core/authClient'
import { CircuitThumbnail } from '@/features/projects/CircuitThumbnail'
import { useProgressStore } from '@/features/simulation/useProgressStore'
import { useEditorStore } from '@/lib/editor/useEditorStore'

const QUICK_LINKS = [
  {
    to: '/laboratorio',
    badge: '3D + Simulación',
    title: 'Laboratorio 3D',
    description:
      'Construye circuitos sobre protoboard, conecta cables, escribe firmware y verifica ERC + MNA en tiempo real.',
    cta: 'Abrir laboratorio',
    primary: true,
  },
  {
    to: '/proyectos',
    badge: 'IndexedDB',
    title: 'Proyectos',
    description:
      'Gestiona tus espacios de trabajo guardados, importa archivos .circuitforge.json o inicia desde plantillas.',
    cta: 'Ver proyectos',
    primary: false,
  },
  {
    to: '/biblioteca',
    badge: 'Catálogo',
    title: 'Biblioteca de piezas',
    description:
      'Explora resistencias, LEDs, fuentes, sensores, microcontroladores y modelos 3D listos para colocar.',
    cta: 'Explorar biblioteca',
    primary: false,
  },
  {
    to: '/laboratorio#lecciones',
    badge: 'Aprendizaje',
    title: 'Lecciones guiadas',
    description:
      'Practica paso a paso con circuitos base, monitor serie y verificación automática de objetivos.',
    cta: 'Ir a lecciones',
    primary: false,
  },
] as const

export function DashboardPage() {
  const user = useAuthStore((s) => s.user)
  const activeProject = useEditorStore((s) => s.project)
  const completedLessons = useProgressStore((s) => s.completedIds)

  return (
    <div className="nx-page cf-dashboard-page">
      <header className="nx-page-heading">
        <div>
          <span className="nx-badge">Espacio de trabajo</span>
          <h1>Dashboard de CircuitForge</h1>
          <p className="nx-muted">
            {user?.name ? `Hola, ${user.name}. ` : ''}
            Accede al laboratorio 3D, tus proyectos guardados, la biblioteca de componentes y lecciones.
          </p>
        </div>
        <Link className="nx-button nx-button-primary" to="/laboratorio">
          Abrir laboratorio
        </Link>
      </header>

      <section className="nx-project-session" aria-labelledby="dash-active-title">
        <div style={{ display: 'flex', alignItems: 'center', gap: '18px', minWidth: 0, flex: '1 1 320px' }}>
          <CircuitThumbnail
            project={activeProject}
            label={`Proyecto activo: ${activeProject.name}`}
            className="cf-circuit-thumb--compact"
          />
          <div style={{ minWidth: 0 }}>
            <span className="nx-badge">Sesión activa</span>
            <h2 className="nx-section-title" id="dash-active-title" style={{ fontSize: '20px', marginTop: '6px' }}>
              {activeProject.name}
            </h2>
            <p className="cf-project-card__meta">
              <span>{activeProject.components.length} componentes</span>
              <span>·</span>
              <span>{activeProject.nets.length} redes</span>
              <span>·</span>
              <span>{completedLessons.length} lecciones completadas</span>
            </p>
          </div>
        </div>
        <div className="cf-project-card__actions-group">
          <Link className="nx-button nx-button-primary" to="/laboratorio">
            Abrir laboratorio
          </Link>
          <Link className="nx-button nx-button-secondary" to="/proyectos">
            Gestionar proyectos
          </Link>
        </div>
      </section>

      <section className="cf-hub-section" aria-labelledby="dash-quick-title">
        <h2 className="nx-section-title" id="dash-quick-title" style={{ fontSize: '22px' }}>
          Accesos rápidos
        </h2>
        <ul className="cf-dash-grid">
          {QUICK_LINKS.map((item) => (
            <li className="cf-dash-card" key={item.to}>
              <div className="cf-project-card__top">
                <span className="nx-badge">{item.badge}</span>
              </div>
              <h3 className="cf-project-card__title">{item.title}</h3>
              <p className="nx-muted" style={{ fontSize: '14px', lineHeight: 1.5, margin: 0, flex: 1 }}>
                {item.description}
              </p>
              <div>
                <Link
                  className={`nx-button ${item.primary ? 'nx-button-primary' : 'nx-button-secondary'} cf-btn--compact`}
                  to={item.to}
                >
                  {item.cta}
                </Link>
              </div>
            </li>
          ))}
        </ul>
      </section>
    </div>
  )
}
