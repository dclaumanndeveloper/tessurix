import { type ReactNode, useCallback, useMemo, useRef, useSyncExternalStore } from 'react'
import { type GenericParser, type inferParserType, type Nullable, type Options, optionsOf, type ParserMap, parseAsString, readValue, searchQueue, setSearch, textsOf, type UrlKeys, watchSearch } from '../search.js'
import { useSearchParams } from './navigation.js'

export {
  createLoader,
  createMultiParser,
  createParser,
  createSearchParamsCache,
  createSerializer,
  debounce,
  defaultRateLimit,
  type GenericParser,
  type GenericParserBuilder,
  type inferParserType,
  type LimitUrlUpdates,
  type MultiParser,
  type MultiParserBuilder,
  type Nullable,
  type Options,
  type ParserMap,
  parseAsArrayOf,
  parseAsBoolean,
  parseAsFloat,
  parseAsHex,
  parseAsIndex,
  parseAsInteger,
  parseAsIsoDate,
  parseAsIsoDateTime,
  parseAsJson,
  parseAsNativeArrayOf,
  parseAsNumberLiteral,
  parseAsString,
  parseAsStringEnum,
  parseAsStringLiteral,
  parseAsTimestamp,
  type SearchParams,
  type SingleParser,
  type SingleParserBuilder,
  throttle,
  type UrlKeys,
} from '../search.js'

type Written<P> = Partial<Nullable<inferParserType<P>>> | null | ((before: inferParserType<P>) => Partial<Nullable<inferParserType<P>>> | null)
export type UseQueryStatesReturn<P> = [inferParserType<P>, (values: Written<P>, options?: Options) => Promise<URLSearchParams>]
// biome-ignore lint/suspicious/noExplicitAny: the signatures above have the types
type Any = any
type Update<T> = T | null | ((before: T) => T | null)
export type UseQueryStateReturn<T> = [T, (value: Update<T>, options?: Options) => Promise<URLSearchParams>]

/** Several names of the query as one state, written in one change of the address. */
export function useQueryStates<const P extends ParserMap>(parsers: P, options: Options & { urlKeys?: UrlKeys<P> } = {}): UseQueryStatesReturn<P> {
  const search = useSearchParams()
  const names = Object.keys(parsers)
  const keys = names.map((name) => (options.urlKeys as Record<string, string> | undefined)?.[name] ?? name)
  const text = useSyncExternalStore(
    watchSearch,
    () => JSON.stringify(keys.map((key) => textsOf(key, search))),
    () => JSON.stringify(keys.map((key) => search.getAll(key))),
  )
  const latest = useRef({ parsers, options })
  latest.current = { parsers, options }
  // The same values stay the same objects, so an effect that depends on them does not run again.
  const last = useRef<Record<string, { text: string; value: unknown }>>({})
  const list = JSON.stringify([names, keys])
  // Without the parsers in the list: they are often written inside the component.
  const values = useMemo(() => {
    const all = JSON.parse(text) as string[][]
    return Object.fromEntries(
      names.map((name, i) => {
        const own = keys[i] + JSON.stringify(all[i])
        if (last.current[name]?.text !== own) last.current[name] = { text: own, value: readValue(parsers[name]!, all[i]!) }
        return [name, last.current[name]!.value]
      }),
    ) as inferParserType<P>
  }, [text, list])
  const set = useCallback((next: Written<P>, more?: Options) => setSearch(latest.current.parsers, next, { ...latest.current.options, ...optionsOf(more) }), [])
  return [values, set]
}
/** A name of the query as state: const [busca, setBusca] = useQueryState('q', parseAsString.withDefault('')). */
export function useQueryState<T, D extends T = never>(key: string, options: GenericParser<T> & Options & { defaultValue: D }): UseQueryStateReturn<T>
export function useQueryState<T>(key: string, options: GenericParser<T> & Options): UseQueryStateReturn<T | null>
export function useQueryState(key: string, options: Options & { defaultValue: string }): UseQueryStateReturn<string>
export function useQueryState(key: string, options?: Options): UseQueryStateReturn<string | null>
export function useQueryState(key: string, options: Partial<ParserMap[string]> = {}): UseQueryStateReturn<Any> {
  const [all, set] = useQueryStates({ [key]: { ...parseAsString, ...options } as ParserMap[string] })
  const change = useCallback((value: Update<unknown>, more?: Options) => set((before) => ({ [key]: typeof value === 'function' ? value((before as Record<string, unknown>)[key]) : value }), more), [set, key])
  return [(all as Record<string, unknown>)[key], change]
}
export interface SearchProviderProps {
  children?: ReactNode
  /** For the names that do not say otherwise. */
  defaultOptions?: Options
  /** The last change of the query before it goes to the address, such as sorting the names. */
  processUrlSearchParams?: (search: URLSearchParams) => URLSearchParams
}
/** Not needed for the state to work. It only has the options for the whole project. */
export function SearchProvider({ children, defaultOptions, processUrlSearchParams }: SearchProviderProps): ReactNode {
  if (typeof document !== 'undefined') Object.assign(searchQueue(), { defaults: defaultOptions ?? {}, process: processUrlSearchParams })
  return children
}
