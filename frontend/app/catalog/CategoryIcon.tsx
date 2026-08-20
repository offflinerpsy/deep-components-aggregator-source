"use client"

import { useState } from "react"
import { Circuitry } from "@phosphor-icons/react"

interface CategoryIconProps {
  slug: string
  name: string
}

export default function CategoryIcon({ slug, name }: CategoryIconProps) {
  const [useFallback, setUseFallback] = useState(false)

  if (useFallback) return <Circuitry size={28} weight="regular" aria-label={name} />

  return <img src={`/category-icons/${slug}.svg`} alt="" className="h-full w-full object-contain" onError={() => setUseFallback(true)} />
}
