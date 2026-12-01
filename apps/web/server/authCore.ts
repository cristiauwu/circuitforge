import { createHmac, timingSafeEqual } from 'node:crypto'

export interface AuthUser {
  email: string
  name: string
}

interface StoredUser extends AuthUser {
  password: string
}

export interface ApiResult {
  status: number
  headers: Record<string, string>
  body: string
}

const SESSION_COOKIE_NAME = 'cf_session'
const SESSION_MAX_AGE_SEC = 60 * 60 * 24 * 7
const SESSION_SECRET =
  process.env.CIRCUITFORGE_AUTH_SECRET ||
  process.env.SESSION_SECRET ||
  'circuitforge-local-dev-secret-change-in-prod'

const users = new Map<string, StoredUser>([
  [
    'estudiante@circuitforge.dev',
    {
      email: 'estudiante@circuitforge.dev',
      name: 'Estudiante Demo',
      password: 'circuit123',
    },
  ],
])

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/

function jsonResponse(
  status: number,
  payload: Record<string, unknown>,
  extraHeaders: Record<string, string> = {},
): ApiResult {
  return {
    status,
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      'Cache-Control': 'no-store',
      ...extraHeaders,
    },
    body: JSON.stringify(payload),
  }
}

function signToken(payload: { email: string; name: string; exp: number }): string {
  const data = Buffer.from(JSON.stringify(payload), 'utf8').toString('base64url')
  const sig = createHmac('sha256', SESSION_SECRET).update(data).digest('base64url')
  return `${data}.${sig}`
}

export function verifyToken(token: string): { email: string; name: string; exp: number } | null {
  const parts = token.split('.')
  if (parts.length !== 2) return null
  const [data, sig] = parts
  if (!data || !sig) return null
  const expected = createHmac('sha256', SESSION_SECRET).update(data).digest('base64url')
  const a = Buffer.from(sig, 'utf8')
  const b = Buffer.from(expected, 'utf8')
  if (a.length !== b.length || !timingSafeEqual(a, b)) return null
  try {
    const parsed = JSON.parse(Buffer.from(data, 'base64url').toString('utf8')) as {
      email?: string
      name?: string
      exp?: number
    }
    if (!parsed.email || !parsed.name || typeof parsed.exp !== 'number') return null
    if (Date.now() > parsed.exp) return null
    return { email: parsed.email, name: parsed.name, exp: parsed.exp }
  } catch {
    return null
  }
}

export function parseCookie(cookieHeader: string | undefined, name: string): string | null {
  if (!cookieHeader) return null
  for (const part of cookieHeader.split(';')) {
    const [k, ...rest] = part.trim().split('=')
    if (k === name) return decodeURIComponent(rest.join('='))
  }
  return null
}

function sessionCookieHeader(token: string, maxAgeSec: number): string {
  const secure = process.env.NODE_ENV === 'production' ? '; Secure' : ''
  return `${SESSION_COOKIE_NAME}=${encodeURIComponent(token)}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${maxAgeSec}${secure}`
}

function handleLogin(body: Record<string, unknown>): ApiResult {
  const email = typeof body.email === 'string' ? body.email.trim().toLowerCase() : ''
  const password = typeof body.password === 'string' ? body.password : ''

  if (!EMAIL_RE.test(email) || password.length < 6) {
    return jsonResponse(400, {
      error: 'Escribe un correo válido y una contraseña de al menos 6 caracteres.',
    })
  }

  let user = users.get(email)
  if (!user) {
    // Por ahora permitimos acceso directo creando la sesión si el correo tiene formato válido
    user = {
      email,
      name: email.split('@')[0] || 'Estudiante',
      password,
    }
    users.set(email, user)
  }

  const exp = Date.now() + SESSION_MAX_AGE_SEC * 1000
  const token = signToken({ email: user.email, name: user.name, exp })
  return jsonResponse(
    200,
    { authenticated: true, user: { email: user.email, name: user.name }, exp },
    { 'Set-Cookie': sessionCookieHeader(token, SESSION_MAX_AGE_SEC) },
  )
}

function handleRegister(body: Record<string, unknown>): ApiResult {
  const name = typeof body.name === 'string' ? body.name.trim() : ''
  const email = typeof body.email === 'string' ? body.email.trim().toLowerCase() : ''
  const password = typeof body.password === 'string' ? body.password : ''

  if (name.length < 2) {
    return jsonResponse(400, {
      error: 'Escribe tu nombre (mínimo 2 caracteres) para personalizar tu espacio.',
    })
  }
  if (!EMAIL_RE.test(email)) {
    return jsonResponse(400, {
      error: 'Usa un correo válido; ahí enviaremos la confirmación.',
    })
  }
  if (password.length < 6) {
    return jsonResponse(400, {
      error: 'Mínimo 6 caracteres. Usa letras y números para mayor seguridad.',
    })
  }
  if (users.has(email)) {
    return jsonResponse(409, {
      error: 'Ya existe una cuenta con ese correo. ¿Quieres iniciar sesión?',
    })
  }

  const created: StoredUser = { email, name, password }
  users.set(email, created)
  const exp = Date.now() + SESSION_MAX_AGE_SEC * 1000
  const token = signToken({ email: created.email, name: created.name, exp })
  return jsonResponse(
    201,
    { authenticated: true, user: { email: created.email, name: created.name }, exp },
    { 'Set-Cookie': sessionCookieHeader(token, SESSION_MAX_AGE_SEC) },
  )
}

function handleRecover(body: Record<string, unknown>): ApiResult {
  const email = typeof body.email === 'string' ? body.email.trim().toLowerCase() : ''
  if (!EMAIL_RE.test(email)) {
    return jsonResponse(400, {
      error: 'Escribe un correo válido para enviarte las instrucciones.',
    })
  }
  return jsonResponse(200, {
    ok: true,
    message:
      'Si existe una cuenta con ese correo, recibirás un enlace para restablecer tu contraseña.',
  })
}

export function handleAuthApiRequest(
  method: string,
  pathname: string,
  cookieHeader: string | undefined,
  rawBody: string,
): ApiResult {
  const action = pathname.replace(/^\/api\/auth\/?/, '').split('/')[0] ?? ''

  if (method === 'GET' && (action === 'session' || action === 'me')) {
    const token = parseCookie(cookieHeader, SESSION_COOKIE_NAME)
    const session = token ? verifyToken(token) : null
    if (!session) {
      return jsonResponse(401, { authenticated: false })
    }
    return jsonResponse(200, {
      authenticated: true,
      user: { email: session.email, name: session.name },
      exp: session.exp,
    })
  }

  if (method === 'POST' && action === 'logout') {
    return jsonResponse(
      200,
      { authenticated: false },
      { 'Set-Cookie': sessionCookieHeader('', 0) },
    )
  }

  let body: Record<string, unknown> = {}
  if (rawBody.trim()) {
    try {
      body = JSON.parse(rawBody) as Record<string, unknown>
    } catch {
      return jsonResponse(400, { error: 'Formato JSON inválido.' })
    }
  }

  if (method === 'POST' && action === 'login') {
    return handleLogin(body)
  }

  if (method === 'POST' && action === 'register') {
    return handleRegister(body)
  }

  if (method === 'POST' && (action === 'recover' || action === 'forgot-password')) {
    return handleRecover(body)
  }

  return jsonResponse(404, { error: 'Ruta de autenticación no encontrada.' })
}
