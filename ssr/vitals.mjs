// TTFB, FCP, LCP, CLS and INP of the document, without a package. Each value is reported once, when it is final.
const limits = { TTFB: [800, 1800], FCP: [1800, 3000], LCP: [2500, 4000], CLS: [0.1, 0.25], INP: [200, 500] }
/** A short CSS address of an element, such as main > p.price. */
function addressOf(node) {
  const parts = []
  for (let el = node?.nodeType === 1 ? node : node?.parentElement; el && el !== document.documentElement && parts.length < 5; el = el.parentElement) {
    if (el.id) {
      parts.unshift('#' + el.id)
      break
    }
    const names = [...el.classList].slice(0, 2)
    parts.unshift([el.localName, ...names].join('.'))
  }
  return parts.join(' > ') || undefined
}
export function vitals(report) {
  const id = Date.now().toString(36) + Math.random().toString(36).slice(2, 10)
  const type = performance.getEntriesByType('navigation')[0]?.type ?? 'navigate'
  const send = (name, value, attribution = {}) => {
    const [good, poor] = limits[name]
    const rating = value <= good ? 'good' : value <= poor ? 'needs-improvement' : 'poor'
    try {
      report({ name, value, rating, id: id + '-' + name, navigationType: type, attribution })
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
  let largest, painted
  const endLargest = watch('largest-contentful-paint', (entry) => {
    if (entry.startTime >= hiddenAt) return
    largest = Math.max(entry.startTime - start, 0)
    painted = { target: addressOf(entry.element), url: entry.url || undefined }
  })
  let done = !endLargest
  const finishLargest = () => {
    if (done) return
    done = true
    endLargest()
    if (largest !== undefined) send('LCP', largest, painted)
  }
  // The largest window of shifts: up to 5 s, with less than 1 s between them.
  let shift = 0
  let sum = 0
  let first = 0
  let last = 0
  let jump = { value: 0 }
  const endShift = watch('layout-shift', (entry) => {
    if (entry.hadRecentInput) return
    if (sum && entry.startTime - last < 1000 && entry.startTime - first < 5000) sum += entry.value
    else {
      sum = entry.value
      first = entry.startTime
    }
    last = entry.startTime
    if (entry.value > jump.value) jump = { value: entry.value, time: entry.startTime, target: addressOf(entry.sources?.[0]?.node) }
    shift = Math.max(shift, sum)
  })
  // The slowest interaction, without one outlier for each 50 of them.
  const slow = new Map()
  const interaction = (entry) => {
    const { interactionId, duration, name, startTime, target } = entry
    const old = slow.get(interactionId)
    if (!interactionId || old?.duration >= duration) return
    slow.set(interactionId, { duration, attribution: { type: name, time: startTime, target: addressOf(target) ?? old?.attribution.target } })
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
      send('CLS', shift, jump.value ? jump : {})
    }
    endInput?.()
    endFirst?.()
    const list = [...slow.values()].sort((a, b) => b.duration - a.duration)
    const worst = list[Math.min(list.length - 1, Math.floor((performance.interactionCount ?? list.length) / 50))]
    if (worst) send('INP', worst.duration, worst.attribution)
  }
  addEventListener('visibilitychange', finish, true)
  addEventListener('pagehide', () => {
    finish()
  })
}
