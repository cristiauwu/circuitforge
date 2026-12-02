import { useEffect } from 'react'
import { useNavigate } from 'react-router-dom'
import { logoutSession, useAuthStore } from '@/core/authClient'
import './EditorSettingsMenu.css'

export interface EditorSettingsMenuProps {
  settingsOpen: boolean
  accountOpen: boolean
  onCloseMenu: () => void
  onOpenAccount: () => void
  onCloseAccount: () => void
}

export function EditorSettingsMenu({
  settingsOpen,
  accountOpen,
  onCloseMenu,
  onOpenAccount,
  onCloseAccount,
}: EditorSettingsMenuProps) {
  const navigate = useNavigate()
  const user = useAuthStore((s) => s.user)

  useEffect(() => {
    if (!settingsOpen && !accountOpen) return
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onCloseMenu()
        onCloseAccount()
      }
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [settingsOpen, accountOpen, onCloseMenu, onCloseAccount])

  const handleLogout = async () => {
    onCloseMenu()
    await logoutSession()
    navigate('/login', { replace: true })
  }

  return (
    <>
      {settingsOpen && (
        <div className="cf-settings-menu" role="menu" aria-label="Menú de configuración">
          <button
            type="button"
            role="menuitem"
            className="cf-settings-item"
            onClick={() => {
              onCloseMenu()
              onOpenAccount()
            }}
          >
            Cuenta
          </button>
          <button
            type="button"
            role="menuitem"
            className="cf-settings-item"
            onClick={() => {
              onCloseMenu()
              navigate('/proyectos')
            }}
          >
            Proyectos
          </button>
          <button
            type="button"
            role="menuitem"
            className="cf-settings-item"
            onClick={() => {
              onCloseMenu()
              navigate('/biblioteca')
            }}
          >
            Biblioteca
          </button>
          <hr className="cf-settings-divider" />
          <button
            type="button"
            role="menuitem"
            className="cf-settings-item is-danger"
            onClick={() => void handleLogout()}
          >
            Cerrar Sesión
          </button>
        </div>
      )}

      {accountOpen && (
        <div className="cf-account-backdrop">
          <button
            type="button"
            className="cf-account-backdrop-btn"
            aria-label="Cerrar ventana de cuenta"
            onClick={onCloseAccount}
          />
          <div
            className="cf-account-modal"
            role="dialog"
            aria-modal="true"
            aria-labelledby="cf-account-title"
          >
            <div className="cf-account-head">
              <h2 id="cf-account-title">Cuenta</h2>
              <button
                type="button"
                className="nx-button nx-button-ghost cf-icon-btn"
                aria-label="Cerrar ventana de cuenta"
                onClick={onCloseAccount}
              >
                ✕
              </button>
            </div>
            <div className="cf-account-body">
              <div className="cf-account-avatar" aria-hidden="true">
                {(user?.name ?? user?.email ?? 'U').slice(0, 1).toUpperCase()}
              </div>
              <div className="cf-account-meta">
                <strong>{user?.name ?? 'Usuario CircuitForge'}</strong>
                <span>{user?.email ?? 'Sesión activa'}</span>
              </div>
            </div>
            <div className="cf-account-actions">
              <button
                type="button"
                className="nx-button nx-button-secondary"
                onClick={() => {
                  onCloseAccount()
                  navigate('/dashboard')
                }}
              >
                Ir al Dashboard
              </button>
              <button type="button" className="nx-button nx-button-primary" onClick={onCloseAccount}>
                Cerrar
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  )
}
