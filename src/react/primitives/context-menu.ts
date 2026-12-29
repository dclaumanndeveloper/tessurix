import { createElement, type FunctionComponent, Fragment, type MouseEvent, type PointerEvent, type ReactNode, type RefObject, useEffect, useMemo, useRef, useState } from 'react'
import { attribute, type Change, type Direction, el, type Of, on, part, type Part, parts, type Props, useControlled } from './base.js'
import { pageOf } from './layer.js'
import { menuKit, type MenuArrowProps, type MenuCheckboxItemProps, type MenuContentProps, type MenuGroupProps, type MenuItemIndicatorProps, type MenuItemProps, type MenuLabelProps, type MenuPortalProps, type MenuRadioGroupProps, type MenuRadioItemProps, type MenuSeparatorProps, type MenuSubContentProps, type MenuSubProps, type MenuSubTriggerProps, useSubOpen } from './menus.js'

interface Chosen {
  range: Range
  backwards: boolean
}
interface State {
  open: boolean
  setOpen: Change<boolean>
  modal: boolean
  /** The text that was selected when it opened. */
  chosen: RefObject<Chosen | null>
}
const [provide, useContextMenu] = /* @__PURE__ */ parts<State>('ContextMenu')
const kit = /* @__PURE__ */ menuKit('ContextMenu', 'context-menu')

export interface ContextMenuProps {
  children?: ReactNode
  open?: boolean | undefined
  onOpenChange?(open: boolean): void
  dir?: Direction | undefined
  /** The rest of the page waits until it closes. */
  modal?: boolean | undefined
}
export const ContextMenu: FunctionComponent<ContextMenuProps> = /* @__PURE__ */ part('ContextMenu', ({ children, open: given, onOpenChange, dir, modal = true }) => {
  const [open, setOpen] = useControlled(given, false, onOpenChange)
  const chosen = useRef<Chosen>(null)
  useEffect(() => {
    if (!open) chosen.current = null
  }, [open])
  return provide({ open, setOpen, modal, chosen }, createElement(kit.Root, { open, onOpenChange: setOpen, dir, modal }, children))
})

// ---------- The selected text ----------
function selectionIn(trigger: Element): Chosen | null {
  const selection = pageOf(trigger).getSelection()
  if (!selection || selection.isCollapsed || selection.rangeCount !== 1) return null
  const range = selection.getRangeAt(0)
  if (!trigger.contains(range.commonAncestorContainer)) return null
  return { range: range.cloneRange(), backwards: selection.anchorNode === range.endContainer && selection.anchorOffset === range.endOffset }
}
const edits = (node: Node) => ((node.nodeType === 1 ? node : node.parentElement) as HTMLElement | null)?.isContentEditable
/** Safari takes the selection away when the focus goes to the menu. */
function selectAgain(page: Document, chosen: Chosen | null) {
  const selection = page.getSelection()
  if (!chosen || !selection?.isCollapsed) return
  const { range, backwards } = chosen
  const { startContainer: start, startOffset, endContainer: end, endOffset, commonAncestorContainer: box } = range
  if (range.collapsed || !box.isConnected || pageOf(box) !== page || edits(start) || edits(end)) return
  if (backwards) selection.setBaseAndExtent(end, endOffset, start, startOffset)
  else selection.setBaseAndExtent(start, startOffset, end, endOffset)
}
const own = (event: { target: EventTarget; currentTarget: Element }) => (event.target as Element).closest('[data-radix-menu-content]') === event.currentTarget
const keepSelection = (props: Props, chosen: State['chosen']): Props => ({
  onFocusCapture: on(props.onFocusCapture, (event: { target: Element; currentTarget: Element }) => {
    if (event.target.matches('[role=menu],[role^=menuitem]') && own(event)) selectAgain(pageOf(event.target), chosen.current)
  }),
  onMouseDown: on(props.onMouseDown, (event: MouseEvent<Element>) => {
    if (event.button || !chosen.current || !own(event)) return
    if ((event.target as Element).closest('[tabindex],button,a[href],input,textarea,select,[contenteditable]')?.matches('[role^=menuitem]')) event.preventDefault()
  }),
})

// ---------- Parts ----------
/** A long press belongs to the innermost trigger. */
const taken = new WeakSet<Event>()
const finger = (run: (event: PointerEvent<HTMLSpanElement>) => void) => (event: PointerEvent<HTMLSpanElement>) => event.pointerType !== 'mouse' && run(event)
export interface ContextMenuTriggerProps extends Of<'span'> {
  disabled?: boolean | undefined
}
export const ContextMenuTrigger: Part<ContextMenuTriggerProps> = /* @__PURE__ */ part('ContextMenuTrigger', ({ disabled = false, ...props }) => {
  const { open, setOpen, chosen } = useContextMenu('ContextMenuTrigger')
  const [{ x, y }, setPoint] = useState({ x: 0, y: 0 })
  const virtualRef = useMemo(() => ({ current: { getBoundingClientRect: () => new DOMRect(x, y, 0, 0) } }), [x, y])
  const timer = useRef(0)
  const stop = () => clearTimeout(timer.current)
  const show = ({ clientX, clientY }: { clientX: number; clientY: number }) => {
    setPoint({ x: clientX, y: clientY })
    setOpen(true)
  }
  useEffect(() => () => clearTimeout(timer.current), [disabled])
  const move = finger(stop)
  return createElement(
    Fragment,
    null,
    createElement(kit.Anchor, { virtualRef }),
    el('span', {
      'data-state': open ? 'open' : 'closed',
      'data-disabled': attribute(disabled),
      ...props,
      // The long press is ours, and not the one of iOS.
      style: { WebkitTouchCallout: 'none', ...props.style },
      ...(!disabled && {
        onContextMenu: on(props.onContextMenu, (event: MouseEvent<HTMLSpanElement>) => {
          stop()
          chosen.current = selectionIn(event.currentTarget)
          show(event)
          event.preventDefault()
        }),
        onPointerDown: on(
          props.onPointerDown,
          finger((event) => {
            stop()
            if (open) setOpen(false)
            if (taken.has(event.nativeEvent)) return
            taken.add(event.nativeEvent)
            timer.current = window.setTimeout(show, 700, { clientX: event.clientX, clientY: event.clientY })
          }),
        ),
        onPointerMove: on(props.onPointerMove, move),
        onPointerCancel: on(props.onPointerCancel, move),
        onPointerUp: on(props.onPointerUp, move),
      }),
    }),
  )
})
/** It always opens where the pointer is. */
export type ContextMenuContentProps = MenuContentProps
export const ContextMenuContent: Part<ContextMenuContentProps> = /* @__PURE__ */ part('ContextMenuContent', (props) => {
  const { open, modal, chosen } = useContextMenu('ContextMenuContent')
  const outside = useRef(false)
  useEffect(() => {
    if (open) outside.current = false
  }, [open])
  return createElement(kit.Content, {
    side: 'right',
    sideOffset: 2,
    align: 'start',
    ...props,
    ...keepSelection(props, chosen),
    onCloseAutoFocus: (event) => {
      props.onCloseAutoFocus?.(event)
      if (outside.current) event.preventDefault()
      outside.current = false
    },
    onInteractOutside: on(props.onInteractOutside, () => {
      if (!modal) outside.current = true
    }),
  })
})
export interface ContextMenuSubProps extends MenuSubProps {
  defaultOpen?: boolean | undefined
}
export const ContextMenuSub: FunctionComponent<ContextMenuSubProps> = /* @__PURE__ */ part('ContextMenuSub', (props) => createElement(kit.Sub, useSubOpen(props)))
export type ContextMenuSubContentProps = MenuSubContentProps
export const ContextMenuSubContent: Part<ContextMenuSubContentProps> = /* @__PURE__ */ part('ContextMenuSubContent', (props) => createElement(kit.SubContent, { ...props, ...keepSelection(props, useContextMenu('ContextMenuSubContent').chosen) }))
export type ContextMenuPortalProps = MenuPortalProps
export const ContextMenuPortal: FunctionComponent<ContextMenuPortalProps> = /* @__PURE__ */ (() => kit.Portal)()
export type ContextMenuGroupProps = MenuGroupProps
export const ContextMenuGroup: Part<ContextMenuGroupProps> = /* @__PURE__ */ (() => kit.Group)()
export type ContextMenuLabelProps = MenuLabelProps
export const ContextMenuLabel: Part<ContextMenuLabelProps> = /* @__PURE__ */ (() => kit.Label)()
export type ContextMenuItemProps = MenuItemProps
export const ContextMenuItem: Part<ContextMenuItemProps> = /* @__PURE__ */ (() => kit.Item)()
export type ContextMenuCheckboxItemProps = MenuCheckboxItemProps
export const ContextMenuCheckboxItem: Part<ContextMenuCheckboxItemProps> = /* @__PURE__ */ (() => kit.CheckboxItem)()
export type ContextMenuRadioGroupProps = MenuRadioGroupProps
export const ContextMenuRadioGroup: Part<ContextMenuRadioGroupProps> = /* @__PURE__ */ (() => kit.RadioGroup)()
export type ContextMenuRadioItemProps = MenuRadioItemProps
export const ContextMenuRadioItem: Part<ContextMenuRadioItemProps> = /* @__PURE__ */ (() => kit.RadioItem)()
export type ContextMenuItemIndicatorProps = MenuItemIndicatorProps
export const ContextMenuItemIndicator: Part<ContextMenuItemIndicatorProps> = /* @__PURE__ */ (() => kit.ItemIndicator)()
export type ContextMenuSeparatorProps = MenuSeparatorProps
export const ContextMenuSeparator: Part<ContextMenuSeparatorProps> = /* @__PURE__ */ (() => kit.Separator)()
export type ContextMenuArrowProps = MenuArrowProps
export const ContextMenuArrow: Part<ContextMenuArrowProps> = /* @__PURE__ */ (() => kit.Arrow)()
export type ContextMenuSubTriggerProps = MenuSubTriggerProps
export const ContextMenuSubTrigger: Part<ContextMenuSubTriggerProps> = /* @__PURE__ */ (() => kit.SubTrigger)()
export { ContextMenu as Root, ContextMenuArrow as Arrow, ContextMenuCheckboxItem as CheckboxItem, ContextMenuContent as Content, ContextMenuGroup as Group, ContextMenuItem as Item, ContextMenuItemIndicator as ItemIndicator, ContextMenuLabel as Label, ContextMenuPortal as Portal, ContextMenuRadioGroup as RadioGroup, ContextMenuRadioItem as RadioItem, ContextMenuSeparator as Separator, ContextMenuSub as Sub, ContextMenuSubContent as SubContent, ContextMenuSubTrigger as SubTrigger, ContextMenuTrigger as Trigger }
