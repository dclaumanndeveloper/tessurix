import { createElement, Fragment, type FunctionComponent, type PointerEvent, type ReactNode, type RefObject, startTransition, useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { el, flush, focused, inOrder, type Of, on, part, type Part, parts, Presence, type Props, useControlled, useLast, useRefs } from './base.js'
import { asBranch, type DismissProps, pageOf, Portal, useLayer, viewOf } from './layer.js'
import { hideAgain } from './modal.js'
import { focusOne, stopsAfter, tabStops } from './trap.js'
import { VisuallyHidden } from './visually-hidden.js'

type SwipeDirection = 'up' | 'down' | 'left' | 'right'
interface State {
  label: string
  duration: number
  direction: SwipeDirection
  threshold: number
  container: Element | DocumentFragment | undefined
  viewport: HTMLElement | null
  setViewport: (node: HTMLElement | null) => void
  count: number
  add: (one: 1 | -1) => void
  toasts: Set<HTMLElement>
  /** While the pointer or the focus is there, none of them closes by itself. */
  paused: RefObject<boolean>
}
const [provide, useToasts] = /* @__PURE__ */ parts<State>('ToastProvider')
const PAUSE = 'toast.viewportPause'
const RESUME = 'toast.viewportResume'

export interface ToastProviderProps {
  children?: ReactNode
  /** Said by the screen reader before each one, in the language of the page. */
  label?: string | undefined
  duration?: number | undefined
  swipeDirection?: SwipeDirection | undefined
  swipeThreshold?: number | undefined
  /** Where the text for the screen reader goes. The body, if none is given. */
  announcerContainer?: Element | DocumentFragment | undefined
}
export const ToastProvider: FunctionComponent<ToastProviderProps> = /* @__PURE__ */ part('ToastProvider', ({ label = 'Notification', duration = 5000, swipeDirection = 'right', swipeThreshold = 50, announcerContainer, children }) => {
  const [viewport, set] = useState<HTMLElement | null>(null)
  const [count, setCount] = useState(0)
  const paused = useRef(false)
  const [actions] = useState(() => ({
    toasts: new Set<HTMLElement>(),
    setViewport: (node: HTMLElement | null) => startTransition(() => set(node)),
    add: (one: 1 | -1) => startTransition(() => setCount((now) => now + one)),
  }))
  if (!label.trim()) console.error('ToastProvider needs a label that is not empty.')
  return provide({ label, duration, direction: swipeDirection, threshold: swipeThreshold, container: announcerContainer, viewport, count, paused, ...actions }, children)
})

const F8 = ['F8']
export interface ToastViewportProps extends Of<'ol'> {
  /** Takes the focus to the notifications. */
  hotkey?: string[] | undefined
  /** With {hotkey} where the keys go. */
  label?: string | undefined
}
export const ToastViewport: Part<ToastViewportProps> = /* @__PURE__ */ part('ToastViewport', ({ hotkey = F8, label = 'Notifications ({hotkey})', ...props }) => {
  const { setViewport, count, toasts, paused } = useToasts('ToastViewport')
  const region = useRef<HTMLDivElement>(null)
  const list = useRef<HTMLOListElement>(null)
  const head = useRef<HTMLSpanElement>(null)
  const tail = useRef<HTMLSpanElement>(null)
  const some = count > 0
  useLayoutEffect(() => {
    hideAgain()
    return () => queueMicrotask(hideAgain)
  }, [])
  useEffect(() => {
    const page = pageOf(list.current)
    const key = (event: KeyboardEvent) => {
      if (hotkey.length && hotkey.every((one) => event[one as 'altKey'] || event.code === one)) list.current?.focus()
    }
    page.addEventListener('keydown', key)
    return () => page.removeEventListener('keydown', key)
  }, [hotkey])
  useEffect(() => {
    const box = region.current
    if (!some) paused.current = false
    if (!some || !box) return
    const change = (is: boolean) => {
      if (paused.current === is) return
      list.current?.dispatchEvent(new CustomEvent(is ? PAUSE : RESUME))
      paused.current = is
    }
    const pause = () => change(true)
    const resume = () => change(false)
    const end = new AbortController()
    const { signal } = end
    box.addEventListener('focusin', pause, { signal })
    box.addEventListener('focusout', (event) => box.contains(event.relatedTarget as Node | null) || resume(), { signal })
    box.addEventListener('pointermove', pause, { signal })
    box.addEventListener('pointerleave', () => box.contains(focused(box)) || resume(), { signal })
    // Nobody is looking.
    viewOf(box).addEventListener('blur', pause, { signal })
    viewOf(box).addEventListener('focus', resume, { signal })
    return () => end.abort()
  }, [some, paused])
  /** The newest one is the last on the page and the first for Tab. */
  const stops = useCallback(
    (back: boolean, now?: Element | null) => {
      const all = inOrder(toasts).map((toast) => [toast, ...tabStops(toast, now ?? undefined)])
      return (back ? all.map((some) => some.reverse()) : all.reverse()).flat()
    },
    [toasts],
  )
  useEffect(() => {
    const box = list.current
    if (!box) return
    const key = (event: KeyboardEvent) => {
      if (event.key !== 'Tab' || event.altKey || event.ctrlKey || event.metaKey) return
      const back = event.shiftKey
      const now = focused(box)
      if (back && event.target === box) head.current?.focus()
      else if (focusOne(stopsAfter(stops(back, now), now))) event.preventDefault()
      // From this one, the browser goes to the rest of the page.
      else (back ? head : tail).current?.focus()
    }
    box.addEventListener('keydown', key)
    return () => box.removeEventListener('keydown', key)
  }, [stops])
  const edge = (ref: RefObject<HTMLSpanElement | null>, back: boolean) =>
    some &&
    createElement(VisuallyHidden, {
      tabIndex: 0,
      ref,
      style: { position: 'fixed' },
      onFocus: (event) => {
        if (!list.current?.contains(event.relatedTarget)) focusOne(stops(back))
      },
    })
  return el('div', {
    ref: useRefs(region, asBranch as (node: HTMLElement | null) => void),
    role: 'region',
    'aria-label': label.replace('{hotkey}', hotkey.join('+').replace(/Key|Digit/g, '')),
    'data-radix-aria-hidden-exclude': '',
    tabIndex: -1,
    style: { pointerEvents: some ? undefined : 'none' },
    children: createElement(Fragment, null, edge(head, false), el('ol', { tabIndex: -1, ...props, ref: useRefs(props.ref, list, setViewport) }), edge(tail, true)),
  })
})

// ---------- One notification ----------
type SwipeEvent = { currentTarget: EventTarget & HTMLLIElement } & Omit<CustomEvent<{ originalEvent: PointerEvent; delta: { x: number; y: number } }>, 'currentTarget'>
export interface ToastProps extends Omit<Of<'li'>, 'onPause'>, Pick<DismissProps, 'onEscapeKeyDown'> {
  open?: boolean | undefined
  defaultOpen?: boolean | undefined
  onOpenChange?(open: boolean): void
  /** foreground: what the person did, said now by the screen reader. background: said when it stops talking. */
  type?: 'foreground' | 'background' | undefined
  /** Infinity: only the person closes it. */
  duration?: number | undefined
  onPause?(): void
  onResume?(): void
  onSwipeStart?(event: SwipeEvent): void
  onSwipeMove?(event: SwipeEvent): void
  onSwipeCancel?(event: SwipeEvent): void
  onSwipeEnd?(event: SwipeEvent): void
  forceMount?: true | undefined
}
const [provideClose, useClose] = /* @__PURE__ */ parts<() => void>('Toast')
export const Toast: Part<ToastProps> = /* @__PURE__ */ part('Toast', ({ forceMount, open: given, defaultOpen = true, onOpenChange, ...props }) => {
  const [open, set] = useControlled(given, defaultOpen, onOpenChange)
  return createElement(Presence, { present: forceMount || open, children: createElement(View, { ...props, open, onClose: () => set(false) } as Props) })
})
const variables = (node: HTMLElement, kind: 'move' | 'end', delta?: { x: number; y: number }) => {
  for (const axis of ['x', 'y'] as const) {
    const name = `--radix-toast-swipe-${kind}-${axis}`
    if (delta) node.style.setProperty(name, delta[axis] + 'px')
    else node.style.removeProperty(name)
  }
}
const far = ({ x, y }: { x: number; y: number }, across: boolean, least: number) => (across ? Math.abs(x) > Math.abs(y) && Math.abs(x) > least : Math.abs(x) <= Math.abs(y) && Math.abs(y) > least)
const View = ({ type = 'foreground', duration: own, open, onClose, onEscapeKeyDown, onPause, onResume, onSwipeStart, onSwipeMove, onSwipeCancel, onSwipeEnd, ...props }: Props) => {
  const { duration: usual, viewport, paused, add, toasts, direction, threshold } = useToasts('Toast')
  const [node, setNode] = useState<HTMLElement | null>(null)
  const duration: number = own ?? usual
  const time = useRef({ timer: 0, start: 0, left: duration })
  const close = useLast(() => {
    if (node?.contains(focused(node))) viewport?.focus()
    onClose()
  })
  const pause = useLast(onPause)
  const resume = useLast(onResume)
  const timed = useLast(() => open && duration > 0 && Number.isFinite(duration))
  const run = useCallback(
    (left: number) => {
      const now = time.current
      clearTimeout(now.timer)
      now.timer = 0
      now.start = 0
      if (left <= 0 || !Number.isFinite(left)) return
      now.start = Date.now()
      now.timer = window.setTimeout(close, left)
    },
    [close],
  )
  useEffect(() => {
    if (!viewport) return
    const now = time.current
    const stop = () => {
      if (now.start) {
        now.left = Math.max(0, now.left - (Date.now() - now.start))
        now.start = 0
      }
      clearTimeout(now.timer)
      now.timer = 0
      pause()
    }
    const go = () => {
      if (timed()) {
        if (now.left <= 0) close()
        else run(now.left)
      }
      resume()
    }
    viewport.addEventListener(PAUSE, stop)
    viewport.addEventListener(RESUME, go)
    return () => {
      viewport.removeEventListener(PAUSE, stop)
      viewport.removeEventListener(RESUME, go)
    }
  }, [viewport, run, pause, resume, timed, close])
  useEffect(() => {
    time.current.left = duration
    if (open && !paused.current) run(duration)
  }, [open, duration, paused, run])
  useEffect(() => {
    const now = time.current
    add(1)
    return () => {
      clearTimeout(now.timer)
      add(-1)
    }
  }, [add])
  const join = useCallback(
    (element: HTMLElement | null) => {
      if (!element) return
      toasts.add(element)
      return () => void toasts.delete(element)
    },
    [toasts],
  )

  // ---------- Swipe ----------
  const from = useRef<{ x: number; y: number }>(null)
  const moved = useRef<{ x: number; y: number }>(null)
  const across = direction === 'left' || direction === 'right'
  const swipe = (name: string, event: PointerEvent, delta: { x: number; y: number }, theirs: ((event: SwipeEvent) => void) | undefined, mine: (node: HTMLElement) => void) => {
    const target = event.currentTarget as HTMLElement
    const custom = new CustomEvent('toast.swipe' + name, { bubbles: true, cancelable: true, detail: { originalEvent: event, delta } })
    target.addEventListener(
      custom.type,
      on(theirs, () => {
        target.setAttribute('data-swipe', name.toLowerCase())
        mine(target)
      }) as unknown as EventListener,
      { once: true },
    )
    if (name === 'Start' || name === 'Move') target.dispatchEvent(custom)
    else flush(() => target.dispatchEvent(custom))
  }
  const cancel = (event: PointerEvent, delta: { x: number; y: number }) =>
    swipe('Cancel', event, delta, onSwipeCancel, (target) => {
      variables(target, 'move')
      variables(target, 'end')
    })
  const finish = (event: PointerEvent, cancelled = false) => {
    const delta = moved.current
    moved.current = from.current = null
    if (!delta) return
    if (cancelled || !far(delta, across, threshold)) cancel(event, delta)
    else
      swipe('End', event, delta, onSwipeEnd, (target) => {
        variables(target, 'move')
        variables(target, 'end', delta)
        onClose()
      })
    return delta
  }
  const [layer, around] = useLayer(
    node,
    {
      onEscapeKeyDown: on(onEscapeKeyDown, (event: KeyboardEvent) => {
        // With the focus in one of them, its own onKeyDown takes care of it.
        if (![...toasts].some((toast) => toast.contains(event.target as Node))) close()
      }),
    },
    {
      tabIndex: 0,
      'data-radix-collection-item': '',
      'data-state': open ? 'open' : 'closed',
      'data-swipe-direction': direction,
      ...props,
      ref: useRefs(props.ref, setNode, join),
      style: { userSelect: 'none', touchAction: 'none', ...props.style },
      onKeyDown: on(props.onKeyDown, (event: { key: string; nativeEvent: KeyboardEvent }) => {
        if (event.key !== 'Escape') return
        onEscapeKeyDown?.(event.nativeEvent)
        if (!event.nativeEvent.defaultPrevented) close()
      }),
      onPointerDown: on(props.onPointerDown, (event: PointerEvent) => {
        if (!event.button) from.current = { x: event.clientX, y: event.clientY }
      }),
      onPointerMove: on(props.onPointerMove, (event: PointerEvent) => {
        if (!from.current) return
        const x = event.clientX - from.current.x
        const y = event.clientY - from.current.y
        const only = direction === 'left' || direction === 'up' ? Math.min : Math.max
        const delta = { x: across ? only(0, x) : 0, y: across ? 0 : only(0, y) }
        const least = event.pointerType === 'touch' ? 10 : 2
        if (moved.current) {
          moved.current = delta
          swipe('Move', event, delta, onSwipeMove, (target) => variables(target, 'move', delta))
        } else if (far(delta, across, least)) {
          moved.current = delta
          swipe('Start', event, delta, onSwipeStart, () => {})
          ;(event.target as Element).setPointerCapture(event.pointerId)
        } else if (Math.abs(x) > least || Math.abs(y) > least) from.current = null
      }),
      onPointerUp: on(props.onPointerUp, (event: PointerEvent) => {
        const target = event.target as Element
        const box = event.currentTarget
        if (target.hasPointerCapture(event.pointerId)) target.releasePointerCapture(event.pointerId)
        // The button under the pointer was not pressed.
        if (finish(event)) box.addEventListener('click', (click) => click.preventDefault(), { once: true })
      }),
      onPointerCancel: on(props.onPointerCancel, (event: PointerEvent) => finish(event, true)),
      onLostPointerCapture: on(props.onLostPointerCapture, (event: PointerEvent) => finish(event)),
    },
  )
  const [text, setText] = useState<string[] | null>(null)
  useLayoutEffect(() => {
    const next = node ? textOf(node) : null
    setText((prev) => (prev && next && prev.join('\0') === next.join('\0') ? prev : next))
  }, [node, props.children])
  if (!viewport) return null
  return createElement(Fragment, null, text && createElement(Announce, { key: text.join('\0'), live: type === 'foreground' ? 'assertive' : 'polite', text }), provideClose(close, createPortal(around(el('li', layer)), viewport)))
}

// ---------- Screen reader ----------
/** What is read: not the buttons, but what a person may do in place of them. */
const textOf = (box: Element): string[] =>
  [...box.childNodes].flatMap((node) => {
    if (node.nodeType === 3) return node.textContent || []
    if (node.nodeType !== 1) return []
    const one = node as HTMLElement
    if (one.getAttribute('aria-hidden') === 'true' || one.hidden || one.style.display === 'none') return []
    return one.dataset.radixToastAnnounceExclude === '' ? one.dataset.radixToastAnnounceAlt || [] : textOf(one)
  })
/** An element that already lives there when the text comes, or some screen readers say nothing. */
const Announce = ({ live, text }: { live: 'assertive' | 'polite'; text: string[] }) => {
  const { label, container } = useToasts('Toast')
  const [state, set] = useState<'empty' | 'text' | 'done'>('empty')
  useLayoutEffect(() => {
    let frame = requestAnimationFrame(() => {
      frame = requestAnimationFrame(() => set('text'))
    })
    const timer = setTimeout(set, 1000, 'done')
    return () => {
      cancelAnimationFrame(frame)
      clearTimeout(timer)
    }
  }, [])
  if (state === 'done') return null
  return createElement(Portal, { asChild: true, container, children: createElement(VisuallyHidden, { role: 'status', 'aria-live': live }, state === 'text' && createElement(Fragment, null, label, ' ', ...text)) })
}
export type ToastTitleProps = Of<'div'>
export const ToastTitle: Part<ToastTitleProps> = /* @__PURE__ */ part('ToastTitle', (props) => el('div', props))
export type ToastDescriptionProps = Of<'div'>
export const ToastDescription: Part<ToastDescriptionProps> = /* @__PURE__ */ part('ToastDescription', (props) => el('div', props))
export type ToastCloseProps = Of<'button'>
export const ToastClose: Part<ToastCloseProps> = /* @__PURE__ */ part('ToastClose', (props) => {
  const close = useClose('ToastClose')
  return el('button', { type: 'button', 'data-radix-toast-announce-exclude': '', ...props, onClick: on(props.onClick, () => close()) })
})
export interface ToastActionProps extends ToastCloseProps {
  /** Another way to do the same, for who hears it and cannot reach the button in time. */
  altText: string
}
export const ToastAction: Part<ToastActionProps> = /* @__PURE__ */ part('ToastAction', ({ altText, ...props }) => {
  if (altText.trim()) return createElement(ToastClose, { 'data-radix-toast-announce-alt': altText, ...props } as ToastCloseProps)
  console.error('ToastAction needs an altText that is not empty.')
  return null
})
export { Toast as Root, ToastAction as Action, ToastClose as Close, ToastDescription as Description, ToastProvider as Provider, ToastTitle as Title, ToastViewport as Viewport }
