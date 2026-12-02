import { create } from 'zustand'

export type LessonCategory = 'Básico' | 'Sensores' | 'Motores' | 'IoT'

export interface LabLesson {
  id: string
  number: number
  title: string
  category: LessonCategory
  templateId: string
  description: string
  code: string
  serialLines: readonly string[]
}

export const LAB_LESSONS: readonly LabLesson[] = [
  {
    id: 'led-blink',
    number: 1,
    title: 'LED Blink con resistencia',
    category: 'Básico',
    templateId: 'esp32-protoboard-led-buzzer',
    description:
      'Enciende y apaga un LED protegido por una resistencia de 220 Ω usando un pin GPIO (pin de entrada y salida digital).',
    code: `// Lección 1: LED Blink en pin 13
const int LED_PIN = 13;

void setup() {
  pinMode(LED_PIN, OUTPUT);
  Serial.begin(9600);
  Serial.println("Iniciando LED Blink...");
}

void loop() {
  digitalWrite(LED_PIN, HIGH);
  Serial.println("LED: ENCENDIDO (5.00 V)");
  delay(500);
  digitalWrite(LED_PIN, LOW);
  Serial.println("LED: APAGADO (0.00 V)");
  delay(500);
}`,
    serialLines: [
      '[INFO] Iniciando LED Blink...',
      '[DATA] LED: ENCENDIDO (5.00 V · 13.6 mA)',
      '[DATA] LED: APAGADO (0.00 V · 0.0 mA)',
      '[OK] Criterio cumplido: corriente segura < 20 mA',
    ],
  },
  {
    id: 'voltage-divider',
    number: 2,
    title: 'Divisor de tensión 12 V',
    category: 'Básico',
    templateId: 'esp32-protoboard-led-buzzer',
    description:
      'Reduce 12 V a 6.00 V estables usando dos resistencias iguales en serie y verifica el resultado en SPICE (simulador eléctrico).',
    code: `// Lección 2: Lectura de divisor resistivo
const int SENSOR_PIN = A0;

void setup() {
  Serial.begin(9600);
  Serial.println("Midiendo nodo intermedio...");
}

void loop() {
  int raw = analogRead(SENSOR_PIN);
  float volts = (raw / 1023.0) * 12.0;
  Serial.print("Vout = ");
  Serial.println(volts);
  delay(800);
}`,
    serialLines: [
      '[INFO] Midiendo nodo intermedio...',
      '[DATA] Vout = 6.00 V (R1=1kΩ, R2=1kΩ)',
      '[OK] Criterio cumplido: caída simétrica 50%',
    ],
  },
  {
    id: 'ldr-sensor',
    number: 3,
    title: 'Sensor de luz LDR',
    category: 'Sensores',
    templateId: 'sensor-divider-ldr',
    description:
      'Convierte cambios de iluminación ambiental en voltaje analógico usando una fotorresistencia LDR.',
    code: `// Lección 3: Lectura analógica de LDR
const int LDR_PIN = A1;

void setup() {
  Serial.begin(9600);
  Serial.println("Calibrando sensor LDR...");
}

void loop() {
  int luxRaw = analogRead(LDR_PIN);
  Serial.print("Luminosidad raw: ");
  Serial.println(luxRaw);
  delay(600);
}`,
    serialLines: [
      '[INFO] Calibrando sensor LDR...',
      '[DATA] Luminosidad raw: 642 (3.14 V)',
      '[OK] Criterio cumplido: lectura analógica estable',
    ],
  },
  {
    id: 'relay-spdt',
    number: 4,
    title: 'Conmutación con Relé SPDT',
    category: 'Motores',
    templateId: 'relay-spdt-switch',
    description:
      'Activa una carga independiente mediante un relé SPDT (interruptor de un polo y dos posiciones) y validación ERC (reglas eléctricas).',
    code: `// Lección 4: Control de Relé SPDT
const int RELAY_PIN = 7;

void setup() {
  pinMode(RELAY_PIN, OUTPUT);
  Serial.begin(9600);
}

void loop() {
  digitalWrite(RELAY_PIN, HIGH);
  Serial.println("Relé activado -> contacto NO cerrado");
  delay(1000);
}`,
    serialLines: [
      '[INFO] Energizando bobina del relé...',
      '[DATA] Relé activado -> contacto NO cerrado',
      '[OK] ERC: sin cortocircuitos en carga',
    ],
  },
  {
    id: 'esp32-gpio',
    number: 5,
    title: 'Pulso PWM en ESP32',
    category: 'IoT',
    templateId: 'esp32-protoboard-led-buzzer',
    description:
      'Genera una señal PWM (modulación por ancho de pulso) segura a 3.3 V para variar la intensidad de un LED.',
    code: `// Lección 5: Señal PWM en ESP32
const int PWM_PIN = 2;

void setup() {
  Serial.begin(115200);
  Serial.println("ESP32 listo · PWM 3.3V");
}

void loop() {
  analogWrite(PWM_PIN, 128);
  Serial.println("Ciclo de trabajo: 50%");
  delay(500);
}`,
    serialLines: [
      '[INFO] ESP32 listo · PWM 3.3V',
      '[DATA] Ciclo de trabajo: 50% (1.65 V promedio)',
      '[OK] Criterio cumplido: salida estable',
    ],
  },
] as const

const PROGRESS_STORAGE_KEY = 'cf_lab_progress_v1'

interface ProgressState {
  activeLessonId: string
  inProgressIds: string[]
  completedIds: string[]
  setActiveLesson: (id: string) => void
  markCompleted: (id: string) => void
}

function readStoredProgress(): { inProgressIds: string[]; completedIds: string[] } {
  try {
    if (typeof window === 'undefined' || !window.localStorage) {
      return { inProgressIds: [], completedIds: [] }
    }
    const raw = window.localStorage.getItem(PROGRESS_STORAGE_KEY)
    if (!raw) return { inProgressIds: [], completedIds: [] }
    const parsed = JSON.parse(raw) as { inProgressIds?: string[]; completedIds?: string[] }
    return {
      inProgressIds: Array.isArray(parsed.inProgressIds) ? parsed.inProgressIds : [],
      completedIds: Array.isArray(parsed.completedIds) ? parsed.completedIds : [],
    }
  } catch {
    return { inProgressIds: [], completedIds: [] }
  }
}

function persistProgress(inProgressIds: string[], completedIds: string[]) {
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      window.localStorage.setItem(
        PROGRESS_STORAGE_KEY,
        JSON.stringify({ inProgressIds, completedIds }),
      )
    }
  } catch {
    // noop
  }
}

const initial = readStoredProgress()

export const useProgressStore = create<ProgressState>((set) => ({
  activeLessonId: LAB_LESSONS[0]?.id ?? 'led-blink',
  inProgressIds: initial.inProgressIds,
  completedIds: initial.completedIds,
  setActiveLesson: (id) =>
    set((state) => {
      const nextInProgress = state.inProgressIds.includes(id)
        ? state.inProgressIds
        : [...state.inProgressIds, id]
      persistProgress(nextInProgress, state.completedIds)
      return { activeLessonId: id, inProgressIds: nextInProgress }
    }),
  markCompleted: (id) =>
    set((state) => {
      const nextCompleted = state.completedIds.includes(id)
        ? state.completedIds
        : [...state.completedIds, id]
      persistProgress(state.inProgressIds, nextCompleted)
      return { completedIds: nextCompleted }
    }),
}))
