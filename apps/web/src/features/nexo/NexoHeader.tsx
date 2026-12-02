import { Link, NavLink } from 'react-router-dom'
import { useAuthStore } from '@/core/authClient'

export function NexoHeader() {
  const authenticated = useAuthStore((s) => s.authenticated)

  return (
    <header className="nx-header">
      <div className="nx-header-inner">
        <Link
          className="nx-brand"
          to={authenticated ? '/laboratorio' : '/'}
          aria-label="CircuitForge, ir al laboratorio"
        >
          CircuitForge
          <svg
            className="nx-brand-mark"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.5"
            aria-hidden="true"
          >
            <path d="M4 20 20 4M4 4h16v16" />
          </svg>
        </Link>
        <nav className="nx-nav" aria-label="Navegación principal">
          <NavLink className="nx-nav-link" to="/biblioteca">
            Biblioteca
          </NavLink>
          <NavLink className="nx-nav-link" to="/proyectos">
            Proyectos
          </NavLink>
          <Link className="nx-button nx-button-primary nx-header-action" to="/laboratorio">
            Regresar al laboratorio
          </Link>
        </nav>
      </div>
    </header>
  )
}
