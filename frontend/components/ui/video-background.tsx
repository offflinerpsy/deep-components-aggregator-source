"use client"

import { cn } from "@/lib/utils"

interface VideoBackgroundProps {
  src?: string
  className?: string
  blur?: number
  opacity?: number
}

export function VideoBackground({
  src = "/video/bg.mp4",
  className,
  blur = 0,
  opacity = 0.6,
}: VideoBackgroundProps) {
  return (
    <div className={cn("fixed inset-0 -z-10 overflow-hidden", className)}>
      <video
        autoPlay
        loop
        muted
        playsInline
        className="absolute min-h-full min-w-full object-cover"
        style={{
          filter: blur > 0 ? `blur(${blur}px)` : undefined,
          opacity,
          transform: blur > 0 ? "scale(1.1)" : undefined,
        }}
      >
        <source src={src} type="video/mp4" />
      </video>

      {/* Subtle color tint overlay for better glass contrast */}
      <div 
        className="absolute inset-0 pointer-events-none"
        style={{
          background: `linear-gradient(
            180deg,
            rgba(255, 255, 255, 0.03) 0%,
            transparent 30%,
            transparent 70%,
            rgba(0, 0, 0, 0.05) 100%
          )`,
        }}
      />

      {/* Very subtle vignette - no gray overlay */}
      <div 
        className="absolute inset-0 pointer-events-none dark:opacity-50"
        style={{
          background: 'radial-gradient(ellipse at center, transparent 60%, rgba(0, 0, 0, 0.08) 100%)',
        }}
      />
    </div>
  )
}
