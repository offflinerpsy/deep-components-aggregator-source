"use client"

import { useEffect, useMemo, useState } from "react"
import Link from "next/link"
import { ArrowRight, ArrowUpRight, Cpu } from "@phosphor-icons/react"
import { BrandMark } from "@/components/BrandMark"

interface StaticPage {
  slug: string
  title: string
  sort_order: number
  section?: "about" | "help" | "info"
}

export default function Footer() {
  const [pages, setPages] = useState<StaticPage[]>([])

  useEffect(() => {
    const controller = new AbortController()
    fetch("/api/static-pages/footer", { cache: "no-store", signal: controller.signal })
      .then((response) => response.ok ? response.json() : Promise.reject(new Error("Footer navigation unavailable")))
      .then((data) => setPages(Array.isArray(data.pages) ? data.pages : []))
      .catch((error) => {
        if (error.name !== "AbortError") console.error(error)
      })
    return () => controller.abort()
  }, [])

  const grouped = useMemo(() => ({
    about: pages.filter((page) => page.section === "about"),
    help: pages.filter((page) => page.section === "help"),
    info: pages.filter((page) => page.section === "info"),
  }), [pages])

  return (
    <footer className="premium-footer relative isolate overflow-hidden border-t border-background/10 text-background">
      <div className="relative z-[1] mx-auto w-full max-w-[90rem] px-4 py-14 sm:px-6 sm:py-16 lg:px-8 lg:py-20">
        <div className="grid gap-14 lg:grid-cols-[1.05fr_1.65fr] lg:gap-20">
          <div className="max-w-xl">
            <div className="inline-flex items-center gap-2 rounded-full border border-background/12 bg-background/[0.055] px-3 py-1.5 text-[10px] font-medium uppercase tracking-[0.16em] text-background/62 shadow-[inset_0_1px_0_rgba(255,255,255,0.06)] backdrop-blur-sm">
              <Cpu size={14} weight="duotone" className="text-primary" aria-hidden="true" />
              Живой поиск компонентов
            </div>

            <div className="mt-8">
              <BrandMark inverse />
            </div>

            <p className="mt-7 max-w-md text-sm leading-6 text-background/68">
              Поиск электронных компонентов и управляемые заявки на поставку для бизнеса. Финальные условия подтверждает менеджер.
            </p>

            <Link
              href="/#component-search"
              className="group mt-8 inline-flex items-center gap-4 rounded-full border border-background/18 bg-background px-5 py-2.5 text-sm font-semibold text-foreground shadow-[0_16px_34px_-24px_rgba(3,7,2,0.9)] transition-[background-color,color,transform] duration-300 ease-out hover:-translate-y-0.5 hover:bg-primary hover:text-primary-foreground focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-primary active:translate-y-0"
            >
              <span>Отправить запрос</span>
              <span className="grid size-7 place-items-center rounded-full border border-foreground/14 transition-transform duration-300 ease-out group-hover:translate-x-0.5 group-hover:rotate-[-8deg]">
                <ArrowRight size={15} aria-hidden="true" />
              </span>
            </Link>
          </div>

          <div className="premium-footer-nav grid grid-cols-2 gap-x-6 gap-y-10 rounded-[1.75rem] border border-background/10 bg-background/[0.045] p-6 shadow-[inset_0_1px_0_rgba(255,255,255,0.055),0_24px_60px_-38px_rgba(0,0,0,0.85)] backdrop-blur-md sm:grid-cols-3 sm:p-8 lg:mt-1">
            {[
              { title: "Платформа", items: grouped.about, fallback: [{ slug: "about", title: "О платформе" }, { slug: "contacts", title: "Контакты" }] },
              { title: "Поставка", items: grouped.help, fallback: [{ slug: "how-to-order", title: "Как заказать" }, { slug: "delivery", title: "Условия поставки" }, { slug: "faq", title: "Вопросы и ответы" }] },
              { title: "Документы", items: grouped.info, fallback: [{ slug: "privacy", title: "Конфиденциальность" }, { slug: "terms", title: "Условия использования" }] },
            ].map((column) => {
              const items = column.items.length > 0 ? column.items : column.fallback
              return (
                <div key={column.title}>
                  <h2 className="flex items-center gap-2 text-[10px] font-medium uppercase tracking-[0.18em] text-background/46">
                    <span className="size-1 rounded-full bg-primary" aria-hidden="true" />
                    {column.title}
                  </h2>
                  <ul className="mt-5 space-y-3.5 text-sm">
                    {items.map((page) => (
                      <li key={page.slug}>
                        <Link
                          href={`/page/${page.slug}`}
                          className="group/link -my-1 inline-flex items-start gap-1.5 py-1 text-background/70 transition-colors duration-200 hover:text-background focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-primary"
                        >
                          <span>{page.title}</span>
                          <ArrowUpRight
                            size={13}
                            aria-hidden="true"
                            className="mt-0.5 shrink-0 -translate-x-1 translate-y-1 opacity-0 transition-[opacity,transform] duration-200 ease-out group-hover/link:translate-x-0 group-hover/link:translate-y-0 group-hover/link:opacity-100 group-focus-visible/link:translate-x-0 group-focus-visible/link:translate-y-0 group-focus-visible/link:opacity-100"
                          />
                        </Link>
                      </li>
                    ))}
                  </ul>
                </div>
              )
            })}
          </div>
        </div>

        <div className="mt-14 flex flex-col gap-3 border-t border-background/12 pt-6 text-xs text-background/46 sm:mt-16 sm:flex-row sm:items-center sm:justify-between">
          <span>© {new Date().getFullYear()} Платформа компонентов</span>
          <span className="max-w-md sm:text-right">Юридические реквизиты публикуются после утверждения.</span>
        </div>
      </div>
    </footer>
  )
}
