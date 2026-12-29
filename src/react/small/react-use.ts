// The most used hooks of the react-use package.
import { cloneElement, type DependencyList, type Dispatch, type EffectCallback, type ReactElement, type RefObject, type SetStateAction, useCallback, useEffect, useMemo, useReducer, useRef, useState } from 'react'
import equal from '../../small/fast-deep-equal.js'
import { type Any, areaOf, inBrowser, listen, placeOf, readConnection, shallow, useAfterServer, useBeforePaint, useCall, useDraw, useFrameState, useLast, userEvents, watchIdle, watchNetwork, watchPlace } from './hook-parts.js'

export type IHookStateInitAction<S> = S | (() => S)
export type IHookStateSetAction<S> = S | ((prevState: S) => S)
const valueOf = <S>(next: IHookStateInitAction<S> | IHookStateSetAction<S>, now?: S): S => (typeof next === 'function' ? (next as (now?: S) => S)(now) : next)

// Life of the component
export const useIsomorphicLayoutEffect = useBeforePaint
export function useEffectOnce(effect: EffectCallback): void {
  useEffect(effect, [])
}
export function useMount(fn: () => void): void {
  useEffect(() => fn(), [])
}
export function useUnmount(fn: () => Any): void {
  const last = useLast(fn)
  useEffect(() => () => last.current(), [last])
}
export function useMountedState(): () => boolean {
  const mounted = useRef(false)
  useEffect(() => {
    mounted.current = true
    return () => {
      mounted.current = false
    }
  }, [])
  return useCallback(() => mounted.current, [])
}
export function useFirstMountState(): boolean {
  const first = useRef(true)
  const now = first.current
  first.current = false
  return now
}
export function useUpdateEffect(effect: EffectCallback, deps?: DependencyList): void {
  const first = useFirstMountState()
  useEffect(() => (first ? undefined : effect()), deps)
}
export const useUpdate = (): (() => void) => useDraw()
export const useLatest = <T>(value: T): { readonly current: T } => useLast(value)
export function usePrevious<T>(state: T): T | undefined {
  const ref = useRef<T>(undefined)
  useEffect(() => {
    ref.current = state
  })
  return ref.current
}
export function useCustomCompareEffect<D extends DependencyList>(effect: EffectCallback, deps: D, depsEqual: (prevDeps: D, nextDeps: D) => boolean): void {
  const ref = useRef<D>(undefined)
  if (!ref.current || !depsEqual(deps, ref.current)) ref.current = deps
  useEffect(effect, ref.current)
}
export const useDeepCompareEffect = (effect: EffectCallback, deps: DependencyList): void => useCustomCompareEffect(effect, deps, equal)
export const useShallowCompareEffect = (effect: EffectCallback, deps: DependencyList): void => useCustomCompareEffect(effect, deps, (a, b) => a.length === b.length && a.every((one, i) => shallow(one, b[i])))
export function useLogger(componentName: string, ...rest: Any[]): void {
  useEffectOnce(() => {
    console.log(`${componentName} mounted`, ...rest)
    return () => console.log(`${componentName} unmounted`)
  })
  useUpdateEffect(() => {
    console.log(`${componentName} updated`, ...rest)
  })
}

// Promises
export type AsyncState<T> = { loading: boolean; error?: undefined; value?: undefined } | { loading: true; error?: Error | undefined; value?: T } | { loading: false; error: Error; value?: undefined } | { loading: false; error?: undefined; value: T }
export type FunctionReturningPromise = (...args: Any[]) => Promise<Any>
type StateOf<T extends FunctionReturningPromise> = AsyncState<Awaited<ReturnType<T>>>
export type AsyncFnReturn<T extends FunctionReturningPromise = FunctionReturningPromise> = [StateOf<T>, T]
export function useAsyncFn<T extends FunctionReturningPromise>(fn: T, deps: DependencyList = [], initialState: StateOf<T> = { loading: false }): AsyncFnReturn<T> {
  const last = useRef(0)
  const mounted = useMountedState()
  const [state, set] = useState<Any>(initialState)
  const run = useCallback((...args: Any[]) => {
    const id = ++last.current
    if (!state.loading) set((now: object) => ({ ...now, loading: true }))
    const end = (next: object) => {
      if (mounted() && id === last.current) set({ ...next, loading: false })
    }
    return fn(...args).then(
      (value) => {
        end({ value })
        return value
      },
      (error) => {
        end({ error })
        return error
      },
    )
  }, deps)
  return [state, run as unknown as T]
}
export function useAsync<T extends FunctionReturningPromise>(fn: T, deps: DependencyList = []): StateOf<T> {
  const [state, run] = useAsyncFn(fn, deps, { loading: true })
  useEffect(() => {
    run()
  }, [run])
  return state
}
export type AsyncStateRetry<T> = AsyncState<T> & { retry(): void }
export function useAsyncRetry<T>(fn: () => Promise<T>, deps: DependencyList = []): AsyncStateRetry<T> {
  const [attempt, setAttempt] = useState(0)
  const state = useAsync(fn, [...deps, attempt])
  const { loading } = state
  const retry = useCallback(() => {
    if (!loading) setAttempt((now) => now + 1)
  }, [...deps, loading])
  return { ...state, retry } as AsyncStateRetry<T>
}

// State
export const useToggle = (initialValue: boolean): [boolean, (nextValue?: Any) => void] => useReducer((now: boolean, next?: Any) => (typeof next === 'boolean' ? next : !now), initialValue) as [boolean, (nextValue?: Any) => void]
export const useBoolean = useToggle
export function useGetSet<S>(initialState: IHookStateInitAction<S>): [get: () => S, set: Dispatch<IHookStateSetAction<S>>] {
  const [box] = useState(() => ({ now: valueOf(initialState) }))
  const draw = useDraw()
  return useMemo(
    () => [
      () => box.now,
      (next: IHookStateSetAction<S>) => {
        box.now = valueOf(next, box.now)
        draw()
      },
    ],
    [box, draw],
  )
}
export interface CounterActions {
  inc: (delta?: IHookStateSetAction<number>) => void
  dec: (delta?: IHookStateSetAction<number>) => void
  get: () => number
  set: (value: IHookStateSetAction<number>) => void
  reset: (value?: IHookStateSetAction<number>) => void
}
export function useCounter(initialValue: IHookStateInitAction<number> = 0, max: number | null = null, min: number | null = null): [number, CounterActions] {
  const fit = (value: number) => Math.min(Math.max(value, min ?? Number.NEGATIVE_INFINITY), max ?? Number.POSITIVE_INFINITY)
  const first = fit(valueOf(initialValue))
  const [get, put] = useGetSet(first)
  const actions = useMemo(() => {
    let start = first
    const set = (next: IHookStateSetAction<number>) => {
      const now = get()
      const value = fit(valueOf(next, now))
      if (value !== now) put(value)
    }
    return {
      get,
      set,
      inc: (delta: IHookStateSetAction<number> = 1) => set((now) => now + valueOf(delta, now)),
      dec: (delta: IHookStateSetAction<number> = 1) => set((now) => now - valueOf(delta, now)),
      reset: (value: IHookStateSetAction<number> = start) => {
        start = valueOf(value, get())
        set(start)
      },
    }
  }, [first, min, max])
  return [get(), actions]
}
export const useNumber = useCounter

export interface ListActions<T> {
  set: (newList: IHookStateSetAction<T[]>) => void
  push: (...items: T[]) => void
  updateAt: (index: number, item: T) => void
  insertAt: (index: number, item: T) => void
  update: (predicate: (a: T, b: T) => boolean, newItem: T) => void
  updateFirst: (predicate: (a: T, b: T) => boolean, newItem: T) => void
  upsert: (predicate: (a: T, b: T) => boolean, newItem: T) => void
  sort: (compareFn?: (a: T, b: T) => number) => void
  filter: (callbackFn: (value: T, index?: number, array?: T[]) => boolean, thisArg?: Any) => void
  removeAt: (index: number) => void
  /** @deprecated Use removeAt. */
  remove: (index: number) => void
  clear: () => void
  reset: () => void
}
export function useList<T>(initialList: IHookStateInitAction<T[]> = []): [T[], ListActions<T>] {
  const [get, set] = useGetSet<T[]>(initialList)
  const actions = useMemo<ListActions<T>>(() => {
    const change = (edit: (copy: T[]) => void) =>
      set((now) => {
        const copy = [...now]
        edit(copy)
        return copy
      })
    const updateAt = (index: number, item: T) =>
      change((copy) => {
        copy[index] = item
      })
    const push = (...items: T[]) => {
      if (items.length) set((now) => [...now, ...items])
    }
    const removeAt = (index: number) => change((copy) => copy.splice(index, 1))
    const replaceFirst = (test: (a: T, b: T) => boolean, item: T, missing?: () => void) => {
      const index = get().findIndex((one) => test(one, item))
      if (index >= 0) updateAt(index, item)
      else missing?.()
    }
    return {
      set,
      push,
      updateAt,
      insertAt: (index, item) => (index > get().length ? updateAt(index, item) : change((copy) => copy.splice(index, 0, item))),
      update: (test, item) => set((now) => now.map((one) => (test(one, item) ? item : one))),
      updateFirst: (test, item) => replaceFirst(test, item),
      upsert: (test, item) => replaceFirst(test, item, () => push(item)),
      sort: (compare) => change((copy) => copy.sort(compare)),
      filter: (test, self) => set((now) => now.filter(test, self)),
      removeAt,
      remove: removeAt,
      clear: () => set([]),
      reset: () => set([...valueOf(initialList)]),
    }
  }, [])
  return [get(), actions]
}
export interface MapActions<T extends object> {
  get: <K extends keyof T>(key: K) => T[K]
  set: <K extends keyof T>(key: K, value: T[K]) => void
  setAll: (newMap: T) => void
  remove: <K extends keyof T>(key: K) => void
  reset: () => void
}
export function useMap<T extends object = Any>(initialMap: T = {} as T): [T, MapActions<T>] {
  const [map, setMap] = useState(initialMap)
  const fixed = useMemo<Omit<MapActions<T>, 'get'>>(
    () => ({
      set: (key, value) => setMap((now) => ({ ...now, [key]: value })),
      setAll: setMap,
      remove: (key) =>
        setMap((now) => {
          const next = { ...now }
          delete next[key]
          return next
        }),
      reset: () => setMap(initialMap),
    }),
    [],
  )
  const get = useCallback(<K extends keyof T>(key: K) => map[key], [map])
  return [map, { get, ...fixed }]
}
export interface SetActions<K> {
  has: (key: K) => boolean
  add: (key: K) => void
  remove: (key: K) => void
  toggle: (key: K) => void
  reset: () => void
  clear: () => void
}
export function useSet<K>(initialSet: Set<K> = new Set()): [Set<K>, SetActions<K>] {
  const [set, setSet] = useState(initialSet)
  const fixed = useMemo(() => {
    const change = (key: K, keep: (now: Set<K>) => boolean) =>
      setSet((now) => {
        const next = new Set(now)
        if (keep(now)) next.add(key)
        else next.delete(key)
        return next
      })
    return { add: (key: K) => change(key, () => true), remove: (key: K) => change(key, () => false), toggle: (key: K) => change(key, (now) => !now.has(key)), reset: () => setSet(initialSet), clear: () => setSet(new Set()) }
  }, [])
  const has = useCallback((key: K) => set.has(key), [set])
  return [set, { has, ...fixed }]
}
export function useSetState<T extends object>(initialState: T = {} as T): [T, (patch: Partial<T> | ((prevState: T) => Partial<T>)) => void] {
  const [state, set] = useState(initialState)
  return [state, useCallback((patch) => set((now) => ({ ...now, ...(typeof patch === 'function' ? patch(now) : patch) })), [])]
}
export interface UseStateListReturn<T> {
  state: T
  currentIndex: number
  setStateAt: (newIndex: number) => void
  setState: (state: T) => void
  next: () => void
  prev: () => void
  isFirst: boolean
  isLast: boolean
}
export function useStateList<T>(stateSet: T[] = []): UseStateListReturn<T> {
  const index = useRef(0)
  const mounted = useMountedState()
  const draw = useDraw()
  const { length } = stateSet
  useUpdateEffect(() => {
    if (length > index.current) return
    index.current = length - 1
    draw()
  }, [length])
  const actions = useMemo(() => {
    const go = (to: number) => {
      index.current = to
      draw()
    }
    const setStateAt = (to: number) => {
      if (mounted() && length && to !== index.current) go(to >= 0 ? to % length : length + (to % length))
    }
    return {
      setStateAt,
      next: () => setStateAt(index.current + 1),
      prev: () => setStateAt(index.current - 1),
      setState: (state: T) => {
        if (!mounted()) return
        const to = stateSet.indexOf(state)
        if (to < 0) throw new Error(`State '${state}' is not a valid state (does not exist in state list)`)
        go(to)
      },
    }
  }, [stateSet])
  return { state: stateSet[index.current] as T, currentIndex: index.current, isFirst: index.current === 0, isLast: index.current === length - 1, ...actions }
}
export type CreateMethods<M, T> = (state: T) => { [P in keyof M]: (payload?: Any) => T }
export type WrappedMethods<M> = { [P in keyof M]: (...payload: Any) => void }
export function useMethods<M, T>(createMethods: CreateMethods<M, T>, initialState: T): [T, WrappedMethods<M>] {
  const reducer = useMemo(() => (state: T, { name, args }: { name: string; args: Any[] }): T => (createMethods(state) as Any)[name](...args), [createMethods])
  const [state, send] = useReducer(reducer, initialState)
  const methods = useMemo(() => Object.fromEntries(Object.keys(createMethods(initialState)).map((name) => [name, (...args: Any[]) => send({ name, args })])) as WrappedMethods<M>, [createMethods, initialState])
  return [state, methods]
}
export const useRafState: <S>(initialState: S | (() => S)) => [S, Dispatch<SetStateAction<S>>] = useFrameState

// Time
export type UseTimeoutFnReturn = [() => boolean | null, () => void, () => void]
export function useTimeoutFn(fn: (...args: Any[]) => Any, ms = 0): UseTimeoutFnReturn {
  const ready = useRef<boolean | null>(false)
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined)
  const run = useCall(fn)
  const isReady = useCallback(() => ready.current, [])
  const set = useCallback(() => {
    ready.current = false
    clearTimeout(timer.current)
    timer.current = setTimeout(() => {
      ready.current = true
      run()
    }, ms)
  }, [ms, run])
  const clear = useCallback(() => {
    ready.current = null
    clearTimeout(timer.current)
  }, [])
  useEffect(() => {
    set()
    return clear
  }, [set, clear])
  return [isReady, clear, set]
}
export function useTimeout(ms = 0): UseTimeoutFnReturn {
  return useTimeoutFn(useDraw(), ms)
}
export type UseDebounceReturn = [() => boolean | null, () => void]
export function useDebounce(fn: (...args: Any[]) => Any, ms = 0, deps: DependencyList = []): UseDebounceReturn {
  const [isReady, cancel, reset] = useTimeoutFn(fn, ms)
  useEffect(reset, deps)
  return [isReady, cancel]
}
export function useInterval(callback: () => Any, delay?: number | null): void {
  const run = useCall(callback)
  useEffect(() => {
    if (delay === null) return
    const timer = setInterval(run, delay || 0)
    return () => clearInterval(timer)
  }, [delay, run])
}
export function useThrottleFn<T, U extends Any[]>(fn: (...args: U) => T, ms = 200, args: U): T | null {
  const [state, setState] = useState<T | null>(null)
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined)
  const waiting = useRef<{ args: U }>(undefined)
  useEffect(() => {
    if (timer.current) {
      waiting.current = { args }
      return
    }
    const run = (now: U) => {
      const value = fn(...now)
      setState(() => value)
      timer.current = setTimeout(() => {
        const next = waiting.current
        waiting.current = timer.current = undefined
        if (next) run(next.args)
      }, ms)
    }
    run(args)
  }, args)
  useEffect(
    () => () => {
      clearTimeout(timer.current)
      timer.current = undefined
    },
    [],
  )
  return state
}
const itself = <T>(value: T): T => value
export function useThrottle<T>(value: T, ms = 200): T {
  const first = useFirstMountState()
  const late = useThrottleFn<T, [T]>(itself, ms, [value])
  return first ? value : (late as T)
}

// Events of the page
export type UseEventTarget = EventTarget | { on: (name: string, handler: Any, ...args: Any[]) => void; off: (name: string, handler: Any, ...args: Any[]) => void }
export type UseEventOptions = AddEventListenerOptions | boolean
export function useEvent(name: string, handler?: ((...args: Any[]) => Any) | null, target?: UseEventTarget | null, options?: UseEventOptions): void {
  useEffect(() => {
    const at = (target === undefined ? window : target) as Any
    if (!handler || !at) return
    if (at.addEventListener) return listen(at, name, handler, options)
    at.on?.(name, handler, options)
    return () => at.off?.(name, handler, options)
  }, [name, handler, target, JSON.stringify(options)])
}
export type KeyPredicate = (event: KeyboardEvent) => boolean
export type KeyFilter = null | undefined | string | KeyPredicate
export type Handler = (event: KeyboardEvent) => void
export interface UseKeyOptions {
  event?: 'keydown' | 'keypress' | 'keyup'
  target?: UseEventTarget | null
  options?: UseEventOptions
}
export function useKey(key: KeyFilter, fn: Handler = () => {}, opts: UseKeyOptions = {}, deps: DependencyList = [key]): void {
  const handler = useMemo(
    () => (event: KeyboardEvent) => {
      if (typeof key === 'function' ? key(event) : typeof key === 'string' ? event.key === key : key) fn(event)
    },
    deps,
  )
  useEvent(opts.event ?? 'keydown', handler, opts.target, opts.options)
}
export function useKeyPress(keyFilter: KeyFilter): [boolean, KeyboardEvent | null] {
  const [state, set] = useState<[boolean, KeyboardEvent | null]>([false, null])
  useKey(keyFilter, (event) => set([true, event]), { event: 'keydown' }, [state])
  useKey(keyFilter, (event) => set([false, event]), { event: 'keyup' }, [state])
  return state
}
const awayEvents = ['mousedown', 'touchstart']
export function useClickAway<E extends Event = Event>(ref: RefObject<HTMLElement | null>, onClickAway: (event: E) => void, events: string[] = awayEvents): void {
  const run = useCall(onClickAway)
  useEffect(
    () =>
      listen(document, events, (event) => {
        if (ref.current && !ref.current.contains(event.target)) run(event)
      }),
    [events, ref, run],
  )
}
export function useStartTyping(onStartTyping: (event: KeyboardEvent) => void): void {
  const run = useCall(onStartTyping)
  useBeforePaint(
    () =>
      listen(document, 'keydown', (event: KeyboardEvent) => {
        const at = document.activeElement
        if (at && at !== document.body && (/^(INPUT|TEXTAREA)$/.test(at.tagName) || at.hasAttribute('contenteditable'))) return
        if (!event.metaKey && !event.ctrlKey && !event.altKey && /^(Key[A-Z]|Digit\d)$/.test(event.code)) run(event)
      }),
    [run],
  )
}
export type HoverElement = ((state: boolean) => ReactElement<Any>) | ReactElement<Any>
export function useHover(element: HoverElement): [ReactElement<Any>, boolean] {
  const [over, setOver] = useState(false)
  const own = typeof element === 'function' ? element(over) : element
  const with_ = (name: string, value: boolean) => (event: Any) => {
    own.props[name]?.(event)
    setOver(value)
  }
  return [cloneElement(own, { onMouseEnter: with_('onMouseEnter', true), onMouseLeave: with_('onMouseLeave', false) }), over]
}
export function useIdle(ms = 60e3, initialState = false, events: readonly string[] = userEvents): boolean {
  const [idle, setIdle] = useState(initialState)
  useEffect(
    () =>
      watchIdle(ms, events, 50, (next) => {
        setIdle(next)
      }),
    [ms, events],
  )
  return idle
}
export function useIntersection(ref: RefObject<HTMLElement | null>, options: IntersectionObserverInit): IntersectionObserverEntry | null {
  const [entry, setEntry] = useState<IntersectionObserverEntry | null>(null)
  useEffect(() => {
    if (!ref.current) return
    const observer = new IntersectionObserver(([first]) => first && setEntry(first), options)
    observer.observe(ref.current)
    return () => {
      setEntry(null)
      observer.disconnect()
    }
  }, [ref.current, options.threshold, options.root, options.rootMargin])
  return entry
}
export interface MouseState {
  docX: number
  docY: number
  posX: number
  posY: number
  elX: number
  elY: number
  elH: number
  elW: number
}
export function useMouse(ref: RefObject<Element | null>): MouseState {
  const [state, setState] = useFrameState<MouseState>({ docX: 0, docY: 0, posX: 0, posY: 0, elX: 0, elY: 0, elH: 0, elW: 0 })
  useEffect(
    () =>
      listen(document, 'mousemove', ({ pageX: docX, pageY: docY }: MouseEvent) => {
        if (!ref.current) return
        const { left, top, width: elW, height: elH } = ref.current.getBoundingClientRect()
        const posX = left + scrollX
        const posY = top + scrollY
        setState({ docX, docY, posX, posY, elX: docX - posX, elY: docY - posY, elH, elW })
      }),
    [ref],
  )
  return state
}
export function useScroll(ref: RefObject<HTMLElement | null>): { x: number; y: number } {
  const [state, setState] = useFrameState({ x: 0, y: 0 })
  useEffect(() => {
    const at = ref.current
    if (at) return listen(at, 'scroll', () => setState({ x: at.scrollLeft, y: at.scrollTop }), { passive: true })
  }, [ref])
  return state
}
export function useScrolling(ref: RefObject<HTMLElement | null>): boolean {
  const [scrolling, setScrolling] = useState(false)
  useEffect(() => {
    let timer: ReturnType<typeof setTimeout>
    const stop = listen(ref.current, 'scroll', () => {
      setScrolling(true)
      clearTimeout(timer)
      timer = setTimeout(setScrolling, 150, false)
    })
    return () => {
      clearTimeout(timer)
      stop()
    }
  }, [ref])
  return scrolling
}
export function useWindowScroll(): { x: number; y: number } {
  const [state, setState] = useFrameState(() => ({ x: inBrowser ? scrollX : 0, y: inBrowser ? scrollY : 0 }))
  useEffect(() => {
    const read = () => setState((now) => (now.x === scrollX && now.y === scrollY ? now : { x: scrollX, y: scrollY }))
    read()
    return listen(window, 'scroll', read, { passive: true })
  }, [])
  return useAfterServer(state, () => ({ x: 0, y: 0 }))
}
export function useWindowSize({ initialWidth = Number.POSITIVE_INFINITY, initialHeight = Number.POSITIVE_INFINITY, onChange }: { initialWidth?: number; initialHeight?: number; onChange?: (width: number, height: number) => void } = {}): { width: number; height: number } {
  const [state, setState] = useFrameState({ width: inBrowser ? innerWidth : initialWidth, height: inBrowser ? innerHeight : initialHeight })
  useEffect(
    () =>
      listen(window, 'resize', () => {
        setState({ width: innerWidth, height: innerHeight })
        onChange?.(innerWidth, innerHeight)
      }),
    [],
  )
  return useAfterServer(state, () => ({ width: initialWidth, height: initialHeight }))
}
export type UseMeasureRect = Pick<DOMRectReadOnly, 'x' | 'y' | 'top' | 'left' | 'right' | 'bottom' | 'height' | 'width'>
export type UseMeasureRef<E extends Element = Element> = (element: E | null) => void
export type UseMeasureResult<E extends Element = Element> = [UseMeasureRef<E>, UseMeasureRect]
export function useMeasure<E extends Element = Element>(): UseMeasureResult<E> {
  const [element, ref] = useState<E | null>(null)
  const [rect, setRect] = useState<UseMeasureRect>({ x: 0, y: 0, width: 0, height: 0, top: 0, left: 0, bottom: 0, right: 0 })
  useBeforePaint(() => {
    if (!element) return
    const observer = new ResizeObserver(([entry]) => {
      if (!entry) return
      const { x, y, width, height, top, left, bottom, right } = entry.contentRect
      setRect({ x, y, width, height, top, left, bottom, right })
    })
    observer.observe(element)
    return () => observer.disconnect()
  }, [element])
  return [ref, rect]
}
export function useMedia(query: string, defaultState?: boolean): boolean {
  const [state, setState] = useState(() => defaultState ?? (inBrowser && matchMedia(query).matches))
  useEffect(() => {
    const list = matchMedia(query)
    const read = () => setState(list.matches)
    read()
    return listen(list, 'change', read)
  }, [query])
  return useAfterServer(state, () => defaultState ?? false)
}
export interface FullScreenOptions {
  video?: RefObject<(HTMLVideoElement & { webkitEnterFullscreen?: () => void; webkitExitFullscreen?: () => void }) | null>
  onClose?: (error?: Error) => void
}
export function useFullscreen(ref: RefObject<Element | null>, enabled: boolean, { video, onClose }: FullScreenOptions = {}): boolean {
  const [full, setFull] = useState(enabled)
  const closed = useCall((error?: Error) => onClose?.(error))
  useBeforePaint(() => {
    const element = ref.current
    if (!enabled || !element) return
    if (document.fullscreenEnabled) {
      let gone = false
      setFull(true)
      element.requestFullscreen().catch((error) => {
        if (gone) return
        closed(error)
        setFull(false)
      })
      const stop = listen(document, 'fullscreenchange', () => {
        const on = Boolean(document.fullscreenElement)
        setFull(on)
        if (!on) closed()
      })
      return () => {
        gone = true
        setFull(false)
        stop()
        if (document.fullscreenElement) document.exitFullscreen().catch(() => {})
      }
    }
    const film = video?.current
    if (!film?.webkitEnterFullscreen) {
      closed()
      setFull(false)
      return
    }
    film.webkitEnterFullscreen()
    setFull(true)
    const stop = listen(film, 'webkitendfullscreen', () => closed(), { once: true })
    return () => {
      setFull(false)
      stop()
      film.webkitExitFullscreen?.()
    }
  }, [enabled, video, ref])
  return full
}

// Browser
export interface CopyToClipboardState {
  value?: string | undefined
  noUserInteraction: boolean
  error?: Error | undefined
}
function copyNow(text: string): boolean {
  const box = Object.assign(document.createElement('textarea'), { value: text })
  box.setAttribute('readonly', '')
  box.style.cssText = 'position:fixed;top:0;opacity:0;white-space:pre'
  const before = document.activeElement as HTMLElement | null
  document.body.append(box)
  box.select()
  const done = document.execCommand('copy')
  box.remove()
  before?.focus?.()
  return done
}
export function useCopyToClipboard(): [CopyToClipboardState, (value: string) => void] {
  const [state, setState] = useState<CopyToClipboardState>({ value: undefined, error: undefined, noUserInteraction: true })
  const copy = useCallback((value: string) => {
    const fail = (error: Error) => {
      console.error(error)
      setState({ value, error, noUserInteraction: true })
    }
    if (typeof value !== 'string' && typeof value !== 'number') return fail(new Error(`Cannot copy typeof ${typeof value} to clipboard, must be a string`))
    if (value === '') return fail(new Error('Cannot copy empty string to clipboard.'))
    const text = String(value)
    try {
      setState({ value: text, error: undefined, noUserInteraction: copyNow(text) })
    } catch (error) {
      setState({ value: text, error: error as Error, noUserInteraction: false })
    }
  }, [])
  return [state, copy]
}
export interface GeoLocationSensorState {
  loading: boolean
  accuracy: number | null
  altitude: number | null
  altitudeAccuracy: number | null
  heading: number | null
  latitude: number | null
  longitude: number | null
  speed: number | null
  timestamp: number | null
  error?: Error | GeolocationPositionError
}
export function useGeolocation(options?: PositionOptions): GeoLocationSensorState {
  const [state, setState] = useState<GeoLocationSensorState>(() => ({ loading: true, accuracy: null, altitude: null, altitudeAccuracy: null, heading: null, latitude: null, longitude: null, speed: null, timestamp: Date.now() }))
  useEffect(
    () =>
      watchPlace(
        options,
        (place) => setState({ loading: false, ...placeOf(place) }),
        (error) => setState((now) => ({ ...now, loading: false, error })),
      ),
    [],
  )
  return state
}

const moves = ['popstate', 'pushstate', 'replacestate']
let patched = false
/** `pushState` and `replaceState` tell nobody by themselves: from the first use on, they send an event. */
function watchMoves(tell: (event: Event) => void): () => void {
  if (!patched) {
    patched = true
    for (const name of ['pushState', 'replaceState'] as const) {
      const before = history[name]
      history[name] = function (this: History, ...args: Parameters<History['pushState']>) {
        before.apply(this, args)
        window.dispatchEvent(Object.assign(new Event(name.toLowerCase()), { state: args[0] }))
      }
    }
  }
  return listen(window, moves, tell)
}
export interface LocationSensorState {
  trigger: string
  state?: Any
  length?: number
  hash?: string
  host?: string
  hostname?: string
  href?: string
  origin?: string
  pathname?: string
  port?: string
  protocol?: string
  search?: string
}
function readPlace(trigger: string): LocationSensorState {
  if (!inBrowser) return { trigger, length: 1 }
  const { hash, host, hostname, href, origin, pathname, port, protocol, search } = location
  return { trigger, state: history.state, length: history.length, hash, host, hostname, href, origin, pathname, port, protocol, search }
}
export function useLocation(): LocationSensorState {
  const [state, setState] = useState(() => readPlace('load'))
  useEffect(() => watchMoves(({ type }) => setState(readPlace(type))), [])
  return useAfterServer(state, () => ({ trigger: 'load', length: 1 }))
}
export function useSearchParam(param: string): string | null {
  const read = () => (inBrowser ? new URLSearchParams(location.search).get(param) : null)
  const [value, setValue] = useState(read)
  useEffect(() => watchMoves(() => setValue(read())), [param])
  return useAfterServer(value, () => null)
}
export function useHash(): readonly [string, (newHash: string) => void] {
  const [hash, setHash] = useState(() => (inBrowser ? location.hash : ''))
  useEffect(() => listen(window, 'hashchange', () => setHash(location.hash)), [])
  const set = useCallback(
    (next: string) => {
      if (next !== hash) location.hash = next
    },
    [hash],
  )
  return [useAfterServer(hash, () => ''), set]
}
export interface IUseNetworkState extends Partial<ReturnType<typeof readConnection>> {
  online: boolean | undefined
  previous: boolean | undefined
  since: Date | undefined
}
const readNetwork = (before?: IUseNetworkState): IUseNetworkState => {
  const online = inBrowser ? navigator.onLine : undefined
  return { online, previous: before?.online, since: online !== before?.online ? new Date() : before?.since, ...readConnection() }
}
export function useNetworkState(initialState?: IHookStateInitAction<IUseNetworkState>): IUseNetworkState {
  const [state, setState] = useState<IUseNetworkState>(initialState ?? (() => readNetwork()))
  useEffect(() => watchNetwork(() => setState(readNetwork)), [])
  return useAfterServer(state, () => (initialState ? state : { online: undefined, previous: undefined, since: undefined }))
}
export function useTitle(title: string, options: { restoreOnUnmount?: boolean } = {}): void {
  const before = useRef(inBrowser ? document.title : '')
  if (inBrowser && document.title !== title) document.title = title
  useEffect(
    () => () => {
      if (options.restoreOnUnmount) document.title = before.current
    },
    [],
  )
}

export type LocalStorageOptions<T> = { raw: true } | { raw: false; serializer: (value: T) => string; deserializer: (value: string) => T }
export function useLocalStorage<T>(key: string, initialValue?: T, options?: LocalStorageOptions<T>): [T | undefined, Dispatch<SetStateAction<T | undefined>>, () => void] {
  if (!key) throw new Error('useLocalStorage key may not be falsy')
  const raw = options?.raw
  const custom = options && !options.raw ? options : undefined
  const parse = (text: string): T => (raw ? (text as T) : custom ? custom.deserializer(text) : JSON.parse(text))
  const read = (): T | undefined => {
    try {
      const text = areaOf('local')?.getItem(key)
      if (text != null) return parse(text)
      if (initialValue) areaOf('local')?.setItem(key, raw ? String(initialValue) : custom ? custom.serializer(initialValue) : JSON.stringify(initialValue))
    } catch {}
    return initialValue
  }
  const [state, setState] = useState(read)
  useBeforePaint(() => setState(read()), [key])
  const set = useCallback(
    (next: SetStateAction<T | undefined>) => {
      try {
        const value = valueOf(next, state)
        if (value === undefined) return
        const text = raw && typeof value === 'string' ? value : custom ? custom.serializer(value) : JSON.stringify(value)
        areaOf('local')?.setItem(key, text)
        setState(parse(text))
      } catch {}
    },
    [key, state],
  )
  const remove = useCallback(() => {
    try {
      areaOf('local')?.removeItem(key)
      setState(undefined)
    } catch {}
  }, [key])
  return [useAfterServer(state, () => initialValue), set, remove]
}
export function useSessionStorage<T>(key: string, initialValue?: T, raw?: boolean): [T, (value: T) => void] {
  const [state, setState] = useState<T>(() => {
    try {
      const text = areaOf('session')?.getItem(key)
      if (typeof text === 'string') return raw ? text : JSON.parse(text || 'null')
    } catch {}
    return initialValue as T
  })
  useEffect(() => {
    try {
      areaOf('session')?.setItem(key, raw ? String(state) : JSON.stringify(state))
    } catch {}
  })
  return [useAfterServer(state, () => initialValue as T), setState]
}

const locked = new Map<HTMLElement, { count: number; stop: () => void }>()
function bodyOf(at: Element | null): HTMLElement | null {
  if (!at || at.tagName === 'BODY') return at as HTMLElement | null
  if (at.tagName === 'IFRAME') return (at as HTMLIFrameElement).contentDocument?.body ?? null
  return bodyOf((at as HTMLElement).offsetParent)
}
function lock(body: HTMLElement): () => void {
  const now = locked.get(body)
  if (now) now.count++
  else {
    const before = body.style.overflow
    let stop = () => {
      body.style.overflow = before
    }
    if (/iP(ad|hone|od)/.test(navigator.platform)) {
      stop = listen(document, 'touchmove', (event: TouchEvent) => {
        if (event.touches.length < 2) event.preventDefault()
      }, { passive: false })
    } else body.style.overflow = 'hidden'
    locked.set(body, { count: 1, stop })
  }
  return () => {
    const own = locked.get(body)
    if (!own || --own.count) return
    own.stop()
    locked.delete(body)
  }
}
export function useLockBodyScroll(isLocked = true, elementRef?: RefObject<HTMLElement | null>): void {
  useEffect(() => {
    const body = elementRef ? bodyOf(elementRef.current) : document.body
    if (isLocked && body) return lock(body)
  }, [isLocked, elementRef])
}
