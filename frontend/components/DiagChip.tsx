"use client"

import { useEffect, useState } from "react"

type Status = "green" | "amber" | "red"

export default function DiagChip() {
  const [status, setStatus] = useState<Status>("amber")
  const [label, setLabel] = useState<string>("diag")

  useEffect(() => {
    let mounted = true

    const compute = (h: any): Status => {
      if (!h || h.status !== 'ok') return 'red'
      const sources = h.sources || {}
      const vals = Object.values(sources) as Array<any>
      const hasDown = vals.some((v) => (v && (v.status === 'down')))
      if (hasDown) return 'red'
      const hasDegraded = vals.some((v) => (v && (v.status === 'degraded')))
      if (hasDegraded) return 'amber'
      return 'green'
    }

    fetch('/api/health')
      .then(r => r.ok ? r.json() : Promise.resolve(null))
      .then(json => {
        if (!mounted) return
        const s = compute(json)
        setStatus(s)
        const okCount = Object.values(json?.sources || {}).filter((v: any) => v && (v.status === 'ready' || v.status === 'configured')).length
        const total = Object.keys(json?.sources || {}).length
        setLabel(`${s.toUpperCase()} · ${okCount}/${total}`)
      })
      .catch(() => { if (mounted) { setStatus('red'); setLabel('RED · 0/0') } })

    // Optional: touch metrics endpoint to ensure availability (no secrets leaked)
    fetch('/api/metrics', { method: 'GET' }).catch(() => { })

    return () => { mounted = false }
  }, [])

  const color = status === 'green' ? 'bg-green-500' : status === 'amber' ? 'bg-yellow-500' : 'bg-red-500'

  return (
    <div title={`Диагностика: ${label}`} className="flex items-center gap-2 select-none">
      <span className={`inline-block w-2.5 h-2.5 rounded-full ${color}`}></span>
      <span className="text-xs text-muted-foreground hidden md:inline">{label}</span>
    </div>
  )
}
