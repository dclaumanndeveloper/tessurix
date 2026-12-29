import { createElement, type FunctionComponent, type PointerEvent, type ReactNode, type RefObject, type TouchEvent, useEffect, useRef, useState } from 'react'
import { type Change, el, type Of, on, part, type Part, parts, Presence, type Props, useControlled, useRefs } from './base.js'
import { type DismissProps, pageOf, Portal, type PortalProps, useLayer } from './layer.js'
import { type ArrowProps, type PlaceProps, popperKit, sizesFor } from './place.js'
import { useBranch } from './trap.js'

interface State {
  open: boolean
  setOpen: Change<boolean>
  enter: () => void
  leave: () => void
  /** With a text selected or being selected in it, the card stays. */
  selected: RefObject<boolean>
  pressed: RefObject<boolean>
}
const [provide, useCard] = /* @__PURE__ */ parts<State>('HoverCard')
const [provideMount, useMount] = /* @__PURE__ */ parts<true | null>('HoverCard')
const popper = /* @__PURE__ */ popperKit('HoverCard')
/** A finger has no hover. */
const mouse = (run: () => void) => (event: PointerEvent) => event.pointerType !== 'touch' && run()

export interface HoverCardProps {
  children?: ReactNode
  open?: boolean | undefined
  defaultOpen?: boolean | undefined
  onOpenChange?(open: boolean): void
  openDelay?: number | undefined
  closeDelay?: number | undefined
}
export const HoverCard: FunctionComponent<HoverCardProps> = /* @__PURE__ */ part('HoverCard', ({ children, open: given, defaultOpen = false, onOpenChange, openDelay = 700, closeDelay = 300 }) => {
  const [open, setOpen] = useControlled(given, defaultOpen, onOpenChange)
  const timer = useRef(0)
  const selected = useRef(false)
  const pressed = useRef(false)
  useEffect(() => () => clearTimeout(timer.current), [])
  const later = (next: boolean, delay: number) => {
    clearTimeout(timer.current)
    timer.current = window.setTimeout(setOpen, delay, next)
  }
  const leave = () => {
    clearTimeout(timer.current)
    if (!selected.current && !pressed.current) later(false, closeDelay)
  }
  return provide({ open, setOpen, enter: () => later(true, openDelay), leave, selected, pressed }, createElement(popper.Root, null, provideMount(null, children)))
})
export type HoverCardTriggerProps = Of<'a'>
export const HoverCardTrigger: Part<HoverCardTriggerProps> = /* @__PURE__ */ part('HoverCardTrigger', (props) => {
  const { open, enter, leave } = useCard('HoverCardTrigger')
  return createElement(
    popper.Anchor,
    { asChild: true },
    el('a', {
      'data-state': open ? 'open' : 'closed',
      ...props,
      onPointerEnter: on(props.onPointerEnter, mouse(enter)),
      onPointerLeave: on(props.onPointerLeave, mouse(leave)),
      onFocus: on(props.onFocus, enter),
      onBlur: on(props.onBlur, leave),
      // A touch would also bring the focus.
      onTouchStart: on(props.onTouchStart, (event: TouchEvent) => event.preventDefault()),
    }),
  )
})
export interface HoverCardPortalProps {
  children?: ReactNode
  container?: PortalProps['container']
  forceMount?: true | undefined
}
export const HoverCardPortal: FunctionComponent<HoverCardPortalProps> = /* @__PURE__ */ part('HoverCardPortal', ({ forceMount, container, children }) => {
  const { open } = useCard('HoverCardPortal')
  return provideMount(forceMount ?? null, createElement(Presence, { present: forceMount || open, children: createElement(Portal, { asChild: true, container }, children) }))
})
export interface HoverCardContentProps extends Of<'div'>, PlaceProps, DismissProps {
  forceMount?: true | undefined
}
const Panel = ({ onEscapeKeyDown, onPointerDownOutside, onFocusOutside, onInteractOutside, ...props }: Props) => {
  const { open, setOpen, enter, leave, selected, pressed } = useCard('HoverCardContent')
  const [node, setNode] = useState<HTMLElement | null>(null)
  const [selecting, setSelecting] = useState(false)
  useBranch(node)
  // The selection that starts in the card does not go out to the page.
  useEffect(() => {
    if (!selecting) return
    const { style } = pageOf(node).body
    const before = style.userSelect || style.webkitUserSelect
    style.userSelect = style.webkitUserSelect = 'none'
    return () => void (style.userSelect = style.webkitUserSelect = before)
  }, [selecting, node])
  useEffect(() => {
    if (!node) return
    const page = pageOf(node)
    const up = () => {
      setSelecting(false)
      pressed.current = false
      setTimeout(() => {
        if (page.getSelection()?.toString()) selected.current = true
      })
    }
    page.addEventListener('pointerup', up)
    return () => {
      page.removeEventListener('pointerup', up)
      selected.current = pressed.current = false
    }
  }, [node, pressed, selected])
  // Only who has a mouse sees it, so Tab does not stop in it.
  useEffect(() => {
    for (const stop of node?.querySelectorAll<HTMLElement>('*') ?? []) if (stop.tabIndex >= 0) stop.setAttribute('tabindex', '-1')
  })
  const [layer, around] = useLayer(
    node,
    { onEscapeKeyDown, onPointerDownOutside, onInteractOutside, onFocusOutside: on(onFocusOutside, (event) => event.preventDefault()), onDismiss: () => setOpen(false) },
    {
      'data-state': open ? 'open' : 'closed',
      ...props,
      onPointerEnter: on(props.onPointerEnter, mouse(enter)),
      onPointerLeave: on(props.onPointerLeave, mouse(leave)),
      onPointerDown: on(props.onPointerDown, (event: PointerEvent) => {
        if (event.currentTarget.contains(event.target as Node)) setSelecting(true)
        selected.current = false
        pressed.current = true
      }),
      style: { ...props.style, userSelect: selecting ? 'text' : undefined, WebkitUserSelect: selecting ? 'text' : undefined, ...sizesFor('hover-card') },
    },
  )
  return around(createElement(popper.Content, { ...layer, ref: useRefs(layer.ref, setNode) }))
}
export const HoverCardContent: Part<HoverCardContentProps> = /* @__PURE__ */ part('HoverCardContent', ({ forceMount, ...props }) => {
  const { open } = useCard('HoverCardContent')
  const around = useMount('HoverCardContent')
  return createElement(Presence, { present: forceMount || around || open, children: createElement(Panel, props) })
})
export type HoverCardArrowProps = ArrowProps
export const HoverCardArrow: Part<HoverCardArrowProps> = /* @__PURE__ */ part('HoverCardArrow', (props) => createElement(popper.Arrow, props))
export { HoverCard as Root, HoverCardArrow as Arrow, HoverCardContent as Content, HoverCardPortal as Portal, HoverCardTrigger as Trigger }
