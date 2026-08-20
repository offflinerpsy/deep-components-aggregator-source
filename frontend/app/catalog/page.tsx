import { Info } from "@phosphor-icons/react/dist/ssr"
import { CatalogBrowser } from "@/components/catalog/CatalogBrowser"
import { fetchCatalogInitialTree } from "@/lib/catalog-data"

export const dynamic = "force-dynamic"

export default async function CatalogPage() {
  const initialTree = await fetchCatalogInitialTree()

  return (
    <div className="min-h-[70dvh] py-12 lg:py-20">
      <div className="mx-auto w-full max-w-[90rem] px-4 sm:px-6 lg:px-8">
        <header className="grid gap-8 border-b border-border pb-10 lg:grid-cols-[0.7fr_1.3fr] lg:items-end">
          <div>
            <p className="eyebrow">Категории компонентов</p>
            <h1 className="mt-5 text-3xl font-medium tracking-[-0.04em] text-balance sm:text-4xl">
              Каталог компонентов
            </h1>
          </div>
          <p className="max-w-2xl text-pretty text-sm leading-6 text-muted-foreground lg:justify-self-end">
            Выберите раздел или используйте поиск по названию, производителю или артикулу. Цену, наличие и срок поставки подтверждает менеджер.
          </p>
        </header>

        <div className="mt-10"><CatalogBrowser initialRoots={initialTree.roots} initialChildren={initialTree.children} /></div>

        <aside className="mt-12 border-y border-border bg-card p-6" aria-labelledby="catalog-workflow-heading">
          <div className="flex items-start gap-4">
            <Info size={22} className="mt-0.5 shrink-0 text-foreground" aria-hidden="true" />
            <div>
              <h2 id="catalog-workflow-heading" className="font-medium">Как работает каталог</h2>
              <p className="mt-2 max-w-3xl text-pretty text-sm leading-6 text-muted-foreground">
                Категории помогают сузить область поиска. В карточках собраны данные товара, документация и варианты поставки; финальные коммерческие условия подтверждает менеджер.
              </p>
            </div>
          </div>
        </aside>
      </div>
    </div>
  )
}
