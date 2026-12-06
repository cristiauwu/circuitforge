import { Cpu, FolderKanban, LogOut, User } from 'lucide-react'
import { AnimatePresence, motion } from 'motion/react'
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
        e.preventDefault()
        e.stopPropagation()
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
      <AnimatePresence>
        {settingsOpen && (
          <motion.div
            className="cf-settings-menu"
            role="menu"
            aria-label="Menú de configuración"
            style={{ transformOrigin: 'top right' }}
            initial={{ opacity: 0, scale: 0.94, y: -4 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.95, y: -4 }}
            transition={{ type: 'spring', stiffness: 460, damping: 30, mass: 0.6 }}
          >
            <button
              type="button"
              role="menuitem"
              className="cf-settings-item flex items-center gap-2.5"
              onClick={() => {
                onCloseMenu()
                onOpenAccount()
              }}
            >
              <User className="h-3.5 w-3.5 shrink-0 opacity-75" aria-hidden="true" />
              <span>Cuenta</span>
            </button>
            <button
              type="button"
              role="menuitem"
              className="cf-settings-item flex items-center gap-2.5"
              onClick={() => {
                onCloseMenu()
                navigate('/proyectos')
              }}
            >
              <FolderKanban className="h-3.5 w-3.5 shrink-0 opacity-75" aria-hidden="true" />
              <span>Proyectos</span>
            </button>
            <button
              type="button"
              role="menuitem"
              className="cf-settings-item flex items-center gap-2.5"
              onClick={() => {
                onCloseMenu()
                navigate('/biblioteca')
              }}
            >
              <Cpu className="h-3.5 w-3.5 shrink-0 opacity-75" aria-hidden="true" />
              <span>Biblioteca</span>
            </button>
            <hr className="cf-settings-divider" />
            <button
              type="button"
              role="menuitem"
              className="cf-settings-item is-danger flex items-center gap-2.5"
              onClick={() => void handleLogout()}
            >
              <LogOut className="h-3.5 w-3.5 shrink-0 opacity-85" aria-hidden="true" />
              <span>Cerrar Sesión</span>
            </button>
          </motion.div>
        )}
      </AnimatePresence>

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
