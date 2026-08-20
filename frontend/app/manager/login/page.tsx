"use client"

import type { FormEvent } from "react"
import { useState } from "react"
import { useRouter, useSearchParams } from "next/navigation"
import { ArrowRight, Keyhole, ShieldCheck } from "@phosphor-icons/react"
import { managerClient } from "@/lib/manager/client"
import { managerButtonClass, managerInputClass } from "@/components/manager/ManagerPrimitives"

export default function ManagerLoginPage() {
  const router = useRouter()
  const params = useSearchParams()
  const [email, setEmail] = useState("")
  const [password, setPassword] = useState("")
  const [error, setError] = useState("")
  const [loading, setLoading] = useState(false)

  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    setError("")
    setLoading(true)
    try {
      await managerClient.login(email.trim(), password)
      const next = params.get("next")
      router.replace(next?.startsWith("/manager") ? next : "/manager")
      router.refresh()
    } catch (caught) {
      const status = typeof caught === "object" && caught && "status" in caught ? Number(caught.status) : 0
      setError(status === 401 ? "Неверный email или пароль." : caught instanceof Error ? caught.message : "Не удалось выполнить вход.")
    } finally {
      setLoading(false)
    }
  }

  return <main className="manager-workspace grid min-h-dvh lg:grid-cols-[0.9fr_1.1fr]">
    <section className="hidden border-r border-background/12 bg-foreground p-10 text-background lg:flex lg:flex-col lg:justify-between">
      <p className="font-mono text-[10px] uppercase tracking-[0.18em] text-background/48">Платформа компонентов / контур менеджера</p>
      <div className="max-w-lg"><span className="grid size-12 place-items-center border border-primary/55 text-primary"><ShieldCheck size={26} /></span><h1 className="mt-7 text-5xl font-medium tracking-[-0.06em]">Рабочий доступ к заявкам.</h1><p className="mt-5 max-w-md text-sm leading-7 text-background/58">Защищённый контур для проверки спроса, статусов и содержания площадки.</p></div>
      <p className="font-mono text-[10px] uppercase tracking-[0.14em] text-background/45">Только авторизованные сотрудники</p>
    </section>
    <section className="flex items-center px-4 py-12 sm:px-8 lg:px-16"><div className="mx-auto w-full max-w-md"><p className="font-mono text-[10px] uppercase tracking-[0.16em] text-muted-foreground">Вход для менеджера</p><h2 className="mt-4 text-3xl font-medium tracking-[-0.045em]">Операционная консоль</h2><p className="mt-3 text-sm leading-6 text-muted-foreground">Используйте корпоративные данные доступа администратора.</p><form onSubmit={submit} className="mt-9 space-y-5"><label className="block space-y-2"><span className="text-sm font-medium">Email</span><input className={managerInputClass} autoComplete="username" type="email" value={email} onChange={(event) => setEmail(event.target.value)} required placeholder="name@company.ru" /></label><label className="block space-y-2"><span className="text-sm font-medium">Пароль</span><span className="relative block"><Keyhole size={18} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground" /><input className={`${managerInputClass} pl-10`} autoComplete="current-password" type="password" value={password} onChange={(event) => setPassword(event.target.value)} required /></span></label>{error && <p className="border-l-2 border-destructive bg-destructive/5 px-3 py-3 text-sm leading-6 text-destructive" role="alert">{error}</p>}<button type="submit" disabled={loading} className={`${managerButtonClass} w-full`}>{loading ? "Проверяем доступ…" : <><span>Войти</span><ArrowRight size={17} /></>}</button></form><p className="mt-6 text-xs leading-5 text-muted-foreground">Кнопки Google, Яндекс и другие внешние способы входа не показаны: для них нет настроенной безопасной конфигурации.</p></div></section>
  </main>
}
