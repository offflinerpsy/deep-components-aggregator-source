"use client"

import type { ReactNode } from "react"
import Link from "next/link"
import { usePathname, useRouter } from "next/navigation"
import { Bell, ClipboardText, FileText, GearSix, House, List, SignOut, UsersThree } from "@phosphor-icons/react"
import { Sheet, SheetClose, SheetContent, SheetTitle, SheetTrigger } from "@/components/ui/sheet"
import { managerClient } from "@/lib/manager/client"
import type { AdminIdentity } from "@/lib/manager/contracts"

const navigation = [
  { href: "/manager", label: "Сводка", icon: House, exact: true },
  { href: "/manager/orders", label: "Заявки", icon: ClipboardText },
  { href: "/manager/content", label: "Страницы", icon: FileText },
  { href: "/manager/clients", label: "Клиенты", icon: UsersThree },
  { href: "/manager/settings", label: "Настройки", icon: GearSix },
  { href: "/manager/audit", label: "Журнал", icon: Bell },
]

function NavigationLinks({ pathname, close }: { pathname: string; close?: () => void }) {
  return <nav aria-label="Разделы менеджера" className="space-y-1">{navigation.map((item) => {
    const active = item.exact ? pathname === item.href : pathname === item.href || pathname.startsWith(`${item.href}/`)
    const Icon = item.icon
    return close ? <SheetClose asChild key={item.href}><Link onClick={close} href={item.href} className={`flex min-h-11 items-center gap-3 border px-3 text-sm transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary ${active ? "border-foreground bg-foreground text-background" : "border-transparent text-muted-foreground hover:border-border hover:bg-card hover:text-foreground"}`}><Icon size={18} aria-hidden="true" />{item.label}</Link></SheetClose> : <Link key={item.href} href={item.href} className={`flex min-h-11 items-center gap-3 border px-3 text-sm transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary ${active ? "border-foreground bg-foreground text-background" : "border-transparent text-muted-foreground hover:border-border hover:bg-card hover:text-foreground"}`}><Icon size={18} aria-hidden="true" />{item.label}</Link>
  })}</nav>
}

export function ManagerShell({ admin, children }: { admin: AdminIdentity; children: ReactNode }) {
  const pathname = usePathname()
  const router = useRouter()
  const logout = async () => {
    await managerClient.logout().catch(() => null)
    router.replace("/manager/login")
    router.refresh()
  }

  return (
    <div className="manager-workspace min-h-dvh text-foreground">
      <div className="mx-auto grid min-h-dvh max-w-[1720px] lg:grid-cols-[244px_minmax(0,1fr)]">
        <aside className="hidden border-r border-foreground/12 bg-background/88 p-4 lg:flex lg:flex-col">
          <Link href="/manager" className="border-b border-foreground/14 pb-6 pt-2 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-primary"><span className="font-mono text-[10px] uppercase tracking-[0.18em] text-muted-foreground">Платформа компонентов</span><span className="mt-2 block text-lg font-medium tracking-[-0.035em]">Пульт менеджера</span></Link>
          <div className="mt-6"><NavigationLinks pathname={pathname} /></div>
          <div className="mt-auto border-t border-foreground/14 pt-4"><p className="truncate font-mono text-[10px] uppercase tracking-[0.12em] text-muted-foreground">{admin.role || "Менеджер"}</p><p className="mt-1 truncate text-sm">{admin.name || admin.email}</p><button type="button" onClick={logout} className="mt-4 inline-flex min-h-11 w-full items-center gap-2 border border-border px-3 text-sm text-muted-foreground transition-colors hover:border-foreground hover:text-foreground focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"><SignOut size={17} /> Выйти</button></div>
        </aside>

        <div className="min-w-0">
          <header className="flex min-h-[73px] items-center justify-between border-b border-foreground/12 bg-background/88 px-4 backdrop-blur-sm sm:px-6 lg:px-8">
            <div className="flex min-w-0 items-center gap-3"><Sheet><SheetTrigger asChild><button type="button" className="inline-flex size-11 items-center justify-center border border-border lg:hidden focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary" aria-label="Открыть навигацию"><List size={21} /></button></SheetTrigger><SheetContent side="left" className="w-[min(88vw,340px)] border-r border-foreground/16 bg-background p-4"><SheetTitle className="sr-only">Навигация менеджера</SheetTitle><div className="border-b border-foreground/14 pb-5 pr-8"><p className="font-mono text-[10px] uppercase tracking-[0.16em] text-muted-foreground">Платформа компонентов</p><p className="mt-2 text-lg font-medium">Пульт менеджера</p></div><div className="mt-5"><NavigationLinks pathname={pathname} /></div></SheetContent></Sheet><div className="min-w-0"><p className="font-mono text-[10px] uppercase tracking-[0.14em] text-muted-foreground">Операционная консоль</p><p className="truncate text-sm font-medium">{admin.name || admin.email}</p></div></div>
            <div className="flex items-center gap-2"><span className="hidden items-center gap-2 border border-primary/35 bg-primary/10 px-2.5 py-1.5 font-mono text-[10px] uppercase tracking-[0.12em] sm:inline-flex"><span className="size-1.5 rounded-full bg-primary" /> сессия активна</span><button type="button" onClick={logout} className="inline-flex size-11 items-center justify-center border border-border text-muted-foreground hover:border-foreground hover:text-foreground focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary" aria-label="Выйти"><SignOut size={18} /></button></div>
          </header>
          <main className="min-w-0 px-4 py-7 sm:px-6 lg:px-8 lg:py-9">{children}</main>
        </div>
      </div>
    </div>
  )
}
