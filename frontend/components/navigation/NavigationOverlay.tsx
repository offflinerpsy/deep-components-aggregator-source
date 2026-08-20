"use client"

import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from "react"

type Mode = "exact3s" | "min3s"
type ContextValue = { begin: () => void; done: () => void; isActive: boolean }

const NavigationContext = createContext<ContextValue>({ begin: () => undefined, done: () => undefined, isActive: false })

export function NavigationProvider({ children, minMs = 360 }: { children: React.ReactNode; minMs?: number; mode?: Mode }) {
  const [active, setActive] = useState(false)
  const startedAt = useRef(0)
  const timer = useRef<number | null>(null)

  const clearTimer = useCallback(() => {
    if (timer.current !== null) window.clearTimeout(timer.current)
    timer.current = null
  }, [])

  const fallbackTimer = useRef<number | null>(null)

  const clearFallback = useCallback(() => {
    if (fallbackTimer.current !== null) window.clearTimeout(fallbackTimer.current)
    fallbackTimer.current = null
  }, [])

  const begin = useCallback(() => {
    clearTimer()
    clearFallback()
    startedAt.current = performance.now()
    setActive(true)
    fallbackTimer.current = window.setTimeout(() => {
      setActive(false)
      fallbackTimer.current = null
    }, 8000)
  }, [clearFallback, clearTimer])

  const done = useCallback(() => {
    const remaining = Math.max(0, minMs - (performance.now() - startedAt.current))
    clearTimer()
    clearFallback()
    timer.current = window.setTimeout(() => {
      setActive(false)
      timer.current = null
    }, remaining)
  }, [clearFallback, clearTimer, minMs])

  useEffect(() => () => { clearTimer(); clearFallback() }, [clearFallback, clearTimer])

  const value = useMemo(() => ({ begin, done, isActive: active }), [active, begin, done])

  return (
    <NavigationContext.Provider value={value}>
      {children}
      <div
        role="status"
        aria-live="polite"
        aria-label="Загрузка результатов"
        aria-hidden={!active}
        className={`fixed inset-0 z-50 grid place-items-center bg-background/94 backdrop-blur-sm transition-opacity duration-200 ${active ? "pointer-events-auto opacity-100" : "pointer-events-none opacity-0"}`}
      >
        <div className="w-[min(420px,calc(100%-32px))] border-y border-border py-7">
          <div className="flex items-center justify-between text-[11px] uppercase tracking-[0.16em] text-muted-foreground">
            <span>Ищем компоненты</span>
            <span className="font-mono">Актуальные данные</span>
          </div>
          <div className="mt-5 h-1 overflow-hidden bg-secondary">
            <div className="loading-rail h-full w-1/3 bg-primary" />
          </div>
        </div>
      </div>
    </NavigationContext.Provider>
  )
}

export const useNavigationOverlay = () => useContext(NavigationContext)
