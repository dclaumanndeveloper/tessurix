import { createElement, Fragment, isValidElement, type PointerEvent, type ReactElement, type ReactNode, useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react'
import { createSlottable, type Direction, el, type Of, on, type Orientation, part, type Part, parts, Presence, type Props, useDirection, useLast, useRefs } from './base.js'
import { pageOf, viewOf } from './layer.js'

type Node = HTMLElement | null
interface State {
  type: 'auto' | 'always' | 'scroll' | 'hover'
  dir: Direction
  delay: number
  area: Node
  viewport: Node
  setViewport: (node: Node) => void
  content: Node
  setContent: (node: Node) => void
  /** The bars that are on the page now. */
  bars: Record<Orientation, Node>
  setBars: Record<Orientation, (node: Node) => void>
  enabled: Record<Orientation, boolean>
  enable: (which: Orientation, is: boolean) => void
  setCorner: (which: 'width' | 'height', size: number) => void
}
const [provide, useArea] = /* @__PURE__ */ parts<State>('ScrollArea')

/** Only the last call, after some time. */
function useLater(run: () => void, time: number): () => void {
  const last = useLast(run)
  const timer = useRef(0)
  useEffect(() => () => clearTimeout(timer.current), [])
  return useCallback(() => {
    clearTimeout(timer.current)
    timer.current = window.setTimeout(last, time)
  }, [last, time])
}
function useResize(node: Node, run: () => void): void {
  const last = useLast(run)
  useLayoutEffect(() => {
    if (!node) return
    let frame = 0
    const observer = new ResizeObserver(() => {
      cancelAnimationFrame(frame)
      frame = requestAnimationFrame(last)
    })
    observer.observe(node)
    return () => {
      cancelAnimationFrame(frame)
      observer.disconnect()
    }
  }, [node, last])
}

export interface ScrollAreaProps extends Omit<Of<'div'>, 'dir'> {
  /** auto: when there is more to see. always. scroll: while it scrolls. hover: with the pointer over it. */
  type?: State['type'] | undefined
  dir?: Direction | undefined
  scrollHideDelay?: number | undefined
}
export const ScrollArea: Part<ScrollAreaProps> = /* @__PURE__ */ part('ScrollArea', ({ type = 'hover', dir, scrollHideDelay = 600, ...props }) => {
  const [area, setArea] = useState<Node>(null)
  const [viewport, setViewport] = useState<Node>(null)
  const [content, setContent] = useState<Node>(null)
  const [horizontal, setHorizontal] = useState<Node>(null)
  const [vertical, setVertical] = useState<Node>(null)
  const [corner, set] = useState({ width: 0, height: 0 })
  const [enabled, setEnabled] = useState<State['enabled']>({ horizontal: false, vertical: false })
  const direction = useDirection(dir)
  const [actions] = useState(() => ({
    setBars: { horizontal: setHorizontal, vertical: setVertical },
    enable: (which: Orientation, is: boolean) => setEnabled((now) => ({ ...now, [which]: is })),
    setCorner: (which: 'width' | 'height', size: number) => set((now) => (now[which] === size ? now : { ...now, [which]: size })),
  }))
  return provide(
    { type, dir: direction, delay: scrollHideDelay, area, viewport, setViewport, content, setContent, bars: { horizontal, vertical }, enabled, ...actions },
    el('div', {
      dir: direction,
      ...props,
      ref: useRefs(props.ref, setArea),
      style: { position: 'relative', '--radix-scroll-area-corner-width': corner.width + 'px', '--radix-scroll-area-corner-height': corner.height + 'px', ...props.style },
    }),
  )
})
const Slottable = /* @__PURE__ */ createSlottable('ScrollAreaViewport')
const css = '[data-radix-scroll-area-viewport]{scrollbar-width:none;-ms-overflow-style:none;-webkit-overflow-scrolling:touch;}[data-radix-scroll-area-viewport]::-webkit-scrollbar{display:none}'
export interface ScrollAreaViewportProps extends Of<'div'> {
  /** For the <style> that hides the bars of the browser. */
  nonce?: string | undefined
  /** The page puts ScrollAreaContent by itself. */
  disableImplicitContentElement?: boolean | undefined
}
export const ScrollAreaViewport: Part<ScrollAreaViewportProps> = /* @__PURE__ */ part('ScrollAreaViewport', ({ children, nonce, disableImplicitContentElement, ...props }) => {
  const { setViewport, enabled } = useArea('ScrollAreaViewport')
  const wrap = (inside: ReactNode) => createElement(ScrollAreaContent, null, inside)
  const view = el('div', {
    'data-radix-scroll-area-viewport': '',
    ...props,
    ref: useRefs(props.ref, setViewport),
    // The bars of the browser are there, but hidden.
    style: { overflowX: enabled.horizontal ? 'scroll' : 'hidden', overflowY: enabled.vertical ? 'scroll' : 'hidden', ...props.style },
    children: disableImplicitContentElement ? children : isValidElement(children) ? createElement(Slottable, { child: children, children: wrap }) : createElement(Slottable, { children: wrap(children) }),
  })
  return createElement(Fragment, null, createElement('style', { dangerouslySetInnerHTML: { __html: css }, nonce }), view)
})
export type ScrollAreaContentProps = Of<'div'>
export const ScrollAreaContent: Part<ScrollAreaContentProps> = /* @__PURE__ */ part('ScrollAreaContent', (props) =>
  // As a table, it has the size of what is inside of it, and tells when that changes.
  el('div', { role: 'presentation', ...props, ref: useRefs(props.ref, useArea('ScrollAreaContent').setContent), style: { minWidth: '100%', display: 'table', ...props.style } }),
)

// ---------- When the bar is there ----------
export interface ScrollAreaScrollbarProps extends Of<'div'> {
  orientation?: Orientation | undefined
  forceMount?: true | undefined
}
const shown = (is: boolean) => (is ? 'visible' : 'hidden')
export const ScrollAreaScrollbar: Part<ScrollAreaScrollbarProps> = /* @__PURE__ */ part('ScrollAreaScrollbar', ({ forceMount, ...props }) => {
  const { type, enable } = useArea('ScrollAreaScrollbar')
  const which = props.orientation === 'horizontal' ? 'horizontal' : 'vertical'
  useEffect(() => {
    enable(which, true)
    return () => enable(which, false)
  }, [enable, which])
  const own = { ...props, orientation: which, forceMount }
  return type === 'always' ? createElement(Bar, { ...props, orientation: which, 'data-state': 'visible' }) : createElement(type === 'hover' ? OnHover : type === 'scroll' ? OnScroll : OnOverflow, own)
})
const OnHover = ({ forceMount, ...props }: Props) => {
  const { area, delay } = useArea('ScrollAreaScrollbar')
  const [visible, show] = useState(false)
  useEffect(() => {
    if (!area) return
    let timer = 0
    const enter = () => {
      clearTimeout(timer)
      show(true)
    }
    const leave = () => {
      timer = window.setTimeout(show, delay, false)
    }
    area.addEventListener('pointerenter', enter)
    area.addEventListener('pointerleave', leave)
    return () => {
      clearTimeout(timer)
      area.removeEventListener('pointerenter', enter)
      area.removeEventListener('pointerleave', leave)
    }
  }, [area, delay])
  return createElement(Presence, { present: forceMount || visible, children: createElement(OnOverflow, { 'data-state': shown(visible), ...props }) })
}
const OnScroll = ({ forceMount, ...props }: Props) => {
  const { viewport, delay } = useArea('ScrollAreaScrollbar')
  const [state, set] = useState<'hidden' | 'scrolling' | 'over' | 'idle'>('hidden')
  const stopped = useLater(() => set((now) => (now === 'scrolling' ? 'idle' : now)), 100)
  const axis = props.orientation === 'horizontal' ? 'scrollLeft' : 'scrollTop'
  useEffect(() => {
    if (state !== 'idle') return
    const timer = setTimeout(set, delay, 'hidden')
    return () => clearTimeout(timer)
  }, [state, delay])
  useEffect(() => {
    if (!viewport) return
    let last = viewport[axis]
    const scroll = () => {
      if (viewport[axis] === last) return
      last = viewport[axis]
      set((now) => (now === 'over' ? now : 'scrolling'))
      stopped()
    }
    viewport.addEventListener('scroll', scroll)
    return () => viewport.removeEventListener('scroll', scroll)
  }, [viewport, axis, stopped])
  return createElement(Presence, {
    present: forceMount || state !== 'hidden',
    children: createElement(Bar, {
      'data-state': shown(state !== 'hidden'),
      ...props,
      onPointerEnter: on(props.onPointerEnter, () => set((now) => (now === 'hidden' ? now : 'over'))),
      onPointerLeave: on(props.onPointerLeave, () => set((now) => (now === 'over' ? 'idle' : now))),
    }),
  })
}
const OnOverflow = ({ forceMount, ...props }: Props) => {
  const { viewport, content } = useArea('ScrollAreaScrollbar')
  const [visible, show] = useState(false)
  const look = useLater(() => {
    if (viewport) show(props.orientation === 'horizontal' ? viewport.offsetWidth < viewport.scrollWidth : viewport.offsetHeight < viewport.scrollHeight)
  }, 10)
  useResize(viewport, look)
  useResize(content, look)
  return createElement(Presence, { present: forceMount || visible, children: createElement(Bar, { 'data-state': shown(visible), ...props }) })
}

// ---------- The bar ----------
interface Sizes {
  content: number
  view: number
  bar: number
  before: number
  after: number
}
const thumbOf = ({ content, view, bar, before, after }: Sizes) => Math.max(((bar - before - after) * view) / content || 0, 18)
const scale = (value: number, a: number, b: number, from: number, to: number) => (a === b || from === to ? from : from + ((to - from) / (b - a)) * (value - a))
const axes = {
  horizontal: { scroll: 'scrollLeft', total: 'scrollWidth', offset: 'offsetWidth', client: 'clientWidth', before: 'paddingLeft', after: 'paddingRight', delta: 'deltaX', point: 'clientX', edge: 'left' },
  vertical: { scroll: 'scrollTop', total: 'scrollHeight', offset: 'offsetHeight', client: 'clientHeight', before: 'paddingTop', after: 'paddingBottom', delta: 'deltaY', point: 'clientY', edge: 'top' },
} as const
interface Thumb {
  has: boolean
  setThumb: (node: Node) => void
  /** Where in the thumb it was taken. */
  take: (event: PointerEvent | null) => void
  move: () => void
}
const [provideThumb, useThumb] = /* @__PURE__ */ parts<Thumb>('ScrollAreaScrollbar')
const Bar = ({ orientation, ...props }: Props): ReactElement => {
  const { viewport, content, dir, setBars } = useArea('ScrollAreaScrollbar')
  const which = orientation as Orientation
  const axis = axes[which]
  const across = which === 'horizontal'
  const [bar, setBar] = useState<Node>(null)
  const [sizes, setSizes] = useState<Sizes>({ content: 0, view: 0, bar: 0, before: 0, after: 0 })
  const thumb = useRef<HTMLElement>(null)
  const taken = useRef(0)
  const box = useRef<DOMRect>(null)
  const select = useRef('')
  const length = thumbOf(sizes)
  const end = sizes.content - sizes.view
  const ratio = sizes.view / sizes.content || 0
  const back = across && dir === 'rtl'
  const move = useLast(() => {
    if (!viewport || !thumb.current) return
    // Safari goes over the end and comes back.
    const at = back ? Math.min(0, Math.max(-end, viewport.scrollLeft)) : Math.min(end, Math.max(0, viewport[axis.scroll]))
    const offset = scale(at, 0, end, 0, sizes.bar - sizes.before - sizes.after - length)
    thumb.current.style.transform = across ? `translate3d(${offset}px, 0, 0)` : `translate3d(0, ${offset}px, 0)`
  })
  const drag = (event: PointerEvent) => {
    if (!box.current || !viewport) return
    const offset = taken.current || length / 2
    viewport[axis.scroll] = scale(event[axis.point] - box.current[axis.edge], sizes.before + offset, sizes.bar - sizes.after - length + offset, back ? -end : 0, back ? 0 : end)
  }
  const wheel = useLast((event: WheelEvent) => {
    const delta = event[axis.delta]
    if (!viewport || (across && !delta)) return
    const next = viewport[axis.scroll] + delta
    viewport[axis.scroll] = next
    const at = back ? -next : next
    // At the end, the page scrolls.
    if (at > 0 && at < end) event.preventDefault()
  })
  useEffect(() => {
    if (!bar) return
    const listen = (event: WheelEvent) => wheel(event)
    bar.addEventListener('wheel', listen, { passive: false })
    return () => bar.removeEventListener('wheel', listen)
  }, [bar, wheel])
  // With new sizes, the thumb goes to another place.
  useEffect(move, [sizes, move])
  const measure = useLater(() => {
    if (!bar || !viewport) return
    const style = viewOf(bar).getComputedStyle(bar)
    setSizes({ content: viewport[axis.total], view: viewport[axis.offset], bar: bar[axis.client], before: Number.parseInt(style[axis.before], 10) || 0, after: Number.parseInt(style[axis.after], 10) || 0 })
  }, 10)
  useResize(bar, measure)
  useResize(content, measure)
  const setThumb = useCallback((node: Node) => void (thumb.current = node), [])
  const take = useLast((event: PointerEvent | null) => {
    taken.current = event ? event[axis.point] - (event.target as Element).getBoundingClientRect()[axis.edge] : 0
  })
  const corner = `var(--radix-scroll-area-corner-${across ? 'width' : 'height'})`
  return provideThumb(
    { has: ratio > 0 && ratio < 1, setThumb, take, move },
    el('div', {
      'data-orientation': which,
      ...props,
      ref: useRefs(props.ref, setBar, setBars[which]),
      style: {
        position: 'absolute',
        ...(across ? { bottom: 0, left: back ? corner : 0, right: back ? 0 : corner } : { top: 0, right: dir === 'ltr' ? 0 : undefined, left: dir === 'rtl' ? 0 : undefined, bottom: corner }),
        [`--radix-scroll-area-thumb-${across ? 'width' : 'height'}`]: length + 'px',
        ...props.style,
      },
      onPointerDown: on(props.onPointerDown, (event: PointerEvent<HTMLDivElement>) => {
        if (event.button || !bar) return
        const target = event.target as HTMLElement
        const { style } = pageOf(target).body
        target.setPointerCapture(event.pointerId)
        box.current = bar.getBoundingClientRect()
        // Safari selects the text of the page while it moves.
        select.current = style.webkitUserSelect
        style.webkitUserSelect = 'none'
        if (viewport) viewport.style.scrollBehavior = 'auto'
        drag(event)
      }),
      onPointerMove: on(props.onPointerMove, drag),
      onPointerUp: on(props.onPointerUp, (event: PointerEvent<HTMLDivElement>) => {
        const target = event.target as HTMLElement
        if (target.hasPointerCapture(event.pointerId)) target.releasePointerCapture(event.pointerId)
        pageOf(target).body.style.webkitUserSelect = select.current
        if (viewport) viewport.style.scrollBehavior = ''
        box.current = null
      }),
    }),
  )
}
export interface ScrollAreaThumbProps extends Of<'div'> {
  forceMount?: true | undefined
}
export const ScrollAreaThumb: Part<ScrollAreaThumbProps> = /* @__PURE__ */ part('ScrollAreaThumb', ({ forceMount, ...props }) =>
  createElement(Presence, { present: forceMount || useThumb('ScrollAreaThumb').has, children: createElement(ThumbView, props as Props) }),
)
const ThumbView = (props: Props) => {
  const { viewport } = useArea('ScrollAreaThumb')
  const { has, setThumb, take, move } = useThumb('ScrollAreaThumb')
  useEffect(() => {
    if (!viewport) return
    let frame = 0
    let timer = 0
    // In each frame: the scroll event comes late, and the thumb would shake.
    const follow = () => {
      move()
      frame = requestAnimationFrame(follow)
    }
    const stop = () => {
      cancelAnimationFrame(frame)
      frame = 0
    }
    const scroll = () => {
      clearTimeout(timer)
      timer = window.setTimeout(stop, 100)
      if (!frame) follow()
    }
    move()
    viewport.addEventListener('scroll', scroll)
    return () => {
      viewport.removeEventListener('scroll', scroll)
      clearTimeout(timer)
      stop()
    }
  }, [viewport, move])
  return el('div', {
    'data-state': shown(has),
    ...props,
    ref: useRefs(props.ref, setThumb),
    style: { width: 'var(--radix-scroll-area-thumb-width)', height: 'var(--radix-scroll-area-thumb-height)', ...props.style },
    onPointerDownCapture: on(props.onPointerDownCapture, take),
    onPointerUp: on(props.onPointerUp, () => take(null)),
  })
}
export type ScrollAreaCornerProps = Of<'div'>
export const ScrollAreaCorner: Part<ScrollAreaCornerProps> = /* @__PURE__ */ part('ScrollAreaCorner', (props) => {
  const { type, bars } = useArea('ScrollAreaCorner')
  return type !== 'scroll' && bars.horizontal && bars.vertical ? createElement(CornerView, props as Props) : null
})
const CornerView = (props: Props) => {
  const { dir, bars, setCorner } = useArea('ScrollAreaCorner')
  const [width, setWidth] = useState(0)
  const [height, setHeight] = useState(0)
  useResize(bars.horizontal, () => {
    const size = bars.horizontal?.offsetHeight || 0
    setCorner('height', size)
    setHeight(size)
  })
  useResize(bars.vertical, () => {
    const size = bars.vertical?.offsetWidth || 0
    setCorner('width', size)
    setWidth(size)
  })
  useEffect(
    () => () => {
      setCorner('width', 0)
      setCorner('height', 0)
    },
    [setCorner],
  )
  return width && height ? el('div', { ...props, style: { width, height, position: 'absolute', right: dir === 'ltr' ? 0 : undefined, left: dir === 'rtl' ? 0 : undefined, bottom: 0, ...props.style } }) : null
}
export { ScrollArea as Root, ScrollAreaContent as Content, ScrollAreaCorner as Corner, ScrollAreaScrollbar as Scrollbar, ScrollAreaThumb as Thumb, ScrollAreaViewport as Viewport }
