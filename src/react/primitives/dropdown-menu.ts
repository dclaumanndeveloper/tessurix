import { createElement, type FunctionComponent, type KeyboardEvent, type PointerEvent, type ReactNode, type RefObject, useEffect, useRef } from 'react'
import { attribute, type Change, type Direction, el, type Of, on, part, type Part, parts, useControlled, useId, useRefs } from './base.js'
import { menuKit, type MenuArrowProps, type MenuCheckboxItemProps, type MenuContentProps, type MenuGroupProps, type MenuItemIndicatorProps, type MenuItemProps, type MenuLabelProps, type MenuPortalProps, type MenuRadioGroupProps, type MenuRadioItemProps, type MenuSeparatorProps, type MenuSubContentProps, type MenuSubProps, type MenuSubTriggerProps, useSubOpen } from './menus.js'

interface State {
  open: boolean
  setOpen: Change<boolean>
  modal: boolean
  trigger: RefObject<HTMLElement | null>
  id: string
  triggerId: string
}
const [provide, useDropdown] = /* @__PURE__ */ parts<State>('DropdownMenu')
const kit = /* @__PURE__ */ menuKit('DropdownMenu', 'dropdown-menu')

export interface DropdownMenuProps {
  children?: ReactNode
  dir?: Direction | undefined
  open?: boolean | undefined
  defaultOpen?: boolean | undefined
  onOpenChange?(open: boolean): void
  /** The rest of the page waits until it closes. */
  modal?: boolean | undefined
}
export const DropdownMenu: FunctionComponent<DropdownMenuProps> = /* @__PURE__ */ part('DropdownMenu', ({ children, dir, open: given, defaultOpen = false, onOpenChange, modal = true }) => {
  const [open, setOpen] = useControlled(given, defaultOpen, onOpenChange)
  const trigger = useRef<HTMLElement>(null)
  return provide({ open, setOpen, modal, trigger, triggerId: useId(), id: useId() }, createElement(kit.Root, { open, onOpenChange: setOpen, dir, modal }, children))
})
export type DropdownMenuTriggerProps = Of<'button'>
export const DropdownMenuTrigger: Part<DropdownMenuTriggerProps> = /* @__PURE__ */ part('DropdownMenuTrigger', ({ disabled = false, ...props }) => {
  const { open, setOpen, trigger, triggerId, id } = useDropdown('DropdownMenuTrigger')
  return createElement(
    kit.Anchor,
    { asChild: true },
    el('button', {
      type: 'button',
      id: triggerId,
      'aria-haspopup': 'menu',
      'aria-expanded': open,
      'aria-controls': open ? id : undefined,
      'data-state': open ? 'open' : 'closed',
      'data-disabled': attribute(disabled),
      disabled,
      ...props,
      ref: useRefs(props.ref, trigger as RefObject<HTMLButtonElement | null>),
      onPointerDown: on(props.onPointerDown, (event: PointerEvent<HTMLButtonElement>) => {
        if (disabled || event.button || event.ctrlKey) return
        setOpen((before) => !before)
        // The menu that opens takes the focus.
        if (!open) event.preventDefault()
      }),
      onKeyDown: on(props.onKeyDown, (event: KeyboardEvent<HTMLButtonElement>) => {
        const toggles = event.key === 'Enter' || event.key === ' '
        if (disabled || !(toggles || event.key === 'ArrowDown')) return
        setOpen((before) => !toggles || !before)
        event.preventDefault()
      }),
    }),
  )
})
export type DropdownMenuContentProps = MenuContentProps
export const DropdownMenuContent: Part<DropdownMenuContentProps> = /* @__PURE__ */ part('DropdownMenuContent', (props) => {
  const { open, modal, trigger, triggerId, id } = useDropdown('DropdownMenuContent')
  const outside = useRef(false)
  useEffect(() => {
    if (open) outside.current = false
  }, [open])
  return createElement(kit.Content, {
    id,
    'aria-labelledby': triggerId,
    ...props,
    onCloseAutoFocus: on(props.onCloseAutoFocus, (event) => {
      if (!outside.current) trigger.current?.focus()
      outside.current = false
      event.preventDefault()
    }),
    onInteractOutside: on(props.onInteractOutside, (event) => {
      const { type, button, ctrlKey } = event.detail.originalEvent as globalThis.PointerEvent
      // The press of the trigger closes it.
      if (type === 'pointerdown' && button === 0 && !ctrlKey && trigger.current?.contains(event.target as Node)) return event.preventDefault()
      if (!modal || button === 2 || (button === 0 && ctrlKey)) outside.current = true
    }),
  })
})
export interface DropdownMenuSubProps extends MenuSubProps {
  defaultOpen?: boolean | undefined
}
export const DropdownMenuSub: FunctionComponent<DropdownMenuSubProps> = /* @__PURE__ */ part('DropdownMenuSub', (props) => createElement(kit.Sub, useSubOpen(props)))
export type DropdownMenuPortalProps = MenuPortalProps
export const DropdownMenuPortal: FunctionComponent<DropdownMenuPortalProps> = /* @__PURE__ */ (() => kit.Portal)()
export type DropdownMenuGroupProps = MenuGroupProps
export const DropdownMenuGroup: Part<DropdownMenuGroupProps> = /* @__PURE__ */ (() => kit.Group)()
export type DropdownMenuLabelProps = MenuLabelProps
export const DropdownMenuLabel: Part<DropdownMenuLabelProps> = /* @__PURE__ */ (() => kit.Label)()
export type DropdownMenuItemProps = MenuItemProps
export const DropdownMenuItem: Part<DropdownMenuItemProps> = /* @__PURE__ */ (() => kit.Item)()
export type DropdownMenuCheckboxItemProps = MenuCheckboxItemProps
export const DropdownMenuCheckboxItem: Part<DropdownMenuCheckboxItemProps> = /* @__PURE__ */ (() => kit.CheckboxItem)()
export type DropdownMenuRadioGroupProps = MenuRadioGroupProps
export const DropdownMenuRadioGroup: Part<DropdownMenuRadioGroupProps> = /* @__PURE__ */ (() => kit.RadioGroup)()
export type DropdownMenuRadioItemProps = MenuRadioItemProps
export const DropdownMenuRadioItem: Part<DropdownMenuRadioItemProps> = /* @__PURE__ */ (() => kit.RadioItem)()
export type DropdownMenuItemIndicatorProps = MenuItemIndicatorProps
export const DropdownMenuItemIndicator: Part<DropdownMenuItemIndicatorProps> = /* @__PURE__ */ (() => kit.ItemIndicator)()
export type DropdownMenuSeparatorProps = MenuSeparatorProps
export const DropdownMenuSeparator: Part<DropdownMenuSeparatorProps> = /* @__PURE__ */ (() => kit.Separator)()
export type DropdownMenuArrowProps = MenuArrowProps
export const DropdownMenuArrow: Part<DropdownMenuArrowProps> = /* @__PURE__ */ (() => kit.Arrow)()
export type DropdownMenuSubTriggerProps = MenuSubTriggerProps
export const DropdownMenuSubTrigger: Part<DropdownMenuSubTriggerProps> = /* @__PURE__ */ (() => kit.SubTrigger)()
export type DropdownMenuSubContentProps = MenuSubContentProps
export const DropdownMenuSubContent: Part<DropdownMenuSubContentProps> = /* @__PURE__ */ (() => kit.SubContent)()
export { DropdownMenu as Root, DropdownMenuArrow as Arrow, DropdownMenuCheckboxItem as CheckboxItem, DropdownMenuContent as Content, DropdownMenuGroup as Group, DropdownMenuItem as Item, DropdownMenuItemIndicator as ItemIndicator, DropdownMenuLabel as Label, DropdownMenuPortal as Portal, DropdownMenuRadioGroup as RadioGroup, DropdownMenuRadioItem as RadioItem, DropdownMenuSeparator as Separator, DropdownMenuSub as Sub, DropdownMenuSubContent as SubContent, DropdownMenuSubTrigger as SubTrigger, DropdownMenuTrigger as Trigger }
