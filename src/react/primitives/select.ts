import {
  type ChangeEvent, createElement, type CSSProperties, Fragment, type FunctionComponent, type KeyboardEvent, type MouseEvent, type PointerEvent as ReactPointerEvent, type ReactElement, type ReactNode, type RefObject, type UIEvent,
  useCallback, useEffect, useLayoutEffect, useRef, useState,
} from 'react'
import { createPortal } from 'react-dom'
import { attribute, type Change, type Direction, el, focused, inOrder, type Of, on, part, type Part, parts, Presence, type Props, useControlled, useDirection, useId, useLast, useRefs } from './base.js'
import type { AutoFocusProps } from './dialogs.js'
import { onReset, useAfterReset, useFieldset, useFirst } from './field.js'
import { type DismissProps, pageOf, Portal, type PortalProps, useLayer, useSent, viewOf } from './layer.js'
import { nextMatch } from './menus.js'
import { useHideOthers, useScrollLock } from './modal.js'
import { type ArrowProps, type PlaceProps, popperKit, sizesFor, splitPlace } from './place.js'
import { useBranches, useGuards, useTrap, withBranches } from './trap.js'
import { VISUALLY_HIDDEN_STYLES } from './visually-hidden.js'

interface Choice {
  value: string
  stopped: boolean
}
interface State {
  value: string | undefined
  setValue: Change<string | undefined>
  /** The value after form.reset(). */
  initial: string | undefined
  open: boolean
  setOpen: Change<boolean>
  dir: Direction
  disabled: boolean
  required: boolean | undefined
  name: string | undefined
  autoComplete: string | undefined
  form: string | undefined
  id: string
  trigger: HTMLElement | null
  setTrigger: (node: HTMLElement | null) => void
  /** Where the text of the chosen item goes, unless the page writes it. */
  label: HTMLElement | null
  setLabel: (node: HTMLElement | null) => void
  written: boolean
  setWritten: (written: boolean) => void
  /** Where the mouse was when it opened the list. */
  pressed: RefObject<{ x: number; y: number } | null>
  stopped: RefObject<boolean>
  choice: Choice | null
  choose: (value: string) => void
  items: Map<HTMLElement, Item>
  options: ReactElement<{ value: string }>[]
  setOptions: (change: (before: ReactElement<{ value: string }>[]) => ReactElement<{ value: string }>[]) => void
}
interface Item {
  node: HTMLElement
  value: string
  disabled: boolean
  text: string
}
type Seen = (node: HTMLElement | null, value: string, disabled: boolean) => void
interface List {
  content: HTMLElement | null
  viewport: HTMLElement | null
  setViewport: (node: HTMLElement | null) => void
  /** The chosen item, or the first one that can be chosen. */
  item: HTMLElement | null
  itemText: HTMLElement | null
  seeItem: Seen
  seeText: Seen
  leave: () => void
  focusItem: () => void
  popper: boolean
  /** How many times it was placed. */
  placed: number
  typed: RefObject<string>
}
interface Box {
  wrapper: HTMLElement | null
  grows: RefObject<boolean>
  onButton: (node: HTMLElement | null) => void
}
const [provide, useSelect] = /* @__PURE__ */ parts<State>('Select')
// null while the list is closed: its items are drawn out of the page, to know the text of the chosen one.
const [provideList, useList] = /* @__PURE__ */ parts<List | null>('SelectContent')
const [provideBox, useBox] = /* @__PURE__ */ parts<Box | null>('SelectContent')
const [provideMount, useMount] = /* @__PURE__ */ parts<true | null>('Select')
const [provideGroup, useGroup] = /* @__PURE__ */ parts<string>('SelectGroup')
const [provideItem, useItem] = /* @__PURE__ */ parts<{ value: string; disabled: boolean; textId: string; checked: boolean; setText: (node: HTMLElement | null) => void }>('SelectItem')
const popper = /* @__PURE__ */ popperKit('Select')

const isEmpty = (value: string | undefined): value is '' | undefined => value === '' || value === undefined
const enabled = (items: State['items']) => inOrder(items.keys()).flatMap((node) => items.get(node) ?? []).filter((item) => !item.disabled)
const between = (value: number, min: number, max: number) => Math.min(max, Math.max(min, value))
const px = (value: string) => Number.parseFloat(value) || 0
const zoomOf = (node: Element) => node.currentCSSZoom || 1
/** The space between the list and the edges of the window. */
const EDGE = 10

export interface SelectSharedProps {
  children?: ReactNode
  open?: boolean | undefined
  defaultOpen?: boolean | undefined
  onOpenChange?(open: boolean): void
  dir?: Direction | undefined
  name?: string | undefined
  autoComplete?: string | undefined
  disabled?: boolean | undefined
  required?: boolean | undefined
  form?: string | undefined
}
export interface SelectProps extends SelectSharedProps {
  value?: string | undefined
  defaultValue?: string | undefined
  onValueChange?(value: string): void
}
type SelectProviderProps = SelectProps
function useRoot({ open: givenOpen, defaultOpen = false, onOpenChange, value: given, defaultValue, onValueChange, dir, name, autoComplete, disabled, required, form }: SelectProps): State {
  const [trigger, setTrigger] = useState<HTMLElement | null>(null)
  const [label, setLabel] = useState<HTMLElement | null>(null)
  const [written, setWritten] = useState(false)
  const [open, setOpen] = useControlled(givenOpen, defaultOpen, onOpenChange)
  const [value, setValue] = useControlled<string | undefined>(given, defaultValue, onValueChange as (value: string | undefined) => void)
  const [choice, setChoice] = useState<Choice | null>(null)
  const [options, setOptions] = useState<State['options']>([])
  const [items] = useState<State['items']>(() => new Map())
  const stopped = useRef(false)
  const initial = useFirst(given, defaultValue)
  const reset = useLast(() => setValue(initial))
  useEffect(() => {
    const owner = form && trigger ? pageOf(trigger).getElementById(form) : (trigger as HTMLButtonElement | null)?.form
    if (owner instanceof HTMLFormElement) return onReset(owner, reset)
  }, [form, trigger, reset])
  const choose = useCallback(
    (value: string) => {
      setChoice({ value, stopped: stopped.current })
      setValue(value)
    },
    [setValue],
  )
  const off = useFieldset(trigger)
  return {
    value, setValue, initial, open, setOpen, dir: useDirection(dir), disabled: disabled || off, required, name, autoComplete, form, id: useId(), trigger, setTrigger, label, setLabel, written, setWritten,
    pressed: useRef(null), stopped, choice, choose, items, options, setOptions,
  }
}
/** Without the hidden <select>, that the page can draw where it wants. */
const SelectProvider: FunctionComponent<SelectProviderProps> = /* @__PURE__ */ part('SelectProvider', ({ children, ...props }) => createElement(popper.Root, null, provide(useRoot(props), provideMount(null, children))))
export const Select: FunctionComponent<SelectProps> = /* @__PURE__ */ part('Select', ({ children, ...props }) => {
  const state = useRoot(props)
  const { trigger, form } = state
  // Before the JavaScript arrives, the form is unknown, and the field already has to be in it.
  const inForm = !trigger || !!form || !!trigger.closest('form')
  return createElement(popper.Root, null, provide(state, provideMount(null, children), inForm && createElement(SelectBubbleInput)))
})

/** Finds by typing. The letters count together until one second passes. */
function useTyping(find: (text: string) => void): [RefObject<string>, (key: string) => void, () => void] {
  const typed = useRef('')
  const timer = useRef(0)
  const type = (text: string) => {
    typed.current = text
    clearTimeout(timer.current)
    if (text) timer.current = window.setTimeout(type, 1000, '')
  }
  useEffect(() => () => clearTimeout(timer.current), [])
  return [
    typed,
    (key) => {
      const text = typed.current + key
      find(text)
      type(text)
    },
    () => type(''),
  ]
}
const isLetter = ({ key, ctrlKey, altKey, metaKey }: KeyboardEvent) => key.length === 1 && !(ctrlKey || altKey || metaKey)

export type SelectTriggerProps = Of<'button'>
export const SelectTrigger: Part<SelectTriggerProps> = /* @__PURE__ */ part('SelectTrigger', ({ disabled: given = false, ...props }) => {
  const { open, setOpen, value, dir, id, required, items, choose, stopped, pressed, setTrigger, ...state } = useSelect('SelectTrigger')
  const disabled = state.disabled || given
  const pointer = useRef('touch')
  const [typed, search, forget] = useTyping((text) => {
    const all = enabled(items)
    const found = nextMatch(all, text, all.find((item) => item.value === value), (item) => item.text)
    if (found) choose(found.value)
  })
  const start = () => {
    if (disabled) return
    setOpen(true)
    forget()
  }
  return createElement(
    popper.Anchor,
    { asChild: true },
    el('button', {
      type: 'button',
      role: 'combobox',
      'aria-controls': open ? id : undefined,
      'aria-expanded': open,
      'aria-required': required,
      'aria-autocomplete': 'none',
      dir,
      'data-state': open ? 'open' : 'closed',
      disabled,
      'data-disabled': attribute(disabled),
      'data-placeholder': attribute(isEmpty(value)),
      ...props,
      ref: useRefs(props.ref, setTrigger as (node: HTMLButtonElement | null) => void),
      onClick: on(props.onClick, (event: MouseEvent<HTMLButtonElement>) => {
        // Safari does not focus a button that is clicked.
        event.currentTarget.focus()
        if (pointer.current !== 'mouse' && !open) start()
      }),
      onPointerDown: on(props.onPointerDown, (event: ReactPointerEvent<HTMLButtonElement>) => {
        pointer.current = event.pointerType
        const target = event.target as HTMLElement
        // The finger that opens the list can go on to an item.
        if (target.hasPointerCapture(event.pointerId)) target.releasePointerCapture(event.pointerId)
        if (event.button || event.ctrlKey || event.pointerType !== 'mouse') return
        start()
        pressed.current = { x: Math.round(event.pageX), y: Math.round(event.pageY) }
        event.preventDefault()
      }),
      onKeyDown: on(props.onKeyDown, (event: KeyboardEvent<HTMLButtonElement>) => {
        const typing = typed.current !== ''
        if (isLetter(event)) {
          stopped.current = event.isPropagationStopped()
          search(event.key)
        }
        if ((typing && event.key === ' ') || !/^( |Enter|ArrowUp|ArrowDown)$/.test(event.key)) return
        start()
        event.preventDefault()
      }),
    }),
  )
})

export interface SelectValueProps extends Omit<Of<'span'>, 'placeholder'> {
  placeholder?: ReactNode
}
export const SelectValue: Part<SelectValueProps> = /* @__PURE__ */ part('SelectValue', ({ className: _class, style: _style, children, placeholder = '', asChild, ...props }) => {
  const { value, setLabel, setWritten } = useSelect('SelectValue')
  const written = children !== undefined
  useLayoutEffect(() => setWritten(written), [written, setWritten])
  const empty = isEmpty(value)
  return el('span', {
    ...props,
    asChild: !empty && asChild,
    ref: useRefs(props.ref, setLabel),
    // A press on the text is a press on the trigger.
    style: { pointerEvents: 'none' },
    children: createElement(Fragment, { key: empty ? 'placeholder' : 'value' }, empty ? placeholder : children),
  })
})
export type SelectIconProps = Of<'span'>
export const SelectIcon: Part<SelectIconProps> = /* @__PURE__ */ part('SelectIcon', ({ children, ...props }) => el('span', { 'aria-hidden': true, ...props, children: children || '▼' }))

export interface SelectPortalProps extends Pick<PortalProps, 'container'> {
  children?: ReactNode
  forceMount?: true | undefined
}
export const SelectPortal: FunctionComponent<SelectPortalProps> = /* @__PURE__ */ part('SelectPortal', ({ forceMount, ...props }) => provideMount(forceMount ?? null, createElement(Portal, { asChild: true, ...props })))

export interface SelectContentProps extends Omit<Of<'div'>, 'dir'>, PlaceProps, Pick<DismissProps, 'onEscapeKeyDown' | 'onPointerDownOutside'>, Pick<AutoFocusProps, 'onCloseAutoFocus'> {
  dir?: string | undefined
  forceMount?: true | undefined
  /** item-aligned: the chosen item over the trigger, as in macOS. popper: next to the trigger. */
  position?: 'item-aligned' | 'popper' | undefined
}
export const SelectContent: Part<SelectContentProps> = /* @__PURE__ */ part('SelectContent', ({ forceMount, ...props }) => {
  const { open } = useSelect('SelectContent')
  const around = useMount('SelectContent')
  const [fragment, setFragment] = useState<DocumentFragment>()
  useLayoutEffect(() => setFragment(new DocumentFragment()), [])
  return createElement(Presence, {
    present: forceMount || around || open,
    children: ({ present }) => (present ? createElement(Panel, props) : createElement(Closed, { fragment, ref: props.ref }, props.children)),
  })
})
const Closed = ({ fragment, children, ref }: Props) => fragment && createPortal(provideList(null, provideBox(null, createElement('div', { ref }, children))), fragment)

/** If the pointer went up on the list, also inside a shadow root. */
function endsIn(content: HTMLElement, event: PointerEvent): boolean {
  if (event.composedPath().includes(content)) return true
  let hit: Element | null = null
  for (let root: DocumentOrShadowRoot | null | undefined = pageOf(content); root; root = hit?.shadowRoot) {
    const next = root.elementFromPoint(event.clientX, event.clientY)
    if (!next || next === hit) return false
    if (content.contains(next)) return true
    hit = next
  }
  return false
}
const Panel = ({ position = 'item-aligned', onCloseAutoFocus, onEscapeKeyDown, onPointerDownOutside, ...all }: Props) => {
  const { value, open, setOpen, dir, id, trigger, pressed, items } = useSelect('SelectContent')
  const [place, props] = splitPlace(all)
  const aligned = position !== 'popper'
  const box = useRef<HTMLElement>(null)
  const [content, setContent] = useState<HTMLElement | null>(null)
  const [viewport, setViewport] = useState<HTMLElement | null>(null)
  const [item, setItem] = useState<HTMLElement | null>(null)
  const [itemText, setItemText] = useState<HTMLElement | null>(null)
  const [placed, setPlaced] = useState(0)
  const found = useRef({ item: false, text: false, valid: false }).current
  const [sent, aroundSent] = useSent()
  const branches = useBranches()
  useGuards(content)
  useHideOthers(box, sent, placed > 0)

  const focusFirst = (nodes: (HTMLElement | null)[]) => {
    const all = inOrder(items.keys())
    const before = content && focused(content)
    for (const node of nodes) {
      if (!node) continue
      if (node === before) return
      node.scrollIntoView({ block: 'nearest' })
      // To the end, with the padding of the list.
      if (viewport && node === all[0]) viewport.scrollTop = 0
      if (viewport && all.length > 1 && node === all.at(-1)) viewport.scrollTop = viewport.scrollHeight
      node.focus()
      if (focused(node) !== before) return
    }
  }
  const focusItem = useLast(() => focusFirst([item, content]))
  const ready = placed > 0
  // Again when one of them changes.
  useEffect(() => {
    if (ready) focusItem()
  }, [ready, item, content, viewport, focusItem])

  // The press that opened the list ends in an item, that is chosen, or out of the list, that closes.
  useEffect(() => {
    if (!content || !pressed.current) return
    const end = new AbortController()
    let moved = 0
    const move = ({ pageX, pageY }: PointerEvent) => {
      const { x = 0, y = 0 } = pressed.current ?? {}
      moved = Math.max(Math.abs(Math.round(pageX) - x), Math.abs(Math.round(pageY) - y))
    }
    const up = (event: PointerEvent) => {
      if (moved <= 10) event.preventDefault()
      else if (!event.composedPath().includes(content)) setOpen(false)
      end.abort()
      pressed.current = null
    }
    for (const page of new Set([pageOf(content), pageOf(trigger)])) {
      page.addEventListener('pointermove', move, { signal: end.signal })
      page.addEventListener('pointerup', up, { capture: true, signal: end.signal })
    }
    return () => end.abort()
  }, [content, trigger, pressed, setOpen])
  useEffect(() => {
    const view = viewOf(content)
    const close = () => setOpen(false)
    view.addEventListener('blur', close)
    view.addEventListener('resize', close)
    return () => {
      view.removeEventListener('blur', close)
      view.removeEventListener('resize', close)
    }
  }, [content, setOpen])

  // A press outside closes when it ends, so that what is under it does not get the click.
  const waiting = useRef<AbortController>(null)
  const inside = useRef<number>(null)
  useEffect(() => () => waiting.current?.abort(), [])
  useEffect(() => {
    if (!content) return
    const up = (event: PointerEvent) => void (inside.current = endsIn(content, event) ? event.pointerId : null)
    const page = pageOf(content)
    page.addEventListener('pointerup', up, true)
    return () => page.removeEventListener('pointerup', up, true)
  }, [content])
  const pressOutside: DismissProps['onPointerDownOutside'] = (event) => {
    const down = event.detail.originalEvent
    if (!content || down.button) return
    if (down.pointerType === 'touch' || down.pointerType === 'pen') {
      if (inside.current === down.pointerId) event.preventDefault()
      return
    }
    event.preventDefault()
    waiting.current?.abort()
    const end = new AbortController()
    waiting.current = end
    const options = { capture: true, signal: end.signal }
    const page = pageOf(content)
    page.addEventListener(
      'pointerup',
      (up) => {
        if (up.pointerId !== down.pointerId) return
        end.abort()
        if (endsIn(content, up)) up.preventDefault()
        else setOpen(false)
      },
      options,
    )
    page.addEventListener('pointercancel', (cancel) => cancel.pointerId === down.pointerId && end.abort(), options)
  }

  const [typed, search] = useTyping((text) => {
    const all = enabled(items)
    const now = content && focused(content)
    const next = nextMatch(all, text, all.find((item) => item.node === now), (item) => item.text)
    // Outside of the event, so that the letter does not go to what gets the focus.
    if (next) setTimeout(() => next.node.focus())
  })
  const list: List = {
    content,
    viewport,
    setViewport,
    item,
    itemText,
    // Each one tells when it enters, the text before its item.
    seeItem: (node, own, disabled) => {
      const first = !found.item
      const valid = !found.valid && !disabled
      found.item = true
      if (own === value || valid || first) setItem(node)
      if (valid) found.valid = true
    },
    seeText: (node, own, disabled) => {
      if (!node) return
      if (own === value || (!found.valid && !disabled) || !found.text) setItemText(node)
      found.text = true
    },
    leave: useLast(() => content?.focus()),
    focusItem,
    popper: !aligned,
    placed,
    typed,
  }
  const [layer, aroundLayer] = useLayer(
    content,
    { block: true, onEscapeKeyDown, onPointerDownOutside: on(onPointerDownOutside, pressOutside), onFocusOutside: (event) => event.preventDefault(), onDismiss: () => setOpen(false) },
    {
      role: 'listbox',
      id,
      'data-state': open ? 'open' : 'closed',
      dir,
      onContextMenu: (event: MouseEvent) => event.preventDefault(),
      ...useScrollLock(() => [box.current, ...branches.nodes]),
      ...props,
      ...(!aligned && place),
      onPlaced: () => setPlaced((times) => times + 1),
      style: { display: 'flex', flexDirection: 'column', outline: 'none', ...props.style },
      onKeyDown: on(props.onKeyDown, (event: KeyboardEvent<HTMLElement>) => {
        const { key } = event
        if (key === 'Tab') event.preventDefault()
        if (isLetter(event)) search(key)
        if (!/^(ArrowUp|ArrowDown|Home|End)$/.test(key)) return
        event.preventDefault()
        const nodes = enabled(items).map(({ node }) => node)
        if (key === 'ArrowUp' || key === 'End') nodes.reverse()
        const next = /^Arrow/.test(key) ? nodes.slice(nodes.indexOf(event.target as HTMLElement) + 1) : nodes
        setTimeout(() => focusFirst(next))
      }),
    },
  )
  const [trap, aroundTrap] = useTrap(
    content,
    {
      trapped: open,
      branches: branches.nodes,
      onOpen: (event) => event.preventDefault(),
      onClose: on(onCloseAutoFocus, (event) => {
        trigger?.focus({ preventScroll: true })
        event.preventDefault()
      }),
    },
    layer,
  )
  return aroundSent(withBranches(branches, provideList(list, provideBox(null, aroundTrap(aroundLayer(createElement(aligned ? Aligned : Popped, { ...trap, ref: useRefs(trap.ref, box, setContent) })))))))
}
const Popped = ({ align = 'start', collisionPadding = EDGE, ...props }: Props) => createElement(popper.Content, { ...props, align, collisionPadding, style: { boxSizing: 'border-box', ...props.style, ...sizesFor('select') } })

/** The chosen item over the value of the trigger. */
const Aligned = ({ onPlaced, ...props }: Props) => {
  const { trigger, label, dir, items } = useSelect('SelectContent')
  const { viewport, item, itemText, focusItem } = useList('SelectContent') as List
  const [wrapper, setWrapper] = useState<HTMLElement | null>(null)
  const [content, setContent] = useState<HTMLElement | null>(null)
  const [zIndex, setZIndex] = useState<string>()
  const grows = useRef(false)
  const waits = useRef(true)
  const position = useLast(() => {
    if (!trigger || !label || !wrapper || !content || !viewport) return
    const view = viewOf(content)
    // The browser measures with the zoom of the CSS, and the styles are without it.
    const zoom = zoomOf(wrapper)
    const width = view.innerWidth / zoom
    const height = view.innerHeight / zoom - EDGE * 2
    const at = trigger.getBoundingClientRect()
    const box = content.getBoundingClientRect()
    const rtl = dir === 'rtl'
    const { style } = wrapper
    /** From the side where the text starts. */
    const startOf = (rect: DOMRect) => (rtl ? width - rect.right / zoom : rect.left / zoom)
    const setStart = (start: number) => {
      const min = at.width / zoom + startOf(at) - start
      style.minWidth = min + 'px'
      style[rtl ? 'right' : 'left'] = between(start, EDGE, Math.max(EDGE, width - EDGE - Math.max(min, box.width / zoom))) + 'px'
    }
    const end = () => {
      style.margin = `${EDGE}px 0`
      style.maxHeight = height + 'px'
      onPlaced()
    }
    const all = inOrder(items.keys())
    if (!item || !itemText) {
      if (all.length) return
      setStart(startOf(at))
      Object.assign(style, { bottom: '', top: between(at.top / zoom - EDGE, 0, Math.max(0, height - box.height / zoom)) + 'px', height: '', minHeight: '' })
      return end()
    }
    setStart(startOf(label.getBoundingClientRect()) - (startOf(itemText.getBoundingClientRect()) - startOf(box)))

    const outer = view.getComputedStyle(content)
    const inner = view.getComputedStyle(viewport)
    const [above, below] = [px(outer.borderTopWidth) + px(outer.paddingTop), px(outer.borderBottomWidth) + px(outer.paddingBottom)]
    const full = above + viewport.scrollHeight + below
    const half = item.offsetHeight / 2
    // From the top to the middle of the trigger, and to the middle of the item in the list.
    const toTrigger = (at.top + at.height / 2) / zoom - EDGE
    const toItem = above + item.offsetTop + half
    if (toItem <= toTrigger) {
      const rest = content.clientHeight - viewport.offsetTop - viewport.offsetHeight
      const last = item === all.at(-1) ? px(inner.paddingBottom) : 0
      Object.assign(style, { top: '', bottom: '0px', height: toItem + Math.max(height - toTrigger, half + last + rest + px(outer.borderBottomWidth)) + 'px' })
    } else {
      const first = item === all[0] ? px(inner.paddingTop) : 0
      Object.assign(style, { bottom: '', top: '0px', height: Math.max(toTrigger, px(outer.borderTopWidth) + viewport.offsetTop + first + half) + full - toItem + 'px' })
      viewport.scrollTop = toItem - toTrigger + viewport.offsetTop
    }
    style.minHeight = Math.min(item.offsetHeight * 5, full) + 'px'
    end()
    requestAnimationFrame(() => void (grows.current = true))
  })
  // Again when one of them changes.
  useLayoutEffect(position, [position, trigger, label, wrapper, content, viewport, item, itemText, dir])
  useLayoutEffect(() => {
    if (content) setZIndex(viewOf(content).getComputedStyle(content).zIndex)
  }, [content])
  // The button that scrolls takes space of the list, that has to be placed again.
  const onButton = useCallback(
    (node: HTMLElement | null) => {
      if (!node || !waits.current) return
      position()
      focusItem()
      waits.current = false
    },
    [position, focusItem],
  )
  return provideBox(
    { wrapper, grows, onButton },
    createElement(
      'div',
      { ref: setWrapper, style: { display: 'flex', flexDirection: 'column', position: 'fixed', zIndex } },
      el('div', { ...props, ref: useRefs(props.ref, setContent), style: { boxSizing: 'border-box', maxHeight: '100%', ...props.style } }),
    ),
  )
}

export interface SelectViewportProps extends Of<'div'> {
  /** For the Content-Security-Policy. */
  nonce?: string | undefined
}
const css = '[data-radix-select-viewport]{scrollbar-width:none;-ms-overflow-style:none;-webkit-overflow-scrolling:touch;}[data-radix-select-viewport]::-webkit-scrollbar{display:none}'
export const SelectViewport: Part<SelectViewportProps> = /* @__PURE__ */ part('SelectViewport', ({ nonce, ...props }) => {
  const list = useList('SelectViewport')
  const box = useBox('SelectViewport')
  const before = useRef(0)
  const view = el('div', {
    'data-radix-select-viewport': '',
    role: 'presentation',
    ...props,
    ref: useRefs(props.ref, list?.setViewport),
    // relative: offsetTop of the items is from here.
    style: { position: 'relative', flex: 1, overflowX: 'hidden', overflowY: 'auto', ...props.style },
    onScroll: on(props.onScroll, ({ currentTarget: viewport }: UIEvent<HTMLElement>) => {
      const by = Math.abs(before.current - viewport.scrollTop)
      const wrapper = box?.wrapper
      if (wrapper && box.grows.current && by > 0) {
        // The list grows, up to the window, before it scrolls.
        const { style } = wrapper
        const most = viewOf(wrapper).innerHeight / zoomOf(wrapper) - EDGE * 2
        const now = Math.max(Number.parseFloat(style.minHeight), Number.parseFloat(style.height))
        if (now < most) {
          style.height = Math.min(most, now + by) + 'px'
          if (style.bottom === '0px') {
            viewport.scrollTop = Math.max(0, now + by - most)
            style.justifyContent = 'flex-end'
          }
        }
      }
      before.current = viewport.scrollTop
    }),
  })
  return createElement(Fragment, null, createElement('style', { dangerouslySetInnerHTML: { __html: css }, nonce }), view)
})

export type SelectGroupProps = Of<'div'>
export const SelectGroup: Part<SelectGroupProps> = /* @__PURE__ */ part('SelectGroup', (props) => {
  const id = useId()
  return provideGroup(id, el('div', { role: 'group', 'aria-labelledby': id, ...props }))
})
export type SelectLabelProps = Of<'div'>
export const SelectLabel: Part<SelectLabelProps> = /* @__PURE__ */ part('SelectLabel', (props) => el('div', { id: useGroup('SelectLabel'), ...props }))

export interface SelectItemProps extends Of<'div'> {
  value: string
  disabled?: boolean | undefined
  /** What the search by typing reads, when it is not the text of the item. */
  textValue?: string | undefined
}
export const SelectItem: Part<SelectItemProps> = /* @__PURE__ */ part('SelectItem', ({ value, disabled: given = false, textValue = '', ...props }) => {
  const { items, stopped, choose, setOpen, ...state } = useSelect('SelectItem')
  const list = useList('SelectItem')
  const disabled = given || state.disabled
  const checked = state.value === value
  const [lit, light] = useState(false)
  const textId = useId()
  const node = useRef<HTMLDivElement>(null)
  const text = useRef('')
  const pointer = useRef('touch')
  const see = useLast((element: HTMLElement | null) => list?.seeItem(element, value, disabled))
  const setText = useCallback((element: HTMLElement | null) => void (text.current ||= (element?.textContent ?? '').trim()), [])
  useEffect(() => {
    const element = node.current
    if (!element) return
    items.set(element, { node: element, value, disabled, text: textValue || text.current })
    return () => void items.delete(element)
  })
  const select = (event: { isPropagationStopped(): boolean }) => {
    stopped.current = event.isPropagationStopped()
    choose(value)
    setOpen(false)
  }
  return provideItem(
    { value, disabled, textId, checked, setText },
    el('div', {
      role: 'option',
      'aria-labelledby': textId,
      'data-highlighted': attribute(lit),
      'aria-selected': checked && lit,
      'data-state': checked ? 'checked' : 'unchecked',
      'aria-disabled': disabled || undefined,
      'data-disabled': attribute(disabled),
      tabIndex: disabled ? undefined : -1,
      ...props,
      ref: useRefs(props.ref, node, see as (node: HTMLElement | null) => void),
      onFocus: on(props.onFocus, () => light(true)),
      onBlur: on(props.onBlur, () => light(false)),
      onClick: on(props.onClick, (event: MouseEvent) => {
        if (!disabled && pointer.current !== 'mouse') select(event)
      }),
      // The press that opened the list may end here.
      onPointerUp: on(props.onPointerUp, (event: ReactPointerEvent) => {
        if (!disabled && pointer.current === 'mouse') select(event)
      }),
      onPointerDown: on(props.onPointerDown, (event: ReactPointerEvent) => void (pointer.current = event.pointerType)),
      onPointerMove: on(props.onPointerMove, (event: ReactPointerEvent<HTMLDivElement>) => {
        pointer.current = event.pointerType
        if (disabled) list?.leave()
        else if (event.pointerType === 'mouse') event.currentTarget.focus({ preventScroll: true })
      }),
      onPointerLeave: on(props.onPointerLeave, (event: ReactPointerEvent<HTMLDivElement>) => {
        if (event.currentTarget === focused(event.currentTarget)) list?.leave()
      }),
      onKeyDown: on(props.onKeyDown, (event: KeyboardEvent<HTMLDivElement>) => {
        if (disabled || event.target !== event.currentTarget || (event.key === ' ' && list?.typed.current)) return
        if (event.key === ' ' || event.key === 'Enter') select(event)
        // The page does not scroll.
        if (event.key === ' ') event.preventDefault()
      }),
    }),
  )
})
export type SelectItemTextProps = Of<'span'>
/** Its content is also the one of SelectValue. */
export const SelectItemText: Part<SelectItemTextProps> = /* @__PURE__ */ part('SelectItemText', ({ className: _class, style: _style, ...props }) => {
  const { value: chosen, label, written, setOptions } = useSelect('SelectItemText')
  const list = useList('SelectItemText')
  const { value, disabled, textId, checked, setText } = useItem('SelectItemText')
  const [node, setNode] = useState<HTMLElement | null>(null)
  const see = useLast((element: HTMLElement | null) => list?.seeText(element, value, disabled))
  const text = node?.textContent
  useLayoutEffect(() => {
    const option = createElement('option', { key: value, value, disabled }, text)
    setOptions((all) => [...all, option])
    return () => setOptions((all) => all.filter((other) => other !== option))
  }, [value, disabled, text, setOptions])
  return createElement(
    Fragment,
    null,
    el('span', { id: textId, ...props, ref: useRefs(props.ref, setNode, setText, see as (node: HTMLElement | null) => void) }),
    checked && label && !written && !isEmpty(chosen) ? createPortal(props.children, label) : null,
  )
})
export type SelectItemIndicatorProps = Of<'span'>
export const SelectItemIndicator: Part<SelectItemIndicatorProps> = /* @__PURE__ */ part('SelectItemIndicator', (props) => (useItem('SelectItemIndicator').checked ? el('span', { 'aria-hidden': true, ...props }) : null))

/** If there is more of the list on that side. */
function useMore(list: List | null, up: boolean): boolean {
  const { items } = useSelect('SelectScrollButton')
  const [more, setMore] = useState(false)
  const height = useRef(0)
  const { viewport = null, placed = 0 } = list ?? {}
  // Again when the list is placed again.
  useLayoutEffect(() => {
    if (!viewport || !placed) return
    let before = false
    const look = () => {
      const now = up ? viewport.scrollTop > 0 : Math.ceil(viewport.scrollTop) < viewport.scrollHeight - viewport.clientHeight
      if (now && !before) height.current = viewport.getBoundingClientRect().height
      before = now
      setMore(now)
    }
    look()
    viewport.addEventListener('scroll', look)
    return () => viewport.removeEventListener('scroll', look)
  }, [viewport, placed, up])
  // The button that enters must not cover the focused item.
  useLayoutEffect(() => {
    const item = more && viewport ? focused(viewport) : null
    if (!viewport || !item || !items.has(item as HTMLElement)) return
    const { bottom } = item.getBoundingClientRect()
    const box = viewport.getBoundingClientRect()
    if (bottom > box.bottom && bottom < box.top + height.current + 1) item.scrollIntoView({ block: 'nearest' })
  }, [more, viewport, items])
  return more
}
const scrollButton = (name: string, up: boolean): Part<Of<'div'>> =>
  part(name, (props) => {
    const list = useList(name)
    const box = useBox(name)
    const ref = useRefs(props.ref, box?.onButton)
    return useMore(list, up) ? createElement(ScrollButton, { ...props, ref, list, up }) : null
  })
const ScrollButton = ({ list, up, ...props }: Props) => {
  const timer = useRef(0)
  const stop = () => {
    clearInterval(timer.current)
    timer.current = 0
  }
  useEffect(() => () => clearInterval(timer.current), [])
  const scroll = useLast(() => {
    const { viewport, item } = list as List
    if (viewport && item) viewport.scrollTop += up ? -item.offsetHeight : item.offsetHeight
  })
  const start = () => void (timer.current ||= window.setInterval(scroll, 50))
  return el('div', {
    'aria-hidden': true,
    ...props,
    style: { flexShrink: 0, ...props.style },
    onPointerDown: on(props.onPointerDown, start),
    onPointerMove: on(props.onPointerMove, () => {
      list.leave()
      start()
    }),
    onPointerLeave: on(props.onPointerLeave, stop),
  })
}
export type SelectScrollUpButtonProps = Of<'div'>
export const SelectScrollUpButton: Part<SelectScrollUpButtonProps> = /* @__PURE__ */ scrollButton('SelectScrollUpButton', true)
export type SelectScrollDownButtonProps = Of<'div'>
export const SelectScrollDownButton: Part<SelectScrollDownButtonProps> = /* @__PURE__ */ scrollButton('SelectScrollDownButton', false)

export type SelectSeparatorProps = Of<'div'>
export const SelectSeparator: Part<SelectSeparatorProps> = /* @__PURE__ */ part('SelectSeparator', (props) => el('div', { 'aria-hidden': true, ...props }))
export type SelectArrowProps = ArrowProps
export const SelectArrow: Part<SelectArrowProps> = /* @__PURE__ */ part('SelectArrow', (props) => (useList('SelectArrow')?.popper ? createElement(popper.Arrow, props) : null))

type SelectBubbleInputProps = Omit<Of<'select'>, 'value'>
/** A <select> that nobody sees: it sends the value with the form, and the browser fills and validates it. */
const SelectBubbleInput: Part<SelectBubbleInputProps> = /* @__PURE__ */ part('SelectBubbleInput', ({ ref, style, ...props }) => {
  const { value: given, setValue, initial = '', required, disabled, name, autoComplete, form, choice, options } = useSelect('SelectBubbleInput')
  const value = given ?? ''
  const [select, setSelect] = useState<HTMLSelectElement | null>(null)
  const before = useRef(value)
  const seen = useRef(choice)
  const quiet = useRef(false)
  const node = useRef<HTMLSelectElement>(null)
  useEffect(() => {
    const owner = select?.form
    if (owner)
      return onReset(owner, () => {
        for (const option of select.options) option.defaultSelected = option.value === initial
      })
  }, [select, initial])
  useAfterReset(
    select,
    form,
    useLast(() => {
      if (select) select.value = value
    }),
  )
  useEffect(() => {
    // Not the state: with other options it is a new element, and the event has to come from that one.
    const select = node.current
    if (!select) return
    const changed = before.current !== value
    before.current = value
    const fresh = choice !== seen.current ? choice : null
    seen.current = choice
    // The setter of the browser. The one of the element belongs to React, which would not see the change.
    const set = (next: string) => Object.getOwnPropertyDescriptor(viewOf(select).HTMLSelectElement.prototype, 'value')?.set?.call(select, next)
    const send = (bubbles: boolean) => select.dispatchEvent(new Event('change', { bubbles }))
    if (changed) {
      set(value)
      send(!!fresh && !fresh.stopped)
    } else if (fresh && fresh.value !== value && !fresh.stopped) {
      // The page did not accept the change, or not yet. The form still hears what was chosen.
      quiet.current = true
      try {
        set(fresh.value)
        send(true)
      } finally {
        quiet.current = false
        set(value)
      }
    }
  }, [value, choice])
  return el('select', {
    // Its options change with the list, and with them what the browser has chosen.
    key: options.map((option) => option.props.value).join(';'),
    'aria-hidden': true,
    required,
    tabIndex: -1,
    name,
    autoComplete,
    disabled,
    form,
    // The browser filled it in.
    onChange: (event: ChangeEvent<HTMLSelectElement>) => {
      if (!quiet.current) setValue(event.target.value)
    },
    ...props,
    style: { ...VISUALLY_HIDDEN_STYLES, ...style } as CSSProperties,
    ref: useRefs(ref, node, setSelect),
    defaultValue: value,
    children:
      options.length === 0 && value !== undefined && value !== ''
        ? [createElement('option', { key: value, value }, value)]
        : [isEmpty(given) && !options.some((option) => option.props.value === '') ? createElement('option', { key: '', value: '' }) : null, options],
  })
})

export {
  Select as Root,
  SelectArrow as Arrow,
  SelectBubbleInput as unstable_BubbleInput,
  SelectBubbleInput as unstable_SelectBubbleInput,
  SelectContent as Content,
  SelectGroup as Group,
  SelectIcon as Icon,
  SelectItem as Item,
  SelectItemIndicator as ItemIndicator,
  SelectItemText as ItemText,
  SelectLabel as Label,
  SelectPortal as Portal,
  SelectProvider as unstable_Provider,
  SelectProvider as unstable_SelectProvider,
  SelectScrollDownButton as ScrollDownButton,
  SelectScrollUpButton as ScrollUpButton,
  SelectSeparator as Separator,
  SelectTrigger as Trigger,
  SelectValue as Value,
  SelectViewport as Viewport,
}
export type { SelectBubbleInputProps as unstable_SelectBubbleInputProps, SelectProviderProps as unstable_SelectProviderProps }
