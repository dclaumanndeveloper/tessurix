// Long lists and grids that draw only what is in view, with the names, the props and the HTML of react-window 1.
import { type ComponentType, createElement, type CSSProperties, type Key, PureComponent, type ReactElement, type ReactNode, type Ref, type UIEvent } from 'react'

export type CSSDirection = 'ltr' | 'rtl'
export type Direction = 'vertical' | 'horizontal'
export type Layout = 'vertical' | 'horizontal'
export type ScrollDirection = 'forward' | 'backward'
export type Align = 'auto' | 'smart' | 'center' | 'end' | 'start'
// biome-ignore lint/suspicious/noExplicitAny: the data of the page
type Any = any
export type ReactElementType = ComponentType<Any> | string

export interface CommonProps {
  className?: string | undefined
  innerElementType?: ReactElementType | undefined
  innerRef?: Ref<Any> | undefined
  /** @deprecated Use innerElementType. */
  innerTagName?: string | undefined
  outerElementType?: ReactElementType | undefined
  outerRef?: Ref<Any> | undefined
  /** @deprecated Use outerElementType. */
  outerTagName?: string | undefined
  style?: CSSProperties | undefined
  /** Gives isScrolling to each item. */
  useIsScrolling?: boolean | undefined
}
export interface ListChildComponentProps<T = Any> {
  index: number
  style: CSSProperties
  data: T
  isScrolling?: boolean | undefined
}
export interface ListOnItemsRenderedProps {
  overscanStartIndex: number
  overscanStopIndex: number
  visibleStartIndex: number
  visibleStopIndex: number
}
export interface ListOnScrollProps {
  scrollDirection: ScrollDirection
  scrollOffset: number
  /** By scrollTo or scrollToItem, and not by the person. */
  scrollUpdateWasRequested: boolean
}
export type ListItemKeySelector<T = Any> = (index: number, data: T) => Key
export interface ListProps<T = Any> extends CommonProps {
  children: ComponentType<ListChildComponentProps<T>>
  height: number | string
  width: number | string
  itemCount: number
  itemData?: T | undefined
  itemKey?: ListItemKeySelector<T> | undefined
  direction?: CSSDirection | Direction | undefined
  layout?: Layout | undefined
  initialScrollOffset?: number | undefined
  overscanCount?: number | undefined
  onItemsRendered?: ((props: ListOnItemsRenderedProps) => unknown) | undefined
  onScroll?: ((props: ListOnScrollProps) => unknown) | undefined
}
export interface FixedSizeListProps<T = Any> extends ListProps<T> {
  itemSize: number
}
export interface VariableSizeListProps<T = Any> extends ListProps<T> {
  itemSize: (index: number) => number
  estimatedItemSize?: number | undefined
}

export interface GridChildComponentProps<T = Any> {
  columnIndex: number
  rowIndex: number
  style: CSSProperties
  data: T
  isScrolling?: boolean | undefined
}
export interface GridOnItemsRenderedProps {
  overscanColumnStartIndex: number
  overscanColumnStopIndex: number
  overscanRowStartIndex: number
  overscanRowStopIndex: number
  visibleColumnStartIndex: number
  visibleColumnStopIndex: number
  visibleRowStartIndex: number
  visibleRowStopIndex: number
}
export interface GridOnScrollProps {
  horizontalScrollDirection: ScrollDirection
  scrollLeft: number
  scrollTop: number
  scrollUpdateWasRequested: boolean
  verticalScrollDirection: ScrollDirection
}
export type GridItemKeySelector<T = Any> = (params: { columnIndex: number; rowIndex: number; data: T }) => Key
export interface GridProps<T = Any> extends CommonProps {
  children: ComponentType<GridChildComponentProps<T>>
  columnCount: number
  rowCount: number
  height: number
  width: number
  direction?: CSSDirection | undefined
  initialScrollLeft?: number | undefined
  initialScrollTop?: number | undefined
  itemData?: T | undefined
  itemKey?: GridItemKeySelector<T> | undefined
  overscanColumnCount?: number | undefined
  overscanRowCount?: number | undefined
  /** @deprecated Use overscanColumnCount. */
  overscanColumnsCount?: number | undefined
  /** @deprecated Use overscanRowCount. */
  overscanRowsCount?: number | undefined
  /** @deprecated Use overscanColumnCount and overscanRowCount. */
  overscanCount?: number | undefined
  onItemsRendered?: ((props: GridOnItemsRenderedProps) => unknown) | undefined
  onScroll?: ((props: GridOnScrollProps) => unknown) | undefined
}
export interface FixedSizeGridProps<T = Any> extends GridProps<T> {
  columnWidth: number
  rowHeight: number
}
export interface VariableSizeGridProps<T = Any> extends GridProps<T> {
  columnWidth: (index: number) => number
  rowHeight: (index: number) => number
  estimatedColumnWidth?: number | undefined
  estimatedRowHeight?: number | undefined
}

type Place = { offset: number; size: number }
/** The places of the items in one direction. */
interface Places {
  /** Read again at each drawing: the props may be other ones. */
  count: number
  size: Any
  /** What is in view. */
  length: number
  at(index: number): Place
  total(): number
  /** The first one in view, and the last one. */
  first(offset: number): number
  last(first: number, offset: number): number
  /** Not after the middle of the first page, nor of the last one. */
  center(offset: number, end: number): number
}

class Fixed implements Places {
  count = 0
  size = 0
  length = 0
  at(index: number) {
    return { offset: index * this.size, size: this.size }
  }
  total() {
    return this.count * this.size
  }
  first(offset: number) {
    return Math.max(0, Math.min(this.count - 1, Math.floor(offset / this.size)))
  }
  last(first: number, offset: number) {
    return Math.max(0, Math.min(this.count - 1, first + Math.ceil((this.length + offset - first * this.size) / this.size) - 1))
  }
  center(offset: number, end: number) {
    if (offset < Math.ceil(this.length / 2)) return 0
    return offset > end + Math.floor(this.length / 2) ? end : offset
  }
}

/** Asks for the sizes only up to the item that is needed. */
class Measured implements Places {
  count = 0
  size!: (index: number) => number
  length = 0
  private known: Place[] = []
  constructor(private readonly guess = 50) {}
  at(index: number) {
    const { known } = this
    while (known.length <= index) {
      const before = known.at(-1)
      known.push({ offset: before ? before.offset + before.size : 0, size: this.size(known.length) })
    }
    return known[index]!
  }
  total() {
    const many = Math.min(this.known.length, this.count)
    const last = this.known[many - 1]
    return (last ? last.offset + last.size : 0) + (this.count - many) * this.guess
  }
  first(offset: number) {
    let high = this.known.length - 1
    let low = 0
    if ((this.known[high]?.offset ?? 0) < offset) {
      high = Math.max(0, high)
      for (let step = 1; high < this.count && this.at(high).offset < offset; step *= 2) high += step
      low = Math.floor(high / 2)
      high = Math.min(high, this.count - 1)
    }
    while (low <= high) {
      const middle = (low + high) >> 1
      const at = this.at(middle).offset
      if (at === offset) return middle
      if (at < offset) low = middle + 1
      else high = middle - 1
    }
    return Math.max(0, low - 1)
  }
  last(first: number, offset: number) {
    let last = first
    let { offset: end, size } = this.at(first)
    for (end += size; last < this.count - 1 && end < offset + this.length; end += size) size = this.at(++last).size
    return last
  }
  center(offset: number) {
    return offset
  }
  forget(from: number) {
    this.known.length = Math.max(0, Math.min(this.known.length, from))
  }
}

function goTo(places: Places, index: number, align: Align, now: number, bar: number, isGrid: boolean): number {
  const { offset, size } = places.at(index)
  const { length } = places
  const end = Math.max(0, places.total() - length)
  const most = Math.min(end, offset)
  const least = Math.max(0, offset - length + size + bar)
  if (align === 'smart') align = now >= least - length && now <= most + length ? 'auto' : 'center'
  if (align === 'start') return most
  if (align === 'end') return least
  if (align === 'center') return places.center(Math.round(least + (most - least) / 2), end)
  if (now >= least && now <= most) return now
  return now < least || (isGrid && least > most) ? least : most
}
/** The items to draw, with more of them where the scroll goes, and the ones in view. */
function rangeOf(places: Places, offset: number, more: number, isScrolling: boolean, direction: ScrollDirection): [number, number, number, number] {
  const first = places.first(offset)
  const last = places.last(first, offset)
  const before = !isScrolling || direction === 'backward' ? Math.max(1, more) : 1
  const after = !isScrolling || direction === 'forward' ? Math.max(1, more) : 1
  return [Math.max(0, first - before), Math.max(0, Math.min(places.count - 1, last + after)), first, last]
}

const way = (from: number, to: number): ScrollDirection => (from < to ? 'forward' : 'backward')
const inside = (offset: number, all: number, seen: number) => Math.max(0, Math.min(offset, all - seen))

let bar: number | undefined
function barOf(): number {
  if (bar === undefined) {
    const box = document.createElement('div')
    Object.assign(box.style, { width: '50px', height: '50px', overflow: 'scroll' })
    document.body.append(box)
    bar = box.offsetWidth - box.clientWidth
    box.remove()
  }
  return bar
}

/** Calls only when a value is another one. */
function changes() {
  let last: unknown[] = []
  return (values: unknown[], tell: () => unknown) => {
    if (last.length && values.every((value, at) => Object.is(value, last[at]))) return
    last = values
    tell()
  }
}

type Scrolling = { isScrolling: boolean; scrollUpdateWasRequested: boolean }
/** What the list and the grid share. */
abstract class Base<P extends CommonProps & { direction?: Any }, S extends Scrolling> extends PureComponent<P, S> {
  _outerRef: HTMLElement | null = null
  private timer: ReturnType<typeof setTimeout> | undefined
  /** An item gets the same style object while it scrolls, so that memo works. */
  private styles: Record<string, CSSProperties> = {}
  private stylesFor: unknown[] = []
  protected readonly tellItems = changes()
  protected readonly tellScroll = changes()

  protected styleOf(key: string | number, values: unknown[], make: () => CSSProperties): CSSProperties {
    if (values.some((value, at) => value !== this.stylesFor[at])) this.forgetStyles()
    this.stylesFor = values
    return (this.styles[key] ??= make())
  }
  protected forgetStyles() {
    this.styles = {}
  }
  protected readonly setOuter = (el: HTMLElement | null) => {
    const { outerRef } = this.props
    this._outerRef = el
    if (typeof outerRef === 'function') outerRef(el)
    else if (outerRef) outerRef.current = el
  }
  protected readonly rest = () => {
    clearTimeout(this.timer)
    this.timer = setTimeout(() => this.setState({ isScrolling: false } as S, () => this.forgetStyles()), 150)
  }
  protected abstract place(): void
  protected abstract tell(): void
  override componentDidUpdate() {
    if (this.state.scrollUpdateWasRequested && this._outerRef) this.place()
    this.tell()
  }
  override componentWillUnmount() {
    clearTimeout(this.timer)
  }
  protected draw(onScroll: (event: UIEvent<HTMLElement>) => void, size: { height: unknown; width: unknown }, items: ReactNode[], inner: CSSProperties): ReactElement {
    const { className, direction, innerElementType, innerRef, innerTagName, outerElementType, outerTagName, style } = this.props
    const { height, width } = size
    return createElement(
      (outerElementType || outerTagName || 'div') as 'div',
      { className, onScroll, ref: this.setOuter, style: { position: 'relative', height, width, overflow: 'auto', WebkitOverflowScrolling: 'touch', willChange: 'transform', direction, ...style } as CSSProperties },
      createElement(innerElementType || innerTagName || 'div', { children: items, ref: innerRef, style: { height: inner.height, pointerEvents: this.state.isScrolling ? 'none' : undefined, width: inner.width } }),
    )
  }
}

type ListState = Scrolling & { scrollDirection: ScrollDirection; scrollOffset: number }
abstract class List<P extends ListProps & { itemSize: unknown }> extends Base<P, ListState> {
  static defaultProps = { direction: 'ltr', layout: 'vertical', overscanCount: 2, useIsScrolling: false }
  protected abstract readonly places: Places
  override state: ListState = { isScrolling: false, scrollDirection: 'forward', scrollOffset: this.props.initialScrollOffset ?? 0, scrollUpdateWasRequested: false }

  private get isFlat(): boolean {
    return this.props.direction === 'horizontal' || this.props.layout === 'horizontal'
  }
  private read(): Places {
    const { height, itemCount, itemSize, width } = this.props
    return Object.assign(this.places, { count: itemCount, size: itemSize, length: this.isFlat ? width : height })
  }
  private range(places: Places) {
    const { isScrolling, scrollDirection, scrollOffset } = this.state
    return rangeOf(places, scrollOffset, this.props.overscanCount!, isScrolling, scrollDirection)
  }
  scrollTo(scrollOffset: number): void {
    scrollOffset = Math.max(0, scrollOffset)
    this.setState((before) => (before.scrollOffset === scrollOffset ? null : { ...before, scrollDirection: way(before.scrollOffset, scrollOffset), scrollOffset, scrollUpdateWasRequested: true }), this.rest)
  }
  scrollToItem(index: number, align: Align = 'auto'): void {
    const { itemCount, layout } = this.props
    const el = this._outerRef
    const hasBar = el && (layout === 'vertical' ? el.scrollWidth > el.clientWidth : el.scrollHeight > el.clientHeight)
    this.scrollTo(goTo(this.read(), Math.max(0, Math.min(index, itemCount - 1)), align, this.state.scrollOffset, hasBar ? barOf() : 0, false))
  }
  override componentDidMount() {
    const { initialScrollOffset } = this.props
    if (typeof initialScrollOffset === 'number' && this._outerRef) this._outerRef[this.isFlat ? 'scrollLeft' : 'scrollTop'] = initialScrollOffset
    this.tell()
  }
  protected place() {
    const { scrollOffset } = this.state
    if (this.isFlat) this._outerRef!.scrollLeft = this.props.direction === 'rtl' ? -scrollOffset : scrollOffset
    else this._outerRef!.scrollTop = scrollOffset
  }
  protected tell() {
    const { itemCount, onItemsRendered, onScroll } = this.props
    if (onItemsRendered && itemCount > 0) {
      const range = this.range(this.read())
      const [overscanStartIndex, overscanStopIndex, visibleStartIndex, visibleStopIndex] = range
      this.tellItems(range, () => onItemsRendered({ overscanStartIndex, overscanStopIndex, visibleStartIndex, visibleStopIndex }))
    }
    if (onScroll) {
      const { scrollDirection, scrollOffset, scrollUpdateWasRequested } = this.state
      this.tellScroll([scrollDirection, scrollOffset, scrollUpdateWasRequested], () => onScroll({ scrollDirection, scrollOffset, scrollUpdateWasRequested }))
    }
  }
  private readonly onScroll = ({ currentTarget: el }: UIEvent<HTMLElement>) => {
    const { isFlat } = this
    const at = isFlat ? el.scrollLeft : el.scrollTop
    const [all, seen] = isFlat ? [el.scrollWidth, el.clientWidth] : [el.scrollHeight, el.clientHeight]
    this.setState((before) => {
      if (before.scrollOffset === at) return null
      // Safari goes past the ends and comes back.
      const scrollOffset = inside(isFlat && this.props.direction === 'rtl' ? -at : at, all, seen)
      return { isScrolling: true, scrollDirection: way(before.scrollOffset, scrollOffset), scrollOffset, scrollUpdateWasRequested: false }
    }, this.rest)
  }
  override render() {
    const { children, direction, height, itemCount, itemData, itemKey, itemSize, layout, useIsScrolling, width } = this.props
    const { isFlat } = this
    const places = this.read()
    const items: ReactNode[] = []
    if (itemCount > 0) {
      const [from, to] = this.range(places)
      const isRtl = direction === 'rtl'
      for (let index = from; index <= to; index++) {
        const style = this.styleOf(index, places instanceof Fixed ? [itemSize, layout, direction] : [], () => {
          const { offset, size } = places.at(index)
          const side = isFlat ? offset : 0
          return { position: 'absolute', left: isRtl ? undefined : side, right: isRtl ? side : undefined, top: isFlat ? 0 : offset, height: isFlat ? '100%' : size, width: isFlat ? size : '100%' }
        })
        items.push(createElement(children, { data: itemData, key: itemKey ? itemKey(index, itemData) : index, index, isScrolling: useIsScrolling ? this.state.isScrolling : undefined, style }))
      }
    }
    const total = places.total()
    return this.draw(this.onScroll, { height, width }, items, isFlat ? { height: '100%', width: total } : { height: total, width: '100%' })
  }
}
export class FixedSizeList<T = Any> extends List<FixedSizeListProps<T>> {
  protected readonly places: Places = new Fixed()
}
export class VariableSizeList<T = Any> extends List<VariableSizeListProps<T>> {
  protected readonly places: Measured = new Measured(this.props.estimatedItemSize || undefined)
  /** The sizes from this item on are other ones. */
  resetAfterIndex(index: number, shouldForceUpdate = true): void {
    this.places.forget(index)
    this.forgetStyles()
    if (shouldForceUpdate) this.forceUpdate()
  }
}

type GridState = Scrolling & { horizontalScrollDirection: ScrollDirection; scrollLeft: number; scrollTop: number; verticalScrollDirection: ScrollDirection }
abstract class Grid<P extends GridProps & { columnWidth: unknown; rowHeight: unknown }> extends Base<P, GridState> {
  static defaultProps = { direction: 'ltr', useIsScrolling: false }
  protected abstract readonly columns: Places
  protected abstract readonly rows: Places
  override state: GridState = { isScrolling: false, horizontalScrollDirection: 'forward', scrollLeft: this.props.initialScrollLeft ?? 0, scrollTop: this.props.initialScrollTop ?? 0, scrollUpdateWasRequested: false, verticalScrollDirection: 'forward' }

  private read(): [Places, Places] {
    const { columnCount, columnWidth, height, rowCount, rowHeight, width } = this.props
    return [Object.assign(this.columns, { count: columnCount, size: columnWidth, length: width }), Object.assign(this.rows, { count: rowCount, size: rowHeight, length: height })]
  }
  private ranges([columns, rows]: [Places, Places]) {
    const { overscanColumnCount, overscanColumnsCount, overscanCount, overscanRowCount, overscanRowsCount } = this.props
    const { horizontalScrollDirection, isScrolling, scrollLeft, scrollTop, verticalScrollDirection } = this.state
    return [
      rangeOf(columns, scrollLeft, overscanColumnCount || overscanColumnsCount || overscanCount || 1, isScrolling, horizontalScrollDirection),
      rangeOf(rows, scrollTop, overscanRowCount || overscanRowsCount || overscanCount || 1, isScrolling, verticalScrollDirection),
    ] as const
  }
  scrollTo({ scrollLeft: left, scrollTop: top }: { scrollLeft?: number | undefined; scrollTop?: number | undefined }): void {
    this.setState((before) => {
      const scrollLeft = left === undefined ? before.scrollLeft : Math.max(0, left)
      const scrollTop = top === undefined ? before.scrollTop : Math.max(0, top)
      if (before.scrollLeft === scrollLeft && before.scrollTop === scrollTop) return null
      return { ...before, horizontalScrollDirection: way(before.scrollLeft, scrollLeft), scrollLeft, scrollTop, scrollUpdateWasRequested: true, verticalScrollDirection: way(before.scrollTop, scrollTop) }
    }, this.rest)
  }
  scrollToItem({ align = 'auto', columnIndex, rowIndex }: { align?: Align | undefined; columnIndex?: number | undefined; rowIndex?: number | undefined }): void {
    const [columns, rows] = this.read()
    const { scrollLeft, scrollTop } = this.state
    // Before the sizes that goTo asks for.
    const [below, beside] = [columns.total() > columns.length ? barOf() : 0, rows.total() > rows.length ? barOf() : 0]
    const go = (places: Places, index: number | undefined, now: number, bar: number) => (index === undefined ? now : goTo(places, Math.max(0, Math.min(index, places.count - 1)), align, now, bar, true))
    this.scrollTo({ scrollLeft: go(columns, columnIndex, scrollLeft, beside), scrollTop: go(rows, rowIndex, scrollTop, below) })
  }
  override componentDidMount() {
    const { initialScrollLeft, initialScrollTop } = this.props
    const el = this._outerRef
    if (el && typeof initialScrollLeft === 'number') el.scrollLeft = initialScrollLeft
    if (el && typeof initialScrollTop === 'number') el.scrollTop = initialScrollTop
    this.tell()
  }
  protected place() {
    const { scrollLeft, scrollTop } = this.state
    this._outerRef!.scrollLeft = this.props.direction === 'rtl' ? -scrollLeft : scrollLeft
    this._outerRef!.scrollTop = scrollTop
  }
  protected tell() {
    const { columnCount, onItemsRendered, onScroll, rowCount } = this.props
    if (onItemsRendered && columnCount > 0 && rowCount > 0) {
      const [columns, rows] = this.ranges(this.read())
      const [overscanColumnStartIndex, overscanColumnStopIndex, visibleColumnStartIndex, visibleColumnStopIndex] = columns
      const [overscanRowStartIndex, overscanRowStopIndex, visibleRowStartIndex, visibleRowStopIndex] = rows
      this.tellItems([...columns, ...rows], () =>
        onItemsRendered({ overscanColumnStartIndex, overscanColumnStopIndex, overscanRowStartIndex, overscanRowStopIndex, visibleColumnStartIndex, visibleColumnStopIndex, visibleRowStartIndex, visibleRowStopIndex }),
      )
    }
    if (onScroll) {
      const { horizontalScrollDirection, scrollLeft, scrollTop, scrollUpdateWasRequested, verticalScrollDirection } = this.state
      this.tellScroll([scrollLeft, scrollTop, horizontalScrollDirection, verticalScrollDirection, scrollUpdateWasRequested], () =>
        onScroll({ horizontalScrollDirection, scrollLeft, scrollTop, scrollUpdateWasRequested, verticalScrollDirection }),
      )
    }
  }
  private readonly onScroll = ({ currentTarget: el }: UIEvent<HTMLElement>) => {
    const { clientHeight, clientWidth, scrollHeight, scrollLeft: left, scrollTop: top, scrollWidth } = el
    this.setState((before) => {
      if (before.scrollLeft === left && before.scrollTop === top) return null
      return {
        isScrolling: true,
        horizontalScrollDirection: way(before.scrollLeft, left),
        scrollLeft: inside(this.props.direction === 'rtl' ? -left : left, scrollWidth, clientWidth),
        scrollTop: inside(top, scrollHeight, clientHeight),
        scrollUpdateWasRequested: false,
        verticalScrollDirection: way(before.scrollTop, top),
      }
    }, this.rest)
  }
  override render() {
    const { children, columnWidth, columnCount, direction, height, itemData, itemKey, rowCount, rowHeight, useIsScrolling, width } = this.props
    const places = this.read()
    const [columns, rows] = places
    const items: ReactNode[] = []
    if (columnCount > 0 && rowCount > 0) {
      const [[left, right], [top, bottom]] = this.ranges(places)
      const isRtl = direction === 'rtl'
      for (let rowIndex = top; rowIndex <= bottom; rowIndex++) {
        for (let columnIndex = left; columnIndex <= right; columnIndex++) {
          const key = rowIndex + ':' + columnIndex
          const style = this.styleOf(key, columns instanceof Fixed ? [columnWidth, direction, rowHeight] : [], () => {
            const [column, row] = [columns.at(columnIndex), rows.at(rowIndex)]
            return { position: 'absolute', left: isRtl ? undefined : column.offset, right: isRtl ? column.offset : undefined, top: row.offset, height: row.size, width: column.size }
          })
          items.push(createElement(children, { columnIndex, data: itemData, isScrolling: useIsScrolling ? this.state.isScrolling : undefined, key: itemKey ? itemKey({ columnIndex, data: itemData, rowIndex }) : key, rowIndex, style }))
        }
      }
    }
    return this.draw(this.onScroll, { height, width }, items, { height: rows.total(), width: columns.total() })
  }
}
export class FixedSizeGrid<T = Any> extends Grid<FixedSizeGridProps<T>> {
  protected readonly columns: Places = new Fixed()
  protected readonly rows: Places = new Fixed()
}
export class VariableSizeGrid<T = Any> extends Grid<VariableSizeGridProps<T>> {
  protected readonly columns: Measured = new Measured(this.props.estimatedColumnWidth || undefined)
  protected readonly rows: Measured = new Measured(this.props.estimatedRowHeight || undefined)
  resetAfterColumnIndex(columnIndex: number, shouldForceUpdate = true): void {
    this.resetAfterIndices({ columnIndex, shouldForceUpdate })
  }
  resetAfterRowIndex(rowIndex: number, shouldForceUpdate = true): void {
    this.resetAfterIndices({ rowIndex, shouldForceUpdate })
  }
  /** The sizes from these items on are other ones. */
  resetAfterIndices({ columnIndex, rowIndex, shouldForceUpdate = true }: { columnIndex?: number | undefined; rowIndex?: number | undefined; shouldForceUpdate?: boolean | undefined }): void {
    if (typeof columnIndex === 'number') this.columns.forget(columnIndex)
    if (typeof rowIndex === 'number') this.rows.forget(rowIndex)
    this.forgetStyles()
    if (shouldForceUpdate) this.forceUpdate()
  }
}

function differs(a: Any = {}, b: Any = {}): boolean {
  for (const name in a) if (!(name in b)) return true
  for (const name in b) if (a[name] !== b[name]) return true
  return false
}
/** For memo(Row, areEqual): the style is another object with the same values. */
export function areEqual({ style: before, ...a }: Readonly<object> & { style?: CSSProperties }, { style: after, ...b }: Readonly<object> & { style?: CSSProperties }): boolean {
  return !differs(before, after) && !differs(a, b)
}
/** The same for a class. */
export function shouldComponentUpdate(this: { props: Readonly<object>; state?: Readonly<object> | null }, nextProps: Readonly<object>, nextState: Readonly<object>): boolean {
  return !areEqual(this.props, nextProps) || differs(this.state ?? {}, nextState ?? {})
}
