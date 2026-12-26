// Small things that many pages need from the browser: waiting, storage, media queries, shortcuts, what is in view.
import { effect, type Readable, type Signal, signal } from './runtime.js'

// biome-ignore lint/suspicious/noExplicitAny: the function may take anything
type Any = any
const inBrowser = typeof window !== 'undefined'

// ---- waiting
export interface DebounceOptions {
  /** Runs also on the first call. */
  leading?: boolean | undefined
  /** Runs after the calls stop. Default: true. */
  trailing?: boolean | undefined
  /** The longest wait while the calls do not stop. */
  maxWait?: number | undefined
}
export interface DebouncedControls<R = unknown> {
  /** Forgets the call that is waiting. */
  cancel: () => void
  /** Runs now the call that is waiting. */
  flush: () => R | undefined
  isPending: () => boolean
}
export type Debounced<A extends Any[], R> = ((...args: A) => R | undefined) & DebouncedControls<R>
interface InnerOptions extends DebounceOptions {
  /** Waits for the next frame, and not for a time. */
  frame?: boolean | undefined
  /** The wait ended and nothing ran. */
  settled?: (() => void) | undefined
}
/** run() happens when the calls stop for this many milliseconds. */
export function debounce<A extends Any[], R>(run: (...args: A) => R, wait = 0, options: DebounceOptions = {}): Debounced<A, R> {
  const { leading = false, trailing = true, frame = false, settled } = options as InnerOptions
  const most = options.maxWait === undefined ? undefined : Math.max(options.maxWait, wait)
  let timer: number | undefined
  let args: A | undefined
  let result: R | undefined
  let lastCall: number | undefined
  let lastRun = 0
  const stop = () => {
    if (timer !== undefined) (frame ? cancelAnimationFrame : clearTimeout)(timer)
    timer = undefined
  }
  const start = (time: number) => {
    stop()
    timer = frame ? requestAnimationFrame(check) : (setTimeout(check, time) as unknown as number)
  }
  const ready = (now: number) => {
    const since = now - (lastCall ?? 0)
    return lastCall === undefined || since >= wait || since < 0 || (most !== undefined && now - lastRun >= most)
  }
  const go = (now: number) => {
    const given = args!
    args = undefined
    lastRun = now
    return (result = run(...given))
  }
  function finish(now: number) {
    timer = undefined
    if (trailing && args) return go(now)
    args = undefined
    settled?.()
    return result
  }
  function check() {
    const now = Date.now()
    if (ready(now)) return void finish(now)
    const left = wait - (now - lastCall!)
    start(most === undefined ? left : Math.min(left, most - (now - lastRun)))
  }
  const call = (...given: A) => {
    const now = Date.now()
    const free = ready(now)
    args = given
    lastCall = now
    if (free) {
      if (timer === undefined) {
        lastRun = now
        start(wait)
        return leading ? go(now) : result
      }
      if (most !== undefined) {
        start(wait)
        return go(now)
      }
    }
    if (timer === undefined) start(wait)
    return result
  }
  return Object.assign(call, {
    cancel() {
      const waiting = timer !== undefined
      stop()
      lastRun = 0
      lastCall = args = undefined
      if (waiting) settled?.()
    },
    flush() {
      if (timer === undefined) return result
      stop()
      return finish(Date.now())
    },
    isPending: () => timer !== undefined,
  })
}
/** run() happens at most once in this many milliseconds. */
export const throttle = <A extends Any[], R>(run: (...args: A) => R, wait: number, { leading = true, trailing = true }: Omit<DebounceOptions, 'maxWait'> = {}): Debounced<A, R> => debounce(run, wait, { leading, trailing, maxWait: wait })

// ---- storage
export type StorageArea = 'local' | 'session'
/** One name in localStorage or sessionStorage. The visitor may have blocked them: reading then gives null. */
export function storageOf(area: StorageArea, key: string) {
  const place = () => (area === 'local' ? localStorage : sessionStorage)
  const kind = area + '-storage'
  const say = () => void dispatchEvent(new StorageEvent(kind, { key }))
  return {
    read(): string | null {
      try {
        return place().getItem(key)
      } catch {
        return null
      }
    },
    write(text: string) {
      place().setItem(key, text)
      say()
    },
    remove() {
      try {
        place().removeItem(key)
      } catch {
        // Nothing was saved.
      }
      say()
    },
    /** The changes of this page, of its other islands and of the other tabs. */
    watch(notify: () => void) {
      const hear = (event: Event) => {
        const { key: changed } = event as StorageEvent
        if (!changed || changed === key) notify()
      }
      addEventListener('storage', hear)
      addEventListener(kind, hear)
      return () => {
        removeEventListener('storage', hear)
        removeEventListener(kind, hear)
      }
    },
  }
}
export interface StoredOptions<T> {
  /** Default: local. session is for this tab only. */
  area?: StorageArea | undefined
  serializer?: ((value: T) => string) | undefined
  deserializer?: ((text: string) => T) | undefined
}
/** The value that was saved, or the first one when there is none or it cannot be read. */
export function parseStored<T>(text: string | null, initial: T, deserializer?: (text: string) => T): T {
  if (!text) return initial
  if (deserializer) return deserializer(text)
  if (text === 'undefined') return undefined as T
  try {
    return JSON.parse(text) as T
  } catch (error) {
    console.error('Error parsing JSON:', error)
    return initial
  }
}
export interface Stored<T> extends Signal<T> {
  /** Takes it out of the storage and goes back to the first value. */
  remove: () => void
}
/** A signal that stays in the browser of the visitor. It starts with the first value, the same as the HTML of the server. */
export function useStored<T>(key: string, initial: T, { area = 'local', serializer = JSON.stringify, deserializer }: StoredOptions<T> = {}): Stored<T> {
  const value = signal(initial)
  const place = storageOf(area, key)
  let text: string | null = null
  effect(() => {
    const follow = () => {
      const next = place.read()
      if (next === text) return
      text = next
      value.set(parseStored(next, initial, deserializer))
    }
    follow()
    return place.watch(follow)
  })
  const set = (next: T) => {
    value.set(next)
    try {
      const written = serializer(next)
      text = String(written)
      place.write(written)
    } catch (error) {
      console.warn(`${key} was not saved:`, error)
    }
  }
  return { ...value, set, remove: () => place.remove() }
}

// ---- the window
export function watchMedia(query: string, notify: () => void): () => void {
  const list = matchMedia(query)
  list.addEventListener('change', notify)
  return () => list.removeEventListener('change', notify)
}
/** Does the CSS media query apply? The server does not know it: there, and in the first drawing, it is the fallback. */
export function useMedia(query: string, fallback = false): Readable<boolean> {
  const matches = signal(fallback)
  effect(() => {
    const follow = () => matches.set(matchMedia(query).matches)
    follow()
    return watchMedia(query, follow)
  })
  return matches
}
export interface Size {
  width: number | undefined
  height: number | undefined
}
const listen = (target: EventTarget, name: string, run: (event: Any) => void, options?: boolean | AddEventListenerOptions) => {
  target.addEventListener(name, run, options)
  return () => target.removeEventListener(name, run, options)
}
/** The size of the window, not known on the server. */
export function useWindowSize(): Readable<Size> {
  const size = signal<Size>({ width: undefined, height: undefined })
  effect(() => {
    const follow = () => size.set({ width: innerWidth, height: innerHeight })
    follow()
    return listen(window, 'resize', follow)
  })
  return size
}
export type Box = 'border-box' | 'content-box' | 'device-pixel-content-box'
const boxes = { 'border-box': 'borderBoxSize', 'content-box': 'contentBoxSize', 'device-pixel-content-box': 'devicePixelContentBoxSize' } as const
/** Calls change() with the size of the element, now and each time it changes. */
export function watchSize(element: Element, change: (size: Size) => void, box: Box = 'content-box'): () => void {
  let last: Size | undefined
  const observer = new ResizeObserver(([entry]) => {
    const part = entry![boxes[box]]?.[0]
    const size = { width: part?.inlineSize, height: part?.blockSize }
    if (last && last.width === size.width && last.height === size.height) return
    last = size
    change(size)
  })
  observer.observe(element, { box })
  return () => observer.disconnect()
}
/** The size of an element: const { ref, size } = useSize(), and <div ref={ref}>. */
export function useSize(box?: Box): { ref: (element: Element) => () => void; size: Readable<Size> } {
  const size = signal<Size>({ width: undefined, height: undefined })
  return { ref: (element) => (inBrowser ? watchSize(element, size.set, box) : () => {}), size }
}
/** run() for each click outside the element: <div ref={useClickOutside(close)}>. */
export function useClickOutside(run: (event: MouseEvent | TouchEvent | FocusEvent) => void, name: 'mousedown' | 'mouseup' | 'touchstart' | 'touchend' | 'focusin' | 'focusout' = 'mousedown') {
  return (element: Element): (() => void) => {
    if (!inBrowser) return () => {}
    return listen(window, name, (event) => {
      const target = event.target as Node | null
      if (target?.isConnected && !element.contains(target)) run(event)
    })
  }
}
/** The page does not scroll until the returned function runs. reflow keeps the place of the scroll bar. */
export function lockScroll(target: HTMLElement = document.body, reflow = true): () => void {
  const { overflow, paddingRight } = target.style
  if (reflow) {
    const bar = (target === document.body ? innerWidth : target.offsetWidth) - target.scrollWidth
    target.style.paddingRight = bar + (Number.parseInt(getComputedStyle(target).paddingRight, 10) || 0) + 'px'
  }
  target.style.overflow = 'hidden'
  return () => {
    target.style.overflow = overflow
    if (reflow) target.style.paddingRight = paddingRight
  }
}
/** Did the text go to the clipboard? */
export async function copyText(text: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(text)
    return true
  } catch (error) {
    console.warn('Copy failed', error)
    return false
  }
}

// ---- time
/** A signal that follows another one only when it stops changing for this many milliseconds. */
export function useDebounced<T>(source: Readable<T>, wait: number, options?: DebounceOptions): Readable<T> {
  const late = signal(source.get())
  effect(() => {
    const change = debounce((value: T) => late.set(value), wait, options)
    let started = false
    // It also runs at once, with the value that is already here.
    const stop = source.subscribe((value) => (started ? change(value) : late.set(value)))
    started = true
    return () => {
      stop()
      change.cancel()
    }
  })
  return late
}
/** run() again and again while the component is on the page. */
export function useInterval(run: () => void, wait: number): void {
  effect(() => {
    const timer = setInterval(run, wait)
    return () => clearInterval(timer)
  })
}
/** run() once, if the component is still on the page. */
export function useTimeout(run: () => void, wait: number): void {
  effect(() => {
    const timer = setTimeout(run, wait)
    return () => clearTimeout(timer)
  })
}

// ---- in view
export interface ObserveOptions {
  /** The element that scrolls. Default: the window. */
  root?: Element | Document | null | undefined
  rootMargin?: string | undefined
  scrollMargin?: string | undefined
  /** How much of the element has to be in view, from 0 to 1. */
  threshold?: number | number[] | undefined
  trackVisibility?: boolean | undefined
  delay?: number | undefined
}
export type InViewCallback = (inView: boolean, entry: IntersectionObserverEntry) => void
interface Group {
  observer: IntersectionObserver
  elements: Map<Element, Set<InViewCallback>>
}
const groups = /* @__PURE__ */ new Map<Element | Document | null, Map<string, Group>>()
let withoutObserver: boolean | undefined
/** What to answer in a browser without IntersectionObserver. */
export function defaultFallbackInView(inView: boolean | undefined): void {
  withoutObserver = inView
}
/** Calls back when the element comes into view and when it leaves. Equal options share one observer. */
export function observe(element: Element, callback: InViewCallback, options: ObserveOptions = {}, fallback: boolean | undefined = withoutObserver): () => void {
  if (typeof IntersectionObserver === 'undefined') {
    if (fallback === undefined) throw new Error('This browser has no IntersectionObserver.')
    const bounds = element.getBoundingClientRect()
    callback(fallback, { isIntersecting: fallback, target: element, intersectionRatio: typeof options.threshold === 'number' ? options.threshold : 0, time: 0, boundingClientRect: bounds, intersectionRect: bounds, rootBounds: bounds })
    return () => {}
  }
  const { root = null, rootMargin, scrollMargin, threshold, trackVisibility, delay } = options
  const given = Object.fromEntries(Object.entries({ rootMargin, scrollMargin, threshold, trackVisibility, delay }).filter(([, value]) => value !== undefined))
  const key = JSON.stringify(given)
  const inRoot = groups.get(root) ?? new Map<string, Group>()
  groups.set(root, inRoot)
  let group = inRoot.get(key)
  if (!group) {
    const elements: Group['elements'] = new Map()
    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          const inView = entry.isIntersecting && observer.thresholds.some((least) => entry.intersectionRatio >= least)
          for (const run of [...(elements.get(entry.target) ?? [])]) run(inView, entry)
        }
      },
      { root, ...given },
    )
    group = { observer, elements }
    inRoot.set(key, group)
  }
  const { observer, elements } = group
  // The same function may be asked for twice.
  const own: InViewCallback = (inView, entry) => callback(inView, entry)
  const callbacks = elements.get(element) ?? new Set()
  elements.set(element, callbacks.add(own))
  observer.observe(element)
  return () => {
    if (!callbacks.delete(own) || callbacks.size) return
    elements.delete(element)
    observer.unobserve(element)
    if (elements.size) return
    observer.disconnect()
    inRoot.delete(key)
    if (!inRoot.size) groups.delete(root)
  }
}
/** Watches until the callback answers true. */
export function observeUntil(element: Element, callback: (...args: Parameters<InViewCallback>) => boolean, options?: ObserveOptions, fallback?: boolean): () => void {
  let done = false
  let stop: (() => void) | undefined
  stop = observe(
    element,
    (inView, entry) => {
      if (done || !callback(inView, entry)) return
      done = true
      stop?.()
    },
    options,
    fallback,
  )
  if (done) stop()
  return stop
}
export interface InViewOptions extends ObserveOptions {
  /** After the first time it stays true. */
  once?: boolean | undefined
}
/** Is the element in view? const { ref, inView } = useInView({ once: true }), and <section ref={ref}>. */
export function useInView({ once = false, ...options }: InViewOptions = {}): { ref: (element: Element) => () => void; inView: Readable<boolean> } {
  const inView = signal(false)
  const ref = (element: Element) => {
    if (!inBrowser) return () => {}
    return observeUntil(
      element,
      (now) => {
        inView.set(now)
        return now && once
      },
      options,
    )
  }
  return { ref, inView }
}

// ---- shortcuts
export type Keys = string | readonly string[]
export type Scopes = string | readonly string[]
export type FormTags = 'input' | 'textarea' | 'select' | 'INPUT' | 'TEXTAREA' | 'SELECT' | 'searchbox' | 'slider' | 'spinbutton' | 'menuitem' | 'menuitemcheckbox' | 'menuitemradio' | 'option' | 'radio' | 'textbox'
export interface Hotkey {
  alt?: boolean
  ctrl?: boolean
  meta?: boolean
  shift?: boolean
  /** Command in macOS, and Control in the other systems. */
  mod?: boolean
  useKey?: boolean
  keys?: readonly string[]
  scopes?: Scopes
  description?: string | undefined
  isSequence?: boolean
  hotkey: string
  metadata?: Record<string, unknown> | undefined
}
export type HotkeyCallback = (event: KeyboardEvent, hotkey: Hotkey) => void
export type Trigger = boolean | ((event: KeyboardEvent, hotkey: Hotkey) => boolean)
export interface ShortcutOptions {
  enabled?: Trigger | undefined
  /** By default the shortcuts do not work while the visitor writes in a field. */
  enableOnFormTags?: readonly FormTags[] | boolean | undefined
  enableOnContentEditable?: boolean | undefined
  ignoreEventWhen?: ((event: KeyboardEvent) => boolean) | undefined
  /** Between the keys of a shortcut. Default: + */
  splitKey?: string | undefined
  /** Between shortcuts. Default: a comma. */
  delimiter?: string | undefined
  scopes?: Scopes | undefined
  keyup?: boolean | undefined
  keydown?: boolean | undefined
  preventDefault?: Trigger | undefined
  description?: string | undefined
  document?: Document | undefined
  ignoreModifiers?: boolean | undefined
  eventListenerOptions?: AddEventListenerOptions | boolean | undefined
  /** Compares the letter that was written, and not the place of the key. */
  useKey?: boolean | undefined
  sequenceTimeoutMs?: number | undefined
  /** Between keys that come one after the other, such as g>h. */
  sequenceSplitKey?: string | undefined
  metadata?: Record<string, unknown> | undefined
}
const modifiers = ['shift', 'alt', 'meta', 'mod', 'ctrl', 'control']
const aliases: Record<string, string> = { esc: 'escape', return: 'enter', left: 'arrowleft', right: 'arrowright', up: 'arrowup', down: 'arrowdown', shiftleft: 'shift', shiftright: 'shift', altleft: 'alt', altright: 'alt', metaleft: 'meta', metaright: 'meta', osleft: 'meta', osright: 'meta', controlleft: 'ctrl', controlright: 'ctrl' }
/** The name of a key, the same for KeyK and k. */
export const keyName = (code: string): string => {
  const name = code.trim().toLowerCase()
  return (aliases[name] ?? name).replace(/key|digit|numpad/, '')
}
const isMac = () => /mac/i.test(navigator.userAgent) && !/iphone|ipad|ipod/i.test(navigator.userAgent)
/** The keys that are down now. */
const pressed = /* @__PURE__ */ followKeys()
function followKeys() {
  const down = new Set<string>()
  if (!inBrowser) return down
  const clear = () => down.clear()
  document.addEventListener('keydown', ({ code }) => code && press(down, code), true)
  document.addEventListener('keyup', ({ code }) => code && release(down, code), true)
  document.addEventListener('visibilitychange', clear)
  addEventListener('blur', clear)
  addEventListener('focus', clear)
  addEventListener('contextmenu', () => setTimeout(clear, 0))
  return down
}
function press(down: Set<string>, code: string) {
  // macOS does not say when a letter goes up while Command is down.
  if (down.has('meta')) for (const key of [...down]) if (!modifiers.includes(key)) down.delete(key)
  down.add(keyName(code))
}
function release(down: Set<string>, code: string) {
  if (keyName(code) === 'meta') down.clear()
  else down.delete(keyName(code))
}
/** Are all these keys down now? */
export function isHotkeyPressed(key: Keys, delimiter = ','): boolean {
  return (typeof key === 'string' ? key.split(delimiter) : key).every((name) => pressed.has(name.trim().toLowerCase()))
}
/** The shortcuts of a text such as "mod+k, g>h". */
export function parseShortcuts(keys: Keys, { delimiter = ',', splitKey = '+', sequenceSplitKey = '>', useKey = false, description, metadata }: ShortcutOptions = {}): Hotkey[] {
  return (typeof keys === 'string' ? keys : keys.join(delimiter))
    .toLowerCase()
    .split(delimiter)
    .map((text) => {
      const hotkey = text.trim()
      const isSequence = hotkey.includes(sequenceSplitKey)
      if (isSequence && hotkey.includes(splitKey)) console.warn(`Hotkey ${hotkey} contains both ${splitKey} and ${sequenceSplitKey} which is not supported.`)
      const names = hotkey.split(isSequence ? sequenceSplitKey : splitKey).map(keyName)
      const has = (name: string) => names.includes(name)
      return { alt: has('alt'), ctrl: has('ctrl') || has('control'), shift: has('shift'), meta: has('meta'), mod: has('mod'), useKey, keys: names.filter((name) => !modifiers.includes(name)), description, isSequence, hotkey, metadata }
    })
}
const fieldTags = ['input', 'textarea', 'select', 'searchbox', 'slider', 'spinbutton', 'menuitem', 'menuitemcheckbox', 'menuitemradio', 'option', 'radio', 'textbox']
/** The field that got the key, also inside a web component. */
function isOn(event: KeyboardEvent, tags: readonly string[] | boolean) {
  const target = event.target as HTMLElement | null
  const real = (target?.tagName?.includes('-') && event.composed ? event.composedPath()[0] : target) as HTMLElement | null | undefined
  const tag = real?.tagName?.toLowerCase()
  if (!tag) return false
  return typeof tags === 'boolean' ? tags : tags.some((name) => name.toLowerCase() === tag || name === real!.role)
}
const loose = ['ctrl', 'control', 'unknown', 'meta', 'alt', 'shift', 'os']
function fits(event: KeyboardEvent, { alt, meta, mod, shift, ctrl, keys = [], useKey }: Hotkey, ignoreModifiers = false) {
  const code = keyName(event.code)
  const { altKey, shiftKey, metaKey, ctrlKey } = event
  if (!useKey && !keys.includes(code) && !loose.includes(code)) return false
  if (!ignoreModifiers) {
    if (alt !== altKey && code !== 'alt') return false
    if (shift !== shiftKey && code !== 'shift') return false
    if (mod) {
      if (!(isMac() ? metaKey : ctrlKey)) return false
    } else {
      if (meta !== metaKey && code !== 'meta' && code !== 'os') return false
      if (ctrl !== ctrlKey && code !== 'ctrl' && code !== 'control') return false
    }
    // AltGr writes a letter, and is not a shortcut.
    if (event.getModifierState?.('AltGraph') && !alt && !ctrl && !mod && !['alt', 'ctrl', 'control'].includes(code)) return false
  }
  if (useKey && keys.length === 1) return keys.includes(event.key.toLowerCase())
  if (!keys.length) return true
  return keys.includes(code) && (keys.length === 1 || keys.every((key) => pressed.has(key)))
}
/** callback() when the visitor presses the keys. target: only while the focus is inside it. Returns the function that stops. */
export function shortcut(keys: Keys, callback: HotkeyCallback, options: ShortcutOptions = {}, target?: Element | null): () => void {
  const { enabled, enableOnFormTags = false, enableOnContentEditable, ignoreEventWhen, preventDefault, ignoreModifiers, eventListenerOptions, sequenceTimeoutMs = 1000, splitKey = '+', sequenceSplitKey = '>' } = options
  if (enabled === false) return () => {}
  const place: Element | Document = target ?? options.document ?? document
  const items = parseShortcuts(keys, options)
    .filter(({ hotkey }) => !(hotkey.includes(splitKey) && hotkey.includes(sequenceSplitKey)))
    .map((hotkey) => ({ hotkey, at: 0, timer: undefined as ReturnType<typeof setTimeout> | undefined }))
  // With both keydown and keyup, one press runs once.
  let ran = false
  const prevent = (event: KeyboardEvent, hotkey: Hotkey) => {
    if (typeof preventDefault === 'function' ? preventDefault(event, hotkey) : preventDefault) event.preventDefault()
  }
  const hear = (event: KeyboardEvent, up: boolean) => {
    if (isOn(event, fieldTags) && !isOn(event, enableOnFormTags)) return
    if ((event.target as HTMLElement | null)?.isContentEditable && !enableOnContentEditable) return
    for (const item of items) {
      const { hotkey } = item
      const { keys: wanted = [] } = hotkey
      if (hotkey.isSequence) {
        clearTimeout(item.timer)
        item.timer = setTimeout(() => {
          item.at = 0
        }, sequenceTimeoutMs)
        const now = hotkey.useKey ? event.key : keyName(event.code)
        if (modifiers.includes(now.toLowerCase())) continue
        item.at = now === wanted[item.at] ? item.at + 1 : 0
        if (item.at && item.at < wanted.length) continue
        clearTimeout(item.timer)
        if (!item.at) continue
        item.at = 0
        prevent(event, hotkey)
        callback(event, hotkey)
      } else if (fits(event, hotkey, ignoreModifiers) || wanted.includes('*')) {
        if (ignoreEventWhen?.(event) || (up && ran)) return
        prevent(event, hotkey)
        if (typeof enabled === 'function' && !enabled(event, hotkey)) return
        callback(event, hotkey)
        if (!up) ran = true
      }
    }
  }
  const down = (event: Event) => {
    const key = event as KeyboardEvent
    // The browser fills a field by itself with an event without a key.
    if (key.code === undefined) return
    press(pressed, key.code)
    if (options.keydown ?? options.keyup !== true) hear(key, false)
  }
  const up = (event: Event) => {
    const key = event as KeyboardEvent
    if (key.code === undefined) return
    release(pressed, key.code)
    ran = false
    if (options.keyup) hear(key, true)
  }
  const stops = [listen(place, 'keyup', up, eventListenerOptions), listen(place, 'keydown', down, eventListenerOptions)]
  return () => {
    for (const stop of stops) stop()
    for (const { timer } of items) clearTimeout(timer)
  }
}
/** A shortcut of the page, such as useShortcut('mod+k', open), while the component is on it. */
export function useShortcut(keys: Keys, callback: HotkeyCallback, options?: ShortcutOptions): void {
  effect(() => shortcut(keys, callback, options))
}

// ---- scripts from other places
export type ScriptStatus = 'idle' | 'loading' | 'ready' | 'error'
const scriptOf = (src: string) => document.querySelector<HTMLScriptElement>(`script[src="${CSS.escape(src)}"]`)
export const scriptStatus = (src: string): ScriptStatus => (scriptOf(src)?.getAttribute('data-status') as ScriptStatus | null) ?? 'loading'
/** Puts the script in the page once, and calls notify when it loads or fails. */
export function loadScript(src: string, notify: () => void, { id, remove = false }: { id?: string | undefined; remove?: boolean | undefined } = {}): () => void {
  let script = scriptOf(src)
  if (!script) {
    script = Object.assign(document.createElement('script'), { src, async: true, ...(id && { id }) })
    script.setAttribute('data-status', 'loading')
    document.body.append(script)
  }
  const found = script
  const end = ({ type }: Event) => {
    found.setAttribute('data-status', type === 'load' ? 'ready' : 'error')
    notify()
  }
  const stops = [listen(found, 'load', end), listen(found, 'error', end)]
  return () => {
    for (const stop of stops) stop()
    if (remove) found.remove()
  }
}
