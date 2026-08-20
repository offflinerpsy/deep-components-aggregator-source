"use client"

import * as Dialog from "@radix-ui/react-dialog"
import { ArrowLeft, CaretRight, MagnifyingGlass, SpinnerGap, X } from "@phosphor-icons/react"
import { useEffect, useMemo, useRef, useState, type KeyboardEvent as ReactKeyboardEvent } from "react"
import { cn } from "@/lib/utils"

export type ExplorerCategory = {
  id: number
  name: string
  slug: string
  parent_id?: number | null
  is_leaf: boolean | number
}

export type ExplorerChildren = Record<string, ExplorerCategory[]>

type ExplorerColumn = {
  label: string
  title: string
  items: ExplorerCategory[]
  level: number
  waiting?: boolean
  terminal?: ExplorerCategory
}

function focusSibling(event: ReactKeyboardEvent<HTMLButtonElement>, direction: 1 | -1) {
  const items = Array.from(event.currentTarget.closest("ul")?.querySelectorAll<HTMLButtonElement>("button[data-category-item]") || [])
  const index = items.indexOf(event.currentTarget)
  items[(index + direction + items.length) % items.length]?.focus()
}

export function CategoryExplorer({ open, roots, children, initialPath, loading, onOpenChange, onLoadChildren, onNavigate }: {
  open: boolean
  roots: ExplorerCategory[]
  children: ExplorerChildren
  initialPath: ExplorerCategory[]
  loading: Set<string>
  onOpenChange: (open: boolean) => void
  onLoadChildren: (node: ExplorerCategory) => Promise<ExplorerCategory[]>
  onNavigate: (node: ExplorerCategory) => void
}) {
  const searchRef = useRef<HTMLInputElement>(null)
  const [path, setPath] = useState<ExplorerCategory[]>(initialPath)
  const [mobileLevel, setMobileLevel] = useState(0)
  const [query, setQuery] = useState("")

  useEffect(() => {
    if (!open) return
    const nextPath = initialPath.length ? initialPath : roots[0] ? [roots[0]] : []
    setPath(nextPath)
    setMobileLevel(Math.max(0, Math.min(2, nextPath.length - (nextPath.at(-1)?.is_leaf ? 1 : 0))))
    setQuery("")
  }, [initialPath, open, roots])

  const nodeById = useMemo(() => {
    const map = new Map<number, ExplorerCategory>()
    roots.forEach((node) => map.set(node.id, node))
    Object.values(children).flat().forEach((node) => map.set(node.id, node))
    return map
  }, [children, roots])

  const columns = useMemo<ExplorerColumn[]>(() => {
    const first = path[0]
    const second = path[1]
    return [
      { label: "1", title: "Основные разделы", items: roots, level: 0 },
      {
        label: "2",
        title: first?.name || "Выберите основной раздел",
        items: first && !first.is_leaf ? children[first.id] || [] : [],
        level: 1,
        waiting: Boolean(first && !first.is_leaf && !children[first.id]),
      },
      {
        label: "3",
        title: second?.name || "Выберите подраздел",
        items: second && !second.is_leaf ? children[second.id] || [] : [],
        level: 2,
        waiting: Boolean(second && !second.is_leaf && !children[second.id]),
        terminal: second?.is_leaf ? second : undefined,
      },
    ]
  }, [children, path, roots])

  const loadedNodes = useMemo(() => Array.from(nodeById.values()), [nodeById])
  const normalizedQuery = query.trim().toLocaleLowerCase("ru")
  const results = useMemo(() => {
    if (normalizedQuery.length < 2) return []
    return loadedNodes.filter((node) => node.name.toLocaleLowerCase("ru").includes(normalizedQuery)).slice(0, 40)
  }, [loadedNodes, normalizedQuery])

  const buildPath = (node: ExplorerCategory) => {
    const nextPath: ExplorerCategory[] = [node]
    let parentId = node.parent_id
    while (parentId) {
      const parent = nodeById.get(parentId)
      if (!parent) break
      nextPath.unshift(parent)
      parentId = parent.parent_id
    }
    return nextPath
  }

  const selectNode = (node: ExplorerCategory, level: number) => {
    const nextPath = [...path.slice(0, level), node]
    setPath(nextPath)
    if (!node.is_leaf) {
      void onLoadChildren(node)
      setMobileLevel(Math.min(2, level + 1))
    }
  }

  const selectResult = (node: ExplorerCategory) => {
    const nextPath = buildPath(node)
    setPath(nextPath)
    setQuery("")
    if (!node.is_leaf) void onLoadChildren(node)
    setMobileLevel(Math.max(0, Math.min(2, nextPath.length - (node.is_leaf ? 1 : 0))))
  }

  const selected = path.at(-1) || null

  const renderColumn = (column: ExplorerColumn, mobile = false) => {
    const active = path[column.level]
    return <section key={`${mobile ? "mobile" : "desktop"}-${column.level}`} className={cn("flex min-h-0 flex-col bg-card", mobile ? "h-full" : "min-w-0")} aria-label={column.title}>
      <header className="shrink-0 border-b border-border px-4 py-3">
        <div className="flex items-center gap-2 font-mono text-[10px] uppercase tracking-[0.14em] text-muted-foreground"><span className="grid size-5 place-items-center rounded-full bg-foreground text-[9px] text-background">{column.label}</span> Уровень каталога</div>
        <h3 className="mt-2 min-w-0 text-sm font-semibold leading-5 [overflow-wrap:anywhere]">{column.title}</h3>
      </header>
      <div className="min-h-0 flex-1 overflow-y-auto p-2 [scrollbar-gutter:stable]">
        {column.terminal ? <div className="m-2 rounded-xl border border-border bg-secondary/45 p-4">
          <p className="font-mono text-[10px] uppercase tracking-[0.14em] text-muted-foreground">Конечная категория</p>
          <p className="mt-3 text-sm font-semibold leading-6 [overflow-wrap:anywhere]">{column.terminal.name}</p>
          <p className="mt-2 text-xs leading-5 text-muted-foreground">Категория выбрана. Откройте её, чтобы увидеть товары, фильтры и наличие.</p>
        </div> : column.items.length ? <ul className="space-y-1">
          {column.items.map((node) => <li key={node.id}>
            <button
              type="button"
              data-category-item
              className={cn("group flex w-full min-w-0 items-center gap-3 rounded-lg px-3 py-2.5 text-left text-sm leading-5 transition-colors hover:bg-secondary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring", active?.id === node.id && "bg-foreground text-background hover:bg-foreground")}
              onClick={() => selectNode(node, column.level)}
              onDoubleClick={() => onNavigate(node)}
              onKeyDown={(event) => {
                if (event.key === "ArrowDown" || event.key === "ArrowUp") { event.preventDefault(); focusSibling(event, event.key === "ArrowDown" ? 1 : -1) }
                if (event.key === "ArrowRight" && !node.is_leaf) { event.preventDefault(); selectNode(node, column.level) }
                if (event.key === "Enter" && node.is_leaf) { event.preventDefault(); onNavigate(node) }
              }}
            >
              <span className="min-w-0 flex-1 [overflow-wrap:anywhere]">{node.name}</span>
              {loading.has(node.slug) ? <SpinnerGap size={15} className="shrink-0 animate-spin" /> : <CaretRight size={15} className={cn("shrink-0", active?.id === node.id ? "text-lime-300" : "text-muted-foreground group-hover:text-foreground")} />}
            </button>
          </li>)}
        </ul> : <div className="grid min-h-32 place-items-center px-5 text-center text-sm leading-6 text-muted-foreground">{column.waiting ? "Загружаем следующий уровень…" : column.level === 0 ? "Загружаем категории…" : "Выберите категорию слева"}</div>}
      </div>
    </section>
  }

  return <Dialog.Root open={open} onOpenChange={onOpenChange}>
    <Dialog.Portal>
      <Dialog.Overlay className="fixed inset-0 z-[90] bg-foreground/35 backdrop-blur-[3px] data-[state=closed]:animate-out data-[state=open]:animate-in data-[state=closed]:fade-out data-[state=open]:fade-in" />
      <Dialog.Content
        className="fixed inset-0 z-[100] grid h-dvh w-screen grid-rows-[auto_auto_minmax(0,1fr)_auto] overflow-hidden bg-background shadow-2xl focus:outline-none md:inset-auto md:left-1/2 md:top-1/2 md:h-[min(78vh,760px)] md:w-[min(calc(100vw-3rem),1120px)] md:-translate-x-1/2 md:-translate-y-1/2 md:rounded-2xl md:border md:border-border"
        onOpenAutoFocus={(event) => { event.preventDefault(); searchRef.current?.focus() }}
      >
        <header className="grid grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-3 border-b border-border px-4 py-3 md:grid-cols-[minmax(0,1fr)_minmax(18rem,27rem)_auto] md:px-5">
          <button type="button" className="grid size-10 place-items-center rounded-full border border-border md:hidden" onClick={() => setMobileLevel((current) => Math.max(0, current - 1))} disabled={mobileLevel === 0} aria-label="Вернуться на уровень выше"><ArrowLeft size={18} /></button>
          <div className="min-w-0 md:col-start-1 md:row-start-1">
            <Dialog.Title className="flex items-center gap-2 text-base font-semibold"><span className="size-2.5 rounded-full bg-lime-300 ring-4 ring-lime-300/20" aria-hidden="true" />Каталог-проводник</Dialog.Title>
            <Dialog.Description className="mt-0.5 hidden text-xs text-muted-foreground sm:block">Три уровня — без обрезанных названий</Dialog.Description>
          </div>
          <label className="relative col-span-3 row-start-2 block md:col-span-1 md:col-start-2 md:row-start-1">
            <MagnifyingGlass size={16} className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-muted-foreground" />
            <input ref={searchRef} type="search" value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Найти среди открытых категорий" className="h-11 w-full rounded-xl border border-input bg-card pl-10 pr-4 text-sm outline-none transition-shadow placeholder:text-muted-foreground focus:ring-2 focus:ring-ring" />
          </label>
          <Dialog.Close className="grid size-10 place-items-center rounded-full border border-border transition-colors hover:bg-secondary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring" aria-label="Закрыть каталог"><X size={18} /></Dialog.Close>
        </header>

        <nav className="flex min-h-11 items-center gap-1 overflow-x-auto border-b border-border px-4 py-2 text-xs text-muted-foreground [scrollbar-width:none] [&::-webkit-scrollbar]:hidden md:px-5" aria-label="Путь по каталогу">
          <button type="button" className="shrink-0 rounded px-1.5 py-1 hover:bg-secondary hover:text-foreground" onClick={() => { setPath([]); setMobileLevel(0) }}>Все категории</button>
          {path.map((node, index) => <span key={node.id} className="contents"><span aria-hidden="true">/</span><button type="button" className="max-w-56 shrink-0 truncate rounded px-1.5 py-1 hover:bg-secondary hover:text-foreground" title={node.name} onClick={() => { setPath(path.slice(0, index + 1)); setMobileLevel(Math.min(2, index + (node.is_leaf ? 0 : 1))); if (!node.is_leaf) void onLoadChildren(node) }}>{node.name}</button></span>)}
        </nav>

        {normalizedQuery.length >= 2 ? <div className="min-h-0 overflow-y-auto bg-card p-3 md:p-5">
          <p className="mb-3 font-mono text-[10px] uppercase tracking-[0.14em] text-muted-foreground">Найдено среди загруженных уровней: {results.length}</p>
          {results.length ? <ul className="grid gap-2 md:grid-cols-2">
            {results.map((node) => {
              const resultPath = buildPath(node)
              return <li key={node.id}><button type="button" className="w-full rounded-xl border border-border bg-background px-4 py-3 text-left transition-colors hover:bg-secondary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring" onClick={() => selectResult(node)}><strong className="block text-sm font-medium [overflow-wrap:anywhere]">{node.name}</strong><span className="mt-1 block truncate text-xs text-muted-foreground">{resultPath.map((item) => item.name).join(" / ")}</span></button></li>
            })}
          </ul> : <div className="grid min-h-48 place-items-center rounded-xl border border-dashed border-border text-sm text-muted-foreground">Совпадений пока нет. Откройте нужный раздел и повторите поиск.</div>}
        </div> : <>
          <div className="hidden min-h-0 grid-cols-3 divide-x divide-border md:grid">{columns.map((column) => renderColumn(column))}</div>
          <div className="min-h-0 md:hidden">{renderColumn(columns[mobileLevel] || columns[0], true)}</div>
        </>}

        <footer className="flex min-w-0 items-center justify-between gap-3 border-t border-border bg-secondary/45 px-4 py-3 md:px-5">
          <p className="hidden min-w-0 truncate text-sm text-muted-foreground sm:block">Выбрано: <strong className="text-foreground">{selected?.name || "Все категории"}</strong></p>
          <button type="button" disabled={!selected} onClick={() => selected && onNavigate(selected)} className="ml-auto inline-flex h-10 items-center justify-center gap-2 rounded-xl bg-foreground px-4 text-sm font-semibold text-background transition-transform active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-40">Открыть категорию <span className="text-lime-300">→</span></button>
        </footer>
      </Dialog.Content>
    </Dialog.Portal>
  </Dialog.Root>
}
