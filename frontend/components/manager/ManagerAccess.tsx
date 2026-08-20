"use client"

import type { ReactNode } from "react"
import { useCallback, useEffect, useState } from "react"
import { usePathname, useRouter } from "next/navigation"
import { managerClient } from "@/lib/manager/client"
import type { AdminIdentity } from "@/lib/manager/contracts"
import { ManagerError, ManagerLoading } from "./ManagerPrimitives"
import { ManagerShell } from "./ManagerShell"

export function ManagerAccess({ children }: { children: ReactNode }) {
  const pathname = usePathname()
  const router = useRouter()
  const isLogin = pathname === "/manager/login"
  const [admin, setAdmin] = useState<AdminIdentity | null>(null)
  const [state, setState] = useState<"loading" | "ready" | "error">("loading")
  const [error, setError] = useState("")

  const verify = useCallback(async () => {
    if (isLogin) {
      setState("ready")
      return
    }
    const controller = new AbortController()
    setState("loading")
    setError("")
    try {
      const identity = await managerClient.me(controller.signal)
      setAdmin(identity)
      setState("ready")
    } catch (caught) {
      const status = typeof caught === "object" && caught && "status" in caught ? Number(caught.status) : 0
      if (status === 401) {
        router.replace(`/manager/login?next=${encodeURIComponent(pathname)}`)
        return
      }
      setError(caught instanceof Error ? caught.message : "Не удалось проверить доступ менеджера.")
      setState("error")
    }
    return () => controller.abort()
  }, [isLogin, pathname, router])

  useEffect(() => {
    const controller = new AbortController()
    if (isLogin) {
      setState("ready")
      return
    }
    setState("loading")
    setError("")
    managerClient.me(controller.signal)
      .then((identity) => { setAdmin(identity); setState("ready") })
      .catch((caught) => {
        if (controller.signal.aborted) return
        const status = typeof caught === "object" && caught && "status" in caught ? Number(caught.status) : 0
        if (status === 401) router.replace(`/manager/login?next=${encodeURIComponent(pathname)}`)
        else { setError(caught instanceof Error ? caught.message : "Не удалось проверить доступ менеджера."); setState("error") }
      })
    return () => controller.abort()
  }, [isLogin, pathname, router])

  if (isLogin) return <>{children}</>
  if (state === "loading") return <div className="manager-workspace grid min-h-dvh place-items-center p-4"><ManagerLoading label="Проверяем доступ менеджера" /></div>
  if (state === "error") return <div className="manager-workspace grid min-h-dvh place-items-center p-4"><div className="w-full max-w-lg"><ManagerError message={error} onRetry={() => { void verify() }} /></div></div>
  if (!admin) return null
  return <ManagerShell admin={admin}>{children}</ManagerShell>
}
