"use client"

import { useState } from "react"
import Image from "next/image"

interface ProductImageCellProps {
  images?: string[]
  partNumber: string
}

export function ProductImageCell({ images, partNumber }: ProductImageCellProps) {
  const [currentImageIndex, setCurrentImageIndex] = useState(0)
  const [isHovering, setIsHovering] = useState(false)

  // Если нет изображений, показываем placeholder
  if (!images || images.length === 0) {
    return (
      <div className="w-16 h-16 bg-gray-100 rounded flex items-center justify-center">
        <svg className="w-8 h-8 text-gray-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 16l4.586-4.586a2 2 0 012.828 0L16 16m-2-2l1.586-1.586a2 2 0 012.828 0L20 14m-6-6h.01M6 20h12a2 2 0 002-2V6a2 2 0 00-2-2H6a2 2 0 00-2 2v12a2 2 0 002 2z" />
        </svg>
      </div>
    )
  }

  // Если одно изображение
  if (images.length === 1) {
    return (
      <div className="w-16 h-16 relative">
        <Image
          src={images[0] || "/placeholder.svg"}
          alt={partNumber}
          fill
          className="object-contain rounded"
          sizes="64px"
        />
      </div>
    )
  }

  // Если несколько изображений - при ховере плавно переключаем
  return (
    <div
      className="w-16 h-16 relative cursor-pointer"
      onMouseEnter={() => {
        setIsHovering(true)
        // Запускаем плавное пролистывание
        const interval = setInterval(() => {
          setCurrentImageIndex((prev) => (prev + 1) % images.length)
        }, 800) // Меняем каждые 800ms

          // Сохраняем interval ID для очистки
          ; (window as any).__imageInterval = interval
      }}
      onMouseLeave={() => {
        setIsHovering(false)
        setCurrentImageIndex(0)
        // Очищаем interval
        if ((window as any).__imageInterval) {
          clearInterval((window as any).__imageInterval)
        }
      }}
    >
      <Image
        src={images[currentImageIndex] || "/placeholder.svg"}
        alt={`${partNumber} - фото ${currentImageIndex + 1}`}
        fill
        className="object-contain rounded transition-opacity duration-300"
        sizes="64px"
      />
      {images.length > 1 && (
        <div className="absolute bottom-0 right-0 bg-black/60 text-white text-xs px-1 rounded">
          {currentImageIndex + 1}/{images.length}
        </div>
      )}
    </div>
  )
}
