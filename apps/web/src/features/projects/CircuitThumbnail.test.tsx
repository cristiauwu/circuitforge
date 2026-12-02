import { connectPins, createEmptyProject, type Project } from '@circuitforge/netlist'
import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'
import { computeCircuitSignature, renderCircuitThumbnail3D } from '@/features/nexo/thumbnail3d'
import { CircuitThumbnail } from './CircuitThumbnail'

function buildSampleProject(): Project {
  let p = createEmptyProject('thumb-test', 'Divisor')
  p = {
    ...p,
    components: [
      {
        id: 'V1',
        typeId: 'dc_source',
        position: { x: 0, y: 0, rotation: 0 },
        params: { voltage: 12 },
        pins: [
          { pinId: 'positive', type: 'power', netId: null },
          { pinId: 'negative', type: 'gnd', netId: null },
        ],
      },
      {
        id: 'R1',
        typeId: 'resistor',
        position: { x: 96, y: 0, rotation: 0 },
        params: { resistance: 1000 },
        pins: [
          { pinId: 'a', type: 'passive', netId: null },
          { pinId: 'b', type: 'passive', netId: null },
        ],
      },
    ],
  }
  return connectPins(p, { componentId: 'V1', pinId: 'positive' }, { componentId: 'R1', pinId: 'a' })
}

describe('CircuitThumbnail & thumbnail3d', () => {
  it('muestra estado vacío cuando el proyecto no tiene componentes', () => {
    const empty = createEmptyProject('empty', 'Vacío')
    const html = renderToStaticMarkup(<CircuitThumbnail project={empty} />)
    expect(html).toContain('Sin componentes')
  })

  it('muestra únicamente previsualización 3D o placeholder de marca sin toggle 3D/2D', () => {
    const project = buildSampleProject()
    const html = renderToStaticMarkup(<CircuitThumbnail project={project} />)
    expect(html).toContain('data-preview-mode="3d"')
    expect(html).toContain('Vista 3D · 2 piezas')
    expect(html).not.toContain('Modo de previsualización')
    expect(html).not.toContain('>2D<')
  })

  it('invalida computeCircuitSignature cuando cambian posición, rotación, params o cables', () => {
    const base = buildSampleProject()
    const sigBase = computeCircuitSignature(base)

    const moved: Project = {
      ...base,
      components: base.components.map((c) =>
        c.id === 'R1' ? { ...c, position: { ...c.position, x: 144, rotation: 90 } } : c,
      ),
    }
    expect(computeCircuitSignature(moved)).not.toBe(sigBase)

    const paramEdited: Project = {
      ...base,
      components: base.components.map((c) =>
        c.id === 'R1' ? { ...c, params: { resistance: 4700 } } : c,
      ),
    }
    expect(computeCircuitSignature(paramEdited)).not.toBe(sigBase)
  })

  it('renderCircuitThumbnail3D devuelve null de forma segura en proyectos vacíos o sin WebGL', async () => {
    const empty = createEmptyProject('empty', 'Vacío')
    expect(await renderCircuitThumbnail3D(empty)).toBeNull()
    const sample = buildSampleProject()
    expect(await renderCircuitThumbnail3D(sample)).toBeNull()
  })
})
