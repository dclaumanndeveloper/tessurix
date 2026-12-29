// Long lists, tables and grids that draw only what is in view, with the names of react-virtuoso 4. See NOTICE.
import {
  type ComponentProps, type ComponentType, type Context, createContext, createElement, type HTMLProps, type Key, memo, type ReactElement, type ReactNode, type Ref, type RefAttributes,
  useContext, useEffect, useImperativeHandle, useLayoutEffect, useRef, useState, useSyncExternalStore,
} from 'react'
import { flushSync } from 'react-dom'
import {
  exactSize, type FlatIndexLocationWithAlign, type FlatScrollIntoViewLocation, type FollowOutput, type GridIndexLocation, GridBox, type GridProps, type GridStateSnapshot, type GridView, gapOf, type IndexLocationWithAlign,
  ListBox, type ListItem, type ListProps as ListOptions, type ListRange, type ListView, type LogLevel, LogLevel as levels, rectOf, type ScrollBox, type ScrollIntoViewLocation, type ScrollIntoViewLocationOptions,
  type ScrollSeekConfiguration, type SizeFunction, type SizeRange, sizeOf, type StateCallback, type StateSnapshot, windowOf,
} from '../virtuoso.js'

export type {
  CalculateViewLocation, CalculateViewLocationParams, ElementDimensions, FlatIndexLocationWithAlign, FlatScrollIntoViewLocation, FollowOutput, FollowOutputCallback, FollowOutputScalarType, Gap, GridIndexLocation, GridItem,
  GridStateSnapshot, GroupedScrollIntoViewLocation, GroupIndexLocationWithAlign, GroupItem, IndexLocationWithAlign, Item, ListItem, ListRange, LocationOptions, RecordItem, ScrollContainerState, ScrollIntoViewLocation,
  ScrollIntoViewLocationOptions, ScrollSeekConfiguration, ScrollSeekToggle, SizeFunction, SizeRange, StateCallback, StateSnapshot, WindowViewportInfo,
} from '../virtuoso.js'
export { LogLevel } from '../virtuoso.js'

// biome-ignore lint/suspicious/noExplicitAny: the defaults of the original types
type Any = any
export interface ContextProp<Context> {
  context: Context
}
type Box = HTMLDivElement | HTMLUListElement
export type ScrollerProps = Pick<ComponentProps<'div'>, 'children' | 'style' | 'tabIndex'> & RefAttributes<HTMLDivElement> & { 'data-testid'?: string; 'data-virtuoso-scroller'?: boolean }
export type ListProps<El extends Box = HTMLDivElement> = Pick<ComponentProps<'div'>, 'children' | 'style'> & RefAttributes<El> & { 'data-testid': string }
export type TopItemListProps = Pick<ComponentProps<'div'>, 'children' | 'style'>
export type GroupProps = Pick<ComponentProps<'div'>, 'children' | 'style'> & { 'data-index': number; 'data-item-index': number; 'data-known-size': number }
export type ItemProps<Data> = Pick<ComponentProps<'div'>, 'children' | 'style'> & { 'data-index': number; 'data-item-group-index'?: number | undefined; 'data-item-index': number; 'data-known-size': number; item: Data }
export interface ScrollSeekPlaceholderProps {
  groupIndex?: number
  height: number
  index: number
  type: 'group' | 'item'
}
export interface Components<Data = unknown, Context = unknown, ListEl extends Box = HTMLDivElement> {
  EmptyPlaceholder?: ComponentType<ContextProp<Context>> | undefined
  Footer?: ComponentType<ContextProp<Context>> | undefined
  Group?: ComponentType<GroupProps & ContextProp<Context>> | undefined
  Header?: ComponentType<ContextProp<Context>> | undefined
  Item?: ComponentType<ItemProps<Data> & ContextProp<Context>> | undefined
  List?: ComponentType<ListProps<ListEl> & ContextProp<Context>> | undefined
  Scroller?: ComponentType<ScrollerProps & ContextProp<Context>> | undefined
  ScrollSeekPlaceholder?: ComponentType<ScrollSeekPlaceholderProps & ContextProp<Context>> | undefined
  TopItemList?: ComponentType<TopItemListProps & ContextProp<Context>> | undefined
}
export type ComputeItemKey<Data, Context> = (index: number, item: Data, context: Context) => Key
export type ItemContent<Data, Context> = (index: number, data: Data, context: Context) => ReactNode
export type GroupContent<Context> = (index: number, context: Context) => ReactNode
export type GroupItemContent<Data, Context> = (index: number, groupIndex: number, data: Data, context: Context) => ReactNode
export type ListRootProps = Omit<HTMLProps<HTMLDivElement>, 'data' | 'ref'>
type Sides = number | { bottom: number; top: number } | undefined
export interface VirtuosoProps<Data, Context> extends ListRootProps {
  /** With few items, they go to the end of the list. */
  alignToBottom?: boolean | undefined
  atBottomStateChange?: ((atBottom: boolean) => void) | undefined
  atBottomThreshold?: number | undefined
  atTopStateChange?: ((atTop: boolean) => void) | undefined
  atTopThreshold?: number | undefined
  components?: Components<Data, Context, Any> | undefined
  computeItemKey?: ComputeItemKey<Data, Context> | undefined
  /** Goes to the components and to the functions of the list. */
  context?: Context | undefined
  /** Another element of the page has the scroll. */
  customScrollParent?: HTMLElement | undefined
  data?: readonly Data[] | undefined
  /** The first drawing does not measure an item to know its height. */
  defaultItemHeight?: number | undefined
  endReached?: ((index: number) => void) | undefined
  /** To put items before the others without a jump: lower it by as many as came. */
  firstItemIndex?: number | undefined
  fixedGroupHeight?: number | undefined
  /** All items have this height, and none is measured. */
  fixedItemHeight?: number | undefined
  /** With the list at its end, a new item takes the scroll with it. */
  followOutput?: FollowOutput | undefined
  headerFooterTag?: string | undefined
  heightEstimates?: number[] | undefined
  horizontalDirection?: boolean | undefined
  increaseViewportBy?: Sides
  /** For the server, that does not know the height of the list. */
  initialItemCount?: number | undefined
  initialScrollTop?: number | undefined
  initialTopMostItemIndex?: IndexLocationWithAlign | number | undefined
  isScrolling?: ((isScrolling: boolean) => void) | undefined
  itemContent?: ItemContent<Data, Context> | undefined
  itemSize?: SizeFunction | undefined
  itemsRendered?: ((items: ListItem<Data>[]) => void) | undefined
  logLevel?: LogLevel | undefined
  minOverscanItemCount?: Sides
  overscan?: number | { main: number; reverse: number } | undefined
  rangeChanged?: ((range: ListRange) => void) | undefined
  /** What getState gave. */
  restoreStateFrom?: StateSnapshot | undefined
  scrollerRef?: ((ref: HTMLElement | null | Window) => Any) | undefined
  scrollIntoViewOnChange?: ((params: { context: Context; scrollingInProgress: boolean; totalCount: number }) => ScrollIntoViewLocation | false | null | undefined) | undefined
  /** Draws something light while the scroll is fast. */
  scrollSeekConfiguration?: false | ScrollSeekConfiguration | undefined
  skipAnimationFrameInResizeObserver?: boolean | undefined
  startReached?: ((index: number) => void) | undefined
  topItemCount?: number | undefined
  totalCount?: number | undefined
  totalListHeightChanged?: ((height: number) => void) | undefined
  useWindowScroll?: boolean | undefined
}
export interface GroupedVirtuosoProps<Data, Context> extends Omit<VirtuosoProps<Data, Context>, 'itemContent' | 'totalCount'> {
  groupContent?: GroupContent<Context> | undefined
  /** How many items each group has. */
  groupCounts?: number[] | undefined
  itemContent?: GroupItemContent<Data, Context> | undefined
}
export interface VirtuosoHandle {
  autoscrollToBottom(): void
  getState(stateCb: StateCallback): void
  scrollBy(location: ScrollToOptions): void
  scrollIntoView(location: FlatScrollIntoViewLocation | number): void
  scrollTo(location: ScrollToOptions): void
  scrollToIndex(location: FlatIndexLocationWithAlign | number): void
}
export interface GroupedVirtuosoHandle extends Omit<VirtuosoHandle, 'scrollIntoView' | 'scrollToIndex'> {
  scrollIntoView(location: ScrollIntoViewLocation | number): void
  scrollToIndex(location: IndexLocationWithAlign | number): void
}

export interface FillerRowProps {
  height: number
}
export type FixedFooterContent = (() => ReactNode) | null
export type FixedHeaderContent = (() => ReactNode) | null
export type TableProps = Pick<ComponentProps<'table'>, 'children' | 'style'>
export type TableBodyProps = Pick<ComponentProps<'tbody'>, 'children' | 'className' | 'style'> & RefAttributes<HTMLTableSectionElement> & { 'data-testid': string }
type TablePart<Tag extends 'tfoot' | 'thead', Context> = ComponentType<Pick<ComponentProps<Tag>, 'children' | 'style'> & RefAttributes<HTMLTableSectionElement> & ContextProp<Context>> | undefined
export type TableRootProps = Omit<HTMLProps<HTMLTableElement>, 'data' | 'ref'>
export interface TableComponents<Data = unknown, Context = unknown> {
  EmptyPlaceholder?: ComponentType<ContextProp<Context>> | undefined
  FillerRow?: ComponentType<FillerRowProps & ContextProp<Context>> | undefined
  Group?: ComponentType<GroupProps & ContextProp<Context>> | undefined
  Scroller?: ComponentType<ScrollerProps & ContextProp<Context>> | undefined
  ScrollSeekPlaceholder?: ComponentType<ScrollSeekPlaceholderProps & ContextProp<Context>> | undefined
  Table?: ComponentType<TableProps & ContextProp<Context>> | undefined
  TableBody?: ComponentType<TableBodyProps & ContextProp<Context>> | undefined
  TableFoot?: TablePart<'tfoot', Context>
  TableHead?: TablePart<'thead', Context>
  TableRow?: ComponentType<ItemProps<Data> & ContextProp<Context>> | undefined
}
export interface TableVirtuosoProps<Data, Context> extends Omit<VirtuosoProps<Data, Context>, 'components' | 'headerFooterTag'> {
  components?: TableComponents<Data, Context> | undefined
  /** Rows that stay in view at the end of the table. */
  fixedFooterContent?: FixedFooterContent | undefined
  /** Rows that stay in view at the top of the table. */
  fixedHeaderContent?: FixedHeaderContent | undefined
}
export interface GroupedTableVirtuosoProps<Data, Context> extends Omit<TableVirtuosoProps<Data, Context>, 'itemContent' | 'totalCount'> {
  groupContent?: GroupContent<Context> | undefined
  groupCounts?: number[] | undefined
  itemContent?: GroupItemContent<Data, Context> | undefined
}
export type TableVirtuosoHandle = Omit<VirtuosoHandle, 'autoscrollToBottom'>
export interface GroupedTableVirtuosoHandle extends Omit<GroupedVirtuosoHandle, 'autoscrollToBottom' | 'scrollIntoView'> {
  scrollIntoView(location: ScrollIntoViewLocationOptions): void
}

export interface GridScrollSeekPlaceholderProps {
  height: number
  index: number
  width: number
}
export type GridItemProps = Pick<ComponentProps<'div'>, 'children' | 'className' | 'style'> & RefAttributes<HTMLDivElement> & { 'data-index': number }
export type GridListProps<El extends Box = HTMLDivElement> = Pick<ComponentProps<'div'>, 'children' | 'className' | 'style'> & RefAttributes<El> & { 'data-testid': string }
export interface GridComponents<Context = Any, ListEl extends Box = HTMLDivElement> {
  Footer?: ComponentType<ContextProp<Context>> | undefined
  Header?: ComponentType<ContextProp<Context>> | undefined
  Item?: ComponentType<GridItemProps & ContextProp<Context>> | undefined
  List?: ComponentType<GridListProps<ListEl> & ContextProp<Context>> | undefined
  Scroller?: ComponentType<ScrollerProps & ContextProp<Context>> | undefined
  ScrollSeekPlaceholder?: ComponentType<GridScrollSeekPlaceholderProps & ContextProp<Context>> | undefined
}
export type GridComputeItemKey<Data, Context> = (index: number, item: Data, context: Context) => Key
export type GridItemContent<Data, Context> = (index: number, data: Data, context: Context) => ReactNode
export type GridRootProps = Omit<HTMLProps<HTMLDivElement>, 'data' | 'ref'>
export interface VirtuosoGridProps<Data, Context = unknown> extends GridRootProps {
  atBottomStateChange?: ((atBottom: boolean) => void) | undefined
  atTopStateChange?: ((atTop: boolean) => void) | undefined
  components?: GridComponents<Context, Any> | undefined
  computeItemKey?: GridComputeItemKey<Data, Context> | undefined
  context?: Context | undefined
  customScrollParent?: HTMLElement | undefined
  data?: readonly Data[] | undefined
  endReached?: ((index: number) => void) | undefined
  headerFooterTag?: string | undefined
  increaseViewportBy?: Sides
  initialItemCount?: number | undefined
  initialTopMostItemIndex?: GridIndexLocation | undefined
  isScrolling?: ((isScrolling: boolean) => void) | undefined
  itemClassName?: string | undefined
  itemContent?: GridItemContent<Data, Context> | undefined
  listClassName?: string | undefined
  logLevel?: LogLevel | undefined
  overscan?: number | { main: number; reverse: number } | undefined
  rangeChanged?: ((range: ListRange) => void) | undefined
  readyStateChanged?: ((ready: boolean) => void) | undefined
  restoreStateFrom?: GridStateSnapshot | null | undefined
  scrollerRef?: ((ref: HTMLElement | null) => Any) | undefined
  scrollSeekConfiguration?: false | ScrollSeekConfiguration | undefined
  startReached?: ((index: number) => void) | undefined
  stateChanged?: ((state: GridStateSnapshot) => void) | undefined
  totalCount?: number | undefined
  useWindowScroll?: boolean | undefined
}
export interface VirtuosoGridHandle {
  scrollBy(location: ScrollToOptions): void
  scrollTo(location: ScrollToOptions): void
  scrollToIndex(location: GridIndexLocation): void
}

export interface VirtuosoMockContextValue {
  itemHeight: number
  viewportHeight: number
}
/** For tests in a page without sizes, such as jsdom. */
export const VirtuosoMockContext: Context<VirtuosoMockContextValue | undefined> = /* @__PURE__ */ createContext<VirtuosoMockContextValue | undefined>(undefined)
export interface VirtuosoGridMockContextValue {
  itemHeight: number
  itemWidth: number
  viewportHeight: number
  viewportWidth: number
}
export const VirtuosoGridMockContext: Context<VirtuosoGridMockContextValue | undefined> = /* @__PURE__ */ createContext<VirtuosoGridMockContextValue | undefined>(undefined)

// ---------- What they share ----------
type AnyProps = Record<string, Any>
type OwnProps = ListOptions & AnyProps
type List = ListBox<OwnProps>
type Grid = GridBox<GridProps & AnyProps>
const useBeforePaint = typeof document === 'undefined' ? useEffect : useLayoutEffect
/** An element of the page does not know the context. */
const withContext = (part: unknown, context: unknown): AnyProps => (typeof part === 'string' ? {} : { context })
const own = /* @__PURE__ */ new Set(
  /* @__PURE__ */ (
    'alignToBottom atBottomStateChange atBottomThreshold atTopStateChange atTopThreshold children components computeItemKey context customScrollParent data defaultItemHeight endReached firstItemIndex fixedFooterContent fixedGroupHeight ' +
    'fixedHeaderContent fixedItemHeight followOutput groupContent groupCounts groupIndices headerFooterTag heightEstimates horizontalDirection increaseViewportBy initialItemCount initialScrollTop initialTopMostItemIndex isScrolling ' +
    'itemClassName itemContent itemSize itemsRendered listClassName logLevel minOverscanItemCount overscan rangeChanged readyStateChanged ref restoreStateFrom scrollerRef scrollIntoViewOnChange scrollSeekConfiguration ' +
    'skipAnimationFrameInResizeObserver startReached stateChanged topItemCount totalCount totalListHeightChanged useWindowScroll'
  ).split(' '),
)
const rest = (props: AnyProps) => Object.fromEntries(Object.entries(props).filter(([name]) => !own.has(name)))

/** Runs when the size of an element changes, and after each drawing of it. */
function useSize(measure: (el: HTMLElement) => void, isAtOnce = false, isOn = true): Ref<Any> {
  const ref = useRef<HTMLElement | null>(null)
  const last = useRef(measure)
  last.current = measure
  const eye = useRef<{ observer: ResizeObserver; view: Window; frame: number } | null>(null)
  useBeforePaint(() => {
    const el = ref.current
    if (!el || !isOn) return
    const view = windowOf(el)
    if (eye.current?.view !== view) {
      const next = {
        view,
        frame: 0,
        observer: new view.ResizeObserver(() => {
          const run = () => {
            if (ref.current?.offsetParent) last.current(ref.current)
          }
          view.cancelAnimationFrame(next.frame)
          if (isAtOnce) run()
          else next.frame = view.requestAnimationFrame(run)
        }),
      }
      eye.current = next
    }
    const { observer } = eye.current
    observer.observe(el)
    return () => observer.unobserve(el)
  })
  useBeforePaint(
    () => () => {
      eye.current?.view.cancelAnimationFrame(eye.current.frame)
      eye.current = null
    },
    [],
  )
  return ref
}

/** Creates the numbers of a list, gives them the props and draws again when they change. */
function useBox<View, B extends ScrollBox<Any, View> & { update: (props: Any) => void }>(create: () => B, props: AnyProps): B {
  const [box] = useState(create)
  useBeforePaint(() => box.mount(), [box])
  useBeforePaint(() => {
    if (box.props !== props) box.update(props)
  })
  return box
}
const useView = <View>(box: ScrollBox<Any, View>): View => {
  const view = useSyncExternalStore(box.subscribe, () => box.view, () => box.view)
  useBeforePaint(() => box.committed(view))
  return view
}

const inside = { height: '100%', outline: 'none', overflowY: 'auto', position: 'relative', WebkitOverflowScrolling: 'touch' }
const sideways = { outline: 'none', overflowX: 'auto', position: 'relative' }
type ScrollerOf = { box: ScrollBox<Any, { props: AnyProps; totalHeight: number; deviation?: number }>; root: AnyProps; children?: ReactNode }
/** The element that scrolls, or that has the height of the list when the page scrolls. */
function Scroller({ box, root: { style, ...root }, children }: ScrollerOf): ReactElement {
  const { props, totalHeight, deviation = 0 } = box.view
  const part = props.components?.Scroller ?? 'div'
  const ref = useRef<HTMLElement>(null)
  const { customScrollParent: parent, horizontalDirection, scrollerRef } = props
  const isOutside = box.isOutside
  useBeforePaint(() => {
    const el = ref.current
    if (!el) return
    box.draw = flushSync
    const detach = box.attach(isOutside ? (parent ?? windowOf(el)) : el)
    box.held()
    return detach
  }, [box, part, isOutside, parent, scrollerRef, horizontalDirection])
  return createElement(
    part,
    {
      ...(!isOutside && { 'data-testid': 'virtuoso-scroller' }),
      'data-virtuoso-scroller': true,
      ref,
      style: isOutside ? { position: 'relative', ...style, ...(totalHeight && { height: totalHeight + deviation }) } : { ...(horizontalDirection ? sideways : inside), ...style },
      ...(!isOutside && { tabIndex: 0 }),
      ...root,
      ...withContext(part, props.context),
    },
    children,
  )
}
const full = { height: '100%', position: 'absolute', top: 0, width: '100%' }
/** What is seen of the list. */
function Viewport({ box, isMarked, top = 0, alignToBottom, onSize, isAtOnce, children }: { box: ScrollBox<Any, { props: AnyProps }>; isMarked: boolean; top?: number; alignToBottom?: boolean | undefined; onSize: (el: HTMLElement) => void; isAtOnce?: boolean | undefined; children?: ReactNode }): ReactElement {
  const { customScrollParent: parent, useWindowScroll } = box.view.props
  const { isOutside } = box
  const look = () => {
    const rect = ref.current && rectOf(ref.current, parent)
    if (rect) box.onRect(rect)
  }
  const ref = useSize((el) => (isOutside ? look() : onSize(el)), isAtOnce) as { current: HTMLElement | null }
  useEffect(() => {
    const el = ref.current
    if (!isOutside || !el) return
    const view = windowOf(parent ?? el)
    const target = parent ?? view
    target.addEventListener('scroll', look)
    let frame = 0
    const observer = parent && new view.ResizeObserver(() => {
      frame = view.requestAnimationFrame(look)
    })
    if (parent) observer?.observe(parent)
    else view.addEventListener('resize', look)
    return () => {
      target.removeEventListener('scroll', look)
      view.removeEventListener('resize', look)
      observer?.disconnect()
      view.cancelAnimationFrame(frame)
    }
  }, [isOutside, parent])
  const style = { ...full, ...(alignToBottom && { display: 'flex', flexDirection: 'column' }), ...(isOutside && (useWindowScroll ? { position: 'relative', top: -top } : {})) }
  return createElement('div', { ...(isMarked && { 'data-viewport-type': isOutside ? 'window' : 'element' }), ref, style } as Any, children)
}
type EndOf = { box: { setSize: (field: 'footerHeight' | 'headerHeight', value: number) => void }; field: 'footerHeight' | 'headerHeight'; part: Any; context: unknown; tag: Any; isAtOnce?: boolean | undefined }
/** The header or the footer, inside what scrolls. */
const End = /* @__PURE__ */ memo(({ box, field, part, context, tag = 'div', isAtOnce }: EndOf): ReactElement | null => {
  const ref = useSize((el) => box.setSize(field, sizeOf(el, 'height')), isAtOnce)
  return part ? createElement(tag, { ref }, createElement(part, withContext(part, context))) : null
})
/** The list between its header and its footer. */
function ends(box: EndOf['box'], { components, context, headerFooterTag: tag, skipAnimationFrameInResizeObserver: isAtOnce }: AnyProps, list: ReactNode): ReactNode[] {
  const shared = { box, context, tag, isAtOnce }
  return [createElement(End, { ...shared, field: 'headerHeight', part: components?.Header, key: 'header' }), list, createElement(End, { ...shared, field: 'footerHeight', part: components?.Footer, key: 'footer' })]
}
const keyOf = (index: number): Key => index

// ---------- The list ----------
/** The heights of the items on the page that are not the ones that the list knows. */
function sizesIn(el: HTMLElement, list: List): SizeRange[] {
  const { horizontalDirection, itemSize } = list.props
  const ranges: SizeRange[] = []
  for (const child of el.children as unknown as HTMLElement[]) {
    const { index: place, knownSize } = child.dataset
    if (place === undefined) continue
    const index = Number.parseInt(place, 10)
    const size = itemSize ? itemSize(child, horizontalDirection ? 'offsetWidth' : 'offsetHeight') : sizeOf(child, horizontalDirection ? 'width' : 'height')
    if (!size) list.log('Zero-sized element, this should not happen', { child }, levels.ERROR)
    if (size === Number.parseFloat(knownSize ?? '')) continue
    const last = ranges.at(-1)
    if (last && last.size === size && last.endIndex === index - 1) last.endIndex++
    else ranges.push({ endIndex: index, size, startIndex: index })
  }
  return ranges
}
const useItems = (list: List, isTop: boolean, isAtOnce: boolean | undefined) =>
  useSize(
    (el) => {
      const { horizontalDirection } = list.props
      const { columnGap, rowGap } = getComputedStyle(el)
      const name = horizontalDirection ? 'column-gap' : 'row-gap'
      list.onItems(sizesIn(el, list), gapOf(name, horizontalDirection ? columnGap : rowGap, list.log), !isTop)
    },
    isAtOnce,
    list.isMeasuring,
  )
const still = { overflowAnchor: 'none' }
const sideItem = { overflowAnchor: 'none', display: 'inline-block', height: '100%' }
const sticky = { overflowAnchor: 'none', position: 'sticky', zIndex: 1 }
/** Items, groups and what is in their place while the scroll is fast. */
function drawItems({ view, isTop, group, row, light, groupStyle, itemStyle, text }: { view: ListView<OwnProps>; isTop: boolean; group: Any; row: Any; light: Any; groupStyle: AnyProps; itemStyle: (offset: number) => AnyProps; text: [item: (index: number) => ReactNode, group: (index: number) => ReactNode] }): ReactNode[] {
  const { state, props, isSeeking } = view
  const { context, computeItemKey = keyOf, itemContent = text[0], groupContent = text[1], groupCounts } = props
  let top = 0
  return (isTop ? state.topItems : state.items).map((item) => {
    const { data, index, originalIndex, size, type } = item
    const groupIndex = type ? undefined : item.groupIndex
    const key = computeItemKey((originalIndex ?? 0) + state.firstItemIndex, data as never, context as never)
    const offset = top
    top += size
    if (isSeeking) return createElement(light, { ...withContext(light, context), height: size, index, key, type: type ?? 'item', ...(!type && { groupIndex }) })
    const marks = { 'data-index': originalIndex, 'data-item-index': index, 'data-known-size': size, key }
    if (type) return createElement(group, { ...withContext(group, context), ...marks, style: groupStyle }, groupContent(index, context))
    const children = groupCounts?.length ? itemContent(index, groupIndex, data, context) : itemContent(index, data, context)
    return createElement(row, { ...withContext(row, context), ...(typeof row !== 'string' && { item: data }), ...marks, 'data-item-group-index': groupIndex, style: itemStyle(offset) }, children)
  })
}
const Filler = ({ height }: { height: number }) => createElement('div', { style: { height } })
const listText: [(index: number) => ReactNode, (index: number) => ReactNode] = [(index) => `Item ${index}`, (index) => `Group ${index}`]
type ItemsOf = { list: List; view: ListView<OwnProps>; isTop?: boolean }
const Items = /* @__PURE__ */ memo(({ list, view, isTop = false }: ItemsOf): ReactElement => {
  const { props, state, deviation, isFound } = view
  const { alignToBottom, components = {}, context, horizontalDirection } = props
  const ref = useItems(list, isTop, props.skipAnimationFrameInResizeObserver)
  const { EmptyPlaceholder: empty, List: part = 'div' } = components
  if (!isTop && !state.totalCount && empty) return createElement(empty, withContext(empty, context))
  const margin = deviation || (alignToBottom ? 'auto' : 0)
  const { offsetBottom, offsetTop } = state
  const style = isTop
    ? {}
    : {
        boxSizing: 'border-box',
        ...(horizontalDirection
          ? { display: 'inline-block', height: '100%', marginInlineStart: margin, paddingInlineEnd: offsetBottom, paddingInlineStart: offsetTop, whiteSpace: 'nowrap' }
          : { marginTop: margin, paddingBottom: offsetBottom, paddingTop: offsetTop }),
        ...(!isFound && { visibility: 'hidden' }),
      }
  return createElement(
    part,
    { ...withContext(part, context), 'data-testid': isTop ? 'virtuoso-top-item-list' : 'virtuoso-item-list', ref, style },
    drawItems({ view, isTop, group: components.Group ?? 'div', row: components.Item ?? 'div', light: components.ScrollSeekPlaceholder ?? Filler, groupStyle: sticky, itemStyle: () => (horizontalDirection ? sideItem : still), text: listText }),
  )
})
function usePretend(list: List): void {
  const mock = useContext(VirtuosoMockContext)
  useEffect(() => {
    if (mock) list.pretend(mock.viewportHeight, mock.itemHeight)
  }, [mock, list])
}
/** What a list and a table do the same way. */
function useList(props: AnyProps, inside: (list: List, view: ListView<OwnProps>) => ReactNode[], top?: (list: List, view: ListView<OwnProps>) => ReactNode): ReactElement {
  const list = useBox(() => new ListBox<OwnProps>(props), props)
  const view = useView(list)
  usePretend(list)
  useImperativeHandle(props.ref as Ref<unknown>, () => {
    const { autoscrollToBottom, getState, scrollBy, scrollIntoView, scrollTo, scrollToIndex } = list
    return { autoscrollToBottom, getState, scrollBy, scrollIntoView, scrollTo, scrollToIndex }
  }, [list])
  const { alignToBottom, horizontalDirection, skipAnimationFrameInResizeObserver: isAtOnce } = view.props
  const onSize = (el: HTMLElement) => list.setSize('viewportHeight', sizeOf(el, horizontalDirection ? 'width' : 'height'))
  return createElement(Scroller, { box: list, root: rest(props) }, top?.(list, view), createElement(Viewport, { box: list, isMarked: true, onSize, isAtOnce, ...(top && { alignToBottom, top: view.state.topListHeight }) }, ...inside(list, view)))
}
type Element<P, Handle> = P & { ref?: Ref<Handle> | undefined }
const draw = (props: AnyProps): ReactElement =>
  useList(
    props,
    (list, view) => ends(list, view.props, createElement(Items, { list, view, key: 'list' })),
    (list, view) => {
      if (!list.hasTop) return null
      const { components, context } = view.props
      const part: Any = components?.TopItemList ?? 'div'
      return createElement(part, { ...withContext(part, context), style: { marginTop: `${view.headerHeight}px`, position: 'sticky', top: 0, width: '100%', zIndex: 1 } }, createElement(Items, { list, view, isTop: true }))
    },
  )
export const Virtuoso = draw as <ItemData = Any, Context = Any>(props: Element<VirtuosoProps<ItemData, Context>, VirtuosoHandle>) => ReactElement
export const GroupedVirtuoso = draw as <ItemData = Any, Context = Any>(props: Element<GroupedVirtuosoProps<ItemData, Context>, GroupedVirtuosoHandle>) => ReactElement

// ---------- The table ----------
const tableText: [(index: number) => ReactNode, (index: number) => ReactNode] = [(index) => createElement('td', null, 'Item $', index), (index) => createElement('td', { colSpan: 1000 }, 'Group ', index)]
const FillerRow = ({ height }: FillerRowProps) => createElement('tr', null, createElement('td', { style: { border: 0, height, padding: 0 } }))
const LightRow = ({ height }: FillerRowProps) => createElement('tr', null, createElement('td', { style: { height } }))
const Rows = /* @__PURE__ */ memo(({ list, view }: ItemsOf): ReactElement => {
  const { alignPadding, props, state, deviation, fixedHeaderHeight } = view
  const { components = {}, context } = props
  const ref = useItems(list, false, props.skipAnimationFrameInResizeObserver)
  const { EmptyPlaceholder: empty, FillerRow: filler = FillerRow, TableBody: part = 'tbody', TableRow: row = 'tr', Group: group = 'tr', ScrollSeekPlaceholder: light = LightRow } = components
  if (!state.totalCount && empty) return createElement(empty, withContext(empty, context))
  const shared = { view, group, row, light, groupStyle: { ...sticky, zIndex: 2, top: fixedHeaderHeight }, text: tableText }
  const fill = (height: number, key: string) => (height > 0 ? createElement(filler, { key, context, height }) : null)
  return createElement(
    part,
    { 'data-testid': 'virtuoso-item-list', ref, ...withContext(part, context), ...(deviation && { style: { marginTop: deviation } }) },
    fill(state.offsetTop + alignPadding + deviation - state.topListHeight, 'padding-top'),
    list.hasTop ? drawItems({ ...shared, isTop: true, itemStyle: (offset) => ({ ...sticky, zIndex: 2, top: fixedHeaderHeight + offset }) }) : null,
    drawItems({ ...shared, isTop: false, itemStyle: () => still }),
    fill(state.offsetBottom, 'padding-bottom'),
  )
})
/** The rows that stay in view. */
function Fixed({ list, field, part, context, style, isAtOnce, children }: { list: List; field: 'fixedFooterHeight' | 'fixedHeaderHeight'; part: Any; context: unknown; style: AnyProps; isAtOnce?: boolean | undefined; children: ReactNode }): ReactElement {
  const ref = useSize((el) => list.setSize(field, sizeOf(el, 'height')), isAtOnce)
  return createElement(part, { ref, style, ...withContext(part, context) }, children)
}
const drawTable = (props: AnyProps): ReactElement =>
  useList(props, (list, view) => {
    const { components = {}, context, fixedFooterContent: footer, fixedHeaderContent: header, skipAnimationFrameInResizeObserver: isAtOnce } = view.props
    const { Table: table = 'table', TableFoot: foot = 'tfoot', TableHead: head = 'thead' } = components
    const shared = { list, context, isAtOnce }
    return [
      createElement(
        table,
        { key: 'table', style: { borderSpacing: 0, overflowAnchor: 'none' }, ...withContext(table, context) },
        header ? createElement(Fixed, { ...shared, field: 'fixedHeaderHeight', part: head, style: { position: 'sticky', top: 0, zIndex: 2 } } as Any, header()) : null,
        createElement(Rows, { list, view }),
        footer ? createElement(Fixed, { ...shared, field: 'fixedFooterHeight', part: foot, style: { bottom: 0, position: 'sticky', zIndex: 1 } } as Any, footer()) : null,
      ),
    ]
  })
export const TableVirtuoso = drawTable as <ItemData = Any, Context = Any>(props: Element<TableVirtuosoProps<ItemData, Context>, TableVirtuosoHandle>) => ReactElement
export const GroupedTableVirtuoso = drawTable as <ItemData = Any, Context = Any>(props: Element<GroupedTableVirtuosoProps<ItemData, Context>, GroupedTableVirtuosoHandle>) => ReactElement

// ---------- The grid ----------
const Cells = /* @__PURE__ */ memo(({ grid, view }: { grid: Grid; view: GridView<GridProps & AnyProps> }): ReactElement | null => {
  const { state, props, isSeeking } = view
  const { components = {}, computeItemKey = keyOf, context, itemClassName = 'virtuoso-grid-item', itemContent = listText[0], listClassName = 'virtuoso-grid-list' } = props
  const ref = useSize((el) => {
    const { columnGap, rowGap } = getComputedStyle(el)
    const first = el.firstElementChild
    grid.onItems(first ? { height: exactSize(first, 'height'), width: exactSize(first, 'width') } : undefined, { column: gapOf('column-gap', columnGap, grid.log), row: gapOf('row-gap', rowGap, grid.log) })
  })
  const { List: list = 'div', Item: cell = 'div', ScrollSeekPlaceholder: light = 'div' } = components
  return createElement(
    list,
    { className: listClassName, ref, ...withContext(list, context), 'data-testid': 'virtuoso-item-list', style: { paddingBottom: state.offsetBottom, paddingTop: state.offsetTop } } as Any,
    state.items.map(({ data, index }) => {
      const key = computeItemKey(index, data, context)
      if (isSeeking) return createElement(light, { ...withContext(light, context), height: state.itemHeight, index, key, width: state.itemWidth } as Any)
      return createElement(cell, { ...withContext(cell, context), className: itemClassName, 'data-index': index, key } as Any, itemContent(index, data, context))
    }),
  )
})
const drawGrid = (props: AnyProps): ReactElement => {
  const grid = useBox(() => new GridBox<GridProps & AnyProps>(props), props)
  const view = useView(grid)
  const mock = useContext(VirtuosoGridMockContext)
  useEffect(() => {
    if (mock) grid.pretend({ height: mock.viewportHeight, width: mock.viewportWidth }, { height: mock.itemHeight, width: mock.itemWidth })
  }, [mock, grid])
  useImperativeHandle(props.ref as Ref<unknown>, () => {
    const { scrollBy, scrollTo, scrollToIndex } = grid
    return { scrollBy, scrollTo, scrollToIndex }
  }, [grid])
  const onSize = (el: HTMLElement) => grid.setViewport({ height: exactSize(el, 'height'), width: exactSize(el, 'width') })
  return createElement(Scroller, { box: grid, root: rest(props) }, createElement(Viewport, { box: grid, isMarked: false, onSize }, ...ends(grid, view.props, createElement(Cells, { grid, view, key: 'list' }))))
}
export const VirtuosoGrid = drawGrid as <ItemData = Any, Context = Any>(props: Element<VirtuosoGridProps<ItemData, Context>, VirtuosoGridHandle>) => ReactElement
