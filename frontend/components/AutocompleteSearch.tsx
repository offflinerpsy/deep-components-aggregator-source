// v0-components-aggregator-page/components/AutocompleteSearch.tsx
"use client"

import {
  useEffect,
  useId,
  useRef,
  useState,
  type ChangeEvent,
  type FormEvent,
  type KeyboardEvent,
} from "react"
import { useRouter } from "next/navigation"
import { ArrowRight, CircleNotch, MagnifyingGlass, X } from "@phosphor-icons/react"

import { useDebounce } from "@/hooks/useDebounce"
import { cn } from "@/lib/utils"
import { AnimatedSearchPrompt } from "@/components/home/AnimatedSearchPrompt"

const MIN_QUERY_LENGTH = 3
const MAX_SUGGESTIONS = 8
const CATEGORY_DISCOVERY_PAGE_SIZE = 24
const CATEGORY_DISCOVERY_POLL_MS = 1000
const CACHE_LIMIT = 40

interface SuggestRow {
  mpn: string
  title?: string
  manufacturer?: string
  source: string
  min_price_rub?: number
}

interface CategorySuggestion {
  id: string
  name: string
  rootName?: string
  count?: number | null
  slug?: string
}

interface CategoryDiscovery {
  pending?: boolean
}

interface SuggestionSet {
  categories: CategorySuggestion[]
  products: SuggestRow[]
  categoryDiscovery?: CategoryDiscovery
}

interface AutocompleteProps {
  onSearch: (query: string) => void
  placeholder?: string
  initialValue?: string
  className?: string
  inputId?: string
  animatedPrompts?: string[]
  /** Использовать компактный стиль для страницы результатов. */
  variant?: "default" | "minimal"
}

type RequestState = "idle" | "loading" | "ready" | "empty" | "error"

function normalizeQuery(value: string) {
  return value.trim().toLowerCase()
}

function optionalText(value: unknown) {
  return typeof value === "string" && value.trim() ? value.trim() : undefined
}

function suggestionsFromPayload(payload: unknown): SuggestionSet {
  if (!payload || typeof payload !== "object") return { categories: [], products: [] }

  const rows = (payload as { rows?: unknown }).rows
  const unique = new Map<string, SuggestRow>()

  for (const rawRow of Array.isArray(rows) ? rows : []) {
    if (!rawRow || typeof rawRow !== "object") continue

    const row = rawRow as Record<string, unknown>
    const mpn = optionalText(row.mpn)
    if (!mpn) continue

    const source = optionalText(row.source) ?? "catalog"
    const price =
      typeof row.min_price_rub === "number" && Number.isFinite(row.min_price_rub)
        ? row.min_price_rub
        : undefined
    const candidate: SuggestRow = {
      mpn,
      source,
      title: optionalText(row.title),
      manufacturer: optionalText(row.manufacturer),
      min_price_rub: price,
    }
    const key = `${source.toLowerCase()}\u0000${mpn.toLowerCase()}`
    const current = unique.get(key)

    if (!current) {
      unique.set(key, candidate)
      continue
    }

    unique.set(key, {
      ...current,
      title: current.title ?? candidate.title,
      manufacturer: current.manufacturer ?? candidate.manufacturer,
      min_price_rub:
        current.min_price_rub === undefined
          ? candidate.min_price_rub
          : candidate.min_price_rub === undefined
            ? current.min_price_rub
            : Math.min(current.min_price_rub, candidate.min_price_rub),
    })
  }

  const rawCategories = (payload as { categories?: unknown }).categories
  const categories = Array.isArray(rawCategories)
    ? rawCategories.flatMap((rawCategory): CategorySuggestion[] => {
        if (!rawCategory || typeof rawCategory !== "object") return []
        const item = rawCategory as Record<string, unknown>
        const category = item.category && typeof item.category === "object"
          ? item.category as Record<string, unknown>
          : null
        const root = item.root && typeof item.root === "object"
          ? item.root as Record<string, unknown>
          : null
        const id = optionalText(category?.id)
        const name = optionalText(category?.name)
        if (!id || !name) return []
        return [{
          id,
          name,
          rootName: optionalText(root?.name),
          count: typeof category?.count === "number" ? category.count : null,
          slug: optionalText(item.slug),
        }]
      })
    : []
  const categoryDiscovery = (payload as { categoryDiscovery?: unknown }).categoryDiscovery

  return {
    categories,
    products: Array.from(unique.values()).slice(0, MAX_SUGGESTIONS),
    categoryDiscovery: categoryDiscovery && typeof categoryDiscovery === "object"
      ? categoryDiscovery as CategoryDiscovery
      : undefined,
  }
}

function rememberSuggestions(cache: Map<string, SuggestionSet>, query: string, rows: SuggestionSet) {
  // Delete first so a repeated query becomes the most recently used cache entry.
  cache.delete(query)
  cache.set(query, rows)

  while (cache.size > CACHE_LIMIT) {
    const oldestKey = cache.keys().next().value
    if (typeof oldestKey !== "string") break
    cache.delete(oldestKey)
  }
}

export function AutocompleteSearch({
  onSearch,
  placeholder = "Поиск...",
  initialValue = "",
  className = "",
  inputId,
  animatedPrompts = [],
  variant = "default",
}: AutocompleteProps) {
  const router = useRouter()
  const generatedId = useId().replace(/:/g, "")
  const resolvedInputId = inputId ?? `component-search-${generatedId}`
  const listboxId = `${resolvedInputId}-suggestions`
  const instructionsId = `${resolvedInputId}-instructions`

  const [value, setValue] = useState(initialValue)
  const [suggestions, setSuggestions] = useState<SuggestionSet>({ categories: [], products: [] })
  const [isOpen, setIsOpen] = useState(false)
  const [selectedIndex, setSelectedIndex] = useState(-1)
  const [requestState, setRequestState] = useState<RequestState>("idle")

  const debouncedValue = useDebounce(value, 300)
  const wrapperRef = useRef<HTMLDivElement>(null)
  const inputRef = useRef<HTMLInputElement>(null)
  const optionRefs = useRef<Array<HTMLDivElement | null>>([])
  const abortControllerRef = useRef<AbortController | null>(null)
  const requestIdRef = useRef(0)
  const activeQueryRef = useRef("")
  const cacheRef = useRef<Map<string, SuggestionSet>>(new Map())
  const selectableCount = suggestions.categories.length + suggestions.products.length

  useEffect(() => {
    setValue(initialValue)
  }, [initialValue])

  useEffect(() => {
    const rawQuery = debouncedValue.trim()
    const query = normalizeQuery(rawQuery)

    if (query.length < MIN_QUERY_LENGTH) {
      abortControllerRef.current?.abort()
      abortControllerRef.current = null
      activeQueryRef.current = query
      setSuggestions({ categories: [], products: [] })
      setRequestState("idle")
      setSelectedIndex(-1)
      setIsOpen(false)
      return
    }

    const cached = cacheRef.current.get(query)
    if (cached) {
      rememberSuggestions(cacheRef.current, query, cached)
      activeQueryRef.current = query
      setSuggestions(cached)
      setRequestState(cached.categories.length + cached.products.length > 0 ? "ready" : "empty")
      setSelectedIndex(-1)
      setIsOpen(document.activeElement === inputRef.current)
      return
    }

    const controller = new AbortController()
    const requestId = ++requestIdRef.current
    let categoryStatusTimer: number | null = null
    abortControllerRef.current?.abort()
    abortControllerRef.current = controller
    activeQueryRef.current = query
    setSuggestions({ categories: [], products: [] })
    setRequestState("loading")
    setSelectedIndex(-1)
    setIsOpen(document.activeElement === inputRef.current)

    const pollCategoryDiscovery = (initial: SuggestionSet) => {
      fetch(`/api/catalog/search/category-status?q=${encodeURIComponent(rawQuery)}`, { signal: controller.signal, cache: "no-store" })
        .then((response) => {
          if (!response.ok) throw new Error("Category discovery unavailable")
          return response.json() as Promise<unknown>
        })
        .then((payload) => {
          if (controller.signal.aborted || requestId !== requestIdRef.current) return
          const status = suggestionsFromPayload(payload)
          const refreshed = { ...initial, categories: status.categories, categoryDiscovery: status.categoryDiscovery }
          rememberSuggestions(cacheRef.current, query, refreshed)
          setSuggestions(refreshed)
          setRequestState(refreshed.categories.length + refreshed.products.length > 0 ? "ready" : "empty")
          if (refreshed.categoryDiscovery?.pending) {
            categoryStatusTimer = window.setTimeout(() => pollCategoryDiscovery(refreshed), CATEGORY_DISCOVERY_POLL_MS)
          }
        })
        .catch(() => {
          if (!controller.signal.aborted && requestId === requestIdRef.current) {
            categoryStatusTimer = window.setTimeout(() => pollCategoryDiscovery(initial), CATEGORY_DISCOVERY_POLL_MS)
          }
        })
    }

    fetch(`/api/catalog/search?q=${encodeURIComponent(rawQuery)}&pageSize=${CATEGORY_DISCOVERY_PAGE_SIZE}&locale=ru`, { signal: controller.signal, cache: "no-store" })
      .then((response) => {
        if (!response.ok) throw new Error("Search unavailable")
        return response.json() as Promise<unknown>
      })
      .then((payload) => {
        if (controller.signal.aborted || requestId !== requestIdRef.current) return

        const result = suggestionsFromPayload(payload)
        rememberSuggestions(cacheRef.current, query, result)
        setSuggestions(result)
        setRequestState(result.categories.length + result.products.length > 0 ? "ready" : "empty")
        setSelectedIndex(-1)
        setIsOpen(
          document.activeElement === inputRef.current &&
            normalizeQuery(inputRef.current?.value ?? "") === query,
        )
        if (result.categoryDiscovery?.pending) {
          categoryStatusTimer = window.setTimeout(() => pollCategoryDiscovery(result), CATEGORY_DISCOVERY_POLL_MS)
        }
      })
      .catch((error: unknown) => {
        if (controller.signal.aborted || (error instanceof DOMException && error.name === "AbortError")) return
        if (requestId !== requestIdRef.current) return

        setSuggestions({ categories: [], products: [] })
        setRequestState("error")
        setSelectedIndex(-1)
        setIsOpen(
          document.activeElement === inputRef.current &&
            normalizeQuery(inputRef.current?.value ?? "") === query,
        )
      })
      .finally(() => {
        if (requestId === requestIdRef.current && abortControllerRef.current === controller) {
          abortControllerRef.current = null
        }
      })

    return () => {
      controller.abort()
      if (categoryStatusTimer !== null) window.clearTimeout(categoryStatusTimer)
    }
  }, [debouncedValue])

  useEffect(() => {
    function handleClickOutside(event: MouseEvent) {
      if (wrapperRef.current && !wrapperRef.current.contains(event.target as Node)) {
        setIsOpen(false)
        setSelectedIndex(-1)
      }
    }

    document.addEventListener("mousedown", handleClickOutside)
    return () => document.removeEventListener("mousedown", handleClickOutside)
  }, [])

  useEffect(() => {
    if (selectedIndex < 0) return
    optionRefs.current[selectedIndex]?.scrollIntoView({ block: "nearest" })
  }, [selectedIndex])

  const closeAndCancel = () => {
    abortControllerRef.current?.abort()
    abortControllerRef.current = null
    requestIdRef.current += 1
    setIsOpen(false)
    setSelectedIndex(-1)
  }

  const handleSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    const query = value.trim()
    if (!query) return

    closeAndCancel()
    inputRef.current?.blur()
    onSearch(query)
  }

  const handleSelect = (suggestion: SuggestRow) => {
    setValue(suggestion.mpn)
    closeAndCancel()
    inputRef.current?.blur()
    onSearch(suggestion.mpn)
  }

  const handleCategorySelect = (category: CategorySuggestion) => {
    closeAndCancel()
    inputRef.current?.blur()
    router.push(`/results?q=${encodeURIComponent(value.trim())}&category=${encodeURIComponent(category.id)}`)
  }

  const handleChange = (event: ChangeEvent<HTMLInputElement>) => {
    const nextValue = event.target.value
    const nextQuery = normalizeQuery(nextValue)
    setValue(nextValue)
    setSelectedIndex(-1)

    if (nextQuery !== activeQueryRef.current) {
      abortControllerRef.current?.abort()
      abortControllerRef.current = null
      requestIdRef.current += 1
      setSuggestions({ categories: [], products: [] })
      setRequestState("idle")
      setIsOpen(false)
    }

    if (nextQuery.length < MIN_QUERY_LENGTH) {
      setSuggestions({ categories: [], products: [] })
      setRequestState("idle")
      setIsOpen(false)
    }
  }

  const handleClear = () => {
    abortControllerRef.current?.abort()
    abortControllerRef.current = null
    requestIdRef.current += 1
    activeQueryRef.current = ""
    setValue("")
    setSuggestions({ categories: [], products: [] })
    setRequestState("idle")
    setSelectedIndex(-1)
    setIsOpen(false)
    inputRef.current?.focus()
  }

  const handleFocus = () => {
    const query = normalizeQuery(value)
    if (query.length < MIN_QUERY_LENGTH) return

    const cached = cacheRef.current.get(query)
    if (cached) {
      rememberSuggestions(cacheRef.current, query, cached)
      setSuggestions(cached)
      setRequestState(cached.categories.length + cached.products.length > 0 ? "ready" : "empty")
      setSelectedIndex(-1)
      setIsOpen(true)
      return
    }

    if (activeQueryRef.current === query && requestState !== "idle") {
      setIsOpen(true)
    }
  }

  const handleKeyDown = (event: KeyboardEvent<HTMLInputElement>) => {
    if (event.key === "Escape") {
      if (isOpen) event.preventDefault()
      setIsOpen(false)
      setSelectedIndex(-1)
      return
    }

    if (event.key === "ArrowDown") {
      if (selectableCount === 0) return
      event.preventDefault()
      setIsOpen(true)
      setSelectedIndex((current) => (current < selectableCount - 1 ? current + 1 : 0))
      return
    }

    if (event.key === "ArrowUp") {
      if (selectableCount === 0) return
      event.preventDefault()
      setIsOpen(true)
      setSelectedIndex((current) => (current > 0 ? current - 1 : selectableCount - 1))
      return
    }

    if (event.key === "Enter" && isOpen && selectedIndex >= 0) {
      event.preventDefault()
      if (selectedIndex < suggestions.categories.length) {
        const category = suggestions.categories[selectedIndex]
        if (category) handleCategorySelect(category)
        return
      }
      const product = suggestions.products[selectedIndex - suggestions.categories.length]
      if (product) handleSelect(product)
    }
  }

  const highlightMatch = (text: string) => {
    const query = value.trim()
    if (!query) return text

    const index = text.toLowerCase().indexOf(query.toLowerCase())
    if (index === -1) return text

    return (
      <>
        {text.slice(0, index)}
        <mark className="border-b border-dotted border-current bg-transparent text-current">
          {text.slice(index, index + query.length)}
        </mark>
        {text.slice(index + query.length)}
      </>
    )
  }

  const showPopup =
    isOpen &&
    normalizeQuery(value).length >= MIN_QUERY_LENGTH &&
    (requestState === "loading" ||
      requestState === "empty" ||
      requestState === "error" ||
      selectableCount > 0)
  const activeOptionId =
    showPopup && selectedIndex >= 0 ? `${listboxId}-option-${selectedIndex}` : undefined

  const inputProps = {
    ref: inputRef,
    id: resolvedInputId,
    type: "text",
    role: "combobox",
    "aria-label": placeholder,
    "aria-autocomplete": "list" as const,
    "aria-haspopup": "listbox" as const,
    "aria-expanded": showPopup,
    "aria-controls": showPopup && requestState === "ready" ? listboxId : undefined,
    "aria-activedescendant": activeOptionId,
    "aria-describedby": instructionsId,
    placeholder: animatedPrompts.length > 0 ? "" : placeholder,
    value,
    onChange: handleChange,
    onFocus: handleFocus,
    onKeyDown: handleKeyDown,
    autoComplete: "off",
    spellCheck: false,
  }

  return (
    <div
      ref={wrapperRef}
      className={cn("relative w-full", className)}
    >
      <span id={instructionsId} className="sr-only">
        Введите не менее трёх символов. Используйте стрелки для выбора, Enter для поиска и Escape
        для закрытия списка.
      </span>

      {variant === "minimal" ? (
        <form
          onSubmit={handleSubmit}
          className={cn(
            "relative border border-border bg-card shadow-[0_14px_34px_-30px_rgba(24,27,22,0.7)] transition-colors focus-within:border-foreground",
            className,
          )}
        >
          <MagnifyingGlass
            className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground"
            aria-hidden="true"
          />
          <input
            {...inputProps}
            className="h-11 w-full bg-transparent py-2.5 pl-10 pr-11 text-sm text-foreground outline-none placeholder:text-muted-foreground"
          />
          {value && (
            <button
              type="button"
              onMouseDown={(event) => event.preventDefault()}
              onClick={handleClear}
              aria-label="Очистить поиск"
              className="absolute right-1 top-1/2 grid size-9 -translate-y-1/2 place-items-center text-muted-foreground transition-colors hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            >
              <X className="h-4 w-4" aria-hidden="true" />
            </button>
          )}
        </form>
      ) : (
        <form
          className={cn(
            "group component-search relative flex min-h-14 items-center border border-foreground bg-card p-1.5 shadow-[0_14px_40px_-24px_rgba(24,27,22,0.45)]",
            className,
          )}
          onSubmit={handleSubmit}
        >
          <MagnifyingGlass
            size={19}
            className="pointer-events-none absolute left-5 text-muted-foreground"
            aria-hidden="true"
          />
          <input
            {...inputProps}
            className="h-12 min-w-0 flex-1 bg-transparent pl-12 pr-12 text-sm text-foreground outline-none placeholder:text-muted-foreground sm:text-base"
          />
          {!value && animatedPrompts.length > 0 && <AnimatedSearchPrompt prompts={animatedPrompts} />}
          {value && (
            <button
              type="button"
              onMouseDown={(event) => event.preventDefault()}
              onClick={handleClear}
              aria-label="Очистить поиск"
              className="absolute right-[66px] grid size-9 place-items-center text-muted-foreground transition-colors hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            >
              <X size={17} aria-hidden="true" />
            </button>
          )}
          <button
            type="submit"
            aria-label="Искать"
            className="grid size-11 shrink-0 place-items-center bg-foreground text-background transition-transform hover:-translate-y-px focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 active:translate-y-px"
          >
            <ArrowRight size={18} aria-hidden="true" />
          </button>
        </form>
      )}

      {showPopup && (
        <div
          className="absolute left-0 right-0 top-[calc(100%+6px)] z-[9999] max-h-[min(26rem,60vh)] overflow-y-auto border border-foreground bg-card shadow-[0_28px_70px_-38px_rgba(24,27,22,0.72)]"
        >
          <div className="h-0.5 bg-primary" aria-hidden="true" />

          {requestState === "loading" && (
            <div
              role="status"
              aria-live="polite"
              className="flex min-h-24 items-center gap-3 px-4 py-5"
            >
              <CircleNotch size={18} className="shrink-0 animate-spin text-foreground" aria-hidden="true" />
              <div>
                <p className="text-sm font-medium text-foreground">Ищем совпадения</p>
                <p className="mt-1 text-xs text-muted-foreground">Проверяем доступные позиции каталога.</p>
              </div>
            </div>
          )}

          {requestState === "empty" && (
            <div role="status" aria-live="polite" className="min-h-24 px-4 py-5">
              <p className="text-sm font-medium text-foreground">Совпадений не найдено</p>
              <p className="mt-1 text-xs leading-5 text-muted-foreground">Проверьте артикул или уточните запрос.</p>
            </div>
          )}

          {requestState === "error" && (
            <div role="status" aria-live="polite" className="grid min-h-24 grid-cols-[2rem_1fr] gap-3 px-4 py-5">
              <span className="font-mono text-xs text-muted-foreground" aria-hidden="true">!</span>
              <div>
                <p className="text-sm font-medium text-foreground">Поиск временно недоступен</p>
                <p className="mt-1 text-xs leading-5 text-muted-foreground">Можно изменить запрос или продолжить поиск клавишей Enter.</p>
              </div>
            </div>
          )}

          {requestState === "ready" && selectableCount > 0 && (
            <>
              <div id={listboxId} role="listbox" aria-label="Подходящие компоненты">
                {suggestions.categories.length > 0 && <div className="border-b border-border bg-muted/45 px-4 py-2"><span className="text-[10px] font-medium uppercase tracking-[0.16em] text-muted-foreground">Категории</span></div>}
                {suggestions.categories.map((category, index) => (
                  <div
                    key={`category-${category.id}`}
                    id={`${listboxId}-option-${index}`}
                    ref={(node) => { optionRefs.current[index] = node }}
                    role="option"
                    aria-selected={selectedIndex === index}
                    onMouseDown={(event) => event.preventDefault()}
                    onClick={() => handleCategorySelect(category)}
                    onMouseEnter={() => setSelectedIndex(index)}
                    className={cn(
                      "grid cursor-pointer grid-cols-[minmax(0,1fr)_auto] gap-3 border-b border-border px-4 py-3 text-left outline-none",
                      selectedIndex === index ? "bg-secondary" : "transition-colors hover:bg-muted/55",
                    )}
                  >
                    <div className="min-w-0">
                      <div className="text-sm font-semibold text-foreground">{highlightMatch(category.name)}</div>
                      {category.rootName && category.rootName !== category.name ? <div className="mt-1 truncate text-xs text-muted-foreground">{category.rootName}</div> : null}
                    </div>
                    <div className="self-center font-mono text-[11px] text-muted-foreground">{category.count ? category.count.toLocaleString("ru-RU") : "Открыть"}</div>
                  </div>
                ))}
                {suggestions.products.length > 0 && <div className="border-b border-border bg-muted/45 px-4 py-2"><span className="text-[10px] font-medium uppercase tracking-[0.16em] text-muted-foreground">Товары</span></div>}
                {suggestions.products.map((suggestion, productIndex) => {
                  const index = suggestions.categories.length + productIndex
                  return (
                  <div
                    key={`${suggestion.source}-${suggestion.mpn}`}
                    id={`${listboxId}-option-${index}`}
                    ref={(node) => {
                      optionRefs.current[index] = node
                    }}
                    role="option"
                    aria-selected={selectedIndex === index}
                    onMouseDown={(event) => event.preventDefault()}
                    onClick={() => handleSelect(suggestion)}
                    onMouseEnter={() => setSelectedIndex(index)}
                    className={cn(
                      "grid cursor-pointer grid-cols-[minmax(0,1fr)_auto] gap-x-4 border-b border-border px-4 py-3 text-left outline-none last:border-b-0",
                      selectedIndex === index ? "bg-secondary" : "transition-colors hover:bg-muted/55",
                    )}
                  >
                    <div className="min-w-0">
                      <div className="truncate font-mono text-sm font-semibold tracking-[-0.01em] text-foreground">
                        {highlightMatch(suggestion.mpn)}
                      </div>
                      <div className="mt-1 flex min-w-0 items-center gap-2 text-xs text-muted-foreground">
                        {suggestion.manufacturer && (
                          <span className="shrink-0 font-medium text-foreground/80">{suggestion.manufacturer}</span>
                        )}
                        {suggestion.title && (
                          <span className="truncate border-l border-border pl-2">{suggestion.title}</span>
                        )}
                      </div>
                    </div>
                    <div className="flex min-w-16 flex-col items-end justify-center text-right">
                      {suggestion.min_price_rub !== undefined ? (
                        <span className="font-mono text-xs font-medium text-foreground">
                          от {Math.ceil(suggestion.min_price_rub).toLocaleString("ru-RU")} ₽
                        </span>
                      ) : null}
                    </div>
                  </div>
                  )
                })}
              </div>
              <div className="border-t border-border bg-muted/30 px-4 py-2 text-[10px] uppercase tracking-[0.12em] text-muted-foreground">
                ↑↓ выбрать · Enter открыть · Esc закрыть
              </div>
            </>
          )}
        </div>
      )}
    </div>
  )
}
