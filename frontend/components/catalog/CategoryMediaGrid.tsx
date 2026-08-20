"use client"

import Link from "next/link"
import { useEffect, useRef, useState } from "react"
import { motion, useReducedMotion } from "framer-motion"
import { ArrowUpRight, Circuitry } from "@phosphor-icons/react"
import { cn } from "@/lib/utils"

export interface CatalogCategory {
  id: number
  name: string
  source_name?: string
  slug: string
  is_leaf: number | boolean
  path?: string
}

type PreviewState = "idle" | "loading" | "ready" | "fallback"

type SearchRow = {
  image_url?: unknown
  images?: unknown
}

const TRUSTED_DIGIKEY_IMAGE_HOSTS = new Set([
  "mm.digikey.com",
  "media.digikey.com",
  "www.digikey.com",
])
// v4 keys previews only by the stable DigiKey category id and invalidates null
// entries written by earlier localized-name or category-id preview attempts.
const PREVIEW_CACHE_PREFIX = "deep-agg:catalog-preview:v4:"
const PREVIEW_CONCURRENCY = 3

let activePreviewRequests = 0
const previewRequestQueue: Array<() => void> = []

function schedulePreviewRequest<T>(request: () => Promise<T>) {
  return new Promise<T>((resolve, reject) => {
    const run = () => {
      activePreviewRequests += 1

      request()
        .then(resolve, reject)
        .finally(() => {
          activePreviewRequests -= 1
          previewRequestQueue.shift()?.()
        })
    }

    if (activePreviewRequests < PREVIEW_CONCURRENCY) {
      run()
    } else {
      previewRequestQueue.push(run)
    }
  })
}

function cacheKey(category: CatalogCategory) {
  return `${PREVIEW_CACHE_PREFIX}${category.id}`
}

function readPreviewCache(key: string): string | null | undefined {
  try {
    const raw = window.sessionStorage.getItem(key)
    if (raw === null) return undefined

    const parsed: unknown = JSON.parse(raw)
    return typeof parsed === "string" ? parsed : parsed === null ? null : undefined
  } catch {
    return undefined
  }
}

function writePreviewCache(key: string, value: string) {
  try {
    window.sessionStorage.setItem(key, JSON.stringify(value))
  } catch {
    // Preview caching is an enhancement; private browsing must still show the fallback safely.
  }
}

function removePreviewCache(key: string) {
  try {
    window.sessionStorage.removeItem(key)
  } catch {
    // A failed cache cleanup must not hide an otherwise usable preview.
  }
}

function trustedImageUrl(value: unknown) {
  if (typeof value !== "string" || !value.trim()) return undefined

  try {
    const url = new URL(value)
    if (url.protocol !== "https:" || !TRUSTED_DIGIKEY_IMAGE_HOSTS.has(url.hostname)) {
      return undefined
    }
    return url.toString()
  } catch {
    return undefined
  }
}

function previewFromPayload(payload: unknown) {
  if (!payload || typeof payload !== "object") return undefined

  const rows = (payload as { rows?: unknown }).rows
  if (!Array.isArray(rows)) return undefined

  for (const rawRow of rows) {
    if (!rawRow || typeof rawRow !== "object") continue

    const row = rawRow as SearchRow
    const candidates = [
      row.image_url,
      ...(Array.isArray(row.images) ? row.images : []),
    ]

    for (const candidate of candidates) {
      const imageUrl = trustedImageUrl(candidate)
      if (imageUrl) return imageUrl
    }
  }

  return undefined
}

export function CategoryPreview({ category, reduceMotion, compact = false }: { category: CatalogCategory; reduceMotion: boolean | null; compact?: boolean }) {
  const frameRef = useRef<HTMLDivElement>(null)
  const [isNearViewport, setIsNearViewport] = useState(false)
  const [previewUrl, setPreviewUrl] = useState<string | null>(null)
  const [state, setState] = useState<PreviewState>("idle")

  useEffect(() => {
    const frame = frameRef.current
    if (!frame) return

    if (!("IntersectionObserver" in window)) {
      setIsNearViewport(true)
      return
    }

    const observer = new IntersectionObserver(
      ([entry]) => {
        if (!entry?.isIntersecting) return
        setIsNearViewport(true)
        observer.disconnect()
      },
      { rootMargin: "280px 0px" },
    )

    observer.observe(frame)
    return () => observer.disconnect()
  }, [])

  useEffect(() => {
    if (!isNearViewport) return

    const key = cacheKey(category)
    const cached = readPreviewCache(key)
    if (cached !== undefined) {
      const cachedImage = cached ? trustedImageUrl(cached) ?? null : null
      if (cached && !cachedImage) removePreviewCache(key)
      setPreviewUrl(cachedImage)
      setState(cachedImage ? "ready" : "fallback")
      return
    }

    let active = true
    const controller = new AbortController()
    setState("loading")

    schedulePreviewRequest(async () => {
      const previewQuery = category.source_name?.trim() || category.name
      const response = await fetch(`/api/search?q=${encodeURIComponent(previewQuery)}`, {
        signal: controller.signal,
      })
      if (!response.ok) throw new Error("Category preview unavailable")
      return previewFromPayload(await response.json())
    })
      .then((imageUrl) => {
        if (imageUrl) writePreviewCache(key, imageUrl)
        if (!active) return
        setPreviewUrl(imageUrl ?? null)
        setState(imageUrl ? "ready" : "fallback")
      })
      .catch((error: unknown) => {
        if (!active || (error instanceof DOMException && error.name === "AbortError")) return
        removePreviewCache(key)
        setPreviewUrl(null)
        setState("fallback")
      })

    return () => {
      active = false
      controller.abort()
    }
  }, [category, isNearViewport])

  const isLoading = state === "idle" || state === "loading"

  return (
    <div
      ref={frameRef}
      className={cn(
        "relative overflow-hidden border border-border/75 bg-background shadow-[0_24px_55px_-42px_rgba(24,27,22,0.7),inset_0_1px_0_rgba(255,255,255,0.72)] transition-[box-shadow,border-color] duration-300 ease-out group-hover:border-primary/55 group-focus-visible:ring-2 group-focus-visible:ring-primary motion-reduce:transition-none",
        compact
          ? "size-20 shrink-0 rounded-lg group-focus-visible:ring-offset-2 sm:size-[5.5rem]"
          : "aspect-[4/3] rounded-[1.35rem] group-hover:shadow-[0_30px_62px_-38px_rgba(38,43,27,0.62),inset_0_1px_0_rgba(255,255,255,0.82)] group-focus-visible:ring-offset-4",
      )}
    >
      {isLoading && (
        <>
          <div className="absolute inset-0 bg-secondary/55 motion-safe:animate-pulse" aria-hidden="true" />
          <div className="absolute left-7 top-1/2 h-px w-[42%] -translate-y-1/2 bg-border/70" aria-hidden="true" />
          <div className="absolute bottom-7 right-7 h-px w-[24%] bg-border/70" aria-hidden="true" />
          <span role="status" aria-live="polite" className="sr-only">
            Загружается изображение для категории «{category.name}»
          </span>
        </>
      )}

      {previewUrl ? (
        <motion.img
          src={previewUrl}
          alt={`Пример компонента из категории «${category.name}»`}
          loading="lazy"
          decoding="async"
          referrerPolicy="no-referrer"
          className={cn(
            "absolute inset-0 size-full object-contain mix-blend-multiply transition-transform duration-500 ease-out group-hover:scale-[1.045] motion-reduce:scale-100 motion-reduce:transition-none motion-reduce:group-hover:scale-100",
            compact ? "p-2.5" : "p-7 sm:p-8",
          )}
          initial={reduceMotion ? false : { opacity: 0 }}
          animate={{ opacity: 1 }}
          transition={reduceMotion ? { duration: 0 } : { duration: 0.3, ease: [0.2, 0, 0, 1] }}
          onError={() => {
            removePreviewCache(cacheKey(category))
            setPreviewUrl(null)
            setState("fallback")
          }}
        />
      ) : !isLoading ? (
        <div className={cn("absolute inset-0 flex flex-col items-center justify-center text-center text-muted-foreground", compact ? "gap-1.5 px-1" : "gap-3")} role="img" aria-label={`Изображение отсутствует для категории «${category.name}»`}>
          <div className={cn("grid place-items-center rounded-full border border-border bg-background/70", compact ? "size-8" : "size-14")} aria-hidden="true">
            <Circuitry size={compact ? 17 : 25} weight="thin" />
          </div>
          <span className={compact ? "text-[9px] leading-3" : "text-xs"}>Изображение отсутствует</span>
        </div>
      ) : null}
    </div>
  )
}

function CategoryMediaCard({ category, index }: { category: CatalogCategory; index: number }) {
  const isLeaf = Boolean(category.is_leaf)
  const reduceMotion = useReducedMotion()
  const destination = isLeaf ? "Открыть позиции категории" : "Перейти к подразделам"

  return (
    <motion.div
      initial={reduceMotion ? false : { opacity: 0, y: 14 }}
      animate={{ opacity: 1, y: 0 }}
      whileHover={reduceMotion ? undefined : { y: -6, transition: { type: "spring", stiffness: 240, damping: 22, delay: 0 } }}
      whileTap={reduceMotion ? undefined : { scale: 0.99 }}
      transition={{ type: "spring", stiffness: 100, damping: 20, delay: reduceMotion ? 0 : Math.min(index * 0.045, 0.32) }}
      className="h-full"
    >
      <Link href={`/catalog/${category.slug}`} className="group block h-full focus-visible:outline-none">
        <div className="relative">
          <CategoryPreview category={category} reduceMotion={reduceMotion} />
          <span className="absolute left-4 top-4 z-[1] rounded-full border border-border/80 bg-card/88 px-2.5 py-1 font-mono text-[10px] uppercase tracking-[0.12em] text-muted-foreground backdrop-blur-sm transition-colors duration-300 group-hover:border-primary/50 group-hover:bg-primary/15 group-hover:text-foreground motion-reduce:transition-none">
            {isLeaf ? "Категория" : "Раздел"}
          </span>
          <span className="absolute right-4 top-4 z-[1] grid size-9 place-items-center rounded-full border border-border/80 bg-card/88 text-muted-foreground backdrop-blur-sm transition-[background-color,border-color,color,transform] duration-300 ease-out group-hover:rotate-45 group-hover:border-primary group-hover:bg-primary group-hover:text-foreground motion-reduce:rotate-0 motion-reduce:transition-none motion-reduce:group-hover:rotate-0">
            <ArrowUpRight size={16} aria-hidden="true" />
          </span>
        </div>

        <div className="px-1 pb-1 pt-4">
          <span className="text-[10px] font-medium uppercase tracking-[0.15em] text-muted-foreground">
            {isLeaf ? "Позиции категории" : "Группа категорий"}
          </span>
          <h3 className="mt-2 line-clamp-3 text-base font-semibold leading-5 tracking-[-0.025em] text-foreground text-balance">
            {category.name}
          </h3>
          <p className="mt-2 text-sm leading-5 text-muted-foreground">{destination}</p>
        </div>
      </Link>
    </motion.div>
  )
}

export function CategoryMediaGrid({ categories }: { categories: CatalogCategory[] }) {
  return (
    <div className="grid gap-x-4 gap-y-9 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 xl:gap-y-10">
      {categories.map((category, index) => (
        <CategoryMediaCard key={category.id} category={category} index={index} />
      ))}
    </div>
  )
}
