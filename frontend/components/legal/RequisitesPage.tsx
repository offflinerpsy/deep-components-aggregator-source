import Link from "next/link"
import {
  ArrowLeft,
  ArrowRight,
  Bank,
  Buildings,
  CalendarBlank,
  EnvelopeSimple,
  IdentificationCard,
  MapPin,
  Phone,
  SealCheck,
} from "@phosphor-icons/react/dist/ssr"

const companyFacts = [
  ["Полное наименование", "[полное юридическое наименование]"],
  ["Сокращённое наименование", "[сокращённое наименование]"],
  ["Наименование на английском", "[legal name in English]"],
  ["Сокращённое наименование на английском", "[short name in English]"],
  ["Руководитель", "[ФИО или должность]"],
] as const

const registrationFacts = [
  ["ИНН", "[ИНН]"],
  ["КПП", "[КПП или не применяется]"],
  ["ОГРН / ОГРНИП", "[ОГРН или ОГРНИП]"],
] as const

const bankFacts = [
  ["Получатель", "[получатель]"],
  ["Банк", "[наименование банка]"],
  ["Расчётный счёт", "[расчётный счёт]"],
  ["Корреспондентский счёт", "[корреспондентский счёт]"],
  ["БИК", "[БИК]"],
] as const

const address = "[юридический или почтовый адрес]"

function DefinitionList({ items, numeric = false }: { items: ReadonlyArray<readonly [string, string]>, numeric?: boolean }) {
  return (
    <dl className="divide-y divide-border border-y border-border">
      {items.map(([label, value]) => (
        <div key={label} className="grid gap-2 py-4 sm:grid-cols-[13rem_minmax(0,1fr)] sm:gap-6 sm:py-5">
          <dt className="font-mono text-[10px] uppercase tracking-[0.14em] text-muted-foreground">{label}</dt>
          <dd className={`min-w-0 text-sm leading-6 text-foreground sm:text-base ${numeric ? "break-all font-mono tracking-[0.035em]" : ""}`}>{value}</dd>
        </div>
      ))}
    </dl>
  )
}

export function RequisitesPage() {
  return (
    <article className="mx-auto w-full max-w-7xl px-4 py-10 sm:px-6 sm:py-14 lg:px-8 lg:py-20">
      <Link href="/" className="inline-flex min-h-11 items-center gap-2 text-sm text-muted-foreground transition-colors hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-4"><ArrowLeft size={16} /> На главную</Link>

      <header className="mt-8 grid gap-8 border-y border-border py-8 lg:grid-cols-[minmax(0,1fr)_20rem] lg:py-12">
        <div>
          <p className="font-mono text-[10px] uppercase tracking-[0.16em] text-muted-foreground">Юридическая информация</p>
          <h1 className="mt-8 max-w-3xl text-balance text-4xl font-medium tracking-[-0.055em] sm:text-5xl lg:text-6xl">Реквизиты</h1>
        </div>
        <div className="flex flex-col justify-end border-l border-border pl-5">
          <div className="flex items-center gap-3 text-primary"><SealCheck size={22} weight="light" /><span className="font-mono text-[10px] uppercase tracking-[0.14em]">Требует заполнения</span></div>
          <p className="mt-4 max-w-[34ch] text-sm leading-6 text-muted-foreground">Перед публикацией внесите и проверьте реквизиты с договором или счётом.</p>
        </div>
      </header>

      <section aria-label="Краткие сведения" className="mt-8 grid gap-px border border-border bg-border sm:grid-cols-2 lg:grid-cols-4">
        {[
          [Buildings, "Организация", "[наименование]"],
          [IdentificationCard, "ИНН / КПП", "[ИНН] / [КПП]"],
          [CalendarBlank, "Регистрация", "[дата регистрации]"],
          [MapPin, "Местонахождение", "[город]"],
        ].map(([Icon, label, value]) => {
          const FactIcon = Icon as typeof Buildings
          return <div key={label as string} className="min-h-40 bg-background p-5 sm:p-6"><FactIcon size={21} weight="light" className="text-primary" /><p className="mt-8 font-mono text-[10px] uppercase tracking-[0.14em] text-muted-foreground">{label as string}</p><p className="mt-2 text-sm leading-6 text-foreground">{value as string}</p></div>
        })}
      </section>

      <div className="mt-12 grid gap-12 lg:grid-cols-[0.3fr_0.7fr] lg:gap-16">
        <aside className="lg:sticky lg:top-28 lg:h-fit">
          <p className="font-mono text-[10px] uppercase tracking-[0.16em] text-muted-foreground">Карточка организации</p>
          <p className="mt-4 max-w-[28ch] text-sm leading-6 text-muted-foreground">Публичные сведения для договоров, счетов и деловой переписки.</p>
        </aside>

        <div className="min-w-0 space-y-12">
          <section aria-labelledby="company-heading">
            <div className="mb-5 flex items-center gap-3"><Buildings size={21} weight="light" className="text-primary" /><h2 id="company-heading" className="text-2xl font-medium tracking-[-0.035em]">Сведения об организации</h2></div>
            <DefinitionList items={companyFacts} />
          </section>

          <section aria-labelledby="registration-heading">
            <div className="mb-5 flex items-center gap-3"><IdentificationCard size={21} weight="light" className="text-primary" /><h2 id="registration-heading" className="text-2xl font-medium tracking-[-0.035em]">Регистрационные данные</h2></div>
            <DefinitionList items={registrationFacts} numeric />
          </section>

          <section aria-labelledby="address-heading">
            <div className="mb-5 flex items-center gap-3"><MapPin size={21} weight="light" className="text-primary" /><h2 id="address-heading" className="text-2xl font-medium tracking-[-0.035em]">Адреса</h2></div>
            <DefinitionList items={[["Юридический адрес", address], ["Почтовый адрес", address], ["Фактический адрес", address]]} />
          </section>

          <section aria-labelledby="bank-heading">
            <div className="mb-5 flex items-center gap-3"><Bank size={21} weight="light" className="text-primary" /><h2 id="bank-heading" className="text-2xl font-medium tracking-[-0.035em]">Банковские реквизиты</h2></div>
            <DefinitionList items={bankFacts} numeric />
          </section>

          <section aria-labelledby="contacts-heading">
            <h2 id="contacts-heading" className="text-2xl font-medium tracking-[-0.035em]">Контакты</h2>
            <div className="mt-5 grid border border-border sm:grid-cols-2">
              <a href="tel:+70000000000" className="flex min-h-28 gap-4 p-5 transition-colors hover:bg-card sm:border-r sm:p-6"><Phone size={20} weight="light" className="mt-0.5 shrink-0 text-primary" /><span><span className="block font-mono text-[10px] uppercase tracking-[0.14em] text-muted-foreground">Телефон</span><span className="mt-2 block text-sm text-foreground">[телефон]</span></span></a>
              <a href="mailto:contact@example.com" className="flex min-h-28 gap-4 border-t border-border p-5 transition-colors hover:bg-card sm:border-t-0 sm:p-6"><EnvelopeSimple size={20} weight="light" className="mt-0.5 shrink-0 text-primary" /><span><span className="block font-mono text-[10px] uppercase tracking-[0.14em] text-muted-foreground">Email</span><span className="mt-2 block break-all text-sm text-foreground">contact@example.com</span></span></a>
            </div>
          </section>
        </div>
      </div>

      <section className="mt-12 flex flex-col gap-5 border-y border-border bg-card px-5 py-6 sm:flex-row sm:items-center sm:justify-between sm:px-7">
        <div><p className="text-base font-medium tracking-[-0.02em]">Документы о персональных данных</p><p className="mt-1 text-sm text-muted-foreground">Оператор указан в политике и отдельном согласии.</p></div>
        <Link href="/page/privacy" className="inline-flex min-h-11 shrink-0 items-center justify-center gap-2 border border-foreground bg-foreground px-5 text-sm font-medium text-background transition-transform hover:-translate-y-0.5 active:scale-[0.96] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-4">Открыть политику <ArrowRight size={16} /></Link>
      </section>
    </article>
  )
}
