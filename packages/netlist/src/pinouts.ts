/**
 * Mapa centralizado de pinout real y capacidades eléctricas para placas MCU
 * y terminales de componentes funcionales (fuente única de verdad).
 */

export type McuPinKind = 'gpio' | 'power' | 'ground' | 'analog' | 'reset' | 'special'
export type McuPinDirection = 'input' | 'output' | 'bidirectional'

export interface PinVoltageRange {
  readonly min: number
  readonly max: number
  readonly nominal: number
}

export interface MicrocontrollerPin {
  readonly id: string
  readonly name: string
  readonly gpioNumber?: number
  readonly type: McuPinKind
  readonly capabilities: readonly string[]
  readonly direction: McuPinDirection
  readonly voltage: PinVoltageRange
  readonly maxCurrentMa?: number
  readonly inputOnly?: boolean
  readonly strapping?: boolean
  readonly reserved?: boolean
  readonly supportsPullup?: boolean
  readonly supportsPwm?: boolean
  readonly adcChannel?: string
  readonly restrictions?: readonly string[]
}

export interface BoardPinoutSpec {
  readonly typeId: string
  readonly boardName: string
  readonly moduleName: string
  readonly logicVoltage: number
  readonly maxGpioCurrentMa: number
  readonly pins: readonly MicrocontrollerPin[]
}

const V33: PinVoltageRange = Object.freeze({ min: 0, max: 3.3, nominal: 3.3 })
const V50: PinVoltageRange = Object.freeze({ min: 0, max: 5.0, nominal: 5.0 })
const V_IN: PinVoltageRange = Object.freeze({ min: 4.5, max: 12.0, nominal: 5.0 })
const V_GND: PinVoltageRange = Object.freeze({ min: 0, max: 0, nominal: 0 })

function espGpio(
  id: string,
  gpioNumber: number,
  capabilities: readonly string[],
  options: {
    inputOnly?: boolean
    strapping?: boolean
    supportsPwm?: boolean
    supportsPullup?: boolean
    adcChannel?: string
    restrictions?: readonly string[]
  } = {},
): MicrocontrollerPin {
  const inputOnly = options.inputOnly ?? false
  return Object.freeze({
    id,
    name: `GPIO ${gpioNumber}`,
    gpioNumber,
    type: inputOnly ? 'analog' : 'gpio',
    capabilities: Object.freeze([...capabilities]),
    direction: inputOnly ? 'input' : 'bidirectional',
    voltage: V33,
    maxCurrentMa: inputOnly ? 0 : 40,
    inputOnly,
    strapping: options.strapping ?? false,
    supportsPwm: options.supportsPwm ?? !inputOnly,
    supportsPullup: options.supportsPullup ?? !inputOnly,
    ...(options.adcChannel ? { adcChannel: options.adcChannel } : {}),
    ...(options.restrictions?.length ? { restrictions: Object.freeze([...options.restrictions]) } : {}),
  })
}

export const ESP32_DEVKIT_PINOUT: BoardPinoutSpec = Object.freeze({
  typeId: 'esp32',
  boardName: 'ESP32 DevKit V4',
  moduleName: 'ESP-WROOM-32',
  logicVoltage: 3.3,
  maxGpioCurrentMa: 40,
  pins: Object.freeze([
    Object.freeze({
      id: '3V3',
      name: '3V3',
      type: 'power',
      capabilities: Object.freeze(['Salida regulada 3.3 V']),
      direction: 'output',
      voltage: V33,
      maxCurrentMa: 500,
      restrictions: Object.freeze(['No conectar directamente a GND.']),
    }),
    Object.freeze({
      id: '5V',
      name: 'VIN / 5V',
      type: 'power',
      capabilities: Object.freeze(['Alimentación 5 V USB / entrada regulador']),
      direction: 'bidirectional',
      voltage: V_IN,
      maxCurrentMa: 800,
      restrictions: Object.freeze(['No conectar a pines de 3.3 V ni directamente a GND.']),
    }),
    Object.freeze({
      id: 'EN',
      name: 'EN (Reset)',
      type: 'reset',
      capabilities: Object.freeze(['Habilitación / Reset activo en LOW']),
      direction: 'input',
      voltage: V33,
      restrictions: Object.freeze(['Pin de control de arranque; mantener en HIGH para operar.']),
    }),
    Object.freeze({
      id: 'GND',
      name: 'GND',
      type: 'ground',
      capabilities: Object.freeze(['Tierra común', 'Referencia eléctrica de 0 V']),
      direction: 'bidirectional',
      voltage: V_GND,
    }),
    espGpio('GPIO2', 2, ['GPIO', 'Entrada digital', 'Salida digital', 'PWM', 'ADC2_CH2', 'LED integrado'], {
      strapping: true,
      adcChannel: 'ADC2_CH2',
      restrictions: Object.freeze(['Pin strapping de arranque; evitar pull-up fuerte durante boot.']),
    }),
    espGpio('GPIO4', 4, ['GPIO', 'Entrada digital', 'Salida digital', 'PWM', 'ADC2_CH0', 'Touch0'], {
      adcChannel: 'ADC2_CH0',
    }),
    espGpio('GPIO5', 5, ['GPIO', 'Entrada digital', 'Salida digital', 'PWM', 'VSPI CS'], {
      strapping: true,
      restrictions: Object.freeze(['Pin strapping; emite pulso PWM breve al arrancar.']),
    }),
    espGpio('GPIO13', 13, ['GPIO', 'Entrada digital', 'Salida digital', 'PWM', 'HSPI MOSI', 'ADC2_CH4'], {
      adcChannel: 'ADC2_CH4',
    }),
    espGpio('GPIO14', 14, ['GPIO', 'Entrada digital', 'Salida digital', 'PWM', 'HSPI CLK', 'ADC2_CH6'], {
      adcChannel: 'ADC2_CH6',
    }),
    espGpio('GPIO18', 18, ['GPIO', 'Entrada digital', 'Salida digital', 'PWM', 'VSPI SCK', 'Interrupciones']),
    espGpio('GPIO19', 19, ['GPIO', 'Entrada digital', 'Salida digital', 'PWM', 'VSPI MISO', 'Interrupciones']),
    espGpio('GPIO21', 21, ['GPIO', 'Entrada digital', 'Salida digital', 'PWM', 'I2C SDA']),
    espGpio('GPIO22', 22, ['GPIO', 'Entrada digital', 'Salida digital', 'PWM', 'I2C SCL']),
    espGpio('GPIO23', 23, ['GPIO', 'Entrada digital', 'Salida digital', 'PWM', 'VSPI MOSI', 'Interrupciones']),
    espGpio('GPIO25', 25, ['GPIO', 'Entrada digital', 'Salida digital', 'PWM', 'DAC1', 'ADC2_CH8'], {
      adcChannel: 'ADC2_CH8',
    }),
    espGpio('GPIO26', 26, ['GPIO', 'Entrada digital', 'Salida digital', 'PWM', 'DAC2', 'ADC2_CH9'], {
      adcChannel: 'ADC2_CH9',
    }),
    espGpio('GPIO27', 27, ['GPIO', 'Entrada digital', 'Salida digital', 'PWM', 'ADC2_CH7'], {
      adcChannel: 'ADC2_CH7',
    }),
    espGpio('GPIO32', 32, ['GPIO', 'Entrada digital', 'Salida digital', 'PWM', 'ADC1_CH4'], {
      adcChannel: 'ADC1_CH4',
    }),
    espGpio('GPIO33', 33, ['GPIO', 'Entrada digital', 'Salida digital', 'PWM', 'ADC1_CH5'], {
      adcChannel: 'ADC1_CH5',
    }),
    espGpio('GPIO34', 34, ['Entrada digital', 'ADC1_CH6', 'Solo entrada'], {
      inputOnly: true,
      adcChannel: 'ADC1_CH6',
      restrictions: Object.freeze(['Solo entrada: no admite salida digital ni pull-up/pull-down interno.']),
    }),
    espGpio('GPIO35', 35, ['Entrada digital', 'ADC1_CH7', 'Solo entrada'], {
      inputOnly: true,
      adcChannel: 'ADC1_CH7',
      restrictions: Object.freeze(['Solo entrada: no admite salida digital ni pull-up/pull-down interno.']),
    }),
  ]),
})

function unoDigital(
  id: string,
  gpioNumber: number,
  capabilities: readonly string[],
  supportsPwm = false,
  restrictions?: readonly string[],
): MicrocontrollerPin {
  return Object.freeze({
    id,
    name: `${id} (Digital ${gpioNumber})`,
    gpioNumber,
    type: 'gpio',
    capabilities: Object.freeze([...capabilities]),
    direction: 'bidirectional',
    voltage: V50,
    maxCurrentMa: 20,
    supportsPwm,
    supportsPullup: true,
    ...(restrictions?.length ? { restrictions: Object.freeze([...restrictions]) } : {}),
  })
}

export const ARDUINO_UNO_PINOUT: BoardPinoutSpec = Object.freeze({
  typeId: 'arduino_uno',
  boardName: 'Arduino Uno R3',
  moduleName: 'ATmega328P',
  logicVoltage: 5.0,
  maxGpioCurrentMa: 20,
  pins: Object.freeze([
    Object.freeze({
      id: '5V',
      name: '5V',
      type: 'power',
      capabilities: Object.freeze(['Salida regulada 5 V']),
      direction: 'output',
      voltage: V50,
      maxCurrentMa: 500,
      restrictions: Object.freeze(['No conectar directamente a GND.']),
    }),
    Object.freeze({
      id: 'GND',
      name: 'GND',
      type: 'ground',
      capabilities: Object.freeze(['Tierra común', 'Referencia de 0 V']),
      direction: 'bidirectional',
      voltage: V_GND,
    }),
    unoDigital('D13', 13, ['GPIO', 'Entrada/Salida digital', 'SPI SCK', 'LED integrado']),
    unoDigital('D9', 9, ['GPIO', 'Entrada/Salida digital', 'PWM (~)'], true),
    Object.freeze({
      id: 'A0',
      name: 'A0 (ADC0)',
      gpioNumber: 14,
      type: 'analog',
      capabilities: Object.freeze(['Entrada analógica 10-bit', 'GPIO digital']),
      direction: 'bidirectional',
      voltage: V50,
      maxCurrentMa: 20,
      supportsPullup: true,
      adcChannel: 'ADC0',
    }),
    Object.freeze({
      id: 'SDA',
      name: 'A4 / SDA',
      gpioNumber: 18,
      type: 'special',
      capabilities: Object.freeze(['I2C SDA', 'Entrada analógica ADC4', 'GPIO']),
      direction: 'bidirectional',
      voltage: V50,
      maxCurrentMa: 20,
      supportsPullup: true,
    }),
    Object.freeze({
      id: 'SCL',
      name: 'A5 / SCL',
      gpioNumber: 19,
      type: 'special',
      capabilities: Object.freeze(['I2C SCL', 'Entrada analógica ADC5', 'GPIO']),
      direction: 'bidirectional',
      voltage: V50,
      maxCurrentMa: 20,
      supportsPullup: true,
    }),
    unoDigital('TX', 1, ['UART TX', 'GPIO'], false, ['Compartido con USB serie; evitar uso simultáneo con Serial.']),
    unoDigital('RX', 0, ['UART RX', 'GPIO'], false, ['Compartido con USB serie; evitar uso simultáneo con Serial.']),
  ]),
})

const BOARD_PINOUTS: ReadonlyMap<string, BoardPinoutSpec> = new Map([
  [ESP32_DEVKIT_PINOUT.typeId, ESP32_DEVKIT_PINOUT],
  [ARDUINO_UNO_PINOUT.typeId, ARDUINO_UNO_PINOUT],
])

export function getBoardPinout(typeId: string): BoardPinoutSpec | undefined {
  return BOARD_PINOUTS.get(typeId)
}

export function getMcuPinSpec(typeId: string, pinId: string): MicrocontrollerPin | undefined {
  const board = BOARD_PINOUTS.get(typeId)
  if (!board) return undefined
  const direct = board.pins.find((p) => p.id === pinId)
  if (direct) return direct
  const numeric = pinId.match(/^(?:GPIO|D)?(\d+)$/i)?.[1]
  if (!numeric) return undefined
  const gpioNum = Number(numeric)
  return board.pins.find((p) => p.gpioNumber === gpioNum)
}

/** Resuelve el identificador canónico de pin en el netlist a partir de un número GPIO de Arduino/ESP32. */
export function resolveMcuPinIdByGpio(typeId: string, gpioNumber: number): string | undefined {
  const board = BOARD_PINOUTS.get(typeId)
  return board?.pins.find((p) => p.gpioNumber === gpioNumber)?.id
}
