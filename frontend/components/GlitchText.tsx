"use client"

import { useState, useEffect, useRef } from "react"

const words = [
  "Инженеров",
  "Разработчиков",
  "Конструкторов",
  "Схемотехников",
  "Электронщиков",
  "Робототехников",
  "Стартаперов",
  "Производителей",
  "Проектировщиков",
  "Профессионалов",
]

const scrambleChars = "АБВГДЕЖЗИКЛМНОПРСТУФХЦШЩЭЮЯабвгдежзиклмнопрстуфхцшщэюя"

// Find the longest word to set fixed width
const longestWord = words.reduce((a, b) => a.length > b.length ? a : b)

export function GlitchText() {
  const [displayText, setDisplayText] = useState(words[0])
  const indexRef = useRef(0)
  const frameRef = useRef<number | null>(null)
  const timeoutRef = useRef<NodeJS.Timeout | null>(null)

  useEffect(() => {
    const scrambleToWord = (targetWord: string, onComplete: () => void) => {
      const duration = 2400 // Slower - 2.4 seconds for scramble
      const startTime = performance.now()
      
      const animate = (currentTime: number) => {
        const elapsed = currentTime - startTime
        const progress = Math.min(elapsed / duration, 1)
        
        if (progress >= 1) {
          setDisplayText(targetWord)
          onComplete()
          return
        }

        // Ease out cubic for smooth reveal
        const easedProgress = 1 - Math.pow(1 - progress, 3)
        const revealedChars = Math.floor(targetWord.length * easedProgress)
        
        let result = ""
        for (let i = 0; i < targetWord.length; i++) {
          if (i < revealedChars) {
            result += targetWord[i]
          } else {
            result += scrambleChars[Math.floor(Math.random() * scrambleChars.length)]
          }
        }
        
        setDisplayText(result)
        frameRef.current = requestAnimationFrame(animate)
      }
      
      frameRef.current = requestAnimationFrame(animate)
    }

    const scheduleNext = () => {
      timeoutRef.current = setTimeout(() => {
        indexRef.current = (indexRef.current + 1) % words.length
        scrambleToWord(words[indexRef.current], scheduleNext)
      }, 3000) // 3 seconds between words
    }

    // Start the cycle
    scheduleNext()

    return () => {
      if (frameRef.current) cancelAnimationFrame(frameRef.current)
      if (timeoutRef.current) clearTimeout(timeoutRef.current)
    }
  }, [])

  return (
    <span 
      className="inline-block font-medium bg-gradient-to-r from-violet-500 via-purple-500 to-fuchsia-500 bg-clip-text text-transparent text-left"
      style={{ 
        minWidth: `${longestWord.length}ch`,
        display: 'inline-block'
      }}
    >
      {displayText}
    </span>
  )
}
