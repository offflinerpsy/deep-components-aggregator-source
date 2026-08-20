"use client"

import { useCallback, useEffect, useState } from "react"
import Link from "next/link"
import { ArrowRight, Bell, ClipboardText, ClockCounterClockwise } from "@phosphor-icons/react"
import { managerClient } from "@/lib/manager/client"
import type { ManagerDashboard } from "@/lib/manager/contracts"
import { formatDate, ManagerEmpty, ManagerError, ManagerLoading, ManagerPageHeader, Metric, StatusBadge } from "@/components/manager/ManagerPrimitives"

function firstCount(totals: Record<string, number>, keys: string[]) {
  for (const key of keys) if (typeof totals[key] === "number") return totals[key]
  return "—"
}

export default function ManagerDashboardPage() {
  const [data, setData] = useState<ManagerDashboard | null>(null)
  const [state, setState] = useState<"loading" | "ready" | "error">("loading")
  const [error, setError] = useState("")

  const load = useCallback(async (signal?: AbortSignal) => {
    setState("loading")
    setError("")
    try {
      setData(await managerClient.dashboard(signal))
      setState("ready")
    } catch (caught) {
      if (signal?.aborted) return
      setError(caught instanceof Error ? caught.message : "Не удалось получить сводку.")
      setState("error")
    }
  }, [])

  useEffect(() => {
    const controller = new AbortController()
    void load(controller.signal)
    return () => controller.abort()
  }, [load])

  return (
    <div className="mx-auto w-full max-w-7xl space-y-7">
      <ManagerPageHeader eyebrow="Операционный контур" title="Сводка" description="Текущие заявки и непрочитанные сигналы из рабочей очереди." actions={<Link href="/manager/orders" className="inline-flex h-11 items-center justify-center gap-2 border border-foreground bg-foreground px-4 text-sm font-medium text-background transition-colors hover:bg-foreground/88 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"><ClipboardText size={17} /> Открыть заявки</Link>} />
      {state === "loading" && <ManagerLoading label="Собираем рабочую сводку" />}
      {state === "error" && <ManagerError message={error} onRetry={() => { void load() }} />}
      {state === "ready" && data && <>
        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
          <Metric label="Всего заявок" value={firstCount(data.totals, ["orders", "total_orders", "orders_total", "total"])} note="Все статусы" />
          <Metric label="Новые" value={firstCount(data.totals, ["pending", "new", "new_orders"])} note="Требуют первичной проверки" />
          <Metric label="В работе" value={firstCount(data.totals, ["processing", "in_progress", "active"])} note="Срок, цена, логистика" />
          <Metric label="Непрочитанные" value={data.unreadNotifications ?? "—"} note="Сигналы для менеджера" />
        </div>
        <section className="border border-border bg-card/76">
          <div className="flex flex-col gap-3 border-b border-border px-5 py-4 sm:flex-row sm:items-center sm:justify-between"><div className="flex items-center gap-2"><ClockCounterClockwise size={18} className="text-primary" /><h2 className="text-base font-medium">Последние заявки</h2></div><Link href="/manager/orders" className="inline-flex min-h-11 items-center gap-2 text-sm font-medium underline decoration-primary underline-offset-4 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-primary">Вся очередь <ArrowRight size={15} /></Link></div>
          {data.recentOrders.length === 0 ? <ManagerEmpty title="Новых заявок пока нет" description="Когда поступит заявка на поставку, она появится в этой очереди." /> : <div className="divide-y divide-border">{data.recentOrders.slice(0, 7).map((order) => <Link key={order.id} href={`/manager/orders/${order.id}`} className="grid min-h-[68px] gap-2 px-5 py-3 transition-colors hover:bg-secondary/55 focus-visible:outline-2 focus-visible:outline-inset focus-visible:outline-primary sm:grid-cols-[minmax(0,1fr)_auto_auto] sm:items-center"><div className="min-w-0"><p className="truncate text-sm font-medium">{order.mpn || "Позиция не указана"}</p><p className="mt-1 truncate font-mono text-[10px] uppercase tracking-[0.1em] text-muted-foreground">{order.clientName || order.clientEmail || `Заявка ${order.id}`}</p></div><span className="font-mono text-[10px] uppercase tracking-[0.1em] text-muted-foreground">{formatDate(order.createdAt)}</span><StatusBadge status={order.status} /></Link>)}</div>}
        </section>
        <div className="flex items-start gap-3 border-l-2 border-primary bg-card/70 px-4 py-4 text-sm leading-6 text-muted-foreground"><Bell size={18} className="mt-0.5 shrink-0 text-primary" /> Показаны только данные, которые вернул защищённый API менеджера. При сбое раздел остаётся пустым, а не показывает тестовые заявки.</div>
      </>}
    </div>
  )
}
