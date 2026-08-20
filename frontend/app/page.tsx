"use client"

import Link from "next/link"
import { useRouter } from "next/navigation"
import { motion, type Variants, useReducedMotion } from "framer-motion"
import { ArrowRight, Check, MagnifyingGlass } from "@phosphor-icons/react"
import { AutocompleteSearch } from "@/components/AutocompleteSearch"
import { HomeTrustTiles } from "@/components/home/HomeTrustTiles"
import { useNavigationOverlay } from "@/components/navigation/NavigationOverlay"

const reveal: Variants = {
  hidden: { opacity: 0, y: 18 },
  visible: { opacity: 1, y: 0, transition: { type: "spring", stiffness: 100, damping: 20 } },
}

const requestStages = [
  { title: "Поиск", text: "MPN, производитель или параметры" },
  { title: "Проверка", text: "Цена, остаток, срок и логистика" },
  { title: "Предложение", text: "Подтверждённые менеджером условия" },
  { title: "Поставка", text: "Статусы и документы в кабинете" },
]

const searchPrompts = [
  "Введите MPN — например STM32F4",
  "Ищите по названию производителя",
  "Опишите компонент по-русски",
  "Ищите по описанию на английском",
]

export default function HomePage() {
  const router = useRouter()
  const { begin } = useNavigationOverlay()
  const reduceMotion = useReducedMotion()

  const search = (query: string) => {
    const value = query.trim()
    if (!value) return
    begin()
    router.push(`/results?q=${encodeURIComponent(value)}`)
  }

  return (
    <div className="overflow-hidden">
      <section className="relative border-b border-border">
        <div className="mx-auto grid min-h-[calc(100dvh-72px)] w-full max-w-7xl lg:grid-cols-[1.35fr_0.65fr]">
          <motion.div
            initial={reduceMotion ? false : "hidden"}
            animate="visible"
            variants={{ visible: { transition: { staggerChildren: 0.09 } } }}
            className="flex flex-col justify-center px-4 py-16 sm:px-6 lg:px-8 lg:py-24 xl:pr-20"
          >
            <motion.div variants={reveal} className="eyebrow">
              <span className="signal-dot" />
              Все системы онлайн
            </motion.div>

            <motion.h1 variants={reveal} className="mt-8 max-w-4xl text-4xl font-medium leading-[0.98] tracking-[-0.055em] text-foreground sm:text-5xl lg:text-6xl">
              Компоненты без лишних кругов поставки.
            </motion.h1>
            <motion.p variants={reveal} className="mt-7 max-w-[58ch] text-base leading-7 text-muted-foreground sm:text-lg">
              Находите позиции в режиме реального времени, отправляйте заявку и получайте проверенные менеджером цену, сроки и условия доставки.
            </motion.p>

            <motion.div id="component-search" variants={reveal} className="mt-10 scroll-mt-28">
              <label htmlFor="home-component-search" className="mb-3 block text-xs font-medium uppercase tracking-[0.16em] text-muted-foreground">
                Поиск по каталогу
              </label>
              <AutocompleteSearch
                inputId="home-component-search"
                onSearch={search}
                placeholder="Поиск по MPN, производителю или описанию"
                animatedPrompts={searchPrompts}
                className="component-search"
              />
              <div className="mt-3 flex flex-wrap items-center gap-x-5 gap-y-2 text-xs text-muted-foreground">
                <span className="inline-flex items-center gap-1.5"><MagnifyingGlass size={14} /> Пример: STM32F407VGT6</span>
                <Link href="/catalog" className="inline-flex items-center gap-1.5 text-foreground hover:underline">Открыть категории <ArrowRight size={14} /></Link>
              </div>
            </motion.div>

            <motion.div variants={reveal}>
              <HomeTrustTiles />
            </motion.div>
          </motion.div>

          <motion.aside
            initial={reduceMotion ? false : { opacity: 0, x: 24 }}
            animate={{ opacity: 1, x: 0 }}
            transition={{ type: "spring", stiffness: 100, damping: 20, delay: 0.2 }}
            aria-label="Этапы обработки заявки"
            className="process-circuit-panel relative isolate flex flex-col justify-center overflow-hidden border-t border-border bg-foreground px-4 py-14 text-background sm:px-6 lg:border-l lg:border-t-0 lg:px-8"
          >
            <div className="relative z-[1] mx-auto w-full max-w-md">
              <h2 className="text-2xl font-medium tracking-tight">От поиска до поставки — один прозрачный процесс.</h2>
              <ol className="mt-9 space-y-2.5">
                {requestStages.map((stage, index) => (
                  <motion.li
                    key={stage.title}
                    initial={reduceMotion ? false : { opacity: 0, x: 14 }}
                    animate={{ opacity: 1, x: 0 }}
                    transition={{ type: "spring", stiffness: 110, damping: 22, delay: reduceMotion ? 0 : 0.34 + index * 0.08 }}
                    whileHover={reduceMotion ? undefined : { x: 4 }}
                    className="rounded-[1rem] border border-background/10 bg-[#11150e]/68 px-4 py-3.5 shadow-[inset_0_1px_0_rgba(255,255,255,0.055)] backdrop-blur-sm"
                  >
                    <div className="flex items-center justify-between gap-4">
                      <h3 className="text-sm font-medium">{stage.title}</h3>
                      {index === 0 && <span className="signal-pill"><span className="signal-dot" /> Онлайн</span>}
                    </div>
                    <p className="mt-1 text-xs leading-5 text-background/55">{stage.text}</p>
                  </motion.li>
                ))}
              </ol>
              <p className="mt-6 flex items-start gap-2 text-xs leading-5 text-background/55">
                <Check size={15} className="mt-0.5 shrink-0 text-primary" />
                Оплата на сайте не требуется: менеджер сначала подтверждает коммерческие условия.
              </p>
            </div>
          </motion.aside>
        </div>
      </section>
    </div>
  )
}
