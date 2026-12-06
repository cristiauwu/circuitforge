import {
  BREADBOARD_CONTACTS,
  BREADBOARD_GROUPS,
  BREADBOARD_TYPE_ID,
  type Category,
  COMPONENT_DEFINITIONS,
  COMPONENT_INDEX,
} from '@circuitforge/netlist'
import { motion } from 'motion/react'
import { useMemo, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { SpotlightCard } from '@/components/ui/SpotlightCard'
import { ComponentPreview } from '@/features/nexo/ComponentPreview'
import { isEditableType } from '@/features/nexo/capabilities'
import { findProjectPosition } from '@/features/nexo/editorProjection'
import { useNexoSession } from '@/features/nexo/session'
import { formatPinLabel } from '@/features/nexo/spanishLabels'
import { useEditorStore } from '@/lib/editor/useEditorStore'
import { CATEGORIES, CATEGORY_LABELS, searchCatalog } from '@/lib/fixtures/components'
import { SoftButton, SoftSurface } from '@/ui/soft/SoftPrimitives'
import '@/features/nexo/mount-controls.css'
import './LibraryPage.css'

const ELECTRONIC_COUNT = COMPONENT_DEFINITIONS.filter((definition) => definition.electronic).length
const AUXILIARY_COUNT = COMPONENT_DEFINITIONS.length - ELECTRONIC_COUNT

function formatParameterDefault(parameter: {
  kind: string
  defaultValue: unknown
  unit?: string | undefined
  options?: readonly { value: string; label: string }[]
}): string {
  if (parameter.kind === 'boolean') return parameter.defaultValue ? 'Sí' : 'No'
  if (parameter.kind === 'enum') {
    const match = parameter.options?.find((option) => option.value === parameter.defaultValue)
    return match?.label ?? String(parameter.defaultValue)
  }
  return `${String(parameter.defaultValue)}${parameter.unit ? ` ${parameter.unit}` : ''}`
}

export function LibraryPage() {
  const navigate = useNavigate()
  const [query, setQuery] = useState('')
  const [category, setCategory] = useState<Category | 'all'>('all')
  const [selectedTypeId, setSelectedTypeId] = useState<string>('resistor')
  const [error, setError] = useState('')

  const visible = useMemo(() => {
    const results = searchCatalog(query)
    return category === 'all'
      ? results
      : results.filter((component) => component.category === category)
  }, [query, category])

  const activeItem =
    visible.find((item) => item.typeId === selectedTypeId) ?? visible[0] ?? null
  const activeDef = activeItem ? COMPONENT_INDEX.get(activeItem.typeId) : undefined
  const activeSupported = activeItem ? isEditableType(activeItem.typeId) : false

  function addToProject(typeId: string) {
    if (!isEditableType(typeId)) return
    try {
      const store = useEditorStore.getState()
      const position = findProjectPosition(store.project.components, typeId)
      const id = store.addComponent(typeId, position)
      useEditorStore.getState().selectComponent(id)
      useNexoSession.getState().continueWork()
      useNexoSession.getState().notifyHelp('add')
      navigate('/editor')
    } catch {
      setError('No se pudo añadir la pieza. Tu proyecto no se ha reemplazado; vuelve a intentarlo.')
    }
  }

  return (
    <div className="nx-page cf-library-desktop">
      <header className="nx-page-heading">
        <h1>Biblioteca de componentes</h1>
        <p className="nx-muted">
          {ELECTRONIC_COUNT} componentes electrónicos y {AUXILIARY_COUNT} auxiliares con geometría
          3D, pinout y parámetros eléctricos para montaje sobre protoboard.
        </p>
      </header>

      <div className="nx-library-controls">
        <label htmlFor="library-search">
          Buscar una pieza
          <input
            className="nx-input"
            id="library-search"
            type="search"
            placeholder="Nombre o identificador…"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
          />
        </label>
        <fieldset className="nx-filter-group">
          <legend>Filtrar por categoría</legend>
          <button
            className="nx-filter"
            type="button"
            aria-pressed={category === 'all'}
            onClick={() => setCategory('all')}
          >
            Todas ({COMPONENT_DEFINITIONS.length})
          </button>
          {CATEGORIES.map((item) => {
            const count = COMPONENT_DEFINITIONS.filter((d) => d.category === item).length
            return (
              <button
                key={item}
                className="nx-filter"
                type="button"
                aria-pressed={category === item}
                onClick={() => setCategory(item)}
              >
                {CATEGORY_LABELS[item]} ({count})
              </button>
            )
          })}
        </fieldset>
      </div>

      {error && <p role="alert">{error}</p>}

      {visible.length === 0 ? (
        <section className="nx-empty" aria-labelledby="library-empty-title">
          <h2 id="library-empty-title">No encontramos esa pieza</h2>
          <p className="nx-muted">Prueba otro nombre o elimina el filtro de categoría.</p>
          <button
            className="nx-button nx-button-primary"
            type="button"
            onClick={() => {
              setQuery('')
              setCategory('all')
            }}
          >
            Restablecer catálogo
          </button>
        </section>
      ) : (
        <div className="cf-library-master">
          <section aria-label="Lista de componentes">
            <p className="nx-muted" role="status" style={{ marginBottom: '10px' }}>
              {visible.length} {visible.length === 1 ? 'resultado' : 'resultados'}
            </p>
            <motion.ul
              className="cf-library-grid"
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.28, ease: [0.23, 1, 0.32, 1] }}
            >
              {visible.map((component) => {
                const isSelected = activeItem?.typeId === component.typeId
                return (
                  <li key={component.typeId}>
                    <SpotlightCard className="rounded-[18px]">
                      <button
                        type="button"
                        className="cf-library-card"
                        aria-current={isSelected ? 'true' : undefined}
                        onClick={() => setSelectedTypeId(component.typeId)}
                      >
                        <ComponentPreview
                          typeId={component.typeId}
                          name={component.name}
                          size="compact"
                          className="cf-row-thumb"
                        />
                        <div className="nx-catalog-copy">
                          <strong>{component.name}</strong>
                          <p className="nx-catalog-meta">
                            {CATEGORY_LABELS[component.category]} · {component.pins.length} pines
                          </p>
                        </div>
                      </button>
                    </SpotlightCard>
                  </li>
                )
              })}
            </motion.ul>
          </section>

          {activeItem && (
            <SoftSurface
              className="cf-library-sticky"
              aria-label={`Detalle de ${activeItem.name}`}
            >
              <div style={{ display: 'flex', gap: '14px', alignItems: 'center', marginBottom: '12px' }}>
                <ComponentPreview
                  typeId={activeItem.typeId}
                  name={activeItem.name}
                  size="detail"
                  className="nx-library-preview"
                />
                <div style={{ minWidth: 0 }}>
                  <span className="nx-badge">
                    {activeSupported ? 'Disponible en montaje' : 'Solo consulta'}
                  </span>
                  <h2 style={{ margin: '6px 0 4px' }}>{activeItem.name}</h2>
                  <p className="nx-catalog-meta">
                    {CATEGORY_LABELS[activeItem.category]}
                    {activeDef ? ` · Ref ${activeDef.referencePrefix}` : ''}
                  </p>
                </div>
              </div>

              <p className="nx-muted">{activeItem.description}</p>

              {activeDef && activeDef.parameters.length > 0 && (
                <dl
                  className="nx-reference-values"
                  aria-label={`Valores de referencia de ${activeItem.name}`}
                  style={{ marginTop: '12px' }}
                >
                  {activeDef.parameters.map((parameter) => (
                    <div key={parameter.key}>
                      <dt>{parameter.label}</dt>
                      <dd>{formatParameterDefault(parameter)}</dd>
                    </div>
                  ))}
                </dl>
              )}

              <p className="nx-catalog-pins" style={{ marginTop: '12px' }}>
                {activeItem.typeId === BREADBOARD_TYPE_ID
                  ? `${BREADBOARD_CONTACTS.length} puntos de inserción · ${BREADBOARD_GROUPS.length} buses`
                  : `Pines (${activeItem.pins.length}): ${activeItem.pins.map((pin) => formatPinLabel(pin.id)).join(', ')}`}
              </p>

              <div className="nx-page-actions" style={{ marginTop: '14px' }}>
                <SoftButton
                  variant="primary"
                  disabled={!activeSupported}
                  onClick={() => addToProject(activeItem.typeId)}
                >
                  {activeSupported ? 'Insertar en proyecto y abrir 3D' : 'Solo referencia'}
                </SoftButton>
              </div>
            </SoftSurface>
          )}
        </div>
      )}
    </div>
  )
}
