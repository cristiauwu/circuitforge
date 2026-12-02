import { Link, NavLink, useNavigate } from 'react-router-dom'
import { logoutSession, useAuthStore } from '@/core/authClient'

export function NexoHeader() {
  const navigate = useNavigate()
  const authenticated = useAuthStore((s) => s.authenticated)

  const handleLogout = async () => {
    await logoutSession()
    navigate('/login', { replace: true })
  }

  return (
    <header className="nx-header">
      <div className="nx-header-inner">
        <Link
          className="nx-brand"
          to={authenticated ? '/dashboard' : '/'}
          aria-label="CircuitForge, ir al dashboard"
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
          <NavLink className="nx-nav-link" to="/dashboard">
            Dashboard
          </NavLink>
          <NavLink className="nx-nav-link" to="/biblioteca">
            Biblioteca
          </NavLink>
          <NavLink className="nx-nav-link" to="/proyectos">
            Proyectos
          </NavLink>
        </nav>
        <div style={{ display: 'inline-flex', alignItems: 'center', gap: '8px' }}>
          <Link className="nx-button nx-button-primary nx-header-action" to="/laboratorio">
            Abrir laboratorio
          </Link>
          {authenticated && (
            <button type="button" className="nx-button nx-button-ghost" onClick={handleLogout}>
              Cerrar sesión
            </button>
          )}
        </div>
      </div>
    </header>
  )
}
