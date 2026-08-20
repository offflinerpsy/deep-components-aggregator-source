"use client"

import { useCallback, useEffect, useState } from "react"
import { ClipboardText, ShieldCheck } from "@phosphor-icons/react"
import { managerClient } from "@/lib/manager/client"
import type { ManagerAuditEvent } from "@/lib/manager/contracts"
import { formatDate, ManagerEmpty, ManagerError, ManagerLoading, ManagerPageHeader } from "@/components/manager/ManagerPrimitives"

export default function ManagerAuditPage() {
  const [events, setEvents] = useState<ManagerAuditEvent[]>([]); const [state, setState] = useState<"loading" | "ready" | "error">("loading"); const [error, setError] = useState("")
  const load = useCallback(async (signal?: AbortSignal) => { setState("loading"); setError(""); try { setEvents(await managerClient.auditEvents(signal)); setState("ready") } catch (caught) { if (!signal?.aborted) { setError(caught instanceof Error ? caught.message : "Не удалось загрузить журнал."); setState("error") } } }, [])
  useEffect(() => { const controller = new AbortController(); void load(controller.signal); return () => controller.abort() }, [load])
  return <div className="mx-auto w-full max-w-6xl space-y-7"><ManagerPageHeader eyebrow="Контроль изменений" title="Журнал действий" description="События читает отдельный защищённый маршрут. Панель не создаёт искусственный аудит, если API его не вернул." />{state === "loading" && <ManagerLoading label="Загружаем журнал" />}{state === "error" && <ManagerError message={error} onRetry={() => { void load() }} />}{state === "ready" && (events.length === 0 ? <ManagerEmpty title="Событий пока нет" description="Когда backend начнёт возвращать аудит, записи появятся здесь." /> : <section className="manager-panel border border-border"><div className="flex items-center gap-2 border-b border-border px-5 py-4"><ShieldCheck size={19} className="text-primary" /><p className="text-sm font-medium">{events.length} событий</p></div><ol className="divide-y divide-border">{events.map((event) => <li key={event.id} className="grid gap-3 px-5 py-4 sm:grid-cols-[160px_minmax(0,1fr)_180px]"><time className="font-mono text-[10px] uppercase tracking-[0.1em] text-muted-foreground">{formatDate(event.createdAt)}</time><div><div className="flex items-center gap-2"><ClipboardText size={16} className="text-primary" /><p className="text-sm font-medium">{event.action}</p></div>{event.detail && <p className="mt-2 text-sm leading-6 text-muted-foreground">{event.detail}</p>}</div><p className="font-mono text-[10px] uppercase tracking-[0.1em] text-muted-foreground">{[event.entityType, event.entityId && `#${event.entityId}`, event.actor].filter(Boolean).join(" · ") || "Сущность не указана"}</p></li>)}</ol></section>)}</div>
}
