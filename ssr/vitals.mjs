// TTFB, FCP, LCP, CLS and INP of each visit, without a package: the document, a page of the back/forward cache,
// and the pages opened without a new document, in browsers that measure them.
// A value is reported when it is final, and again if it grows after the visitor comes back.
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
  const known = PerformanceObserver.supportedEntryTypes ?? []
  const soft = known.includes('soft-navigation') && 'getLargestInteractionContentfulPaint' in (globalThis.PerformanceSoftNavigation?.prototype ?? {})
  const [page] = performance.getEntriesByType('navigation')
  // A page prepared in advance starts to count when the visitor opens it.
  const start = page?.activationStart ?? 0
  const hidden = () => document.visibilityState === 'hidden'
  let hiddenAt = hidden() ? 0 : (performance.getEntriesByType('visibility-state').find((entry) => entry.name === 'hidden' && entry.startTime >= start)?.startTime ?? Infinity)
  let visit
  const open = (type, { navigationId = 0, interactionId, name = location.href, startTime = 0 } = {}) => {
    visit = {
      about: { navigationType: type, navigationId, navigationInteractionId: interactionId, navigationURL: name, navigationStartTime: startTime },
      id: Date.now().toString(36) + Math.random().toString(36).slice(2, 10),
      sent: {},
      // The largest window of shifts: up to 5 s, with less than 1 s between them.
      shift: 0,
      shifts: [],
      window: [],
      sum: 0,
      jump: { value: 0 },
      slow: new Map(),
      count: performance.interactionCount ?? 0,
    }
  }
  const send = (name, value, entries = [], attribution = {}) => {
    const old = visit.sent[name]
    if (old === value) return
    visit.sent[name] = value
    const [good, poor] = limits[name]
    const rating = value <= good ? 'good' : value <= poor ? 'needs-improvement' : 'poor'
    try {
      report({ name, value, delta: value - (old ?? 0), rating, id: visit.id + '-' + name, entries, ...visit.about, attribution })
    } catch (error) {
      console.error('reportWebVitals failed', error)
    }
  }
  open(document.prerendering || start > 0 ? 'prerender' : document.wasDiscarded ? 'restore' : (page?.type ?? 'navigate').replaceAll('_', '-'), { navigationId: page?.navigationId, name: page?.name })
  if (page?.responseStart) send('TTFB', Math.max(page.responseStart - start, 0), [page])

  const paint = (time, from, entry, element) => {
    if (visit.done || time >= hiddenAt) return
    visit.largest = [Math.max(time - from, 0), [entry], { target: addressOf(element), url: entry.url || undefined }]
  }
  const finishLargest = () => {
    if (visit.done) return
    visit.done = true
    if (visit.largest) send('LCP', ...visit.largest)
  }
  /** Of a page opened by an interaction: the time since it. */
  const update = (entry) => {
    const largest = entry?.largestContentfulPaint
    if (largest) paint(largest.renderTime, entry.startTime, largest, largest.element)
  }
  const interaction = (entry) => {
    const { interactionId, duration, name, startTime, target } = entry
    const old = visit.slow.get(interactionId)
    if (!interactionId || old?.duration >= duration) return
    visit.slow.set(interactionId, { duration, entries: [entry], attribution: { type: name, time: startTime, target: addressOf(target) ?? old?.attribution.target } })
  }
  const finish = () => {
    finishLargest()
    if (known.includes('layout-shift')) send('CLS', visit.shift, visit.shifts, visit.jump.value ? visit.jump : {})
    // The slowest interaction, without one outlier for each 50 of them.
    const list = [...visit.slow.values()].sort((a, b) => b.duration - a.duration)
    const count = performance.interactionCount === undefined ? list.length : performance.interactionCount - visit.count
    const worst = list[Math.min(list.length - 1, Math.floor(count / 50))]
    if (worst) send('INP', worst.duration, worst.entries, worst.attribution)
    // The browser does not tell about the fast ones.
    else if (count > 0 && known.includes('event') && visit.about.navigationType === 'soft-navigation') send('INP', 8)
  }
  const read = {
    paint(entry) {
      if (entry.name === 'first-contentful-paint' && entry.startTime < hiddenAt && visit.about.navigationType !== 'soft-navigation') send('FCP', Math.max(entry.startTime - start, 0), [entry])
    },
    'largest-contentful-paint': (entry) => visit.about.navigationType !== 'soft-navigation' && paint(entry.startTime, start, entry, entry.element),
    'layout-shift'(entry) {
      if (entry.hadRecentInput) return
      const [first] = visit.window
      const last = visit.window.at(-1)
      if (first && entry.startTime - last.startTime < 1000 && entry.startTime - first.startTime < 5000) {
        visit.sum += entry.value
        visit.window.push(entry)
      } else {
        visit.sum = entry.value
        visit.window = [entry]
      }
      if (entry.value > visit.jump.value) visit.jump = { value: entry.value, time: entry.startTime, target: addressOf(entry.sources?.[0]?.node) }
      if (visit.sum > visit.shift) {
        visit.shift = visit.sum
        visit.shifts = [...visit.window]
      }
    },
    event: interaction,
    'first-input': interaction,
    'interaction-contentful-paint'(entry) {
      if (visit.about.navigationId && entry.interactionId === visit.about.navigationInteractionId) update(entry)
    },
    'soft-navigation'(entry) {
      finish()
      open('soft-navigation', entry)
      hiddenAt = hidden() ? 0 : Infinity
      send('TTFB', 0, [entry])
      send('FCP', Math.max((entry.presentationTime || entry.paintTime || 0) - entry.startTime, 0), [entry])
      update(entry.getLargestInteractionContentfulPaint())
    },
  }
  // One observer, so that what each visit had is told before the next one.
  const all = (entries) => entries.sort((a, b) => a.startTime + a.duration - b.startTime - b.duration).forEach((entry) => read[entry.entryType](entry))
  const observer = new PerformanceObserver((list) => all(list.getEntries()))
  for (const type of Object.keys(read))
    if (known.includes(type) && (soft || !/^(soft-navigation|interaction-contentful-paint)$/.test(type))) observer.observe({ type, buffered: true, ...(type === 'event' && { durationThreshold: 40 }) })

  // The first interaction ends the search for the main image.
  for (const name of ['keydown', 'click'])
    addEventListener(
      name,
      () => {
        const now = visit
        setTimeout(() => {
          all(observer.takeRecords())
          if (now === visit) finishLargest()
        })
      },
      true,
    )
  const leave = (event) => {
    if (!hidden()) return
    all(observer.takeRecords())
    finish()
    hiddenAt = Math.min(hiddenAt, event.timeStamp)
  }
  addEventListener('visibilitychange', leave, true)
  addEventListener('pagehide', leave)
  addEventListener('pageshow', (event) => {
    if (!event.persisted) return
    const { navigationId, navigationInteractionId: interactionId, navigationURL: name } = visit.about
    open('back-forward-cache', { navigationId, interactionId, name, startTime: event.timeStamp })
    hiddenAt = Infinity
    const now = visit
    send('TTFB', 0)
    requestAnimationFrame(() =>
      requestAnimationFrame(() => {
        if (now !== visit || visit.done) return
        const time = performance.now() - event.timeStamp
        visit.done = true
        send('FCP', time)
        send('LCP', time)
      }),
    )
  })
}
