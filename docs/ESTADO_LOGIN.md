# Estado del Login y Enrutamiento en CircuitForge

## 1. Framework del proyecto
- **Framework:** Vite SPA (`vite` 8 + `react` 19 + `react-router-dom` v7). No utiliza Next.js (ni App Router ni Pages Router).

## 2. Ubicación del código de Login y Autenticación
- **Componente principal de Login / Registro (split-screen blanco y azul con cortina):**
  - `apps/web/src/routes/login/LoginPage.tsx`
  - `apps/web/src/routes/login/LoginPage.css`
  - `apps/web/src/routes/login/LoginPage.test.tsx`
- **Cliente de sesión y protección de rutas:**
  - `apps/web/src/core/authClient.ts`
  - `apps/web/src/app/AuthGuard.tsx`
  - `apps/web/src/app/router.tsx`
- **Verificación en servidor:**
  - `apps/web/server/authCore.ts` (lógica HMAC-SHA256 `httpOnly` + endpoints `/api/auth/*`)
  - `api/auth/[action].ts` (función serverless para Vercel)
  - `apps/web/vite.config.ts` (`localAuthApiPlugin` para dev y preview local)

## 3. Diagnóstico observado en `https://circuitforge-mu.vercel.app/`
- **Ruta raíz (`/`):** Responde `200 OK` y ya muestra el **Login split-screen blanco y azul** (`Iniciar sesión · CircuitForge`), no el hero público.
- **Ruta `/login`:** Devolvió `404: NOT_FOUND` en Vercel Edge (y `/api/auth/session` devolvió `404`), lo que indica que el proyecto de Vercel requiere configuración explícita de rewrites SPA tanto en `vercel.json` (raíz) como en `apps/web/vercel.json` (si el Root Directory en Vercel está apuntando a `apps/web`), evitando que `cleanUrls` o un `Root Directory` distinto bloquee las rutas de cliente.
- **H1 del hero público (`LandingPage.tsx` / `RevealText.tsx`):** `RevealText` insertaba `<span>&nbsp;</span>` dentro de un `<span>` con `display: inline-block` y `letter-spacing: -0.035em` en `.nx-hero-copy h1`, provocando lectura compactada sin espacios reales en el DOM. Se corrige separando palabras con espacio normal y limitando `letter-spacing` a `-0.02em`.
