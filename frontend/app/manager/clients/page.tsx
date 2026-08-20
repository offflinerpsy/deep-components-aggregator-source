"use client"

import { useCallback, useEffect, useState } from "react"
import Link from "next/link"
import { ArrowRight, MagnifyingGlass, UsersThree } from "@phosphor-icons/react"
import { managerClient } from "@/lib/manager/client"
import type { ManagerClientsPage } from "@/lib/manager/contracts"
import { formatDate, ManagerEmpty, ManagerError, ManagerLoading, ManagerPageHeader, managerInputClass } from "@/components/manager/ManagerPrimitives"

export default function ManagerClientsPage() {
  const [q, setQ] = useState("")
  const [activeQ, setActiveQ] = useState("")
  const [data, setData] = useState<ManagerClientsPage | null>(null)
  const [state, setState] = useState<"loading" | "ready" | "error">("loading")
  const [error, setError] = useState("")
  const load = useCallback(async (signal?: AbortSignal) => { setState("loading"); setError(""); try { setData(await managerClient.clients({ q: activeQ, limit: 50 }, signal)); setState("ready") } catch (caught) { if (!signal?.aborted) { setError(caught instanceof Error ? caught.message : "Не удалось загрузить клиентов."); setState("error") } } }, [activeQ])
  useEffect(() => { const controller = new AbortController(); void load(controller.signal); return () => controller.abort() }, [load])
  return <div className="mx-auto w-full max-w-7xl space-y-7"><ManagerPageHeader eyebrow="Клиентские запросы" title="Клиенты" description="Только контактные данные и история заявок, которые вернул защищённый API." /><form onSubmit={(event) => { event.preventDefault(); setActiveQ(q.trim()) }} className="manager-panel flex gap-3 border border-border p-4"><span className="relative block min-w-0 flex-1"><MagnifyingGlass size={17} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground" /><input className={`${managerInputClass} pl-10`} value={q} onChange={(event) => setQ(event.target.value)} placeholder="Имя или email" /></span><button type="submit" className="h-11 border border-foreground bg-foreground px-4 text-sm font-medium text-background hover:bg-foreground/88 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary">Найти</button></form>{state === "loading" && <ManagerLoading label="Загружаем список клиентов" />}{state === "error" && <ManagerError message={error} onRetry={() => { void load() }} />}{state === "ready" && data && (data.clients.length === 0 ? <ManagerEmpty title="Клиенты не найдены" description="Когда клиент оставит заявку, его контакт появится в этом списке." /> : <section className="border border-border bg-card/76"><div className="flex items-center gap-2 border-b border-border px-5 py-4"><UsersThree size={19} className="text-primary" /><p className="text-sm">Всего: <strong>{data.total}</strong></p></div><ul className="divide-y divide-border">{data.clients.map((client) => <li key={client.id}><Link href={`/manager/clients/${client.id}`} className="grid gap-3 px-5 py-4 transition-colors hover:bg-secondary/45 focus-visible:outline-2 focus-visible:outline-inset focus-visible:outline-primary sm:grid-cols-[minmax(0,1fr)_160px_150px_auto] sm:items-center"><div className="min-w-0"><p className="truncate text-sm font-medium">{client.name || client.email}</p><p className="mt-1 truncate text-xs text-muted-foreground">{client.email}</p></div><p className="text-sm text-muted-foreground">{client.phone || "Телефон не указан"}</p><p className="font-mono text-[10px] uppercase tracking-[0.1em] text-muted-foreground">{client.ordersCount === undefined ? "История в карточке" : `${client.ordersCount} заявок`} · {formatDate(client.lastOrderAt || client.createdAt)}</p><span className="inline-flex size-11 items-center justify-center border border-border"><ArrowRight size={17} /></span></Link></li>)}</ul></section>)}</div>
}
