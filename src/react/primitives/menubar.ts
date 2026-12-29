import { createElement, type FunctionComponent, type KeyboardEvent, type PointerEvent, type ReactNode, type RefObject, useEffect, useMemo, useRef, useState } from 'react'
import { attribute, type Direction, el, inOrder, type Of, on, part, type Part, parts, useControlled, useDirection, useId, useRefs } from './base.js'
import { menuKit, type MenuArrowProps, type MenuCheckboxItemProps, type MenuContentProps, type MenuGroupProps, type MenuItemIndicatorProps, type MenuItemProps, type MenuLabelProps, type MenuPortalProps, type MenuRadioGroupProps, type MenuRadioItemProps, type MenuSeparatorProps, type MenuSubContentProps, type MenuSubProps, type MenuSubTriggerProps, useSubOpen } from './menus.js'
import { useRoving, useRovingItem } from './roving.js'

interface Bar {
  value: string
  open: (value: string) => void
  close: () => void
  toggle: (value: string) => void
  dir: Direction
  loop: boolean
  triggers: Map<HTMLElement, { value: string; disabled: boolean }>
}
interface State {
  value: string
  id: string
  triggerId: string
  trigger: RefObject<HTMLElement | null>
  /** Opened by a key, the focus goes to the first item. */
  byKey: RefObject<boolean>
}
const [provideBar, useBar] = /* @__PURE__ */ parts<Bar>('Menubar')
const [provide, useMenu] = /* @__PURE__ */ parts<State>('MenubarMenu')
const kit = /* @__PURE__ */ menuKit('Menubar', 'menubar')

export interface MenubarProps extends Omit<Of<'div'>, 'dir' | 'defaultValue'> {
  /** The menu that is open. */
  value?: string | undefined
  defaultValue?: string | undefined
  onValueChange?(value: string): void
  loop?: boolean | undefined
  dir?: Direction | undefined
}
export const Menubar: Part<MenubarProps> = /* @__PURE__ */ part('Menubar', ({ value: given, defaultValue = '', onValueChange, loop = true, dir, ...props }) => {
  const direction = useDirection(dir)
  const [value, setValue] = useControlled(given, defaultValue, onValueChange)
  const current = useState<string | null>(null)
  const [, setCurrent] = current
  const [triggers] = useState<Bar['triggers']>(() => new Map())
  const [roving, around] = useRoving({ orientation: 'horizontal', dir: direction, loop, current }, { role: 'menubar', ...props })
  const actions = useMemo(
    () => ({
      open(next: string) {
        setValue(next)
        setCurrent(next)
      },
      close: () => setValue(''),
      toggle(next: string) {
        setValue((before) => (before ? '' : next))
        setCurrent(next)
      },
    }),
    [setValue, setCurrent],
  )
  return provideBar({ value, ...actions, dir: direction, loop, triggers }, around(el('div', roving)))
})
export interface MenubarMenuProps {
  children?: ReactNode
  value?: string | undefined
}
export const MenubarMenu: FunctionComponent<MenubarMenuProps> = /* @__PURE__ */ part('MenubarMenu', ({ value: given, children }) => {
  const auto = useId()
  const value = given || auto
  const bar = useBar('MenubarMenu')
  const trigger = useRef<HTMLElement>(null)
  const byKey = useRef(false)
  const open = bar.value === value
  useEffect(() => {
    if (!open) byKey.current = false
  }, [open])
  return provide({ value, triggerId: useId(), id: useId(), trigger, byKey }, createElement(kit.Root, { open, onOpenChange: (next) => next || bar.close(), modal: false, dir: bar.dir }, children))
})
export type MenubarTriggerProps = Of<'button'>
export const MenubarTrigger: Part<MenubarTriggerProps> = /* @__PURE__ */ part('MenubarTrigger', ({ disabled = false, ...props }) => {
  const bar = useBar('MenubarTrigger')
  const { value, triggerId, id, trigger, byKey } = useMenu('MenubarTrigger')
  const [lit, light] = useState(false)
  const open = bar.value === value
  const { triggers } = bar
  useEffect(() => {
    const node = trigger.current
    if (!node) return
    triggers.set(node, { value, disabled })
    return () => void triggers.delete(node)
  })
  const item = useRovingItem(
    { focusable: !disabled, active: false, id: value },
    {
      type: 'button',
      role: 'menuitem',
      id: triggerId,
      'aria-haspopup': 'menu',
      'aria-expanded': open,
      'aria-controls': open ? id : undefined,
      'data-highlighted': attribute(lit),
      'data-state': open ? 'open' : 'closed',
      'data-disabled': attribute(disabled),
      disabled,
      ...props,
      ref: useRefs(props.ref, trigger as RefObject<HTMLButtonElement | null>),
      onPointerDown: on(props.onPointerDown, (event: PointerEvent<HTMLButtonElement>) => {
        if (disabled || event.button || event.ctrlKey) return
        bar.open(value)
        // The menu that opens takes the focus.
        if (!open) event.preventDefault()
      }),
      onPointerEnter: on(props.onPointerEnter, () => {
        if (!bar.value || open) return
        bar.open(value)
        trigger.current?.focus()
      }),
      onKeyDown: on(props.onKeyDown, (event: KeyboardEvent<HTMLButtonElement>) => {
        const toggles = event.key === 'Enter' || event.key === ' '
        if (disabled || !(toggles || event.key === 'ArrowDown')) return
        if (toggles) bar.toggle(value)
        else bar.open(value)
        byKey.current = true
        event.preventDefault()
      }),
      onFocus: on(props.onFocus, () => light(true)),
      onBlur: on(props.onBlur, () => light(false)),
    },
  )
  return createElement(kit.Anchor, { asChild: true }, el('button', item))
})
const inside = { 'data-radix-menubar-content': '' }
const subtrigger = { 'data-radix-menubar-subtrigger': '' }
export type MenubarContentProps = MenuContentProps
export const MenubarContent: Part<MenubarContentProps> = /* @__PURE__ */ part('MenubarContent', (props) => {
  const bar = useBar('MenubarContent')
  const { value, triggerId, id, trigger, byKey } = useMenu('MenubarContent')
  const outside = useRef(false)
  const open = bar.value === value
  useEffect(() => {
    if (open) outside.current = false
  }, [open])
  return createElement(kit.Content, {
    id,
    'aria-labelledby': triggerId,
    ...inside,
    align: 'start',
    ...props,
    onEnter: () => byKey.current,
    onCloseAutoFocus: on(props.onCloseAutoFocus, (event) => {
      if (!bar.value && !outside.current) trigger.current?.focus()
      outside.current = false
      event.preventDefault()
    }),
    onFocusOutside: on(props.onFocusOutside, (event) => {
      if ([...bar.triggers.keys()].some((node) => node.contains(event.target as Node))) event.preventDefault()
    }),
    onInteractOutside: on(props.onInteractOutside, () => void (outside.current = true)),
    onKeyDown: on(
      props.onKeyDown,
      (event: KeyboardEvent<HTMLDivElement>) => {
        if (event.key !== 'ArrowRight' && event.key !== 'ArrowLeft') return
        const target = event.target as Element
        const back = event.key === (bar.dir === 'rtl' ? 'ArrowRight' : 'ArrowLeft')
        // It opens or closes a submenu.
        if (back ? target.closest('[data-radix-menubar-content]') !== event.currentTarget : target.hasAttribute('data-radix-menubar-subtrigger')) return
        const line = inOrder(bar.triggers.keys()).flatMap((node) => {
          const item = bar.triggers.get(node)
          return item && !item.disabled ? [item.value] : []
        })
        if (back) line.reverse()
        const at = line.indexOf(value) + 1
        const next = line[at] ?? (bar.loop ? line[0] : undefined)
        if (next) bar.open(next)
      },
      true,
    ),
  })
})
export interface MenubarSubProps extends MenuSubProps {
  defaultOpen?: boolean | undefined
}
export const MenubarSub: FunctionComponent<MenubarSubProps> = /* @__PURE__ */ part('MenubarSub', (props) => createElement(kit.Sub, useSubOpen(props)))
export type MenubarSubTriggerProps = MenuSubTriggerProps
export const MenubarSubTrigger: Part<MenubarSubTriggerProps> = /* @__PURE__ */ part('MenubarSubTrigger', (props) => createElement(kit.SubTrigger, { ...subtrigger, ...props }))
export type MenubarSubContentProps = MenuSubContentProps
export const MenubarSubContent: Part<MenubarSubContentProps> = /* @__PURE__ */ part('MenubarSubContent', (props) => createElement(kit.SubContent, { ...inside, ...props }))
export type MenubarPortalProps = MenuPortalProps
export const MenubarPortal: FunctionComponent<MenubarPortalProps> = /* @__PURE__ */ (() => kit.Portal)()
export type MenubarGroupProps = MenuGroupProps
export const MenubarGroup: Part<MenubarGroupProps> = /* @__PURE__ */ (() => kit.Group)()
export type MenubarLabelProps = MenuLabelProps
export const MenubarLabel: Part<MenubarLabelProps> = /* @__PURE__ */ (() => kit.Label)()
export type MenubarItemProps = MenuItemProps
export const MenubarItem: Part<MenubarItemProps> = /* @__PURE__ */ (() => kit.Item)()
export type MenubarCheckboxItemProps = MenuCheckboxItemProps
export const MenubarCheckboxItem: Part<MenubarCheckboxItemProps> = /* @__PURE__ */ (() => kit.CheckboxItem)()
export type MenubarRadioGroupProps = MenuRadioGroupProps
export const MenubarRadioGroup: Part<MenubarRadioGroupProps> = /* @__PURE__ */ (() => kit.RadioGroup)()
export type MenubarRadioItemProps = MenuRadioItemProps
export const MenubarRadioItem: Part<MenubarRadioItemProps> = /* @__PURE__ */ (() => kit.RadioItem)()
export type MenubarItemIndicatorProps = MenuItemIndicatorProps
export const MenubarItemIndicator: Part<MenubarItemIndicatorProps> = /* @__PURE__ */ (() => kit.ItemIndicator)()
export type MenubarSeparatorProps = MenuSeparatorProps
export const MenubarSeparator: Part<MenubarSeparatorProps> = /* @__PURE__ */ (() => kit.Separator)()
export type MenubarArrowProps = MenuArrowProps
export const MenubarArrow: Part<MenubarArrowProps> = /* @__PURE__ */ (() => kit.Arrow)()
export { Menubar as Root, MenubarArrow as Arrow, MenubarCheckboxItem as CheckboxItem, MenubarContent as Content, MenubarGroup as Group, MenubarItem as Item, MenubarItemIndicator as ItemIndicator, MenubarLabel as Label, MenubarMenu as Menu, MenubarPortal as Portal, MenubarRadioGroup as RadioGroup, MenubarRadioItem as RadioItem, MenubarSeparator as Separator, MenubarSub as Sub, MenubarSubContent as SubContent, MenubarSubTrigger as SubTrigger, MenubarTrigger as Trigger }
