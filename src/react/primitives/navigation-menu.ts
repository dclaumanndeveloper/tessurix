import { createContext, createElement, Fragment, type KeyboardEvent, type PointerEvent, type ReactElement, type ReactNode, type RefObject, useCallback, useContext, useEffect, useLayoutEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { attribute, createSlottable, type Direction, el, flush, focused, inOrder, type Of, on, type Orientation, part, type Part, parts, Presence, type Props, useControlled, useDirection, useId, useLast, useRefs } from './base.js'
import { type DismissProps, type FocusOutsideEvent, type PointerDownOutsideEvent, useLayer, viewOf } from './layer.js'
import { canTab, focusOne, stopsAfter, tabStops } from './trap.js'
import { VisuallyHidden } from './visually-hidden.js'

type Node = HTMLElement | null
interface State {
  /** Not one inside of the content of another. */
  main: boolean
  nav: Node
  id: string
  value: string
  before: string
  dir: Direction
  orientation: Orientation
  viewport: Node
  setViewport: (node: Node) => void
  /** Around the list. The indicator goes there. */
  track: Node
  setTrack: (node: Node) => void
  triggers: Map<HTMLElement, string>
  views: Views
  enter: (value: string) => void
  leave: () => void
  stay: () => void
  out: () => void
  select: (value: string) => void
  close: () => void
}
const [provide, useMenu] = /* @__PURE__ */ parts<State>('NavigationMenu')

/** The contents that go to the viewport. Each change there does not draw the rest of the menu again. */
interface Views {
  items: Map<string, Props>
  tell: () => void
}
function useMenuState(value: string): Pick<State, 'id' | 'before' | 'viewport' | 'setViewport' | 'track' | 'setTrack' | 'triggers' | 'views'> {
  const [viewport, setViewport] = useState<Node>(null)
  const [track, setTrack] = useState<Node>(null)
  const [last, setLast] = useState([value, value] as const)
  if (last[0] !== value) setLast([value, last[0]])
  const [own] = useState(() => ({ triggers: new Map<HTMLElement, string>(), views: { items: new Map(), tell: () => {} } as Views }))
  return { id: useId(), before: last[0] === value ? last[1] : last[0], viewport, setViewport, track, setTrack, ...own }
}
const nothing = () => {}

export interface NavigationMenuProps extends Omit<Of<'nav'>, 'dir' | 'defaultValue'> {
  /** The item that is open. Empty: none. */
  value?: string | undefined
  defaultValue?: string | undefined
  onValueChange?(value: string): void
  dir?: Direction | undefined
  orientation?: Orientation | undefined
  delayDuration?: number | undefined
  /** After one was open, the next one opens at once during this time. */
  skipDelayDuration?: number | undefined
  /** manual: only a click opens it. */
  activationMode?: 'automatic' | 'manual' | undefined
}
const [provideMode, useMode] = /* @__PURE__ */ parts<'automatic' | 'manual'>('NavigationMenu')
export const NavigationMenu: Part<NavigationMenuProps> = /* @__PURE__ */ part(
  'NavigationMenu',
  ({ value: given, onValueChange, defaultValue = '', delayDuration = 200, skipDelayDuration = 300, orientation = 'horizontal', dir, activationMode = 'automatic', ...props }) => {
    const [nav, setNav] = useState<Node>(null)
    const direction = useDirection(dir)
    const timers = useRef({ open: 0, close: 0, skip: 0, waits: true })
    const [value, set] = useControlled(given, defaultValue, (next: string) => {
      const now = timers.current
      clearTimeout(now.skip)
      if (!next) now.skip = window.setTimeout(() => void (now.waits = true), skipDelayDuration)
      else if (skipDelayDuration > 0) now.waits = false
      onValueChange?.(next)
    })
    useEffect(() => {
      const now = timers.current
      return () => {
        clearTimeout(now.open)
        clearTimeout(now.close)
        clearTimeout(now.skip)
      }
    }, [])
    const go = (next: string) => {
      clearTimeout(timers.current.close)
      set(next)
    }
    const later = () => {
      clearTimeout(timers.current.close)
      timers.current.close = window.setTimeout(set, 150, '')
    }
    const automatic = activationMode === 'automatic'
    const state = useMenuState(value)
    const menu: State = {
      ...state,
      main: true,
      nav,
      value,
      dir: direction,
      orientation,
      enter: (next) => {
        if (!automatic) return
        const now = timers.current
        clearTimeout(now.open)
        if (!now.waits) go(next)
        else if (value === next) clearTimeout(now.close)
        else now.open = window.setTimeout(go, delayDuration, next)
      },
      leave: () => {
        if (!automatic) return
        clearTimeout(timers.current.open)
        later()
      },
      stay: () => automatic && clearTimeout(timers.current.close),
      out: () => automatic && later(),
      select: (next) => set((now) => (now === next ? '' : next)),
      close: () => set(''),
    }
    return provide(menu, provideMode(activationMode, el('nav', { 'aria-label': 'Main', 'data-orientation': orientation, dir: direction, ...props, ref: useRefs(props.ref, setNav) })))
  },
)
export interface NavigationMenuSubProps extends Omit<Of<'div'>, 'defaultValue'> {
  value?: string | undefined
  defaultValue?: string | undefined
  onValueChange?(value: string): void
  orientation?: Orientation | undefined
  activationMode?: 'automatic' | 'manual' | undefined
  /** A click in the open one leaves it open. */
  disableToggle?: boolean | undefined
}
export const NavigationMenuSub: Part<NavigationMenuSubProps> = /* @__PURE__ */ part('NavigationMenuSub', ({ value: given, onValueChange, defaultValue = '', orientation = 'horizontal', activationMode, disableToggle = true, ...props }) => {
  const { nav, dir } = useMenu('NavigationMenuSub')
  const around = useMode('NavigationMenuSub')
  const mode = activationMode ?? around
  const [value, set] = useControlled(given, defaultValue, onValueChange)
  const state = useMenuState(value)
  const menu: State = {
    ...state,
    main: false,
    nav,
    value,
    dir,
    orientation,
    enter: (next) => mode === 'automatic' && set(next),
    leave: nothing,
    stay: nothing,
    out: nothing,
    select: (next) => set((now) => (disableToggle || now !== next ? next : '')),
    close: () => set(''),
  }
  return provide(menu, provideMode(mode, el('div', { 'data-orientation': orientation, ...props })))
})

// ---------- The arrows ----------
const Stops = /* @__PURE__ */ createContext<Set<HTMLElement> | null>(null)
const useStops = () => useState(() => new Set<HTMLElement>())[0]
function useStop(props: Props): Props {
  const stops = useContext(Stops)
  const { dir } = useMenu('NavigationMenuTrigger')
  const join = useCallback(
    (node: Node) => {
      if (!node) return
      stops?.add(node)
      return () => void stops?.delete(node)
    },
    [stops],
  )
  return {
    'data-radix-collection-item': '',
    ...props,
    ref: useRefs(props.ref, join),
    onKeyDown: on(props.onKeyDown, (event: KeyboardEvent<HTMLElement>) => {
      const arrow = /^Arrow/.test(event.key)
      if (!arrow && event.key !== 'Home' && event.key !== 'End') return
      let all = inOrder(stops ?? [])
      if ([dir === 'rtl' ? 'ArrowRight' : 'ArrowLeft', 'ArrowUp', 'End'].includes(event.key)) all.reverse()
      if (arrow) all = all.slice(all.indexOf(event.currentTarget) + 1)
      // React may still have something to draw.
      setTimeout(focusOne, 0, all)
      event.preventDefault()
    }),
  }
}

export type NavigationMenuListProps = Of<'ul'>
export const NavigationMenuList: Part<NavigationMenuListProps> = /* @__PURE__ */ part('NavigationMenuList', (props) => {
  const { main, orientation, dir, setTrack } = useMenu('NavigationMenuList')
  const stops = useStops()
  const list = el('ul', { ...(main && { dir }), 'data-orientation': orientation, ...props })
  return createElement('div', { style: { position: 'relative' }, ref: setTrack }, main ? createElement(Stops.Provider, { value: stops }, list) : list)
})
interface Item {
  value: string
  trigger: RefObject<HTMLElement | null>
  content: RefObject<HTMLElement | null>
  /** Next to the trigger: with the content in another place of the page, Tab still goes from one to the other. */
  bridge: RefObject<HTMLElement | null>
  escaped: RefObject<boolean>
  stops: boolean
  goIn: (last?: boolean) => void
  goOut: () => void
  look: () => void
}
const [provideItem, useItem] = /* @__PURE__ */ parts<Item>('NavigationMenuItem')
export interface NavigationMenuItemProps extends Of<'li'> {
  value?: string | undefined
}
export const NavigationMenuItem: Part<NavigationMenuItemProps> = /* @__PURE__ */ part('NavigationMenuItem', ({ value, ...props }) => {
  const auto = useId()
  const trigger = useRef<HTMLElement>(null)
  const content = useRef<HTMLElement>(null)
  const bridge = useRef<HTMLElement>(null)
  const escaped = useRef(false)
  const undo = useRef<() => void>(null)
  const [stops, setStops] = useState(true)
  const [actions] = useState(() => ({
    goIn: (last = false) => {
      if (!content.current) return
      undo.current?.()
      undo.current = null
      const all = tabStops(content.current)
      focusOne(last ? all.reverse() : all)
    },
    // Who left it with Tab does not go through all of it again.
    goOut: () => {
      const all = [...(content.current?.querySelectorAll<HTMLElement>('*') ?? [])].filter(canTab)
      if (!all.length) return
      const before = all.map((node) => node.getAttribute('tabindex'))
      for (const node of all) node.tabIndex = -1
      undo.current = () => {
        for (const [i, node] of all.entries()) {
          const own = before[i]
          if (own) node.setAttribute('tabindex', own)
          else node.removeAttribute('tabindex')
        }
      }
    },
    look: () => content.current && setStops(!!undo.current || tabStops(content.current).length > 0),
  }))
  return provideItem({ value: value || auto, trigger, content, bridge, escaped, stops, ...actions }, el('li', props))
})
const mouse =
  (run: () => void) =>
  (event: PointerEvent): void => {
    if (event.pointerType === 'mouse') run()
  }
const openness = (is: boolean) => (is ? 'open' : 'closed')
const idOf = (id: string, kind: 'trigger' | 'content', value: string) => `${id}-${kind}-${value}`

export type NavigationMenuTriggerProps = Of<'button'>
export const NavigationMenuTrigger: Part<NavigationMenuTriggerProps> = /* @__PURE__ */ part('NavigationMenuTrigger', ({ disabled, ...props }) => {
  const menu = useMenu('NavigationMenuTrigger')
  const item = useItem('NavigationMenuTrigger')
  const { triggers } = menu
  const { value, trigger, content, escaped } = item
  const open = value === menu.value
  const contentId = idOf(menu.id, 'content', value)
  const entered = useRef(false)
  const closed = useRef(false)
  const join = useCallback(
    (node: Node) => {
      if (!node) return
      triggers.set(node, value)
      return () => void triggers.delete(node)
    },
    [triggers, value],
  )
  const button = el(
    'button',
    useStop({
      id: idOf(menu.id, 'trigger', value),
      disabled,
      'data-disabled': attribute(disabled),
      'data-state': openness(open),
      'aria-expanded': open,
      'aria-controls': open ? contentId : undefined,
      ...props,
      ref: useRefs(props.ref, trigger, join),
      onPointerEnter: on(props.onPointerEnter, () => {
        closed.current = escaped.current = false
      }),
      onPointerMove: on(
        props.onPointerMove,
        mouse(() => {
          if (disabled || closed.current || escaped.current || entered.current) return
          menu.enter(value)
          entered.current = true
        }),
      ),
      onPointerLeave: on(
        props.onPointerLeave,
        mouse(() => {
          if (disabled) return
          menu.leave()
          entered.current = false
        }),
      ),
      onClick: on(props.onClick, () => {
        menu.select(value)
        closed.current = open
      }),
      onKeyDown: on(props.onKeyDown, (event) => {
        if (!open || event.key !== (menu.orientation === 'horizontal' ? 'ArrowDown' : menu.dir === 'rtl' ? 'ArrowLeft' : 'ArrowRight')) return
        item.goIn()
        event.preventDefault()
      }),
    }),
  )
  return createElement(
    Fragment,
    null,
    button,
    open &&
      createElement(VisuallyHidden, {
        'aria-hidden': true,
        tabIndex: item.stops ? 0 : -1,
        ref: item.bridge,
        onFocus: (event) => {
          const from = event.relatedTarget
          if (from === trigger.current) item.goIn()
          else if (!content.current?.contains(from)) item.goIn(true)
        },
      }),
    open && menu.viewport && createElement('span', { 'aria-owns': contentId }),
  )
})
const DISMISS = 'navigationMenu.rootContentDismiss'
export interface NavigationMenuLinkProps extends Omit<Of<'a'>, 'onSelect'> {
  /** It goes to this same page. */
  active?: boolean | undefined
  /** preventDefault() keeps the menu open. */
  onSelect?(event: Event): void
}
export const NavigationMenuLink: Part<NavigationMenuLinkProps> = /* @__PURE__ */ part('NavigationMenuLink', ({ active, onSelect, ...props }) =>
  el(
    'a',
    useStop({
      'data-active': attribute(active),
      'aria-current': active ? 'page' : undefined,
      ...props,
      onClick: on(
        props.onClick,
        (event) => {
          const { target } = event
          const select = new CustomEvent('navigationMenu.linkSelect', { bubbles: true, cancelable: true })
          target.addEventListener(select.type, (event) => onSelect?.(event), { once: true })
          flush(() => target.dispatchEvent(select))
          // With this key, it opens in another tab.
          if (!select.defaultPrevented && !event.metaKey) flush(() => target.dispatchEvent(new CustomEvent(DISMISS, { bubbles: true, cancelable: true })))
        },
        true,
      ),
    }),
  ),
)

// ---------- Below the open item ----------
interface Place {
  size: number
  offset: number
  /** The list scrolled, and it is out of sight. */
  hidden: boolean
}
const names = {
  horizontal: { size: 'offsetWidth', offset: 'offsetLeft', border: 'clientLeft', view: 'clientWidth', total: 'scrollWidth', scroll: 'scrollLeft', overflow: 'overflowX', edge: 'left', length: 'width', axis: 'x' },
  vertical: { size: 'offsetHeight', offset: 'offsetTop', border: 'clientTop', view: 'clientHeight', total: 'scrollHeight', scroll: 'scrollTop', overflow: 'overflowY', edge: 'top', length: 'height', axis: 'y' },
} as const
const parentsIn = (node: HTMLElement, track: HTMLElement) => {
  const all: HTMLElement[] = []
  for (let next = node.parentElement; next && next !== track; next = next.parentElement) all.push(next)
  return all
}
function placeOf(trigger: HTMLElement, track: HTMLElement, orientation: Orientation): Place {
  const name = names[orientation]
  if (!track.contains(trigger)) return { size: trigger[name.size], offset: trigger[name.offset], hidden: false }
  const startOf = (node: HTMLElement) => {
    let sum = node[name.offset]
    for (let next = node.offsetParent as Node; next && next !== track && track.contains(next); next = next.offsetParent as Node) sum += next[name.offset] + next[name.border]
    return parentsIn(node, track).reduce((all, parent) => all - parent[name.scroll], sum)
  }
  let start = startOf(trigger)
  let end = start + trigger[name.size]
  for (const parent of parentsIn(trigger, track)) {
    if (!parent[name.view] && !parent[name.total]) continue
    const from = startOf(parent) + parent[name.border]
    const to = from + parent[name.view]
    if (start >= from && end <= to) continue
    if (!parent[name.scroll] && viewOf(parent).getComputedStyle(parent)[name.overflow] === 'visible') continue
    const next = [Math.max(start, from), Math.min(end, to)] as const
    if (next[1] < next[0] || (end > start && next[0] === next[1])) return { size: 0, offset: clamp(start, from, to), hidden: true }
    ;[start, end] = next
  }
  return { size: end - start, offset: start, hidden: false }
}
const clamp = (value: number, min: number, max: number) => Math.min(max, Math.max(min, value))
export interface NavigationMenuIndicatorProps extends Of<'div'> {
  forceMount?: true | undefined
}
export const NavigationMenuIndicator: Part<NavigationMenuIndicatorProps> = /* @__PURE__ */ part('NavigationMenuIndicator', (props) => {
  const { track, value } = useMenu('NavigationMenuIndicator')
  return track && createPortal(createElement(Presence, { present: props.forceMount || !!value, children: createElement(Mark, props as Props) }), track)
})
const Mark = ({ forceMount, ...props }: Props) => {
  const { track, triggers, value, orientation } = useMenu('NavigationMenuIndicator')
  const [trigger, setTrigger] = useState<Node>(null)
  const [place, setPlace] = useState<Place | null>(null)
  useEffect(() => {
    // After the last one closes, it stays there for the animation of the exit.
    const next = inOrder(triggers.keys()).find((one) => triggers.get(one) === value)
    if (next) setTrigger(next)
  }, [triggers, value])
  useLayoutEffect(() => {
    if (!track || !trigger) return
    const look = () => {
      const next = placeOf(trigger, track, orientation)
      setPlace((now) => (now && now.size === next.size && now.offset === next.offset && now.hidden === next.hidden ? now : next))
    }
    let frame = 0
    const sizes = new ResizeObserver(() => {
      cancelAnimationFrame(frame)
      frame = requestAnimationFrame(look)
    })
    const list = track.firstElementChild
    const watch = () => {
      sizes.disconnect()
      for (const node of [track, trigger, ...(track.contains(trigger) ? parentsIn(trigger, track) : [])]) sizes.observe(node)
      for (const node of list?.children ?? []) sizes.observe(node, { box: 'border-box' })
    }
    watch()
    const items = new MutationObserver(watch)
    if (list) items.observe(list, { childList: true })
    const scroll = (event: Event) => {
      const box = event.target as HTMLElement
      if (box !== track && box !== trigger && box.contains(trigger)) look()
    }
    track.addEventListener('scroll', scroll, { capture: true, passive: true })
    return () => {
      cancelAnimationFrame(frame)
      sizes.disconnect()
      items.disconnect()
      track.removeEventListener('scroll', scroll, { capture: true })
    }
  }, [track, trigger, orientation])
  if (!place || (place.hidden && !forceMount)) return null
  const name = names[orientation]
  const move = place.offset + 'px'
  return el('div', {
    'aria-hidden': true,
    'data-state': value ? 'visible' : 'hidden',
    'data-orientation': orientation,
    ...props,
    style: {
      position: 'absolute',
      [name.edge]: 0,
      [name.length]: place.size + 'px',
      transform: `translate${name.axis.toUpperCase()}(${move})`,
      [`--radix-navigation-menu-indicator-translate-${name.axis}`]: move,
      ...props.style,
      ...(place.hidden && { visibility: 'hidden', pointerEvents: 'none' }),
    },
  })
}

// ---------- The content ----------
export interface NavigationMenuContentProps extends Of<'div'>, DismissProps {
  forceMount?: true | undefined
}
export const NavigationMenuContent: Part<NavigationMenuContentProps> = /* @__PURE__ */ part('NavigationMenuContent', ({ forceMount, ...props }) => {
  const { value, main, viewport, stay, out } = useMenu('NavigationMenuContent')
  const item = useItem('NavigationMenuContent')
  const open = item.value === value
  const own: Props = { 'data-state': openness(open), item, ...props, ref: useRefs(props.ref, item.content) }
  if (viewport) return createElement(ToViewport, { ...own, forceMount })
  return createElement(Presence, {
    present: forceMount || open,
    children: createElement(View, {
      ...own,
      onPointerEnter: on(props.onPointerEnter, stay),
      onPointerLeave: on(props.onPointerLeave, mouse(out)),
      style: { pointerEvents: !open && main ? 'none' : undefined, ...props.style },
    }),
  })
})
const ToViewport = (props: Props) => {
  const { views } = useMenu('NavigationMenuContent')
  const { value } = props.item as Item
  useLayoutEffect(() => {
    views.items.set(value, props)
    views.tell()
  }, [views, value, props])
  useLayoutEffect(
    () => () => {
      views.items.delete(value)
      views.tell()
    },
    [views, value],
  )
  return null
}
const View = ({ item, onEscapeKeyDown, onPointerDownOutside, onFocusOutside, onInteractOutside, ...props }: Props): ReactElement => {
  const menu = useMenu('NavigationMenuContent')
  const { main, triggers, close, dir } = menu
  const { value, trigger, bridge, escaped, goOut, look } = item as Item
  const [node, setNode] = useState<Node>(null)
  const stops = useStops()
  const dismiss = useLast(() => {
    close()
    goOut()
    if (node?.contains(focused(node))) trigger.current?.focus()
  })
  useEffect(() => {
    if (!main || !node) return
    // Also from a link, or from a menu inside of it.
    node.addEventListener(DISMISS, dismiss)
    return () => node.removeEventListener(DISMISS, dismiss)
  }, [main, node, dismiss])
  useEffect(() => {
    if (!node) return
    const watch = new MutationObserver(look)
    watch.observe(node, { attributes: true, childList: true, subtree: true })
    look()
    return () => watch.disconnect()
  }, [node, look])
  const motion = useRef<string | null>(null)
  const key = `${menu.before}\n${menu.value}`
  const drawn = useRef('')
  if (drawn.current !== key) {
    drawn.current = key
    const all = inOrder(triggers.keys()).map((one) => triggers.get(one))
    if (dir === 'rtl') all.reverse()
    const [now, last, mine] = [all.indexOf(menu.value), all.indexOf(menu.before), all.indexOf(value)]
    const selected = value === menu.value
    if (selected || last === mine) {
      motion.current = null
      if (now !== last && selected && last >= 0) motion.current = now > last ? 'from-end' : 'from-start'
      else if (now !== last && last === mine && now >= 0) motion.current = now > last ? 'to-start' : 'to-end'
    }
  }
  const [layer, around] = useLayer(
    node,
    {
      onDismiss: () => node?.dispatchEvent(new Event(DISMISS, { bubbles: true, cancelable: true })),
      onFocusOutside: on(onFocusOutside, (event: FocusOutsideEvent) => {
        goOut()
        const inside = (target: EventTarget | null) => menu.nav?.contains(target as Node)
        if (inside(event.target) || !inside(event.detail.originalEvent.relatedTarget)) event.preventDefault()
      }),
      onPointerDownOutside: on(onPointerDownOutside, (event: PointerDownOutsideEvent) => {
        const target = event.target as HTMLElement
        if (!main || menu.viewport?.contains(target) || [...triggers.keys()].some((one) => one.contains(target))) event.preventDefault()
      }),
      onEscapeKeyDown: on(onEscapeKeyDown, () => {
        // With the pointer still over it, it does not open again.
        escaped.current = true
      }),
      onInteractOutside,
    },
    {
      dir,
      id: idOf(menu.id, 'content', value),
      'aria-labelledby': idOf(menu.id, 'trigger', value),
      'data-motion': motion.current,
      'data-orientation': menu.orientation,
      ...props,
      ref: useRefs(props.ref, setNode),
      onKeyDown: on(props.onKeyDown, (event: KeyboardEvent<HTMLElement>) => {
        if (event.key !== 'Tab' || event.altKey || event.ctrlKey || event.metaKey) return
        const box = event.currentTarget
        const now = focused(box)
        const all = tabStops(box, now ?? undefined)
        if (event.shiftKey) all.reverse()
        if (focusOne(stopsAfter(all, now))) event.preventDefault()
        // From this one, the browser goes to what is next to the trigger.
        else bridge.current?.focus()
      }),
    },
  )
  return createElement(Stops.Provider, { value: stops }, around(el('div', layer)))
}

const Slottable = /* @__PURE__ */ createSlottable('NavigationMenuViewport')
export interface NavigationMenuViewportProps extends Of<'div'> {
  forceMount?: true | undefined
}
/** One place for all the contents, that changes its size from one to the other. */
export const NavigationMenuViewport: Part<NavigationMenuViewportProps> = /* @__PURE__ */ part('NavigationMenuViewport', ({ forceMount, ...props }) =>
  createElement(Presence, { present: forceMount || !!useMenu('NavigationMenuViewport').value, children: createElement(Window, props as Props) }),
)
const Window = ({ children, ...props }: Props) => {
  const { value, before, main, orientation, views, setViewport, stay, out } = useMenu('NavigationMenuViewport')
  const [, draw] = useState({})
  const [content, setContent] = useState<Node>(null)
  const [size, setSize] = useState<{ width: number; height: number }>()
  useLayoutEffect(() => {
    views.tell = () => draw({})
    return () => {
      views.tell = nothing
    }
  }, [views])
  useLayoutEffect(() => {
    if (!content) return
    let frame = 0
    const sizes = new ResizeObserver(() => {
      cancelAnimationFrame(frame)
      frame = requestAnimationFrame(() => setSize({ width: content.offsetWidth, height: content.offsetHeight }))
    })
    sizes.observe(content)
    return () => {
      cancelAnimationFrame(frame)
      sizes.disconnect()
    }
  }, [content])
  const active = value || before
  return el('div', {
    'data-state': openness(!!value),
    'data-orientation': orientation,
    ...props,
    ref: useRefs(props.ref, setViewport),
    style: { pointerEvents: !value && main ? 'none' : undefined, '--radix-navigation-menu-viewport-width': size && size.width + 'px', '--radix-navigation-menu-viewport-height': size && size.height + 'px', ...props.style },
    onPointerEnter: on(props.onPointerEnter, stay),
    onPointerLeave: on(props.onPointerLeave, mouse(out)),
    children: [
      createElement(Slottable, { key: '', children: children as ReactNode }),
      ...[...views.items].map(([one, { forceMount, ...view }]) => createElement(Presence, { key: 'item-' + one, present: forceMount || active === one, children: createElement(Shown, { ...view, active: active === one, setContent }) })),
    ],
  })
}
const Shown = ({ active, setContent, ...props }: Props) => createElement(View, { ...props, ref: useRefs(props.ref, useCallback((node: Node) => void (active && node && setContent(node)), [active, setContent])) })
export {
  NavigationMenu as Root, NavigationMenuContent as Content, NavigationMenuIndicator as Indicator, NavigationMenuItem as Item, NavigationMenuLink as Link, NavigationMenuList as List, NavigationMenuSub as Sub, NavigationMenuTrigger as Trigger,
  NavigationMenuViewport as Viewport,
}
