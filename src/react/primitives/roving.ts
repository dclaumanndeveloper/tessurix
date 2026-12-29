// One stop of the Tab key for the whole group. Inside it, the arrows, Home and End move the focus.
import { type FocusEvent, type KeyboardEvent, type MouseEvent, type ReactElement, type ReactNode, type Ref, useCallback, useEffect, useId, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { type Direction, flush, focused, inOrder, merge, on, type Orientation, parts, type Props, useDirection, useRefs } from './base.js'

export type Intent = 'first' | 'last' | 'prev' | 'next'
interface Item {
  id: string
  focusable: boolean
  active: boolean
}
interface Group {
  orientation: Orientation | undefined
  dir: Direction
  current: string | null
  items: Map<HTMLElement, Item>
  select: (id: string) => void
  /** Shift + Tab leaves the group, and not only the item. */
  leave: () => void
  count: (change: number) => void
  move: (from: HTMLElement, intent: Intent) => void
  /** Why the element got the focus, when it was a key of the group. */
  reason: (target: HTMLElement) => Intent | undefined
}
const [provide, useGroup] = /* @__PURE__ */ parts<Group>('RovingFocusGroup')

const keys: Record<string, Intent> = { ArrowLeft: 'prev', ArrowUp: 'prev', ArrowRight: 'next', ArrowDown: 'next', PageUp: 'first', Home: 'first', PageDown: 'last', End: 'last' }
function intentOf(key: string, { orientation, dir }: Group): Intent | undefined {
  if (orientation === 'vertical' ? /Left|Right/.test(key) : orientation === 'horizontal' && /Up$|Down$/.test(key) && key.startsWith('Arrow')) return
  if (dir === 'rtl' && /Left|Right/.test(key)) return key === 'ArrowLeft' ? 'next' : 'prev'
  return keys[key]
}
/** Focuses the first one that accepts it. */
function focusOne(nodes: HTMLElement[], preventScroll = false, before?: (node: HTMLElement) => void): boolean {
  for (const node of nodes) {
    const last = focused(node)
    if (node === last) return false
    before?.(node)
    node.focus({ preventScroll })
    if (focused(node) !== last) return true
  }
  return false
}
export interface RovingOptions {
  orientation?: Orientation | undefined
  dir?: Direction | undefined
  loop?: boolean | undefined
  /** The item where Tab stops, when the component around also decides it. */
  current?: readonly [string | null, (id: string | null) => void] | undefined
  /** Whether the focus that arrives at the group goes to an item. */
  enters?: (() => boolean) | undefined
  preventScroll?: boolean | undefined
}
/** The props of the element of the group, and the function that draws around it. */
export function useRoving({ orientation, dir, loop = false, current: given, enters, preventScroll }: RovingOptions, own: Props): [Props, (...children: ReactNode[]) => ReactElement] {
  const root = useRef<HTMLElement>(null)
  const direction = useDirection(dir)
  const mine = useState<string | null>(null)
  const [current, select] = given ?? mine
  const [leaving, setLeaving] = useState(false)
  const [amount, setAmount] = useState(0)
  const [items] = useState(() => new Map<HTMLElement, Item>())
  const clicked = useRef(false)
  const left = useRef(false)
  const reason = useRef<{ node: HTMLElement; intent: Intent } | null>(null)
  const timers = useRef(new Set<ReturnType<typeof setTimeout>>())
  const moves = useRef(0)
  const again = useRef(loop)
  useLayoutEffect(() => {
    again.current = loop
  })
  const stop = useCallback(() => {
    for (const timer of timers.current) clearTimeout(timer)
    timers.current.clear()
  }, [])
  useEffect(() => stop, [stop])
  useEffect(() => {
    const view = root.current?.ownerDocument.defaultView
    const back = () => {
      if (root.current && focused(root.current) !== root.current) left.current = false
    }
    view?.addEventListener('focus', back)
    return () => view?.removeEventListener('focus', back)
  }, [])

  const rest = useMemo(() => {
    const alive = () => inOrder(items.keys()).filter((node) => items.get(node)?.focusable)
    const around = (nodes: HTMLElement[], intent: Intent, from: Element | null) => {
      const line = intent === 'prev' ? [...nodes].reverse() : nodes
      const at = line.indexOf(from as HTMLElement)
      return at < 0 ? undefined : [...line.slice(at + 1), ...(again.current ? line.slice(0, at + 1) : [])]
    }
    return {
      items,
      select,
      leave: () => {
        stop()
        flush(() => setLeaving(true))
      },
      count: (change: number) => setAmount((now) => now + change),
      // The key can also change the items, so the focus waits for the drawing.
      move: (from: HTMLElement, intent: Intent) => {
        const started = moves.current
        const nodes = alive()
        const order = around(nodes, intent, from) ?? (intent === 'prev' ? nodes.reverse() : nodes)
        const timer = setTimeout(() => {
          timers.current.delete(timer)
          const now = alive()
          // A key that repeats starts from where the last one arrived.
          const line =
            intent === 'first' ? now : intent === 'last' ? now.reverse() : ((moves.current !== started && around(now, intent, focused(from.isConnected || !root.current ? from : root.current))) || around(now, intent, from) || order.filter((node) => now.includes(node)))
          const moved = focusOne(line, false, (node) => {
            reason.current = { node, intent }
          })
          reason.current = null
          if (moved) moves.current++
        })
        timers.current.add(timer)
      },
      reason: (target: HTMLElement) => {
        const found = reason.current?.node === target ? reason.current.intent : undefined
        if (found) reason.current = null
        return found
      },
    }
  }, [items, stop, select])
  const group = useMemo<Group>(() => ({ orientation, dir: direction, current, ...rest }), [orientation, direction, current, rest])
  const props = merge(
    {
      tabIndex: leaving || !amount ? -1 : 0,
      'data-orientation': orientation,
      style: { outline: 'none' },
      onMouseDownCapture: () => {
        clicked.current = true
      },
      onMouseDown: (event: MouseEvent) => {
        if (event.defaultPrevented) clicked.current = false
        else if (!event.button) stop()
      },
      onFocus: (event: FocusEvent<HTMLElement>) => {
        if (event.defaultPrevented) return
        const { target, currentTarget } = event
        const returned = left.current && !event.relatedTarget
        if (target === currentTarget && !clicked.current && !leaving && !returned && enters?.() !== false) {
          const nodes = inOrder(items.keys()).filter((node) => items.get(node)?.focusable)
          const first = [nodes.find((node) => items.get(node)?.active), nodes.find((node) => items.get(node)?.id === current)].filter((node) => node !== undefined)
          focusOne([...first, ...nodes], preventScroll)
        }
        clicked.current = left.current = false
      },
      onBlur: (event: FocusEvent<HTMLElement>) => {
        if (event.defaultPrevented) return
        left.current = event.target === event.currentTarget && focused(event.currentTarget) === event.currentTarget
        setLeaving(false)
      },
    },
    own,
  )
  props.ref = useRefs(own.ref as Ref<HTMLElement>, root)
  return [props, (...children) => provide(group, ...children)]
}
export interface RovingItemOptions {
  focusable: boolean
  active: boolean
  id?: string | undefined
  onArrive?: ((intent: Intent) => void) | undefined
}
/** The props of one item of the group. */
export function useRovingItem({ focusable, active, id: given, onArrive }: RovingItemOptions, own: Props): Props {
  const group = useGroup('RovingFocusGroupItem')
  const auto = useId()
  const id = given ?? auto
  const node = useRef<HTMLElement>(null)
  const { items, count } = group
  useLayoutEffect(() => {
    const element = node.current
    if (!element) return
    items.set(element, { id, focusable, active })
    return () => void items.delete(element)
  })
  useLayoutEffect(() => {
    if (!focusable) return
    count(1)
    return () => count(-1)
  }, [focusable, count])
  const props = merge(
    {
      'data-radix-collection-item': '',
      tabIndex: group.current === id ? 0 : -1,
      'data-orientation': group.orientation,
      onMouseDown: on<MouseEvent>(undefined, (event) => (focusable ? group.select(id) : event.preventDefault())),
      onFocus: on<FocusEvent<HTMLElement>>(undefined, (event) => {
        group.select(id)
        const intent = event.target === event.currentTarget && group.reason(event.currentTarget)
        if (intent) onArrive?.(intent)
      }),
      onKeyDown: on<KeyboardEvent<HTMLElement>>(undefined, (event) => {
        if (event.key === 'Tab' && event.shiftKey) return group.leave()
        const intent = event.target === event.currentTarget && intentOf(event.key, group)
        if (!intent || event.metaKey || event.ctrlKey || event.altKey || event.shiftKey) return
        event.preventDefault()
        group.move(event.currentTarget, intent)
      }),
    },
    own,
  )
  props.ref = useRefs(own.ref as Ref<HTMLElement>, node)
  return props
}
