import { describe, expect, it } from 'vitest'
import { handleAuthApiRequest } from './authCore'

describe('authCore server verification', () => {
  it('returns 401 when no session cookie is sent', () => {
    const res = handleAuthApiRequest('GET', '/api/auth/session', undefined, '')
    expect(res.status).toBe(401)
    expect(JSON.parse(res.body)).toEqual({ authenticated: false })
  })

  it('distinguishes 404 unknown email from 401 wrong password and authenticates demo user', () => {
    const missing = handleAuthApiRequest(
      'POST',
      '/api/auth/login',
      undefined,
      JSON.stringify({ email: 'noexiste@circuitforge.dev', password: 'password123' }),
    )
    expect(missing.status).toBe(404)

    const wrongPass = handleAuthApiRequest(
      'POST',
      '/api/auth/login',
      undefined,
      JSON.stringify({ email: 'estudiante@circuitforge.dev', password: 'wrongpass' }),
    )
    expect(wrongPass.status).toBe(401)

    const loginRes = handleAuthApiRequest(
      'POST',
      '/api/auth/login',
      undefined,
      JSON.stringify({ email: 'estudiante@circuitforge.dev', password: 'circuit123' }),
    )
    expect(loginRes.status).toBe(200)
    const setCookie = loginRes.headers['Set-Cookie'] ?? ''
    expect(setCookie).toContain('cf_session=')
    expect(setCookie).toContain('HttpOnly')

    const cookiePair = setCookie.split(';')[0]
    const sessionRes = handleAuthApiRequest('GET', '/api/auth/session', cookiePair, '')
    expect(sessionRes.status).toBe(200)
    expect(JSON.parse(sessionRes.body)).toMatchObject({
      authenticated: true,
      user: { email: 'estudiante@circuitforge.dev' },
    })
  })

  it('registers new user and rejects duplicate email with 409', () => {
    const email = `nuevo-${Date.now()}@circuitforge.dev`
    const created = handleAuthApiRequest(
      'POST',
      '/api/auth/register',
      undefined,
      JSON.stringify({ name: 'Sofía Ruiz', email, password: 'claveSegura9' }),
    )
    expect(created.status).toBe(201)

    const dup = handleAuthApiRequest(
      'POST',
      '/api/auth/register',
      undefined,
      JSON.stringify({ name: 'Sofía Ruiz', email, password: 'claveSegura9' }),
    )
    expect(dup.status).toBe(409)
  })
})
