"use client"

import type { ReactNode } from "react"
import { useEffect, useMemo, useState } from "react"
import { useRouter } from "next/navigation"
import { CaretDown, CaretRight, FolderSimple, List, SpinnerGap } from "@phosphor-icons/react"
import { cn } from "@/lib/utils"
import { CategoryMediaGrid, type CatalogCategory } from "@/components/catalog/CategoryMediaGrid"
import { CategoryExplorer } from "@/components/catalog/CategoryExplorer"

type TreeNode = CatalogCategory & { parent_id?: number | null }
type TreeChildren = Record<string, TreeNode[]>
const EMPTY_CHILDREN: TreeChildren = {}
const EMPTY_SLUGS: string[] = []

function TreeBranch({ node, depth, activeSlug, expanded, children, loading, onToggle, onSelect }: {
  node: TreeNode; depth: number; activeSlug?: string; expanded: Set<string>; children: TreeChildren; loading: Set<string>
  onToggle: (node: TreeNode) => void; onSelect: (node: TreeNode) => void
}) {
  const isLeaf = Boolean(node.is_leaf)
  const isExpanded = expanded.has(node.slug)
  const nodeChildren = children[node.id] || []
  return <li>
    <div className="group flex min-w-0 items-center gap-1 rounded-lg py-0.5 pr-1 transition-colors hover:bg-secondary/65">
      {isLeaf ? <span className="grid size-8 shrink-0 place-items-center text-muted-foreground" aria-hidden="true"><FolderSimple size={14} /></span> : <button type="button" className="grid size-8 shrink-0 place-items-center rounded-md text-muted-foreground hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring" aria-expanded={isExpanded} aria-label={`${isExpanded ? "Свернуть" : "Развернуть"} «${node.name}»`} onClick={() => onToggle(node)}>{loading.has(node.slug) ? <SpinnerGap size={14} className="animate-spin" /> : isExpanded ? <CaretDown size={14} /> : <CaretRight size={14} />}</button>}
      <button type="button" onClick={() => onSelect(node)} title={node.name} className={cn("min-w-0 flex-1 rounded-md px-2 py-2 text-left text-sm leading-5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring", activeSlug === node.slug ? "bg-foreground font-medium text-background" : "text-foreground")}>
        <span className="block truncate" style={{ paddingLeft: `${Math.max(0, depth - 1) * 5}px` }}>{node.name}</span>
      </button>
    </div>
    {!isLeaf && isExpanded ? <ul className="ml-3 border-l border-border/80 pl-1.5">{nodeChildren.map((child) => <TreeBranch key={child.id} node={child} depth={depth + 1} activeSlug={activeSlug} expanded={expanded} children={children} loading={loading} onToggle={onToggle} onSelect={onSelect} />)}</ul> : null}
  </li>
}

function TreePanel({ roots, selected, expanded, children, loading, onToggle, onSelect }: {
  roots: TreeNode[]; selected: TreeNode | null; expanded: Set<string>; children: TreeChildren; loading: Set<string>
  onToggle: (node: TreeNode) => void; onSelect: (node: TreeNode) => void
}) {
  return <nav className="mt-2 max-h-[min(65vh,46rem)] overflow-y-auto pr-1" aria-label="Дерево категорий">
    {roots.length ? <ul className="space-y-0.5">{roots.map((root) => <TreeBranch key={root.id} node={root} depth={1} activeSlug={selected?.slug} expanded={expanded} children={children} loading={loading} onToggle={onToggle} onSelect={onSelect} />)}</ul> : <p className="px-3 py-5 text-sm text-muted-foreground">Загружаем категории…</p>}
  </nav>
}

export function CatalogBrowser({ initialCategory, initialRoots = [], initialChildren = EMPTY_CHILDREN, initialExpandedSlugs = EMPTY_SLUGS, selectInitialRoot = true, children: leafContent }: {
  initialCategory?: TreeNode; initialRoots?: TreeNode[]; initialChildren?: TreeChildren; initialExpandedSlugs?: string[]; selectInitialRoot?: boolean; children?: ReactNode
}) {
  const router = useRouter()
  const [roots, setRoots] = useState<TreeNode[]>(initialRoots)
  const [children, setChildren] = useState<TreeChildren>(initialChildren)
  const [selected, setSelected] = useState<TreeNode | null>(initialCategory || null)
  const [expanded, setExpanded] = useState<Set<string>>(new Set(initialExpandedSlugs))
  const [loading, setLoading] = useState<Set<string>>(new Set())
  const [explorerOpen, setExplorerOpen] = useState(false)
  const [explorerPath, setExplorerPath] = useState<TreeNode[]>(initialCategory ? [initialCategory] : [])

  useEffect(() => {
    if (initialRoots.length) {
      setRoots(initialRoots)
      setChildren(initialChildren)
      setExpanded(new Set(initialExpandedSlugs))
      if (selectInitialRoot && !initialCategory && initialRoots[0]) {
        setSelected((current) => current || initialRoots[0])
        setExplorerPath((current) => current.length ? current : [initialRoots[0]])
      }
      return
    }
    const controller = new AbortController()
    fetch("/api/catalog/categories?locale=ru", { signal: controller.signal })
      .then((response) => response.ok ? response.json() : Promise.reject(new Error("categories unavailable")))
      .then((payload: { categories?: TreeNode[] }) => {
        const next = Array.isArray(payload.categories) ? payload.categories : []
        setRoots(next)
        if (selectInitialRoot && !initialCategory && next[0]) {
          setSelected((current) => current || next[0])
          setExplorerPath((current) => current.length ? current : [next[0]])
          fetch(`/api/catalog/category-id/${encodeURIComponent(String(next[0].id))}/children?locale=ru`)
            .then((response) => response.ok ? response.json() : null)
            .then((data: { subcategories?: TreeNode[] } | null) => {
              if (Array.isArray(data?.subcategories)) setChildren((current) => ({ ...current, [next[0].id]: data.subcategories }))
            })
            .catch(() => undefined)
        }
      })
      .catch((error: Error) => { if (error.name !== "AbortError") setRoots([]) })
    return () => controller.abort()
  }, [initialCategory, initialChildren, initialExpandedSlugs, initialRoots])

  const loadChildren = async (node: TreeNode, signal?: AbortSignal) => {
    if (node.is_leaf || children[node.id]) return children[node.id] || []
    setLoading((current) => new Set(current).add(node.slug))
    try {
      const response = await fetch(`/api/catalog/category-id/${encodeURIComponent(String(node.id))}/children?locale=ru`, { signal })
      if (!response.ok) throw new Error("children unavailable")
      const payload = await response.json() as { subcategories?: TreeNode[] }
      const next = Array.isArray(payload.subcategories) ? payload.subcategories : []
      setChildren((current) => ({ ...current, [node.id]: next }))
      return next
    } finally {
      setLoading((current) => { const next = new Set(current); next.delete(node.slug); return next })
    }
  }

  useEffect(() => {
    if (!initialCategory) return
    const controller = new AbortController()
    fetch(`/api/catalog/breadcrumb/${encodeURIComponent(initialCategory.slug)}?locale=ru`, { signal: controller.signal })
      .then((response) => response.ok ? response.json() : Promise.reject(new Error("breadcrumb unavailable")))
      .then(async (payload: { breadcrumb?: TreeNode[] }) => {
        const path = Array.isArray(payload.breadcrumb) ? payload.breadcrumb : []
        setSelected(initialCategory)
        setExplorerPath(path.length ? path : [initialCategory])
        setExpanded(new Set(path.filter((node) => !node.is_leaf).map((node) => node.slug)))
        for (const node of path.filter((node) => !node.is_leaf)) await loadChildren(node, controller.signal)
      })
      .catch((error: Error) => { if (error.name !== "AbortError") setSelected(initialCategory) })
    return () => controller.abort()
  // Loading the deep current-path is intentionally tied to the route category only.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [initialCategory?.slug])

  const toggle = (node: TreeNode) => {
    setExpanded((current) => { const next = new Set(current); if (next.has(node.slug)) next.delete(node.slug); else next.add(node.slug); return next })
    void loadChildren(node)
  }
  const select = (node: TreeNode) => {
    if (leafContent || node.is_leaf) { setExplorerOpen(false); router.push(`/catalog/${node.slug}`); return }
    setSelected(node); setExpanded((current) => new Set(current).add(node.slug)); void loadChildren(node)
  }
  const selectedChildren = useMemo(() => selected ? (children[selected.id] || []) : roots, [children, roots, selected])
  const browseItems = selected?.is_leaf ? [] : selectedChildren
  const tree = <TreePanel roots={roots} selected={selected} expanded={expanded} children={children} loading={loading} onToggle={toggle} onSelect={select} />
  const explorer = <CategoryExplorer
    open={explorerOpen}
    roots={roots}
    children={children}
    initialPath={explorerPath}
    loading={loading}
    onOpenChange={setExplorerOpen}
    onLoadChildren={loadChildren}
    onNavigate={(node) => { setExplorerOpen(false); router.push(`/catalog/${node.slug}`) }}
  />

  if (leafContent) return <section className="grid min-w-0 gap-7 min-[900px]:grid-cols-[272px_minmax(0,1fr)]" aria-label="Навигация по каталогу DigiKey">
    <aside className="hidden self-start rounded-xl border border-border bg-card p-3 shadow-[inset_0_0_0_1px_color-mix(in_oklab,var(--border)_35%,transparent)] min-[900px]:sticky min-[900px]:top-24 min-[900px]:block"><div className="border-b border-border px-3 pb-3"><p className="font-mono text-[10px] uppercase tracking-[0.16em] text-muted-foreground">DigiKey-каталог</p><h2 className="mt-1 text-sm font-semibold">Дерево категорий</h2><button type="button" className="mt-3 inline-flex h-10 w-full items-center justify-center gap-2 rounded-lg bg-foreground px-3 text-sm font-semibold text-background transition-transform active:scale-[0.98]" onClick={() => setExplorerOpen(true)} aria-haspopup="dialog" aria-expanded={explorerOpen}><List size={17} /> Открыть каталог</button></div>{tree}</aside>
    <div className="min-w-0"><div className="mb-4 flex justify-end"><button type="button" className="inline-flex h-11 items-center gap-2 rounded-full border border-border px-4 text-sm font-medium min-[900px]:hidden" onClick={() => setExplorerOpen(true)} aria-haspopup="dialog" aria-expanded={explorerOpen}><List size={18} /> Открыть каталог</button></div>{leafContent}</div>
    {explorer}
  </section>
  return <section className="grid min-w-0 gap-7 min-[900px]:grid-cols-[272px_minmax(0,1fr)]" aria-label="Навигация по каталогу DigiKey">
    <aside className="hidden self-start rounded-xl border border-border bg-card p-3 shadow-[inset_0_0_0_1px_color-mix(in_oklab,var(--border)_35%,transparent)] min-[900px]:sticky min-[900px]:top-24 min-[900px]:block"><div className="border-b border-border px-3 pb-3"><p className="font-mono text-[10px] uppercase tracking-[0.16em] text-muted-foreground">DigiKey-каталог</p><h2 className="mt-1 text-sm font-semibold">Дерево категорий</h2><button type="button" className="mt-3 inline-flex h-10 w-full items-center justify-center gap-2 rounded-lg bg-foreground px-3 text-sm font-semibold text-background transition-transform active:scale-[0.98]" onClick={() => setExplorerOpen(true)} aria-haspopup="dialog" aria-expanded={explorerOpen}><List size={17} /> Открыть каталог</button></div>{tree}</aside>
    <div className="min-w-0 rounded-xl border border-border bg-card p-5 sm:p-7">
      <div className="flex flex-wrap items-end justify-between gap-4 border-b border-border pb-5"><div><p className="eyebrow">Выбранный раздел</p><h1 className="mt-3 text-2xl font-medium tracking-[-0.035em] sm:text-3xl">{selected?.name || "Каталог компонентов"}</h1></div><button type="button" className="inline-flex h-11 items-center gap-2 rounded-full border border-border px-4 text-sm font-medium min-[900px]:hidden" onClick={() => setExplorerOpen(true)} aria-haspopup="dialog" aria-expanded={explorerOpen}><List size={18} /> Открыть каталог</button></div>
      <p className="mt-4 max-w-2xl text-sm leading-6 text-muted-foreground">Справа отображаются только подразделы выбранного раздела. В конечной категории — товары, фильтры и точный счётчик DigiKey.</p>
      {selected?.is_leaf && leafContent ? <div className="mt-8">{leafContent}</div> : browseItems.length ? <div className="mt-7"><CategoryMediaGrid categories={browseItems} /></div> : <div className="mt-8 rounded-lg border border-dashed border-border bg-background p-6 text-sm text-muted-foreground">Загружаем подразделы выбранного раздела…</div>}
    </div>
    {explorer}
  </section>
}
