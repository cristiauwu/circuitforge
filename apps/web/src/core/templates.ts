import {
  buildMount,
  COMPONENT_INDEX,
  type Component,
  connectPins,
  createEmptyProject,
  getDefaultParameters,
  type ParamValue,
  type PinEndpoint,
  type Project,
  type Rotation,
} from '@circuitforge/netlist'

export interface CircuitTemplate {
  id: string
  name: string
  summary: string
  difficulty: 'Básico' | 'Intermedio'
  badge: string
  code: string
  notes: string
  project: Project
}

function makePart(
  id: string,
  typeId: string,
  x: number,
  y: number,
  rotation: Rotation = 0,
  overrides: Record<string, ParamValue> = {},
): Component {
  const def = COMPONENT_INDEX.get(typeId)
  if (!def) throw new Error(`Unknown template component type: ${typeId}`)
  return {
    id,
    typeId,
    position: { x, y, rotation },
    pins: def.pins.map((pin) => ({ pinId: pin.id, type: pin.type, netId: null })),
    params: {
      ...getDefaultParameters(typeId),
      ...overrides,
    },
  }
}

function buildEsp32PresentationProject(): Project {
  const components: Component[] = [
    makePart('U1', 'esp32', -192, 0, 0),
    makePart('BB1', 'breadboard', 48, 0, 0),
    makePart('SW1', 'pushbutton', -48, 168, 0, { pressed: false }),
    makePart('R1', 'resistor', 48, 0, 0, { resistance: 220 }),
    makePart('D1', 'led', 48, 0, 0),
    makePart('M1', 'buzzer', 264, 0, 0),
  ]

  let project: Project = {
    ...createEmptyProject('tpl-esp32-protoboard-led-buzzer', 'ESP32 en Protoboard: Botón, LED y Zumbador'),
    components,
    nextComponentSeq: { U: 1, BB: 1, SW: 1, R: 1, D: 1, M: 1 },
  }

  project = {
    ...project,
    mounts: [buildMount(project, 'R1', 'BB1', 'e6', 0)],
  }
  project = {
    ...project,
    mounts: [...(project.mounts ?? []), buildMount(project, 'D1', 'BB1', 'c14', 0)],
  }

  const connections: Array<[PinEndpoint, PinEndpoint]> = [
    // Botón pulsador en GPIO18 con INPUT_PULLUP -> GND
    [
      { componentId: 'U1', pinId: 'GPIO18' },
      { componentId: 'SW1', pinId: 'a' },
    ],
    [
      { componentId: 'SW1', pinId: 'b' },
      { componentId: 'U1', pinId: 'GND' },
    ],
    // LED protegido con resistencia de 220 Ω en GPIO23 -> GND
    [
      { componentId: 'U1', pinId: 'GPIO23' },
      { componentId: 'R1', pinId: 'a' },
    ],
    [
      { componentId: 'R1', pinId: 'b' },
      { componentId: 'D1', pinId: 'anode' },
    ],
    [
      { componentId: 'D1', pinId: 'cathode' },
      { componentId: 'U1', pinId: 'GND' },
    ],
    // Buzzer activo en GPIO19 -> GND
    [
      { componentId: 'U1', pinId: 'GPIO19' },
      { componentId: 'M1', pinId: 'positive' },
    ],
    [
      { componentId: 'M1', pinId: 'negative' },
      { componentId: 'U1', pinId: 'GND' },
    ],
  ]

  for (const [a, b] of connections) {
    project = connectPins(project, a, b)
  }

  return project
}

const ESP32_PRESENTATION_CODE = `// Práctica funcional: ESP32 DevKit + Protoboard + Botón + LED + Zumbador
const int BUTTON_PIN = 18;  // GPIO18 (INPUT_PULLUP) -> Botón -> GND
const int LED_PIN = 23;     // GPIO23 -> Resistencia 220 Ω -> LED -> GND
const int BUZZER_PIN = 19;  // GPIO19 -> Zumbador activo -> GND

void setup() {
  pinMode(BUTTON_PIN, INPUT_PULLUP);
  pinMode(LED_PIN, OUTPUT);
  pinMode(BUZZER_PIN, OUTPUT);
  Serial.begin(115200);
  Serial.println("ESP32 listo: presiona el botón para activar LED y zumbador.");
}

void loop() {
  bool pressed = digitalRead(BUTTON_PIN) == LOW;

  digitalWrite(LED_PIN, pressed ? HIGH : LOW);
  digitalWrite(BUZZER_PIN, pressed ? HIGH : LOW);

  delay(10);
}
`

export const CIRCUIT_TEMPLATES: readonly CircuitTemplate[] = [
  {
    id: 'esp32-protoboard-led-buzzer',
    name: 'ESP32 en Protoboard: Botón, LED y Zumbador',
    summary:
      'Práctica funcional con ESP32 DevKit, protoboard, botón pulsador (GPIO18), LED con resistencia de 220 Ω (GPIO23) y zumbador activo (GPIO19) con código C++ ejecutable.',
    difficulty: 'Básico',
    badge: 'ESP32 · Práctica',
    code: ESP32_PRESENTATION_CODE,
    notes:
      'Pulsa Simular (F5) y haz clic sobre el botón pulsador en la escena 3D para activar el LED y el zumbador desde el código.',
    project: buildEsp32PresentationProject(),
  },
]

export function findCircuitTemplate(id: string): CircuitTemplate | undefined {
  return CIRCUIT_TEMPLATES.find((template) => template.id === id)
}

/** Clona una plantilla con un ID de proyecto nuevo listo para guardar en IndexedDB. */
export function instantiateTemplateProject(template: CircuitTemplate): {
  project: Project
  code: string
  notes: string
} {
  const uniqueId = `proj-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`
  const clonedProject = structuredClone(template.project)
  clonedProject.id = uniqueId
  clonedProject.name = template.name
  return {
    project: clonedProject,
    code: template.code,
    notes: template.notes,
  }
}
