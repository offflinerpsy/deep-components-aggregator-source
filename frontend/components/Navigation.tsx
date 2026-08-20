"use client"

import { useEffect, useState } from "react"
import Link from "next/link"
import { usePathname } from "next/navigation"
import { AnimatePresence, motion, useMotionValueEvent, useReducedMotion, useScroll } from "framer-motion"
import { ArrowRight, ArrowUpRight, List, X, UserCircle } from "@phosphor-icons/react"
import { BrandMark } from "@/components/BrandMark"
import { cn } from "@/lib/utils"

const links = [
  { href: "/catalog", label: "Каталог" },
  { href: "/page/how-to-order", label: "Как заказать" },
  { href: "/page/delivery", label: "Поставка" },
  { href: "/page/about", label: "О платформе" },
]

export default function Navigation() {
  const pathname = usePathname()
  const [open, setOpen] = useState(false)
  const [compact, setCompact] = useState(false)
  const [hovered, setHovered] = useState(false)
  const reduceMotion = useReducedMotion()
  const { scrollY } = useScroll()

  useEffect(() => setOpen(false), [pathname])

  useEffect(() => {
    if (!open) return
    const closeOnEscape = (event: KeyboardEvent) => {
      if (event.key === "Escape") setOpen(false)
    }
    document.addEventListener("keydown", closeOnEscape)
    return () => document.removeEventListener("keydown", closeOnEscape)
  }, [open])

  useMotionValueEvent(scrollY, "change", (value) => {
    const next = value > 34
    setCompact((current) => current === next ? current : next)
  })

  const expanded = !compact || hovered || open
  const layoutTransition = reduceMotion
    ? { duration: 0 }
    : { type: "spring" as const, stiffness: 260, damping: 30, mass: 0.72 }

  return (
    <header className="pointer-events-none sticky top-0 z-40 h-[72px]">
      <motion.div
        layout
        initial={false}
        onHoverStart={() => setHovered(true)}
        onHoverEnd={() => setHovered(false)}
        transition={layoutTransition}
        className={cn(
          "pointer-events-auto relative mx-auto backdrop-blur-xl",
          compact
            ? "top-2 w-[calc(100%-1rem)] max-w-[1180px] rounded-[1.15rem] border border-border/75 bg-background/88 shadow-[0_22px_58px_-38px_rgba(28,32,23,0.7),inset_0_1px_0_rgba(255,255,255,0.75)]"
            : "top-0 w-full border-b border-border/80 bg-background/92",
        )}
      >
        <motion.div
          layout
          transition={layoutTransition}
          className={cn(
            "mx-auto flex w-full max-w-[90rem] items-center justify-between px-4 sm:px-6 lg:px-8",
            expanded ? "h-[72px]" : "h-[58px]",
          )}
        >
          <motion.div layout transition={layoutTransition}>
            <BrandMark compact />
          </motion.div>

        <nav aria-label="Основная навигация" className={cn("hidden items-center lg:flex", expanded ? "gap-2" : "gap-1")}>
          {links.map((link) => {
            const active = pathname === link.href || pathname?.startsWith(`${link.href}/`)
            return (
              <Link
                key={link.href}
                href={link.href}
                aria-current={active ? "page" : undefined}
                className={cn(
                  "relative rounded-full px-3 py-2 text-sm transition-colors duration-200",
                  active ? "text-foreground" : "text-muted-foreground hover:bg-card/70 hover:text-foreground",
                )}
              >
                {active && (
                  <motion.span
                    layoutId="active-navigation"
                    transition={layoutTransition}
                    className="absolute inset-0 -z-[1] rounded-full bg-card shadow-[inset_0_0_0_1px_color-mix(in_oklab,var(--border)_75%,transparent)]"
                  />
                )}
                <span className="relative">{link.label}</span>
              </Link>
            )
          })}
        </nav>

        <motion.div layout transition={layoutTransition} className="hidden items-center gap-2.5 lg:flex">
          <Link href="/account" className="inline-flex h-10 items-center gap-2 rounded-full border border-border bg-card/80 px-4 text-sm font-medium shadow-[inset_0_1px_0_rgba(255,255,255,0.78)] transition-[background-color,border-color,transform] duration-200 hover:-translate-y-0.5 hover:border-foreground/25 hover:bg-card active:translate-y-0">
            <UserCircle size={18} weight="regular" />
            Личный кабинет
          </Link>
          <Link href="/#component-search" className="group inline-flex h-10 items-center gap-2 rounded-full bg-foreground px-4 text-sm font-medium text-background transition-[background-color,color,transform] duration-200 hover:-translate-y-0.5 hover:bg-primary hover:text-foreground active:translate-y-0">
            Найти компонент
            <ArrowRight size={16} className="transition-transform duration-200 group-hover:translate-x-0.5" aria-hidden="true" />
          </Link>
        </motion.div>

        <button
          type="button"
          onClick={() => setOpen((value) => !value)}
          aria-expanded={open}
          aria-controls="mobile-navigation"
          aria-label={open ? "Закрыть меню" : "Открыть меню"}
          className="grid size-11 place-items-center rounded-full border border-border bg-card text-foreground shadow-[inset_0_1px_0_rgba(255,255,255,0.78)] transition-[background-color,transform] hover:bg-secondary active:scale-[0.97] lg:hidden"
        >
          <AnimatePresence initial={false} mode="wait">
            <motion.span
              key={open ? "close" : "open"}
              initial={reduceMotion ? false : { opacity: 0, rotate: -45, scale: 0.8 }}
              animate={{ opacity: 1, rotate: 0, scale: 1 }}
              exit={reduceMotion ? undefined : { opacity: 0, rotate: 45, scale: 0.8 }}
              transition={{ duration: reduceMotion ? 0 : 0.16 }}
            >
              {open ? <X size={22} /> : <List size={22} />}
            </motion.span>
          </AnimatePresence>
        </button>
        </motion.div>

        <AnimatePresence>
          {open && (
            <motion.div
              id="mobile-navigation"
              initial={reduceMotion ? false : { opacity: 0, y: -10, scale: 0.985 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={reduceMotion ? undefined : { opacity: 0, y: -8, scale: 0.985 }}
              transition={{ duration: reduceMotion ? 0 : 0.24, ease: [0.16, 1, 0.3, 1] }}
              className="absolute left-2 right-2 top-[calc(100%+0.55rem)] overflow-hidden rounded-[1.35rem] border border-border/80 bg-background/96 p-3 shadow-[0_30px_72px_-36px_rgba(28,32,23,0.72),inset_0_1px_0_rgba(255,255,255,0.82)] backdrop-blur-xl lg:hidden"
            >
              <nav aria-label="Мобильная навигация" className="grid gap-1">
                {links.map((link, index) => (
                  <motion.div
                    key={link.href}
                    initial={reduceMotion ? false : { opacity: 0, x: -8 }}
                    animate={{ opacity: 1, x: 0 }}
                    transition={{ delay: reduceMotion ? 0 : 0.04 + index * 0.035 }}
                  >
                    <Link href={link.href} className="flex min-h-12 items-center justify-between rounded-[0.9rem] px-3 py-3 text-base transition-colors hover:bg-card">
                      {link.label}
                      <ArrowUpRight size={16} aria-hidden="true" className="text-muted-foreground" />
                    </Link>
                  </motion.div>
                ))}
              </nav>
              <div className="mt-3 grid grid-cols-2 gap-2 border-t border-border/70 pt-3">
                <Link href="/account" className="inline-flex h-11 items-center justify-center rounded-full border border-border bg-card text-sm font-medium">Личный кабинет</Link>
                <Link href="/#component-search" className="inline-flex h-11 items-center justify-center rounded-full bg-foreground text-sm font-medium text-background">Найти компонент</Link>
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      </motion.div>
    </header>
  )
}
