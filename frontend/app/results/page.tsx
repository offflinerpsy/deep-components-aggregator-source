import { CatalogDiscovery } from "@/components/catalog/CatalogDiscovery"
import { CatalogBrowser } from "@/components/catalog/CatalogBrowser"
import ResultsShell from "@/components/ResultsShell"
import { fetchCatalogInitialTree } from "@/lib/catalog-data"

export const dynamic = "force-dynamic"

export default async function ResultsPage({ searchParams }: { searchParams: Promise<{ [k: string]: string | string[] | undefined }> }) {
  await searchParams
  const initialTree = await fetchCatalogInitialTree()
  return <ResultsShell><CatalogBrowser initialRoots={initialTree.roots} initialChildren={initialTree.children} selectInitialRoot={false}><CatalogDiscovery /></CatalogBrowser></ResultsShell>
}
