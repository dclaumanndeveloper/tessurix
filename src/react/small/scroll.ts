// Scrolls to a place of the page, and tells the link which place is on the screen: what the react-scroll package gives.
import { type AnchorHTMLAttributes, type ButtonHTMLAttributes, type ComponentType, createElement, type CSSProperties, type HTMLAttributes, type MouseEvent, type ReactElement, type Ref, useEffect, useRef, useState } from 'react'
import { throttle } from '../../helpers.js'
import { type Any, listen, useLast } from './hook-parts.js'

type Box = HTMLElement | Document
type Easing = (part: number) => number
const flip =
  (ease: Easing): Easing =>
  (x) =>
    1 - ease(1 - x)
const both =
  (ease: Easing): Easing =>
  (x) =>
    x < 0.5 ? ease(x * 2) / 2 : 1 - ease((1 - x) * 2) / 2
const power =
  (times: number): Easing =>
  (x) =>
    x ** times
const easings: Record<string, Easing> = {
  defaultEasing: /* @__PURE__ */ both(/* @__PURE__ */ power(2)),
  linear: (x) => x,
  easeInQuad: /* @__PURE__ */ power(2),
  easeOutQuad: /* @__PURE__ */ flip(/* @__PURE__ */ power(2)),
  easeInOutQuad: /* @__PURE__ */ both(/* @__PURE__ */ power(2)),
  easeInCubic: /* @__PURE__ */ power(3),
  easeOutCubic: /* @__PURE__ */ flip(/* @__PURE__ */ power(3)),
  easeInOutCubic: /* @__PURE__ */ both(/* @__PURE__ */ power(3)),
  easeInQuart: /* @__PURE__ */ power(4),
  easeOutQuart: /* @__PURE__ */ flip(/* @__PURE__ */ power(4)),
  easeInOutQuart: /* @__PURE__ */ both(/* @__PURE__ */ power(4)),
  easeInQuint: /* @__PURE__ */ power(5),
  easeOutQuint: /* @__PURE__ */ flip(/* @__PURE__ */ power(5)),
  easeInOutQuint: /* @__PURE__ */ both(/* @__PURE__ */ power(5)),
}

export interface ScrollOptions {
  /** `true`, or the name of the movement. */
  smooth?: boolean | string | undefined
  /** In ms, or a function that receives the distance. */
  duration?: number | string | ((distance: number) => number) | undefined
  delay?: number | undefined
  offset?: number | undefined
  containerId?: string | undefined
  container?: Box | null | undefined
  horizontal?: boolean | undefined
  /** The user can't stop the movement. */
  ignoreCancelEvents?: boolean | undefined
  [name: string]: Any
}

const calls: Record<string, ((...args: Any[]) => void) | null | undefined> = {}
/** Tells when a movement begins and ends. */
export const Events = {
  registered: calls,
  scrollEvent: {
    register(name: string, run: (to: string, element: HTMLElement, position?: number) => void): void {
      calls[name] = run
    },
    remove(name: string): void {
      calls[name] = null
    },
  },
}

const isPage = (box: Box): box is Document => box === document || box === document.body
const boxOf = ({ containerId, container }: ScrollOptions): Box => (containerId ? document.getElementById(containerId) : container?.nodeType ? container : null) ?? document
const placeIn = (box: Box, across: boolean | undefined) => (isPage(box) ? (across ? scrollX : scrollY) : across ? box.scrollLeft : box.scrollTop)
function move(box: Box, across: boolean | undefined, place: number): void {
  if (isPage(box)) across ? scrollTo(place, 0) : scrollTo(0, place)
  else box[across ? 'scrollLeft' : 'scrollTop'] = place
}

/** The movement that goes on in each box: a new one there takes its place. */
const moving = /* @__PURE__ */ new WeakMap<Box, () => void>()
function animate(place: number, options: ScrollOptions, to?: string, target?: HTMLElement): void {
  const { duration, smooth, horizontal, delay = 0, ignoreCancelEvents } = options
  const box = boxOf(options)
  const page = isPage(box) ? document : box
  moving.get(page)?.()
  const from = placeIn(box, horizontal)
  if (from === place) {
    calls.end?.(to, target, place)
    return
  }
  const distance = Math.round(place - from)
  const time = Number.parseFloat(String(typeof duration === 'function' ? duration(distance) : duration))
  const total = Number.isNaN(time) ? 1000 : time
  const ease = easings[String(smooth)] ?? (easings.defaultEasing as Easing)
  let frame = 0
  let start: number | undefined
  let now = from
  let began = false
  const finish = () => {
    clearTimeout(timer)
    cancelAnimationFrame(frame)
    stop()
    if (moving.get(page) === finish) moving.delete(page)
    if (began) calls.end?.(to, target, now)
  }
  const step = (at: number) => {
    start ??= at
    const part = at - start >= total ? 1 : ease((at - start) / total)
    now = from + Math.ceil(distance * part)
    move(box, horizontal, now)
    if (part < 1) frame = requestAnimationFrame(step)
    else finish()
  }
  const begin = () => {
    began = true
    calls.begin?.(to, target)
    frame = requestAnimationFrame(step)
  }
  const stop = ignoreCancelEvents ? () => undefined : listen(document, ['mousedown', 'wheel', 'touchmove', 'keydown'], finish, { passive: true })
  moving.set(page, finish)
  const timer = delay > 0 ? setTimeout(begin, delay) : undefined
  if (!timer) begin()
}
function sizeOf(box: Box, side: 'Width' | 'Height'): number {
  if (!isPage(box)) return box[`scroll${side}`] - box[`offset${side}`]
  const { body, documentElement: html } = document
  return Math.max(body[`scroll${side}`], body[`offset${side}`], html[`client${side}`], html[`scroll${side}`], html[`offset${side}`])
}
export const animateScroll = {
  animateTopScroll: (place: number, options: ScrollOptions, to?: string, target?: HTMLElement): void => animate(options.absolute ? place : place + placeIn(boxOf(options), options.horizontal), options, to, target),
  getAnimationType: ({ smooth }: ScrollOptions): Easing => easings[String(smooth)] ?? (easings.defaultEasing as Easing),
  scrollToTop: (options: ScrollOptions = {}): void => animate(0, options),
  scrollToBottom: (options: ScrollOptions = {}): void => animate(sizeOf(boxOf(options), options.horizontal ? 'Width' : 'Height'), options),
  scrollTo: (place: number, options: ScrollOptions = {}): void => animate(place, options),
  scrollMore: (distance: number, options: ScrollOptions = {}): void => animate(distance + placeIn(boxOf(options), options.horizontal), options),
}

/** How far an element is from the start of the page, by the layout. */
function topOf(element: HTMLElement, until?: Box): number {
  let top = 0
  let at: HTMLElement | null = element
  while (at && at !== until) {
    top += at.offsetTop
    at = at.offsetParent as HTMLElement | null
  }
  if (until && !at) throw new Error('Seems containerElement is not an ancestor of the Element')
  return top
}
function offsetIn(box: Box, target: HTMLElement, across: boolean | undefined): number {
  if (box === document) return across ? target.getBoundingClientRect().left + scrollX : target.getBoundingClientRect().top + scrollY
  const element = box as HTMLElement
  const placed = getComputedStyle(element).position !== 'static'
  if (across) return target.offsetLeft - (placed ? 0 : element.offsetLeft)
  return placed ? topOf(target, element) : topOf(target) - topOf(element)
}

const names = /* @__PURE__ */ new Map<string, HTMLElement>()
let activeLink: string | undefined
export const scroller = {
  unmount(): void {
    names.clear()
  },
  register(name: string, element: HTMLElement): void {
    names.set(name, element)
  },
  unregister(name: string): void {
    names.delete(name)
  },
  get: (name: string): HTMLElement | undefined => names.get(name) ?? document.getElementById(name) ?? document.getElementsByName(name)[0] ?? (document.getElementsByClassName(name)[0] as HTMLElement | undefined),
  setActiveLink(link: string | undefined): string | undefined {
    activeLink = link
    return link
  },
  getActiveLink: (): string | undefined => activeLink,
  scrollTo(to: string, options: ScrollOptions = {}): void {
    const target = scroller.get(to)
    if (!target) {
      console.warn('target Element not found')
      return
    }
    const box = boxOf(options)
    const place = offsetIn(box, target, options.horizontal) + (options.offset ?? 0)
    if (options.smooth) animate(place, options, to, target)
    else {
      calls.begin?.(to, target)
      move(box, options.horizontal, place)
      calls.end?.(to, target)
    }
  },
}

type SpyHandler = (x: number, y: number) => void
const boxes = /* @__PURE__ */ new Map<Box, Set<SpyHandler>>()
const stops = /* @__PURE__ */ new Map<Box, () => void>()
const states = /* @__PURE__ */ new Set<() => void>()
/** Tells the links when a box moves. */
export const scrollSpy = {
  mount(box: Box, wait = 66): () => void {
    if (!box) return () => undefined
    const known = stops.get(box)
    if (known) return known
    boxes.set(box, new Set())
    const run = throttle(() => scrollSpy.scrollHandler(box), wait)
    const quiet = listen(box, 'scroll', () => void run(), { passive: true })
    const stop = () => {
      quiet()
      run.cancel()
      boxes.delete(box)
      stops.delete(box)
    }
    stops.set(box, stop)
    return stop
  },
  isMounted: (box: Box): boolean => boxes.has(box),
  currentPositionX: (box: Box): number => (box === document ? scrollX : (box as HTMLElement).scrollLeft),
  currentPositionY: (box: Box): number => (box === document ? scrollY : (box as HTMLElement).scrollTop),
  scrollHandler(box: Box): void {
    for (const run of boxes.get(box) ?? []) run(scrollSpy.currentPositionX(box), scrollSpy.currentPositionY(box))
  },
  addStateHandler(run: () => void): void {
    states.add(run)
  },
  addSpyHandler(run: SpyHandler, box: Box): void {
    boxes.get(box)?.add(run)
  },
  updateStates(): void {
    for (const run of states) run()
  },
  unmount(state: (() => void) | undefined, spy: SpyHandler): void {
    for (const runs of boxes.values()) runs.delete(spy)
    if (state) states.delete(state)
  },
  update(): void {
    for (const box of boxes.keys()) scrollSpy.scrollHandler(box)
  },
}

/** Keeps the address of the page and the place on the screen together. */
const hash = {
  on: false,
  ready: false,
  boxes: /* @__PURE__ */ new Map<string, Box>(),
  read: () => location.hash.slice(1),
  go(to: string, first?: boolean) {
    if (scroller.get(to) && (first || to !== activeLink)) scroller.scrollTo(to, { container: hash.boxes.get(to) ?? document })
  },
  start() {
    if (hash.on) return
    hash.on = true
    listen(window, 'hashchange', () => hash.go(hash.read()))
    const first = hash.read()
    if (!first) hash.ready = true
    else
      setTimeout(() => {
        hash.go(first, true)
        hash.ready = true
      }, 10)
  },
  write(to: string, keep: boolean | undefined) {
    if (!hash.ready || hash.read() === to) return
    history[keep ? 'pushState' : 'replaceState'](history.state, '', location.pathname + location.search + (to && `#${to}`))
  },
}

export interface ScrollLinkProps extends ScrollOptions {
  /** The name of an `Element`, or an id. */
  to: string
  spy?: boolean | undefined
  /** Writes the name in the address of the page. */
  hashSpy?: boolean | undefined
  saveHashHistory?: boolean | undefined
  spyThrottle?: number | undefined
  /** The place moves or changes its size. */
  isDynamic?: boolean | undefined
  activeClass?: string | undefined
  activeStyle?: CSSProperties | undefined
  onSetActive?: ((to: string, element: HTMLElement) => void) | undefined
  onSetInactive?: ((to: string, element: HTMLElement) => void) | undefined
  onClick?: ((event: MouseEvent<Any>) => void) | undefined
  className?: string | undefined
  style?: CSSProperties | undefined
}
/** Gives a link of any component. */
export function ScrollLink<P extends object>(Component: ComponentType<P> | string, target: typeof scroller = scroller): (props: P & ScrollLinkProps) => ReactElement {
  function Link(props: P & ScrollLinkProps): ReactElement {
    const { to, containerId, container, activeClass = 'active', activeStyle, spy, horizontal, smooth, offset = 0, delay, isDynamic, onClick, duration, absolute, onSetActive, onSetInactive, ignoreCancelEvents, hashSpy, saveHashHistory, spyThrottle, className, style, ...rest } = props as ScrollLinkProps
    const [active, setActive] = useState(false)
    const isActive = useRef(false)
    const look = useLast((x: number, y: number) => {
      if (hash.on && !hash.ready) return
      const element = target.get(to)
      if (!element) return
      const box = boxOf({ containerId, container })
      const [edge, own] = [box === document ? undefined : (box as HTMLElement).getBoundingClientRect(), element.getBoundingClientRect()]
      const start = horizontal ? own.left - (edge?.left ?? 0) + x : own.top - (edge?.top ?? 0) + y
      const at = (horizontal ? x : y) - offset
      const inside = at >= Math.floor(start) && at < Math.floor(start + own[horizontal ? 'width' : 'height'])
      const change = (value: boolean) => {
        isActive.current = value
        setActive(value)
        ;(value ? onSetActive : onSetInactive)?.(to, element)
      }
      if (!inside) {
        if (to === target.getActiveLink()) target.setActiveLink(undefined)
        if (hashSpy && hash.read() === to) hash.write('', saveHashHistory)
        if (spy && isActive.current) change(false)
      } else if (target.getActiveLink() !== to || !isActive.current) {
        target.setActiveLink(to)
        if (hashSpy) hash.write(to, saveHashHistory)
        if (spy && !isActive.current) change(true)
      }
    })
    const watched = Boolean(spy || hashSpy)
    useEffect(() => {
      if (!watched) return
      const box = boxOf({ containerId, container })
      scrollSpy.mount(box, spyThrottle)
      if (hashSpy) {
        hash.start()
        hash.boxes.set(to, box)
      }
      const run: SpyHandler = (x, y) => look.current(x, y)
      scrollSpy.addSpyHandler(run, box)
      return () => {
        scrollSpy.unmount(undefined, run)
        // The box stays watched while another link needs it.
        if (!boxes.get(box)?.size) stops.get(box)?.()
      }
    }, [watched, hashSpy, to, containerId, container, spyThrottle, look])
    return createElement(Component as string, {
      ...rest,
      className: active ? `${className ?? ''} ${activeClass}`.trim() : className,
      style: active ? { ...style, ...activeStyle } : { ...style },
      onClick: (event: MouseEvent) => {
        onClick?.(event)
        event.stopPropagation()
        event.preventDefault()
        target.scrollTo(to, { containerId, container, horizontal, smooth, offset, delay, duration, ignoreCancelEvents })
      },
    })
  }
  return Link
}

export type LinkProps = ScrollLinkProps & Omit<AnchorHTMLAttributes<HTMLAnchorElement>, keyof ScrollLinkProps> & { ref?: Ref<HTMLAnchorElement> | undefined }
export type ButtonProps = ScrollLinkProps & Omit<ButtonHTMLAttributes<HTMLButtonElement>, keyof ScrollLinkProps> & { ref?: Ref<HTMLButtonElement> | undefined }
export const Link: (props: LinkProps) => ReactElement = /* @__PURE__ */ ScrollLink('a')
export const Button: (props: ButtonProps) => ReactElement = /* @__PURE__ */ ScrollLink('button')

/** Gives a named place of any component, that puts `parentBindings.domNode`. */
export function ScrollElement<P extends object>(Component: ComponentType<P & { parentBindings: { domNode: HTMLElement | null } }>): (props: P & { name?: string }) => ReactElement {
  return function Named(props) {
    const own = useRef<{ domNode: HTMLElement | null }>({ domNode: null })
    const { name } = props
    useEffect(() => {
      if (!name || !own.current.domNode) return
      scroller.register(name, own.current.domNode)
      return () => scroller.unregister(name)
    }, [name])
    return createElement(Component, { ...props, parentBindings: own.current })
  }
}
const Place = ({ parentBindings, name: _, ...rest }: HTMLAttributes<HTMLDivElement> & { name?: string; parentBindings: { domNode: HTMLElement | null } }) =>
  createElement('div', {
    ...rest,
    ref: (element: HTMLDivElement | null) => {
      parentBindings.domNode = element
    },
  })
export type ElementProps = HTMLAttributes<HTMLDivElement> & { name?: string }
export const Element: (props: ElementProps) => ReactElement = /* @__PURE__ */ ScrollElement<HTMLAttributes<HTMLDivElement>>(Place)
