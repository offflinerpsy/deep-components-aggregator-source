"use client"

import { useEffect, useMemo, useRef, useState } from "react"
import Link from "next/link"
import { usePathname, useRouter, useSearchParams } from "next/navigation"
import { useReducedMotion } from "framer-motion"
import { CaretDown, CaretLeft, CaretRight, Faders, Package, X } from "@phosphor-icons/react"
import { Button } from "@/components/ui/button"
import { CategoryPreview, type CatalogCategory } from "@/components/catalog/CategoryMediaGrid"
import { cn } from "@/lib/utils"

type CatalogRow = {
  source: string
  mpn: string
  raw_id?: string
  manufacturer: string
  title: string
  description_short?: string
  stock?: number | null
  min_price_rub?: number
  image_url?: string | null
}

type FacetValue = { id: string; label: string; count?: number | null }
type ParameterFacet = { parameterId: string; name: string; type: string; category?: FacetValue | null; values: FacetValue[] }
type CategorySuggestion = {
  root: { id: string; name: string; count: number | null } | null
  category: { id: string; name: string; count: number | null }
  score: number | null
  imageUrl: string | null
  slug?: string
}

type CatalogResponse = {
  ok: boolean
  rows: CatalogRow[]
  total: number
  page: number
  pageSize: number
  pageCount: number
  hasNextPage: boolean
  categories: CategorySuggestion[]
  categoryDiscovery?: { source: string; complete: boolean; cacheHit?: boolean; pending?: boolean; scannedProducts?: number; totalProducts?: number; reason?: string | null }
  facets: {
    manufacturers: FacetValue[]
    packaging: FacetValue[]
    status: FacetValue[]
    series: FacetValue[]
    parameters: ParameterFacet[]
  }
}

const EMPTY_FACETS: CatalogResponse["facets"] = { manufacturers: [], packaging: [], status: [], series: [], parameters: [] }
const ARRAY_KEYS = ["manufacturer", "packaging", "status", "series", "option"] as const
const JUNK_VALUES = new Set(["", "*", "-", "—", "n/a", "na", "none", "null", "unknown"])

function meaningfulValues(values: FacetValue[]) {
  const seen = new Set<string>()
  return values.filter((value) => {
    const label = value.label.trim()
    const key = label.toLowerCase()
    if (!value.id || JUNK_VALUES.has(key) || seen.has(key)) return false
    seen.add(key)
    return true
  })
}

function selectedValues(params: URLSearchParams, key: string) {
  return params.getAll(key).flatMap((value) => value.split(",")).filter(Boolean)
}

function categoryHref(category: CategorySuggestion, query: string) {
  const params = new URLSearchParams({ category: category.category.id })
  if (query) params.set("q", query)
  return `/results?${params.toString()}`
}

function TopCategoryResults({ categories, query }: { categories: CategorySuggestion[]; query: string }) {
  const reduceMotion = useReducedMotion()
  if (!categories.length) return null
  return (
    <section className="border border-border bg-card p-4 shadow-[0_12px_28px_-28px_rgba(24,27,22,0.7)] sm:p-5" aria-labelledby="top-category-results-title">
      <div className="flex flex-wrap items-end justify-between gap-3 border-b border-border pb-4">
        <div><p className="eyebrow">Поиск по каталогу</p><h2 id="top-category-results-title" className="mt-2 text-lg font-semibold tracking-[-0.025em]">Подходящие категории</h2></div>
        <p className="text-xs text-muted-foreground">Уточните раздел, чтобы сузить выдачу</p>
      </div>
      <ul className="mt-4 grid gap-3 sm:grid-cols-2">
        {categories.map((item) => (
          <li key={`${item.root?.id || "root"}-${item.category.id}`} className="min-w-0">
            <Link href={categoryHref(item, query)} className="group grid min-w-0 grid-cols-[5rem_minmax(0,1fr)] items-center gap-3 rounded-lg p-2 transition-colors hover:bg-secondary/65 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring sm:grid-cols-[5.5rem_minmax(0,1fr)]">
              <CategoryPreview
                category={{ id: Number(item.category.id), name: item.category.name, slug: item.slug || "", is_leaf: true } satisfies CatalogCategory}
                reduceMotion={reduceMotion}
                compact
              />
              <span className="flex min-w-0 flex-col justify-center">
                <span className="line-clamp-2 break-words text-sm font-medium leading-5 text-foreground group-hover:text-primary">{item.category.name}</span>
                <span className="mt-1 truncate text-xs text-muted-foreground">{item.root?.name || "Каталог компонентов"}</span>
                <span className="mt-2 font-mono text-[11px] tabular-nums text-muted-foreground">{item.category.count ? `${item.category.count.toLocaleString("ru-RU")} поз.` : "Открыть"}</span>
              </span>
            </Link>
          </li>
        ))}
      </ul>
    </section>
  )
}

function ProductRow({ row }: { row: CatalogRow }) {
  return (
    <Link href={`/product/${encodeURIComponent(row.mpn)}`} className="group grid gap-4 border-b border-border bg-card px-4 py-5 transition-colors hover:bg-secondary/45 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring sm:grid-cols-[88px_1fr_auto] sm:px-5">
      <div className="grid size-[88px] place-items-center overflow-hidden rounded-lg bg-background outline outline-1 -outline-offset-1 outline-black/10 dark:outline-white/10">
        {row.image_url ? <img src={row.image_url} alt="" className="h-full w-full object-contain p-2" /> : <Package size={28} className="text-muted-foreground" aria-hidden="true" />}
      </div>
      <div className="min-w-0">
        <div className="grid gap-1 text-xs sm:grid-cols-2 sm:gap-x-5">
          <p><span className="text-muted-foreground">Артикул DigiKey:</span> <span className="font-mono font-semibold text-foreground">{row.raw_id || "Уточняется"}</span></p>
          <p><span className="text-muted-foreground">Артикул производителя:</span> <span className="font-mono font-semibold text-primary">{row.mpn}</span></p>
        </div>
        <p className="mt-3 text-sm font-medium text-foreground">{row.manufacturer}</p>
        <p className="mt-1 line-clamp-2 text-sm leading-6 text-muted-foreground">{row.title || row.description_short}</p>
        <p className="mt-3 text-xs text-muted-foreground">{typeof row.stock === "number" ? row.stock > 0 ? `В наличии: ${row.stock.toLocaleString("ru-RU")} шт.` : "Нет в наличии" : "Наличие уточняется"}</p>
      </div>
      <div className="flex items-end justify-between gap-3 sm:min-w-36 sm:flex-col sm:items-end">
        <p className="text-right font-semibold tabular-nums text-foreground">{Number(row.min_price_rub || 0) > 0 ? `${Number(row.min_price_rub).toLocaleString("ru-RU", { minimumFractionDigits: 2 })} ₽` : "Цена по запросу"}</p>
        <span className="inline-flex h-10 items-center rounded-full bg-foreground px-4 text-sm font-medium text-background transition-transform active:scale-[0.96]">Подробнее</span>
      </div>
    </Link>
  )
}

function FacetGroup({ title, values, selected, onToggle, limit = 8 }: { title: string; values: FacetValue[]; selected: string[]; onToggle: (id: string) => void; limit?: number }) {
  const cleanValues = meaningfulValues(values)
  const visibleValues = cleanValues.filter((value) => cleanValues.length >= 2 || selected.includes(value.id))
  if (!visibleValues.length) return null
  return (
    <fieldset className="min-w-0 space-y-2.5">
      <legend className="max-w-full break-words text-sm font-semibold text-foreground">{title}</legend>
      <div className="space-y-1.5">
        {visibleValues.slice(0, limit).map((value) => (
          <label key={value.id} className="grid min-h-8 min-w-0 cursor-pointer grid-cols-[1rem_minmax(0,1fr)_auto] items-start gap-2.5 text-sm">
            <input type="checkbox" checked={selected.includes(value.id)} onChange={() => onToggle(value.id)} className="size-4 accent-[var(--primary)]" />
            <span className="min-w-0 break-words leading-5 text-muted-foreground">{value.label}</span>
            {Number.isFinite(Number(value.count)) && Number(value.count) > 0 ? <span className="pl-1 font-mono text-[11px] tabular-nums text-muted-foreground">{Number(value.count).toLocaleString("ru-RU")}</span> : null}
          </label>
        ))}
      </div>
    </fieldset>
  )
}

export function CatalogDiscovery({ categoryId, categoryName }: { categoryId?: string; categoryName?: string }) {
  const router = useRouter()
  const pathname = usePathname()
  const searchParams = useSearchParams()
  const query = searchParams.get("q")?.trim() || ""
  const page = Math.max(1, Number(searchParams.get("page") || 1))
  const [data, setData] = useState<CatalogResponse | null>(null)
  const [state, setState] = useState<"loading" | "ready" | "error">("loading")
  const [filtersOpen, setFiltersOpen] = useState(false)
  const [desktopFiltersOpen, setDesktopFiltersOpen] = useState(false)
  const [draftFilters, setDraftFilters] = useState("")
  const filterTriggerRef = useRef<HTMLButtonElement>(null)
  const filterDialogRef = useRef<HTMLElement>(null)
  const filterCloseRef = useRef<HTMLButtonElement>(null)

  const requestParams = useMemo(() => {
    const params = new URLSearchParams()
    if (query) params.set("q", query)
    if (categoryId || searchParams.get("category")) params.set("category", categoryId || searchParams.get("category") || "")
    params.set("page", String(page))
    params.set("pageSize", "24")
    params.set("locale", "ru")
    for (const key of ARRAY_KEYS) selectedValues(searchParams, key).forEach((value) => params.append(key, value))
    for (const [key, value] of searchParams.entries()) if (/^p_\d+$/.test(key)) params.append(key, value)
    if (searchParams.get("parameterCategory")) params.set("parameterCategory", searchParams.get("parameterCategory") || "")
    if (searchParams.get("sort")) params.set("sort", searchParams.get("sort") || "")
    if (searchParams.get("order")) params.set("order", searchParams.get("order") || "")
    return params
  }, [categoryId, page, query, searchParams])

  useEffect(() => {
    if (!query && !requestParams.get("category")) { setData(null); setState("ready"); return }
    const controller = new AbortController()
    setState("loading")
    fetch(`/api/catalog/search?${requestParams.toString()}`, { signal: controller.signal, cache: "no-store" })
      .then((response) => response.ok ? response.json() : Promise.reject(new Error(String(response.status))))
      .then(async (payload: CatalogResponse) => {
        let categories = payload.categories || []
        if (categoryId) {
          try {
            const response = await fetch(`/api/catalog/category-id/${encodeURIComponent(categoryId)}/children?locale=ru`, { signal: controller.signal })
            if (response.ok) {
              const local = await response.json()
              if (Array.isArray(local?.subcategories) && local.subcategories.length) {
                categories = local.subcategories.slice(0, 12).map((item: { id: string | number; name: string; slug?: string }) => ({
                  root: { id: String(categoryId), name: categoryName || local?.category?.name || "Каталог", count: null },
                  category: { id: String(item.id), name: item.name, count: null },
                  score: null,
                  imageUrl: null,
                  slug: item.slug,
                }))
              }
            }
          } catch { /* keep DigiKey category suggestions */ }
        }
        setData({ ...payload, categories })
        setState("ready")
      })
      .catch((error) => { if (error.name !== "AbortError") setState("error") })
    return () => controller.abort()
  }, [categoryId, categoryName, query, requestParams])

  useEffect(() => {
    if (!data?.categoryDiscovery?.pending || state !== "ready") return
    const timer = window.setTimeout(() => {
      const statusParams = new URLSearchParams({ q: query })
      fetch(`/api/catalog/search/category-status?${statusParams.toString()}`, { cache: "no-store" })
        .then((response) => response.ok ? response.json() : Promise.reject(new Error(String(response.status))))
        .then((payload: Pick<CatalogResponse, "categories" | "categoryDiscovery">) => {
          if (!payload.categoryDiscovery) return
          setData((current) => current ? { ...current, categories: payload.categories || current.categories, categoryDiscovery: payload.categoryDiscovery } : current)
        })
        .catch(() => {})
    }, 5000)
    return () => window.clearTimeout(timer)
  }, [data?.categoryDiscovery?.pending, data?.categoryDiscovery?.scannedProducts, query, state])

  useEffect(() => {
    if (!filtersOpen) return
    const previousOverflow = document.body.style.overflow
    document.body.style.overflow = "hidden"
    filterCloseRef.current?.focus()

    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        event.preventDefault()
        setFiltersOpen(false)
        return
      }
      if (event.key !== "Tab") return
      const focusable = Array.from(filterDialogRef.current?.querySelectorAll<HTMLElement>("button:not([disabled]), input:not([disabled]), select:not([disabled]), a[href], [tabindex]:not([tabindex='-1'])") || [])
      if (!focusable.length) return
      const first = focusable[0]
      const last = focusable[focusable.length - 1]
      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault()
        last.focus()
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault()
        first.focus()
      }
    }

    document.addEventListener("keydown", onKeyDown)
    return () => {
      document.removeEventListener("keydown", onKeyDown)
      document.body.style.overflow = previousOverflow
      filterTriggerRef.current?.focus()
    }
  }, [filtersOpen])

  useEffect(() => {
    setDraftFilters(searchParams.toString())
  }, [searchParams])

  const replaceParams = (update: (params: URLSearchParams) => void) => {
    const params = new URLSearchParams(searchParams.toString())
    update(params)
    params.delete("page")
    router.push(`${pathname}?${params.toString()}`)
  }
  const goPage = (next: number) => {
    const params = new URLSearchParams(searchParams.toString())
    if (next <= 1) params.delete("page"); else params.set("page", String(next))
    router.push(`${pathname}?${params.toString()}`)
    window.scrollTo({ top: 0, behavior: "smooth" })
  }
  const facets = data?.facets || EMPTY_FACETS
  const draftParams = new URLSearchParams(draftFilters)
  const toggleDraft = (key: string, id: string) => {
    const params = new URLSearchParams(draftFilters)
    const current = selectedValues(params, key)
    params.delete(key)
    const next = current.includes(id) ? current.filter((value) => value !== id) : [...current, id]
    next.forEach((value) => params.append(key, value))
    setDraftFilters(params.toString())
  }
  const toggleParameterDraft = (parameter: ParameterFacet, id: string) => {
    const key = `p_${parameter.parameterId}`
    const params = new URLSearchParams(draftFilters)
    const current = selectedValues(params, key)
    params.delete(key)
    const next = current.includes(id) ? current.filter((value) => value !== id) : [...current, id]
    next.forEach((value) => params.append(key, value))
    if (parameter.category?.id) params.set("parameterCategory", parameter.category.id)
    setDraftFilters(params.toString())
  }
  const resetDraft = () => {
    const params = new URLSearchParams(searchParams.toString())
    ARRAY_KEYS.forEach((key) => params.delete(key))
    for (const key of Array.from(params.keys())) if (/^p_\d+$/.test(key)) params.delete(key)
    params.delete("parameterCategory")
    setDraftFilters(params.toString())
  }
  const applyDraft = () => {
    const params = new URLSearchParams(draftFilters)
    params.delete("page")
    router.push(`${pathname}?${params.toString()}`)
    setDesktopFiltersOpen(false)
    setFiltersOpen(false)
  }
  const selectedFilterCount = ARRAY_KEYS.reduce((total, key) => total + selectedValues(searchParams, key).length, 0)
    + Array.from(searchParams.keys()).filter((key) => /^p_\d+$/.test(key)).reduce((total, key) => total + selectedValues(searchParams, key).length, 0)
  const filterPanel = (
    <div className="min-w-0">
      <div className="grid grid-cols-[repeat(auto-fit,minmax(15rem,1fr))] gap-x-6 gap-y-6">
        <FacetGroup title="Производитель" values={facets.manufacturers} selected={selectedValues(draftParams, "manufacturer")} onToggle={(id) => toggleDraft("manufacturer", id)} />
        <FacetGroup title="Упаковка" values={facets.packaging} selected={selectedValues(draftParams, "packaging")} onToggle={(id) => toggleDraft("packaging", id)} />
        <FacetGroup title="Статус" values={facets.status} selected={selectedValues(draftParams, "status")} onToggle={(id) => toggleDraft("status", id)} />
        <FacetGroup title="Серия" values={facets.series} selected={selectedValues(draftParams, "series")} onToggle={(id) => toggleDraft("series", id)} />
        <FacetGroup title="Наличие и документы" values={[{ id: "InStock", label: "Только в наличии" }, { id: "HasDatasheet", label: "Есть документация" }]} selected={selectedValues(draftParams, "option")} onToggle={(id) => toggleDraft("option", id)} />
        {facets.parameters.slice(0, 10).map((parameter) => <FacetGroup key={parameter.parameterId} title={parameter.name} values={parameter.values} selected={selectedValues(draftParams, `p_${parameter.parameterId}`)} onToggle={(id) => toggleParameterDraft(parameter, id)} limit={10} />)}
      </div>
    </div>
  )

  return (
      <div className="space-y-8">
      <div className="flex flex-wrap items-end justify-between gap-4 border-b border-border pb-5">
        <div><p className="eyebrow">{categoryName ? "Категория" : "Результаты"}</p><h1 className="mt-3 text-2xl font-medium tracking-[-0.035em] sm:text-3xl">{categoryName || (query ? `Поиск: ${query}` : "Каталог компонентов")}</h1></div>
        <div className="flex items-end gap-4"><label className="grid gap-1 text-xs text-muted-foreground"><span>Сортировка</span><span className="relative"><select value={`${searchParams.get("sort") || "None"}:${searchParams.get("order") || "Ascending"}`} onChange={(event) => replaceParams((params) => { const [sort, order] = event.target.value.split(":"); if (sort === "None") { params.delete("sort"); params.delete("order") } else { params.set("sort", sort); params.set("order", order) } })} className="h-10 appearance-none border border-border bg-card py-2 pl-3 pr-10 text-sm font-medium text-foreground shadow-[0_8px_18px_-16px_rgba(24,27,22,0.65)] transition-colors hover:border-foreground/35 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"><option value="None:Ascending">По релевантности</option><option value="QuantityAvailable:Descending">Сначала в наличии</option><option value="Price:Ascending">Сначала дешевле</option><option value="Manufacturer:Ascending">По производителю</option><option value="ManufacturerProductNumber:Ascending">По артикулу</option></select><CaretDown size={15} className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-muted-foreground" aria-hidden="true" /></span></label><div className="text-right"><p role="status" aria-live="polite" className="font-semibold tabular-nums">{data?.total?.toLocaleString("ru-RU") || 0}</p><p className="text-xs text-muted-foreground">найдено товаров</p></div></div>
      </div>

      {!categoryId && !searchParams.get("category") && query ? <TopCategoryResults categories={data?.categories || []} query={query} /> : null}
      {!categoryId && !searchParams.get("category") && query && data?.categoryDiscovery?.pending ? (
        <p role="status" aria-live="polite" className="text-sm text-muted-foreground">
          Категории уточняются по полной выдаче DigiKey
          {data.categoryDiscovery.scannedProducts && data.categoryDiscovery.totalProducts
            ? ` · обработано ${data.categoryDiscovery.scannedProducts.toLocaleString("ru-RU")} из ${data.categoryDiscovery.totalProducts.toLocaleString("ru-RU")}`
            : ""}. Показанные количества появятся после завершения проверки.
        </p>
      ) : null}
      {!categoryId && !searchParams.get("category") && query && data?.categoryDiscovery?.reason === "digikey_result_window_limit" ? (
        <p role="status" className="text-sm text-muted-foreground">
          DigiKey ограничивает один поисковый срез первыми 300 товарами. Сейчас показаны категории текущей выдачи без неподтверждённых количеств.
        </p>
      ) : null}

      <section className="border border-border bg-card px-4 py-4 shadow-[0_12px_28px_-28px_rgba(24,27,22,0.7)] sm:px-5" aria-label="Фильтры каталога">
        <div className="flex min-w-0 flex-wrap items-center justify-between gap-3">
          <div><p className="text-sm font-semibold text-foreground">Фильтры и характеристики</p><p className="mt-0.5 text-xs text-muted-foreground">Несколько значений можно выбрать за один раз.</p></div>
          <Button ref={filterTriggerRef} type="button" variant="outline" className="h-10 border-border bg-background px-4 lg:hidden" onClick={() => setFiltersOpen(true)} aria-haspopup="dialog" aria-expanded={filtersOpen}><Faders size={18} /> Фильтры{selectedFilterCount ? ` · ${selectedFilterCount}` : ""}</Button>
          <Button type="button" variant="outline" className="hidden h-10 border-border bg-background px-4 lg:inline-flex" onClick={() => setDesktopFiltersOpen((open) => !open)} aria-expanded={desktopFiltersOpen} aria-controls="catalog-filter-workspace"><Faders size={18} /> {desktopFiltersOpen ? "Скрыть фильтры" : "Настроить фильтры"}{selectedFilterCount ? ` · ${selectedFilterCount}` : ""}</Button>
        </div>
        {desktopFiltersOpen ? <div id="catalog-filter-workspace" className="mt-5"><div className="max-h-[min(46vh,32rem)] overflow-y-auto pr-1">{filterPanel}</div><div className="mt-5 flex flex-wrap items-center justify-between gap-3"><button type="button" className="text-sm font-medium text-muted-foreground underline-offset-4 hover:text-foreground hover:underline" onClick={resetDraft}>Сбросить все</button><div className="flex gap-2"><Button type="button" variant="outline" onClick={() => { setDraftFilters(searchParams.toString()); setDesktopFiltersOpen(false) }}>Отмена</Button><Button type="button" onClick={applyDraft}>Применить</Button></div></div></div> : null}
      </section>
      <main className="min-w-0">
          {state === "loading" ? <div role="status" className="min-h-56 rounded-xl bg-card p-8 text-sm text-muted-foreground">Загружаем товары и доступные характеристики…</div> : state === "error" ? <div role="alert" className="rounded-xl bg-card p-8"><p className="font-medium">Не удалось получить каталог</p><p className="mt-2 text-sm text-muted-foreground">Повторите запрос через несколько секунд.</p></div> : data?.rows?.length ? <div className="overflow-hidden rounded-xl shadow-[inset_0_0_0_1px_color-mix(in_oklab,var(--border)_80%,transparent)]">{data.rows.map((row, index) => <ProductRow key={`${row.raw_id || row.mpn}-${index}`} row={row} />)}</div> : <div className="rounded-xl bg-card p-10 text-center text-muted-foreground">Товары по выбранным условиям не найдены</div>}
          {data && data.pageCount > 1 ? <nav className="mt-6 flex items-center justify-between gap-3" aria-label="Страницы товаров"><Button variant="outline" disabled={page <= 1} onClick={() => goPage(page - 1)}><CaretLeft /> Назад</Button><p className="text-sm tabular-nums text-muted-foreground">Страница <span className="font-semibold text-foreground">{page}</span> из {data.pageCount}</p><Button variant="outline" disabled={!data.hasNextPage} onClick={() => goPage(page + 1)}>Далее <CaretRight /></Button></nav> : null}
      </main>

      {filtersOpen ? <div className="fixed inset-0 z-[80] lg:hidden"><button aria-label="Закрыть фильтры" className="absolute inset-0 bg-foreground/35 backdrop-blur-sm" onClick={() => setFiltersOpen(false)} /><aside ref={filterDialogRef} role="dialog" aria-modal="true" aria-labelledby="mobile-filter-title" className="absolute inset-y-0 right-0 flex w-[min(92vw,390px)] flex-col bg-background shadow-2xl"><div className="flex items-center justify-between border-b border-border px-5 py-4"><h2 id="mobile-filter-title" className="text-lg font-semibold">Фильтры</h2><button ref={filterCloseRef} className="grid size-11 place-items-center rounded-md border border-border active:scale-[0.96]" onClick={() => setFiltersOpen(false)} aria-label="Закрыть"><X size={20} /></button></div><div className="min-h-0 flex-1 overflow-y-auto p-5">{filterPanel}</div><div className="flex items-center justify-between gap-3 border-t border-border bg-card px-5 py-4"><button type="button" className="text-sm font-medium text-muted-foreground underline-offset-4 hover:text-foreground hover:underline" onClick={resetDraft}>Сбросить</button><Button type="button" onClick={applyDraft}>Применить</Button></div></aside></div> : null}
    </div>
  )
}
