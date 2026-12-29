// The most used hooks of the ahooks package.
import { type DependencyList, type Dispatch, type EffectCallback, type Key, type RefObject, type SetStateAction, useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { type DebouncedControls, debounce, throttle } from '../../helpers.js'
import equal from '../../small/fast-deep-equal.js'
import { type Any, areaOf, connection, inBrowser, listen, readConnection, sameList, useAfterServer, useBeforePaint, useCall, useCalls, useDraw, useFrameState, useLast } from './hook-parts.js'

type TargetType = HTMLElement | Element | Window | Document
export type BasicTarget<T extends TargetType = Element> = (() => T | undefined | null) | T | undefined | null | RefObject<T | undefined | null>
/** The element of a ref, of a function or the element itself. */
function elementOf<T extends TargetType>(target: BasicTarget<T>, other?: T): T | undefined | null {
  if (!target) return other
  if (typeof target === 'function') return target()
  return 'current' in target ? target.current : (target as T)
}
type EffectHook = typeof useEffect
/** An effect that also runs again when the element of the target is another one. */
function useTargetEffect(effect: EffectCallback, needs: DependencyList, target: Any, hook: EffectHook = useEffect): void {
  const last = useRef<{ elements: unknown[]; needs: DependencyList; stop: ReturnType<EffectCallback> }>(undefined)
  hook(() => {
    const elements = [target].flat().map((one) => elementOf(one))
    const before = last.current
    if (before && sameList(before.elements, elements) && sameList(before.needs, needs)) return
    before?.stop?.()
    last.current = { elements, needs, stop: effect() }
  })
  hook(
    () => () => {
      last.current?.stop?.()
      last.current = undefined
    },
    [],
  )
}
export const createUpdateEffect = (hook: EffectHook): EffectHook => (effect, deps) => {
  const ready = useRef(false)
  hook(
    () => () => {
      ready.current = false
    },
    [],
  )
  hook(() => {
    if (ready.current) return effect()
    ready.current = true
  }, deps)
}
const deeply = (hook: EffectHook): EffectHook => (effect, deps) => {
  const last = useRef<DependencyList>(undefined)
  const count = useRef(0)
  if (!deps || !equal(deps, last.current)) count.current++
  last.current = deps
  hook(effect, [count.current])
}

// Life of the component
export const useIsomorphicLayoutEffect: EffectHook = useBeforePaint
export const useUpdateEffect: EffectHook = /* @__PURE__ */ createUpdateEffect(useEffect)
export const useUpdateLayoutEffect: EffectHook = /* @__PURE__ */ createUpdateEffect(useBeforePaint)
export const useDeepCompareEffect: EffectHook = /* @__PURE__ */ deeply(useEffect)
export const useDeepCompareLayoutEffect: EffectHook = /* @__PURE__ */ deeply(useBeforePaint)
export const useLatest = <T>(value: T): RefObject<T> => useLast(value)
export const useMemoizedFn = <T extends (this: Any, ...args: Any[]) => Any>(fn: T): ((this: ThisParameterType<T>, ...args: Parameters<T>) => ReturnType<T>) => {
  const last = useLast(fn)
  return useCallback(
    function (this: ThisParameterType<T>, ...args: Parameters<T>) {
      return last.current.apply(this, args)
    },
    [last],
  )
}
export function useMount(fn: () => Any): void {
  useEffect(() => {
    const result = fn?.()
    if (typeof result === 'function') return result
  }, [])
}
export function useUnmount(fn: () => void): void {
  const last = useLast(fn)
  useEffect(() => () => last.current(), [last])
}
export function useUnmountedRef(): RefObject<boolean> {
  const gone = useRef(false)
  useEffect(() => {
    gone.current = false
    return () => {
      gone.current = true
    }
  }, [])
  return gone
}
export const useUpdate = (): (() => void) => useDraw()
export function useAsyncEffect(effect: () => AsyncGenerator<void, void, void> | Promise<Any> | (() => void), deps?: DependencyList): void {
  useEffect(() => {
    const work = effect() as Any
    if (typeof work === 'function') return work
    let stopped = false
    const run = async () => {
      if (typeof work?.[Symbol.asyncIterator] !== 'function') return void (await work)
      while (!(await work.next()).done && !stopped);
    }
    run()
    return () => {
      stopped = true
    }
  }, deps)
}
export function useCreation<T>(factory: () => T, deps: DependencyList): T {
  const last = useRef<{ deps: DependencyList; value: T }>(undefined)
  if (!last.current || !sameList(last.current.deps, deps)) last.current = { deps, value: factory() }
  return last.current.value
}
export function useTrackedEffect<T extends DependencyList>(effect: (changes?: number[], previousDeps?: T, currentDeps?: T) => void | (() => void), deps?: T): void {
  const last = useRef<T>(undefined)
  useEffect(() => {
    const before = last.current
    last.current = deps
    const changes = (before ?? deps ?? []).map((_, i) => i).filter((i) => !before || !Object.is(before[i], deps?.[i]))
    return effect(changes, before, deps)
  }, deps)
}
export function useWhyDidYouUpdate(componentName: string, props: Record<string, Any>): void {
  const last = useRef<Record<string, Any>>({})
  useEffect(() => {
    const before = last.current
    const changed = Object.keys({ ...before, ...props }).filter((name) => !Object.is(before[name], props[name]))
    if (changed.length) console.log('[why-did-you-update]', componentName, Object.fromEntries(changed.map((name) => [name, { from: before[name], to: props[name] }])))
    last.current = props
  })
}

// State
export interface ToggleActions<T> {
  setLeft: () => void
  setRight: () => void
  set: (value: T) => void
  toggle: () => void
}
export function useToggle<T = boolean>(): [boolean, ToggleActions<T>]
export function useToggle<T>(defaultValue: T): [T, ToggleActions<T>]
export function useToggle<T, U>(defaultValue: T, reverseValue: U): [T | U, ToggleActions<T | U>]
export function useToggle(left: Any = false, right: Any = !left): Any {
  const [state, setState] = useState(left)
  const actions = useMemo(() => ({ toggle: () => setState((now: Any) => (now === left ? right : left)), set: (value: Any) => setState(value), setLeft: () => setState(left), setRight: () => setState(right) }), [])
  return [state, actions]
}
export interface BooleanActions {
  setTrue: () => void
  setFalse: () => void
  set: (value: boolean) => void
  toggle: () => void
}
export function useBoolean(defaultValue = false): [boolean, BooleanActions] {
  const [state, setState] = useState(Boolean(defaultValue))
  const actions = useMemo(() => ({ toggle: () => setState((now) => !now), set: (value: boolean) => setState(Boolean(value)), setTrue: () => setState(true), setFalse: () => setState(false) }), [])
  return [state, actions]
}
export interface CounterActions {
  inc: (delta?: number) => void
  dec: (delta?: number) => void
  set: (value: number | ((c: number) => number)) => void
  reset: () => void
}
export function useCounter(initialValue = 0, { min, max }: { min?: number; max?: number } = {}): readonly [number, CounterActions] {
  const fit = (value: number) => Math.max(Math.min(value, max ?? Number.POSITIVE_INFINITY), min ?? Number.NEGATIVE_INFINITY)
  const [count, setCount] = useState(() => fit(initialValue))
  const set = (value: SetStateAction<number>) => setCount((now) => fit(typeof value === 'function' ? value(now) : value))
  return [count, useCalls({ inc: (delta = 1) => set((now) => now + delta), dec: (delta = 1) => set((now) => now - delta), set, reset: () => set(initialValue) })]
}
export type SetMergeState<S extends Record<string, Any>> = <K extends keyof S>(state: Pick<S, K> | null | ((prevState: Readonly<S>) => Pick<S, K> | S | null)) => void
export function useSetState<S extends Record<string, Any>>(initialState?: undefined): [Partial<S>, SetMergeState<Partial<S>>]
export function useSetState<S extends Record<string, Any>>(initialState: S | (() => S)): [S, SetMergeState<S>]
export function useSetState(initialState: Any = {}): Any {
  const [state, setState] = useState<Any>(initialState)
  const merge = useCallback((patch: Any) => {
    setState((now: Any) => {
      const next = typeof patch === 'function' ? patch(now) : patch
      return next ? { ...now, ...next } : now
    })
  }, [])
  return [state, merge]
}
export interface MapActions<K, V> {
  set: (key: K, entry: V) => void
  setAll: (newMap: Iterable<readonly [K, V]>) => void
  remove: (key: K) => void
  reset: () => void
  get: (key: K) => V | undefined
}
export function useMap<K, V>(initialValue?: Iterable<readonly [K, V]>): readonly [Map<K, V>, MapActions<K, V>] {
  const [map, setMap] = useState(() => new Map(initialValue))
  const change = (edit: (copy: Map<K, V>) => void) =>
    setMap((now) => {
      const copy = new Map(now)
      edit(copy)
      return copy
    })
  return [map, useCalls({ set: (key: K, entry: V) => change((copy) => copy.set(key, entry)), setAll: (all: Iterable<readonly [K, V]>) => setMap(new Map(all)), remove: (key: K) => change((copy) => copy.delete(key)), reset: () => setMap(new Map(initialValue)), get: (key: K) => map.get(key) })]
}
export function useSet<K>(initialValue?: Iterable<K>): readonly [Set<K>, { add: (key: K) => void; remove: (key: K) => void; reset: () => void }] {
  const [set, setSet] = useState(() => new Set(initialValue))
  const change = (key: K, has: boolean) => {
    if (set.has(key) === has) return
    setSet((now) => {
      const copy = new Set(now)
      if (has) copy.add(key)
      else copy.delete(key)
      return copy
    })
  }
  return [set, useCalls({ add: (key: K) => change(key, true), remove: (key: K) => change(key, false), reset: () => setSet(new Set(initialValue)) })]
}
export const useRafState: <S>(initialState: S | (() => S)) => [S, Dispatch<SetStateAction<S>>] = useFrameState
export function useSafeState<S>(initialState: S | (() => S)): [S, Dispatch<SetStateAction<S>>]
export function useSafeState<S = undefined>(): [S | undefined, Dispatch<SetStateAction<S | undefined>>]
export function useSafeState(initialState?: Any): Any {
  const gone = useUnmountedRef()
  const [state, setState] = useState(initialState)
  return [state, useCallback((next: Any) => (gone.current ? undefined : setState(next)), [gone])]
}
export function useGetState<S>(initialState: S | (() => S)): [S, Dispatch<SetStateAction<S>>, () => S]
export function useGetState<S = undefined>(): [S | undefined, Dispatch<SetStateAction<S | undefined>>, () => S | undefined]
export function useGetState(initialState?: Any): Any {
  const [state, setState] = useState(initialState)
  const last = useLast(state)
  return [state, setState, useCallback(() => last.current, [last])]
}
export function useResetState<S>(initialState: S | (() => S)): [S, Dispatch<SetStateAction<S>>, () => void] {
  const [state, setState] = useState(initialState)
  const [first] = useState(state)
  return [state, setState, useCallback(() => setState(() => first), [first])]
}
export type ShouldUpdateFunc<T> = (prev?: T, next?: T) => boolean
export function usePrevious<T>(state: T, shouldUpdate: ShouldUpdateFunc<T> = (a, b) => !Object.is(a, b)): T | undefined {
  const last = useRef<{ now?: T | undefined; before?: T | undefined }>({})
  if (shouldUpdate(last.current.now, state)) last.current = { now: state, before: last.current.now }
  return last.current.before
}
export interface ControllableOptions<T> {
  defaultValue?: T
  defaultValuePropName?: string
  valuePropName?: string
  trigger?: string
}
export interface StandardProps<T> {
  value: T
  defaultValue?: T
  onChange: (val: T) => void
}
export function useControllableValue<T = Any>(props: StandardProps<T>): [T, (v: SetStateAction<T>) => void]
export function useControllableValue<T = Any>(props?: Record<string, Any>, options?: ControllableOptions<T>): [T, (v: SetStateAction<T>, ...args: Any[]) => void]
export function useControllableValue(props: Any = {}, options: ControllableOptions<Any> = {}): Any {
  const { defaultValue, defaultValuePropName = 'defaultValue', valuePropName = 'value', trigger = 'onChange' } = options
  const own = props ?? {}
  const controlled = Object.hasOwn(own, valuePropName)
  const [box] = useState(() => ({ now: controlled ? own[valuePropName] : Object.hasOwn(own, defaultValuePropName) ? own[defaultValuePropName] : defaultValue }))
  if (controlled) box.now = own[valuePropName]
  const draw = useDraw()
  const set = useCall((value: Any, ...args: Any[]) => {
    const next = typeof value === 'function' ? value(box.now) : value
    if (!controlled) {
      box.now = next
      draw()
    }
    own[trigger]?.(next, ...args)
  })
  return [box.now, set]
}
export interface SelectionsOptions<T> {
  defaultSelected?: T[]
  itemKey?: string | ((item: T) => Key)
}
export function useSelections<T>(items: T[], options?: T[] | SelectionsOptions<T>) {
  const { defaultSelected = [], itemKey } = Array.isArray(options) ? { defaultSelected: options } : (options ?? {})
  const [selected, setSelected] = useState<T[]>(defaultSelected)
  const keyOf = (item: T): unknown => (typeof itemKey === 'function' ? itemKey(item) : itemKey && item && typeof item === 'object' ? (item as Any)[itemKey] : item)
  const chosen = new Map((Array.isArray(selected) ? selected : []).map((item) => [keyOf(item), item]))
  const isSelected = (item: T) => chosen.has(keyOf(item))
  const change = (edit: () => void) => {
    edit()
    setSelected([...chosen.values()])
  }
  const select = (item: T) => change(() => chosen.set(keyOf(item), item))
  const unSelect = (item: T) => change(() => chosen.delete(keyOf(item)))
  const selectAll = () =>
    change(() => {
      for (const item of items) chosen.set(keyOf(item), item)
    })
  const unSelectAll = () =>
    change(() => {
      for (const item of items) chosen.delete(keyOf(item))
    })
  const noneSelected = items.every((item) => !isSelected(item))
  const allSelected = !noneSelected && items.every(isSelected)
  const actions = useCalls({ select, unSelect, toggle: (item: T) => (isSelected(item) ? unSelect(item) : select(item)), selectAll, unSelectAll, toggleAll: () => (allSelected ? unSelectAll() : selectAll()), clearAll: () => setSelected([]) })
  return { selected, noneSelected, allSelected, partiallySelected: !noneSelected && !allSelected, setSelected, isSelected, ...actions }
}

// Time
export interface DebounceOptions {
  wait?: number
  leading?: boolean
  trailing?: boolean
  maxWait?: number
}
export type ThrottleOptions = Omit<DebounceOptions, 'maxWait'>
type Fn = (...args: Any[]) => Any
export interface LateFn<T extends Fn> {
  run: ((...args: Parameters<T>) => ReturnType<T> | undefined) & Pick<DebouncedControls<ReturnType<T>>, 'cancel' | 'flush'>
  cancel: () => void
  flush: () => ReturnType<T> | undefined
}
function useLate<T extends Fn>(kind: typeof debounce | typeof throttle, fn: T, { wait = 1000, ...options }: DebounceOptions = {}): LateFn<T> {
  const last = useLast(fn)
  const run = useMemo(() => kind((...args: Parameters<T>) => last.current(...args) as ReturnType<T>, wait, options), [])
  useEffect(() => () => run.cancel(), [run])
  return { run, cancel: run.cancel, flush: run.flush }
}
export const useDebounceFn = <T extends Fn>(fn: T, options?: DebounceOptions): LateFn<T> => useLate(debounce, fn, options)
export const useThrottleFn = <T extends Fn>(fn: T, options?: ThrottleOptions): LateFn<T> => useLate(throttle, fn, options)
function useLateValue<T>(kind: typeof debounce | typeof throttle, value: T, options?: DebounceOptions): T {
  const [late, setLate] = useState(value)
  const { run } = useLate(kind, () => setLate(() => value), options)
  useEffect(() => {
    run()
  }, [value])
  return late
}
export const useDebounce = <T>(value: T, options?: DebounceOptions): T => useLateValue(debounce, value, options)
export const useThrottle = <T>(value: T, options?: ThrottleOptions): T => useLateValue(throttle, value, options)
function useLateEffect(kind: typeof debounce | typeof throttle, effect: EffectCallback, deps?: DependencyList, options?: DebounceOptions): void {
  const [turn, setTurn] = useState({})
  const { run } = useLate(kind, () => setTurn({}), options)
  useEffect(() => {
    run()
  }, deps)
  useUpdateEffect(effect, [turn])
}
export const useDebounceEffect = (effect: EffectCallback, deps?: DependencyList, options?: DebounceOptions): void => useLateEffect(debounce, effect, deps, options)
export const useThrottleEffect = (effect: EffectCallback, deps?: DependencyList, options?: ThrottleOptions): void => useLateEffect(throttle, effect, deps, options)

function useTimer(begin: (run: () => void, delay: number) => () => void, fn: () => void, delay?: number, immediate?: boolean): () => void {
  const run = useCall(fn)
  const stop = useRef<() => void>(undefined)
  const clear = useCallback(() => stop.current?.(), [])
  useEffect(() => {
    if (typeof delay !== 'number' || !(delay >= 0)) return
    if (immediate) run()
    stop.current = begin(run, delay)
    return clear
  }, [delay, immediate])
  return clear
}
const every = (run: () => void, delay: number) => {
  const timer = setInterval(run, delay)
  return () => clearInterval(timer)
}
const once = (run: () => void, delay: number) => {
  const timer = setTimeout(run, delay)
  return () => clearTimeout(timer)
}
/** Counts the time by the frames, so it rests while nobody sees the page. */
const inFrames = (again: boolean) => (run: () => void, delay: number) => {
  let start = Date.now()
  let frame = requestAnimationFrame(function look() {
    const now = Date.now()
    const done = now - start >= delay
    if (again || !done) frame = requestAnimationFrame(look)
    if (!done) return
    start = now
    run()
  })
  return () => cancelAnimationFrame(frame)
}
export const useInterval = (fn: () => void, delay?: number, options: { immediate?: boolean } = {}): (() => void) => useTimer(every, fn, delay, options.immediate)
export const useTimeout = (fn: () => void, delay?: number): (() => void) => useTimer(once, fn, delay)
export const useRafInterval = (fn: () => void, delay: number | undefined, options?: { immediate?: boolean }): (() => void) => useTimer(inFrames(true), fn, delay, options?.immediate)
export const useRafTimeout = (fn: () => void, delay: number | undefined): (() => void) => useTimer(inFrames(false), fn, delay)

export type TDate = string | number | Date | { valueOf(): number } | null | undefined
export interface CountDownOptions {
  leftTime?: number
  targetDate?: TDate
  interval?: number
  onEnd?: () => void
}
export interface FormattedRes {
  days: number
  hours: number
  minutes: number
  seconds: number
  milliseconds: number
}
/** A date without a zone is of the local time. */
function timeOf(date: TDate): number {
  const parts = typeof date === 'string' && !/z$/i.test(date) && date.match(/^(\d{4})[-/]?(\d{1,2})?[-/]?(\d{0,2})[Tt\s]*(\d{1,2})?:?(\d{1,2})?:?(\d{1,2})?[.:]?(\d+)?$/)
  if (!parts) return new Date(date as string | number).valueOf()
  const at = (i: number, other: number) => Number(parts[i] || other)
  return new Date(at(1, 0), at(2, 1) - 1, at(3, 1), at(4, 0), at(5, 0), at(6, 0), Number((parts[7] || '0').slice(0, 3))).valueOf()
}
const leftOf = (target: TDate): number => (target ? Math.max(0, timeOf(target) - Date.now()) : 0)
export function useCountDown(options: CountDownOptions = {}): readonly [number, FormattedRes] {
  const { leftTime, targetDate, interval = 1000, onEnd } = options ?? {}
  const end = useMemo(() => (typeof leftTime === 'number' && leftTime > 0 ? Date.now() + leftTime : undefined), [leftTime])
  const target = 'leftTime' in options ? end : targetDate
  const [left, setLeft] = useState(() => leftOf(target))
  const ended = useCall(() => onEnd?.())
  useEffect(() => {
    setLeft(leftOf(target))
    if (!target) return
    const timer = setInterval(() => {
      const now = leftOf(target)
      setLeft(now)
      if (now) return
      clearInterval(timer)
      ended()
    }, interval)
    return () => clearInterval(timer)
  }, [target, interval])
  const parts = useMemo(() => ({ days: Math.floor(left / 86400000), hours: Math.floor(left / 3600000) % 24, minutes: Math.floor(left / 60000) % 60, seconds: Math.floor(left / 1000) % 60, milliseconds: Math.floor(left) % 1000 }), [left])
  return [left, parts]
}
export function useLockFn<P extends Any[] = Any[], V = Any>(fn: (...args: P) => Promise<V>): (...args: P) => Promise<V | undefined> {
  const busy = useRef(false)
  return useCallback(
    async (...args: P) => {
      if (busy.current) return
      busy.current = true
      try {
        return await fn(...args)
      } finally {
        busy.current = false
      }
    },
    [fn],
  )
}

// Storage
export const SYNC_STORAGE_EVENT_NAME = 'AHOOKS_SYNC_STORAGE_EVENT_NAME'
export type SetStorageState<S> = S | ((prevState?: S) => S)
export interface StorageStateOptions<T> {
  defaultValue?: T | (() => T)
  getInitialValueInEffect?: boolean
  listenStorageChange?: boolean
  serializer?: (value: T) => string
  deserializer?: (value: string) => T
  onError?: (error: unknown) => void
}
type StorageState<T> = readonly [T, (value?: SetStorageState<T>) => void]
function useStorageState<T>(area: 'local' | 'session', key: string, options: StorageStateOptions<T> = {}): StorageState<T> {
  const { listenStorageChange = false, getInitialValueInEffect = false, serializer = JSON.stringify, deserializer = JSON.parse, onError = console.error } = options
  const other = () => (typeof options.defaultValue === 'function' ? (options.defaultValue as () => T)() : options.defaultValue) as T
  const read = () => {
    try {
      const text = areaOf(area)?.getItem(key)
      if (text) return deserializer(text) as T
    } catch (error) {
      onError(error)
    }
    return other()
  }
  const [state, setState] = useState<T>(getInitialValueInEffect ? other : read)
  const last = useLast(state)
  const put = (next: T) => {
    if (Object.is(next, last.current)) return
    last.current = next
    setState(() => next)
  }
  useEffect(() => {
    if (getInitialValueInEffect) setState(read)
  }, [])
  useUpdateEffect(() => put(read()), [key])
  const set = useCall((value?: SetStorageState<T>) => {
    const next = (typeof value === 'function' ? (value as (now: T) => T)(last.current) : value) as T
    if (Object.is(next, last.current)) return
    if (!listenStorageChange) put(next)
    try {
      const storageArea = areaOf(area)
      const oldValue = storageArea?.getItem(key)
      const newValue = next === undefined ? null : serializer(next)
      if (newValue === null) storageArea?.removeItem(key)
      else storageArea?.setItem(key, newValue)
      // The storage event only goes to the other tabs: this one tells this tab.
      dispatchEvent(new CustomEvent(SYNC_STORAGE_EVENT_NAME, { detail: { key, newValue, oldValue, storageArea } }))
    } catch (error) {
      onError(error)
    }
  })
  const sync = useCall((event: Any) => {
    const { key: name, storageArea } = event.detail ?? event
    if (name === key && storageArea === areaOf(area)) put(read())
  })
  useEffect(() => (listenStorageChange ? listen(window, ['storage', SYNC_STORAGE_EVENT_NAME], sync) : undefined), [listenStorageChange])
  return [useAfterServer(state, other), set]
}
export const useLocalStorageState = <T>(key: string, options?: StorageStateOptions<T>): StorageState<T> => useStorageState('local', key, options)
export const useSessionStorageState = <T>(key: string, options?: StorageStateOptions<T>): StorageState<T> => useStorageState('session', key, options)

// Elements and page
export interface ListenOptions<T extends TargetType = TargetType> {
  target?: BasicTarget<T>
  capture?: boolean
  once?: boolean
  passive?: boolean
  enable?: boolean
}
export function useEventListener<K extends keyof HTMLElementEventMap>(eventName: K, handler: (ev: HTMLElementEventMap[K]) => void, options?: ListenOptions<HTMLElement>): void
export function useEventListener<K extends keyof ElementEventMap>(eventName: K, handler: (ev: ElementEventMap[K]) => void, options?: ListenOptions<Element>): void
export function useEventListener<K extends keyof DocumentEventMap>(eventName: K, handler: (ev: DocumentEventMap[K]) => void, options?: ListenOptions<Document>): void
export function useEventListener<K extends keyof WindowEventMap>(eventName: K, handler: (ev: WindowEventMap[K]) => void, options?: ListenOptions<Window>): void
export function useEventListener(eventName: string | string[], handler: (event: Event) => void, options?: ListenOptions<Window>): void
export function useEventListener(eventName: string | string[], handler: (...args: Any) => void, options: ListenOptions): void
export function useEventListener(eventName: string | string[], handler: (...args: Any) => void, options: ListenOptions = {}): void {
  const { target, capture, once, passive, enable = true } = options
  const run = useCall(handler)
  useTargetEffect(
    () => {
      if (!enable) return
      const at = elementOf(target, window)
      if (!at?.addEventListener) return
      const given = { capture, once, passive }
      return listen(at, eventName, run, Object.fromEntries(Object.entries(given).filter(([, value]) => value !== undefined)))
    },
    [String(eventName), capture, once, passive, enable],
    target,
  )
}
export type ClickAwayEvents = keyof DocumentEventMap | (keyof DocumentEventMap)[]
export function useClickAway<T extends Event = Event>(onClickAway: (event: T) => void, target: BasicTarget | BasicTarget[], eventNameOrOptions: ClickAwayEvents | { eventName?: ClickAwayEvents; enabled?: boolean } = 'click'): void {
  const { eventName = 'click', enabled = true } = typeof eventNameOrOptions === 'string' || Array.isArray(eventNameOrOptions) ? { eventName: eventNameOrOptions } : eventNameOrOptions
  const run = useCall(onClickAway)
  const elements = () => [target].flat().map((one) => elementOf(one as BasicTarget))
  useTargetEffect(
    () => {
      if (!enabled) return
      const all = elements()
      const root = all[0]?.getRootNode()
      return listen(root instanceof ShadowRoot && all.every((one) => one?.getRootNode() instanceof ShadowRoot) ? root : document, eventName, (event) => {
        if (elements().every((one) => one && !one.contains(event.target))) run(event)
      })
    },
    [String(eventName), enabled],
    target,
  )
}
export function useHover(target: BasicTarget, { onEnter, onLeave, onChange }: { onEnter?: () => void; onLeave?: () => void; onChange?: (isHovering: boolean) => void } = {}): boolean {
  const [over, setOver] = useState(false)
  useEventListener(
    ['mouseenter', 'mouseleave'],
    ({ type }: Event) => {
      const now = type === 'mouseenter'
      if (now) onEnter?.()
      else onLeave?.()
      setOver(now)
      onChange?.(now)
    },
    { target } as ListenOptions,
  )
  return over
}
export function useFocusWithin(target: BasicTarget, { onFocus, onBlur, onChange }: { onFocus?: (e: FocusEvent) => void; onBlur?: (e: FocusEvent) => void; onChange?: (isFocusWithin: boolean) => void } = {}): boolean {
  const [within, setWithin] = useState(false)
  useEventListener(
    ['focusin', 'focusout'],
    (event: FocusEvent) => {
      const now = event.type === 'focusin'
      if (now === within || (!now && (event.currentTarget as Element | null)?.contains?.(event.relatedTarget as Node))) return
      if (now) onFocus?.(event)
      else onBlur?.(event)
      onChange?.(now)
      setWithin(now)
    },
    { target } as ListenOptions,
  )
  return within
}
export interface InViewportOptions {
  rootMargin?: string
  threshold?: number | number[]
  root?: BasicTarget<Element>
  callback?: (entry: IntersectionObserverEntry) => void
}
export function useInViewport(target: BasicTarget | BasicTarget[], options: InViewportOptions = {}): readonly [boolean | undefined, number | undefined] {
  const { callback, root, ...others } = options
  const [state, setState] = useState<{ seen?: boolean; ratio?: number }>({})
  useTargetEffect(
    () => {
      const elements = [target].flat().map((one) => elementOf(one as BasicTarget))
      if (!elements.some(Boolean)) return
      const observer = new IntersectionObserver(
        (entries) => {
          for (const entry of entries) {
            setState({ seen: entry.isIntersecting, ratio: entry.intersectionRatio })
            callback?.(entry)
          }
        },
        { ...others, root: elementOf(root) ?? null },
      )
      for (const element of elements) if (element) observer.observe(element)
      return () => observer.disconnect()
    },
    [others.rootMargin, String(others.threshold), callback],
    target,
  )
  return [state.seen, state.ratio]
}
export function useSize(target: BasicTarget): { width: number; height: number } | undefined {
  const read = (element: Element) => ({ width: element.clientWidth, height: element.clientHeight })
  const [size, setSize] = useFrameState<{ width: number; height: number } | undefined>(() => {
    const element = inBrowser && elementOf(target)
    return element ? read(element) : undefined
  })
  useTargetEffect(
    () => {
      const element = elementOf(target)
      if (!element) return
      const observer = new ResizeObserver(() => setSize(read(element)))
      observer.observe(element)
      return () => observer.disconnect()
    },
    [],
    target,
    useBeforePaint,
  )
  return size
}
export interface ScrollPosition {
  left: number
  top: number
}
export function useScroll(target?: BasicTarget<Element | Document>, shouldUpdate: (val: ScrollPosition) => boolean = () => true): ScrollPosition | undefined {
  const [position, setPosition] = useFrameState<ScrollPosition | undefined>(undefined)
  const wanted = useCall(shouldUpdate)
  useTargetEffect(
    () => {
      const at = elementOf(target, document)
      if (!at) return
      const box = at === document ? (document.scrollingElement ?? document.documentElement) : (at as Element)
      const read = () => {
        const next = { left: box.scrollLeft, top: box.scrollTop }
        if (wanted(next)) setPosition(next)
      }
      read()
      return listen(at, 'scroll', read)
    },
    [],
    target,
  )
  return position
}
export interface CursorState {
  screenX: number
  screenY: number
  clientX: number
  clientY: number
  pageX: number
  pageY: number
  elementX: number
  elementY: number
  elementH: number
  elementW: number
  elementPosX: number
  elementPosY: number
}
const nowhere = { elementX: Number.NaN, elementY: Number.NaN, elementH: Number.NaN, elementW: Number.NaN, elementPosX: Number.NaN, elementPosY: Number.NaN }
export function useMouse(target?: BasicTarget): CursorState {
  const [state, setState] = useFrameState<CursorState>({ screenX: Number.NaN, screenY: Number.NaN, clientX: Number.NaN, clientY: Number.NaN, pageX: Number.NaN, pageY: Number.NaN, ...nowhere })
  const move = useCall(({ screenX, screenY, clientX, clientY, pageX, pageY }: MouseEvent) => {
    const box = elementOf(target)?.getBoundingClientRect()
    const elementPosX = box ? box.left + scrollX : 0
    const elementPosY = box ? box.top + scrollY : 0
    setState({ screenX, screenY, clientX, clientY, pageX, pageY, ...(box ? { elementPosX, elementPosY, elementX: pageX - elementPosX, elementY: pageY - elementPosY, elementW: box.width, elementH: box.height } : nowhere) })
  })
  useEffect(() => listen(document, 'mousemove', move), [move])
  return state
}
export interface FullscreenOptions {
  onExit?: () => void
  onEnter?: () => void
  pageFullscreen?: boolean | { className?: string; zIndex?: number }
}
export function useFullscreen(target: BasicTarget, { onExit, onEnter, pageFullscreen = false }: FullscreenOptions = {}) {
  const { className = 'ahooks-page-fullscreen', zIndex = 999999 } = typeof pageFullscreen === 'object' ? pageFullscreen : {}
  const [full, setFull] = useState(false)
  const last = useRef(false)
  const isEnabled = useAfterServer(inBrowser && document.fullscreenEnabled, () => false)
  const put = useCall((now: boolean) => {
    if (last.current === now) return
    last.current = now
    if (now) onEnter?.()
    else onExit?.()
    setFull(now)
  })
  const look = () => put(Boolean(document.fullscreenElement) && document.fullscreenElement === elementOf(target))
  const inPage = (element: Element, now: boolean) => {
    element.classList.toggle(className, now)
    const style = document.getElementById(className)
    if (!now) style?.remove()
    else if (!style) element.append(Object.assign(document.createElement('style'), { id: className, textContent: `.${className}{position:fixed;inset:0;width:100%!important;height:100%!important;z-index:${zIndex}}` }))
    put(now)
  }
  const enterFullscreen = () => {
    const element = elementOf(target)
    if (!element) return
    if (pageFullscreen) inPage(element, true)
    else if (isEnabled) element.requestFullscreen().catch(console.error)
  }
  const exitFullscreen = () => {
    const element = elementOf(target)
    if (!element) return
    if (pageFullscreen) inPage(element, false)
    else if (document.fullscreenElement === element) document.exitFullscreen()
  }
  const changed = useCall(look)
  useEffect(() => {
    if (pageFullscreen) return
    changed()
    return listen(document, 'fullscreenchange', changed)
  }, [])
  return [full, { ...useCalls({ enterFullscreen, exitFullscreen, toggleFullscreen: () => (full ? exitFullscreen() : enterFullscreen()) }), isEnabled }] as const
}
export function useDocumentVisibility(): 'hidden' | 'visible' {
  const [state, setState] = useState<'hidden' | 'visible'>(() => (inBrowser ? document.visibilityState : 'visible'))
  useEffect(() => listen(document, 'visibilitychange', () => setState(document.visibilityState)), [])
  return useAfterServer(state, () => 'visible')
}
export interface NetworkState extends Partial<ReturnType<typeof readConnection>> {
  since?: Date | undefined
  online?: boolean | undefined
}
export function useNetwork(): NetworkState {
  const [state, setState] = useState<NetworkState>(() => ({ since: undefined, online: inBrowser ? navigator.onLine : undefined, ...readConnection() }))
  useEffect(() => {
    const stops = [listen(window, ['online', 'offline'], ({ type }: Event) => setState((now) => ({ ...now, online: type === 'online', since: new Date() }))), listen(connection(), 'change', () => setState((now) => ({ ...now, ...readConnection() })))]
    return () => {
      for (const stop of stops) stop()
    }
  }, [])
  return useAfterServer(state, () => ({}))
}
export function useTitle(title: string, options: { restoreOnUnmount?: boolean } = {}): void {
  const before = useRef(inBrowser ? document.title : '')
  useEffect(() => {
    document.title = title
  }, [title])
  useUnmount(() => {
    if (options.restoreOnUnmount) document.title = before.current
  })
}
export function useFavicon(href: string): void {
  useEffect(() => {
    if (!href) return
    const type = { SVG: 'image/svg+xml', ICO: 'image/x-icon', GIF: 'image/gif', PNG: 'image/png' }[href.split('.').at(-1)!.toUpperCase()]
    const link = document.querySelector<HTMLLinkElement>("link[rel*='icon']") ?? document.createElement('link')
    Object.assign(link, { href, rel: 'shortcut icon', ...(type && { type }) })
    document.head.append(link)
  }, [href])
}
export function useEventTarget<T, U = T>(options: { initialValue?: T; transformer?: (value: U) => T } = {}): readonly [T | undefined, { readonly onChange: (e: { target: { value: U } }) => void; readonly reset: () => void }] {
  const [value, setValue] = useState(options.initialValue)
  const actions = useCalls({ onChange: (event: { target: { value: U } }) => setValue(options.transformer ? options.transformer(event.target.value) : (event.target.value as unknown as T)), reset: () => setValue(options.initialValue) })
  return [value, actions]
}
export interface LongPressOptions {
  delay?: number
  moveThreshold?: { x?: number; y?: number }
  onClick?: (event: PointerEvent) => void
  onLongPressEnd?: (event: PointerEvent) => void
}
interface Press {
  id: number
  x: number
  y: number
  long: boolean
  timer?: ReturnType<typeof setTimeout>
}
export function useLongPress(onLongPress: (event: PointerEvent) => void, target: BasicTarget, { delay = 300, moveThreshold = {}, onClick, onLongPressEnd }: LongPressOptions = {}): void {
  const calls = useCalls({ long: onLongPress, click: (event: PointerEvent) => onClick?.(event), end: (event: PointerEvent) => onLongPressEnd?.(event) })
  const { x = 0, y = 0 } = moveThreshold
  useTargetEffect(
    () => {
      const element = elementOf(target)
      if (!element) return
      let press: Press | undefined
      const stop = listen(element, ['pointerdown', 'pointermove', 'pointerup', 'pointerleave', 'pointercancel'], (event: PointerEvent) => {
        if (event.type === 'pointerdown') {
          if (press || !event.isPrimary) return
          const now: Press = { id: event.pointerId, x: event.clientX, y: event.clientY, long: false }
          now.timer = setTimeout(() => {
            calls.long(event)
            now.long = true
          }, delay)
          press = now
          return
        }
        if (press?.id !== event.pointerId) return
        const far = (x > 0 && Math.abs(event.clientX - press.x) > x) || (y > 0 && Math.abs(event.clientY - press.y) > y)
        if (event.type === 'pointermove') {
          if (far) clearTimeout(press.timer)
          return
        }
        const { long, timer } = press
        clearTimeout(timer)
        press = undefined
        if (long) calls.end(event)
        else if (event.type === 'pointerup') calls.click(event)
      })
      return () => {
        clearTimeout(press?.timer)
        stop()
      }
    },
    [],
    target,
  )
}

export type KeyType = number | string
export type KeyFilter = KeyType | KeyType[] | ((event: KeyboardEvent) => boolean)
export interface KeyPressOptions {
  events?: ('keydown' | 'keyup')[]
  target?: BasicTarget<HTMLElement | Document | Window>
  exactMatch?: boolean
  useCapture?: boolean
}
// The names that are not a letter, a digit or an F key.
const codes: Record<string, number> = { backspace: 8, tab: 9, enter: 13, shift: 16, ctrl: 17, control: 17, alt: 18, pausebreak: 19, pause: 19, capslock: 20, esc: 27, escape: 27, space: 32, spacebar: 32, pageup: 33, pagedown: 34, end: 35, home: 36, leftarrow: 37, arrowleft: 37, uparrow: 38, arrowup: 38, rightarrow: 39, arrowright: 39, downarrow: 40, arrowdown: 40, insert: 45, delete: 46, leftwindowkey: 91, rightwindowkey: 92, selectkey: 93, contextmenu: 93, multiply: 106, add: 107, subtract: 109, decimalpoint: 110, divide: 111, numlock: 144, scrolllock: 145, semicolon: 186, equalsign: 187, comma: 188, dash: 189, period: 190, forwardslash: 191, graveaccent: 192, openbracket: 219, backslash: 220, closebracket: 221, singlequote: 222 }
function codeOf(name: string): number | undefined {
  if (/^[a-z0-9]$/.test(name)) return name.toUpperCase().charCodeAt(0)
  const number = Number(/^(?:numpad|f)(\d+)$/.exec(name)?.[1])
  if (number >= 0) return name[0] === 'n' ? (number < 10 ? 96 + number : undefined) : number > 0 && number < 13 ? 111 + number : undefined
  return codes[name]
}
const modifiers: Record<string, [field: 'ctrlKey' | 'shiftKey' | 'altKey' | 'metaKey', codes: number[]]> = { ctrl: ['ctrlKey', [17]], shift: ['shiftKey', [16]], alt: ['altKey', [18]], meta: ['metaKey', [91, 92, 93]] }
const held = (event: KeyboardEvent, [field, keys]: (typeof modifiers)[string]) => event[field] || (event.type === 'keyup' && keys.includes(event.keyCode))
function isKey(event: KeyboardEvent, key: KeyType, exact: boolean): boolean {
  if (!event.key) return false
  if (typeof key === 'number') return event.keyCode === key
  const names = key.split('.')
  const all = names.every((name) => (modifiers[name] && held(event, modifiers[name])) || codeOf(name.toLowerCase()) === event.keyCode || (name === 'meta' && modifiers.meta![1].includes(event.keyCode)))
  if (!all || !exact) return all
  const count = Object.values(modifiers).filter((one) => held(event, one)).length
  return names.length === count + ([16, 17, 18, 91, 92].includes(event.keyCode) ? 0 : 1)
}
export function useKeyPress(keyFilter: KeyFilter, eventHandler: (event: KeyboardEvent, key: KeyType) => void, { events = ['keydown'], target, exactMatch = false, useCapture = false }: KeyPressOptions = {}): void {
  const run = useCall((event: KeyboardEvent) => {
    const found = typeof keyFilter === 'function' ? keyFilter(event) : [keyFilter].flat().find((key) => isKey(event, key, exactMatch))
    if (found || found === 0) eventHandler(event, typeof found === 'boolean' ? event.key : found)
  })
  useTargetEffect(() => listen(elementOf(target, window), events, run, useCapture), [String(events), useCapture], target)
}

let sizes: Record<string, number> = { xs: 0, sm: 576, md: 768, lg: 992, xl: 1200 }
export type ResponsiveInfo = Record<string, boolean>
export function configResponsive(config: Record<string, number>): void {
  sizes = config
}
const readSizes = (): ResponsiveInfo => Object.fromEntries(Object.entries(sizes).map(([name, from]) => [name, innerWidth >= from]))
export function useResponsive(): ResponsiveInfo | undefined {
  const [state, setState] = useState<ResponsiveInfo | undefined>(() => (inBrowser ? readSizes() : undefined))
  useEffect(() => listen(window, 'resize', () => setState((now) => (equal(now, readSizes()) ? now : readSizes()))), [])
  return useAfterServer(state, () => undefined)
}

// Requests
const mark = '__AHOOKS_CANCELLED_ERROR__'
/** What `runAsync` gives to a request that was cancelled, or that a newer one replaced. */
export class CancelledError extends Error {
  readonly [mark] = true
  constructor(message = 'useRequest: the request was cancelled or superseded.') {
    super(message)
    this.name = 'CancelledError'
  }
}
export const isCancelledError = (error: unknown): error is CancelledError => (error as Any)?.[mark] === true

export type Service<TData, TParams extends Any[]> = (...args: TParams) => Promise<TData>
export interface CachedData<TData = Any, TParams = Any> {
  data: TData
  params: TParams
  time: number
}
export interface FetchState<TData, TParams extends Any[]> {
  loading: boolean
  params?: TParams | undefined
  data?: TData | undefined
  error?: Error | undefined
}
export interface RequestOptions<TData, TParams extends Any[]> {
  manual?: boolean | undefined
  onBefore?: (params: TParams) => void
  onSuccess?: (data: TData, params: TParams) => void
  onError?: (e: Error, params: TParams) => void
  onFinally?: (params: TParams, data?: TData, e?: Error) => void
  defaultParams?: TParams
  refreshDeps?: DependencyList
  refreshDepsAction?: () => void
  loadingDelay?: number
  pollingInterval?: number
  pollingWhenHidden?: boolean
  pollingErrorRetryCount?: number
  refreshOnWindowFocus?: boolean
  focusTimespan?: number
  debounceWait?: number
  debounceLeading?: boolean
  debounceTrailing?: boolean
  debounceMaxWait?: number
  throttleWait?: number
  throttleLeading?: boolean
  throttleTrailing?: boolean
  cacheKey?: string
  cacheTime?: number
  staleTime?: number
  setCache?: (data: CachedData<TData, TParams>) => void
  getCache?: (params: TParams) => CachedData<TData, TParams> | undefined
  retryCount?: number
  retryInterval?: number
  ready?: boolean
}
export interface PluginReturn<TData, TParams extends Any[]> {
  onBefore?: (params: TParams) => ({ stopNow?: boolean; returnNow?: boolean } & Partial<FetchState<TData, TParams>>) | void
  onRequest?: (service: Service<TData, TParams>, params: TParams) => { servicePromise?: Promise<TData> }
  onSuccess?: (data: TData, params: TParams) => void
  onError?: (e: Error, params: TParams) => void
  onFinally?: (params: TParams, data?: TData, e?: Error) => void
  onCancel?: () => void
  onMutate?: (data: TData) => void
}
export type Plugin<TData, TParams extends Any[]> = {
  (fetchInstance: Fetch<TData, TParams>, options: RequestOptions<TData, TParams>): PluginReturn<TData, TParams>
  onInit?: (options: RequestOptions<TData, TParams>) => Partial<FetchState<TData, TParams>>
}

/** One request with its state; the parts (cache, polling, retry…) hang on it. */
export class Fetch<TData, TParams extends Any[]> {
  state: FetchState<TData, TParams>
  parts: PluginReturn<TData, TParams>[] = []
  service!: Service<TData, TParams>
  count = 0
  constructor(
    public options: RequestOptions<TData, TParams>,
    public subscribe: () => void,
    first: Partial<FetchState<TData, TParams>>,
  ) {
    this.state = { loading: !options.manual, params: undefined, data: undefined, error: undefined, ...first }
  }
  setState(next: Partial<FetchState<TData, TParams>> = {}): void {
    this.state = { ...this.state, ...next }
    this.subscribe()
  }
  tell(name: keyof PluginReturn<TData, TParams>, ...args: Any[]): Any {
    return Object.assign({}, ...this.parts.map((part) => (part[name] as Any)?.(...args)))
  }
  async start(...params: TParams): Promise<TData> {
    const turn = ++this.count
    const { stopNow, returnNow, ...state } = this.tell('onBefore', params)
    if (stopNow) return state.data
    this.setState({ loading: true, params, ...state })
    if (returnNow) return state.data
    this.options.onBefore?.(params)
    let data: TData | undefined
    let error: Any
    let failed = false
    try {
      data = await (this.tell('onRequest', this.service, params).servicePromise ?? this.service(...params))
    } catch (problem) {
      error = problem
      failed = true
    }
    if (turn !== this.count) throw isCancelledError(error) ? error : new CancelledError()
    const { options } = this
    if (failed) {
      this.setState({ error, loading: false })
      options.onError?.(error, params)
      this.tell('onError', error, params)
    } else {
      this.setState({ data, error: undefined, loading: false })
      options.onSuccess?.(data as TData, params)
      this.tell('onSuccess', data, params)
    }
    options.onFinally?.(params, data, error)
    if (turn === this.count) this.tell('onFinally', params, data, error)
    if (failed) throw error
    return data as TData
  }
  /** Another one while the request waits for the debounce or the throttle. */
  late: ((params: TParams) => Promise<TData>) | undefined
  runAsync(...params: TParams): Promise<TData> {
    return this.late ? this.late(params) : this.start(...params)
  }
  run(...params: TParams): void {
    this.runAsync(...params).catch((error) => {
      if (!isCancelledError(error) && !this.options.onError) console.error(error)
    })
  }
  cancel(): void {
    this.count++
    this.setState({ loading: false })
    this.tell('onCancel')
  }
  refresh(): void {
    this.run(...((this.state.params ?? []) as TParams))
  }
  refreshAsync(): Promise<TData> {
    return this.runAsync(...((this.state.params ?? []) as TParams))
  }
  mutate(data?: TData | ((oldData?: TData) => TData | undefined)): void {
    const next = typeof data === 'function' ? (data as (now?: TData) => TData | undefined)(this.state.data) : data
    this.tell('onMutate', next)
    this.setState({ data: next })
  }
}

const cache = /* @__PURE__ */ new Map<string, CachedData & { timer?: ReturnType<typeof setTimeout> | undefined }>()
const asking = /* @__PURE__ */ new Map<string, Promise<Any>>()
const sharers = /* @__PURE__ */ new Map<string, Set<(data: Any) => void>>()
/** Forgets what the requests with a `cacheKey` keep: one key, some, or all. */
export function clearCache(key?: string | string[]): void {
  for (const name of key ? [key].flat() : [...cache.keys()]) {
    clearTimeout(cache.get(name)?.timer)
    cache.delete(name)
  }
}
const visible = () => !inBrowser || document.visibilityState !== 'hidden'

function useCache<D, P extends Any[]>(fetch: Fetch<D, P>, { cacheKey, cacheTime = 5 * 60 * 1000, staleTime = 0, setCache, getCache }: RequestOptions<D, P>): PluginReturn<D, P> {
  const own = useRef<Promise<D>>(undefined)
  const read = (params: P): CachedData<D, P> | undefined => {
    const found = cacheKey ? (getCache ? getCache(params) : cache.get(cacheKey)) : undefined
    return found && 'data' in found ? found : undefined
  }
  const fresh = (found: CachedData) => staleTime === -1 || Date.now() - found.time <= staleTime
  useCreation(() => {
    const found = read([] as unknown as P)
    if (!found) return
    fetch.state = { ...fetch.state, data: found.data, params: found.params, ...(fresh(found) && { loading: false }) }
  }, [])
  const share = useCallback((data: D) => fetch.setState({ data }), [fetch])
  useEffect(() => {
    if (!cacheKey) return
    const all = sharers.get(cacheKey) ?? new Set()
    sharers.set(cacheKey, all.add(share))
    return () => {
      all.delete(share)
    }
  }, [cacheKey, share])
  if (!cacheKey) return {}
  const write = (data: D, params: P | undefined) => {
    const next = { data, params: params as P, time: Date.now() }
    if (setCache) setCache(next)
    else {
      clearTimeout(cache.get(cacheKey)?.timer)
      cache.set(cacheKey, { ...next, timer: cacheTime > -1 ? setTimeout(() => cache.delete(cacheKey), cacheTime) : undefined })
    }
    for (const tell of sharers.get(cacheKey) ?? []) if (tell !== share) tell(data)
  }
  return {
    onBefore(params) {
      const found = read(params)
      if (found) return { data: found.data, error: undefined, ...(fresh(found) && { loading: false, returnNow: true }) }
    },
    onRequest(service, params) {
      const other = asking.get(cacheKey)
      if (other && other !== own.current) return { servicePromise: other }
      const servicePromise = service(...params)
      own.current = servicePromise
      asking.set(cacheKey, servicePromise)
      const end = () => {
        if (asking.get(cacheKey) === servicePromise) asking.delete(cacheKey)
      }
      servicePromise.then(end, end)
      return { servicePromise }
    },
    onSuccess: write,
    onMutate: (data) => write(data, fetch.state.params),
  }
}
function useWait<D, P extends Any[]>(fetch: Fetch<D, P>, options: RequestOptions<D, P>): PluginReturn<D, P> {
  const { debounceWait, debounceLeading, debounceTrailing, debounceMaxWait, throttleWait, throttleLeading, throttleTrailing, ready } = options
  const cancel = useRef<() => void>(undefined)
  useEffect(() => {
    if (!debounceWait && !throttleWait) return
    const trailing = (debounceWait ? debounceTrailing : throttleTrailing) !== false
    const call = (run: () => void) => run()
    const wait = debounceWait ? debounce(call, debounceWait, { leading: debounceLeading, trailing, maxWait: debounceMaxWait }) : throttle(call, throttleWait!, { leading: throttleLeading !== false, trailing })
    let refuse: ((error: Error) => void) | undefined
    const drop = () => {
      refuse?.(new CancelledError())
      refuse = undefined
    }
    fetch.late = (params) => {
      if (debounceWait && fetch.options.ready === false) return fetch.start(...params)
      drop()
      return new Promise((done, failed) => {
        let ran = false
        refuse = failed
        wait(() => {
          ran = true
          refuse = undefined
          fetch.start(...params).then(done, failed)
        })
        if (!ran && !trailing) drop()
      })
    }
    cancel.current = () => {
      wait.cancel()
      drop()
    }
    return () => {
      cancel.current?.()
      cancel.current = fetch.late = undefined
    }
  }, [debounceWait, debounceLeading, debounceTrailing, debounceMaxWait, throttleWait, throttleLeading, throttleTrailing, fetch])
  useUpdateEffect(() => {
    if (ready === false && debounceWait) cancel.current?.()
  }, [ready])
  return { onCancel: () => cancel.current?.() }
}
function useTimes<D, P extends Any[]>(fetch: Fetch<D, P>, { loadingDelay, ready, pollingInterval, pollingWhenHidden = true, pollingErrorRetryCount = -1, retryCount, retryInterval }: RequestOptions<D, P>): PluginReturn<D, P> {
  const { current: at } = useRef<{ loading?: ReturnType<typeof setTimeout>; poll?: ReturnType<typeof setTimeout>; retry?: ReturnType<typeof setTimeout>; seen?: (() => void) | undefined; errors: number; tries: number; again: boolean }>({ errors: 0, tries: 0, again: false })
  const stopPolling = () => {
    clearTimeout(at.poll)
    at.seen?.()
  }
  useUpdateEffect(() => {
    if (!pollingInterval) stopPolling()
  }, [pollingInterval])
  return {
    onBefore() {
      stopPolling()
      clearTimeout(at.retry)
      if (!at.again) at.tries = 0
      at.again = false
      if (!loadingDelay) return
      clearTimeout(at.loading)
      if (ready !== false) at.loading = setTimeout(() => fetch.setState({ loading: true }), loadingDelay)
      return { loading: false }
    },
    onSuccess() {
      at.errors = at.tries = 0
    },
    onError() {
      at.errors++
      if (!retryCount) return
      at.tries++
      if (retryCount !== -1 && at.tries > retryCount) {
        at.tries = 0
        return
      }
      at.retry = setTimeout(
        () => {
          at.again = true
          fetch.refresh()
        },
        retryInterval ?? Math.min(1000 * 2 ** at.tries, 30000),
      )
    },
    onFinally() {
      clearTimeout(at.loading)
      if (!pollingInterval) return
      if (pollingErrorRetryCount !== -1 && at.errors > pollingErrorRetryCount) {
        at.errors = 0
        return
      }
      at.poll = setTimeout(() => {
        if (pollingWhenHidden || visible()) fetch.refresh()
        else
          at.seen = listen(window, 'visibilitychange', () => {
            if (visible()) fetch.refresh()
          })
      }, pollingInterval)
    },
    onCancel() {
      clearTimeout(at.loading)
      clearTimeout(at.retry)
      at.tries = 0
      stopPolling()
    },
  }
}
function useFocusRefresh<D, P extends Any[]>(fetch: Fetch<D, P>, { refreshOnWindowFocus, focusTimespan = 5000 }: RequestOptions<D, P>): PluginReturn<D, P> {
  useEffect(() => {
    if (!refreshOnWindowFocus) return
    let last = Number.NEGATIVE_INFINITY
    return listen(window, ['visibilitychange', 'focus'], () => {
      if (!visible() || !navigator.onLine || Date.now() - last < focusTimespan) return
      last = Date.now()
      fetch.refresh()
    })
  }, [refreshOnWindowFocus, focusTimespan, fetch])
  return {}
}
function useAutoRun<D, P extends Any[]>(fetch: Fetch<D, P>, { manual, ready = true, defaultParams = [] as unknown as P, refreshDeps = [], refreshDepsAction }: RequestOptions<D, P>): PluginReturn<D, P> {
  const ran = useRef(false)
  ran.current = false
  useUpdateEffect(() => {
    if (manual || !ready) return
    ran.current = true
    fetch.run(...defaultParams)
  }, [ready])
  useUpdateEffect(() => {
    if (ran.current || manual) return
    ran.current = true
    if (refreshDepsAction) refreshDepsAction()
    else fetch.refresh()
  }, [...refreshDeps])
  return {
    onBefore() {
      if (!ready) return { stopNow: true }
    },
  }
}
export interface RequestResult<TData, TParams extends Any[]> {
  loading: boolean
  data?: TData | undefined
  error?: Error | undefined
  params: TParams | []
  cancel: () => void
  refresh: () => void
  refreshAsync: () => Promise<TData>
  run: (...params: TParams) => void
  runAsync: (...params: TParams) => Promise<TData>
  mutate: (data?: TData | ((oldData?: TData) => TData | undefined)) => void
}
export function useRequest<TData, TParams extends Any[]>(service: Service<TData, TParams>, given: RequestOptions<TData, TParams> = {}, plugins: Plugin<TData, TParams>[] = []): RequestResult<TData, TParams> {
  const options = { manual: false, ready: true, ...given }
  const { manual, ready } = options
  const draw = useDraw()
  const fetch = useCreation(() => new Fetch<TData, TParams>(options, draw, Object.assign({}, ...plugins.map((plugin) => plugin.onInit?.(options)), { loading: !manual && ready })), [])
  fetch.options = options
  fetch.service = useLast(service).current
  fetch.parts = [...plugins.map((plugin) => plugin(fetch, options)), useWait(fetch, options), useTimes(fetch, options), useFocusRefresh(fetch, options), useAutoRun(fetch, options), useCache(fetch, options)]
  useEffect(() => {
    if (!manual && ready) fetch.run(...((fetch.state.params ?? options.defaultParams ?? []) as TParams))
    return () => fetch.cancel()
  }, [])
  const actions = useMemo(
    () => ({
      cancel: () => fetch.cancel(),
      refresh: () => fetch.refresh(),
      refreshAsync: () => fetch.refreshAsync(),
      run: (...params: TParams) => fetch.run(...params),
      runAsync: (...params: TParams) => fetch.runAsync(...params),
      mutate: (data?: Any) => fetch.mutate(data),
    }),
    [fetch],
  )
  const { loading, data, error, params = [] as [] } = fetch.state
  return { loading, data, error, params, ...actions }
}

export type PageData = { total: number; list: Any[] }
export type PageParams = [{ current: number; pageSize: number; [key: string]: Any }, ...Any[]]
export interface PaginationOptions<TData extends PageData, TParams extends PageParams> extends RequestOptions<TData, TParams> {
  defaultPageSize?: number
  defaultCurrent?: number
}
export interface PaginationResult<TData extends PageData, TParams extends PageParams> extends RequestResult<TData, TParams> {
  pagination: { current: number; pageSize: number; total: number; totalPage: number; onChange: (current: number, pageSize: number) => void; changeCurrent: (current: number) => void; changePageSize: (pageSize: number) => void }
}
export function usePagination<TData extends PageData, TParams extends PageParams>(service: Service<TData, TParams>, { defaultPageSize = 10, defaultCurrent = 1, ...options }: PaginationOptions<TData, TParams> = {}): PaginationResult<TData, TParams> {
  const result = useRequest(service, { defaultParams: [{ current: defaultCurrent, pageSize: defaultPageSize }] as unknown as TParams, refreshDepsAction: () => changeCurrent(1), ...options })
  const { current = 1, pageSize = defaultPageSize } = result.params[0] ?? {}
  const total = result.data?.total || 0
  const onChange = (page: number, size: number) => {
    const toSize = size <= 0 ? 1 : size
    const last = Math.max(1, Math.ceil(total / toSize))
    const [before = {}, ...others] = result.params as Any[]
    result.run(...([{ ...before, current: Math.min(Math.max(page, 1), last), pageSize: toSize }, ...others] as unknown as TParams))
  }
  const changeCurrent = (page: number) => onChange(page, pageSize)
  const actions = useCalls({ onChange, changeCurrent, changePageSize: (size: number) => onChange(current, size) })
  return { ...result, pagination: { current, pageSize, total, totalPage: Math.ceil(total / pageSize), ...actions } }
}

export type ScrollData = { list: Any[]; [key: string]: Any }
export interface InfiniteScrollOptions<TData extends ScrollData> {
  target?: BasicTarget<Element | Document>
  isNoMore?: (data?: TData) => boolean
  threshold?: number
  direction?: 'bottom' | 'top'
  manual?: boolean
  reloadDeps?: DependencyList
  onBefore?: () => void
  onSuccess?: (data: TData) => void
  onError?: (e: Error) => void
  onFinally?: (data?: TData, e?: Error) => void
}
export interface InfiniteScrollResult<TData extends ScrollData> {
  data: TData | undefined
  loading: boolean
  loadingMore: boolean
  error?: Error | undefined
  noMore: boolean
  loadMore: () => void
  loadMoreAsync: () => Promise<TData>
  reload: () => void
  reloadAsync: () => Promise<TData>
  cancel: () => void
  mutate: Dispatch<SetStateAction<TData | undefined>>
}
export function useInfiniteScroll<TData extends ScrollData>(service: (currentData?: TData) => Promise<TData>, options: InfiniteScrollOptions<TData> = {}): InfiniteScrollResult<TData> {
  const { target, isNoMore, threshold = 100, direction = 'bottom', reloadDeps = [], manual, onBefore, onSuccess, onError, onFinally } = options
  const [data, setData] = useState<TData>()
  const [loadingMore, setLoadingMore] = useState(false)
  const up = direction === 'top'
  const { current: at } = useRef<{ top?: number; bottom: number; look: boolean }>({ bottom: 0, look: false })
  const noMore = useMemo(() => Boolean(isNoMore?.(data)), [data])
  const box = () => {
    const element = elementOf(target)
    return element === document ? document.documentElement : (element as Element | null | undefined)
  }
  const { loading, error, run, runAsync, cancel } = useRequest<{ now: TData; before: TData | undefined }, [TData?]>(async (before) => ({ now: await service(before), before }), {
    manual,
    onBefore: () => onBefore?.(),
    onSuccess({ now, before }) {
      const old = before?.list ?? []
      const list = now.list ?? []
      setData({ ...now, list: up ? [...list, ...old] : [...old, ...list] })
      at.look = !up && list.length > 0
      // The items came above: what the person was reading stays in its place.
      if (up)
        setTimeout(() =>
          requestAnimationFrame(() => {
            const element = box()
            element?.scrollTo(0, element.scrollHeight - at.bottom)
          }),
        )
      onSuccess?.(now)
    },
    onError: (problem) => onError?.(problem),
    onFinally(_, result, problem) {
      setLoadingMore(false)
      onFinally?.(result?.now, problem)
    },
  })
  const ask = async (before?: TData) => (await runAsync(before)).now
  const loadMore = () => {
    if (noMore) return
    setLoadingMore(true)
    run(data)
  }
  const look = useCall(() => {
    const element = box()
    if (loading || loadingMore || !element) return
    const { scrollTop, scrollHeight, clientHeight } = element
    if (!up) {
      if (scrollHeight - scrollTop <= clientHeight + threshold) loadMore()
      return
    }
    if (at.top !== undefined && at.top > scrollTop && scrollTop <= threshold) loadMore()
    at.top = scrollTop
    at.bottom = scrollHeight - scrollTop
  })
  useUpdateEffect(() => {
    if (!at.look || loading || loadingMore) return
    at.look = false
    look()
  }, [data, loading, loadingMore])
  const resized = useCall(() => {
    if (data) look()
  })
  useTargetEffect(
    () => {
      const element = elementOf(target)
      if (!element) return
      const stops = [listen(element, 'scroll', look)]
      if (element === document) stops.push(listen(window, 'resize', resized))
      else {
        const size = () => `${(element as Element).clientWidth} ${(element as Element).clientHeight}`
        let last = size()
        const observer = new ResizeObserver(() => {
          if (size() === last) return
          last = size()
          resized()
        })
        observer.observe(element as Element)
        stops.push(() => observer.disconnect())
      }
      return () => {
        for (const stop of stops) stop()
      }
    },
    [],
    target,
  )
  useUpdateEffect(() => run(), [...reloadDeps])
  const actions = useCalls({
    loadMore,
    loadMoreAsync(): Promise<TData> {
      if (noMore) return Promise.reject()
      setLoadingMore(true)
      return ask(data)
    },
    reload() {
      setLoadingMore(false)
      run()
    },
    reloadAsync(): Promise<TData> {
      setLoadingMore(false)
      return ask()
    },
    cancel() {
      setLoadingMore(false)
      cancel()
    },
  })
  return { data, loading: !loadingMore && loading, error, loadingMore, noMore, mutate: setData, ...actions }
}
