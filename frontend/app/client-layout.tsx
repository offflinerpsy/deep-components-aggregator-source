"use client"

import type React from "react"
import { Suspense, useEffect } from "react"
import { usePathname } from "next/navigation"
import Footer from "@/components/Footer"
import Navigation from "@/components/Navigation"
import CookieConsent from "@/components/CookieConsent"
import { NavigationProvider, useNavigationOverlay } from "@/components/navigation/NavigationOverlay"
import { InternalSearchBar } from "@/components/InternalSearchBar"

function NavigationCompletion() {
  const pathname = usePathname()
  const { done } = useNavigationOverlay()

  useEffect(() => {
    done()
  }, [done, pathname])

  return null
}

export function ClientLayout({
  children,
}: Readonly<{
  children: React.ReactNode
}>) {
  const pathname = usePathname()
  const isManagerRoute = pathname === "/manager" || pathname.startsWith("/manager/")

  useEffect(() => {
    document.documentElement.classList.remove('dark')
    localStorage.removeItem('theme')
  }, [])

  if (isManagerRoute) return <>{children}</>

  return (
    <NavigationProvider minMs={360} mode="min3s">
      <NavigationCompletion />
      <div className="site-shell relative flex min-h-[100dvh] flex-col">
        <Navigation />
        <InternalSearchBar />
        <Suspense fallback={<div className="mx-auto min-h-[60dvh] w-full max-w-7xl animate-pulse px-4 py-24" aria-label="Загрузка страницы" />}>
          <main className="flex-1">{children}</main>
        </Suspense>
        <Footer />
        <CookieConsent />
      </div>
    </NavigationProvider>
  )
}

export default ClientLayout
