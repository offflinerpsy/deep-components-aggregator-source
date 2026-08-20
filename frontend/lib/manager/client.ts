import {
  adminIdentity,
  managerAuditEvents,
  managerClientRecord,
  managerClients,
  managerCurrencyRates,
  managerDashboard,
  managerNotifications,
  managerOrder,
  managerOrders,
  managerPage,
  managerPages,
  managerPricing,
  type AdminIdentity,
  type ManagerAuditEvent,
  type ManagerClient,
  type ManagerClientsPage,
  type ManagerCurrencyRates,
  type ManagerDashboard,
  type ManagerNotificationSettings,
  type ManagerOrder,
  type ManagerOrdersPage,
  type ManagerPage,
  type ManagerPricingSettings,
} from "./contracts"
import { ManagerApiError } from "./errors"

type RequestOptions = Omit<RequestInit, "body" | "signal"> & { body?: unknown; signal?: AbortSignal }

export interface OrderFilters {
  q?: string
  status?: string
  internalStatus?: string
  requiresAction?: boolean
  sla?: "overdue" | "due_soon" | "on_track"
  assigneeId?: string
  actionDueBefore?: number
  date?: string
  page?: number
  limit?: number
}

export interface PageInput {
  title: string
  slug: string
  content: string
  isPublished: boolean
  position: "header" | "footer" | "both"
  sortOrder: number
}

function detailFromBody(value: unknown) {
  if (!value || typeof value !== "object" || Array.isArray(value)) return undefined
  const record = value as Record<string, unknown>
  return typeof record.message === "string" ? record.message : typeof record.error === "string" ? record.error : undefined
}

async function request(path: string, options: RequestOptions = {}) {
  const { body, signal, headers, ...init } = options
  const controller = new AbortController()
  const abortFromCaller = () => controller.abort()
  signal?.addEventListener("abort", abortFromCaller, { once: true })
  const timeout = window.setTimeout(() => controller.abort(), 20_000)

  try {
    const response = await fetch(path, {
      ...init,
      signal: controller.signal,
      credentials: "include",
      cache: "no-store",
      headers: { Accept: "application/json", ...(body !== undefined ? { "Content-Type": "application/json" } : {}), ...headers },
      body: body === undefined ? undefined : JSON.stringify(body),
    })
    const contentType = response.headers.get("content-type") || ""
    const payload: unknown = contentType.includes("application/json") ? await response.json().catch(() => null) : null

    if (!response.ok) {
      throw new ManagerApiError(detailFromBody(payload) || (response.status === 401 ? "Сеанс менеджера завершён." : "Операция недоступна. Проверьте подключение и права доступа."), response.status)
    }
    return payload
  } finally {
    window.clearTimeout(timeout)
    signal?.removeEventListener("abort", abortFromCaller)
  }
}

function query(values: Record<string, string | number | undefined>) {
  const params = new URLSearchParams()
  for (const [key, value] of Object.entries(values)) if (value !== undefined && value !== "") params.set(key, String(value))
  const serialized = params.toString()
  return serialized ? `?${serialized}` : ""
}

function dateRange(value?: string) {
  if (!value) return {}
  const start = new Date(`${value}T00:00:00`)
  if (Number.isNaN(start.getTime())) return {}
  const end = new Date(start)
  end.setDate(end.getDate() + 1)
  end.setMilliseconds(end.getMilliseconds() - 1)
  return { from: start.getTime(), to: end.getTime() }
}

function pageBody(input: PageInput) {
  return {
    title: input.title,
    slug: input.slug,
    content: input.content,
    is_published: input.isPublished,
    position: input.position,
    sort_order: input.sortOrder,
  }
}

export const managerClient = {
  async login(email: string, password: string, signal?: AbortSignal) {
    return request("/auth/admin/login", { method: "POST", body: { email, password }, signal })
  },

  async me(signal?: AbortSignal): Promise<AdminIdentity> {
    const payload = await request("/auth/admin/me", { signal })
    const identity = adminIdentity(payload)
    if (!identity) throw new ManagerApiError("Сервер не вернул данные текущего менеджера.", 502)
    return identity
  },

  async logout(signal?: AbortSignal) {
    await request("/auth/admin/logout", { method: "POST", signal })
  },

  async dashboard(signal?: AbortSignal): Promise<ManagerDashboard> {
    return managerDashboard(await request("/api/admin/dashboard", { signal }))
  },

  async orders(filters: OrderFilters = {}, signal?: AbortSignal): Promise<ManagerOrdersPage> {
    const limit = filters.limit ?? 50
    const page = Math.max(filters.page ?? 1, 1)
    return managerOrders(await request(`/api/admin/orders${query({ q: filters.q, status: filters.status, internal_status: filters.internalStatus, requires_action: filters.requiresAction ? 1 : undefined, sla: filters.sla, assignee_id: filters.assigneeId, action_due_before: filters.actionDueBefore, limit, offset: (page - 1) * limit, ...dateRange(filters.date) })}`, { signal }))
  },

  async order(id: string, signal?: AbortSignal): Promise<ManagerOrder> {
    return managerOrder(await request(`/api/admin/orders/${encodeURIComponent(id)}`, { signal }))
  },

  async updateOrder(id: string, input: { status: string; comment?: string }, signal?: AbortSignal) {
    await request(`/api/admin/orders/${encodeURIComponent(id)}`, { method: "PATCH", body: input, signal })
  },

  async transitionOrder(id: string, input: Record<string, unknown>, signal?: AbortSignal): Promise<ManagerOrder> {
    return managerOrder(await request(`/api/admin/orders/${encodeURIComponent(id)}/lifecycle`, { method: "PATCH", body: input, signal }))
  },

  async transitionItem(orderId: string, itemId: string, input: Record<string, unknown>, signal?: AbortSignal): Promise<ManagerOrder> {
    return managerOrder(await request(`/api/admin/orders/${encodeURIComponent(orderId)}/items/${encodeURIComponent(itemId)}/lifecycle`, { method: "PATCH", body: input, signal }))
  },

  async createIssue(orderId: string, input: Record<string, unknown>, signal?: AbortSignal): Promise<ManagerOrder> {
    return managerOrder(await request(`/api/admin/orders/${encodeURIComponent(orderId)}/issues`, { method: "POST", body: input, signal }))
  },

  async updateIssue(orderId: string, issueId: string, input: Record<string, unknown>, signal?: AbortSignal): Promise<ManagerOrder> {
    return managerOrder(await request(`/api/admin/orders/${encodeURIComponent(orderId)}/issues/${encodeURIComponent(issueId)}`, { method: "PATCH", body: input, signal }))
  },

  async createShipment(orderId: string, input: Record<string, unknown>, signal?: AbortSignal): Promise<ManagerOrder> {
    return managerOrder(await request(`/api/admin/orders/${encodeURIComponent(orderId)}/shipments`, { method: "POST", body: input, signal }))
  },

  async updateShipment(orderId: string, shipmentId: string, input: Record<string, unknown>, signal?: AbortSignal): Promise<ManagerOrder> {
    return managerOrder(await request(`/api/admin/orders/${encodeURIComponent(orderId)}/shipments/${encodeURIComponent(shipmentId)}`, { method: "PATCH", body: input, signal }))
  },

  async pages(signal?: AbortSignal): Promise<ManagerPage[]> {
    return managerPages(await request("/api/admin/pages", { signal }))
  },

  async page(id: string, signal?: AbortSignal): Promise<ManagerPage> {
    return managerPage(await request(`/api/admin/pages/${encodeURIComponent(id)}`, { signal }))
  },

  async createPage(input: PageInput, signal?: AbortSignal): Promise<ManagerPage> {
    const created = managerPage(await request("/api/admin/pages", { method: "POST", body: pageBody(input), signal }))
    if (!created.id) throw new ManagerApiError("Сервер не вернул идентификатор созданной страницы.", 502)
    return managerClient.page(created.id, signal)
  },

  async updatePage(id: string, input: PageInput, signal?: AbortSignal): Promise<ManagerPage> {
    await request(`/api/admin/pages/${encodeURIComponent(id)}`, { method: "PATCH", body: pageBody(input), signal })
    return managerClient.page(id, signal)
  },

  async deletePage(id: string, signal?: AbortSignal) {
    await request(`/api/admin/pages/${encodeURIComponent(id)}`, { method: "DELETE", signal })
  },

  async clients(filters: Pick<OrderFilters, "q" | "page" | "limit"> = {}, signal?: AbortSignal): Promise<ManagerClientsPage> {
    const limit = filters.limit ?? 25
    const page = Math.max(filters.page ?? 1, 1)
    return managerClients(await request(`/api/admin/clients${query({ q: filters.q, limit, offset: (page - 1) * limit })}`, { signal }))
  },

  async client(id: string, signal?: AbortSignal): Promise<ManagerClient> {
    return managerClientRecord(await request(`/api/admin/clients/${encodeURIComponent(id)}`, { signal }))
  },

  async pricing(signal?: AbortSignal): Promise<ManagerPricingSettings> {
    return managerPricing(await request("/api/admin/settings/pricing", { signal }))
  },

  async updatePricing(markupPercent: number, pricingCurrency: "USD" | "EUR", signal?: AbortSignal): Promise<ManagerPricingSettings> {
    return managerPricing(await request("/api/admin/settings/pricing", { method: "PATCH", body: { markup_percentage: markupPercent, pricing_currency: pricingCurrency }, signal }))
  },

  async currencyRates(signal?: AbortSignal): Promise<ManagerCurrencyRates> {
    return managerCurrencyRates(await request("/api/currency/rates", { signal }))
  },

  async notifications(signal?: AbortSignal): Promise<ManagerNotificationSettings> {
    return managerNotifications(await request("/api/admin/settings/notifications", { signal }))
  },

  async updateNotifications(adminNotifyEmail: string | null, signal?: AbortSignal): Promise<ManagerNotificationSettings> {
    return managerNotifications(await request("/api/admin/settings/notifications", { method: "PATCH", body: { admin_notify_email: adminNotifyEmail }, signal }))
  },

  async auditEvents(signal?: AbortSignal): Promise<ManagerAuditEvent[]> {
    return managerAuditEvents(await request("/api/admin/audit-events", { signal }))
  },
}
