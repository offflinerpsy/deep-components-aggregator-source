"use client"

import * as React from "react"
import { X, ChevronLeft, ChevronRight } from "lucide-react"
import {
  Carousel,
  CarouselContent,
  CarouselItem,
  CarouselPrevious,
  CarouselNext,
  type CarouselApi,
} from "@/components/ui/carousel"
import { cn } from "@/lib/utils"

interface ImageGalleryProps {
  images: string[]
  alt: string
  selectedIndex?: number
  onIndexChange?: (index: number) => void
}

// Компактная превью для мобилки (показывается рядом с заголовком)
export function MobileImagePreview({
  images,
  alt,
  onClick,
  className,
}: {
  images: string[]
  alt: string
  onClick: () => void
  className?: string
}) {
  const hasMultiple = images.length > 1

  if (!images.length) {
    return (
      <div
        className={cn(
          "relative h-16 w-16 shrink-0 overflow-hidden rounded-lg border border-border bg-muted flex items-center justify-center",
          className
        )}
      >
        <span className="text-[10px] text-muted-foreground">Нет фото</span>
      </div>
    )
  }

  return (
    <button
      onClick={onClick}
      className={cn(
        "relative h-16 w-16 shrink-0 overflow-hidden rounded-lg border border-border bg-white dark:bg-background transition-all hover:border-primary/60 hover:shadow-md active:scale-95",
        className
      )}
    >
      <img
        src={`/api/image?url=${encodeURIComponent(images[0])}`}
        alt={alt}
        className="h-full w-full object-contain p-1"
        onError={(e) => {
          e.currentTarget.src = "/placeholder.svg?height=64&width=64"
        }}
      />
      {hasMultiple && (
        <div className="absolute bottom-0.5 right-0.5 rounded bg-black/70 px-1 py-0.5 text-[9px] font-medium text-white">
          1/{images.length}
        </div>
      )}
    </button>
  )
}

// Fullscreen галерея с carousel
export function ImageGalleryModal({
  images,
  alt,
  initialIndex = 0,
  isOpen,
  onClose,
}: {
  images: string[]
  alt: string
  initialIndex?: number
  isOpen: boolean
  onClose: () => void
}) {
  const [api, setApi] = React.useState<CarouselApi>()
  const [current, setCurrent] = React.useState(initialIndex)

  React.useEffect(() => {
    if (!api) return

    api.on("select", () => {
      setCurrent(api.selectedScrollSnap())
    })
  }, [api])

  React.useEffect(() => {
    if (api && isOpen) {
      api.scrollTo(initialIndex, true)
    }
  }, [api, initialIndex, isOpen])

  // Закрытие по Escape
  React.useEffect(() => {
    const handleEsc = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose()
    }
    if (isOpen) {
      document.addEventListener("keydown", handleEsc)
      document.body.style.overflow = "hidden"
    }
    return () => {
      document.removeEventListener("keydown", handleEsc)
      document.body.style.overflow = ""
    }
  }, [isOpen, onClose])

  if (!isOpen) return null

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/90 backdrop-blur-sm"
      onClick={onClose}
    >
      {/* Close button */}
      <button
        onClick={onClose}
        className="absolute right-4 top-4 z-50 rounded-full bg-white/10 p-2 text-white transition-colors hover:bg-white/20"
      >
        <X className="h-6 w-6" />
      </button>

      {/* Counter */}
      <div className="absolute left-4 top-4 z-50 rounded-full bg-white/10 px-3 py-1.5 text-sm font-medium text-white">
        {current + 1} / {images.length}
      </div>

      {/* Carousel */}
      <div
        className="relative w-full max-w-4xl px-4"
        onClick={(e) => e.stopPropagation()}
      >
        <Carousel
          setApi={setApi}
          opts={{ loop: true, startIndex: initialIndex }}
          className="w-full"
        >
          <CarouselContent>
            {images.map((image, index) => (
              <CarouselItem key={`${image}-${index}`}>
                <div className="flex aspect-square items-center justify-center p-2 md:aspect-[4/3]">
                  <img
                    src={`/api/image?url=${encodeURIComponent(image)}`}
                    alt={`${alt} ${index + 1}`}
                    className="max-h-full max-w-full object-contain"
                    onError={(e) => {
                      e.currentTarget.src = "/placeholder.svg?height=600&width=600"
                    }}
                  />
                </div>
              </CarouselItem>
            ))}
          </CarouselContent>

          {/* Navigation buttons */}
          {images.length > 1 && (
            <>
              <button
                onClick={() => api?.scrollPrev()}
                className="absolute left-2 top-1/2 z-10 -translate-y-1/2 rounded-full bg-white/10 p-3 text-white transition-colors hover:bg-white/20 md:left-4"
              >
                <ChevronLeft className="h-6 w-6" />
              </button>
              <button
                onClick={() => api?.scrollNext()}
                className="absolute right-2 top-1/2 z-10 -translate-y-1/2 rounded-full bg-white/10 p-3 text-white transition-colors hover:bg-white/20 md:right-4"
              >
                <ChevronRight className="h-6 w-6" />
              </button>
            </>
          )}
        </Carousel>

        {/* Dots indicator */}
        {images.length > 1 && (
          <div className="mt-4 flex justify-center gap-2">
            {images.map((_, index) => (
              <button
                key={index}
                onClick={() => api?.scrollTo(index)}
                className={cn(
                  "h-2 w-2 rounded-full transition-all",
                  current === index
                    ? "w-6 bg-white"
                    : "bg-white/40 hover:bg-white/60"
                )}
              />
            ))}
          </div>
        )}
      </div>
    </div>
  )
}

// Хук для управления галереей
export function useImageGallery(images: string[]) {
  const [isOpen, setIsOpen] = React.useState(false)
  const [initialIndex, setInitialIndex] = React.useState(0)

  const open = React.useCallback((index: number = 0) => {
    setInitialIndex(index)
    setIsOpen(true)
  }, [])

  const close = React.useCallback(() => {
    setIsOpen(false)
  }, [])

  return { isOpen, initialIndex, open, close }
}
