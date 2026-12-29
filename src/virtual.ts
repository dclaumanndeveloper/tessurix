// The numbers of a long list that draws only what is in view, with the names and the behaviour of @tanstack/virtual-core.
// The page may measure each item: when one above the view changes of size, the scroll changes with it, and what the person reads stays still.
export type Key = number | string | bigint
export type ScrollDirection = 'forward' | 'backward'
export type ScrollAlignment = 'start' | 'center' | 'end' | 'auto'
export type ScrollBehavior = 'auto' | 'smooth' | 'instant'
export type ScrollAnchor = 'start' | 'end'
export type FollowOnAppend = boolean | ScrollBehavior
export type LaneAssignmentMode = 'estimate' | 'measured'
export interface ScrollToOptions {
  align?: ScrollAlignment | undefined
  behavior?: ScrollBehavior | undefined
  /** Called once when this scroll is over. false: the person scrolled, another one began, or it did not get there. */
  onSettled?: ((reached: boolean) => void) | undefined
}
export type ScrollToOffsetOptions = ScrollToOptions
export type ScrollToIndexOptions = ScrollToOptions
export interface Range {
  startIndex: number
  endIndex: number
  overscan: number
  count: number
  lanes?: number
}
export interface VirtualItem<TKey extends Key = Key> {
  key: TKey
  index: number
  start: number
  end: number
  size: number
  lane: number
}
export interface Rect {
  width: number
  height: number
}
export type NoInfer<A> = [A][A extends unknown ? 0 : never]
export type PartialKeys<T, K extends keyof T> = Omit<T, K> & Partial<Pick<T, K>>
type ObserveOffset = (offset: number, isScrolling: boolean) => void
// biome-ignore lint/suspicious/noExplicitAny: a list of anything
type Any = any

export interface VirtualizerOptions<TScrollElement extends Element | Window, TItemElement extends Element, TKey extends Key = Key> {
  count: number
  getScrollElement: () => TScrollElement | null
  /** The size until the item is measured. */
  estimateSize: (index: number) => number
  scrollToFn: (offset: number, options: { adjustments?: number | undefined; behavior?: ScrollBehavior | undefined }, instance: Virtualizer<TScrollElement, TItemElement, TKey>) => void
  observeElementRect: (instance: Virtualizer<TScrollElement, TItemElement, TKey>, cb: (rect: Rect) => void) => void | (() => void)
  observeElementOffset: (instance: Virtualizer<TScrollElement, TItemElement, TKey>, cb: ObserveOffset) => void | (() => void)
  debug?: boolean | undefined
  initialRect?: Rect | undefined
  onChange?: ((instance: Virtualizer<TScrollElement, TItemElement, TKey>, sync: boolean) => void) | undefined
  measureElement?: ((element: TItemElement, entry: ResizeObserverEntry | undefined, instance: Virtualizer<TScrollElement, TItemElement, TKey>) => number) | undefined
  overscan?: number | undefined
  horizontal?: boolean | undefined
  paddingStart?: number | undefined
  paddingEnd?: number | undefined
  scrollPaddingStart?: number | undefined
  scrollPaddingEnd?: number | undefined
  initialOffset?: number | ((instance: Virtualizer<TScrollElement, TItemElement, TKey>) => number) | undefined
  getItemKey?: ((index: number) => NoInfer<TKey>) | undefined
  rangeExtractor?: ((range: Range) => number[]) | undefined
  /** What comes before the list in what scrolls. */
  scrollMargin?: number | undefined
  gap?: number | undefined
  indexAttribute?: string | undefined
  initialMeasurementsCache?: VirtualItem<NoInfer<TKey>>[] | undefined
  lanes?: number | undefined
  /** 'end': a chat, which keeps its place when older messages come before. */
  anchorTo?: ScrollAnchor | undefined
  followOnAppend?: FollowOnAppend | undefined
  scrollEndThreshold?: number | undefined
  isScrollingResetDelay?: number | undefined
  useScrollendEvent?: boolean | undefined
  enabled?: boolean | undefined
  isRtl?: boolean | undefined
  useAnimationFrameWithResizeObserver?: boolean | undefined
  laneAssignmentMode?: LaneAssignmentMode | undefined
  useCachedMeasurements?: boolean | undefined
}
type Options<S extends Element | Window, I extends Element, K extends Key> = { [Name in keyof VirtualizerOptions<S, I, K>]-?: Exclude<VirtualizerOptions<S, I, K>[Name], undefined> }

type AnyVirtualizer<S extends Element | Window = Any> = Virtualizer<S, Any, Any>
const isNear = (a: number, b: number) => Math.abs(a - b) < 1.01
const isSpot = (a: number, b: number) => Math.abs(a - b) < 1.5
const quiet = { passive: true }

export const defaultKeyExtractor = (index: number): number => index
export const defaultRangeExtractor = ({ startIndex, endIndex, overscan, count, lanes = 1 }: Range): number[] => {
  const more = overscan * Math.max(lanes, 1)
  const from = Math.max(startIndex - more, 0)
  return Array.from({ length: Math.max(0, Math.min(endIndex + more, count - 1) - from + 1) }, (_, at) => from + at)
}

/** Functions for the next frame, which can be cancelled together. */
function framesOf(view: Window) {
  const ids = new Set<number>()
  return {
    add(run: () => void) {
      const id = view.requestAnimationFrame(() => {
        ids.delete(id)
        run()
      })
      ids.add(id)
    },
    clear() {
      for (const id of ids) view.cancelAnimationFrame(id)
      ids.clear()
    },
  }
}
export const observeElementRect = <T extends Element>(instance: AnyVirtualizer<T>, cb: (rect: Rect) => void): (() => void) | undefined => {
  const { scrollElement: el, targetWindow: view } = instance
  if (!el || !view) return
  const tell = () => cb({ width: el.clientWidth, height: el.clientHeight })
  tell()
  if (!view.ResizeObserver) return () => {}
  const frames = framesOf(view)
  const observer = new view.ResizeObserver(() => (instance.options.useAnimationFrameWithResizeObserver ? frames.add(tell) : tell()))
  observer.observe(el)
  return () => {
    observer.disconnect()
    frames.clear()
  }
}
export const observeWindowRect = (instance: AnyVirtualizer<Window>, cb: (rect: Rect) => void): (() => void) | undefined => {
  const view = instance.scrollElement
  if (!view) return
  const tell = () => cb({ width: view.innerWidth, height: view.innerHeight })
  tell()
  view.addEventListener('resize', tell, quiet)
  return () => view.removeEventListener('resize', tell)
}

/** Where it is, counted from the start of the text, or null for what is neither an element nor a window. */
function offsetOf(el: Element | Window | null, { horizontal, isRtl }: { horizontal: boolean; isRtl: boolean }): number | null {
  if (!el) return null
  const place = el as Partial<Element & Window>
  const isElement = typeof place.scrollTop === 'number'
  if (!isElement && typeof place.scrollY !== 'number') return null
  if (!horizontal) return (isElement ? place.scrollTop : place.scrollY)!
  return (isElement ? place.scrollLeft : place.scrollX)! * (isRtl ? -1 : 1)
}
export const observeElementOffset = <T extends Element | Window>(instance: AnyVirtualizer<T>, cb: ObserveOffset): (() => void) | undefined => {
  const { scrollElement: el, targetWindow: view } = instance
  if (!el || !view) return
  const { isScrollingResetDelay, useScrollendEvent } = instance.options
  const hasEnd = useScrollendEvent && 'onscrollend' in view
  let timer: ReturnType<typeof setTimeout> | undefined
  const tell = (isScrolling: boolean) => cb(offsetOf(el, instance.options) ?? 0, isScrolling)
  const onScroll = () => {
    if (!hasEnd) {
      clearTimeout(timer)
      timer = setTimeout(tell, isScrollingResetDelay, false)
    }
    tell(true)
  }
  const onEnd = () => tell(false)
  el.addEventListener('scroll', onScroll, quiet)
  if (hasEnd) el.addEventListener('scrollend', onEnd, quiet)
  return () => {
    clearTimeout(timer)
    el.removeEventListener('scroll', onScroll)
    el.removeEventListener('scrollend', onEnd)
  }
}
export const observeWindowOffset: (instance: AnyVirtualizer<Window>, cb: ObserveOffset) => (() => void) | undefined = observeElementOffset

export const measureElement = <T extends Element>(element: T, entry: ResizeObserverEntry | undefined, instance: AnyVirtualizer): number => {
  const { estimateSize, getItemKey, horizontal, useCachedMeasurements } = instance.options
  const box = entry?.borderBoxSize?.[0]
  if (box && !useCachedMeasurements) return Math.round(horizontal ? box.inlineSize : box.blockSize)
  if (!entry || useCachedMeasurements) {
    const index = instance.indexFromElement(element)
    const known = instance.itemSizeCache.get(getItemKey(index))
    if (known !== undefined) return known
    if (useCachedMeasurements) return estimateSize(index)
  }
  return (element as unknown as HTMLElement)[horizontal ? 'offsetWidth' : 'offsetHeight']
}

export const elementScroll = <T extends Element | Window>(offset: number, { adjustments = 0, behavior }: { adjustments?: number | undefined; behavior?: ScrollBehavior | undefined }, instance: AnyVirtualizer<T>): void => {
  const { horizontal, isRtl } = instance.options
  const to = offset + adjustments
  ;(instance.scrollElement as Element | null)?.scrollTo?.({ [horizontal ? 'left' : 'top']: horizontal && isRtl ? -to : to, behavior: behavior! })
}
export const windowScroll: typeof elementScroll = elementScroll

// The mark lets a page that uses nothing of this file leave it out.
const is = (test: (agent: string) => boolean) => typeof navigator !== 'undefined' && test(navigator.userAgent)
const isIos = /* @__PURE__ */ is((agent) => /iP(hone|od|ad)/.test(agent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 0))
const isWebKit = /* @__PURE__ */ is((agent) => /AppleWebKit/.test(agent) && !/Chrome|Chromium|Android/.test(agent))

/** The last index whose value is not after the one that is looked for. */
function nearest(high: number, valueOf: (index: number) => number, value: number): number {
  let low = 0
  while (low <= high) {
    const middle = (low + high) >> 1
    const now = valueOf(middle)
    if (now === value) return middle
    if (now < value) low = middle + 1
    else high = middle - 1
  }
  return Math.max(0, low - 1)
}

/** Runs again only when what it depends on changes. */
function memo<Values extends unknown[], Answer>(read: () => Values, run: (...values: Values) => Answer): () => Answer {
  let last: Values | undefined
  let answer: Answer
  return () => {
    const now = read()
    if (last && now.every((value, at) => value === last![at])) return answer
    last = now
    answer = run(...now)
    return answer
  }
}

/** The newer list is the older one without its first items and with others at the end. */
function isAppendWithTrim(before: Key[], count: number, keyOf: (index: number) => Key): boolean {
  if (!count) return false
  const cut = before.indexOf(keyOf(0))
  const kept = before.length - cut
  if (cut < 0 || kept >= count) return false
  for (let i = 0; i < kept; i++) if (keyOf(i) !== before[cut + i]) return false
  const gone = new Set(before.slice(0, cut))
  for (let i = kept; i < count; i++) if (gone.has(keyOf(i))) return false
  return true
}

/** Where the list goes, by a call such as scrollToIndex. */
type Command = {
  /** null: to a place, and not to an item. */
  index: number | null
  align: ScrollAlignment
  toEnd?: boolean
  /** The side of the view that 'auto' chose at the start. */
  edge?: 'start' | 'end' | undefined
  target: number
  /** The page is still shorter than the list, so the target is not the real one. */
  isShort: boolean
  since: number
  still: number
  behavior: ScrollBehavior
  /** waiting: for a fling of iOS. landed: a smooth one got there. finishing: the last part of a smooth one, at once. */
  phase: 'waiting' | 'smooth' | 'landed' | 'finishing' | 'instant'
  onSettled?: ((reached: boolean) => void) | undefined
  reached?: boolean
}
type Aim = Pick<Command, 'index' | 'align' | 'toEnd' | 'edge'>
const isSmooth = (command: Command | null) => command?.phase === 'smooth' || command?.phase === 'landed'
/** What the list wrote to the element, until the scroll event of it. */
type Written = { target: number; smooth: boolean; lows?: number[] }
type Touch = { phase: 'down'; moved: boolean } | { phase: 'tail'; moved: boolean; isNew: boolean; timer: ReturnType<typeof setTimeout> } | { phase: 'late'; until: number }

export class Virtualizer<TScrollElement extends Element | Window, TItemElement extends Element, TKey extends Key = Key> {
  options!: Options<TScrollElement, TItemElement, TKey>
  scrollElement: TScrollElement | null = null
  targetWindow: (Window & typeof globalThis) | null = null
  isScrolling = false
  scrollRect: Rect | null = null
  /** In the places of the list, which may be ahead of the element. See hold. */
  scrollOffset: number | null = null
  scrollDirection: ScrollDirection | null = null
  itemSizeCache: Map<TKey, number> = new Map()
  elementsCache: Map<TKey, TItemElement> = new Map()
  range: { startIndex: number; endIndex: number } | null = null
  shouldAdjustScrollPositionOnItemSizeChange: ((item: VirtualItem<TKey>, delta: number, instance: Virtualizer<TScrollElement, TItemElement, TKey>) => boolean) | undefined

  // The layout: one place in each array for each item.
  private keys: TKey[] = []
  private starts = new Float64Array(0)
  private sizes = new Float64Array(0)
  private lanes: number[] = []
  private items: (VirtualItem<TKey> | undefined)[] = []
  private all: VirtualItem<TKey>[] | undefined
  private lastOf: (number | undefined)[] = []
  private laneOf = new Map<TKey | number, number>()
  private version = 0
  private builtFor: unknown[] = []
  private isStale = true
  /** The first one with another size. */
  private changedFrom = Number.POSITIVE_INFINITY
  private isSeeded = false

  private stops: (() => void)[] = []
  private hasOwnOffset = false
  private leftFrom: TScrollElement | null = null
  private seenAt: number | null = null
  private command: Command | null = null
  private frame: number | null = null
  /** What setOptions leaves to do when the page has the new items. */
  private after: { follow: ScrollBehavior } | { delta: number } | null = null
  /**
   * How far the list is ahead of the element, when the browser would lose what we write now.
   * The items are drawn before their places by this, so that nothing moves, and the element gets it later.
   */
  private hold = 0
  private isBouncing = false
  private wheelTimer: ReturnType<typeof setTimeout> | null = null
  private edgeFrame: number | null = null
  private touch: Touch | null = null
  private fling: { restore: () => boolean; done: () => void } | null = null
  /** What comes after the list in what scrolls. */
  private trailing = 0
  private drawnEnd = Number.POSITIVE_INFINITY
  private written: Written | null = null
  private ownAt: number | null = null
  /** The browser cut what we wrote, because the page has not grown yet. */
  private cut: { target: number; max: number } | null = null

  private keyOfElement = new WeakMap<TItemElement, TKey>()
  private returned = new WeakSet<Element>()
  private isReturn = false
  private batch: { sync: boolean; changed: boolean } | null = null
  private isDropping = false
  private told: unknown[] = [false, null, null]

  constructor(options: VirtualizerOptions<TScrollElement, TItemElement, TKey>) {
    this.setOptions(options)
  }

  setOptions = (given: VirtualizerOptions<TScrollElement, TItemElement, TKey>): void => {
    const next = {
      debug: false,
      initialOffset: 0,
      overscan: 1,
      paddingStart: 0,
      paddingEnd: 0,
      scrollPaddingStart: 0,
      scrollPaddingEnd: 0,
      horizontal: false,
      getItemKey: defaultKeyExtractor,
      rangeExtractor: defaultRangeExtractor,
      onChange: () => {},
      measureElement,
      initialRect: { width: 0, height: 0 },
      scrollMargin: 0,
      gap: 0,
      indexAttribute: 'data-index',
      initialMeasurementsCache: [],
      lanes: 1,
      anchorTo: 'start',
      followOnAppend: false,
      scrollEndThreshold: 1,
      isScrollingResetDelay: 150,
      enabled: true,
      isRtl: false,
      useScrollendEvent: false,
      useAnimationFrameWithResizeObserver: false,
      laneAssignmentMode: 'estimate',
      useCachedMeasurements: false,
      ...Object.fromEntries(Object.entries(given).filter(([, value]) => value !== undefined)),
    } as unknown as Options<TScrollElement, TItemElement, TKey>
    const before = this.options
    this.hasOwnOffset = given.initialOffset !== undefined
    if (!before?.enabled || !next.enabled || next.anchorTo !== 'end' || !this.scrollElement) {
      this.options = next
      return
    }

    // The item that the person reads stays where it is, whatever comes before it.
    this.build()
    const { keys } = this
    const last = keys.length - 1
    const isOther = next.count !== keys.length || (last >= 0 && (next.getItemKey(0) !== keys[0] || next.getItemKey(last) !== keys[last]))
    const isOtherWay = next.getItemKey !== before.getItemKey && next.scrollMargin === before.scrollMargin && !this.command && !this.after && !this.cut
    let follow: ScrollBehavior | false = false
    let anchor: { index: number; key: TKey; start: number } | undefined
    if (isOther || isOtherWay || next.paddingStart !== before.paddingStart) {
      if (last >= 0) {
        let index = nearest(last, (at) => this.starts[at]!, this.getScrollOffset())
        while (index < last && this.sizes[index] === 0 && this.starts[index + 1] === this.starts[index]) index++
        anchor = { index, key: keys[index]!, start: this.starts[index]! }
      }
      const isNew = next.count > 0 && (last < 0 || next.getItemKey(next.count - 1) !== keys[last])
      if (next.followOnAppend && isNew && this.isAtEnd(before.scrollEndThreshold) && (next.count > keys.length || isAppendWithTrim(keys, next.count, next.getItemKey))) {
        follow = next.followOnAppend === true ? 'auto' : next.followOnAppend
      }
    }
    this.options = next
    if (isOther) this.isStale = true
    if (follow) this.after = { follow }
    else if (anchor && this.scrollOffset !== null && !this.isAwaiting()) {
      this.build()
      const index = this.keys[anchor.index] === anchor.key ? anchor.index : this.keys.indexOf(anchor.key)
      if (index < 0 || !(isOther || Math.abs(this.starts[index]! - anchor.start) > 0.01)) return
      const offset = Math.max(0, this.scrollOffset + this.starts[index]! - anchor.start)
      const delta = offset - this.scrollOffset
      if (!delta) return
      this.scrollOffset = offset
      if (this.canWrite()) this.after = { delta }
      else {
        this.hold += delta
        this.followAnchor(delta)
      }
    }
  }

  // ---------- The layout ----------
  private layoutOptions(): unknown[] {
    const { count, enabled, gap, getItemKey, laneAssignmentMode, lanes, paddingStart, scrollMargin } = this.options
    return [count, paddingStart, scrollMargin, getItemKey, enabled, lanes, laneAssignmentMode, gap]
  }
  private isOther(now: unknown[]): boolean {
    return now.some((value, at) => value !== this.builtFor[at])
  }
  /** Puts each item after the one before it in its lane. */
  private build(): void {
    const { count, enabled, estimateSize, gap, getItemKey, initialMeasurementsCache, laneAssignmentMode, lanes, paddingStart, scrollMargin } = this.options
    const now = this.layoutOptions()
    const isAll = this.isStale || this.isOther(now)
    if (!isAll && this.changedFrom === Number.POSITIVE_INFINITY) return
    const isByIndex = laneAssignmentMode === 'estimate'
    let from = isAll ? 0 : this.changedFrom
    if (isAll) {
      if (!enabled || (this.builtFor.length && this.builtFor[5] !== lanes)) {
        this.itemSizeCache.clear()
        this.laneOf.clear()
        if (!enabled) this.isSeeded = false
      }
      const length = enabled ? count : 0
      const keys: TKey[] = new Array(length)
      if (enabled && !this.isSeeded) {
        this.isSeeded = true
        for (const { index, key, lane, size } of initialMeasurementsCache) {
          this.itemSizeCache.set(key, size)
          if (lanes > 1 && (!isByIndex || index >= lanes) && index < count && lane >= 0 && lane < lanes && getItemKey(index) === key) this.laneOf.set(isByIndex ? index : key, lane)
        }
      }
      if (isByIndex) for (const index of this.laneOf.keys()) if (typeof index === 'number' && index >= count) this.laneOf.delete(index)
      if (this.starts.length < length) {
        this.starts = new Float64Array(length)
        this.sizes = new Float64Array(length)
      }
      for (let i = 0; i < length; i++) {
        const key = getItemKey(i)
        keys[i] = key
        this.sizes[i] = this.itemSizeCache.get(key) ?? estimateSize(i)
      }
      this.keys = keys
      this.items = new Array(length)
      this.lanes = []
      from = 0
    } else for (let i = from; i < this.items.length; i++) this.items[i] = undefined
    this.builtFor = now
    this.isStale = false
    this.changedFrom = Number.POSITIVE_INFINITY
    this.all = undefined
    this.version++

    const { keys, sizes, starts } = this
    const begin = paddingStart + scrollMargin
    if (lanes <= 1) {
      let start = from ? starts[from - 1]! + sizes[from - 1]! + gap : begin
      for (let i = from; i < keys.length; i++) {
        starts[i] = start
        start += sizes[i]! + gap
      }
      this.lastOf = keys.length ? [keys.length - 1] : []
      return
    }
    const last: (number | undefined)[] = new Array(lanes).fill(undefined)
    for (let i = 0; i < from; i++) last[this.lanes[i]!] = i
    const endOf = (index: number) => starts[index]! + sizes[index]!
    for (let i = from; i < keys.length; i++) {
      const name = isByIndex ? i : keys[i]!
      let lane = this.laneOf.get(name)
      if (lane === undefined) {
        lane = last.indexOf(undefined)
        // All have one: the shortest.
        if (lane < 0) {
          lane = 0
          for (let other = 1; other < lanes; other++) {
            const [a, b] = [last[other]!, last[lane]!]
            if (endOf(a) < endOf(b) || (endOf(a) === endOf(b) && a < b)) lane = other
          }
        }
        if (isByIndex || this.itemSizeCache.has(keys[i]!)) this.laneOf.set(name, lane)
      }
      const before = last[lane]
      starts[i] = before === undefined ? begin : endOf(before) + gap
      this.lanes[i] = lane
      last[lane] = i
    }
    this.lastOf = last
  }
  /** The same object while the item is in the same place, so that memo works in the page. */
  private itemAt(index: number): VirtualItem<TKey> | undefined {
    if (!(index >= 0 && index < this.keys.length)) return undefined
    const start = this.starts[index]!
    const size = this.sizes[index]!
    return (this.items[index] ??= { index, key: this.keys[index]!, start, size, end: start + size, lane: this.lanes[index] ?? 0 })
  }
  get measurementsCache(): VirtualItem<TKey>[] {
    return (this.all ??= this.keys.map((_, index) => this.itemAt(index)!))
  }
  private fullSize(): number {
    this.build()
    const { paddingEnd, paddingStart, scrollMargin } = this.options
    let end = this.keys.length ? Number.NEGATIVE_INFINITY : scrollMargin + paddingStart
    for (const index of this.lastOf) if (index !== undefined) end = Math.max(end, this.starts[index]! + this.sizes[index]!)
    return Math.max(end - scrollMargin + paddingEnd, 0)
  }
  /** The size for the element that has the items. */
  getTotalSize = (): number => {
    const total = Math.max(this.fullSize() - this.hold, 0)
    this.drawnEnd = total + this.options.scrollMargin
    return total
  }
  getSize = (): number => {
    if (!this.options.enabled) {
      this.scrollRect = null
      return 0
    }
    this.scrollRect ??= this.options.initialRect
    return this.scrollRect[this.options.horizontal ? 'width' : 'height']
  }
  getScrollOffset = (): number => {
    const { enabled, initialOffset } = this.options
    if (!enabled) {
      this.scrollOffset = null
      return 0
    }
    this.scrollOffset ??= typeof initialOffset === 'function' ? initialOffset(this) : initialOffset
    return this.scrollOffset
  }

  calculateRange: () => { startIndex: number; endIndex: number } | null = memo(
    () => {
      const total = this.fullSize()
      return [this.version, this.getSize(), this.getScrollOffset(), this.options.lanes, total + this.options.scrollMargin, this.trailing] as [number, number, number, number, number, number]
    },
    (_, size, offset, lanes, end, trailing) => {
      this.range = this.keys.length && size ? this.rangeAt(Math.min(offset, Math.max(end + trailing - size, 0)), size, lanes) : null
      return this.range
    },
  )
  private rangeAt(offset: number, size: number, lanes: number): { startIndex: number; endIndex: number } {
    const { starts, sizes } = this
    const last = this.keys.length - 1
    if (last < lanes) return { startIndex: 0, endIndex: last }
    let startIndex = nearest(last, (index) => starts[index]!, offset)
    let endIndex = startIndex
    const limit = offset + size
    if (lanes === 1) {
      while (endIndex < last && starts[endIndex]! + sizes[endIndex]! < limit) endIndex++
      return { startIndex, endIndex }
    }
    const ends: number[] = new Array(lanes).fill(0)
    while (endIndex < last && ends.some((end, lane) => end < limit && (this.lastOf[lane] ?? -1) >= endIndex)) {
      ends[this.lanes[endIndex]!] = starts[endIndex]! + sizes[endIndex]!
      endIndex++
    }
    const begins: number[] = new Array(lanes).fill(limit)
    while (startIndex >= 0 && begins.some((begin) => begin >= offset)) {
      begins[this.lanes[startIndex]!] = starts[startIndex]!
      startIndex--
    }
    return { startIndex: Math.max(0, startIndex - (startIndex % lanes)), endIndex: Math.min(last, endIndex + (lanes - 1 - (endIndex % lanes))) }
  }
  private state(): [boolean, number | null, number | null] {
    const range = this.calculateRange()
    return [this.isScrolling, range?.startIndex ?? null, range?.endIndex ?? null]
  }
  private indexes = memo(
    () => {
      const [, start, end] = (this.told = this.state()) as [boolean, number | null, number | null]
      const { count, lanes, overscan, rangeExtractor } = this.options
      return [rangeExtractor, overscan, count, start, end, lanes] as [(range: Range) => number[], number, number, number | null, number | null, number]
    },
    (extract, overscan, count, startIndex, endIndex, lanes) => (startIndex === null || endIndex === null ? [] : extract({ startIndex, endIndex, overscan, count, lanes })),
  )
  getVirtualIndexes = (): number[] => this.indexes()
  getVirtualItems: () => VirtualItem<TKey>[] = memo(
    () => {
      const indexes = this.indexes()
      this.build()
      return [indexes, this.version, this.hold] as [number[], number, number]
    },
    (indexes, _, hold) =>
      indexes.map((index) => {
        const item = this.itemAt(index)!
        return hold ? { ...item, start: item.start - hold, end: item.end - hold } : item
      }),
  )
  getVirtualItemForOffset = (offset: number): VirtualItem<TKey> | undefined => {
    this.build()
    return this.itemAt(nearest(this.keys.length - 1, (index) => this.starts[index]!, offset))
  }
  private notify(sync: boolean): void {
    this.options.onChange(this, sync)
  }
  private notifyIfChanged(): void {
    const now = this.state()
    if (now.every((value, at) => value === this.told[at])) return
    this.told = now
    this.notify(this.isScrolling)
  }

  // ---------- What scrolls ----------
  private cleanup(): void {
    const view = this.targetWindow
    for (const stop of this.stops) stop()
    this.stops = []
    this.settle()
    this.watcher.stop()
    if (this.frame !== null) view?.cancelAnimationFrame(this.frame)
    if (this.edgeFrame !== null) view?.cancelAnimationFrame(this.edgeFrame)
    if (this.wheelTimer !== null) clearTimeout(this.wheelTimer)
    this.fling?.restore()
    this.frame = this.edgeFrame = this.wheelTimer = this.fling = null
    this.isScrolling = this.isBouncing = false
    this.scrollDirection = this.cut = this.written = this.ownAt = null
    this.hold = this.trailing = 0
    if (this.scrollElement) this.leftFrom = this.scrollElement
    this.scrollElement = this.targetWindow = null
  }
  /** For who writes an adapter: call it when the page has the list. The answer cleans. */
  _didMount = (): (() => void) => () => this.cleanup()
  /** For who writes an adapter: call it after each drawing. */
  _willUpdate = (): void => {
    const el = this.options.enabled ? this.options.getScrollElement() : null
    if (this.scrollElement !== el) {
      this.cleanup()
      if (el) this.attach(el)
      else this.notifyIfChanged()
      if (!el) return
    } else if (!this.isScrolling && this.options.anchorTo !== 'end' && (this.seenAt ?? 0) > 1 && offsetOf(el, this.options) === 0 && (this.elementMax() ?? 0) > 0) {
      // The page put the element in another place, and the browser took it back to the start without an event.
      this.seenAt = 0
      this.scrollOffset = this.toLayout(0)
      this.notifyIfChanged()
    }
    this.noteMax()
    const { after } = this
    this.after = null
    if (after && this.scrollElement && this.options.enabled) {
      if ('follow' in after) {
        const before = this.command
        const onSettled = before?.toEnd ? before.onSettled : undefined
        if (before && onSettled) before.onSettled = undefined
        this.scrollToEnd({ behavior: after.follow, onSettled })
      } else {
        const { delta } = after
        this.cut = this.cutOf(this.getScrollOffset())
        if (!this.canWrite()) {
          this.hold += delta
          this.followAnchor(delta)
          this.notify(false)
        } else if (isSmooth(this.command) && !this.hadLanded(this.command!, delta)) this.cut = null
        else {
          this.followAnchor(delta)
          this.write(this.getScrollOffset())
        }
      }
    }
    this.release(false)
    this.retry(true)
  }
  private attach(el: TScrollElement): void {
    this.scrollElement = el
    const view = ((el as Element).ownerDocument?.defaultView ?? (el as Window).window ?? null) as (Window & typeof globalThis) | null
    this.targetWindow = view
    const now = offsetOf(el, this.options)
    const wasMoved = el === this.leftFrom && this.scrollOffset !== null && this.seenAt !== null && now !== null && Math.abs(now - this.seenAt) > 1
    if (now !== null && (!this.hasOwnOffset || wasMoved)) this.scrollOffset = now
    this.leftFrom = null
    for (const item of this.elementsCache.values()) this.watcher.add(item)
    let isReady = false
    const stopRect = this.options.observeElementRect(this, (rect) => {
      if (this.options.useCachedMeasurements) return
      this.scrollRect = rect
      this.notifyIfChanged()
      if (isReady) this.dropGone()
    })
    isReady = true
    const stopOffset = this.options.observeElementOffset(this, (offset, isScrolling) => this.onScroll(offset, isScrolling))
    if (stopRect) this.stops.push(stopRect)
    if (stopOffset) this.stops.push(stopOffset)
    this.watchInput(el)
    this.write(this.getScrollOffset())
    this.readTrailing(this.elementMax())
    this.notifyIfChanged()
  }

  private onScroll(elementOffset: number, isScrolling: boolean): void {
    const max = isScrolling ? this.elementMax() : null
    this.readTrailing(max)
    this.isBouncing = elementOffset < 0 || (max !== null && elementOffset > max + 1)
    this.seenAt = offsetOf(this.scrollElement, this.options)
    let offset = this.toLayout(elementOffset)
    const { command, written } = this
    // An event of what we wrote, or of the person?
    if (isScrolling && !written && offset === this.scrollOffset) return
    const isOwn = !!written && isSpot(offset, written.target)
    const isCut = !isOwn && !!written && !written.smooth && ((max !== null && written.target > max + this.hold + 0.5 && isSpot(offset, max + this.hold)) || !!written.lows?.some((low) => isSpot(offset, low)))
    const isCutEcho = !isOwn && !isCut && !!this.cut && isSpot(offset, this.cut.max)
    const isRestEcho = !isOwn && !isCut && !isCutEcho && !isScrolling && this.ownAt !== null && isSpot(offset, this.ownAt)
    const isTheirs = !isOwn && !isCut && !isCutEcho && !isRestEcho
    const before = this.getScrollOffset()
    if (isOwn) offset = written.target
    else if (isCut) {
      if (command?.index != null && offset < this.getMaxScrollOffset() - 1.5) {
        command.target = offset
        command.isShort = true
      }
    } else if (!isCutEcho && command?.index != null && !['waiting', 'smooth', 'finishing'].includes(command.phase) && !isNear(offset, command.target)) {
      const target = this.targetOf(command)
      // The page became shorter, and the browser came back.
      const isShrink = before > offset && !isNear(before, offset) && isNear(offset, this.getMaxScrollOffset())
      if (!isNear(offset, target) && !isShrink && (!isRestEcho || target === command.target)) this.settle()
    }
    this.written = null
    if (isOwn || isCut || isCutEcho) this.ownAt = offset
    else if (!isRestEcho) this.ownAt = null
    if (this.cut && !isSpot(offset, this.cut.max)) this.cut = null

    if (!isScrolling) this.scrollDirection = null
    else if (before !== offset) this.scrollDirection = before < offset ? 'forward' : 'backward'
    this.scrollOffset = offset
    this.isScrolling = isScrolling
    this.onTouchScroll(isScrolling, isOwn, offset !== before, isTheirs && !['smooth', 'finishing'].includes(this.command?.phase ?? ''))
    this.release(true)
    this.releaseAtTop()
    if (this.command) this.plan()
    this.notifyIfChanged()
  }

  /** The place of the element, in the places of the list. */
  private toLayout(offset: number): number {
    return offset + this.hold + (this.after && 'delta' in this.after ? this.after.delta : 0)
  }
  private elementMax(): number | null {
    const el = this.scrollElement as Partial<Element & Window> | null
    if (!el) return null
    const { horizontal } = this.options
    if ('scrollHeight' in el) return horizontal ? el.scrollWidth! - el.clientWidth! : el.scrollHeight! - el.clientHeight!
    if (!('document' in el)) return null
    const root = el.document!.documentElement
    return horizontal ? root.scrollWidth - el.innerWidth! : root.scrollHeight - el.innerHeight!
  }
  getMaxScrollOffset = (): number => (this.elementMax() ?? 0) + this.hold
  private readTrailing(max: number | null): void {
    if (max !== null) this.trailing = Math.max(0, max + this.getSize() - this.drawnEnd)
  }
  private write(offset: number, adjustments?: number, behavior?: ScrollBehavior): Written {
    const written: Written = { target: offset + (adjustments ?? 0), smooth: behavior === 'smooth' }
    this.written = written
    this.options.scrollToFn(offset - this.hold, { behavior, adjustments }, this)
    this.seenAt = offsetOf(this.scrollElement, this.options) ?? this.seenAt
    return written
  }
  /** Where the last command put the element, before its event. */
  private commandAt(): number | null {
    return this.command && this.written && !this.written.smooth ? this.written.target : null
  }
  /** The rows in the page are the ones of the place before a command, so nothing is above the view yet. */
  private isAwaiting(): boolean {
    const at = this.commandAt()
    return !(isIos && this.touch?.phase === 'down' && this.touch.moved) && at !== null && !isNear(at, this.getScrollOffset())
  }
  /** The page may become shorter and longer before the event, and the browser stays at the shortest. */
  private noteMax(): void {
    const max = this.isAwaiting() ? this.elementMax() : null
    if (max === null) return
    const written = this.written!
    const low = Math.max(max, 0) + this.hold
    if (low < written.target && written.lows?.at(-1) !== low) (written.lows ??= []).push(low)
  }
  private cutOf(target: number): { target: number; max: number } | null {
    const max = this.elementMax()
    return max !== null && target > max + this.hold + 0.5 ? { target, max: max + this.hold } : null
  }
  /** Writes again what the browser cut, when the page has grown. */
  private retry(isDrawn = false): void {
    if (!this.scrollElement || !this.options.enabled || !this.canWrite()) return
    const { cut } = this
    if (cut) {
      const max = this.getMaxScrollOffset()
      if (max > cut.max + 0.5) {
        this.cut = cut.target > max + 0.5 ? { target: cut.target, max } : null
        this.write(cut.target)
        return
      }
    }
    // All of the list is in view, and no event will say that it is at the start.
    const target = cut?.target ?? this.scrollOffset
    if (!isDrawn || target === null || !(cut || (target > 0 && !this.hold))) return
    const { scrollMargin } = this.options
    const total = this.fullSize()
    if (total + scrollMargin > this.getSize() || this.drawnEnd !== Math.max(total - this.hold, 0) + scrollMargin || (this.elementMax() ?? 1) > 0.5) return
    this.cut = null
    const isMoved = (this.scrollOffset ?? 0) > 0
    if (isMoved) this.scrollOffset = 0
    if (this.written && isNear(this.written.target, target)) this.written.target = 0
    if (this.command?.index === null) this.command.target = 0
    if (isMoved) this.notify(false)
  }

  // ---------- When the browser loses what we write ----------
  /**
   * iOS ignores it, or stops the fling, while a finger scrolls. Safari loses it in a bounce,
   * and loses a part of the wheel when it comes between two events of it.
   */
  private canWrite(): boolean {
    return !(isIos && this.touch && this.touch.phase !== 'late') && !this.isBouncing && this.wheelTimer === null
  }
  private release(sync: boolean): void {
    if (!this.hold || !this.scrollElement || !this.options.enabled || !this.canWrite() || this.command?.phase === 'smooth') return
    this.hold = 0
    if (this.scrollOffset !== null) this.scrollOffset = Math.max(0, this.scrollOffset)
    this.notify(sync)
    const target = this.commandAt() ?? this.getScrollOffset()
    this.cut = this.cutOf(target)
    this.write(target)
  }
  private isHeldAtTop(): boolean {
    const offset = this.hold ? offsetOf(this.scrollElement, this.options) : null
    return offset !== null && Math.min(offset, offset + this.hold) < this.options.scrollMargin + 1
  }
  /** With the wheel always turning, the person would stop at the top of the element, and not of the list. */
  private releaseAtTop(): void {
    const view = this.targetWindow
    if (!view || this.wheelTimer === null || this.edgeFrame !== null || !this.isHeldAtTop()) return
    this.edgeFrame = view.requestAnimationFrame(() => {
      this.edgeFrame = view.requestAnimationFrame(() => {
        this.edgeFrame = null
        if (this.wheelTimer !== null && this.isHeldAtTop()) this.endWheel()
      })
    })
  }
  private endWheel(): void {
    if (this.wheelTimer !== null) clearTimeout(this.wheelTimer)
    this.wheelTimer = null
    this.release(true)
    this.retry()
  }
  private watchInput(el: TScrollElement): void {
    const add = (name: string, run: () => void, options: AddEventListenerOptions) => {
      el.addEventListener(name, run, options)
      this.stops.push(() => el.removeEventListener(name, run, options))
    }
    if (isWebKit) {
      add(
        'wheel',
        () => {
          if (this.wheelTimer !== null) clearTimeout(this.wheelTimer)
          this.wheelTimer = setTimeout(() => this.endWheel(), 150)
          this.releaseAtTop()
        },
        quiet,
      )
    }
    const first = { capture: true, passive: true }
    const onEnd = () => {
      const moved = this.touch?.phase === 'down' && this.touch.moved
      this.tail(moved, moved)
    }
    add(
      'touchstart',
      () => {
        this.endTouch()
        this.touch = { phase: 'down', moved: false }
      },
      first,
    )
    add('touchend', onEnd, first)
    add('touchcancel', onEnd, first)
    this.stops.push(() => this.endTouch())
  }
  private endTouch(): void {
    if (this.touch?.phase === 'tail') clearTimeout(this.touch.timer)
    this.touch = null
  }
  /** After the finger, until 150 ms without a scroll event. */
  private tail(moved: boolean, isNew: boolean): void {
    this.endTouch()
    const timer = setTimeout(() => {
      this.touch = isNew ? { phase: 'late', until: performance.now() + 1000 } : null
      this.release(true)
      this.goOn()
      this.retry()
    }, 150)
    this.touch = { phase: 'tail', moved, isNew, timer }
  }
  private onTouchScroll(isScrolling: boolean, isOwn: boolean, isMoved: boolean, isTheirs: boolean): void {
    const { touch } = this
    if (!touch || !isScrolling) return
    if (touch.phase === 'tail') this.tail(touch.moved || !isOwn, false)
    else if (touch.phase === 'late') {
      if (performance.now() > touch.until) this.touch = null
      else if (isTheirs && isMoved) this.tail(true, false)
    } else if (!isOwn && isMoved) {
      touch.moved = true
      if (this.command?.phase === 'waiting') this.settle()
    }
  }
  /** Two frames without overflow stop a fling. */
  private stopFling(done: () => void): void {
    const el = this.scrollElement as Partial<HTMLElement & Window>
    const view = this.targetWindow
    const root = ('document' in el ? el.document!.scrollingElement : el) as HTMLElement | null
    if (!view || !root?.style) return
    if (this.fling) {
      this.fling.done = done
      return
    }
    const { horizontal } = this.options
    const { style } = root
    const name = horizontal ? 'overflow-x' : 'overflow-y'
    const [value, priority] = [style.getPropertyValue(name), style.getPropertyPriority(name)]
    const across = () => (horizontal ? root.clientHeight : root.clientWidth)
    const size = across()
    const restore = () => {
      if (style.getPropertyValue(name) !== 'hidden' || style.getPropertyPriority(name) !== 'important') return false
      style.setProperty(name, value, priority)
      return true
    }
    style.setProperty(name, 'hidden', 'important')
    // The bar takes space here, and the text would move.
    if (across() !== size) return void restore()
    const fling = { restore, done }
    this.fling = fling
    view.requestAnimationFrame(() =>
      view.requestAnimationFrame(() => {
        if (this.fling !== fling) return
        this.fling = null
        if (restore()) fling.done()
      }),
    )
  }

  // ---------- The sizes of the items ----------
  indexFromElement = (node: TItemElement): number => {
    const { indexAttribute } = this.options
    const index = node.getAttribute(indexAttribute)
    if (index) return Number.parseInt(index, 10)
    console.warn(`Missing attribute name '${indexAttribute}={index}' on measured element.`)
    return -1
  }
  private has(index: number): boolean {
    return index >= 0 && index < this.options.count
  }
  private watcher = (() => {
    let observer: ResizeObserver | undefined
    let frames: ReturnType<typeof framesOf> | undefined
    let isTelling = false
    const later = new Set<Element>()
    const measure = (entry: ResizeObserverEntry) => {
      const node = entry.target as TItemElement
      if (!node.isConnected) {
        observer?.unobserve(node)
        const key = this.keyOfElement.get(node)
        if (key !== undefined && this.elementsCache.get(key) === node) this.elementsCache.delete(key)
        return
      }
      const index = this.indexFromElement(node)
      if (!this.has(index) || !this.isMeasuredNow(index)) return
      this.isReturn = this.returned.delete(node)
      try {
        this.resizeItem(index, this.options.measureElement(node, entry, this))
      } finally {
        this.isReturn = false
      }
    }
    const run = (entries: ResizeObserverEntry[]) => {
      const batch = { sync: false, changed: false }
      this.batch = batch
      try {
        for (const entry of entries) measure(entry)
      } finally {
        this.batch = null
        if (batch.changed) {
          this.resized(batch.sync)
          this.dropGone()
        }
      }
    }
    return {
      add: (node: Element) => {
        const view = this.targetWindow
        if (!view?.ResizeObserver) return
        frames ??= framesOf(view)
        observer ??= new view.ResizeObserver((entries) => {
          if (this.options.useAnimationFrameWithResizeObserver) return frames!.add(() => run(entries))
          isTelling = true
          run(entries)
          // Also what the page draws in a microtask after it.
          queueMicrotask(() => {
            isTelling = true
            setTimeout(() => {
              isTelling = false
            })
          })
          isTelling = false
        })
        if (!isTelling) return observer.observe(node, { box: 'border-box' })
        // A new one now would make the browser say that the observer is in a loop.
        if (!later.size) {
          frames.add(() => {
            for (const item of later) if (item.isConnected) observer?.observe(item, { box: 'border-box' })
            later.clear()
          })
        }
        later.add(node)
      },
      remove: (node: Element) => {
        later.delete(node)
        observer?.unobserve(node)
      },
      stop: () => {
        observer?.disconnect()
        frames?.clear()
        later.clear()
        observer = frames = undefined
      },
    }
  })()
  /** In a smooth scroll, only the ones near the goal: the others would push it away. */
  private isMeasuredNow(index: number): boolean {
    if (this.command?.phase !== 'smooth' || !this.range) return true
    const goal = this.command.index ?? this.getVirtualItemForOffset(this.command.target)?.index
    return goal === undefined || Math.abs(index - goal) <= Math.max(this.options.overscan, Math.ceil((this.range.endIndex - this.range.startIndex) / 2))
  }
  private measureAgain(): void {
    for (const node of this.elementsCache.values()) {
      this.watcher.remove(node)
      this.watcher.add(node)
    }
  }
  private dropGone(): void {
    const drop = () => {
      this.isDropping = false
      for (const [key, node] of this.elementsCache) {
        if (node.isConnected) continue
        this.watcher.remove(node)
        this.elementsCache.delete(key)
      }
    }
    const isQueued = this.isDropping
    drop()
    this.isDropping = true
    // React takes the ref away before the element leaves the page.
    if (!isQueued) queueMicrotask(drop)
  }
  /** The ref of each item. */
  measureElement = (node: TItemElement | null): void => {
    if (!node) {
      this.dropGone()
      return
    }
    if (!node.isConnected && !node.getAttribute(this.options.indexAttribute)) {
      queueMicrotask(() => {
        if (node.getAttribute(this.options.indexAttribute)) this.measureElement(node)
        else this.indexFromElement(node)
      })
      return
    }
    const index = this.indexFromElement(node)
    if (!this.has(index)) return
    const key = this.options.getItemKey(index)
    const before = this.elementsCache.get(key)
    if (before !== node) {
      if (before) this.watcher.remove(before)
      const oldKey = this.keyOfElement.get(node)
      if (oldKey !== undefined && this.elementsCache.get(oldKey) === node) {
        this.elementsCache.delete(oldKey)
        this.watcher.remove(node)
      }
      this.watcher.add(node)
      this.elementsCache.set(key, node)
      this.keyOfElement.set(node, key)
      // The size that we know is from before it left the page.
      if (oldKey !== undefined) this.returned.delete(node)
      else if (!before && this.itemSizeCache.has(key)) this.returned.add(node)
    }
    if (node.isConnected && (!this.isScrolling || this.command) && this.isMeasuredNow(index)) this.resizeItem(index, this.options.measureElement(node, undefined, this))
  }
  resizeItem = (index: number, size: number): void => {
    if (!this.has(index)) return
    const { anchorTo, laneAssignmentMode, lanes, scrollEndThreshold, useCachedMeasurements } = this.options
    // The places are the ones of the last drawing: more than one item may change before the next.
    if (this.isStale || this.isOther(this.layoutOptions()) || this.batch?.sync || (anchorTo === 'end' && !isSmooth(this.command))) this.build()
    if (index >= this.keys.length) return
    const key = this.keys[index]!
    const isFirst = this.isReturn || !this.itemSizeCache.has(key)
    const old = this.itemSizeCache.get(key) ?? this.sizes[index]!
    const start = this.starts[index]!
    const delta = size - old
    if (!delta) {
      if (useCachedMeasurements) return
      this.itemSizeCache.set(key, size)
      const name = laneAssignmentMode === 'measured' ? key : index
      if (lanes > 1 && !this.laneOf.has(name)) {
        this.build()
        this.laneOf.set(name, this.lanes[index]!)
      }
      return
    }
    const isFree = !isSmooth(this.command)
    const wasAtEnd = anchorTo === 'end' && isFree && this.distanceFromEnd() <= scrollEndThreshold
    const before = wasAtEnd ? this.fullSize() : 0
    const offset = this.getScrollOffset()
    // An item that is only in part above the view grows below what is read, as the answer of a chat.
    const isAbove = isFirst ? start < offset : start + old <= offset && this.scrollDirection !== 'backward'
    const own = this.shouldAdjustScrollPositionOnItemSizeChange
    const isMoving = isFree && (own ? own({ index, key, start, size: old, end: start + old, lane: this.lanes[index] ?? 0 }, delta, this) : isAbove)
    this.itemSizeCache.set(key, size)
    this.sizes[index] = size
    this.changedFrom = Math.min(this.changedFrom, index)
    let sync = false
    if (!this.isAwaiting()) sync = wasAtEnd ? this.adjust(this.fullSize() - before) : isMoving && this.adjust(delta)
    if (this.batch) {
      this.batch.changed = true
      this.batch.sync ||= sync
    } else this.resized(sync)
  }
  private resized(sync: boolean): void {
    this.notify(sync)
    this.noteMax()
    this.release(true)
    this.retry()
  }
  /** Moves the scroll with what changed above. */
  private adjust(delta: number): boolean {
    if (!delta) return false
    if (this.command?.index === null) this.command.target += delta
    if (!this.canWrite()) {
      this.hold += delta
      if (this.scrollOffset !== null) this.scrollOffset += delta
      return true
    }
    const offset = this.getScrollOffset()
    this.cut = this.cutOf(offset + delta)
    const written = this.write(offset, delta)
    written.target = Math.max(0, written.target)
    if (this.command?.index === null) this.command.target = Math.max(0, this.command.target)
    // An observer of the page may have told the new place already.
    if (this.scrollOffset !== null) this.scrollOffset = Math.max(0, this.scrollOffset + (this.written === written ? delta : 0))
    return true
  }
  /** Forgets the sizes. keepMeasured: only asks for the estimates again. */
  measure = ({ keepMeasured = false }: { keepMeasured?: boolean } = {}): void => {
    if (!keepMeasured) {
      this.itemSizeCache.clear()
      this.laneOf.clear()
    }
    this.isStale = true
    this.notify(false)
  }
  /** The items that were measured, for initialMeasurementsCache when the person comes back. */
  takeSnapshot = (): VirtualItem<TKey>[] => {
    this.build()
    return this.keys.flatMap((key, index) => (this.itemSizeCache.has(key) ? [{ ...this.itemAt(index)! }] : []))
  }

  // ---------- Commands ----------
  private distanceFromEnd(): number {
    return Math.max(this.fullSize() + this.options.scrollMargin - this.getSize() - this.getScrollOffset(), 0)
  }
  getDistanceFromEnd = (): number => Math.max(this.getMaxScrollOffset() - this.getScrollOffset(), 0)
  isAtEnd = (threshold: number = this.options.scrollEndThreshold): boolean => this.getDistanceFromEnd() <= threshold

  /** wanted: before the end of the page cuts it. */
  private alignTo(to: number, align: ScrollAlignment, itemSize = 0): { offset: number; wanted: number } {
    const size = this.getSize()
    if (align === 'auto') align = to >= this.getScrollOffset() + size ? 'end' : 'start'
    if (align === 'center') to += (itemSize - size) / 2
    if (align === 'end') to -= size
    return { offset: Math.max(Math.min(this.getMaxScrollOffset(), to), 0), wanted: to }
  }
  getOffsetForAlignment = (toOffset: number, align: ScrollAlignment, itemSize = 0): number => (this.scrollElement ? this.alignTo(toOffset, align, itemSize).offset : 0)
  /** The side by which the item is out of the view. */
  private edgeOf(index: number): 'start' | 'end' | undefined {
    this.build()
    const item = this.itemAt(Math.max(0, Math.min(index, this.options.count - 1)))
    if (!item) return
    const from = this.getScrollOffset() + this.options.scrollPaddingStart
    const to = this.getScrollOffset() + this.getSize() - this.options.scrollPaddingEnd
    if (this.getSize() > 0 && item.size > to - from && item.start <= from && item.end >= to) return
    return item.end >= to ? 'end' : item.start <= from ? 'start' : undefined
  }
  private placeOf(index: number, align: ScrollAlignment, edge = align === 'auto' ? this.edgeOf(index) : undefined): { offset: number; align: ScrollAlignment; wanted: number } | undefined {
    const { count, lanes, paddingEnd, scrollMargin, scrollPaddingEnd, scrollPaddingStart } = this.options
    index = Math.max(0, Math.min(index, count - 1))
    const size = this.getSize()
    const now = this.getScrollOffset()
    this.build()
    const item = this.itemAt(index)
    if (!item) return
    const free = size - scrollPaddingStart - scrollPaddingEnd
    if (align === 'auto') {
      if (!edge) return { offset: now, align, wanted: now }
      align = edge === 'end' && (size <= 0 || item.size <= free) ? 'end' : 'start'
    }
    if (align === 'end' && index === count - 1) {
      // The last one: the end of the page, with what comes after the list.
      const max = this.getMaxScrollOffset()
      const own = item.end + scrollPaddingEnd - size
      let to = max - paddingEnd + scrollPaddingEnd
      if (lanes > 1 && Math.min(to, max) + scrollPaddingStart > item.start) to = Math.max(to - (this.fullSize() + scrollMargin - paddingEnd - item.end), own)
      to = Math.min(to, max)
      if (to + scrollPaddingStart >= item.end) to = own
      return { offset: Math.max(Math.min(to, max), 0), align, wanted: own }
    }
    if (!this.scrollElement) return { offset: 0, align, wanted: 0 }
    const to = align === 'end' ? item.end + scrollPaddingEnd : item.start - scrollPaddingStart + (align === 'center' ? (size - Math.max(free, 0)) / 2 : 0)
    return { ...this.alignTo(to, align, item.size), align }
  }
  getOffsetForIndex = (index: number, align: ScrollAlignment = 'auto'): readonly [number, ScrollAlignment] | undefined => {
    const place = this.placeOf(index, align)
    return place && [place.offset, place.align]
  }
  private isShort({ index, align, edge, toEnd }: Aim, offset: number): boolean {
    if (index === null || toEnd || this.elementMax() === null) return false
    const place = this.placeOf(index, align, edge)
    return !!place && offset < Math.min(place.wanted, Math.max(this.fullSize() + this.options.scrollMargin - this.getSize(), 0)) - 1
  }

  scrollToOffset = (toOffset: number, { align = 'start', behavior = 'auto', onSettled }: ScrollToOffsetOptions = {}): void => {
    this.start({ index: null, align }, this.getOffsetForAlignment(toOffset, align), behavior, onSettled)
  }
  scrollToIndex = (index: number, { align = 'auto', behavior = 'auto', onSettled }: ScrollToIndexOptions = {}): void => {
    index = Math.max(0, Math.min(index, this.options.count - 1))
    const place = this.placeOf(index, align)
    if (place) this.start({ index, align, edge: align === 'auto' ? this.edgeOf(index) : undefined }, place.offset, behavior, onSettled)
    else if (onSettled) queueMicrotask(() => onSettled(false))
  }
  scrollBy = (delta: number, { behavior = 'auto', onSettled }: Omit<ScrollToOffsetOptions, 'align'> = {}): void => {
    this.start({ index: null, align: 'start' }, this.getOffsetForAlignment((this.commandAt() ?? this.getScrollOffset()) + delta, 'start'), behavior, onSettled, true)
  }
  scrollToEnd = ({ behavior = 'auto', onSettled }: Omit<ScrollToOffsetOptions, 'align'> = {}): void => {
    const { count } = this.options
    if (count > 0) this.start({ index: count - 1, align: 'end', toEnd: true }, Math.max(this.getMaxScrollOffset(), 0), behavior, onSettled)
    else this.start({ index: null, align: 'start', toEnd: true }, this.getOffsetForAlignment(Math.max(this.getTotalSize() - this.getSize(), 0), 'start'), behavior, onSettled)
  }
  cancelScroll = (): void => {
    if (this.frame !== null) this.targetWindow?.cancelAnimationFrame(this.frame)
    this.frame = null
    this.settle()
  }
  /** Ends the command, and tells the page after the one that ended it. */
  private settle(next: Command | null = null, reached = false): void {
    const { command } = this
    this.command = next
    if (!command) return
    if (command.phase === 'smooth' && next?.phase !== 'smooth') this.measureAgain()
    if (command.onSettled) {
      const { onSettled } = command
      queueMicrotask(() => onSettled(reached))
    }
  }
  private start(aim: Aim, offset: number, behavior: ScrollBehavior, onSettled: Command['onSettled'], isBy = false): void {
    if (this.wheelTimer !== null) {
      clearTimeout(this.wheelTimer)
      this.wheelTimer = null
      this.settle()
      this.release(true)
    }
    this.after = null
    this.cut = null
    const make = (phase: Command['phase']): Command => ({ ...aim, target: offset, isShort: this.isShort(aim, offset), since: performance.now(), still: 0, behavior, phase, onSettled })
    if (!isBy && this.touch?.phase === 'tail') {
      // Android and the newer versions of iOS go on with the fling over what we write.
      if (this.touch.moved && (!isIos || CSS.supports?.('overflow-anchor: auto'))) {
        this.stopFling(() => {
          if (this.command?.phase !== 'waiting' || this.touch?.phase !== 'tail' || this.isBouncing) return
          this.endTouch()
          this.release(true)
          this.goOn()
        })
        this.settle(make('waiting'))
        this.plan()
        return
      }
      this.endTouch()
    }
    if (offset < this.hold && this.canWrite()) {
      this.settle()
      this.release(true)
      this.cut = null
      offset = Math.min(offset, Math.max(this.getMaxScrollOffset(), 0))
    }
    this.settle(make(this.phaseOf(behavior, aim.index, offset)))
    this.write(offset, undefined, behavior)
    this.plan()
  }
  private phaseOf(behavior: ScrollBehavior, index: number | null, offset: number): Command['phase'] {
    if (behavior !== 'smooth') return 'instant'
    return index !== null && isNear(offset, this.getScrollOffset()) ? 'landed' : 'smooth'
  }
  /** The fling is over, and the command can begin. */
  private goOn(): void {
    const { command } = this
    if (command?.phase !== 'waiting') return
    if (command.index !== null && command.align === 'auto') command.edge = this.edgeOf(command.index)
    command.target = this.targetOf(command)
    command.isShort = this.isShort(command, command.target)
    this.cut = null
    command.phase = this.phaseOf(command.behavior, command.index, command.target)
    this.write(command.target, undefined, command.behavior)
    this.plan()
  }
  private targetOf({ align, edge, index, target, toEnd }: Command): number {
    if (index === null) return target
    if (toEnd) return Math.max(this.getMaxScrollOffset(), 0)
    return this.placeOf(index, align, edge)?.offset ?? target
  }
  private plan(): void {
    const view = this.targetWindow
    if (!view) this.settle()
    else this.frame ??= view.requestAnimationFrame(() => {
      this.frame = null
      this.step()
    })
  }
  /** At each frame: the items that were measured on the way may have moved the goal. */
  private step(): void {
    const { command } = this
    const { count, useAnimationFrameWithResizeObserver } = this.options
    if (!command || !this.scrollElement) return
    if ((!count && command.index !== null && !command.toEnd) || performance.now() - command.since > 5000) {
      this.settle()
      return
    }
    if (command.phase === 'waiting') {
      this.plan()
      return
    }
    if (command.toEnd && command.index === null && count > 0) {
      command.index = count - 1
      command.align = 'end'
    }
    const target = this.targetOf(command)
    const isOther = target !== command.target
    const isInstant = command.phase === 'instant'
    if (!isOther && isNear(target, this.getScrollOffset())) {
      if (command.phase === 'smooth') {
        command.phase = 'landed'
        this.measureAgain()
      } else if (command.phase === 'finishing') command.phase = 'instant'
      if (++command.still >= (command.index === null ? 1 : useAnimationFrameWithResizeObserver ? 3 : 2)) {
        if (this.getScrollOffset() !== target) this.write(target, undefined, 'auto')
        if (this.command === command) this.settle(null, true)
        return
      }
    } else {
      command.still = 0
      if (isOther) {
        const isFar = isSmooth(command) && Math.abs(target - this.getScrollOffset()) > (this.getSize() || 600)
        command.target = target
        command.isShort = this.isShort(command, target)
        const was = command.phase
        command.phase = isFar ? 'smooth' : was === 'smooth' ? 'finishing' : was === 'landed' ? 'instant' : was
        if (!isFar && was === 'smooth') this.measureAgain()
        this.cut = null
        this.write(target, undefined, isFar ? 'smooth' : 'auto')
      } else if (command.index !== null && isInstant && !this.written && this.canWrite()) {
        // Something moved the element, and not the goal.
        this.cut = null
        this.write(target, undefined, 'auto')
      }
    }
    this.plan()
  }
  private hadLanded(command: Command, delta: number): boolean {
    return command.phase !== 'waiting' && (command.still > 0 || isNear(this.getScrollOffset() - delta, command.target))
  }
  /** Items came before: a place moves with them, and an index that was reached is of another item now. */
  private followAnchor(delta: number): void {
    const { command } = this
    if (!command) return
    if (command.index === null) command.target += delta
    else if (!command.toEnd && this.hadLanded(command, delta)) this.settle(null, !command.isShort)
  }
}
