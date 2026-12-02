/**
 * Base de carga de firmware a microcontroladores físicos (Web Serial + puente local Arduino CLI / esptool).
 *
 * Diferencia explícitamente entre Simulación virtual y Carga física:
 * nunca reporta una carga exitosa si no se ha compilado y transmitido el firmware real.
 */

import { getBoardPinout } from '@circuitforge/netlist'
import { compileArduinoSketch } from '@/features/simulation/runtime/arduinoRuntime'

export type UploadStage =
  | 'idle'
  | 'checking_browser'
  | 'selecting_port'
  | 'compiling'
  | 'flashing'
  | 'done'
  | 'error'

export interface HardwareUploadResult {
  readonly ok: boolean
  readonly stage: UploadStage
  readonly message: string
  readonly portInfo?: { usbVendorId?: number; usbProductId?: number }
  readonly requiresLocalBridge?: boolean
}

interface SerialPortLike {
  getInfo?: () => { usbVendorId?: number; usbProductId?: number }
  open: (options: { baudRate: number }) => Promise<void>
  close: () => Promise<void>
}

interface NavigatorWithSerial {
  serial?: {
    requestPort: (options?: { filters?: Array<{ usbVendorId: number }> }) => Promise<SerialPortLike>
  }
}

const KNOWN_USB_FILTERS = [
  { usbVendorId: 0x10c4 }, // Silicon Labs CP210x (ESP32 DevKit)
  { usbVendorId: 0x1a86 }, // WCH CH340 (ESP32 / Arduino clones)
  { usbVendorId: 0x303a }, // Espressif USB JTAG/Serial
  { usbVendorId: 0x2341 }, // Arduino SA
]

export function isWebSerialSupported(): boolean {
  return typeof navigator !== 'undefined' && 'serial' in navigator
}

export function getBoardFqbn(mcuTypeId: string): string | null {
  if (mcuTypeId === 'esp32') return 'esp32:esp32:esp32'
  if (mcuTypeId === 'arduino_uno') return 'arduino:avr:uno'
  return null
}

export async function uploadFirmwareToHardware(options: {
  mcuTypeId: string
  code: string
  bridgeUrl?: string
  onProgress?: (stage: UploadStage, message: string) => void
}): Promise<HardwareUploadResult> {
  const { mcuTypeId, code, bridgeUrl = 'http://127.0.0.1:4180/api/flash', onProgress } = options

  onProgress?.('checking_browser', 'Verificando compatibilidad con Web Serial...')
  const board = getBoardPinout(mcuTypeId)
  const fqbn = getBoardFqbn(mcuTypeId)
  if (!board || !fqbn) {
    return {
      ok: false,
      stage: 'error',
      message: `La placa "${mcuTypeId}" no tiene perfil de carga física configurado.`,
    }
  }

  onProgress?.('compiling', `Verificando sintaxis para ${board.boardName} (${fqbn})...`)
  const compiled = compileArduinoSketch(code)
  if (!compiled.ok) {
    const first = compiled.errors[0]
    return {
      ok: false,
      stage: 'error',
      message: `Error de compilación (Línea ${first?.line ?? 1}): ${first?.message ?? 'código inválido'}.`,
    }
  }

  if (!isWebSerialSupported()) {
    return {
      ok: false,
      stage: 'error',
      message:
        'Este navegador no soporta Web Serial API. Usa Chrome o Edge de escritorio sobre HTTPS/localhost para seleccionar un puerto USB.',
    }
  }

  onProgress?.('selecting_port', 'Selecciona el puerto USB del microcontrolador...')
  let port: SerialPortLike | undefined
  try {
    const nav = navigator as unknown as NavigatorWithSerial
    port = await nav.serial?.requestPort({ filters: KNOWN_USB_FILTERS })
    if (!port) throw new Error('Sin puerto seleccionado')
  } catch {
    return {
      ok: false,
      stage: 'error',
      message: 'Selección de puerto USB cancelada o sin permisos.',
    }
  }

  const info = port.getInfo?.() ?? {}

  onProgress?.('flashing', `Conectando con puente local de compilación (${fqbn})...`)
  try {
    const res = await fetch(bridgeUrl, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ fqbn, code, usbInfo: info }),
    })
    if (!res.ok) {
      const errText = await res.text()
      return {
        ok: false,
        stage: 'error',
        portInfo: info,
        message: errText || `El puente local respondió con estado ${res.status}.`,
      }
    }
    onProgress?.('done', `Firmware cargado correctamente en ${board.boardName}.`)
    return {
      ok: true,
      stage: 'done',
      portInfo: info,
      message: `Firmware compilado y transmitido a ${board.boardName}.`,
    }
  } catch {
    return {
      ok: false,
      stage: 'error',
      portInfo: info,
      requiresLocalBridge: true,
      message:
        'Puerto USB detectado, pero no se encontró el servicio local de compilación/flasheo (arduino-cli / esptool en 127.0.0.1:4180). La carga física requiere compilación binaria real.',
    }
  }
}
