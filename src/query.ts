// Data that the browser asks for: one request for many components, kept, refreshed and tried again.
import { effect, type Readable, signal } from './runtime.js'

// biome-ignore lint/suspicious/noExplicitAny: a cache has values of many types
type Any = any
export type QueryKey = readonly unknown[]
/** For the type of all the errors: declare module '@tessurix/runtime/query' { interface Register { defaultError: ApiError } }. */
// biome-ignore lint/suspicious/noEmptyInterface: the project fills it
export interface Register {}
export type DefaultError = Register extends { defaultError: infer E } ? E : Error
declare const tag: unique symbol
declare const wrong: unique symbol
/** A key that knows the type of its data, from queryOptions(). */
export type DataTag<K, T, E = DefaultError> = K & { [tag]: T; [wrong]: E }
type Known<K, T> = unknown extends T ? (K extends { [tag]: infer D } ? D : T) : T
/** In place of queryFn, the query waits: queryFn: id ? () => read(id) : skipToken. */
export const skipToken: unique symbol = Symbol('skip')
export type SkipToken = typeof skipToken
export type NetworkMode = 'online' | 'always' | 'offlineFirst'
export type QueryStatus = 'pending' | 'error' | 'success'
export type FetchStatus = 'fetching' | 'paused' | 'idle'
export type QueryMeta = Record<string, unknown>
export type StaleTime = number | 'static'
export interface QueryFunctionContext<K extends QueryKey = QueryKey, P = never> {
  client: QueryClient
  queryKey: K
  /** Stops the request when nobody waits for it: fetch(url, { signal }). */
  signal: AbortSignal
  meta: QueryMeta | undefined
  pageParam: P
  direction: [P] extends [never] ? unknown : 'forward' | 'backward'
}
export type QueryFunction<T = unknown, K extends QueryKey = QueryKey, P = never> = (context: QueryFunctionContext<K, P>) => T | Promise<T>
type OfQuery<V, T, E> = V | ((query: Query<T, E>) => V)
type Retry<E> = boolean | number | ((failures: number, error: E) => boolean)
type Delay<E> = number | ((failures: number, error: E) => number)
export interface QueryState<T = unknown, E = DefaultError> {
  data: T | undefined
  dataUpdateCount: number
  dataUpdatedAt: number
  error: E | null
  errorUpdateCount: number
  errorUpdatedAt: number
  fetchFailureCount: number
  fetchFailureReason: E | null
  fetchMeta: Any
  isInvalidated: boolean
  status: QueryStatus
  fetchStatus: FetchStatus
}
export interface FetchQueryOptions<F = unknown, E = DefaultError, T = F, K extends QueryKey = QueryKey, P = never> {
  queryKey: K
  queryFn?: QueryFunction<F, K, P> | SkipToken | undefined
  queryHash?: string | undefined
  queryKeyHashFn?: ((key: K) => string) | undefined
  /** Milliseconds in which the data is new. Meanwhile, nothing asks for it again. Default: 0. */
  staleTime?: OfQuery<StaleTime, F, E> | undefined
  /** Milliseconds that the data stays after the last component leaves. Default: 5 minutes. */
  gcTime?: number | undefined
  /** Default: 3 times in the browser. */
  retry?: Retry<E> | undefined
  retryDelay?: Delay<E> | undefined
  /** Default: online, which waits for the connection. */
  networkMode?: NetworkMode | undefined
  initialData?: F | (() => F | undefined) | undefined
  initialDataUpdatedAt?: number | (() => number | undefined) | undefined
  /** Equal parts of the new data stay the same objects. Default: true. */
  structuralSharing?: boolean | ((before: unknown, data: unknown) => unknown) | undefined
  meta?: QueryMeta | undefined
  select?: ((data: F) => T) | undefined
}
type Again<T, E> = OfQuery<boolean | 'always', T, E>
export interface QueryObserverOptions<F = unknown, E = DefaultError, T = F, K extends QueryKey = QueryKey, P = never> extends FetchQueryOptions<F, E, T, K, P> {
  enabled?: OfQuery<boolean, F, E> | undefined
  /** Asks again each so many milliseconds. */
  refetchInterval?: OfQuery<number | false | undefined, F, E> | undefined
  refetchIntervalInBackground?: boolean | undefined
  refetchOnMount?: Again<F, E> | undefined
  refetchOnWindowFocus?: Again<F, E> | undefined
  refetchOnReconnect?: Again<F, E> | undefined
  retryOnMount?: boolean | undefined
  /** Shown while the data does not arrive. keepPreviousData shows the one of the key before. */
  placeholderData?: F | ((before: F | undefined, query: Query<F, E> | undefined) => F | undefined) | undefined
  throwOnError?: boolean | ((error: E, query: Query<F, E>) => boolean) | undefined
  notifyOnChangeProps?: string[] | 'all' | (() => string[] | 'all' | undefined) | undefined
}
export interface InfiniteData<T, P = unknown> {
  pages: T[]
  pageParams: P[]
}
export interface InfiniteOptions<F, P> {
  initialPageParam: P
  /** The param of the next page. null or undefined: there are no more. */
  getNextPageParam: (last: F, pages: F[], param: P, params: P[]) => P | undefined | null
  getPreviousPageParam?: ((first: F, pages: F[], param: P, params: P[]) => P | undefined | null) | undefined
  /** With more pages than this, the ones of the other end leave. */
  maxPages?: number | undefined
}
export interface InfiniteQueryObserverOptions<F = unknown, E = DefaultError, T = InfiniteData<F>, K extends QueryKey = QueryKey, P = unknown>
  extends Omit<QueryObserverOptions<InfiniteData<F, P>, E, T, K>, 'queryFn'>,
    InfiniteOptions<F, P> {
  queryFn?: QueryFunction<F, K, P> | SkipToken | undefined
}
export type FetchInfiniteQueryOptions<F = unknown, E = DefaultError, K extends QueryKey = QueryKey, P = unknown> = Omit<FetchQueryOptions<InfiniteData<F, P>, E, InfiniteData<F, P>, K>, 'queryFn'> &
  Omit<InfiniteOptions<F, P>, 'getNextPageParam'> &
  Partial<Pick<InfiniteOptions<F, P>, 'getNextPageParam'>> & { queryFn?: QueryFunction<F, K, P> | SkipToken | undefined; pages?: number | undefined }
export interface QueryFilters {
  queryKey?: QueryKey | undefined
  exact?: boolean | undefined
  type?: 'all' | 'active' | 'inactive' | undefined
  stale?: boolean | undefined
  fetchStatus?: FetchStatus | undefined
  predicate?: ((query: Query<Any, Any>) => boolean) | undefined
}
export interface RefetchOptions {
  throwOnError?: boolean | undefined
  /** A request that is already running stops, and another starts. Default: true. */
  cancelRefetch?: boolean | undefined
}
export interface InvalidateQueryFilters extends QueryFilters {
  refetchType?: 'all' | 'active' | 'inactive' | 'none' | undefined
}
interface Common<E> {
  dataUpdatedAt: number
  errorUpdatedAt: number
  errorUpdateCount: number
  failureCount: number
  failureReason: E | null
  fetchStatus: FetchStatus
  isEnabled: boolean
  isFetched: boolean
  isFetchedAfterMount: boolean
  isFetching: boolean
  isInitialLoading: boolean
  isLoading: boolean
  isLoadingError: boolean
  isPaused: boolean
  isPlaceholderData: boolean
  isRefetchError: boolean
  isRefetching: boolean
  isStale: boolean
}
interface Success<T> {
  status: 'success'
  data: T
  error: null
  isPending: false
  isSuccess: true
  isError: false
}
interface Failed<T, E> {
  status: 'error'
  data: T
  error: E
  isPending: false
  isSuccess: false
  isError: true
}
interface Pending {
  status: 'pending'
  data: undefined
  error: null
  isPending: true
  isSuccess: false
  isError: false
}
interface Refetch<T, E> {
  refetch: (options?: RefetchOptions) => Promise<QueryObserverResult<T, E>>
}
export type DefinedQueryObserverResult<T = unknown, E = DefaultError> = Common<E> & (Success<T> | Failed<T, E>) & Refetch<T, E>
export type QueryObserverResult<T = unknown, E = DefaultError> = Common<E> & (Success<T> | Failed<T | undefined, E> | Pending) & Refetch<T, E>
interface More<T, E> {
  fetchNextPage: (options?: RefetchOptions) => Promise<InfiniteQueryObserverResult<T, E>>
  fetchPreviousPage: (options?: RefetchOptions) => Promise<InfiniteQueryObserverResult<T, E>>
  hasNextPage: boolean
  hasPreviousPage: boolean
  isFetchingNextPage: boolean
  isFetchingPreviousPage: boolean
  isFetchNextPageError: boolean
  isFetchPreviousPageError: boolean
}
export type InfiniteQueryObserverResult<T = unknown, E = DefaultError> = QueryObserverResult<T, E> & More<T, E>
export type DefinedInfiniteQueryObserverResult<T = unknown, E = DefaultError> = DefinedQueryObserverResult<T, E> & More<T, E>

// ---- small tools
const onServer = typeof document === 'undefined'
export const isServer = onServer
let serverNow = () => onServer
/** Where the queries run. A worker of the browser may say that it is not a server: environmentManager.setIsServer(() => false). */
export const environmentManager = {
  isServer: (): boolean => serverNow(),
  setIsServer: (is: () => boolean): void => {
    serverNow = is
  },
}
export const noop = () => {}
const quiet = (promise: Promise<unknown>): Promise<void> => promise.then(noop, noop)
const valueOf = <V, Q>(value: V | ((query: Q) => V), query: Q): V => (typeof value === 'function' ? (value as (query: Q) => V)(query) : value)
/** Keeps showing the data of the key before while the one of the new key does not arrive. */
export const keepPreviousData = <T>(before: T | undefined): T | undefined => before
const plain = (value: unknown): value is Record<string, unknown> => {
  if (typeof value !== 'object' || value === null) return false
  const type = Object.getPrototypeOf(value)
  return type === null || type === Object.prototype
}
/** The order of the names in an object does not matter. */
export const hashKey = (key: QueryKey): string => JSON.stringify(key, (_name, value) => (plain(value) ? Object.fromEntries(Object.entries(value).sort(([a], [b]) => (a < b ? -1 : 1))) : value))
/** Whether a key begins with another one, also inside its objects. */
export const partialMatchKey = (key: unknown, part: unknown): boolean => {
  if (key === part) return true
  if (typeof key !== 'object' || typeof part !== 'object' || !key || !part || Array.isArray(key) !== Array.isArray(part)) return false
  return Object.entries(part).every(([name, value]) => partialMatchKey((key as Record<string, unknown>)[name], value))
}
/** The new data, with the objects of the old one where they are equal. */
export function replaceEqualDeep(before: unknown, data: Any): Any {
  if (Object.is(before, data)) return before
  const lists = Array.isArray(before) && Array.isArray(data)
  if (!lists && !(plain(before) && plain(data))) return data
  const old = before as Record<string, unknown>
  const now = data as Record<string, unknown>
  const names = Object.keys(now)
  let equal = names.length === Object.keys(old).length && (!lists || (before as unknown[]).length === (data as unknown[]).length)
  const next: Record<string, unknown> = lists ? (new Array((data as unknown[]).length) as unknown as Record<string, unknown>) : {}
  for (const name of names) {
    next[name] = Object.hasOwn(old, name) ? replaceEqualDeep(old[name], now[name]) : now[name]
    equal &&= Object.hasOwn(old, name) && next[name] === old[name]
  }
  return equal ? before : next
}
const shared = (before: unknown, data: unknown, { structuralSharing = true }: { structuralSharing?: boolean | ((before: unknown, data: unknown) => unknown) | undefined }) =>
  typeof structuralSharing === 'function' ? structuralSharing(before, data) : structuralSharing ? replaceEqualDeep(before, data) : data
const alike = (a: object | undefined, b: object) => !!a && Object.keys(a).length === Object.keys(b).length && Object.entries(a).every(([name, value]) => Object.is(value, b[name as keyof typeof b]))
export const shouldThrow = (rule: unknown, ...values: unknown[]): boolean => (typeof rule === 'function' ? !!rule(...values) : !!rule)

// The components hear about many changes at once, never while another one is being drawn, and not about what already ended.
let waiting: (() => void)[] = []
export const defaultScheduler = (run: () => void): void => void setTimeout(run)
let plan: (run: () => void) => void = defaultScheduler
let tellOne = (run: () => void): void => run()
let tellAll = (run: () => void): void => run()
export function later(run: () => void): void {
  if (!waiting.length)
    plan(() => {
      const all = waiting
      waiting = []
      tellAll(() => {
        for (const one of all) tellOne(one)
      })
    })
  waiting.push(run)
}
/** When the components hear about the changes. A test may use setScheduler(queueMicrotask). */
export const notifyManager = {
  schedule: later,
  /** All the changes until the next turn already go together. */
  batch: <T>(run: () => T): T => run(),
  batchCalls:
    <V extends unknown[]>(run: (...values: V) => void): ((...values: V) => void) =>
    (...values) =>
      later(() => run(...values)),
  setScheduler: (next: (run: () => void) => void): void => {
    plan = next
  },
  setNotifyFunction: (next: (run: () => void) => void): void => {
    tellOne = next
  },
  setBatchNotifyFunction: (next: (run: () => void) => void): void => {
    tellAll = next
  },
}
class Watched<L extends (...values: Any[]) => void> {
  listeners = new Set<L>()
  subscribe(listener: L): () => void {
    this.listeners.add(listener)
    this.started()
    return () => {
      if (this.listeners.delete(listener)) this.stopped()
    }
  }
  hasListeners(): boolean {
    return this.listeners.size > 0
  }
  protected started() {}
  protected stopped() {}
}
// ---- the connection and the tab of the browser
class Device extends Watched<(on: boolean) => void> {
  #now: () => boolean
  #set: boolean | undefined
  #events: (change: (on?: boolean) => void) => (() => void) | undefined
  #stop: (() => void) | undefined
  constructor(now: () => boolean, events: (change: (on?: boolean) => void) => (() => void) | undefined) {
    super()
    this.#now = now
    this.#events = events
  }
  is(): boolean {
    return this.#set ?? this.#now()
  }
  put(on: boolean | undefined): void {
    if (this.#set === on) return
    this.#set = on
    this.tell()
  }
  tell(): void {
    const on = this.is()
    for (const listener of [...this.listeners]) listener(on)
  }
  /** Other events, such as the ones of an application of a phone. */
  setEventListener(events: (change: (on?: boolean) => void) => (() => void) | undefined): void {
    this.#events = events
    this.#stop?.()
    this.#stop = events((on) => (on === undefined ? this.tell() : this.put(on)))
  }
  protected override started(): void {
    if (this.listeners.size === 1) this.setEventListener(this.#events)
  }
  protected override stopped(): void {
    if (this.hasListeners()) return
    this.#stop?.()
    this.#stop = undefined
  }
}
const events =
  (...names: [string, boolean | undefined][]) =>
  (change: (on?: boolean) => void) => {
    if (onServer) return
    const listeners = names.map(([name, on]) => [name, () => change(on)] as const)
    for (const [name, run] of listeners) addEventListener(name, run)
    return () => {
      for (const [name, run] of listeners) removeEventListener(name, run)
    }
  }
const tab = new Device(() => onServer || document.visibilityState !== 'hidden', events(['visibilitychange', undefined], ['focus', undefined]))
const net = new Device(() => true, events(['online', true], ['offline', false]))
const looking = () => tab.is()
export const focusManager = { isFocused: looking, setFocused: (on: boolean | undefined): void => tab.put(on), onFocus: (): void => tab.tell(), subscribe: tab.subscribe.bind(tab), setEventListener: tab.setEventListener.bind(tab) }
export const onlineManager = { isOnline: (): boolean => net.is(), setOnline: (on: boolean): void => net.put(on), subscribe: net.subscribe.bind(net), setEventListener: net.setEventListener.bind(net) }

// ---- a request, with its new tries and its pauses
export class CancelledError extends Error {
  revert: boolean | undefined
  silent: boolean | undefined
  constructor(options: { revert?: boolean | undefined; silent?: boolean | undefined } = {}) {
    super('CancelledError')
    this.revert = options.revert
    this.silent = options.silent
  }
}
export const isCancelledError = (error: unknown): error is CancelledError => error instanceof CancelledError
interface Job<T> {
  promise: Promise<T>
  cancel: (options?: { revert?: boolean; silent?: boolean }) => void
  /** Without components, a failure is the last one. */
  tryAgain: (yes: boolean) => void
  wake: () => void
}
interface JobOptions<T> {
  run: () => T | Promise<T>
  /** Data that is already on its way, such as from the server. */
  first?: Promise<T> | undefined
  retry: Retry<Any> | undefined
  retryDelay: Delay<Any> | undefined
  mode: NetworkMode | undefined
  allowed?: () => boolean
  failed: (count: number, error: unknown) => void
  paused: () => void
  continued: () => void
  cancelled?: (error: CancelledError) => void
}
const connected = (mode: NetworkMode = 'online') => mode !== 'online' || net.is()
function startJob<T>({ run, first, retry = serverNow() ? 0 : 3, retryDelay = (count: number) => Math.min(1000 * 2 ** count, 30_000), mode, allowed = () => true, failed, paused, continued, cancelled }: JobOptions<T>): Job<T> {
  let done = false
  let again = true
  let check: (() => void) | undefined
  let timer: ReturnType<typeof setTimeout> | undefined
  let stopWait: (() => void) | undefined
  let resolve!: (value: T) => void
  let reject!: (error: unknown) => void
  const promise = new Promise<T>((yes, no) => {
    resolve = yes
    reject = no
  })
  const finish = (end: () => void) => {
    if (done) return
    done = true
    if (timer !== undefined) {
      clearTimeout(timer)
      timer = undefined
    }
    stopWait?.()
    stopWait = undefined
    check?.()
    end()
  }
  const until = async (ready: () => boolean) => {
    if (done || ready()) return
    paused()
    await new Promise<void>((go) => {
      check = () => {
        if (done || ready()) go()
      }
    })
    check = undefined
    if (!done) continued()
  }
  const loop = async () => {
    await until(() => connected(mode) && allowed())
    for (let count = 0; !done; ) {
      try {
        const value = await (count === 0 && first ? first : run())
        return finish(() => resolve(value))
      } catch (error) {
        if (done) return
        const wait = typeof retryDelay === 'function' ? retryDelay(count, error) : retryDelay
        const more = typeof retry === 'function' ? retry(count, error) : retry === true || (retry !== false && count < retry)
        if (!again || !more) return finish(() => reject(error))
        failed(++count, error)
        await new Promise<void>((go) => {
          stopWait = go
          timer = setTimeout(() => {
            timer = undefined
            stopWait = undefined
            go()
          }, wait)
        })
        if (done) return
        await until(() => looking() && (mode === 'always' || net.is()) && allowed())
        if (!again) return finish(() => reject(error))
      }
    }
  }
  // The caller has the job before the function runs.
  void Promise.resolve().then(loop)
  return {
    promise,
    cancel: (options) =>
      finish(() => {
        const error = new CancelledError(options)
        reject(error)
        cancelled?.(error)
      }),
    tryAgain: (yes) => {
      again = yes
    },
    wake: () => check?.(),
  }
}

// ---- a query and its data
type Direction = 'forward' | 'backward'
interface FetchOptions extends RefetchOptions {
  meta?: { fetchMore?: { direction: Direction } } | undefined
  first?: Promise<unknown> | undefined
}
type AnyOptions = QueryObserverOptions<Any, Any, Any, Any, Any> & Partial<InfiniteOptions<Any, Any>> & { suspense?: boolean | undefined; pages?: number | undefined; infinite?: boolean | undefined; ready?: boolean; soon?: boolean }
const firstState = ({ initialData, initialDataUpdatedAt }: Partial<AnyOptions>): QueryState<Any, Any> => {
  const data = typeof initialData === 'function' ? initialData() : initialData
  const has = data !== undefined
  return {
    data,
    dataUpdateCount: 0,
    dataUpdatedAt: has ? ((typeof initialDataUpdatedAt === 'function' ? initialDataUpdatedAt() : initialDataUpdatedAt) ?? Date.now()) : 0,
    error: null,
    errorUpdateCount: 0,
    errorUpdatedAt: 0,
    fetchFailureCount: 0,
    fetchFailureReason: null,
    fetchMeta: null,
    isInvalidated: false,
    status: has ? 'success' : 'pending',
    fetchStatus: 'idle',
  }
}
const asking = (data: unknown, mode: NetworkMode | undefined): Partial<QueryState<Any, Any>> => ({
  fetchFailureCount: 0,
  fetchFailureReason: null,
  fetchStatus: connected(mode) ? 'fetching' : 'paused',
  ...(data === undefined && { error: null, status: 'pending' }),
})
/** What leaves the memory when nobody uses it for some time. */
abstract class Kept {
  gcTime = 0
  #timer: ReturnType<typeof setTimeout> | undefined
  protected abstract unused(): void
  protected keep(time: number | undefined) {
    this.gcTime = Math.max(this.gcTime, time ?? (serverNow() ? Number.POSITIVE_INFINITY : 300_000))
  }
  protected rest() {
    this.stay()
    if (this.gcTime !== Number.POSITIVE_INFINITY) this.#timer = setTimeout(() => this.unused(), this.gcTime)
  }
  protected stay() {
    clearTimeout(this.#timer)
  }
}
export class Query<T = unknown, E = DefaultError, K extends QueryKey = QueryKey> extends Kept {
  readonly queryKey: K
  readonly queryHash: string
  state: QueryState<T, E>
  options: AnyOptions
  observers: QueryObserver<Any, Any>[] = []
  #client: QueryClient
  #first: QueryState<T, E>
  /** Where the data goes back to when the request is cancelled. */
  #before: QueryState<T, E> | undefined
  #job: Job<Any> | undefined
  #promise: Promise<T> | undefined
  #usesSignal = false
  /** The state that the server drew with: without what this page asked for afterwards. */
  drawn: QueryState<T, E>
  constructor(client: QueryClient, options: AnyOptions, state?: QueryState<T, E>) {
    super()
    this.#client = client
    this.queryKey = options.queryKey
    this.queryHash = options.queryHash!
    this.options = options
    this.#first = firstState(options)
    this.state = state ?? this.#first
    this.drawn = this.state
    this.keep(options.gcTime)
    this.rest()
  }
  get meta(): QueryMeta | undefined {
    return this.options.meta
  }
  get promise(): Promise<T> | undefined {
    return this.#job?.promise
  }
  setOptions(options: AnyOptions): void {
    this.options = { ...options, infinite: options.infinite ?? this.options.infinite }
    this.keep(options.gcTime)
    if (this.state.data !== undefined) return
    const first = firstState(options)
    if (first.data === undefined) return
    this.#first = first
    this.setState({ data: first.data, dataUpdatedAt: first.dataUpdatedAt, error: null, isInvalidated: false, status: 'success' })
  }
  setState(change: Partial<QueryState<T, E>>): void {
    this.state = { ...this.state, ...change }
    for (const observer of [...this.observers]) observer.update()
    this.#client.getQueryCache().notify({ type: 'updated', query: this })
  }
  setData(data: T, { updatedAt, manual }: { updatedAt?: number | undefined; manual?: boolean } = {}): T {
    const next = shared(this.state.data, data, this.options) as T
    const change: Partial<QueryState<T, E>> = { data: next, dataUpdatedAt: updatedAt ?? Date.now(), dataUpdateCount: this.state.dataUpdateCount + 1, error: null, isInvalidated: false, status: 'success' }
    // Data written by the code while a request runs is what a cancelled request leaves.
    this.#before = manual ? { ...this.state, ...change } : undefined
    const same = manual && this.drawn === this.state && !this.observers.length
    this.setState(manual ? change : { ...change, fetchStatus: 'idle', fetchFailureCount: 0, fetchFailureReason: null })
    if (same) this.drawn = this.state
    return next
  }
  isActive(): boolean {
    return this.observers.some(({ options }) => valueOf(options.enabled, this) !== false)
  }
  isDisabled(): boolean {
    return this.observers.length ? !this.isActive() : this.options.queryFn === skipToken || !this.isFetched()
  }
  isFetched(): boolean {
    return this.state.dataUpdateCount + this.state.errorUpdateCount > 0
  }
  isStatic(): boolean {
    return this.state.data !== undefined && this.observers.some(({ options }) => valueOf(options.staleTime, this) === 'static')
  }
  isStale(): boolean {
    return this.observers.length ? this.observers.some((observer) => observer.getCurrentResult().isStale) : this.state.data === undefined || this.state.isInvalidated
  }
  isStaleByTime(time: StaleTime = 0): boolean {
    if (this.state.data === undefined) return true
    return time !== 'static' && (this.state.isInvalidated || this.state.dataUpdatedAt + time <= Date.now())
  }
  getObserversCount(): number {
    return this.observers.length
  }
  /** Without data again, while the request that already began goes on. */
  empty(): void {
    this.setState({ ...this.#first, fetchStatus: 'fetching' })
  }
  invalidate(): void {
    if (!this.state.isInvalidated) this.setState({ isInvalidated: true })
  }
  cancel(options?: { revert?: boolean; silent?: boolean }): Promise<void> {
    const promise = this.#job?.promise
    this.#job?.cancel(options)
    return promise ? quiet(promise) : Promise.resolve()
  }
  destroy(): void {
    this.stay()
    void this.cancel({ silent: true })
  }
  reset(): void {
    this.destroy()
    this.setState(this.#first)
  }
  wake(why: 'focus' | 'online'): void {
    void this.observers.find((observer) => observer.wants(why))?.refetch({ cancelRefetch: false })
    this.#job?.wake()
  }
  watch(observer: QueryObserver<Any, Any>): void {
    if (this.observers.includes(observer)) return
    this.observers.push(observer)
    this.stay()
    this.#client.getQueryCache().notify({ type: 'observerAdded', query: this })
  }
  leave(observer: QueryObserver<Any, Any>): void {
    if (!this.observers.includes(observer)) return
    this.observers = this.observers.filter((other) => other !== observer)
    if (!this.observers.length) {
      if (this.#usesSignal || (this.state.fetchStatus === 'paused' && this.state.status === 'pending')) this.#job?.cancel({ revert: true })
      else this.#job?.tryAgain(false)
      this.#rest()
    }
    this.#client.getQueryCache().notify({ type: 'observerRemoved', query: this })
  }
  protected unused(): void {
    if (!this.observers.length && this.state.fetchStatus === 'idle') this.#client.getQueryCache().remove(this)
  }
  #rest() {
    if (!this.observers.length && this.#client.getQueryCache().get(this.queryHash) === (this as unknown)) this.rest()
  }
  fetch(options?: AnyOptions, { cancelRefetch, meta, first }: FetchOptions = {}): Promise<T> {
    if (this.#job && this.#promise) {
      if (this.state.data !== undefined && cancelRefetch) void this.cancel({ silent: true })
      else {
        this.#job.tryAgain(true)
        return this.#promise
      }
    }
    if (options) this.setOptions(options)
    if (!this.options.queryFn) {
      const other = this.observers.find((observer) => observer.options.queryFn)
      if (other) this.setOptions(other.options)
    }
    const { options: own } = this
    const stop = new AbortController()
    this.#usesSignal = false
    const ask = (more?: { pageParam: unknown; direction: Direction }) => {
      const { queryFn } = own
      if (!queryFn || queryFn === skipToken) throw Error("Missing queryFn: '" + this.queryHash + "'")
      const query = this
      return queryFn({
        client: this.#client,
        queryKey: this.queryKey,
        meta: this.meta,
        ...more,
        get signal() {
          query.#usesSignal = true
          return stop.signal
        },
        [stopped]: stop.signal,
      } as never)
    }
    this.#before = this.state
    this.setState({ ...asking(this.state.data, own.networkMode), fetchMeta: meta ?? null } as Partial<QueryState<T, E>>)
    const old = this.state.data as InfiniteData<unknown> | undefined
    const job: Job<T> = startJob<T>({
      run: () => (own.infinite ? (readPages(own, old, meta?.fetchMore?.direction, ask, stop.signal) as Promise<T>) : (ask() as T | Promise<T>)),
      first: first as Promise<T> | undefined,
      retry: own.retry,
      retryDelay: own.retryDelay,
      mode: own.networkMode,
      failed: (fetchFailureCount, error) => this.setState({ fetchFailureCount, fetchFailureReason: error as E }),
      paused: () => this.setState({ fetchStatus: 'paused' }),
      continued: () => this.setState({ fetchStatus: 'fetching' }),
      cancelled: ({ revert }) => {
        if (revert) this.setState({ ...this.#before, fetchStatus: 'idle' } as Partial<QueryState<T, E>>)
        stop.abort()
      },
    })
    this.#job = job
    const { config } = this.#client.getQueryCache()
    const promise = (async (): Promise<T> => {
      try {
        const data = await job.promise
        if (data === undefined) throw Error(this.queryHash + ' data is undefined. The queryFn must return something, such as null.')
        const kept = this.setData(data)
        config.onSuccess?.(kept, this)
        config.onSettled?.(kept, null, this)
        return kept
      } catch (error) {
        if (isCancelledError(error)) {
          if (error.silent) {
            // Another request took the place of this one.
            if (this.#job !== job && this.#promise) return this.#promise
            throw error
          }
          if (error.revert) {
            if (this.state.data === undefined) throw error
            return this.state.data
          }
        }
        this.setState({ error: error as E, errorUpdateCount: this.state.errorUpdateCount + 1, errorUpdatedAt: Date.now(), fetchFailureCount: this.state.fetchFailureCount + 1, fetchFailureReason: error as E, fetchStatus: 'idle', status: 'error', isInvalidated: true })
        config.onError?.(error as Error, this)
        config.onSettled?.(this.state.data, error as Error, this)
        throw error
      } finally {
        if (this.#job === job) {
          this.#job = undefined
          this.#promise = undefined
        }
        this.#rest()
      }
    })()
    this.#promise = promise
    return promise
  }
}
/** The signal of a request, for who reads it without the promise to stop. */
const stopped = Symbol('stopped')
const nextParam = (options: Partial<InfiniteOptions<Any, Any>>, { pages, pageParams }: InfiniteData<unknown>) => (pages.length ? options.getNextPageParam?.(pages.at(-1), pages, pageParams.at(-1), pageParams) : undefined)
const previousParam = (options: Partial<InfiniteOptions<Any, Any>>, { pages, pageParams }: InfiniteData<unknown>) => (pages.length ? options.getPreviousPageParam?.(pages[0], pages, pageParams[0], pageParams) : undefined)
/** One more page, or all of them again. */
async function readPages(options: AnyOptions, old: InfiniteData<unknown> | undefined, direction: Direction | undefined, ask: (more: { pageParam: unknown; direction: Direction }) => unknown, signal: AbortSignal): Promise<InfiniteData<unknown>> {
  const read = async (data: InfiniteData<unknown>, pageParam: unknown, to: Direction): Promise<InfiniteData<unknown>> => {
    signal.throwIfAborted()
    const page = await ask({ pageParam, direction: to })
    const put = (list: unknown[], item: unknown) => {
      const next = to === 'backward' ? [item, ...list] : [...list, item]
      if (!options.maxPages || next.length <= options.maxPages) return next
      return to === 'backward' ? next.slice(0, options.maxPages) : next.slice(-options.maxPages)
    }
    return { pages: put(data.pages, page), pageParams: put(data.pageParams, pageParam) }
  }
  if (direction && old?.pages.length) {
    const param = direction === 'backward' ? previousParam(options, old) : nextParam(options, old)
    return param == null ? old : read(old, param, direction)
  }
  const count = options.pages ?? old?.pages.length ?? 1
  let data = await read({ pages: [], pageParams: [] }, old?.pageParams.length ? old.pageParams[0] : options.initialPageParam, 'forward')
  for (let i = 1; i < count; i++) {
    const param = nextParam(options, data)
    if (param == null) break
    data = await read(data, param, 'forward')
  }
  return data
}

// ---- a component that uses a query
/** What select() gave, to not run it again for the same data. */
interface Chosen {
  from: unknown
  by: unknown
  data: unknown
  error?: unknown
}
export class QueryObserver<T = unknown, E = DefaultError> extends Watched<(result: QueryObserverResult<T, E>) => void> {
  options: AnyOptions
  #client: QueryClient
  #query!: Query<Any, E>
  /** The query when it started here, to know what came after. */
  #start!: QueryState<Any, E>
  #result!: QueryObserverResult<T, E>
  #used = new Set<string>()
  #chosen: Chosen | undefined
  #lastWithData: Query<Any, E> | undefined
  #staleTimer: ReturnType<typeof setTimeout> | undefined
  #interval: ReturnType<typeof setInterval> | undefined
  #every: number | false = false
  constructor(client: QueryClient, options: QueryObserverOptions<Any, E, T, Any, Any>) {
    super()
    this.#client = client
    this.options = client.defaultQueryOptions(options)
    this.#follow()
    this.update()
  }
  getCurrentResult(): QueryObserverResult<T, E> {
    return this.#result
  }
  getCurrentQuery(): Query<Any, E> {
    return this.#query
  }
  refetch = (options: FetchOptions = {}): Promise<QueryObserverResult<T, E>> => this.#fetch({ cancelRefetch: true, ...options }).then(() => (this.update(), this.#result))
  fetchNextPage = (options?: RefetchOptions): Promise<InfiniteQueryObserverResult<T, E>> => this.refetch({ ...options, meta: { fetchMore: { direction: 'forward' } } }) as Promise<InfiniteQueryObserverResult<T, E>>
  fetchPreviousPage = (options?: RefetchOptions): Promise<InfiniteQueryObserverResult<T, E>> => this.refetch({ ...options, meta: { fetchMore: { direction: 'backward' } } }) as Promise<InfiniteQueryObserverResult<T, E>>
  #fetch(options?: FetchOptions): Promise<unknown> {
    this.#follow()
    const promise = this.#query.fetch(this.options, options)
    return options?.throwOnError ? promise : promise.catch(noop)
  }
  #follow() {
    const query = this.#client.getQueryCache().build(this.#client, this.options) as Query<Any, E>
    if (query === this.#query) return
    const before = this.#query as Query<Any, E> | undefined
    this.#query = query
    this.#start = query.state
    if (!this.hasListeners()) return
    before?.leave(this)
    query.watch(this)
  }
  protected override started(): void {
    if (this.listeners.size !== 1) return
    this.#query.watch(this)
    if (mustStart(this.#query, this.options)) void this.#fetch()
    else this.update()
    this.#timers()
  }
  protected override stopped(): void {
    if (!this.hasListeners()) this.destroy()
  }
  destroy(): void {
    this.listeners.clear()
    clearTimeout(this.#staleTimer)
    clearInterval(this.#interval)
    this.#query.leave(this)
  }
  setOptions(given: QueryObserverOptions<Any, E, T, Any, Any>): void {
    const { options: old } = this
    const before = this.#query
    this.options = this.#client.defaultQueryOptions(given)
    this.#follow()
    this.#query.setOptions(this.options)
    const mounted = this.hasListeners()
    if (mounted && mustChange(this.#query, before, this.options, old)) void this.#fetch()
    this.update()
    const same = (name: 'enabled' | 'staleTime') => valueOf(this.options[name] as unknown, this.#query) === valueOf(old[name] as unknown, this.#query)
    if (mounted && (before !== this.#query || !same('enabled') || !same('staleTime') || this.#nextInterval() !== this.#every)) this.#timers()
  }
  #nextInterval(): number | false {
    return valueOf(this.options.refetchInterval, this.#query) || false
  }
  #timers() {
    clearTimeout(this.#staleTimer)
    const enabled = valueOf(this.options.enabled, this.#query) !== false
    const time = valueOf(this.options.staleTime, this.#query)
    if (!serverNow() && enabled && typeof time === 'number' && time !== Number.POSITIVE_INFINITY && !this.#result.isStale) this.#staleTimer = setTimeout(() => this.update(), Math.max(0, this.#result.dataUpdatedAt + time - Date.now()) + 1)
    const every = enabled ? this.#nextInterval() : false
    clearInterval(this.#interval)
    this.#every = every
    if (every && !serverNow())
      this.#interval = setInterval(() => {
        if (this.options.refetchIntervalInBackground || looking()) void this.#fetch()
      }, every)
  }
  wants(why: 'focus' | 'online'): boolean {
    return mayStart(this.#query, this.options, why === 'focus' ? this.options.refetchOnWindowFocus : this.options.refetchOnReconnect)
  }
  /**
   * The result with other options, before they are in use: what a component draws.
   * With `soon` in the options, a request that starts right after the draw already counts.
   */
  peek(given: QueryObserverOptions<Any, E, T, Any, Any>, seen?: (query: Query<Any, E>) => QueryState<Any, E> | undefined): QueryObserverResult<T, E> {
    const options = this.#client.defaultQueryOptions(given) as AnyOptions
    let query = this.#client.getQueryCache().build(this.#client, options) as Query<Any, E>
    if (seen) {
      // The first draw of an island has to be the one of the server, even when the data already arrived for another one.
      const state = seen(query)
      if (state !== query.state) {
        query = new Query<Any, E>(this.#client, options, state)
        query.destroy()
      }
    }
    const result = this.#read(query, options)
    if (!alike(this.#result, result)) this.#result = result
    return this.#result
  }
  /** For Suspense: the data as soon as someone has it. */
  load(given: QueryObserverOptions<Any, E, T, Any, Any>): Promise<unknown> {
    const options = this.#client.defaultQueryOptions(given) as AnyOptions
    const query = this.#client.getQueryCache().build(this.#client, options)
    let stop = noop
    const arrived = new Promise<void>((done) => {
      stop = this.#client.getQueryCache().subscribe(() => {
        if (query.state.data !== undefined) done()
      })
    })
    return Promise.race([query.fetch(options), arrived]).finally(stop)
  }
  /** The component draws again only when something that it reads changes. */
  track<R extends object>(result: R): R {
    return new Proxy(result, {
      get: (target, name) => {
        this.#used.add(name as string)
        return Reflect.get(target, name)
      },
    })
  }
  #read(query: Query<Any, E>, options: AnyOptions): QueryObserverResult<T, E> {
    const soon = options.soon && (this.hasListeners() ? mustChange(query, this.#query, options, this.options) : mustStart(query, options))
    const before = this.#result as QueryObserverResult<T, E> | undefined
    const start = query === this.#query ? this.#start : query.state
    const state = { ...query.state, ...(soon && asking(query.state.data, options.networkMode)) } as QueryState<Any, Any>
    let { data, error, errorUpdatedAt, status } = state
    let isPlaceholderData = false
    if (data === undefined && status === 'pending' && options.placeholderData !== undefined) {
      const { placeholderData } = options
      const guess = typeof placeholderData === 'function' ? placeholderData(this.#lastWithData?.state.data, this.#lastWithData) : placeholderData
      if (guess !== undefined) {
        data = guess
        status = 'success'
        isPlaceholderData = true
      }
    }
    if (options.select && data !== undefined) {
      if (this.#chosen?.from !== data || this.#chosen?.by !== options.select) {
        const chosen: Chosen = { from: data, by: options.select, data: this.#chosen?.data }
        try {
          chosen.data = shared(before?.data, options.select(data), options)
          this.#chosen = chosen
        } catch (failure) {
          this.#chosen = { ...chosen, error: failure }
        }
      }
      const { data: selected, error: failure } = this.#chosen as Chosen
      data = selected
      if (failure) {
        error = failure
        errorUpdatedAt = before?.error === error ? before!.errorUpdatedAt : Date.now()
        status = 'error'
        isPlaceholderData = false
      }
    } else if (isPlaceholderData) data = shared(before?.data, data, options)
    const isFetching = state.fetchStatus === 'fetching'
    const isPending = status === 'pending'
    const isError = status === 'error'
    const result = {
      status,
      fetchStatus: state.fetchStatus,
      isPending,
      isSuccess: status === 'success',
      isError,
      isInitialLoading: isPending && isFetching,
      isLoading: isPending && isFetching,
      data,
      dataUpdatedAt: state.dataUpdatedAt,
      error,
      errorUpdatedAt,
      failureCount: state.fetchFailureCount,
      failureReason: state.fetchFailureReason,
      errorUpdateCount: state.errorUpdateCount,
      isFetched: query.isFetched(),
      isFetchedAfterMount: state.dataUpdateCount > start.dataUpdateCount || state.errorUpdateCount > start.errorUpdateCount,
      isFetching,
      isRefetching: isFetching && !isPending,
      isLoadingError: isError && data === undefined,
      isPaused: state.fetchStatus === 'paused',
      isPlaceholderData,
      isRefetchError: isError && data !== undefined,
      isStale: isOld(query, options),
      refetch: this.refetch,
      isEnabled: valueOf(options.enabled, query) !== false,
    }
    if (!options.infinite) return result as unknown as QueryObserverResult<T, E>
    const direction = state.fetchMeta?.fetchMore?.direction
    const all = query.state.data as InfiniteData<unknown> | undefined
    const at = (to: Direction, yes: boolean) => yes && direction === to
    return {
      ...result,
      fetchNextPage: this.fetchNextPage,
      fetchPreviousPage: this.fetchPreviousPage,
      hasNextPage: !!all && nextParam(options, all) != null,
      hasPreviousPage: !!all && previousParam(options, all) != null,
      isFetchNextPageError: at('forward', isError),
      isFetchingNextPage: at('forward', isFetching),
      isFetchPreviousPageError: at('backward', isError),
      isFetchingPreviousPage: at('backward', isFetching),
      isRefetchError: result.isRefetchError && !direction,
      isRefetching: result.isRefetching && !direction,
    } as unknown as QueryObserverResult<T, E>
  }
  update(): void {
    const before = this.#result as QueryObserverResult<T, E> | undefined
    const next = this.#read(this.#query, this.options)
    if (this.#query.state.data !== undefined) this.#lastWithData = this.#query
    if (alike(before, next)) return
    this.#result = next
    if (before && !this.#changed(before, next)) return
    if (this.hasListeners()) this.#timers()
    for (const listener of [...this.listeners]) later(() => this.listeners.has(listener) && listener(next))
  }
  #changed(before: object, next: object): boolean {
    const rule = this.options.notifyOnChangeProps
    const names = typeof rule === 'function' ? rule() : rule
    if (names === 'all' || (!names && !this.#used.size)) return true
    const differ = (name: string) => !Object.is(before[name as never], next[name as never])
    return (!!this.options.throwOnError && differ('error')) || [...(names ?? this.#used)].some(differ)
  }
}
/** An observer of pages, for code that is not a component. */
export class InfiniteQueryObserver<T = unknown, E = DefaultError> extends QueryObserver<T, E> {
  constructor(client: QueryClient, options: InfiniteQueryObserverOptions<Any, E, T, Any, Any>) {
    super(client, { ...options, infinite: true } as Any)
  }
  override setOptions(options: Any): void {
    super.setOptions({ ...options, infinite: true })
  }
}
const isOld = (query: Query<Any, Any>, options: AnyOptions) => valueOf(options.enabled, query) !== false && query.isStaleByTime(valueOf(options.staleTime, query))
const mayStart = (query: Query<Any, Any>, options: AnyOptions, rule: AnyOptions['refetchOnMount']) => {
  if (valueOf(options.enabled, query) === false || valueOf(options.staleTime, query) === 'static') return false
  const value = valueOf(rule, query)
  return value === 'always' || (value !== false && isOld(query, options))
}
const mustStart = (query: Query<Any, Any>, options: AnyOptions) =>
  query.state.data === undefined ? valueOf(options.enabled, query) !== false && !(query.state.status === 'error' && options.retryOnMount === false) : mayStart(query, options, options.refetchOnMount)
const mustChange = (query: Query<Any, Any>, before: Query<Any, Any>, options: AnyOptions, old: AnyOptions) => (query !== before || valueOf(old.enabled, query) === false) && (!options.suspense || query.state.status !== 'error') && isOld(query, options)

// ---- a change on the server
export type MutationStatus = 'idle' | 'pending' | 'success' | 'error'
export interface MutationFunctionContext {
  client: QueryClient
  meta: QueryMeta | undefined
  mutationKey?: QueryKey | undefined
}
export type MutationFunction<T = unknown, V = unknown> = (variables: V, context: MutationFunctionContext) => Promise<T>
export interface MutateOptions<T = unknown, E = DefaultError, V = void, C = unknown> {
  onSuccess?: ((data: T, variables: V, onMutateResult: C | undefined, context: MutationFunctionContext) => unknown) | undefined
  onError?: ((error: E, variables: V, onMutateResult: C | undefined, context: MutationFunctionContext) => unknown) | undefined
  onSettled?: ((data: T | undefined, error: E | null, variables: V, onMutateResult: C | undefined, context: MutationFunctionContext) => unknown) | undefined
}
export interface MutationOptions<T = unknown, E = DefaultError, V = void, C = unknown> {
  mutationFn?: MutationFunction<T, V> | undefined
  mutationKey?: QueryKey | undefined
  /** Runs before the change. What it returns goes to the other functions, such as the data before, to put it back. */
  onMutate?: ((variables: V, context: MutationFunctionContext) => Promise<C | undefined> | C | undefined) | undefined
  onSuccess?: ((data: T, variables: V, onMutateResult: C, context: MutationFunctionContext) => unknown) | undefined
  onError?: ((error: E, variables: V, onMutateResult: C | undefined, context: MutationFunctionContext) => unknown) | undefined
  onSettled?: ((data: T | undefined, error: E | null, variables: V, onMutateResult: C | undefined, context: MutationFunctionContext) => unknown) | undefined
  /** Default: 0. */
  retry?: Retry<E> | undefined
  retryDelay?: Delay<E> | undefined
  networkMode?: NetworkMode | undefined
  gcTime?: number | undefined
  /** The ones with the same id run one after another. */
  scope?: { id: string } | undefined
  meta?: QueryMeta | undefined
  throwOnError?: boolean | ((error: E) => boolean) | undefined
}
export interface MutationState<T = unknown, E = DefaultError, V = unknown, C = unknown> {
  context: C | undefined
  data: T | undefined
  error: E | null
  failureCount: number
  failureReason: E | null
  isPaused: boolean
  status: MutationStatus
  variables: V | undefined
  submittedAt: number
}
const idle: MutationState<Any, Any, Any, Any> = { context: undefined, data: undefined, error: null, failureCount: 0, failureReason: null, isPaused: false, status: 'idle', variables: undefined, submittedAt: 0 }
export class Mutation<T = unknown, E = DefaultError, V = unknown, C = unknown> extends Kept {
  readonly mutationId: number
  state: MutationState<T, E, V, C>
  options: MutationOptions<T, E, V, C>
  #client: QueryClient
  #observers = new Set<MutationObserver<T, E, V, C>>()
  #job: Job<T> | undefined
  constructor(client: QueryClient, mutationId: number, options: MutationOptions<T, E, V, C>, state: MutationState<T, E, V, C> = idle) {
    super()
    this.#client = client
    this.mutationId = mutationId
    this.options = options
    this.state = state
    this.setOptions(options)
    this.rest()
  }
  get meta(): QueryMeta | undefined {
    return this.options.meta
  }
  setOptions(options: MutationOptions<T, E, V, C>): void {
    this.options = options
    this.keep(options.gcTime)
  }
  watch(observer: MutationObserver<T, E, V, C>): void {
    this.#observers.add(observer)
    this.stay()
  }
  leave(observer: MutationObserver<T, E, V, C>): void {
    if (this.#observers.delete(observer) && !this.#observers.size) this.rest()
  }
  destroy(): void {
    this.stay()
  }
  protected unused(): void {
    if (this.#observers.size) return
    if (this.state.status === 'pending') this.rest()
    else this.#client.getMutationCache().remove(this)
  }
  #set(change: Partial<MutationState<T, E, V, C>>, end?: 'success' | 'error') {
    this.state = { ...this.state, ...change }
    for (const observer of [...this.#observers]) observer.update(end)
    this.#client.getMutationCache().notify({ type: 'updated', mutation: this })
  }
  /** Goes on after a pause. */
  continue(): Promise<unknown> {
    if (!this.#job) return this.state.status === 'pending' ? this.execute(this.state.variables as V) : Promise.resolve()
    this.#job.wake()
    return this.#job.promise
  }
  async execute(variables: V): Promise<T> {
    const cache = this.#client.getMutationCache()
    const { config } = cache
    const about: MutationFunctionContext = { client: this.#client, meta: this.options.meta, mutationKey: this.options.mutationKey }
    const free = () => cache.free(this)
    const ready = () => connected(this.options.networkMode) && free()
    let job: Job<T> | undefined
    try {
      if (this.state.status === 'pending') this.#set({ isPaused: false })
      else {
        this.#set({ ...idle, status: 'pending', variables, isPaused: !ready(), submittedAt: Date.now() })
        await config.onMutate?.(variables, this, about)
        const context = await this.options.onMutate?.(variables, about)
        if (context !== undefined) this.#set({ context })
      }
      if (this.state.isPaused && ready()) this.#set({ isPaused: false })
      job = startJob<T>({
        run: () => {
          if (!this.options.mutationFn) throw Error('No mutationFn found')
          return this.options.mutationFn(variables, about)
        },
        retry: this.options.retry ?? 0,
        retryDelay: this.options.retryDelay,
        mode: this.options.networkMode,
        allowed: free,
        failed: (failureCount, error) => this.#set({ failureCount, failureReason: error as E }),
        paused: () => this.#set({ isPaused: true }),
        continued: () => this.#set({ isPaused: false }),
      })
      this.#job = job
      const data = await job.promise
      const context = this.state.context as C
      await config.onSuccess?.(data, variables, context, this, about)
      await this.options.onSuccess?.(data, variables, context, about)
      await config.onSettled?.(data, null, variables, context, this, about)
      await this.options.onSettled?.(data, null, variables, context, about)
      this.#set({ data, error: null, failureCount: 0, failureReason: null, isPaused: false, status: 'success' }, 'success')
      return data
    } catch (error) {
      const failure = error as E
      const { context } = this.state
      // An error in one of these functions appears in the console, and the others run.
      for (const tell of [
        () => config.onError?.(failure as Error, variables, context, this, about),
        () => this.options.onError?.(failure, variables, context, about),
        () => config.onSettled?.(undefined, failure as Error, variables, context, this, about),
        () => this.options.onSettled?.(undefined, failure, variables, context, about),
      ])
        await apart(tell)
      this.#set({ data: undefined, error: failure, failureCount: this.state.failureCount + 1, failureReason: failure, isPaused: false, status: 'error' }, 'error')
      throw error
    } finally {
      if (this.#job === job) this.#job = undefined
      cache.next(this)
    }
  }
}
const apart = async (run: () => unknown) => {
  try {
    await run()
  } catch (error) {
    void Promise.reject(error)
  }
}
interface MutationBase<E, V, C> {
  context: C | undefined
  failureCount: number
  failureReason: E | null
  isPaused: boolean
  submittedAt: number
  variables: V | undefined
  reset: () => void
}
type Flags<S extends MutationStatus> = { status: S; isIdle: S extends 'idle' ? true : false; isPending: S extends 'pending' ? true : false; isSuccess: S extends 'success' ? true : false; isError: S extends 'error' ? true : false }
export type MutationResult<T = unknown, E = DefaultError, V = unknown, C = unknown> = MutationBase<E, V, C> &
  ((Flags<'idle'> & { data: undefined; error: null; variables: undefined }) | (Flags<'pending'> & { data: undefined; error: null; variables: V }) | (Flags<'success'> & { data: T; error: null; variables: V }) | (Flags<'error'> & { data: undefined; error: E; variables: V }))
export class MutationObserver<T = unknown, E = DefaultError, V = void, C = unknown> extends Watched<(result: MutationResult<T, E, V, C>) => void> {
  options: MutationOptions<T, E, V, C>
  #client: QueryClient
  #mutation: Mutation<T, E, V, C> | undefined
  #result!: MutationResult<T, E, V, C>
  #call: MutateOptions<T, E, V, C> | undefined
  constructor(client: QueryClient, options: MutationOptions<T, E, V, C>) {
    super()
    this.#client = client
    this.options = client.defaultMutationOptions(options)
    this.update()
  }
  getCurrentResult(): MutationResult<T, E, V, C> {
    return this.#result
  }
  setOptions(options: MutationOptions<T, E, V, C>): void {
    const { mutationKey } = this.options
    this.options = this.#client.defaultMutationOptions(options)
    if (mutationKey && this.options.mutationKey && hashKey(mutationKey) !== hashKey(this.options.mutationKey)) this.reset()
    else if (this.#mutation?.state.status === 'pending') this.#mutation.setOptions(this.options)
  }
  protected override started(): void {
    if (this.listeners.size === 1) this.#mutation?.watch(this)
  }
  protected override stopped(): void {
    if (!this.hasListeners()) this.#mutation?.leave(this)
  }
  reset = (): void => {
    this.#mutation?.leave(this)
    this.#mutation = undefined
    this.update()
  }
  mutate = (variables: V, options?: MutateOptions<T, E, V, C>): Promise<T> => {
    this.#call = options
    this.#mutation?.leave(this)
    this.#mutation = this.#client.getMutationCache().build(this.#client, this.options)
    this.#mutation.watch(this)
    return this.#mutation.execute(variables)
  }
  update(end?: 'success' | 'error'): void {
    const state = this.#mutation?.state ?? (idle as MutationState<T, E, V, C>)
    const { status, data, error, variables, context } = state
    const next = { ...state, isPending: status === 'pending', isSuccess: status === 'success', isError: status === 'error', isIdle: status === 'idle', reset: this.reset } as MutationResult<T, E, V, C>
    this.#result = next
    // The functions of the call only run while the component is on the page.
    if (end && this.#call && this.hasListeners()) {
      const call = this.#call
      const about = { client: this.#client, meta: this.options.meta, mutationKey: this.options.mutationKey }
      void apart(() => (end === 'success' ? call.onSuccess?.(data as T, variables as V, context, about) : call.onError?.(error as E, variables as V, context, about)))
      void apart(() => call.onSettled?.(data, error, variables as V, context, about))
    }
    for (const listener of [...this.listeners]) later(() => this.listeners.has(listener) && listener(next))
  }
}

// ---- an answer that arrives in parts
export interface StreamedQueryParams<C, T, K extends QueryKey> {
  streamFn: (context: QueryFunctionContext<K>) => AsyncIterable<C> | Promise<AsyncIterable<C>>
  /** A new request: 'reset' starts empty, 'append' joins to what there is, and 'replace' changes all at the end. Default: 'reset'. */
  refetchMode?: 'append' | 'reset' | 'replace'
  reducer?: (all: T, part: C) => T
  initialValue?: T
}
/** queryFn: streamedQuery({ streamFn: () => chat(question) }): the data has the parts that already arrived. */
export function streamedQuery<C = unknown, T = C[], K extends QueryKey = QueryKey>({ streamFn, refetchMode = 'reset', reducer = (all, part) => [...(all as C[]), part] as T, initialValue = [] as T }: StreamedQueryParams<C, T, K>): QueryFunction<T, K> {
  return async (context) => {
    const { client, queryKey } = context
    const stop = (context as unknown as Record<symbol, AbortSignal | undefined>)[stopped]
    const query = client.getQueryCache().find({ queryKey })
    const again = !!query?.isFetched()
    if (again && refetchMode === 'reset') query?.empty()
    const apart = again && refetchMode === 'replace'
    let all = initialValue
    for await (const part of await streamFn(context as QueryFunctionContext<K>)) {
      if (stop?.aborted) break
      if (apart) all = reducer(all, part)
      else client.setQueryData<T>(queryKey, ((before: T | undefined) => reducer(before === undefined ? initialValue : before, part)) as Any)
    }
    if (apart && !stop?.aborted) client.setQueryData<T>(queryKey, all as Any)
    return (client.getQueryData(queryKey) as T | undefined) ?? initialValue
  }
}
export { streamedQuery as experimental_streamedQuery }

// ---- all the queries and changes
export interface QueryCacheConfig {
  onError?: (error: Error, query: Query<Any, Any, Any>) => void
  onSuccess?: (data: unknown, query: Query<Any, Any, Any>) => void
  onSettled?: (data: unknown, error: Error | null, query: Query<Any, Any, Any>) => void
}
export interface QueryCacheEvent {
  type: 'added' | 'removed' | 'updated' | 'observerAdded' | 'observerRemoved'
  query: Query<Any, Any, Any>
}
export const matchQuery = (filters: QueryFilters, query: Query<Any, Any>) => {
  const { queryKey, exact, type = 'all', stale, fetchStatus, predicate } = filters
  if (queryKey && !(exact ? query.queryHash === (query.options.queryKeyHashFn ?? hashKey)(queryKey) : partialMatchKey(query.queryKey, queryKey))) return false
  if (type !== 'all' && query.isActive() !== (type === 'active')) return false
  if (stale !== undefined && query.isStale() !== stale) return false
  return (!fetchStatus || query.state.fetchStatus === fetchStatus) && (!predicate || predicate(query))
}
export class QueryCache extends Watched<(event: QueryCacheEvent) => void> {
  config: QueryCacheConfig
  #queries = new Map<string, Query<Any, Any>>()
  constructor(config: QueryCacheConfig = {}) {
    super()
    this.config = config
  }
  build(client: QueryClient, given: Any, state?: QueryState<Any, Any>): Query<Any, Any> {
    const options = client.defaultQueryOptions(given) as AnyOptions
    const found = this.#queries.get(options.queryHash!)
    if (found) return found
    const query = new Query<Any, Any>(client, options, state)
    this.#queries.set(query.queryHash, query)
    this.notify({ type: 'added', query })
    return query
  }
  get<T = unknown>(hash: string): Query<T> | undefined {
    return this.#queries.get(hash)
  }
  getAll(): Query<Any, Any>[] {
    return [...this.#queries.values()]
  }
  find<T = unknown>(filters: QueryFilters & { queryKey: QueryKey }): Query<T> | undefined {
    return this.getAll().find((query) => matchQuery({ exact: true, ...filters }, query))
  }
  findAll(filters: QueryFilters = {}): Query<Any, Any>[] {
    return this.getAll().filter((query) => matchQuery(filters, query))
  }
  remove(query: Query<Any, Any, Any>): void {
    if (this.#queries.get(query.queryHash) !== query) return
    query.destroy()
    this.#queries.delete(query.queryHash)
    this.notify({ type: 'removed', query })
  }
  clear(): void {
    for (const query of this.getAll()) this.remove(query)
  }
  notify(event: QueryCacheEvent): void {
    for (const listener of [...this.listeners]) listener(event)
  }
}
export interface MutationFilters {
  mutationKey?: QueryKey | undefined
  exact?: boolean | undefined
  status?: MutationStatus | undefined
  predicate?: ((mutation: Mutation<Any, Any, Any, Any>) => boolean) | undefined
}
export interface MutationCacheConfig {
  onMutate?: (variables: unknown, mutation: Mutation<Any, Any, Any, Any>, context: MutationFunctionContext) => unknown
  onSuccess?: (data: unknown, variables: unknown, onMutateResult: unknown, mutation: Mutation<Any, Any, Any, Any>, context: MutationFunctionContext) => unknown
  onError?: (error: Error, variables: unknown, onMutateResult: unknown, mutation: Mutation<Any, Any, Any, Any>, context: MutationFunctionContext) => unknown
  onSettled?: (data: unknown, error: Error | null, variables: unknown, onMutateResult: unknown, mutation: Mutation<Any, Any, Any, Any>, context: MutationFunctionContext) => unknown
}
export interface MutationCacheEvent {
  type: 'added' | 'removed' | 'updated'
  mutation: Mutation<Any, Any, Any, Any>
}
export const matchMutation = ({ mutationKey, exact, status, predicate }: MutationFilters, mutation: Mutation<Any, Any, Any, Any>) => {
  const { options, state } = mutation
  if (mutationKey && !(options.mutationKey && (exact ? hashKey(options.mutationKey) === hashKey(mutationKey) : partialMatchKey(options.mutationKey, mutationKey)))) return false
  return (!status || state.status === status) && (!predicate || predicate(mutation))
}
export class MutationCache extends Watched<(event: MutationCacheEvent) => void> {
  config: MutationCacheConfig
  #all = new Set<Mutation<Any, Any, Any, Any>>()
  #count = 0
  constructor(config: MutationCacheConfig = {}) {
    super()
    this.config = config
  }
  build<T, E, V, C>(client: QueryClient, options: MutationOptions<T, E, V, C>, state?: MutationState<T, E, V, C>): Mutation<T, E, V, C> {
    const mutation = new Mutation<T, E, V, C>(client, ++this.#count, client.defaultMutationOptions(options), state)
    this.#all.add(mutation)
    this.notify({ type: 'added', mutation })
    return mutation
  }
  getAll(): Mutation<Any, Any, Any, Any>[] {
    return [...this.#all]
  }
  find(filters: MutationFilters): Mutation<Any, Any, Any, Any> | undefined {
    return this.getAll().find((mutation) => matchMutation({ exact: true, ...filters }, mutation))
  }
  findAll(filters: MutationFilters = {}): Mutation<Any, Any, Any, Any>[] {
    return this.getAll().filter((mutation) => matchMutation(filters, mutation))
  }
  remove(mutation: Mutation<Any, Any, Any, Any>): void {
    if (!this.#all.delete(mutation)) return
    mutation.destroy()
    this.notify({ type: 'removed', mutation })
  }
  clear(): void {
    for (const mutation of this.getAll()) this.remove(mutation)
  }
  /** Whether no other one of the same scope came first. */
  free(mutation: Mutation<Any, Any, Any, Any>): boolean {
    const { scope } = mutation.options
    if (!scope) return true
    const first = this.getAll().find((other) => other.options.scope?.id === scope.id && other.state.status === 'pending')
    return !first || first === mutation
  }
  next(mutation: Mutation<Any, Any, Any, Any>): void {
    const { scope } = mutation.options
    if (scope) void quiet(this.getAll().find((other) => other !== mutation && other.options.scope?.id === scope.id && other.state.isPaused)?.continue() ?? Promise.resolve())
  }
  resumePausedMutations(): Promise<unknown> {
    return Promise.all(this.getAll().filter(({ state }) => state.isPaused).map((mutation) => quiet(mutation.continue())))
  }
  notify(event: MutationCacheEvent): void {
    for (const listener of [...this.listeners]) listener(event)
  }
}
export interface DefaultOptions {
  queries?: Partial<Omit<QueryObserverOptions<Any, Any, Any, Any, Any>, 'queryKey'>>
  mutations?: MutationOptions<Any, Any, Any, Any>
  dehydrate?: DehydrateOptions
  hydrate?: NonNullable<HydrateOptions['defaultOptions']>
}
export interface QueryClientConfig {
  queryCache?: QueryCache
  mutationCache?: MutationCache
  defaultOptions?: DefaultOptions
}
export type Updater<T> = T | undefined | ((before: T | undefined) => T | undefined)
export class QueryClient {
  #queries: QueryCache
  #mutations: MutationCache
  #defaults: DefaultOptions
  #ofQueries = new Map<string, [QueryKey, object]>()
  #ofMutations = new Map<string, [QueryKey, object]>()
  #mounted = 0
  #stop: (() => void)[] = []
  constructor({ queryCache, mutationCache, defaultOptions = {} }: QueryClientConfig = {}) {
    this.#queries = queryCache ?? new QueryCache()
    this.#mutations = mutationCache ?? new MutationCache()
    this.#defaults = defaultOptions
  }
  /** Follows the connection and the tab, until unmount(). */
  mount(): void {
    const wake = (why: 'focus' | 'online') => (on: boolean) => {
      if (on) void this.wake(why)
    }
    if (this.#mounted++ === 0) this.#stop = [tab.subscribe(wake('focus')), net.subscribe(wake('online'))]
  }
  unmount(): void {
    if (this.#mounted === 0) return
    if (--this.#mounted === 0) {
      for (const stop of this.#stop) stop()
      this.#stop = []
    }
  }
  async wake(why: 'focus' | 'online'): Promise<void> {
    if (net.is()) await this.#mutations.resumePausedMutations()
    for (const query of this.#queries.getAll()) query.wake(why)
  }
  getQueryCache(): QueryCache {
    return this.#queries
  }
  getMutationCache(): MutationCache {
    return this.#mutations
  }
  isFetching(filters?: QueryFilters): number {
    return this.#queries.findAll({ ...filters, fetchStatus: 'fetching' }).length
  }
  isMutating(filters?: MutationFilters): number {
    return this.#mutations.findAll({ ...filters, status: 'pending' }).length
  }
  #find(queryKey: QueryKey): Query<Any, Any> | undefined {
    return this.#queries.get(this.defaultQueryOptions({ queryKey }).queryHash!)
  }
  getQueryData<T = unknown, K extends QueryKey = QueryKey>(queryKey: K): Known<K, T> | undefined {
    return this.#find(queryKey)?.state.data
  }
  getQueryState<T = unknown, E = DefaultError, K extends QueryKey = QueryKey>(queryKey: K): QueryState<Known<K, T>, E> | undefined {
    return this.#find(queryKey)?.state
  }
  getQueriesData<T = unknown>(filters: QueryFilters): [QueryKey, T | undefined][] {
    return this.#queries.findAll(filters).map(({ queryKey, state }) => [queryKey, state.data])
  }
  setQueryData<T = unknown, K extends QueryKey = QueryKey>(queryKey: K, change: Updater<NoInfer<Known<K, T>>>, options?: { updatedAt?: number }): Known<K, T> | undefined {
    const data = typeof change === 'function' ? (change as (before: unknown) => Known<K, T> | undefined)(this.#find(queryKey)?.state.data) : change
    return data === undefined ? undefined : this.#queries.build(this, { queryKey }).setData(data, { ...options, manual: true })
  }
  setQueriesData<T = unknown>(filters: QueryFilters, change: Updater<T>, options?: { updatedAt?: number }): [QueryKey, T | undefined][] {
    return this.#queries.findAll(filters).map(({ queryKey }) => [queryKey, this.setQueryData(queryKey, change as Any, options) as T | undefined])
  }
  removeQueries(filters?: QueryFilters): void {
    for (const query of this.#queries.findAll(filters)) this.#queries.remove(query)
  }
  resetQueries(filters?: QueryFilters, options?: RefetchOptions): Promise<void> {
    const all = new Set(this.#queries.findAll(filters))
    for (const query of all) query.reset()
    return this.refetchQueries({ type: 'active', predicate: (query) => all.has(query) }, options)
  }
  async cancelQueries(filters?: QueryFilters, options?: { revert?: boolean; silent?: boolean }): Promise<void> {
    await Promise.all(this.#queries.findAll(filters).map((query) => query.cancel({ revert: true, ...options })))
  }
  /** The data is old: the queries on the page ask for it again now, and the others when they are used. */
  invalidateQueries(filters: InvalidateQueryFilters = {}, options?: RefetchOptions): Promise<void> {
    const { refetchType, ...rest } = filters
    for (const query of this.#queries.findAll(rest)) query.invalidate()
    if (refetchType === 'none') return Promise.resolve()
    return this.refetchQueries({ ...rest, type: refetchType ?? rest.type ?? 'active' }, options)
  }
  async refetchQueries(filters?: QueryFilters, options: RefetchOptions = {}): Promise<void> {
    await Promise.all(
      this.#queries
        .findAll(filters)
        .filter((query) => !query.isDisabled() && !query.isStatic())
        .map((query) => {
          const promise = query.fetch(undefined, { cancelRefetch: true, ...options })
          const waits = query.state.fetchStatus === 'paused'
          const safe = options.throwOnError && !waits ? promise : promise.catch(noop)
          return waits ? undefined : safe
        }),
    )
  }
  /** The data, from the cache while it is new. */
  fetchQuery<F = unknown, E = DefaultError, T = F, K extends QueryKey = QueryKey, P = never>(options: FetchQueryOptions<F, E, T, K, P>): Promise<F> {
    const all = this.defaultQueryOptions({ ...options, retry: options.retry ?? this.defaultQueryOptions(options).retry ?? false }) as AnyOptions
    const query = this.#queries.build(this, all)
    return query.isStaleByTime(valueOf(all.staleTime, query)) ? query.fetch(all) : Promise.resolve(query.state.data)
  }
  /** The same as fetchQuery, with the select() of the options. */
  async query<F = unknown, E = DefaultError, T = F, K extends QueryKey = QueryKey, P = never>(options: FetchQueryOptions<F, E, T, K, P>): Promise<T> {
    const data = await this.fetchQuery(options)
    return options.select ? options.select(data) : (data as unknown as T)
  }
  prefetchQuery<F = unknown, E = DefaultError, T = F, K extends QueryKey = QueryKey>(options: FetchQueryOptions<F, E, T, K>): Promise<void> {
    return quiet(this.fetchQuery(options))
  }
  /** The data of the cache, even if it is old, or the one of a new request. */
  ensureQueryData<F = unknown, E = DefaultError, T = F, K extends QueryKey = QueryKey>(options: FetchQueryOptions<F, E, T, K> & { revalidateIfStale?: boolean }): Promise<F> {
    const data = this.getQueryData(options.queryKey)
    if (data === undefined) return this.fetchQuery(options)
    if (options.revalidateIfStale) void this.prefetchQuery(options)
    return Promise.resolve(data as F)
  }
  fetchInfiniteQuery<F = unknown, E = DefaultError, K extends QueryKey = QueryKey, P = unknown>(options: FetchInfiniteQueryOptions<F, E, K, P>): Promise<InfiniteData<F, P>> {
    return this.fetchQuery({ ...options, infinite: true } as Any) as Promise<InfiniteData<F, P>>
  }
  prefetchInfiniteQuery<F = unknown, E = DefaultError, K extends QueryKey = QueryKey, P = unknown>(options: FetchInfiniteQueryOptions<F, E, K, P>): Promise<void> {
    return quiet(this.fetchInfiniteQuery(options))
  }
  ensureInfiniteQueryData<F = unknown, E = DefaultError, K extends QueryKey = QueryKey, P = unknown>(options: FetchInfiniteQueryOptions<F, E, K, P>): Promise<InfiniteData<F, P>> {
    return this.ensureQueryData({ ...options, infinite: true } as Any) as Promise<InfiniteData<F, P>>
  }
  resumePausedMutations(): Promise<unknown> {
    return net.is() ? this.#mutations.resumePausedMutations() : Promise.resolve()
  }
  getDefaultOptions(): DefaultOptions {
    return this.#defaults
  }
  setDefaultOptions(options: DefaultOptions): void {
    this.#defaults = options
  }
  setQueryDefaults(queryKey: QueryKey, options: Partial<QueryObserverOptions<Any, Any, Any, Any>>): void {
    this.#ofQueries.set(hashKey(queryKey), [queryKey, options])
  }
  getQueryDefaults(queryKey: QueryKey): Partial<QueryObserverOptions<Any, Any, Any, Any>> {
    return Object.assign({}, ...[...this.#ofQueries.values()].filter(([key]) => partialMatchKey(queryKey, key)).map(([, options]) => options))
  }
  setMutationDefaults(mutationKey: QueryKey, options: MutationOptions<Any, Any, Any, Any>): void {
    this.#ofMutations.set(hashKey(mutationKey), [mutationKey, options])
  }
  getMutationDefaults(mutationKey: QueryKey): MutationOptions<Any, Any, Any, Any> {
    return Object.assign({}, ...[...this.#ofMutations.values()].filter(([key]) => partialMatchKey(mutationKey, key)).map(([, options]) => options))
  }
  defaultQueryOptions(given: Any): Any {
    if (given.ready) return given
    const options: AnyOptions = { ...this.#defaults.queries, ...this.getQueryDefaults(given.queryKey), ...given, ready: true }
    options.queryHash ??= (options.queryKeyHashFn ?? hashKey)(options.queryKey)
    options.refetchOnReconnect ??= options.networkMode !== 'always'
    if (options.queryFn === skipToken) options.enabled = false
    return options
  }
  defaultMutationOptions<T, E, V, C>(options: MutationOptions<T, E, V, C>): MutationOptions<T, E, V, C> {
    return { ...this.#defaults.mutations, ...(options.mutationKey && this.getMutationDefaults(options.mutationKey)), ...options }
  }
  clear(): void {
    this.#queries.clear()
    this.#mutations.clear()
  }
}

// ---- from the server to the browser
export interface DehydratedState {
  mutations: { mutationKey?: QueryKey | undefined; state: MutationState<Any, Any, Any, Any>; meta?: QueryMeta | undefined; scope?: { id: string } | undefined }[]
  queries: { queryKey: QueryKey; queryHash: string; state: QueryState<Any, Any>; dehydratedAt?: number; meta?: QueryMeta | undefined; promise?: Promise<unknown> | undefined; queryType?: 'infinite' }[]
}
export interface DehydrateOptions {
  serializeData?: (data: Any) => Any
  shouldDehydrateMutation?: (mutation: Mutation<Any, Any, Any, Any>) => boolean
  shouldDehydrateQuery?: (query: Query<Any, Any>) => boolean
  shouldRedactErrors?: (error: unknown) => boolean
}
export interface HydrateOptions {
  defaultOptions?: { deserializeData?: (data: Any) => Any; queries?: Partial<QueryObserverOptions<Any, Any, Any, Any>>; mutations?: MutationOptions<Any, Any, Any, Any> }
}
export const defaultShouldDehydrateQuery = (query: Query<Any, Any>): boolean => query.state.status === 'success'
export const defaultShouldDehydrateMutation = (mutation: Mutation<Any, Any, Any, Any>): boolean => mutation.state.isPaused
/** The data of a client, to send to another one. */
export function dehydrate(client: QueryClient, options: DehydrateOptions = {}): DehydratedState {
  const { serializeData = (data: unknown) => data, shouldDehydrateQuery = defaultShouldDehydrateQuery, shouldDehydrateMutation = defaultShouldDehydrateMutation, shouldRedactErrors = () => true } = { ...client.getDefaultOptions().dehydrate, ...options }
  return {
    mutations: client
      .getMutationCache()
      .getAll()
      .filter(shouldDehydrateMutation)
      .map(({ options: { mutationKey, scope, meta }, state }) => ({ mutationKey, state, ...(scope && { scope }), ...(meta && { meta }) })),
    queries: client
      .getQueryCache()
      .getAll()
      .filter(shouldDehydrateQuery)
      .map((query) => {
        const { queryKey, queryHash, state, meta } = query
        const promise =
          state.status === 'pending' &&
          query.promise?.then(serializeData).catch((error) => {
            // The message of an error of the server may have what the visitor must not see.
            throw shouldRedactErrors(error) ? Error('redacted') : error
          })
        if (promise) promise.catch(noop)
        return { dehydratedAt: Date.now(), state: state.data === undefined ? state : { ...state, data: serializeData(state.data) }, queryKey, queryHash, ...(promise && { promise }), ...(meta && { meta }), ...(query.options.infinite && { queryType: 'infinite' as const }) }
      }),
  }
}
export function hydrate(client: QueryClient, state: unknown, options: HydrateOptions = {}): void {
  if (typeof state !== 'object' || !state) return
  const { queries = [], mutations = [] } = state as Partial<DehydratedState>
  const given = { ...client.getDefaultOptions().hydrate, ...options.defaultOptions }
  const read = given.deserializeData ?? ((data: unknown) => data)
  for (const { state: saved, ...rest } of mutations) client.getMutationCache().build(client, { ...given.mutations, ...rest }, saved)
  for (const { queryKey, queryHash, state: saved, meta, promise, dehydratedAt = 0, queryType } of queries) {
    const cache = client.getQueryCache()
    const found = cache.get(queryHash) as Query<Any, Any> | undefined
    const data = saved.data === undefined ? undefined : read(saved.data)
    if (found && saved.dataUpdatedAt > found.state.dataUpdatedAt) {
      const { fetchStatus: _status, ...rest } = saved
      found.setState({ ...rest, data })
      found.drawn = found.state
    }
    const busy = found && (found.state.status === 'pending' || found.state.fetchStatus === 'fetching')
    const query = found ?? cache.build(client, { ...given.queries, queryKey, queryHash, meta, ...(queryType && { infinite: true }) }, { ...saved, data, fetchStatus: 'idle' })
    if (promise && !busy && dehydratedAt > query.state.dataUpdatedAt) void quiet(query.fetch(undefined, { first: Promise.resolve(promise).then(read) }))
  }
}

// ---- for components of Tessurix
const slot = Symbol.for('tessurix.query')
/** The client of the page. All the islands share it. */
export function queryClient(config?: QueryClientConfig): QueryClient {
  // On the server each island has its own, so nothing passes from one visitor to another.
  if (onServer) return new QueryClient(config)
  const place = globalThis as { [slot]?: QueryClient }
  if (!place[slot]) {
    place[slot] = new QueryClient(config)
    place[slot].mount()
  } else if (config?.defaultOptions) place[slot].setDefaultOptions(config.defaultOptions)
  return place[slot]
}
type Given<O> = O | (() => O)
/** Follows an observer in a signal. The options may read signals, and a new key asks for new data. */
function observed<R>(given: Given<Any>, client: QueryClient, extra: object): Readable<R> {
  const read = () => ({ ...(typeof given === 'function' ? given() : given), ...extra, soon: true })
  const observer = new QueryObserver<Any, Any>(client, read())
  const state = signal(observer.peek(read()) as R)
  effect(() => observer.subscribe((result) => state.set(result as R)))
  effect(() => {
    observer.setOptions(read())
    state.set(observer.getCurrentResult() as R)
  })
  return state
}
/** The data of a query as a signal: const tarefas = useQuery({ queryKey: ['tarefas'], queryFn }). */
export function useQuery<F = unknown, E = DefaultError, T = F, K extends QueryKey = QueryKey>(options: Given<QueryObserverOptions<F, E, T, K>>, client = queryClient()): Readable<QueryObserverResult<T, E>> {
  return observed(options, client, {})
}
/** Pages that join one another, for "load more" and endless lists. */
export function useInfiniteQuery<F, E = DefaultError, T = InfiniteData<F>, K extends QueryKey = QueryKey, P = unknown>(options: Given<InfiniteQueryObserverOptions<F, E, T, K, P>>, client = queryClient()): Readable<InfiniteQueryObserverResult<T, E>> {
  return observed(options, client, { infinite: true })
}
/** A change on the server: const salva = useMutation({ mutationFn }), and then salva.mutate(tarefa). */
export function useMutation<T = unknown, E = DefaultError, V = void, C = unknown>(options: MutationOptions<T, E, V, C>, client = queryClient()): { state: Readable<MutationResult<T, E, V, C>>; mutate: (variables: V, options?: MutateOptions<T, E, V, C>) => void; mutateAsync: (variables: V, options?: MutateOptions<T, E, V, C>) => Promise<T>; reset: () => void } {
  const observer = new MutationObserver<T, E, V, C>(client, options)
  const state = signal(observer.getCurrentResult())
  effect(() => observer.subscribe((result) => state.set(result)))
  return { state, mutate: (variables, more) => void quiet(observer.mutate(variables, more)), mutateAsync: observer.mutate, reset: observer.reset }
}
/** How many requests are running, for a sign of the whole page. */
export function useIsFetching(filters?: QueryFilters, client = queryClient()): Readable<number> {
  const count = signal(0)
  effect(() => {
    const read = () => count.set(client.isFetching(filters))
    read()
    return client.getQueryCache().subscribe(() => later(read))
  })
  return count
}

// ---- names of types that projects use
export type MutationKey = QueryKey
export type MutationMeta = QueryMeta
export type MutationScope = { id: string }
export type ThrowOnError<F = unknown, E = DefaultError> = boolean | ((error: E, query: Query<F, E>) => boolean)
export type StaleTimeFunction<F = unknown, E = DefaultError> = OfQuery<StaleTime, F, E>
export type InitialDataFunction<T> = () => T | undefined
export type PlaceholderDataFunction<F = unknown, E = DefaultError> = (before: F | undefined, query: Query<F, E> | undefined) => F | undefined
export type GetNextPageParamFunction<P, F = unknown> = InfiniteOptions<F, P>['getNextPageParam']
export type GetPreviousPageParamFunction<P, F = unknown> = NonNullable<InfiniteOptions<F, P>['getPreviousPageParam']>
export type QueryKeyHashFunction<K extends QueryKey = QueryKey> = (key: K) => string
export type QueryOptions<F = unknown, E = DefaultError, T = F, K extends QueryKey = QueryKey, P = never> = Partial<FetchQueryOptions<F, E, T, K, P>>
export type EnsureQueryDataOptions<F = unknown, E = DefaultError, T = F, K extends QueryKey = QueryKey> = FetchQueryOptions<F, E, T, K> & { revalidateIfStale?: boolean }
export type RefetchQueryFilters = QueryFilters
export type MutateFunction<T = unknown, E = DefaultError, V = void, C = unknown> = MutationObserver<T, E, V, C>['mutate']
export type MutationObserverOptions<T = unknown, E = DefaultError, V = void, C = unknown> = MutationOptions<T, E, V, C>
export type MutationObserverResult<T = unknown, E = DefaultError, V = void, C = unknown> = MutationResult<T, E, V, C>
export type QueryObserverSuccessResult<T = unknown, E = DefaultError> = Extract<QueryObserverResult<T, E>, { status: 'success' }>
export type QueryObserverPendingResult<T = unknown, E = DefaultError> = Extract<QueryObserverResult<T, E>, { status: 'pending' }>
export type QueryCacheNotifyEvent = QueryCacheEvent
export type MutationCacheNotifyEvent = MutationCacheEvent
export type NonUndefinedGuard<T> = T extends undefined ? never : T
export type InferDataFromTag<F, K> = K extends { [tag]: infer T } ? T : F
export { shouldThrow as shouldThrowError }
