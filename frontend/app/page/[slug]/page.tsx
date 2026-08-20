import type { Metadata } from "next"
import Link from "next/link"
import { ArrowLeft, ArrowRight } from "@phosphor-icons/react/dist/ssr"
import { CorporatePage, isCorporateSlug } from "@/components/corporate/CorporatePage"
import { RequisitesPage } from "@/components/legal/RequisitesPage"

export const dynamic = "force-dynamic"

type StaticPageData = {
  title: string
  content: string
  meta_description?: string | null
}

async function getPage(slug: string): Promise<StaticPageData | null> {
  const apiBase = process.env.API_BASE_URL || process.env.NEXT_PUBLIC_API_BASE_URL || "http://localhost:9201"
  const response = await fetch(`${apiBase}/api/pages/${slug}`, { cache: "no-store" }).catch(() => null)
  if (!response?.ok) return null
  const data = await response.json().catch(() => null)
  if (data?.ok && data.page) return data.page
  if (data?.title && typeof data.content === "string") return data
  return null
}

type PageProps = {
  params: Promise<{ slug: string }>
}

export async function generateMetadata({ params }: PageProps): Promise<Metadata> {
  const { slug } = await params
  const page = await getPage(slug)
  if (!page) return { title: "Страница не найдена", robots: { index: false, follow: false } }
  return { title: page.title, description: page.meta_description || undefined }
}

export default async function StaticPage({ params }: PageProps) {
  const { slug } = await params
  const page = await getPage(slug)

  if (!page) {
    return (
      <section className="mx-auto min-h-[60dvh] w-full max-w-5xl px-4 py-16 sm:px-6 lg:px-8">
        <p className="eyebrow">Ошибка 404</p>
        <h1 className="mt-6 text-3xl font-medium tracking-[-0.035em]">Страница не найдена</h1>
        <p className="mt-3 text-sm text-muted-foreground">Проверьте адрес или вернитесь к поиску компонентов.</p>
        <Link href="/" className="mt-8 inline-flex items-center gap-2 text-sm font-medium underline decoration-primary underline-offset-4"><ArrowLeft size={16} /> На главную</Link>
      </section>
    )
  }

  if (isCorporateSlug(slug)) {
    return <CorporatePage slug={slug} title={page.title} content={page.content} />
  }

  if (slug === "requisites") {
    return <RequisitesPage />
  }

  return (
    <article className="mx-auto w-full max-w-7xl px-4 py-12 sm:px-6 lg:px-8 lg:py-20">
      <div className="grid gap-12 lg:grid-cols-[0.34fr_0.66fr]">
        <aside className="lg:sticky lg:top-28 lg:h-fit">
          <Link href="/" className="inline-flex items-center gap-2 text-sm text-muted-foreground hover:text-foreground"><ArrowLeft size={16} /> На главную</Link>
          <p className="eyebrow mt-10">Информация</p>
          <h1 className="mt-5 text-3xl font-medium tracking-[-0.04em] sm:text-4xl">{page.title}</h1>
          <div className="mt-8 border-l-2 border-primary pl-4 text-xs leading-5 text-muted-foreground">Содержание страницы управляется через административную панель.</div>
        </aside>

        <div>
          <div className="cms-content border-t border-border pt-8" dangerouslySetInnerHTML={{ __html: page.content }} />
          <div className="mt-12 border-y border-border bg-card px-5 py-6 sm:flex sm:items-center sm:justify-between">
            <div><p className="text-sm font-medium">Нужен компонент?</p><p className="mt-1 text-xs text-muted-foreground">Начните с MPN или названия производителя.</p></div>
            <Link href="/#component-search" className="mt-5 inline-flex items-center gap-2 text-sm font-medium underline decoration-primary underline-offset-4 sm:mt-0">Перейти к поиску <ArrowRight size={16} /></Link>
          </div>
        </div>
      </div>
    </article>
  )
}
