import type { ReactNode } from "react"
import Link from "next/link"
import { ArrowLeft, LockKey, UserCircle } from "@phosphor-icons/react"

interface AuthPageFrameProps {
  eyebrow: string
  title: string
  description: string
  children: ReactNode
}

export default function AuthPageFrame({ eyebrow, title, description, children }: AuthPageFrameProps) {
  return (
    <section className="mx-auto grid min-h-[calc(100dvh-72px)] w-full max-w-7xl lg:grid-cols-[0.8fr_1.2fr]">
      <div className="technical-grid hidden border-r border-border bg-foreground p-10 text-background lg:flex lg:flex-col lg:justify-between">
        <p className="font-mono text-[11px] uppercase tracking-[0.18em] text-background/45">Безопасный доступ</p>
        <div>
          <UserCircle size={42} weight="thin" className="text-primary" aria-hidden="true" />
          <h1 className="mt-6 max-w-md text-4xl font-medium tracking-[-0.04em]">Заявки, статусы и история — в одном кабинете.</h1>
          <p className="mt-5 max-w-md text-sm leading-6 text-background/58">Доступ к заявкам защищён паролем и подтверждением email.</p>
        </div>
        <LockKey size={24} weight="thin" className="text-background/45" aria-hidden="true" />
      </div>

      <div className="flex items-center px-4 py-16 sm:px-6 lg:px-16">
        <div className="mx-auto w-full max-w-md">
          <Link href="/" className="inline-flex min-h-11 items-center gap-2 text-sm text-muted-foreground transition-colors hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background">
            <ArrowLeft size={16} aria-hidden="true" /> На главную
          </Link>
          <p className="eyebrow mt-12">{eyebrow}</p>
          <h2 className="mt-5 text-3xl font-medium tracking-[-0.035em]">{title}</h2>
          <p className="mt-3 text-sm leading-6 text-muted-foreground">{description}</p>
          {children}
        </div>
      </div>
    </section>
  )
}
