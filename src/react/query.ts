import { type Context, createContext, createElement, type ReactNode, useCallback, useContext, useEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react'
import {
  type DataTag,
  type DefaultError,
  type DefinedInfiniteQueryObserverResult,
  type DefinedQueryObserverResult,
  type DehydratedState,
  type QueryState,
  type FetchInfiniteQueryOptions,
  type FetchQueryOptions,
  type HydrateOptions,
  hydrate,
  type InfiniteData,
  type InfiniteQueryObserverOptions,
  type InfiniteQueryObserverResult,
  isServer,
  later,
  type MutateOptions,
  type Mutation,
  type MutationFilters,
  MutationObserver,
  type MutationOptions,
  type MutationResult,
  type MutationState,
  noop,
  type Query,
  type QueryClient,
  type QueryFilters,
  type QueryFunction,
  type QueryKey,
  QueryObserver,
  type QueryObserverOptions,
  type QueryObserverResult,
  queryClient,
  replaceEqualDeep,
  type SkipToken,
  shouldThrow,
  type StaleTime,
} from '../query.js'

export * from '../query.js'

// biome-ignore lint/suspicious/noExplicitAny: queries of many types share the same code
type Any = any
// ---- the client
export const QueryClientContext: Context<QueryClient | undefined> = createContext<QueryClient | undefined>(undefined)
export interface QueryClientProviderProps {
  client: QueryClient
  children?: ReactNode
}
export function QueryClientProvider({ client, children }: QueryClientProviderProps): ReactNode {
  useEffect(() => {
    client.mount()
    return () => client.unmount()
  }, [client])
  return createElement(QueryClientContext.Provider, { value: client }, children)
}
/** The client of the provider. In the browser, without one, the islands share the client of the page. */
export function useQueryClient(client?: QueryClient): QueryClient {
  const near = useContext(QueryClientContext)
  const found = client ?? near
  if (found) return found
  if (isServer) throw Error('No QueryClient set, use QueryClientProvider to set one')
  return queryClient()
}
const Restoring = createContext(false)
export const IsRestoringProvider = Restoring.Provider
export const useIsRestoring = (): boolean => useContext(Restoring)

// ---- trying again after an error boundary
export interface QueryErrorResetBoundaryValue {
  clearReset: () => void
  isReset: () => boolean
  reset: () => void
}
const resetValue = (): QueryErrorResetBoundaryValue => {
  let yes = false
  return {
    clearReset: () => {
      yes = false
    },
    isReset: () => yes,
    reset: () => {
      yes = true
    },
  }
}
const Reset = createContext(resetValue())
export const useQueryErrorResetBoundary = (): QueryErrorResetBoundaryValue => useContext(Reset)
export interface QueryErrorResetBoundaryProps {
  children: ReactNode | ((value: QueryErrorResetBoundaryValue) => ReactNode)
}
export function QueryErrorResetBoundary({ children }: QueryErrorResetBoundaryProps): ReactNode {
  const [value] = useState(resetValue)
  return createElement(Reset.Provider, { value }, typeof children === 'function' ? children(value) : children)
}

// ---- types with the names that React projects know
export interface UseBaseQueryOptions<F = unknown, E = DefaultError, T = F, K extends QueryKey = QueryKey> extends QueryObserverOptions<F, E, T, K> {
  /** false: the component draws what the cache has, and does not follow it. */
  subscribed?: boolean | undefined
}
export type UseQueryOptions<F = unknown, E = DefaultError, T = F, K extends QueryKey = QueryKey> = UseBaseQueryOptions<F, E, T, K>
export type UseQueryResult<T = unknown, E = DefaultError> = QueryObserverResult<T, E>
export type UseBaseQueryResult<T = unknown, E = DefaultError> = QueryObserverResult<T, E>
export type DefinedUseQueryResult<T = unknown, E = DefaultError> = DefinedQueryObserverResult<T, E>
export type DefinedInitialDataOptions<F = unknown, E = DefaultError, T = F, K extends QueryKey = QueryKey> = Omit<UseQueryOptions<F, E, T, K>, 'queryFn' | 'initialData'> & { queryFn?: QueryFunction<F, K>; initialData: NonUndefined<F> | (() => NonUndefined<F>) }
export type UndefinedInitialDataOptions<F = unknown, E = DefaultError, T = F, K extends QueryKey = QueryKey> = UseQueryOptions<F, E, T, K>
type NonUndefined<T> = T extends undefined ? never : T
export type UseSuspenseQueryOptions<F = unknown, E = DefaultError, T = F, K extends QueryKey = QueryKey> = Omit<UseQueryOptions<F, E, T, K>, 'queryFn' | 'enabled' | 'throwOnError' | 'placeholderData'> & { queryFn?: QueryFunction<F, K> | undefined }
type Suspended<R> = R extends unknown ? Omit<R, 'isPlaceholderData' | 'promise'> : never
export type UseSuspenseQueryResult<T = unknown, E = DefaultError> = Suspended<DefinedQueryObserverResult<T, E>>
export interface UseInfiniteQueryOptions<F = unknown, E = DefaultError, T = InfiniteData<F>, K extends QueryKey = QueryKey, P = unknown> extends InfiniteQueryObserverOptions<F, E, T, K, P> {
  subscribed?: boolean | undefined
}
export type UseInfiniteQueryResult<T = unknown, E = DefaultError> = InfiniteQueryObserverResult<T, E>
export type DefinedUseInfiniteQueryResult<T = unknown, E = DefaultError> = DefinedInfiniteQueryObserverResult<T, E>
export type UseSuspenseInfiniteQueryOptions<F = unknown, E = DefaultError, T = InfiniteData<F>, K extends QueryKey = QueryKey, P = unknown> = Omit<UseInfiniteQueryOptions<F, E, T, K, P>, 'queryFn' | 'enabled' | 'throwOnError' | 'placeholderData'> & { queryFn?: QueryFunction<F, K, P> | undefined }
export type UseSuspenseInfiniteQueryResult<T = unknown, E = DefaultError> = Suspended<DefinedInfiniteQueryObserverResult<T, E>>
export type UsePrefetchQueryOptions<F = unknown, E = DefaultError, T = F, K extends QueryKey = QueryKey> = FetchQueryOptions<F, E, T, K>
export type UseMutationOptions<T = unknown, E = DefaultError, V = void, C = unknown> = MutationOptions<T, E, V, C>
export type UseMutateFunction<T = unknown, E = DefaultError, V = void, C = unknown> = (...values: undefined extends V ? [variables?: V, options?: MutateOptions<T, E, V, C>] : [variables: V, options?: MutateOptions<T, E, V, C>]) => void
export type UseMutateAsyncFunction<T = unknown, E = DefaultError, V = void, C = unknown> = (...values: undefined extends V ? [variables?: V, options?: MutateOptions<T, E, V, C>] : [variables: V, options?: MutateOptions<T, E, V, C>]) => Promise<T>
export type UseMutationResult<T = unknown, E = DefaultError, V = unknown, C = unknown> = MutationResult<T, E, V, C> & { mutate: UseMutateFunction<T, E, V, C>; mutateAsync: UseMutateAsyncFunction<T, E, V, C> }

// ---- queries
interface Ready extends QueryObserverOptions<Any, Any, Any, Any, Any> {
  queryHash: string
  suspense?: boolean
  soon?: boolean
}
/** The options that a component uses in this draw. */
function useReady(client: QueryClient, given: object[], subscribed = true): { all: Ready[]; follow: boolean; reset: QueryErrorResetBoundaryValue } {
  const reset = useQueryErrorResetBoundary()
  const follow = !useIsRestoring() && subscribed
  useEffect(() => reset.clearReset(), [reset])
  const all = given.map((one) => {
    const options: Ready = client.defaultQueryOptions(one)
    options.soon = follow
    if (options.suspense) {
      // The data must still be new when the component comes back from the wait.
      const { staleTime } = options
      const least = (time: StaleTime = 0) => (time === 'static' ? time : Math.max(time, 1000))
      options.staleTime = typeof staleTime === 'function' ? (query: Query<Any, Any>) => least(staleTime(query)) : least(staleTime)
      if (options.gcTime !== undefined) options.gcTime = Math.max(options.gcTime, 1000)
    }
    const query = client.getQueryCache().get(options.queryHash)
    const throws = query?.state.status === 'error' ? shouldThrow(options.throwOnError, query.state.error, query) : !!options.throwOnError
    // A component that comes back with the error does not ask again, unless the visitor asked to.
    if ((options.suspense || throws) && !reset.isReset()) options.retryOnMount = false
    return options
  })
  return { all, follow, reset }
}

/** What each <HydrationBoundary> brought from the server. */
const Sent = createContext<ReadonlyMap<string, () => QueryState<Any, Any>> | undefined>(undefined)
// After the first page, the client has data that the server did not have when it drew.
let moved = false
if (typeof document !== 'undefined') document.addEventListener('tessurix:route', () => (moved = true), { once: true })
/** During the hydration: the state that the server had for a query. */
function useSeen(): ((query: Query<Any, Any>) => QueryState<Any, Any> | undefined) | undefined {
  const sent = useContext(Sent)
  let hydrating = false
  // The same value in both, so the component does not draw twice when nothing changed.
  useSyncExternalStore(never, no, () => {
    hydrating = true
    return false
  })
  return hydrating && !isServer ? (query) => sent?.get(query.queryHash)?.() ?? (moved ? undefined : query.drawn) : undefined
}
const never = () => noop
const no = () => false
const none = () => 0
function failed(client: QueryClient, options: Ready, result: QueryObserverResult<Any, Any>, reset: QueryErrorResetBoundaryValue): boolean {
  const query = client.getQueryCache().get(options.queryHash)
  return result.isError && !reset.isReset() && !result.isFetching && !!query && ((!!options.suspense && result.data === undefined) || shouldThrow(options.throwOnError, result.error, query))
}
function useOne(given: object, own: QueryClient | undefined): Any {
  const client = useQueryClient(own)
  const { all, follow, reset } = useReady(client, [given], (given as UseQueryOptions).subscribed)
  const options = all[0] as Ready
  const [observer] = useState(() => new QueryObserver<Any, Any>(client, options))
  const seen = useSeen()
  const result = observer.peek(options, options.suspense ? undefined : seen)
  useEffect(() => observer.setOptions(options))
  useSyncExternalStore(
    useCallback(
      (change) => {
        const stop = follow ? observer.subscribe(() => later(change)) : noop
        observer.update()
        return stop
      },
      [observer, follow],
    ),
    () => observer.getCurrentResult(),
    () => observer.getCurrentResult(),
  )
  if (options.suspense && result.isPending) throw observer.load(options).catch(() => reset.clearReset())
  if (failed(client, options, result, reset)) throw result.error
  return options.notifyOnChangeProps ? result : observer.track(result)
}
const suspended = (options: object) => ({ ...options, enabled: true, suspense: true, placeholderData: undefined, throwOnError: (_error: unknown, query: Query) => query.state.data === undefined })
const pages = (options: object) => ({ ...options, infinite: true })

export function useQuery<F = unknown, E = DefaultError, T = F, K extends QueryKey = QueryKey>(options: DefinedInitialDataOptions<F, E, T, K>, client?: QueryClient): DefinedUseQueryResult<NoInfer<T>, E>
export function useQuery<F = unknown, E = DefaultError, T = F, K extends QueryKey = QueryKey>(options: UseQueryOptions<F, E, T, K>, client?: QueryClient): UseQueryResult<NoInfer<T>, E>
export function useQuery(options: object, client?: QueryClient): unknown {
  return useOne(options, client)
}
/** The component waits in the <Suspense> around it, and always has the data. */
export function useSuspenseQuery<F = unknown, E = DefaultError, T = F, K extends QueryKey = QueryKey>(options: UseSuspenseQueryOptions<F, E, T, K>, client?: QueryClient): UseSuspenseQueryResult<T, E> {
  return useOne(suspended(options), client)
}
export function useInfiniteQuery<F, E = DefaultError, T = InfiniteData<F>, K extends QueryKey = QueryKey, P = unknown>(options: UseInfiniteQueryOptions<F, E, T, K, P>, client?: QueryClient): UseInfiniteQueryResult<T, E> {
  return useOne(pages(options), client)
}
export function useSuspenseInfiniteQuery<F, E = DefaultError, T = InfiniteData<F>, K extends QueryKey = QueryKey, P = unknown>(options: UseSuspenseInfiniteQueryOptions<F, E, T, K, P>, client?: QueryClient): UseSuspenseInfiniteQueryResult<T, E> {
  return useOne(suspended(pages(options)), client)
}
export function usePrefetchQuery<F = unknown, E = DefaultError, T = F, K extends QueryKey = QueryKey>(options: UsePrefetchQueryOptions<F, E, T, K>, own?: QueryClient): void {
  const client = useQueryClient(own)
  if (!client.getQueryState(options.queryKey)) void client.prefetchQuery(options)
}
export function usePrefetchInfiniteQuery<F = unknown, E = DefaultError, K extends QueryKey = QueryKey, P = unknown>(options: FetchInfiniteQueryOptions<F, E, K, P>, own?: QueryClient): void {
  const client = useQueryClient(own)
  if (!client.getQueryState(options.queryKey)) void client.prefetchInfiniteQuery(options)
}

// ---- many queries in one hook
interface Asked<F, D, E> {
  queryFn?: QueryFunction<F, Any> | SkipToken | undefined
  select?: ((data: Any) => D) | undefined
  throwOnError?: boolean | ((error: E, query: Any) => boolean) | undefined
}
type Item<Q> = Q extends Asked<infer F, infer D, infer E> ? UseQueryOptions<F, unknown extends E ? DefaultError : E, unknown extends D ? F : D, Any> : UseQueryOptions<Any, Any, Any, Any>
type Data<Q> = Q extends Asked<infer F, infer D, Any> ? (unknown extends D ? F : D) : unknown
type Failure<Q> = Q extends Asked<Any, Any, infer E> ? (unknown extends E ? DefaultError : E) : DefaultError
type Defined<Q> = Q extends { initialData: infer I } ? (unknown extends I ? false : I extends undefined ? false : true) : false
export type QueriesOptions<L extends Any[]> = { [I in keyof L]: Item<L[I]> }
export type QueriesResults<L extends Any[]> = { [I in keyof L]: true extends Defined<L[I]> ? DefinedUseQueryResult<Data<L[I]>, Failure<L[I]>> : UseQueryResult<Data<L[I]>, Failure<L[I]>> }
export type SuspenseQueriesResults<L extends Any[]> = { [I in keyof L]: UseSuspenseQueryResult<Data<L[I]>, Failure<L[I]>> }
interface Group {
  queries: readonly Any[]
  combine?: ((results: Any) => Any) | undefined
  subscribed?: boolean | undefined
}
function useMany({ queries, combine, subscribed }: Group, own: QueryClient | undefined): Any {
  const client = useQueryClient(own)
  const { all, follow, reset } = useReady(client, [...queries], subscribed)
  const [observers, setObservers] = useState<{ options: Ready; observer: QueryObserver<Any, Any> }[]>(() => all.map((options) => ({ options, observer: new QueryObserver<Any, Any>(client, options) })))
  // The same key keeps its observer, even in another place of the list.
  const free = [...observers]
  const next = all.map((options) => {
    const at = free.findIndex((one) => one.options.queryHash === options.queryHash)
    return at < 0 ? { options, observer: new QueryObserver<Any, Any>(client, options) } : { options, observer: (free.splice(at, 1)[0] as (typeof free)[number]).observer }
  })
  const changed = next.length !== observers.length || next.some(({ observer }, i) => observer !== observers[i]?.observer)
  const list = changed ? next : observers
  const seen = useSeen()
  const results = next.map(({ observer, options }) => observer.peek(options, options.suspense ? undefined : seen))
  useEffect(() => {
    if (changed) setObservers(next)
    else for (const { observer, options } of next) observer.setOptions(options)
  })
  const version = useRef(0)
  useSyncExternalStore(
    useCallback(
      (change) => {
        const stops = follow
          ? list.map(({ observer }) =>
              observer.subscribe(() => {
                version.current++
                later(change)
              }),
            )
          : []
        for (const { observer } of list) observer.update()
        return () => {
          for (const stop of stops) stop()
        }
      },
      [observers, follow],
    ),
    () => version.current,
    () => version.current,
  )
  const last = useRef<{ results: unknown[]; combine: unknown; value: unknown }>(undefined)
  const waits = next.flatMap(({ observer, options }, i) => (options.suspense && results[i]?.isPending ? [observer.load(options).catch(() => reset.clearReset())] : []))
  if (waits.length) throw Promise.all(waits)
  const bad = results.find((result, i) => failed(client, all[i] as Ready, result, reset))
  if (bad) throw bad.error
  // A property that combine() reads of one query counts for all of them.
  const tracked = results.map((result, i) => (all[i]?.notifyOnChangeProps ? result : new Proxy(result, { get: (target, name) => (next.map(({ observer }) => Reflect.get(observer.track(target), name)), Reflect.get(target, name)) })))
  if (!combine) return tracked
  const before = last.current
  if (before?.combine === combine && before.results.length === results.length && results.every((result, i) => result === before.results[i])) return before.value
  const value = replaceEqualDeep(before?.value, combine(tracked))
  last.current = { results, combine, value }
  return value
}
export function useQueries<L extends Any[], R = QueriesResults<L>>(options: { queries: readonly [...QueriesOptions<L>]; combine?: ((results: QueriesResults<L>) => R) | undefined; subscribed?: boolean | undefined }, client?: QueryClient): R {
  return useMany(options, client)
}
export function useSuspenseQueries<L extends Any[], R = SuspenseQueriesResults<L>>(options: { queries: readonly [...QueriesOptions<L>]; combine?: ((results: SuspenseQueriesResults<L>) => R) | undefined }, client?: QueryClient): R {
  return useMany({ ...options, queries: (options.queries as readonly object[]).map(suspended) }, client)
}

// ---- changes
export function useMutation<T = unknown, E = DefaultError, V = void, C = unknown>(options: UseMutationOptions<T, E, V, C>, own?: QueryClient): UseMutationResult<T, E, V, C> {
  const client = useQueryClient(own)
  const [observer] = useState(() => new MutationObserver<T, E, V, C>(client, options))
  useEffect(() => observer.setOptions(options), [observer, options])
  const result = useSyncExternalStore(
    useCallback((change) => observer.subscribe(() => later(change)), [observer]),
    () => observer.getCurrentResult(),
    () => observer.getCurrentResult(),
  )
  const mutate = useCallback((variables: V, more?: MutateOptions<T, E, V, C>) => void observer.mutate(variables, more).catch(noop), [observer])
  if (result.error && shouldThrow(observer.options.throwOnError, result.error)) throw result.error
  return { ...result, mutate, mutateAsync: observer.mutate } as UseMutationResult<T, E, V, C>
}
const subscribeTo = (cache: { subscribe: (listener: () => void) => () => void }) => (change: () => void) => {
  // The event may come while another component is being drawn.
  const stop = cache.subscribe(() => later(change))
  change()
  return stop
}
export function useIsFetching(filters?: QueryFilters, own?: QueryClient): number {
  const client = useQueryClient(own)
  const read = () => client.isFetching(filters)
  const subscribe = useMemo(() => subscribeTo(client.getQueryCache()), [client])
  return useSyncExternalStore(subscribe, read, none)
}
export function useIsMutating(filters?: MutationFilters, own?: QueryClient): number {
  const client = useQueryClient(own)
  const read = () => client.isMutating(filters)
  const subscribe = useMemo(() => subscribeTo(client.getMutationCache()), [client])
  return useSyncExternalStore(subscribe, read, none)
}
/** The changes of the whole page, such as the ones that are still on their way. */
export function useMutationState<R = MutationState>({ filters, select = ({ state }) => state as R }: { filters?: MutationFilters; select?: (mutation: Mutation<Any, Any, Any, Any>) => R } = {}, own?: QueryClient): R[] {
  const cache = useQueryClient(own).getMutationCache()
  const last = useRef<R[]>([])
  const read = () => {
    last.current = replaceEqualDeep(last.current, cache.findAll(filters).map(select)) as R[]
    return last.current
  }
  const subscribe = useMemo(() => subscribeTo(cache), [cache])
  return useSyncExternalStore(subscribe, read, read)
}

// ---- options that are written once and used in many places
export function queryOptions<F = unknown, E = DefaultError, T = F, K extends QueryKey = QueryKey>(options: DefinedInitialDataOptions<F, E, T, K>): DefinedInitialDataOptions<F, E, T, K> & { queryKey: DataTag<K, F, E> }
export function queryOptions<F = unknown, E = DefaultError, T = F, K extends QueryKey = QueryKey>(options: Omit<UseQueryOptions<F, E, T, K>, 'queryFn'> & { queryFn?: QueryFunction<F, K> }): Omit<UseQueryOptions<F, E, T, K>, 'queryFn'> & { queryFn?: QueryFunction<F, K>; queryKey: DataTag<K, F, E> }
export function queryOptions<F = unknown, E = DefaultError, T = F, K extends QueryKey = QueryKey>(options: UseQueryOptions<F, E, T, K>): UseQueryOptions<F, E, T, K> & { queryKey: DataTag<K, F, E> }
export function queryOptions(options: unknown): unknown {
  return options
}
export function infiniteQueryOptions<F, E = DefaultError, T = InfiniteData<F>, K extends QueryKey = QueryKey, P = unknown>(options: Omit<UseInfiniteQueryOptions<F, E, T, K, P>, 'queryFn'> & { queryFn?: QueryFunction<F, K, P> }): Omit<UseInfiniteQueryOptions<F, E, T, K, P>, 'queryFn'> & { queryFn?: QueryFunction<F, K, P>; queryKey: DataTag<K, InfiniteData<F, P>, E> }
export function infiniteQueryOptions<F, E = DefaultError, T = InfiniteData<F>, K extends QueryKey = QueryKey, P = unknown>(options: UseInfiniteQueryOptions<F, E, T, K, P>): UseInfiniteQueryOptions<F, E, T, K, P> & { queryKey: DataTag<K, InfiniteData<F, P>, E> }
export function infiniteQueryOptions(options: unknown): unknown {
  return options
}
export const mutationOptions = <T = unknown, E = DefaultError, V = void, C = unknown>(options: UseMutationOptions<T, E, V, C>): UseMutationOptions<T, E, V, C> => options

// ---- data of the server
export interface HydrationBoundaryProps {
  state: DehydratedState | null | undefined
  options?: HydrateOptions
  children?: ReactNode
  queryClient?: QueryClient
}
/** Puts the data of dehydrate() in the client, before the components inside use it. */
export function HydrationBoundary({ state, options, children, queryClient: own }: HydrationBoundaryProps): ReactNode {
  const client = useQueryClient(own)
  const newer = useMemo(() => {
    const all = state?.queries ?? []
    const cache = client.getQueryCache()
    hydrate(client, { queries: all.filter(({ queryHash }) => !cache.get(queryHash)) }, options)
    // What is already on the page only changes after the draw.
    return all.filter((query) => {
      const found = cache.get(query.queryHash)
      return found && (query.state.dataUpdatedAt > found.state.dataUpdatedAt || (!!query.promise && found.state.status !== 'pending' && found.state.fetchStatus !== 'fetching' && (query.dehydratedAt ?? 0) > found.state.dataUpdatedAt))
    })
  }, [client, state])
  useEffect(() => {
    if (newer.length) hydrate(client, { queries: newer }, options)
  }, [client, newer])
  const around = useContext(Sent)
  const sent = useMemo(() => {
    const all = new Map(around)
    const read = options?.defaultOptions?.deserializeData ?? client.getDefaultOptions().hydrate?.deserializeData
    for (const { queryHash, state: saved } of state?.queries ?? []) all.set(queryHash, () => ({ ...saved, data: read && saved.data !== undefined ? read(saved.data) : saved.data, fetchStatus: 'idle' }) as QueryState<Any, Any>)
    return all
  }, [client, state, around])
  return createElement(Sent, { value: sent }, children)
}
