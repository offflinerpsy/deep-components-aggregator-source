"use client"

import { FormEvent, useState } from "react"
import Link from "next/link"
import { ArrowRight, CheckCircle } from "@phosphor-icons/react"
import AuthPageFrame from "@/components/auth/AuthPageFrame"
import { withSafeNext } from "@/lib/auth-navigation"
import { useSearchParams } from "next/navigation"

const CONSENT_VERSION = "2026-08-12"

export default function RegisterPage() {
  const params = useSearchParams()
  const [name, setName] = useState("")
  const [email, setEmail] = useState("")
  const [password, setPassword] = useState("")
  const [confirmPassword, setConfirmPassword] = useState("")
  const [consent, setConsent] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [pendingVerification, setPendingVerification] = useState(false)
  const [loading, setLoading] = useState(false)
  const [resendState, setResendState] = useState<"idle" | "loading" | "accepted" | "error">("idle")

  const submit = async (event: FormEvent) => {
    event.preventDefault()
    setError(null)
    if (password.length < 8) {
      setError("Пароль должен содержать не менее 8 символов.")
      return
    }
    if (password !== confirmPassword) {
      setError("Пароли не совпадают.")
      return
    }
    if (!consent) {
      setError("Подтвердите согласие на обработку персональных данных.")
      return
    }

    setLoading(true)
    try {
      const response = await fetch("/auth/register", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({
          email: email.trim(),
          password,
          confirmPassword,
          ...(name.trim() ? { name: name.trim() } : {}),
          consent_version: CONSENT_VERSION,
          consent_at: new Date().toISOString(),
        }),
      })
      if (!response.ok) {
        setError(response.status === 409 ? "Не удалось создать аккаунт с этим email. Войдите или используйте другой адрес." : "Не удалось создать аккаунт. Проверьте данные и попробуйте ещё раз.")
        return
      }
      setPendingVerification(true)
    } catch {
      setError("Сервер временно недоступен. Попробуйте ещё раз.")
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

  if (pendingVerification) {
    return (
      <AuthPageFrame eyebrow="Аккаунт создан" title="Проверьте почту" description="Мы отправили ссылку для подтверждения email. После подтверждения можно войти в кабинет.">
        <div className="mt-9 border border-border bg-muted/30 p-5">
          <CheckCircle size={32} className="text-foreground" aria-hidden="true" />
          <p className="mt-4 text-sm leading-6 text-muted-foreground">Если письмо не появилось, проверьте папку «Спам» или запросите новое. Мы не раскрываем, зарегистрирован ли адрес, в ответе на повторный запрос.</p>
          <button type="button" onClick={resendVerification} disabled={resendState === "loading"} className="mt-5 inline-flex min-h-11 items-center text-sm font-medium underline decoration-primary underline-offset-4 disabled:opacity-60">
            {resendState === "loading" ? "Отправляем..." : "Отправить письмо ещё раз"}
          </button>
          {resendState === "accepted" && <p role="status" className="mt-2 text-xs text-muted-foreground">Если этот адрес ожидает подтверждения, письмо будет отправлено.</p>}
          {resendState === "error" && <p role="alert" className="mt-2 text-xs text-destructive">Не удалось обработать запрос. Повторите позже.</p>}
        </div>
        <Link href={withSafeNext("/login", params.get("next"))} className="mt-7 inline-flex min-h-11 items-center gap-2 text-sm font-medium underline decoration-primary underline-offset-4">Ко входу <ArrowRight size={16} aria-hidden="true" /></Link>
      </AuthPageFrame>
    )
  }

  return (
    <AuthPageFrame eyebrow="Личный кабинет" title="Создать аккаунт" description="После подтверждения email вы сможете отслеживать заявки в кабинете.">
      <form onSubmit={submit} className="mt-9 space-y-5" aria-busy={loading}>
        <div className="space-y-2">
          <label htmlFor="register-name" className="block text-sm font-medium">Имя <span className="text-muted-foreground">(необязательно)</span></label>
          <input id="register-name" name="name" type="text" autoComplete="name" value={name} onChange={(event) => setName(event.target.value)} className="h-12 w-full border border-input bg-card px-4 text-sm outline-none transition-colors focus:border-foreground focus-visible:ring-2 focus-visible:ring-ring" />
        </div>
        <div className="space-y-2">
          <label htmlFor="register-email" className="block text-sm font-medium">Email</label>
          <input id="register-email" name="email" type="email" autoComplete="email" required value={email} onChange={(event) => setEmail(event.target.value)} className="h-12 w-full border border-input bg-card px-4 text-sm outline-none transition-colors focus:border-foreground focus-visible:ring-2 focus-visible:ring-ring" placeholder="name@company.ru" aria-invalid={Boolean(error)} />
        </div>
        <div className="space-y-2">
          <label htmlFor="register-password" className="block text-sm font-medium">Пароль</label>
          <input id="register-password" name="password" type="password" autoComplete="new-password" required minLength={8} value={password} onChange={(event) => setPassword(event.target.value)} className="h-12 w-full border border-input bg-card px-4 text-sm outline-none transition-colors focus:border-foreground focus-visible:ring-2 focus-visible:ring-ring" aria-invalid={Boolean(error)} aria-describedby="register-password-hint" />
          <p id="register-password-hint" className="text-xs text-muted-foreground">Не менее 8 символов.</p>
        </div>
        <div className="space-y-2">
          <label htmlFor="register-confirm-password" className="block text-sm font-medium">Подтвердите пароль</label>
          <input id="register-confirm-password" name="confirmPassword" type="password" autoComplete="new-password" required minLength={8} value={confirmPassword} onChange={(event) => setConfirmPassword(event.target.value)} className="h-12 w-full border border-input bg-card px-4 text-sm outline-none transition-colors focus:border-foreground focus-visible:ring-2 focus-visible:ring-ring" aria-invalid={Boolean(error)} />
        </div>
        <div className="border border-border bg-muted/30 p-4">
          <div className="flex min-h-11 items-start gap-3 text-sm leading-5">
            <input id="register-privacy-consent" name="privacyConsent" type="checkbox" required aria-required="true" checked={consent} onChange={(event) => setConsent(event.target.checked)} className="mt-0.5 size-5 shrink-0 accent-primary focus-visible:ring-2 focus-visible:ring-ring" />
            <label htmlFor="register-privacy-consent" className="cursor-pointer">Соглашаюсь на обработку персональных данных для создания и обслуживания аккаунта.</label>
          </div>
          <p className="mt-2 pl-8 text-xs leading-5 text-muted-foreground">Перед отправкой ознакомьтесь с <Link href="/page/privacy" className="underline decoration-primary underline-offset-4">политикой обработки персональных данных</Link> и <Link href="/page/consent" className="underline decoration-primary underline-offset-4">согласием на обработку персональных данных</Link>.</p>
        </div>
        {error && <p role="alert" className="border-l-2 border-destructive bg-card px-4 py-3 text-sm text-destructive">{error}</p>}
        <button disabled={loading} type="submit" className="inline-flex h-12 w-full items-center justify-center gap-2 bg-foreground px-5 text-sm font-medium text-background transition-transform hover:-translate-y-px active:translate-y-px disabled:opacity-60">
          {loading ? "Создаём аккаунт..." : "Создать аккаунт"}
          {!loading && <ArrowRight size={17} aria-hidden="true" />}
        </button>
      </form>
      <p className="mt-8 border-t border-border pt-6 text-sm text-muted-foreground">Уже есть аккаунт? <Link href={withSafeNext("/login", params.get("next"))} className="text-foreground underline decoration-primary underline-offset-4">Войти</Link>.</p>
    </AuthPageFrame>
  )
}
