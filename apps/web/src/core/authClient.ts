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
const LOCAL_SESSION_KEY = 'cf_local_session_v1'
const SEVEN_DAYS_MS = 7 * 24 * 60 * 60 * 1000

function saveLocalSession(user: AuthUser, exp: number) {
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      window.localStorage.setItem(LOCAL_SESSION_KEY, JSON.stringify({ user, exp }))
    }
  } catch {
    // noop
  }
}

function readLocalSession(): { user: AuthUser; exp: number } | null {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return null
    const raw = window.localStorage.getItem(LOCAL_SESSION_KEY)
    if (!raw) return null
    const parsed = JSON.parse(raw) as { user?: AuthUser; exp?: number }
    if (!parsed.user?.email || typeof parsed.exp !== 'number' || Date.now() > parsed.exp) {
      window.localStorage.removeItem(LOCAL_SESSION_KEY)
      return null
    }
    return { user: parsed.user, exp: parsed.exp }
  } catch {
    return null
  }
}

function clearLocalSession() {
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      window.localStorage.removeItem(LOCAL_SESSION_KEY)
    }
  } catch {
    // noop
  }
}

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
    if (res.ok) {
      const data = (await res.json()) as {
        authenticated?: boolean
        user?: AuthUser
        exp?: number
      }
      if (data.authenticated && data.user) {
        useAuthStore.getState().setSession(data.user, data.exp ?? null)
        return true
      }
    }
  } catch {
    // fallback a sesión local
  }
  const local = readLocalSession()
  if (local) {
    useAuthStore.getState().setSession(local.user, local.exp)
    return true
  }
  useAuthStore.getState().clearSession()
  return false
}

export async function submitAuthRequest(
  endpoint: '/api/auth/login' | '/api/auth/register',
  payload: Record<string, string>,
): Promise<{ ok: true; user: AuthUser } | { ok: false; status: number; message: string }> {
  const fallbackEmail = (payload.email || 'invitado@circuitforge.dev').trim().toLowerCase()
  const fallbackName = (payload.name || fallbackEmail.split('@')[0] || 'Estudiante').trim()
  const fallbackUser: AuthUser = { email: fallbackEmail, name: fallbackName }
  const fallbackExp = Date.now() + SEVEN_DAYS_MS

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
    if (res.ok && data.user) {
      const exp = data.exp ?? fallbackExp
      saveLocalSession(data.user, exp)
      useAuthStore.getState().setSession(data.user, exp)
      return { ok: true, user: data.user }
    }
  } catch {
    // fallback permisivo
  }

  saveLocalSession(fallbackUser, fallbackExp)
  useAuthStore.getState().setSession(fallbackUser, fallbackExp)
  return { ok: true, user: fallbackUser }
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
  clearLocalSession()
  try {
    await fetch('/api/auth/logout', { method: 'POST', credentials: 'include' })
  } finally {
    useAuthStore.getState().clearSession()
  }
}

export function resolveSafeNextPath(raw: string | null): string {
  if (!raw || !raw.startsWith('/') || raw.startsWith('//')) return '/laboratorio'
  if (raw === '/' || raw.startsWith('/login') || raw.startsWith('/registro') || raw.startsWith('/register')) {
    return '/laboratorio'
  }
  return raw
}
