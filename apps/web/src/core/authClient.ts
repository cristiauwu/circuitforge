import { create } from 'zustand'

export interface AuthUser {
  email: string
  name: string
}

interface AuthState {
  checked: boolean
  authenticated: boolean
  user: AuthUser | null
  exp: number | null
  sessionWarning: boolean
  setSession: (user: AuthUser | null, exp?: number | null) => void
  clearSession: () => void
}

const FIVE_MINUTES_MS = 5 * 60 * 1000

export const useAuthStore = create<AuthState>((set) => ({
  checked: false,
  authenticated: false,
  user: null,
  exp: null,
  sessionWarning: false,
  setSession: (user, exp = null) =>
    set({
      checked: true,
      authenticated: Boolean(user),
      user,
      exp,
      sessionWarning: Boolean(user && exp && exp - Date.now() <= FIVE_MINUTES_MS),
    }),
  clearSession: () =>
    set({
      checked: true,
      authenticated: false,
      user: null,
      exp: null,
      sessionWarning: false,
    }),
}))

export async function fetchAuthSession(): Promise<boolean> {
  try {
    const res = await fetch('/api/auth/session', {
      method: 'GET',
      credentials: 'include',
      cache: 'no-store',
    })
    if (!res.ok) {
      useAuthStore.getState().clearSession()
      return false
    }
    const data = (await res.json()) as {
      authenticated?: boolean
      user?: AuthUser
      exp?: number
    }
    if (data.authenticated && data.user) {
      useAuthStore.getState().setSession(data.user, data.exp ?? null)
      return true
    }
    useAuthStore.getState().clearSession()
    return false
  } catch {
    useAuthStore.getState().clearSession()
    return false
  }
}

export async function submitAuthRequest(
  endpoint: '/api/auth/login' | '/api/auth/register',
  payload: Record<string, string>,
): Promise<{ ok: true; user: AuthUser } | { ok: false; status: number; message: string }> {
  try {
    const res = await fetch(endpoint, {
      method: 'POST',
      credentials: 'include',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    })
    const data = (await res.json().catch(() => ({}))) as {
      user?: AuthUser
      exp?: number
      error?: string
    }
    if (!res.ok || !data.user) {
      return {
        ok: false,
        status: res.status,
        message: data.error || 'No se pudo completar el acceso. Intenta de nuevo.',
      }
    }
    useAuthStore.getState().setSession(data.user, data.exp ?? null)
    return { ok: true, user: data.user }
  } catch {
    return {
      ok: false,
      status: 0,
      message: 'Sin conexión con el servidor de acceso. Verifica que esté activo e intenta de nuevo.',
    }
  }
}

export async function submitRecoverRequest(
  email: string,
): Promise<{ ok: boolean; message: string }> {
  try {
    const res = await fetch('/api/auth/recover', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email }),
    })
    const data = (await res.json().catch(() => ({}))) as { message?: string; error?: string }
    if (!res.ok) {
      return { ok: false, message: data.error || 'Escribe un correo válido.' }
    }
    return {
      ok: true,
      message:
        data.message ||
        'Si existe una cuenta con ese correo, recibirás un enlace para restablecer tu contraseña.',
    }
  } catch {
    return {
      ok: false,
      message: 'No pudimos conectar con el servidor. Intenta de nuevo en unos minutos.',
    }
  }
}

export async function logoutSession(): Promise<void> {
  try {
    await fetch('/api/auth/logout', { method: 'POST', credentials: 'include' })
  } finally {
    useAuthStore.getState().clearSession()
  }
}

export function resolveSafeNextPath(raw: string | null): string {
  if (!raw || !raw.startsWith('/') || raw.startsWith('//')) return '/editor'
  if (raw === '/' || raw.startsWith('/login') || raw.startsWith('/registro') || raw.startsWith('/register')) {
    return '/editor'
  }
  return raw
}
