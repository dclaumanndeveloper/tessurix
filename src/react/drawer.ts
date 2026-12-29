// A panel that comes from one side of the screen, and that the finger pulls back or leaves at one of its stops.
import { type ComponentPropsWithRef, createContext, createElement, type FunctionComponent, type MouseEvent, type PointerEvent, type ReactNode, type RefObject, useContext, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { css } from './drawer-style.js'
import { type Part, part, type Props, useControlled, useLast, useRefs } from './primitives/base.js'
import { Content as Panel, Close, Description, type DialogContentProps, type DialogOverlayProps, type DialogPortalProps, Overlay as Background, Portal as Away, Root as Dialog, Title, Trigger } from './primitives/dialog.js'
import { useSheet } from './sheet.js'

type Point = number | string
type Direction = 'top' | 'bottom' | 'left' | 'right'
type Press = PointerEvent<HTMLDivElement>
export interface WithFadeFromProps {
  /** Where it stops, from the smallest: a part of the screen, like 0.5, or a size, like '200px'. */
  snapPoints: Point[]
  /** The stop from which the page behind gets dark. Without it, the last one. */
  fadeFromIndex: number
}
export interface WithoutFadeFromProps {
  snapPoints?: Point[] | undefined
  fadeFromIndex?: never
}
export type DialogProps = {
  children?: ReactNode
  open?: boolean | undefined
  /** Opens with the page, without the movement. */
  defaultOpen?: boolean | undefined
  onOpenChange?: ((open: boolean) => void) | undefined
  onClose?: (() => void) | undefined
  /** After the movement ends. */
  onAnimationEnd?: ((open: boolean) => void) | undefined
  activeSnapPoint?: Point | null | undefined
  setActiveSnapPoint?: ((snapPoint: Point | null) => void) | undefined
  /** The part of the drawer that, when pulled, closes it. */
  closeThreshold?: number | undefined
  /** The style of <body> stays as it is. */
  noBodyStyles?: boolean | undefined
  /** The element with data-vaul-drawer-wrapper gets smaller behind the drawer. */
  shouldScaleBackground?: boolean | undefined
  setBackgroundColorOnScale?: boolean | undefined
  /** After its content scrolls, for how many milliseconds it does not move. */
  scrollLockTimeout?: number | undefined
  /** With the keyboard of the phone open, it gets smaller and does not go up. */
  fixed?: boolean | undefined
  /** Only the handle moves it. */
  handleOnly?: boolean | undefined
  /** false: only the page closes it. */
  dismissible?: boolean | undefined
  onDrag?: ((event: Press, percentageDragged: number) => void) | undefined
  onRelease?: ((event: Press, open: boolean) => void) | undefined
  /** false: the rest of the page still works. */
  modal?: boolean | undefined
  nested?: boolean | undefined
  direction?: Direction | undefined
  disablePreventScroll?: boolean | undefined
  /** With the keyboard of the phone open, the field stays in sight. */
  repositionInputs?: boolean | undefined
  /** A fast pull does not jump over a stop. */
  snapToSequentialPoint?: boolean | undefined
  container?: HTMLElement | null | undefined
  preventScrollRestoration?: boolean | undefined
  /** The focus goes to the first field when it opens, and not to the panel. */
  autoFocus?: boolean | undefined
} & (WithFadeFromProps | WithoutFadeFromProps)
export type ContentProps = DialogContentProps
export type HandleProps = ComponentPropsWithRef<'div'> & {
  /** A click does not go to the next stop. */
  preventCycle?: boolean | undefined
}

const SECOND = 1000
const TIME = 0.5
const transition = (what: string) => `${what} ${TIME}s cubic-bezier(.32,.72,0,1)`
const RADIUS = 8
/** How much the page behind gets smaller. */
const EDGE = 26
/** How much a drawer behind another one gets smaller. */
const NESTED = 16
const dragging = 'vaul-dragging'

const isVertical = (direction: Direction) => direction === 'top' || direction === 'bottom'
/** 1 when it closes to where the numbers grow. */
const signOf = (direction: Direction) => (direction === 'bottom' || direction === 'right' ? 1 : -1)
const shift = (direction: Direction, by: number | string) => {
  const size = typeof by === 'number' ? by + 'px' : by
  return isVertical(direction) ? `translate3d(0,${size},0)` : `translate3d(${size},0,0)`
}
const paint = (node: HTMLElement | null | undefined, style: Partial<CSSStyleDeclaration>) => node && Object.assign(node.style, style)
/** How far it is from its place. null when nothing moved it. */
const movedBy = (node: Element, direction: Direction) => {
  const { transform } = getComputedStyle(node)
  if (transform === 'none') return null
  const matrix = new DOMMatrixReadOnly(transform)
  return isVertical(direction) ? matrix.m42 : matrix.m41
}
const behind = () => document.querySelector<HTMLElement>('[data-vaul-drawer-wrapper],[vaul-drawer-wrapper]')
const smaller = (less: number, size = innerWidth) => (size - less) / size
const covered = (direction: Direction): Partial<CSSStyleDeclaration> => ({ borderRadius: RADIUS + 'px', overflow: 'hidden', transform: `scale(${smaller(EDGE)}) ${shift(direction, 'calc(env(safe-area-inset-top) + 14px)')}` })
const slowly = (direction: Direction): Partial<CSSStyleDeclaration> => ({ transformOrigin: isVertical(direction) ? 'top' : 'left', transition: `${transition('transform')},${transition('border-radius')}` })

const quiet = /^(checkbox|radio|range|color|file|image|button|submit|reset)$/
/** Does it open the keyboard of the phone? */
const isField = (node: unknown): node is HTMLElement => (node instanceof HTMLInputElement && !quiet.test(node.type)) || node instanceof HTMLTextAreaElement || (node instanceof HTMLElement && node.isContentEditable)

// ---------- Safari ----------
const isSafari = () => /^((?!chrome|android).)*safari/i.test(navigator.userAgent)
const isIOS = () => /^(iPhone|iPad)/.test(navigator.platform) || (navigator.platform.startsWith('Mac') && navigator.maxTouchPoints > 1)

const canScroll = (node: Element) => /(auto|scroll)/.test(getComputedStyle(node).overflow)
const scrollerOf = (node: Element): Element => {
  let at = node.parentElement
  while (at && !canScroll(at)) at = at.parentElement
  return at ?? document.scrollingElement ?? document.documentElement
}
const isPage = (node: Element | undefined) => !node || node === document.documentElement || node === document.body
/** Only what is inside of the drawer moves, and not the page. */
function reveal(field: Element) {
  for (let at: Element | null = field; at && !isPage(at); ) {
    const box = scrollerOf(at)
    if (isPage(box)) return
    const { top, bottom } = box.getBoundingClientRect()
    const place = at.getBoundingClientRect()
    if (place.bottom > bottom + 24) box.scrollTop += place.top - top
    at = box.parentElement
  }
}
let held = 0
let letGo: (() => void) | undefined
/** Safari on a phone scrolls the page also without a scroll bar, and to show a field. */
function hold(paused: () => boolean) {
  let box: Element | undefined
  let last = 0
  const end = new AbortController()
  const listen = (type: string, run: (event: TouchEvent) => void) => document.addEventListener(type, (event) => paused() || run(event as TouchEvent), { capture: true, passive: false, signal: end.signal })
  // Far from the keyboard while it takes the focus, so that Safari has nothing to show.
  const lift = (field: HTMLElement, after?: () => void) => {
    field.style.transform = 'translateY(-2000px)'
    requestAnimationFrame(() => {
      field.style.transform = ''
      after?.()
    })
  }
  listen('touchstart', ({ target, changedTouches }) => {
    box = canScroll(target as Element) ? (target as Element) : scrollerOf(target as Element)
    last = changedTouches[0]?.pageY ?? 0
  })
  listen('touchmove', (event) => {
    if (!box || isPage(box)) return event.preventDefault()
    const y = event.changedTouches[0]?.pageY ?? 0
    const bottom = box.scrollHeight - box.clientHeight
    if (!bottom) return
    if ((box.scrollTop <= 0 && y > last) || (box.scrollTop >= bottom && y < last)) event.preventDefault()
    last = y
  })
  listen('touchend', (event) => {
    if (!isField(event.target) || event.target === document.activeElement) return
    event.preventDefault()
    lift(event.target)
    event.target.focus()
  })
  listen('focus', ({ target }) => {
    if (!isField(target)) return
    lift(target, () => {
      const { visualViewport: view } = window
      if (!view) return
      if (view.height < innerHeight) requestAnimationFrame(() => reveal(target))
      else view.addEventListener('resize', () => reveal(target), { once: true })
    })
  })
  const [x, y] = [scrollX, scrollY]
  const { style } = document.documentElement
  const { paddingRight } = style
  style.paddingRight = innerWidth - document.documentElement.clientWidth + 'px'
  scrollTo(0, 0)
  addEventListener('scroll', () => paused() || scrollTo(0, 0), { signal: end.signal })
  return () => {
    end.abort()
    style.paddingRight = paddingRight
    scrollTo(x, y)
  }
}

let body: { position: string; top: string; left: string; height: string; right: string } | undefined
/** In Safari the page only stays still when <body> has a fixed place. */
function fix() {
  if (body || !isSafari() || matchMedia('(display-mode: standalone)').matches) return
  const { style } = document.body
  const { position, top, left, height, right } = style
  body = { position, top, left, height, right }
  const [x, y, size] = [scrollX, scrollY, innerHeight]
  style.setProperty('position', 'fixed', 'important')
  Object.assign(style, { top: `${-y}px`, left: `${-x}px`, right: '0px', height: 'auto' })
  // The bar of the browser that shows up takes a part of the screen.
  setTimeout(
    () =>
      requestAnimationFrame(() => {
        const bar = size - innerHeight
        if (body && bar && y >= size) style.top = `${-(y + bar)}px`
      }),
    300,
  )
}
function unfix(scroll: () => boolean) {
  if (!body) return
  const { style } = document.body
  const [x, y] = [-Number.parseInt(style.left, 10), -Number.parseInt(style.top, 10)]
  style.removeProperty('position')
  Object.assign(style, body)
  body = undefined
  requestAnimationFrame(() => scroll() && scrollTo(x, y))
}

// ---------- The drawer ----------
interface Inside {
  drawer: RefObject<HTMLElement | null>
  overlay: RefObject<HTMLElement | null>
  keyboard: RefObject<boolean>
  isDragging: () => boolean
  press: (event: Press) => void
  drag: (event: Press) => void
  release: (event: Press | MouseEvent | null) => void
  close: () => void
  isOpen: boolean
  animate: boolean
  points: Point[] | undefined
  offsets: number[]
  active: Point | null | undefined
  index: number
  setActive: (point: Point | null | undefined) => void
  fade: boolean
  modal: boolean
  dismissible: boolean
  handleOnly: boolean
  direction: Direction
  container: HTMLElement | null | undefined
  autoFocus: boolean
  scale: boolean
  darken: boolean
  onNestedDrag: (percentage: number) => void
  onNestedOpen: (open: boolean) => void
  onNestedRelease: (open: boolean) => void
}
const Drawers = /* @__PURE__ */ createContext<Inside | undefined>(undefined)
const useDrawer = (name: string): Inside => {
  const drawer = useContext(Drawers)
  if (!drawer) throw Error(`${name} must be placed in a drawer`)
  return drawer
}

export const Root: FunctionComponent<DialogProps> = /* @__PURE__ */ part('Drawer.Root', (props) => {
  const {
    children, open: given, defaultOpen = false, onOpenChange, onClose, onAnimationEnd, onDrag, onRelease, snapPoints: points, activeSnapPoint, setActiveSnapPoint, closeThreshold = 0.25, noBodyStyles = false, shouldScaleBackground: scale = false,
    setBackgroundColorOnScale = true, scrollLockTimeout = 100, fixed, handleOnly = false, dismissible = true, modal = true, nested = false, direction = 'bottom', disablePreventScroll = true, repositionInputs = true, snapToSequentialPoint = false,
    container, preventScrollRestoration = false, autoFocus = false,
  } = props
  const lastPoint = points ? points.length - 1 : -1
  const fadeFrom = props.fadeFromIndex ?? lastPoint
  const sign = signOf(direction)
  const vertical = isVertical(direction)
  const at = (event: Press | MouseEvent) => (vertical ? event.pageY : event.pageX)

  const drawer = useRef<HTMLElement>(null)
  const overlay = useRef<HTMLElement>(null)
  const keyboard = useRef(false)
  const state = useRef({ dragging: false, allowed: false, start: 0, startTime: 0, opened: 0, scrolled: Number.NEGATIVE_INFINITY, released: Number.NEGATIVE_INFINITY, size: 0, url: '' }).current

  const back = useLast(() => noBodyStyles || unfix(() => !(preventScrollRestoration && state.url !== location.href)))
  const [isOpen = false, setOpen] = useControlled(given, defaultOpen, (open) => {
    onOpenChange?.(open)
    if (!open && !nested) back()
    setTimeout(() => onAnimationEnd?.(open), TIME * SECOND)
  })
  // The one that came with the page moves only after it closes.
  const still = useRef(defaultOpen)
  if (!isOpen) still.current = false
  const [triggered, setTriggered] = useState(false)

  // ---------- The stops ----------
  const [active, setActive] = useControlled<Point | null | undefined>(activeSnapPoint, points?.[0], (point) => setActiveSnapPoint?.(point ?? null))
  const [screen, setScreen] = useState(() => (typeof window === 'undefined' ? [0, 0] : [innerWidth, innerHeight]))
  const some = points !== undefined
  useEffect(() => {
    if (!some) return
    const resize = () => setScreen([innerWidth, innerHeight])
    addEventListener('resize', resize)
    return () => removeEventListener('resize', resize)
  }, [some])
  const list = points?.join()
  const offsets = useMemo(() => {
    const box = container?.getBoundingClientRect()
    const size = (vertical ? (box?.height ?? screen[1]) : (box?.width ?? screen[0])) ?? 0
    return (points ?? []).map((point) => sign * (size - (typeof point === 'string' ? Number.parseInt(point, 10) : point * size)))
  }, [list, screen, container, vertical, sign])
  const index = points ? points.indexOf(active as Point) : -1
  const fade = !points || (lastPoint >= 0 && points[fadeFrom] === active)
  const snap = (to: number) => {
    if (to === lastPoint) state.opened = Date.now()
    const place = offsets[to]
    paint(drawer.current, { transition: transition('transform'), ...(place !== undefined && { transform: shift(direction, place) }) })
    paint(overlay.current, { transition: transition('opacity'), opacity: to < fadeFrom ? '0' : '1' })
    setActive(points?.[Math.max(to, 0)])
  }
  const snapped = useLast(snap)
  useEffect(() => {
    if (isOpen && index >= 0) snapped(index)
  }, [index, offsets, fadeFrom, isOpen, snapped])
  /** How much of the way to the next darkness, or null for the way to close. */
  const towards = (distance: number, opening: boolean) => {
    if (!points || index < 0) return null
    const before = index === fadeFrom - 1
    if (index >= fadeFrom && opening) return 0
    if (before && opening) return 1 - distance / Math.abs((offsets[index + 1] ?? 0) - (offsets[index] ?? 0))
    if (before) return 1
    if (!fade || !index) return null
    return distance / Math.abs((offsets[index] ?? 0) - (offsets[index - 1] ?? 0))
  }

  // ---------- The finger ----------
  const stop = () => {
    drawer.current?.classList.remove(dragging)
    state.allowed = state.dragging = false
  }
  const close = (closed = false) => {
    if (state.dragging) stop()
    onClose?.()
    if (!closed) setOpen(false)
    if (points) setTimeout(() => setActive(points[0]), TIME * SECOND)
  }
  const press = (event: Press) => {
    const { current: node } = drawer
    const target = event.target as Element
    if ((!dismissible && !points) || !node?.contains(target)) return
    const { width, height } = node.getBoundingClientRect()
    Object.assign(state, { size: vertical ? height : width, dragging: true, startTime: Date.now(), start: at(event) })
    // On an iPhone, the touch that scrolls does not end as a pointer.
    addEventListener('touchend', () => void (state.allowed = false), { once: true })
    target.setPointerCapture(event.pointerId)
  }
  const mayDrag = (target: Element, opening: boolean) => {
    const node = drawer.current
    if (!node || target.tagName === 'SELECT' || target.closest('[data-vaul-no-drag]')) return false
    if (!vertical) return true
    const now = Date.now()
    if (now - state.opened < 500) return false
    const moved = movedBy(node, direction)
    if (moved !== null && moved * sign > 0) return true
    if (getSelection()?.toString()) return false
    if ((moved === 0 && now - state.scrolled < scrollLockTimeout) || opening) {
      state.scrolled = now
      return false
    }
    // What is under the finger scrolls first.
    for (let at: Element | null = target; at; at = at === node ? null : at.parentElement) {
      if (at.scrollHeight <= at.clientHeight) continue
      if (at.scrollTop) {
        state.scrolled = now
        return false
      }
      if (at.getAttribute('role') === 'dialog') return true
    }
    return true
  }
  const drag = (event: Press) => {
    const { current: node } = drawer
    if (!node || !state.dragging) return
    const pulled = (state.start - at(event)) * sign
    const opening = pulled > 0
    const distance = Math.abs(pulled)
    const locked = points && !dismissible && !opening
    if (locked && !index) return
    const percentage = towards(distance, opening) ?? distance / state.size
    if (locked && percentage >= 1) return
    if (!state.allowed && !mayDrag(event.target as Element, opening)) return
    node.classList.add(dragging)
    state.allowed = true
    paint(node, { transition: 'none' })
    paint(overlay.current, { transition: 'none' })
    if (points) {
      const place = (offsets[index] ?? 0) - sign * pulled
      if ((place - (offsets[lastPoint] ?? 0)) * sign >= 0) paint(node, { transform: shift(direction, place) })
    } else if (opening) {
      // It is already open: it moves a little, and less and less.
      return void paint(node, { transform: shift(direction, Math.min(-8 * (Math.log(pulled + 1) - 2), 0) * sign) })
    }
    if (fade || (fadeFrom && index === fadeFrom - 1)) {
      onDrag?.(event, percentage)
      paint(overlay.current, { opacity: String(1 - percentage) })
    }
    const page = scale && overlay.current ? behind() : null
    if (page) {
      const small = smaller(EDGE)
      paint(page, { borderRadius: `${RADIUS * (1 - percentage)}px`, transform: `scale(${Math.min(small + percentage * (1 - small), 1)}) ${shift(direction, Math.max(0, 14 * (1 - percentage)))}`, transition: 'none' })
    }
    if (!points) paint(node, { transform: shift(direction, distance * sign) })
  }
  const settle = (pulled: number, velocity: number) => {
    if (velocity > 2 && !snapToSequentialPoint) return pulled > 0 ? snap(lastPoint) : dismissible ? close() : snap(0)
    if (velocity > 0.4 && Math.abs(pulled) < (vertical ? innerHeight : innerWidth) * 0.4) {
      if (pulled > 0) return snap(Math.min(index + 1, lastPoint))
      if (!index && dismissible) close()
      return snap(index - 1)
    }
    const place = (offsets[index] ?? 0) - sign * pulled
    const far = offsets.map((offset) => Math.abs(offset - place))
    snap(far.indexOf(Math.min(...far)))
  }
  const release = (event: Press | MouseEvent | null) => {
    const { current: node } = drawer
    if (!node || !state.dragging) return
    stop()
    const moved = movedBy(node, direction)
    if (!event || !mayDrag(event.target as Element, false) || !moved) return
    const pulled = (state.start - at(event)) * sign
    const velocity = Math.abs(pulled) / (Date.now() - state.startTime)
    if (velocity > 0.05) state.released = Date.now()
    const box = node.getBoundingClientRect()
    const shown = vertical ? Math.min(box.height, innerHeight) : Math.min(box.width, innerWidth)
    const stays = Boolean(points) || pulled > 0 || !(velocity > 0.4 || Math.abs(moved) >= shown * closeThreshold)
    if (points) settle(pulled, velocity)
    else if (!stays) close()
    else {
      paint(node, { transform: shift(direction, 0), transition: transition('transform') })
      paint(overlay.current, { transition: transition('opacity'), opacity: '1' })
      if (scale && moved > 0 && isOpen) paint(behind(), { ...slowly(direction), ...covered(direction) })
    }
    onRelease?.(event as Press, stays)
  }

  // ---------- The page around ----------
  useEffect(() => {
    if (!isOpen) return
    state.opened = Date.now()
    const { style } = document.documentElement
    const { scrollBehavior } = style
    style.scrollBehavior = 'auto'
    return () => void (style.scrollBehavior = scrollBehavior)
  }, [isOpen, state])
  useEffect(() => {
    state.url = location.href
  }, [state])
  useEffect(() => {
    if (modal) return () => void (document.querySelector('[data-vaul-drawer]') || back())
  }, [modal, back])
  useEffect(() => {
    if (nested || !triggered) return
    if (!isOpen) return void back()
    if (!noBodyStyles) fix()
    if (!modal) setTimeout(back, 500)
  }, [isOpen, triggered, modal, nested, noBodyStyles, back])
  const holds = isOpen && modal && triggered && repositionInputs && disablePreventScroll
  useLayoutEffect(() => {
    if (!holds || !isIOS()) return
    if (!held++) letGo = hold(() => state.dragging || Date.now() - state.released < 200)
    return () => {
      if (!--held) letGo?.()
    }
  }, [holds, state])

  const view = useRef({ before: 0, height: 0 }).current
  const resized = useLast(() => {
    const { current: node } = drawer
    if (!node || !repositionInputs || !(isField(document.activeElement) || keyboard.current)) return
    const shown = window.visualViewport?.height ?? 0
    const { height, top } = node.getBoundingClientRect()
    let hidden = innerHeight - shown
    view.height ||= height
    // A bar that comes or goes is not the keyboard.
    if (Math.abs(view.before - hidden) > 60) keyboard.current = !keyboard.current
    if (index > 0) hidden += offsets[index] ?? 0
    view.before = hidden
    const lift = Math.max(hidden, 0)
    if (height > shown || keyboard.current) {
      const next = height > shown ? shown - (height > innerHeight * 0.8 ? top : EDGE) : height
      node.style.height = `${fixed ? height - lift : Math.max(next, shown - top)}px`
    } else if (!/Firefox.*Mobile|Mobile.*Firefox|FxiOS/.test(navigator.userAgent)) node.style.height = `${view.height}px`
    node.style.bottom = `${points?.length && !keyboard.current ? 0 : lift}px`
  })
  useEffect(() => {
    const { visualViewport: screen } = window
    screen?.addEventListener('resize', resized)
    return () => screen?.removeEventListener('resize', resized)
  }, [resized])

  // ---------- Another drawer over this one ----------
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined)
  const put = (size: number, by: number, how: string) => paint(drawer.current, { transition: how, transform: `scale(${size}) ${shift(direction, by)}` })
  const inside: Inside = {
    drawer,
    overlay,
    keyboard,
    isDragging: () => state.dragging,
    press,
    drag,
    release,
    close,
    isOpen,
    animate: !still.current,
    points,
    offsets,
    active,
    index,
    setActive,
    fade,
    modal,
    dismissible,
    handleOnly,
    direction,
    container,
    autoFocus,
    scale,
    darken: setBackgroundColorOnScale && !noBodyStyles,
    onNestedDrag: (percentage) => {
      if (percentage < 0) return
      const small = smaller(NESTED)
      put(small + percentage * (1 - small), NESTED * (percentage - 1), 'none')
    },
    onNestedOpen: (open) => {
      clearTimeout(timer.current)
      put(open ? smaller(NESTED) : 1, open ? -NESTED : 0, transition('transform'))
      if (!open) timer.current = setTimeout(() => drawer.current && paint(drawer.current, { transition: 'none', transform: shift(direction, movedBy(drawer.current, direction) ?? 0) }), TIME * SECOND)
    },
    onNestedRelease: (open) => {
      if (open) put(smaller(NESTED, vertical ? innerHeight : innerWidth), -NESTED, transition('transform'))
    },
  }
  const change = (open: boolean) => {
    if (!dismissible && !open) return
    if (open) setTriggered(true)
    else close(true)
    setOpen(open)
  }
  return createElement(Dialog, { open: isOpen, onOpenChange: change, modal }, createElement(Drawers.Provider, { value: inside }, children))
})

export const Overlay: Part<DialogOverlayProps> = /* @__PURE__ */ part('Drawer.Overlay', (props) => {
  const { overlay, points, release, fade, isOpen, modal, animate } = useDrawer('Drawer.Overlay')
  const ref = useRefs(props.ref, overlay as RefObject<HTMLDivElement | null>)
  if (!modal) return null
  return createElement(Background, {
    onMouseUp: release,
    'data-vaul-overlay': '',
    'data-vaul-snap-points': String(isOpen && Boolean(points?.length)),
    'data-vaul-snap-points-overlay': String(isOpen && fade),
    'data-vaul-animate': String(animate),
    ...props,
    ref,
  } as Props)
})

let light: ReturnType<typeof setTimeout> | undefined
let color = ''
/** The page behind gets smaller while it is open. */
function useBehind({ isOpen, scale, darken, direction }: Inside) {
  useEffect(() => {
    const page = isOpen && scale ? behind() : null
    if (!page) return
    const { style } = document.body
    if (light === undefined) color = style.background
    clearTimeout(light)
    if (darken) style.background = 'black'
    paint(page, slowly(direction))
    const { cssText } = page.style
    paint(page, covered(direction))
    return () => {
      page.style.cssText = cssText
      if (darken)
        light = setTimeout(() => {
          light = undefined
          style.background = color
        }, TIME * SECOND)
    }
  }, [isOpen, scale, darken, direction])
}

export const Content: Part<ContentProps> = /* @__PURE__ */ part('Drawer.Content', (props) => {
  const { ref: given, style, onPointerDown, onPointerMove, onPointerUp, onPointerOut, onContextMenu, onOpenAutoFocus, onPointerDownOutside, onFocusOutside, ...rest } = props
  const inside = useDrawer('Drawer.Content')
  const { drawer, press, drag, release, keyboard, offsets, index, modal, isOpen, direction, points, container, handleOnly, animate, autoFocus } = inside
  const ref = useRefs(given, drawer as RefObject<HTMLDivElement | null>)
  const some = Boolean(points?.length)
  // It comes with a transition, and so it needs one frame out of the screen.
  const [delayed, setDelayed] = useState(false)
  useEffect(() => {
    if (!some) return
    const frame = requestAnimationFrame(() => setDelayed(true))
    return () => cancelAnimationFrame(frame)
  }, [])
  useSheet('vaul-style', css)
  useBehind(inside)
  const finger = useRef<{ start?: { x: number; y: number } | undefined; last: Press | null; free: boolean }>({ last: null, free: false }).current
  const end = (event: Press | null) => {
    finger.start = undefined
    finger.free = false
    release(event)
  }
  return createElement(Panel, {
    'data-vaul-drawer-direction': direction,
    'data-vaul-drawer': '',
    'data-vaul-delayed-snap-points': String(delayed),
    'data-vaul-snap-points': String(isOpen && some),
    'data-vaul-custom-container': String(Boolean(container)),
    'data-vaul-animate': String(animate),
    ...rest,
    ref,
    style: some ? { '--snap-point-height': `${offsets[Math.max(index, 0)]}px`, ...style } : style,
    onOpenAutoFocus: (event: Event) => {
      onOpenAutoFocus?.(event)
      if (autoFocus || event.defaultPrevented) return
      event.preventDefault()
      // In the panel, and not in a field, which would open the keyboard of a phone. Out of it, Tab would go through the page behind.
      if (modal) drawer.current?.focus({ preventScroll: true })
    },
    onPointerDownOutside: (event: Parameters<NonNullable<typeof onPointerDownOutside>>[0]) => {
      onPointerDownOutside?.(event)
      if (modal) keyboard.current = false
      else event.preventDefault()
    },
    onFocusOutside: (event: Parameters<NonNullable<typeof onFocusOutside>>[0]) => {
      onFocusOutside?.(event)
      if (!modal) event.preventDefault()
    },
    onPointerDown: (event: Press) => {
      onPointerDown?.(event)
      if (handleOnly) return
      finger.start = { x: event.pageX, y: event.pageY }
      press(event)
    },
    onPointerMove: (event: Press) => {
      finger.last = event
      onPointerMove?.(event)
      if (handleOnly || !finger.start) return
      const [x, y] = [event.pageX - finger.start.x, event.pageY - finger.start.y]
      const least = event.pointerType === 'touch' ? 10 : 2
      const [along, across] = isVertical(direction) ? [y, x] : [x, y]
      // A small step to the side may be a scroll, or the start of another gesture.
      if (!finger.free && along * signOf(direction) >= 0 && Math.abs(along) <= least && (isVertical(direction) ? Math.abs(across) > Math.abs(along) : Math.abs(across) >= Math.abs(along))) {
        if (Math.abs(across) > least) finger.start = undefined
        return
      }
      finger.free ||= along * signOf(direction) < 0 || Math.abs(along) > least
      drag(event)
    },
    onPointerUp: (event: Press) => {
      onPointerUp?.(event)
      end(event)
    },
    onPointerOut: (event: Press) => {
      onPointerOut?.(event)
      end(finger.last)
    },
    onContextMenu: (event: Press) => {
      onContextMenu?.(event)
      if (finger.last) end(finger.last)
    },
  } as Props)
})

export const Handle: Part<HandleProps> = /* @__PURE__ */ part('Drawer.Handle', ({ preventCycle = false, children, ...props }) => {
  const { close, isDragging, points, active, setActive, dismissible, handleOnly, isOpen, press, drag } = useDrawer('Drawer.Handle')
  const long = useRef<ReturnType<typeof setTimeout>>(undefined)
  const cancelled = useRef(false)
  const clear = () => {
    clearTimeout(long.current)
    const was = cancelled.current
    cancelled.current = false
    return was
  }
  const next = useLast(() => {
    if (isDragging() || preventCycle || clear() || !points?.length) return void clear()
    const at = points.indexOf(active as Point)
    if (at === points.length - 1 && dismissible) close()
    else if (at >= 0 && at < points.length - 1) setActive(points[at + 1])
  })
  return createElement(
    'div',
    {
      onClick: () => clear() || setTimeout(next, 120),
      onPointerCancel: clear,
      onPointerDown: (event: Press) => {
        if (handleOnly) press(event)
        // A long press is not a click.
        long.current = setTimeout(() => {
          cancelled.current = true
        }, 250)
      },
      onPointerMove: (event: Press) => handleOnly && drag(event),
      'data-vaul-drawer-visible': String(isOpen),
      'data-vaul-handle': '',
      'aria-hidden': 'true',
      ...props,
    } as Props,
    createElement('span', { 'data-vaul-handle-hitarea': '', 'aria-hidden': 'true' } as Props, children),
  )
})

/** A drawer inside of another one, which gets smaller behind it. */
export const NestedRoot: FunctionComponent<DialogProps> = /* @__PURE__ */ part('Drawer.NestedRoot', ({ onDrag, onOpenChange, ...props }) => {
  const { onNestedDrag, onNestedOpen, onNestedRelease } = useDrawer('Drawer.NestedRoot')
  return createElement(Root, {
    nested: true,
    onClose: () => onNestedOpen(false),
    onDrag: (event: Press, percentage: number) => {
      onNestedDrag(percentage)
      onDrag?.(event, percentage)
    },
    onOpenChange: (open: boolean) => {
      if (open) onNestedOpen(true)
      onOpenChange?.(open)
    },
    onRelease: (_: Press, open: boolean) => onNestedRelease(open),
    ...props,
  } as DialogProps)
})

export const Portal: FunctionComponent<DialogPortalProps> = /* @__PURE__ */ part('Drawer.Portal', (props) => {
  const { container } = useDrawer('Drawer.Portal')
  return createElement(Away, { container, ...props })
})

export const Drawer: {
  Root: typeof Root
  NestedRoot: typeof NestedRoot
  Content: typeof Content
  Overlay: typeof Overlay
  Trigger: typeof Trigger
  Portal: typeof Portal
  Handle: typeof Handle
  Close: typeof Close
  Title: typeof Title
  Description: typeof Description
} = { Root, NestedRoot, Content, Overlay, Trigger, Portal, Handle, Close, Title, Description }
