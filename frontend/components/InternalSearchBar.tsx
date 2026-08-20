"use client"

import { usePathname, useRouter } from "next/navigation"
import { AutocompleteSearch } from "@/components/AutocompleteSearch"

export function InternalSearchBar() {
  const pathname = usePathname()
  const router = useRouter()
  const hidden = pathname === "/"
    || pathname === "/login"
    || pathname === "/register"
    || pathname.startsWith("/manager")
  if (hidden) return null

  return (
    <div className="relative z-30 border-b border-border/70 bg-background/92 px-4 py-3 backdrop-blur-xl sm:px-6">
      <div className="mx-auto w-full max-w-[90rem] px-0 lg:px-8">
        <AutocompleteSearch
          onSearch={(query) => router.push(`/results?q=${encodeURIComponent(query)}`)}
          placeholder="Поиск по названию, производителю или артикулу"
          initialValue=""
          variant="minimal"
          className="mx-auto w-full max-w-3xl bg-card/95 shadow-[0_16px_36px_-30px_rgba(24,27,22,0.75)]"
        />
      </div>
    </div>
  )
}
