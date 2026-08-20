export class ManagerApiError extends Error {
  readonly status: number
  readonly code?: string

  constructor(message: string, status = 0, code?: string) {
    super(message)
    this.name = "ManagerApiError"
    this.status = status
    this.code = code
  }
}

export function isAbortError(error: unknown) {
  return error instanceof DOMException && error.name === "AbortError"
}

export function normalizeManagerError(error: unknown) {
  if (error instanceof ManagerApiError) return error
  if (isAbortError(error)) return new ManagerApiError("Запрос отменён.")
  if (error instanceof Error) return new ManagerApiError(error.message || "Сервис временно недоступен.")
  return new ManagerApiError("Сервис временно недоступен.")
}
