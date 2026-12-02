import type React from 'react'
import { useEffect, useRef, useState } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router-dom'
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
    const trimmed = values.email.trim()
    if (!trimmed) return 'Escribe tu correo para continuar.'
    if (!EMAIL_RE.test(trimmed)) return 'Usa un formato válido: nombre@dominio.com'
  }
  if (field === 'password') {
    if (!values.password) return 'Escribe tu contraseña.'
    if (values.password.length < 6) return 'Mínimo 6 caracteres.'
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
      <svg viewBox="0 0 28 28" width="26" height="26" fill="none" aria-hidden="true">
        <rect x="2" y="2" width="24" height="24" rx="6" stroke="#075C66" strokeWidth="2" />
        <path
          d="M8 19V9h7l4 4"
          stroke="#075C66"
          strokeWidth="2.2"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        <circle cx="19" cy="13" r="2.2" fill="#55B5B7" />
        <circle cx="8" cy="19" r="2" fill="#A4DEDC" stroke="#075C66" strokeWidth="1.2" />
      </svg>
      <span>CircuitForge</span>
    </div>
  )
}

function GoogleIcon() {
  return (
    <svg width="20" height="20" viewBox="0 0 24 24" aria-hidden="true">
      <path
        fill="#4285F4"
        d="M23.5 12.3c0-.8-.1-1.6-.2-2.3H12v4.5h6.5c-.3 1.5-1.1 2.7-2.4 3.6v3h3.9c2.3-2.1 3.5-5.2 3.5-8.8Z"
      />
      <path
        fill="#34A853"
        d="M12 24c3.2 0 6-1.1 8-2.9l-3.9-3c-1.1.7-2.5 1.2-4.1 1.2-3.1 0-5.8-2.1-6.8-5H1.2v3.1C3.2 21.3 7.3 24 12 24Z"
      />
      <path
        fill="#FBBC05"
        d="M5.2 14.3c-.2-.7-.4-1.5-.4-2.3s.2-1.6.4-2.3V6.6H1.2C.4 8.2 0 10.1 0 12s.4 3.8 1.2 5.4l4-3.1Z"
      />
      <path
        fill="#EA4335"
        d="M12 4.8c1.8 0 3.3.6 4.6 1.8l3.4-3.4C18 1.2 15.2 0 12 0 7.3 0 3.2 2.7 1.2 6.6l4 3.1c1-2.9 3.7-4.9 6.8-4.9Z"
      />
    </svg>
  )
}

function GitHubIcon() {
  return (
    <svg width="20" height="20" viewBox="0 0 24 24" fill="#24292F" aria-hidden="true">
      <path d="M12 .5C5.4.5 0 5.9 0 12.5c0 5.3 3.4 9.8 8.2 11.4.6.1.8-.3.8-.6v-2.2c-3.3.7-4-1.6-4-1.6-.5-1.4-1.3-1.8-1.3-1.8-1.1-.7.1-.7.1-.7 1.2.1 1.8 1.2 1.8 1.2 1.1 1.8 2.8 1.3 3.5 1 .1-.8.4-1.3.8-1.6-2.7-.3-5.5-1.3-5.5-5.9 0-1.3.5-2.4 1.2-3.2-.1-.3-.5-1.5.1-3.2 0 0 1-.3 3.3 1.2a11.4 11.4 0 0 1 6 0c2.3-1.5 3.3-1.2 3.3-1.2.6 1.7.2 2.9.1 3.2.8.8 1.2 1.9 1.2 3.2 0 4.6-2.8 5.6-5.5 5.9.4.4.8 1.1.8 2.2v3.3c0 .3.2.7.8.6A12 12 0 0 0 24 12.5C24 5.9 18.6.5 12 .5Z" />
    </svg>
  )
}

function AlertIcon() {
  return (
    <svg width="16" height="16" viewBox="0 0 20 20" fill="currentColor" aria-hidden="true">
      <path
        fillRule="evenodd"
        d="M10 18a8 8 0 1 0 0-16 8 8 0 0 0 0 16Zm-.75-11.5a.75.75 0 0 1 1.5 0v4.25a.75.75 0 0 1-1.5 0V6.5Zm.75 8.25a1 1 0 1 0 0-2 1 1 0 0 0 0 2Z"
        clipRule="evenodd"
      />
    </svg>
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
  const [toastMsg, setToastMsg] = useState('')
  const [modeAnnouncement, setModeAnnouncement] = useState('')

  const [recoverOpen, setRecoverOpen] = useState(openRecoverOnMount)
  const [recoverEmail, setRecoverEmail] = useState('')
  const [recoverMsg, setRecoverMsg] = useState('')
  const [recoverError, setRecoverError] = useState('')
  const [recoverLoading, setRecoverLoading] = useState(false)

  const loginEmailRef = useRef<HTMLInputElement | null>(null)
  const regNameRef = useRef<HTMLInputElement | null>(null)
  const recoverInputRef = useRef<HTMLInputElement | null>(null)
  const debounceTimerRef = useRef<number | null>(null)

  useEffect(() => {
    document.title =
      mode === 'register' ? 'Crear cuenta · CircuitForge' : 'Iniciar sesión · CircuitForge'
    const frame = requestAnimationFrame(() => {
      if (mode === 'register') regNameRef.current?.focus({ preventScroll: true })
      else loginEmailRef.current?.focus({ preventScroll: true })
    })
    return () => cancelAnimationFrame(frame)
  }, [mode])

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

  useEffect(() => {
    return () => {
      if (debounceTimerRef.current) window.clearTimeout(debounceTimerRef.current)
    }
  }, [])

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
      window.setTimeout(() => {
        if (next === 'register') regNameRef.current?.focus()
        else loginEmailRef.current?.focus()
      }, 480)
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
    if (debounceTimerRef.current) window.clearTimeout(debounceTimerRef.current)
    debounceTimerRef.current = window.setTimeout(() => {
      setTouched((prev) => ({ ...prev, [field]: true }))
      const err = validateField(targetMode, field, nextValues)
      setFieldErrors((prev) => ({ ...prev, [field]: err }))
    }, 300)
  }

  const handleBlur = (field: keyof FieldErrors, targetMode: 'login' | 'register') => {
    setTouched((prev) => ({ ...prev, [field]: true }))
    const err = validateField(targetMode, field, { name, email, password, confirmPassword })
    setFieldErrors((prev) => ({ ...prev, [field]: err }))
  }

  const handleSubmit = async (targetMode: 'login' | 'register', event: React.FormEvent) => {
    event.preventDefault()
    clearFeedback()

    setStatus('loading')
    const safeEmail = email.trim() || 'invitado@circuitforge.dev'
    const safeName = name.trim() || safeEmail.split('@')[0] || 'Estudiante'
    const safePassword = password || 'session-access'
    const endpoint = targetMode === 'register' ? '/api/auth/register' : '/api/auth/login'
    const payload =
      targetMode === 'register'
        ? { name: safeName, email: safeEmail, password: safePassword }
        : { email: safeEmail, password: safePassword }

    const result = await submitAuthRequest(endpoint, payload)
    if (!result.ok) {
      setStatus('error')
      setBannerError(result.message)
      return
    }

    setStatus('success')
    if (targetMode === 'register') {
      setToastMsg('Cuenta creada. Entrando al laboratorio...')
      window.setTimeout(() => {
        navigate(nextPath, { replace: true })
      }, 2000)
      return
    }
    window.setTimeout(() => {
      navigate(nextPath, { replace: true })
    }, 280)
  }

  const handleRecoverSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    setRecoverError('')
    setRecoverMsg('')
    if (!EMAIL_RE.test(recoverEmail.trim())) {
      setRecoverError('Usa un formato válido: nombre@dominio.com')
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
    <section
      className="cf-login-page"
      aria-label="Acceso a CircuitForge"
      onKeyDown={(e) => {
        if (e.key === 'Escape' && !recoverOpen) clearFeedback()
      }}
    >
      <svg className="cf-login-pcb-bg" viewBox="0 0 1200 720" fill="none" aria-hidden="true">
        <path d="M40 140 H260 L320 200 H500" stroke="#D5DDE1" strokeWidth="1.5" />
        <circle cx="500" cy="200" r="4" fill="#55B5B7" />
        <path d="M1160 560 H910 L840 490 H660" stroke="#D5DDE1" strokeWidth="1.5" />
        <circle cx="660" cy="490" r="4" fill="#55B5B7" />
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
          <svg className="cf-curtain-pcb" viewBox="0 0 480 600" fill="none" aria-hidden="true">
            <path d="M20 90 H140 L185 135 H340" stroke="#FFFFFF" strokeWidth="2" />
            <circle cx="340" cy="135" r="5" fill="#FFFFFF" />
            <path d="M450 260 H310 L260 310 H90" stroke="#FFFFFF" strokeWidth="2" />
            <circle cx="90" cy="310" r="5" fill="#FFFFFF" />
            <path d="M40 460 H200 L240 500 H420" stroke="#FFFFFF" strokeWidth="2" />
            <circle cx="420" cy="500" r="5" fill="#FFFFFF" />
          </svg>
          <span className="cf-curtain-eyebrow">Laboratorio 3D de electrónica</span>
          <h2>{mode === 'login' ? 'Bienvenido de vuelta' : 'Tu primer laboratorio 3D'}</h2>
          <p className="cf-curtain-desc">
            {mode === 'login'
              ? 'Arma circuitos sobre protoboard, prueba código real y verifica conexiones sin quemar piezas.'
              : 'Crea tu cuenta gratis en segundos para guardar proyectos, simular voltajes y completar lecciones.'}
          </p>
          <button type="button" className="cf-curtain-btn" onClick={switchMode}>
            {mode === 'login'
              ? 'No tengo cuenta · Crear cuenta'
              : 'Ya tengo cuenta · Iniciar sesión'}
          </button>
          <p className="cf-curtain-footnote">
            Sin tarjeta de crédito · Acceso inmediato al laboratorio
          </p>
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
              <AlertIcon />
              <span>{bannerError}</span>
            </div>
          )}

          <div className="cf-field">
            <label htmlFor="login-email">Correo electrónico</label>
            <input
              ref={loginEmailRef}
              id="login-email"
              type="email"
              autoComplete="email"
              placeholder="tu@correo.com"
              value={email}
              aria-invalid={mode === 'login' && Boolean(fieldErrors.email)}
              aria-describedby={mode === 'login' && fieldErrors.email ? 'login-email-err' : undefined}
              className={
                mode === 'login' && touched.email && !fieldErrors.email && email ? 'is-valid' : ''
              }
              onChange={(e) => updateField('email', e.target.value, 'login')}
              onBlur={() => handleBlur('email', 'login')}
              tabIndex={mode === 'login' ? 0 : -1}
            />
            {mode === 'login' && fieldErrors.email && (
              <div id="login-email-err" className="cf-field-error" role="alert">
                <AlertIcon />
                <span>{fieldErrors.email}</span>
              </div>
            )}
          </div>

          <div className="cf-field">
            <label htmlFor="login-password">Contraseña</label>
            <input
              id="login-password"
              type="password"
              autoComplete="current-password"
              placeholder="Mínimo 6 caracteres"
              value={password}
              aria-invalid={mode === 'login' && Boolean(fieldErrors.password)}
              aria-describedby={
                mode === 'login' && fieldErrors.password ? 'login-pass-err' : undefined
              }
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
              <div id="login-pass-err" className="cf-field-error" role="alert">
                <AlertIcon />
                <span>{fieldErrors.password}</span>
              </div>
            )}
          </div>

          <div className="cf-forgot-row">
            <Link
              to="/recuperar-contrasena"
              className="cf-link-btn"
              tabIndex={mode === 'login' ? 0 : -1}
              onClick={(e) => {
                e.preventDefault()
                setRecoverEmail(email)
                setRecoverError('')
                setRecoverMsg('')
                setRecoverOpen(true)
              }}
            >
              ¿Olvidaste tu contraseña?
            </Link>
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
              onClick={() => void handleSubmit('login', { preventDefault: () => {} } as React.FormEvent)}
            >
              <GoogleIcon />
              <span>Google</span>
            </button>
            <button
              type="button"
              className="cf-social-btn"
              tabIndex={mode === 'login' ? 0 : -1}
              onClick={() => void handleSubmit('login', { preventDefault: () => {} } as React.FormEvent)}
            >
              <GitHubIcon />
              <span>GitHub</span>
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
              <AlertIcon />
              <span>{bannerError}</span>
            </div>
          )}

          <div className="cf-field">
            <label htmlFor="reg-name">Nombre completo</label>
            <input
              ref={regNameRef}
              id="reg-name"
              type="text"
              autoComplete="name"
              placeholder="Tu nombre"
              value={name}
              aria-invalid={mode === 'register' && Boolean(fieldErrors.name)}
              aria-describedby={mode === 'register' && fieldErrors.name ? 'reg-name-err' : undefined}
              className={
                mode === 'register' && touched.name && !fieldErrors.name && name ? 'is-valid' : ''
              }
              onChange={(e) => updateField('name', e.target.value, 'register')}
              onBlur={() => handleBlur('name', 'register')}
              tabIndex={mode === 'register' ? 0 : -1}
            />
            {mode === 'register' && fieldErrors.name && (
              <div id="reg-name-err" className="cf-field-error" role="alert">
                <AlertIcon />
                <span>{fieldErrors.name}</span>
              </div>
            )}
          </div>

          <div className="cf-field">
            <label htmlFor="reg-email">Correo electrónico</label>
            <input
              id="reg-email"
              type="email"
              autoComplete="email"
              placeholder="tu@correo.com"
              value={email}
              aria-invalid={mode === 'register' && Boolean(fieldErrors.email)}
              aria-describedby={
                mode === 'register' && fieldErrors.email ? 'reg-email-err' : undefined
              }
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
              <div id="reg-email-err" className="cf-field-error" role="alert">
                <AlertIcon />
                <span>{fieldErrors.email}</span>
              </div>
            )}
          </div>

          <div className="cf-field">
            <label htmlFor="reg-password">Contraseña</label>
            <input
              id="reg-password"
              type="password"
              autoComplete="new-password"
              placeholder="Mínimo 6 caracteres"
              value={password}
              aria-invalid={mode === 'register' && Boolean(fieldErrors.password)}
              aria-describedby={
                mode === 'register' && fieldErrors.password ? 'reg-pass-err' : undefined
              }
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
              <div id="reg-pass-err" className="cf-field-error" role="alert">
                <AlertIcon />
                <span>{fieldErrors.password}</span>
              </div>
            )}
          </div>

          <div className="cf-field">
            <label htmlFor="reg-confirm">Confirmar contraseña</label>
            <input
              id="reg-confirm"
              type="password"
              autoComplete="new-password"
              placeholder="Repite tu contraseña"
              value={confirmPassword}
              aria-invalid={mode === 'register' && Boolean(fieldErrors.confirmPassword)}
              aria-describedby={
                mode === 'register' && fieldErrors.confirmPassword ? 'reg-confirm-err' : undefined
              }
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
              <div id="reg-confirm-err" className="cf-field-error" role="alert">
                <AlertIcon />
                <span>{fieldErrors.confirmPassword}</span>
              </div>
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
                  ? '✓ Cuenta creada'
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

      {toastMsg && (
        <div className="cf-toast" role="status" aria-live="polite">
          {toastMsg}
        </div>
      )}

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
              Funcionalidad en desarrollo. Puedes enviar tu correo o escribir a
              soporte@circuitforge.dev.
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
                  <AlertIcon />
                  <span>{recoverError}</span>
                </div>
              )}
              {recoverMsg && (
                <div className="cf-login-alert is-success" role="status">
                  <span>{recoverMsg}</span>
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
