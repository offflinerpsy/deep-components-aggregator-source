import "server-only"

export type CatalogTreeNode = {
  id: number
  name: string
  slug: string
  parent_id?: number | null
  is_leaf: boolean | number
  icon_url?: string | null
  source_name?: string
}

export type CatalogTreeChildren = Record<string, CatalogTreeNode[]>

// The aggregator binds IPv4 on the VM. Using `localhost` makes Node's SSR
// resolve to IPv6 there, so the server response would fall back to a skeleton
// while the browser later happened to recover through the public API rewrite.
const CATALOG_API = "http://127.0.0.1:9201/api/catalog"

async function catalogFetch<T>(path: string): Promise<T> {
  const response = await fetch(`${CATALOG_API}${path}`, { cache: "no-store" })
  if (!response.ok) throw new Error(`Catalog tree request failed: ${response.status}`)
  return response.json() as Promise<T>
}

export async function fetchCatalogRoots(): Promise<CatalogTreeNode[]> {
  const payload = await catalogFetch<{ categories?: CatalogTreeNode[] }>("/categories?locale=ru")
  return Array.isArray(payload.categories) ? payload.categories : []
}

export async function fetchCatalogChildren(id: number | string): Promise<CatalogTreeNode[]> {
  const payload = await catalogFetch<{ subcategories?: CatalogTreeNode[] }>(`/category-id/${encodeURIComponent(String(id))}/children?locale=ru`)
  return Array.isArray(payload.subcategories) ? payload.subcategories : []
}

export async function fetchCatalogInitialTree(openNodeIds: Array<number | string> = []) {
  const roots = await fetchCatalogRoots()
  // The first branch is the initial catalog view. Fetch it on the server too,
  // otherwise the page paints a selected root with an empty body and waits for
  // a client-side request before a visitor can browse it.
  const uniqueIds = [...new Set([roots[0]?.id, ...openNodeIds].filter((id): id is number | string => id !== undefined && id !== null).map(String))]
  const children = await Promise.all(uniqueIds.map(async (id) => [id, await fetchCatalogChildren(id)] as const))
  return { roots, children: Object.fromEntries(children) as CatalogTreeChildren }
}
