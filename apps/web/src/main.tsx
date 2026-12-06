import { MotionConfig } from 'motion/react'
import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { RouterProvider } from 'react-router-dom'
import { router } from './app/router'
import './styles/tokens.css'
import './styles/animations.css'
import './styles/atmosphere.css'
import './styles/nexo.css'

const container = document.getElementById('root')

if (!container) {
  throw new Error('Falta el elemento #root en index.html')
}

createRoot(container).render(
  <StrictMode>
    <MotionConfig reducedMotion="user">
      <RouterProvider router={router} />
    </MotionConfig>
  </StrictMode>,
)
