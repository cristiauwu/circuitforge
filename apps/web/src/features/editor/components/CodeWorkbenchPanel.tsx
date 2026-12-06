import type { Component } from '@circuitforge/netlist'
import { type FC, memo, useEffect, useMemo, useRef, useState } from 'react'
import { useNexoSession } from '@/features/nexo/session'
import { useSimulationStore } from '@/features/simulation/useSimulationStore'
import { highlightCpp } from './cppHighlight'

export interface CodeWorkbenchPanelProps {
  readonly components: readonly Component[]
  readonly isExpanded: boolean
  readonly isCollapsed: boolean
  readonly onToggleExpand: () => void
  readonly isSimRunning?: boolean | undefined
  readonly simError?: string | null | undefined
  readonly onToggleSim?: (() => void) | undefined
  readonly setMessage: (msg: string) => void
}

export function ExpandIcon() {
  return (
    <svg viewBox="0 0 16 16" width="13" height="13" fill="none" stroke="currentColor" strokeWidth="1.6" aria-hidden="true">
      <path d="M5.5 2.5H2.5v3M10.5 2.5h3v3M5.5 13.5H2.5v-3M10.5 13.5h3v-3" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  )
}

function CopyIcon({ copied }: { copied: boolean }) {
  if (copied) {
    return (
      <svg viewBox="0 0 16 16" width="13" height="13" fill="none" stroke="var(--cf-accent, #075c66)" strokeWidth="2" aria-hidden="true">
        <path d="M3.5 8.5 6.5 11.5 12.5 4.5" strokeLinecap="round" strokeLinejoin="round" />
      </svg>
    )
  }
  return (
    <svg viewBox="0 0 16 16" width="13" height="13" fill="none" stroke="currentColor" strokeWidth="1.6" aria-hidden="true">
      <rect x="5.5" y="5.5" width="8" height="8" rx="1.5" />
      <path d="M10.5 5.5V3.5a1 1 0 0 0-1-1h-6a1 1 0 0 0-1 1v6a1 1 0 0 0 1 1h2" />
    </svg>
  )
}

const CodeWorkbenchPanelComponent: FC<CodeWorkbenchPanelProps> = ({
  components,
  isExpanded,
  isCollapsed,
  onToggleExpand,
  isSimRunning,
  simError,
  onToggleSim,
  setMessage,
}) => {
  const code = useNexoSession((s) => s.code)
  const setCode = useNexoSession((s) => s.setCode)
  const storeSerialLines = useSimulationStore((s) => s.serialLines)
  const compileErrors = useSimulationStore((s) => s.compileErrors)
  const verifyCode = useSimulationStore((s) => s.verifyCode)

  const [copied, setCopied] = useState(false)
  const [codeWarning, setCodeWarning] = useState<string | null>(null)
  const [serialVisible, setSerialVisible] = useState(false)
  const [serialPhase, setSerialPhase] = useState<'idle' | 'uploading' | 'running'>('idle')
  const linesRef = useRef<HTMLPreElement>(null)
  const highlightRef = useRef<HTMLPreElement>(null)

  const serialLines = useMemo(() => {
    if (compileErrors.length > 0) {
      return compileErrors.map((e) => `[COMPILACIÓN L${e.line}] ${e.message}`)
    }
    if (simError) return [...storeSerialLines, `[ERROR] ${simError}`]
    return [...storeSerialLines]
  }, [compileErrors, simError, storeSerialLines])

  useEffect(() => {
    if (compileErrors.length > 0) {
      setSerialVisible(true)
      setSerialPhase('idle')
      return
    }
    if (!isSimRunning) {
      setSerialPhase('idle')
      return
    }
    setSerialVisible(true)
    setSerialPhase('running')
  }, [compileErrors.length, isSimRunning])

  const codeLineCount = useMemo(() => Math.max(8, code.split('\n').length), [code])

  const handleCopyCode = async () => {
    try {
      await navigator.clipboard.writeText(code)
      setCopied(true)
      window.setTimeout(() => setCopied(false), 1400)
    } catch {
      setMessage('No se pudo copiar el código.')
    }
  }

  return (
    <section
      className={`cf-insp-try${isExpanded ? ' is-expanded' : ''}${isCollapsed ? ' is-collapsed' : ''}`}
      aria-label="Probar componentes y monitor serial"
    >
      <div className="cf-insp-try-head">
        <span className="cf-insp-try-title">Probar componentes</span>
        <div className="cf-insp-try-actions">
          <button
            type="button"
            className="cf-insp-icon-btn"
            aria-label={isExpanded ? 'Restaurar editor' : 'Expandir editor'}
            title={isExpanded ? 'Restaurar' : 'Expandir'}
            onClick={onToggleExpand}
          >
            <ExpandIcon />
          </button>
          <button
            type="button"
            className="cf-insp-icon-btn"
            aria-label="Verificar código C++"
            title="Verificar sintaxis del código"
            onClick={() => {
              const res = verifyCode(code)
              if (res.ok) {
                setCodeWarning(null)
                setMessage('Código C++ verificado sin errores de sintaxis.')
              } else {
                const errMsg = `Línea ${res.errors[0]?.line ?? 1}: ${res.errors[0]?.message ?? 'Error de compilación'}`
                setCodeWarning(errMsg)
                setMessage(errMsg)
              }
            }}
          >
            ✓
          </button>
          <button
            type="button"
            className="cf-insp-icon-btn"
            aria-label="Cargar código a dispositivo físico USB"
            title="Cargar a placa física (USB / Web Serial)"
            onClick={() => {
              const mcu = components.find((c) => c.typeId === 'esp32' || c.typeId === 'arduino_uno')
              const mcuTypeId = mcu?.typeId ?? 'esp32'
              void import('@/features/hardware/hardwareUpload').then(({ uploadFirmwareToHardware }) =>
                uploadFirmwareToHardware({
                  mcuTypeId,
                  code,
                  onProgress: (_stage, msg) => setMessage(msg),
                }).then((res) => {
                  setCodeWarning(res.ok ? null : res.message)
                  setMessage(res.message)
                }),
              )
            }}
          >
            ⇪
          </button>
          <button
            type="button"
            className="cf-insp-icon-btn"
            aria-label="Copiar código"
            title="Copiar código"
            onClick={() => void handleCopyCode()}
          >
            <CopyIcon copied={copied} />
          </button>
          {onToggleSim && (
            <button
              type="button"
              className={`cf-play-orange${isSimRunning ? ' is-running' : ''}`}
              onClick={() => {
                if (!isSimRunning && !code.trim()) {
                  const msg = 'Falta código para compilación. Escribe un sketch antes de ejecutar.'
                  setCodeWarning(msg)
                  setMessage(msg)
                  return
                }
                setCodeWarning(null)
                onToggleSim()
              }}
              aria-pressed={isSimRunning}
              aria-label={isSimRunning ? 'Detener programa' : 'Cargar y ejecutar en ESP32'}
              title={isSimRunning ? 'Detener (F5)' : 'Cargar código y ejecutar (F5)'}
            >
              {isSimRunning ? '■' : '▶'}
            </button>
          )}
        </div>
      </div>

      {codeWarning && (
        <div className="cf-insp-code-alert" role="alert">
          {codeWarning}
        </div>
      )}

      <div className="cf-insp-code-wrap">
        <pre ref={linesRef} className="cf-insp-lines" aria-hidden="true" style={{ margin: 0 }}>
          {Array.from({ length: codeLineCount }, (_, idx) => idx + 1).join('\n')}
        </pre>
        <div className="cf-insp-code-stage">
          <pre ref={highlightRef} className="cf-insp-highlight" aria-hidden="true">
            {highlightCpp(code)}
            {code.endsWith('\n') ? ' ' : ''}
          </pre>
          <textarea
            className="cf-insp-textarea"
            aria-label="Código para probar componentes en ESP32"
            value={code}
            onScroll={(e) => {
              if (linesRef.current) linesRef.current.scrollTop = e.currentTarget.scrollTop
              if (highlightRef.current) {
                highlightRef.current.scrollTop = e.currentTarget.scrollTop
                highlightRef.current.scrollLeft = e.currentTarget.scrollLeft
              }
            }}
            onChange={(e) => {
              useNexoSession.getState().continueWork()
              if (codeWarning && e.target.value.trim()) setCodeWarning(null)
              setCode(e.target.value)
            }}
            spellCheck={false}
          />
        </div>
      </div>

      {serialVisible && (
        <section className="cf-insp-serial" aria-label="Monitor serie">
          <div className="cf-insp-serial-head">
            <span className="cf-insp-serial-status">
              <span
                className={`cf-insp-serial-dot${serialPhase === 'uploading' ? ' is-uploading' : serialPhase === 'running' ? ' is-running' : ''}`}
                aria-hidden="true"
              />
              <span>
                Monitor serie ·{' '}
                {serialPhase === 'uploading'
                  ? 'Subiendo'
                  : serialPhase === 'running'
                    ? 'En marcha'
                    : 'Detenido'}
              </span>
            </span>
            <button
              type="button"
              className="cf-insp-icon-btn"
              style={{ width: '20px', height: '20px', fontSize: '11px' }}
              aria-label="Cerrar monitor serie"
              onClick={() => setSerialVisible(false)}
            >
              ✕
            </button>
          </div>
          <pre className="cf-insp-serial-log" role="log" aria-live="polite" style={{ margin: 0 }}>
            {serialLines.join('\n')}
          </pre>
        </section>
      )}
    </section>
  )
}

export const CodeWorkbenchPanel = memo(CodeWorkbenchPanelComponent)
