"use client"

import { motion, useReducedMotion } from "framer-motion"
import { ClockCountdown, Package, ShieldCheck } from "@phosphor-icons/react"

const items = [
  {
    icon: ShieldCheck,
    title: "Официальные данные",
    text: "Только от официальных поставщиков",
    detail: "Источник",
    tilt: -0.45,
  },
  {
    icon: ClockCountdown,
    title: "Условия проверяются",
    text: "Менеджер подтверждает цену, остаток и срок",
    detail: "Контроль",
    tilt: 0.35,
  },
  {
    icon: Package,
    title: "Одна заявка",
    text: "Количество, контакт и ваш комментарий",
    detail: "Удобно",
    tilt: -0.25,
  },
]

export function HomeTrustTiles() {
  const reduceMotion = useReducedMotion()

  return (
    <motion.div
      initial="hidden"
      animate="visible"
      variants={{
        hidden: {},
        visible: { transition: { staggerChildren: reduceMotion ? 0 : 0.11, delayChildren: 0.34 } },
      }}
      className="mt-12 grid gap-3 sm:grid-cols-2 lg:grid-cols-[1.08fr_0.96fr_0.96fr]"
    >
      {items.map((item, index) => (
        <motion.article
          key={item.title}
          variants={{
            hidden: { opacity: 0, y: reduceMotion ? 0 : 16 },
            visible: {
              opacity: 1,
              y: 0,
              transition: { type: "spring", stiffness: 120, damping: 22 },
            },
          }}
          whileHover={reduceMotion ? undefined : { y: -6, rotate: item.tilt }}
          whileTap={reduceMotion ? undefined : { scale: 0.985 }}
          transition={{ type: "spring", stiffness: 220, damping: 22 }}
          className={`group relative isolate min-h-36 overflow-hidden rounded-[1.35rem] bg-card px-5 py-5 shadow-[0_20px_44px_-36px_rgba(31,34,25,0.72),inset_0_1px_0_rgba(255,255,255,0.8)] ${index === 2 ? "sm:col-span-2 lg:col-span-1" : ""}`}
        >
          <span className="absolute -right-8 -top-10 size-32 rounded-full bg-primary/10 transition-transform duration-500 ease-out group-hover:scale-125" aria-hidden="true" />
          <div className="relative flex items-start justify-between gap-4">
            <motion.span
              animate={reduceMotion ? undefined : { y: [0, -3, 0] }}
              transition={{ duration: 4.8, repeat: Infinity, ease: "easeInOut", delay: index * 0.35 }}
              className="grid size-10 place-items-center rounded-full bg-foreground text-background shadow-[inset_0_1px_0_rgba(255,255,255,0.16)] transition-colors duration-300 group-hover:bg-primary group-hover:text-foreground"
            >
              <item.icon size={19} weight="regular" aria-hidden="true" />
            </motion.span>
            <span className="font-mono text-[9px] uppercase tracking-[0.16em] text-muted-foreground">{item.detail}</span>
          </div>
          <p className="relative mt-6 text-sm font-medium tracking-[-0.01em] text-foreground">{item.title}</p>
          <p className="relative mt-1.5 max-w-[28ch] text-xs leading-5 text-muted-foreground">{item.text}</p>
        </motion.article>
      ))}
    </motion.div>
  )
}
