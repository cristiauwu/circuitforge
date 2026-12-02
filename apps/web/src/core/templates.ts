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
    makePart('R1', 'resistor', 48, 0, 0, { resistance: 220 }),
    makePart('D1', 'led', 48, 0, 0),
    makePart('M1', 'buzzer', 264, 0, 0),
  ]

  let project: Project = {
    ...createEmptyProject('tpl-esp32-protoboard-led-buzzer', 'ESP32 en Protoboard: LED y Zumbador'),
    components,
    nextComponentSeq: { U: 1, BB: 1, R: 1, D: 1, M: 1 },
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
    [
      { componentId: 'U1', pinId: 'GPIO2' },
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
    [
      { componentId: 'U1', pinId: 'GPIO4' },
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

const ESP32_PRESENTATION_CODE = `// Práctica de presentación: ESP32 + Protoboard + LED + Zumbador
const int LED_PIN = 2;      // GPIO2 -> Resistencia 220 Ω -> Ánodo LED
const int BUZZER_PIN = 4;   // GPIO4 (PWM) -> Positivo del Zumbador

void setup() {
  pinMode(LED_PIN, OUTPUT);
  pinMode(BUZZER_PIN, OUTPUT);
  Serial.begin(115200);
  Serial.println("CircuitForge: ESP32 listo (LED + Zumbador)");
}

void loop() {
  digitalWrite(LED_PIN, HIGH);
  tone(BUZZER_PIN, 880, 180);
  Serial.println("Estado: LED encendido | Zumbador 880 Hz");
  delay(600);

  digitalWrite(LED_PIN, LOW);
  noTone(BUZZER_PIN);
  Serial.println("Estado: LED apagado | Zumbador en silencio");
  delay(600);
}
`

export const CIRCUIT_TEMPLATES: readonly CircuitTemplate[] = [
  {
    id: 'esp32-protoboard-led-buzzer',
    name: 'ESP32 en Protoboard: LED y Zumbador',
    summary:
      'Práctica de presentación con ESP32, protoboard, LED protegido con resistencia de 220 Ω y zumbador piezoeléctrico cableados con código C++ listo para simular.',
    difficulty: 'Básico',
    badge: 'ESP32 · Protoboard',
    code: ESP32_PRESENTATION_CODE,
    notes:
      'Circuito de presentación listo: ejecuta la simulación o inspecciona el cableado entre GPIO2, GPIO4, protoboard, LED y zumbador.',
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
