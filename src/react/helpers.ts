// The small helpers for React, with the names of usehooks-ts, use-debounce, react-intersection-observer and react-hotkeys-hook.
import {
  createContext,
  createElement,
  type DependencyList,
  type Dispatch,
  type ElementType,
  type HTMLProps,
  type ReactNode,
  type RefCallback,
  type RefObject,
  type SetStateAction,
  useCallback,
  useContext,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
} from 'react'
import {
  type Box,
  copyText,
  type Debounced,
  type DebounceOptions,
  debounce,
  type Hotkey,
  type HotkeyCallback,
  type InViewCallback,
  type Keys,
  keyName,
  loadScript,
  lockScroll,
  type ObserveOptions,
  observeUntil,
  parseShortcuts,
  parseStored,
  type ScriptStatus,
  type ShortcutOptions,
  type Size,
  type StorageArea,
  scriptStatus,
  shortcut,
  storageOf,
  watchMedia,
  watchSize,
} from '../helpers.js'

export { type Debounced, type DebounceOptions, debounce, defaultFallbackInView, type Hotkey, type HotkeyCallback, isHotkeyPressed, type Keys, type ObserveOptions, observe, type ScriptStatus, type ShortcutOptions, type Size, throttle } from '../helpers.js'

// biome-ignore lint/suspicious/noExplicitAny: the function may take anything
type Any = any
const nothing = () => () => {}
const inBrowser = typeof window !== 'undefined'
/** React only runs it in the browser, and draws the same HTML as the server before it. */
export const useIsomorphicLayoutEffect: typeof useLayoutEffect = inBrowser ? useLayoutEffect : useEffect
/** The value of the last drawing, for what runs later. */
function useLatest<T>(value: T): RefObject<T> {
  const latest = useRef(value)
  latest.current = value
  return latest
}

// ---- state
export function useBoolean(defaultValue = false): { value: boolean; setValue: Dispatch<SetStateAction<boolean>>; setTrue: () => void; setFalse: () => void; toggle: () => void } {
  if (typeof defaultValue !== 'boolean') throw new Error('defaultValue must be `true` or `false`')
  const [value, setValue] = useState(defaultValue)
  const setTrue = useCallback(() => setValue(true), [])
  const setFalse = useCallback(() => setValue(false), [])
  const toggle = useCallback(() => setValue((now) => !now), [])
  return { value, setValue, setTrue, setFalse, toggle }
}
export function useToggle(defaultValue?: boolean): [boolean, () => void, Dispatch<SetStateAction<boolean>>] {
  const { value, toggle, setValue } = useBoolean(!!defaultValue)
  return [value, toggle, setValue]
}
export function useCounter(initialValue = 0): { count: number; increment: () => void; decrement: () => void; reset: () => void; setCount: Dispatch<SetStateAction<number>> } {
  const [count, setCount] = useState(initialValue)
  const increment = useCallback(() => setCount((now) => now + 1), [])
  const decrement = useCallback(() => setCount((now) => now - 1), [])
  const reset = useCallback(() => setCount(initialValue), [initialValue])
  return { count, increment, decrement, reset, setCount }
}
export interface CountdownOptions {
  countStart: number
  intervalMs?: number
  isIncrement?: boolean
  countStop?: number
}
export function useCountdown({ countStart, countStop = 0, intervalMs = 1000, isIncrement = false }: CountdownOptions): [number, { startCountdown: () => void; stopCountdown: () => void; resetCountdown: () => void }] {
  const { count, setCount, reset } = useCounter(countStart)
  const { value: running, setTrue: startCountdown, setFalse: stopCountdown } = useBoolean()
  const resetCountdown = useCallback(() => {
    stopCountdown()
    reset()
  }, [stopCountdown, reset])
  useInterval(() => (count === countStop ? stopCountdown() : setCount((now) => now + (isIncrement ? 1 : -1))), running ? intervalMs : null)
  return [count, { startCountdown, stopCountdown, resetCountdown }]
}
export type MapOrEntries<K, V> = Map<K, V> | [K, V][]
export interface UseMapActions<K, V> {
  set: (key: K, value: V) => void
  setAll: (entries: MapOrEntries<K, V>) => void
  remove: (key: K) => void
  reset: () => void
}
export function useMap<K, V>(initialState: MapOrEntries<K, V> = []): [Omit<Map<K, V>, 'set' | 'clear' | 'delete'>, UseMapActions<K, V>] {
  const [map, setMap] = useState(() => new Map(initialState))
  const actions = useMemo<UseMapActions<K, V>>(
    () => ({
      set: (key, value) => setMap((now) => new Map(now).set(key, value)),
      setAll: (entries) => setMap(new Map(entries)),
      remove: (key) =>
        setMap((now) => {
          const next = new Map(now)
          next.delete(key)
          return next
        }),
      reset: () => setMap(new Map()),
    }),
    [],
  )
  return [map, actions]
}
export function useStep(maxStep: number): [number, { goToNextStep: () => void; goToPrevStep: () => void; reset: () => void; canGoToNextStep: boolean; canGoToPrevStep: boolean; setStep: Dispatch<SetStateAction<number>> }] {
  const [step, put] = useState(1)
  const canGoToNextStep = step < maxStep
  const canGoToPrevStep = step > 1
  const setStep = useCallback(
    (next: SetStateAction<number>) => {
      const wanted = typeof next === 'function' ? next(step) : next
      if (!(wanted >= 1 && wanted <= maxStep)) throw new Error('Step not valid')
      put(wanted)
    },
    [maxStep, step],
  )
  const goToNextStep = useCallback(() => put((now) => Math.min(now + 1, Math.max(now, maxStep))), [maxStep])
  const goToPrevStep = useCallback(() => put((now) => (now > 1 ? now - 1 : now)), [])
  const reset = useCallback(() => put(1), [])
  return [step, { goToNextStep, goToPrevStep, canGoToNextStep, canGoToPrevStep, setStep, reset }]
}

// ---- the life of the component
/** false in the HTML of the server and in the first drawing. */
export const useIsClient = (): boolean =>
  useSyncExternalStore(
    nothing,
    () => true,
    () => false,
  )
export function useIsMounted(): () => boolean {
  const mounted = useRef(false)
  useEffect(() => {
    mounted.current = true
    return () => {
      mounted.current = false
    }
  }, [])
  return useCallback(() => mounted.current, [])
}
export function useUnmount(func: () => void): void {
  const run = useLatest(func)
  useEffect(() => () => run.current(), [run])
}
export function useInterval(callback: () => void, delay: number | null): void {
  const run = useLatest(callback)
  useEffect(() => {
    if (delay === null) return
    const timer = setInterval(() => run.current(), delay)
    return () => clearInterval(timer)
  }, [delay, run])
}
export function useTimeout(callback: () => void, delay: number | null): void {
  const run = useLatest(callback)
  useEffect(() => {
    if (!delay && delay !== 0) return
    const timer = setTimeout(() => run.current(), delay)
    return () => clearTimeout(timer)
  }, [delay, run])
}
/** A function that stays the same and always runs the one of the last drawing. */
export function useEventCallback<A extends unknown[], R>(fn: (...args: A) => R): (...args: A) => R
export function useEventCallback<A extends unknown[], R>(fn: ((...args: A) => R) | undefined): ((...args: A) => R) | undefined
export function useEventCallback<A extends unknown[], R>(fn: ((...args: A) => R) | undefined) {
  const run = useRef<((...args: A) => R) | undefined>(() => {
    throw new Error('Cannot call an event handler while rendering.')
  })
  useIsomorphicLayoutEffect(() => {
    run.current = fn
  }, [fn])
  return useCallback((...args: A) => run.current?.(...args), [])
}

// ---- waiting
/** The options of use-debounce. */
export interface Options extends DebounceOptions {
  /** Runs what is waiting when the visitor leaves the page or the component goes away. */
  flushOnExit?: boolean | undefined
  debounceOnServer?: boolean | undefined
}
export type CallOptions = Omit<Options, 'maxWait' | 'debounceOnServer'>
export type ControlFunctions<R = unknown> = Pick<Debounced<Any[], R>, 'cancel' | 'flush' | 'isPending'>
export type DebouncedState<T extends (...args: Any) => Any> = Debounced<Parameters<T>, ReturnType<T>>
export type { DebouncedState as DebounceState }

/** The function waits until the calls stop. It stays the same between drawings, and runs the code of the last one. */
export function useDebouncedCallback<T extends (...args: Any) => Any>(func: T, wait?: number, { leading, trailing, maxWait, flushOnExit = false, debounceOnServer = false }: Options = {}, forceUpdate?: Dispatch<SetStateAction<object>>): DebouncedState<T> {
  if (typeof func !== 'function') throw new TypeError('Expected a function')
  const latest = useLatest({ func, flushOnExit, forceUpdate })
  const debounced = useMemo(() => {
    const options = { leading, trailing, maxWait, frame: !wait && wait !== 0 ? inBrowser : false, settled: () => latest.current.forceUpdate?.({}) }
    const made = debounce((...args: Parameters<T>): ReturnType<T> => latest.current.func(...args), wait ?? 0, options)
    if (inBrowser || debounceOnServer) return made
    return Object.assign(() => undefined, made)
  }, [leading, trailing, maxWait, wait, debounceOnServer, latest])
  useEffect(() => {
    const leave = () => latest.current.flushOnExit && document.visibilityState === 'hidden' && debounced.flush()
    document.addEventListener('visibilitychange', leave)
    return () => {
      document.removeEventListener('visibilitychange', leave)
      if (latest.current.flushOnExit && debounced.isPending()) debounced.flush()
      debounced.cancel()
    }
  }, [debounced, latest])
  return debounced
}
/** At most one call in this many milliseconds. */
export function useThrottledCallback<T extends (...args: Any) => Any>(func: T, wait: number, { leading = true, trailing = true, flushOnExit = false }: CallOptions = {}): DebouncedState<T> {
  return useDebouncedCallback(func, wait, { maxWait: wait, leading, trailing, flushOnExit })
}
type ValueOptions<T> = DebounceOptions & { equalityFn?: ((left: T, right: T) => boolean) | undefined }
function useLate<T>(value: T, wait: number | undefined, { equalityFn = Object.is, ...options }: ValueOptions<T>): [T, DebouncedState<(value: T) => void>] {
  const [late, setLate] = useState<{ value: T }>({ value })
  const put = useDebouncedCallback((next: T) => setLate({ value: next }), wait, options)
  const last = useRef(value)
  useEffect(() => {
    if (equalityFn(last.current, value)) return
    last.current = value
    put(value)
  })
  return [late.value, put]
}
/** The value, only after it stops changing for this many milliseconds. */
export const useDebounce = <T>(value: T, delay?: number, options: ValueOptions<T> = {}): [T, DebouncedState<(value: T) => void>] => useLate(value, delay, options)
export function useDebounceValue<T>(initialValue: T | (() => T), delay: number, options: ValueOptions<T> = {}): [T, DebouncedState<(value: T) => void>] {
  return useLate(typeof initialValue === 'function' ? (initialValue as () => T)() : initialValue, delay, options)
}
export function useDebounceCallback<T extends (...args: Any) => Any>(func: T, delay = 500, options?: DebounceOptions): DebouncedState<T> {
  return useDebouncedCallback(func, delay, options)
}

// ---- storage
export interface UseStorageOptions<T> {
  serializer?: ((value: T) => string) | undefined
  deserializer?: ((text: string) => T) | undefined
  /** Not needed: the first drawing is always the one of the server, and the saved value comes right after it. */
  initializeWithValue?: boolean | undefined
}
/** The text that is saved, which is null on the server and in the first drawing. */
function useSaved(area: StorageArea, key: string) {
  const place = useMemo(() => storageOf(area, key), [area, key])
  return { place, text: useSyncExternalStore(place.watch, place.read, () => null) }
}
function useStorage<T>(area: StorageArea, key: string, initialValue: T | (() => T), { serializer, deserializer }: UseStorageOptions<T> = {}): [T, Dispatch<SetStateAction<T>>, () => void] {
  const { place, text } = useSaved(area, key)
  const [first, setFirst] = useState(initialValue)
  const latest = useLatest({ place, serializer, deserializer, initialValue, first })
  const read = useCallback(
    (saved: string | null): T => {
      const { initialValue: start, first: now, deserializer: parse } = latest.current
      return parseStored(saved, typeof start === 'function' ? now : start, parse)
    },
    [latest],
  )
  // Only a new text makes a new value.
  const value = useMemo(() => read(text), [read, text])
  const shown = text ? value : typeof initialValue === 'function' ? first : initialValue
  const set = useCallback(
    (next: SetStateAction<T>) => {
      const { place: into, serializer: write = JSON.stringify } = latest.current
      try {
        const now = typeof next === 'function' ? (next as (now: T) => T)(read(into.read())) : next
        into.write(String(write(now)))
      } catch (error) {
        console.warn(`Error setting ${area}Storage key “${key}”:`, error)
      }
    },
    [latest, read, area, key],
  )
  const remove = useCallback(() => {
    const { place: from, initialValue: start } = latest.current
    if (typeof start === 'function') setFirst(start as () => T)
    from.remove()
  }, [latest])
  return [shown, set, remove]
}
/** State that stays in the browser: const [cor, setCor] = useLocalStorage('cor', 'azul'). */
export const useLocalStorage = <T>(key: string, initialValue: T | (() => T), options?: UseStorageOptions<T>): [T, Dispatch<SetStateAction<T>>, () => void] => useStorage('local', key, initialValue, options)
/** The same, only for this tab. */
export const useSessionStorage = <T>(key: string, initialValue: T | (() => T), options?: UseStorageOptions<T>): [T, Dispatch<SetStateAction<T>>, () => void] => useStorage('session', key, initialValue, options)
type ReadOptions<T, First extends boolean> = { deserializer?: ((text: string) => T) | undefined; initializeWithValue: First }
export function useReadLocalStorage<T>(key: string, options: ReadOptions<T, false>): T | null | undefined
export function useReadLocalStorage<T>(key: string, options?: Partial<ReadOptions<T, true>>): T | null
export function useReadLocalStorage<T>(key: string, { deserializer }: Partial<ReadOptions<T, boolean>> = {}): T | null | undefined {
  const { text } = useSaved('local', key)
  const parse = useLatest(deserializer)
  return useMemo(() => parseStored<T | null>(text, null, parse.current), [text, parse])
}

// ---- the window
export interface UseMediaQueryOptions {
  /** For the server and the first drawing. */
  defaultValue?: boolean | undefined
  initializeWithValue?: boolean | undefined
}
export function useMediaQuery(query: string, { defaultValue = false }: UseMediaQueryOptions = {}): boolean {
  const watch = useCallback((notify: () => void) => watchMedia(query, notify), [query])
  return useSyncExternalStore(
    watch,
    () => matchMedia(query).matches,
    () => defaultValue,
  )
}
const darkQuery = '(prefers-color-scheme: dark)'
export interface DarkModeOptions extends UseMediaQueryOptions {
  localStorageKey?: string | undefined
}
export function useDarkMode({ defaultValue, localStorageKey = 'usehooks-ts-dark-mode' }: DarkModeOptions = {}): { isDarkMode: boolean; toggle: () => void; enable: () => void; disable: () => void; set: (value: boolean) => void } {
  const system = useMediaQuery(darkQuery, { defaultValue })
  const [isDarkMode, set] = useLocalStorage(localStorageKey, defaultValue ?? system)
  // The choice of the visitor stays until the device changes.
  useEffect(() => watchMedia(darkQuery, () => set(matchMedia(darkQuery).matches)), [set])
  const actions = useMemo(() => ({ toggle: () => set((now) => !now), enable: () => set(true), disable: () => set(false), set: (value: boolean) => set(value) }), [set])
  return { isDarkMode, ...actions }
}
export type TernaryDarkMode = 'system' | 'dark' | 'light'
export interface TernaryDarkModeOptions {
  defaultValue?: TernaryDarkMode | undefined
  localStorageKey?: string | undefined
  initializeWithValue?: boolean | undefined
}
export interface TernaryDarkModeReturn {
  isDarkMode: boolean
  ternaryDarkMode: TernaryDarkMode
  setTernaryDarkMode: Dispatch<SetStateAction<TernaryDarkMode>>
  toggleTernaryDarkMode: () => void
}
export function useTernaryDarkMode({ defaultValue = 'system', localStorageKey = 'usehooks-ts-ternary-dark-mode' }: TernaryDarkModeOptions = {}): TernaryDarkModeReturn {
  const system = useMediaQuery(darkQuery)
  const [ternaryDarkMode, setTernaryDarkMode] = useLocalStorage<TernaryDarkMode>(localStorageKey, defaultValue)
  const toggleTernaryDarkMode = useCallback(() => setTernaryDarkMode((now) => ({ light: 'system', system: 'dark', dark: 'light' })[now] as TernaryDarkMode), [setTernaryDarkMode])
  return { isDarkMode: ternaryDarkMode === 'dark' || (ternaryDarkMode === 'system' && system), ternaryDarkMode, setTernaryDarkMode, toggleTernaryDarkMode }
}
/** Text of what the window says now, so equal answers do not draw again. */
function useOnResize(read: () => string, wait: number | undefined) {
  const watch = useCallback(
    (notify: () => void) => {
      const late = wait ? debounce(notify, wait) : undefined
      addEventListener('resize', late ?? notify)
      return () => {
        removeEventListener('resize', late ?? notify)
        late?.cancel()
      }
    },
    [wait],
  )
  return useSyncExternalStore(watch, read, () => '')
}
export interface WindowSize<T extends number | undefined = number | undefined> {
  width: T
  height: T
}
interface ResizeOptions<First extends boolean> {
  initializeWithValue: First
  debounceDelay?: number | undefined
}
/** undefined on the server and in the first drawing. */
export function useWindowSize(options: ResizeOptions<false>): WindowSize
export function useWindowSize(options?: Partial<ResizeOptions<true>>): WindowSize<number>
export function useWindowSize({ debounceDelay }: Partial<ResizeOptions<boolean>> = {}): WindowSize {
  const text = useOnResize(() => innerWidth + ' ' + innerHeight, debounceDelay)
  return useMemo(() => {
    const [width, height] = text ? text.split(' ').map(Number) : []
    return { width, height }
  }, [text])
}
export function useScreen(options: ResizeOptions<false>): Screen | undefined
export function useScreen(options?: Partial<ResizeOptions<true>>): Screen
export function useScreen({ debounceDelay }: Partial<ResizeOptions<boolean>> = {}): Screen | undefined {
  const text = useOnResize(() => [screen.width, screen.height, screen.availWidth, screen.availHeight, screen.orientation?.type].join(' '), debounceDelay)
  return useMemo(() => {
    if (!text) return undefined
    const { width, height, availHeight, availWidth, colorDepth, orientation, pixelDepth } = screen
    return { width, height, availHeight, availWidth, colorDepth, orientation, pixelDepth }
  }, [text])
}
type Target<T> = RefObject<T> | RefObject<T | null>
export function useEventListener<K extends keyof MediaQueryListEventMap>(eventName: K, handler: (event: MediaQueryListEventMap[K]) => void, element: Target<MediaQueryList>, options?: boolean | AddEventListenerOptions): void
export function useEventListener<K extends keyof WindowEventMap>(eventName: K, handler: (event: WindowEventMap[K]) => void, element?: undefined, options?: boolean | AddEventListenerOptions): void
export function useEventListener<K extends keyof HTMLElementEventMap & keyof SVGElementEventMap, T extends Element>(eventName: K, handler: ((event: HTMLElementEventMap[K]) => void) | ((event: SVGElementEventMap[K]) => void), element: Target<T>, options?: boolean | AddEventListenerOptions): void
export function useEventListener<K extends keyof DocumentEventMap>(eventName: K, handler: (event: DocumentEventMap[K]) => void, element: Target<Document>, options?: boolean | AddEventListenerOptions): void
export function useEventListener(eventName: string, handler: (event: Any) => void, element?: RefObject<EventTarget | null>, options?: boolean | AddEventListenerOptions): void {
  const run = useLatest(handler)
  useEffect(() => {
    const target = element?.current ?? window
    if (!target.addEventListener) return
    const listener = (event: Event) => run.current(event)
    target.addEventListener(eventName, listener, options)
    return () => target.removeEventListener(eventName, listener, options)
  }, [eventName, element, options, run])
}
export const useClickAnyWhere = (handler: (event: MouseEvent) => void): void => useEventListener('click', handler)
type OutsideEvent = 'mousedown' | 'mouseup' | 'touchstart' | 'touchend' | 'focusin' | 'focusout'
export function useOnClickOutside<T extends HTMLElement = HTMLElement>(ref: Target<T> | Target<T>[], handler: (event: MouseEvent | TouchEvent | FocusEvent) => void, eventType: OutsideEvent = 'mousedown', eventListenerOptions?: AddEventListenerOptions): void {
  useEventListener(
    eventType,
    (event) => {
      const target = event.target as Node | null
      if (!target?.isConnected) return
      const elements = [ref].flat().map(({ current }) => current)
      // One element that is not on the page has no outside. In a list, the others still count.
      if (!Array.isArray(ref) && !elements[0]) return
      if (elements.every((element) => !element?.contains(target))) handler(event)
    },
    undefined,
    eventListenerOptions,
  )
}
export function useHover<T extends HTMLElement = HTMLElement>(elementRef: Target<T>): boolean {
  const [over, setOver] = useState(false)
  useEventListener('mouseenter', () => setOver(true), elementRef)
  useEventListener('mouseleave', () => setOver(false), elementRef)
  return over
}
export interface UseResizeObserverOptions<T extends HTMLElement = HTMLElement> {
  ref: Target<T>
  /** With it, the component does not draw again. */
  onResize?: ((size: Size) => void) | undefined
  box?: Box | undefined
}
export function useResizeObserver<T extends HTMLElement = HTMLElement>({ ref, box = 'content-box', onResize }: UseResizeObserverOptions<T>): Size {
  const [size, setSize] = useState<Size>({ width: undefined, height: undefined })
  const run = useLatest(onResize)
  useEffect(() => (ref.current ? watchSize(ref.current, (next) => (run.current ?? setSize)(next), box) : undefined), [ref, box, run])
  return size
}
export function useDocumentTitle(title: string, { preserveTitleOnUnmount = true }: { preserveTitleOnUnmount?: boolean } = {}): void {
  const first = useRef<string>(undefined)
  useIsomorphicLayoutEffect(() => {
    first.current ??= document.title
    document.title = title
  }, [title])
  useUnmount(() => {
    if (!preserveTitleOnUnmount && first.current) document.title = first.current
  })
}
export function useCopyToClipboard(): [string | null, (text: string) => Promise<boolean>] {
  const [copied, setCopied] = useState<string | null>(null)
  const copy = useCallback(async (text: string) => {
    const worked = await copyText(text)
    setCopied(worked ? text : null)
    return worked
  }, [])
  return [copied, copy]
}
export interface UseScrollLockOptions {
  autoLock?: boolean | undefined
  lockTarget?: HTMLElement | string | undefined
  widthReflow?: boolean | undefined
}
export function useScrollLock({ autoLock = true, lockTarget, widthReflow = true }: UseScrollLockOptions = {}): { isLocked: boolean; lock: () => void; unlock: () => void } {
  const [isLocked, setLocked] = useState(false)
  const open = useRef<() => void>(undefined)
  const unlock = useCallback(() => {
    open.current?.()
    open.current = undefined
    setLocked(false)
  }, [])
  const lock = useCallback(() => {
    if (open.current) return
    const target = typeof lockTarget === 'string' ? document.querySelector<HTMLElement>(lockTarget) : lockTarget
    open.current = lockScroll(target ?? document.body, widthReflow)
    setLocked(true)
  }, [lockTarget, widthReflow])
  useIsomorphicLayoutEffect(() => {
    if (autoLock) lock()
    return unlock
  }, [autoLock, lock, unlock])
  return { isLocked, lock, unlock }
}
export interface UseScriptOptions {
  shouldPreventLoad?: boolean | undefined
  removeOnUnmount?: boolean | undefined
  id?: string | undefined
}
export function useScript(src: string | null, { shouldPreventLoad = false, removeOnUnmount, id }: UseScriptOptions = {}): ScriptStatus {
  const wanted = shouldPreventLoad ? null : src
  const watch = useCallback((notify: () => void) => (wanted ? loadScript(wanted, notify, { id, remove: removeOnUnmount }) : () => {}), [wanted, id, removeOnUnmount])
  return useSyncExternalStore(
    watch,
    () => (wanted ? scriptStatus(wanted) : 'idle'),
    () => (wanted ? 'loading' : 'idle'),
  )
}

// ---- in view
export type IntersectionObserverInitWithOptions = ObserveOptions
export type ObserverInstanceCallback = InViewCallback
export interface IntersectionOptions extends ObserveOptions {
  triggerOnce?: boolean | undefined
  skip?: boolean | undefined
  initialInView?: boolean | undefined
  fallbackInView?: boolean | undefined
  onChange?: InViewCallback | undefined
}
export type IntersectionEffectOptions = Omit<IntersectionOptions, 'onChange' | 'fallbackInView' | 'initialInView'>
export type IntersectionChangeEffect<T extends Element = Element> = (inView: boolean, entry: IntersectionObserverEntry & { target: T }) => void
type SetRef = (node?: Element | null) => (() => void) | undefined
interface Watching {
  node: Element | null
  /** The ref that is watching, because another one has other options. */
  by: SetRef | undefined
  stop: (() => void) | undefined
}
/** A ref that watches its element. change() answers true to stop, and left() runs when the element goes away. */
function useWatched(change: (...args: Parameters<InViewCallback>) => boolean, { root, rootMargin, scrollMargin, threshold, trackVisibility, delay }: ObserveOptions, skip = false, fallback?: boolean, left?: () => void): SetRef {
  const run = useLatest({ change, left })
  const now = useRef<Watching>({ node: null, by: undefined, stop: undefined })
  const limits = Array.isArray(threshold) ? threshold.join() : threshold
  return useMemo(() => {
    const state = now.current
    // A ref written inside the component is new in each drawing: React takes it away and gives the same element again.
    const leave = () => {
      const { node, by } = state
      state.node = null
      if (!node) return
      queueMicrotask(() => {
        if (state.node || state.by !== by) return
        state.stop?.()
        state.stop = state.by = undefined
        run.current.left?.()
      })
    }
    let last: Element | undefined
    const setRef: SetRef = (node) => {
      if (!node) return void leave()
      const again = state.by === setRef && last === node
      state.node = last = node
      if (!again) {
        state.stop?.()
        state.by = setRef
        const least = typeof limits === 'string' ? limits.split(',').map(Number) : limits
        state.stop = skip ? undefined : observeUntil(node, (...args) => run.current.change(...args), { root, rootMargin, scrollMargin, threshold: least, trackVisibility, delay }, fallback)
      }
      return () => {
        if (state.by === setRef && state.node === node) leave()
      }
    }
    return setRef
  }, [run, root, rootMargin, scrollMargin, limits, trackVisibility, delay, skip, fallback])
}
export type InViewHookResponse = [(node?: Element | null) => void, boolean, IntersectionObserverEntry | undefined] & {
  ref: (node?: Element | null) => void
  inView: boolean
  entry?: IntersectionObserverEntry | undefined
}
interface Seen {
  inView: boolean
  entry: IntersectionObserverEntry | undefined
}
/** Is the element in view? const { ref, inView } = useInView({ triggerOnce: true }). */
export function useInView({ triggerOnce = false, skip, initialInView, fallbackInView, onChange, ...options }: IntersectionOptions = {}): InViewHookResponse {
  const [state, setState] = useState<Seen>({ inView: !!initialInView, entry: undefined })
  const last = useRef(initialInView)
  const setRef = useWatched(
    (inView, entry) => {
      const before = last.current
      last.current = inView
      // Out of view is what everybody expects at first.
      if (before === undefined && !inView) return false
      setState({ inView, entry })
      onChange?.(inView, entry)
      return inView && triggerOnce
    },
    options,
    skip,
    fallbackInView,
    () => {
      if (triggerOnce || skip) return
      setState({ inView: !!initialInView, entry: undefined })
      last.current = initialInView
    },
  )
  const { inView, entry } = state
  return Object.assign([setRef, inView, entry] as [SetRef, boolean, IntersectionObserverEntry | undefined], { ref: setRef, inView, entry })
}
/** Runs the function and does not draw again. */
export function useOnInView<T extends Element>(onIntersectionChange: IntersectionChangeEffect<T>, { triggerOnce = false, skip, ...options }: IntersectionEffectOptions = {}): (element: T | undefined | null) => (() => void) | undefined {
  const last = useRef<{ node: Element; inView: boolean }>(undefined)
  return useWatched(
    (inView, entry) => {
      const first = last.current?.node !== entry.target
      last.current = { node: entry.target, inView }
      if (first && !inView) return false
      onIntersectionChange(inView, entry as IntersectionObserverEntry & { target: T })
      return inView && triggerOnce
    },
    options,
    skip,
  )
}
export interface IntersectionObserverProps extends IntersectionOptions {
  children: (fields: { inView: boolean; entry: IntersectionObserverEntry | undefined; ref: RefObject<Any> | ((node?: Element | null) => void) }) => ReactNode
}
export type PlainChildrenProps = IntersectionOptions & { children?: ReactNode; as?: ElementType | undefined } & Omit<HTMLProps<HTMLElement>, 'onChange'>
function Drawn({ children, ...options }: IntersectionObserverProps) {
  const { ref, inView, entry } = useInView(options)
  return children({ ref, inView, entry })
}
function Around({ as = 'div', children, threshold, root, rootMargin, scrollMargin, onChange, skip, trackVisibility, delay, initialInView, fallbackInView, triggerOnce = false, ...props }: PlainChildrenProps) {
  const last = useRef(initialInView)
  const ref = useWatched(
    (inView, entry) => {
      const before = last.current
      last.current = inView
      if (before === undefined && !inView) return false
      onChange?.(inView, entry)
      return inView && triggerOnce
    },
    { threshold, root, rootMargin, scrollMargin, trackVisibility, delay },
    skip,
    fallbackInView,
  )
  return createElement(as, { ref, ...props }, children)
}
/** <InView>{({ ref, inView }) => …}</InView>, or an element with onChange. */
export function InView(props: IntersectionObserverProps | PlainChildrenProps): ReactNode {
  return typeof props.children === 'function' ? createElement(Drawn, props as IntersectionObserverProps) : createElement(Around, props as PlainChildrenProps)
}
export interface UseIntersectionObserverOptions {
  root?: Element | Document | null | undefined
  rootMargin?: string | undefined
  threshold?: number | number[] | undefined
  freezeOnceVisible?: boolean | undefined
  onChange?: ((isIntersecting: boolean, entry: IntersectionObserverEntry) => void) | undefined
  initialIsIntersecting?: boolean | undefined
}
export type IntersectionReturn = [(node?: Element | null) => void, boolean, IntersectionObserverEntry | undefined] & {
  ref: (node?: Element | null) => void
  isIntersecting: boolean
  entry?: IntersectionObserverEntry | undefined
}
export function useIntersectionObserver({ freezeOnceVisible = false, initialIsIntersecting = false, onChange, ...options }: UseIntersectionObserverOptions = {}): IntersectionReturn {
  const [{ inView, entry }, setState] = useState<Seen>({ inView: initialIsIntersecting, entry: undefined })
  const frozen = freezeOnceVisible && !!entry?.isIntersecting
  const setRef = useWatched(
    (now, next) => {
      setState({ inView: now, entry: next })
      onChange?.(now, next)
      return now && freezeOnceVisible
    },
    options,
    frozen,
    undefined,
    () => {
      if (entry && !freezeOnceVisible) setState({ inView: initialIsIntersecting, entry: undefined })
    },
  )
  return Object.assign([setRef, inView, entry] as [SetRef, boolean, IntersectionObserverEntry | undefined], { ref: setRef, isIntersecting: inView, entry })
}

// ---- shortcuts
export interface HotkeysContextType {
  hotkeys: readonly Hotkey[]
  activeScopes: string[]
  toggleScope: (scope: string) => void
  enableScope: (scope: string) => void
  disableScope: (scope: string) => void
}
const Shortcuts = /* @__PURE__ */ createContext<HotkeysContextType>({ hotkeys: [], activeScopes: [], toggleScope: () => {}, enableScope: () => {}, disableScope: () => {} })
/** Adds shortcuts to the list, and returns the function that takes them out. */
const AddShortcuts = /* @__PURE__ */ createContext<((items: Hotkey[]) => () => void) | undefined>(undefined)
export const useHotkeysContext = (): HotkeysContextType => useContext(Shortcuts)
/** Groups of shortcuts that can be turned on and off, and the list of all of them. */
export function HotkeysProvider({ initiallyActiveScopes = ['*'], children }: { initiallyActiveScopes?: string[]; children?: ReactNode }): ReactNode {
  const [activeScopes, setScopes] = useState(initiallyActiveScopes)
  const [hotkeys, setHotkeys] = useState<readonly Hotkey[]>([])
  const actions = useMemo(() => {
    const on = (now: string[], scope: string) => (now.includes('*') ? [scope] : [...new Set([...now, scope])])
    const off = (now: string[], scope: string) => now.filter((name) => name !== scope)
    return {
      enableScope: (scope: string) => setScopes((now) => on(now, scope)),
      disableScope: (scope: string) => setScopes((now) => off(now, scope)),
      toggleScope: (scope: string) => setScopes((now) => (now.includes(scope) ? off(now, scope) : on(now, scope))),
    }
  }, [])
  const add = useCallback((items: Hotkey[]) => {
    setHotkeys((now) => [...now, ...items])
    return () => setHotkeys((now) => now.filter((item) => !items.includes(item)))
  }, [])
  const value = useMemo(() => ({ hotkeys, activeScopes, ...actions }), [hotkeys, activeScopes, actions])
  return createElement(Shortcuts.Provider, { value }, createElement(AddShortcuts.Provider, { value: add }, children))
}
const isActive = (active: string[], scopes?: ShortcutOptions['scopes']) => !scopes || active.includes('*') || active.some((scope) => scopes.includes(scope))
type OptionsOrDependencies = ShortcutOptions | DependencyList
/** useHotkeys('mod+k', open). With the ref that it returns, the shortcut works only with the focus inside that element. */
export function useHotkeys<T extends HTMLElement>(keys: Keys, callback: HotkeyCallback, options?: OptionsOrDependencies, dependencies?: OptionsOrDependencies): RefCallback<T | null> {
  const [element, setElement] = useState<T | null>(null)
  const isList = (value: unknown): value is DependencyList => Array.isArray(value)
  const given: ShortcutOptions = !isList(options) ? (options ?? {}) : !isList(dependencies) ? (dependencies ?? {}) : {}
  const list = isList(options) ? options : isList(dependencies) ? dependencies : undefined
  // With a list, the function is the one of the last time that something in the list changed.
  const kept = useCallback(callback, list ?? [])
  const latest = useLatest({ run: list ? kept : callback, given })
  const { activeScopes } = useHotkeysContext()
  const add = useContext(AddShortcuts)
  const { enabled, preventDefault: _prevent, ignoreEventWhen: _ignore, document: place, eventListenerOptions, ...plain } = given
  const names = typeof keys === 'string' ? keys : keys.join(given.delimiter)
  const key = JSON.stringify(plain)
  const working = enabled !== false && isActive(activeScopes, given.scopes)
  useIsomorphicLayoutEffect(() => {
    if (!working) return
    const now = () => latest.current.given
    const test =
      (name: 'enabled' | 'preventDefault', empty: boolean) =>
      (event: KeyboardEvent, hotkey: Hotkey): boolean => {
        const rule = now()[name] ?? empty
        return typeof rule === 'function' ? rule(event, hotkey) : rule
      }
    const fixed = JSON.parse(key) as ShortcutOptions
    const stop = shortcut(names, (event, hotkey) => latest.current.run(event, hotkey), { ...fixed, enabled: test('enabled', true), preventDefault: test('preventDefault', false), ignoreEventWhen: (event) => !!now().ignoreEventWhen?.(event), eventListenerOptions: now().eventListenerOptions, document: place }, element)
    const leave = add?.(parseShortcuts(names, fixed))
    return () => {
      stop()
      leave?.()
    }
  }, [element, key, names, working, add, place, latest])
  return useCallback((node: T | null) => {
    setElement(node)
    return () => setElement(null)
  }, [])
}
/** The keys that the visitor presses, for a screen where they choose the shortcuts. */
export function useRecordHotkeys(useKey = false, blacklist: string[] = []): readonly [Set<string>, { readonly start: () => void; readonly stop: () => void; readonly resetKeys: () => void; readonly isRecording: boolean }] {
  const [keys, setKeys] = useState<Set<string>>(() => new Set())
  const { value: isRecording, setTrue, setFalse: stop } = useBoolean()
  const skipped = useLatest(blacklist)
  const resetKeys = useCallback(() => setKeys(new Set()), [])
  const start = useCallback(() => {
    resetKeys()
    setTrue()
  }, [resetKeys, setTrue])
  useEffect(() => {
    if (!isRecording) return
    const hear = (event: KeyboardEvent) => {
      if (event.code === undefined) return
      const name = keyName(useKey ? event.key : event.code)
      if (skipped.current.some((item) => item.toLowerCase() === name)) return
      event.preventDefault()
      event.stopPropagation()
      setKeys((now) => new Set(now).add(name))
    }
    document.addEventListener('keydown', hear)
    return () => document.removeEventListener('keydown', hear)
  }, [isRecording, useKey, skipped])
  return [keys, { start, stop, resetKeys, isRecording }]
}
