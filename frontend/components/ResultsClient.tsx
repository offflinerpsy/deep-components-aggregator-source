"use client"

import { useEffect, useMemo, useState, useCallback } from 'react'
import { useRouter, usePathname } from 'next/navigation'
import { AutocompleteSearch } from './AutocompleteSearch'
import { useNavigationOverlay } from './navigation/NavigationOverlay'
import { DataTable, type DataTableColumn } from './ui/data-table'
import { cn } from '@/lib/utils'
import { ChevronDown, ChevronUp, Package, Clock, TrendingDown } from 'lucide-react'
import { CircleNotch } from '@phosphor-icons/react'

interface PriceBreak {
  qty: number
  price: number
  currency: string
  price_rub: number
  source?: string
}

interface Availability {
  inStock?: number
  leadTime?: string
  sources?: Record<string, number>
  leadTimes?: Record<string, string | null>
}

interface Row {
  source: string
  mpn: string
  raw_id?: string
  manufacturer: string
  title: string
  description_short?: string
  regions?: string[]
  stock?: number
  min_price?: number
  min_currency?: string
  min_price_rub?: number
  image_url?: string | null
  price_breaks?: PriceBreak[]
  availability?: Availability
}

interface SSRPayload {
  ok: boolean
  rows: Row[]
  meta?: { total?: number; cached?: boolean; usedFts?: boolean; queryNorm?: any }
}

interface SeedSearch {
  query: string
}

interface SourceInfo {
  source: string
  stock: number
  minPrice: number
  leadTime: string | null
  priceBreaks: PriceBreak[]
}

interface GroupedRow {
  mpn: string
  digikeyPartNumber?: string
  title: string
  manufacturer: string
  sources: SourceInfo[]
  bestPriceRub: number | null
  totalStock: number
  bestLeadTime: string | null
  anySource: string
  image_url?: string | null
}

function groupByMPN(rows: Row[]): GroupedRow[] {
  const map = new Map<string, GroupedRow>()
  
  for (const r of rows) {
    const key = r.mpn || r.source + ':' + r.title
    const existing = map.get(key)
    
    const sourceInfo: SourceInfo = {
      source: r.source,
      stock: r.stock || r.availability?.inStock || 0,
      minPrice: r.min_price_rub || 0,
      leadTime: r.availability?.leadTime || null,
      priceBreaks: r.price_breaks || []
    }
    
    if (existing) {
      // Добавляем источник если его еще нет
      const existingSource = existing.sources.find(s => s.source === r.source)
      if (!existingSource) {
        existing.sources.push(sourceInfo)
      } else {
        // Обновляем если цена лучше
        if (sourceInfo.minPrice < existingSource.minPrice && sourceInfo.minPrice > 0) {
          existingSource.minPrice = sourceInfo.minPrice
          existingSource.priceBreaks = sourceInfo.priceBreaks
        }
        existingSource.stock += sourceInfo.stock
      }
      
      // Обновляем лучшую цену
      if (sourceInfo.minPrice > 0 && (existing.bestPriceRub === null || sourceInfo.minPrice < existing.bestPriceRub)) {
        existing.bestPriceRub = sourceInfo.minPrice
      }
      
      // Обновляем общий сток
      existing.totalStock += sourceInfo.stock
      
      // Обновляем лучший срок (меньший лучше)
      if (sourceInfo.leadTime) {
        const newDays = parseInt(sourceInfo.leadTime) || 999
        const currentDays = existing.bestLeadTime ? parseInt(existing.bestLeadTime) || 999 : 999
        if (newDays < currentDays) {
          existing.bestLeadTime = sourceInfo.leadTime
        }
      }
      
      if (r.image_url && !existing.image_url) existing.image_url = r.image_url
      if (r.raw_id && !existing.digikeyPartNumber) existing.digikeyPartNumber = r.raw_id
    } else {
      map.set(key, {
        mpn: r.mpn,
        digikeyPartNumber: r.raw_id,
        title: r.title,
        manufacturer: r.manufacturer,
        sources: [sourceInfo],
        bestPriceRub: sourceInfo.minPrice || null,
        totalStock: sourceInfo.stock,
        bestLeadTime: sourceInfo.leadTime,
        anySource: r.source,
        image_url: r.image_url
      })
    }
  }
  
  return Array.from(map.values())
}

// Компонент изображения товара
function ProductImage({ url, mpn, size = 'md' }: { url?: string | null; mpn: string; size?: 'sm' | 'md' }) {
  const sizeClasses = size === 'sm' ? 'w-14 h-14' : 'w-16 h-16'
  
  return (
    <div className={cn(
      sizeClasses,
      "rounded-lg bg-background flex items-center justify-center border border-border overflow-hidden group relative flex-shrink-0"
    )}>
      {url ? (
        <img 
          src={url} 
          alt={mpn}
          className="w-full h-full object-contain"
          onError={(e) => {
            e.currentTarget.style.display = 'none';
            const parent = e.currentTarget.parentElement;
            if (parent) {
              parent.innerHTML = '<div class="flex items-center justify-center text-primary"><svg class="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24" stroke-width="1.5"><rect x="4" y="4" width="16" height="16" rx="2" /><line x1="8" y1="8" x2="16" y2="8" /><line x1="8" y1="12" x2="16" y2="12" /></svg></div>';
            }
          }}
        />
      ) : (
        <div className="flex items-center justify-center text-primary">
          <svg className="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24" strokeWidth="1.5">
            <rect x="4" y="4" width="16" height="16" rx="2" />
            <line x1="8" y1="8" x2="16" y2="8" />
            <line x1="8" y1="12" x2="16" y2="12" />
          </svg>
        </div>
      )}
    </div>
  )
}

// Компонент цены
function PriceCell({ price }: { price: number | null }) {
  if (!price) return <span className="text-muted-foreground text-sm">—</span>
  return (
    <div className="text-right whitespace-nowrap">
      <div className="text-sm font-bold text-green-600 dark:text-green-400 tabular-nums">
        {price.toLocaleString("ru-RU", { minimumFractionDigits: 2, maximumFractionDigits: 2 })} ₽
      </div>
    </div>
  )
}

// Бейдж склада с цветом по статусу
// Зелёный = лучшая цена, Синий = в наличии, Красный = под заказ
function WarehouseBadge({ index, isBestPrice, isOutOfStock }: { index: number; isBestPrice: boolean; isOutOfStock: boolean }) {
  let colorClass: string
  
  if (isOutOfStock) {
    colorClass = 'bg-red-500/10 text-red-600 border-red-500/20'
  } else if (isBestPrice) {
    colorClass = 'bg-green-500/10 text-green-600 border-green-500/20'
  } else {
    colorClass = 'bg-blue-500/10 text-blue-600 border-blue-500/20'
  }
  
  return (
    <span className={cn(
      "inline-flex items-center px-2 py-0.5 rounded text-xs font-medium border",
      colorClass
    )}>
      Склад {index + 1}
    </span>
  )
}

// Expandable детали по складам (без названий поставщиков!)
function SourceDetails({ sources, isExpanded }: { sources: SourceInfo[]; isExpanded: boolean }) {
  if (!isExpanded) return null
  
  // Сортируем по цене (дешёвые первые)
  const sorted = [...sources].sort((a, b) => (a.minPrice || Infinity) - (b.minPrice || Infinity))
  
  // Находим минимальную цену среди тех, что в наличии
  const minPrice = sorted.find(s => s.stock > 0 && s.minPrice > 0)?.minPrice
  
  return (
    <div className="mt-3 pt-3 border-t border-border">
      <div className="text-xs font-medium text-muted-foreground mb-2 uppercase tracking-wide">
        Предложения по складам
      </div>
      <div className="space-y-2">
        {sorted.map((src, idx) => {
          const isOutOfStock = src.stock <= 0
          const isBestPrice = !isOutOfStock && src.minPrice > 0 && src.minPrice === minPrice
          
          return (
            <div key={idx} className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 sm:gap-4 p-3 rounded-lg bg-muted/30">
              {/* Левая часть: склад + инфо */}
              <div className="flex items-center gap-2 sm:gap-3 flex-wrap">
                <WarehouseBadge index={idx} isBestPrice={isBestPrice} isOutOfStock={isOutOfStock} />
                <span className={cn(
                  "flex items-center gap-1 text-sm",
                  isOutOfStock ? "text-red-500" : "text-muted-foreground"
                )}>
                  <Package className="w-3.5 h-3.5 flex-shrink-0" />
                  <span className="whitespace-nowrap">{src.stock > 0 ? src.stock.toLocaleString('ru-RU') + ' шт' : 'Под заказ'}</span>
                </span>
                {src.leadTime && (
                  <span className="flex items-center gap-1 text-sm text-muted-foreground">
                    <Clock className="w-3.5 h-3.5 flex-shrink-0" />
                    <span className="whitespace-nowrap">{src.leadTime} дн</span>
                  </span>
                )}
              </div>
              {/* Правая часть: цена */}
              <div className="flex items-center justify-between sm:justify-end gap-2 sm:text-right">
                {src.minPrice > 0 && (
                  <span className={cn(
                    "font-semibold tabular-nums whitespace-nowrap",
                    isBestPrice ? "text-green-600 dark:text-green-400" : "text-foreground"
                  )}>
                    {src.minPrice.toLocaleString("ru-RU", { minimumFractionDigits: 2, maximumFractionDigits: 2 })} ₽
                  </span>
                )}
                {src.priceBreaks.length > 1 && (
                  <span className="text-xs text-muted-foreground whitespace-nowrap">
                    от {src.priceBreaks.length} шт скидка
                  </span>
                )}
              </div>
            </div>
          )
        })}
      </div>
    </div>
  )
}

export default function ResultsClient({
  initial,
  q,
  category,
  seedSearch,
}: {
  initial: SSRPayload | null
  q: string
  category?: string
  seedSearch?: SeedSearch
}) {
  const router = useRouter()
  const pathname = usePathname()
  const { done } = useNavigationOverlay()
  const requestedQuery = q.trim()
  const seedQuery = seedSearch?.query.trim() || ''
  const isSeedLanding = !requestedQuery && Boolean(seedQuery)
  const liveQuery = requestedQuery || (isSeedLanding ? seedQuery : '')
  
  const [rows, setRows] = useState<Row[]>(initial?.rows || [])
  const [isMounted, setIsMounted] = useState(false)
  const [expandedRows, setExpandedRows] = useState<Set<string>>(new Set())
  
  useEffect(() => {
    setIsMounted(true)
  }, [])

  const [progress, setProgress] = useState<string>("")
  const [providers, setProviders] = useState<Array<{ provider: string; status: 'ok' | 'error'; count?: number; error?: string }>>([])
  const [isLoading, setIsLoading] = useState(Boolean(liveQuery))
  const [filters, setFilters] = useState({
    minPrice: '',
    maxPrice: '',
    inStock: false
  })
  const [sortKey, setSortKey] = useState<string | null>(null)
  const [sortOrder, setSortOrder] = useState<'asc' | 'desc'>('asc')

  // Если есть данные из кэша - сигналим done()
  useEffect(() => {
    if (initial?.rows && initial.rows.length > 0) {
      done()
      setIsLoading(false)
    }
  }, [done, initial])

  // Инициализация фильтров из URL
  useEffect(() => {
    if (typeof window === 'undefined') return
    const sp = new URLSearchParams(window.location.search)
    const min = sp.get('min') || ''
    const max = sp.get('max') || ''
    if (min || max) setFilters(f => ({ ...f, minPrice: min, maxPrice: max }))
  }, [])

  // Live search через SSE
  useEffect(() => {
    if (!liveQuery) return
    setIsLoading(true)
    setRows([])
    setProviders([])
    setProgress('Поиск...')
    setExpandedRows(new Set())
    
    const params = new URLSearchParams({ q: liveQuery });
    if (category) params.append('category', category);
    if (isSeedLanding) params.set('limit', '10');
    const es = new EventSource('/api/live/search?' + params.toString())

    es.addEventListener('search:start', (e: any) => {
      try { 
        const d = JSON.parse(e.data)
        setProgress('Поиск "' + d.query + '" начат') 
      } catch { }
    })
    es.addEventListener('provider:partial', (e: any) => {
      try { 
        const d = JSON.parse(e.data)
        setProviders((p) => [...p.filter(x => x.provider !== d.provider), { provider: d.provider, status: 'ok', count: d.count }]) 
      } catch { }
    })
    es.addEventListener('provider:error', (e: any) => {
      try { 
        const d = JSON.parse(e.data)
        setProviders((p) => [...p.filter(x => x.provider !== d.provider), { provider: d.provider, status: 'error', error: d.error }]) 
      } catch { }
    })
    es.addEventListener('result', (e: any) => {
      try { 
        const d = JSON.parse(e.data)
        setRows(d.rows || []) 
      } catch { }
    })
    es.addEventListener('done', () => { 
      es.close()
      setProgress('Готово')
      setIsLoading(false)
      done()
    })
    es.onerror = () => { 
      es.close()
      setProgress('Ошибка подключения')
      setIsLoading(false)
      done()
    }

    return () => { es.close() }
  }, [liveQuery, category, done, isSeedLanding])

  const grouped = useMemo(() => groupByMPN(rows), [rows])

  const filtered = useMemo(() => {
    const min = filters.minPrice.trim() ? Number(filters.minPrice) : null
    const max = filters.maxPrice.trim() ? Number(filters.maxPrice) : null

    return grouped.filter(g => {
      const price = typeof g.bestPriceRub === 'number' ? g.bestPriceRub : NaN
      if (min != null && !Number.isNaN(min) && (Number.isNaN(price) || price < min)) return false
      if (max != null && !Number.isNaN(max) && (!Number.isNaN(price) && price > max)) return false

      if (filters.inStock) {
        if (g.totalStock <= 0) return false
      }
      return true
    })
  }, [grouped, filters])

  const toggleExpand = useCallback((mpn: string) => {
    setExpandedRows(prev => {
      const next = new Set(prev)
      if (next.has(mpn)) {
        next.delete(mpn)
      } else {
        next.add(mpn)
      }
      return next
    })
  }, [])

  const handleRowClick = useCallback((row: GroupedRow) => {
    window.location.href = '/product/' + encodeURIComponent(row.mpn)
  }, [])

  const handleSort = useCallback((key: string) => {
    if (sortKey === key) {
      setSortOrder(prev => prev === 'asc' ? 'desc' : 'asc')
    } else {
      setSortKey(key)
      setSortOrder('asc')
    }
  }, [sortKey])

  // Определяем колонки таблицы
  const columns: DataTableColumn<GroupedRow>[] = [
    {
      key: 'image_url',
      header: '',
      width: '60px',
      render: (_, row) => <ProductImage url={row.image_url} mpn={row.mpn} size="sm" />
    },
    {
      key: 'mpn',
      header: 'Артикулы',
      sortable: true,
      width: '240px',
      render: (value, row) => (
        <div className="space-y-1">
          <div className="text-xs"><span className="text-muted-foreground">DigiKey:</span> <span className="font-mono font-semibold text-foreground">{row.digikeyPartNumber || 'Уточняется'}</span></div>
          <div className="text-xs"><span className="text-muted-foreground">Артикул производителя:</span> <span className="font-mono font-semibold text-primary">{value}</span></div>
          <div className="text-xs text-muted-foreground">{row.manufacturer}</div>
        </div>
      )
    },
    {
      key: 'title',
      header: 'Описание',
      render: (value) => (
        <div className="text-sm text-muted-foreground leading-relaxed line-clamp-2">{value}</div>
      )
    },
    {
      key: 'totalStock',
      header: 'Наличие',
      sortable: true,
      width: '100px',
      render: (value, row) => (
        <div className="text-center">
          <div className={cn("text-sm font-medium", value > 0 ? "text-green-600" : "text-orange-500")}>
            {value > 0 ? value.toLocaleString('ru-RU') : 'Заказ'}
          </div>
          {row.bestLeadTime && (
            <div className="text-xs text-muted-foreground">
              ~{row.bestLeadTime} дн
            </div>
          )}
        </div>
      )
    },
    {
      key: 'bestPriceRub',
      header: 'Цена',
      sortable: true,
      width: '120px',
      headerClassName: 'text-right',
      render: (value, row) => (
        <div className="text-right">
          <PriceCell price={value} />
          <div className="text-xs text-muted-foreground">
            {row.sources.length} {row.sources.length === 1 ? 'склад' : row.sources.length < 5 ? 'склада' : 'складов'}
          </div>
        </div>
      )
    },
    {
      key: 'actions',
      header: '',
      width: '130px',
      render: (_, row) => (
        <div className="flex items-center gap-2 justify-end">
          <button
            onClick={(e) => {
              e.stopPropagation()
              toggleExpand(row.mpn)
            }}
            className={cn(
              "p-2 rounded-lg border border-border hover:bg-muted transition-colors",
              expandedRows.has(row.mpn) && "bg-muted"
            )}
            title="Показать склады"
          >
            {expandedRows.has(row.mpn) ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
          </button>
          <button
            onClick={(e) => {
              e.stopPropagation()
              window.location.href = '/product/' + encodeURIComponent(row.mpn)
            }}
            className="px-3 py-2 bg-primary hover:bg-primary/90 text-primary-foreground text-sm font-medium rounded-lg transition-all"
          >
            Запросить
          </button>
        </div>
      )
    }
  ]

  // Мобильная карточка
  const renderMobileCard = useCallback((row: GroupedRow, index: number) => {
    const isExpanded = expandedRows.has(row.mpn)
    
    return (
      <div className="bg-card border border-border rounded-xl p-4">
        {/* Основной контент */}
        <div 
          onClick={() => handleRowClick(row)}
          className="cursor-pointer"
        >
          <div className="flex gap-3 mb-2">
            <ProductImage url={row.image_url} mpn={row.mpn} size="sm" />
            <div className="flex-1 min-w-0">
              <div className="text-xs leading-5"><span className="text-muted-foreground">DigiKey:</span> <span className="break-words font-mono font-semibold text-foreground">{row.digikeyPartNumber || 'Уточняется'}</span></div>
              <div className="text-xs leading-5"><span className="text-muted-foreground">Артикул производителя:</span> <span className="break-words font-mono font-semibold text-primary">{row.mpn}</span></div>
              <div className="text-xs text-muted-foreground truncate">{row.manufacturer}</div>
            </div>
            <div className="text-right shrink-0">
              {row.bestPriceRub ? (
                <div className="text-base font-bold text-green-600 dark:text-green-400 tabular-nums">
                  {row.bestPriceRub.toLocaleString("ru-RU", { minimumFractionDigits: 2 })} ₽
                </div>
              ) : null}
              <div className="text-xs text-muted-foreground">
                {row.sources.length} {row.sources.length === 1 ? 'склад' : 'складов'}
              </div>
            </div>
          </div>
          <div className="text-sm text-muted-foreground line-clamp-2 mb-2">{row.title}</div>
          
          {/* Статус */}
          <div className="flex items-center gap-3 text-xs">
            <span className={cn(
              "flex items-center gap-1",
              row.totalStock > 0 ? "text-green-600" : "text-orange-500"
            )}>
              <Package className="w-3.5 h-3.5" />
              {row.totalStock > 0 ? row.totalStock.toLocaleString('ru-RU') + ' шт' : 'Под заказ'}
            </span>
            {row.bestLeadTime && (
              <span className="flex items-center gap-1 text-muted-foreground">
                <Clock className="w-3.5 h-3.5" />
                ~{row.bestLeadTime} дн
              </span>
            )}
          </div>
        </div>
        
        {/* Кнопки действий */}
        <div className="flex items-center gap-2 mt-3 pt-3 border-t border-border">
          <button
            onClick={(e) => {
              e.stopPropagation()
              toggleExpand(row.mpn)
            }}
            className={cn(
              "py-2.5 px-4 rounded-lg border border-border text-sm font-medium transition-colors flex items-center justify-center gap-1.5 whitespace-nowrap",
              isExpanded ? "bg-muted" : "hover:bg-muted"
            )}
          >
            {isExpanded ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
            <span className="hidden xs:inline">{isExpanded ? 'Скрыть' : 'Склады'}</span>
          </button>
          <button
            onClick={(e) => {
              e.stopPropagation()
              window.location.href = '/product/' + encodeURIComponent(row.mpn)
            }}
            className="flex-1 py-2.5 px-4 bg-primary hover:bg-primary/90 text-primary-foreground text-sm font-medium rounded-lg transition-all whitespace-nowrap"
          >
            Запросить поставку
          </button>
        </div>
        
        {/* Детали по складам */}
        <SourceDetails sources={row.sources} isExpanded={isExpanded} />
      </div>
    )
  }, [expandedRows, handleRowClick, toggleExpand])

  // Фильтры как headerSlot
  const filtersHeader = (
    <div className="bg-card border border-border rounded-xl p-4 mb-4">
      <div className="flex flex-wrap items-center gap-4">
        <div className="flex items-center gap-3">
          <label className="text-sm font-medium text-muted-foreground whitespace-nowrap">Цена, ₽:</label>
          <input
            type="number"
            placeholder="от"
            value={filters.minPrice}
            onChange={(e) => setFilters({ ...filters, minPrice: e.target.value })}
            className="w-24 px-3 py-2 text-sm border border-border rounded-lg bg-background focus:outline-none focus:ring-2 focus:ring-primary/50"
          />
          <span className="text-muted-foreground">—</span>
          <input
            type="number"
            placeholder="до"
            value={filters.maxPrice}
            onChange={(e) => setFilters({ ...filters, maxPrice: e.target.value })}
            className="w-24 px-3 py-2 text-sm border border-border rounded-lg bg-background focus:outline-none focus:ring-2 focus:ring-primary/50"
          />
        </div>

        <label className="flex items-center gap-2 cursor-pointer group">
          <input
            type="checkbox"
            checked={filters.inStock}
            onChange={(e) => setFilters({ ...filters, inStock: e.target.checked })}
            className="w-4 h-4 rounded border-border text-primary focus:ring-2 focus:ring-primary/50 cursor-pointer"
          />
          <span className="text-sm font-medium text-muted-foreground group-hover:text-foreground transition-colors">
            Только в наличии
          </span>
        </label>

        <div className="ml-auto text-sm text-muted-foreground">
          Найдено: <span className="font-semibold text-foreground">{filtered.length}</span>
        </div>
      </div>
    </div>
  )

  // Рендер расширенной строки (для desktop)
  const renderExpandedRow = useCallback((row: GroupedRow, _index: number) => {
    return <SourceDetails sources={row.sources} isExpanded={true} />
  }, [])

  const table = (
    <DataTable
      data={filtered}
      columns={columns}
      loading={isLoading && filtered.length === 0 && !isSeedLanding}
      headerSlot={filtersHeader}
      onRowClick={handleRowClick}
      mobileCardRender={renderMobileCard}
      expandedRowRender={renderExpandedRow}
      expandedRowKeys={expandedRows}
      getRowKey={(row) => row.mpn}
      itemsPerPage={isSeedLanding ? 10 : 20}
      showPagination={true}
      hoverable={true}
      bordered={true}
      compact={true}
      emptyMessage={isSeedLanding ? 'Стартовая подборка временно недоступна. Уточните компонент в поиске выше.' : !requestedQuery ? 'Введите запрос в поисковую строку выше' : 'Нет данных для отображения'}
      externalSort={{
        key: sortKey,
        direction: sortOrder,
        onSort: handleSort
      }}
    />
  )

  return (
    <div className="space-y-4 transition-opacity duration-300" style={{ opacity: isLoading && !isSeedLanding ? 0.4 : 1 }}>
      {/* Search Box - минималистичный стиль */}
      <div className="flex justify-center mb-6">
        <AutocompleteSearch
          onSearch={(searchQ) => {
            router.push(pathname + '?q=' + encodeURIComponent(searchQ))
          }}
          placeholder="Название компонента или MPN"
          initialValue={requestedQuery}
          variant="minimal"
        />
      </div>

      {isSeedLanding ? (
        <section className="border-t border-border pt-8" aria-labelledby="category-starting-selection">
          <div className="mb-6 grid gap-4 sm:grid-cols-[1fr_auto] sm:items-end">
            <div>
              <p className="font-mono text-[11px] uppercase tracking-[0.16em] text-muted-foreground">Стартовая подборка</p>
              <h2 id="category-starting-selection" className="mt-2 text-xl font-medium tracking-[-0.025em]">
                Популярные позиции категории
              </h2>
              <p className="mt-2 max-w-2xl text-pretty text-sm leading-6 text-muted-foreground">
                10 позиций из текущей выдачи по названию категории. Это стартовый список, а не рейтинг продаж.
              </p>
            </div>
            <p className="font-mono text-[11px] uppercase tracking-[0.14em] text-muted-foreground">Актуальная выдача</p>
          </div>

          {isLoading && filtered.length === 0 ? (
            <div role="status" aria-live="polite" className="flex min-h-36 items-center gap-3 border-y border-border bg-card px-5 py-6 text-sm text-muted-foreground">
              <CircleNotch size={22} className="shrink-0 motion-safe:animate-spin text-primary" aria-hidden="true" />
              <div>
                <p className="font-medium text-foreground">Подбираем стартовые позиции</p>
                <p className="mt-1 leading-6">Запрашиваем актуальную выдачу по категории через DigiKey.</p>
              </div>
            </div>
          ) : table}
        </section>
      ) : table}
    </div>
  )
}
