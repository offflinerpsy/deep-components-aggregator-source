export const ORDER_STATUS = {
  pending: { label: "Новая", description: "Заявка принята и ожидает проверки менеджером." },
  processing: { label: "В работе", description: "Менеджер уточняет цену, наличие, срок и логистику." },
  completed: { label: "Завершена", description: "Работа по заявке завершена." },
  cancelled: { label: "Отменена", description: "Заявка закрыта без поставки." },
} as const

export type OrderStatus = keyof typeof ORDER_STATUS

export function getOrderStatus(value?: string) {
  return ORDER_STATUS[value as OrderStatus] || { label: value || "Статус уточняется", description: "Данные обновляются менеджером." }
}

export function formatOrderDate(value: string | number | null | undefined) {
  if (!value) return "Дата не указана"
  const numeric = typeof value === "number" || /^\d+$/.test(String(value)) ? Number(value) : null
  const date = numeric !== null ? new Date(numeric) : new Date(String(value))
  if (Number.isNaN(date.getTime())) return "Дата не указана"
  return new Intl.DateTimeFormat("ru-RU", { day: "2-digit", month: "long", year: "numeric" }).format(date)
}

export function getSnapshotTotal(snapshot: unknown, quantity: number) {
  if (!snapshot || typeof snapshot !== "object") return null
  const data = snapshot as Record<string, unknown>
  const direct = [data.quoted_total_rub, data.total_price_rub, data.totalRub, data.total]
  for (const value of direct) if (typeof value === "number" && Number.isFinite(value)) return value
  const unit = [data.quoted_unit_price_rub, data.final_price_rub, data.unit_price_rub, data.bestPriceRub, data.price]
  for (const value of unit) if (typeof value === "number" && Number.isFinite(value)) return value * Math.max(quantity || 1, 1)
  return null
}

export const CLIENT_STATUS = {
  ORDER_PLACED: { label: "Заявка принята", description: "Мы проверяем возможность поставки и условия." },
  AWAITING_PAYMENT: { label: "Ожидаем оплату", description: "Для продолжения нужна оплата по согласованным условиям." },
  PAYMENT_RECEIVED: { label: "Оплата получена", description: "Оплата принята, запускаем следующий этап." },
  PURCHASING: { label: "Закупаем у поставщика", description: "Подтверждаем заказ у поставщика." },
  SUPPLIER_CONFIRMED: { label: "Поставщик подтвердил", description: "Поставщик подтвердил поставку, готовим отправку." },
  IN_TRANSIT_TO_RUSSIA: { label: "В пути в Россию", description: "Груз следует по международному маршруту." },
  CUSTOMS_CLEARANCE: { label: "Таможенное оформление", description: "Груз проходит таможенное оформление." },
  AT_OUR_WAREHOUSE: { label: "На нашем складе", description: "Груз принят и готовится к следующей отправке." },
  OUT_FOR_DELIVERY: { label: "Передан в доставку", description: "Отправление передано перевозчику для доставки." },
  RECEIVED: { label: "Получено", description: "Работа по заявке завершена." },
  CANCELLED: { label: "Отменена", description: "Заявка отменена." },
  REFUND_IN_PROGRESS: { label: "Оформляем возврат", description: "Возврат средств находится в обработке." },
  REFUNDED: { label: "Средства возвращены", description: "Возврат средств завершён." },
} as const

export type CustomerOrderItem = { id?: string; mpn: string; manufacturer?: string; requestedQty: number; confirmedQty?: number; clientStatus: string; clientStatusLabel: string; forecastStartAt?: string; forecastEndAt?: string }
export type CustomerShipment = { id?: string; carrier?: string; trackingNumber?: string; trackingUrl?: string; forecastStartAt?: string; forecastEndAt?: string; shippedAt?: string; deliveredAt?: string }
export type CustomerLifecycle = { id: string; createdAt?: string; clientStatus: string; clientStatusLabel: string; customerMessage?: string }
export type CustomerOrder = { id: string; orderCode?: string; createdAt?: string; updatedAt?: string; mpn?: string; manufacturer?: string; qty: number; pricingSnapshot?: unknown; clientStatus: string; clientStatusLabel: string; clientStatusDescription: string; nextMilestone?: string; forecastStartAt?: string; forecastEndAt?: string; forecastKind?: string; forecastUpdatedAt?: string; forecastChangedAt?: string; customerActionMessage?: string; publicSignals: string[]; items: CustomerOrderItem[]; shipments: CustomerShipment[]; lifecycle: CustomerLifecycle[] }

const record = (value: unknown): Record<string, unknown> => value && typeof value === "object" && !Array.isArray(value) ? value as Record<string, unknown> : {}
const text = (value: unknown) => typeof value === "string" || typeof value === "number" ? String(value) : undefined
const number = (value: unknown) => typeof value === "number" && Number.isFinite(value) ? value : typeof value === "string" && Number.isFinite(Number(value)) ? Number(value) : undefined
const array = (value: unknown): unknown[] => Array.isArray(value) ? value : []
const publicStatus = (value?: string) => CLIENT_STATUS[value as keyof typeof CLIENT_STATUS] || { label: "Статус уточняется", description: "Менеджер уточняет информацию по заявке." }
const publicSignal = (value: unknown) => {
  if (typeof value === "string") return value
  const signal = record(value)
  return text(signal.public_signal ?? signal.publicSignal ?? signal.code)
}
const publicItem = (value: unknown): CustomerOrderItem => { const item = record(value); const status = text(item.client_status ?? item.clientStatus ?? item.status) || "ORDER_PLACED"; return { id: text(item.id), mpn: text(item.mpn ?? item.part_number) || "—", manufacturer: text(item.manufacturer), requestedQty: number(item.requested_qty ?? item.qty ?? item.quantity) ?? 0, confirmedQty: number(item.confirmed_qty ?? item.confirmedQty), clientStatus: status, clientStatusLabel: text(item.client_status_label ?? item.clientStatusLabel) || publicStatus(status).label, forecastStartAt: text(item.forecast_start_at ?? item.forecastStartAt), forecastEndAt: text(item.forecast_end_at ?? item.forecastEndAt) } }
const publicShipment = (value: unknown): CustomerShipment => { const shipment = record(value); return { id: text(shipment.id), carrier: text(shipment.carrier), trackingNumber: text(shipment.tracking_number ?? shipment.trackingNumber), trackingUrl: text(shipment.tracking_url ?? shipment.trackingUrl), forecastStartAt: text(shipment.forecast_start_at ?? shipment.forecastStartAt), forecastEndAt: text(shipment.forecast_end_at ?? shipment.forecastEndAt), shippedAt: text(shipment.shipped_at ?? shipment.shippedAt), deliveredAt: text(shipment.delivered_at ?? shipment.deliveredAt) } }

export function customerOrder(value: unknown): CustomerOrder {
  const response = record(value); const source = Object.keys(record(response.order)).length ? record(response.order) : response
  const clientStatus = text(source.client_status ?? source.clientStatus ?? source.status) || "ORDER_PLACED"
  const fallbackItems = text(source.mpn ?? source.part_number) ? [source] : []
  const lifecycleRaw = array(source.lifecycle).length ? array(source.lifecycle) : array(source.public_lifecycle ?? source.publicLifecycle)
  const items = (array(source.items).length ? array(source.items) : fallbackItems).map(publicItem)
  const firstItem = items[0]
  return { id: text(source.id ?? source._id) || "", orderCode: text(source.order_code ?? source.orderCode), createdAt: text(source.created_at ?? source.createdAt), updatedAt: text(source.updated_at ?? source.updatedAt), mpn: text(source.mpn ?? source.part_number) ?? firstItem?.mpn, manufacturer: text(source.manufacturer) ?? firstItem?.manufacturer, qty: number(source.qty ?? source.quantity) ?? firstItem?.requestedQty ?? 0, pricingSnapshot: source.pricing_snapshot ?? source.pricingSnapshot, clientStatus, clientStatusLabel: text(source.client_status_label ?? source.clientStatusLabel ?? source.client_label) || publicStatus(clientStatus).label, clientStatusDescription: text(source.client_status_description ?? source.clientStatusDescription ?? source.client_description) || publicStatus(clientStatus).description, nextMilestone: text(source.next_milestone ?? source.nextMilestone), forecastStartAt: text(source.forecast_start_at ?? source.forecastStartAt), forecastEndAt: text(source.forecast_end_at ?? source.forecastEndAt), forecastKind: text(source.forecast_kind ?? source.forecastKind), forecastUpdatedAt: text(source.forecast_updated_at ?? source.forecastUpdatedAt), forecastChangedAt: text(source.forecast_changed_at ?? source.forecastChangedAt), customerActionMessage: text(source.customer_action_message ?? source.customerActionMessage ?? source.customer_action), publicSignals: array(source.public_signals ?? source.publicSignals).map(publicSignal).filter((signal): signal is string => Boolean(signal)), items, shipments: array(source.shipments).map(publicShipment), lifecycle: lifecycleRaw.map((entry, index) => { const event = record(entry); const status = text(event.client_status ?? event.clientStatus) || clientStatus; return { id: text(event.id ?? event._id) || String(index), createdAt: text(event.created_at ?? event.createdAt ?? event.ts), clientStatus: status, clientStatusLabel: text(event.client_status_label ?? event.clientStatusLabel ?? event.client_label) || publicStatus(status).label, customerMessage: text(event.customer_message ?? event.customerMessage) } }) }
}

export function formatForecast(start?: string, end?: string, kind?: string) {
  if (!start && !end) return "Срок уточняется"
  const prefix = kind === "delivery" ? "Доставка" : kind === "availability" ? "Ожидаем" : "Ориентир"
  if (start && end) return `${prefix}: ${formatOrderDate(start)} — ${formatOrderDate(end)}`
  return `${prefix}: ${formatOrderDate(start || end)}`
}

export const INTERNAL_STATUSES = ["NEW_ORDER", "ORDER_REVIEW", "PRICE_REVIEW", "AVAILABILITY_REVIEW", "PRICE_CHANGED", "INSUFFICIENT_STOCK", "SUPPLY_FEASIBILITY_REVIEW", "INVOICE_ISSUED", "AWAITING_PAYMENT", "PAYMENT_REVIEW", "PAYMENT_CONFIRMED", "READY_FOR_PURCHASE", "PURCHASE_QUEUED", "SENT_TO_SUPPLIER", "AWAITING_SUPPLIER_CONFIRMATION", "SUPPLIER_CONFIRMED", "PARTIALLY_CONFIRMED", "BACKORDER", "SUPPLIER_PICKING", "READY_FOR_EXPORT", "HANDED_TO_INTERNATIONAL_CARRIER", "EXPORT_TRANSIT", "TRANSIT_HUB", "CUSTOMS_CLEARANCE", "CUSTOMS_PROBLEM", "CUSTOMS_RELEASED", "DELIVERY_TO_WAREHOUSE", "WAREHOUSE_RECEIVING", "WAREHOUSE_INSPECTION", "READY_FOR_CUSTOMER", "HANDED_TO_DOMESTIC_CARRIER", "DELIVERED", "ORDER_CLOSED", "ORDER_CANCELLED", "REFUND_IN_PROGRESS", "REFUNDED"] as const

const internalStatusLabels: Record<string, string> = { NEW_ORDER: "Новая заявка", ORDER_REVIEW: "Проверка заявки", PRICE_REVIEW: "Проверка цены", AVAILABILITY_REVIEW: "Проверка наличия", PRICE_CHANGED: "Цена изменилась", INSUFFICIENT_STOCK: "Недостаточно на складе", SUPPLY_FEASIBILITY_REVIEW: "Проверка возможности поставки", INVOICE_ISSUED: "Счёт выставлен", AWAITING_PAYMENT: "Ожидаем оплату", PAYMENT_REVIEW: "Проверка оплаты", PAYMENT_CONFIRMED: "Оплата подтверждена", READY_FOR_PURCHASE: "Готово к закупке", PURCHASE_QUEUED: "Закупка в очереди", SENT_TO_SUPPLIER: "Отправлено поставщику", AWAITING_SUPPLIER_CONFIRMATION: "Ждём подтверждения поставщика", SUPPLIER_CONFIRMED: "Поставщик подтвердил", PARTIALLY_CONFIRMED: "Подтверждено частично", BACKORDER: "Ожидается поставка", SUPPLIER_PICKING: "Комплектуется поставщиком", READY_FOR_EXPORT: "Готово к отправке", HANDED_TO_INTERNATIONAL_CARRIER: "Передано международному перевозчику", EXPORT_TRANSIT: "Международная перевозка", TRANSIT_HUB: "Транзитный хаб", CUSTOMS_CLEARANCE: "Таможенное оформление", CUSTOMS_PROBLEM: "Вопрос по таможне", CUSTOMS_RELEASED: "Таможня пройдена", DELIVERY_TO_WAREHOUSE: "В пути на склад", WAREHOUSE_RECEIVING: "Приёмка на складе", WAREHOUSE_INSPECTION: "Проверка на складе", READY_FOR_CUSTOMER: "Готово для клиента", HANDED_TO_DOMESTIC_CARRIER: "Передано локальному перевозчику", DELIVERED: "Доставлено", ORDER_CLOSED: "Заказ закрыт", ORDER_CANCELLED: "Заказ отменён", REFUND_IN_PROGRESS: "Возврат в обработке", REFUNDED: "Средства возвращены" }

export function statusLabel(status: string) { return internalStatusLabels[status] || "Статус уточняется" }
