"use client"

import { FormEvent, useState } from "react"
import Link from "next/link"
import { useRouter, useSearchParams } from "next/navigation"
import { ArrowRight, LockKey } from "@phosphor-icons/react"
import AuthPageFrame from "@/components/auth/AuthPageFrame"
import { getSafeInternalPath, withSafeNext } from "@/lib/auth-navigation"

export default function LoginPage() {
  const router = useRouter()
  const params = useSearchParams()
  const [email, setEmail] = useState("")
  const [password, setPassword] = useState("")
  const [error, setError] = useState<string | null>(null)
  const [loading, setLoading] = useState(false)
  const [needsVerification, setNeedsVerification] = useState(false)
  const [resendState, setResendState] = useState<"idle" | "loading" | "accepted" | "error">("idle")
  const safeNext = getSafeInternalPath(params.get("next"))

  const submit = async (event: FormEvent) => {
    event.preventDefault()
    setError(null)
    setNeedsVerification(false)
    setLoading(true)
    try {
      const response = await fetch("/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({ email: email.trim(), password }),
      })
      if (!response.ok) {
        setNeedsVerification(response.status === 403)
        setError(response.status === 401 ? "Неверный email или пароль." : response.status === 403 ? "Подтвердите email, чтобы войти в кабинет." : "Не удалось выполнить вход. Попробуйте ещё раз.")
        return
      }
      router.replace(safeNext)
      router.refresh()
    } catch {
      setError("Сервер временно недоступен.")
    } finally {
      setLoading(false)
    }
  }

  const resendVerification = async () => {
    setResendState("loading")
    try {
      const response = await fetch("/auth/resend-verification", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({ email: email.trim() }),
      })
      setResendState(response.ok ? "accepted" : "error")
    } catch {
      setResendState("error")
    }
  }

  return (
    <AuthPageFrame eyebrow="Личный кабинет" title="Вход по email" description="Войдите, чтобы посмотреть историю и статусы заявок.">
          <form onSubmit={submit} className="mt-9 space-y-5" aria-busy={loading}>
            <div className="space-y-2">
              <label htmlFor="login-email" className="block text-sm font-medium">Email</label>
              <input id="login-email" name="email" type="email" autoComplete="email" required value={email} onChange={(event) => setEmail(event.target.value)} className="h-12 w-full border border-input bg-card px-4 text-sm outline-none transition-colors focus:border-foreground focus-visible:ring-2 focus-visible:ring-ring" placeholder="name@company.ru" aria-invalid={Boolean(error)} aria-describedby="login-email-hint" />
              <p id="login-email-hint" className="text-xs text-muted-foreground">Адрес, указанный при создании заявки.</p>
            </div>
            <div className="space-y-2">
              <label htmlFor="login-password" className="block text-sm font-medium">Пароль</label>
              <div className="relative">
                <LockKey size={18} className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 text-muted-foreground" />
                <input id="login-password" name="password" type="password" autoComplete="current-password" required value={password} onChange={(event) => setPassword(event.target.value)} className="h-12 w-full border border-input bg-card pl-11 pr-4 text-sm outline-none transition-colors focus:border-foreground focus-visible:ring-2 focus-visible:ring-ring" />
              </div>
            </div>
            {error && <p role="alert" className="border-l-2 border-destructive bg-card px-4 py-3 text-sm text-destructive">{error}</p>}
            <button disabled={loading} type="submit" className="inline-flex h-12 w-full items-center justify-center gap-2 bg-foreground px-5 text-sm font-medium text-background transition-transform hover:-translate-y-px active:translate-y-px disabled:opacity-60">
              {loading ? "Выполняем вход..." : "Войти"}
              {!loading && <ArrowRight size={17} />}
            </button>
          </form>

          {needsVerification && (
            <div className="mt-4 border border-border bg-muted/30 p-4 text-sm">
              <p className="text-muted-foreground">Подтверждение защищает ваш кабинет. Если письмо не пришло, запросите новое.</p>
              <button type="button" onClick={resendVerification} disabled={resendState === "loading"} className="mt-3 min-h-11 text-sm font-medium underline decoration-primary underline-offset-4 disabled:opacity-60">
                {resendState === "loading" ? "Отправляем..." : "Отправить письмо ещё раз"}
              </button>
              {resendState === "accepted" && <p role="status" className="mt-2 text-xs text-muted-foreground">Если этот адрес ожидает подтверждения, письмо будет отправлено.</p>}
              {resendState === "error" && <p role="alert" className="mt-2 text-xs text-destructive">Не удалось обработать запрос. Повторите позже.</p>}
            </div>
          )}

          <div className="mt-8 flex flex-wrap gap-x-5 gap-y-3 border-t border-border pt-6 text-sm text-muted-foreground">
            <Link href={withSafeNext("/register", params.get("next"))} className="text-foreground underline decoration-primary underline-offset-4">Создать аккаунт</Link>
            <Link href="/forgot-password" className="text-foreground underline decoration-primary underline-offset-4">Не помню пароль</Link>
          </div>
    </AuthPageFrame>
  )
}
