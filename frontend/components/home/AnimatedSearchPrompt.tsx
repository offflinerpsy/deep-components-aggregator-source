"use client"

import { memo, useEffect, useState } from "react"
import { AnimatePresence, motion, useReducedMotion } from "framer-motion"

interface AnimatedSearchPromptProps {
  prompts: string[]
}

function AnimatedSearchPromptComponent({ prompts }: AnimatedSearchPromptProps) {
  const reduceMotion = useReducedMotion()
  const [index, setIndex] = useState(0)

  useEffect(() => {
    if (reduceMotion || prompts.length < 2) return
    const timer = window.setInterval(() => {
      setIndex((current) => (current + 1) % prompts.length)
    }, 3600)
    return () => window.clearInterval(timer)
  }, [prompts.length, reduceMotion])

  if (prompts.length === 0) return null

  return (
    <span
      aria-hidden="true"
      className="pointer-events-none absolute left-12 right-14 top-1/2 z-[1] h-6 -translate-y-1/2 overflow-hidden text-sm text-muted-foreground transition-opacity duration-200 group-hover:opacity-0 group-focus-within:opacity-0 sm:left-12 sm:right-20 sm:text-base"
    >
      <AnimatePresence initial={false} mode="wait">
        <motion.span
          key={index}
          initial={reduceMotion ? false : { opacity: 0, y: 14 }}
          animate={{ opacity: 1, y: 0 }}
          exit={reduceMotion ? undefined : { opacity: 0, y: -12 }}
          transition={{ duration: reduceMotion ? 0 : 0.42, ease: [0.16, 1, 0.3, 1] }}
          className="block truncate"
        >
          {prompts[index]}
        </motion.span>
      </AnimatePresence>
    </span>
  )
}

export const AnimatedSearchPrompt = memo(AnimatedSearchPromptComponent)
