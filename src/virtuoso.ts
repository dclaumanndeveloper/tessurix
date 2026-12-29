// The numbers of a long list: the height of each item, which ones to draw, and where the scroll goes.
// It knows nothing of React. The names and the behaviour are the ones of react-virtuoso 4. See NOTICE.

export const LogLevel = { DEBUG: 0, INFO: 1, WARN: 2, ERROR: 3 } as const
export type LogLevel = (typeof LogLevel)[keyof typeof LogLevel]

export interface LocationOptions {
  align?: 'center' | 'end' | 'start' | undefined
  behavior?: 'auto' | 'smooth' | undefined
  offset?: number | undefined
}
export interface FlatIndexLocationWithAlign extends LocationOptions {
  index: 'LAST' | number
}
export interface GroupIndexLocationWithAlign extends LocationOptions {
  groupIndex: number
}
export type IndexLocationWithAlign = FlatIndexLocationWithAlign | GroupIndexLocationWithAlign
export interface CalculateViewLocationParams {
  itemBottom: number
  itemTop: number
  locationParams: { align?: 'center' | 'end' | 'start'; behavior?: 'auto' | 'smooth' } & ({ groupIndex: number } | { index: number })
  viewportBottom: number
  viewportTop: number
}
export type CalculateViewLocation = (params: CalculateViewLocationParams) => IndexLocationWithAlign | null | number
export interface ScrollIntoViewLocationOptions {
  align?: 'center' | 'end' | 'start' | undefined
  behavior?: 'auto' | 'smooth' | undefined
  calculateViewLocation?: CalculateViewLocation | undefined
  done?: (() => void) | undefined
}
export interface FlatScrollIntoViewLocation extends ScrollIntoViewLocationOptions {
  index: number
}
export interface GroupedScrollIntoViewLocation extends ScrollIntoViewLocationOptions {
  groupIndex: number
}
export type ScrollIntoViewLocation = FlatScrollIntoViewLocation | GroupedScrollIntoViewLocation

export interface Item<Data> {
  data?: Data | undefined
  index: number
  offset: number
  size: number
}
export interface GroupItem<Data> extends Item<Data> {
  originalIndex?: number | undefined
  type: 'group'
}
export interface RecordItem<Data> extends Item<Data> {
  groupIndex?: number | undefined
  originalIndex?: number | undefined
  type?: undefined
}
export type ListItem<Data> = GroupItem<Data> | RecordItem<Data>
export interface ListRange {
  endIndex: number
  startIndex: number
}
export interface SizeRange extends ListRange {
  size: number
}
export interface StateSnapshot {
  ranges: SizeRange[]
  scrollTop: number
}
export type StateCallback = (state: StateSnapshot) => void
export interface ScrollContainerState {
  scrollHeight: number
  scrollTop: number
  viewportHeight: number
}
export interface WindowViewportInfo {
  listHeight: number
  offsetTop: number
  visibleHeight: number
  visibleWidth: number
  zoomRatio?: number | undefined
}
export type ScrollSeekToggle = (velocity: number, range: ListRange) => boolean
export interface ScrollSeekConfiguration {
  change?: ((velocity: number, range: ListRange) => void) | undefined
  enter: ScrollSeekToggle
  exit: ScrollSeekToggle
}
export type FollowOutputScalarType = 'auto' | 'smooth' | boolean
export type FollowOutputCallback = (isAtBottom: boolean) => FollowOutputScalarType
export type FollowOutput = FollowOutputCallback | FollowOutputScalarType
export type SizeFunction = (el: HTMLElement, field: 'offsetHeight' | 'offsetWidth') => number

/** What the list and the grid ask of the page that scrolls. */
export interface ScrollProps {
  atBottomStateChange?: ((atBottom: boolean) => void) | undefined
  atBottomThreshold?: number | undefined
  atTopStateChange?: ((atTop: boolean) => void) | undefined
  atTopThreshold?: number | undefined
  customScrollParent?: HTMLElement | undefined
  horizontalDirection?: boolean | undefined
  increaseViewportBy?: number | { bottom: number; top: number } | undefined
  isScrolling?: ((isScrolling: boolean) => void) | undefined
  logLevel?: LogLevel | undefined
  overscan?: number | { main: number; reverse: number } | undefined
  rangeChanged?: ((range: ListRange) => void) | undefined
  // biome-ignore lint/suspicious/noExplicitAny: the type of the original
  scrollerRef?: ((ref: any) => any) | undefined
  scrollSeekConfiguration?: false | ScrollSeekConfiguration | undefined
  useWindowScroll?: boolean | undefined
}
/** The props of the list that the numbers need. */
export interface ListProps extends ScrollProps {
  alignToBottom?: boolean | undefined
  context?: unknown
  data?: readonly unknown[] | undefined
  defaultItemHeight?: number | undefined
  endReached?: ((index: number) => void) | undefined
  firstItemIndex?: number | undefined
  fixedGroupHeight?: number | undefined
  fixedItemHeight?: number | undefined
  followOutput?: FollowOutput | undefined
  groupCounts?: number[] | undefined
  groupIndices?: ((indices: number[]) => void) | undefined
  heightEstimates?: number[] | undefined
  initialItemCount?: number | undefined
  initialScrollTop?: number | undefined
  initialTopMostItemIndex?: IndexLocationWithAlign | number | undefined
  // biome-ignore lint/suspicious/noExplicitAny: each project has its own data
  itemsRendered?: ((items: ListItem<any>[]) => void) | undefined
  minOverscanItemCount?: number | { bottom: number; top: number } | undefined
  restoreStateFrom?: StateSnapshot | undefined
  // biome-ignore lint/suspicious/noExplicitAny: each project has its own context
  scrollIntoViewOnChange?: ((params: { context: any; scrollingInProgress: boolean; totalCount: number }) => ScrollIntoViewLocation | false | null | undefined) | undefined
  startReached?: ((index: number) => void) | undefined
  topItemCount?: number | undefined
  totalCount?: number | undefined
  totalListHeightChanged?: ((height: number) => void) | undefined
}

export type ListState = {
  bottom: number
  firstItemIndex: number
  items: ListItem<unknown>[]
  offsetBottom: number
  offsetTop: number
  topItems: ListItem<unknown>[]
  topListHeight: number
  totalCount: number
}
/** What the components draw. A new object when one of these changes. */
export type ListView<Props> = {
  alignPadding: number
  deviation: number
  fixedHeaderHeight: number
  headerHeight: number
  isFound: boolean
  isSeeking: boolean
  props: Props
  state: ListState
  totalHeight: number
}

// ---------- The page ----------
const zoomOf = (el: Element | null | undefined) => (el as { currentCSSZoom?: number } | null | undefined)?.currentCSSZoom ?? 1
const byZoom = (value: number, zoom: number) => (zoom === 1 ? value : Math.round(value * zoom * 64) / 64)
/** The size of an element in the pixels of the one above it. */
export const exactSize = (el: Element, field: 'height' | 'width', from = el.parentElement as Element | null) => byZoom(el.getBoundingClientRect()[field], 1 / zoomOf(from))
export const sizeOf = (el: Element, field: 'height' | 'width', from?: Element) => Math.round(exactSize(el, field, from))
type Target = HTMLElement | Window
const isWindow = (el: Target): el is Window => 'self' in el
const rootOf = (el: Target) => (isWindow(el) ? el.document.documentElement : el)
export const windowOf = (el: Target): Window & typeof globalThis => (isWindow(el) ? el : (el.ownerDocument.defaultView ?? window)) as Window & typeof globalThis
/** In a text from right to left, the browser counts the scroll with a minus. */
const signOf = (el: Target) => (windowOf(el).getComputedStyle(rootOf(el)).direction === 'rtl' ? -1 : 1)
/** Where a list is in the page or in the element that scrolls. */
export function rectOf(el: HTMLElement, parent: HTMLElement | undefined): WindowViewportInfo | undefined {
  if (!el.offsetParent) return
  const rect = el.getBoundingClientRect()
  const own = zoomOf(el)
  const from = parent?.getBoundingClientRect()
  const top = rect.top - (from?.top ?? 0)
  const zoom = parent ? zoomOf(parent) : 1
  const height = from ? from.height : windowOf(el).innerHeight
  return { listHeight: byZoom(rect.height, 1 / own), offsetTop: parent ? byZoom(top, 1 / zoom) + parent.scrollTop : top + windowOf(el).scrollY, visibleHeight: byZoom(height - Math.max(0, top), 1 / own), visibleWidth: byZoom(rect.width, 1 / own), zoomRatio: zoom / own }
}
const levels = ['debug', 'log', 'warn', 'error'] as const
/** A gap in the CSS, as a number. */
export function gapOf(name: string, value: string, log: (text: string, detail: unknown, level: LogLevel) => void): number {
  if (!value || value === 'normal') return 0
  if (!value.endsWith('px')) log(`${name} was not resolved to pixel value correctly`, value, LogLevel.WARN)
  return Number.parseInt(value, 10) || 0
}
const isPhone = () => typeof navigator !== 'undefined' && /iP(ad|od|hone)/i.test(navigator.userAgent) && /WebKit/i.test(navigator.userAgent)

/** A wait that stops while the list is not in the page, and goes on when it comes back. */
type Wait = { cancel: () => void; isOn: () => boolean; start: () => void; pause: (isPaused: boolean) => void }
type Direction = 'up' | 'down' | 'none'
const partOf = (value: number | { bottom: number; top: number } | undefined, side: 'bottom' | 'top') => (typeof value === 'object' ? (value[side] ?? 0) : (value ?? 0))
const overscanOf = (value: ScrollProps['overscan'], side: 'bottom' | 'top', direction: Direction) => {
  const isMain = (direction === 'up') === (side === 'top')
  return typeof value === 'object' ? (isMain ? value.main : value.reverse) : isMain ? (value ?? 0) : 0
}

/** What the list and the grid have in common: the element that scrolls, its state and what goes with it. */
export abstract class ScrollBox<Props extends ScrollProps, View> {
  abstract props: Props
  abstract view: View
  scrollTop = 0
  scrollHeight = 0
  viewportHeight = 0
  headerHeight = 0
  footerHeight = 0
  fixedHeaderHeight = 0
  fixedFooterHeight = 0
  deviation = 0
  range: [number, number] = [0, 0]
  /** The first and the last pixel that are drawn. */
  drawn: [number, number] = [0, 0]
  topListHeight = 0
  direction: Direction = 'down'
  private heading: Direction = 'down'
  /** How much the browser moved the scroll by itself, until it is used. */
  protected jump = 0
  isAtBottom = false
  isAtTop = true
  isMoving = false
  isSeeking = false
  canSeek = true
  velocity = 0
  seekRange: ListRange | undefined
  rect: WindowViewportInfo | undefined
  outer: ScrollContainerState | undefined
  /** The size of the viewport when a test gives it. */
  fake: number | undefined
  protected fakeItem: number | undefined
  protected target: Target | null = null
  protected isMounted = false
  protected actions: (() => void)[] = []
  private readonly waits: Wait[] = []
  private readonly watchers = new Set<() => void>()
  private smoothTop: number | null = null
  private heldBy = 0
  private steadyUntil = 0
  private isFirstTop = true
  private samples: [number, number] = [0, 0]
  private last = { isAtBottom: false, height: 0, top: 0, viewport: 0 }
  private hasLast = false
  /** Not in a page yet. */
  protected isNew = true
  private readonly tellBottom = this.wait(50, () => this.props.atBottomStateChange?.(this.isAtBottom))
  private readonly tellTop = this.wait(50, () => this.props.atTopStateChange?.(this.isAtTop))
  private readonly turn = this.wait(50, () => {
    this.direction = 'none'
  })
  private readonly stop = this.wait(100, () => this.move(false), true)
  private readonly sample = this.wait(100, () => {
    this.samples = [this.samples[1], this.scrollTop]
    if (this.isMoving) this.seek(this.samples[1] - this.samples[0])
  })
  private readonly arrive = this.wait(1000, () => this.reached())

  /** Draws again. */
  protected abstract settle(): void
  protected abstract smoothDone(): void
  protected abstract moved(isMoving: boolean): void
  /** The browser is no longer at the end, or is again. */
  protected abstract bottomChanged(reason: 'size' | 'viewport' | 'scroll'): void

  subscribe = (watcher: () => void): (() => void) => {
    this.watchers.add(watcher)
    return () => {
      this.watchers.delete(watcher)
    }
  }
  protected publish(view: View): void {
    this.view = view
    for (const watcher of [...this.watchers]) watcher()
  }
  log = (text: string, detail: unknown, level: LogLevel): void => {
    if (level >= ((globalThis as { VIRTUOSO_LOG_LEVEL?: LogLevel }).VIRTUOSO_LOG_LEVEL ?? this.props.logLevel ?? LogLevel.ERROR)) console[levels[level]](`react-virtuoso: ${text}`, detail)
  }
  protected wait(ms: number, run: () => void, isRunBack = false): Wait {
    let timer: ReturnType<typeof setTimeout> | undefined
    let isOn = false
    const end = () => {
      timer = undefined
      isOn = false
      run()
    }
    const go = () => {
      clearTimeout(timer)
      timer = isOn && this.isMounted ? setTimeout(end, ms) : undefined
    }
    const wait: Wait = {
      cancel: () => {
        isOn = false
        clearTimeout(timer)
      },
      isOn: () => isOn,
      start: () => {
        isOn = true
        go()
      },
      pause: (isPaused) => {
        if (isPaused) clearTimeout(timer)
        else if (isOn && isRunBack) end()
        else go()
      },
    }
    this.waits.push(wait)
    return wait
  }
  mount(): () => void {
    this.isMounted = true
    this.props.isScrolling?.(this.isMoving)
    if (this.isNew) {
      this.isNew = false
      this.tellBottom.start()
      this.tellTop.start()
    }
    for (const wait of this.waits) wait.pause(false)
    return () => {
      this.isMounted = false
      for (const wait of this.waits) wait.pause(true)
    }
  }
  /** After the page has what was drawn: the moves that need the new height. */
  committed(view: View): void {
    if (view !== this.view) return
    while (this.actions.length) {
      const actions = this.actions
      this.actions = []
      for (const action of actions) action()
    }
  }
  /** With nothing to draw, there is nothing to wait for. */
  protected after(action: () => void, isDrawn: boolean): void {
    if (isDrawn) this.actions.push(action)
    else action()
  }

  attach(target: Target): () => void {
    this.target = target
    this.props.scrollerRef?.(target)
    const onScroll = () => this.onScroll()
    this.measure()
    target.addEventListener('scroll', onScroll, { passive: true })
    if (this.smoothTop !== null) this.arrive.start()
    return () => {
      this.props.scrollerRef?.(null)
      target.removeEventListener('scroll', onScroll)
      this.arrive.cancel()
      this.target = null
    }
  }
  /** React draws at once, so the page does not show an empty place. */
  draw: (run: () => void) => void = (run) => run()
  private onScroll(): void {
    let top = 0
    this.draw(() => {
      top = this.measure()
    })
    const { target, smoothTop } = this
    if (smoothTop === null || !target) return
    const [height, viewport] = this.page(target)
    if (Math.abs(top - smoothTop) < 1 || top <= 0 || top === height - viewport) this.reached()
  }
  private reached(): void {
    this.smoothTop = null
    this.arrive.cancel()
    this.smoothDone()
  }
  /** The height of what scrolls, of what is seen and the place, as the browser says. */
  private page(target: Target): [number, number, number] {
    const root = rootOf(target)
    const x = this.props.horizontalDirection
    const isPage = isWindow(target)
    return [x ? root.scrollWidth : root.scrollHeight, isPage ? (x ? target.innerWidth : target.innerHeight) : x ? target.offsetWidth : target.offsetHeight, x ? signOf(target) * (isPage ? target.scrollX : target.scrollLeft) : isPage ? target.scrollY : target.scrollTop]
  }
  /** Reads the scroll of the page. */
  measure(): number {
    if (!this.target) return 0
    const [scrollHeight, viewportHeight, top] = this.page(this.target)
    this.onContainer({ scrollHeight, scrollTop: Math.max(top, 0), viewportHeight })
    return top
  }
  get isOutside(): boolean {
    return !!(this.props.useWindowScroll || this.props.customScrollParent)
  }
  onContainer(state: ScrollContainerState): void {
    if (this.isOutside) {
      this.outer = state
      this.fromOutside()
    } else this.setScroll(state)
  }
  onRect(rect: WindowViewportInfo): void {
    this.rect = rect
    this.fromOutside()
  }
  /** The scroll of the page, from the top of the list. */
  protected fromOutside(): void {
    const { outer, rect } = this
    if (!rect) return
    const zoom = rect.zoomRatio ?? 1
    if (outer) this.setScroll({ scrollHeight: rect.listHeight, scrollTop: Math.max(0, byZoom(outer.scrollTop - rect.offsetTop, zoom)), viewportHeight: byZoom(outer.viewportHeight, zoom) })
  }
  private setScroll({ scrollTop, scrollHeight, viewportHeight }: ScrollContainerState): void {
    const before = this.scrollTop
    // At the end, a list that gets shorter takes the scroll with it.
    if (Math.abs(scrollHeight - this.scrollHeight) >= 1.01) this.jump = scrollTop !== before && scrollHeight - scrollTop - viewportHeight < 1 ? before - scrollTop : 0
    this.scrollHeight = scrollHeight
    this.scrollTop = scrollTop
    if (this.isFirstTop) this.isFirstTop = false
    else if (scrollTop !== before) this.move(true)
    if (scrollTop !== before) {
      // A move that the list makes itself has the direction of the last one.
      if (performance.now() > this.steadyUntil) this.heading = scrollTop < before ? 'up' : 'down'
      this.direction = this.heading
    }
    if (!this.turn.isOn()) this.turn.start()
    if (!this.sample.isOn()) this.sample.start()
    this.checkEnds()
    this.settle()
  }
  private move(isMoving: boolean): void {
    if (isMoving) this.stop.start()
    if (this.isMoving === isMoving) return
    this.isMoving = isMoving
    this.props.isScrolling?.(isMoving)
    if (!isMoving) this.seek(0)
    this.moved(isMoving)
  }
  checkEnds(): void {
    const { scrollTop: top, scrollHeight: height, viewportHeight: viewport, last } = this
    const isAtTop = top <= (this.props.atTopThreshold ?? 0)
    if (isAtTop !== this.isAtTop) {
      this.isAtTop = isAtTop
      if (!this.tellTop.isOn()) this.tellTop.start()
    }
    const isAtBottom = top + viewport - height > -(this.props.atBottomThreshold ?? 4)
    const reason = height > last.height ? 'size' : viewport < last.viewport ? 'viewport' : 'scroll'
    const isNew = !this.hasLast || isAtBottom !== last.isAtBottom
    this.hasLast = true
    this.last = { isAtBottom, height, top, viewport }
    if (!isNew) return
    this.isAtBottom = isAtBottom
    if (!this.tellBottom.isOn()) this.tellBottom.start()
    this.bottomChanged(reason)
  }
  private seek(velocity: number): void {
    this.velocity = velocity
    const { scrollSeekConfiguration: seek } = this.props
    if (!seek || !this.canSeek) return
    const range = this.seekRange as ListRange
    const isSeeking = this.isSeeking ? !seek.exit(velocity, range) : seek.enter(velocity, range)
    if (this.isSeeking !== isSeeking) {
      this.isSeeking = isSeeking
      this.settle()
    }
    if (isSeeking) seek.change?.(velocity, range)
  }
  protected tellRange(range: ListRange): void {
    if (this.seekRange?.startIndex === range.startIndex && this.seekRange.endIndex === range.endIndex) return
    this.seekRange = range
    if (this.isSeeking && this.props.scrollSeekConfiguration) this.props.scrollSeekConfiguration.change?.(this.velocity, range)
    if (this.isMounted) this.props.rangeChanged?.(range)
  }
  /** Draws more only when what is seen comes out of what is drawn. */
  protected findRange(): boolean {
    const { deviation, headerHeight: header, fixedHeaderHeight: fixed, viewportHeight: viewport, scrollTop, props } = this
    if (!viewport && !this.isMounted) return false
    const place = scrollTop - deviation
    const free = Math.max(header - place, 0)
    const more = partOf(props.increaseViewportBy, 'top')
    const below = partOf(props.increaseViewportBy, 'bottom')
    const shift = header + fixed - deviation
    let direction: Direction = 'none'
    if (this.drawn[0] + shift > scrollTop + this.topListHeight + fixed - more) direction = 'up'
    if (this.drawn[1] + shift < scrollTop - free + viewport + below) direction = 'down'
    if (direction === 'none') return false
    const from = Math.max(place - header - overscanOf(props.overscan, 'top', direction) - more, 0)
    const to = place - free - fixed + viewport + overscanOf(props.overscan, 'bottom', direction) + below
    if (this.range[0] === from && this.range[1] === to) return false
    this.range = [from, to]
    return true
  }

  // ---------- Moves ----------
  scrollTo = (options: ScrollToOptions): void => {
    const { target } = this
    let { top, behavior } = options
    if (this.fake !== undefined && !this.isOutside) {
      if (top === undefined) return
      const height = Math.max(this.fullHeight(), this.fake)
      this.setScroll({ scrollHeight: height, scrollTop: Math.ceil(Math.max(Math.min(height - this.fake, top), 0)), viewportHeight: this.fake })
      if (behavior === 'smooth') this.smoothDone()
      return
    }
    if (!target || (!isWindow(target) && !(this.props.horizontalDirection ? target.offsetWidth : target.offsetHeight))) return
    if (top === undefined) {
      target.scrollTo(options)
      return
    }
    if (this.isOutside && this.rect) top = byZoom(top, 1 / (this.rect.zoomRatio ?? 1)) + this.rect.offsetTop
    const x = this.props.horizontalDirection
    const root = rootOf(target)
    const height = isWindow(target) ? Math.max(sizeOf(root, x ? 'width' : 'height'), x ? root.scrollWidth : root.scrollHeight) : x ? target.scrollWidth : target.scrollHeight
    const viewport = isWindow(target) ? (x ? target.innerWidth : target.innerHeight) : sizeOf(target, x ? 'width' : 'height', target)
    const now = this.page(target)[2]
    const goal = Math.ceil(Math.max(Math.min(height - viewport, top), 0))
    const isSmooth = behavior === 'smooth'
    if (Math.abs(viewport - height) < 1.01 || goal === now) {
      this.onContainer({ scrollHeight: height, scrollTop: now, viewportHeight: viewport })
      if (isSmooth) this.smoothDone()
      return
    }
    this.smoothTop = isSmooth ? goal : null
    if (isSmooth) this.arrive.start()
    target.scrollTo({ ...(behavior && { behavior }), ...(x ? { left: signOf(target) * goal } : { top: goal }) })
    if (!isSmooth) this.measure()
  }
  scrollBy = ({ top, behavior, ...options }: ScrollToOptions): void => {
    const { target } = this
    if (!target) {
      this.heldBy += top ?? 0
      return
    }
    this.steadyUntil = performance.now() + 200
    const by = top === undefined ? undefined : this.isOutside ? byZoom(top, 1 / (this.rect?.zoomRatio ?? 1)) : top
    target.scrollBy({ ...options, ...(behavior && { behavior }), ...(by !== undefined && (this.props.horizontalDirection ? { left: signOf(target) * by } : { top: by })) })
  }
  /** What was above grew or shrank, and what is seen stays in its place. */
  protected keepPlace(by: number): void {
    if (!by) return
    const { target } = this
    if (!target) {
      this.heldBy += by
      return
    }
    if (by < 0) {
      // At the end, the browser has already moved a list that got shorter.
      const [height, viewport, now] = this.page(target)
      const top = this.isOutside && this.rect ? byZoom(now - this.rect.offsetTop, this.rect.zoomRatio ?? 1) : now
      if (height - now - viewport < 1) by = Math.min(0, this.scrollTop + by - top)
    }
    if (by) this.scrollBy({ top: by, behavior: 'instant' })
    const [scrollHeight, viewportHeight, top] = this.page(target)
    const state = { scrollHeight, scrollTop: Math.max(top, 0), viewportHeight }
    if (this.isOutside) this.outer = state
    this.onContainer(state)
  }
  held(): void {
    const by = this.heldBy
    this.heldBy = 0
    if (by) this.scrollBy({ top: by })
  }
  protected abstract fullHeight(): number
}

// ---------- The heights ----------
type Run = { index: number; offset: number; size: number }
/**
 * The height of each item, by runs: from an item to the one before the next run, all have the same height.
 * An item that was not measured has the height of the first one that was.
 */
export class Heights {
  runs: Run[] = []
  gap = 0
  get isEmpty(): boolean {
    return !this.runs.length
  }
  get lastSize(): number {
    return this.runs.at(-1)?.size ?? 0
  }
  /** The place of the run that has an item. */
  at(index: number): number {
    let from = 0
    let to = this.runs.length - 1
    while (from < to) {
      const middle = (from + to + 1) >> 1
      if (this.runs[middle]!.index <= index) from = middle
      else to = middle - 1
    }
    return from
  }
  atOffset(offset: number): number {
    let from = 0
    let to = this.runs.length - 1
    while (from < to) {
      const middle = (from + to + 1) >> 1
      if (this.runs[middle]!.offset <= offset) from = middle
      else to = middle - 1
    }
    return from
  }
  sizeAt(index: number): number {
    return this.runs[this.at(index)]?.size ?? 0
  }
  offsetOf(index: number): number {
    const run = this.runs[this.at(index)]
    return run ? run.offset + (index - run.index) * (run.size + this.gap) : 0
  }
  /** The height of some items from the first one, without a gap after the last. */
  total(count: number): number {
    const run = this.runs.at(-1)
    if (!run) return 0
    const rest = count - run.index
    return run.offset + rest * run.size + (rest - 1) * this.gap
  }
  /** Gives a height to some items. Says if something changed. */
  set(start: number, end: number, size: number): boolean {
    const { runs } = this
    if (!runs.length) {
      runs.push({ index: 0, offset: 0, size })
      return true
    }
    const first = this.at(start)
    const last = this.at(end)
    if (first === last && runs[first]!.size === size) return false
    const next = this.at(end + 1)
    const isStart = runs[first]!.index === start
    const before = isStart ? runs[first - 1] : runs[first]
    const from = isStart ? first : first + 1
    const after = runs[next]!.size
    const added: Run[] = []
    if (before?.size !== size) added.push({ index: start, offset: 0, size })
    if (end !== Number.POSITIVE_INFINITY && after !== size) added.push({ index: end + 1, offset: 0, size: after })
    runs.splice(from, next - from + 1, ...added)
    this.place(from)
    return true
  }
  /** The offset of each run, from one that changed. */
  place(from = 0): void {
    for (let i = Math.max(from, 0); i < this.runs.length; i++) {
      const before = this.runs[i - 1]
      const run = this.runs[i]!
      run.offset = before ? before.offset + (run.index - before.index) * (before.size + this.gap) : 0
    }
  }
  put(runs: [number, number][]): void {
    this.runs = []
    for (const [index, size] of runs) {
      if (this.runs.at(-1)?.index === index) this.runs.pop()
      if (this.runs.at(-1)?.size !== size) this.runs.push({ index, offset: 0, size })
    }
    this.place()
  }
  ranges(): SizeRange[] {
    return this.runs.map(({ index, size }, i) => ({ endIndex: (this.runs[i + 1]?.index ?? Number.POSITIVE_INFINITY) - 1, size, startIndex: index }))
  }
}

const nothing = (totalCount = 0): ListState => ({ bottom: 0, firstItemIndex: 0, items: [], offsetBottom: 0, offsetTop: 0, topItems: [], topListHeight: 0, totalCount })
const isAtStart = (location: ListProps['initialTopMostItemIndex']) => {
  if (location === undefined || typeof location === 'number') return !location
  return 'index' in location && location.index === 0 && (location.align ?? 'start') === 'start' && !location.offset
}
const clampIndex = (location: ListProps['initialTopMostItemIndex'], count: number) => {
  const index = typeof location === 'object' ? ('index' in location ? location.index : 0) : (location ?? 0)
  return Math.max(0, Math.min(index === 'LAST' ? count - 1 : index, count - 1))
}
/** The place of the last number that is not over a limit, in numbers that grow. */
function lastAtMost(numbers: number[], limit: number): number {
  let from = 0
  let to = numbers.length - 1
  while (from < to) {
    const middle = (from + to + 1) >> 1
    if (numbers[middle]! <= limit) from = middle
    else to = middle - 1
  }
  return from
}
/** How many whole groups are in some items that came before the others. */
function groupsIn(count: number, starts: number[]): number {
  let items = 0
  let groups = 0
  while (items < count && groups < starts.length) {
    items += (starts[groups + 1] ?? Number.POSITIVE_INFINITY) - starts[groups]! - 1
    groups++
  }
  return groups - (items === count ? 0 : 1)
}
const seen = ({ itemBottom, itemTop, viewportTop, viewportBottom, locationParams: { align, behavior, ...rest } }: CalculateViewLocationParams): IndexLocationWithAlign | null => {
  const isAbove = itemTop < viewportTop
  return isAbove || itemBottom > viewportBottom ? { ...rest, align: align ?? (isAbove ? 'start' : 'end'), ...(behavior && { behavior }) } : null
}

export class ListBox<Props extends ListProps> extends ScrollBox<Props, ListView<Props>> {
  heights = new Heights()
  state: ListState
  view: ListView<Props>
  count = 0
  first = 0
  groups: number[] = []
  isFound: boolean
  private groupOffsets: number[] | undefined
  private isShown: boolean
  private isGoing = false
  private wasMeasured = false
  private hasItemSizes = false
  private isTracked: boolean
  private data: readonly unknown[] | undefined
  private isJumping = false
  private goal: IndexLocationWithAlign | number | undefined
  private isGoalSmooth = false
  private isStale = false
  private jumpEnds: (() => void)[] = []
  private onRefresh: (() => void) | null = null
  private isWatchingEnd = false
  private lastEnd: [number, unknown] | undefined
  private lastStart: number | undefined
  private fullSize = 0
  private wantsTop: number
  private readonly quiet = this.wait(150, () => this.endJump())
  private readonly late = this.wait(1200, () => this.endJump())
  private readonly watchEnd = this.wait(100, () => {
    this.isWatchingEnd = false
  })
  private readonly atStart = this.wait(200, () => {
    const { items, topItems } = this.state
    if (!items.length || items[0]!.originalIndex !== topItems.length || items[0]!.index === this.lastStart) return
    this.lastStart = items[0]!.index
    this.props.startReached?.(this.lastStart)
  })

  constructor(public props: Props) {
    super()
    const { restoreStateFrom: restored } = props
    this.wantsTop = props.initialScrollTop ?? 0
    this.goal = props.initialTopMostItemIndex ?? (restored && { index: 0, align: 'start', offset: restored.scrollTop })
    this.isShown = isAtStart(this.goal)
    this.isFound = this.isShown
    this.canSeek = this.isFound
    this.state = nothing()
    this.isTracked = props.fixedItemHeight === undefined
    this.take(props)
    if (restored) for (const { startIndex, endIndex, size } of restored.ranges) this.heights.set(startIndex, endIndex, size)
    this.view = this.snapshot()
    this.compute()
    this.view = this.snapshot()
    if (!this.heights.isEmpty || props.defaultItemHeight !== undefined) this.start()
  }

  /** An item that has a fixed height is not measured. */
  get isMeasuring(): boolean {
    return this.isTracked
  }
  get hasTop(): boolean {
    return this.groups.length ? !this.isNew && !this.heights.isEmpty : !!this.props.topItemCount
  }

  // ---------- What the project gives ----------
  update(props: Props): void {
    const before = this.props
    const { count, first, data } = this
    this.props = props
    let shift = this.take(props)
    if (first !== this.first && !this.heights.isEmpty) shift = this.shift(first - this.first)
    if (shift) this.after(() => this.keepPlace(shift), true)
    if (before.isScrolling !== props.isScrolling) props.isScrolling?.(this.isMoving)
    if (before.fixedItemHeight !== props.fixedItemHeight || before.defaultItemHeight !== props.defaultItemHeight) this.guess()
    if (before.atBottomThreshold !== props.atBottomThreshold || before.atTopThreshold !== props.atTopThreshold) this.checkEnds()
    const isNew = count !== this.count
    this.settle(true)
    if (isNew) this.follow()
    else if (props.followOutput && this.isShown) this.watch()
    if (props.scrollIntoViewOnChange && (isNew || data !== this.data) && this.isShown) {
      const location = props.scrollIntoViewOnChange({ context: props.context, scrollingInProgress: this.isJumping, totalCount: this.count })
      if (location) setTimeout(() => this.whenMeasured(() => this.scrollIntoView(location)))
    }
  }
  /** Reads the number of items and of groups. */
  private take(props: Props): number {
    const { heights } = this
    const hadOnlyGroups = this.groups.length > 0 && this.count === this.groups.length
    if (props.groupCounts) {
      let total = 0
      const groups = props.groupCounts.map((items) => {
        const start = total
        total += items + 1
        return start
      })
      if (groups.length !== this.groups.length || groups.some((start, i) => start !== this.groups[i])) {
        this.groups = groups
        if (this.isMounted) props.groupIndices?.(groups)
      }
      if (this.isTracked && !this.hasItemSizes && hadOnlyGroups && total > groups.length) heights.runs = []
      this.count = total
    } else {
      this.groups = this.groups.length ? [] : this.groups
      this.count = props.data ? props.data.length : (props.totalCount ?? 0)
    }
    this.data = props.data
    this.isTracked = (props.fixedItemHeight ?? this.fakeItem) === undefined
    this.first = props.firstItemIndex ?? 0
    if (this.first < 0) this.log("`firstItemIndex` prop should not be set to less than zero. If you don't know the total count, just use a very high value", { firstItemIndex: this.first }, LogLevel.ERROR)
    const last = heights.runs.at(-1)
    if (last && this.count < last.index) heights.set(this.count, Number.POSITIVE_INFINITY, last.size)
    this.groupOffsets = undefined
    this.guess()
    return 0
  }
  /** Before something is measured: the heights that the project knows. */
  private guess(): void {
    const { defaultItemHeight, fixedItemHeight = this.fakeItem, fixedGroupHeight, heightEstimates } = this.props
    const size = fixedItemHeight ?? defaultItemHeight
    const { heights, groups } = this
    if (groups.length && fixedGroupHeight !== undefined && size !== undefined && (heights.isEmpty || !this.isTracked)) this.setGroups(fixedGroupHeight, size)
    else if (!heights.isEmpty) return
    else if (heightEstimates?.length) heightEstimates.forEach((height, index) => heights.set(index, index, height))
    else if (size !== undefined && !(groups.length && fixedGroupHeight === undefined)) heights.set(0, Number.POSITIVE_INFINITY, size)
    else if (size !== undefined) heights.set(0, 0, size)
  }
  private setGroups(group: number, item: number): void {
    this.heights.put(this.groups.flatMap((start): [number, number][] => [[start, group], [start + 1, item]]))
  }
  /** Items came before the others, or left. Returns how much the rest went down. */
  private shift(items: number): number {
    const { heights, groups } = this
    const { runs, lastSize, gap } = heights
    const old = runs.map(({ index, size }): [number, number] => [index, size])
    if (items > 0) {
      const added = items + (groups.length ? groupsIn(items, groups) : 0)
      const next: [number, number][] = []
      let isPart = false
      if (groups.length) {
        let done = 0
        for (let i = 0; done < added && i < groups.length; i++) {
          next.push([groups[i]!, runs[0]!.size], [groups[i]! + 1, lastSize])
          done += (groups[i + 1] ?? Number.POSITIVE_INFINITY) - groups[i]!
        }
        isPart = done !== added
      } else next.push([0, lastSize])
      const from = isPart ? old.slice(1) : old
      heights.put([...next.filter(([index]) => index < (from[0]?.[0] ?? 0) + added), ...from.map(([index, size]): [number, number] => [index + added, size])])
      if (!groups.length) return added * (lastSize + gap)
      return heights.offsetOf(added)
    }
    let left = -items
    const before = this.oldGroups
    if (before.length) left += groupsIn(left, before)
    const by = heights.offsetOf(left)
    const kept = new Map<number, number>()
    if (groups.length && old.length > 1) kept.set(0, runs[0]!.size).set(1, heights.sizeAt(left + 1))
    for (const [index, size] of old) if (!(groups.length && index <= left)) kept.set(Math.max(0, index - left), size)
    if (!groups.length) kept.set(0, heights.sizeAt(left))
    heights.put([...kept].sort((a, b) => a[0] - b[0]))
    return -by
  }
  private get oldGroups(): number[] {
    return this.groups
  }

  // ---------- What the page says ----------
  /** The list was drawn or changed its height: the heights of the items that are different. */
  onItems(ranges: SizeRange[], gap: number, isMain: boolean): void {
    if (isMain) {
      this.measure()
      this.goToTop()
    }
    const { heights } = this
    if (gap !== heights.gap) {
      heights.gap = gap
      heights.place()
      this.groupOffsets = undefined
    }
    this.onSizes(ranges)
  }
  onSizes(ranges: SizeRange[]): void {
    const { heights, groups } = this
    let isNew = false
    if (groups.length && heights.isEmpty && ranges.length === 2) {
      this.setGroups(ranges[0]!.size, ranges[1]!.size)
      isNew = true
    } else for (const { startIndex, endIndex, size } of ranges) isNew = heights.set(startIndex, endIndex, size) || isNew
    if (ranges.length && this.count > groups.length) this.hasItemSizes = true
    if (isNew) this.groupOffsets = undefined
    const isDrawn = this.settle()
    if (!isNew) return
    this.after(() => this.refreshed(), isDrawn)
  }
  /** The heights changed, and what waited for that goes on. */
  private refreshed(): void {
    this.again()
    const { onRefresh } = this
    this.onRefresh = null
    onRefresh?.()
    this.start()
  }
  /** The place of the item that was asked for has changed. */
  private again(): void {
    if (!this.isJumping || this.goal === undefined) return
    if (this.isGoalSmooth) this.isStale = true
    else this.scrollToIndex(this.goal)
  }
  setSize(field: 'fixedFooterHeight' | 'fixedHeaderHeight' | 'footerHeight' | 'headerHeight' | 'viewportHeight', value: number): void {
    if (this[field] === value) return
    this[field] = value
    this.checkEnds()
    this.settle()
    // The page has the new height of the list only at the next frame.
    if (field === 'viewportHeight' || field === 'headerHeight') this.frame(() => this.again())
  }
  override onRect(rect: WindowViewportInfo): void {
    const before = this.rect?.offsetTop
    super.onRect(rect)
    // What is above the list was not known, or has another height.
    if (before !== rect.offsetTop) this.frame(() => this.again())
  }
  protected override fromOutside(): void {
    // One pixel more than the header, so that the first item is drawn and gives its height.
    if (this.rect) this.viewportHeight = Math.max(this.headerHeight + this.fixedHeaderHeight + 1, this.rect.visibleHeight)
    super.fromOutside()
  }

  /** For a test in a page without sizes. */
  pretend(viewportHeight: number, itemHeight: number): void {
    this.fake = viewportHeight
    this.fakeItem = itemHeight
    this.isTracked = false
    this.guess()
    if (this.isOutside) this.onRect({ listHeight: 0, offsetTop: 0, visibleHeight: viewportHeight, visibleWidth: 100 })
    else this.setSize('viewportHeight', viewportHeight)
    this.settle()
    this.start()
  }

  // ---------- What to draw ----------
  protected settle(isForced = false): boolean {
    const before = this.state
    this.compute()
    const { state } = this
    let by = 0
    if (state !== before) by = this.compensate(before, state)
    const view = this.snapshot()
    const old = this.view
    const isNew = isForced || (Object.keys(view) as (keyof typeof view)[]).some((key) => view[key] !== old[key])
    if (by) this.after(() => this.keepPlace(by), true)
    if (isNew) this.publish(view)
    if (state !== before) this.tell(state)
    if (view.totalHeight !== this.fullSize) {
      this.fullSize = view.totalHeight
      if (this.isMounted) this.props.totalListHeightChanged?.(view.totalHeight)
    }
    if (!this.isTracked) this.goToTop()
    return isNew
  }
  /** The first place of the scroll, once there is something to scroll. */
  private goToTop(): void {
    const top = this.wantsTop
    if (!top || !this.isMounted || !this.wasMeasured || this.state.items.length < 2) return
    this.wantsTop = 0
    this.frame(() => this.scrollTo({ top }))
  }
  private snapshot(): ListView<Props> {
    const { state, headerHeight, footerHeight, fixedFooterHeight, fixedHeaderHeight } = this
    const totalHeight = headerHeight + footerHeight + fixedFooterHeight + fixedHeaderHeight + state.offsetBottom + state.bottom
    return { alignPadding: this.props.alignToBottom ? Math.max(0, this.viewportHeight - totalHeight) : 0, deviation: this.deviation, fixedHeaderHeight, headerHeight, isFound: this.isFound, isSeeking: this.isSeeking, props: this.props, state, totalHeight }
  }
  protected fullHeight(): number {
    return this.view.totalHeight
  }
  private compute(): void {
    for (let round = 0; round < 10; round++) {
      const isMoved = this.findRange()
      const state = this.build()
      if (!state) return
      const isSame = isSameState(state, this.state)
      if (!isSame) this.state = state
      this.topListHeight = state.topListHeight
      this.drawn = [state.offsetTop, state.bottom]
      if (!isMoved && isSame) return
    }
  }
  private topIndexes(): [number, number] | undefined {
    const { groups, heights } = this
    if (!groups.length) return this.props.topItemCount ? [0, this.props.topItemCount - 1] : undefined
    if (heights.isEmpty) return [0, 0]
    this.groupOffsets ??= groups.map((start) => heights.offsetOf(start))
    const top = Math.max(this.scrollTop - this.headerHeight, 0)
    let from = 0
    let to = groups.length - 1
    while (from < to) {
      const middle = (from + to + 1) >> 1
      if (this.groupOffsets[middle]! <= top) from = middle
      else to = middle - 1
    }
    return [groups[from]!, groups[from]!]
  }
  private build(): ListState | null {
    const { count, heights, props, groups, data } = this
    const { gap, runs } = heights
    if (!count) return nothing()
    const item = (index: number, offset: number, size: number): Run & { data?: unknown } => ({ data: data?.[index], index, offset, size })
    const initial = props.initialItemCount ?? 0
    if (!this.wasMeasured && initial > 0 && (heights.isEmpty || !this.range[1])) {
      let items = initial
      for (const start of groups) {
        if (start - (items - initial) >= initial) break
        items++
      }
      const first = clampIndex(this.goal, data?.length ?? items)
      const length = data ? Math.max(0, Math.min(items, data.length - first)) : items
      return this.finish(Array.from({ length }, (_, i) => item(first + i, 0, 0)), [], length)
    }
    if (!this.range[0] && !this.range[1]) return nothing(count)
    if (heights.isEmpty) {
      // One item to measure, and its group.
      let index = clampIndex(this.goal, count)
      if (!groups.length) return this.finish([item(index, 0, 0)], [], count)
      if (count === groups.length) return this.finish([item(groups[0]!, 0, 0)], [], count)
      index = this.realIndex(Math.min(index, count - groups.length - 1))
      const group = groups[lastAtMost(groups, index)] ?? 0
      return this.finish([item(group, 0, 0), { ...item(index, 0, 0) }], [], count)
    }
    this.wasMeasured = true
    const tops: ReturnType<typeof item>[] = []
    const pinned = this.topIndexes()
    if (pinned) {
      let offset = 0
      for (let index = pinned[0]; index <= pinned[1]; index++) {
        const size = heights.sizeAt(index)
        tops.push(item(index, offset, size))
        offset += size
      }
    }
    if (!this.isShown) return this.finish([], tops, count)
    const least = pinned ? pinned[1] + 1 : 0
    const [top, bottom] = this.range
    const from = least ? Math.max(top, runs[heights.at(least)]!.offset) : top
    const items: ReturnType<typeof item>[] = []
    for (let i = heights.atOffset(from); i < runs.length; i++) {
      const run = runs[i]!
      const step = run.size + gap
      let index = run.index
      if (run.offset < top && step > 0) index += Math.floor((top - run.offset + gap) / step)
      index = Math.max(index, least)
      let offset = run.offset + (index - run.index) * step
      const last = Math.min((runs[i + 1]?.index ?? Number.POSITIVE_INFINITY) - 1, count - 1)
      for (; index <= last && offset < bottom; index++) {
        items.push(item(index, offset, run.size))
        offset += step
      }
      if (offset >= bottom || run.offset > bottom) break
    }
    if (!items.length && !(from <= bottom)) return null
    const { minOverscanItemCount: least2 } = props
    const above = Math.min(partOf(least2, 'top'), (items[0]?.index ?? least) - least)
    const below = Math.min(partOf(least2, 'bottom'), count - 1 - (items.at(-1)?.index ?? count))
    if (items.length && above > 0) {
      let { index, offset } = items[0]!
      const more: typeof items = []
      for (let i = 0; i < above; i++) {
        const size = heights.sizeAt(--index)
        offset -= size + gap
        more.unshift(item(index, offset, size))
      }
      items.unshift(...more)
    }
    if (items.length && below > 0) {
      const last = items.at(-1)!
      let offset = last.offset + last.size + gap
      for (let index = last.index + 1; index <= last.index + below; index++) {
        const size = heights.sizeAt(index)
        items.push(item(index, offset, size))
        offset += size + gap
      }
    }
    return this.finish(items, tops, count)
  }
  private finish(items: (Run & { data?: unknown })[], tops: (Run & { data?: unknown })[], count: number): ListState {
    const last = items.at(-1)
    const bottom = last ? last.offset + last.size : 0
    return { bottom, firstItemIndex: this.first, items: this.named(items), offsetBottom: this.heights.isEmpty ? -bottom + 0 : this.heights.total(count) - bottom, offsetTop: items[0]?.offset ?? 0, topItems: this.named(tops), topListHeight: tops.reduce((sum, { size }) => sum + size, 0), totalCount: count }
  }
  /** The number that the project gave to each one, and its group. */
  private named(items: (Run & { data?: unknown })[]): ListItem<unknown>[] {
    const { first, groups } = this
    if (!groups.length) return items.map((item) => ({ ...item, index: item.index + first, originalIndex: item.index }))
    let group = items.length ? lastAtMost(groups, items[0]!.index) : 0
    return items.map(({ index, data, offset, size }) => {
      while (groups[group + 1]! <= index) group++
      return index === groups[group] ? { data, index: group, offset, originalIndex: index, size, type: 'group' } : { data, groupIndex: group, index: index - (group + 1) + first, offset, originalIndex: index, size }
    })
  }
  /** The list was drawn with other heights above what is seen: while it goes up, what is seen stays. */
  private compensate(before: ListState, state: ListState): number {
    if (before.totalCount !== state.totalCount || !before.items.length || !state.items.length || (!before.items[0]!.originalIndex && !state.items[0]!.originalIndex)) return 0
    let by = state.bottom + state.offsetBottom - before.bottom - before.offsetBottom
    if (!by) return 0
    by += this.jump
    this.jump = 0
    if (!by || this.isJumping || !this.scrollTop || this.direction !== 'up') return 0
    if (!this.isMoving || !isPhone()) return by
    // Safari on a phone loses the speed of the finger if something else moves the page.
    this.deviation -= by
    return 0
  }
  protected moved(isMoving: boolean): void {
    if (isMoving || !this.deviation) return
    const by = -this.deviation
    this.deviation = 0
    this.after(() => this.keepPlace(by), this.settle())
  }
  private tell(state: ListState): void {
    const { items } = state
    const { props } = this
    if (this.isMounted) props.itemsRendered?.(items)
    if (!items.length) return
    let from = 0
    let to = items.length - 1
    while (items[from]!.type === 'group' && from < to) from++
    while (items[to]!.type === 'group' && to > from) to--
    this.tellRange({ endIndex: items[to]!.index, startIndex: items[from]!.index })
    if (!this.atStart.isOn()) this.atStart.start()
    const last = items.at(-1)!
    if (last.originalIndex !== this.count - 1) return
    const index = this.count - 1 - (last.type === 'group' ? last.index + 1 : (last.groupIndex ?? -1) + 1)
    if (this.lastEnd?.[0] === index && this.lastEnd[1] === this.data) return
    this.lastEnd = [index, this.data]
    if (index >= 0 && this.isMounted) props.endReached?.(index)
  }

  // ---------- Where to go ----------
  private frame(run: () => void): void {
    ;(this.target ? windowOf(this.target) : globalThis).requestAnimationFrame(run)
  }
  /** The first item that the project asked for, after something was measured. */
  private start(): void {
    if (this.isGoing || (this.isShown && this.isFound) || typeof requestAnimationFrame === 'undefined') return
    this.isGoing = true
    const go = () => {
      if (!this.isMounted) {
        this.isGoing = false
        return
      }
      if (!this.target && this.fake === undefined) return this.frame(go)
      const location = this.goal ?? 0
      this.jumpEnds.push(() => {
        this.isFound = true
        const isSmooth = typeof location === 'object' && location.behavior === 'smooth' && this.isMoving
        this.canSeek = !isSmooth
        this.settle()
      })
      this.scrollToIndex(location)
      this.isShown = true
      this.settle()
    }
    this.frame(go)
  }
  override mount(): () => void {
    const unmount = super.mount()
    if (this.groups.length) this.props.groupIndices?.(this.groups)
    if (!this.isShown && !this.heights.isEmpty) this.start()
    if (this.props.followOutput && this.isShown) this.watch()
    return unmount
  }
  private realIndex(index: number): number {
    let groups = 0
    while (this.groups[groups]! <= index + groups) groups++
    return index + groups
  }
  private indexOf(location: { groupIndex: number } | { index: number | 'LAST' }): number {
    if ('groupIndex' in location && location.groupIndex !== undefined) return this.groups[location.groupIndex]! + 1
    const last = this.count - 1
    const { index } = location as { index: number | 'LAST' }
    return Math.max(0, Math.min(this.realIndex(index === 'LAST' ? last : index), last))
  }
  scrollToIndex = (place: IndexLocationWithAlign | number): void => {
    const location: IndexLocationWithAlign = typeof place === 'number' ? { index: place } : place
    const { heights } = this
    const index = this.indexOf(location)
    let top = heights.offsetOf(index) + this.headerHeight
    // In a page, the list may be seen in part now and in full there.
    const viewport = this.isOutside && this.outer ? byZoom(this.outer.viewportHeight, this.rect?.zoomRatio ?? 1) : this.viewportHeight
    const end = this.fixedHeaderHeight + heights.sizeAt(index) - viewport + this.fixedFooterHeight
    if (location.align === 'end') top += end + (index === this.count - 1 ? this.footerHeight : 0)
    else if (location.align === 'center') top += end / 2
    else top -= this.topListHeight
    top += location.offset ?? 0
    const behavior = location.behavior ?? 'auto'
    this.quiet.cancel()
    this.goal = location
    this.isJumping = true
    this.isStale = false
    this.isGoalSmooth = behavior === 'smooth'
    if (!this.isGoalSmooth) this.quiet.start()
    this.late.start()
    this.scrollTo({ behavior, top })
  }
  protected smoothDone(): void {
    if (!this.isJumping || !this.isGoalSmooth) return
    if (this.isStale && this.goal !== undefined) this.scrollToIndex(this.goal)
    else this.endJump()
  }
  private endJump(): void {
    this.quiet.cancel()
    this.late.cancel()
    this.isJumping = false
    const ends = this.jumpEnds
    this.jumpEnds = []
    for (const end of ends) end()
  }
  scrollIntoView = (place: ScrollIntoViewLocation | number): void => {
    const { calculateViewLocation = seen, done, ...location } = typeof place === 'number' ? { index: place } : place
    const index = this.indexOf(location as { index: number })
    const itemTop = this.heights.offsetOf(index) + this.headerHeight + this.fixedHeaderHeight
    const to = calculateViewLocation({ itemBottom: itemTop + this.heights.sizeAt(index), itemTop, locationParams: location as CalculateViewLocationParams['locationParams'], viewportBottom: this.scrollTop + this.viewportHeight - this.fixedFooterHeight, viewportTop: this.scrollTop + this.fixedHeaderHeight })
    if (to === null) {
      done?.()
      return
    }
    if (done) this.jumpEnds.push(done)
    this.scrollToIndex(to)
  }
  autoscrollToBottom = (): void => {
    if (this.props.followOutput) this.watch()
  }
  getState = (tell: StateCallback): void => {
    const { outer, rect } = this
    const top = this.isOutside && outer && rect ? byZoom(outer.scrollTop - rect.offsetTop, rect.zoomRatio ?? 1) : this.scrollTop
    tell({ ranges: this.heights.ranges(), scrollTop: top - this.headerHeight })
  }

  // ---------- The end of a chat ----------
  private toEnd(behavior: 'auto' | 'smooth'): void {
    this.scrollToIndex({ align: 'end', behavior, index: 'LAST' })
  }
  /** A new item has its height only after it is drawn. */
  private whenMeasured(run: () => void): void {
    if (this.isTracked) this.onRefresh = run
    else this.frame(run)
  }
  private follow(): void {
    const { followOutput } = this.props
    if (!followOutput || !this.isShown) return
    const isAtEnd = this.isAtBottom || this.isJumping
    const answer = typeof followOutput === 'function' ? followOutput(isAtEnd) : isAtEnd && followOutput
    if (!answer) return
    const go = () => this.toEnd(answer === 'smooth' ? 'smooth' : 'auto')
    // An item that is not drawn has no measure to wait for.
    if (this.state.items.at(-1)?.originalIndex === this.count - 1) this.whenMeasured(go)
    else this.after(go, true)
  }
  /** For a moment, an item that grows takes the end with it. */
  private watch(): void {
    this.isWatchingEnd = true
    this.watchEnd.start()
  }
  protected bottomChanged(reason: 'size' | 'viewport' | 'scroll'): void {
    const isWatching = this.isWatchingEnd
    this.isWatchingEnd = false
    if (this.isAtBottom || !this.props.followOutput) return
    if (reason === 'viewport' || (reason === 'size' && isWatching && !this.onRefresh)) this.after(() => this.toEnd('auto'), false)
  }
}
function isSameState(a: ListState, b: ListState): boolean {
  const isSame = (list: ListItem<unknown>[], other: ListItem<unknown>[]) => list.length === other.length && list.every((item, i) => item.originalIndex === other[i]!.originalIndex && item.index === other[i]!.index && item.offset === other[i]!.offset && item.size === other[i]!.size && item.data === other[i]!.data && item.type === other[i]!.type && (item as RecordItem<unknown>).groupIndex === (other[i] as RecordItem<unknown>).groupIndex)
  return a.bottom === b.bottom && a.offsetBottom === b.offsetBottom && a.offsetTop === b.offsetTop && a.totalCount === b.totalCount && a.firstItemIndex === b.firstItemIndex && a.topListHeight === b.topListHeight && isSame(a.items, b.items) && isSame(a.topItems, b.topItems)
}

// ---------- The grid ----------
export interface ElementDimensions {
  height: number
  width: number
}
export interface Gap {
  column: number
  row: number
}
export interface GridStateSnapshot {
  gap: Gap
  item: ElementDimensions
  scrollTop: number
  viewport: ElementDimensions
}
export type GridIndexLocation = FlatIndexLocationWithAlign | number
export interface GridItem<Data> {
  data?: Data | undefined
  index: number
}
export interface GridProps extends ScrollProps {
  data?: readonly unknown[] | undefined
  endReached?: ((index: number) => void) | undefined
  initialItemCount?: number | undefined
  initialTopMostItemIndex?: GridIndexLocation | undefined
  readyStateChanged?: ((ready: boolean) => void) | undefined
  restoreStateFrom?: GridStateSnapshot | null | undefined
  startReached?: ((index: number) => void) | undefined
  stateChanged?: ((state: GridStateSnapshot) => void) | undefined
  totalCount?: number | undefined
}
export type GridState = { bottom: number; itemHeight: number; items: GridItem<unknown>[]; itemWidth: number; offsetBottom: number; offsetTop: number }
export type GridView<Props> = { isSeeking: boolean; props: Props; state: GridState; totalHeight: number }

const emptyGrid: GridState = { bottom: 0, itemHeight: 0, items: [], itemWidth: 0, offsetBottom: 0, offsetTop: 0 }
const isSameSize = (a: ElementDimensions, b: ElementDimensions) => a.height === b.height && a.width === b.width

/** Items with the same size, in as many columns as they fit. */
export class GridBox<Props extends GridProps> extends ScrollBox<Props, GridView<Props>> {
  view: GridView<Props>
  state = emptyGrid
  count: number
  private viewport: ElementDimensions = { height: 0, width: 0 }
  private item: ElementDimensions = { height: 0, width: 0 }
  private gap: Gap = { column: 0, row: 0 }
  private isShown = true
  private isGoing = false
  private isRestoring = false
  private isReady = false
  private hasMoved = false
  private hasStarted = false
  private first: number
  private lastState = ''
  private lastEnd: [number, unknown] | undefined
  private onTop: (() => void) | undefined
  private nextRange: ListRange | undefined
  private readonly sayRange = this.wait(0, () => this.nextRange && this.tellRange(this.nextRange))

  constructor(public props: Props) {
    super()
    this.first = props.restoreStateFrom?.scrollTop ? 0 : (props.initialItemCount ?? 0)
    this.count = props.data ? props.data.length : (props.totalCount ?? 0)
    this.compute()
    this.lastState = JSON.stringify(this.snapshot())
    this.view = this.look()
  }
  update(props: Props): void {
    const before = this.props
    this.props = props
    this.count = props.data ? props.data.length : (props.totalCount ?? 0)
    if (before.isScrolling !== props.isScrolling) props.isScrolling?.(this.isMoving)
    if (before.readyStateChanged !== props.readyStateChanged) props.readyStateChanged?.(this.isReady)
    this.settle(true)
  }
  override mount(): () => void {
    const unmount = super.mount()
    this.props.readyStateChanged?.(this.isReady)
    const { restoreStateFrom: restored, initialTopMostItemIndex } = this.props
    if (!this.isGoing && !restored && !isAtStart(initialTopMostItemIndex)) this.isShown = false
    if (restored && !this.isGoing) {
      this.isGoing = true
      this.viewport = restored.viewport
      this.viewportHeight = restored.viewport.height
      this.item = restored.item
      this.gap = restored.gap
      if (restored.scrollTop > 0) {
        // Drawn where it was, so that the page is high enough to go there.
        this.isRestoring = true
        this.scrollTop = restored.scrollTop
        const go = () => {
          if (!this.isMounted) return
          if (this.isOutside && !this.rect) requestAnimationFrame(go)
          else {
            this.isRestoring = false
            this.scrollTo({ top: restored.scrollTop })
          }
        }
        this.after(go, true)
      }
    }
    this.settle()
    return unmount
  }
  private snapshot(): GridStateSnapshot {
    return { gap: this.gap, item: this.item, scrollTop: this.scrollTop, viewport: this.viewport }
  }
  private look(): GridView<Props> {
    return { isSeeking: this.isSeeking, props: this.props, state: this.state, totalHeight: this.state.bottom + this.state.offsetBottom }
  }
  protected fullHeight(): number {
    return this.view.totalHeight
  }
  setViewport(viewport: ElementDimensions): void {
    if (isSameSize(viewport, this.viewport)) return
    this.viewport = viewport
    this.viewportHeight = viewport.height
    this.checkEnds()
    this.settle()
  }
  protected override fromOutside(): void {
    if (this.isRestoring) return
    if (this.rect) this.setViewport({ height: this.rect.visibleHeight, width: this.rect.visibleWidth })
    super.fromOutside()
  }
  setSize(field: 'footerHeight' | 'headerHeight', value: number): void {
    if (this[field] === value) return
    this[field] = value
    this.settle()
  }
  onItems(item: ElementDimensions | undefined, gap: Gap): void {
    if (item && !isSameSize(item, this.item)) this.item = item
    if (gap.column !== this.gap.column || gap.row !== this.gap.row) this.gap = gap
    this.settle()
  }
  pretend(viewport: ElementDimensions, item: ElementDimensions): void {
    this.item = item
    if (this.isOutside) this.onRect({ listHeight: 0, offsetTop: 0, visibleHeight: viewport.height, visibleWidth: viewport.width })
    else this.setViewport(viewport)
    this.settle()
  }

  // ---------- What to draw ----------
  private columns(): number {
    return Math.max(1, Math.floor((this.viewport.width + this.gap.column) / (Math.floor(this.item.width) + this.gap.column)))
  }
  private offsetOf(index: number): number {
    const rows = Math.floor(index / this.columns())
    const top = rows * this.item.height + Math.max(0, rows - 1) * this.gap.row
    return top > 0 ? top + this.gap.row : top
  }
  private build(): GridState {
    const { count, first, item, viewport, props } = this
    const { row } = this.gap
    const some = (from: number, to: number) => Array.from({ length: to - from + 1 }, (_, i) => ({ data: props.data?.[from + i], index: from + i }))
    if (!first && (!count || !viewport.width)) return emptyGrid
    if (!item.width) {
      const from = clampIndex(props.initialTopMostItemIndex, count)
      return { ...emptyGrid, items: some(from, from + Math.max(first - 1, 0)) }
    }
    const columns = this.columns()
    const [top, bottom] = this.range
    let from = 0
    let to = -1
    if (this.isShown) {
      if (!top && !bottom && first) to = first - 1
      else {
        to = Math.min(count - 1, Math.max(columns * Math.ceil((bottom + row) / (item.height + row)) - 1, columns - 1))
        from = Math.min(to, Math.max(0, columns * Math.floor((top + row) / (item.height + row))))
      }
    }
    const items = some(from, to)
    const hasItems = items.length > 0 && !!item.height
    const end = hasItems ? this.offsetOf(to) + item.height : 0
    const rows = Math.ceil(count / columns)
    return { bottom: end, itemHeight: item.height, items, itemWidth: item.width, offsetBottom: rows * item.height + (rows - 1) * row - end, offsetTop: hasItems ? this.offsetOf(from) : 0 }
  }
  private compute(): void {
    for (let round = 0; round < 10; round++) {
      const isMoved = this.findRange()
      const state = this.build()
      const old = this.state
      const isSame = (['bottom', 'itemHeight', 'itemWidth', 'offsetBottom', 'offsetTop'] as const).every((key) => state[key] === old[key]) && state.items.length === old.items.length && state.items.every((item, i) => item.index === old.items[i]!.index && item.data === old.items[i]!.data)
      if (!isSame) this.state = state
      if (state.items.length && this.item.height && this.viewport.height) this.drawn = [state.offsetTop, state.bottom]
      if (!isMoved && isSame) return
    }
  }
  protected settle(isForced = false): void {
    if (this.scrollTop) this.hasMoved = true
    if (this.isMounted && !this.isShown && !this.isGoing && this.viewport.height && this.item.height) this.start()
    this.compute()
    const view = this.look()
    const old = this.view
    if (isForced || (Object.keys(view) as (keyof typeof view)[]).some((key) => view[key] !== old[key])) this.publish(view)
    this.tell(view.state)
  }
  private tell(state: GridState): void {
    if (!this.isMounted) return
    const { props, count } = this
    const { items } = state
    const now = JSON.stringify(this.snapshot())
    if (now !== this.lastState) {
      this.lastState = now
      props.stateChanged?.(this.snapshot())
    }
    if (!this.isReady && state.itemHeight > 0 && state.itemWidth > 0) {
      this.isReady = true
      props.readyStateChanged?.(true)
    }
    if (!items.length) return
    const last = items.at(-1)!.index
    const isWhole = state.bottom > 0 && state.itemHeight > 0 && !state.offsetBottom && items.length === count
    if (last === count - 1 && (this.hasMoved || isWhole) && !(this.lastEnd?.[0] === last && this.lastEnd[1] === props.data)) {
      this.lastEnd = [last, props.data]
      props.endReached?.(last)
    }
    if (!items[0]!.index && !this.hasStarted) {
      this.hasStarted = true
      props.startReached?.(0)
    }
    if (this.isRestoring) return
    this.nextRange = { endIndex: last, startIndex: items[0]!.index }
    if (!this.sayRange.isOn()) this.sayRange.start()
  }

  // ---------- Where to go ----------
  private start(): void {
    const { initialTopMostItemIndex: location } = this.props
    this.isGoing = true
    if (location === undefined) {
      this.isShown = true
      return
    }
    const go = () => {
      if (!this.target) return
      this.scrollToIndex(location)
      if (!this.isShown) this.onContainer({ scrollHeight: this.fullHeight(), scrollTop: this.scrollTop, viewportHeight: this.viewportHeight })
    }
    this.onTop = () => {
      this.drawn = [0, 0]
      this.isShown = true
    }
    ;(this.target ? windowOf(this.target) : globalThis).requestAnimationFrame(go)
  }
  override onContainer(state: ScrollContainerState): void {
    if (this.isRestoring) return
    const { onTop } = this
    this.onTop = undefined
    onTop?.()
    super.onContainer(state)
  }
  scrollToIndex = (place: GridIndexLocation): void => {
    const { align, behavior = 'auto', index, offset } = typeof place === 'number' ? { index: place } as FlatIndexLocationWithAlign : place
    const last = this.count - 1
    const rest = this.viewport.height - this.item.height
    let top = this.offsetOf(Math.max(0, Math.min(last, index === 'LAST' ? last : index)))
    if (align === 'end') top = Math.round(top - rest)
    else if (align === 'center') top = Math.round(top - rest / 2)
    this.scrollTo({ behavior, top: top + (offset ?? 0) })
  }
  protected smoothDone(): void {}
  protected moved(): void {}
  protected bottomChanged(): void {}
}
