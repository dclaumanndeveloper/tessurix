import { createElement, type FunctionComponent, type PointerEvent, type ReactNode, type RefObject, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { createSlottable, el, focused, type Of, on, part, type Part, parts, Presence, type Props, useControlled, useId, useLast, useRefs } from './base.js'
import { contains, type Polygon, wayTo } from './grace.js'
import { type DismissProps, pageOf, Portal, type PortalProps, useLayer, viewOf } from './layer.js'
import { type ArrowProps, type PlaceProps, popperKit, sizesFor } from './place.js'
import { useBranch } from './trap.js'
import { VisuallyHidden } from './visually-hidden.js'

interface Group {
  delay: number
  still: boolean
  /** Just after one closes, the next one opens at once. */
  quick: RefObject<boolean>
  /** The mouse is on its way from a trigger to its tip. */
  moving: RefObject<boolean>
  opened: () => void
  closed: () => void
}
interface State {
  open: boolean
  state: string
  id: string
  setId: (id: string | undefined) => void
  still: boolean
  trigger: HTMLElement | null
  setTrigger: (node: HTMLElement | null) => void
  show: () => void
  hide: () => void
  enter: () => void
  leave: () => void
}
const [provideGroup, useGroup] = /* @__PURE__ */ parts<Group>('TooltipProvider')
const [provide, useTooltip] = /* @__PURE__ */ parts<State>('Tooltip')
const [provideMount, useMount] = /* @__PURE__ */ parts<true | null>('Tooltip')
const popper = /* @__PURE__ */ popperKit('Tooltip')
/** Only one is open in the page. */
const shown = new Set<(id: string) => void>()

/** The focus that comes from a press does not open a tip. */
let pressed = false
let users = 0
const press = () => void (pressed = true)
const key = () => void (pressed = false)
const useInput = () =>
  useEffect(() => {
    if (!users++) {
      document.addEventListener('pointerdown', press, true)
      document.addEventListener('keydown', key, true)
    }
    return () => {
      if (--users) return
      document.removeEventListener('pointerdown', press, true)
      document.removeEventListener('keydown', key, true)
      pressed = false
    }
  }, [])

export interface TooltipProviderProps {
  children: ReactNode
  /** From the mouse over the trigger to the tip. */
  delayDuration?: number | undefined
  /** How long after a tip closes the next one opens without the delay. */
  skipDelayDuration?: number | undefined
  /** The mouse cannot go into the tip. */
  disableHoverableContent?: boolean | undefined
}
export const TooltipProvider: FunctionComponent<TooltipProviderProps> = /* @__PURE__ */ part('TooltipProvider', ({ children, delayDuration = 700, skipDelayDuration = 300, disableHoverableContent = false }) => {
  const quick = useRef(false)
  const moving = useRef(false)
  const timer = useRef(0)
  useInput()
  useEffect(() => () => clearTimeout(timer.current), [])
  const opened = useLast(() => {
    if (skipDelayDuration <= 0) return
    clearTimeout(timer.current)
    quick.current = true
  })
  const closed = useLast(() => {
    if (skipDelayDuration <= 0) return
    clearTimeout(timer.current)
    timer.current = window.setTimeout(() => void (quick.current = false), skipDelayDuration)
  })
  return provideGroup({ delay: delayDuration, still: disableHoverableContent, quick, moving, opened, closed }, children)
})

export interface TooltipProps {
  children?: ReactNode
  open?: boolean | undefined
  defaultOpen?: boolean | undefined
  onOpenChange?: ((open: boolean) => void) | undefined
  delayDuration?: number | undefined
  disableHoverableContent?: boolean | undefined
}
export const Tooltip: FunctionComponent<TooltipProps> = /* @__PURE__ */ part('Tooltip', ({ children, open: given, defaultOpen = false, onOpenChange, delayDuration, disableHoverableContent }) => {
  const group = useGroup('Tooltip')
  const [open, setOpen] = useControlled(given, defaultOpen, onOpenChange)
  const own = useId()
  const [id = own, setId] = useState<string>()
  const [trigger, setTrigger] = useState<HTMLElement | null>(null)
  const timer = useRef(0)
  const waited = useRef(false)
  /** It opens because of the mouse or the focus, and not because the page asked for it. */
  const asked = useRef(false)
  const still = disableHoverableContent ?? group.still
  const latest = useRef(id)
  useLayoutEffect(() => {
    latest.current = id
  }, [id])
  useLayoutEffect(() => {
    if (!open || !asked.current) return
    asked.current = false
    group.opened()
    for (const tell of [...shown]) tell(latest.current)
    return () => group.closed()
  }, [open, group.opened, group.closed])
  useEffect(() => () => clearTimeout(timer.current), [])
  const show = (late: boolean) => {
    clearTimeout(timer.current)
    waited.current = late
    asked.current = true
    setOpen(true)
  }
  const leave = () => {
    clearTimeout(timer.current)
    if (asked.current) timer.current = window.setTimeout(() => void (asked.current = false))
  }
  const hide = useLast(() => {
    leave()
    setOpen(false)
  })
  const enter = () => {
    if (group.quick.current) return show(false)
    clearTimeout(timer.current)
    timer.current = window.setTimeout(show, delayDuration ?? group.delay, true)
  }
  const state = useMemo(() => (open ? (waited.current ? 'delayed-open' : 'instant-open') : 'closed'), [open])
  return createElement(
    popper.Root,
    null,
    provide({ open, state, id, setId, still, trigger, setTrigger, show: () => show(false), hide, enter, leave: still ? hide : leave }, provideMount(null, children)),
  )
})
const join = (...ids: (string | undefined)[]) => [...new Set(ids.flatMap((id) => id?.split(/\s+/) ?? []))].join(' ') || undefined
export type TooltipTriggerProps = Of<'button'>
export const TooltipTrigger: Part<TooltipTriggerProps> = /* @__PURE__ */ part('TooltipTrigger', ({ 'aria-describedby': describedBy, ...props }) => {
  const { open, state, id, trigger, setTrigger, show, hide, enter, leave } = useTooltip('TooltipTrigger')
  const { moving } = useGroup('TooltipTrigger')
  const node = useRef<HTMLButtonElement>(null)
  const over = useRef(false)
  const down = useRef(false)
  /** The window lost the focus with this one focused, and will give it back. */
  const away = useRef(false)
  useInput()
  const blur = useLast(() => {
    over.current = false
    hide()
  })
  useEffect(() => {
    const view = viewOf(node.current)
    const page = pageOf(node.current)
    let frame = 0
    const end = new AbortController()
    const { signal } = end
    page.addEventListener('pointerup', () => void (down.current = false), { signal })
    view.addEventListener(
      'blur',
      () => {
        cancelAnimationFrame(frame)
        away.current = Boolean(node.current && focused(node.current) === node.current)
        if (over.current) blur()
      },
      { signal },
    )
    view.addEventListener(
      'focus',
      () => {
        cancelAnimationFrame(frame)
        if (away.current) frame = requestAnimationFrame(() => void (away.current = false))
      },
      { signal },
    )
    return () => {
      end.abort()
      cancelAnimationFrame(frame)
    }
  }, [trigger, blur])
  return createElement(
    popper.Anchor,
    { asChild: true },
    el('button', {
      'aria-describedby': open ? join(describedBy, id) : describedBy,
      'data-state': state,
      ...props,
      ref: useRefs(props.ref, node, useLastNode(setTrigger)),
      onPointerMove: on(props.onPointerMove, (event: PointerEvent) => {
        if (event.pointerType === 'touch' || over.current || moving.current) return
        enter()
        over.current = true
      }),
      onPointerLeave: on(props.onPointerLeave, () => {
        leave()
        over.current = false
      }),
      onPointerDown: on(props.onPointerDown, () => {
        if (open) hide()
        down.current = true
      }),
      onFocus: on(props.onFocus, () => {
        if (away.current) away.current = false
        else if (!down.current && !pressed) show()
      }),
      onBlur: on(props.onBlur, blur),
      onClick: on(props.onClick, hide),
    }),
  )
})
/** Keeps the last one, also while the tip leaves. */
const useLastNode = (set: (node: HTMLElement | null) => void) => useState(() => (node: HTMLElement | null) => void (node && set(node)))[0]

export interface TooltipPortalProps {
  children?: ReactNode
  container?: PortalProps['container']
  forceMount?: true | undefined
}
export const TooltipPortal: FunctionComponent<TooltipPortalProps> = /* @__PURE__ */ part('TooltipPortal', ({ forceMount, container, children }) => {
  const { open } = useTooltip('TooltipPortal')
  return provideMount(forceMount ?? null, createElement(Presence, { present: forceMount || open, children: createElement(Portal, { asChild: true, container }, children) }))
})
export interface TooltipContentProps extends Of<'div'>, PlaceProps, Pick<DismissProps, 'onEscapeKeyDown' | 'onPointerDownOutside'> {
  forceMount?: true | undefined
  /** What the screen reader says in the place of the content. */
  'aria-label'?: string | undefined
}
/** The mouse may go from the trigger to the tip, and back. */
function useWay(tip: HTMLElement | null) {
  const { trigger, hide, still } = useTooltip('TooltipContent')
  const { moving } = useGroup('TooltipContent')
  const [way, setWay] = useState<Polygon | null>(null)
  useEffect(() => {
    if (still || !trigger || !tip) return
    const end = new AbortController()
    const leave = (from: HTMLElement, to: HTMLElement) =>
      from.addEventListener(
        'pointerleave',
        (event) => {
          setWay(wayTo(from, to, { x: event.clientX, y: event.clientY }))
          moving.current = true
        },
        { signal: end.signal },
      )
    leave(trigger, tip)
    leave(tip, trigger)
    return () => {
      end.abort()
      setWay(null)
      moving.current = false
    }
  }, [still, trigger, tip, moving])
  useEffect(() => {
    if (!way) return
    const page = pageOf(tip)
    const move = (event: globalThis.PointerEvent) => {
      const target = event.target as Node
      const arrived = trigger?.contains(target) || tip?.contains(target)
      if (!arrived && contains(way, { x: event.clientX, y: event.clientY })) return
      setWay(null)
      moving.current = false
      if (!arrived) hide()
    }
    page.addEventListener('pointermove', move)
    return () => page.removeEventListener('pointermove', move)
  }, [way, trigger, tip, moving, hide])
}
const Slottable = /* @__PURE__ */ createSlottable('TooltipContent')
const Tip = ({ children, 'aria-label': label, id: given, onEscapeKeyDown, onPointerDownOutside, ...props }: Props) => {
  const { open, state, id, setId, trigger, hide } = useTooltip('TooltipContent')
  const [node, setNode] = useState<HTMLElement | null>(null)
  const seen = useRef(false)
  useBranch(node)
  useWay(node)
  // A scroll that takes the trigger away closes it, but not the one that brings it, with the focus.
  useEffect(() => {
    seen.current = false
    if (!open || !trigger) return
    const watch = new IntersectionObserver(
      ([entry]) => {
        if (!entry?.isIntersecting) return
        seen.current = true
        watch.disconnect()
      },
      { threshold: 0.1 },
    )
    watch.observe(trigger)
    const scroll = (event: Event) => {
      if (seen.current && (event.target as Partial<Node>).contains?.(trigger)) hide()
    }
    const view = viewOf(trigger)
    view.addEventListener('scroll', scroll, true)
    return () => {
      watch.disconnect()
      view.removeEventListener('scroll', scroll, true)
    }
  }, [open, trigger, hide])
  useEffect(() => {
    const other = (opened: string) => opened !== id && hide()
    shown.add(other)
    return () => void shown.delete(other)
  }, [id, hide])
  useLayoutEffect(() => {
    setId(given)
    return () => setId(undefined)
  }, [given, setId])
  const [layer, around] = useLayer(
    node,
    { onEscapeKeyDown, onPointerDownOutside, onFocusOutside: (event) => event.preventDefault(), onDismiss: hide },
    { 'data-state': state, role: label ? undefined : 'tooltip', id: label ? undefined : id, ...props, style: { ...props.style, ...sizesFor('tooltip') } },
  )
  return around(createElement(popper.Content, { ...layer, ref: useRefs(layer.ref, setNode) }, createElement(Slottable, null, children), label ? createElement(VisuallyHidden, { id, role: 'tooltip' }, label) : null))
}
export const TooltipContent: Part<TooltipContentProps> = /* @__PURE__ */ part('TooltipContent', ({ forceMount, ...props }) => {
  const { open } = useTooltip('TooltipContent')
  const around = useMount('TooltipContent')
  return createElement(Presence, { present: forceMount || around || open, children: createElement(Tip, { side: 'top', ...props }) })
})
export type TooltipArrowProps = ArrowProps
export const TooltipArrow: Part<TooltipArrowProps> = /* @__PURE__ */ part('TooltipArrow', (props) => createElement(popper.Arrow, props))
export { Tooltip as Root, TooltipArrow as Arrow, TooltipContent as Content, TooltipPortal as Portal, TooltipProvider as Provider, TooltipTrigger as Trigger }
