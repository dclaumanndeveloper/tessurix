// Tab stays inside of some elements: the focus-trap package, which focus-trap-react uses.
type Node_ = HTMLElement | SVGElement
type Value = Node_ | string
type Maybe = Value | false | undefined | null
type Check<E> = boolean | ((event: E) => boolean)
type Tell = (params: { trap: FocusTrap }) => void
export interface FocusTrapOptions {
  onActivate?: Tell | undefined
  onPostActivate?: Tell | undefined
  onPause?: Tell | undefined
  onPostPause?: Tell | undefined
  onUnpause?: Tell | undefined
  onPostUnpause?: Tell | undefined
  /** Waits before it moves the focus, such as for an animation. */
  checkCanFocusTrap?: ((containers: Node_[]) => Promise<unknown>) | undefined
  onDeactivate?: Tell | undefined
  onPostDeactivate?: Tell | undefined
  checkCanReturnFocus?: ((trigger: Node_) => Promise<unknown>) | null | undefined
  initialFocus?: Maybe | (() => Maybe | void)
  fallbackFocus?: Value | (() => Value) | undefined
  returnFocusOnDeactivate?: boolean | undefined
  setReturnFocus?: Maybe | ((before: Node_) => Maybe)
  escapeDeactivates?: Check<KeyboardEvent> | undefined
  clickOutsideDeactivates?: Check<MouseEvent | TouchEvent> | undefined
  allowOutsideClick?: Check<MouseEvent | TouchEvent> | undefined
  preventScroll?: boolean | undefined
  delayInitialFocus?: boolean | undefined
  delayReturnFocus?: boolean | undefined
  isolateSubtrees?: boolean | 'inert' | 'aria-hidden' | undefined
  document?: Document | undefined
  tabbableOptions?: TabbableOptions | undefined
  trapStack?: FocusTrap[] | undefined
  isKeyForward?: ((event: KeyboardEvent) => boolean) | undefined
  isKeyBackward?: ((event: KeyboardEvent) => boolean) | undefined
}
export interface TabbableOptions {
  displayCheck?: 'full' | 'full-native' | 'legacy-full' | 'non-zero-area' | 'none' | undefined
  getShadowRoot?: boolean | ((node: Element) => ShadowRoot | boolean | undefined) | undefined
}
export interface FocusTrap {
  active: boolean
  paused: boolean
  activate(options?: Pick<FocusTrapOptions, 'onActivate' | 'onPostActivate' | 'checkCanFocusTrap'>): FocusTrap
  deactivate(options?: Pick<FocusTrapOptions, 'onDeactivate' | 'onPostDeactivate' | 'checkCanReturnFocus'> & { returnFocus?: boolean | undefined }): FocusTrap
  pause(options?: Pick<FocusTrapOptions, 'onPause' | 'onPostPause'>): FocusTrap
  unpause(options?: Pick<FocusTrapOptions, 'onUnpause' | 'onPostUnpause'>): FocusTrap
  updateContainerElements(containers: Value | (Value | null)[] | null | undefined): FocusTrap
}

// ---------- What takes the focus ----------
const able = 'input,select,textarea,a[href],button,[tabindex],audio[controls],video[controls],[contenteditable]:not([contenteditable="false"]),details>summary:first-of-type,details'
function visible(node: Element, { displayCheck = 'full' }: TabbableOptions): boolean {
  if (displayCheck === 'none') return true
  if (displayCheck === 'non-zero-area') {
    const { width, height } = node.getBoundingClientRect()
    return width > 0 && height > 0
  }
  return node.isConnected ? node.checkVisibility({ checkVisibilityCSS: true }) : displayCheck === 'legacy-full'
}
export function isFocusable(node: Element, options: TabbableOptions = {}): boolean {
  if (!node.matches?.(able) || node.matches(':disabled') || (node as HTMLInputElement).type === 'hidden' || node.localName === 'slot') return false
  if (node.localName === 'details' && node.querySelector(':scope>summary')) return false
  return !node.closest('[inert]') && visible(node, options)
}
/** Some elements have -1 there without the attribute. */
function indexOf(node: Element): number {
  const own = (node as HTMLElement).tabIndex
  return own < 0 && !node.hasAttribute('tabindex') && (/^(audio|video|details)$/.test(node.localName) || (node as HTMLElement).isContentEditable) ? 0 : own
}
export function isTabbable(node: Element, options: TabbableOptions = {}): boolean {
  if (indexOf(node) < 0 || !isFocusable(node, options)) return false
  const { type, name, form, checked } = node as HTMLInputElement
  if (type !== 'radio' || !name || checked) return true
  // Of a group of radios, only the checked one.
  return ![...((form ?? node.getRootNode()) as ParentNode).querySelectorAll<HTMLInputElement>('input[type=radio]')].some((other) => other.checked && other.name === name && other.form === form)
}
function inside(box: ParentNode, options: TabbableOptions): Element[] {
  const { getShadowRoot: get } = options
  return [...box.querySelectorAll('*')].flatMap((node) => {
    const answer = typeof get === 'function' ? get(node) : get
    const root = answer instanceof ShadowRoot ? answer : answer ? node.shadowRoot : null
    return [node, ...(root ? inside(root, options) : [])]
  })
}
/** In the order of Tab. */
function stopsOf(box: Element, options: TabbableOptions): Node_[] {
  const all = [box, ...inside(box, options)].filter((node) => isTabbable(node, options)) as Node_[]
  const rank = (node: Element) => indexOf(node) || Number.POSITIVE_INFINITY
  return all.some((node) => indexOf(node) > 0) ? all.sort((a, b) => (rank(a) === rank(b) ? 0 : rank(a) - rank(b))) : all
}

// ---------- The trap ----------
interface Inner extends FocusTrap {
  /** Another one opened over it, or closed. */
  cover(on: boolean): void
  isolate(on: boolean): void
}
const shared: FocusTrap[] = []
/** How many times a trap changed in this page: only the last one gives the focus back. */
const turns = /* @__PURE__ */ new WeakMap<Document, number>()
const isTab = (event: KeyboardEvent) => event.key === 'Tab'
const targetOf = (event: Event) => (event.composedPath()[0] ?? event.target) as Node_
const ask = <E>(value: Check<E> | undefined, event: E) => (typeof value === 'function' ? value(event) : value)
const last = <T>(list: T[]) => list[list.length - 1]
const missing = (name: string) => new Error(`\`${name}\` was specified but was not a node, or did not return a node`)

export function createFocusTrap(elements: Value | (Value | null)[], given: FocusTrapOptions = {}): FocusTrap {
  const page = given.document ?? document
  const stack = (given.trapStack ?? shared) as Inner[]
  const options = {
    returnFocusOnDeactivate: true,
    escapeDeactivates: true as Check<KeyboardEvent>,
    delayInitialFocus: true,
    delayReturnFocus: true,
    isKeyForward: (event: KeyboardEvent) => isTab(event) && !event.shiftKey,
    isKeyBackward: (event: KeyboardEvent) => isTab(event) && event.shiftKey,
    ...(Object.fromEntries(Object.entries(given).filter(([, value]) => value !== undefined)) as object),
  } as FocusTrapOptions & Record<'isKeyForward' | 'isKeyBackward', (event: KeyboardEvent) => boolean>
  const look = options.tabbableOptions ?? {}
  let boxes: Node_[] = []
  let active = false
  let paused = false
  let byHand = false
  let before: Node_ | null = null
  let recent: Node_ | null = null
  let key: KeyboardEvent | undefined
  let timer: ReturnType<typeof setTimeout> | undefined
  let off: AbortController | undefined
  let undo: (() => void) | undefined
  /** What was still to come when it changed does not come any more. */
  let run = 0
  const turn = () => {
    const now = (turns.get(page) ?? 0) + 1
    turns.set(page, now)
    return now
  }

  const nodeOf = (name: 'initialFocus' | 'fallbackFocus' | 'setReturnFocus', strict = true): Node_ | false | null | undefined => {
    const own = options[name] as Maybe | true | ((before: Node_ | null) => Maybe)
    const value = typeof own === 'function' ? own(before) : own
    if (value === undefined || value === false) return value
    if (value === true) return undefined
    if (!value) throw missing(name)
    if (typeof value !== 'string') return value
    const found = page.querySelector<Node_>(value)
    if (!found && strict) throw new Error(`\`${name}\` as selector refers to no known node`)
    return found
  }
  const focused = (root: DocumentOrShadowRoot = page): Node_ | null => {
    const node = root.activeElement as Node_ | null
    return node?.shadowRoot?.activeElement ? focused(node.shadowRoot) : node
  }
  const boxAt = (node: Node_ | null, event?: Event) => {
    const path = event?.composedPath()
    return boxes.findIndex((box) => box.contains(node) || path?.includes(box) || (look.getShadowRoot && node && inside(box, look).includes(node)))
  }
  const check = () => {
    const groups = boxes.map((box) => stopsOf(box, look))
    if (!groups.some((group) => group.length) && !nodeOf('fallbackFocus')) throw new Error('Your focus-trap must have at least one container with at least one tabbable node in it at all times')
    if (groups.length > 1 && groups.flat().some((node) => indexOf(node) > 0)) throw new Error("At least one node with a positive tabindex was found in one of your focus-trap's multiple containers. Positive tabindexes are only supported in single-container focus-traps.")
    return groups
  }
  const first = (): Node_ | false => {
    let node = nodeOf('initialFocus', false)
    if (node === false) return false
    if (node === undefined || (node && !isFocusable(node, look))) {
      const now = focused()
      node = boxAt(now) >= 0 ? now : (check().flat()[0] ?? nodeOf('fallbackFocus'))
    } else node ??= nodeOf('fallbackFocus')
    if (!node) throw new Error('Your focus-trap needs to have at least one focusable element')
    return node
  }
  const focus = (node: Node_ | false | null | undefined): void => {
    if (node === false) return
    if (!node?.focus) {
      focus(first())
      return
    }
    recent = node
    if (node === focused()) return
    node.focus({ preventScroll: Boolean(options.preventScroll) })
    if (node.localName === 'input') (node as HTMLInputElement).select()
  }
  /** Where the focus goes from there. With undefined, the browser moves it. */
  const step = (from: Node_, back: boolean, event?: Event, always = false): Node_ | undefined => {
    const groups = check()
    const full = groups.filter((group) => group.length)
    if (!full.length) return nodeOf('fallbackFocus') as Node_
    const at = boxAt(from, event)
    if (at < 0) return back ? last(last(full) as Node_[]) : full[0]?.[0]
    const group = groups[at] as Node_[]
    const box = boxes[at] as Node_
    const index = group.indexOf(from)
    let next = index < 0 ? undefined : group[index + (back ? -1 : 1)]
    if (index < 0 && from !== box) {
      // Not a stop of Tab: the next one is the first after it.
      const all = inside(box, look) as Node_[]
      const place = all.indexOf(from)
      next = (back ? all.slice(0, Math.max(0, place)).reverse() : all.slice(place + 1)).find((node) => group.includes(node))
    }
    if (next) return always ? next : undefined
    // From one container to the other.
    const order = groups.map((other, position) => ({ other, position })).filter(({ other }) => other.length)
    const ahead = back ? order.filter(({ position }) => position < at).pop() : order.find(({ position }) => position > at)
    const to = (ahead ?? (back ? last(order) : order[0]))?.other ?? []
    return back ? last(to) : to[0]
  }

  const listen = () => {
    off?.abort()
    off = new AbortController()
    const { signal } = off
    const early = { capture: true, passive: false, signal }
    const down = (event: MouseEvent | TouchEvent) => {
      if (boxAt(targetOf(event), event) >= 0) return
      if (ask(options.clickOutsideDeactivates, event)) trap.deactivate({ returnFocus: options.returnFocusOnDeactivate })
      else if (!ask(options.allowOutsideClick, event)) event.preventDefault()
    }
    page.addEventListener(
      'focusin',
      (event) => {
        const target = targetOf(event)
        if (boxAt(target, event) >= 0) recent = target
        else if (!((target as unknown) instanceof Document)) {
          event.stopImmediatePropagation()
          // The order of positive tabindexes is not the one of the browser.
          const sorted = recent && check().flat().some((node) => indexOf(node) > 0)
          focus((sorted && step(recent as Node_, Boolean(key && options.isKeyBackward(key)), undefined, true)) || recent || first())
        }
        key = undefined
      },
      { capture: true, signal },
    )
    page.addEventListener('mousedown', down, early)
    page.addEventListener('touchstart', down, early)
    page.addEventListener(
      'click',
      (event) => {
        if (boxAt(targetOf(event), event) >= 0 || ask(options.clickOutsideDeactivates, event) || ask(options.allowOutsideClick, event)) return
        event.preventDefault()
        event.stopImmediatePropagation()
      },
      early,
    )
    page.addEventListener(
      'keydown',
      (event) => {
        const back = options.isKeyBackward(event)
        if (!back && !options.isKeyForward(event)) return
        key = event
        const next = step(targetOf(event), back, event, !isTab(event))
        if (!next) return
        if (isTab(event)) event.preventDefault()
        focus(next)
      },
      early,
    )
    page.addEventListener(
      'keydown',
      (event) => {
        if (event.key !== 'Escape' || ask(options.escapeDeactivates, event) === false) return
        event.preventDefault()
        trap.deactivate()
      },
      { signal },
    )
    // The one with the focus may leave the page.
    const watch = new MutationObserver((changes) => {
      if (recent && changes.some(({ removedNodes }) => [...removedNodes].some((node) => node.contains(recent))) && boxes.some((box) => box.isConnected)) focus(first())
    })
    for (const box of boxes) watch.observe(box, { childList: true, subtree: true })
    signal.addEventListener('abort', () => watch.disconnect())
  }
  /** Listens, and moves the focus to the inside. */
  const open = (then: () => void) => {
    const mine = ++run
    const go = () => {
      focus(first())
      if (mine === run) then()
    }
    if (options.delayInitialFocus) timer = setTimeout(go)
    listen()
    if (!options.delayInitialFocus) go()
  }
  const close = () => {
    run++
    clearTimeout(timer)
    off?.abort()
    trap.isolate(false)
  }
  const pause = (on: boolean, { onPause, onPostPause, onUnpause, onPostUnpause }: FocusTrapOptions = {}) => {
    if (paused === on) return
    paused = on
    if (on) {
      ;(onPause ?? options.onPause)?.({ trap })
      close()
      ;(onPostPause ?? options.onPostPause)?.({ trap })
      return
    }
    ;(onUnpause ?? options.onUnpause)?.({ trap })
    if (paused || !active) return
    check()
    open(() => {
      trap.isolate(true)
      ;(onPostUnpause ?? options.onPostUnpause)?.({ trap })
    })
  }

  const trap: Inner = {
    get active() {
      return active
    },
    get paused() {
      return paused
    },
    activate(own = {}) {
      if (active) return trap
      const { onActivate, onPostActivate, checkCanFocusTrap: wait } = { ...options, ...own }
      turn()
      const under = last(stack)
      if (!wait) check()
      // What is outside of the other one can take the focus again.
      if (under && !under.paused) under.isolate(false)
      active = true
      paused = byHand = false
      before = focused()
      onActivate?.({ trap })
      const mine = ++run
      const go = () => {
        if (!active || mine !== run) return
        if (wait) check()
        const now = last(stack)
        if (now !== trap) now?.cover(true)
        if (stack.includes(trap)) stack.splice(stack.indexOf(trap), 1)
        stack.push(trap)
        open(() => {
          trap.isolate(true)
          onPostActivate?.({ trap })
        })
      }
      if (wait) wait([...boxes]).then(go, go)
      else go()
      return trap
    },
    deactivate(own = {}) {
      if (!active) return trap
      const { onDeactivate, onPostDeactivate, checkCanReturnFocus: wait, returnFocus = options.returnFocusOnDeactivate } = { ...options, ...own }
      close()
      active = paused = false
      const mine = turn()
      const from = before
      if (stack.includes(trap)) stack.splice(stack.indexOf(trap), 1)
      last(stack)?.cover(false)
      onDeactivate?.({ trap })
      const target = () => {
        const node = nodeOf('setReturnFocus')
        return node || (node === false ? false : from)
      }
      const done = () => {
        if (returnFocus && turns.get(page) === mine) focus(target())
        onPostDeactivate?.({ trap })
      }
      const go = () => {
        if (options.delayReturnFocus && returnFocus) setTimeout(done)
        else done()
      }
      if (returnFocus && wait) wait(target() as Node_).then(go, go)
      else go()
      return trap
    },
    pause(own) {
      if (!active) return trap
      byHand = true
      pause(true, own)
      return trap
    },
    unpause(own) {
      if (!active) return trap
      byHand = false
      if (last(stack) === trap) pause(false, own)
      return trap
    },
    updateContainerElements(value) {
      boxes = [value].flat().flatMap((box) => (typeof box === 'string' ? (page.querySelector<Node_>(box) ?? []) : (box ?? [])))
      if (!active) return trap
      check()
      if (paused || !off || off.signal.aborted) return trap
      listen()
      trap.isolate(true)
      return trap
    },
    cover(on) {
      if (on || !byHand) pause(on)
    },
    isolate(on) {
      undo?.()
      undo = undefined
      const { isolateSubtrees: how } = options
      if (!on || !how) return
      const name = how === 'aria-hidden' ? how : 'inert'
      const around = new Set<Element>()
      const others = new Set<Element>()
      for (const box of boxes) {
        let node: Element | null | undefined = box
        while (node) {
          around.add(node)
          const parent: ParentNode | null = node.parentNode as ParentNode | null
          for (const child of parent instanceof Document ? [] : (parent?.children ?? [])) others.add(child)
          node = parent instanceof ShadowRoot ? parent.host : node.parentElement
        }
      }
      const mine = [...others].filter((node) => !around.has(node) && !/^(script|style|template)$/.test(node.localName) && (name === 'inert' ? !node.hasAttribute(name) : node.getAttribute(name) !== 'true'))
      for (const node of mine) node.setAttribute(name, name === 'inert' ? '' : 'true')
      undo = () => {
        for (const node of mine) node.removeAttribute(name)
      }
    },
  }
  return trap.updateContainerElements(elements)
}
