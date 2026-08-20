"use client"

import { useEffect, useRef, useState } from "react"
import Link from "next/link"

const NOTICE_VERSION = "2026-08-10"
const STORAGE_KEY = "deep-agg:cookie-notice"

type NoticeAcknowledgement = {
  version?: string
  acknowledgedAt?: string
}

export default function CookieConsent() {
  const [isReady, setIsReady] = useState(false)
  const [isVisible, setIsVisible] = useState(false)
  const [noticeHeight, setNoticeHeight] = useState(0)
  const noticeRef = useRef<HTMLElement>(null)

  useEffect(() => {
    try {
      const saved = window.localStorage.getItem(STORAGE_KEY)
      const acknowledgement = saved ? (JSON.parse(saved) as NoticeAcknowledgement) : null
      setIsVisible(acknowledgement?.version !== NOTICE_VERSION)
    } catch {
      // If storage is unavailable, keep the notice visible for this visit.
      setIsVisible(true)
    } finally {
      setIsReady(true)
    }
  }, [])

  useEffect(() => {
    if (!isReady || !isVisible || !noticeRef.current) return

    const notice = noticeRef.current
    const updateHeight = () => setNoticeHeight(Math.ceil(notice.getBoundingClientRect().height))
    updateHeight()

    const observer = new ResizeObserver(updateHeight)
    observer.observe(notice)
    return () => observer.disconnect()
  }, [isReady, isVisible])

  const acknowledge = () => {
    try {
      window.localStorage.setItem(
        STORAGE_KEY,
        JSON.stringify({ version: NOTICE_VERSION, acknowledgedAt: new Date().toISOString() }),
      )
    } catch {
      // Acknowledgement remains available for the current visit even when storage is blocked.
    }
    setIsVisible(false)
  }

  if (!isReady || !isVisible) return null

  return (
    <>
      <div aria-hidden="true" className="lg:hidden" style={{ height: noticeHeight }} />
      <section
        ref={noticeRef}
        className="fixed inset-x-0 bottom-0 z-[70] border-t border-border bg-background/98 px-4 py-4 shadow-[0_-16px_42px_-30px_color-mix(in_oklab,var(--foreground)_55%,transparent)] sm:px-6"
        aria-labelledby="cookie-notice-title"
        data-cookie-notice-version={NOTICE_VERSION}
      >
        <div className="mx-auto flex w-full max-w-7xl flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
          <div className="max-w-3xl">
            <p className="eyebrow">Приватность</p>
            <h2 id="cookie-notice-title" className="mt-2 text-base font-semibold text-foreground">
              Используем только необходимые данные браузера
            </h2>
            <p className="mt-1 text-sm leading-6 text-muted-foreground">
              Сеансовое и локальное хранилище нужны для входа, заявок и сохранения отметки об этом уведомлении.
              Аналитические и рекламные cookie сейчас не используются. Подробнее: {" "}
              <Link href="/page/privacy" className="font-medium text-foreground underline decoration-primary underline-offset-4">
                политика обработки персональных данных
              </Link>{" "}
              и {" "}
              <Link href="/page/consent" className="font-medium text-foreground underline decoration-primary underline-offset-4">
                согласие на обработку данных
              </Link>.
            </p>
          </div>
          <button
            type="button"
            onClick={acknowledge}
            className="inline-flex min-h-11 shrink-0 items-center justify-center border border-foreground bg-foreground px-5 text-sm font-medium text-background transition-colors hover:bg-foreground/90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background active:scale-[0.96] motion-reduce:transition-none"
          >
            Подтвердить ознакомление
          </button>
        </div>
      </section>
    </>
  )
}
