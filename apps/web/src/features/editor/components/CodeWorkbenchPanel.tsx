import type { Component } from '@circuitforge/netlist'
import { Check, CheckCheck, Copy, Maximize2, Minimize2, Play, Square, Upload } from 'lucide-react'
import { motion } from 'motion/react'
import { type FC, memo, useEffect, useMemo, useRef, useState } from 'react'
import { EngineeringTooltip } from '@/components/ui/EngineeringTooltip'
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

export function ExpandIcon({ expanded = false }: { expanded?: boolean }) {
  return expanded ? (
    <Minimize2 className="h-3.5 w-3.5" strokeWidth={1.85} aria-hidden="true" />
  ) : (
    <Maximize2 className="h-3.5 w-3.5" strokeWidth={1.85} aria-hidden="true" />
  )
}

function CopyIcon({ copied }: { copied: boolean }) {
  return copied ? (
    <Check className="h-3.5 w-3.5 text-[var(--cf-accent,#075c66)]" strokeWidth={2.2} aria-hidden="true" />
  ) : (
    <Copy className="h-3.5 w-3.5" strokeWidth={1.75} aria-hidden="true" />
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
      className={`cf-insp-try${isExpanded ? ' is-expanded' : ''}${isCollapsed ? ' is-collapsed' : ''}${isSimRunning ? ' is-sim-running' : ''}`}
      aria-label="Probar componentes y monitor serial"
    >
      <div className="cf-insp-try-head">
        <span className="cf-insp-try-title inline-flex items-center gap-2">
          <span>Probar componentes</span>
          {isSimRunning && (
            <motion.span
              aria-label="Simulación en ejecución"
              className="inline-flex items-center gap-1 rounded-full bg-[var(--cf-success-bg,#e7f6f0)] px-2 py-0.5 text-[10px] font-bold tracking-normal text-[var(--cf-success-ink,#065f46)]"
              initial={{ opacity: 0, scale: 0.9 }}
              animate={{ opacity: 1, scale: 1 }}
            >
              <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-[var(--cf-success,#10b981)]" />
              <span>EN VIVO</span>
            </motion.span>
          )}
        </span>
        <div className="cf-insp-try-actions">
          <EngineeringTooltip label={isExpanded ? 'Restaurar editor' : 'Expandir editor'}>
            <button
              type="button"
              className="cf-insp-icon-btn"
              aria-label={isExpanded ? 'Restaurar editor' : 'Expandir editor'}
              onClick={onToggleExpand}
            >
              <ExpandIcon expanded={isExpanded} />
            </button>
          </EngineeringTooltip>
          <EngineeringTooltip label="Verificar sintaxis C++">
            <button
              type="button"
              className="cf-insp-icon-btn"
              aria-label="Verificar código C++"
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
              <CheckCheck className="h-3.5 w-3.5" strokeWidth={1.85} aria-hidden="true" />
            </button>
          </EngineeringTooltip>
          <EngineeringTooltip label="Cargar a placa USB">
            <button
              type="button"
              className="cf-insp-icon-btn"
              aria-label="Cargar código a dispositivo físico USB"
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
              <Upload className="h-3.5 w-3.5" strokeWidth={1.85} aria-hidden="true" />
            </button>
          </EngineeringTooltip>
          <EngineeringTooltip label={copied ? 'Copiado' : 'Copiar código'}>
            <button
              type="button"
              className="cf-insp-icon-btn"
              aria-label="Copiar código"
              onClick={() => void handleCopyCode()}
            >
              <CopyIcon copied={copied} />
            </button>
          </EngineeringTooltip>
          {onToggleSim && (
            <EngineeringTooltip
              label={isSimRunning ? 'Detener simulación' : 'Compilar y simular'}
              shortcut="F5"
            >
              <button
                type="button"
                className={`cf-play-orange inline-flex items-center justify-center${isSimRunning ? ' is-running' : ''}`}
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
              >
                {isSimRunning ? (
                  <Square className="h-3 w-3 fill-current" aria-hidden="true" />
                ) : (
                  <Play className="h-3 w-3 fill-current translate-x-[0.5px]" aria-hidden="true" />
                )}
              </button>
            </EngineeringTooltip>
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
