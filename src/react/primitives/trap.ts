// Where the focus goes when something opens, how it stays inside, and where it goes back to.
import { createContext, createElement, type ReactElement, type ReactNode, useContext, useEffect, useRef, useState } from 'react'
import { focused, on, type Props, useLast } from './base.js'
import { pageOf, viewOf } from './layer.js'

// ---------- What Tab reaches ----------
const isRadio = (node: Element | null | undefined): node is HTMLInputElement => (node as HTMLInputElement | null | undefined)?.type === 'radio' && node?.tagName === 'INPUT'
export const canTab = (node: HTMLElement) => !(node as HTMLInputElement).disabled && !node.matches(':disabled') && !node.hidden && !(node.tagName === 'INPUT' && (node as HTMLInputElement).type === 'hidden') && node.tabIndex >= 0 && !node.closest('[inert]')
export function isVisible(node: Element): boolean {
  if (node.checkVisibility) return node.checkVisibility({ checkVisibilityCSS: true })
  if (viewOf(node).getComputedStyle(node).visibility === 'hidden') return false
  for (let next: Element | null = node; next; next = next.parentElement) if (viewOf(next).getComputedStyle(next).display === 'none') return false
  return true
}
const sameGroup = (a: HTMLInputElement, b: HTMLInputElement) => a === b || (a.name !== '' && a.name === b.name && a.form === b.form && a.getRootNode() === b.getRootNode())
/** Of a group of radios, Tab stops only in the checked one. */
const skipped = (node: Element) =>
  isRadio(node) && !node.checked && node.name !== '' && [...(node.getRootNode() as Document).querySelectorAll<HTMLInputElement>('input[type=radio]')].some((other) => other.checked && sameGroup(other, node) && canTab(other) && isVisible(other) && !other.closest('[inert]'))
export const tabStops = (box: Element, also?: Element): HTMLElement[] => [...box.querySelectorAll<HTMLElement>('*')].filter((node) => node === also || (canTab(node) && !skipped(node)))
const allStops = (box: Element, branches?: HTMLElement[], also?: Element): HTMLElement[] => {
  const seen = new Set<HTMLElement>()
  const out: HTMLElement[] = []
  for (const part of [box, ...(branches ?? []).filter((branch) => !box.contains(branch))])
    for (const stop of tabStops(part, also))
      if (!seen.has(stop)) {
        seen.add(stop)
        out.push(stop)
      }
  return out
}
/** The ones after it. From a radio, the others of its group are not the next stop. */
export const stopsAfter = (stops: HTMLElement[], now: Element | null): HTMLElement[] => stops.slice(stops.indexOf(now as HTMLElement) + 1).filter((stop) => !(isRadio(now) && isRadio(stop) && !stop.checked && sameGroup(stop, now)))
/** The first one that takes the focus. */
export const focusOne = (nodes: HTMLElement[]): boolean =>
  nodes.some((node) => {
    const before = focused(node)
    if (node !== before) node.focus()
    return node === before || focused(node) !== before
  })
export function moveFocus(node: Element | null | undefined, { select = false, preventScroll = true }: { select?: boolean; preventScroll?: boolean } = {}): void {
  if (!node || !('focus' in node)) return
  const before = focused(node)
  ;(node as HTMLElement).focus({ preventScroll })
  if (select && node !== before && node.tagName === 'INPUT') (node as HTMLInputElement).select()
}
export function focusFirst(nodes: HTMLElement[], select = false): void {
  const before = nodes[0] && focused(nodes[0])
  for (const node of nodes) {
    moveFocus(node, { select })
    if (focused(node) !== before) return
  }
}

// ---------- Parts of it in another place of the page ----------
interface Branches {
  nodes: HTMLElement[]
  add(node: HTMLElement): () => void
}
const Branch = /* @__PURE__ */ createContext<Branches['add'] | null>(null)
export function useBranches(): Branches {
  const [nodes, setNodes] = useState<HTMLElement[]>([])
  const [add] = useState(() => (node: HTMLElement) => {
    setNodes((before) => (before.includes(node) ? before : [...before, node]))
    return () => setNodes((before) => before.filter((other) => other !== node))
  })
  return { nodes, add }
}
export const withBranches = (branches: Branches | undefined, child: ReactNode): ReactNode => (branches ? createElement(Branch.Provider, { value: branches.add }, child) : child)
/** Tells the modal around that this one also belongs to it. */
export function useBranch(node: HTMLElement | null): void {
  const add = useContext(Branch)
  useEffect(() => (node && add ? add(node) : undefined), [node, add])
}

// ---------- The focus ----------
interface Scope {
  paused: boolean
  closing?: boolean
}
let scopes: Scope[] = []
const leave = (scope: Scope) => {
  scopes = scopes.filter((other) => other !== scope)
  if (scopes[0]) scopes[0].paused = false
}
const enter = (scope: Scope) => {
  if (scopes.includes(scope)) return
  if (scopes[0]) scopes[0].paused = true
  scopes.unshift(scope)
  scope.paused = false
}
/** The effects run from the inside to the outside, so the inner one waits for the outer one. */
interface Mount {
  done: boolean
  after: Set<(before: Element | null) => void>
}
const Outer = /* @__PURE__ */ createContext<Mount | null>(null)
const autoFocus = (node: HTMLElement, name: string, tell: (event: Event) => void) => {
  const event = new CustomEvent('focusScope.' + name, { bubbles: false, cancelable: true })
  node.addEventListener(event.type, tell)
  node.dispatchEvent(event)
  node.removeEventListener(event.type, tell)
  return !event.defaultPrevented
}
export interface TrapOptions {
  /** From the last one, Tab goes to the first. */
  loop?: boolean | undefined
  /** The focus cannot leave. */
  trapped?: boolean | undefined
  branches?: HTMLElement[] | undefined
  onOpen?: ((event: Event) => void) | undefined
  onClose?: ((event: Event) => void) | undefined
}
export function useTrap(node: HTMLElement | null, { loop = false, trapped = false, branches, onOpen, onClose }: TrapOptions, own: Props): [Props, (...children: ReactNode[]) => ReactElement] {
  const [scope] = useState<Scope>(() => ({ paused: false }))
  const [mine] = useState<Mount>(() => ({ done: false, after: new Set() }))
  const outer = useContext(Outer)
  const last = useRef<Element>(null)
  const closing = useRef(0)
  const open = useLast(onOpen)
  const close = useLast(onClose)
  const owns = useLast((target: EventTarget | null) => Boolean(target && (node?.contains(target as Node) || branches?.some((branch) => branch.contains(target as Node)))))

  useEffect(() => {
    if (!trapped || !node) return
    const root = node.getRootNode()
    let busy = false
    const back = () => {
      if (busy) return
      busy = true
      moveFocus(last.current, { select: true })
      busy = false
    }
    const came = (event: Event) => {
      if (scope.paused) return
      const target = (event.composedPath()[0] ?? event.target) as Element
      if (owns(target)) last.current = target
      else back()
    }
    const left = (event: Event) => {
      const next = (event as FocusEvent).relatedTarget
      if (!scope.paused && next !== null && !owns(next)) back()
    }
    // The browser gives the focus to the body when the focused element leaves the page.
    const watch = new MutationObserver((changes) => {
      if (focused(node) === pageOf(node).body && !owns(last.current) && changes.some((change) => change.removedNodes.length)) moveFocus(node)
    })
    const page = pageOf(node)
    page.addEventListener('focusin', came)
    root.addEventListener('focusout', left)
    watch.observe(node, { childList: true, subtree: true })
    return () => {
      page.removeEventListener('focusin', came)
      root.removeEventListener('focusout', left)
      watch.disconnect()
    }
  }, [trapped, node, scope, owns])

  useEffect(() => {
    let undo: (() => void) | undefined
    const mount = (box: HTMLElement, before: Element | null, late: boolean) => {
      clearTimeout(closing.current)
      scope.closing = false
      enter(scope)
      const now = focused(box)
      const from = box.contains(now) ? before : now
      if (!box.contains(before) && autoFocus(box, 'autoFocusOnMount', open)) {
        focusFirst(tabStops(box).filter((stop) => stop.tagName !== 'A'), true)
        if (focused(box) === now && !box.contains(now)) moveFocus(box)
      }
      // It opened with the one around, but the focus stayed there: this one holds it only when the focus comes.
      const wait = new AbortController()
      if (late && !owns(focused(box))) {
        leave(scope)
        scope.paused = true
        const check = (target: EventTarget | null) => {
          if (!owns(target)) return
          wait.abort()
          enter(scope)
        }
        const root = box.getRootNode()
        root.addEventListener('focusout', (event) => check((event as FocusEvent).relatedTarget), { capture: true, signal: wait.signal })
        root.addEventListener('focusin', (event) => check(event.target), { capture: true, signal: wait.signal })
      }
      return () => {
        wait.abort()
        scope.closing = true
        // React may take it away and bring it back in the same moment.
        closing.current = window.setTimeout(() => {
          closing.current = 0
          const idx = scopes.indexOf(scope)
          const superseded = idx < 0 || scopes.slice(0, idx).some((other) => !other.closing)
          leave(scope)
          if (superseded) return
          const target = from?.isConnected ? from : pageOf(box).body
          if (autoFocus(box, 'autoFocusOnUnmount', close)) moveFocus(target, { select: true })
        })
      }
    }
    const start = (around?: Element | null) => {
      const before = around === undefined ? focused(node ?? document.body) : around
      if (node) undo = mount(node, before, around !== undefined)
      mine.done = true
      for (const inner of mine.after) inner(before)
      mine.after.clear()
    }
    if (outer && !outer.done) outer.after.add(start)
    else start()
    return () => {
      outer?.after.delete(start)
      mine.done = false
      undo?.()
    }
  }, [node, scope, mine, outer, open, close, owns])

  const key = (event: KeyboardEvent & { currentTarget: HTMLElement; nativeEvent: KeyboardEvent }) => {
    if ((!loop && !trapped) || scope.paused || event.nativeEvent.isComposing || event.keyCode === 229) return
    if (event.key !== 'Tab' || event.altKey || event.ctrlKey || event.metaKey) return
    const box = event.currentTarget
    const now = focused(box) as HTMLElement | null
    if (!now) return
    const stops = allStops(box, branches).filter(isVisible)
    if (event.shiftKey) stops.reverse()
    const edge = stops.at(-1)
    if (!edge) return void (now === box && event.preventDefault())
    let ends = now === edge
    if (!ends && owns(now) && (isRadio(now) || isRadio(edge))) {
      // From a radio, the next stop is out of its group.
      const all = allStops(box, branches, now)
      if (event.shiftKey) all.reverse()
      const next = stopsAfter(all, now).filter(isVisible)
      if (!next[0]) ends = isRadio(now)
      else if (isRadio(next[0]) && next.every((stop) => isRadio(stop) && sameGroup(stop, next[0] as HTMLInputElement)) && all.filter((stop) => isRadio(stop) && sameGroup(stop, next[0] as HTMLInputElement)).length > next.length) {
        event.preventDefault()
        moveFocus(next[0], { preventScroll: false })
      }
    }
    if (!ends) return
    event.preventDefault()
    if (loop) moveFocus(stops[0], { select: true, preventScroll: false })
  }
  return [{ tabIndex: -1, ...own, onKeyDown: on(own.onKeyDown, key, true) }, (...children) => createElement(Outer.Provider, { value: mine }, ...children)]
}

// ---------- The ends of the page ----------
const guards = new WeakMap<Document, { users: number; first: HTMLElement; last: HTMLElement }>()
const guard = (page: Document) => {
  const node = page.createElement('span')
  node.setAttribute('data-radix-focus-guard', '')
  node.tabIndex = 0
  Object.assign(node.style, { outline: 'none', opacity: '0', position: 'fixed', pointerEvents: 'none' })
  return node
}
/** With one stop at each end of the page, the focus never goes to the browser, and focusin always comes. */
export function useGuards(node: HTMLElement | null): void {
  useEffect(() => {
    if (!node) return
    const page = pageOf(node)
    const entry = guards.get(page) ?? { users: 0, first: guard(page), last: guard(page) }
    guards.set(page, entry)
    if (page.body.firstElementChild !== entry.first) page.body.prepend(entry.first)
    if (page.body.lastElementChild !== entry.last) page.body.append(entry.last)
    entry.users++
    return () => {
      if (--entry.users) return
      entry.first.remove()
      entry.last.remove()
      guards.delete(page)
    }
  }, [node])
}
