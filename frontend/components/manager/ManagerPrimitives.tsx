"use client"

import type { ReactNode } from "react"
import { ArrowClockwise, WarningCircle } from "@phosphor-icons/react"
import type { ManagerOrderStatus } from "@/lib/manager/contracts"

export const INTERNAL_STATUS_LABELS: Record<string, string> = {
  pending: "Новая",
  processing: "В работе",
  completed: "Завершена",
  cancelled: "Отменена",
  NEW_ORDER: "Новая заявка", ORDER_REVIEW: "Проверка заявки", PRICE_REVIEW: "Проверка цены", AVAILABILITY_REVIEW: "Проверка наличия", PRICE_CHANGED: "Цена изменилась", INSUFFICIENT_STOCK: "Недостаточно на складе", SUPPLY_FEASIBILITY_REVIEW: "Проверка возможности поставки", INVOICE_ISSUED: "Счёт выставлен", AWAITING_PAYMENT: "Ожидаем оплату", PAYMENT_REVIEW: "Проверка оплаты", PAYMENT_CONFIRMED: "Оплата подтверждена", READY_FOR_PURCHASE: "Готово к закупке", PURCHASE_QUEUED: "Закупка в очереди", SENT_TO_SUPPLIER: "Отправлено поставщику", AWAITING_SUPPLIER_CONFIRMATION: "Ждём подтверждения поставщика", SUPPLIER_CONFIRMED: "Поставщик подтвердил", PARTIALLY_CONFIRMED: "Подтверждено частично", BACKORDER: "Ожидается поставка", SUPPLIER_PICKING: "Комплектуется поставщиком", READY_FOR_EXPORT: "Готово к отправке", HANDED_TO_INTERNATIONAL_CARRIER: "Передано международному перевозчику", EXPORT_TRANSIT: "Международная перевозка", TRANSIT_HUB: "Транзитный хаб", CUSTOMS_CLEARANCE: "Таможенное оформление", CUSTOMS_PROBLEM: "Вопрос по таможне", CUSTOMS_RELEASED: "Таможня пройдена", DELIVERY_TO_WAREHOUSE: "В пути на склад", WAREHOUSE_RECEIVING: "Приёмка на складе", WAREHOUSE_INSPECTION: "Проверка на складе", READY_FOR_CUSTOMER: "Готово для клиента", HANDED_TO_DOMESTIC_CARRIER: "Передано локальному перевозчику", DELIVERED: "Доставлено", ORDER_CLOSED: "Заказ закрыт", ORDER_CANCELLED: "Заказ отменён", REFUND_IN_PROGRESS: "Возврат в обработке", REFUNDED: "Средства возвращены",
}
const statusCopy = INTERNAL_STATUS_LABELS
export const INTERNAL_STATUSES = Object.keys(INTERNAL_STATUS_LABELS).filter((status) => !["pending", "processing", "completed", "cancelled"].includes(status))

const issueCopy: Record<string, string> = { CUSTOMER_DECISION_REQUIRED: "Нужно решение клиента", ETA_CHANGED: "Срок изменён", PARTIAL_READY: "Готово частично", SUPPLIER_API_ERROR: "Ошибка поставщика", PRICE_REFRESH_FAILED: "Не обновилась цена", STOCK_REFRESH_FAILED: "Не обновились остатки", PURCHASE_PRICE_CHANGED: "Закупочная цена изменилась", OUT_OF_STOCK_AFTER_ORDER: "Нет в наличии после заказа", PAYMENT_ERROR: "Ошибка оплаты", TRACKING_ERROR: "Ошибка трекинга", MANUAL_PROCESSING_REQUIRED: "Нужна ручная обработка" }
const severityCopy: Record<string, string> = { low: "Информация", normal: "Обычная", high: "Важная", critical: "Критичная" }
export const ISSUE_CODES = Object.entries(issueCopy).map(([value, label]) => ({ value, label }))
export const ISSUE_SEVERITIES = Object.entries(severityCopy).map(([value, label]) => ({ value, label }))
export function issueLabel(code?: string) { return issueCopy[code || ""] || "Операционный вопрос" }
export function severityLabel(severity?: string) { return severityCopy[severity || ""] || "Внимание" }

const statusTone: Record<string, string> = {
  pending: "border-amber-700/30 bg-amber-50 text-amber-950",
  processing: "border-primary/40 bg-primary/12 text-foreground",
  completed: "border-foreground/18 bg-foreground text-background",
  cancelled: "border-destructive/25 bg-destructive/8 text-destructive",
}

export function statusLabel(status?: ManagerOrderStatus) {
  return statusCopy[status || ""] || status || "Статус не указан"
}

export function StatusBadge({ status }: { status?: ManagerOrderStatus }) {
  const resolved = status || "pending"
  return <span className={`inline-flex min-h-6 items-center border px-2 font-mono text-[10px] font-medium uppercase tracking-[0.12em] ${statusTone[resolved] || "border-border bg-secondary text-foreground"}`}>{statusLabel(resolved)}</span>
}

const slaCopy: Record<string, { label: string; tone: string }> = {
  overdue: { label: "SLA просрочен", tone: "border-destructive/35 bg-destructive/8 text-destructive" },
  due_soon: { label: "SLA скоро", tone: "border-amber-700/30 bg-amber-50 text-amber-950" },
  on_track: { label: "SLA в норме", tone: "border-primary/35 bg-primary/10 text-foreground" },
}

export function SlaBadge({ sla, requiresAction }: { sla?: string; requiresAction?: boolean }) {
  const resolved = sla ? slaCopy[sla] : undefined
  if (!resolved && !requiresAction) return <span className="text-xs text-muted-foreground">SLA не вернулся</span>
  const label = resolved?.label || "Требует действия"
  return <span className={`inline-flex min-h-6 items-center border px-2 font-mono text-[10px] font-medium uppercase tracking-[0.1em] ${resolved?.tone || "border-amber-700/30 bg-amber-50 text-amber-950"}`}>{label}</span>
}

export function formatDate(value?: string | number) {
  if (!value) return "—"
  const numeric = typeof value === "number" || /^\d+$/.test(String(value)) ? Number(value) : null
  const date = numeric === null ? new Date(value) : new Date(numeric)
  if (Number.isNaN(date.getTime())) return "—"
  return new Intl.DateTimeFormat("ru-RU", { day: "2-digit", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit" }).format(date)
}

export function formatRub(value?: number | null) {
  if (value === null || value === undefined || !Number.isFinite(value)) return "—"
  return new Intl.NumberFormat("ru-RU", { style: "currency", currency: "RUB", maximumFractionDigits: 2 }).format(value)
}

export function ManagerPageHeader({ eyebrow, title, description, actions }: { eyebrow: string; title: string; description?: string; actions?: ReactNode }) {
  return (
    <header className="flex flex-col gap-5 border-b border-foreground/14 pb-6 sm:flex-row sm:items-end sm:justify-between">
      <div>
        <p className="font-mono text-[10px] font-medium uppercase tracking-[0.16em] text-muted-foreground">{eyebrow}</p>
        <h1 className="mt-3 text-3xl font-medium tracking-[-0.045em] text-foreground sm:text-4xl">{title}</h1>
        {description && <p className="mt-3 max-w-2xl text-sm leading-6 text-muted-foreground">{description}</p>}
      </div>
      {actions && <div className="flex flex-wrap gap-3">{actions}</div>}
    </header>
  )
}

export function ManagerLoading({ label = "Загружаем данные" }: { label?: string }) {
  return <div className="manager-panel border border-border px-5 py-7 text-sm text-muted-foreground" role="status"><span className="mr-2 inline-block size-2 animate-pulse rounded-full bg-primary" />{label}</div>
}

export function ManagerError({ message, onRetry }: { message: string; onRetry?: () => void }) {
  return (
    <div className="manager-panel border border-destructive/35 px-5 py-6" role="alert">
      <div className="flex items-start gap-3">
        <WarningCircle size={21} className="mt-0.5 shrink-0 text-destructive" aria-hidden="true" />
        <div>
          <h2 className="text-base font-medium">Раздел недоступен</h2>
          <p className="mt-1 text-sm leading-6 text-muted-foreground">{message}</p>
          {onRetry && <button type="button" onClick={onRetry} className="mt-4 inline-flex h-11 items-center gap-2 border border-border px-3 text-sm font-medium hover:border-foreground focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"><ArrowClockwise size={16} /> Повторить</button>}
        </div>
      </div>
    </div>
  )
}

export function ManagerEmpty({ title, description, action }: { title: string; description: string; action?: ReactNode }) {
  return <div className="manager-panel border-y border-border px-5 py-12 sm:px-8"><h2 className="text-lg font-medium">{title}</h2><p className="mt-2 max-w-xl text-sm leading-6 text-muted-foreground">{description}</p>{action && <div className="mt-5">{action}</div>}</div>
}

export function Metric({ label, value, note }: { label: string; value: string | number; note?: string }) {
  return <section className="manager-panel border border-border p-4 sm:p-5"><p className="font-mono text-[10px] uppercase tracking-[0.13em] text-muted-foreground">{label}</p><p className="mt-4 text-3xl font-medium tracking-[-0.05em]">{value}</p>{note && <p className="mt-2 text-xs leading-5 text-muted-foreground">{note}</p>}</section>
}

export const managerInputClass = "h-11 w-full border border-border bg-card px-3 text-sm outline-none transition-colors placeholder:text-muted-foreground focus:border-foreground focus-visible:ring-2 focus-visible:ring-primary/60"
export const managerButtonClass = "inline-flex h-11 items-center justify-center gap-2 border border-foreground bg-foreground px-4 text-sm font-medium text-background transition-colors hover:bg-foreground/88 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary disabled:cursor-not-allowed disabled:opacity-55"
