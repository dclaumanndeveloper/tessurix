// The hooks of the @uidotdev/usehooks package.
import { type Dispatch, type MouseEvent as ReactMouseEvent, type RefCallback, type RefObject, type SetStateAction, type TouchEvent as ReactTouchEvent, useCallback, useEffect, useMemo, useReducer, useRef, useState, useSyncExternalStore } from 'react'
import { copyText, watchMedia } from '../../helpers.js'
import { type Any, areaOf, listen, placeOf, readConnection, shallow, useBeforePaint, useCall, useDraw, useLast, userEvents, watchIdle, watchNetwork, watchPlace } from './hook-parts.js'

export type BatteryManager = { supported: boolean; loading: boolean; level: number | null; charging: boolean | null; chargingTime: number | null; dischargingTime: number | null }
type Battery = EventTarget & { level: number; charging: boolean; chargingTime: number; dischargingTime: number }
export function useBattery(): BatteryManager {
  const [state, setState] = useState<BatteryManager>({ supported: true, loading: true, level: null, charging: null, chargingTime: null, dischargingTime: null })
  useEffect(() => {
    const { getBattery } = navigator as Navigator & { getBattery?: () => Promise<Battery> }
    let stop: (() => void) | undefined
    let active = true
    if (!getBattery) setState((now) => ({ ...now, supported: false, loading: false }))
    else
      getBattery.call(navigator).then((battery) => {
        if (!active) return
        const read = () => setState({ supported: true, loading: false, level: battery.level, charging: battery.charging, chargingTime: battery.chargingTime, dischargingTime: battery.dischargingTime })
        read()
        stop = listen(battery, ['levelchange', 'chargingchange', 'chargingtimechange', 'dischargingtimechange'], read)
      })
    return () => {
      active = false
      stop?.()
    }
  }, [])
  return state
}

export function useClickAway<T extends Element>(cb: (e: Event) => void): RefObject<T | null> {
  const ref = useRef<T>(null)
  const run = useCall(cb)
  useEffect(
    () =>
      listen(document, ['mousedown', 'touchstart'], (event: Event) => {
        if (ref.current && !ref.current.contains(event.target as Node)) run(event)
      }),
    [run],
  )
  return ref
}

export function useCopyToClipboard(): [string | null, (value: string) => Promise<void>] {
  const [state, setState] = useState<string | null>(null)
  const copy = useCallback(async (value: string) => {
    await copyText(value)
    setState(value)
  }, [])
  return [state, copy]
}

export function useCounter(startingValue = 0, { min, max }: { min?: number; max?: number } = {}): [number, { increment: () => void; decrement: () => void; set: (nextCount: number) => void; reset: () => void }] {
  if (min !== undefined && startingValue < min) throw new Error(`Your starting value of ${startingValue} is less than your min of ${min}.`)
  if (max !== undefined && startingValue > max) throw new Error(`Your starting value of ${startingValue} is greater than your max of ${max}.`)
  const [count, setCount] = useState(startingValue)
  const move = useCallback((next: (count: number) => number) => setCount((now) => (next(now) > (max ?? Number.POSITIVE_INFINITY) || next(now) < (min ?? Number.NEGATIVE_INFINITY) ? now : next(now))), [min, max])
  const actions = useMemo(() => ({ increment: () => move((now) => now + 1), decrement: () => move((now) => now - 1), set: (next: number) => move(() => next) }), [move])
  const reset = useCallback(() => setCount(startingValue), [startingValue])
  return [count, { ...actions, reset }]
}

export function useDebounce<T>(value: T, delay: number): T {
  const [late, setLate] = useState(value)
  useEffect(() => {
    const timer = setTimeout(() => setLate(() => value), delay)
    return () => clearTimeout(timer)
  }, [value, delay])
  return late
}
export function useDefault<T>(initialValue: T, defaultValue: T): [T, Dispatch<SetStateAction<T>>] {
  const [state, setState] = useState(initialValue)
  return [state ?? defaultValue, setState]
}
export function useDocumentTitle(title: string): void {
  useEffect(() => {
    document.title = title
  }, [title])
}
export function useFavicon(url: string): void {
  useEffect(() => {
    let link = document.querySelector<HTMLLinkElement>('link[rel~="icon"]')
    if (!link) {
      link = Object.assign(document.createElement('link'), { type: 'image/x-icon', rel: 'icon' })
      document.head.append(link)
    }
    link.href = url
  }, [url])
}

export type GeolocationState = { loading: boolean; accuracy: number | null; altitude: number | null; altitudeAccuracy: number | null; heading: number | null; latitude: number | null; longitude: number | null; speed: number | null; timestamp: number | null; error: GeolocationPositionError | null }
export function useGeolocation(options: PositionOptions = {}): GeolocationState {
  const [state, setState] = useState<GeolocationState>({ loading: true, accuracy: null, altitude: null, altitudeAccuracy: null, heading: null, latitude: null, longitude: null, speed: null, timestamp: null, error: null })
  const first = useRef(options)
  useEffect(
    () =>
      watchPlace(
        first.current,
        (place) => setState({ loading: false, error: null, ...placeOf(place) }),
        (error) => setState((now) => ({ ...now, loading: false, error })),
      ),
    [],
  )
  return state
}

export type HistoryState<T> = { state: T; set: (newPresent: T) => void; undo: () => void; redo: () => void; clear: () => void; canUndo: boolean; canRedo: boolean }
type Step<T> = { to: 'undo' | 'redo' | 'clear' } | { to: 'set'; value: T }
interface Times<T> {
  past: T[]
  present: T
  future: T[]
}
export function useHistoryState<T>(initialPresent: T = {} as T): HistoryState<T> {
  const first = useRef(initialPresent)
  const [{ past, present, future }, go] = useReducer(
    (now: Times<T>, step: Step<T>): Times<T> => {
      const { past, present, future } = now
      if (step.to === 'clear') return { past: [], present: first.current, future: [] }
      if (step.to === 'set') return step.value === present ? now : { past: [...past, present], present: step.value, future: [] }
      if (step.to === 'undo') return past.length ? { past: past.slice(0, -1), present: past[past.length - 1] as T, future: [present, ...future] } : now
      return future.length ? { past: [...past, present], present: future[0] as T, future: future.slice(1) } : now
    },
    { past: [], present: initialPresent, future: [] },
  )
  const actions = useMemo(() => ({ set: (value: T) => go({ to: 'set', value }), undo: () => go({ to: 'undo' }), redo: () => go({ to: 'redo' }), clear: () => go({ to: 'clear' }) }), [])
  return { state: present, ...actions, canUndo: past.length > 0, canRedo: future.length > 0 }
}

/** A ref that begins with the element, and ends when it leaves. */
function useNode<T extends Element>(begin: (node: T) => () => void, needs: unknown[] = []): RefCallback<T> {
  const stop = useRef<() => void>(undefined)
  return useCallback((node: T | null) => {
    stop.current?.()
    stop.current = node?.nodeType === 1 ? begin(node) : undefined
  }, needs)
}
export function useHover<T extends Element>(): [RefCallback<T>, boolean] {
  const [over, setOver] = useState(false)
  return [useNode<T>((node) => listen(node, ['mouseenter', 'mouseleave'], ({ type }: Event) => setOver(type === 'mouseenter'))), over]
}
export function useIdle(ms = 60_000): boolean {
  const [idle, setIdle] = useState(false)
  useEffect(() => watchIdle(ms, userEvents, 500, setIdle), [ms])
  return idle
}
export function useIntersectionObserver<T extends Element>({ threshold = 1, root = null, rootMargin = '0px' }: IntersectionObserverInit = {}): [RefCallback<T>, IntersectionObserverEntry | null] {
  const [entry, setEntry] = useState<IntersectionObserverEntry | null>(null)
  const ref = useNode<T>(
    (node) => {
      const observer = new IntersectionObserver(([first]) => first && setEntry(first), { threshold, root, rootMargin })
      observer.observe(node)
      return () => observer.disconnect()
    },
    [threshold, root, rootMargin],
  )
  return [ref, entry]
}
/** False in the server and in the first drawing. */
export function useIsClient(): boolean {
  const [ready, setReady] = useState(false)
  useEffect(() => setReady(true), [])
  return ready
}
export function useIsFirstRender(): boolean {
  const first = useRef(true)
  const now = first.current
  first.current = false
  return now
}

export type CustomList<T> = { set: (l: T[]) => void; push: (element: T) => void; removeAt: (index: number) => void; insertAt: (index: number, element: T) => void; updateAt: (index: number, element: T) => void; clear: () => void }
export function useList<T>(defaultList: T[] = []): [T[], CustomList<T>] {
  const [list, setList] = useState(defaultList)
  const actions = useMemo<CustomList<T>>(
    () => ({
      set: setList,
      push: (element) => setList((now) => [...now, element]),
      removeAt: (index) => setList((now) => [...now.slice(0, index), ...now.slice(index + 1)]),
      insertAt: (index, element) => setList((now) => [...now.slice(0, index), element, ...now.slice(index)]),
      updateAt: (index, element) => setList((now) => now.map((one, i) => (i === index ? element : one))),
      clear: () => setList([]),
    }),
    [],
  )
  return [list, actions]
}

const onStorage = (tell: () => void) => listen(window, 'storage', tell)
function useStorage<T>(area: 'local' | 'session', key: string, initialValue?: T): [T, Dispatch<SetStateAction<T>>] {
  // The server has no storage: the first value, and then the one of the browser.
  const text = useSyncExternalStore(
    onStorage,
    () => areaOf(area)?.getItem(key) ?? null,
    () => null,
  )
  const write = useCallback(
    (value: unknown) => {
      const next = value == null ? null : JSON.stringify(value)
      if (next === null) areaOf(area)?.removeItem(key)
      else areaOf(area)?.setItem(key, next)
      window.dispatchEvent(new StorageEvent('storage', { key, newValue: next }))
    },
    [area, key],
  )
  const set = useCallback(
    (value: SetStateAction<T>) => {
      try {
        write(typeof value === 'function' ? (value as (now: T) => T)(JSON.parse(text as string)) : value)
      } catch (error) {
        console.warn(error)
      }
    },
    [write, text],
  )
  useEffect(() => {
    if (areaOf(area) && areaOf(area)?.getItem(key) === null && initialValue !== undefined) write(initialValue)
  }, [area, key, initialValue, write])
  const value = useMemo(() => (text ? (JSON.parse(text) as T) : undefined), [text])
  return [text ? (value as T) : (initialValue as T), set]
}
export const useLocalStorage = <T>(key: string, initialValue?: T): [T, Dispatch<SetStateAction<T>>] => useStorage('local', key, initialValue)
export const useSessionStorage = <T>(key: string, initialValue?: T): [T, Dispatch<SetStateAction<T>>] => useStorage('session', key, initialValue)

export function useLockBodyScroll(): void {
  useBeforePaint(() => {
    const { style } = document.body
    const before = style.overflow
    style.overflow = 'hidden'
    return () => {
      style.overflow = before
    }
  }, [])
}

export type LongPressOptions = { threshold?: number; onStart?: (e: Event) => void; onFinish?: (e: Event) => void; onCancel?: (e: Event) => void }
export type LongPressFns = { onMouseDown: (e: ReactMouseEvent) => void; onMouseUp: (e: ReactMouseEvent) => void; onMouseLeave: (e: ReactMouseEvent) => void; onTouchStart: (e: ReactTouchEvent) => void; onTouchEnd: (e: ReactTouchEvent) => void }
export function useLongPress(callback: (e: Event) => void, { threshold = 400, onStart, onFinish, onCancel }: LongPressOptions = {}): LongPressFns {
  const state = useRef<{ now: 'no' | 'pressed' | 'long'; timer?: ReturnType<typeof setTimeout> }>({ now: 'no' })
  return useMemo(() => {
    if (typeof callback !== 'function') return {} as LongPressFns
    const start = (event: Any) => {
      onStart?.(event)
      clearTimeout(state.current.timer)
      state.current = {
        now: 'pressed',
        timer: setTimeout(() => {
          callback(event)
          state.current.now = 'long'
        }, threshold),
      }
    }
    const end = (event: Any) => {
      if (state.current.now === 'long') onFinish?.(event)
      if (state.current.now === 'pressed') onCancel?.(event)
      clearTimeout(state.current.timer)
      state.current = { now: 'no' }
    }
    return { onMouseDown: start, onMouseUp: end, onMouseLeave: end, onTouchStart: start, onTouchEnd: end }
  }, [callback, threshold, onCancel, onFinish, onStart])
}

/** A Map or a Set that draws again when it changes. */
function useAlive<T extends object>(make: () => T, names: string[]): T {
  const draw = useDraw()
  const [value] = useState(() => {
    const own = make() as Any
    for (const name of names)
      own[name] = (...args: Any[]) => {
        const result = Object.getPrototypeOf(own)[name].apply(own, args)
        draw()
        return result
      }
    return own as T
  })
  return value
}
export const useMap = <T>(initialState?: T): Map<T, Any> => useAlive(() => new Map(initialState as Any), ['set', 'clear', 'delete'])
export const useSet = <T>(values?: T[]): Set<T> => useAlive(() => new Set(values), ['add', 'clear', 'delete'])

export function useMeasure<T extends Element>(): [RefCallback<T>, { width: number | null; height: number | null }] {
  const [size, setSize] = useState<{ width: number | null; height: number | null }>({ width: null, height: null })
  const ref = useNode<T>((node) => {
    const observer = new ResizeObserver(([entry]) => {
      const box = entry?.borderBoxSize?.[0]
      if (box) setSize({ width: box.inlineSize, height: box.blockSize })
    })
    observer.observe(node)
    return () => observer.disconnect()
  })
  return [ref, size]
}
export const useMediaQuery = (query: string): boolean =>
  useSyncExternalStore(
    useCallback((tell: () => void) => watchMedia(query, tell), [query]),
    () => window.matchMedia(query).matches,
    () => false,
  )

export type MousePosition = { x: number; y: number; elementX: number; elementY: number; elementPositionX: number; elementPositionY: number }
export function useMouse<T extends Element>(): [MousePosition, RefObject<T | null>] {
  const [state, setState] = useState<MousePosition>({ x: 0, y: 0, elementX: 0, elementY: 0, elementPositionX: 0, elementPositionY: 0 })
  const ref = useRef<T>(null)
  useBeforePaint(
    () =>
      listen(document, 'mousemove', ({ pageX: x, pageY: y }: MouseEvent) => {
        const box = ref.current?.getBoundingClientRect()
        const left = box && box.left + scrollX
        const top = box && box.top + scrollY
        setState((now) => ({ ...now, x, y, ...(left !== undefined && top !== undefined && { elementX: x - left, elementY: y - top, elementPositionX: left, elementPositionY: top }) }))
      }),
    [],
  )
  return [state, ref]
}

export type NetworkState = { online: boolean; downlink?: number | null | undefined; downlinkMax?: number | null | undefined; effectiveType?: string | null | undefined; rtt?: number | null | undefined; saveData?: boolean | null | undefined; type?: string | null | undefined }
const online: NetworkState = { online: true }
export function useNetworkState(): NetworkState {
  const last = useRef(online)
  return useSyncExternalStore(
    watchNetwork,
    () => {
      const next = { online: navigator.onLine, ...readConnection() }
      if (!shallow(last.current, next)) last.current = next
      return last.current
    },
    () => online,
  )
}

const isPlain = (value: unknown): value is object => Object.prototype.toString.call(value) === '[object Object]'
export function useObjectState<T>(initialValue: T): [T, (arg: Partial<T> | ((state: T) => Partial<T>)) => void] {
  const [state, setState] = useState(initialValue)
  const set = useCallback((arg: Partial<T> | ((state: T) => Partial<T>)) => {
    setState((now) => {
      const next = typeof arg === 'function' ? arg(now) : arg
      return isPlain(next) ? { ...now, ...next } : now
    })
  }, [])
  return [state, set]
}
export function useOrientation(): { angle: number; type: string } {
  const [state, setState] = useState({ angle: 0, type: 'landscape-primary' })
  useBeforePaint(() => {
    const own = window.screen?.orientation
    const read = () => setState(own ? { angle: own.angle, type: own.type } : { angle: (window as Any).orientation, type: 'UNKNOWN' })
    read()
    return own ? listen(own, 'change', read) : listen(window, 'orientationchange', read)
  }, [])
  return state
}
export const usePreferredLanguage = (): string =>
  useSyncExternalStore(
    (tell) => listen(window, 'languagechange', tell),
    () => navigator.language,
    () => '',
  )
export function usePrevious<T>(newValue: T): T | null {
  const [{ now, before }, set] = useState<{ now: T; before: T | null }>({ now: newValue, before: null })
  if (Object.is(newValue, now)) return before
  set({ now: newValue, before: now })
  return now
}

export type CustomQueue<T> = { add: (element: T) => void; remove: () => T | undefined; clear: () => void; first: T | undefined; last: T | undefined; size: number; queue: T[] }
export function useQueue<T>(initialValue: T[] = []): CustomQueue<T> {
  const [queue, setQueue] = useState(initialValue)
  const last = useLast(queue)
  const actions = useMemo(() => {
    const set = (next: T[]) => {
      last.current = next
      setQueue(next)
    }
    return {
      add: (element: T) => set([...last.current, element]),
      remove: () => {
        const [first, ...others] = last.current
        set(others)
        return first
      },
      clear: () => set([]),
    }
  }, [last])
  return { ...actions, first: queue[0], last: queue[queue.length - 1], size: queue.length, queue }
}
export function useRenderCount(): number {
  const count = useRef(0)
  count.current++
  return count.current
}
export type RenderInfo = { name: string; renders: number; sinceLastRender: number; timestamp: number }
export function useRenderInfo(name = 'Unknown'): RenderInfo | undefined {
  const renders = useRenderCount()
  const last = useRef<number>(undefined)
  const timestamp = Date.now()
  useEffect(() => {
    last.current = Date.now()
  })
  if (process.env.NODE_ENV === 'production') return undefined
  const info = { name, renders, sinceLastRender: last.current ? timestamp - last.current : 0, timestamp }
  console.log(info)
  return info
}

type Status = 'unknown' | 'loading' | 'ready' | 'error'
export function useScript(src: string, options: { removeOnUnmount?: boolean } = {}): Status {
  const [status, setStatus] = useState<Status>('loading')
  const { removeOnUnmount: remove } = useRef(options).current
  useEffect(() => {
    const found = document.querySelector<HTMLScriptElement>(`script[src="${src}"]`)
    const known = found?.getAttribute('data-status') as Status | null | undefined
    if (found && known !== 'loading') {
      setStatus(known ?? 'unknown')
      return
    }
    const script = found ?? Object.assign(document.createElement('script'), { src, async: true })
    const set = (next: Status) => {
      script.setAttribute('data-status', next)
      setStatus(next)
    }
    const stop = listen(script, ['load', 'error'], ({ type }: Event) => set(type === 'load' ? 'ready' : 'error'))
    if (!found) {
      set('loading')
      document.body.append(script)
    }
    return () => {
      if (remove) script.remove()
      // Another one may still wait for it.
      if (remove || found) stop()
    }
  }, [src, remove])
  return status
}

export function useThrottle<T>(value: T, interval = 500): T {
  const [state, setState] = useState(value)
  const last = useRef(0)
  useEffect(() => {
    const now = Date.now()
    const set = () => {
      last.current = now
      setState(() => value)
    }
    if (last.current && now >= last.current + interval) {
      set()
      return
    }
    const timer = setTimeout(set, interval)
    return () => clearTimeout(timer)
  }, [value, interval])
  return state
}
export function useToggle(initialValue?: boolean): [boolean, (newValue?: unknown) => void] {
  const [on, setOn] = useState(Boolean(initialValue))
  return [on, useCallback((value?: unknown) => setOn((now) => (typeof value === 'boolean' ? value : !now)), [])]
}
export const useVisibilityChange = (): boolean =>
  useSyncExternalStore(
    (tell) => listen(document, 'visibilitychange', tell),
    () => document.visibilityState === 'visible',
    () => true,
  )
export function useWindowScroll(): [{ x: number | null; y: number | null }, (...args: Any[]) => void] {
  const [state, setState] = useState<{ x: number | null; y: number | null }>({ x: null, y: null })
  const go = useCallback((...args: Any[]) => {
    if (typeof args[0] !== 'object' && !(typeof args[0] === 'number' && typeof args[1] === 'number')) throw new Error('Invalid arguments passed to scrollTo. See here for more info. https://developer.mozilla.org/en-US/docs/Web/API/Window/scrollTo')
    ;(window.scrollTo as (...args: Any[]) => void)(...args)
  }, [])
  useBeforePaint(() => {
    const read = () => setState({ x: scrollX, y: scrollY })
    read()
    return listen(window, 'scroll', read)
  }, [])
  return [state, go]
}
export function useWindowSize(): { width: number | null; height: number | null } {
  const [size, setSize] = useState<{ width: number | null; height: number | null }>({ width: null, height: null })
  useBeforePaint(() => {
    const read = () => setSize({ width: innerWidth, height: innerHeight })
    read()
    return listen(window, 'resize', read)
  }, [])
  return size
}
