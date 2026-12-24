// TTFB, FCP, LCP, CLS and INP of the document, without a package. Each value is reported once, when it is final.
const limits = { TTFB: [800, 1800], FCP: [1800, 3000], LCP: [2500, 4000], CLS: [0.1, 0.25], INP: [200, 500] }
export function vitals(report) {
  const id = Date.now().toString(36) + Math.random().toString(36).slice(2, 10)
  const type = performance.getEntriesByType('navigation')[0]?.type ?? 'navigate'
  const send = (name, value) => {
    const [good, poor] = limits[name]
    const rating = value <= good ? 'good' : value <= poor ? 'needs-improvement' : 'poor'
    try {
      report({ name, value, rating, id: id + '-' + name, navigationType: type })
    } catch (error) {
      console.error('reportWebVitals failed', error)
    }
  }
  const hiddenAt = document.visibilityState === 'hidden' ? 0 : Infinity
  const watch = (type, read, options) => {
    if (!PerformanceObserver.supportedEntryTypes?.includes(type)) return
    const observer = new PerformanceObserver((list) => list.getEntries().forEach(read))
    observer.observe({ type, buffered: true, ...options })
    return () => {
      observer.takeRecords().forEach(read)
      observer.disconnect()
    }
  }
  const [page] = performance.getEntriesByType('navigation')
  // A page prepared in advance starts to count when the visitor opens it.
  const start = page?.activationStart ?? 0
  if (page?.responseStart) send('TTFB', Math.max(page.responseStart - start, 0))
  const endPaint = watch('paint', (entry) => {
    if (entry.name !== 'first-contentful-paint' || entry.startTime >= hiddenAt) return
    send('FCP', Math.max(entry.startTime - start, 0))
  })
  let largest
  const endLargest = watch('largest-contentful-paint', (entry) => {
    if (entry.startTime < hiddenAt) largest = Math.max(entry.startTime - start, 0)
  })
  let done = !endLargest
  const finishLargest = () => {
    if (done) return
    done = true
    endLargest()
    if (largest !== undefined) send('LCP', largest)
  }
  // The largest window of shifts: up to 5 s, with less than 1 s between them.
  let shift = 0
  let sum = 0
  let first = 0
  let last = 0
  const endShift = watch('layout-shift', (entry) => {
    if (entry.hadRecentInput) return
    if (sum && entry.startTime - last < 1000 && entry.startTime - first < 5000) sum += entry.value
    else {
      sum = entry.value
      first = entry.startTime
    }
    last = entry.startTime
    shift = Math.max(shift, sum)
  })
  // The slowest interaction, without one outlier for each 50 of them.
  const slow = new Map()
  const interaction = (entry) => {
    if (entry.interactionId) slow.set(entry.interactionId, Math.max(slow.get(entry.interactionId) ?? 0, entry.duration))
  }
  const endInput = watch('event', interaction, { durationThreshold: 40 })
  const endFirst = watch('first-input', interaction)
  for (const name of ['keydown', 'click']) addEventListener(name, () => setTimeout(finishLargest), { once: true, capture: true })
  let ended = false
  const finish = () => {
    if (ended || document.visibilityState !== 'hidden') return
    ended = true
    finishLargest()
    endPaint?.()
    if (endShift) {
      endShift()
      send('CLS', shift)
    }
    endInput?.()
    endFirst?.()
    const list = [...slow.values()].sort((a, b) => b - a)
    if (list.length) send('INP', list[Math.min(list.length - 1, Math.floor((performance.interactionCount ?? list.length) / 50))])
  }
  addEventListener('visibilitychange', finish, true)
  addEventListener('pagehide', () => {
    finish()
  })
}
