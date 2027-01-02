// The box with a text next to what the pointer touches: what the react-tooltip package gives.
import { type AriaRole, type CSSProperties, createElement, type ElementType, Fragment, type ReactElement, type ReactNode, type Ref, useCallback, useEffect, useImperativeHandle, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { type Box, clippers, follow, innerOf, type Side, screen } from '../primitives/place.js'
import { listen, useBeforePaint, useCall, useLast } from './hook-parts.js'

export type PlacesType = Side | `${Side}-${'start' | 'end'}`
export type VariantType = 'dark' | 'light' | 'success' | 'warning' | 'error' | 'info'
export type WrapperType = ElementType
export type PositionStrategy = 'absolute' | 'fixed'
export type DataAttribute = 'place' | 'content' | 'variant' | 'offset' | 'wrapper' | 'position-strategy' | 'delay-show' | 'delay-hide' | 'auto-close' | 'float' | 'hidden' | 'class-name'
export interface IPosition {
  x: number
  y: number
}
/** Of Floating UI. Here only `offset`, `flip` and `shift` are read, with a number or `padding` as options. */
// biome-ignore lint/suspicious/noExplicitAny: it is of another package.
export type Middleware = any
export interface TooltipOpenOptions {
  anchorSelect?: string
  position?: IPosition
  place?: PlacesType
  content?: ReactNode
  delay?: number
}
export interface TooltipRefProps {
  open(options?: TooltipOpenOptions): void
  close(options?: { delay?: number }): void
  readonly activeAnchor: Element | null
  readonly place: PlacesType
  readonly isOpen: boolean
}
type Clicks = 'click' | 'dblclick' | 'mousedown' | 'mouseup'
export type AnchorOpenEvents = { [K in 'mouseenter' | 'mouseover' | Clicks]?: boolean | undefined } & { focus?: boolean | 'visible' | undefined }
export type AnchorCloseEvents = { [K in 'mouseleave' | 'mouseout' | 'blur' | Clicks]?: boolean | undefined }
export type GlobalCloseEvents = { [K in 'escape' | 'scroll' | 'resize' | 'clickOutsideAnchor']?: boolean | undefined }
export interface ITooltip {
  id?: string | undefined
  className?: string | undefined
  classNameArrow?: string | undefined
  content?: ReactNode
  render?: ((given: { content: ReactNode | null; activeAnchor: Element | null }) => ReactNode) | undefined
  children?: ReactNode
  portalRoot?: Element | null | undefined
  place?: PlacesType | undefined
  offset?: number | undefined
  variant?: VariantType | undefined
  /** Which elements have this tooltip, instead of the ones with `data-tooltip-id`. */
  anchorSelect?: string | undefined
  /** Of version 5. */
  anchorId?: string | undefined
  /** Of version 5. */
  events?: ('hover' | 'click')[] | undefined
  wrapper?: WrapperType | undefined
  openOnClick?: boolean | undefined
  positionStrategy?: PositionStrategy | undefined
  middlewares?: Middleware[] | undefined
  delayShow?: number | undefined
  delayHide?: number | undefined
  autoClose?: number | undefined
  /** It goes with the pointer. */
  float?: boolean | undefined
  hidden?: boolean | undefined
  noArrow?: boolean | undefined
  /** The pointer may go into the tooltip. */
  clickable?: boolean | undefined
  openEvents?: AnchorOpenEvents | undefined
  closeEvents?: AnchorCloseEvents | undefined
  globalCloseEvents?: GlobalCloseEvents | undefined
  imperativeModeOnly?: boolean | undefined
  style?: CSSProperties | undefined
  position?: IPosition | undefined
  isOpen?: boolean | undefined
  defaultIsOpen?: boolean | undefined
  disableStyleInjection?: boolean | 'core' | undefined
  border?: CSSProperties['border'] | undefined
  opacity?: CSSProperties['opacity'] | undefined
  arrowColor?: string | undefined
  arrowSize?: number | undefined
  setIsOpen?: ((open: boolean) => void) | undefined
  afterShow?: (() => void) | undefined
  afterHide?: (() => void) | undefined
  disableTooltip?: ((anchor: Element | null) => boolean) | undefined
  role?: AriaRole | undefined
  ref?: Ref<TooltipRefProps> | undefined
}

// ---------- The place ----------
const opposite = { top: 'bottom', bottom: 'top', left: 'right', right: 'left' } as const
type Align = 'start' | 'end' | undefined
type Place = readonly [Side, Align]
const text = ([side, align]: Place) => (align ? `${side}-${align}` : side) as PlacesType
interface Placed {
  place: PlacesType
  left: number
  top: number
  arrow: { left?: number; top?: number }
}
interface PlaceOptions {
  place: PlacesType
  offset: number
  middlewares: Middleware[] | undefined
}
function find(anchor: DOMRect | Box, box: HTMLElement, arrow: HTMLElement | null, { place, offset, middlewares }: PlaceOptions): Placed {
  const css = getComputedStyle(box)
  const now = box.getBoundingClientRect()
  const { width, height } = now
  const [scaleX, scaleY] = [width / box.offsetWidth || 1, height / box.offsetHeight || 1]
  const rtl = css.direction === 'rtl'
  // The middlewares of Floating UI are objects with a name and options.
  const given = (name: string) => middlewares?.find((one) => one?.name === name)?.options?.[0] ?? middlewares?.find((one) => one?.name === name)?.options
  const has = (name: string) => !middlewares || middlewares.some((one) => one?.name === name)
  const padding = (name: string, normal: number) => (middlewares ? (typeof given(name)?.padding === 'number' ? given(name).padding : 0) : normal)
  const moved = middlewares ? given('offset') : offset
  const gap = has('offset') ? (typeof moved === 'number' ? moved : Number(moved?.mainAxis ?? 0)) : 0
  const skid = has('offset') && typeof moved === 'object' ? Number(moved?.crossAxis ?? 0) : 0

  const limits = [...clippers(box).map(innerOf), screen(box)]
  const [left, top] = [Math.max(...limits.map((one) => one.x)), Math.max(...limits.map((one) => one.y))]
  const [right, bottom] = [Math.min(...limits.map((one) => one.x + one.width)), Math.min(...limits.map((one) => one.y + one.height))]
  const at = ([side, align]: Place) => {
    const upright = side === 'top' || side === 'bottom'
    const own = { x: anchor.x + anchor.width / 2 - width / 2, y: anchor.y + anchor.height / 2 - height / 2 }
    if (side === 'top') own.y = anchor.y - height - gap
    else if (side === 'bottom') own.y = anchor.y + anchor.height + gap
    else if (side === 'left') own.x = anchor.x - width - gap
    else own.x = anchor.x + anchor.width + gap
    const turn = upright && rtl ? -1 : 1
    if (upright) own.x += align ? (anchor.width / 2 - width / 2) * (align === 'end' ? 1 : -1) * turn : 0
    else own.y += align ? (anchor.height / 2 - height / 2) * (align === 'end' ? 1 : -1) : 0
    own[upright ? 'x' : 'y'] += skid * turn
    return own
  }
  const outOf = (own: IPosition, pad: number) => ({ top: top - own.y + pad, bottom: own.y + height - bottom + pad, left: left - own.x + pad, right: own.x + width - right + pad })

  const [side, align] = place.split('-') as [Side, Align]
  const upright = side === 'top' || side === 'bottom'
  const other: Align = align && (align === 'start' ? 'end' : 'start')
  const tries: Place[] = [[side, align]]
  if (has('flip')) {
    if (align) tries.push([side, other])
    tries.push([opposite[side], align])
    if (align) tries.push([opposite[side], other])
    const direction = given('flip')?.fallbackAxisSideDirection ?? 'none'
    if (!middlewares || direction !== 'none') {
      const list: Side[] = upright ? (rtl ? ['right', 'left'] : ['left', 'right']) : ['top', 'bottom']
      if (direction === 'end') list.reverse()
      for (const one of align ? [align, other] : [align]) for (const next of list) tries.push([next, one])
    }
  }
  const pad = padding('flip', 0)
  const results = tries.map((one) => {
    const out = outOf(at(one), pad)
    const flat = one[0] === 'top' || one[0] === 'bottom'
    // The side of the alignment first.
    const long = flat ? anchor.width > width : anchor.height > height
    let edge: Side = flat ? (one[1] === (rtl ? 'end' : 'start') ? 'right' : 'left') : one[1] === 'start' ? 'bottom' : 'top'
    if (long) edge = opposite[edge]
    return { one, flat, out: [out[one[0]], out[edge], out[opposite[edge]]] as const }
  })
  const much = ({ out }: (typeof results)[number]) => out.reduce((sum, value) => sum + Math.max(value, 0), 0)
  const best =
    results.find(({ out }) => out.every((value) => value <= 0)) ??
    results.filter(({ out }) => out[0] <= 0).sort((a, b) => a.out[1] - b.out[1])[0] ??
    results.filter(({ flat }) => flat === upright || !flat).sort((a, b) => much(a) - much(b))[0]
  const chosen = best?.one ?? (tries[0] as Place)
  const own = at(chosen)
  const flat = chosen[0] === 'top' || chosen[0] === 'bottom'
  const axis = flat ? 'x' : 'y'
  const slide = () => {
    if (!has('shift')) return
    const out = outOf(own, padding('shift', 5))
    const [low, high] = flat ? [out.left, out.right] : [out.top, out.bottom]
    own[axis] = Math.max(own[axis] + low, Math.min(own[axis], own[axis] - high))
  }
  slide()
  const point: Placed['arrow'] = {}
  if (arrow) {
    const [size, scale, long, from] = flat ? [arrow.offsetWidth, scaleX, width, anchor.width] : [arrow.offsetHeight, scaleY, height, anchor.height]
    const room = flat ? box.clientWidth : box.clientHeight
    const edge = Math.min(5, room / 2 - size / 2 - 1)
    const middle = () => room / 2 - size / 2 + (anchor[axis] + from / 2 - own[axis] - long / 2) / scale
    const most = room - size - edge
    const away = middle() - Math.max(edge, Math.min(middle(), most))
    // A small anchor: the box moves for the arrow to stay on it.
    if (chosen[1] && away && from / 2 - (edge + size / 2) * scale < 0) {
      own[axis] += away * scale
      slide()
    }
    point[flat ? 'left' : 'top'] = Math.max(edge, Math.min(middle(), most))
  }
  const value = (name: 'left' | 'top') => Number.parseFloat(css[name]) || 0
  return { place: text(chosen), left: value('left') + (own.x - now.left) / scaleX, top: value('top') + (own.y - now.top) / scaleY, arrow: point }
}

// ---------- The events ----------
/** Runs at once, and then not again for 50 ms. */
function gate<A extends unknown[]>(run: (...args: A) => void) {
  let timer: ReturnType<typeof setTimeout> | undefined
  const cancel = () => {
    clearTimeout(timer)
    timer = undefined
  }
  return {
    cancel,
    run: (...args: A) => {
      if (timer) return
      run(...args)
      timer = setTimeout(cancel, 50)
    },
  }
}
// The browser gives the focus back when the window returns: that opens nothing.
let restored: Element | null = null
let guards = 0
let unguard: (() => void) | undefined
function guard() {
  if (!guards++) {
    const stops = [
      listen(window, 'blur', () => {
        const active = document.activeElement
        restored = active !== document.body && active !== document.documentElement ? active : null
      }),
      listen(window, 'focus', () => setTimeout(() => (restored = null))),
    ]
    unguard = () => {
      for (const stop of stops) stop()
    }
  }
  return () => {
    if (!--guards) unguard?.()
  }
}
const mark = 'data-tooltip-'
const read = (anchor: Element | null) => Object.fromEntries((anchor?.getAttributeNames() ?? []).filter((name) => name.startsWith(mark)).map((name) => [name.slice(mark.length), anchor?.getAttribute(name)])) as Partial<Record<DataAttribute, string>>
const quoted = (id: string) => `'${id.replace(/['\\]/g, '\\$&')}'`
const time = (value: string) => Number.parseFloat(value) * (value.endsWith('ms') ? 1 : 1000) || 0
const described = (node: Element) => node.getAttribute('aria-describedby')?.split(/\s+/).filter(Boolean) ?? []
type Timer = 'show' | 'hide' | 'close'

const core = `:where(:root){--rt-color-white:#fff;--rt-color-dark:#222;--rt-color-success:#8dc572;--rt-color-error:#be6464;--rt-color-warning:#f0ad4e;--rt-color-info:#337ab7;--rt-opacity:.9;--rt-transition-show-delay:.15s;--rt-transition-closing-delay:.15s;--rt-arrow-size:8px}.core-styles-module_tooltip__3vRRp{position:absolute;top:0;left:0;pointer-events:none;opacity:0}.core-styles-module_fixed__pcSol{position:fixed}.core-styles-module_arrow__cvMwQ{position:absolute;background:inherit;z-index:-1;-webkit-backface-visibility:hidden;backface-visibility:hidden}.core-styles-module_content__BRKdB{position:relative;z-index:1}.core-styles-module_noArrow__xock6{display:none}.core-styles-module_clickable__ZuTTB.core-styles-module_show__Nt9eE{pointer-events:auto}.core-styles-module_show__Nt9eE{opacity:var(--rt-opacity);transition:opacity var(--rt-transition-show-delay) ease-out;will-change:opacity}`
const looks = `.core-styles-module_closing__sGnxF{opacity:0;transition:opacity var(--rt-transition-closing-delay) ease-in;will-change:opacity}.styles-module_tooltip__mnnfp{border-radius:3px;font-size:90%;width:max-content}.styles-module_content__ydYdI{background:inherit;border-radius:inherit;padding:8px 16px}.styles-module_arrow__K0L3T{width:var(--rt-arrow-size);height:var(--rt-arrow-size);transform:rotate(45deg)}[class*='react-tooltip__place-right']>.styles-module_arrow__K0L3T{transform:rotate(135deg)}[class*='react-tooltip__place-bottom']>.styles-module_arrow__K0L3T{transform:rotate(225deg)}[class*='react-tooltip__place-left']>.styles-module_arrow__K0L3T{transform:rotate(315deg)}.styles-module_dark__xNqje{background:var(--rt-color-dark);color:var(--rt-color-white)}.styles-module_light__Z6W-X{background-color:var(--rt-color-white);color:var(--rt-color-dark)}.styles-module_success__A2AKt{background-color:var(--rt-color-success);color:var(--rt-color-white)}.styles-module_warning__SCK0X{background-color:var(--rt-color-warning);color:var(--rt-color-white)}.styles-module_error__JvumD{background-color:var(--rt-color-error);color:var(--rt-color-white)}.styles-module_info__BWdHW{background-color:var(--rt-color-info);color:var(--rt-color-white)}@media(prefers-reduced-motion:reduce){:where(:root){--rt-transition-show-delay:0s;--rt-transition-closing-delay:0s}.core-styles-module_show__Nt9eE,.core-styles-module_closing__sGnxF{transition-duration:.01ms}}`
const styles = { dark: 'xNqje', light: 'Z6W-X', success: 'A2AKt', warning: 'SCK0X', error: 'JvumD', info: 'BWdHW' }
const names = (...all: (string | false | null | undefined)[]) => all.filter(Boolean).join(' ')

export function Tooltip({
  id,
  className,
  classNameArrow,
  content,
  render,
  children = null,
  portalRoot,
  anchorSelect,
  anchorId,
  events,
  openOnClick = Boolean(events?.includes('click') && !events.includes('hover')),
  middlewares,
  noArrow,
  clickable,
  openEvents,
  closeEvents,
  globalCloseEvents,
  imperativeModeOnly,
  style,
  position,
  isOpen,
  defaultIsOpen,
  disableStyleInjection,
  border,
  opacity,
  arrowColor,
  arrowSize = 8,
  setIsOpen,
  afterShow,
  afterHide,
  disableTooltip,
  role = 'tooltip',
  ref,
  ...plain
}: ITooltip): ReactElement | null {
  const [anchor, setAnchor] = useState<Element | null>(null)
  const [, setChanged] = useState(0)
  const data = read(anchor)
  const number = (name: DataAttribute, value: number | undefined) => (data[name] === undefined ? (value ?? 0) : Number(data[name]))
  const flag = (name: DataAttribute, value: boolean | undefined) => (data[name] === undefined ? Boolean(value) : data[name] === 'true')
  const variant = (data.variant ?? plain.variant ?? 'dark') as VariantType
  const Wrapper = (data.wrapper ?? plain.wrapper ?? 'div') as 'div'
  const strategy = data['position-strategy'] ?? plain.positionStrategy
  const [delayShow, delayHide, autoClose] = [number('delay-show', plain.delayShow), number('delay-hide', plain.delayHide), number('auto-close', plain.autoClose)]
  const float = flag('float', plain.float)

  const box = useRef<HTMLDivElement>(null)
  const arrow = useRef<HTMLDivElement>(null)
  const timers = useRef<Partial<Record<Timer, ReturnType<typeof setTimeout>>>>({})
  const pointer = useRef<IPosition>(null)
  const inside = useRef(false)
  const mounted = useRef(false)
  // Asked for, on the page, and visible: each one comes a little after the other.
  const [asked, setAsked] = useState(false)
  const [rendered, setRendered] = useState(false)
  const [shown, setShown] = useState(false)
  const [manual, setManual] = useState<TooltipOpenOptions | null>(null)
  const [placed, setPlaced] = useState<Placed>()

  const selector = manual?.anchorSelect || anchorSelect || [id && `[data-tooltip-id=${quoted(id)}]`, anchorId && `[id=${quoted(anchorId)}]`].filter(Boolean).join()
  const anchors = (): Element[] => {
    try {
      return selector ? [...document.querySelectorAll(selector)].filter((node) => !disableTooltip?.(node)) : []
    } catch {
      return []
    }
  }
  const stop = (name: Timer) => {
    clearTimeout(timers.current[name])
    delete timers.current[name]
  }
  const later = (name: Timer, ms: number, run: () => void) => {
    stop(name)
    timers.current[name] = setTimeout(() => {
      delete timers.current[name]
      run()
    }, ms)
  }
  const last = useLast({ anchor, shown, rendered, isOpen, setIsOpen, afterHide, afterShow })
  const ask = (value: boolean) => {
    if (!mounted.current) return
    setAsked(value)
    if (value) setRendered(true)
    setTimeout(() => {
      if (!mounted.current) return
      last.current.setIsOpen?.(value)
      if (last.current.isOpen === undefined) setShown(value)
    }, 10)
  }
  const askLater = (ms: number) => {
    stop('show')
    if (rendered) ask(true)
    else later('show', ms, () => ask(true))
  }
  const hideLater = (ms: number) =>
    later('hide', ms, () => {
      if (inside.current) return
      stop('show')
      ask(false)
    })
  const open = useCall((node: Element) => {
    if (!node.isConnected) return setAnchor(null)
    if (disableTooltip?.(node)) return
    if (delayShow && anchor && node !== anchor)
      later('show', delayShow, () => {
        setAnchor(node)
        ask(true)
      })
    else {
      setAnchor(node)
      if (delayShow) askLater(delayShow)
      else ask(true)
    }
    stop('hide')
  })
  const close = useCall(() => {
    if (clickable || delayHide) hideLater(delayHide || 100)
    else ask(false)
    stop('show')
  })
  const shut = useCall(() => {
    ask(false)
    stop('show')
  })
  /** The anchor of what was touched. */
  const resolve = useCall((target: EventTarget | null): Element | null => {
    if (!(target instanceof Element) || !target.isConnected || !selector) return null
    try {
      for (let node = target.closest(selector); node; node = node.parentElement?.closest(selector) ?? null) if (!disableTooltip?.(node)) return node
    } catch {}
    return null
  })

  const opens: AnchorOpenEvents = imperativeModeOnly ? {} : (openEvents ?? (openOnClick ? { click: true } : { mouseenter: true, focus: 'visible' }))
  const closes: AnchorCloseEvents = imperativeModeOnly ? {} : (closeEvents ?? (openOnClick ? {} : { mouseleave: true, blur: true }))
  const byClick = openOnClick || openEvents?.click || openEvents?.dblclick || openEvents?.mousedown
  const all: GlobalCloseEvents = imperativeModeOnly ? {} : (globalCloseEvents ?? { clickOutsideAnchor: Boolean(byClick) })
  const key = JSON.stringify([opens, closes, all])
  useEffect(() => {
    const show = gate(open)
    const hide = gate(close)
    const start = (node: Element) => {
      hide.cancel()
      show.run(node)
    }
    const end = () => {
      show.cancel()
      hide.run()
    }
    const has = (target: EventTarget | null) => target instanceof Node && Boolean(last.current.anchor?.contains(target))
    const leave = ({ target, relatedTarget }: MouseEvent | FocusEvent) => {
      const from = resolve(target)
      if (!from && !has(target)) return
      if (relatedTarget instanceof Node && (from ?? last.current.anchor)?.contains(relatedTarget)) return
      end()
    }
    const stops: (() => void)[] = []
    const on = (names: string | string[], run: (event: never) => void, capture?: boolean, target: EventTarget = document) => stops.push(listen(target, names, run as (event: Event) => void, { capture: Boolean(capture) }))
    if (opens.mouseenter || opens.mouseover)
      on('mouseover', ({ target, relatedTarget }: MouseEvent) => {
        const node = resolve(target)
        if (node && resolve(relatedTarget) !== node) start(node)
      })
    if (closes.mouseleave || closes.mouseout) on('mouseout', leave)
    if (closes.blur) on('focusout', leave)
    if (opens.focus) {
      stops.push(guard())
      on('focusin', ({ target }: FocusEvent) => {
        if (restored && target instanceof Node && restored.contains(target)) return
        const node = resolve(target)
        if (node && (opens.focus === true || (target as Element).matches(':focus-visible'))) start(node)
      })
    }
    if (opens.mouseenter || opens.mouseover || opens.focus)
      on('touchstart', ({ target }: TouchEvent) => {
        const node = resolve(target)
        if (node) start(node)
      })
    for (const name of ['click', 'dblclick', 'mousedown', 'mouseup'] as const) {
      if (opens[name])
        on(name, ({ target }: MouseEvent) => {
          const node = resolve(target)
          if (node && !(last.current.shown && last.current.anchor === node)) open(node)
        }, true)
      if (closes[name]) on(name, ({ target }: MouseEvent) => last.current.shown && has(target) && close(), true)
    }
    if (all.escape) on('keydown', (event: KeyboardEvent) => event.key === 'Escape' && shut(), false, window)
    if (all.resize) on('resize', shut, false, window)
    // A scroll does not go up: here it is seen on its way down.
    if (all.scroll)
      on('scroll', ({ target }: Event) => {
        if (target instanceof Node && [last.current.anchor, box.current].some((node) => node && target.contains(node))) shut()
      }, true)
    if (all.clickOutsideAnchor)
      on('click', ({ target }: MouseEvent) => {
        if (last.current.shown && target instanceof Node && target.isConnected && !box.current?.contains(target) && !has(target) && !resolve(target)) shut()
      }, false, window)
    return () => {
      for (const stop of stops) stop()
      show.cancel()
      hide.cancel()
    }
  }, [key])

  // ---------- The anchors ----------
  const track = rendered || Boolean(defaultIsOpen || isOpen || anchor || manual?.anchorSelect)
  const check = useCall(() => {
    if (anchor && (!anchor.isConnected || (!manual?.position && !anchors().includes(anchor) && !(selector && anchor.matches(selector))))) {
      inside.current = false
      setRendered(false)
      ask(false)
      setAnchor(null)
      for (const name of ['show', 'hide', 'close'] as const) stop(name)
    } else if (!anchor && (defaultIsOpen || isOpen || (asked && manual && !manual.position && !position))) setAnchor(anchors()[0] ?? null)
  })
  useEffect(() => {
    if (!track) return
    check()
    let frame = 0
    const watch = new MutationObserver(() => {
      cancelAnimationFrame(frame)
      frame = requestAnimationFrame(check)
    })
    watch.observe(document.body, { childList: true, subtree: true, attributes: true, attributeFilter: [mark + 'id'] })
    return () => {
      cancelAnimationFrame(frame)
      watch.disconnect()
    }
  }, [track, selector, check, isOpen])
  useEffect(() => {
    if (!anchor) return
    const watch = new MutationObserver((changes) => {
      if (changes.some(({ attributeName }) => attributeName?.startsWith(mark))) setChanged((count) => count + 1)
    })
    watch.observe(anchor, { attributes: true })
    return () => watch.disconnect()
  }, [anchor])
  useEffect(() => {
    if (!id || !anchor || !shown) return
    anchor.setAttribute('aria-describedby', [...new Set([...described(anchor), id])].join(' '))
    return () => {
      const others = described(anchor).filter((name) => name !== id)
      if (others.length) anchor.setAttribute('aria-describedby', others.join(' '))
      else anchor.removeAttribute('aria-describedby')
    }
  }, [id, anchor, shown])

  // ---------- Open and closed ----------
  useBeforePaint(() => {
    mounted.current = true
    return () => {
      mounted.current = false
      for (const name of ['show', 'hide', 'close'] as const) stop(name)
    }
  }, [])
  useEffect(() => {
    if (defaultIsOpen) ask(true)
  }, [defaultIsOpen])
  useEffect(() => {
    if (isOpen === undefined) return
    if (isOpen) setRendered(true)
    const timer = setTimeout(() => setShown(isOpen), 10)
    return () => clearTimeout(timer)
  }, [isOpen])
  const was = useRef(false)
  useEffect(() => {
    if (shown && !was.current) last.current.afterShow?.()
    if (shown) was.current = true
  }, [shown, last])
  useEffect(() => {
    if (shown && autoClose > 0) later('close', autoClose, () => ask(false))
    return () => stop('close')
  }, [anchor, autoClose, shown])
  const wanted = isOpen ?? asked
  const remove = useCall(() => {
    if (shown || wanted) return
    setRendered(false)
    setManual(null)
    inside.current = false
    stop('hide')
    if (was.current) last.current.afterHide?.()
    was.current = false
  })
  useEffect(() => {
    if (shown || wanted || (!rendered && !was.current)) return
    // The end of the transition may never come.
    const css = getComputedStyle(box.current ?? document.body)
    const timer = setTimeout(remove, (time(css.getPropertyValue('--rt-transition-closing-delay').trim()) || time(css.transitionDuration.split(',')[0] ?? '')) + 25)
    return () => clearTimeout(timer)
  }, [rendered, shown, wanted, remove])

  // ---------- What it shows, and where ----------
  let inner = data.content ?? content
  if (render) {
    const drawn = render({ content: inner ?? null, activeAnchor: anchor })
    inner = drawn ? createElement('div', { className: 'react-tooltip-content-wrapper' }, drawn) : null
  } else inner ??= children
  inner = manual?.content ?? inner
  const visible = rendered && !flag('hidden', plain.hidden) && inner !== null && inner !== undefined
  const place = manual?.place ?? ((data.place ?? plain.place ?? 'top') as PlacesType)
  const offset = number('offset', plain.offset ?? 10)
  const spot = manual?.position ?? position
  const update = useCall(() => {
    const at = spot ?? (float ? pointer.current : null)
    if (!box.current || (!at && (float || !anchor?.isConnected))) return
    const next = find(at ? { ...at, width: 0, height: 0 } : (anchor as Element).getBoundingClientRect(), box.current, arrow.current, { place, offset, middlewares })
    setPlaced((before) => (JSON.stringify(before) === JSON.stringify(next) ? before : next))
  })
  useBeforePaint(() => {
    if (visible) update()
  }, [visible, anchor, place, offset, strategy, middlewares, border, arrowSize, float, spot?.x, spot?.y, update])
  useEffect(() => (visible && box.current ? follow(anchor ?? { getBoundingClientRect: () => new DOMRect() }, box.current, arrow.current, false, update) : undefined), [visible, anchor, update])
  useEffect(() => {
    if (!float) return
    return listen(document, 'pointermove', ({ target, clientX: x, clientY: y }: PointerEvent) => {
      if (!last.current.anchor || resolve(target) !== last.current.anchor) return
      pointer.current = { x, y }
      update()
    })
  }, [float, last, resolve, update])

  const ready = shown && placed !== undefined
  useImperativeHandle(ref, () => ({
    open: (options) => {
      if (options?.anchorSelect) {
        let node: Element | null = null
        try {
          node = document.querySelector(options.anchorSelect)
        } catch {}
        if (!node) return
        setAnchor(node)
      }
      setManual(options ?? {})
      if (options?.delay) askLater(options.delay)
      else ask(true)
    },
    close: (options) => {
      if (options?.delay) hideLater(options.delay)
      else shut()
    },
    activeAnchor: anchor,
    place: placed?.place ?? place,
    isOpen: visible && ready,
  }))
  const over = useCallback((value: boolean) => {
    inside.current = value
  }, [])
  const css = [disableStyleInjection !== 'core' && core, !disableStyleInjection && looks].filter(Boolean).join('')
  const sheet = css && createElement('style', { href: `tx-tooltip${disableStyleInjection ? '-core' : ''}`, precedence: 'tessurix' }, css)
  if (!visible) return sheet || null
  const at = placed?.place ?? place
  const thick = border ? Number(/(\d+)px/.exec(String(border))?.[1] ?? 1) : 0
  const node = createElement(
    Wrapper,
    {
      id,
      role,
      className: names(
        'react-tooltip core-styles-module_tooltip__3vRRp styles-module_tooltip__mnnfp',
        `styles-module_${variant}__${styles[variant]}`,
        className,
        data['class-name'],
        `react-tooltip__place-${at}`,
        ready ? 'core-styles-module_show__Nt9eE react-tooltip__show' : 'core-styles-module_closing__sGnxF react-tooltip__closing',
        strategy === 'fixed' && 'core-styles-module_fixed__pcSol',
        clickable && 'core-styles-module_clickable__ZuTTB',
      ),
      onTransitionEnd: (event) => {
        if (event.target === event.currentTarget && event.propertyName === 'opacity') remove()
      },
      onMouseEnter: () => over(Boolean(clickable && (closes.mouseleave || closes.mouseout))),
      onMouseLeave: () => {
        if (!inside.current) return
        over(false)
        close()
      },
      style: { ...style, ...(placed && { left: placed.left, top: placed.top, ...(border !== undefined && { border }) }), ...(ready && opacity !== undefined && { opacity }) },
      ref: box,
    },
    createElement(Wrapper, { className: 'react-tooltip-content-wrapper core-styles-module_content__BRKdB styles-module_content__ydYdI' }, inner),
    createElement(Wrapper, {
      className: names('react-tooltip-arrow core-styles-module_arrow__cvMwQ styles-module_arrow__K0L3T', classNameArrow, noArrow && 'core-styles-module_noArrow__xock6'),
      style: {
        ...placed?.arrow,
        ...(border !== undefined && border !== '' && { borderBottom: border, borderRight: border }),
        [opposite[at.split('-')[0] as Side]]: `-${arrowSize / 2 + thick - 1}px`,
        ...(arrowColor && { background: `linear-gradient(to right bottom, transparent 50%, ${arrowColor} 50%)` }),
        '--rt-arrow-size': `${arrowSize}px`,
      } as CSSProperties,
      ref: arrow,
    }),
  )
  return createElement(Fragment, null, sheet, portalRoot ? createPortal(node, portalRoot) : node)
}
