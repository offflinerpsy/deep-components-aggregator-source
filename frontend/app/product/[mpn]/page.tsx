"use client"

import type React from "react"
import { useState, useEffect } from "react"
import { useParams, useSearchParams, useRouter } from "next/navigation"
import { cn } from "@/lib/utils"
import { Button } from "@/components/ui/button"
import { WarehouseChoicebox } from "@/components/ui/warehouse-choicebox"
import { ProductSections } from "@/components/ProductSections"
import PageLoader from "@/components/PageLoader"
import OrderModal from "@/components/OrderModal"
import { MobileImagePreview, ImageGalleryModal, useImageGallery } from "@/components/ImageGallery"

// Icons (only those used on page)
const ChevronDownIcon = () => (
  <svg className="h-4 w-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 9l-7 7-7-7" />
  </svg>
)

type TechnicalSpecPrimitive = string | number | boolean | null | undefined
type TechnicalSpecValue =
  | TechnicalSpecPrimitive
  | TechnicalSpecPrimitive[]
  | Record<string, TechnicalSpecPrimitive>

interface PricingBreak {
  qty: number
  price: number
  currency: string
  price_rub?: number
}

interface ProductAvailability {
  inStock?: number | null
  leadTime?: string
}

interface Product {
  catalog_details_v2?: boolean
  mpn: string
  raw_id?: string
  digikey_part_number?: string
  manufacturer: string
  title: string
  description?: string
  images?: string[]
  datasheets?: string[]
  technical_specs?: Record<string, TechnicalSpecValue>
  technical_specs_meta?: Array<{
    name?: string
    value?: TechnicalSpecValue
  }>
  pricing?: PricingBreak[]
  availability?: ProductAvailability
  regions?: string[]
  // НОВОЕ: warehouse-based структура
  totalStock?: number
  digikeyStock?: number | null
  warehouseCount?: number
  minETA?: string
  bestPrice?: number
  priceBreaks?: Array<{
    qty: number
    price_rub: number
    discount: number
    isBest: boolean
  }>
  warehouses?: Array<{
    id: string
    name: string
    stock: number
    minPrice: number
    priceBreaks: Array<{
      qty: number
      price_rub: number
    }>
    eta: string
  }>
  // УДАЛЕНО: regions, source, vendorUrl
  package?: string
  packaging?: string
  video_url?: string | null
  product_status?: string | null
  category?: { id?: number | string | null; name?: string; product_count?: number | null; seo_description?: string | null } | null
  series?: { id?: number | string | null; name?: string } | null
  classifications?: Record<string, TechnicalSpecPrimitive> | null
  other_names?: string[]
  variations?: Array<{
    digikey_part_number?: string
    package_type?: string
    quantity_available?: number
    minimum_order_quantity?: number
    standard_package?: number | null
    marketplace?: boolean
    tariff_active?: boolean
  }>
}

interface Offer {
  warehouse: string
  stock: number
  price: number
  eta?: string
}

const primitiveToString = (value: TechnicalSpecPrimitive) => {
  if (value === null || value === undefined) {
    return ""
  }
  if (typeof value === "boolean") {
    return value ? "Да" : "Нет"
  }
  return String(value)
}

const formatSpecValue = (value: TechnicalSpecValue): string => {
  if (value === null || value === undefined) {
    return "—"
  }
  if (Array.isArray(value)) {
    const normalized = value.map(primitiveToString).filter(Boolean)
    return normalized.length ? normalized.join(", ") : "—"
  }
  if (typeof value === "object") {
    const normalized = Object.entries(value)
      .map(([key, primitive]) => {
        const str = primitiveToString(primitive)
        return str ? `${key}: ${str}` : ""
      })
      .filter(Boolean)
    return normalized.length ? normalized.join(" · ") : "—"
  }
  const normalized = primitiveToString(value)
  return normalized === "Not Verified" ? "Не подтверждено" : normalized
}

const getTechnicalSpecText = (specs: Product["technical_specs"], key: string) => {
  const value = specs?.[key]
  return typeof value === "string" || typeof value === "number" ? String(value).trim() : ""
}

const INTERNAL_SPEC_KEYS = /(digikey|product.?number|manufacturer.?part|digi.?key|marketplace|tariff|photo|datasheet|video|category|series|status|packag|^description$|detailed description|other names)/i
const EMPTY_SPEC_VALUES = new Set(["", "-", "—", "*", "0", "false", "no", "none", "null", "n/a", "not verified"])

function isMeaningfulPublicValue(value: TechnicalSpecValue) {
  const text = formatSpecValue(value).trim().toLowerCase()
  return !EMPTY_SPEC_VALUES.has(text)
}

function directDatasheetUrl(value: string) {
  const raw = value.trim()
  if (!raw) return null
  try {
    const url = new URL(raw.startsWith("//") ? `https:${raw}` : raw)
    return url.protocol === "https:" ? url.toString() : null
  } catch {
    return null
  }
}

const calculateBestPrice = (pricing: PricingBreak[] | undefined) => {
  const candidates = (pricing ?? [])
    .map((tier) => Number(tier.price_rub ?? tier.price ?? 0))
    .filter((value) => Number.isFinite(value) && value > 0)
  return candidates.length ? Math.min(...candidates) : 0
}

const formatRub = (value: number) => `₽${value.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`

const formatStock = (stock: number | null) => {
  if (stock === null || !Number.isFinite(stock)) {
    return { text: "Наличие уточняется", color: "text-muted-foreground" }
  }
  if (stock > 100) {
    return { text: `В наличии: ${stock.toLocaleString("ru-RU")} шт`, color: "text-green-500" }
  }
  if (stock > 10) {
    return { text: `В наличии: ${stock.toLocaleString("ru-RU")} шт`, color: "text-yellow-500" }
  }
  if (stock > 0) {
    return { text: `В наличии: ${stock.toLocaleString("ru-RU")} шт`, color: "text-red-500" }
  }
  return { text: "Нет в наличии", color: "text-muted-foreground" }
}

const deriveOffers = (product: Product): Offer[] => {
  // Используем новую структуру warehouses
  if (product.warehouses && product.warehouses.length > 0) {
    return product.warehouses.map(wh => ({
      warehouse: wh.name,
      stock: wh.stock,
      price: wh.minPrice,
      eta: wh.eta
    }))
  }
  
  // Fallback для старых данных (если ещё нет warehouses)
  const regions = product.regions?.length ? Array.from(new Set(product.regions)) : ["GLOBAL"]
  const pricing = product.pricing ?? []
  const unique = new Set<string>()
  const offers: Offer[] = []

  for (const region of regions) {
    for (const tier of pricing) {
      const price = Number(tier.price_rub ?? tier.price ?? 0)
      if (!Number.isFinite(price) || price <= 0) {
        continue
      }
      const key = `${region}-${tier.qty}-${price}`
      if (unique.has(key)) {
        continue
      }
      offers.push({ warehouse: region, stock: tier.qty || 0, price, eta: product.availability?.leadTime })
      unique.add(key)
    }
  }

  return offers
}

const normalizeRouteMpn = (value: string) => {
  try {
    return decodeURIComponent(value)
  } catch {
    return value
  }
}

export default function ProductPage() {
  const params = useParams()
  const searchParams = useSearchParams()
  const router = useRouter()
  const routeMpn = params.mpn as string
  const mpn = normalizeRouteMpn(routeMpn)
  const provider = searchParams.get("provider") ?? undefined

  const [product, setProduct] = useState<Product | null>(null)
  const [digikeyPartNumber, setDigikeyPartNumber] = useState("")
  const [offers, setOffers] = useState<Offer[]>([])
  const [quantity, setQuantity] = useState(1)
  const [isLoading, setIsLoading] = useState(true)
  const [error, setError] = useState("")
  const [page, setPage] = useState(1)
  const [selectedImage, setSelectedImage] = useState("")
  const [isExpanded, setIsExpanded] = useState(false)
  const [isOrderModalOpen, setIsOrderModalOpen] = useState(false)
  // Image gallery для fullscreen просмотра
  const imageGallery = useImageGallery(product?.images ?? [])
  // НОВОЕ: Выбранный склад для заказа
  const [selectedWarehouse, setSelectedWarehouse] = useState<{
    id: string
    name: string
    stock: number
    minPrice: number
    eta: string
    priceBreaks?: Array<{ qty: number; price_rub: number }>
  } | null>(null)
  const pageSize = 25

  useEffect(() => {
    if (!mpn) {
      return
    }
    setPage(1)
    setQuantity(1)
    fetchProductData()
  }, [mpn, provider])

  const fetchProductData = () => {
    setIsLoading(true)
    setError("")
    setDigikeyPartNumber("")

    const query = new URLSearchParams({ mpn, locale: "ru" })
    if (provider) {
      query.set("provider", provider)
    }

    fetch(`/api/product?${query.toString()}`)
      .then((response) => (response.ok ? response.json() : null))
      .then((data: { ok: boolean; product: Product } | null) => {
        if (!data?.ok) {
          setProduct(null)
          setOffers([])
          setSelectedImage("")
          setSelectedWarehouse(null)
          setError("Продукт не найден")
          return
        }

        setProduct(data.product)
        const productDigiKeyNumber = data.product.raw_id
          || data.product.digikey_part_number
          || getTechnicalSpecText(data.product.technical_specs, "DigiKey Part Number")
        if (productDigiKeyNumber) {
          setDigikeyPartNumber(productDigiKeyNumber)
        } else {
          fetch(`/api/search?q=${encodeURIComponent(data.product.mpn)}`)
            .then((response) => (response.ok ? response.json() : null))
            .then((searchData: { rows?: Array<{ source?: string; mpn?: string; raw_id?: string; technical_specs?: Record<string, TechnicalSpecValue> }> } | null) => {
              const exactRow = searchData?.rows?.find((row) =>
                row.source?.toLowerCase() === "digikey"
                && row.mpn?.toLowerCase() === data.product.mpn.toLowerCase(),
              )
              const resolved = exactRow?.raw_id || getTechnicalSpecText(exactRow?.technical_specs, "DigiKey Part Number")
              if (resolved) setDigikeyPartNumber(resolved)
            })
            .catch(() => undefined)
        }
        const derived = deriveOffers(data.product)
        setOffers(derived)
        setSelectedImage(data.product.images?.[0] ?? "")
        
        // Автоматически выбираем первый склад (с лучшей ценой)
        if (data.product.warehouses && data.product.warehouses.length > 0) {
          setSelectedWarehouse(data.product.warehouses[0])
        }
      })
      .catch(() => {
        setProduct(null)
        setOffers([])
        setSelectedImage("")
        setSelectedWarehouse(null)
        setError("Ошибка загрузки данных")
      })
      .finally(() => {
        setIsLoading(false)
      })
  }

  // Функция расчёта цены с учётом склада и количества
  const calculatePriceForQty = (qty: number, warehouse: typeof selectedWarehouse): number => {
    if (!warehouse || !warehouse.priceBreaks || warehouse.priceBreaks.length === 0) {
      return warehouse?.minPrice || 0
    }
    
    // Находим подходящий price break для количества
    const sortedBreaks = [...warehouse.priceBreaks].sort((a, b) => b.qty - a.qty)
    const applicableBreak = sortedBreaks.find(pb => qty >= pb.qty)
    
    return applicableBreak?.price_rub || warehouse.priceBreaks[0].price_rub
  }
  
  // Обработчик клика на price break badge
  const handlePriceBreakClick = (qty: number) => {
    setQuantity(qty)
  }
  
  // Обработчик выбора склада
  const handleWarehouseSelect = (warehouseId: string) => {
    const wh = product?.warehouses?.find(w => w.id === warehouseId)
    if (wh) {
      setSelectedWarehouse(wh)
    }
  }

  if (isLoading) {
    return <PageLoader />
  }

  if (error || !product) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-background">
        <div className="glass rounded-2xl border border-border/60 p-10 text-center">
          <h2 className="text-2xl font-semibold text-foreground mb-4">{error || "Продукт не найден"}</h2>
          <p className="text-sm text-muted-foreground mb-6">Проверьте артикул или вернитесь к поиску.</p>
          <Button onClick={() => router.push("/")}>На главную</Button>
        </div>
      </div>
    )
  }

  const rawStock = product.digikeyStock ?? product.totalStock ?? product.availability?.inStock
  const stockValue = typeof rawStock === "number" && Number.isFinite(rawStock) ? rawStock : null
  const stockInfo = formatStock(stockValue)
  const warehouseCount = product.warehouseCount ?? 0
  
  // Цена зависит от выбранного склада и количества
  const currentPrice = selectedWarehouse 
    ? calculatePriceForQty(quantity, selectedWarehouse)
    : (product.bestPrice ?? calculateBestPrice(product.pricing))
  const formattedBestPrice = currentPrice > 0 ? formatRub(currentPrice) : "—"
  const total = currentPrice > 0 ? formatRub(currentPrice * quantity) : "—"
  const minETA = selectedWarehouse?.eta ?? product.minETA ?? product.availability?.leadTime
  // `technical_specs_meta` keeps one ordered entry per DigiKey ParameterId. In
  // a Russian projection its label/value already come from the backend cache;
  // prefer it so translated labels do not coexist with stale English map keys.
  const technicalSpecs = product.technical_specs_meta?.length
    ? product.technical_specs_meta
      .filter((parameter) => parameter.name && !INTERNAL_SPEC_KEYS.test(parameter.name) && isMeaningfulPublicValue(parameter.value))
      .map((parameter) => [parameter.name as string, parameter.value] as [string, TechnicalSpecValue])
    : Object.entries(product.technical_specs ?? {})
      .filter(([key, value]) => !INTERNAL_SPEC_KEYS.test(key) && isMeaningfulPublicValue(value))
  const benefits = ["Проверка цены и остатка", "Статус заявки в кабинете"]
  const primaryPackaging = product.packaging || product.package || product.variations?.[0]?.package_type || ""
  const seriesName = product.series?.name && !EMPTY_SPEC_VALUES.has(product.series.name.trim().toLowerCase()) ? product.series.name : ""
  const overviewFacts = [
    ["Категория", product.category?.name],
    ["Серия", seriesName],
    ["Статус", product.product_status || ""],
    ["Упаковка", primaryPackaging],
    ["В наличии", stockValue === null ? "—" : stockValue > 0 ? `${stockValue.toLocaleString("ru-RU")} шт.` : "Нет в наличии"],
  ].filter((entry): entry is [string, string] => Boolean(entry[1]))
  const otherNames = Array.from(new Set((product.other_names || [])
    .map((value) => value.trim())
    .filter((value) => value && !EMPTY_SPEC_VALUES.has(value.toLowerCase()))
    .filter((value) => ![product.mpn, digikeyPartNumber].some((primary) => primary && primary.toLowerCase() === value.toLowerCase()))))
  const meaningfulVariations = (product.variations || []).filter((variation) =>
    Boolean(variation.digikey_part_number)
    && variation.digikey_part_number?.toLowerCase() !== digikeyPartNumber.toLowerCase())

  return (
    <div className="min-h-screen">
      <main className="container relative z-10 mx-auto max-w-6xl px-6 py-10 md:py-16">
        <div className="glass-card rounded-xl p-4 md:p-6 mb-8">
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
          {/* Галерея изображений — скрыта на мобилке, видна на десктопе */}
          <div className="hidden lg:block lg:col-span-3">
            <div className="rounded-2xl border border-border/60 bg-white p-4 shadow-sm dark:bg-background">
              <button
                onClick={() => imageGallery.open(0)}
                className="relative mb-4 flex aspect-square w-full cursor-pointer items-center justify-center overflow-hidden rounded-xl bg-muted"
              >
                {selectedImage ? (
                  <img
                    src={`/api/image?url=${encodeURIComponent(selectedImage)}`}
                    alt={product.mpn}
                    className="h-full w-full object-contain p-4"
                    onError={(event) => {
                      event.currentTarget.src = "/placeholder.svg?height=320&width=320"
                    }}
                  />
                ) : (
                  <div className="text-sm text-muted-foreground">Нет изображения</div>
                )}
              </button>
              {product.images && product.images.length > 1 && (
                <div className="flex flex-wrap gap-2">
                  {product.images.map((image, index) => (
                    <button
                      key={`${image}-${index}`}
                      className={`relative h-16 w-16 overflow-hidden rounded-lg border-2 transition-all ${
                        selectedImage === image
                          ? "border-primary ring-2 ring-primary/30"
                          : "border-border hover:border-primary/60 hover:shadow-sm"
                      }`}
                      onClick={() => {
                        setSelectedImage(image)
                        imageGallery.open(index)
                      }}
                      onMouseEnter={() => setSelectedImage(image)}
                    >
                      <img
                        src={`/api/image?url=${encodeURIComponent(image)}`}
                        alt={`${product.mpn} preview ${index + 1}`}
                        className="h-full w-full object-contain p-1"
                        onError={(event) => {
                          event.currentTarget.src = "/placeholder.svg?height=64&width=64"
                        }}
                      />
                    </button>
                  ))}
                </div>
              )}
            </div>
          </div>

          <div className="lg:col-span-5">
            <div className="rounded-2xl border border-border/60 bg-white p-6 shadow-sm dark:bg-background">
              <div className="flex flex-col gap-4">
                {/* Заголовок с мини-картинкой на мобилке */}
                <div className="flex items-start gap-3 lg:gap-4">
                  {/* Мобильная превью картинки */}
                  {product.images && product.images.length > 0 && (
                    <MobileImagePreview
                      images={product.images}
                      alt={product.mpn}
                      onClick={() => imageGallery.open(0)}
                      className="lg:hidden"
                    />
                  )}
                  <div className="flex flex-1 flex-col gap-1">
                    {/* Артикулы + Производитель */}
                    <h1 className="text-xl font-semibold text-foreground sm:text-2xl lg:text-3xl">{product.mpn}</h1>
                    <p className="text-sm font-medium text-foreground/80">{product.manufacturer}</p>
                    {product.title && <p className="text-sm leading-6 text-muted-foreground">{product.title}</p>}

                    <dl className="mt-2 space-y-1 rounded-lg border border-border/60 bg-muted/30 px-3 py-2 text-xs leading-5 sm:text-sm">
                      <div className="flex min-w-0 gap-1.5">
                        <dt className="shrink-0 text-muted-foreground">Артикул DigiKey:</dt>
                        <dd className="min-w-0 break-words font-mono font-semibold text-foreground">{digikeyPartNumber || "Уточняется"}</dd>
                      </div>
                      <div className="flex min-w-0 gap-1.5">
                        <dt className="shrink-0 text-muted-foreground">Артикул производителя:</dt>
                        <dd className="min-w-0 break-words font-mono font-semibold text-foreground">{product.mpn}</dd>
                      </div>
                    </dl>

                    <div className="mt-1 flex flex-wrap items-center gap-1.5">
                      {minETA && (
                        <span className="rounded-full bg-muted px-2 py-0.5 text-xs font-medium text-foreground/70">
                          {minETA}
                        </span>
                      )}
                    </div>
                  </div>
                </div>
                {product.description && (
                  <div className="text-sm leading-relaxed text-foreground/90">
                    <div className={`${isExpanded ? "" : "line-clamp-4"}`}>{product.description}</div>
                    {product.description.length > 200 && (
                      <button
                        className="mt-2 inline-flex items-center gap-1 text-sm font-medium text-primary transition-colors hover:text-primary/80"
                        onClick={() => setIsExpanded((prev) => !prev)}
                      >
                        {isExpanded ? "Свернуть" : "Читать далее"}
                        <ChevronDownIcon />
                      </button>
                    )}
                  </div>
                )}
                {product.datasheets && product.datasheets.length > 0 && (
                  <div className="space-y-2 text-xs">
                    <span className="text-muted-foreground">Документы:</span>
                    {product.datasheets.map((url, index) => {
                      const href = directDatasheetUrl(url)
                      if (!href) return null
                      return <div key={`${url}-${index}`} className="flex flex-wrap items-center gap-2">
                        <a href={href} target="_blank" rel="noreferrer" className="inline-flex min-h-10 items-center gap-2 rounded-md border border-border bg-card px-3 font-medium text-foreground transition-colors hover:bg-secondary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">Открыть PDF {index + 1}</a>
                        <a href={href} target="_blank" rel="noreferrer" className="inline-flex min-h-10 items-center rounded-md px-3 font-medium text-muted-foreground underline-offset-4 hover:text-foreground hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">Скачать у производителя</a>
                      </div>
                    })}
                  </div>
                )}
                {product.video_url ? <a href={product.video_url} target="_blank" rel="noopener noreferrer" className="inline-flex min-h-10 w-fit items-center rounded-full border border-border bg-card px-3 text-xs font-medium transition-colors hover:bg-secondary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">Видео о продукте</a> : null}
              </div>
            </div>
          </div>

          <div className="lg:col-span-4">
            <div className="rounded-2xl border border-border/60 bg-white p-6 shadow-sm lg:sticky lg:top-28 dark:bg-background">
              <div className="flex flex-col gap-5">
                <div>
                  <div className="text-xs uppercase tracking-wide text-muted-foreground">Ориентировочная цена</div>
                  <div className="mt-1 text-4xl font-semibold text-emerald-500">{formattedBestPrice}</div>
                  <div className="text-xs text-muted-foreground">за единицу</div>
                </div>
                <div className="flex items-center gap-2 rounded-lg border border-emerald-200/60 bg-emerald-50 px-3 py-2 text-xs font-medium text-emerald-600 dark:border-emerald-900/50 dark:bg-emerald-950/30 dark:text-emerald-300">
                  <svg className="h-3.5 w-3.5" viewBox="0 0 20 20" fill="currentColor">
                    <path
                      fillRule="evenodd"
                      d="M10 18a8 8 0 100-16 8 8 0 000 16zm3.707-9.293a1 1 0 00-1.414-1.414L9 10.586 7.707 9.293a1 1 0 00-1.414 1.414l2 2a1 1 0 001.414 0l4-4z"
                      clipRule="evenodd"
                    />
                  </svg>
                  <span>{stockValue === null ? "Наличие уточняется" : stockValue > 0 ? `${stockValue.toLocaleString("ru-RU")} шт в наличии` : "Нет в наличии"}</span>
                </div>
                <div>
                  <label className="mb-2 block text-xs font-medium text-muted-foreground">Количество</label>
                  <div className="flex w-full max-w-[130px] items-center">
                    <button
                      className="flex h-9 w-9 shrink-0 items-center justify-center rounded-l-lg border border-r-0 border-border bg-muted transition-colors hover:bg-muted/80 disabled:opacity-50"
                      onClick={() => setQuantity((value) => Math.max(1, value - 1))}
                      disabled={quantity <= 1}
                    >
                      <svg className="h-3.5 w-3.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2.5}>
                        <path strokeLinecap="round" strokeLinejoin="round" d="M20 12H4" />
                      </svg>
                    </button>
                    <input
                      className="h-9 w-[52px] border-y border-border bg-background text-center text-sm font-semibold outline-none focus:ring-1 focus:ring-primary focus:z-10"
                      min={1}
                      type="number"
                      value={quantity}
                      onChange={(event) => {
                        const next = parseInt(event.target.value, 10)
                        setQuantity(Number.isFinite(next) && next > 0 ? next : 1)
                      }}
                    />
                    <button
                      className="flex h-9 w-9 shrink-0 items-center justify-center rounded-r-lg border border-l-0 border-border bg-muted transition-colors hover:bg-muted/80"
                      onClick={() => setQuantity((value) => value + 1)}
                    >
                      <svg className="h-3.5 w-3.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2.5}>
                        <path strokeLinecap="round" strokeLinejoin="round" d="M12 4v16m8-8H4" />
                      </svg>
                    </button>
                  </div>
                </div>
                <div className="border-t border-border/60 pt-3">
                  <div className="flex items-baseline justify-between text-sm text-muted-foreground">
                    <span>Ориентировочно:</span>
                    <span className="text-xl font-semibold text-foreground">{total}</span>
                  </div>
                </div>
                <Button className="h-11 w-full text-base font-semibold shadow-lg transition-transform hover:-translate-y-px hover:shadow-xl" onClick={() => setIsOrderModalOpen(true)}>
                  Запросить условия
                </Button>
                <p className="text-xs leading-5 text-muted-foreground">Финальную цену, остаток и срок поставки подтверждает менеджер после получения заявки.</p>
                {benefits.length > 0 && (
                  <ul className="space-y-2 text-xs text-muted-foreground">
                    {benefits.map((benefit) => (
                      <li key={benefit} className="flex items-center gap-2">
                        <svg className="h-3.5 w-3.5 text-emerald-500" viewBox="0 0 20 20" fill="currentColor">
                          <path
                            fillRule="evenodd"
                            d="M10 18a8 8 0 100-16 8 8 0 000 16zm3.707-9.293a1 1 0 00-1.414-1.414L9 10.586 7.707 9.293a1 1 0 00-1.414 1.414l2 2a1 1 0 001.414 0l4-4z"
                            clipRule="evenodd"
                          />
                        </svg>
                        <span>{benefit}</span>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            </div>
          </div>
          </div>
        </div>

        {overviewFacts.length || otherNames.length || meaningfulVariations.length ? (
          <section className="mb-8 border-y border-border py-6" aria-labelledby="product-data">
            <div className="flex items-baseline justify-between gap-4"><h2 id="product-data" className="text-xl font-semibold tracking-[-0.025em]">Данные товара</h2><span className="text-xs text-muted-foreground">Официальные данные DigiKey</span></div>
            {overviewFacts.length ? <dl className="mt-5 grid gap-px border border-border bg-border sm:grid-cols-2">{overviewFacts.map(([label, value]) => <div key={label} className={`min-w-0 bg-card px-4 py-3 ${label === "Категория" ? "sm:col-span-2" : ""}`}><dt className="text-xs font-medium uppercase tracking-[0.08em] text-muted-foreground">{label}</dt><dd className="mt-1 break-words text-sm font-semibold leading-5 text-foreground">{value}</dd></div>)}</dl> : null}
            {otherNames.length ? <div className="mt-5"><h3 className="text-sm font-semibold">Другие обозначения</h3><p className="mt-1 text-sm leading-6 text-muted-foreground">{otherNames.join(", ")}</p></div> : null}
            {meaningfulVariations.length ? <div className="mt-5 overflow-x-auto"><table className="w-full min-w-[620px] text-left text-sm"><thead className="text-xs text-muted-foreground"><tr><th className="pb-3 font-medium">Артикул DigiKey</th><th className="pb-3 font-medium">Упаковка</th><th className="pb-3 font-medium">Остаток</th><th className="pb-3 font-medium">Мин. заказ</th><th className="pb-3 font-medium">Стандартная упаковка</th></tr></thead><tbody className="divide-y divide-border">{meaningfulVariations.map((variation, index) => <tr key={`${variation.digikey_part_number}-${index}`}><td className="py-3 font-mono font-medium">{variation.digikey_part_number}</td><td className="py-3 text-muted-foreground">{variation.package_type || "—"}</td><td className="py-3 tabular-nums">{Number(variation.quantity_available || 0).toLocaleString("ru-RU")}</td><td className="py-3 tabular-nums">{variation.minimum_order_quantity || 1}</td><td className="py-3 tabular-nums">{variation.standard_package || "—"}</td></tr>)}</tbody></table></div> : null}
          </section>
        ) : null}

        <ProductSections
          offersCount={offers.length}
          specsContent={
            technicalSpecs.length ? (
              <div className="divide-y divide-border/60">
                {technicalSpecs.map(([key, value]) => (
                  <div
                    key={key}
                    className="grid grid-cols-1 gap-2 py-3 transition-colors md:grid-cols-[minmax(180px,35%)_1fr] md:gap-4 hover:bg-muted/30 rounded px-2 -mx-2"
                  >
                    <div className="text-sm text-muted-foreground">{key}</div>
                    <div className="text-sm font-medium text-foreground leading-relaxed">{formatSpecValue(value)}</div>
                  </div>
                ))}
              </div>
            ) : (
              <div className="flex items-center justify-center py-12 text-sm text-muted-foreground">
                Данные временно недоступны
              </div>
            )
          }
          offersContent={
            offers.length ? (
              <div className="flex flex-col gap-6">
                {/* Price Breaks - карточки */}
                {product.priceBreaks && product.priceBreaks.length > 0 && (
                  <div>
                    <h3 className="mb-3 text-sm text-foreground">
                      Цена в зависимости от количества 
                      <span className="text-xs text-muted-foreground ml-1">(нажмите для выбора)</span>
                    </h3>
                    <div className="flex flex-wrap gap-2">
                      {product.priceBreaks.map((pb, idx) => {
                        const nextQty = product.priceBreaks?.[idx + 1]?.qty
                        const isSelected = quantity >= pb.qty && (nextQty === undefined || quantity < nextQty)
                        return (
                          <div
                            key={idx}
                            onClick={() => setQuantity(pb.qty)}
                            className={cn(
                              "flex items-center gap-2 px-3 py-2 rounded-lg border cursor-pointer transition-all",
                              isSelected 
                                ? "border-blue-600 bg-blue-50 dark:bg-blue-950/20" 
                                : "border-gray-300 hover:border-gray-400 bg-white dark:bg-background"
                            )}
                          >
                            <span className={cn(
                              "text-sm",
                              isSelected ? "text-blue-900 dark:text-blue-100" : "text-muted-foreground"
                            )}>
                              {pb.qty}+ шт
                            </span>
                            <span className={cn(
                              "text-sm font-semibold",
                              isSelected ? "text-blue-900 dark:text-blue-100" : "text-foreground"
                            )}>
                              {formatRub(pb.price_rub)}
                            </span>
                            {pb.discount > 0 && (
                              <span className="text-xs text-amber-600 dark:text-amber-400">-{pb.discount}%</span>
                            )}
                            {pb.isBest && (
                              <span className="text-amber-500">⭐</span>
                            )}
                          </div>
                        )
                      })}
                    </div>
                  </div>
                )}

                {/* Выбор склада */}
                <div>
                  <h3 className="mb-3 text-sm text-foreground">
                    Выберите склад
                  </h3>
                  <WarehouseChoicebox
                    warehouses={offers.slice((page - 1) * pageSize, page * pageSize).map((offer, index) => ({
                      id: product?.warehouses?.[index]?.id || `warehouse-${index}`,
                      name: offer.warehouse,
                      stock: offer.stock,
                      price: offer.price,
                      eta: offer.eta
                    }))}
                    value={selectedWarehouse?.id || ""}
                    onChange={handleWarehouseSelect}
                    formatPrice={formatRub}
                  />
                </div>
                <div className="flex items-center justify-end gap-3 text-sm">
                  <Button
                    variant="outline"
                    size="sm"
                    className="h-8"
                    disabled={page <= 1}
                    onClick={() => setPage((current) => Math.max(1, current - 1))}
                  >
                    Назад
                  </Button>
                  <span className="text-muted-foreground">
                    Стр. {page} / {Math.max(1, Math.ceil(offers.length / pageSize))}
                  </span>
                  <Button
                    variant="outline"
                    size="sm"
                    className="h-8"
                    disabled={page >= Math.ceil(offers.length / pageSize)}
                    onClick={() => setPage((current) => Math.min(Math.ceil(offers.length / pageSize), current + 1))}
                  >
                    Вперёд
                  </Button>
                </div>
              </div>
            ) : (
              <div className="flex items-center justify-center py-12 text-sm text-muted-foreground">
                Данные временно недоступны
              </div>
            )
          }
        />
      </main>

      {/* Order Modal */}
      {product && (
        <OrderModal
          isOpen={isOrderModalOpen}
          onClose={() => setIsOrderModalOpen(false)}
          product={{
            mpn: product.mpn,
            manufacturer: product.manufacturer,
            bestPrice: product.bestPrice ?? 0
          }}
          quantity={quantity}
          unitPrice={currentPrice}
          warehouse={selectedWarehouse}
        />
      )}

      {/* Fullscreen Image Gallery */}
      {product?.images && product.images.length > 0 && (
        <ImageGalleryModal
          images={product.images}
          alt={product.mpn}
          initialIndex={imageGallery.initialIndex}
          isOpen={imageGallery.isOpen}
          onClose={imageGallery.close}
        />
      )}
    </div>
  )
}
