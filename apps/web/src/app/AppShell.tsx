import { useEffect, useRef } from 'react'
import { Outlet, useLocation } from 'react-router-dom'
import { NexoHeader } from '@/features/nexo/NexoHeader'

export function AppShell() {
  const { pathname } = useLocation()
  const mainRef = useRef<HTMLElement>(null)
  const previousPath = useRef(pathname)
  const isEditor = /^\/(editor|laboratorio)\/*$/i.test(pathname)
  const isAuthScreen = /^(\/|\/(login|registro|register|recuperar|recuperar-contrasena)\/*)$/i.test(pathname)

  useEffect(() => {
    if (previousPath.current !== pathname) {
      mainRef.current?.focus({ preventScroll: true })
      mainRef.current?.scrollTo(0, 0)
      previousPath.current = pathname
    }
  }, [pathname])

  return (
    <div
      className={`nexo-app${isEditor ? ' nexo-app-editor' : ''}`}
      data-theme="light"
    >
      <a className="nx-skip" href="#main-content">
        Saltar al contenido
      </a>
      {!isEditor && !isAuthScreen && <NexoHeader />}
      <main
        id="main-content"
        ref={mainRef}
        tabIndex={-1}
        className={`nx-main${isEditor ? ' nx-main-editor' : ''}`}
      >
        <Outlet />
      </main>
    </div>
  )
}
