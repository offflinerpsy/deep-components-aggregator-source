import Link from "next/link"
import { CaretRight } from "@phosphor-icons/react/dist/ssr"
import { notFound } from "next/navigation"
import { CatalogDiscovery } from "@/components/catalog/CatalogDiscovery"
import ResultsShell from "@/components/ResultsShell"
import { type CatalogCategory } from "@/components/catalog/CategoryMediaGrid"
import { CatalogBrowser } from "@/components/catalog/CatalogBrowser"
import { fetchCatalogInitialTree } from "@/lib/catalog-data"

export const dynamic = "force-dynamic"

type Breadcrumb = {
  id: number
  name: string
  slug: string
}

async function fetchCategory(slugArray: string[]) {
  const slug = slugArray.join("-")
  const response = await fetch(`http://127.0.0.1:9201/api/catalog/categories/${slug}?locale=ru`, {
    cache: "no-store",
  })

  if (!response.ok) {
    if (response.status === 404) return null
    throw new Error(`Failed to fetch category: ${response.statusText}`)
  }

  return response.json() as Promise<{
    ok: boolean
    category: CatalogCategory
    subcategories: CatalogCategory[]
  }>
}

async function fetchBreadcrumb(slug: string): Promise<Breadcrumb[]> {
  try {
    const response = await fetch(`http://127.0.0.1:9201/api/catalog/breadcrumb/${slug}?locale=ru`, {
      cache: "no-store",
    })

    if (!response.ok) return []
    const payload = await response.json() as { breadcrumb?: unknown }
    return Array.isArray(payload.breadcrumb) ? payload.breadcrumb as Breadcrumb[] : []
  } catch {
    return []
  }
}

function CatalogBreadcrumbs({ breadcrumb }: { breadcrumb: Breadcrumb[] }) {
  if (breadcrumb.length === 0) return null

  return (
    <nav className="mb-8 flex flex-wrap items-center gap-x-2 gap-y-1 text-sm text-muted-foreground" aria-label="Хлебные крошки">
      <Link href="/catalog" className="underline-offset-4 hover:text-foreground hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
        Каталог
      </Link>
      {breadcrumb.map((crumb) => (
        <span key={crumb.id} className="contents">
          <CaretRight size={13} aria-hidden="true" />
          <Link
            href={`/catalog/${crumb.slug}`}
            className="max-w-full truncate underline-offset-4 hover:text-foreground hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          >
            {crumb.name}
          </Link>
        </span>
      ))}
    </nav>
  )
}

export default async function CategoryPage({
  params,
}: {
  params: Promise<{ slug: string[] }>
}) {
  const { slug: slugArray } = await params
  const data = await fetchCategory(slugArray)

  if (!data?.ok) notFound()

  const slug = slugArray.join("-")
  const breadcrumb = await fetchBreadcrumb(slug)
  const category = data.category
  const expandedBreadcrumb = category.is_leaf ? breadcrumb.slice(0, -1) : breadcrumb
  const initialTree = await fetchCatalogInitialTree(expandedBreadcrumb.map((node) => node.id))
  const initialExpandedSlugs = expandedBreadcrumb.map((node) => node.slug)
  if (category.is_leaf) {
    return (
      <ResultsShell>
        <div className="w-full">
          <CatalogBreadcrumbs breadcrumb={breadcrumb} />
          <header className="border-b border-border pb-8">
            <p className="eyebrow">Конечная категория</p>
            <h1 className="mt-4 max-w-4xl text-3xl font-medium tracking-[-0.04em] text-balance sm:text-4xl">
              {category.name}
            </h1>
            <p className="mt-5 max-w-2xl text-pretty text-base leading-7 text-muted-foreground">
              Введите название компонента или MPN — актуальная выдача появится ниже.
            </p>
          </header>
          <div className="pt-8"><CatalogBrowser initialCategory={category} initialRoots={initialTree.roots} initialChildren={initialTree.children} initialExpandedSlugs={initialExpandedSlugs}><CatalogDiscovery categoryId={String(category.id)} categoryName={category.name} /></CatalogBrowser></div>
        </div>
      </ResultsShell>
    )
  }

  return (
    <div className="min-h-[70dvh] py-12 lg:py-20">
      <div className="mx-auto w-full max-w-[90rem] px-4 sm:px-6 lg:px-8">
        <CatalogBreadcrumbs breadcrumb={breadcrumb} />
        <header className="grid gap-7 border-b border-border pb-10 lg:grid-cols-[0.8fr_1.2fr] lg:items-end">
          <div>
            <p className="eyebrow">Группа категорий</p>
            <h1 className="mt-4 text-3xl font-medium tracking-[-0.04em] text-balance sm:text-4xl">
              {category.name}
            </h1>
          </div>
          <p className="max-w-2xl text-pretty text-sm leading-6 text-muted-foreground lg:justify-self-end">
            Выберите подраздел, чтобы перейти к стартовой подборке актуальных позиций или уточнить компонент по MPN.
          </p>
        </header>

        <div className="mt-10"><CatalogBrowser initialCategory={category} initialRoots={initialTree.roots} initialChildren={initialTree.children} initialExpandedSlugs={initialExpandedSlugs} /></div>
      </div>
    </div>
  )
}
