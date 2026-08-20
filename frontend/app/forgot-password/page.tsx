"use client"

import { FormEvent, useState } from "react"
import Link from "next/link"
import { ArrowRight, CheckCircle } from "@phosphor-icons/react"
import AuthPageFrame from "@/components/auth/AuthPageFrame"

export default function ForgotPasswordPage() {
  const [email, setEmail] = useState("")
  const [state, setState] = useState<"idle" | "loading" | "accepted" | "error">("idle")

  const submit = async (event: FormEvent) => {
    event.preventDefault()
    setState("loading")
    try {
      const response = await fetch("/auth/password-reset/request", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({ email: email.trim() }),
      })
      setState(response.ok ? "accepted" : "error")
    } catch {
      setState("error")
    }
  }

  if (state === "accepted") {
    return (
      <AuthPageFrame eyebrow="Восстановление доступа" title="Проверьте почту" description="Если адрес связан с аккаунтом, мы отправим на него ссылку для смены пароля.">
        <div className="mt-9 border border-border bg-muted/30 p-5">
          <CheckCircle size={32} className="text-foreground" aria-hidden="true" />
          <p className="mt-4 text-sm leading-6 text-muted-foreground">Проверьте «Входящие» и «Спам». В целях безопасности это сообщение одинаково для всех адресов.</p>
        </div>
        <Link href="/login" className="mt-7 inline-flex min-h-11 items-center gap-2 text-sm font-medium underline decoration-primary underline-offset-4">Вернуться ко входу <ArrowRight size={16} aria-hidden="true" /></Link>
      </AuthPageFrame>
    )
  }

  return (
    <AuthPageFrame eyebrow="Восстановление доступа" title="Не помню пароль" description="Укажите email кабинета. Мы отправим ссылку для смены пароля, если такой аккаунт существует.">
      <form onSubmit={submit} className="mt-9 space-y-5" aria-busy={state === "loading"}>
        <div className="space-y-2">
          <label htmlFor="forgot-password-email" className="block text-sm font-medium">Email</label>
          <input id="forgot-password-email" name="email" type="email" autoComplete="email" required value={email} onChange={(event) => setEmail(event.target.value)} className="h-12 w-full border border-input bg-card px-4 text-sm outline-none transition-colors focus:border-foreground focus-visible:ring-2 focus-visible:ring-ring" placeholder="name@company.ru" aria-invalid={state === "error"} />
        </div>
        {state === "error" && <p role="alert" className="border-l-2 border-destructive bg-card px-4 py-3 text-sm text-destructive">Не удалось обработать запрос. Проверьте адрес и повторите позже.</p>}
        <button disabled={state === "loading"} type="submit" className="inline-flex h-12 w-full items-center justify-center gap-2 bg-foreground px-5 text-sm font-medium text-background transition-transform hover:-translate-y-px active:translate-y-px disabled:opacity-60">
          {state === "loading" ? "Проверяем..." : "Продолжить"}
          {state !== "loading" && <ArrowRight size={17} aria-hidden="true" />}
        </button>
      </form>
      <p className="mt-8 border-t border-border pt-6 text-sm text-muted-foreground">Вспомнили пароль? <Link href="/login" className="text-foreground underline decoration-primary underline-offset-4">Войти</Link>.</p>
    </AuthPageFrame>
  )
}
