# Estado Inicial de CircuitForge

Fecha de verificación: 2026-12-01  
URL analizada: `https://circuitforge-mu.vercel.app/`

## 1. Framework y Estructura del Proyecto

- **Framework:** Vite + React 19 + TypeScript + React Router (`apps/web/src/app/router.tsx`) en un monorepo con paquetes `@circuitforge/netlist`, `@circuitforge/solver`, `@circuitforge/validation` y `@circuitforge/web`.
- **Enrutamiento SPA:** `vercel.json` en raíz y `apps/web/vercel.json` configuran rewrites SPA hacia `/index.html`, mientras que `api/auth/[action].ts` expone endpoints serverless en Vercel.
- **Autenticación:** `AuthGuard` (`apps/web/src/app/AuthGuard.tsx`) protege las rutas privadas y redirige a `/login?next=<ruta>` cuando no hay sesión.

## 2. Verificación de Rutas en Producción (`https://circuitforge-mu.vercel.app`)

Comprobado en navegador Chromium en sesión nueva (sin autenticar):

| Ruta solicitada | URL final observada | Estado HTTP | Contenido / Comportamiento observado |
| :--- | :--- | :--- | :--- |
| `/` | `https://circuitforge-mu.vercel.app/` | `200 OK` | Muestra directamente la pantalla de **Iniciar sesión** (título `Iniciar sesión · CircuitForge`, h1 `Iniciar sesión`, panel izquierdo `Bienvenido de vuelta`). |
| `/login` | `https://circuitforge-mu.vercel.app/login` | `200 OK` | Muestra la misma pantalla de **Iniciar sesión** sin 404. |
| `/laboratorio` | `https://circuitforge-mu.vercel.app/login?next=%2Flaboratorio` | `200 OK` | `AuthGuard` redirige correctamente a `/login?next=%2Flaboratorio`. |
| `/proyectos` | `https://circuitforge-mu.vercel.app/login?next=%2Fproyectos` | `200 OK` | `AuthGuard` redirige correctamente a `/login?next=%2Fproyectos`. |
| `/biblioteca` | `https://circuitforge-mu.vercel.app/login?next=%2Fbiblioteca` | `200 OK` | `AuthGuard` redirige correctamente a `/login?next=%2Fbiblioteca`. |

*(Nota: en sesión sin autenticar, `GET /api/auth/session` devuelve 404 si aún no se ha desplegado el último build o sin sesión activa, y el cliente resuelve estado no autenticado.)*

## 3. Auditoría de Funcionalidad y Brechas Detectadas

### 3.1 Project Hub (`/proyectos`) y Navegación
1. **Toggle `3D / 2D` y vista 2D en tarjetas (`CircuitThumbnail.tsx`):**
   - `apps/web/src/features/projects/CircuitThumbnail.tsx` mantiene un estado `viewMode` (`'3d' | '2d'`), un `<fieldset className="cf-circuit-thumb__toggle">` con botones `3D` y `2D`, y un renderizador SVG 2D de respaldo.
   - Debe eliminarse por completo el toggle y el render 2D para mostrar exclusivamente previsualización 3D o un placeholder estilizado de la marca cuando no haya imagen 3D disponible.
2. **Duplicidad de enlace al laboratorio (`ProjectsPage.tsx` y `NexoHeader.tsx`):**
   - En `NexoHeader.tsx` coexisten `<NavLink to="/editor">Laboratorio</NavLink>` y `<Link to="/editor">Abrir laboratorio</Link>`.
   - En `ProjectsPage.tsx` existen `"Continuar en laboratorio"` (cabecera) y `"Abrir en laboratorio 3D"` (sesión activa).
   - Debe quedar un único botón/enlace principal `"Abrir laboratorio"` apuntando a `/laboratorio`.
3. **Ruta destino del logo y ausencia de `/dashboard`:**
   - El logo `CircuitForge` en `NexoHeader.tsx` apunta a `/editor` (cuando está autenticado) y en `LabHotspotsOverlay.tsx` apunta a `/proyectos`.
   - No existe la ruta interna `/dashboard`. Debe crearse `/dashboard` como página de inicio autenticada con accesos rápidos (`Laboratorio`, `Biblioteca`, `Proyectos`, `Lecciones`), enlazar el logo a `/dashboard` y añadir breadcrumb en `/proyectos`.

### 3.2 Layout del Laboratorio (`/laboratorio` y `/editor`)
- El layout compacto de una sola pantalla (`100vh` sin scroll) ya está implementado en `EditorPage.tsx`, `LabRightPanel.tsx`, `LabRightPanel.css` y `LabHotspotsOverlay.tsx` (visor 3D izquierdo + panel derecho con cabecera, reloj `HH:MM:SS`, badge de estado, 4 pestañas `Resumen / Pines / Editor / Especificaciones`, Monitor Serie y lista de lecciones).

### 3.3 Ghost Preview 3D en Colocación (`editor3d.ts` y `EditorPage.tsx`)
- `setPlacementPreview(typeId, clientX, clientY, rotation)` ya existe en `editor3d.ts` y `scene.ts`.
- **Brechas a corregir:**
  - En `EditorPage.tsx`, la tecla `R` dentro del viewport dispara `frameProject()` incluso en modo colocación (`!pendingPlacement` faltante en `section.onKeyDown`).
  - Falta cancelar la colocación con clic derecho (`onContextMenu`) y rotar con la rueda del ratón durante la colocación.
  - El material del ghost válido en `editor3d.ts` usa verde `#10b981` a `opacity: 0.55`; se ajustará al azul de marca (`#2563eb`, `opacity: 0.42`) para válido y rojo (`#ef4444`, `opacity: 0.48`) para colisión/inválido, manteniendo `dispose()` limpio y cursor `crosshair` en `.cf-lab-viewport.is-placing`.
