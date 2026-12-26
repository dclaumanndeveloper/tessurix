// Data of an address, kept in the page and refreshed when the visitor comes back.
import { createContext, createElement, type ReactNode, startTransition, use, useCallback, useContext, useDebugValue, useEffect, useLayoutEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react'

// biome-ignore lint/suspicious/noExplicitAny: a cache has values of many types
type Any = any
type ArgumentsTuple = readonly [Any, ...unknown[]]
export type Arguments = string | ArgumentsTuple | Record<Any, Any> | null | undefined | false
/** The address, or a list. Without a key (null, or a function that throws), nothing is asked for. */
export type Key = Arguments | (() => Arguments)
export type StrictTupleKey = ArgumentsTuple | null | undefined | false
type StrictKey = StrictTupleKey | (() => StrictTupleKey)
type Response<D> = D | Promise<D>
export type BareFetcher<D = unknown> = (...values: Any[]) => Response<D>
export type Fetcher<D = unknown, K extends Key = Key> = K extends () => (infer A) | null | undefined | false ? (value: A) => Response<D> : K extends null | undefined | false ? never : K extends infer A ? (value: A) => Response<D> : never
export type MutatorCallback<D = Any> = (now?: D) => Promise<undefined | D> | undefined | D
export interface MutatorOptions<D = Any, M = D> {
  /** Asks for the data again after the change. Default: true. */
  revalidate?: boolean | ((data: D, key: Arguments) => boolean)
  /** Puts what the change returned in the cache. Default: true. */
  populateCache?: boolean | ((result: M, now: D | undefined) => D)
  /** What the page shows while the change is on its way. */
  optimisticData?: D | ((now: D | undefined, shown: D | undefined) => D)
  rollbackOnError?: boolean | ((error: unknown) => boolean)
  throwOnError?: boolean
}
export interface ScopedMutator {
  <D = Any, M = D>(matcher: (key?: Arguments) => boolean, data?: M | Promise<M> | MutatorCallback<M>, options?: boolean | MutatorOptions<D, M>): Promise<(M | undefined)[]>
  <D = Any, T = D>(key: Arguments, data?: T | Promise<T> | MutatorCallback<T>, options?: boolean | MutatorOptions<D, T>): Promise<T | undefined>
}
export type KeyedMutator<D> = <M = D>(data?: D | Promise<D | undefined> | MutatorCallback<D>, options?: boolean | MutatorOptions<D, M>) => Promise<D | M | undefined>
export interface State<D = Any, E = Any> {
  data?: D
  error?: E
  isValidating?: boolean
  isLoading?: boolean
}
export interface Cache<D = Any> {
  keys(): IterableIterator<string>
  get(key: string): State<D> | undefined
  set(key: string, value: State<D>): void
  delete(key: string): void
}
export interface RevalidatorOptions {
  retryCount?: number
  dedupe?: boolean
}
export type Revalidator = (options?: RevalidatorOptions) => Promise<boolean> | void
export interface PublicConfiguration<D = Any, E = Any, F extends Fetcher = BareFetcher> {
  errorRetryInterval: number
  errorRetryCount?: number
  loadingTimeout: number
  focusThrottleInterval: number
  /** Milliseconds in which the same key is one request. Default: 2000. */
  dedupingInterval: number
  refreshInterval?: number | ((data: D | undefined) => number)
  refreshWhenHidden?: boolean
  refreshWhenOffline?: boolean
  revalidateOnFocus: boolean
  revalidateOnReconnect: boolean
  revalidateOnMount?: boolean
  revalidateIfStale: boolean
  shouldRetryOnError: boolean | ((error: E) => boolean)
  keepPreviousData?: boolean
  suspense?: boolean
  fallbackData?: D | Promise<D>
  strictServerPrefetchWarning?: boolean
  fetcher?: F
  use?: Middleware[]
  /** Data of the server for each key. */
  fallback: { [key: string]: Any }
  isPaused: () => boolean
  onLoadingSlow: (key: string, config: Readonly<PublicConfiguration<D, E, F>>) => void
  onSuccess: (data: D, key: string, config: Readonly<PublicConfiguration<D, E, F>>) => void
  onError: (error: E, key: string, config: Readonly<PublicConfiguration<D, E, F>>) => void
  onErrorRetry: (error: E, key: string, config: Readonly<PublicConfiguration<D, E, F>>, revalidate: Revalidator, options: Required<RevalidatorOptions>) => void
  onDiscarded: (key: string) => void
  compare: (a: D | undefined, b: D | undefined) => boolean
  isOnline: () => boolean
  isVisible: () => boolean
}
export interface UnloadOptions {
  revalidate?: boolean
}
export type Unloader = (options?: UnloadOptions) => void
export type FullConfiguration<D = Any, E = Any, F extends Fetcher = BareFetcher> = PublicConfiguration<D, E, F> & { cache: Cache; mutate: ScopedMutator; unload: Unloader; cacheData?: CacheData<D> }
type Follow = (tell: () => void) => (() => void) | void
interface ProviderConfiguration {
  initFocus: Follow
  initReconnect: Follow
}
export type SWRConfiguration<D = Any, E = Any, F extends BareFetcher<Any> = BareFetcher<Any>> = Partial<PublicConfiguration<D, E, F>> & Partial<ProviderConfiguration> & { provider?: (cache: Readonly<Cache>) => Cache }
export interface CacheData<D = Any> {
  [key: string]: Response<D>
}
export type SWRConfigValue<D = Any, E = Any, F extends BareFetcher<Any> = BareFetcher<Any>> = SWRConfiguration<D, E, F> & {
  /** Requests that the server already made, from preloadOnServer(). They are used once, and then the browser asks again. */
  cacheData?: CacheData<D>
}
// biome-ignore lint/suspicious/noEmptyInterface: the project fills it
export interface SWRGlobalConfig {}
type Defaults<D> = SWRConfiguration<D, Any, Fetcher<D, Key>>
type Blocks<D, O> = SWRGlobalConfig extends { suspense: true } ? true : O extends undefined ? false : O extends { suspense: true } ? true : O extends { fallbackData: D | Promise<D> } ? true : false
export interface SWRResponse<D = Any, E = Any, O = Any> {
  data: Blocks<D, O> extends true ? D : D | undefined
  error: E | undefined
  mutate: KeyedMutator<D>
  isValidating: boolean
  isLoading: boolean
}
type Loose<O> = O extends SWRConfiguration & Required<Pick<SWRConfiguration, 'fallbackData'>> ? Omit<O, 'fallbackData'> & Pick<Partial<O>, 'fallbackData'> : O
type Options<D, E, K extends Key> = SWRConfiguration<D, E, Fetcher<D, K>> | undefined
type BareOptions<D, E> = SWRConfiguration<D, E, BareFetcher<D>> | undefined
export interface SWRHook {
  <D = Any, E = Any, K extends Key = StrictKey>(key: K): SWRResponse<D, E, Defaults<D>>
  <D = Any, E = Any, K extends Key = StrictKey>(key: K, fetcher: Fetcher<D, K> | null): SWRResponse<D, E, Defaults<D>>
  <D = Any, E = Any, K extends Key = Key>(key: K, fetcher: Fetcher<D, K> | null): SWRResponse<D, E, Defaults<D>>
  <D = Any, E = Any, K extends Key = StrictKey, O extends Options<D, E, K> = Options<D, E, K>>(key: K, config: Loose<O>): SWRResponse<D, E, O>
  <D = Any, E = Any, K extends Key = StrictKey, O extends Options<D, E, K> = Options<D, E, K>>(key: K, fetcher: Fetcher<D, K> | null, config: Loose<O>): SWRResponse<D, E, O>
  <D = Any, E = Any>(key: Key): SWRResponse<D, E, Defaults<D>>
  <D = Any, E = Any, O extends BareOptions<D, E> = BareOptions<D, E>>(key: Key, fetcher: BareFetcher<D> | null): SWRResponse<D, E, O>
  <D = Any, E = Any, O extends BareOptions<D, E> = BareOptions<D, E>>(key: Key, config: Loose<O>): SWRResponse<D, E, O>
  <D = Any, E = Any, O extends BareOptions<D, E> = BareOptions<D, E>>(key: Key, fetcher: BareFetcher<D> | null, config: Loose<O>): SWRResponse<D, E, O>
}
export type Middleware = (next: SWRHook) => <D = Any, E = Any>(key: Key, fetcher: BareFetcher<D> | null, config: SWRConfiguration<D, E, BareFetcher<D>>) => SWRResponse<D, E>

// ---- small tools
const onServer = typeof document === 'undefined'
const noop = () => {}
const thenable = (value: unknown): value is Promise<unknown> => typeof (value as Promise<unknown> | undefined)?.then === 'function'
const plain = (value: object) => Object.prototype.toString.call(value) === '[object Object]'
/** Equal by value: the lists, objects, dates and so on that a server sends. */
export function same(a: Any, b: Any): boolean {
  if (Object.is(a, b)) return true
  if (typeof a !== 'object' || typeof b !== 'object' || !a || !b || a.constructor !== b.constructor) return false
  if (a instanceof Date) return a.getTime() === b.getTime()
  if (a instanceof RegExp) return String(a) === String(b)
  if (Array.isArray(a)) return a.length === b.length && a.every((value, i) => same(value, b[i]))
  const names = Object.keys(a)
  return names.length === Object.keys(b).length && names.every((name) => Object.hasOwn(b, name) && same(a[name], b[name]))
}
const names = new WeakMap<object, string>()
let count = 0
function textOf(value: Any): string {
  if (Object(value) !== value || value instanceof Date || value instanceof RegExp) return value instanceof Date ? value.toJSON() : typeof value === 'string' ? JSON.stringify(value) : String(value)
  const known = names.get(value)
  if (known) return known
  // The number comes first: an object may have itself inside.
  names.set(value, ++count + '~')
  if (Array.isArray(value)) names.set(value, '@' + value.map((one) => textOf(one) + ',').join(''))
  else if (plain(value))
    names.set(
      value,
      '#' +
        Object.keys(value)
          .sort()
          .reverse()
          .filter((name) => value[name] !== undefined)
          .map((name) => name + ':' + textOf(value[name]) + ',')
          .join(''),
    )
  return names.get(value) as string
}
/** The text of a key, and the value that the fetcher gets. */
function read(given: Any): [string, Any] {
  let key = given
  if (typeof key === 'function')
    try {
      key = key()
    } catch {
      // A key that needs data of another one waits for it.
      key = ''
    }
  return [typeof key === 'string' ? key : (Array.isArray(key) ? key.length : key) ? textOf(key) : '', key]
}
/** The name of a key in `fallback`. */
export const unstable_serialize = (key: Key): string => read(key)[0]
let clock = 0

// ---- a cache and who follows it
interface Kept extends State {
  _k?: Any
  /** The data of before an optimistic change. */
  _c?: Any
  /** For pages: how many, whether to ask for all of them, and which. */
  _l?: number
  _i?: boolean | undefined
  _r?: Any
}
type Event = 'focus' | 'online' | 'mutate' | 'retry' | 'unload'
type Component = (event: Event, options?: Any) => Any
const pagesOf = '$inf$'
const eventsOf = '$sub$'
const nothing: Kept = {}
class Store {
  cache: Cache
  watchers = new Map<string, Set<(now: Kept, before: Kept) => void>>()
  components = new Map<string, Component[]>()
  changes = new Map<string, [start: number, end: number]>()
  requests = new Map<string, [answer: Any, at: number]>()
  preloads = new Map<string, Any>()
  /** The state of each key before this page touched it, which is what the server drew. */
  first = new Map<string, Kept>()
  /** Grows when the cache is emptied: an answer that comes later is not kept. */
  age = 0
  #stop: (() => void)[] = []
  #users = 0
  constructor(cache: Cache) {
    this.cache = cache
  }
  get(key: string): Kept {
    return (key && this.cache.get(key)) || nothing
  }
  set(key: string, change: Kept): void {
    if (!key) return
    const before = this.get(key)
    if (!this.first.has(key)) this.first.set(key, before)
    const now = { ...before, ...change }
    this.cache.set(key, now)
    for (const watcher of [...(this.watchers.get(key) ?? [])]) watcher(now, before)
  }
  watch(key: string, watcher: (now: Kept, before: Kept) => void): () => void {
    const all = this.watchers.get(key) ?? new Set()
    this.watchers.set(key, all.add(watcher))
    return () => void all.delete(watcher)
  }
  enter(key: string, component: Component): () => void {
    const all = this.components.get(key) ?? []
    this.components.set(key, all)
    all.push(component)
    return () => void all.splice(all.indexOf(component), 1)
  }
  /** One component of each key answers for all of them. */
  tell(event: Event): void {
    for (const [first] of [...this.components.values()]) first?.(event)
  }
  start({ initFocus = focus, initReconnect = reconnect }: Partial<ProviderConfiguration>): () => void {
    if (!onServer && this.#users++ === 0) this.#stop = [initFocus(() => void setTimeout(() => this.tell('focus'))), initReconnect(() => void setTimeout(() => this.tell('online')))].map((stop) => stop ?? noop)
    return () => {
      if (--this.#users === 0) for (const stop of this.#stop) stop()
    }
  }
  unload: Unloader = ({ revalidate = true } = {}) => {
    const at = ++clock
    this.age++
    this.requests.clear()
    this.preloads.clear()
    for (const key of this.changes.keys()) this.changes.set(key, [at, at])
    for (const key of [...this.cache.keys()]) {
      const before = this.get(key)
      this.cache.delete(key)
      for (const watcher of [...(this.watchers.get(key) ?? [])]) watcher(nothing, before)
    }
    for (const all of this.components.values()) for (const [i, component] of [...all].entries()) component('unload', revalidate && !i)
  }
  mutate = (async (...given: [Any, Any?, Any?]) => {
    const [key, data, options] = given
    if (typeof key !== 'function') return this.#change(key, given.length > 1, data, options)
    const all = [...this.cache.keys()].filter((name) => !/^\$(inf|sub)\$/.test(name) && key(this.get(name)._k))
    return Promise.all(all.map((name) => this.#change(name, given.length > 1, data, options)))
  }) as ScopedMutator
  async #change(given: Any, hasData: boolean, change: Any, more: Any) {
    const [key] = read(given)
    if (!key) return
    const options: MutatorOptions = typeof more === 'boolean' ? { revalidate: more } : (more ?? {})
    const { revalidate = true, rollbackOnError = true, throwOnError = true, optimisticData } = options
    let { populateCache = true } = options
    const again = async () => {
      const yes = typeof revalidate === 'function' ? revalidate(this.get(key).data, given) : revalidate
      if (yes) {
        this.requests.delete(key)
        this.preloads.delete(key)
        await this.components.get(key)?.[0]?.('mutate')
      }
      return this.get(key).data
    }
    if (!hasData) return again()
    const at = ++clock
    this.changes.set(key, [at, 0])
    const { data: shown, _c } = this.get(key)
    const now = _c === undefined ? shown : _c
    const guessed = optimisticData !== undefined
    if (guessed) this.set(key, { data: typeof optimisticData === 'function' ? optimisticData(now, shown) : optimisticData, _c: now })
    let data = change
    let failure: { error: unknown } | undefined
    try {
      if (typeof data === 'function') data = data(now)
      if (thenable(data)) data = await data
    } catch (error) {
      failure = { error }
      data = undefined
    }
    if (thenable(change) || typeof change === 'function') {
      // Another change began after this one, and it is the one that counts.
      if (at !== this.changes.get(key)?.[0]) {
        if (failure) throw failure.error
        return data
      }
      if (failure && guessed && (typeof rollbackOnError === 'function' ? rollbackOnError(failure.error) : rollbackOnError)) {
        populateCache = true
        this.set(key, { data: now, _c: undefined })
      }
    }
    if (populateCache && !failure) this.set(key, { data: typeof populateCache === 'function' ? populateCache(data, now) : data, error: undefined, _c: undefined })
    this.changes.set(key, [at, ++clock])
    void again().then(() => this.set(key, { _c: undefined }))
    if (!failure) return data
    if (throwOnError) throw failure.error
  }
}
let connected = true
const visible = () => onServer || document.visibilityState !== 'hidden'
const focus: Follow = (tell) => {
  document.addEventListener('visibilitychange', tell)
  addEventListener('focus', tell)
  return () => {
    document.removeEventListener('visibilitychange', tell)
    removeEventListener('focus', tell)
  }
}
const reconnect: Follow = (tell) => {
  const on = () => {
    connected = true
    tell()
  }
  const off = () => {
    connected = false
  }
  addEventListener('online', on)
  addEventListener('offline', off)
  return () => {
    removeEventListener('online', on)
    removeEventListener('offline', off)
  }
}
const stores = new WeakMap<Cache, Store>()
function storeOf(cache: Cache): Store {
  const store = stores.get(cache) ?? new Store(cache)
  stores.set(cache, store)
  return store
}
const slot = Symbol.for('tessurix.swr')
/** The cache of the page. All the islands share it. */
const main = (((globalThis as { [slot]?: Store })[slot] as Store | undefined) ??= storeOf(new Map()))
stores.set(main.cache, main)
if (!onServer) main.start({})
/** Changes the data of a key, or asks for it again, from anywhere. */
export const mutate: ScopedMutator = main.mutate
export const unload: Unloader = main.unload
/** Asks for the data before the component that uses it. */
export function preload<D = Any, K extends Key = Key, F extends BareFetcher = BareFetcher<D>>(key: K, fetcher: F): ReturnType<F> {
  if (onServer) return undefined as ReturnType<F>
  const [name, value] = read(key)
  if (!main.preloads.has(name)) main.preloads.set(name, fetcher(value))
  return main.preloads.get(name)
}
/** Begins a request on the server, for the cacheData of <SWRConfig>. The page does not wait for it. */
export function preloadOnServer<D = Any, K extends Key = Key>(key: K, fetcher: BareFetcher<D>): CacheData<D> {
  const [name, value] = read(key)
  return { [name]: fetcher(value) }
}

// ---- the options
const link = onServer ? undefined : (navigator as { connection?: { effectiveType?: string; saveData?: boolean } }).connection
const slow = !!link && (/^(slow-)?2g$/.test(link.effectiveType ?? '') || !!link.saveData)
const defaults: FullConfiguration = {
  onLoadingSlow: noop,
  onSuccess: noop,
  onError: noop,
  onErrorRetry: (_error, _key, { errorRetryCount, errorRetryInterval }, revalidate, options) => {
    const { retryCount } = options
    const wait = ~~((Math.random() + 0.5) * (1 << Math.min(retryCount, 8))) * errorRetryInterval
    if (errorRetryCount === undefined || retryCount <= errorRetryCount) setTimeout(revalidate, wait, options)
  },
  onDiscarded: noop,
  revalidateOnFocus: true,
  revalidateOnReconnect: true,
  revalidateIfStale: true,
  shouldRetryOnError: true,
  errorRetryInterval: slow ? 10_000 : 5000,
  focusThrottleInterval: 5000,
  dedupingInterval: 2000,
  loadingTimeout: slow ? 5000 : 3000,
  compare: same,
  isPaused: () => false,
  isOnline: () => connected,
  isVisible: visible,
  fallback: {},
  cache: main.cache,
  mutate,
  unload,
}
type Settings = SWRConfiguration & Partial<Pick<FullConfiguration, 'cache' | 'mutate' | 'unload' | 'cacheData'>>
const join = (a: Settings, b: Settings): Settings => ({ ...a, ...b, ...(a.use && b.use && { use: [...a.use, ...b.use] }), ...(a.fallback && b.fallback && { fallback: { ...a.fallback, ...b.fallback } }), ...(a.cacheData && b.cacheData && { cacheData: { ...a.cacheData, ...b.cacheData } }) })
const Config = createContext<Settings>({})
const useEarly = onServer ? useEffect : useLayoutEffect
export interface SWRConfigProps {
  value?: SWRConfigValue | ((parent?: SWRConfigValue) => SWRConfigValue)
  children?: ReactNode
}
/** Options for all the components inside. */
export function SWRConfig({ value, children }: SWRConfigProps): ReactNode {
  const parent = useContext(Config)
  const given = useMemo(() => (typeof value === 'function' ? value(parent) : value), [value, parent])
  const own = useRef<Store>(undefined)
  if (given?.provider && !own.current) own.current = storeOf(given.provider(parent.cache ?? main.cache))
  const store = own.current
  const config = useMemo(() => ({ ...(typeof value === 'function' ? (given as Settings) : join(parent, given ?? {})), ...(store && { cache: store.cache, mutate: store.mutate, unload: store.unload }) }), [value, given, parent, store])
  useEarly(() => (store && store !== main ? store.start(given ?? {}) : undefined), [])
  return createElement(Config.Provider, { value: config }, children)
}
SWRConfig.defaultValue = defaults
export function useSWRConfig(): FullConfiguration {
  const near = useContext(Config)
  return useMemo(() => ({ ...defaults, ...near }) as FullConfiguration, [near])
}
const sorted = ([key, a, b]: Any[]): [Any, Any, Any] => (typeof a === 'function' ? [key, a, b ?? {}] : [key, null, (a === null ? b : a) ?? {}])
/** A request that preload() already made is the first one. */
const firstOfPreload: Any = (next: Any) => (key: Any, fetcher: Any, config: Any) =>
  next(
    key,
    fetcher &&
      ((...values: unknown[]) => {
        const [name] = read(key)
        if (name.startsWith(pagesOf) || !main.preloads.has(name)) return fetcher(...values)
        const ready = main.preloads.get(name)
        main.preloads.delete(name)
        return ready
      }),
    config,
  )
const withUse =
  (middleware: Any) =>
  (...given: Any[]) => {
    const [key, fetcher, config] = sorted(given)
    return useSWR(key, fetcher, { ...config, use: [...(config.use ?? []), middleware] })
  }

// ---- the hook
/** A promise that use() reads without a wait. */
const ready = <T>(value: T) => Object.assign(Promise.resolve(value), { status: 'fulfilled' as const, value })
const done = ready<boolean | undefined>(undefined)
function useKey(given: Any, fetcher: BareFetcher | null, config: FullConfiguration): SWRResponse {
  const { cache, cacheData, compare, suspense, fallbackData, revalidateOnMount, revalidateIfStale, refreshInterval, refreshWhenHidden, refreshWhenOffline, keepPreviousData } = config
  const store = storeOf(cache)
  const [key, value] = read(given)
  const mounted = useRef(false)
  const gone = useRef(false)
  const now = useRef({ key, fetcher, config })
  const used = useRef<Partial<Record<keyof State, boolean>>>({}).current
  const fallback = fallbackData === undefined ? config.fallback?.[key] : fallbackData
  // What the server already asked for is the first request.
  const sent = key && !store.preloads.has(key) ? cacheData?.[key] : undefined
  const spent = useRef(new WeakMap<object, Set<string>>()).current
  const spend = () => {
    if (!cacheData || sent === undefined || spent.get(cacheData)?.has(key) || store.get(key).data !== undefined) return false
    spent.set(cacheData, (spent.get(cacheData) ?? new Set()).add(key))
    return true
  }
  const settings = () => now.current.config
  const active = () => settings().isVisible() && settings().isOnline()
  const isFirst = !mounted.current
  const starts = (data: unknown) => {
    if (!key || !fetcher || settings().isPaused()) return false
    if (isFirst && revalidateOnMount !== undefined) return revalidateOnMount
    if (suspense && sent !== undefined && data === undefined) return false
    return data === undefined || revalidateIfStale
  }
  const equal = (a: Kept, b: Kept) =>
    (Object.keys(used) as (keyof State)[]).every((name) => {
      if (name !== 'data') return a[name] === b[name]
      return compare(a.data, b.data) || (a.data === undefined && compare(visibleData, b.data))
    })
  const [snapshot, serverSnapshot] = useMemo(() => {
    const view = (state: Kept): Kept => {
      const { _k, ...rest } = state
      return starts(fallback === undefined ? rest.data : fallback) ? { isValidating: true, isLoading: true, ...rest } : rest
    }
    let last = view(store.get(key))
    const first = store.first.get(key)
    const server = first && first !== store.get(key) ? view(first) : last
    return [
      () => {
        const next = view(store.get(key))
        // What nothing on the page reads changes without a new draw.
        if (equal(next, last)) Object.assign(last, { data: next.data, error: next.error, isLoading: next.isLoading, isValidating: next.isValidating })
        else last = next
        return last
      },
      () => server,
    ]
  }, [cache, key])
  const state = useSyncExternalStore(
    useCallback(
      (change) =>
        store.watch(key, (next, before) => {
          if (!equal(before, next)) change()
        }),
      [cache, key],
    ),
    snapshot,
    serverSnapshot,
  )
  const { data: kept, error } = state
  const known = kept === undefined ? (thenable(fallback) ? use(fallback) : fallback) : kept
  const early = suspense && known === undefined && sent !== undefined
  const data = early ? (thenable(sent) ? use(sent) : sent) : known
  const laggy = useRef(data)
  const visibleData = keepPreviousData && kept === undefined ? (laggy.current === undefined ? data : laggy.current) : keepPreviousData ? kept : data
  const others = !!store.components.get(key)?.length
  const askNow = !(others && error !== undefined) && !(suspense && data === undefined && !(isFirst && revalidateOnMount !== undefined)) && starts(known)
  const busy = isFirst && askNow
  const isValidating = state.isValidating ?? busy
  const isLoading = state.isLoading ?? busy

  const revalidate = useCallback(
    async ({ dedupe, retryCount = 0 }: RevalidatorOptions = {}): Promise<boolean> => {
      const ask = now.current.fetcher
      if (!key || !ask || gone.current || settings().isPaused()) return false
      const own = !store.requests.has(key) || !dedupe
      const here = () => key === now.current.key
      const end: Kept = { isValidating: false, isLoading: false }
      let at = 0
      let waits = true
      const forget = () => {
        if (store.requests.get(key)?.[1] === at) store.requests.delete(key)
      }
      const discard = () => {
        if (own && here()) settings().onDiscarded(key)
        return false
      }
      try {
        if (own) {
          store.set(key, { isValidating: true, ...(store.get(key).data === undefined && { isLoading: true }) })
          if (config.loadingTimeout && store.get(key).data === undefined)
            setTimeout(() => {
              if (waits && here()) settings().onLoadingSlow(key, config)
            }, config.loadingTimeout)
          store.requests.set(key, [spend() ? sent : ask(value), ++clock])
        }
        const request = store.requests.get(key) as [Any, number]
        at = request[1]
        const answer = await request[0]
        if (own) setTimeout(forget, config.dedupingInterval)
        // A newer request took the place of this one.
        if (store.requests.get(key)?.[1] !== at) return discard()
        end.error = undefined
        const change = store.changes.get(key)
        // The data changed in the page after the request left, so the answer is old.
        if (change && (at <= change[0] || at <= change[1] || change[1] === 0)) {
          store.set(key, end)
          return discard()
        }
        const before = store.get(key).data
        end.data = compare(before, answer) ? before : answer
        if (own && here()) settings().onSuccess(answer, key, config)
      } catch (failure) {
        forget()
        const current = settings()
        if (!current.isPaused()) {
          end.error = failure
          if (own && here()) {
            current.onError(failure, key, current)
            const { shouldRetryOnError: retry } = current
            // On a hidden page the return of the visitor is the new try.
            if ((typeof retry === 'function' ? retry(failure) : retry) && (!current.revalidateOnFocus || !current.revalidateOnReconnect || active())) current.onErrorRetry(failure, key, current, (options) => store.components.get(key)?.[0]?.('retry', options), { retryCount: retryCount + 1, dedupe: true })
          }
        }
      }
      waits = false
      store.set(key, end)
      return true
    },
    [key, cache],
  )
  const change = useCallback((...values: Any[]) => (store.mutate as Any)(now.current.key, ...values), [store])

  useEarly(() => {
    now.current = { ...now.current, fetcher, config }
    if (kept !== undefined) laggy.current = kept
    // The answer of the server goes to the cache, unless a change came before.
    if ((!early && fetcher) || !spend()) return
    const before = store.changes.get(key)
    const put = (state: Kept) => {
      if (!gone.current && key === now.current.key && store.changes.get(key) === before && store.get(key).data === undefined) store.set(key, { ...state, _k: value })
    }
    if (early) store.set(key, { data, error: undefined, _k: value })
    else
      void Promise.resolve(sent).then(
        (data) => put({ data, error: undefined }),
        (error) => put({ error }),
      )
  })
  useEarly(() => {
    if (!key) return
    const soft = () => revalidate({ dedupe: true })
    let next = Date.now() + settings().focusThrottleInterval
    const leave = store.enter(key, (event, options) => {
      const current = settings()
      if (event === 'mutate') return revalidate()
      if (event === 'retry') return revalidate(options)
      if (event === 'focus' && current.revalidateOnFocus && Date.now() > next && active()) {
        next = Date.now() + current.focusThrottleInterval
        void soft()
      } else if (event === 'online' && current.revalidateOnReconnect && active()) void soft()
      else if (event === 'unload') {
        laggy.current = undefined
        if (options) return revalidate()
      }
    })
    gone.current = false
    now.current.key = key
    mounted.current = true
    store.set(key, { _k: value })
    // What is already on the page may be painted first.
    if (askNow && !store.requests.has(key)) {
      if (data === undefined) void soft()
      else requestAnimationFrame(soft)
    }
    return () => {
      gone.current = true
      leave()
    }
  }, [key])
  useEarly(() => {
    let timer: ReturnType<typeof setTimeout> | undefined
    let stopped = false
    const next = () => {
      const every = typeof refreshInterval === 'function' ? refreshInterval(store.get(key).data) : refreshInterval
      if (every && !stopped) timer = setTimeout(run, every)
    }
    const run = () => {
      if (!store.get(key).error && (refreshWhenHidden || settings().isVisible()) && (refreshWhenOffline || settings().isOnline())) void revalidate({ dedupe: true }).then(next)
      else next()
    }
    next()
    return () => {
      stopped = true
      clearTimeout(timer)
    }
  }, [refreshInterval, refreshWhenHidden, refreshWhenOffline, key])

  useDebugValue(visibleData)
  if (suspense) {
    const missing = !!key && data === undefined
    if (missing && onServer) throw Error('Fallback data is required when using Suspense in SSR.')
    if (missing) {
      now.current = { ...now.current, fetcher, config }
      gone.current = false
    }
    const first = missing ? main.preloads.get(key) : undefined
    use(first === undefined ? done : change(first))
    if (missing && error !== undefined) throw error
    const wait = missing ? revalidate({ dedupe: true }) : done
    if (missing && visibleData !== undefined) Object.assign(wait, { status: 'fulfilled', value: true })
    use(wait)
  }
  const reads = <T>(name: keyof State, result: T): T => {
    used[name] = true
    return result
  }
  return {
    mutate: change,
    get data() {
      return reads('data', visibleData)
    },
    get error() {
      return reads('error', error)
    },
    get isValidating() {
      return reads('isValidating', isValidating)
    },
    get isLoading() {
      return reads('isLoading', isLoading)
    },
  }
}
/** const { data, error, isLoading, mutate } = useSWR('/api/user', fetcher) */
export const useSWR: SWRHook = (...given: Any[]) => {
  const near = useSWRConfig()
  const [key, fetcher, own] = sorted(given)
  const config = join(near, own) as FullConfiguration
  let next: Any = useKey
  for (const middleware of [...(config.use ?? []), firstOfPreload].reverse()) next = middleware(next)
  return next(key, fetcher ?? config.fetcher ?? null, config)
}
/** For what never changes: the data of the cache is always good. */
export const useSWRImmutable: SWRHook = withUse((next: Any) => (key: Any, fetcher: Any, config: Any) => next(key, fetcher, Object.assign(config, { revalidateOnFocus: false, revalidateIfStale: false, revalidateOnReconnect: false, refreshInterval: 0 })))

// ---- pages that join one another
export type SWRInfiniteKeyLoader<D = Any, A extends Arguments = Arguments> = (index: number, previous: D | null) => A
export type SWRInfiniteFetcher<D = Any, L extends SWRInfiniteKeyLoader = SWRInfiniteKeyLoader> = L extends (...values: Any[]) => Any ? (ReturnType<L> extends (infer T) | null | false | undefined ? (value: T) => Response<D> : never) : never
export interface SWRInfiniteConfiguration<D = Any, E = Any, F extends SWRInfiniteFetcher<D> = BareFetcher<D>> extends Omit<SWRConfiguration<D[], E>, 'compare' | 'fetcher'> {
  initialSize?: number
  /** Asks for all the pages again, and not only for the first. */
  revalidateAll?: boolean
  persistSize?: boolean
  revalidateFirstPage?: boolean
  /** All the pages at once. The key of a page then gets no data of the page before. */
  parallel?: boolean
  fetcher?: F
  compare?: (a: Any, b: Any) => boolean
}
export type SWRInfiniteKeyedMutator<D> = <M = D>(data?: D | Promise<D | undefined> | MutatorCallback<D>, options?: boolean | (Omit<MutatorOptions<D, M>, 'revalidate'> & { revalidate?: boolean | ((data: D extends unknown[] ? D[number] : never, key: Arguments) => boolean) })) => Promise<D | M | undefined>
export interface SWRInfiniteResponse<D = Any, E = Any> extends Omit<SWRResponse<D[], E, undefined>, 'mutate'> {
  size: number
  setSize: (size: number | ((size: number) => number)) => Promise<D[] | undefined>
  mutate: SWRInfiniteKeyedMutator<D[]>
}
type Loader<D> = (index: number, previous: D | null) => StrictTupleKey
export interface SWRInfiniteHook {
  <D = Any, E = Any, L extends SWRInfiniteKeyLoader = Loader<D>>(getKey: L): SWRInfiniteResponse<D, E>
  <D = Any, E = Any, L extends SWRInfiniteKeyLoader = Loader<D>>(getKey: L, fetcher: SWRInfiniteFetcher<D, L> | null): SWRInfiniteResponse<D, E>
  <D = Any, E = Any, L extends SWRInfiniteKeyLoader = Loader<D>>(getKey: L, config: SWRInfiniteConfiguration<D, E, SWRInfiniteFetcher<D, L>> | undefined): SWRInfiniteResponse<D, E>
  <D = Any, E = Any, L extends SWRInfiniteKeyLoader = Loader<D>>(getKey: L, fetcher: SWRInfiniteFetcher<D, L> | null, config: SWRInfiniteConfiguration<D, E, SWRInfiniteFetcher<D, L>> | undefined): SWRInfiniteResponse<D, E>
  <D = Any, E = Any>(getKey: SWRInfiniteKeyLoader, fetcher?: BareFetcher<D> | null, config?: SWRInfiniteConfiguration<D, E, BareFetcher<D>>): SWRInfiniteResponse<D, E>
  <D = Any, E = Any>(getKey: SWRInfiniteKeyLoader, config: SWRInfiniteConfiguration<D, E, BareFetcher<D>> | undefined): SWRInfiniteResponse<D, E>
}
/** The name of the pages in `fallback`. */
export const unstable_serialize_infinite = (getKey: SWRInfiniteKeyLoader | null | undefined): string => pagesOf + read(getKey ? getKey(0, null) : null)[0]
const usePages = (next: Any) => (getKey: Any, fetcher: Any, config: Any) => {
  const { initialSize = 1, revalidateAll, persistSize, revalidateFirstPage = true, revalidateOnMount, parallel, compare } = config
  const store = storeOf(config.cache)
  const mounted = useRef(false)
  let key = ''
  try {
    const name = unstable_serialize_infinite(getKey)
    if (name !== pagesOf) key = name
  } catch {
    // The key of the first page waits for something.
  }
  const size = () => store.get(key)._l ?? initialSize
  useSyncExternalStore(
    useCallback((change) => (key ? store.watch(key, change) : noop), [store, key]),
    size,
    size,
  )
  const lastSize = useRef<number>(size())
  useEarly(() => {
    if (mounted.current) store.set(key, { _l: persistSize ? lastSize.current : size() })
    mounted.current = true
  }, [key, store])
  const all = revalidateOnMount && !mounted.current
  const swr = next(
    key,
    async (name: string) => {
      const { _i: every, _r: which, data: before } = store.get(name)
      const { age } = store
      store.set(name, { _r: undefined })
      const data: unknown[] = []
      const jobs: (() => Promise<void>)[] = []
      let previous: unknown = null
      const total = size()
      for (let i = 0; i < total; i++) {
        const [page, value] = read(getKey(i, parallel ? null : previous))
        if (!page) break
        const old = store.get(page).data
        data[i] = old
        const wanted = revalidateAll || every || old === undefined || (revalidateFirstPage && !i && before !== undefined) || all || (before && before[i] !== undefined && !compare(before[i], old))
        if (fetcher && (typeof which === 'function' ? which(old, value) : wanted)) {
          const job = async () => {
            const ready = main.preloads.has(page)
            data[i] = await (ready ? main.preloads.get(page) : fetcher(value))
            if (ready) main.preloads.delete(page)
            if (age === store.age) store.set(page, { data: data[i], _k: value } as Kept)
          }
          if (parallel) jobs.push(job)
          else await job()
        }
        previous = data[i]
      }
      await Promise.all(jobs.map((job) => job()))
      if (age === store.age) store.set(name, { _i: undefined })
      return data
    },
    config,
  )
  const loader = useRef(getKey)
  loader.current = getKey
  const change = useCallback(
    (...given: Any[]) => {
      if (!key) return Promise.resolve()
      const [data, more] = given
      const options = typeof more === 'boolean' ? { revalidate: more } : (more ?? {})
      const again = options.revalidate !== false
      if (again) store.set(key, { _i: data === undefined, _r: options.revalidate })
      return given.length ? swr.mutate(data, { ...options, revalidate: again }) : swr.mutate()
    },
    [key, store],
  )
  const setSize = useCallback(
    (given: number | ((size: number) => number)) => {
      const next = typeof given === 'function' ? given(size()) : given
      if (!key || typeof next !== 'number') return Promise.resolve()
      store.set(key, { _l: next })
      lastSize.current = next
      const data: unknown[] = []
      for (let i = 0; i < next; i++) {
        const [page] = read(loader.current(i, i ? data[i - 1] : null))
        const known = store.get(page).data
        if (known === undefined) return change(store.get(key).data)
        data.push(known)
      }
      return change(data)
    },
    [key, store, change],
  )
  return {
    size: size(),
    setSize,
    mutate: change,
    get data() {
      return swr.data
    },
    get error() {
      return swr.error
    },
    get isValidating() {
      return swr.isValidating
    },
    get isLoading() {
      return swr.isLoading
    },
  }
}
export const useSWRInfinite = withUse(usePages) as SWRInfiniteHook

// ---- a change that a button starts
type Extra<X> = Readonly<{ arg: X }>
export type MutationFetcher<D = unknown, K extends Key = Key, X = unknown> = K extends () => (infer A) | null | undefined | false ? (key: A, options: Extra<X>) => Response<D> : K extends null | undefined | false ? never : K extends infer A ? (key: A, options: Extra<X>) => Response<D> : never
export interface SWRMutationConfiguration<D = Any, E = Any, K extends Key = Key, X = Any, S = Any> {
  revalidate?: boolean | ((data: D, key: Arguments) => boolean)
  populateCache?: boolean | ((result: D, now: S | undefined) => S)
  optimisticData?: S | ((now?: S) => S)
  rollbackOnError?: boolean | ((error: unknown) => boolean)
  fetcher?: MutationFetcher<D, K, X>
  onSuccess?: (data: D, key: string, config: Readonly<SWRMutationConfiguration<D, E, K, X, S>>) => void
  onError?: (error: E, key: string, config: Readonly<SWRMutationConfiguration<D, E, K, X, S>>) => void
}
type TriggerOptions<D, E, K extends Key, X, S, B extends boolean> = SWRMutationConfiguration<D, E, K, X, S> & { throwOnError?: B }
export interface TriggerWithArgs<D = Any, E = Any, K extends Key = Key, X = never> {
  <S = D>(value: X, options?: TriggerOptions<D, E, K, X, S, true>): Promise<D>
  <S = D>(value: X, options?: TriggerOptions<D, E, K, X, S, false>): Promise<D | undefined>
}
export interface TriggerWithOptionsArgs<D = Any, E = Any, K extends Key = Key, X = never> {
  <S = D>(value?: X, options?: TriggerOptions<D, E, K, X, S, true>): Promise<D>
  <S = D>(value?: X, options?: TriggerOptions<D, E, K, X, S, false>): Promise<D | undefined>
}
export type TriggerWithoutArgs<D = Any, E = Any, K extends Key = Key, X = never> = <S = D>(value?: null, options?: TriggerOptions<D, E, K, X, S, boolean>) => Promise<D>
export interface SWRMutationResponse<D = Any, E = Any, K extends Key = Key, X = never> {
  data: D | undefined
  error: E | undefined
  isMutating: boolean
  trigger: [X] extends [never] ? TriggerWithoutArgs<D, E, K, X> : undefined extends X ? TriggerWithOptionsArgs<D, E, K, X> : TriggerWithArgs<D, E, K, X>
  reset: () => void
}
interface Sent {
  data?: Any
  error?: Any
  isMutating: boolean
}
const useTrigger = () => (key: Any, fetcher: Any, config: Any) => {
  const { mutate } = useSWRConfig()
  const latest = useRef({ key, fetcher, config })
  useEarly(() => {
    latest.current = { key, fetcher, config }
  })
  const since = useRef(0)
  const state = useRef<Sent>({ isMutating: false }).current
  const used = useRef(new Set<keyof Sent>()).current
  const [, draw] = useState({})
  const [tools] = useState(() => {
    const set = (change: Partial<Sent>) => {
      const differs = (Object.keys(change) as (keyof Sent)[]).filter((name) => state[name] !== change[name])
      Object.assign(state, change)
      if (differs.some((name) => used.has(name))) draw({})
    }
    return {
      reset: () => {
        since.current = ++clock
        set({ data: undefined, error: undefined, isMutating: false })
      },
      trigger: async (arg: unknown, more: Any) => {
        const { key, fetcher, config } = latest.current
        const [name, value] = read(key)
        if (!fetcher) throw Error('Can’t trigger the mutation: missing fetcher.')
        if (!name) throw Error('Can’t trigger the mutation: missing key.')
        const options = { populateCache: false, throwOnError: true, ...config, ...more }
        const at = ++clock
        since.current = at
        set({ isMutating: true })
        try {
          const data = await (mutate as Any)(name, fetcher(value, { arg }), { ...options, throwOnError: true })
          // Only the last call shows its result.
          if (since.current <= at) {
            startTransition(() => set({ data, isMutating: false, error: undefined }))
            options.onSuccess?.(data, name, options)
          }
          return data
        } catch (error) {
          if (since.current > at) return
          startTransition(() => set({ error, isMutating: false }))
          options.onError?.(error, name, options)
          if (options.throwOnError) throw error
        }
      },
    }
  })
  const reads = (name: keyof Sent) => {
    used.add(name)
    return state[name]
  }
  return {
    ...tools,
    get data() {
      return reads('data')
    },
    get error() {
      return reads('error')
    },
    get isMutating() {
      return reads('isMutating')
    },
  }
}
/** const { trigger, isMutating } = useSWRMutation('/api/user', (url, { arg }) => send(url, arg)) */
export const useSWRMutation = withUse(useTrigger) as unknown as <D = Any, E = Any, K extends Key = Key, X = never, S = D>(key: K, fetcher: MutationFetcher<D, K, X>, options?: TriggerOptions<D, E, K, X, S, boolean>) => SWRMutationResponse<D, E, K, X>

// ---- data that arrives by itself, such as from a WebSocket
export interface SWRSubscriptionOptions<D = Any, E = Any> {
  next: (error?: E | null, data?: D | MutatorCallback<D>) => void
}
export type SWRSubscription<K extends Key = Key, D = Any, E = Any> = K extends () => (infer A) | null | undefined | false ? (key: A, options: SWRSubscriptionOptions<D, E>) => void : K extends null | undefined | false ? never : K extends infer A ? (key: A, options: SWRSubscriptionOptions<D, E>) => void : never
export interface SWRSubscriptionResponse<D = Any, E = Any> {
  data?: D
  error?: E
}
const open = new WeakMap<Store, Map<string, { count: number; stop: () => void }>>()
const useEvents = (next: Any) => (given: Any, subscribe: Any, config: Any) => {
  const [name, value] = read(given)
  const key = name && eventsOf + name
  const swr = next(key, null, config)
  const store = storeOf(config.cache)
  useEarly(() => {
    if (!key) return
    const all = open.get(store) ?? new Map<string, { count: number; stop: () => void }>()
    open.set(store, all)
    let one = all.get(key)
    if (!one) {
      one = { count: 0, stop: noop }
      all.set(key, one)
      one.stop = subscribe(value, {
        next: (error: unknown, data: unknown) => {
          store.set(key, { error: error ?? undefined })
          if (error == null) void swr.mutate(data, false)
        },
      })
      if (typeof one.stop !== 'function') throw Error('The `subscribe` function must return a function to unsubscribe.')
    }
    one.count++
    return () => {
      if (--one.count) return
      all.delete(key)
      one.stop()
    }
  }, [key])
  return {
    get data() {
      return swr.data
    },
    get error() {
      return swr.error
    },
  }
}
export const useSWRSubscription = withUse(useEvents) as unknown as <D = Any, E = Any, K extends Key = Key>(key: K, subscribe: SWRSubscription<K, D, E>, config?: SWRConfiguration) => SWRSubscriptionResponse<D, E>
