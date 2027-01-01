// What opens over the page: who closes with Escape or with a press outside, and who is above whom.
import { createContext, createElement, type FunctionComponent, type ReactElement, type ReactNode, type RefObject, useCallback, useContext, useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { el, flush, type Of, on, part, type Part, type Props, useHydrated, useLast, useRefs } from './base.js'

export type OutsideEvent<E extends Event> = CustomEvent<{ originalEvent: E }>
export type PointerDownOutsideEvent = OutsideEvent<PointerEvent>
export type FocusOutsideEvent = OutsideEvent<FocusEvent>
/** The events of the page. preventDefault() keeps it open. */
export interface DismissProps {
  onEscapeKeyDown?: ((event: KeyboardEvent) => void) | undefined
  onPointerDownOutside?: ((event: PointerDownOutsideEvent) => void) | undefined
  onFocusOutside?: ((event: FocusOutsideEvent) => void) | undefined
  onInteractOutside?: ((event: PointerDownOutsideEvent | FocusOutsideEvent) => void) | undefined
}
export interface LayerOptions extends DismissProps {
  /** Nothing outside answers to the pointer. */
  block?: boolean | undefined
  /** The press outside only counts when its click ends, so that a script of another library can stop it. */
  defer?: boolean | undefined
  onDismiss?: (() => void) | undefined
}

/** From the first to the last that opened. A layer stays above the one that has it inside. */
const layers: HTMLElement[] = []
const blocking = new Set<HTMLElement>()
const parents = new WeakMap<HTMLElement, RefObject<HTMLElement | null>>()
/** Parts of a layer in another place of the page, and the backgrounds that may be pressed to close it. */
const branches = new Set<HTMLElement>()
const surfaces = new Set<HTMLElement>()
const watchers = new Set<() => void>()
const tellAll = () => {
  for (const watcher of [...watchers]) watcher()
}
const Around = /* @__PURE__ */ createContext<RefObject<HTMLElement | null> | null>(null)
let pointerEvents = ''

const under = (layer: HTMLElement, above: HTMLElement): boolean => {
  for (let next = parents.get(layer)?.current; next; next = parents.get(next)?.current) if (next === above) return true
  return false
}
const listens = (node: HTMLElement) => layers.indexOf(node) >= Math.max(-1, ...[...blocking].map((layer) => layers.indexOf(layer)))
const within = (event: Event, element: Element) => event.composedPath().includes(element)
export const pageOf = (node?: Node | null): Document => node?.ownerDocument ?? document
export const viewOf = (node?: Node | null): Window & typeof globalThis => pageOf(node).defaultView ?? window

function send<E extends Event>(name: string, originalEvent: E, tell: (event: OutsideEvent<E>) => void, now: boolean) {
  const event = new CustomEvent(name, { bubbles: false, cancelable: true, detail: { originalEvent } })
  const target = originalEvent.target as Element
  target.addEventListener(name, tell as EventListener, { once: true })
  if (now) flush(() => target.dispatchEvent(event))
  else target.dispatchEvent(event)
}

const steps = ['pointerup', 'mousedown', 'mouseup', 'touchstart', 'touchend', 'click']
function usePressOutside(node: HTMLElement | null, defer: boolean, tell: (event: PointerDownOutsideEvent) => void) {
  const inside = useRef(false)
  const waits = useRef(false)
  useEffect(() => {
    if (!node) return
    const page = pageOf(node)
    const end = new AbortController()
    const { signal } = end
    const timers = new Set<number>()
    const later = (run: () => void) => {
      const timer = window.setTimeout(() => {
        timers.delete(timer)
        run()
      })
      timers.add(timer)
    }
    let press: PointerEvent | undefined
    /** The events that did not reach the document: somebody else took care of the press. */
    const stopped = new Map<string, boolean>()
    const clear = () => {
      press = undefined
      waits.current = false
      stopped.clear()
    }
    const finish = () => {
      const event = press
      const taken = defer && [...stopped.values()].some(Boolean)
      clear()
      if (event && !taken) send('dismissableLayer.pointerDownOutside', event, tell, true)
    }
    const clicked = (event: Event) => {
      if (!press) return
      if (event.isTrusted) finish()
      else queueMicrotask(() => signal.aborted || finish())
    }
    for (const step of steps) {
      page.addEventListener(
        step,
        (event) => {
          if (!press) return
          if (![...surfaces].some((surface) => within(event, surface))) stopped.set(step, true)
          if (step === 'click') later(() => clicked(event))
        },
        { capture: true, signal },
      )
      page.addEventListener(
        step,
        (event) => {
          if (!press) return
          stopped.set(step, false)
          if (step === 'click') clicked(event)
        },
        { signal },
      )
    }
    page.addEventListener('pointercancel', (event) => event.pointerId === press?.pointerId && clear(), { capture: true, signal })
    // The press that opened it is still on its way to the document.
    later(() =>
      page.addEventListener(
        'pointerdown',
        (event) => {
          const mine = inside.current
          inside.current = false
          clear()
          if (mine || !listens(node) || [...branches].some((branch) => within(event, branch))) return
          press = event
          waits.current = event.pointerType === 'touch' || (event.button === 0 && (defer || event.pointerType === 'pen'))
          if (!waits.current) finish()
        },
        { signal },
      ),
    )
    return () => {
      end.abort()
      clear()
      for (const timer of timers) clearTimeout(timer)
    }
  }, [node, defer, tell])
  return [waits, () => void (inside.current = true)] as const
}

function useFocusOutside(node: HTMLElement | null, tell: (event: FocusOutsideEvent) => void) {
  const inside = useRef(false)
  useEffect(() => {
    if (!node) return
    const page = pageOf(node)
    const view = viewOf(node)
    const end = new AbortController()
    const { signal } = end
    let timer = 0
    /** The browser gives the focus back to it when the window is active again. */
    let before: Element | null = null
    page.addEventListener('focusin', (event) => event.target && !inside.current && event.target !== before && send('dismissableLayer.focusOutside', event, tell, false), { signal })
    view.addEventListener(
      'blur',
      () => {
        clearTimeout(timer)
        before = page.activeElement
      },
      { signal },
    )
    view.addEventListener(
      'focus',
      () => {
        clearTimeout(timer)
        timer = window.setTimeout(() => void (before = null))
      },
      { signal },
    )
    return () => {
      end.abort()
      clearTimeout(timer)
    }
  }, [node, tell])
  return inside
}

/** The props of the element and what goes around it. */
export function useLayer(node: HTMLElement | null, { block = false, defer = false, onEscapeKeyDown, onPointerDownOutside, onFocusOutside, onInteractOutside, onDismiss }: LayerOptions, own: Props): [Props, (...children: ReactNode[]) => ReactElement] {
  const above = useContext(Around)
  const me = useRef<HTMLElement>(null)
  const [, draw] = useState({})
  const [waits, pressed] = usePressOutside(
    node,
    defer,
    useLast((event) => {
      onPointerDownOutside?.(event)
      onInteractOutside?.(event)
      if (!event.defaultPrevented) onDismiss?.()
    }),
  )
  const opening = useRef(true)
  useEffect(() => {
    opening.current = true
    const timer = setTimeout(() => void (opening.current = false))
    return () => clearTimeout(timer)
  }, [])
  const inside = useFocusOutside(
    node,
    useLast((event) => {
      const target = event.target as Node
      if (waits.current || [...branches].some((branch) => branch.contains(target))) return
      if (opening.current) for (let next = above?.current; next; next = parents.get(next)?.current) if (next.contains(target)) return
      onFocusOutside?.(event)
      onInteractOutside?.(event)
      if (!event.defaultPrevented) onDismiss?.()
    }),
  )
  const key = useLast((event: KeyboardEvent) => {
    if (event.key !== 'Escape' || event.isComposing || event.keyCode === 229 || layers.at(-1) !== node) return
    onEscapeKeyDown?.(event)
    if (event.defaultPrevented || !onDismiss) return
    event.preventDefault()
    onDismiss()
  })
  useEffect(() => {
    if (!node) return
    const page = pageOf(node)
    page.addEventListener('keydown', key, true)
    return () => page.removeEventListener('keydown', key, true)
  }, [node, key])
  useEffect(() => {
    if (!node) return
    const { style } = pageOf(node).body
    if (block) {
      if (!blocking.size) {
        pointerEvents = style.pointerEvents
        style.pointerEvents = 'none'
      }
      blocking.add(node)
    }
    if (above) parents.set(node, above)
    if (!layers.includes(node)) {
      const first = layers.findIndex((layer) => under(layer, node))
      layers.splice(first < 0 ? layers.length : first, 0, node)
    }
    tellAll()
    return () => {
      if (blocking.delete(node) && !blocking.size) style.pointerEvents = pointerEvents
    }
  }, [node, block, above])
  useEffect(
    () => () => {
      if (!node) return
      const index = layers.indexOf(node)
      if (index >= 0) layers.splice(index, 1)
      parents.delete(node)
      tellAll()
    },
    [node],
  )
  useEffect(() => {
    const again = () => draw({})
    watchers.add(again)
    return () => void watchers.delete(again)
  }, [])
  return [
    {
      ...own,
      ref: useRefs(own.ref, me),
      style: { pointerEvents: blocking.size || block ? (node ? listens(node) : !blocking.size) ? 'auto' : 'none' : undefined, ...own.style },
      onFocusCapture: on(own.onFocusCapture, () => void (inside.current = true)),
      onBlurCapture: on(own.onBlurCapture, () => void (inside.current = false)),
      onPointerDownCapture: on(own.onPointerDownCapture, pressed),
    },
    (...children) => createElement(Around.Provider, { value: me }, ...children),
  ]
}

const nothing = () => {}
/** The background of a layer. The listener is for Safari on iOS, that gives no click to an element without one. */
export const asSurface = (node: HTMLElement | null): (() => void) | undefined => {
  if (!node) return
  surfaces.add(node)
  node.addEventListener('click', nothing)
  return () => {
    surfaces.delete(node)
    node.removeEventListener('click', nothing)
  }
}
/** A press in it is not outside. */
export const asBranch = (node: HTMLElement | null): (() => void) | undefined => {
  if (!node) return
  branches.add(node)
  return () => void branches.delete(node)
}

// ---------- In another place of the page ----------
/** What was sent to another place from inside a modal, which must stay visible to the screen reader. */
export interface Sent {
  nodes: Set<Element>
  watch: Set<(node: Element) => () => void>
  up: Sent | null
}
const Away = /* @__PURE__ */ createContext<Sent | null>(null)
const Containers = /* @__PURE__ */ createContext<Element | DocumentFragment | null>(null)
export function useSent(): [Sent, (...children: ReactNode[]) => ReactElement] {
  const up = useContext(Away)
  const [sent] = useState<Sent>(() => ({ nodes: new Set(), watch: new Set(), up }))
  return [sent, (...children) => createElement(Away.Provider, { value: sent }, ...children)]
}
function register(sent: Sent, node: Element): () => void {
  const undo = [...sent.watch].map((watch) => watch(node))
  sent.nodes.add(node)
  if (sent.up) undo.push(register(sent.up, node))
  return () => {
    sent.nodes.delete(node)
    for (const run of undo) run()
  }
}
export interface PortalProps extends Of<'div'> {
  /** The body, if none is given. */
  container?: Element | DocumentFragment | null | undefined
}
export const Portal: Part<PortalProps> = /* @__PURE__ */ part('Portal', ({ container, ref, ...props }) => {
  const around = useContext(Containers)
  const sent = useContext(Away)
  const tell = useCallback((node: HTMLDivElement | null) => (node && sent ? register(sent, node) : undefined), [sent])
  const refs = useRefs(ref, tell as (node: HTMLDivElement | null) => void)
  return useHydrated() && createPortal(el('div', { ...props, ref: refs }), container || around || document.body)
})
export interface PortalProviderProps {
  container?: Element | DocumentFragment | null | undefined
  children?: ReactNode
}
/** Where the ones inside go. */
export const PortalProvider: FunctionComponent<PortalProviderProps> = /* @__PURE__ */ part('PortalProvider', ({ container = null, children }) => createElement(Containers.Provider, { value: container }, children))
