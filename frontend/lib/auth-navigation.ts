const SAFE_ORIGIN = "https://components.example"

/**
 * Redirect only to a relative path on this site. Authentication must never turn
 * a query parameter into an off-site redirect.
 */
export function getSafeInternalPath(value: string | null, fallback = "/account") {
  if (!value || !value.startsWith("/") || value.startsWith("//") || value.includes("\\")) {
    return fallback
  }

  try {
    const target = new URL(value, SAFE_ORIGIN)
    return target.origin === SAFE_ORIGIN ? `${target.pathname}${target.search}${target.hash}` : fallback
  } catch {
    return fallback
  }
}

export function withSafeNext(pathname: string, next: string | null) {
  const safeNext = getSafeInternalPath(next)
  return `${pathname}?next=${encodeURIComponent(safeNext)}`
}
