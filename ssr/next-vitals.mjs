// next/web-vitals for packages written for Next.js. The page is measured once, for everyone that asks.
import { useEffect } from 'react'
import { vitals } from './vitals.mjs'

const listeners = new Set()
const known = []
export function useReportWebVitals(report) {
  useEffect(() => {
    if (!listeners.size && !known.started) {
      known.started = true
      vitals((metric) => {
        known.push(metric)
        for (const each of listeners) each(metric)
      })
    }
    for (const metric of known) report(metric)
    listeners.add(report)
    return () => void listeners.delete(report)
  }, [report])
}
