// Where a floating box goes: next to its anchor, and always inside the screen.
import { type CSSProperties, createElement, type FunctionComponent, type ReactElement, type ReactNode, type RefObject, useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react'
import { type Direction, el, flush, type Of, part, type Part, parts, type Props, useLast, useRefs } from './base.js'
import { pageOf, viewOf } from './layer.js'

export type Side = 'top' | 'right' | 'bottom' | 'left'
export type Align = 'start' | 'center' | 'end'
type Edges = Record<Side, number>
/** What a page may give to the box. */
export interface PlaceProps {
  side?: Side | undefined
  sideOffset?: number | undefined
  align?: Align | undefined
  alignOffset?: number | undefined
  arrowPadding?: number | undefined
  avoidCollisions?: boolean | undefined
  collisionBoundary?: Element | null | (Element | null)[] | undefined
  collisionPadding?: number | Partial<Edges> | undefined
  /** What to do without space: the other side, or over the anchor. */
  collisionStrategy?: 'flip' | 'shift' | undefined
  sticky?: 'partial' | 'always' | undefined
  hideWhenDetached?: boolean | undefined
  updatePositionStrategy?: 'optimized' | 'always' | undefined
}
/** Anything with a rectangle, such as the point of a click. */
export interface Measurable {
  getBoundingClientRect(): DOMRect
}

export interface Box {
  x: number
  y: number
  width: number
  height: number
}
interface Placed {
  x: number
  y: number
  side: Side
  align: Align
  origin: string
  hidden: boolean
  arrow: { x?: number; y?: number; off: boolean } | undefined
}

// ---------- The page around ----------
export const styleOf = (node: Element) => viewOf(node).getComputedStyle(node)
export const isLast = (node: Node) => /^(html|body|#document)$/i.test(node.nodeName)
export const up = (node: Node): Node => {
  const next = (node as Element).assignedSlot ?? node.parentNode
  return next instanceof ShadowRoot ? next.host : (next ?? pageOf(node).documentElement)
}
const some = (value: string | undefined) => Boolean(value) && value !== 'none'
export const isWebKit = () => CSS.supports('-webkit-backdrop-filter', 'none')
/** A fixed box inside of one of these is placed by it, and not by the window. */
export function holds(node: Element): boolean {
  const css = styleOf(node)
  return (
    [css.transform, css.translate, css.scale, css.rotate, css.perspective].some(some) || (!isWebKit() && (some(css.backdropFilter) || some(css.filter))) ||
    /transform|translate|scale|rotate|perspective|filter/.test(css.willChange) || /paint|layout|strict|content/.test(css.contain)
  )
}
export const onTop = (node: Element) => {
  for (const query of [':popover-open', ':modal'])
    try {
      if (node.matches(query)) return true
    } catch {}
  return false
}
export function holder(node: Element): HTMLElement | null {
  if (onTop(node)) return null
  for (let next = up(node); !isLast(next); next = up(next)) {
    if (holds(next as Element)) return next as HTMLElement
    if (onTop(next as Element)) return null
  }
  return null
}
const cuts = (node: Element) => {
  const css = styleOf(node)
  return /auto|scroll|overlay|hidden|clip/.test(css.overflow + css.overflowX + css.overflowY) && css.display !== 'inline' && css.display !== 'contents'
}
/** The elements around that hide what goes out of them. */
export function clippers(node: Element): Element[] {
  if (onTop(node)) return []
  const all: Element[] = []
  let { position } = styleOf(node)
  for (let next = up(node); !isLast(next); next = up(next)) {
    const box = next as Element
    const own = styleOf(box).position
    if (holds(box) || !(position === 'fixed' || (position === 'absolute' && own === 'static'))) {
      position = own
      if (cuts(box)) all.push(box)
    }
    if (onTop(box)) break
  }
  return all
}
function scrollers(node: Element): EventTarget[] {
  const view = viewOf(node)
  const all: EventTarget[] = [view]
  if (view.visualViewport) all.push(view.visualViewport)
  for (let next = up(node); !isLast(next); next = up(next)) if (cuts(next as Element)) all.push(next)
  if (cuts(pageOf(node).body)) all.push(pageOf(node).body)
  return all
}
/** The size without the scale of the elements around. */
export function sizeOf(node: HTMLElement) {
  const css = styleOf(node)
  let width = Number.parseFloat(css.width) || 0
  let height = Number.parseFloat(css.height) || 0
  // An SVG has no offset.
  const { offsetWidth = width, offsetHeight = height } = node
  const other = Math.round(width) !== offsetWidth || Math.round(height) !== offsetHeight
  if (other) [width, height] = [offsetWidth, offsetHeight]
  return { width, height, other }
}
export function scaleOf(node: HTMLElement) {
  const rect = node.getBoundingClientRect()
  const { width, height, other } = sizeOf(node)
  const x = (other ? Math.round(rect.width) : rect.width) / width
  const y = (other ? Math.round(rect.height) : rect.height) / height
  return [Number.isFinite(x) && x ? x : 1, Number.isFinite(y) && y ? y : 1] as const
}
export const zoomOf = (node: Element) => (node as Element & { currentCSSZoom?: number }).currentCSSZoom || 1
/** The visible part of the window. */
export function screen(node: Element): Box {
  const view = viewOf(node)
  const html = pageOf(node).documentElement
  const seen = view.visualViewport
  let width = seen?.width ?? html.clientWidth
  const bar = html.clientWidth - html.offsetWidth * zoomOf(html)
  if (bar > 0 && bar <= 25 && html.getBoundingClientRect().left + html.scrollLeft <= 0 && !/^(auto)?$/.test(styleOf(html).scrollbarGutter)) width -= bar
  return { x: seen?.offsetLeft ?? 0, y: seen?.offsetTop ?? 0, width, height: seen?.height ?? html.clientHeight }
}
export function innerOf(node: Element): Box {
  const [x, y] = scaleOf(node as HTMLElement)
  const rect = node.getBoundingClientRect()
  return { x: rect.left + node.clientLeft * x, y: rect.top + node.clientTop * y, width: node.clientWidth * x, height: node.clientHeight * y }
}

// ---------- The calculation ----------
const opposite: Record<Side, Side> = { top: 'bottom', bottom: 'top', left: 'right', right: 'left' }
type Place = readonly [Side, Align]
const vertical = (side: Side) => side === 'top' || side === 'bottom'
const between = (low: number, value: number, high: number) => Math.max(low, Math.min(value, high))

function place(anchor: Measurable, box: HTMLElement, arrow: HTMLElement | null, options: PlaceProps): Placed {
  const { side = 'bottom', sideOffset = 0, align = 'center', alignOffset = 0, arrowPadding = 0, avoidCollisions = true, collisionBoundary, collisionPadding = 0, collisionStrategy = 'flip', sticky = 'partial', hideWhenDetached } = options
  const page = pageOf(box)
  const rtl = styleOf(box).direction === 'rtl'
  const around = holder(box)
  // From the window to the coordinates of the box, and back.
  const [scaleX, scaleY] = around ? scaleOf(around) : [zoomOf(box), zoomOf(box)]
  let left = page.documentElement.getBoundingClientRect().left + page.documentElement.scrollLeft
  let top = 0
  if (around) {
    const rect = around.getBoundingClientRect()
    left = rect.left + (around.clientLeft - around.scrollLeft) * scaleX
    top = rect.top + (around.clientTop - around.scrollTop) * scaleY
  }
  const shiftOf = !around && isWebKit() ? viewOf(box).visualViewport : null
  const rect = anchor.getBoundingClientRect()
  const from: Box = { x: (rect.left + (shiftOf?.offsetLeft ?? 0) - left) / scaleX, y: (rect.top + (shiftOf?.offsetTop ?? 0) - top) / scaleY, width: rect.width / scaleX, height: rect.height / scaleY }
  const limits = (Array.isArray(collisionBoundary) ? collisionBoundary : [collisionBoundary]).filter((node) => node != null)
  const padding: Edges = { top: 0, right: 0, bottom: 0, left: 0, ...(typeof collisionPadding === 'number' ? { top: collisionPadding, right: collisionPadding, bottom: collisionPadding, left: collisionPadding } : collisionPadding) }
  const clip = (node: Element | null) => {
    const edges: Edges = { top: -Infinity, right: Infinity, bottom: Infinity, left: -Infinity }
    for (const one of [...(limits.length ? limits : node ? clippers(node) : []).map(innerOf), screen(box)]) {
      edges.top = Math.max(edges.top, one.y)
      edges.left = Math.max(edges.left, one.x)
      edges.right = Math.min(edges.right, one.x + one.width)
      edges.bottom = Math.min(edges.bottom, one.y + one.height)
    }
    return edges
  }
  /** How much of it is out in each side. */
  const outOf = (edges: Edges, own: Box): Edges => {
    const x = own.x * scaleX + (around ? left : 0)
    const y = own.y * scaleY + (around ? top : 0)
    return {
      top: (edges.top - y + padding.top) / scaleY,
      bottom: (y + own.height * scaleY - edges.bottom + padding.bottom) / scaleY,
      left: (edges.left - x + padding.left) / scaleX,
      right: (x + own.width * scaleX - edges.right + padding.right) / scaleX,
    }
  }
  const edges = clip(box)
  const arrowSize = arrow ? { width: arrow.offsetWidth, height: arrow.offsetHeight } : { width: 0, height: 0 }
  let size = sizeOf(box)

  const others: Place[] = align === 'center' ? [[opposite[side], align]] : [[side, align === 'start' ? 'end' : 'start'], [opposite[side], align], [opposite[side], align === 'start' ? 'end' : 'start']]
  const places: Place[] = [[side, align], ...others]
  const tried: { at: Place; out: number[] }[] = []
  let at = places[0] as Place
  let index = 0
  let done = false
  let moved: { place: Place; to: number } | undefined
  for (let tries = 0; ; tries++) {
    const up = vertical(at[0])
    const main = up ? 'y' : 'x'
    const cross = up ? 'x' : 'y'
    const mainSize = up ? 'height' : 'width'
    const crossSize = up ? 'width' : 'height'
    const first = at[0] === 'top' || at[0] === 'left'
    const turn = rtl && up ? -1 : 1
    const end = at[1] === 'end' ? 1 : -1
    const own: Box = { x: 0, y: 0, width: size.width, height: size.height }
    const gap = (sideOffset + arrowSize.height) * (first ? -1 : 1)
    own[main] = from[main] + (first ? -own[mainSize] : from[mainSize]) + gap
    own[cross] = from[cross] + from[crossSize] / 2 - own[crossSize] / 2
    if (at[1] !== 'center') own[cross] += (from[crossSize] / 2 - own[crossSize] / 2) * end * turn - alignOffset * end * turn
    if (moved && moved.place === at) own[cross] = moved.to

    // Along the anchor
    let slid = 0
    if (avoidCollisions) {
      const out = outOf(edges, own)
      const start = own[cross]
      const slide = (axis: 'x' | 'y') => {
        const [low, high] = axis === 'y' ? [out.top, out.bottom] : [out.left, out.right]
        own[axis] = between(own[axis] + low, own[axis], own[axis] - high)
      }
      slide(cross)
      if (collisionStrategy === 'shift') slide(main)
      if (sticky === 'partial') {
        own[cross] = Math.min(Math.max(own[cross], from[cross] - own[crossSize]), from[cross] + from[crossSize])
        own[main] = Math.min(Math.max(own[main], from[main] - own[mainSize] + (first ? gap : 0)), from[main] + from[mainSize] + (first ? 0 : gap))
      }
      slid = own[cross] - start
    }
    const out = outOf(edges, own)

    // To the other side
    if (avoidCollisions && collisionStrategy === 'flip' && !moved && tries < 50) {
      let edge: Side = up ? (at[1] === (rtl ? 'end' : 'start') ? 'right' : 'left') : at[1] === 'start' ? 'bottom' : 'top'
      if (from[crossSize] > own[crossSize]) edge = opposite[edge]
      const now = [out[at[0]], out[edge], out[opposite[edge]]]
      if (!done) tried.push({ at, out: now })
      if (now.some((much) => much > 0)) {
        const next = places[++index]
        if (next) {
          at = next
          continue
        }
        const byLeast = (much: (one: { out: number[] }) => number) => (a: { out: number[] }, b: { out: number[] }) => much(a) - much(b)
        const best = (tried.filter((one) => (one.out[0] as number) <= 0).sort(byLeast((one) => one.out[1] as number))[0] ?? [...tried].sort(byLeast((one) => one.out.reduce((sum, much) => sum + Math.max(much, 0), 0)))[0])?.at
        done = true
        if (best && best !== at) {
          at = best
          continue
        }
      }
    }

    // The space that the content may use
    const tall = own.height - out.top - out.bottom
    const wide = own.width - out.left - out.right
    const free = { width: wide, height: tall }
    if (!avoidCollisions || collisionStrategy === 'flip') free[mainSize] = Math.min(own[mainSize] - out[at[0]], free[mainSize])
    if (!avoidCollisions) {
      const [low, high] = up ? (['left', 'right'] as const) : (['top', 'bottom'] as const)
      free[crossSize] = at[1] === 'center' ? own[crossSize] - 2 * Math.max(out[low], out[high]) : Math.min(own[crossSize] - out[at[1] === (up && rtl ? 'start' : 'end') ? low : high], free[crossSize])
    }
    box.style.setProperty('--radix-popper-available-width', free.width + 'px')
    box.style.setProperty('--radix-popper-available-height', free.height + 'px')
    box.style.setProperty('--radix-popper-anchor-width', from.width + 'px')
    box.style.setProperty('--radix-popper-anchor-height', from.height + 'px')
    const next = sizeOf(box)
    if ((next.width !== size.width || next.height !== size.height) && tries < 50) {
      size = next
      continue
    }

    // The arrow, in the middle of the anchor
    let point: Placed['arrow']
    if (arrow) {
      const length = arrowSize[crossSize]
      const room = (arrow.offsetParent && arrow.offsetParent !== page.body ? arrow.offsetParent[up ? 'clientWidth' : 'clientHeight'] : 0) || box[up ? 'clientWidth' : 'clientHeight'] || own[crossSize]
      const pad = Math.min(arrowPadding, room / 2 - length / 2 - 1)
      const middle = room / 2 - length / 2 + (from[cross] + from[crossSize] / 2 - own[cross] - own[crossSize] / 2)
      const spot = between(pad, middle, room - length - pad)
      const by = !moved && at[1] !== 'center' && middle !== spot && from[crossSize] / 2 - pad - length / 2 < 0 ? (middle < pad ? middle - pad : middle - (room - length - pad)) : 0
      if (by) {
        moved = { place: at, to: own[cross] + by }
        continue
      }
      point = { [cross]: spot, off: middle !== spot }
    }

    const shown = point && !point.off
    const height = shown ? arrowSize.height : 0
    const part = { start: rtl && up ? '100%' : '0%', center: '50%', end: rtl && up ? '0%' : '100%' }[at[1]]
    const along = shown ? (point?.[cross] ?? 0) + arrowSize[crossSize] / 2 + 'px' : !arrow && slid ? `calc(${part} - ${slid}px)` : part
    const away = (first ? own[mainSize] + height : -height) + 'px'
    let hidden = false
    if (hideWhenDetached) {
      const gone = outOf(clip(anchor instanceof Element ? anchor : null), from)
      hidden = gone.top >= from.height || gone.bottom >= from.height || gone.left >= from.width || gone.right >= from.width
    }
    return { x: own.x, y: own.y, side: at[0], align: at[1], origin: up ? `${along} ${away}` : `${away} ${along}`, hidden, arrow: point }
  }
}

// ---------- When it changes ----------
const same = (a: DOMRect, b: DOMRect) => a.x === b.x && a.y === b.y && a.width === b.width && a.height === b.height
/** Tells when the element moves for any reason, without asking at each frame. */
function onMove(node: Element, tell: () => void): () => void {
  let watch: IntersectionObserver | undefined
  let timer = 0
  const view = viewOf(node)
  const start = (quiet = false, threshold = 1) => {
    clearTimeout(timer)
    watch?.disconnect()
    const rect = node.getBoundingClientRect()
    if (!quiet) tell()
    if (!rect.width || !rect.height) return
    const root = pageOf(node)
    const { clientWidth, clientHeight } = root.documentElement
    const edges = [rect.top, clientWidth - rect.right, clientHeight - rect.bottom, rect.left].map((space) => -Math.floor(space) + 'px').join(' ')
    let first = true
    watch = new IntersectionObserver(
      ([entry]) => {
        const seen = entry?.intersectionRatio ?? 0
        if (!same(rect, node.getBoundingClientRect())) return start()
        if (seen !== threshold) {
          if (!first) return start()
          if (seen) return start(false, seen)
          timer = window.setTimeout(start, 1000, false, 1e-7)
        }
        first = false
      },
      { rootMargin: edges, threshold: between(0, threshold, 1) || 1, root },
    )
    watch.observe(node)
  }
  const again = () => start(true)
  view.addEventListener('resize', again)
  start(true)
  return () => {
    view.removeEventListener('resize', again)
    clearTimeout(timer)
    watch?.disconnect()
  }
}
export function follow(anchor: Measurable, box: HTMLElement, arrow: HTMLElement | null, always: boolean, tell: () => void): () => void {
  const node = anchor instanceof Element ? anchor : null
  const targets = new Set([...(node ? scrollers(node) : []), ...scrollers(box)])
  let pending = 0
  const scheduled = () => {
    if (pending) return
    pending = requestAnimationFrame(() => {
      pending = 0
      tell()
    })
  }
  for (const target of targets) for (const name of ['scroll', 'resize']) target.addEventListener(name, scheduled, { passive: true })
  let last = ''
  let again = 0
  const sizes = new ResizeObserver(() => {
    const now = [node, box, arrow].map((one) => one && [one.getBoundingClientRect().width, one.getBoundingClientRect().height]).join()
    if (now === last) return
    last = now
    // The new place may change the size of the box, and the browser calls that a loop: it is watched again after this frame.
    sizes.unobserve(box)
    cancelAnimationFrame(again)
    again = requestAnimationFrame(() => sizes.observe(box))
    tell()
  })
  if (node) sizes.observe(node)
  if (arrow) sizes.observe(arrow, { box: 'border-box' })
  sizes.observe(box)
  const still = node && onMove(node, tell)
  let frame = 0
  if (always) {
    let before = anchor.getBoundingClientRect()
    const look = () => {
      const now = anchor.getBoundingClientRect()
      if (!same(before, now)) tell()
      before = now
      frame = requestAnimationFrame(look)
    }
    look()
  }
  return () => {
    for (const target of targets) for (const name of ['scroll', 'resize']) target.removeEventListener(name, scheduled)
    cancelAnimationFrame(pending)
    cancelAnimationFrame(again)
    sizes.disconnect()
    still?.()
    cancelAnimationFrame(frame)
  }
}

// ---------- The parts ----------
interface Popper {
  anchor: Measurable | null
  setAnchor: (node: Measurable | null) => void
  placed: Place | undefined
  setPlaced: (place: Place | undefined) => void
}
export type AnchorProps = Of<'div'> & { virtualRef?: RefObject<Measurable | null> | undefined }
const names = ['side', 'sideOffset', 'align', 'alignOffset', 'arrowPadding', 'avoidCollisions', 'collisionBoundary', 'collisionPadding', 'collisionStrategy', 'sticky', 'hideWhenDetached', 'updatePositionStrategy'] as const
/** Takes the options of the place out of the props. */
export function splitPlace(props: Props): [PlaceProps, Props] {
  const options: Props = {}
  const others: Props = { ...props }
  for (const name of names) {
    if (others[name] !== undefined) options[name] = others[name]
    delete others[name]
  }
  return [options, others]
}
/** The names of the variables that the CSS of each component uses. */
export const sizesFor = (name: string): CSSProperties =>
  ({
    [`--radix-${name}-content-transform-origin`]: 'var(--radix-popper-transform-origin)',
    [`--radix-${name}-content-available-width`]: 'var(--radix-popper-available-width)',
    [`--radix-${name}-content-available-height`]: 'var(--radix-popper-available-height)',
    [`--radix-${name}-trigger-width`]: 'var(--radix-popper-anchor-width)',
    [`--radix-${name}-trigger-height`]: 'var(--radix-popper-anchor-height)',
  }) as CSSProperties
const still: Placed = { x: 0, y: 0, side: 'bottom', align: 'center', origin: '', hidden: false, arrow: undefined }

export type ArrowProps = Of<'svg'>
export interface PopperKit {
  Root: FunctionComponent<{ children?: ReactNode }>
  Anchor: Part<AnchorProps>
  Content: Part<Props>
  Arrow: Part<ArrowProps>
}
/** The parts of one kind of box. Each kind only sees its own: the trigger of a tooltip may also be the one of a menu. */
export function popperKit(name: string): PopperKit {
  const [providePopper, usePopper] = parts<Popper>(name)
  const [provideBox, useBox] = parts<{ side: Side; arrow: Placed['arrow']; setArrow: (node: HTMLElement | null) => void }>(name + 'Content')
  /** Around the anchor and the box. */
  const Root = ({ children }: { children?: ReactNode }): ReactElement => {
    const [anchor, setAnchor] = useState<Measurable | null>(null)
    const [placed, setPlaced] = useState<Place>()
    return providePopper({ anchor, setAnchor, placed, setPlaced }, children)
  }
  const Anchor: Part<AnchorProps> = part(name + 'Anchor', ({ virtualRef, ...props }) => {
    const { setAnchor, placed } = usePopper(name + 'Anchor')
    const own = useRef<HTMLDivElement>(null)
    // Not the null of when React takes it away: the box that is leaving stays where it was.
    const keep = useCallback((node: HTMLDivElement | null) => void (node && setAnchor(node)), [setAnchor])
    const ref = useRefs(props.ref, own, keep)
    useEffect(() => setAnchor(virtualRef?.current ?? own.current))
    return virtualRef ? null : el('div', { 'data-radix-popper-side': placed?.[0], 'data-radix-popper-align': placed?.[1], ...props, ref })
  })
  const Content: Part<Props> = part(name + 'Content', ({ onPlaced, ...all }) => {
    const [options, props] = splitPlace(all)
    const { anchor, setPlaced } = usePopper(name + 'Content')
    const [wrapper, setWrapper] = useState<HTMLDivElement | null>(null)
    const [content, setContent] = useState<HTMLElement | null>(null)
    const [arrow, setArrow] = useState<HTMLElement | null>(null)
    const [state, setState] = useState<Placed | null>(null)
    const [zIndex, setZIndex] = useState<string>()
    const last = useRef('')
    const update = useLast(() => {
      if (!anchor || !wrapper) return
      const next = place(anchor, wrapper, arrow, options)
      const text = JSON.stringify(next)
      if (text !== last.current) setState(next)
      last.current = text
    })
    const always = options.updatePositionStrategy === 'always'
    useLayoutEffect(() => (anchor && wrapper ? follow(anchor, wrapper, arrow, always, () => flush(update)) : undefined), [anchor, wrapper, arrow, always, update])
    const { collisionBoundary, ...plain } = options
    const limits = Array.isArray(collisionBoundary) ? collisionBoundary : [collisionBoundary]
    const [bounds, setBounds] = useState(limits)
    if (limits.length !== bounds.length || limits.some((node, i) => node !== bounds[i])) setBounds(limits)
    // `update` is of this drawing only after the effects of insertion, which run before this one.
    useLayoutEffect(update, [anchor, wrapper, arrow, bounds, props.dir, JSON.stringify(plain), update])
    const { side, align, origin, hidden, arrow: point, x, y } = state ?? { ...still, side: options.side ?? 'bottom', align: options.align ?? 'center' }
    useLayoutEffect(() => {
      setPlaced([side, align])
      return () => setPlaced(undefined)
    }, [side, align, setPlaced])
    const ready = state !== null
    const tell = useLast(onPlaced)
    useLayoutEffect(() => {
      if (ready) tell()
    }, [ready, tell])
    useLayoutEffect(() => {
      if (content) setZIndex(styleOf(content).zIndex)
    }, [content])
    const dots = wrapper ? viewOf(wrapper).devicePixelRatio || 1 : 1
    const round = (value: number) => Math.round(value * dots) / dots
    return createElement(
      'div',
      {
        ref: setWrapper,
        'data-radix-popper-content-wrapper': '',
        style: {
          position: 'fixed',
          left: 0,
          top: 0,
          // Out of the page while it is measured.
          transform: ready ? `translate(${round(x)}px, ${round(y)}px)` : 'translate(0, -200%)',
          ...(dots >= 1.5 && { willChange: 'transform' }),
          minWidth: 'max-content',
          zIndex,
          '--radix-popper-transform-origin': origin,
          ...(hidden && { visibility: 'hidden', pointerEvents: 'none' }),
        } as CSSProperties,
        dir: props.dir as Direction | undefined,
      },
      provideBox(
        { side, arrow: point, setArrow },
        el('div', {
          'data-side': side,
          'data-align': align,
          ...props,
          ref: useRefs(props.ref, setContent),
          // Its entrance would start from the wrong side.
          style: { ...props.style, animation: ready ? props.style?.animation : 'none' },
        }),
      ),
    )
  })

  const Arrow: Part<ArrowProps> = part(name + 'Arrow', ({ children, width = 10, height = 5, ...props }) => {
    const { side, arrow, setArrow } = useBox(name + 'Arrow')
    return createElement(
      'span',
      {
        ref: setArrow,
        style: {
          position: 'absolute',
          left: arrow?.x,
          top: arrow?.y,
          [opposite[side]]: 0,
          transformOrigin: { top: '', right: '0 0', bottom: 'center 0', left: '100% 0' }[side],
          transform: { top: 'translateY(100%)', right: 'translateY(50%) rotate(90deg) translateX(-50%)', bottom: 'rotate(180deg)', left: 'translateY(50%) rotate(-90deg) translateX(50%)' }[side],
          visibility: arrow?.off === false ? undefined : 'hidden',
        },
      },
      el('svg', { ...props, width, height, viewBox: '0 0 30 10', preserveAspectRatio: 'none', style: { ...props.style, display: 'block' }, children: props.asChild ? children : createElement('polygon', { points: '0,0 30,0 15,10' }) }),
    )
  })
  return { Root, Anchor, Content, Arrow }
}
