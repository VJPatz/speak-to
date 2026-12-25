import { useEffect, useState } from 'react'
import { useApp } from '../app.ts'
import { usage, type Usage } from '../runtime/usage.ts'

const size = (mb: number) => (mb >= 1000 ? `${(mb / 1000).toFixed(1)} GB` : `${mb} MB`)

/** Measured when the panel opens, and again when a model has loaded or left. */
export function useUsage(): Usage | null {
  const [use, setUse] = useState<Usage | null>(null),
    loading = useApp((a) => a.loading),
    parts = useApp((a) => Object.values(a.parts).filter((v) => v === 1).length)
  useEffect(() => {
    let alive = true
    if (!loading)
      void usage((u) => {
        if (alive) setUse(u)
      })
    return () => {
      alive = false
    }
  }, [loading, parts])
  return use
}

export function memoryText(u: Usage | null): string {
  if (!u) return 'Measuring memory…'
  const now = u.graphics
    ? `${size(u.memory)} for hearing and speaking, about ${size(u.graphics)} on the graphics chip for the chat model. Laptops without their own graphics card share normal memory for that.`
    : `${size(u.memory)}.`
  return `${u.disk ? `On disk: ${size(u.disk)}. ` : ''}In memory now${u.measured ? '' : ', roughly'}: ${now} Closing the tab frees all of it.`
}
