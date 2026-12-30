/**
 * Where the calendar goes, next to its field.
 * Takes the same `popperModifiers` and `popperProps` that `react-datepicker` gives to Floating UI, so that a page may still send the middleware of it.
 */
import { type CSSProperties, createElement as h, type ReactElement, type RefObject, useCallback, useId, useLayoutEffect, useRef, useState } from 'react'
import { flushSync } from 'react-dom'
import { type Box, clippers, follow, holder, holds, innerOf, isLast, isWebKit, type Measurable, onTop, scaleOf, screen, sizeOf, styleOf, up, zoomOf } from '../primitives/place.js'
import { viewOf } from '../primitives/layer.js'

type Side = 'top' | 'right' | 'bottom' | 'left'
type Edges = Record<Side, number>
type Point = { x: number; y: number }
export type Placement = Side | `${Side}-start` | `${Side}-end`
export type Strategy = 'absolute' | 'fixed'
/** An element, or anything with a rectangle. */
export interface VirtualElement {
  getBoundingClientRect(): { x: number; y: number; width: number; height: number; top: number; left: number; right: number; bottom: number }
  getClientRects?: () => ArrayLike<Any> & Iterable<Any>
  contextElement?: Element | undefined
}
type Reference = Element | VirtualElement
// biome-ignore lint/suspicious/noExplicitAny: a middleware of Floating UI has its own types
type Any = any
/** A step of the calculation, in the shape of Floating UI. */
export interface Middleware {
  name: string
  options?: Any
  fn: (state: Any) => Any
}
export interface FloatingOptions {
  placement?: Placement | undefined
  strategy?: Strategy | undefined
  /** `false` moves with `left` and `top`, and not with a transform. */
  transform?: boolean | undefined
  open?: boolean | undefined
  whileElementsMounted?: ((reference: Any, floating: HTMLElement, update: () => void) => () => void) | undefined
  elements?: { reference?: Element | null | undefined; floating?: HTMLElement | null | undefined } | undefined
  onOpenChange?: ((open: boolean, event?: Event, reason?: Any) => void) | undefined
  platform?: Any
  nodeId?: string | undefined
  rootContext?: Any
}
interface Rects {
  reference: Box
  floating: Box
}
interface State extends Point {
  initialPlacement: Placement
  placement: Placement
  strategy: Strategy
  middlewareData: Any
  rects: Rects
  platform: Any
  elements: { reference: Reference; floating: HTMLElement }
}
interface Placed extends Point {
  placement: Placement
  strategy: Strategy
  middlewareData: Any
}

// ---------- The page around ----------
const isNode = (value: unknown): value is Element => value instanceof Element || (value as Element | null)?.nodeType === 1
const isHtml = (value: unknown): value is HTMLElement => isNode(value) && (value as HTMLElement).offsetWidth !== undefined
const realOf = (value: Reference): Element | undefined => (isNode(value) ? value : value.contextElement)
const rootOf = (value: Any): HTMLElement => (value?.document ?? value?.ownerDocument ?? document).documentElement
const cuts = (node: Element) => {
  const css = styleOf(node)
  return /auto|scroll|overlay|hidden|clip/.test(css.overflow + css.overflowY + css.overflowX) && css.display !== 'inline' && css.display !== 'contents'
}
const scaled = (node: Reference): Point => {
  const real = realOf(node)
  const [x, y] = isHtml(real) ? scaleOf(real) : [1, 1]
  return { x, y }
}
const boxOf = (node: Reference): Box => {
  const { left, top, width, height } = node.getBoundingClientRect()
  return { x: left, y: top, width, height }
}
const full = (box: Box) => ({ ...box, top: box.y, left: box.x, right: box.x + box.width, bottom: box.y + box.height })
/** The element that an absolute one is placed by, or the window. */
function parentOf(node: Element): HTMLElement | Window {
  const view = viewOf(node)
  if (onTop(node)) return view
  if (!isHtml(node)) {
    for (let next = up(node); !isLast(next); next = up(next)) if (isNode(next) && styleOf(next).position !== 'static') return next as HTMLElement
    return view
  }
  const before = (of: HTMLElement) => {
    if (styleOf(of).position === 'fixed') return null
    const own = of.offsetParent as HTMLElement | null
    return own && own === rootOf(own) ? own.ownerDocument.body : own
  }
  let parent = before(node)
  while (parent && /^(table|td|th)$/i.test(parent.nodeName) && styleOf(parent).position === 'static') parent = before(parent)
  if (parent && isLast(parent) && styleOf(parent).position === 'static' && !holds(parent)) return view
  return parent ?? holder(node) ?? view
}
const scrolled = (parent: HTMLElement | Window): Point => {
  if (!isNode(parent)) return { x: parent.scrollX, y: parent.scrollY }
  return parent.nodeName !== 'BODY' || cuts(rootOf(parent)) ? { x: parent.scrollLeft, y: parent.scrollTop } : { x: 0, y: 0 }
}
/** How far the page is from the top of the document, without the scroll. */
const pageAt = (parent: HTMLElement | Window, scroll: Point): Point => ({ x: 0, y: rootOf(parent).getBoundingClientRect().top + scroll.y })
const barOf = (html: HTMLElement) => html.getBoundingClientRect().left + html.scrollLeft

const platform = {
  isElement: isNode,
  isRTL: (node: Element) => styleOf(node).direction === 'rtl',
  getScale: scaled,
  getDocumentElement: rootOf,
  getOffsetParent: parentOf,
  getClientRects: (node: Reference) => [...(node.getClientRects?.() ?? [])],
  getDimensions(node: HTMLElement) {
    const { width, height } = sizeOf(node)
    return { width, height }
  },
  getElementRects({ reference, floating, strategy }: { reference: Reference; floating: HTMLElement; strategy: Strategy }): Rects {
    const parent = parentOf(floating)
    const html = isHtml(parent)
    const fixed = strategy === 'fixed'
    const scale = html ? scaled(parent) : { x: 1, y: 1 }
    const box = boxOf(reference)
    let { x, y } = box
    if (!html && fixed && isWebKit()) {
      x += parent.visualViewport?.offsetLeft ?? 0
      y += parent.visualViewport?.offsetTop ?? 0
    }
    x /= scale.x
    y /= scale.y
    if (html || !fixed) {
      const scroll = scrolled(parent)
      x += scroll.x
      y += scroll.y
      if (html) {
        const own = boxOf(parent)
        x -= own.x / scale.x + parent.clientLeft
        y -= own.y / scale.y + parent.clientTop
      } else y -= pageAt(parent, scroll).y
    }
    if (!html) x -= barOf(rootOf(parent))
    const zoom = html ? 1 : zoomOf(floating)
    return { reference: { x: x / zoom, y: y / zoom, width: box.width / scale.x / zoom, height: box.height / scale.y / zoom }, floating: { x: 0, y: 0, ...platform.getDimensions(floating) } }
  },
  convertOffsetParentRelativeRectToViewportRelativeRect({ elements, rect, offsetParent, strategy }: { elements?: { floating: HTMLElement }; rect: Box; offsetParent: HTMLElement | Window; strategy: Strategy }): Box {
    if (offsetParent === rootOf(offsetParent)) return rect
    const html = isHtml(offsetParent)
    const scroll = html || strategy !== 'fixed' ? scrolled(offsetParent) : { x: 0, y: 0 }
    const zoom = elements ? zoomOf(elements.floating) : 1
    const scale = html ? scaled(offsetParent) : { x: zoom, y: zoom }
    let at = { x: 0, y: 0 }
    if (html) {
      const own = boxOf(offsetParent)
      at = { x: own.x + (offsetParent.clientLeft - scroll.x) * scale.x, y: own.y + (offsetParent.clientTop - scroll.y) * scale.y }
    } else if (strategy !== 'fixed') at = { x: -scroll.x, y: pageAt(offsetParent, scroll).y - scroll.y }
    return { width: rect.width * scale.x, height: rect.height * scale.y, x: rect.x * scale.x + at.x, y: rect.y * scale.y + at.y }
  },
  /** The part of the page that is seen from the element. */
  getClippingRect({ element, boundary, rootBoundary }: { element: Element; boundary: Any; rootBoundary: Any }): Box {
    const html = rootOf(element)
    let last: Box
    if (rootBoundary === 'document') {
      const { body } = html.ownerDocument
      const most = (name: 'Width' | 'Height') => Math.max(html[`scroll${name}`], html[`client${name}`], body[`scroll${name}`], body[`client${name}`])
      const { scrollX, scrollY } = viewOf(element)
      last = { x: -scrollX + barOf(html), y: -scrollY, width: most('Width'), height: most('Height') }
    } else if (rootBoundary === 'layoutViewport') last = { x: 0, y: 0, width: html.clientWidth, height: html.clientHeight }
    else last = typeof rootBoundary === 'object' ? rootBoundary : screen(element)
    let [left, top, right, bottom] = [last.x, last.y, last.x + last.width, last.y + last.height]
    for (const one of boundary === 'clippingAncestors' ? clippers(element) : [boundary].flat()) {
      const box = isNode(one) ? innerOf(one) : (one as Box)
      left = Math.max(left, box.x)
      top = Math.max(top, box.y)
      right = Math.min(right, box.x + box.width)
      bottom = Math.min(bottom, box.y + box.height)
    }
    return { x: left, y: top, width: right - left, height: bottom - top }
  },
  /** How much of the box is out in each side. */
  detectOverflow(state: State, options?: Any): Edges {
    const { boundary = 'clippingAncestors', rootBoundary = 'viewport', elementContext = 'floating', altBoundary = false, padding = 0 } = (typeof options === 'function' ? options(state) : options) ?? {}
    const { x, y, rects, elements, strategy } = state
    const asked: Reference = elements[(elementContext === 'floating') === altBoundary ? 'reference' : 'floating']
    const see = full(platform.getClippingRect({ element: realOf(asked) ?? rootOf(elements.floating), boundary, rootBoundary }))
    const rect = elementContext === 'floating' ? { x, y, width: rects.floating.width, height: rects.floating.height } : rects.reference
    const parent = parentOf(elements.floating)
    const own = full(platform.convertOffsetParentRelativeRectToViewportRelativeRect({ elements, rect, offsetParent: parent, strategy }))
    const pad: Edges = typeof padding === 'number' ? { top: padding, right: padding, bottom: padding, left: padding } : { top: 0, right: 0, bottom: 0, left: 0, ...padding }
    const [wide, tall] = [rect.width ? own.width / rect.width : 0, rect.height ? own.height / rect.height : 0]
    const scale = isNode(parent) ? scaled(parent) : { x: wide || tall || 1, y: tall || wide || 1 }
    return { top: (see.top - own.top + pad.top) / scale.y, bottom: (own.bottom - see.bottom + pad.bottom) / scale.y, left: (see.left - own.left + pad.left) / scale.x, right: (own.right - see.right + pad.right) / scale.x }
  },
}

// ---------- The calculation ----------
const opposite: Record<Side, Side> = { top: 'bottom', bottom: 'top', left: 'right', right: 'left' }
const cut = (placement: Placement) => placement.split('-') as [Side, 'start' | 'end' | undefined]
const upright = (side: Side) => side === 'top' || side === 'bottom'
const join = (side: Side, align: string | undefined) => (align ? `${side}-${align}` : side) as Placement
const turned = (align: string | undefined) => align && (align === 'start' ? 'end' : 'start')

function spotOf({ reference, floating }: Rects, placement: Placement, rtl: boolean): Point {
  const [side, align] = cut(placement)
  const tall = upright(side)
  const middle = tall ? { x: reference.x + reference.width / 2 - floating.width / 2, y: 0 } : { x: 0, y: reference.y + reference.height / 2 - floating.height / 2 }
  if (tall) middle.y = side === 'top' ? reference.y - floating.height : reference.y + reference.height
  else middle.x = side === 'left' ? reference.x - floating.width : reference.x + reference.width
  if (align) {
    const by = (align === 'end' ? 1 : -1) * (rtl && tall ? -1 : 1)
    if (tall) middle.x += (reference.width / 2 - floating.width / 2) * by
    else middle.y += (reference.height / 2 - floating.height / 2) * by
  }
  return middle
}
/** To the other side when there is no space. */
const flip: Middleware = {
  name: 'flip',
  async fn({ placement, middlewareData, rects, initialPlacement, platform: page, elements, ...rest }: State) {
    if (middlewareData.arrow?.alignmentOffset) return {}
    const [firstSide, firstAlign] = cut(initialPlacement)
    const other = opposite[firstSide]
    const places = [initialPlacement, ...(firstAlign ? [join(firstSide, turned(firstAlign)), join(other, firstAlign), join(other, turned(firstAlign))] : [other])]
    const [side, align] = cut(placement)
    const tall = upright(side)
    const rtl = await page.isRTL(elements.floating)
    const out: Edges = await page.detectOverflow({ placement, middlewareData, rects, initialPlacement, platform: page, elements, ...rest }, { padding: 15 })
    let edge: Side = tall ? (align === (rtl ? 'end' : 'start') ? 'right' : 'left') : align === 'start' ? 'bottom' : 'top'
    const length = tall ? 'width' : 'height'
    if (rects.reference[length] > rects.floating[length]) edge = opposite[edge]
    const now = [out[side], out[edge], out[opposite[edge]]] as [number, number, number]
    const tried: { placement: Placement; overflows: [number, number, number] }[] = [...(middlewareData.flip?.overflows ?? []), { placement, overflows: now }]
    if (now.every((much) => much <= 0)) return {}
    const index = (middlewareData.flip?.index || 0) + 1
    const next = places[index]
    if (next) return { data: { index, overflows: tried }, reset: { placement: next } }
    const sum = (list: number[]) => list.reduce((all, much) => all + Math.max(much, 0), 0)
    const best = tried.filter((one) => one.overflows[0] <= 0).sort((a, b) => a.overflows[1] - b.overflows[1])[0] ?? [...tried].sort((a, b) => sum(a.overflows) - sum(b.overflows))[0]
    return best && best.placement !== placement ? { reset: { placement: best.placement } } : {}
  },
}
/** The space between the field and the calendar. */
const offset: Middleware = {
  name: 'offset',
  fn({ x, y, placement, middlewareData }: State) {
    if (middlewareData.offset?.placement === placement && middlewareData.arrow?.alignmentOffset) return {}
    const [side] = cut(placement)
    const by = side === 'top' || side === 'left' ? -10 : 10
    const move = upright(side) ? { x: 0, y: by } : { x: by, y: 0 }
    return { x: x + move.x, y: y + move.y, data: { ...move, placement } }
  },
}
/** The arrow, in the middle of the field. */
const arrow = (ref: RefObject<SVGSVGElement | null>): Middleware => ({
  name: 'arrow',
  async fn(state: State) {
    const { placement, rects, platform: page, elements, middlewareData } = state
    const node = ref.current
    if (!node) return {}
    const [side, align] = cut(placement)
    const [axis, length, client] = upright(side) ? (['x', 'width', 'clientWidth'] as const) : (['y', 'height', 'clientHeight'] as const)
    const own: number = (await page.getDimensions(node))[length]
    const end = rects.reference[length] + rects.reference[axis] - state[axis] - rects.floating[length]
    const start = state[axis] - rects.reference[axis]
    const parent = await page.getOffsetParent(node)
    const room = (isNode(parent) && parent[client]) || elements.floating[client] || rects.floating[length]
    const low = Math.min(0, room / 2 - own / 2 - 1)
    const high = room - own - low
    const middle = room / 2 - own / 2 + end / 2 - start / 2
    const at = Math.max(low, Math.min(middle, high))
    const move = !middlewareData.arrow && align !== undefined && middle !== at && rects.reference[length] / 2 - low - own / 2 < 0
    const by = move ? (middle < low ? middle - low : middle - high) : 0
    return { [axis]: state[axis] + by, data: { [axis]: at, centerOffset: middle - at - by, ...(move && { alignmentOffset: by }) }, reset: move }
  },
})
async function place(reference: Reference, floating: HTMLElement, initialPlacement: Placement, strategy: Strategy, steps: Middleware[], others: Any): Promise<Placed> {
  const page = { ...platform, ...others }
  const rtl = await page.isRTL(floating)
  const rectsOf = () => page.getElementRects({ reference, floating, strategy })
  let rects: Rects = await rectsOf()
  let placement = initialPlacement
  let { x, y } = spotOf(rects, placement, rtl)
  let again = 0
  const middlewareData: Any = {}
  for (let i = 0; i < steps.length; i++) {
    const step = steps[i]
    if (!step) continue
    const { x: nextX, y: nextY, data, reset } = await step.fn({ x, y, initialPlacement, placement, strategy, middlewareData, rects, platform: page, elements: { reference, floating } })
    x = nextX ?? x
    y = nextY ?? y
    middlewareData[step.name] = { ...middlewareData[step.name], ...data }
    if (!reset || again >= 50) continue
    again++
    if (typeof reset === 'object') {
      if (reset.placement) placement = reset.placement
      if (reset.rects) rects = reset.rects === true ? await rectsOf() : reset.rects
      ;({ x, y } = spotOf(rects, placement, rtl))
    }
    i = -1
  }
  return { x, y, placement, strategy, middlewareData }
}

// ---------- In React ----------
/** The functions of a list made at each drawing are the same when their text is. */
function alike(a: Any, b: Any): boolean {
  if (Object.is(a, b)) return true
  if (typeof a !== typeof b) return false
  if (typeof a === 'function') return String(a) === String(b)
  if (!a || !b || typeof a !== 'object' || Array.isArray(a) !== Array.isArray(b)) return false
  const names = Object.keys(a)
  return names.length === Object.keys(b).length && names.every((name) => Object.hasOwn(b, name) && ((name === '_owner' && a.$$typeof) || alike(a[name], b[name])))
}
export interface Floating {
  placement: Placement
  style: CSSProperties
  arrow: { x?: number; y?: number } | undefined
  arrowRef: RefObject<SVGSVGElement | null>
  shift: Partial<Point> | undefined
  /** The box is in the page. */
  box: HTMLElement | null
  setBox: (node: HTMLElement | null) => void
  setReference: (node: Reference | null) => void
  /** Another element to be placed by, in place of the field. */
  setTarget: (node: Element) => void
}
const nowhere: Middleware[] = []
export function useFloating(hidden: boolean, side: Placement | undefined, modifiers: Middleware[] | undefined, options: FloatingOptions | undefined): Floating {
  const { placement = 'bottom', strategy = 'absolute', transform = true, whileElementsMounted, elements, platform: own, open = !hidden } = { placement: side, ...options }
  const [placed, setPlaced] = useState<Placed>({ x: 0, y: 0, strategy, placement, middlewareData: {} })
  const [field, setReference] = useState<Reference | null>(null)
  const [target, setPlace] = useState<Reference | null>(null)
  const [node, setBox] = useState<HTMLElement | null>(null)
  const [steps, setSteps] = useState(modifiers ?? nowhere)
  if (!alike(steps, modifiers ?? nowhere)) setSteps(modifiers ?? nowhere)
  const arrowRef = useRef<SVGSVGElement>(null)
  const reference = target ?? elements?.reference ?? field
  const box = elements?.floating ?? node
  const last = useRef(placed)
  const live = useRef(false)
  const now = useRef<() => Promise<Placed> | undefined>(undefined)
  useLayoutEffect(() => {
    now.current = () => (reference && box ? place(reference, box, placement, strategy, [flip, offset, arrow(arrowRef), ...steps], own) : undefined)
  })
  const update = useCallback(() => {
    void now.current?.()?.then((next) => {
      if (!live.current || alike(last.current, next)) return
      last.current = next
      flushSync(() => setPlaced(next))
    })
  }, [])
  useLayoutEffect(() => {
    live.current = true
    return () => {
      live.current = false
    }
  }, [])
  const watching = useRef(whileElementsMounted)
  useLayoutEffect(() => {
    watching.current = whileElementsMounted
  })
  const fresh = useRef(false)
  useLayoutEffect(() => {
    if (!reference || !box) return
    fresh.current = true
    if (watching.current) return watching.current(reference, box, update)
    update()
    return follow((realOf(reference) ?? reference) as Measurable, box, null, false, update)
  }, [reference, box, update])
  // Each one of these moves the box.
  useLayoutEffect(() => {
    if (reference && box && !fresh.current) update()
    fresh.current = false
  }, [reference, box, update, placement, strategy, steps, open])
  const setTarget = useCallback((node: Element) => setPlace({ getBoundingClientRect: () => node.getBoundingClientRect(), getClientRects: () => node.getClientRects(), contextElement: node }), [])
  const style: CSSProperties = { position: strategy, left: 0, top: 0 }
  if (box) {
    const dots = viewOf(box).devicePixelRatio || 1
    const [x, y] = [Math.round(placed.x * dots) / dots, Math.round(placed.y * dots) / dots]
    if (transform) Object.assign(style, { transform: `translate(${x}px, ${y}px)` }, dots >= 1.5 && { willChange: 'transform' })
    else Object.assign(style, { left: x, top: y })
  }
  return { placement: placed.placement, style, arrow: placed.middlewareData.arrow, shift: placed.middlewareData.shift, arrowRef, box, setBox, setReference, setTarget }
}

/** The arrow between the calendar and the field: 16 by 8, with a line of one pixel. */
export function Arrow({ at: { placement, arrow, arrowRef, box } }: { at: Floating }): ReactElement | null {
  const id = useId()
  if (!box) return null
  const [side] = cut(placement)
  const turn = { top: '', left: 'rotate(-90deg) ', bottom: 'rotate(180deg) ', right: 'rotate(90deg) ' }[side]
  const shape = 'M0,0 H16 L8,8 Q8,8 8,8 Z'
  return h(
    'svg',
    {
      fill: 'currentColor',
      className: 'react-datepicker__triangle',
      'aria-hidden': true,
      ref: arrowRef,
      width: 18,
      height: 16,
      viewBox: '0 0 16 16',
      style: { position: 'absolute', pointerEvents: 'none', left: arrow?.x ?? '', top: arrow?.y ?? '', [side]: upright(side) ? '100%' : 'calc(100% - 1px)', transform: turn + 'translateY(-1px)' },
    },
    h('path', { clipPath: `url(#${id})`, fill: 'none', strokeWidth: 3, d: shape }),
    h('path', { stroke: 'currentColor', d: shape }),
    h('clipPath', { id }, h('rect', { x: -1, y: 1, width: 18, height: 16 })),
  )
}
