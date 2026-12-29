// Loads more when the list comes near its end: the component and the hook of the react-infinite-scroll-component package.
import { type AriaAttributes, type AriaRole, type CSSProperties, createElement, type ReactElement, type ReactNode, type RefObject, useCallback, useEffect, useRef, useState } from 'react'
import { useEventCallback } from '../helpers.js'

// biome-ignore lint/suspicious/noExplicitAny: what it returns is not used.
type Fn = () => any
export interface UseInfiniteScrollOptions {
  next: Fn
  hasMore: boolean
  /** How many items there are now. next() runs again only after it changes. */
  dataLength: number
  /** 0.8, '80%' or '200px'. */
  scrollThreshold?: number | string | undefined
  scrollableTarget?: HTMLElement | string | null | undefined
  inverse?: boolean | undefined
}
export interface UseInfiniteScrollResult {
  sentinelRef: RefObject<HTMLElement | null>
  isLoading: boolean
}
export interface Props extends AriaAttributes, UseInfiniteScrollOptions {
  children?: ReactNode
  loader: ReactNode
  endMessage?: ReactNode
  style?: CSSProperties | undefined
  /** With it, the list itself scrolls, and not the page. */
  height?: number | string | undefined
  /** For children that are not a list. */
  hasChildren?: boolean | undefined
  pullDownToRefresh?: boolean | undefined
  pullDownToRefreshContent?: ReactNode
  releaseToRefreshContent?: ReactNode
  pullDownToRefreshThreshold?: number | undefined
  refreshFunction?: Fn | undefined
  // biome-ignore lint/suspicious/noExplicitAny: the version 6 gave the event of the mouse in its types.
  onScroll?: ((event: any) => any) | undefined
  initialScrollY?: number | undefined
  className?: string | undefined
  role?: AriaRole | undefined
  tabIndex?: number | undefined
  id?: string | undefined
}
const wrong = (text: string) => {
  console.warn(text)
  return [80, '%'] as const
}
function partsOf(threshold: number | string): readonly [number, 'px' | '%'] {
  if (typeof threshold === 'number') return [threshold * 100, '%']
  if (typeof threshold !== 'string') return wrong('scrollThreshold should be string or number')
  const [, size, unit] = /^(\d*(?:\.\d+)?)(px|%)$/.exec(threshold) ?? []
  return unit ? [Number.parseFloat(size as string), unit as 'px' | '%'] : wrong('scrollThreshold format is invalid. Valid formats: "120px", "50%"...')
}
const nodeOf = (target: HTMLElement | string | null | undefined) => {
  if (target === null) console.warn('You are trying to pass scrollableTarget but it is null. This might happen because the element may not have been added to DOM yet.')
  return typeof target === 'string' ? document.getElementById(target) : target instanceof HTMLElement ? target : null
}

/** next() once for each length of the list. */
function useNext(next: Fn, dataLength: number): [loading: boolean, load: () => void] {
  const [loading, setLoading] = useState(false)
  const busy = useRef(false)
  useEffect(() => {
    busy.current = false
    setLoading(false)
  }, [dataLength])
  const load = useEventCallback(() => {
    if (busy.current) return
    busy.current = true
    setLoading(true)
    next?.()
  })
  return [loading, load]
}
/** Watches the end of the list, a little before it comes to the screen. */
function useSentinel(sentinel: RefObject<Element | null>, rootOf: () => Element | null, load: () => void, active: boolean, threshold: number | string, inverse: boolean) {
  useEffect(() => {
    if (!active || !sentinel.current) return
    const [size, unit] = partsOf(threshold)
    const margin = (unit === '%' ? 100 - size : size) + unit
    const watch = new IntersectionObserver(([entry]) => entry?.isIntersecting && load(), { root: rootOf(), rootMargin: inverse ? `${margin} 0px 0px 0px` : `0px 0px ${margin} 0px` })
    watch.observe(sentinel.current)
    return () => watch.disconnect()
  }, [active, threshold, inverse, rootOf, load, sentinel])
}
export function useInfiniteScroll({ next, hasMore, dataLength, scrollThreshold = 0.8, scrollableTarget, inverse = false }: UseInfiniteScrollOptions): UseInfiniteScrollResult {
  const sentinelRef = useRef<HTMLElement>(null)
  const [isLoading, load] = useNext(next, dataLength)
  const rootOf = useCallback(() => (scrollableTarget ? nodeOf(scrollableTarget) : null), [scrollableTarget])
  useSentinel(sentinelRef, rootOf, load, hasMore, scrollThreshold, inverse)
  return { sentinelRef, isLoading }
}

/** The version 6 looks only when the page scrolls, and at most once in 150 ms. */
function useScrolled(run: (event: Event) => void, active: boolean, elOf: () => HTMLElement | Window, deps: string) {
  const call = useEventCallback(run)
  useEffect(() => {
    if (!active) return
    const el = elOf()
    let last = 0
    let timer: ReturnType<typeof setTimeout> | undefined
    const scrolled = (event: Event) => {
      clearTimeout(timer)
      const now = () => {
        last = Date.now()
        call(event)
      }
      const left = last + 150 - Date.now()
      if (left > 0) timer = setTimeout(now, 150)
      else now()
    }
    el.addEventListener('scroll', scrolled)
    return () => {
      clearTimeout(timer)
      el.removeEventListener('scroll', scrolled)
    }
  }, [active, deps])
}
function useList(props: Props, classic: boolean): ReactElement {
  const {
    next,
    hasMore,
    children,
    loader,
    scrollThreshold = 0.8,
    endMessage,
    style,
    height,
    scrollableTarget,
    hasChildren,
    inverse = false,
    pullDownToRefresh = false,
    pullDownToRefreshContent = classic ? createElement('h3', null, 'Pull down to refresh') : undefined,
    releaseToRefreshContent = classic ? createElement('h3', null, 'Release to refresh') : undefined,
    pullDownToRefreshThreshold = 100,
    refreshFunction,
    onScroll,
    dataLength,
    initialScrollY,
    className,
    ...rest
  } = props
  const list = useRef<HTMLDivElement>(null)
  const sentinel = useRef<HTMLDivElement>(null)
  const pulled = useRef<HTMLDivElement>(null)
  const [distance, setDistance] = useState(0)
  const [breached, setBreached] = useState(false)
  const [loading, load] = useNext(next, dataLength)
  const rootOf = useCallback((): HTMLElement | null => (height ? list.current : nodeOf(scrollableTarget)), [height, scrollableTarget])
  const elOf = () => rootOf() ?? window

  useEffect(() => {
    if (dataLength === undefined) throw new Error('mandatory prop "dataLength" is missing. The prop is needed when loading more content. Check README.md for usage')
    if (pullDownToRefresh && typeof refreshFunction !== 'function') throw new Error('Mandatory prop "refreshFunction" missing. Pull Down To Refresh functionality will not work as expected. Check README.md for usage')
    const el = typeof initialScrollY === 'number' ? rootOf() : null
    if (el && el.scrollHeight > (initialScrollY as number)) el.scrollTo(0, initialScrollY as number)
  }, [])
  useSentinel(sentinel, rootOf, load, hasMore && !classic, scrollThreshold, inverse)
  const where = String(Boolean(height)) + (typeof scrollableTarget === 'string' ? scrollableTarget : Boolean(scrollableTarget))
  useScrolled(
    (event) => {
      if (onScroll) setTimeout(onScroll, 0, event)
      const html = document.documentElement
      const page = !height && !rootOf()
      const target = page ? (html.scrollTop ? html : document.body) : (event.target as Element)
      const seen = page ? window.screen.availHeight : target.clientHeight
      const [size, unit] = partsOf(scrollThreshold)
      const part = unit === '%' ? size / 100 : size
      const near = inverse ? target.scrollTop <= part + seen - target.scrollHeight + 1 : target.scrollTop + seen >= (unit === '%' ? part * target.scrollHeight : target.scrollHeight - part)
      if (near && hasMore) load()
    },
    classic,
    elOf,
    where,
  )
  const passed = useEventCallback((event: Event) => void (onScroll && setTimeout(onScroll, 0, event)))
  useEffect(() => {
    if (classic) return
    const el = elOf()
    el.addEventListener('scroll', passed)
    return () => el.removeEventListener('scroll', passed)
  }, [where])

  const refresh = useEventCallback(() => refreshFunction?.())
  const limit = useRef(pullDownToRefreshThreshold)
  limit.current = pullDownToRefreshThreshold
  useEffect(() => {
    if (!pullDownToRefresh) return
    const el = elOf()
    const tall = pulled.current?.firstElementChild?.getBoundingClientRect().height ?? 0
    setDistance(tall)
    let from: number | undefined
    let enough = false
    const at = (event: Event) => (event instanceof MouseEvent ? event.pageY : ((event as TouchEvent).touches[0]?.pageY ?? 0))
    const css = (values: Partial<CSSStyleDeclaration>) => list.current && Object.assign(list.current.style, values)
    const start = (event: Event) => {
      if ((el instanceof HTMLElement ? el : document.documentElement).scrollTop > 0) return
      from = at(event)
      css({ willChange: 'transform', transition: 'transform 0.2s cubic-bezier(0,0,0.31,1)' })
    }
    const move = (event: Event) => {
      if (from === undefined) return
      const far = at(event) - from
      if (far < 0) return
      if (far >= limit.current) {
        enough = true
        setBreached(true)
      }
      if (far <= tall * 1.5) css({ overflow: 'visible', transform: `translate3d(0px, ${far}px, 0px)` })
    }
    const end = () => {
      from = undefined
      if (enough) refresh()
      enough = false
      setBreached(false)
      requestAnimationFrame(() => css({ overflow: 'auto', transform: 'none', willChange: 'unset' }))
    }
    const events = { touchstart: start, touchmove: move, touchend: end, mousedown: start, mousemove: move, mouseup: end }
    for (const [name, run] of Object.entries(events)) el.addEventListener(name, run)
    return () => {
      for (const [name, run] of Object.entries(events)) el.removeEventListener(name, run)
    }
  }, [pullDownToRefresh, where])

  const some = hasChildren || (Array.isArray(children) && children.length > 0)
  return createElement(
    'div',
    { className: 'infinite-scroll-component__outerdiv', style: pullDownToRefresh && height ? { overflow: 'auto' } : {} },
    createElement(
      'div',
      { ...rest, className: 'infinite-scroll-component' + (className ? ' ' + className : ''), ref: list, style: { height: height || 'auto', overflow: 'auto', WebkitOverflowScrolling: 'touch', ...style } },
      pullDownToRefresh && createElement('div', { style: { position: 'relative' }, ref: pulled }, createElement('div', { style: { position: 'absolute', left: 0, right: 0, top: -distance } }, breached ? releaseToRefreshContent : pullDownToRefreshContent)),
      children,
      hasMore && (loading || !some) && loader,
      hasMore && !classic && createElement('div', { ref: sentinel, style: { height: 1 } }),
      !hasMore && endMessage,
    ),
  )
}
export const InfiniteScroll = (props: Props): ReactElement => useList(props, false)
/** Of the versions 5 and 6: with a list smaller than the page, nothing loads until the page scrolls. */
export const InfiniteScroll6 = (props: Props): ReactElement => useList(props, true)
export { InfiniteScroll as default }
