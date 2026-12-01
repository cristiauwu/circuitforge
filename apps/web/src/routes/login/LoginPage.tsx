import type React from 'react'
import { useEffect, useRef, useState } from 'react'
import { useNavigate, useSearchParams } from 'react-router-dom'
import {
  resolveSafeNextPath,
  submitAuthRequest,
  submitRecoverRequest,
} from '@/core/authClient'
import './LoginPage.css'

export interface LoginPageProps {
  initialMode?: 'login' | 'register'
  openRecoverOnMount?: boolean
}

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/

export interface FieldErrors {
  name?: string
  email?: string
  password?: string
  confirmPassword?: string
}

export function validateField(
  mode: 'login' | 'register',
  field: keyof FieldErrors,
  values: { name: string; email: string; password: string; confirmPassword: string },
): string | undefined {
  if (field === 'name' && mode === 'register') {
    if (values.name.trim().length < 2) {
      return 'Escribe tu nombre (mínimo 2 caracteres) para personalizar tu espacio.'
    }
  }
  if (field === 'email') {
    if (!EMAIL_RE.test(values.email.trim())) {
      return mode === 'register'
        ? 'Usa un correo válido; ahí enviaremos la confirmación.'
        : 'Escribe un correo válido (ejemplo: estudiante@circuitforge.dev).'
    }
  }
  if (field === 'password') {
    if (values.password.length < 6) {
      return 'Mínimo 6 caracteres. Usa letras y números para mayor seguridad.'
    }
  }
  if (field === 'confirmPassword' && mode === 'register') {
    if (!values.confirmPassword || values.confirmPassword !== values.password) {
      return 'Las contraseñas no coinciden. Revísalas.'
    }
  }
  return undefined
}

export function validateAuthForm(
  mode: 'login' | 'register',
  values: { name: string; email: string; password: string; confirmPassword: string },
): FieldErrors {
  const errors: FieldErrors = {}
  const fields: (keyof FieldErrors)[] =
    mode === 'register' ? ['name', 'email', 'password', 'confirmPassword'] : ['email', 'password']
  for (const field of fields) {
    const err = validateField(mode, field, values)
    if (err) errors[field] = err
  }
  return errors
}

function BrandLockup() {
  return (
    <div className="cf-brand-lockup">
      <svg viewBox="0 0 28 28" width="28" height="28" fill="none" aria-hidden="true">
        <rect x="2" y="2" width="24" height="24" rx="6" stroke="#2563EB" strokeWidth="2" />
        <path
          d="M8 19V9h7l4 4"
          stroke="#2563EB"
          strokeWidth="2.2"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        <circle cx="19" cy="13" r="2.2" fill="#3B82F6" />
        <circle cx="8" cy="19" r="2" fill="#10B981" />
      </svg>
      <span>CircuitForge</span>
    </div>
  )
}

export function LoginPage({
  initialMode = 'login',
  openRecoverOnMount = false,
}: LoginPageProps) {
  const navigate = useNavigate()
  const [searchParams] = useSearchParams()
  const modeParam = searchParams.get('mode') === 'register' ? 'register' : initialMode
  const nextPath = resolveSafeNextPath(searchParams.get('next'))

  const [mode, setMode] = useState<'login' | 'register'>(modeParam)
  const [animDir, setAnimDir] = useState<'none' | 'to-register' | 'to-login'>('none')
  const [name, setName] = useState('')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [confirmPassword, setConfirmPassword] = useState('')
  const [touched, setTouched] = useState<Partial<Record<keyof FieldErrors, boolean>>>({})
  const [fieldErrors, setFieldErrors] = useState<FieldErrors>({})
  const [status, setStatus] = useState<'idle' | 'loading' | 'success' | 'error'>('idle')
  const [bannerError, setBannerError] = useState('')
  const [modeAnnouncement, setModeAnnouncement] = useState('')

  const [recoverOpen, setRecoverOpen] = useState(openRecoverOnMount)
  const [recoverEmail, setRecoverEmail] = useState('')
  const [recoverMsg, setRecoverMsg] = useState('')
  const [recoverError, setRecoverError] = useState('')
  const [recoverLoading, setRecoverLoading] = useState(false)
  const recoverInputRef = useRef<HTMLInputElement | null>(null)

  useEffect(() => {
    setMode(modeParam)
    setBannerError('')
    setFieldErrors({})
    setTouched({})
    setStatus('idle')
  }, [modeParam])

  useEffect(() => {
    if (!recoverOpen) return
    const frame = requestAnimationFrame(() => recoverInputRef.current?.focus())
    return () => cancelAnimationFrame(frame)
  }, [recoverOpen])

  const clearFeedback = () => {
    setBannerError('')
    setFieldErrors({})
    setTouched({})
    setStatus('idle')
  }

  const switchMode = () => {
    clearFeedback()
    setMode((prev) => {
      const next = prev === 'login' ? 'register' : 'login'
      setAnimDir(next === 'register' ? 'to-register' : 'to-login')
      setModeAnnouncement(
        next === 'register'
          ? 'Cambiado a formulario de creación de cuenta.'
          : 'Cambiado a formulario de inicio de sesión.',
      )
      return next
    })
  }

  const updateField = (
    field: keyof FieldErrors,
    value: string,
    targetMode: 'login' | 'register',
  ) => {
    const nextValues = {
      name: field === 'name' ? value : name,
      email: field === 'email' ? value : email,
      password: field === 'password' ? value : password,
      confirmPassword: field === 'confirmPassword' ? value : confirmPassword,
    }
    if (field === 'name') setName(value)
    if (field === 'email') setEmail(value)
    if (field === 'password') setPassword(value)
    if (field === 'confirmPassword') setConfirmPassword(value)

    if (bannerError) {
      setBannerError('')
      setStatus('idle')
    }
    if (touched[field] || fieldErrors[field]) {
      const err = validateField(targetMode, field, nextValues)
      setFieldErrors((prev) => ({ ...prev, [field]: err }))
    }
  }

  const handleBlur = (field: keyof FieldErrors, targetMode: 'login' | 'register') => {
    setTouched((prev) => ({ ...prev, [field]: true }))
    const err = validateField(targetMode, field, { name, email, password, confirmPassword })
    setFieldErrors((prev) => ({ ...prev, [field]: err }))
  }

  const handleDemoFill = () => {
    clearFeedback()
    setEmail('estudiante@circuitforge.dev')
    setPassword('circuit123')
  }

  const handleSubmit = async (targetMode: 'login' | 'register', event: React.FormEvent) => {
    event.preventDefault()
    setBannerError('')

    const values = { name, email, password, confirmPassword }
    const errors = validateAuthForm(targetMode, values)
    setFieldErrors(errors)
    setTouched({ name: true, email: true, password: true, confirmPassword: true })

    if (Object.keys(errors).length > 0) {
      setStatus('error')
      setBannerError('Revisa los campos marcados antes de continuar.')
      return
    }

    setStatus('loading')
    const endpoint = targetMode === 'register' ? '/api/auth/register' : '/api/auth/login'
    const payload =
      targetMode === 'register'
        ? { name: name.trim(), email: email.trim(), password }
        : { email: email.trim(), password }

    const result = await submitAuthRequest(endpoint, payload)
    if (!result.ok) {
      setStatus('error')
      setBannerError(result.message)
      return
    }

    setStatus('success')
    window.setTimeout(() => {
      navigate(nextPath, { replace: true })
    }, 320)
  }

  const handleRecoverSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    setRecoverError('')
    setRecoverMsg('')
    if (!EMAIL_RE.test(recoverEmail.trim())) {
      setRecoverError('Escribe un correo válido para enviarte las instrucciones.')
      return
    }
    setRecoverLoading(true)
    const res = await submitRecoverRequest(recoverEmail.trim())
    setRecoverLoading(false)
    if (!res.ok) {
      setRecoverError(res.message)
      return
    }
    setRecoverMsg(res.message)
  }

  const curtainClass =
    animDir === 'to-register'
      ? 'anim-to-register'
      : animDir === 'to-login'
        ? 'anim-to-login'
        : ''

  return (
    <section className="cf-login-page" aria-label="Acceso a CircuitForge">
      <svg className="cf-login-pcb-bg" viewBox="0 0 1200 720" fill="none" aria-hidden="true">
        <path d="M40 140 H260 L320 200 H500" stroke="#93C5FD" strokeWidth="1.5" />
        <circle cx="500" cy="200" r="4" fill="#3B82F6" />
        <path d="M1160 560 H910 L840 490 H660" stroke="#93C5FD" strokeWidth="1.5" />
        <circle cx="660" cy="490" r="4" fill="#3B82F6" />
      </svg>

      <div className="cf-sr-only" aria-live="polite">
        {modeAnnouncement}
      </div>

      <div className={`cf-login-card${status === 'error' ? ' cf-shake' : ''}`}>
        <aside
          className={`cf-curtain-panel${mode === 'register' ? ' is-register-side' : ''} ${curtainClass}`}
          onTransitionStart={(e) => {
            if (e.target === e.currentTarget) clearFeedback()
          }}
        >
          <span className="cf-curtain-eyebrow">Laboratorio 3D de electrónica</span>
          <h2>{mode === 'login' ? 'Bienvenido de vuelta' : 'Tu primer laboratorio 3D'}</h2>
          <p>
            {mode === 'login'
              ? 'Arma circuitos sobre protoboard, prueba código real y verifica conexiones sin quemar piezas.'
              : 'Crea tu cuenta gratis en segundos para guardar proyectos, simular voltajes y completar lecciones.'}
          </p>
          <button type="button" className="cf-curtain-btn" onClick={switchMode}>
            {mode === 'login'
              ? 'No tengo cuenta · Crear cuenta'
              : 'Ya tengo cuenta · Iniciar sesión'}
          </button>
        </aside>

        {/* Formulario Iniciar sesión */}
        <form
          className={`cf-form-box cf-form-box--login${mode === 'login' ? ' is-active' : ''}`}
          onSubmit={(e) => handleSubmit('login', e)}
          aria-hidden={mode !== 'login'}
          noValidate
        >
          <BrandLockup />
          <h1>Iniciar sesión</h1>
          <p className="cf-login-sub">Accede al laboratorio de CircuitForge</p>

          {mode === 'login' && status === 'error' && bannerError && (
            <div className="cf-login-alert" role="alert" aria-live="polite">
              <span aria-hidden="true">⚠</span>
              <span>{bannerError}</span>
            </div>
          )}
          {mode === 'login' && status === 'success' && (
            <div className="cf-login-alert is-success" role="status" aria-live="polite">
              <span aria-hidden="true">✓</span>
              <span>Acceso confirmado. Entrando al laboratorio…</span>
            </div>
          )}

          <div className="cf-field">
            <label htmlFor="login-email">Correo electrónico</label>
            <input
              id="login-email"
              type="email"
              required
              autoComplete="email"
              placeholder="tu@correo.com"
              value={email}
              aria-invalid={mode === 'login' && Boolean(fieldErrors.email)}
              className={
                mode === 'login' && touched.email && !fieldErrors.email && email ? 'is-valid' : ''
              }
              onChange={(e) => updateField('email', e.target.value, 'login')}
              onBlur={() => handleBlur('email', 'login')}
              tabIndex={mode === 'login' ? 0 : -1}
            />
            {mode === 'login' && fieldErrors.email && (
              <span className="cf-field-error" role="alert">
                {fieldErrors.email}
              </span>
            )}
          </div>

          <div className="cf-field">
            <label htmlFor="login-password">Contraseña</label>
            <input
              id="login-password"
              type="password"
              required
              minLength={6}
              autoComplete="current-password"
              placeholder="Mínimo 6 caracteres"
              value={password}
              aria-invalid={mode === 'login' && Boolean(fieldErrors.password)}
              className={
                mode === 'login' && touched.password && !fieldErrors.password && password
                  ? 'is-valid'
                  : ''
              }
              onChange={(e) => updateField('password', e.target.value, 'login')}
              onBlur={() => handleBlur('password', 'login')}
              tabIndex={mode === 'login' ? 0 : -1}
            />
            {mode === 'login' && fieldErrors.password && (
              <span className="cf-field-error" role="alert">
                {fieldErrors.password}
              </span>
            )}
          </div>

          <div className="cf-forgot-row">
            <button
              type="button"
              className="cf-link-btn"
              tabIndex={mode === 'login' ? 0 : -1}
              onClick={() => {
                setRecoverEmail(email)
                setRecoverError('')
                setRecoverMsg('')
                setRecoverOpen(true)
              }}
            >
              ¿Olvidaste tu contraseña?
            </button>
          </div>

          <button
            type="submit"
            className={`cf-submit-btn${status === 'success' && mode === 'login' ? ' is-success' : ''}`}
            disabled={status === 'loading' || status === 'success'}
            tabIndex={mode === 'login' ? 0 : -1}
          >
            {status === 'loading' && mode === 'login' && (
              <span className="cf-spinner" aria-hidden="true" />
            )}
            <span>
              {status === 'loading' && mode === 'login'
                ? 'Entrando...'
                : status === 'success' && mode === 'login'
                  ? '✓ Entrando...'
                  : 'Entrar al laboratorio'}
            </span>
          </button>

          <div className="cf-divider">o continúa con</div>
          <div className="cf-socials">
            <button
              type="button"
              className="cf-social-btn"
              tabIndex={mode === 'login' ? 0 : -1}
              onClick={() => {
                setStatus('error')
                setBannerError('Usa tu correo o haz clic en la cuenta de prueba inferior.')
              }}
            >
              Google
            </button>
            <button
              type="button"
              className="cf-social-btn"
              tabIndex={mode === 'login' ? 0 : -1}
              onClick={() => {
                setStatus('error')
                setBannerError('Usa tu correo o haz clic en la cuenta de prueba inferior.')
              }}
            >
              GitHub
            </button>
          </div>

          <div className="cf-switch-row">
            ¿No tienes cuenta? ·{' '}
            <button
              type="button"
              className="cf-link-btn"
              tabIndex={mode === 'login' ? 0 : -1}
              onClick={switchMode}
            >
              Crear cuenta
            </button>
          </div>

          <button
            type="button"
            className="cf-demo-btn"
            tabIndex={mode === 'login' ? 0 : -1}
            onClick={handleDemoFill}
            title="Haz clic para autocompletar las credenciales de prueba"
          >
            Cuenta de prueba: estudiante@circuitforge.dev / circuit123
          </button>
        </form>

        {/* Formulario Crear cuenta */}
        <form
          className={`cf-form-box cf-form-box--register${mode === 'register' ? ' is-active' : ''}`}
          onSubmit={(e) => handleSubmit('register', e)}
          aria-hidden={mode !== 'register'}
          noValidate
        >
          <BrandLockup />
          <h1>Crear cuenta</h1>
          <p className="cf-login-sub">Solo necesitamos estos datos para empezar</p>

          {mode === 'register' && status === 'error' && bannerError && (
            <div className="cf-login-alert" role="alert" aria-live="polite">
              <span aria-hidden="true">⚠</span>
              <span>{bannerError}</span>
            </div>
          )}
          {mode === 'register' && status === 'success' && (
            <div className="cf-login-alert is-success" role="status" aria-live="polite">
              <span aria-hidden="true">✓</span>
              <span>Cuenta creada. Abriendo tu laboratorio…</span>
            </div>
          )}

          <div className="cf-field">
            <label htmlFor="reg-name">Nombre completo</label>
            <input
              id="reg-name"
              type="text"
              required
              minLength={2}
              autoComplete="name"
              placeholder="Tu nombre"
              value={name}
              aria-invalid={mode === 'register' && Boolean(fieldErrors.name)}
              className={
                mode === 'register' && touched.name && !fieldErrors.name && name ? 'is-valid' : ''
              }
              onChange={(e) => updateField('name', e.target.value, 'register')}
              onBlur={() => handleBlur('name', 'register')}
              tabIndex={mode === 'register' ? 0 : -1}
            />
            {mode === 'register' && fieldErrors.name && (
              <span className="cf-field-error" role="alert">
                {fieldErrors.name}
              </span>
            )}
          </div>

          <div className="cf-field">
            <label htmlFor="reg-email">Correo electrónico</label>
            <input
              id="reg-email"
              type="email"
              required
              autoComplete="email"
              placeholder="tu@correo.com"
              value={email}
              aria-invalid={mode === 'register' && Boolean(fieldErrors.email)}
              className={
                mode === 'register' && touched.email && !fieldErrors.email && email
                  ? 'is-valid'
                  : ''
              }
              onChange={(e) => updateField('email', e.target.value, 'register')}
              onBlur={() => handleBlur('email', 'register')}
              tabIndex={mode === 'register' ? 0 : -1}
            />
            {mode === 'register' && fieldErrors.email && (
              <span className="cf-field-error" role="alert">
                {fieldErrors.email}
              </span>
            )}
          </div>

          <div className="cf-field">
            <label htmlFor="reg-password">Contraseña</label>
            <input
              id="reg-password"
              type="password"
              required
              minLength={6}
              autoComplete="new-password"
              placeholder="Mínimo 6 caracteres"
              value={password}
              aria-invalid={mode === 'register' && Boolean(fieldErrors.password)}
              className={
                mode === 'register' && touched.password && !fieldErrors.password && password
                  ? 'is-valid'
                  : ''
              }
              onChange={(e) => updateField('password', e.target.value, 'register')}
              onBlur={() => handleBlur('password', 'register')}
              tabIndex={mode === 'register' ? 0 : -1}
            />
            {mode === 'register' && fieldErrors.password && (
              <span className="cf-field-error" role="alert">
                {fieldErrors.password}
              </span>
            )}
          </div>

          <div className="cf-field">
            <label htmlFor="reg-confirm">Confirmar contraseña</label>
            <input
              id="reg-confirm"
              type="password"
              required
              minLength={6}
              autoComplete="new-password"
              placeholder="Repite tu contraseña"
              value={confirmPassword}
              aria-invalid={mode === 'register' && Boolean(fieldErrors.confirmPassword)}
              className={
                mode === 'register' &&
                touched.confirmPassword &&
                !fieldErrors.confirmPassword &&
                confirmPassword
                  ? 'is-valid'
                  : ''
              }
              onChange={(e) => updateField('confirmPassword', e.target.value, 'register')}
              onBlur={() => handleBlur('confirmPassword', 'register')}
              tabIndex={mode === 'register' ? 0 : -1}
            />
            {mode === 'register' && fieldErrors.confirmPassword && (
              <span className="cf-field-error" role="alert">
                {fieldErrors.confirmPassword}
              </span>
            )}
          </div>

          <button
            type="submit"
            className={`cf-submit-btn${status === 'success' && mode === 'register' ? ' is-success' : ''}`}
            disabled={status === 'loading' || status === 'success'}
            tabIndex={mode === 'register' ? 0 : -1}
          >
            {status === 'loading' && mode === 'register' && (
              <span className="cf-spinner" aria-hidden="true" />
            )}
            <span>
              {status === 'loading' && mode === 'register'
                ? 'Creando cuenta...'
                : status === 'success' && mode === 'register'
                  ? '✓ Cuenta creada...'
                  : 'Crear cuenta y entrar'}
            </span>
          </button>

          <div className="cf-switch-row">
            ¿Ya tienes cuenta? ·{' '}
            <button
              type="button"
              className="cf-link-btn"
              tabIndex={mode === 'register' ? 0 : -1}
              onClick={switchMode}
            >
              Iniciar sesión
            </button>
          </div>
        </form>
      </div>

      {recoverOpen && (
        <div
          className="cf-recover-backdrop"
          onPointerDown={(e) => {
            if (e.target === e.currentTarget) setRecoverOpen(false)
          }}
        >
          <section
            className="cf-recover-dialog"
            role="dialog"
            aria-modal="true"
            aria-labelledby="recover-title"
            onKeyDown={(e) => {
              if (e.key === 'Escape') {
                e.preventDefault()
                setRecoverOpen(false)
              }
            }}
          >
            <header className="cf-recover-header">
              <h2 id="recover-title">Recuperar contraseña</h2>
              <button
                type="button"
                className="cf-recover-close"
                aria-label="Cerrar recuperación"
                onClick={() => setRecoverOpen(false)}
              >
                ×
              </button>
            </header>
            <p className="cf-login-sub" style={{ margin: 0 }}>
              Escribe tu correo y te enviaremos un enlace para restablecer tu contraseña.
            </p>
            <form onSubmit={handleRecoverSubmit} className="cf-field" style={{ gap: '12px' }}>
              <div className="cf-field">
                <label htmlFor="recover-email">Correo electrónico</label>
                <input
                  ref={recoverInputRef}
                  id="recover-email"
                  type="email"
                  required
                  placeholder="tu@correo.com"
                  value={recoverEmail}
                  onChange={(e) => setRecoverEmail(e.target.value)}
                />
              </div>
              {recoverError && (
                <div className="cf-login-alert" role="alert">
                  {recoverError}
                </div>
              )}
              {recoverMsg && (
                <div className="cf-login-alert is-success" role="status">
                  {recoverMsg}
                </div>
              )}
              <button type="submit" className="cf-submit-btn" disabled={recoverLoading}>
                {recoverLoading ? 'Enviando...' : 'Enviar instrucciones'}
              </button>
            </form>
          </section>
        </div>
      )}
    </section>
  )
}
