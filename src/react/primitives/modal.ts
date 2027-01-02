// While a modal is open: the rest of the page is hidden from the screen reader and does not scroll.
import { type RefObject, useEffect, useRef } from 'react'
import { pageOf, type Sent, viewOf } from './layer.js'

// ---------- Screen reader ----------
const covered = new Map<Element, { times: number; before: boolean }>()
const MARK = 'data-aria-hidden'
const HIDDEN = 'aria-hidden'
function cover(node: Element) {
  const entry = covered.get(node)
  if (entry) return void entry.times++
  const now = node.getAttribute(HIDDEN)
  const before = now !== null && now !== 'false'
  covered.set(node, { times: 1, before })
  node.setAttribute(MARK, 'true')
  if (!before) node.setAttribute(HIDDEN, 'true')
}
function uncover(node: Element) {
  const entry = covered.get(node)
  if (!entry || --entry.times) return
  covered.delete(node)
  node.removeAttribute(MARK)
  if (!entry.before) node.removeAttribute(HIDDEN)
}
const alone = /^(link|meta|noscript|script|style|template)$/
interface Known {
  hidden: Element[]
  /** Not hidden, because one of them is inside. It may leave. */
  around: Element[]
}
/** Hides all that is not one of these, nor has one of them inside. With `only`, just what is in it: what came later to the page stays. */
function hideOthers(keep: Element[], only?: Known): [() => void, Known] {
  const { body } = pageOf(keep[0])
  const stay = [...body.querySelectorAll('[aria-live],[data-radix-aria-hidden-exclude]')]
  for (let node of keep) {
    // In a shadow root, its host.
    while (!body.contains(node) && node.getRootNode() instanceof ShadowRoot) node = (node.getRootNode() as ShadowRoot).host
    if (body.contains(node)) stay.push(node)
  }
  const mine: Element[] = []
  const around: Element[] = []
  const walk = (parent: Element) => {
    for (const node of parent.children) {
      if (alone.test(node.localName) || stay.includes(node)) continue
      if (stay.some((other) => node.contains(other))) {
        around.push(node)
        walk(node)
      } else if (!only || only.around.includes(node) || only.hidden.some((other) => other.contains(node))) mine.push(node)
    }
  }
  walk(body)
  mine.forEach(cover)
  return [() => mine.forEach(uncover), { hidden: mine, around }]
}
const repeats = new Set<() => void>()
/** After an element that is never hidden comes to the page or leaves it. */
export const hideAgain = (): void => {
  for (const repeat of [...repeats]) repeat()
}
/** Also keeps what goes from inside of it to another place of the page, now and later. */
export function useHideOthers(node: RefObject<Element | null>, sent: Sent, active: boolean): void {
  useEffect(() => {
    const box = node.current
    if (!active || !box) return
    let [undo, first] = hideOthers([box, ...sent.nodes])
    const again = (...added: Element[]) => {
      // First the new ones, and then the old ones out, so that nothing blinks.
      const [next] = hideOthers([box, ...sent.nodes, ...added], first)
      undo()
      undo = next
    }
    const repeat = () => again()
    const watch = (added: Element) => {
      again(added)
      return () => sent.watch.has(watch) && again()
    }
    sent.watch.add(watch)
    repeats.add(repeat)
    return () => {
      repeats.delete(repeat)
      sent.watch.delete(watch)
      undo()
    }
  }, [active, node, sent])
}

// ---------- Scroll ----------
type Axis = 'x' | 'y'
interface Lock {
  /** The events that came from inside of it in the tree of React. */
  mine: WeakSet<Event>
}
const locks: Lock[] = []
const LOCKED = 'data-scroll-locked'
let sheet: CSSStyleSheet | undefined
export interface LockOptions {
  active?: boolean | undefined
  /** Where the space of the scrollbar goes. With false, the scrollbar stays. */
  gap?: 'margin' | 'padding' | false | undefined
  /** Leaves the position of the body as it is. */
  still?: boolean | undefined
  /** Two fingers change the size of the page. */
  pinch?: boolean | undefined
  /** What is outside also scrolls. */
  loose?: boolean | undefined
}
/** The space of the scrollbar stays, so that the page does not move. */
function freeze(page: Document, by: 'margin' | 'padding', still: boolean): () => void {
  const { body } = page
  const times = () => Number(body.getAttribute(LOCKED)) || 0
  if (!times()) {
    const view = viewOf(body)
    const style = view.getComputedStyle(body)
    const [left, top, right] = [style[`${by}Left`], style[`${by}Top`], style[`${by}Right`]].map((size) => Number.parseInt(size, 10) || 0) as [number, number, number]
    const gap = Math.max(0, view.innerWidth - page.documentElement.clientWidth + right - left)
    // A sheet of the script needs no nonce in the Content-Security-Policy.
    sheet = new view.CSSStyleSheet()
    sheet.replaceSync(`body[${LOCKED}]{overflow:hidden!important;overscroll-behavior:contain;${still ? '' : 'position:relative!important;'}${by === 'margin' ? `padding-left:${left}px;padding-top:${top}px;padding-right:${right}px;margin-left:0;margin-top:0;margin-right:${gap}px` : `padding-right:${gap}px`}!important;--removed-body-scroll-bar-size:${gap}px}
.right-scroll-bar-position{right:${gap}px!important}.width-before-scroll-bar{margin-right:${gap}px!important}.right-scroll-bar-position .right-scroll-bar-position{right:0!important}.width-before-scroll-bar .width-before-scroll-bar{margin-right:0!important}`)
    page.adoptedStyleSheets = [...page.adoptedStyleSheets, sheet]
  }
  body.setAttribute(LOCKED, String(times() + 1))
  return () => {
    if (times() > 1) return body.setAttribute(LOCKED, String(times() - 1))
    body.removeAttribute(LOCKED)
    page.adoptedStyleSheets = page.adoptedStyleSheets.filter((other) => other !== sheet)
  }
}
const up = (node: Node): Node | null => (node.parentNode instanceof ShadowRoot ? node.parentNode.host : node.parentNode)
const room = (node: Element, axis: Axis) => (axis === 'y' ? [node.scrollTop, node.scrollHeight - node.clientHeight] : [node.scrollLeft, node.scrollWidth - node.clientWidth]) as [number, number]
function scrolls(node: Node, axis: Axis): node is Element {
  if (!(node instanceof Element)) return false
  const style = viewOf(node).getComputedStyle(node)
  const mine = axis === 'y' ? style.overflowY : style.overflowX
  return mine !== 'hidden' && !(mine === 'visible' && style.overflowX === style.overflowY && node.tagName !== 'TEXTAREA')
}
/** Whether something between the target and the box still has where to go. */
function canMove(target: Element, box: Element, axis: Axis, delta: number): boolean {
  const { body } = pageOf(target)
  let found = false
  for (let node: Node | null = target; node && node !== body; node = up(node)) if (scrolls(node, axis) && room(node, axis)[1] > 0) found = true
  if (!found) return false
  const turn = axis === 'x' && viewOf(box).getComputedStyle(box).direction === 'rtl' ? -1 : 1
  const inside = box.contains(target)
  let ahead = 0
  let behind = 0
  for (let node: Node | null = target; node && node !== body && (!inside || box.contains(node)); node = up(node)) {
    if (!scrolls(node, axis)) continue
    const [at, end] = room(node, axis)
    ahead += end - turn * at
    behind += at
  }
  return Math.abs(delta * turn > 0 ? ahead : behind) >= 1
}
const at = (event: TouchEvent) => [event.changedTouches[0]?.clientX ?? 0, event.changedTouches[0]?.clientY ?? 0] as const
/** The page does not scroll, only what is inside these elements. Answers with the props of the first one. */
export function useScrollLock(boxes: () => (Element | null | undefined)[], options: LockOptions = {}): { onWheelCapture(event: { nativeEvent: Event }): void; onTouchMoveCapture(event: { nativeEvent: Event }): void } {
  const { active = true, gap = 'margin', still = false } = options
  const last = useRef({ boxes, options })
  useEffect(() => {
    last.current = { boxes, options }
  })
  const lock = useRef<Lock>({ mine: new WeakSet() }).current
  useEffect(() => (active && gap ? freeze(document, gap, still) : undefined), [active, gap, still])
  useEffect(() => {
    if (!active) return
    locks.push(lock)
    const end = new AbortController()
    const events = { passive: false, signal: end.signal }
    let from: readonly [number, number] = [0, 0]
    let held: Axis | undefined
    const stops = (event: WheelEvent | TouchEvent) => {
      const { pinch = true, loose } = last.current.options
      const all = last.current.boxes()
      const target = event.target as Element
      const box = lock.mine.has(event) ? all[0] : all.find((node) => node?.contains(target))
      if (!box) return !loose
      const touch = 'touches' in event
      if (touch ? event.touches.length === 2 : event.ctrlKey) return !pinch
      const to = touch ? at(event) : from
      const [x, y] = touch ? [from[0] - to[0], from[1] - to[1]] : [event.deltaX, event.deltaY]
      const axis: Axis = Math.abs(x) > Math.abs(y) ? 'x' : 'y'
      if (touch && axis === 'x' && (target as HTMLInputElement).type === 'range') return false
      const chosen = getSelection()?.anchorNode
      if (chosen && (chosen === target || chosen.contains(target))) return false
      if (touch && (x || y)) held ??= axis
      const along = held ?? axis
      return !canMove(target, box, along, along === 'x' ? x : y)
    }
    const move = (event: WheelEvent | TouchEvent) => {
      if (locks.at(-1) === lock && event.cancelable && stops(event)) event.preventDefault()
    }
    document.addEventListener('wheel', move, events)
    document.addEventListener('touchmove', move, events)
    document.addEventListener(
      'touchstart',
      (event) => {
        from = at(event)
        held = undefined
      },
      events,
    )
    return () => {
      end.abort()
      const index = locks.indexOf(lock)
      if (index >= 0) locks.splice(index, 1)
    }
  }, [lock, active])
  const mark = (event: { nativeEvent: Event }) => void lock.mine.add(event.nativeEvent)
  return { onWheelCapture: mark, onTouchMoveCapture: mark }
}
