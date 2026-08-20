"use client"

import { FormEvent, useEffect, useRef, useState } from "react"
import Link from "next/link"
import { ArrowRight, CheckCircle } from "@phosphor-icons/react"
import { useSearchParams } from "next/navigation"
import AuthPageFrame from "@/components/auth/AuthPageFrame"

export default function ResetPasswordPage() {
  const params = useSearchParams()
  const tokenRef = useRef<string | null>(null)
  const tokenFromUrl = params.get("token")?.trim() || null
  if (!tokenRef.current && tokenFromUrl) tokenRef.current = tokenFromUrl

  const [password, setPassword] = useState("")
  const [confirmPassword, setConfirmPassword] = useState("")
  const [state, setState] = useState<"idle" | "loading" | "complete" | "error">("idle")
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    // Do not retain a bearer token in the address bar, history, storage, or logs.
    window.history.replaceState(null, "", "/reset-password")
  }, [])

  const submit = async (event: FormEvent) => {
    event.preventDefault()
    setError(null)
    if (!tokenRef.current) {
      setError("Ссылка для смены пароля недействительна или устарела.")
      return
    }
    if (password.length < 8) {
      setError("Пароль должен содержать не менее 8 символов.")
      return
    }
    if (password !== confirmPassword) {
      setError("Пароли не совпадают.")
      return
    }

    setState("loading")
    try {
      const response = await fetch("/auth/password-reset/confirm", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({ token: tokenRef.current, password, confirmPassword }),
      })
      if (!response.ok) {
        setError(response.status === 400 || response.status === 404 || response.status === 410 ? "Ссылка для смены пароля недействительна или устарела. Запросите новую." : "Не удалось сменить пароль. Повторите позже.")
        setState("error")
        return
      }
      tokenRef.current = null
      setPassword("")
      setConfirmPassword("")
      setState("complete")
    } catch {
      setError("Сервер временно недоступен. Повторите позже.")
      setState("error")
    }
  }

  if (state === "complete") {
    return (
      <AuthPageFrame eyebrow="Пароль изменён" title="Можно войти" description="Используйте новый пароль для входа в личный кабинет.">
        <div className="mt-9 border border-border bg-muted/30 p-5">
          <CheckCircle size={32} className="text-foreground" aria-hidden="true" />
          <p className="mt-4 text-sm leading-6 text-muted-foreground">Старый пароль больше не действует.</p>
        </div>
        <Link href="/login" className="mt-7 inline-flex min-h-11 items-center gap-2 text-sm font-medium underline decoration-primary underline-offset-4">Войти <ArrowRight size={16} aria-hidden="true" /></Link>
      </AuthPageFrame>
    )
  }

  return (
    <AuthPageFrame eyebrow="Восстановление доступа" title="Новый пароль" description="Задайте новый пароль для личного кабинета.">
      <form onSubmit={submit} className="mt-9 space-y-5" aria-busy={state === "loading"}>
        <div className="space-y-2">
          <label htmlFor="reset-password" className="block text-sm font-medium">Новый пароль</label>
          <input id="reset-password" name="password" type="password" autoComplete="new-password" required minLength={8} value={password} onChange={(event) => setPassword(event.target.value)} className="h-12 w-full border border-input bg-card px-4 text-sm outline-none transition-colors focus:border-foreground focus-visible:ring-2 focus-visible:ring-ring" aria-invalid={Boolean(error)} aria-describedby="reset-password-hint" />
          <p id="reset-password-hint" className="text-xs text-muted-foreground">Не менее 8 символов.</p>
        </div>
        <div className="space-y-2">
          <label htmlFor="reset-confirm-password" className="block text-sm font-medium">Подтвердите пароль</label>
          <input id="reset-confirm-password" name="confirmPassword" type="password" autoComplete="new-password" required minLength={8} value={confirmPassword} onChange={(event) => setConfirmPassword(event.target.value)} className="h-12 w-full border border-input bg-card px-4 text-sm outline-none transition-colors focus:border-foreground focus-visible:ring-2 focus-visible:ring-ring" aria-invalid={Boolean(error)} />
        </div>
        {error && <p role="alert" className="border-l-2 border-destructive bg-card px-4 py-3 text-sm text-destructive">{error}</p>}
        <button disabled={state === "loading"} type="submit" className="inline-flex h-12 w-full items-center justify-center gap-2 bg-foreground px-5 text-sm font-medium text-background transition-transform hover:-translate-y-px active:translate-y-px disabled:opacity-60">
          {state === "loading" ? "Сохраняем..." : "Сменить пароль"}
          {state !== "loading" && <ArrowRight size={17} aria-hidden="true" />}
        </button>
      </form>
      <p className="mt-8 border-t border-border pt-6 text-sm text-muted-foreground">Ссылка не открылась? <Link href="/forgot-password" className="text-foreground underline decoration-primary underline-offset-4">Запросить новую</Link>.</p>
    </AuthPageFrame>
  )
}
