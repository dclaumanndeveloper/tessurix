// State kept in the query of the address, with types. The link of the page brings the same state back.
import { effect, navigate, type Readable, remember, signal, useSearchParams } from './runtime.js'

export type LimitUrlUpdates = { method: 'throttle' | 'debounce'; timeMs: number }
export interface Options {
  /** push: each change is a step of the back button. Default: replace. */
  history?: 'replace' | 'push'
  /** Goes to the top of the page. */
  scroll?: boolean
  /** false: also asks the server for the page with the new query. */
  shallow?: boolean
  /** The state changes at once, and the address waits. Default: throttle(50). */
  limitUrlUpdates?: LimitUrlUpdates
  throttleMs?: number
  /** A value equal to the default leaves the address. Default: true. */
  clearOnDefault?: boolean
  /** Of useTransition(), in React. */
  startTransition?: (run: () => void) => void
}
export interface SingleParser<T> {
  type?: 'single'
  /** null for a text that is not a value. */
  parse: (text: string) => T | null
  serialize?: (value: T) => string
  eq?: (a: T, b: T) => boolean
}
/** For a name that is in the address more than once: ?cor=azul&cor=verde. */
export interface MultiParser<T> {
  type: 'multi'
  parse: (texts: readonly string[]) => T | null
  serialize?: (value: T) => string[]
  eq?: (a: T, b: T) => boolean
}
export type GenericParser<T> = SingleParser<T> | MultiParser<T>
interface Builder<T> extends Options {
  withOptions<This>(this: This, options: Options): This
  /** The value when the name is not in the address. */
  withDefault<This>(this: This, value: NonNullable<T>): This & { readonly defaultValue: NonNullable<T> }
}
export type SingleParserBuilder<T> = Required<SingleParser<T>> & Builder<T>
export type MultiParserBuilder<T> = Required<MultiParser<T>> & Builder<T>
export type GenericParserBuilder<T> = SingleParserBuilder<T> | MultiParserBuilder<T>
// biome-ignore lint/suspicious/noExplicitAny: each parser has its own type
type Any = any
export type ParserMap = Record<string, GenericParser<Any> & Options & { defaultValue?: Any }>
type Value<P> = P extends { parse: (text: never) => infer T } ? (P extends { defaultValue: Any } ? NonNullable<T> : T | null) : never
/** The values of a parser, or of an object with parsers. */
export type inferParserType<P> = P extends { parse: Any } ? Value<P> : { [K in keyof P]: Value<P[K]> }
export type UrlKeys<P> = Partial<Record<keyof P, string>>
export type Nullable<T> = { [K in keyof T]: T[K] | null }
export type SearchParams = Record<string, string | string[] | undefined>

// ---- from text to values
const equal = (a: unknown, b: unknown) => a === b
const build = (parser: object): Any => ({
  eq: equal,
  ...parser,
  withOptions(options: Options) {
    return { ...this, ...options }
  },
  withDefault(defaultValue: unknown) {
    return { ...this, defaultValue }
  },
})
export const createParser = <T>(parser: SingleParser<T> & { serialize: (value: T) => string }): SingleParserBuilder<T> => build({ type: 'single', ...parser })
export const createMultiParser = <T>(parser: Omit<MultiParser<T>, 'type'> & { serialize: (value: T) => string[] }): MultiParserBuilder<T> => build({ ...parser, type: 'multi' })
const number = (value: number) => (Number.isNaN(value) ? null : value)
const date = (value: Date) => (Number.isNaN(+value) ? null : value)
const sameDate = (a: Date, b: Date) => +a === +b
export const parseAsString = createParser<string>({ parse: (text) => text, serialize: String })
export const parseAsInteger = createParser<number>({ parse: (text) => number(Number.parseInt(text, 10)), serialize: (value) => String(Math.round(value)) })
/** Starts at 1 in the address and at 0 in the code. */
export const parseAsIndex = createParser<number>({ parse: (text) => number(Number.parseInt(text, 10) - 1), serialize: (value) => String(Math.round(value + 1)) })
export const parseAsHex = createParser<number>({
  parse: (text) => number(Number.parseInt(text, 16)),
  serialize(value) {
    const text = Math.round(value).toString(16)
    return value >= 0 && text.length % 2 ? '0' + text : text
  },
})
export const parseAsFloat = createParser<number>({ parse: (text) => number(Number.parseFloat(text)), serialize: String })
export const parseAsBoolean = createParser<boolean>({ parse: (text) => text.toLowerCase() === 'true', serialize: String })
/** Milliseconds since 1970. */
export const parseAsTimestamp = createParser<Date>({ parse: (text) => date(new Date(Number.parseInt(text, 10))), serialize: (value) => String(+value), eq: sameDate })
const day = (text: string) => {
  const found = date(new Date(text.slice(0, 10)))
  // February 30 is not a day.
  return found?.toISOString().slice(0, 10) === text.slice(0, 10) ? found : null
}
/** 2026-12-26, at 0:00 UTC. */
export const parseAsIsoDate = createParser<Date>({ parse: day, serialize: (value) => value.toISOString().slice(0, 10), eq: sameDate })
export const parseAsIsoDateTime = createParser<Date>({ parse: (text) => day(text) && date(new Date(text)), serialize: (value) => value.toISOString(), eq: sameDate })
export const parseAsStringLiteral = <const T extends string>(values: readonly T[]): SingleParserBuilder<T> => createParser<T>({ parse: (text) => values.find((value) => value === text) ?? null, serialize: String })
export const parseAsStringEnum = <T extends string>(values: T[]): SingleParserBuilder<T> => parseAsStringLiteral(values)
export const parseAsNumberLiteral = <const T extends number>(values: readonly T[]): SingleParserBuilder<T> => createParser<T>({ parse: (text) => values.find((value) => value === Number.parseFloat(text)) ?? null, serialize: String })
interface Schema<T> {
  '~standard': { validate: (value: unknown) => { value: T; issues?: undefined } | { issues: readonly unknown[] } | Promise<unknown>; types?: { output: T } | undefined }
}
/** The address may have been changed by the visitor, so the value goes through a function or a schema, such as one of Zod. */
export const parseAsJson = <T>(check: ((value: unknown) => T | null) | Schema<T>): SingleParserBuilder<T> =>
  createParser<T>({
    parse(text) {
      try {
        const value = JSON.parse(text)
        if (!('~standard' in check)) return check(value)
        const result = check['~standard'].validate(value)
        return 'value' in result && !result.issues ? result.value : null
      } catch {
        return null
      }
    },
    serialize: (value) => JSON.stringify(value),
    eq: (a, b) => a === b || JSON.stringify(a) === JSON.stringify(b),
  })
const tried = <I, T>(parse: (text: I) => T | null, text: I) => {
  try {
    return parse(text) ?? null
  } catch {
    return null
  }
}
const sameList =
  <T>(eq: (a: T, b: T) => boolean = equal) =>
  (a: T[], b: T[]) =>
    a.length === b.length && a.every((value, i) => eq(value, b[i]!))
const known = <T>(values: (T | null)[]) => values.filter((value) => value !== null) as T[]
export const parseAsArrayOf = <T>(item: SingleParser<T>, separator = ','): SingleParserBuilder<T[]> =>
  createParser<T[]>({
    parse: (text) => (text ? known(text.split(separator).map((part) => tried(item.parse, part.replaceAll(encodeURIComponent(separator), separator)))) : []),
    serialize: (values) => values.map((value) => (item.serialize ?? String)(value).replaceAll(separator, encodeURIComponent(separator))).join(separator),
    eq: sameList(item.eq),
  })
/** ?cor=azul&cor=verde */
export const parseAsNativeArrayOf = <T>(item: SingleParser<T>): MultiParserBuilder<T[]> & { readonly defaultValue: T[] } =>
  createMultiParser<T[]>({ parse: (texts) => known(texts.map((text) => tried(item.parse, text))), serialize: (values) => values.map((value) => (item.serialize ?? String)(value)), eq: sameList(item.eq) }).withDefault([])

/** The value of a name. */
export function readValue(parser: ParserMap[string], texts: readonly string[], strict = false): unknown {
  let value: unknown = null
  if (texts.length) {
    value = parser.type === 'multi' ? tried(parser.parse, texts) : tried(parser.parse, texts[0]!)
    if (strict && value === null) throw Error('The address has a value that is not accepted: ' + texts.join(', '))
  }
  return value ?? parser.defaultValue ?? null
}
/** The texts of a value, or null when it leaves the address. */
export function writeValue(parser: ParserMap[string], value: unknown, clear = parser.clearOnDefault ?? true): string[] | null {
  if (value === null || value === undefined) return null
  if (clear && parser.defaultValue !== undefined && (parser.eq ?? equal)(value, parser.defaultValue)) return null
  const text = (parser.serialize ?? String)(value)
  return Array.isArray(text) ? text : [text]
}
/** Text of a query, without the codes that an address does not need. */
export const queryText = (search: URLSearchParams): string => {
  const text = search.toString().replace(/%(2C|3A|2F|3B|40|24|21|28|29|5B|5D|7B|7D|3F)/g, (code) => decodeURIComponent(code))
  return text && '?' + text
}
type Source = string | URL | Request | URLSearchParams | SearchParams
function paramsOf(from: Source): URLSearchParams {
  if (from instanceof URLSearchParams) return from
  if (from instanceof Request) return new URL(from.url).searchParams
  if (from instanceof URL) return from.searchParams
  if (typeof from === 'string') return URL.canParse(from) ? new URL(from).searchParams : new URLSearchParams(from.includes('?') ? from.slice(from.indexOf('?')) : from)
  return new URLSearchParams(Object.entries(from).flatMap(([name, value]) => (value === undefined ? [] : [value].flat().map((text) => [name, text]))))
}
export interface LoadOptions {
  /** An error for a value that is not accepted, in place of the default. */
  strict?: boolean
}
interface Load<T> {
  (from: Source, options?: LoadOptions): T
  (from: Promise<Source>, options?: LoadOptions): Promise<T>
}
/** Reads the values of an address, on the server or in the browser: load(searchParams) in a page. */
export function createLoader<const P extends ParserMap>(parsers: P, { urlKeys = {} }: { urlKeys?: UrlKeys<P> } = {}): Load<inferParserType<P>> {
  const load = (from: Source | Promise<Source>, { strict = false }: LoadOptions = {}): unknown => {
    if (from instanceof Promise) return from.then((value) => load(value, { strict }))
    const params = paramsOf(from)
    return Object.fromEntries(Object.entries(parsers).map(([name, parser]) => [name, readValue(parser, params.getAll((urlKeys as Record<string, string>)[name] ?? name), strict)]))
  }
  return load as Load<inferParserType<P>>
}
/** The values of the page for the components below it, without passing them on. Only on the server. */
export function createSearchParamsCache<const P extends ParserMap>(parsers: P, options: { urlKeys?: UrlKeys<P> } = {}) {
  type Values = inferParserType<P> & Record<string, unknown>
  const load = createLoader(parsers, options)
  let place: (() => { now?: Values }) | undefined
  const page = () => (place ??= remember(() => ({}) as { now?: Values }))()
  const all = () => {
    const { now } = page()
    if (!now) throw Error('Call parse(searchParams) in the page before reading its values')
    return now
  }
  const parse = (from: Source | Promise<Source>, how?: LoadOptions): unknown => {
    const own = page()
    if (from instanceof Promise) return from.then((value) => (own.now = load(value, how) as Values))
    return (own.now = load(from, how) as Values)
  }
  return { parse: parse as Load<inferParserType<P>>, all: all as () => inferParserType<P>, get: <K extends keyof P>(name: K) => all()[name as string] as Value<P[K]> }
}
/** Writes addresses: href({ pagina: 2 }), or href('/produtos?cor=azul', { pagina: 2 }). null takes a name out. */
export function createSerializer<const P extends ParserMap>(parsers: P, { urlKeys = {}, clearOnDefault, processUrlSearchParams }: { urlKeys?: UrlKeys<P>; clearOnDefault?: boolean; processUrlSearchParams?: (search: URLSearchParams) => URLSearchParams } = {}) {
  type Values = Partial<Nullable<inferParserType<P>>>
  return ((first: string | URL | URLSearchParams | Values, second?: Values | null) => {
    const based = second !== undefined || typeof first === 'string' || first instanceof URL || first instanceof URLSearchParams
    const values = (based ? second : first) as Record<string, unknown> | null | undefined
    const base = based ? (first as string | URL | URLSearchParams) : ''
    const [start = '', hash = ''] = base instanceof URLSearchParams ? [''] : String(base).split(/(?=#)/)
    let search = new URLSearchParams(base instanceof URLSearchParams ? base : start.split('?')[1])
    for (const [name, parser] of Object.entries(parsers)) {
      const key = (urlKeys as Record<string, string>)[name] ?? name
      if (values === null) search.delete(key)
      else if (values && values[name] !== undefined) place(search, key, writeValue(parser, values[name], parser.clearOnDefault ?? clearOnDefault ?? true))
    }
    if (processUrlSearchParams) search = processUrlSearchParams(search)
    return start.split('?')[0] + queryText(search) + hash
  }) as { (values: Values): string; (base: string | URL | URLSearchParams, values: Values | null): string }
}
function place(search: URLSearchParams, key: string, texts: string[] | null) {
  if (!texts?.length) return search.delete(key)
  search.set(key, texts[0]!)
  for (const text of texts.slice(1)) search.append(key, text)
}

// ---- from values to the address
export const throttle = (timeMs: number): LimitUrlUpdates => ({ method: 'throttle', timeMs })
export const debounce = (timeMs: number): LimitUrlUpdates => ({ method: 'debounce', timeMs })
export const defaultRateLimit: LimitUrlUpdates = throttle(50)
interface Waiting {
  texts: string[] | null
  options: Options
  /** When it goes to the address. */
  due: number
  path: string
  nav: number
  done: Promise<URLSearchParams>
  finish: (search: URLSearchParams) => void
}
interface Queue {
  waiting: Map<string, Waiting>
  watchers: Set<() => void>
  timer?: ReturnType<typeof setTimeout> | undefined
  last: number
  nav: number
  defaults: Options
  process?: ((search: URLSearchParams) => URLSearchParams) | undefined
}
// The islands of a page may have their own copy of this file. All of them share one queue.
const slot = Symbol.for('tessurix.search')
export const searchQueue = (): Queue => {
  const fresh = (): Queue => ({ waiting: new Map(), watchers: new Set(), last: 0, nav: 0, defaults: {} })
  if (typeof document === 'undefined') return fresh()
  const shared = globalThis as { [slot]?: Queue }
  if (!shared[slot]) {
    const q = fresh()
    const bump = () => {
      q.nav++
    }
    document.addEventListener('tessurix:navigated', bump)
    if (typeof window !== 'undefined') window.addEventListener('popstate', bump)
    shared[slot] = q
  }
  return shared[slot]
}
const tell = (own: Queue) => {
  for (const watcher of [...own.watchers]) watcher()
}
export function watchSearch(notify: () => void): () => void {
  const { watchers } = searchQueue()
  watchers.add(notify)
  return () => void watchers.delete(notify)
}
/** The texts of a name: what is on its way to the address, or what the address has. */
export function textsOf(key: string, search: URLSearchParams): readonly string[] {
  const next = searchQueue().waiting.get(key)
  return next ? (next.texts ?? []) : search.getAll(key)
}
export function writeSearch(changes: [key: string, texts: string[] | null, options: Options][]): Promise<URLSearchParams> {
  const own = searchQueue()
  const now = Date.now()
  const all = changes.map(([key, texts, given]) => {
    const options = { ...own.defaults, ...given }
    const { method, timeMs } = options.limitUrlUpdates ?? (options.throttleMs ? throttle(options.throttleMs) : defaultRateLimit)
    const before = own.waiting.get(key)
    // Safari refuses more than 100 changes in 10 seconds.
    const wait = Math.max(timeMs, 50)
    const due = method === 'debounce' ? now + timeMs : Math.min(before?.due ?? Number.POSITIVE_INFINITY, Math.max(now, own.last + wait))
    const { promise: done, resolve: finish } = before ? { promise: before.done, resolve: before.finish } : promised()
    own.waiting.set(key, { texts, options, due, path: location.pathname, nav: own.nav, done, finish })
    return done
  })
  tell(own)
  plan(own)
  return Promise.all(all).then((list) => list.at(-1) ?? new URLSearchParams(location.search))
}
function promised() {
  let resolve!: (search: URLSearchParams) => void
  const promise = new Promise<URLSearchParams>((done) => {
    resolve = done
  })
  return { promise, resolve }
}
function plan(own: Queue) {
  clearTimeout(own.timer)
  if (own.waiting.size) own.timer = setTimeout(() => flush(own), Math.max(0, Math.min(...[...own.waiting.values()].map((item) => item.due)) - Date.now()))
}
function flush(own: Queue) {
  const now = Date.now()
  let search = new URLSearchParams(location.search)
  const ready = [...own.waiting].filter(([, item]) => item.due <= now)
  // Another page opened meanwhile, and the change was for the one before.
  const expectedPath = location.pathname
  const expectedNav = own.nav
  const here = ready.filter(([, item]) => item.path === expectedPath && item.nav === expectedNav)
  for (const [key, item] of here) place(search, key, item.texts)
  if (own.process) search = own.process(search)
  const has = (test: (options: Options) => unknown) => here.some(([, item]) => test(item.options))
  const text = queryText(search)
  const move = () => {
    if (own.nav !== expectedNav || location.pathname !== expectedPath) return
    if (text !== location.search) navigate(location.pathname + text + location.hash, { shallow: true, locale: false, replace: !has((options) => options.history === 'push'), scroll: has((options) => options.scroll) } as Parameters<typeof navigate>[1])
    // The address already changed, so the visitor may go on typing while the server answers.
    if (has((options) => options.shallow === false)) navigate()
  }
  if (here.length) {
    own.last = now
    const around = here.find(([, item]) => item.options.startTransition)?.[1].options.startTransition
    if (around) around(move)
    else move()
  }
  const hereSet = new Set(here.map(([key]) => key))
  for (const [key, item] of ready) {
    own.waiting.delete(key)
    item.finish(new URLSearchParams(hereSet.has(key) ? search : location.search))
  }
  tell(own)
  plan(own)
}
type Update<T> = T | null | ((before: T) => T | null)
/** The options of a name: the ones of the parser, then the ones of the component, then the ones of the call. */
export const optionsOf = (...all: (Options | undefined)[]): Options => {
  const found: Record<string, unknown> = {}
  for (const options of all) for (const name of ['history', 'scroll', 'shallow', 'limitUrlUpdates', 'throttleMs', 'clearOnDefault', 'startTransition'] as const) if (options?.[name] !== undefined) found[name] = options[name]
  return found
}
/** Sets several names in one change of the address. */
export function setSearch<P extends ParserMap>(parsers: P, values: Partial<Nullable<inferParserType<P>>> | null | ((before: inferParserType<P>) => Partial<Nullable<inferParserType<P>>> | null), { urlKeys = {}, ...options }: Options & { urlKeys?: UrlKeys<P> } = {}): Promise<URLSearchParams> {
  const search = new URLSearchParams(location.search)
  const keyOf = (name: string) => (urlKeys as Record<string, string>)[name] ?? name
  const before = () => Object.fromEntries(Object.entries(parsers).map(([name, parser]) => [name, readValue(parser, textsOf(keyOf(name), search))])) as inferParserType<P>
  const next = (typeof values === 'function' ? values(before()) : values) as Record<string, unknown> | null
  const changed = Object.entries(parsers).filter(([name]) => !next || next[name] !== undefined)
  return writeSearch(
    changed.map(([name, parser]) => {
      const all = optionsOf(parser, options)
      return [keyOf(name), next && writeValue(parser, next[name], all.clearOnDefault ?? searchQueue().defaults.clearOnDefault ?? true), all]
    }),
  )
}
type Written<P> = Partial<Nullable<inferParserType<P>>> | null | ((before: inferParserType<P>) => Partial<Nullable<inferParserType<P>>> | null)
/** Several names of the query as one signal: const [filtros, muda] = useQueryStates({ cor: parseAsString, pagina: parseAsInteger.withDefault(1) }). */
export function useQueryStates<const P extends ParserMap>(parsers: P, options: Options & { urlKeys?: UrlKeys<P> } = {}): [Readable<inferParserType<P>>, (values: Written<P>, options?: Options) => Promise<URLSearchParams>] {
  const search = useSearchParams()
  const names = Object.entries(parsers).map(([name, parser]) => [name, parser, (options.urlKeys as Record<string, string> | undefined)?.[name] ?? name] as const)
  const texts = () => names.map(([, , key]) => textsOf(key, search.get()))
  const values = (all: (readonly string[])[]) => Object.fromEntries(names.map(([name, parser], i) => [name, readValue(parser, all[i]!)])) as inferParserType<P>
  const first = names.map(([, , key]) => search.get().getAll(key))
  let now = JSON.stringify(first)
  const state = signal(values(first))
  effect(() => {
    const follow = () => {
      const all = texts()
      const text = JSON.stringify(all)
      if (text !== now) {
        now = text
        state.set(values(all))
      }
    }
    follow()
    return watchSearch(follow)
  })
  return [state, (next, more) => setSearch(parsers, next, { ...options, ...optionsOf(more) })]
}
/** A name of the query as a signal: const [busca, setBusca] = useQueryState('q', parseAsString.withDefault('')). */
export function useQueryState<T, D extends T = never>(key: string, options: GenericParser<T> & Options & { defaultValue: D }): [Readable<T>, (value: Update<T>, options?: Options) => Promise<URLSearchParams>]
export function useQueryState<T>(key: string, options: GenericParser<T> & Options): [Readable<T | null>, (value: Update<T | null>, options?: Options) => Promise<URLSearchParams>]
export function useQueryState(key: string, options: Options & { defaultValue: string }): [Readable<string>, (value: Update<string>, options?: Options) => Promise<URLSearchParams>]
export function useQueryState(key: string, options?: Options): [Readable<string | null>, (value: Update<string | null>, options?: Options) => Promise<URLSearchParams>]
export function useQueryState(key: string, options: Partial<ParserMap[string]> = {}): [Readable<unknown>, (value: Any, options?: Options) => Promise<URLSearchParams>] {
  const parsers = { [key]: { ...parseAsString, ...options } as ParserMap[string] }
  const [all, set] = useQueryStates(parsers)
  const state = signal(all.get()[key])
  effect(() => {
    state.set(all.get()[key])
  })
  return [state, (value, more) => set(typeof value === 'function' ? (before) => ({ [key]: value((before as Record<string, unknown>)[key]) }) as never : ({ [key]: value } as never), more)]
}
