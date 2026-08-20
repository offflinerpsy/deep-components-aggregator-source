"use client"

import type React from 'react'

export default function ResultsShell({ children }: { children: React.ReactNode }) {
  return (
    <div className="min-h-screen relative">
      <div className="relative px-4 pb-24 pt-8 sm:px-6 lg:px-8">
        <div className="mx-auto w-full max-w-[90rem]">
          {children}
        </div>
      </div>
    </div>
  )
}
