// What a dropdown, a context menu and a menu bar share: the items, the keyboard, the search by typing and the submenus.
import { createElement, type FocusEvent, type FunctionComponent, type KeyboardEvent, type PointerEvent, type ReactNode, type RefObject, useEffect, useMemo, useRef, useState } from 'react'
import { attribute, type Direction, el, flush, focused, inOrder, type Of, on, part, type Part, parts, Presence, type Props, useControlled, useDirection, useId, useLast, useRefs } from './base.js'
import type { AutoFocusProps } from './dialogs.js'
import { contains, type Polygon } from './grace.js'
import { type DismissProps, type FocusOutsideEvent, pageOf, Portal as Away, type PortalProps, useLayer, useSent, viewOf } from './layer.js'
import { useHideOthers, useScrollLock } from './modal.js'
import { type AnchorProps, type ArrowProps, type PlaceProps, popperKit, sizesFor } from './place.js'
import { useRoving, useRovingItem } from './roving.js'
import { focusFirst, useBranch, useBranches, useGuards, useTrap, withBranches } from './trap.js'

export type CheckedState = boolean | 'indeterminate'
export interface MenuProps {
  children?: ReactNode
  open?: boolean | undefined
  onOpenChange?(open: boolean): void
  dir?: Direction | undefined
  /** The rest of the page waits until it closes. */
  modal?: boolean | undefined
}
export interface MenuPortalProps {
  children?: ReactNode
  container?: PortalProps['container']
  forceMount?: true | undefined
}
export interface MenuContentProps extends Omit<Of<'div'>, 'dir'>, PlaceProps, DismissProps, Pick<AutoFocusProps, 'onCloseAutoFocus'> {
  forceMount?: true | undefined
  /** After the last item, the first one. */
  loop?: boolean | undefined
}
export interface MenuSubContentProps extends Omit<MenuContentProps, 'onCloseAutoFocus' | 'side' | 'align'> {
  align?: 'start' | 'end' | undefined
}
export type MenuGroupProps = Of<'div'>
export type MenuLabelProps = Of<'div'>
export type MenuSeparatorProps = Of<'div'>
export type MenuArrowProps = ArrowProps
export interface MenuSubTriggerProps extends Of<'div'> {
  disabled?: boolean | undefined
  /** What to type to arrive at it, when it is not its text. */
  textValue?: string | undefined
}
export interface MenuItemProps extends Omit<MenuSubTriggerProps, 'onSelect'> {
  /** preventDefault() keeps the menu open. */
  onSelect?(event: Event): void
}
export interface MenuCheckboxItemProps extends MenuItemProps {
  checked?: CheckedState | undefined
  onCheckedChange?(checked: boolean): void
}
export interface MenuRadioGroupProps extends Of<'div'> {
  value?: string | undefined
  onValueChange?(value: string): void
}
export interface MenuRadioItemProps extends MenuItemProps {
  value: string
}
export interface MenuItemIndicatorProps extends Of<'span'> {
  forceMount?: true | undefined
}
export interface MenuSubProps {
  children?: ReactNode
  open?: boolean | undefined
  onOpenChange?(open: boolean): void
}
/** The submenu opens by itself, or with the value of the page. */
export function useSubOpen({ open: given, defaultOpen = false, onOpenChange, children }: MenuSubProps & { defaultOpen?: boolean | undefined }): MenuSubProps {
  const [open, setOpen] = useControlled(given, defaultOpen, onOpenChange)
  return { open, onOpenChange: setOpen, children }
}
export interface MenuKit {
  Root: FunctionComponent<MenuProps>
  Anchor: Part<AnchorProps>
  Portal: FunctionComponent<MenuPortalProps>
  Content: Part<MenuContentProps & { onEnter?: () => boolean }>
  Group: Part<MenuGroupProps>
  Label: Part<MenuLabelProps>
  Item: Part<MenuItemProps>
  CheckboxItem: Part<MenuCheckboxItemProps>
  RadioGroup: Part<MenuRadioGroupProps>
  RadioItem: Part<MenuRadioItemProps>
  ItemIndicator: Part<MenuItemIndicatorProps>
  Separator: Part<MenuSeparatorProps>
  Arrow: Part<MenuArrowProps>
  Sub: FunctionComponent<MenuSubProps>
  SubTrigger: Part<MenuSubTriggerProps>
  SubContent: Part<MenuSubContentProps>
}

interface State {
  open: boolean
  setOpen: (open: boolean) => void
  content: HTMLElement | null
  setContent: (node: HTMLElement | null) => void
}
interface Root {
  close: () => void
  /** The last thing that the person used, a key or the pointer. */
  byKey: RefObject<boolean>
  dir: Direction
  modal: boolean
}
interface Way {
  area: Polygon
  side: string | undefined
  /** It left by the side of the submenu. */
  toward: boolean
}
interface Inside {
  items: Map<HTMLElement, { disabled: boolean; text: string }>
  typed: RefObject<string>
  enter: (event: PointerEvent, later: () => void) => void
  leave: (event: PointerEvent) => void
  leaveTrigger: (event: PointerEvent) => void
  setWay: (way: Way | null) => void
}
interface Sub {
  id: string
  triggerId: string
  trigger: HTMLElement | null
  setTrigger: (node: HTMLElement | null) => void
}
const stateOf = (open: boolean) => (open ? 'open' : 'closed')
const checkOf = (checked: CheckedState) => (checked === 'indeterminate' ? checked : checked ? 'checked' : 'unchecked')
const chosen = /^(Enter| )$/
const mouse = <E extends PointerEvent>(run: (event: E) => void) => (event: E) => event.pointerType === 'mouse' && run(event)
/** The next one that starts with it. The same letter again goes to the next one. */
export function nextMatch<T>(items: T[], typed: string, current: T | undefined, textOf: (item: T) => string): T | undefined {
  const search = (typed.length > 1 && [...typed].every((letter) => letter === typed[0]) ? (typed[0] as string) : typed).toLowerCase()
  const at = Math.max(current ? items.indexOf(current) : -1, 0)
  const line = [...items.slice(at), ...items.slice(0, at)].filter((item) => search.length !== 1 || item !== current)
  const found = line.find((item) => textOf(item).toLowerCase().startsWith(search))
  return found === current ? undefined : found
}

/** The parts of one kind of menu. Each kind only sees its own. */
export function menuKit(name: string, css: string): MenuKit {
  const [provide, useMenu] = parts<State>(name)
  const [provideRoot, useRoot] = parts<Root>(name)
  const [provideMount, useMount] = parts<true | null>(name)
  const [provideInside, useInside] = parts<Inside>(name + 'Content')
  const [provideCheck, useCheck] = parts<CheckedState>(name + 'CheckboxItem')
  const [provideRadio, useRadio] = parts<{ value: string | undefined; change: (value: string) => void }>(name + 'RadioGroup')
  const [provideSub, useSub] = parts<Sub>(name + 'Sub')
  const popper = popperKit(name)

  const Root = part<MenuProps>(name, ({ children, open = false, onOpenChange, dir, modal = true }) => {
    const [content, setContent] = useState<HTMLElement | null>(null)
    const byKey = useRef(false)
    const setOpen = useLast(onOpenChange)
    const direction = useDirection(dir)
    useEffect(() => {
      const page = pageOf(content)
      const end = new AbortController()
      const options = { capture: true, signal: end.signal }
      const pointer = () => void (byKey.current = false)
      page.addEventListener('keydown', () => void (byKey.current = true), options)
      page.addEventListener('pointerdown', pointer, options)
      page.addEventListener('pointermove', pointer, options)
      return () => end.abort()
    }, [content])
    useEffect(() => {
      if (!open) return
      const view = viewOf(content)
      const blur = () => setOpen(false)
      view.addEventListener('blur', blur)
      return () => view.removeEventListener('blur', blur)
    }, [open, content, setOpen])
    const [close] = useState(() => () => setOpen(false))
    return createElement(popper.Root, null, provide({ open, setOpen, content, setContent }, provideRoot({ close, byKey, dir: direction, modal }, provideMount(null, children))))
  })
  const Portal = part<MenuPortalProps>(name + 'Portal', ({ forceMount, container, children }) => {
    const { open } = useMenu(name + 'Portal')
    return provideMount(forceMount ?? null, createElement(Presence, { present: forceMount || open, children: createElement(Away, { asChild: true, container }, children) }))
  })

  /** trapped: with the page around stopped. dismisses: a submenu closes with the menu, or when the focus goes to another item. */
  const Panel = ({ loop, trapped = false, dismisses = true, branches, extra, onOpen, onCloseAutoFocus, onEnter, onEscapeKeyDown, onPointerDownOutside, onFocusOutside, onInteractOutside, ...props }: Props) => {
    const { open, setOpen, setContent } = useMenu(name + 'Content')
    const root = useRoot(name + 'Content')
    const [node, setNode] = useState<HTMLElement | null>(null)
    const box = useRef<HTMLElement>(null)
    const current = useState<string | null>(null)
    const [, setCurrent] = current
    const [items] = useState<Inside['items']>(() => new Map())
    const typed = useRef('')
    const typing = useRef(0)
    // The mouse on its way to a submenu crosses other items, that must not open.
    const waiting = useRef(0)
    const way = useRef<Way>(null)
    const heading = useRef<string>(null)
    const point = useRef<{ x: number; y: number }>(null)
    const fall = useRef(0)
    const pending = useRef<(() => void) | null>(null)
    useBranch(node)
    useGuards(open ? node : null)
    const enabled = () => inOrder(items.keys()).filter((item) => !items.get(item)?.disabled)
    const forget = useLast(() => {
      clearTimeout(waiting.current)
      way.current = pending.current = null
    })
    const arrive = useLast(() => {
      way.current = null
      const run = pending.current
      pending.current = null
      if (open && !root.byKey.current) run?.()
    })
    const type = (text: string) => {
      typed.current = text
      clearTimeout(typing.current)
      if (text) typing.current = window.setTimeout(type, 1000, '')
    }
    const search = (key: string) => {
      const nodes = enabled()
      const texts = nodes.map((item) => items.get(item)?.text ?? '')
      const now = box.current && focused(box.current)
      const text = typed.current + key
      const found = nextMatch(texts, text, texts[nodes.indexOf(now as HTMLElement)], String)
      type(text)
      const next = found === undefined ? undefined : nodes[texts.indexOf(found)]
      // Outside of the event, so that the letter does not go to what gets the focus.
      if (next) setTimeout(() => next.focus())
    }
    const opened = useLast(
      on(onOpen, (event: Event) => {
        event.preventDefault()
        box.current?.focus({ preventScroll: true })
      }),
    )
    // It opens again before its exit ends.
    const was = useRef(open)
    useEffect(() => {
      const before = was.current
      was.current = open
      if (!open) {
        forget()
        heading.current = point.current = null
        fall.current = 0
      }
      if (!open || before) return
      setCurrent(null)
      clearTimeout(typing.current)
      typed.current = ''
      forget()
      const timer = setTimeout(() => was.current && opened(new CustomEvent('focusScope.autoFocusOnMount', { cancelable: true })))
      return () => clearTimeout(timer)
    }, [open, opened, forget, setCurrent])
    useEffect(
      () => () => {
        clearTimeout(typing.current)
        clearTimeout(waiting.current)
      },
      [],
    )
    const track = ({ clientX: x, clientY: y }: PointerEvent) => {
      const last = point.current
      if (last && x !== last.x) {
        heading.current = x > last.x ? 'right' : 'left'
        fall.current = 0
      } else if (last && y !== last.y) {
        fall.current += Math.abs(y - last.y)
        if (fall.current >= 5) heading.current = null
      }
      point.current = { x, y }
    }
    const going = (event: PointerEvent) => {
      if (event.type === 'pointerleave') track(event)
      return Boolean(way.current && heading.current === way.current.side && contains(way.current.area, { x: event.clientX, y: event.clientY }))
    }
    const enter = useLast((event: PointerEvent, later: () => void) => {
      if (!open) return event.preventDefault()
      if (!going(event)) return forget()
      pending.current = later
      event.preventDefault()
    })
    const leave = useLast((event: PointerEvent) => {
      pending.current = null
      if (!open || going(event)) return
      forget()
      box.current?.focus()
      setCurrent(null)
    })
    const leaveTrigger = useLast((event: PointerEvent) => {
      pending.current = null
      if (going(event)) event.preventDefault()
    })
    const setWay = useLast((next: Way | null) => {
      if (!next) return forget()
      clearTimeout(waiting.current)
      way.current = next
      if (!point.current && next.toward) heading.current = next.side ?? null
      waiting.current = window.setTimeout(arrive, 300)
    })
    const inside = useMemo(() => ({ items, typed, enter, leave, leaveTrigger, setWay }), [items, enter, leave, leaveTrigger, setWay])

    const [roving, aroundRoving] = useRoving(
      { orientation: 'vertical', dir: root.dir, loop, current, enters: () => root.byKey.current && onEnter?.() !== false, preventScroll: true },
      {
        role: 'menu',
        'aria-orientation': 'vertical',
        'data-state': stateOf(open),
        'data-radix-menu-content': '',
        dir: root.dir,
        tabIndex: -1,
        ...extra,
        ...props,
        style: { outline: 'none', ...props.style, ...sizesFor(css) },
        onKeyDownCapture: on(props.onKeyDownCapture, forget),
        onKeyDown: on(props.onKeyDown, (event: KeyboardEvent<HTMLElement>) => {
          const { key, target, currentTarget } = event
          if ((target as Element).closest('[data-radix-menu-content]') === currentTarget) {
            if (key === 'Tab') event.preventDefault()
            if (!(event.ctrlKey || event.altKey || event.metaKey) && key.length === 1) search(key)
          }
          if (target !== box.current || !/^(Arrow(Up|Down)|Page(Up|Down)|Home|End)$/.test(key)) return
          event.preventDefault()
          const nodes = enabled()
          focusFirst(/^(ArrowUp|PageDown|End)$/.test(key) ? nodes.reverse() : nodes)
        }),
        onBlur: on(props.onBlur, (event: FocusEvent<HTMLElement>) => {
          if (!event.currentTarget.contains(event.relatedTarget)) forget()
          // From a submenu, which is only inside of it in the tree of React.
          if (!event.currentTarget.contains(event.target)) type('')
        }),
        onPointerMoveCapture: on(
          props.onPointerMoveCapture,
          mouse((event) => event.currentTarget.contains(event.target as Node) && track(event)),
        ),
        onPointerLeave: on(
          props.onPointerLeave,
          mouse(() => void (pending.current = null)),
        ),
      },
    )
    const [layer, aroundLayer] = useLayer(node, { block: trapped && open, onEscapeKeyDown, onPointerDownOutside, onFocusOutside, onInteractOutside, onDismiss: dismisses ? () => open && setOpen(false) : undefined }, roving)
    const [trap, aroundTrap] = useTrap(node, { trapped: trapped && open, branches: branches?.nodes, onOpen: opened, onClose: onCloseAutoFocus }, layer)
    return withBranches(branches, provideInside(inside, aroundTrap(aroundLayer(aroundRoving(createElement(popper.Content, { ...trap, ref: useRefs(trap.ref, box, setContent, setNode) }))))))
  }
  const Modal = (props: Props) => {
    const { open } = useMenu(name + 'Content')
    const box = useRef<HTMLElement>(null)
    const [sent, around] = useSent()
    const branches = useBranches()
    const extra = useScrollLock(() => [box.current, ...branches.nodes], { active: open })
    useHideOthers(box, sent, open)
    return around(createElement(Panel, { ...props, trapped: true, branches, extra, ref: useRefs(props.ref, box), onFocusOutside: on(props.onFocusOutside, (event: FocusOutsideEvent) => event.preventDefault(), true) }))
  }
  const Content = part<Props>(name + 'Content', ({ forceMount, ...props }) => {
    const { open } = useMenu(name + 'Content')
    const { modal } = useRoot(name + 'Content')
    const around = useMount(name + 'Content')
    return createElement(Presence, { present: forceMount || around || open, children: createElement(modal ? Modal : Panel, props) })
  })
  const Group = part<MenuGroupProps>(name + 'Group', (props) => el('div', { role: 'group', ...props }))
  const Label = part<MenuLabelProps>(name + 'Label', (props) => el('div', props))
  const Separator = part<MenuSeparatorProps>(name + 'Separator', (props) => el('div', { role: 'separator', 'aria-orientation': 'horizontal', ...props }))
  const Arrow = part<MenuArrowProps>(name + 'Arrow', (props) => createElement(popper.Arrow, props))

  /** What an item and the trigger of a submenu have in common. */
  const useItem = ({ disabled = false, textValue, ...props }: Props) => {
    const { items, enter, leave } = useInside(name + 'Item')
    const node = useRef<HTMLElement>(null)
    const [lit, light] = useState(false)
    useEffect(() => {
      const element = node.current
      if (!element) return
      items.set(element, { disabled, text: textValue ?? (element.textContent ?? '').trim() })
      return () => void items.delete(element)
    })
    return useRovingItem(
      { focusable: !disabled, active: false },
      {
        role: 'menuitem',
        'data-highlighted': attribute(lit),
        'aria-disabled': disabled || undefined,
        'data-disabled': attribute(disabled),
        ...props,
        ref: useRefs(props.ref, node),
        onPointerMove: on(
          props.onPointerMove,
          mouse((event) => {
            if (disabled) return leave(event)
            const target = event.currentTarget as HTMLElement
            enter(event, () => node.current?.focus({ preventScroll: true }))
            if (!event.defaultPrevented) target.focus({ preventScroll: true })
          }),
        ),
        onPointerLeave: on(props.onPointerLeave, mouse(leave)),
        onFocus: on(props.onFocus, () => light(true)),
        onBlur: on(props.onBlur, () => light(false)),
      },
    )
  }
  const Item = part<Props>(name + 'Item', ({ onSelect, ...props }) => {
    const { close } = useRoot(name + 'Item')
    const { typed } = useInside(name + 'Item')
    const { disabled } = props
    const node = useRef<HTMLElement>(null)
    const down = useRef(false)
    const select = () => {
      const item = node.current
      if (disabled || !item) return
      const event = new CustomEvent('menu.itemSelect', { bubbles: true, cancelable: true })
      item.addEventListener(event.type, (event) => onSelect?.(event), { once: true })
      flush(() => item.dispatchEvent(event))
      if (event.defaultPrevented) down.current = false
      else close()
    }
    return el(
      'div',
      useItem({
        ...props,
        ref: useRefs(props.ref, node),
        onClick: on(props.onClick, select),
        onPointerDown: on(props.onPointerDown, () => void (down.current = true), true),
        // The press that opened the menu may end in an item.
        onPointerUp: on(props.onPointerUp, (event: PointerEvent<HTMLElement>) => down.current || event.currentTarget.click()),
        onKeyDown: on(props.onKeyDown, (event: KeyboardEvent<HTMLElement>) => {
          if (disabled || event.target !== event.currentTarget || (typed.current && event.key === ' ') || !chosen.test(event.key)) return
          event.currentTarget.click()
          event.preventDefault()
        }),
      }),
    )
  })
  const CheckboxItem = part<MenuCheckboxItemProps>(name + 'CheckboxItem', ({ checked = false, onCheckedChange, ...props }) =>
    provideCheck(
      checked,
      createElement(Item, {
        role: 'menuitemcheckbox',
        'aria-checked': checked === 'indeterminate' ? 'mixed' : checked,
        ...props,
        'data-state': checkOf(checked),
        onSelect: on(props.onSelect, () => onCheckedChange?.(checked === 'indeterminate' || !checked), true),
      }),
    ),
  )
  const RadioGroup = part<MenuRadioGroupProps>(name + 'RadioGroup', ({ value, onValueChange, ...props }) => provideRadio({ value, change: useLast(onValueChange) }, createElement(Group, props)))
  const RadioItem = part<MenuRadioItemProps>(name + 'RadioItem', ({ value, ...props }) => {
    const group = useRadio(name + 'RadioItem')
    const checked = value === group.value
    return provideCheck(checked, createElement(Item, { role: 'menuitemradio', 'aria-checked': checked, ...props, 'data-state': checkOf(checked), onSelect: on(props.onSelect, () => group.change(value), true) }))
  })
  const ItemIndicator = part<MenuItemIndicatorProps>(name + 'ItemIndicator', ({ forceMount, ...props }) => {
    const checked = useCheck(name + 'ItemIndicator')
    return createElement(Presence, { present: Boolean(forceMount || checked), children: el('span', { ...props, 'data-state': checkOf(checked) }) })
  })

  const Sub = part<MenuSubProps>(name + 'Sub', ({ children, open = false, onOpenChange }) => {
    const above = useMenu(name + 'Sub')
    const [trigger, setTrigger] = useState<HTMLElement | null>(null)
    const [content, setContent] = useState<HTMLElement | null>(null)
    const setOpen = useLast(onOpenChange)
    useEffect(() => {
      if (!above.open) setOpen(false)
      return () => void setOpen(false)
    }, [above.open, setOpen])
    return createElement(popper.Root, null, provide({ open, setOpen, content, setContent }, provideSub({ id: useId(), triggerId: useId(), trigger, setTrigger }, children)))
  })
  const SubTrigger = part<Props>(name + 'SubTrigger', (props) => {
    const { open, setOpen, content } = useMenu(name + 'SubTrigger')
    const { dir } = useRoot(name + 'SubTrigger')
    const sub = useSub(name + 'SubTrigger')
    const { typed, enter, leaveTrigger, setWay } = useInside(name + 'SubTrigger')
    const { disabled } = props
    const node = useRef<HTMLElement>(null)
    const timer = useRef(0)
    const stop = () => {
      clearTimeout(timer.current)
      timer.current = 0
    }
    const later = useLast(() => {
      if (disabled || open || timer.current) return
      timer.current = window.setTimeout(() => {
        setOpen(true)
        stop()
      }, 100)
    })
    useEffect(
      () => () => {
        clearTimeout(timer.current)
        timer.current = 0
        setWay(null)
      },
      [setWay],
    )
    const item = useItem({
      id: sub.triggerId,
      'aria-haspopup': 'menu',
      'aria-expanded': open,
      'aria-controls': open ? sub.id : undefined,
      'data-state': stateOf(open),
      ...props,
      ref: useRefs(props.ref, node, sub.setTrigger),
      // Some screen readers only send a click.
      onClick: (event: MouseEvent & { currentTarget: HTMLElement }) => {
        props.onClick?.(event)
        if (disabled || event.defaultPrevented) return
        event.currentTarget.focus()
        if (!open) setOpen(true)
      },
      onPointerMove: on(
        props.onPointerMove,
        mouse((event) => {
          if (disabled) return
          enter(event, () => {
            node.current?.focus({ preventScroll: true })
            later()
          })
          if (!event.defaultPrevented) later()
        }),
      ),
      onPointerLeave: on(
        props.onPointerLeave,
        mouse((event) => {
          stop()
          if (!content) {
            leaveTrigger(event)
            if (!event.defaultPrevented) setWay(null)
            return
          }
          const { left, right, top, bottom } = content.getBoundingClientRect()
          const { side } = content.dataset
          const rightward = side === 'right'
          const [near, far] = rightward ? [left, right] : [right, left]
          const own = event.currentTarget.getBoundingClientRect()
          const edge = own.width > 0 || own.height > 0 ? own[rightward ? 'right' : 'left'] : near
          const { clientX: x, clientY: y } = event
          setWay({
            // A little back, so that the point is inside of the area.
            area: [{ x: x + (rightward ? -5 : 5), y }, { x: near, y: top }, { x: far, y: top }, { x: far, y: bottom }, { x: near, y: bottom }],
            side,
            toward: rightward ? x >= edge : x <= edge,
          })
        }),
      ),
      onKeyDown: on(props.onKeyDown, (event: KeyboardEvent<HTMLElement>) => {
        if (disabled || event.target !== event.currentTarget || (typed.current && event.key === ' ')) return
        if (!chosen.test(event.key) && event.key !== (dir === 'rtl' ? 'ArrowLeft' : 'ArrowRight')) return
        setOpen(true)
        content?.focus()
        event.preventDefault()
      }),
    })
    return createElement(popper.Anchor, { asChild: true }, el('div', item))
  })
  const SubPanel = (props: Props) => {
    const { setOpen } = useMenu(name + 'SubContent')
    const { byKey, close, dir } = useRoot(name + 'SubContent')
    const { id, triggerId, trigger } = useSub(name + 'SubContent')
    const node = useRef<HTMLElement>(null)
    return createElement(Panel, {
      id,
      'aria-labelledby': triggerId,
      align: 'start',
      ...props,
      ref: useRefs(props.ref, node),
      side: dir === 'rtl' ? 'left' : 'right',
      dismisses: false,
      onOpen: (event: Event) => {
        if (byKey.current) node.current?.focus()
        event.preventDefault()
      },
      // The focus is already where it should be.
      onCloseAutoFocus: (event: Event) => event.preventDefault(),
      onFocusOutside: on(props.onFocusOutside, (event: FocusOutsideEvent) => event.target !== trigger && setOpen(false)),
      onEscapeKeyDown: on(props.onEscapeKeyDown, (event: Event) => {
        close()
        event.preventDefault()
      }),
      onKeyDown: on(props.onKeyDown, (event: KeyboardEvent<HTMLElement>) => {
        if (!event.currentTarget.contains(event.target as Node) || event.key !== (dir === 'rtl' ? 'ArrowRight' : 'ArrowLeft')) return
        setOpen(false)
        trigger?.focus()
        event.preventDefault()
      }),
    })
  }
  const SubContent = part<Props>(name + 'SubContent', ({ forceMount, ...props }) => {
    const { open } = useMenu(name + 'SubContent')
    const around = useMount(name + 'SubContent')
    return createElement(Presence, { present: forceMount || around || open, children: createElement(SubPanel, props) })
  })
  return { Root, Anchor: popper.Anchor, Portal, Content, Group, Label, Item, CheckboxItem, RadioGroup, RadioItem, ItemIndicator, Separator, Arrow, Sub, SubTrigger, SubContent } as MenuKit
}
