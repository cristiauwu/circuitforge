import { useEffect, useRef, useState, type ButtonHTMLAttributes, type HTMLAttributes, type ReactNode } from 'react'
import './soft.css'

export interface SoftSurfaceProps extends HTMLAttributes<HTMLDivElement> {
  variant?: 'elevated' | 'glass' | 'inset'
  children: ReactNode
}

export function SoftSurface({
  variant = 'elevated',
  className = '',
  children,
  ...rest
}: SoftSurfaceProps) {
  const mod = variant === 'elevated' ? '' : ` cf-soft-surface--${variant}`
  return (
    <div className={`cf-soft-surface${mod}${className ? ` ${className}` : ''}`} {...rest}>
      {children}
    </div>
  )
}

export interface SoftButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: 'primary' | 'accent' | 'secondary' | 'ghost' | 'destructive'
}

export function SoftButton({
  variant = 'secondary',
  className = '',
  type = 'button',
  ...rest
}: SoftButtonProps) {
  return (
    <button
      type={type}
      className={`cf-soft-btn cf-soft-btn--${variant}${className ? ` ${className}` : ''}`}
      {...rest}
    />
  )
}

export interface SoftIconButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  round?: boolean
  label: string
}

export function SoftIconButton({
  round = false,
  label,
  className = '',
  type = 'button',
  children,
  ...rest
}: SoftIconButtonProps) {
  return (
    <button
      type={type}
      aria-label={label}
      title={rest.title ?? label}
      className={`cf-soft-icon-btn${round ? ' cf-soft-icon-btn--round' : ''}${className ? ` ${className}` : ''}`}
      {...rest}
    >
      {children}
    </button>
  )
}

export interface SoftToggleProps {
  checked: boolean
  onChange: (next: boolean) => void
  label: string
  disabled?: boolean
}

export function SoftToggle({ checked, onChange, label, disabled = false }: SoftToggleProps) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      disabled={disabled}
      className="cf-soft-toggle"
      onClick={() => onChange(!checked)}
    >
      <span className="cf-soft-toggle__thumb" aria-hidden="true" />
    </button>
  )
}

export interface ProgressRingProps {
  value: number
  size?: number
  label: string
  tone?: 'teal' | 'petrol'
}

export function ProgressRing({
  value,
  size = 56,
  label,
  tone = 'teal',
}: ProgressRingProps) {
  const clamped = Math.max(0, Math.min(100, Math.round(value)))
  const color = tone === 'petrol' ? '#075c66' : '#55b5b7'
  return (
    <div
      className="cf-progress-ring"
      role="img"
      aria-label={label}
      style={{
        width: `${size}px`,
        height: `${size}px`,
        background: `conic-gradient(from -90deg, ${color} 0%, ${color} ${clamped}%, #d5dde1 ${clamped}%, #d5dde1 100%)`,
      }}
    >
      <span className="cf-progress-ring__inner">{clamped}%</span>
    </div>
  )
}

export interface CardMenuItem {
  label: string
  onClick: () => void
  danger?: boolean
}

export function ProjectCardMenu({
  label,
  items,
}: {
  label: string
  items: readonly CardMenuItem[]
}) {
  const [open, setOpen] = useState(false)
  const ref = useRef<HTMLDivElement>(null)

  useEffect(() => {
    if (!open) return
    const onDown = (e: MouseEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false)
    }
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault()
        e.stopPropagation()
        setOpen(false)
      }
    }
    window.addEventListener('mousedown', onDown)
    window.addEventListener('keydown', onKey)
    return () => {
      window.removeEventListener('mousedown', onDown)
      window.removeEventListener('keydown', onKey)
    }
  }, [open])

  return (
    <div className="cf-card-menu-wrap" ref={ref}>
      <SoftIconButton
        round
        label={label}
        aria-haspopup="menu"
        aria-expanded={open}
        onClick={() => setOpen((v) => !v)}
      >
        <svg viewBox="0 0 16 16" width="14" height="14" fill="currentColor" aria-hidden="true">
          <circle cx="3.5" cy="8" r="1.25" />
          <circle cx="8" cy="8" r="1.25" />
          <circle cx="12.5" cy="8" r="1.25" />
        </svg>
      </SoftIconButton>
      {open && (
        <div className="cf-card-menu" role="menu">
          {items.map((item) => (
            <button
              key={item.label}
              type="button"
              role="menuitem"
              className={item.danger ? 'is-danger' : undefined}
              onClick={() => {
                setOpen(false)
                item.onClick()
              }}
            >
              {item.label}
            </button>
          ))}
        </div>
      )}
    </div>
  )
}
