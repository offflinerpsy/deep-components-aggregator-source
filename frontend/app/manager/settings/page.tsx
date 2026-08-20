"use client"

import type { FormEvent } from "react"
import { useCallback, useEffect, useState } from "react"
import { Bell, Check, CurrencyCircleDollar, FloppyDisk, Percent } from "@phosphor-icons/react"
import { managerClient } from "@/lib/manager/client"
import type { ManagerCurrencyRates, ManagerNotificationSettings, ManagerPricingSettings, PricingCurrency } from "@/lib/manager/contracts"
import { ManagerLoading, ManagerPageHeader, managerButtonClass, managerInputClass } from "@/components/manager/ManagerPrimitives"

const MIN_PRICE_ADJUSTMENT = -99
const MAX_PRICE_ADJUSTMENT = 1000
const PREVIEW_BASE_PRICE = 1000

function SettingsUnavailable({ title, message }: { title: string; message: string }) {
  return <section className="manager-panel border border-border p-5"><h2 className="text-base font-medium">{title}</h2><p className="mt-3 text-sm leading-6 text-muted-foreground">{message}</p></section>
}

export default function ManagerSettingsPage() {
  const [pricing, setPricing] = useState<ManagerPricingSettings | null>(null)
  const [notifications, setNotifications] = useState<ManagerNotificationSettings | null>(null)
  const [currencyRates, setCurrencyRates] = useState<ManagerCurrencyRates | null>(null)
  const [pricingError, setPricingError] = useState("")
  const [notificationsError, setNotificationsError] = useState("")
  const [currencyError, setCurrencyError] = useState("")
  const [markup, setMarkup] = useState("")
  const [pricingCurrency, setPricingCurrency] = useState<PricingCurrency>("USD")
  const [notificationEmail, setNotificationEmail] = useState("")
  const [state, setState] = useState<"loading" | "ready">("loading")
  const [saving, setSaving] = useState<"pricing" | "notifications" | null>(null)

  const load = useCallback(async (signal?: AbortSignal) => {
    setState("loading")
    const [pricingResult, notificationsResult, currencyResult] = await Promise.allSettled([managerClient.pricing(signal), managerClient.notifications(signal), managerClient.currencyRates(signal)])
    if (signal?.aborted) return
    if (pricingResult.status === "fulfilled") {
      setPricing(pricingResult.value)
      setMarkup(pricingResult.value.markupPercent === null ? "" : String(pricingResult.value.markupPercent))
      setPricingCurrency(pricingResult.value.pricingCurrency)
      setPricingError("")
    } else setPricingError(pricingResult.reason instanceof Error ? pricingResult.reason.message : "Параметры корректировки цены недоступны.")
    if (notificationsResult.status === "fulfilled") {
      setNotifications(notificationsResult.value)
      setNotificationEmail(notificationsResult.value.adminNotifyEmail || "")
      setNotificationsError("")
    } else setNotificationsError(notificationsResult.reason instanceof Error ? notificationsResult.reason.message : "Настройки уведомлений недоступны.")
    if (currencyResult.status === "fulfilled") {
      setCurrencyRates(currencyResult.value)
      setCurrencyError("")
    } else setCurrencyError(currencyResult.reason instanceof Error ? currencyResult.reason.message : "Курсы ЦБ РФ недоступны.")
    setState("ready")
  }, [])

  useEffect(() => {
    const controller = new AbortController()
    void load(controller.signal)
    return () => controller.abort()
  }, [load])

  const savePricing = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    const value = Number(markup)
    if (markup.trim() === "" || !Number.isFinite(value) || value < MIN_PRICE_ADJUSTMENT || value > MAX_PRICE_ADJUSTMENT) {
      setPricingError(`Укажите значение от ${MIN_PRICE_ADJUSTMENT} до ${MAX_PRICE_ADJUSTMENT}.`)
      return
    }
    setSaving("pricing")
    setPricingError("")
    try {
      const result = await managerClient.updatePricing(value, pricingCurrency)
      setPricing(result)
      setMarkup(result.markupPercent === null ? String(value) : String(result.markupPercent))
      setPricingCurrency(result.pricingCurrency)
    } catch (caught) {
      setPricingError(caught instanceof Error ? caught.message : "Не удалось сохранить корректировку цены.")
    } finally {
      setSaving(null)
    }
  }

  const saveNotifications = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    if (!notifications) return
    setSaving("notifications")
    setNotificationsError("")
    try {
      const result = await managerClient.updateNotifications(notificationEmail.trim() || null)
      setNotifications(result)
      setNotificationEmail(result.adminNotifyEmail || "")
    } catch (caught) {
      setNotificationsError(caught instanceof Error ? caught.message : "Не удалось сохранить настройки уведомлений.")
    } finally {
      setSaving(null)
    }
  }

  const adjustmentValue = Number(markup)
  const hasValidPreview = markup.trim() !== "" && Number.isFinite(adjustmentValue) && adjustmentValue >= MIN_PRICE_ADJUSTMENT && adjustmentValue <= MAX_PRICE_ADJUSTMENT
  const previewPrice = hasValidPreview ? Math.round(PREVIEW_BASE_PRICE * (1 + adjustmentValue / 100) * 100) / 100 : null
  const adjustmentKind = adjustmentValue < 0 ? "Снижение" : adjustmentValue > 0 ? "Повышение" : "Без изменения"

  return (
    <div className="mx-auto w-full max-w-5xl space-y-7">
      <ManagerPageHeader eyebrow="Системные параметры" title="Настройки" description="Коммерческие параметры платформы и адрес для служебных уведомлений." />
      {state === "loading" ? <ManagerLoading label="Загружаем настройки" /> : (
        <div className="grid gap-5 lg:grid-cols-2">
          {pricing ? (
            <section className="manager-panel border border-border">
              <div className="border-b border-border px-5 py-4">
                <div className="flex items-center gap-2"><Percent size={19} className="text-primary" /><h2 className="text-base font-medium">Корректировка цены</h2></div>
                <p className="mt-2 text-xs leading-5 text-muted-foreground">Положительное значение повышает цену DigiKey, отрицательное снижает. Изменение применяется сервером ровно один раз.</p>
              </div>
              <form onSubmit={savePricing} className="p-5">
                <label className="block space-y-2" htmlFor="price-adjustment">
                  <span className="text-sm font-medium">Изменение цены, %</span>
                  <span className="relative block">
                    <input id="price-adjustment" aria-describedby="price-adjustment-help price-adjustment-preview" className={`${managerInputClass} pr-10`} inputMode="decimal" type="number" min={MIN_PRICE_ADJUSTMENT} max={MAX_PRICE_ADJUSTMENT} step="0.01" value={markup} onChange={(event) => { setMarkup(event.target.value); setPricingError("") }} />
                    <span className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-sm text-muted-foreground">%</span>
                  </span>
                </label>
                <label className="mt-4 block space-y-2" htmlFor="pricing-currency">
                  <span className="text-sm font-medium">Валюта расчёта</span>
                  <select id="pricing-currency" className={managerInputClass} value={pricingCurrency} onChange={(event) => setPricingCurrency(event.target.value as PricingCurrency)}>
                    <option value="USD">Доллар США (USD)</option>
                    <option value="EUR">Евро (EUR)</option>
                  </select>
                </label>
                <p className="mt-2 text-xs leading-5 text-muted-foreground">Поставщик передаёт исходную валюту цены. Сервер пересчитывает её по актуальному курсу ЦБ РФ через выбранную валюту, не подменяя сумму поставщика.</p>
                <p id="price-adjustment-help" className="mt-2 text-xs leading-5 text-muted-foreground">Например: <strong>20</strong> добавит 20%, а <strong>-20</strong> уменьшит цену на 20%. Допустимый диапазон: от -99% до 1000%.</p>
                <div id="price-adjustment-preview" className="mt-4 border-l-2 border-primary bg-secondary/55 px-3 py-3 text-xs leading-5 text-muted-foreground">
                  {previewPrice === null ? "Введите процент, чтобы увидеть пример расчета." : <><strong className="text-foreground">{adjustmentKind}:</strong> цена DigiKey 1 000 ₽ → цена на сайте {previewPrice.toLocaleString("ru-RU", { maximumFractionDigits: 2 })} ₽.</>}
                </div>
                {pricingError && <p className="mt-3 text-sm leading-6 text-destructive" role="alert">{pricingError}</p>}
                {pricing.updatedAt && <p className="mt-3 text-xs text-muted-foreground">Последнее обновление: {pricing.updatedAt}</p>}
                <button type="submit" disabled={saving !== null} className={`${managerButtonClass} mt-5 w-full`}>{saving === "pricing" ? "Сохраняем…" : <><FloppyDisk size={17} /> Сохранить корректировку</>}</button>
              </form>
            </section>
          ) : <SettingsUnavailable title="Корректировка цены" message={pricingError || "Параметры корректировки цены недоступны."} />}

          {notifications ? (
            <section className="manager-panel border border-border">
              <div className="border-b border-border px-5 py-4">
                <div className="flex items-center gap-2"><Bell size={19} className="text-primary" /><h2 className="text-base font-medium">Уведомления</h2></div>
                <p className="mt-2 text-xs leading-5 text-muted-foreground">Этот раздел управляет только email для уведомлений администратора.</p>
              </div>
              <form onSubmit={saveNotifications} className="p-5">
                <label className="block space-y-2"><span className="text-sm font-medium">Email получателя</span><input className={managerInputClass} type="email" value={notificationEmail} onChange={(event) => setNotificationEmail(event.target.value)} placeholder="manager@company.ru" /></label>
                <p className="mt-3 text-xs leading-5 text-muted-foreground">Пустое значение отключает email-получателя. Каналы, события и токены в этой панели не управляются.</p>
                {notificationsError && <p className="mt-3 text-sm leading-6 text-destructive" role="alert">{notificationsError}</p>}
                <button type="submit" disabled={saving !== null} className={`${managerButtonClass} mt-5 w-full`}>{saving === "notifications" ? "Сохраняем…" : <><Check size={17} /> Сохранить email</>}</button>
              </form>
            </section>
          ) : <SettingsUnavailable title="Уведомления" message={notificationsError || "Настройки уведомлений недоступны."} />}

          {currencyRates ? <CurrencyRateStatus rates={currencyRates} /> : <SettingsUnavailable title="Курс ЦБ РФ" message={currencyError || "Курсы ЦБ РФ недоступны."} />}
        </div>
      )}
    </div>
  )
}

function CurrencyRateStatus({ rates }: { rates: ManagerCurrencyRates }) {
  const isFresh = rates.ageHours !== null && rates.ageHours < 30
  const formatRate = (rate: number | null) => rate === null ? "—" : `${rate.toLocaleString("ru-RU", { minimumFractionDigits: 4, maximumFractionDigits: 4 })} ₽`
  const updated = rates.ageHours === null ? "время обновления неизвестно" : rates.ageHours === 0 ? "обновлено менее часа назад" : `обновлено ${rates.ageHours} ч назад`

  return (
    <section className="manager-panel border border-border lg:col-span-2">
      <div className="flex flex-wrap items-start justify-between gap-3 border-b border-border px-5 py-4">
        <div>
          <div className="flex items-center gap-2"><CurrencyCircleDollar size={19} className="text-primary" /><h2 className="text-base font-medium">Контроль курса ЦБ РФ</h2></div>
          <p className="mt-2 text-xs leading-5 text-muted-foreground">Официальный курс используется для пересчёта цен каталога при каждой выдаче.</p>
        </div>
        <span className={`rounded-full px-2.5 py-1 text-xs font-medium ${isFresh ? "bg-primary/15 text-primary" : "bg-destructive/10 text-destructive"}`}>{isFresh ? "Курс актуален" : "Требует обновления"}</span>
      </div>
      <div className="grid gap-4 p-5 sm:grid-cols-2">
        <RateValue label="USD" value={formatRate(rates.rates.USD)} />
        <RateValue label="EUR" value={formatRate(rates.rates.EUR)} />
      </div>
      <div className="border-t border-border px-5 py-3 text-xs leading-5 text-muted-foreground">{rates.source} · дата официального курса: {rates.effectiveDate || rates.date || "не указана"} · {updated}</div>
    </section>
  )
}

function RateValue({ label, value }: { label: string; value: string }) {
  return <div className="border-l-2 border-primary bg-secondary/55 px-3 py-3"><p className="text-xs font-medium text-muted-foreground">{label}</p><p className="mt-1 text-xl font-semibold tracking-tight">{value}</p></div>
}
