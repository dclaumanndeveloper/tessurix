// A bar at the top while the next page arrives.
export interface ProgressOptions {
  /** Default: #29d. */
  color?: string | undefined
  /** In pixels. Default: 3. */
  height?: number | undefined
  /** Milliseconds before the bar appears, so a fast page does not show it. Default: 0. */
  delay?: number | undefined
  /** Part of the bar at the start, from 0 to 1. Default: 0.08. */
  initialPosition?: number | undefined
  /** Moves by itself while the page does not arrive. Default: true. */
  crawl?: boolean | undefined
  /** Milliseconds between the moves. Default: 200. */
  crawlSpeed?: number | undefined
  /** Milliseconds of each move. Default: 200. */
  speed?: number | undefined
  easing?: string | undefined
  shadow?: string | false | undefined
  zIndex?: number | undefined
  showAtBottom?: boolean | undefined
}
export interface Progress {
  start(): Progress
  /** force shows the end also when the bar had not started. */
  done(force?: boolean): Progress
  set(value: number): Progress
  inc(amount?: number): Progress
  isStarted(): boolean
  remove(): void
}
interface Store {
  options: ProgressOptions
  value: number | undefined
  bar: HTMLElement | undefined
  timer: ReturnType<typeof setTimeout> | undefined
  following: number
}
const slot = Symbol.for('tessurix.progress')
const store = (): Store => ((globalThis as { [slot]?: Store })[slot] ??= { options: {}, value: undefined, bar: undefined, timer: undefined, following: 0 })

function draw() {
  const own = store()
  const { color = '#29d', height = 3, speed = 200, easing = 'ease', shadow, zIndex = 1600, showAtBottom } = own.options
  if (!own.bar) {
    const bar = document.createElement('div')
    bar.setAttribute('role', 'progressbar')
    bar.setAttribute('aria-label', document.documentElement.lang.startsWith('pt') ? 'Carregando' : 'Loading')
    bar.dataset.txProgress = ''
    Object.assign(bar.style, {
      position: 'fixed',
      [showAtBottom ? 'bottom' : 'top']: '0',
      left: '0',
      width: '100%',
      height: height + 'px',
      background: color,
      boxShadow: shadow === false ? 'none' : (shadow ?? `0 0 10px ${color},0 0 5px ${color}`),
      zIndex: String(zIndex),
      pointerEvents: 'none',
      transform: 'translateX(-100%)',
      transition: `transform ${speed}ms ${easing},opacity ${speed}ms ${easing}`,
    })
    document.body.append(bar)
    own.bar = bar
    // The first position has to be drawn, or there is no movement to the next one.
    void bar.offsetWidth
  }
  own.bar.style.transform = `translateX(${((own.value ?? 0) - 1) * 100}%)`
  own.bar.setAttribute('aria-valuenow', String(Math.round((own.value ?? 0) * 100)))
}
function later() {
  const own = store()
  clearTimeout(own.timer)
  if (own.options.crawl === false) return
  own.timer = setTimeout(() => progress.inc(), own.options.crawlSpeed ?? 200)
}
/** The bar, for a wait that is not a page. */
export const progress: Progress = {
  start() {
    const own = store()
    if (own.value !== undefined) return progress
    own.value = own.options.initialPosition ?? 0.08
    const show = () => {
      draw()
      later()
    }
    if (own.options.delay) own.timer = setTimeout(show, own.options.delay)
    else show()
    return progress
  },
  set(value) {
    const own = store()
    if (value >= 1) return progress.done(true)
    own.value = Math.max(own.options.initialPosition ?? 0.08, value)
    draw()
    later()
    return progress
  },
  inc(amount) {
    const own = store()
    if (own.value === undefined) return progress.start()
    // Each step is smaller, so the bar never arrives before the page.
    return progress.set(Math.min(0.994, own.value + (amount ?? (1 - own.value) * 0.08)))
  },
  done(force) {
    const own = store()
    if (own.value === undefined && !force) return progress
    own.value = 1
    clearTimeout(own.timer)
    // The page came before the bar had to appear.
    if (!own.bar && !force) own.value = undefined
    else {
      draw()
      const { bar } = own
      own.bar = undefined
      own.value = undefined
      const { speed = 200 } = own.options
      setTimeout(() => {
        bar!.style.opacity = '0'
        setTimeout(() => bar!.remove(), speed)
      }, speed)
    }
    return progress
  },
  isStarted: () => store().value !== undefined,
  remove() {
    const own = store()
    clearTimeout(own.timer)
    own.bar?.remove()
    own.bar = undefined
    own.value = undefined
  },
}
const follow = (event: Event) => {
  const { phase, shallow, cancelled } = (event as CustomEvent<{ phase: string; shallow?: boolean; cancelled?: boolean }>).detail
  if (phase === 'start' && !shallow) progress.start()
  // Another page took the place of this one, and has its own start.
  else if (phase === 'end' || (phase === 'error' && !cancelled)) progress.done()
}
/** Shows the bar on each navigation. For src/pages/_instrumentation.client.ts. */
export function showProgress(options: ProgressOptions = {}): () => void {
  const own = store()
  own.options = options
  if (!own.following++) document.addEventListener('tessurix:route', follow)
  return () => {
    if (--own.following) return
    document.removeEventListener('tessurix:route', follow)
    progress.remove()
  }
}
