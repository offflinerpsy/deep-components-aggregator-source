"use client"

import { useEffect, useRef, useState } from "react"
import Link from "next/link"
import { ArrowRight, CheckCircle, WarningCircle } from "@phosphor-icons/react"
import { useSearchParams } from "next/navigation"
import AuthPageFrame from "@/components/auth/AuthPageFrame"

export default function VerifyEmailPage() {
  const params = useSearchParams()
  const tokenRef = useRef<string | null>(null)
  const startedRef = useRef(false)
  const tokenFromUrl = params.get("token")?.trim() || null
  if (!tokenRef.current && tokenFromUrl) tokenRef.current = tokenFromUrl
  const [state, setState] = useState<"checking" | "verified" | "invalid">("checking")

  useEffect(() => {
    if (startedRef.current) return
    startedRef.current = true

    const token = tokenRef.current
    // Remove the single-use token from browser history before making any UI update.
    window.history.replaceState(null, "", "/verify-email")
    if (!token) {
      setState("invalid")
      return
    }

    let cancelled = false
    void fetch(`/auth/verify?token=${encodeURIComponent(token)}`, { credentials: "include", cache: "no-store" })
      .then((response) => {
        if (!cancelled) setState(response.ok ? "verified" : "invalid")
      })
      .catch(() => {
        if (!cancelled) setState("invalid")
      })

    return () => { cancelled = true }
  }, [])

  if (state === "checking") {
    return <AuthPageFrame eyebrow="Подтверждение email" title="Проверяем ссылку" description="Это займёт несколько секунд."><p role="status" className="mt-9 text-sm text-muted-foreground">Подтверждаем email…</p></AuthPageFrame>
  }

  if (state === "verified") {
    return (
      <AuthPageFrame eyebrow="Email подтверждён" title="Аккаунт готов" description="Теперь можно войти в личный кабинет и смотреть статусы заявок.">
        <div className="mt-9 border border-border bg-muted/30 p-5"><CheckCircle size={32} className="text-foreground" aria-hidden="true" /><p className="mt-4 text-sm text-muted-foreground">Email успешно подтверждён.</p></div>
        <Link href="/login" className="mt-7 inline-flex min-h-11 items-center gap-2 text-sm font-medium underline decoration-primary underline-offset-4">Войти <ArrowRight size={16} aria-hidden="true" /></Link>
      </AuthPageFrame>
    )
  }

  return (
    <AuthPageFrame eyebrow="Подтверждение email" title="Ссылка недействительна" description="Она могла устареть или уже быть использована.">
      <div className="mt-9 border border-border bg-muted/30 p-5"><WarningCircle size={32} className="text-foreground" aria-hidden="true" /><p className="mt-4 text-sm leading-6 text-muted-foreground">Запросите новое письмо на странице регистрации или попробуйте войти, чтобы отправить его повторно.</p></div>
      <div className="mt-7 flex flex-wrap gap-x-5 gap-y-3 text-sm"><Link href="/register" className="inline-flex min-h-11 items-center font-medium underline decoration-primary underline-offset-4">Регистрация</Link><Link href="/login" className="inline-flex min-h-11 items-center font-medium underline decoration-primary underline-offset-4">Вход</Link></div>
    </AuthPageFrame>
  )
}
