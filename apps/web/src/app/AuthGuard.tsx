import { type ReactNode, useEffect, useState } from 'react'
import { Navigate, useLocation } from 'react-router-dom'
import { fetchAuthSession, useAuthStore } from '@/core/authClient'

export interface AuthGuardProps {
  children: ReactNode
}

/**
 * Protege rutas privadas verificando la sesión contra /api/auth/session.
 * Nunca confía únicamente en el estado del cliente para permitir acceso.
 */
export function AuthGuard({ children }: AuthGuardProps) {
  const location = useLocation()
  const sessionWarning = useAuthStore((s) => s.sessionWarning)
  const [status, setStatus] = useState<'checking' | 'allowed' | 'denied'>('checking')

  useEffect(() => {
    let cancelled = false
    setStatus('checking')
    void fetchAuthSession().then((ok) => {
      if (cancelled) return
      setStatus(ok ? 'allowed' : 'denied')
    })
    return () => {
      cancelled = true
    }
  }, [location.pathname, location.search])

  if (status === 'checking') {
    return (
      <div className="nx-route-loading" role="status" aria-busy="true">
        Verificando tu sesión…
      </div>
    )
  }

  if (status === 'denied') {
    const next = encodeURIComponent(`${location.pathname}${location.search}`)
    return <Navigate to={`/login?next=${next}`} replace />
  }

  return (
    <>
      {sessionWarning && (
        <div
          role="status"
          aria-live="polite"
          style={{
            background: 'var(--cf-accent-wash, #e3f4f3)',
            color: 'var(--cf-accent, #075c66)',
            borderBottom: '1px solid var(--cf-accent-wash-border, rgba(7, 92, 102, 0.22))',
            padding: '8px 16px',
            fontSize: '13px',
            textAlign: 'center',
          }}
        >
          Tu sesión termina en menos de 5 minutos. Guarda tu proyecto antes de salir.
        </div>
      )}
      {children}
    </>
  )
}
