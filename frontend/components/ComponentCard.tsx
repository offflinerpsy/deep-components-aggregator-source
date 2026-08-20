"use client"

import Link from "next/link"
import { useState } from "react"
import { motion, useReducedMotion } from "framer-motion"
import { ArrowUpRight, Circuitry } from "@phosphor-icons/react"

interface ComponentCardProps {
  mpn: string
  digikeyPartNumber?: string
  manufacturer?: string
  title?: string
  description_short?: string
  category: string
  categorySlug: string
  iconEmoji?: string
  href: string
  imageUrl?: string | null
  stock?: number
  index?: number
}

export default function ComponentCard({ mpn, digikeyPartNumber, manufacturer, category, href, imageUrl, stock, index = 0 }: ComponentCardProps) {
  const [imageState, setImageState] = useState<"loading" | "ready" | "error">(imageUrl ? "loading" : "error")
  const reduceMotion = useReducedMotion()

  return (
    <motion.div
      initial={reduceMotion ? false : { opacity: 0, y: 14 }}
      animate={{ opacity: 1, y: 0 }}
      whileHover={reduceMotion ? undefined : { y: -6, transition: { type: "spring", stiffness: 240, damping: 22, delay: 0 } }}
      whileTap={reduceMotion ? undefined : { scale: 0.99 }}
      transition={{ type: "spring", stiffness: 100, damping: 20, delay: reduceMotion ? 0 : Math.min(index * 0.06, 0.36) }}
      className="h-full"
    >
      <Link href={href} className="group block h-full focus-visible:outline-none">
        <div className="relative aspect-[4/3] overflow-hidden rounded-[1.35rem] border border-border/75 bg-background shadow-[0_24px_55px_-42px_rgba(24,27,22,0.7),inset_0_1px_0_rgba(255,255,255,0.72)] transition-[box-shadow,border-color] duration-300 ease-out group-hover:border-primary/55 group-hover:shadow-[0_30px_62px_-38px_rgba(38,43,27,0.62),inset_0_1px_0_rgba(255,255,255,0.82)] group-focus-visible:ring-2 group-focus-visible:ring-primary group-focus-visible:ring-offset-4">
          <div className={`absolute left-4 top-4 z-[1] rounded-full border px-2.5 py-1 font-mono text-[10px] uppercase tracking-[0.12em] backdrop-blur-sm ${typeof stock === "number" && stock > 0 ? "border-primary/45 bg-primary/15 text-foreground" : "border-border/80 bg-card/85 text-muted-foreground"}`}>
            {typeof stock === "number" && stock > 0 ? "В наличии" : "Под запрос"}
          </div>
          <span className="absolute right-4 top-4 z-[1] grid size-9 place-items-center rounded-full border border-border/80 bg-card/88 text-muted-foreground backdrop-blur-sm transition-[background-color,border-color,color,transform] duration-300 ease-out group-hover:rotate-45 group-hover:border-primary group-hover:bg-primary group-hover:text-foreground">
            <ArrowUpRight size={16} />
          </span>

          {imageUrl && imageState !== "error" ? (
            <>
              {imageState === "loading" && <div className="absolute inset-0 animate-pulse bg-secondary/55" aria-hidden="true" />}
              <img
                src={imageUrl}
                alt={`${mpn}${manufacturer ? `, ${manufacturer}` : ""}`}
                loading={index < 4 ? "eager" : "lazy"}
                referrerPolicy="no-referrer"
                onLoad={() => setImageState("ready")}
                onError={() => setImageState("error")}
                className={`h-full w-full object-contain p-8 mix-blend-multiply transition-opacity duration-300 ease-out ${imageState === "ready" ? "opacity-100" : "opacity-0"}`}
              />
            </>
          ) : (
            <div className="flex h-full flex-col items-center justify-center gap-3 text-muted-foreground">
              <span className="grid size-14 place-items-center rounded-full border border-border bg-background/70">
                <Circuitry size={25} weight="thin" />
              </span>
              <span className="text-xs">Изображение уточняется</span>
            </div>
          )}
        </div>

        <div className="px-1 pt-5">
          <span className="text-[10px] font-medium uppercase tracking-[0.15em] text-muted-foreground">{category}</span>
          <dl className="mt-2 space-y-1 text-xs leading-5">
            <div className="flex min-w-0 gap-1.5">
              <dt className="shrink-0 text-muted-foreground">DigiKey:</dt>
              <dd className="min-w-0 break-words font-mono font-semibold text-foreground">{digikeyPartNumber || "Уточняется"}</dd>
            </div>
            <div className="flex min-w-0 gap-1.5">
              <dt className="shrink-0 text-muted-foreground">Артикул производителя:</dt>
              <dd className="min-w-0 break-words font-mono font-semibold text-foreground">{mpn}</dd>
            </div>
          </dl>
          <p className="mt-1.5 line-clamp-1 text-sm leading-5 text-muted-foreground">{manufacturer || "Производитель уточняется"}</p>
        </div>
      </Link>
    </motion.div>
  )
}
