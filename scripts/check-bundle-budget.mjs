/**
 * check-bundle-budget.mjs
 * Guardrail de presupuesto de rendimiento para CircuitForge / Nexo.
 *
 * Verifica estrictamente los tamaños de los artefactos generados en `apps/web/dist/assets`
 * tanto en tamaño crudo (minificado) como comprimido con Gzip.
 * Si algún chunk o el paquete crítico inicial supera el presupuesto, termina con exit code 1.
 */

import { readdirSync, readFileSync, statSync } from 'node:fs'
import { join } from 'node:path'
import { gzipSync } from 'node:zlib'

const DIST_DIR = join(process.cwd(), 'apps', 'web', 'dist')
const ASSETS_DIR = join(DIST_DIR, 'assets')

/** Presupuestos en KB (crudo y gzip) */
const BUDGETS = [
  {
    name: 'Entrypoint JS (index-*.js)',
    match: /^index-.*\.js$/,
    // Recalibrado tras incorporar motion/react (<MotionConfig>) y LoadCardsSkeleton
    maxRawKb: 75,
    maxGzipKb: 25,
  },
  {
    name: 'Main CSS (index-*.css)',
    match: /^index-.*\.css$/,
    // Recalibrado tras utilidades Tailwind de ToastStack, AnimatedTabs y SpotlightCard
    maxRawKb: 70,
    maxGzipKb: 18,
  },
  {
    name: 'React Vendor (react-*.js)',
    match: /^react-.*\.js$/,
    maxRawKb: 250,
    maxGzipKb: 75,
  },
  {
    name: 'Router Vendor (router-*.js)',
    match: /^router-.*\.js$/,
    maxRawKb: 110,
    maxGzipKb: 35,
  },
  {
    name: 'Scene Module (scene-*.js)',
    match: /^scene-.*\.js$/,
    maxRawKb: 100,
    maxGzipKb: 35,
  },
  {
    name: 'Three.js 3D Engine (three-*.js)',
    match: /^three-.*\.js$/,
    maxRawKb: 650,
    maxGzipKb: 175,
  },
  {
    name: 'Editor Page (EditorPage-*.js)',
    match: /^EditorPage-.*\.js$/,
    // Recalibrado tras incorporar @radix-ui/react-tooltip, DynamicStatusIsland y ToastStack
    maxRawKb: 150,
    maxGzipKb: 50,
  },
  {
    name: 'Editor CSS (EditorPage-*.css)',
    match: /^EditorPage-.*\.css$/,
    maxRawKb: 45,
    maxGzipKb: 12,
  },
  {
    name: 'State Vendor (state-vendor-*.js)',
    match: /^state-vendor-.*\.js$/,
    maxRawKb: 20,
    maxGzipKb: 7,
  },
  {
    name: 'Domain Catalog (domain-catalog-*.js)',
    match: /^domain-catalog-.*\.js$/,
    maxRawKb: 55,
    maxGzipKb: 16,
  },
  {
    name: 'Domain ERC (domain-erc-*.js)',
    match: /^domain-erc-.*\.js$/,
    maxRawKb: 30,
    maxGzipKb: 10,
  },
  {
    name: 'SPICE & Solver (spice-solver-*.js)',
    match: /^spice-solver-.*\.js$/,
    maxRawKb: 45,
    maxGzipKb: 15,
  },
]

const UNKNOWN_CHUNK_MAX_RAW_KB = 80
const UNKNOWN_CHUNK_MAX_GZIP_KB = 25
const UNKNOWN_CSS_MAX_RAW_KB = 25
const UNKNOWN_CSS_MAX_GZIP_KB = 8
const INITIAL_CRITICAL_BUDGET_GZIP_KB = 200

function readCriticalHtmlGzip() {
  try {
    const htmlContent = readFileSync(join(DIST_DIR, 'index.html'))
    const htmlGzip = gzipSync(htmlContent).length
    console.info(
      `  📄 index.html: ${(htmlContent.length / 1024).toFixed(2)} KB raw | ${(htmlGzip / 1024).toFixed(2)} KB gzip`,
    )
    return htmlGzip
  } catch {
    console.warn('  ⚠️ No se encontró index.html en dist root')
    return 0
  }
}

function isCriticalAsset(file) {
  return (
    /^index-.*\.js$/.test(file) ||
    /^index-.*\.css$/.test(file) ||
    /^rolldown-runtime-.*\.js$/.test(file) ||
    /^react-.*\.js$/.test(file) ||
    /^router-.*\.js$/.test(file)
  )
}

function inspectAssetFile(file) {
  const filePath = join(ASSETS_DIR, file)
  const content = readFileSync(filePath)
  const rawBytes = statSync(filePath).size
  const gzipBytes = gzipSync(content).length
  const rawKb = rawBytes / 1024
  const gzipKb = gzipBytes / 1024

  const matched = BUDGETS.find((b) => b.match.test(file))
  const isCss = file.endsWith('.css')
  const maxRawKb = matched ? matched.maxRawKb : isCss ? UNKNOWN_CSS_MAX_RAW_KB : UNKNOWN_CHUNK_MAX_RAW_KB
  const maxGzipKb = matched ? matched.maxGzipKb : isCss ? UNKNOWN_CSS_MAX_GZIP_KB : UNKNOWN_CHUNK_MAX_GZIP_KB

  return {
    file,
    rawKb,
    maxRawKb,
    rawOk: rawKb <= maxRawKb,
    gzipKb,
    maxGzipKb,
    gzipOk: gzipKb <= maxGzipKb,
    gzipBytes,
  }
}

function printReportTable(inspectedAssets) {
  console.info(
    '\n  Asset                              | Raw (Actual / Límite) | Gzip (Actual / Límite) | Estado',
  )
  console.info(
    '  -----------------------------------|-----------------------|------------------------|-------',
  )

  for (const item of inspectedAssets) {
    const fileLabel = item.file.length > 34 ? `${item.file.slice(0, 31)}...` : item.file.padEnd(34)
    const rawLabel = `${item.rawKb.toFixed(1)} / ${item.maxRawKb} KB`.padEnd(21)
    const gzipLabel = `${item.gzipKb.toFixed(1)} / ${item.maxGzipKb} KB`.padEnd(22)
    const status = item.rawOk && item.gzipOk ? '✅ OK' : '❌ EXCEDIDO'
    console.info(`  ${fileLabel} | ${rawLabel} | ${gzipLabel} | ${status}`)
  }
}

function checkBundleBudget() {
  console.info('📦 Verificando Presupuesto de Rendimiento del Bundle (CI/CD Guardrails)...\n')

  let files = []
  try {
    files = readdirSync(ASSETS_DIR)
  } catch {
    console.error(`❌ Error al leer el directorio de distribución: ${ASSETS_DIR}`)
    console.error('¿Se ejecutó `pnpm build` antes de verificar el presupuesto?')
    process.exit(1)
  }

  let failures = 0
  let criticalGzipBytes = readCriticalHtmlGzip()
  const inspectedAssets = []

  for (const file of files) {
    if (!file.endsWith('.js') && !file.endsWith('.css')) continue
    const item = inspectAssetFile(file)
    if (isCriticalAsset(file)) criticalGzipBytes += item.gzipBytes
    if (!item.rawOk || !item.gzipOk) failures++
    inspectedAssets.push(item)
  }

  printReportTable(inspectedAssets)

  const criticalGzipKb = criticalGzipBytes / 1024
  const criticalOk = criticalGzipKb <= INITIAL_CRITICAL_BUDGET_GZIP_KB
  if (!criticalOk) failures++

  console.info(
    '\n-----------------------------------------------------------------------------------',
  )
  console.info(
    `  Carga crítica inicial (HTML+CSS+Index+React+Router): ${criticalGzipKb.toFixed(2)} KB gzip`,
  )
  console.info(
    `  Presupuesto de carga inicial (DESIGN.md §9):        ${INITIAL_CRITICAL_BUDGET_GZIP_KB.toFixed(2)} KB gzip`,
  )
  console.info(
    `  Estado de ruta crítica: ${criticalOk ? '✅ DENTRO DE PRESUPUESTO' : '❌ PRESUPUESTO SUPERADO'}`,
  )
  console.info(
    '-----------------------------------------------------------------------------------\n',
  )

  if (failures > 0) {
    console.error(
      `❌ Fallo de presupuesto: ${failures} archivo(s) o métricas excedieron el límite establecido.`,
    )
    process.exit(1)
  }

  console.info(
    '✅ Presupuesto de rendimiento verificado al 100%. Todos los chunks están bajo control.',
  )
}

checkBundleBudget()
