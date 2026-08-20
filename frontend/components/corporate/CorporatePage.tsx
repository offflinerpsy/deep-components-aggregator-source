import Link from "next/link"
import {
  ArrowLeft,
  ArrowRight,
  Check,
  Clock,
  EnvelopeSimple,
  MagnifyingGlass,
  MapPin,
  Package,
  Phone,
  ShieldCheck,
  Truck,
} from "@phosphor-icons/react/dist/ssr"

type CorporatePageProps = {
  slug: CorporateSlug
  title: string
  content: string
}

const corporateSlugs = ["about", "how-to-order", "delivery", "faq", "contacts"] as const
export type CorporateSlug = typeof corporateSlugs[number]

export function isCorporateSlug(slug: string): slug is CorporateSlug {
  return corporateSlugs.some((corporateSlug) => corporateSlug === slug)
}

const pageMeta: Record<CorporateSlug, { eyebrow: string; lead: string }> = {
  about: {
    eyebrow: "Контур платформы",
    lead: "Поиск компонентов и управляемая заявка на поставку — без обещаний, которые нельзя подтвердить.",
  },
  "how-to-order": {
    eyebrow: "Рабочий маршрут",
    lead: "Соберите потребность по MPN или названию, а подтверждённые условия получите от менеджера.",
  },
  delivery: {
    eyebrow: "Поставка и логистика",
    lead: "Срок, стоимость и маршрут зависят от конкретной позиции, количества и подтверждённых условий.",
  },
  faq: {
    eyebrow: "Без неясностей",
    lead: "Коротко о выдаче, заявке и том, что именно подтверждает менеджер перед поставкой.",
  },
  contacts: {
    eyebrow: "Контакты",
    lead: "Контактные данные будут опубликованы после утверждения. До этого используйте заявку на нужную позицию.",
  },
}

function StepRail() {
  const steps = [
    ["Живой поиск", "Запрос запускает поиск по актуальным данным DigiKey."],
    ["Техническая устойчивость", "Для стабильной работы платформа может использовать технический кеш."],
    ["Проверка человеком", "Менеджер подтверждает цену, остаток, срок и условия поставки."],
  ]

  return (
    <section aria-label="Как работает платформа" className="border-y border-border py-7">
      <div className="grid gap-px bg-border md:grid-cols-3">
        {steps.map(([title, text]) => (
          <div key={title} className="min-h-44 bg-background p-5 sm:p-6">
            <h2 className="text-lg font-medium tracking-[-0.025em]">{title}</h2>
            <p className="mt-3 max-w-[30ch] text-sm leading-6 text-muted-foreground">{text}</p>
          </div>
        ))}
      </div>
    </section>
  )
}

function OrderModule() {
  const steps = [
    [MagnifyingGlass, "Найдите", "Введите MPN, производителя или название компонента."],
    [Package, "Уточните", "Откройте позицию и укажите требуемое количество."],
    [ShieldCheck, "Отправьте заявку", "Передайте состав потребности через карточку товара."],
    [Check, "Согласуйте", "Получите от менеджера подтверждённые цену, наличие, срок и логистику."],
  ]
  return (
    <section aria-label="Порядок работы с заявкой" className="grid border border-border sm:grid-cols-2 lg:grid-cols-4">
      {steps.map(([Icon, title, text]) => {
        const StepIcon = Icon as typeof MagnifyingGlass
        return (
          <div key={title as string} className="min-h-52 border-b border-border p-5 last:border-b-0 sm:odd:border-r sm:even:border-r-0 lg:border-b-0 lg:border-r lg:last:border-r-0">
            <StepIcon size={21} weight="light" />
            <h2 className="mt-12 text-lg font-medium tracking-[-0.025em]">{title as string}</h2>
            <p className="mt-2 text-sm leading-6 text-muted-foreground">{text as string}</p>
          </div>
        )
      })}
    </section>
  )
}

function DeliveryModule() {
  return (
    <section aria-label="Логика подтверждения поставки" className="grid gap-px border border-border bg-border lg:grid-cols-[1fr_1fr_0.84fr]">
      <div className="bg-background p-6 sm:p-7"><Package size={23} weight="light" /><p className="mt-10 font-mono text-[10px] uppercase tracking-[0.15em] text-primary">В наличии</p><h2 className="mt-3 text-xl font-medium tracking-[-0.03em]">Позиция может быть доступна сейчас</h2><p className="mt-3 text-sm leading-6 text-muted-foreground">Наличие в поисковой выдаче — ориентир. Остаток и условия проверяются перед согласованием.</p></div>
      <div className="bg-background p-6 sm:p-7"><Clock size={23} weight="light" /><p className="mt-10 font-mono text-[10px] uppercase tracking-[0.15em] text-primary">Под заказ</p><h2 className="mt-3 text-xl font-medium tracking-[-0.03em]">Позиция может требовать поставки</h2><p className="mt-3 text-sm leading-6 text-muted-foreground">Срок зависит от поставщика, количества, упаковки, маршрута и таможенного оформления.</p></div>
      <div className="bg-foreground p-6 text-background sm:p-7"><Truck size={23} weight="light" /><p className="mt-10 font-mono text-[10px] uppercase tracking-[0.15em] text-primary">До согласования</p><p className="mt-3 text-lg leading-7 tracking-[-0.02em] text-background/85">Не оформляйте решение по цене или сроку только по карточке. Финальные условия фиксирует менеджер.</p></div>
    </section>
  )
}

function FaqModule() {
  const facts = [
    ["Выдача", "Запрос начинает поиск по актуальным данным DigiKey; технический кеш может помогать устойчивости сервиса."],
    ["Условия", "Цена, остаток, срок и логистика до проверки имеют справочный характер."],
    ["Закупка", "Платформа принимает заявку и не размещает заказ у DigiKey автоматически."],
  ]
  return (
    <section aria-label="Ключевые правила" className="border border-border bg-card p-5 sm:p-7">
      <div className="flex items-center gap-3"><ShieldCheck size={20} weight="light" /><h2 className="text-sm font-medium">Три правила, чтобы верно читать выдачу</h2></div>
      <div className="mt-6 grid gap-5 border-t border-border pt-6 md:grid-cols-3">
        {facts.map(([title, text]) => <div key={title}><p className="font-mono text-[10px] uppercase tracking-[0.15em] text-primary">{title}</p><p className="mt-3 text-sm leading-6 text-muted-foreground">{text}</p></div>)}
      </div>
    </section>
  )
}

function ContactModule() {
  const placeholders = [[Phone, "Телефон", "[телефон будет опубликован после утверждения]"], [EnvelopeSimple, "Email", "[email будет опубликован после утверждения]"], [MapPin, "Адрес", "[адрес будет опубликован после утверждения]"]]
  return (
    <section aria-label="Контактные данные" className="grid border border-border lg:grid-cols-[0.84fr_1.16fr]">
      <div className="divide-y divide-border">
        {placeholders.map(([Icon, label, value]) => {
          const ContactIcon = Icon as typeof Phone
          return <div key={label as string} className="flex min-h-28 gap-4 p-5 sm:p-6"><ContactIcon size={20} weight="light" className="mt-0.5 text-primary" /><div><p className="font-mono text-[10px] uppercase tracking-[0.15em] text-muted-foreground">{label as string}</p><p className="mt-2 text-sm leading-6 text-foreground">{value as string}</p></div></div>
        })}
      </div>
      <div className="relative min-h-80 overflow-hidden bg-foreground p-6 text-background sm:p-8">
        <svg viewBox="0 0 560 360" className="absolute inset-0 h-full w-full opacity-35" aria-hidden="true" fill="none">
          <path d="M-20 77 92 45l74 37 94-41 102 57 95-34 122 43M-15 210l91-49 83 37 90-64 104 29 70-50 144 55M-19 299l92-32 61 44 112-27 89 44 114-45 115 31" stroke="currentColor" strokeWidth="1" />
          <path d="M91 0v360M223 0v360M352 0v360M455 0v360" stroke="currentColor" strokeWidth="0.75" strokeDasharray="4 9" />
          <circle cx="282" cy="178" r="17" stroke="currentColor" strokeWidth="1.5" /><circle cx="282" cy="178" r="4" fill="currentColor" />
        </svg>
        <div className="relative flex h-full max-w-sm flex-col justify-between"><h2 className="text-2xl font-medium tracking-[-0.035em]">Место для карты</h2><p className="text-sm leading-6 text-background/65">Карта и маршрут появятся только после утверждения адреса и проверки требований к приватности.</p></div>
      </div>
    </section>
  )
}

function PageModule({ slug }: { slug: CorporateSlug }) {
  if (slug === "about") return <StepRail />
  if (slug === "how-to-order") return <OrderModule />
  if (slug === "delivery") return <DeliveryModule />
  if (slug === "faq") return <FaqModule />
  return <ContactModule />
}

export function CorporatePage({ slug, title, content }: CorporatePageProps) {
  const meta = pageMeta[slug]
  return (
    <article className="mx-auto w-full max-w-7xl px-4 py-10 sm:px-6 sm:py-14 lg:px-8 lg:py-20">
      <Link href="/" className="inline-flex min-h-11 items-center gap-2 text-sm text-muted-foreground transition-colors hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-4"><ArrowLeft size={16} /> На главную</Link>
      <header className="mt-8 grid gap-8 border-y border-border py-8 lg:grid-cols-[minmax(0,1fr)_20rem] lg:py-12">
        <div><p className="font-mono text-[10px] uppercase tracking-[0.16em] text-muted-foreground">{meta.eyebrow}</p><h1 className="mt-8 max-w-3xl text-balance text-4xl font-medium tracking-[-0.055em] sm:text-5xl lg:text-6xl">{title}</h1></div>
        <div className="flex flex-col justify-end border-l border-border pl-5"><p className="max-w-[34ch] text-pretty text-base leading-7 text-muted-foreground">{meta.lead}</p></div>
      </header>

      <div className="mt-8"><PageModule slug={slug} /></div>

      <div className="mt-12 grid gap-10 lg:grid-cols-[0.28fr_0.72fr] lg:gap-16">
        <aside className="border-t border-border pt-5 lg:border-t-0 lg:border-r lg:pt-0 lg:pr-8"><p className="font-mono text-[10px] uppercase tracking-[0.16em] text-muted-foreground">Разъяснение</p><p className="mt-3 text-sm leading-6 text-muted-foreground">Актуальность условий подтверждается для конкретной заявки, а не по общему описанию страницы.</p></aside>
        <div className="cms-content max-w-3xl border-t border-border pt-7" dangerouslySetInnerHTML={{ __html: content }} />
      </div>

      <section className="mt-12 flex flex-col gap-5 border-y border-border bg-card px-5 py-6 sm:flex-row sm:items-center sm:justify-between sm:px-7"><div><p className="text-base font-medium tracking-[-0.02em]">Нужна конкретная позиция?</p><p className="mt-1 text-sm text-muted-foreground">Начните с MPN или названия компонента.</p></div><Link href="/#component-search" className="inline-flex min-h-11 shrink-0 items-center justify-center gap-2 border border-foreground bg-foreground px-5 text-sm font-medium text-background transition-transform hover:-translate-y-0.5 active:scale-[0.96] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-4">Перейти к поиску <ArrowRight size={16} /></Link></section>
    </article>
  )
}
