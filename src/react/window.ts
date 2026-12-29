// Long lists and grids that draw only what is in view, with the names, the props and the HTML of react-window 2.
import {
  type CSSProperties,
  type ComponentProps,
  type ComponentType,
  createElement,
  Fragment,
  type HTMLAttributes,
  type JSX,
  type Key,
  memo,
  type ReactElement,
  type ReactNode,
  type Ref,
  type RefObject,
  useCallback,
  useEffect,
  useImperativeHandle,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
} from 'react'

export type Align = 'auto' | 'center' | 'end' | 'smart' | 'start'
type Behavior = 'auto' | 'instant' | 'smooth'
type Tag = keyof JSX.IntrinsicElements
type Size = { height: number; width: number }
type Range = { startIndex: number; stopIndex: number }
type Scroller = 'window' | HTMLElement | null
/** A prop that the list gives to each row cannot be in rowProps. */
type Without<Props, Names> = { [Name in keyof Props]: Name extends Names ? never : Props[Name] }

export type DynamicRowHeight = {
  getAverageRowHeight(): number
  getRowHeight(index: number): number | undefined
  setRowHeight(index: number, size: number): void
  observeRowElements: (elements: Element[] | NodeListOf<Element>) => () => void
}
export interface ListImperativeAPI {
  get element(): HTMLDivElement | null
  scrollToRow: (config: { align?: Align; behavior?: Behavior; index: number }) => void
}
export type ListProps<RowProps extends object, TagName extends Tag = 'div'> = Omit<HTMLAttributes<HTMLDivElement>, 'onResize'> & {
  children?: ReactNode
  className?: string
  /** The height for the HTML of the server. */
  defaultHeight?: number
  /** Where it starts. Not with scrollElement. */
  defaultScrollOffset?: number
  listRef?: Ref<ListImperativeAPI>
  onResize?: (size: Size, prevSize: Size) => void
  onRowsRendered?: (visibleRows: Range, allRows: Range) => void
  /** How many rows to draw out of the view, on each side. */
  overscanCount?: number
  rowComponent: (props: { ariaAttributes: { 'aria-posinset': number; 'aria-setsize': number; role: 'listitem' }; index: number; style: CSSProperties } & RowProps) => ReactElement | null
  rowCount: number
  /** Pixels, a percentage of the list, a function, or useDynamicRowHeight(). */
  rowHeight: number | string | ((index: number, cellProps: RowProps) => number) | DynamicRowHeight
  rowKey?: (index: number, data: RowProps) => Key
  rowProps: Without<RowProps, 'ariaAttributes' | 'index' | 'style'>
  /** What scrolls, when it is not the list itself. null: it is not there yet. */
  scrollElement?: Scroller
  style?: CSSProperties
  tagName?: TagName
}
export type RowComponentProps<RowProps extends object = object> = ComponentProps<ListProps<RowProps>['rowComponent']>

export interface GridImperativeAPI {
  get element(): HTMLDivElement | null
  scrollToCell: (config: { behavior?: Behavior; columnAlign?: Align; columnIndex: number; rowAlign?: Align; rowIndex: number }) => void
  scrollToColumn: (config: { align?: Align; behavior?: Behavior; index: number }) => void
  scrollToRow: (config: { align?: Align; behavior?: Behavior; index: number }) => void
}
type Cells = { columnStartIndex: number; columnStopIndex: number; rowStartIndex: number; rowStopIndex: number }
export type GridProps<CellProps extends object, TagName extends Tag = 'div'> = Omit<HTMLAttributes<HTMLDivElement>, 'onResize'> & {
  cellComponent: (props: { ariaAttributes: { 'aria-colindex': number; role: 'gridcell' }; columnIndex: number; rowIndex: number; style: CSSProperties } & CellProps) => ReactElement | null
  cellProps: Without<CellProps, 'ariaAttributes' | 'columnIndex' | 'rowIndex' | 'style'>
  children?: ReactNode
  className?: string
  columnCount: number
  columnKey?: (args: { columnIndex: number; data: CellProps; rowIndex: number }) => Key
  columnWidth: number | string | ((index: number, cellProps: CellProps) => number)
  defaultHeight?: number
  defaultScrollLeft?: number
  defaultScrollTop?: number
  defaultWidth?: number
  dir?: 'ltr' | 'rtl'
  gridRef?: Ref<GridImperativeAPI>
  onCellsRendered?: (visibleCells: Cells, allCells: Cells) => void
  onResize?: (size: Size, prevSize: Size) => void
  overscanCount?: number
  rowCount: number
  rowHeight: number | string | ((index: number, cellProps: CellProps) => number)
  rowKey?: (args: { data: CellProps; rowIndex: number }) => Key
  scrollElement?: Scroller
  style?: CSSProperties
  tagName?: TagName
}
export type CellComponentProps<CellProps extends object = object> = ComponentProps<GridProps<CellProps>['cellComponent']>

export type VirtualItem = { index: number; offset: number; size: number }
export type Virtualizer = {
  items: VirtualItem[]
  measureElement: (element: Element | null) => void
  scrollToIndex: (options: { align?: Align; behavior?: ScrollBehavior; index: number }) => void
  totalSize: number
  visibleRange: Range
}
export type VirtualizerOptions = {
  count: number
  defaultScrollOffset?: number
  defaultSize?: number
  dir?: 'ltr' | 'rtl'
  direction?: 'horizontal' | 'vertical'
  element: HTMLElement | null
  itemSize: number | string | ((index: number) => number) | DynamicRowHeight
  onItemsRendered?: (visibleItems: Range, allItems: Range) => void
  overscanCount?: number
  scrollElement?: Scroller
}

const useBeforePaint = typeof window === 'undefined' ? useEffect : useLayoutEffect
const viewOf = (el: Element | null | undefined): Window & typeof globalThis => (el?.ownerDocument.defaultView ?? window) as Window & typeof globalThis
const isWindow = (target: Element | Window): target is Window => (target as Window).window === target
/** Whether React is taking the HTML of the server. */
const useIsHydrating = (): boolean => useSyncExternalStore(() => () => {}, () => false, () => true)

/** One function for the whole life of the component, which runs the last one given. */
function useLast<Args extends unknown[], Answer>(run: (...args: Args) => Answer): (...args: Args) => Answer {
  const last = useRef(run)
  useBeforePaint(() => void (last.current = run), [run])
  return useCallback((...args) => last.current(...args), [])
}

function isSame(a: object | undefined, b: object | undefined): boolean {
  if (a === b) return true
  if (!a || !b) return false
  const names = Object.keys(a)
  return names.length === Object.keys(b).length && names.every((name) => Object.hasOwn(b, name) && Object.is((a as Record<string, unknown>)[name], (b as Record<string, unknown>)[name]))
}
/** The object of before while its content is the same, so that { … } in the JSX does not draw every row again. */
function useSame<Value extends object>(value: Value): Value {
  const [kept, keep] = useState(value)
  if (isSame(kept, value)) return kept
  keep(value)
  return value
}
type Drawn = { ariaAttributes: object; style: object }
const isSameItem = ({ ariaAttributes: ariaA, style: styleA, ...a }: Drawn, { ariaAttributes: ariaB, style: styleB, ...b }: Drawn): boolean => isSame(ariaA, ariaB) && isSame(styleA, styleB) && isSame(a, b)
const useItem = (component: unknown): ComponentType<Record<string, unknown>> => useMemo(() => memo(component as ComponentType<Drawn>, isSameItem) as unknown as ComponentType<Record<string, unknown>>, [component])

/** The place and the size of each item. The sizes of a function are asked only up to the item that is needed. */
class Places {
  readonly count: number
  /** When all have the same. */
  readonly each: number | undefined
  private readonly sizeOf: (index: number) => number
  private readonly known: { scrollOffset: number; size: number }[] = []
  constructor(count: number, size: number | ((index: number, props: never) => number), props: object) {
    this.count = count
    this.each = typeof size === 'number' ? size : undefined
    this.sizeOf = typeof size === 'number' ? () => size : (index) => size(index, props as never)
  }
  at(index: number): { scrollOffset: number; size: number } {
    if (!(index >= 0 && index < this.count)) throw new Error('Invalid index ' + index)
    if (this.each !== undefined) return { size: this.each, scrollOffset: index * this.each }
    const { known } = this
    while (known.length <= index) {
      const before = known.at(-1)
      known.push({ size: this.sizeOf(known.length), scrollOffset: before ? before.scrollOffset + before.size : 0 })
    }
    return known[index]!
  }
  /** The size of all of them. Guessed from the ones that were asked. */
  get total(): number {
    if (!this.count) return 0
    if (this.each !== undefined) return this.count * this.each
    const last = this.at(Math.max(0, this.known.length - 1))
    return this.count * ((last.scrollOffset + last.size) / this.known.length)
  }
  /** What is between two points, with some more on each side. */
  between(start: number, end: number, more: number): Shown {
    const last = this.count - 1
    if (last < 0) return { first: 0, last: -1, from: 0, to: -1 }
    let first = 0
    let until = 0
    if (this.each !== undefined) {
      if (this.each > 0) {
        first = Math.max(0, Math.min(last, Math.floor(start / this.each)))
        until = Math.max(first, Math.min(last, Math.ceil(end / this.each) - 1))
      }
    } else {
      const endOf = (index: number) => this.at(index).scrollOffset + this.at(index).size
      let high = Math.min(last, Math.max(0, this.known.length - 1))
      while (first < high) {
        const middle = (first + high) >> 1
        if (endOf(middle) > start) high = middle
        else first = middle + 1
      }
      while (first < last && endOf(first) <= start) first++
      until = first
      while (until < last && endOf(until) < end) until++
    }
    return { first, last: until, from: Math.max(0, first - more), to: Math.min(last, until + more) }
  }
  /** Where to scroll to see an item. isFree: it may be before the start and after the end, as in a page with other things. */
  goTo(index: number, align: Align, offset: number, length: number, isFree: boolean): number {
    if (index < 0 || index >= this.count) throw new RangeError('Invalid index specified: ' + index, { cause: `Index ${index} is not within the range of 0 - ${this.count - 1}` })
    const { scrollOffset, size } = this.at(index)
    const { total } = this
    const limit = (value: number) => (isFree ? value : Math.max(0, Math.min(total - length, value)))
    const start = limit(scrollOffset)
    const end = isFree ? scrollOffset - length + size : Math.max(0, scrollOffset - length + size)
    const isLarge = size > length
    const isSeen = isLarge ? offset >= scrollOffset && offset <= end : offset >= end && offset <= scrollOffset
    if (align === 'start') return start
    if (align === 'end') return end
    if (align === 'center' || (align === 'smart' && !isSeen)) return limit(scrollOffset + size / 2 - length / 2)
    if (isSeen) return offset
    return isLarge === offset < scrollOffset ? start : end
  }
}
/** first and last are in view, and from and to are drawn. */
type Shown = { first: number; last: number; from: number; to: number }
type Goal = { offset: number; target: Element | Window }

const pixels = (size: CSSProperties['height']): number | undefined => (typeof size === 'number' ? size : typeof size === 'string' && size.endsWith('px') ? Number.parseFloat(size) : undefined)
function isRightToLeft(el: HTMLElement | null, dir: string | undefined): boolean {
  if (dir === 'rtl' || dir === 'ltr' || !el) return dir === 'rtl'
  return viewOf(el).getComputedStyle(el).direction === 'rtl'
}
const scrollOf = (target: Element | Window, isVertical: boolean): number => (isWindow(target) ? (isVertical ? target.scrollY : target.scrollX) : isVertical ? target.scrollTop : target.scrollLeft)
const scrollTo = (target: Element | Window, options: ScrollToOptions): void => target.scrollTo?.(options)

/** The part of the list that is inside of what scrolls, and where that is compared with the list. */
function partInView(el: HTMLElement, target: Element | Window, isVertical: boolean, isRtl: boolean) {
  const root = isWindow(target) ? target.document.documentElement : target
  const length = isVertical ? root.clientHeight : root.clientWidth
  const outer = isWindow(target) ? undefined : target.getBoundingClientRect()
  const start = outer ? (isVertical ? outer.top + root.clientTop : outer.left + root.clientLeft) : 0
  const box = el.getBoundingClientRect()
  const own = isVertical ? box.top + el.clientTop : box.left + el.clientLeft
  const ownLength = isVertical ? el.clientHeight : el.clientWidth
  const from = !isVertical && isRtl ? own + ownLength - (start + length) : start - own
  const scrolled = Math.abs(isVertical ? el.scrollTop : el.scrollLeft)
  const first = Math.max(0, from)
  return { offset: scrolled + first, size: Math.max(0, Math.min(ownLength, from + length) - first), viewOffset: scrolled + from, viewSize: length }
}
/** scroll-padding: what a fixed header hides. */
function paddings(target: Element | Window, length: number, isVertical: boolean, isRtl: boolean): { start: number; end: number } {
  const el = isWindow(target) ? target.document.documentElement : target
  const style = viewOf(el).getComputedStyle(el)
  const read = (value: string) => {
    const size = Number.parseFloat(value)
    if (!(size >= 0 && Number.isFinite(size))) return 0
    return value.endsWith('px') ? size : value.endsWith('%') ? (size * length) / 100 : 0
  }
  if (isVertical) return { start: read(style.scrollPaddingTop), end: read(style.scrollPaddingBottom) }
  const [left, right] = [read(style.scrollPaddingLeft), read(style.scrollPaddingRight)]
  return isRtl ? { start: right, end: left } : { start: left, end: right }
}
/** Whether the element also scrolls in this direction, such as the columns of a grid that is in the page. */
function scrollsItself(el: Element, isVertical: boolean): boolean {
  const { overflowX, overflowY } = viewOf(el).getComputedStyle(el)
  if (/^(visible|clip)$/.test(isVertical ? overflowY : overflowX)) return false
  return (isVertical ? el.scrollHeight - el.clientHeight : el.scrollWidth - el.clientWidth) > 1
}
/** Calls back when something before the list changes of size, comes or goes. */
function watchBefore(el: Element, outer: Element, tell: () => void): () => void {
  const { MutationObserver, ResizeObserver, Node } = viewOf(el)
  const sizes = ResizeObserver && new ResizeObserver(tell)
  const isBefore = (node: Node) => node === el || !node.isConnected || !!(node.compareDocumentPosition(el) & Node.DOCUMENT_POSITION_FOLLOWING)
  const lists =
    MutationObserver &&
    new MutationObserver((changes) => {
      // What went away was before the list when the one after it still is.
      const counts = changes.some(({ addedNodes, removedNodes, nextSibling }) => [...addedNodes].some(isBefore) || (removedNodes.length > 0 && nextSibling && isBefore(nextSibling)))
      if (!counts) return
      start()
      tell()
    })
  function start() {
    sizes?.disconnect()
    lists?.disconnect()
    for (let at = el; at !== outer && at.parentElement; at = at.parentElement) {
      for (let other = at.previousElementSibling; other; other = other.previousElementSibling) sizes?.observe(other)
      lists?.observe(at.parentElement, { childList: true })
    }
  }
  start()
  return () => {
    sizes?.disconnect()
    lists?.disconnect()
  }
}

/** One direction of a list or grid. */
function useAxis({
  count,
  defaultOffset,
  defaultSize,
  dir,
  el,
  isRtl,
  isVertical,
  more,
  onResize,
  props,
  scroller,
  size,
  style,
}: {
  count: number
  defaultOffset: number
  defaultSize: number
  dir?: string | undefined
  el: HTMLElement | null
  isRtl: boolean
  isVertical: boolean
  more: number
  onResize?: ((size: Size, before: Size) => void) | undefined
  props: object
  scroller: Scroller | undefined
  size: number | string | ((index: number, props: never) => number)
  style?: CSSProperties | undefined
}) {
  // Another element scrolls, and the list has all of its height.
  const isOuter = scroller !== undefined
  const target: Element | Window | null = isOuter ? (scroller === 'window' ? el && viewOf(el) : scroller) : el

  const [seen, see] = useState<Partial<Size>>(isVertical ? { height: defaultSize } : { width: defaultSize })
  const height = pixels(style?.height)
  const width = pixels(style?.width)
  const isFixed = (onResize || isVertical ? height !== undefined : true) && (onResize || !isVertical ? width !== undefined : true)
  useBeforePaint(() => {
    if (!el || isFixed) return
    const { ResizeObserver } = viewOf(el)
    if (!ResizeObserver) return
    const observer = new ResizeObserver((entries) => {
      const { height, width } = entries.at(-1)!.contentRect
      see((before) => (before.height === height && before.width === width ? before : { height, width }))
    })
    observer.observe(el)
    return () => observer.disconnect()
  }, [el, isFixed, height, width])
  const now: Size = { height: height ?? seen.height ?? defaultSize, width: width ?? seen.width ?? defaultSize }
  const told = useRef<Size>({ height: 0, width: 0 })
  useBeforePaint(() => {
    const before = told.current
    if (!onResize || (before.height === now.height && before.width === now.width)) return
    told.current = { height: now.height, width: now.width }
    onResize({ ...told.current }, before)
  }, [onResize, now.height, now.width])

  const [outerLength, setOuterLength] = useState(defaultSize)
  const length = isOuter ? outerLength : isVertical ? now.height : now.width
  if (typeof size === 'string' && !size.endsWith('%')) throw new Error(`Invalid item size: "${size}"; string values must be percentages (e.g. "100%")`)
  const each = typeof size === 'string' ? (length * Number.parseFloat(size)) / 100 : size
  const sized = typeof each === 'number' && !(Number.isFinite(each) && each > 0) ? 0 : each
  const places = useMemo(() => new Places(count, sized, props), [count, sized, props])

  const isHydrating = useIsHydrating()
  const [first] = useState(isHydrating || isOuter ? 0 : defaultOffset)
  const from = (offset: number, length: number) => places.between(offset, offset + length, more)
  const [shown, setShown] = useState<Shown>(() => from(first, length))
  const show = (next: Shown) => setShown((before) => (isSame(before, next) ? before : next))

  const isPlaced = useRef(false)
  useBeforePaint(() => {
    if (!el || !count || isOuter || isPlaced.current) return
    isPlaced.current = true
    if (defaultOffset <= 0 || scrollOf(el, isVertical)) return
    const offset = !isVertical && isRightToLeft(el, dir) ? -defaultOffset : defaultOffset
    scrollTo(el, { behavior: 'instant', [isVertical ? 'top' : 'left']: offset })
  }, [el, count, isOuter])

  const look = useLast(() => {
    if (!el || !target) return
    if (!isOuter) return show(from(isRtl && !isVertical ? -el.scrollLeft : scrollOf(el, isVertical), length))
    const part = partInView(el, target, isVertical, isRtl)
    setOuterLength(part.viewSize)
    show(from(part.offset, part.size))
  })
  useBeforePaint(() => {
    if (el && target) look()
    else show(from(first, length))
  }, [places, el, target, length, isRtl, more])
  // The list in the page moves when anything is drawn over it.
  useBeforePaint(() => {
    if (isOuter) look()
  })
  useBeforePaint(() => {
    if (!el || !target) return
    // Without the event: look() takes no value.
    const tell = () => look()
    if (!isOuter) {
      el.addEventListener('scroll', tell)
      return () => el.removeEventListener('scroll', tell)
    }
    const view = viewOf(el)
    target.addEventListener('scroll', tell, { passive: true })
    el.addEventListener('scroll', tell, { passive: true })
    view.addEventListener('resize', tell)
    const observer = !isWindow(target) && view.ResizeObserver ? new view.ResizeObserver(tell) : undefined
    if (!isWindow(target)) observer?.observe(target)
    const stop = watchBefore(el, isWindow(target) ? target.document.documentElement : target, tell)
    return () => {
      target.removeEventListener('scroll', tell)
      el.removeEventListener('scroll', tell)
      view.removeEventListener('resize', tell)
      observer?.disconnect()
      stop()
    }
  }, [el, target, isOuter])

  const goalOf = useLast((index: number, align: Align = 'auto'): Goal | undefined => {
    const goTo = (offset: number, length: number, target: Element | Window, isFree: boolean) => {
      const { start, end } = paddings(target, length, isVertical, isRtl)
      if (!start && !end) return places.goTo(index, align, offset, length, isFree)
      const goal = places.goTo(index, align, offset + start, Math.max(0, length - start - end), true) - start
      return isFree ? goal : Math.max(0, Math.min(places.total - length, goal))
    }
    if (isOuter && el && target && !scrollsItself(el, isVertical)) {
      const { viewOffset, viewSize } = partInView(el, target, isVertical, isRtl)
      const by = goTo(viewOffset, viewSize, target, true) - viewOffset
      return { offset: scrollOf(target, isVertical) + (!isVertical && isRtl ? -by : by), target }
    }
    if (!el) {
      places.goTo(index, align, 0, length, false)
      return
    }
    if (isOuter && !target) return
    const sign = !isVertical && isRtl ? -1 : 1
    const own = isOuter ? (isVertical ? el.clientHeight : el.clientWidth) : length
    return { offset: sign * goTo(sign * scrollOf(el, isVertical), own, el, false), target: el }
  })

  const end = count - 1
  return { places, goalOf, target, first: Math.min(end, shown.first), last: Math.min(end, shown.last), from: Math.min(end, shown.from), to: Math.min(end, shown.to) }
}

const place = 'data-react-window-index'
function indexOf(el: Element): number | undefined {
  const text = el.getAttribute(place) ?? el.getAttribute('data-index')
  return text !== null && /^\d+$/.test(text) ? Number(text) : undefined
}
const isDynamic = (size: unknown): size is DynamicRowHeight => typeof (size as DynamicRowHeight | null)?.getAverageRowHeight === 'function'

const smoothTime = 500
const patience = 1000
const scrollKeys = new Set(['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'PageUp', 'PageDown', 'Home', 'End', ' '])
/**
 * Goes to an item. When the sizes come only from the page, the items on the way change the place of the goal,
 * so it corrects the way at each frame until the item stays still, or until the person scrolls.
 */
function useGoTo({
  count,
  el,
  goalOf,
  isVertical,
  measured,
  places,
  target,
}: {
  count: number
  el: HTMLElement | null
  goalOf: (index: number, align?: Align) => Goal | undefined
  isVertical: boolean
  /** The items in the page, when the sizes come from them. */
  measured: RefObject<Element[]> | undefined
  places: Places
  target: Element | Window | null
}) {
  const trip = useRef<{ index: number; align: Align; isSmooth: boolean; still: number; begin?: { at: number; offset: number } } | undefined>(undefined)
  const frame = useRef<() => void>(undefined)
  const move = (to: Element | Window, offset: number, behavior: ScrollBehavior) => scrollTo(to, { behavior, [isVertical ? 'top' : 'left']: offset })
  const stop = useCallback(() => {
    trip.current = undefined
    frame.current?.()
    frame.current = undefined
  }, [])
  const wait = () => {
    const view = viewOf(el)
    const id = view.requestAnimationFrame(() => step())
    frame.current = () => view.cancelAnimationFrame(id)
  }
  const step = useLast(() => {
    frame.current = undefined
    const { current } = trip
    if (!current) return
    const now = performance.now()
    const time = current.isSmooth ? smoothTime : 0
    if (!el || !measured || current.index >= count || (current.begin && now >= current.begin.at + time + patience)) return stop()
    const goal = goalOf(current.index, current.align)
    if (goal) {
      const root = isWindow(goal.target) ? (goal.target.document.scrollingElement ?? goal.target.document.documentElement) : goal.target
      const end = isVertical ? root.scrollHeight - root.clientHeight : root.scrollWidth - root.clientWidth
      const offset = Math.max(0, Math.min(goal.offset, end))
      const at = scrollOf(goal.target, isVertical)
      const begin = (current.begin ??= { at: now, offset: at })
      const part = time ? (now - begin.at) / time : 1
      const isThere = part >= 1 && Math.abs(offset - at) <= 1
      if (!isThere) move(goal.target, part < 1 ? begin.offset + (offset - begin.offset) * (1 - (1 - part) ** 3) : offset, 'instant')
      const isRight = (item: Element) => {
        const index = indexOf(item)
        return index === undefined || index >= count || Math.abs(places.at(index).size - (isVertical ? (item as HTMLElement).offsetHeight : (item as HTMLElement).offsetWidth)) <= 1
      }
      const isStill = isThere && measured.current.some((item) => indexOf(item) === current.index) && measured.current.every(isRight)
      current.still = isStill ? current.still + 1 : 0
      if (current.still >= 2) return stop()
    }
    wait()
  })
  useBeforePaint(() => {
    const on = target ?? el
    if (!on) return
    const onKey = (event: Event) => {
      if (scrollKeys.has((event as KeyboardEvent).key)) stop()
    }
    const names = ['wheel', 'touchstart', 'pointerdown']
    for (const name of names) on.addEventListener(name, stop, { passive: true })
    on.addEventListener('keydown', onKey)
    return () => {
      stop()
      for (const name of names) on.removeEventListener(name, stop)
      on.removeEventListener('keydown', onKey)
    }
  }, [el, target])
  return useLast(({ align = 'auto', behavior = 'auto', index }: { align?: Align; behavior?: ScrollBehavior; index: number }) => {
    if (measured && align === 'smart') {
      const goal = goalOf(index)
      align = !goal || goal.offset === scrollOf(goal.target, isVertical) ? 'auto' : 'center'
    }
    const goal = goalOf(index, align)
    stop()
    if (!goal) return
    if (!measured) return move(goal.target, goal.offset, behavior)
    const isSmooth = behavior === 'smooth' && el?.ownerDocument.visibilityState !== 'hidden'
    trip.current = { index, align, isSmooth, still: 0 }
    wait()
    if (!isSmooth) move(goal.target, goal.offset, 'instant')
  })
}

const sizer = 'data-react-window-sizer'
/** Which row each element is. The rows say it with their aria attributes. Without them, by the order. */
function rowsOf(elements: Element[], isFlow: boolean, count: number, from: number, to: number): { el: Element; index: number }[] {
  if (from < 0 || to < from) return []
  const found: { el: Element; index: number }[] = []
  const seen = new Set<number>()
  let isKnown = true
  for (const el of elements) {
    const text = el.getAttribute('aria-posinset')
    if (text === null) continue
    const index = Number(text) - 1
    isKnown &&= /^\d+$/.test(text) && index >= from && index <= to && !seen.has(index) && el.getAttribute('aria-setsize') === String(count)
    seen.add(index)
    found.push({ el, index })
  }
  if (isKnown && found.length) return found
  const many = Math.min(elements.length, to - from + 1)
  return (isFlow ? elements.slice(elements.length - many) : elements.slice(0, many)).map((el, at) => ({ el, index: from + at }))
}

function ListOf<RowProps extends object, TagName extends Tag = 'div'>({
  children,
  className,
  defaultHeight = 0,
  defaultScrollOffset = 0,
  listRef,
  onResize,
  onRowsRendered,
  overscanCount = 3,
  rowComponent,
  rowCount,
  rowHeight,
  rowKey,
  rowProps: given,
  scrollElement,
  tagName = 'div' as TagName,
  style,
  ...rest
}: ListProps<RowProps, TagName>): ReactElement {
  const rowProps = useSame(given as RowProps)
  const Row = useItem(rowComponent)
  const [el, setEl] = useState<HTMLDivElement | null>(null)
  const dynamic = isDynamic(rowHeight) ? rowHeight : undefined
  const size = useMemo(() => (isDynamic(rowHeight) ? (index: number) => rowHeight.getRowHeight(index) ?? rowHeight.getAverageRowHeight() : rowHeight), [rowHeight])

  // The rows of the server go one after the other, with their own heights, until the browser measures them.
  const isHydrating = useIsHydrating()
  const [isWaiting, setWaiting] = useState(isHydrating && !!dynamic)
  const firstHeight = useRef(rowHeight)
  useBeforePaint(() => {
    if (isWaiting && firstHeight.current !== rowHeight) setWaiting(false)
  }, [isWaiting, rowHeight])
  useEffect(() => {
    if (!isWaiting || !el) return
    const view = viewOf(el)
    let id = view.requestAnimationFrame(() => {
      id = view.requestAnimationFrame(() => setWaiting(false))
    })
    return () => view.cancelAnimationFrame(id)
  }, [isWaiting, el])

  const { places, goalOf, target, first, last, from, to } = useAxis({ count: rowCount, defaultOffset: defaultScrollOffset, defaultSize: defaultHeight, el, isRtl: false, isVertical: true, more: overscanCount, onResize, props: rowProps, scroller: scrollElement, size, style })
  const elements = useRef<Element[]>([])
  const scrollToRow = useGoTo({ count: rowCount, el, goalOf, isVertical: true, measured: dynamic && elements, places, target })
  useImperativeHandle(listRef, () => ({ element: el, scrollToRow }), [el, scrollToRow])

  const isFlow = isWaiting && !!dynamic && from === 0
  useBeforePaint(() => {
    if (!el) return
    const all = [...el.children].filter((child) => !child.hasAttribute(sizer))
    const rows = rowsOf(all, isFlow, rowCount, from, to)
    const own = rows.map((row) => row.el)
    for (const child of all) if (!own.includes(child)) child.removeAttribute(place)
    for (const { el, index } of rows) el.setAttribute(place, String(index))
    elements.current = own
    return dynamic?.observeRowElements(own)
  }, [Row, el, dynamic, isFlow, rowCount, rowKey, rowProps, from, to])
  useEffect(() => {
    if (from >= 0 && to >= 0) onRowsRendered?.({ startIndex: first, stopIndex: last }, { startIndex: from, stopIndex: to })
  }, [onRowsRendered, first, last, from, to])

  const rows = useMemo(() => {
    const rows: ReactElement[] = []
    for (let index = from; rowCount > 0 && index <= to; index++) {
      const { scrollOffset, size } = places.at(index)
      rows.push(
        createElement(Row, {
          ...rowProps,
          ariaAttributes: { 'aria-posinset': index + 1, 'aria-setsize': rowCount, role: 'listitem' },
          key: rowKey ? rowKey(index, rowProps) : index,
          index,
          // A height in the style would hide the real one.
          style: isFlow ? { width: '100%' } : { position: 'absolute', left: 0, transform: `translateY(${scrollOffset}px)`, height: dynamic ? undefined : size, width: '100%' },
        }),
      )
    }
    return rows
  }, [Row, places, !dynamic, isFlow, rowCount, rowKey, rowProps, from, to])
  const parts = [createElement(Fragment, { key: 'rows' }, rows), createElement(Fragment, { key: 'children' }, children)]
  return createElement(
    tagName as string,
    { role: 'list', ...rest, className, ref: setEl, style: { position: 'relative', flexGrow: 1, ...(scrollElement === undefined && { maxHeight: '100%', overflowY: 'auto' }), ...style } },
    ...(isFlow ? parts.reverse() : parts),
    createElement('div', { key: 'sizer', 'aria-hidden': true, [sizer]: '', style: { position: isFlow ? 'absolute' : undefined, top: isFlow ? 0 : undefined, height: places.total, width: '100%', zIndex: -1 } }),
  )
}
export const List: typeof ListOf & { displayName: string } = /* @__PURE__ */ Object.assign(ListOf, { displayName: 'List' })

function GridOf<CellProps extends object, TagName extends Tag = 'div'>({
  cellComponent,
  cellProps: given,
  children,
  className,
  columnCount,
  columnKey,
  columnWidth,
  defaultHeight = 0,
  defaultScrollLeft = 0,
  defaultScrollTop = 0,
  defaultWidth = 0,
  dir,
  gridRef,
  onCellsRendered,
  onResize,
  overscanCount = 3,
  rowCount,
  rowHeight,
  rowKey,
  scrollElement,
  style,
  tagName = 'div' as TagName,
  ...rest
}: GridProps<CellProps, TagName>): ReactElement {
  const cellProps = useSame(given as CellProps)
  const Cell = useItem(cellComponent)
  const [el, setEl] = useState<HTMLDivElement | null>(null)
  const isRtl = useIsRtl(el, dir)
  const both = { el, more: overscanCount, props: cellProps, scroller: scrollElement, style }
  const columns = useAxis({ ...both, count: columnCount, defaultOffset: defaultScrollLeft, defaultSize: defaultWidth, dir, isRtl, isVertical: false, size: columnWidth })
  const rows = useAxis({ ...both, count: rowCount, defaultOffset: defaultScrollTop, defaultSize: defaultHeight, isRtl: false, isVertical: true, onResize, size: rowHeight })
  const [goToColumn, goToRow] = [columns.goalOf, rows.goalOf]
  useImperativeHandle(
    gridRef,
    () => ({
      element: el,
      scrollToCell({ behavior = 'auto', columnAlign, columnIndex, rowAlign, rowIndex }) {
        const column = goToColumn(columnIndex, columnAlign)
        const row = goToRow(rowIndex, rowAlign)
        if (column && column.target === row?.target) return scrollTo(row.target, { behavior, left: column.offset, top: row.offset })
        if (column) scrollTo(column.target, { behavior, left: column.offset })
        if (row) scrollTo(row.target, { behavior, top: row.offset })
      },
      scrollToColumn({ align, behavior = 'auto', index }) {
        const goal = goToColumn(index, align)
        if (goal) scrollTo(goal.target, { behavior, left: goal.offset })
      },
      scrollToRow({ align, behavior = 'auto', index }) {
        const goal = goToRow(index, align)
        if (goal) scrollTo(goal.target, { behavior, top: goal.offset })
      },
    }),
    [el, goToColumn, goToRow],
  )
  useEffect(() => {
    if (columns.from < 0 || columns.to < 0 || rows.from < 0 || rows.to < 0) return
    onCellsRendered?.(
      { columnStartIndex: columns.first, columnStopIndex: columns.last, rowStartIndex: rows.first, rowStopIndex: rows.last },
      { columnStartIndex: columns.from, columnStopIndex: columns.to, rowStartIndex: rows.from, rowStopIndex: rows.to },
    )
  }, [onCellsRendered, columns.first, columns.last, columns.from, columns.to, rows.first, rows.last, rows.from, rows.to])

  const drawn = useMemo(() => {
    const lines: ReactElement[] = []
    for (let rowIndex = rows.from; columnCount > 0 && rowCount > 0 && rowIndex <= rows.to; rowIndex++) {
      const row = rows.places.at(rowIndex)
      const cells: ReactElement[] = []
      for (let columnIndex = columns.from; columnIndex <= columns.to; columnIndex++) {
        const column = columns.places.at(columnIndex)
        cells.push(
          createElement(Cell, {
            ...cellProps,
            ariaAttributes: { 'aria-colindex': columnIndex + 1, role: 'gridcell' },
            columnIndex,
            key: columnKey ? columnKey({ columnIndex, data: cellProps, rowIndex }) : columnIndex,
            rowIndex,
            style: { position: 'absolute', left: isRtl ? undefined : 0, right: isRtl ? 0 : undefined, transform: `translate(${isRtl ? -column.scrollOffset : column.scrollOffset}px, ${row.scrollOffset}px)`, height: row.size, width: column.size },
          }),
        )
      }
      lines.push(createElement('div', { role: 'row', 'aria-rowindex': rowIndex + 1, key: rowKey ? rowKey({ data: cellProps, rowIndex }) : rowIndex }, cells))
    }
    return lines
  }, [Cell, cellProps, columnCount, columnKey, columns.from, columns.to, columns.places, rows.places, isRtl, rowCount, rowKey, rows.from, rows.to])
  return createElement(
    tagName as string,
    {
      'aria-colcount': columnCount,
      'aria-rowcount': rowCount,
      role: 'grid',
      ...rest,
      className,
      dir,
      ref: setEl,
      style: { position: 'relative', ...(scrollElement === undefined && { maxHeight: '100%', maxWidth: '100%' }), flexGrow: 1, overflow: 'auto', ...style, ...((dir === 'ltr' || dir === 'rtl') && { direction: dir }) },
    },
    drawn,
    children,
    createElement('div', { 'aria-hidden': true, style: { height: rows.places.total, width: columns.places.total, zIndex: -1 } }),
  )
}
export const Grid: typeof GridOf & { displayName: string } = /* @__PURE__ */ Object.assign(GridOf, { displayName: 'Grid' })

function useIsRtl(el: HTMLElement | null, dir: string | undefined): boolean {
  const [isRtl, setRtl] = useState(dir === 'rtl')
  useBeforePaint(() => {
    if (el || dir) setRtl(isRightToLeft(el, dir))
  }, [dir, el])
  return isRtl
}

export const useListRef: typeof useRef<ListImperativeAPI> = useRef
export const useListCallbackRef: typeof useState<ListImperativeAPI | null> = useState
export const useGridRef: typeof useRef<GridImperativeAPI> = useRef
export const useGridCallbackRef: typeof useState<GridImperativeAPI | null> = useState

type Heights = ReadonlyMap<number, number> | readonly number[]
function heightsOf(given: Heights | undefined): Map<number, number> {
  const heights = new Map<number, number>()
  given?.forEach((height: number, index: number) => {
    if (Number.isFinite(height) && height > 0) heights.set(index, height)
  })
  return heights
}
/** Heights that come from the rows in the page. key: another one forgets them. */
export function useDynamicRowHeight({ defaultRowHeight, initialRowHeights, key }: { defaultRowHeight: number; initialRowHeights?: Heights; key?: string | number }): DynamicRowHeight {
  const [state, setState] = useState(() => ({ key, heights: heightsOf(initialRowHeights) }))
  if (state.key !== key) setState({ key, heights: heightsOf(initialRowHeights) })
  const { heights } = state
  const setRowHeight = useCallback((index: number, size: number) => setState((before) => (before.heights.get(index) === size ? before : { ...before, heights: new Map(before.heights).set(index, size) })), [])

  const observer = useRef<{ view: Window; sizes: ResizeObserver } | undefined>(undefined)
  const watched = useRef(new Map<Element, ResizeObserver>())
  useEffect(
    () => () => {
      observer.current?.sizes.disconnect()
      observer.current = undefined
    },
    [],
  )
  const observeRowElements = useCallback((elements: Element[] | NodeListOf<Element>) => {
    const mine: [Element, ResizeObserver][] = []
    for (const el of elements) {
      const view = viewOf(el)
      if (observer.current?.view !== view) {
        observer.current?.sizes.disconnect()
        observer.current = view.ResizeObserver && {
          view,
          sizes: new view.ResizeObserver((entries) => {
            for (const { borderBoxSize, target } of entries) {
              const index = indexOf(target)
              if (index === undefined) continue
              const { blockSize, inlineSize } = borderBoxSize[0]!
              const height = /^(vertical|sideways)/.test(viewOf(target).getComputedStyle(target).writingMode) ? inlineSize : blockSize
              if (height) setRowHeight(index, height)
            }
          }),
        }
      }
      const sizes = observer.current?.sizes
      if (!sizes) continue
      sizes.observe(el, { box: 'border-box' })
      mine.push([el, sizes])
      watched.current.set(el, sizes)
    }
    return () => {
      for (const [el, sizes] of mine) {
        sizes.unobserve(el)
        if (watched.current.get(el) === sizes) watched.current.delete(el)
      }
    }
  }, [])
  // The heights were forgotten: asks for them again.
  useBeforePaint(() => {
    for (const [el, sizes] of watched.current) {
      sizes.unobserve(el)
      sizes.observe(el, { box: 'border-box' })
    }
  }, [key])
  return useMemo(() => {
    let sum = 0
    for (const height of heights.values()) sum += height
    const average = sum ? sum / heights.size : defaultRowHeight
    return { getAverageRowHeight: () => average, getRowHeight: (index) => heights.get(index) ?? defaultRowHeight, setRowHeight, observeRowElements }
  }, [defaultRowHeight, heights])
}

const nothing = {}
/** Only the numbers, for a list with its own HTML. */
export function useVirtualizer({ count, defaultScrollOffset = 0, defaultSize = 0, dir, direction = 'vertical', element, itemSize, onItemsRendered, overscanCount = 3, scrollElement }: VirtualizerOptions): Virtualizer {
  const isVertical = direction === 'vertical'
  const dynamic = isDynamic(itemSize) ? itemSize : undefined
  if (dynamic && !isVertical) throw new Error('Dynamic item sizes are only supported for vertical content')
  const size = useMemo(() => (isDynamic(itemSize) ? (index: number) => itemSize.getRowHeight(index) ?? itemSize.getAverageRowHeight() : itemSize), [itemSize])
  const isRtl = useIsRtl(element, dir) && !isVertical
  const { places, goalOf, target, first, last, from, to } = useAxis({ count, defaultOffset: defaultScrollOffset, defaultSize, dir, el: element, isRtl, isVertical, more: overscanCount, props: nothing, scroller: scrollElement, size })

  const given = useRef(new Set<Element>())
  const warned = useRef(new WeakSet<Element>())
  const elements = useRef<Element[]>([])
  const watching = useRef<{ observe?: DynamicRowHeight['observeRowElements'] | undefined; stops: Map<Element, () => void> }>({ stops: new Map() })
  const measureElement = useCallback((el: Element | null) => void (el && given.current.add(el)), [])
  const forget = () => {
    for (const stop of watching.current.stops.values()) stop()
    watching.current.stops.clear()
    watching.current.observe = undefined
  }
  useBeforePaint(() => {
    const { stops, observe } = watching.current
    if (observe !== dynamic?.observeRowElements) forget()
    watching.current.observe = dynamic?.observeRowElements
    for (const el of given.current) {
      if (!el.isConnected) {
        given.current.delete(el)
        stops.get(el)?.()
        stops.delete(el)
      } else if (dynamic && element && !stops.has(el)) {
        if (indexOf(el) !== undefined) stops.set(el, dynamic.observeRowElements([el]))
        else if (!warned.current.has(el)) {
          warned.current.add(el)
          console.warn('useVirtualizer: Items passed to measureElement must specify their index with a data-index attribute', el)
        }
      }
    }
    elements.current = [...given.current]
  })
  useEffect(() => forget, [])
  const scrollToIndex = useGoTo({ count, el: element, goalOf, isVertical, measured: dynamic && elements, places, target })
  useEffect(() => {
    if (from >= 0 && to >= 0) onItemsRendered?.({ startIndex: first, stopIndex: last }, { startIndex: from, stopIndex: to })
  }, [onItemsRendered, first, last, from, to])
  const items = useMemo(() => {
    const items: VirtualItem[] = []
    for (let index = from; count > 0 && index <= to; index++) {
      const { scrollOffset, size } = places.at(index)
      items.push({ index, offset: scrollOffset, size })
    }
    return items
  }, [count, places, from, to])
  const totalSize = places.total
  return useMemo(() => ({ items, measureElement, scrollToIndex, totalSize, visibleRange: { startIndex: first, stopIndex: last } }), [items, measureElement, scrollToIndex, first, last, totalSize])
}

/** Whether something is scrolling now. */
export function useIsScrolling(target: 'window' | HTMLElement | null | undefined, { delay = 150 }: { delay?: number } = {}): boolean {
  const [isScrolling, set] = useState(false)
  useBeforePaint(() => {
    if (!target) return
    const view = target === 'window' ? window : viewOf(target)
    const on = target === 'window' ? view : target
    const hasEnd = 'onscrollend' in view
    let timer: ReturnType<typeof setTimeout> | undefined
    const stop = () => {
      clearTimeout(timer)
      set(false)
    }
    const onScroll = () => {
      set(true)
      if (hasEnd) return
      clearTimeout(timer)
      timer = setTimeout(stop, delay)
    }
    on.addEventListener('scroll', onScroll, { passive: true })
    if (hasEnd) on.addEventListener('scrollend', stop)
    return () => {
      on.removeEventListener('scroll', onScroll)
      on.removeEventListener('scrollend', stop)
      stop()
    }
  }, [delay, target])
  return isScrolling
}

const bars = new WeakMap<Document, number>()
/** The width of the bar of scroll of the system. */
export function getScrollbarSize(recalculate = false, ownerDocument: Document | undefined = typeof document === 'undefined' ? undefined : document): number {
  if (!ownerDocument) return 0
  const known = bars.get(ownerDocument)
  if (known !== undefined && !recalculate) return known
  const box = ownerDocument.createElement('div')
  Object.assign(box.style, { width: '50px', height: '50px', overflow: 'scroll' })
  ownerDocument.body.append(box)
  const size = box.offsetWidth - box.clientWidth
  box.remove()
  bars.set(ownerDocument, size)
  return size
}
