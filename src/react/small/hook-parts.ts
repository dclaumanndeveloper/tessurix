// What the hooks of usehooks, react-use and ahooks have in common.
import { type Dispatch, type RefObject, type SetStateAction, useCallback, useEffect, useLayoutEffect, useReducer, useRef, useState, useSyncExternalStore } from 'react'

// biome-ignore lint/suspicious/noExplicitAny: the functions of the page may take anything.
export type Any = any
export const inBrowser: boolean = typeof document !== 'undefined'
export const useBeforePaint: typeof useLayoutEffect = inBrowser ? useLayoutEffect : useEffect
/** Listens to one or more events, and gives the function that stops. */
export function listen(target: EventTarget | null | undefined, names: string | readonly string[], run: (event: Any) => void, options?: AddEventListenerOptions | boolean): () => void {
  const all = [names].flat()
  for (const name of all) target?.addEventListener(name, run, options)
  return () => {
    for (const name of all) target?.removeEventListener(name, run, options)
  }
}
const never = () => () => {}
/** While React takes the HTML of the server, the value has to be the one of the server. Right after, and in what only the browser draws, it is the real one. */
export const useAfterServer = <T>(value: T, server: () => T): T =>
  useSyncExternalStore(
    never,
    () => true,
    () => false,
  )
    ? value
    : server()
/** The value of the last drawing, for what runs later. */
export function useLast<T>(value: T): RefObject<T> {
  const last = useRef(value)
  last.current = value
  return last
}
/** The same function always, that runs the one of the last drawing. */
export function useCall<A extends Any[], R>(run: (...args: A) => R): (...args: A) => R {
  const last = useLast(run)
  return useCallback((...args: A) => last.current(...args), [last])
}
/** Only the methods of the first drawing: each one runs the code of the last. */
export function useCalls<T extends Record<string, (...args: Any[]) => Any>>(methods: T): T {
  const last = useLast(methods)
  const fixed = useRef<T>(undefined)
  fixed.current ??= Object.fromEntries(Object.keys(methods).map((name) => [name, (...args: Any[]) => last.current[name]?.(...args)])) as T
  return fixed.current
}
export const useDraw = (): (() => void) => useReducer((count: number) => count + 1, 0)[1]
/** Changes at most once at each frame. */
export function useFrameState<S>(first: S | (() => S)): [S, Dispatch<SetStateAction<S>>] {
  const [state, setState] = useState(first)
  const frame = useRef(0)
  const set = useCallback((value: SetStateAction<S>) => {
    cancelAnimationFrame(frame.current)
    frame.current = requestAnimationFrame(() => setState(value))
  }, [])
  useEffect(() => () => cancelAnimationFrame(frame.current), [])
  return [state, set]
}
export const sameList = (a: readonly unknown[], b: readonly unknown[]): boolean => a.length === b.length && a.every((value, i) => Object.is(value, b[i]))
export function shallow(a: Any, b: Any): boolean {
  if (Object.is(a, b)) return true
  if (!a || !b || typeof a !== 'object' || typeof b !== 'object') return false
  const names = Object.keys(a)
  return names.length === Object.keys(b).length && names.every((name) => Object.hasOwn(b, name) && Object.is(a[name], b[name]))
}
export interface Connection extends EventTarget {
  downlink?: number
  downlinkMax?: number
  effectiveType?: string
  rtt?: number
  saveData?: boolean
  type?: string
}
export const connection = (): Connection | undefined => (inBrowser ? (navigator as Navigator & { connection?: Connection }).connection : undefined)
export function readConnection(): { downlink: number | undefined; downlinkMax: number | undefined; effectiveType: string | undefined; rtt: number | undefined; saveData: boolean | undefined; type: string | undefined } {
  const { downlink, downlinkMax, effectiveType, rtt, saveData, type } = connection() ?? ({} as Connection)
  return { downlink, downlinkMax, effectiveType, rtt, saveData, type }
}
/** Tells when the network changes. */
export function watchNetwork(tell: (event: Event) => void): () => void {
  const stops = [listen(window, ['online', 'offline'], tell, { passive: true }), listen(connection(), 'change', tell, { passive: true })]
  return () => {
    for (const stop of stops) stop()
  }
}
export function watchPlace(options: PositionOptions | undefined, done: PositionCallback, failed: PositionErrorCallback): () => void {
  let active = true
  const guard = <T>(run: (value: T) => void) => (value: T) => {
    if (active) run(value)
  }
  const { geolocation } = navigator
  geolocation.getCurrentPosition(guard(done), guard(failed), options)
  const id = geolocation.watchPosition(guard(done), guard(failed), options)
  return () => {
    active = false
    geolocation.clearWatch(id)
  }
}
export function placeOf({ coords, timestamp }: GeolocationPosition): { accuracy: number; altitude: number | null; altitudeAccuracy: number | null; heading: number | null; latitude: number; longitude: number; speed: number | null; timestamp: number } {
  const { accuracy, altitude, altitudeAccuracy, heading, latitude, longitude, speed } = coords
  return { accuracy, altitude, altitudeAccuracy, heading, latitude, longitude, speed, timestamp }
}
/** Nobody touches the page for some time. */
export function watchIdle(ms: number, names: readonly string[], gap: number, tell: (idle: boolean) => void): () => void {
  let last = 0
  let idle = false
  const set = (value: boolean) => {
    if (idle !== value) tell(value)
    idle = value
  }
  let timer = setTimeout(set, ms, true)
  const seen = () => {
    const now = Date.now()
    if (now - last < gap) return
    last = now
    set(false)
    clearTimeout(timer)
    timer = setTimeout(set, ms, true)
  }
  const stops = [listen(window, names, seen), listen(document, 'visibilitychange', () => !document.hidden && seen())]
  return () => {
    clearTimeout(timer)
    for (const stop of stops) stop()
  }
}
export const userEvents = ['mousemove', 'mousedown', 'resize', 'keydown', 'touchstart', 'wheel'] as const
/** The storage of the browser; none in the server, or when the browser forbids it. */
export function areaOf(area: 'local' | 'session'): Storage | undefined {
  try {
    return inBrowser ? (area === 'local' ? localStorage : sessionStorage) : undefined
  } catch {
    return undefined
  }
}
