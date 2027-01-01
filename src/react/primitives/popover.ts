import { createElement, type FunctionComponent, type ReactNode, type RefObject, useEffect, useLayoutEffect, useRef, useState } from 'react'
import { type Change, el, type Of, on, part, type Part, parts, Presence, type Props, useControlled, useId, useRefs } from './base.js'
import { type AutoFocusProps, isMenuPress, useOutside } from './dialogs.js'
import { type DismissProps, Portal, type PortalProps, useLayer, useSent } from './layer.js'
import { useHideOthers, useScrollLock } from './modal.js'
import { type AnchorProps, type ArrowProps, type PlaceProps, popperKit, sizesFor } from './place.js'
import { useBranch, useBranches, useGuards, useTrap, withBranches } from './trap.js'

interface State {
  open: boolean
  setOpen: Change<boolean>
  modal: boolean
  trigger: RefObject<HTMLElement | null>
  /** The page chose another anchor. */
  anchored: boolean
  setAnchored: (is: boolean) => void
  id: string
  titleId: string
  aboutId: string
  titles: number
  abouts: number
  setTitles: Change<number>
  setAbouts: Change<number>
}
const [provide, usePopover] = /* @__PURE__ */ parts<State>('Popover')
const [provideMount, useMount] = /* @__PURE__ */ parts<true | null>('Popover')
const popper = /* @__PURE__ */ popperKit('Popover')
const stateOf = (open: boolean) => (open ? 'open' : 'closed')

export interface PopoverProps {
  children?: ReactNode
  open?: boolean | undefined
  defaultOpen?: boolean | undefined
  onOpenChange?(open: boolean): void
  modal?: boolean | undefined
}
export const Popover: FunctionComponent<PopoverProps> = /* @__PURE__ */ part('Popover', ({ children, open: given, defaultOpen = false, onOpenChange, modal = false }) => {
  const [open, setOpen] = useControlled(given, defaultOpen, onOpenChange)
  const [anchored, setAnchored] = useState(false)
  const [titles, setTitles] = useState(0)
  const [abouts, setAbouts] = useState(0)
  const trigger = useRef<HTMLElement>(null)
  return createElement(popper.Root, null, provide({ open, setOpen, modal, trigger, anchored, setAnchored, id: useId(), titleId: useId(), aboutId: useId(), titles, abouts, setTitles, setAbouts }, provideMount(null, children)))
})
export type PopoverAnchorProps = AnchorProps
export const PopoverAnchor: Part<PopoverAnchorProps> = /* @__PURE__ */ part('PopoverAnchor', (props) => {
  const { setAnchored } = usePopover('PopoverAnchor')
  useEffect(() => {
    setAnchored(true)
    return () => setAnchored(false)
  }, [setAnchored])
  return createElement(popper.Anchor, props)
})
export type PopoverTriggerProps = Of<'button'>
export const PopoverTrigger: Part<PopoverTriggerProps> = /* @__PURE__ */ part('PopoverTrigger', (props) => {
  const { open, setOpen, trigger, id, anchored } = usePopover('PopoverTrigger')
  const button = el('button', {
    type: 'button',
    'aria-haspopup': 'dialog',
    'aria-expanded': open,
    'aria-controls': open ? id : undefined,
    'data-state': stateOf(open),
    ...props,
    ref: useRefs(props.ref, trigger as RefObject<HTMLButtonElement | null>),
    onClick: on(props.onClick, () => setOpen((before) => !before)),
  })
  return anchored ? button : createElement(popper.Anchor, { asChild: true }, button)
})
export interface PopoverPortalProps {
  children?: ReactNode
  container?: PortalProps['container']
  forceMount?: true | undefined
}
export const PopoverPortal: FunctionComponent<PopoverPortalProps> = /* @__PURE__ */ part('PopoverPortal', ({ forceMount, container, children }) => {
  const { open } = usePopover('PopoverPortal')
  return provideMount(forceMount ?? null, createElement(Presence, { present: forceMount || open, children: createElement(Portal, { asChild: true, container }, children) }))
})
export interface PopoverContentProps extends Omit<Of<'div'>, 'onPlaced'>, PlaceProps, DismissProps, AutoFocusProps {
  forceMount?: true | undefined
}
const Panel = ({ onOpenAutoFocus, onCloseAutoFocus, onEscapeKeyDown, onPointerDownOutside, onFocusOutside, onInteractOutside, 'aria-describedby': describedBy, branches, extra, ...props }: Props) => {
  const { open, setOpen, modal, trigger, id, titleId, aboutId, titles, abouts } = usePopover('PopoverContent')
  const [node, setNode] = useState<HTMLElement | null>(null)
  const byMenu = useRef(false)
  const outside = useOutside(trigger, { onCloseAutoFocus, onInteractOutside }, true)
  useBranch(node)
  const [layer, aroundLayer] = useLayer(
    node,
    {
      block: modal && open,
      defer: true,
      onEscapeKeyDown,
      onPointerDownOutside: modal ? on(onPointerDownOutside, (event) => void (byMenu.current = isMenuPress(event.detail.originalEvent)), true) : onPointerDownOutside,
      onFocusOutside: modal ? on(onFocusOutside, (event) => event.preventDefault(), true) : onFocusOutside,
      onInteractOutside: modal ? onInteractOutside : outside.onInteractOutside,
      onDismiss: () => setOpen(false),
    },
    {
      'data-state': stateOf(open),
      role: 'dialog',
      id,
      'aria-labelledby': titles > 0 ? titleId : undefined,
      'aria-describedby': [...new Set([...(describedBy?.split(' ') ?? []), ...(abouts > 0 ? [aboutId] : [])])].join(' ') || undefined,
      ...extra,
      ...props,
      style: { ...props.style, ...sizesFor('popover') },
    },
  )
  const [trap, aroundTrap] = useTrap(
    node,
    {
      loop: true,
      trapped: modal && open,
      branches: branches?.nodes,
      onOpen: onOpenAutoFocus,
      onClose: modal
        ? on(onCloseAutoFocus, (event) => {
            event.preventDefault()
            if (!byMenu.current) trigger.current?.focus()
          })
        : outside.onCloseAutoFocus,
    },
    layer,
  )
  return withBranches(branches, aroundTrap(aroundLayer(createElement(popper.Content, { ...trap, ref: useRefs(trap.ref, setNode) }))))
}
const Modal = (props: Props) => {
  const { open } = usePopover('PopoverContent')
  const box = useRef<HTMLElement>(null)
  const [guarded, setGuarded] = useState<HTMLElement | null>(null)
  const [sent, around] = useSent()
  const branches = useBranches()
  const extra = useScrollLock(() => [box.current, ...branches.nodes], { active: open })
  useGuards(open ? guarded : null)
  useHideOthers(box, sent, open)
  return around(createElement(Panel, { ...props, branches, extra, ref: useRefs(props.ref, box, setGuarded) }))
}
export const PopoverContent: Part<PopoverContentProps> = /* @__PURE__ */ part('PopoverContent', ({ forceMount, ...props }) => {
  const { open, modal } = usePopover('PopoverContent')
  const around = useMount('PopoverContent')
  return createElement(Presence, { present: forceMount || around || open, children: createElement(modal ? Modal : Panel, props) })
})
const useCount = (set: Change<number>) =>
  useLayoutEffect(() => {
    set((before) => before + 1)
    return () => set((before) => before - 1)
  }, [set])
export type PopoverTitleProps = Of<'h2'>
export const PopoverTitle: Part<PopoverTitleProps> = /* @__PURE__ */ part('PopoverTitle', (props) => {
  const { titleId, setTitles } = usePopover('PopoverTitle')
  useCount(setTitles)
  return el('h2', { id: titleId, ...props })
})
export type PopoverDescriptionProps = Of<'p'>
export const PopoverDescription: Part<PopoverDescriptionProps> = /* @__PURE__ */ part('PopoverDescription', (props) => {
  const { aboutId, setAbouts } = usePopover('PopoverDescription')
  useCount(setAbouts)
  return el('p', { id: aboutId, ...props })
})
export type PopoverCloseProps = Of<'button'>
export const PopoverClose: Part<PopoverCloseProps> = /* @__PURE__ */ part('PopoverClose', (props) => {
  const { setOpen } = usePopover('PopoverClose')
  return el('button', { type: 'button', ...props, onClick: on(props.onClick, () => setOpen(false)) })
})
export type PopoverArrowProps = ArrowProps
export const PopoverArrow: Part<PopoverArrowProps> = /* @__PURE__ */ part('PopoverArrow', (props) => createElement(popper.Arrow, props))
export { Popover as Root, PopoverAnchor as Anchor, PopoverArrow as Arrow, PopoverClose as Close, PopoverContent as Content, PopoverDescription as Description, PopoverPortal as Portal, PopoverTitle as Title, PopoverTrigger as Trigger }
