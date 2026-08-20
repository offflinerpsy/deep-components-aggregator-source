"use client"

import type { FormEvent } from "react"
import { useCallback, useEffect, useMemo, useState } from "react"
import { Plus, Trash, X } from "@phosphor-icons/react"
import { managerClient, type PageInput } from "@/lib/manager/client"
import type { ManagerPage } from "@/lib/manager/contracts"
import {
  formatDate,
  ManagerEmpty,
  ManagerError,
  ManagerLoading,
  ManagerPageHeader,
  managerButtonClass,
  managerInputClass,
} from "@/components/manager/ManagerPrimitives"

const blankPage: PageInput = {
  title: "",
  slug: "",
  content: "",
  isPublished: false,
  position: "footer",
  sortOrder: 100,
}

function toInput(page: ManagerPage): PageInput {
  return {
    title: page.title,
    slug: page.slug,
    content: page.content,
    isPublished: page.published,
    position: page.position === "header" || page.position === "both" ? page.position : "footer",
    sortOrder: page.sortOrder,
  }
}

export default function ManagerContentPage() {
  const [pages, setPages] = useState<ManagerPage[]>([])
  const [selectedId, setSelectedId] = useState<string | "new" | null>(null)
  const [form, setForm] = useState<PageInput>(blankPage)
  const [state, setState] = useState<"loading" | "ready" | "error">("loading")
  const [error, setError] = useState("")
  const [saving, setSaving] = useState(false)
  const selected = useMemo(
    () => selectedId && selectedId !== "new" ? pages.find((page) => page.id === selectedId) ?? null : null,
    [pages, selectedId],
  )

  const load = useCallback(async (signal?: AbortSignal) => {
    setState("loading")
    setError("")
    try {
      setPages(await managerClient.pages(signal))
      setState("ready")
    } catch (caught) {
      if (!signal?.aborted) {
        setError(caught instanceof Error ? caught.message : "Не удалось загрузить страницы.")
        setState("error")
      }
    }
  }, [])

  useEffect(() => {
    const controller = new AbortController()
    void load(controller.signal)
    return () => controller.abort()
  }, [load])

  const choose = async (page: ManagerPage) => {
    setError("")
    setSelectedId(page.id)
    try {
      setForm(toInput(await managerClient.page(page.id)))
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Не удалось загрузить содержание страницы.")
    }
  }

  const create = () => {
    setError("")
    setSelectedId("new")
    setForm({ ...blankPage, sortOrder: (Math.max(...pages.map((page) => page.sortOrder), 0) || 0) + 10 })
  }

  const close = () => {
    setSelectedId(null)
    setError("")
  }

  const save = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    if (saving) return

    const input = { ...form, title: form.title.trim(), slug: form.slug.trim().replace(/^\/+|\/+$/g, "") }
    if (!input.title || !input.slug) {
      setError("Укажите название и адрес страницы.")
      return
    }

    setSaving(true)
    setError("")
    try {
      const result = selectedId === "new"
        ? await managerClient.createPage(input)
        : await managerClient.updatePage(selectedId || "", input)
      const resolvedId = selectedId === "new" ? result.id : selectedId
      if (!resolvedId) throw new Error("Сервер не вернул идентификатор страницы.")
      await load()
      setSelectedId(resolvedId)
      setForm(toInput(result))
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Не удалось сохранить страницу.")
    } finally {
      setSaving(false)
    }
  }

  const remove = async () => {
    if (!selected || saving) return
    if (!window.confirm(`Удалить страницу «${selected.title}»? Действие нельзя отменить из этой панели.`)) return

    setSaving(true)
    setError("")
    try {
      await managerClient.deletePage(selected.id)
      close()
      await load()
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Не удалось удалить страницу.")
    } finally {
      setSaving(false)
    }
  }

  return (
    <div className="mx-auto w-full max-w-7xl space-y-7">
      <ManagerPageHeader
        eyebrow="Содержание сайта"
        title="Страницы"
        description="Управляемые CMS-страницы. Редактор принимает HTML; предварительный просмотр изолирован в песочнице и не является WYSIWYG."
        actions={<button type="button" onClick={create} className={managerButtonClass}><Plus size={17} /> Новая страница</button>}
      />

      {state === "loading" && <ManagerLoading label="Загружаем страницы" />}
      {state === "error" && <ManagerError message={error} onRetry={() => { void load() }} />}
      {state === "ready" && (
        <div className="grid gap-5 xl:grid-cols-[360px_minmax(0,1fr)]">
          <section className="manager-panel border border-border">
            <div className="border-b border-border px-4 py-4">
              <p className="font-mono text-[10px] uppercase tracking-[0.13em] text-muted-foreground">Опубликованные и черновики</p>
            </div>
            {pages.length === 0 ? <ManagerEmpty title="Страницы не найдены" description="Создайте первую страницу или проверьте соединение с CMS API." /> : (
              <ul className="divide-y divide-border">
                {pages.map((page) => (
                  <li key={page.id}>
                    <button
                      type="button"
                      onClick={() => { void choose(page) }}
                      className={`w-full px-4 py-4 text-left transition-colors focus-visible:outline-2 focus-visible:outline-inset focus-visible:outline-primary ${selectedId === page.id ? "bg-secondary/80" : "hover:bg-secondary/45"}`}
                    >
                      <div className="flex items-start justify-between gap-3">
                        <span className="min-w-0">
                          <span className="block truncate text-sm font-medium">{page.title}</span>
                          <span className="mt-1 block truncate font-mono text-[10px] uppercase tracking-[0.1em] text-muted-foreground">/{page.slug}</span>
                        </span>
                        <span className={`shrink-0 border px-1.5 py-1 font-mono text-[9px] uppercase tracking-[0.1em] ${page.published ? "border-primary/45 bg-primary/12" : "border-border text-muted-foreground"}`}>
                          {page.published ? "Опубликована" : "Черновик"}
                        </span>
                      </div>
                      <span className="mt-3 block text-xs text-muted-foreground">Изменена: {formatDate(page.updatedAt)}</span>
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </section>

          {selectedId ? (
            <section className="manager-panel border border-border">
              <div className="flex items-center justify-between border-b border-border px-5 py-4">
                <div>
                  <h2 className="text-base font-medium">{selectedId === "new" ? "Новая страница" : "Редактирование страницы"}</h2>
                  <p className="mt-1 text-xs text-muted-foreground">HTML-редактор с изолированным предварительным просмотром</p>
                </div>
                <button type="button" onClick={close} className="inline-flex size-11 items-center justify-center border border-border hover:border-foreground focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary" aria-label="Закрыть редактор">
                  <X size={18} />
                </button>
              </div>

              <form onSubmit={save} className="grid gap-5 p-5 lg:grid-cols-[minmax(0,1fr)_minmax(280px,0.8fr)]">
                <div className="space-y-5">
                  <div className="grid gap-4 sm:grid-cols-2">
                    <label className="block space-y-2"><span className="text-sm font-medium">Название</span><input className={managerInputClass} value={form.title} onChange={(event) => setForm((value) => ({ ...value, title: event.target.value }))} required /></label>
                    <label className="block space-y-2"><span className="text-sm font-medium">Адрес</span><span className="relative block"><span className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-sm text-muted-foreground">/page/</span><input className={`${managerInputClass} pl-16`} value={form.slug} onChange={(event) => setForm((value) => ({ ...value, slug: event.target.value }))} required /></span></label>
                  </div>
                  <label className="block space-y-2"><span className="text-sm font-medium">HTML-содержание</span><textarea className="min-h-[360px] w-full border border-border bg-card p-3 font-mono text-xs leading-6 outline-none focus:border-foreground focus-visible:ring-2 focus-visible:ring-primary/60" spellCheck={false} required value={form.content} onChange={(event) => setForm((value) => ({ ...value, content: event.target.value }))} placeholder="&lt;h2&gt;Заголовок&lt;/h2&gt;" /></label>
                  <div className="grid gap-4 sm:grid-cols-2">
                    <label className="block space-y-2"><span className="text-sm font-medium">Размещение</span><select className={managerInputClass} value={form.position} onChange={(event) => setForm((value) => ({ ...value, position: event.target.value as PageInput["position"] }))}><option value="footer">Подвал</option><option value="header">Шапка</option><option value="both">Шапка и подвал</option></select></label>
                    <label className="block space-y-2"><span className="text-sm font-medium">Порядок</span><input className={managerInputClass} type="number" min="0" value={form.sortOrder} onChange={(event) => setForm((value) => ({ ...value, sortOrder: Number(event.target.value) || 0 }))} /></label>
                  </div>
                  <label className="flex min-h-11 items-center gap-3 border border-border px-3 text-sm"><input type="checkbox" className="size-4 accent-[var(--primary)]" checked={form.isPublished} onChange={(event) => setForm((value) => ({ ...value, isPublished: event.target.checked }))} /> Опубликовать после сохранения</label>
                  {error && <p className="border-l-2 border-destructive bg-destructive/5 px-3 py-3 text-sm leading-6 text-destructive" role="alert">{error}</p>}
                  <div className="flex flex-wrap gap-3"><button type="submit" disabled={saving} className={managerButtonClass}>{saving ? "Сохраняем…" : "Сохранить страницу"}</button>{selected && <button type="button" disabled={saving} onClick={() => { void remove() }} className="inline-flex h-11 items-center gap-2 border border-destructive/45 px-4 text-sm text-destructive hover:bg-destructive/7 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-destructive disabled:opacity-55"><Trash size={17} /> Удалить</button>}</div>
                </div>
                <div className="min-w-0">
                  <p className="font-mono text-[10px] uppercase tracking-[0.13em] text-muted-foreground">Предварительный просмотр HTML</p>
                  <iframe title="Предварительный просмотр страницы" sandbox="" srcDoc={form.content || "<p style='font-family:system-ui;color:#737373;padding:24px'>Введите HTML, чтобы увидеть изолированный предпросмотр.</p>"} className="mt-3 min-h-[500px] w-full border border-border bg-white" />
                </div>
              </form>
            </section>
          ) : <ManagerEmpty title="Выберите страницу" description="Откройте существующую страницу слева или создайте новую." />}
        </div>
      )}
    </div>
  )
}
