"use client"

import { useEffect, useRef, ReactNode } from "react"
import Script from "next/script"
import { cn } from "@/lib/utils"

// Extend Window interface for liquidGL
declare global {
  interface Window {
    liquidGL?: (options: LiquidGLOptions) => LiquidGLInstance | LiquidGLInstance[]
    html2canvas?: unknown
  }
}

interface LiquidGLOptions {
  target: string
  snapshot?: string
  resolution?: number
  refraction?: number
  bevelDepth?: number
  bevelWidth?: number
  frost?: number
  shadow?: boolean
  specular?: boolean
  reveal?: "none" | "fade"
  tilt?: boolean
  tiltFactor?: number
  magnify?: number
  on?: {
    init?: (instance: LiquidGLInstance) => void
  }
}

interface LiquidGLInstance {
  options: LiquidGLOptions
  el: HTMLElement
  rectPx: DOMRect
  setShadow?: (value: boolean) => void
  setTilt?: (value: boolean) => void
}

interface LiquidGlassProps {
  children: ReactNode
  className?: string
  /** Refraction strength 0-1 (default: 0.02) */
  refraction?: number
  /** Edge bevel intensity 0-1 (default: 0.08) */
  bevelDepth?: number
  /** Bevel width proportion 0-1 (default: 0.15) */
  bevelWidth?: number
  /** Blur radius in px (default: 2) */
  frost?: number
  /** Drop shadow (default: true) */
  shadow?: boolean
  /** Animated highlights (default: true) */
  specular?: boolean
  /** Reveal animation (default: "fade") */
  reveal?: "none" | "fade"
  /** Enable 3D tilt on hover */
  tilt?: boolean
  /** Tilt depth in degrees (default: 5) */
  tiltFactor?: number
  /** Unique ID for this glass element */
  glassId?: string
}

let glassCounter = 0

export function LiquidGlass({
  children,
  className,
  refraction = 0.02,
  bevelDepth = 0.08,
  bevelWidth = 0.15,
  frost = 2,
  shadow = true,
  specular = true,
  reveal = "fade",
  tilt = false,
  tiltFactor = 5,
  glassId,
}: LiquidGlassProps) {
  const instanceRef = useRef<LiquidGLInstance | null>(null)
  const elementRef = useRef<HTMLDivElement>(null)
  const uniqueId = useRef(glassId || `liquid-glass-${++glassCounter}`)

  useEffect(() => {
    // Wait for scripts to load
    const initGlass = () => {
      if (!window.liquidGL || !window.html2canvas || !elementRef.current) {
        return
      }

      // Clean up previous instance
      if (instanceRef.current) {
        return
      }

      try {
        const result = window.liquidGL({
          target: `#${uniqueId.current}`,
          snapshot: "body",
          resolution: 2.0,
          refraction,
          bevelDepth,
          bevelWidth,
          frost,
          shadow,
          specular,
          reveal,
          tilt,
          tiltFactor,
          magnify: 1,
          on: {
            init(instance) {
              instanceRef.current = instance
            },
          },
        })

        if (Array.isArray(result)) {
          instanceRef.current = result[0]
        } else {
          instanceRef.current = result
        }
      } catch (error) {
        console.warn("LiquidGL initialization failed:", error)
      }
    }

    // Check if scripts are already loaded
    if (window.liquidGL && window.html2canvas) {
      initGlass()
    } else {
      // Wait for scripts
      const checkInterval = setInterval(() => {
        if (window.liquidGL && window.html2canvas) {
          clearInterval(checkInterval)
          initGlass()
        }
      }, 100)

      // Cleanup
      return () => clearInterval(checkInterval)
    }
  }, [refraction, bevelDepth, bevelWidth, frost, shadow, specular, reveal, tilt, tiltFactor])

  return (
    <>
      {/* Load html2canvas */}
      <Script
        src="https://cdnjs.cloudflare.com/ajax/libs/html2canvas/1.4.1/html2canvas.min.js"
        strategy="afterInteractive"
      />
      {/* Load liquidGL */}
      <Script
        src="/scripts/liquidGL.js"
        strategy="afterInteractive"
      />
      
      <div
        ref={elementRef}
        id={uniqueId.current}
        className={cn(
          "relative rounded-2xl overflow-hidden",
          className
        )}
      >
        {children}
      </div>
    </>
  )
}

// Export a simpler CSS-only fallback for SSR and mobile
export function GlassCard({
  children,
  className,
  intensity = "medium",
}: {
  children: ReactNode
  className?: string
  intensity?: "subtle" | "medium" | "strong"
}) {
  const intensityStyles = {
    subtle: "bg-white/15 backdrop-blur-md border-white/20",
    medium: "bg-white/20 backdrop-blur-xl border-white/30",
    strong: "bg-white/25 backdrop-blur-2xl border-white/40",
  }

  return (
    <div
      className={cn(
        "relative rounded-2xl border transition-all duration-300",
        "shadow-[0_8px_32px_rgba(0,0,0,0.12)]",
        "before:absolute before:inset-0 before:rounded-2xl",
        "before:shadow-[inset_0_1px_0_rgba(255,255,255,0.5)]",
        "hover:shadow-[0_12px_40px_rgba(0,0,0,0.18)]",
        "hover:-translate-y-1",
        intensityStyles[intensity],
        // Dark mode
        "dark:bg-white/10 dark:border-white/15",
        "dark:before:shadow-[inset_0_1px_0_rgba(255,255,255,0.1)]",
        "dark:shadow-[0_8px_32px_rgba(0,0,0,0.4)]",
        "dark:hover:shadow-[0_16px_48px_rgba(0,0,0,0.5)]",
        className
      )}
    >
      {children}
    </div>
  )
}
