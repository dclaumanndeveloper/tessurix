// A number that goes from one value to another in an element. The countup.js package, which react-countup uses.
export interface CountUpPlugin {
  render(element: HTMLElement, formatted: string): void
}
export interface CountUpOptions {
  startVal?: number | undefined
  decimalPlaces?: number | undefined
  /** In seconds. */
  duration?: number | undefined
  useGrouping?: boolean | undefined
  /** 1,00,000 */
  useIndianSeparators?: boolean | undefined
  useEasing?: boolean | undefined
  /** Above it, only the last part of the way slows down. */
  smartEasingThreshold?: number | undefined
  smartEasingAmount?: number | undefined
  separator?: string | undefined
  decimal?: string | undefined
  easingFn?: ((time: number, from: number, change: number, duration: number) => number) | undefined
  formattingFn?: ((value: number) => string) | undefined
  prefix?: string | undefined
  suffix?: string | undefined
  /** The signs from 0 to 9. */
  numerals?: string[] | undefined
  onCompleteCallback?: (() => unknown) | null | undefined
  onStartCallback?: (() => unknown) | null | undefined
  plugin?: CountUpPlugin | undefined
  /** Starts when the element comes to the screen. */
  autoAnimate?: boolean | undefined
  autoAnimateDelay?: number | undefined
  autoAnimateOnce?: boolean | undefined
  enableScrollSpy?: boolean | undefined
  scrollSpyDelay?: number | undefined
  scrollSpyOnce?: boolean | undefined
}
const base = { startVal: 0, decimalPlaces: 0, duration: 2, useEasing: true, useGrouping: true, useIndianSeparators: false, smartEasingThreshold: 999, smartEasingAmount: 333, separator: ',', decimal: '.', prefix: '', suffix: '', autoAnimate: false, autoAnimateDelay: 200, autoAnimateOnce: false }
/** The ones that wait for the screen, one for each element. */
const watched = /* @__PURE__ */ new WeakMap<Element, CountUp>()

export class CountUp {
  version = '2.10.1'
  options: CountUpOptions & typeof base
  el: HTMLElement | HTMLInputElement | null
  formattingFn: (value: number) => string
  easingFn: (time: number, from: number, change: number, duration: number) => number
  error = ''
  startVal: number
  frameVal: number
  duration = 0
  paused = true
  once = false
  private endVal: number
  /** The real end, while the first part of the way runs. */
  private finalEndVal: number | null = null
  private easing: boolean
  private startTime: number | null = null
  private remaining = 0
  private frame = 0
  private timer: ReturnType<typeof setTimeout> | undefined
  private observer: IntersectionObserver | undefined

  constructor(target: string | HTMLElement | HTMLInputElement | null, endVal?: number | string | null, options?: CountUpOptions) {
    this.options = { ...base, ...options } as CountUpOptions & typeof base
    const own = this.options
    if (own.enableScrollSpy) own.autoAnimate = true
    if (own.scrollSpyDelay !== undefined) own.autoAnimateDelay = own.scrollSpyDelay
    if (own.scrollSpyOnce) own.autoAnimateOnce = true
    this.formattingFn = own.formattingFn || this.formatNumber
    this.easingFn = own.easingFn || this.easeOutExpo
    this.el = typeof target === 'string' ? document.getElementById(target) : target
    this.startVal = this.frameVal = this.validateValue(own.startVal)
    this.endVal = this.validateValue(endVal ?? this.parse(this.el?.innerHTML ?? ''))
    own.decimalPlaces = Math.max(0, own.decimalPlaces || 0)
    this.resetDuration()
    own.separator = String(own.separator)
    this.easing = own.useEasing
    if (!own.separator) own.useGrouping = false
    if (this.el) this.printValue(this.startVal)
    else this.error = '[CountUp] target is null or undefined'
    if (typeof window === 'undefined' || !own.autoAnimate) return
    if (this.error) console.error(this.error, target)
    else this.watch()
  }
  private watch() {
    const el = this.el as HTMLElement
    watched.get(el)?.unobserve()
    watched.set(el, this)
    this.observer = new IntersectionObserver((entries) => {
      for (const { isIntersecting } of entries)
        if (isIntersecting && this.paused && !this.once) {
          this.paused = false
          this.timer = setTimeout(() => this.start(), this.options.autoAnimateDelay)
          if (this.options.autoAnimateOnce) {
            this.once = true
            this.observer?.disconnect()
          }
        } else if (!isIntersecting && !this.paused) this.reset()
    })
    this.observer.observe(el)
  }
  unobserve(): void {
    clearTimeout(this.timer)
    this.observer?.disconnect()
    if (this.el) watched.delete(this.el)
  }
  onDestroy(): void {
    cancelAnimationFrame(this.frame)
    this.paused = true
    this.unobserve()
    this.options.onCompleteCallback = this.options.onStartCallback = null
  }
  count = (now: number): void => {
    this.startTime ||= now
    const { duration, startVal: from, endVal: to } = this
    const passed = now - this.startTime
    this.remaining = duration - passed
    const down = from > to
    const value = !this.easing ? from + (to - from) * (passed / duration) : down ? from - this.easingFn(passed, 0, from - to, duration) : this.easingFn(passed, from, to - from, duration)
    this.frameVal = Number(((down ? value < to : value > to) ? to : value).toFixed(this.options.decimalPlaces))
    this.printValue(this.frameVal)
    if (passed < duration) this.next()
    else if (this.finalEndVal !== null) this.update(this.finalEndVal)
    else this.options.onCompleteCallback?.()
  }
  private next() {
    this.frame = requestAnimationFrame(this.count)
  }
  /** A long way: without easing until near the end. */
  private route() {
    const { smartEasingThreshold, smartEasingAmount, useEasing } = this.options
    const end = this.finalEndVal ?? this.endVal
    const long = useEasing && Math.abs(end - this.startVal) > smartEasingThreshold
    this.finalEndVal = long ? end : null
    this.endVal = long ? end + (this.startVal > end ? smartEasingAmount : -smartEasingAmount) : end
    if (long) this.duration /= 2
    this.easing = useEasing && !long
  }
  // biome-ignore lint/suspicious/noExplicitAny: the type of the original.
  start(callback?: (args?: any) => any): void {
    if (this.error) return
    this.options.onStartCallback?.()
    if (callback) this.options.onCompleteCallback = callback
    if (this.duration <= 0) {
      this.printValue(this.endVal)
      return
    }
    this.route()
    this.paused = false
    this.next()
  }
  pauseResume(): void {
    if (this.paused) {
      this.startTime = null
      this.duration = this.remaining
      this.startVal = this.frameVal
      this.route()
      this.next()
    } else {
      cancelAnimationFrame(this.frame)
      if (this.finalEndVal !== null) this.remaining += this.duration
    }
    this.paused = !this.paused
  }
  reset(): void {
    clearTimeout(this.timer)
    cancelAnimationFrame(this.frame)
    this.paused = true
    this.once = false
    this.resetDuration()
    this.startVal = this.frameVal = this.validateValue(this.options.startVal)
    this.printValue(this.startVal)
  }
  update(end: string | number): void {
    cancelAnimationFrame(this.frame)
    this.startTime = null
    this.endVal = this.validateValue(end)
    if (this.endVal === this.frameVal) return
    this.startVal = this.frameVal
    if (this.finalEndVal === null) this.resetDuration()
    this.finalEndVal = null
    this.route()
    this.next()
  }
  printValue(value: number): void {
    const { el } = this
    if (!el) return
    const text = this.formattingFn(value)
    if (this.options.plugin?.render) this.options.plugin.render(el, text)
    else if (el.tagName === 'INPUT') (el as HTMLInputElement).value = text
    else if (el.tagName === 'text' || el.tagName === 'tspan') el.textContent = text
    else el.innerHTML = text
  }
  ensureNumber(value: unknown): boolean {
    return typeof value === 'number' && !Number.isNaN(value)
  }
  validateValue(value: string | number): number {
    const number = Number(value)
    if (this.ensureNumber(number)) return number
    this.error = '[CountUp] invalid start or end value: ' + value
    return null as never
  }
  private resetDuration() {
    this.startTime = null
    this.duration = this.remaining = Number(this.options.duration) * 1000
  }
  formatNumber = (value: number): string => {
    const { decimalPlaces, decimal, separator, useGrouping, useIndianSeparators, numerals, prefix, suffix } = this.options
    const [whole = '', part] = Math.abs(value).toFixed(decimalPlaces).split('.')
    const grouped = useGrouping ? whole.replace(useIndianSeparators ? /\B(?=(\d\d)*\d{3}$)/g : /\B(?=(\d{3})+$)/g, () => separator) : whole
    const signs = (text: string) => (numerals?.length ? text.replace(/\d/g, (digit) => numerals[+digit] as string) : text)
    return (value < 0 ? '-' : '') + prefix + signs(grouped) + signs(part ? decimal + part : '') + suffix
  }
  easeOutExpo = (time: number, from: number, change: number, duration: number): number => (change * (1 - 2 ** ((-10 * time) / duration)) * 1024) / 1023 + from
  parse(text: string): number {
    return Number.parseFloat(text.replaceAll(this.options.separator || ' ', '').replaceAll(this.options.decimal, '.'))
  }
}
