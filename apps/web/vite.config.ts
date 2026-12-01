import { fileURLToPath } from 'node:url'
import tailwindcss from '@tailwindcss/vite'
import react from '@vitejs/plugin-react'
import { defineConfig, type Plugin } from 'vite'
import { handleAuthApiRequest } from './server/authCore'

function localAuthApiPlugin(): Plugin {
  const attach = (middlewares: {
    use: (
      path: string,
      fn: (
        req: import('node:http').IncomingMessage,
        res: import('node:http').ServerResponse,
      ) => void,
    ) => void
  }) => {
    middlewares.use('/api/auth', (req, res) => {
      const chunks: Buffer[] = []
      req.on('data', (chunk: Buffer) => chunks.push(chunk))
      req.on('end', () => {
        const rawBody = Buffer.concat(chunks).toString('utf8')
        const pathname = `/api/auth${(req.url ?? '').split('?')[0] ?? ''}`
        const result = handleAuthApiRequest(
          req.method ?? 'GET',
          pathname,
          typeof req.headers.cookie === 'string' ? req.headers.cookie : undefined,
          rawBody,
        )
        res.statusCode = result.status
        for (const [k, v] of Object.entries(result.headers)) {
          res.setHeader(k, v)
        }
        res.end(result.body)
      })
    })
  }
  return {
    name: 'circuitforge-local-auth-api',
    configureServer(server) {
      attach(server.middlewares)
    },
    configurePreviewServer(server) {
      attach(server.middlewares)
    },
  }
}

export default defineConfig({
  plugins: [react(), tailwindcss(), localAuthApiPlugin()],
  resolve: {
    alias: {
      '@': fileURLToPath(new URL('./src', import.meta.url)),
    },
  },
  server: {
    port: 5173,
    strictPort: true,
  },
  build: {
    /**
     * Presupuesto de bundle inicial: 200 KB **gzip** (DESIGN.md seccion 9).
     *
     * El aviso de Vite mide el tamano crudo por chunk, no el gzip. Se fija en 650 kB
     * para acomodar el motor WebGL Three.js aislado en su propio chunk 'three' (~602 kB crudo,
     * ~151 kB gzip). Ningún chunk de la aplicación ni vendor de React/Router supera 250 kB.
     */
    chunkSizeWarningLimit: 650,
    rollupOptions: {
      output: {
        /**
         * Separar el vendor permite cachear React entre despliegues: el chunk
         * propio cambia en cada release, el de React casi nunca.
         *
         * Se usa la forma de funcion y no el objeto `{ react: [...] }` porque el
         * bundler de Vite 8 (Rolldown) solo acepta `ManualChunksFunction`.
         */
        manualChunks(id: string) {
          if (id.includes('node_modules/react-router')) return 'router'
          if (id.includes('node_modules/react')) return 'react'
          if (id.includes('node_modules/three')) return 'three'
          if (id.includes('node_modules/zustand')) return 'state-vendor'
          if (id.includes('/packages/netlist/') || id.includes('\\packages\\netlist\\')) {
            return 'domain-catalog'
          }
          if (id.includes('/packages/validation/') || id.includes('\\packages\\validation\\')) {
            return 'domain-erc'
          }
          if (id.includes('/packages/solver/') || id.includes('\\packages\\solver\\')) {
            return 'spice-solver'
          }
          return undefined
        },
      },
    },
  },
})
