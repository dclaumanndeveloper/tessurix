// Texts, plurals, dates and numbers in the language of the page. The messages use the ICU syntax.
import { type Child, getLocale as addressLocale, getLocales, h, Link as PageLink, localePath, permanentRedirect as moveForever, type Readable, type RedirectType, redirect as move, type Route, Script, effect, signal } from './runtime.js'

// biome-ignore lint/suspicious/noExplicitAny: a tree of messages written by the project
type Tree = Record<string, any>
/** Extend it to check keys: declare module '@tessurix/runtime/intl' { interface AppIntl { Messages: typeof import('./messages/en.json') } } */
// biome-ignore lint/suspicious/noEmptyInterface: the project fills it
export interface AppIntl {}
export type Locale = AppIntl extends { Locale: infer L extends string } ? L : string
export type Messages = AppIntl extends { Messages: infer M } ? M : Tree
type FormatName<K extends string> = AppIntl extends { Formats: infer F } ? (K extends keyof F ? keyof F[K] & string : never) : string
type Paths<T> = T extends object ? { [K in keyof T & string]: K | `${K}.${Paths<T[K]>}` }[keyof T & string] : never
type At<T, P extends string> = P extends `${infer K}.${infer Rest}` ? (K extends keyof T ? At<T[K], Rest> : never) : P extends keyof T ? T[P] : never
type Known = string extends keyof Messages ? false : true
/** Address of a group of messages, such as 'Cart' or 'Cart.items'. */
export type Namespace = Known extends true ? { [P in Paths<Messages>]: At<Messages, P> extends string ? never : P }[Paths<Messages>] : string
type Inside<N> = [N] extends [string] ? At<Messages, N> : Messages
/** Address of a message inside a namespace. */
export type MessageKey<N = undefined> = Known extends true ? { [P in Paths<Inside<N>>]: At<Inside<N>, P> extends string ? P : never }[Paths<Inside<N>>] : string

export type DateTimeOptions = Intl.DateTimeFormatOptions
export type NumberOptions = Intl.NumberFormatOptions
/** Named styles, for the messages and for the formatter. */
export interface Formats {
  dateTime?: Record<string, DateTimeOptions>
  number?: Record<string, NumberOptions>
  list?: Record<string, Intl.ListFormatOptions>
  displayName?: Record<string, Intl.DisplayNamesOptions>
}
export type IntlErrorCode = 'MISSING_MESSAGE' | 'MISSING_FORMAT' | 'INSUFFICIENT_PATH' | 'INVALID_MESSAGE' | 'FORMATTING_ERROR'
export const IntlErrorCode = { MISSING_MESSAGE: 'MISSING_MESSAGE', MISSING_FORMAT: 'MISSING_FORMAT', INSUFFICIENT_PATH: 'INSUFFICIENT_PATH', INVALID_MESSAGE: 'INVALID_MESSAGE', FORMATTING_ERROR: 'FORMATTING_ERROR' } as const
export class IntlError extends Error {
  readonly code: IntlErrorCode
  constructor(code: IntlErrorCode, message: string) {
    super(code + ': ' + message)
    this.name = 'IntlError'
    this.code = code
  }
}
export interface IntlConfig {
  locale: string
  messages?: Tree | undefined
  /** Without it, the time zone of the server. The browser uses the same one. */
  timeZone?: string | undefined
  /** The same moment in the whole page, for relative times. */
  now?: Date | undefined
  formats?: Formats | undefined
  /** Default: console.error. */
  onError?: ((error: IntlError) => void) | undefined
  /** What is shown for a message that does not exist. Default: its address. */
  getMessageFallback?: ((info: { error: IntlError; key: string; namespace?: string }) => string) | undefined
}

// ---------- Messages ----------
type Part =
  | string
  | { arg: string; kind?: 'number' | 'date' | 'time'; style?: string }
  | { arg: string; kind: 'select' | 'plural' | 'selectordinal'; offset: number; options: Record<string, Part[]> }
  | { tag: string; inside: Part[] }
  | { count: true }

const tagStart = /<([a-zA-Z][\w.-]*)>/y
const tagEnd = /<\/([a-zA-Z][\w.-]*)>/y
const argument = /\{\s*([^\s,{}]+)\s*/y
const word = /\s*([^\s,{}]+)\s*/y
function parse(text: string): Part[] {
  let at = 0
  const fail = (reason: string): never => {
    throw new IntlError('INVALID_MESSAGE', reason + ' at ' + at + ' in "' + text + '"')
  }
  const take = (pattern: RegExp) => {
    pattern.lastIndex = at
    const found = pattern.exec(text)
    if (found) at = pattern.lastIndex
    return found
  }
  /** Reads '' and quoted text such as '{'. */
  function quoted(plural: boolean): string {
    const next = text[at + 1]
    if (next === "'") {
      at += 2
      return "'"
    }
    if (next === undefined || !(plural ? '{}<>#' : '{}<>').includes(next)) {
      at++
      return "'"
    }
    let own = ''
    for (at++; at < text.length; at++) {
      if (text[at] !== "'") own += text[at]
      else if (text[at + 1] === "'") {
        own += "'"
        at++
      } else {
        at++
        break
      }
    }
    return own
  }
  function choices(kind: 'select' | 'plural' | 'selectordinal') {
    const options: Record<string, Part[]> = Object.create(null)
    let offset = 0
    const shift = kind === 'select' ? null : take(/\s*offset:\s*(-?\d+)/y)
    if (shift) offset = Number(shift[1])
    for (;;) {
      const name = take(word)?.[1]
      if (name === undefined) break
      if (text[at] !== '{') fail('Expected { after ' + name)
      at++
      options[name] = parts(kind !== 'select', '}')
    }
    if (!options.other) fail('Expected the option "other"')
    return { offset, options }
  }
  function parts(plural: boolean, end?: string): Part[] {
    const list: Part[] = []
    let own = ''
    const add = (part: Part) => {
      if (own) list.push(own)
      own = ''
      list.push(part)
    }
    while (at < text.length) {
      const char = text[at]!
      if (char === "'") own += quoted(plural)
      else if (char === '}') {
        if (end !== '}') fail('Unexpected }')
        at++
        if (own) list.push(own)
        return list
      } else if (char === '#' && plural) {
        at++
        add({ count: true })
      } else if (char === '{') {
        const arg = take(argument)?.[1] ?? fail('Expected the name of a value')
        let part: Part = { arg }
        if (text[at] === ',') {
          at++
          const kind = take(word)?.[1]
          if (kind === 'select' || kind === 'plural' || kind === 'selectordinal') {
            if (text[at++] !== ',') fail('Expected options')
            part = { arg, kind, ...choices(kind) }
          } else if (kind === 'number' || kind === 'date' || kind === 'time') {
            part = { arg, kind }
            if (text[at] === ',') {
              at++
              let style = ''
              while (at < text.length && text[at] !== '}') style += text[at] === "'" ? quoted(false) : text[at++]
              part.style = style.trim()
            }
          } else fail('Unknown format ' + kind)
        }
        if (text[at] !== '}') fail('Expected }')
        at++
        add(part)
      } else if (char === '<') {
        const close = end?.startsWith('<') && take(tagEnd)
        if (close) {
          if (close[1] !== end!.slice(1)) fail('Expected </' + end!.slice(1) + '>')
          if (own) list.push(own)
          return list
        }
        const open = take(tagStart)
        if (open) add({ tag: open[1]!, inside: parts(plural, '<' + open[1]) })
        else if (take(tagEnd)) fail('Unexpected end of a tag')
        else {
          own += char
          at++
        }
      } else {
        own += char
        at++
      }
    }
    if (end) fail('Expected ' + (end === '}' ? '}' : '</' + end.slice(1) + '>'))
    if (own) list.push(own)
    return list
  }
  return parts(false)
}

/** The objects of Intl are slow to create, so each one is kept. */
const made = new Map<string, unknown>()
function kept<T>(name: string, locale: string, options: object | undefined, create: () => T): T {
  const key = name + locale + JSON.stringify(options ?? {})
  let found = made.get(key) as T | undefined
  if (!found) {
    if (made.size > 500) made.clear()
    found = create()
    made.set(key, found)
  }
  return found
}
const numbers = (locale: string, options?: NumberOptions) => kept('n', locale, options, () => new Intl.NumberFormat(locale, options))
const dates = (locale: string, options?: DateTimeOptions) => kept('d', locale, options, () => new Intl.DateTimeFormat(locale, options))
const plurals = (locale: string, options: Intl.PluralRulesOptions) => kept('p', locale, options, () => new Intl.PluralRules(locale, options))

const dateStyles: Record<string, DateTimeOptions> = {
  short: { month: 'numeric', day: 'numeric', year: '2-digit' },
  medium: { month: 'short', day: 'numeric', year: 'numeric' },
  long: { month: 'long', day: 'numeric', year: 'numeric' },
  full: { weekday: 'long', month: 'long', day: 'numeric', year: 'numeric' },
}
const clock: DateTimeOptions = { hour: 'numeric', minute: 'numeric', second: 'numeric' }
const timeStyles: Record<string, DateTimeOptions> = {
  short: { hour: 'numeric', minute: 'numeric' },
  medium: clock,
  long: { ...clock, timeZoneName: 'short' },
  full: { ...clock, timeZoneName: 'short' },
}
const numberStyles: Record<string, NumberOptions> = { integer: { maximumFractionDigits: 0 }, currency: { style: 'currency' }, percent: { style: 'percent' } }

/** yMMMd and the others letters of ICU. */
function dateSkeleton(text: string): DateTimeOptions {
  const own: DateTimeOptions = {}
  const size = (n: number) => (n === 2 ? '2-digit' : 'numeric')
  const name = (n: number) => (n === 4 ? 'long' : n === 5 ? 'narrow' : 'short')
  for (const [run] of text.replace(/'[^']*'/g, '').matchAll(/([a-zA-Z])\1*/g)) {
    const n = run.length
    const hour = (hourCycle?: 'h11' | 'h12' | 'h23' | 'h24') => Object.assign(own, { hour: size(n) }, hourCycle && { hourCycle })
    if (run[0] === 'G') own.era = name(n)
    else if (run[0] === 'y') own.year = size(n)
    else if (run[0] === 'M' || run[0] === 'L') own.month = n < 3 ? size(n) : name(n)
    else if (run[0] === 'E') own.weekday = name(n)
    else if (run[0] === 'd') own.day = size(n)
    else if (run[0] === 'j') hour()
    else if (run[0] === 'h') hour('h12')
    else if (run[0] === 'H') hour('h23')
    else if (run[0] === 'K') hour('h11')
    else if (run[0] === 'k') hour('h24')
    else if (run[0] === 'm') own.minute = size(n)
    else if (run[0] === 's') own.second = size(n)
    else if (run[0] === 'S') own.fractionalSecondDigits = Math.min(n, 3) as 1 | 2 | 3
    else if (run[0] === 'z') own.timeZoneName = n < 4 ? 'short' : 'long'
    else if (run[0] !== 'a') throw new IntlError('INVALID_MESSAGE', 'Unknown letter in the date format: ' + run)
  }
  return own
}
const numberWords: Record<string, NumberOptions> = {
  percent: { style: 'percent' },
  '%': { style: 'percent' },
  'compact-short': { notation: 'compact', compactDisplay: 'short' },
  K: { notation: 'compact', compactDisplay: 'short' },
  'compact-long': { notation: 'compact', compactDisplay: 'long' },
  KK: { notation: 'compact', compactDisplay: 'long' },
  scientific: { notation: 'scientific' },
  engineering: { notation: 'engineering' },
  'notation-simple': { notation: 'standard' },
  'group-off': { useGrouping: false },
  ',_': { useGrouping: false },
  'precision-integer': { maximumFractionDigits: 0 },
  '.': { maximumFractionDigits: 0 },
  'sign-auto': { signDisplay: 'auto' },
  'sign-always': { signDisplay: 'always' },
  '+!': { signDisplay: 'always' },
  'sign-never': { signDisplay: 'never' },
  '+_': { signDisplay: 'never' },
  'sign-except-zero': { signDisplay: 'exceptZero' },
  '+?': { signDisplay: 'exceptZero' },
  'sign-accounting': { currencySign: 'accounting' },
  '()': { currencySign: 'accounting' },
  'sign-accounting-always': { signDisplay: 'always', currencySign: 'accounting' },
  '()!': { signDisplay: 'always', currencySign: 'accounting' },
  'unit-width-narrow': { currencyDisplay: 'narrowSymbol', unitDisplay: 'narrow' },
  'unit-width-short': { currencyDisplay: 'symbol', unitDisplay: 'short' },
  'unit-width-full-name': { currencyDisplay: 'name', unitDisplay: 'long' },
  'unit-width-iso-code': { currencyDisplay: 'code' },
}
/** currency/BRL .00, compact-short and the others words of ICU. */
function numberSkeleton(text: string): { options: NumberOptions; scale: number } {
  const options: NumberOptions = {}
  let scale = 1
  for (const item of text.split(/\s+/).filter(Boolean)) {
    const [name, value = ''] = item.split('/')
    const decimals = /^\.(0*)(#*)(\*?)$/.exec(name!)
    const digits = /^(@+)(#*)$/.exec(name!)
    if (Object.hasOwn(numberWords, item)) Object.assign(options, numberWords[item])
    else if (name === 'currency') Object.assign(options, { style: 'currency', currency: value })
    else if (name === 'unit' || name === 'measure-unit') Object.assign(options, { style: 'unit', unit: name === 'unit' ? value : value.replace(/^[a-z]+-/, '') })
    else if (name === 'scale') scale = Number(value)
    else if (decimals) {
      options.minimumFractionDigits = decimals[1]!.length
      if (!decimals[3]) options.maximumFractionDigits = decimals[1]!.length + decimals[2]!.length
    } else if (digits) {
      options.minimumSignificantDigits = digits[1]!.length
      options.maximumSignificantDigits = digits[1]!.length + digits[2]!.length
    } else if (/^0+$/.test(item)) options.minimumIntegerDigits = item.length
    else throw new IntlError('INVALID_MESSAGE', 'Unknown word in the number format: ' + item)
  }
  return { options, scale }
}

const parsed = new Map<string, Part[]>()
function partsOf(text: string) {
  let found = parsed.get(text)
  if (!found) {
    if (parsed.size > 5000) parsed.clear()
    parsed.set(text, (found = parse(text)))
  }
  return found
}
type Values = Record<string, unknown>
interface Drawing {
  config: IntlConfig
  values: Values
  formats: Formats
  keyed: (value: unknown, key: string) => unknown
  turn: { n: number }
}
function draw(parts: Part[], own: Drawing, count?: number): string | unknown[] {
  const { config, values, formats } = own
  const list: unknown[] = []
  const add = (value: unknown) => {
    if (typeof value === 'string' && typeof list.at(-1) === 'string') list.push((list.pop() as string) + value)
    else list.push(value)
  }
  for (const part of parts) {
    if (typeof part === 'string') add(part)
    else if ('count' in part) add(numbers(config.locale).format(count!))
    else {
      const name = 'tag' in part ? part.tag : part.arg
      if (!Object.hasOwn(values, name)) throw new IntlError('FORMATTING_ERROR', 'The value "' + name + '" was not given')
      const value = values[name]
      if ('tag' in part) {
        if (typeof value !== 'function') throw new IntlError('FORMATTING_ERROR', 'The value "' + name + '" needs to be a function')
        const inside = draw(part.inside, own, count)
        for (const item of [value(inside)].flat()) add(typeof item === 'string' ? item : own.keyed(item, name + own.turn.n++))
      } else if (!part.kind) add(value === null || value === undefined ? '' : typeof value === 'object' ? own.keyed(value, name + own.turn.n++) : String(value))
      else if (part.kind === 'number') {
        const { style } = part
        const { options, scale } = style?.startsWith('::') ? numberSkeleton(style.slice(2)) : { options: style ? named({ ...numberStyles, ...formats.number }, style) : undefined, scale: 1 }
        add(numbers(config.locale, options).format(scale === 1 ? (value as number) : (value as number) * scale))
      } else if (part.kind === 'date' || part.kind === 'time') {
        const { style } = part
        const plain = part.kind === 'date' ? dateStyles : timeStyles
        const options = style?.startsWith('::') ? dateSkeleton(style.slice(2)) : style ? named({ ...plain, ...formats.dateTime }, style) : plain.medium!
        add(dates(config.locale, { ...(config.timeZone && { timeZone: config.timeZone }), ...options }).format(value as Date))
      } else {
        const { options, offset, kind } = part as Extract<Part, { offset: number }>
        let picked: Part[] | undefined
        let left = count
        if (kind === 'select') picked = options[String(value)]
        else {
          left = Number(value) - offset
          picked = options['=' + value] ?? options[plurals(config.locale, { type: kind === 'plural' ? 'cardinal' : 'ordinal' }).select(left)]
        }
        for (const item of [draw(picked ?? options.other!, own, left)].flat()) add(item)
      }
    }
  }
  return list.every((item) => typeof item === 'string') ? list.join('') : list
}
function named<T>(styles: Record<string, T>, name: string): T {
  if (!Object.hasOwn(styles, name)) throw new IntlError('MISSING_FORMAT', 'The format "' + name + '" does not exist')
  return styles[name]!
}
function find(tree: unknown, path: string): unknown {
  for (const name of path.split('.')) {
    if (tree === null || typeof tree !== 'object' || !Object.hasOwn(tree, name)) return
    tree = (tree as Tree)[name]
  }
  return tree
}

type Plain = Record<string, string | number | bigint | boolean | Date | null | undefined>
/** N: the namespace. Rich: what the tags may return. */
export interface Translator<N = undefined, Rich = Child> {
  (key: MessageKey<N>, values?: Plain, formats?: Formats): string
  /** With functions for the tags: t.rich('terms', { link: (text) => <a href="/terms">{text}</a> }). */
  // biome-ignore lint/suspicious/noExplicitAny: each library has its own children
  rich(key: MessageKey<N>, values?: Record<string, Plain[string] | Rich | ((inside: any) => Rich)>, formats?: Formats): Rich
  /** The same, with functions that receive and return text. */
  markup(key: MessageKey<N>, values?: Record<string, Plain[string] | ((inside: string) => string)>, formats?: Formats): string
  /** The message as it is written, or a list or an object. */
  // biome-ignore lint/suspicious/noExplicitAny: the shape is the one of the file
  raw(key: MessageKey<N> | (string & {})): any
  has(key: MessageKey<N> | (string & {})): boolean
}
export interface ExtractedMessage<V> {
  /** A key of your own, when the same text needs two translations. */
  id?: string
  /** The text, in the language of tessurix.extract.sourceLocale. */
  message: string
  /** For who translates. */
  description?: string
  values?: V
  formats?: Formats
}
type Extracts<V, R> = (message: string | ExtractedMessage<V>, values?: V, formats?: Formats) => R
/** The t of useExtracted(): t('Hello, {name}!', { name }). The text needs to be written in the call. */
export type Extractor<Rich = Child> = Extracts<Plain, string> & {
  // biome-ignore lint/suspicious/noExplicitAny: each library has its own children
  rich: Extracts<Record<string, Plain[string] | Rich | ((inside: any) => Rich)>, Rich>
  markup: Extracts<Record<string, Plain[string] | ((inside: string) => string)>, string>
}
/** The build changes the texts to their keys. Without it, such as in a test, the texts of the code appear. */
export function makeExtractor<Rich>(config: IntlConfig, keyed: Drawing['keyed']): Extractor<Rich> {
  const draws = (kind?: 'rich' | 'markup') => (given: string | ExtractedMessage<Values>, values?: Values, formats?: Formats) => {
    const { message, values: own = values, formats: styles = formats } = typeof given === 'string' ? { message: given } : given
    const t = makeTranslator<undefined, Rich>({ ...config, messages: { text: message } }, undefined, keyed) as unknown as Record<string, Extracts<Values, unknown>> & Extracts<Values, unknown>
    return kind ? t[kind]!('text', own, styles) : t('text', own, styles)
  }
  return Object.assign(draws(), { rich: draws('rich'), markup: draws('markup') }) as unknown as Extractor<Rich>
}
const reported = (config: IntlConfig, error: IntlError) => (config.onError ? config.onError(error) : console.error(error))
const same = (value: unknown) => value
/** For the libraries that need a key in each element. */
export function makeTranslator<N, Rich>(config: IntlConfig, namespace: string | undefined, keyed: Drawing['keyed']): Translator<N, Rich> {
  const { messages } = config
  const tree = namespace && messages ? find(messages, namespace) : messages
  const full = (key: string) => (namespace ? namespace + '.' + key : key)
  function missed(error: IntlError, key: string) {
    reported(config, error)
    return config.getMessageFallback?.({ error, key, ...(namespace !== undefined && { namespace }) }) ?? full(key)
  }
  const absent = (key: string) =>
    new IntlError('MISSING_MESSAGE', full(key) + ' in "' + config.locale + '"' + (messages ? '' : typeof document === 'undefined' ? '. Return messages in src/pages/_intl.server.ts' : '. Put <IntlProvider> around the page, in the layout'))
  function write(key: string, values?: Values, formats?: Formats): string | unknown[] {
    const text = find(tree, key)
    if (text === undefined || text === null) return missed(absent(key), key)
    if (typeof text !== 'string') return missed(new IntlError('INSUFFICIENT_PATH', full(key) + ' is not a text'), key)
    if (!/[{<'}]/.test(text)) return text
    try {
      return draw(partsOf(text), {
        config,
        values: values ?? {},
        formats: { dateTime: { ...config.formats?.dateTime, ...formats?.dateTime }, number: { ...config.formats?.number, ...formats?.number } },
        keyed,
        turn: { n: 0 },
      })
    } catch (error) {
      return missed(error instanceof IntlError ? error : new IntlError('FORMATTING_ERROR', full(key) + ': ' + (error as Error).message), key)
    }
  }
  const text = (key: string, values?: Values, formats?: Formats) => {
    const result = write(key, values, formats)
    return typeof result === 'string' ? result : missed(new IntlError('INVALID_MESSAGE', full(key) + ' has elements: use t.rich()'), key)
  }
  const raw = (key: string) => {
    const value = find(tree, key)
    return value === undefined ? missed(absent(key), key) : value
  }
  return Object.assign(text, { rich: write, markup: text, raw, has: (key: string) => find(tree, key) !== undefined }) as unknown as Translator<N, Rich>
}

// ---------- Dates, numbers and lists ----------
type Moment = Date | number
type Unit = 'second' | 'minute' | 'hour' | 'day' | 'week' | 'month' | 'quarter' | 'year'
const seconds: Record<Unit, number> = { second: 1, minute: 60, hour: 3600, day: 86400, week: 604800, month: 2628000, quarter: 7884000, year: 31536000 }
const units: Unit[] = ['year', 'month', 'week', 'day', 'hour', 'minute']
export interface RelativeOptions {
  now?: Moment | undefined
  /** Default: the biggest one that fits. */
  unit?: Unit | `${Unit}s` | undefined
  style?: Intl.RelativeTimeFormatStyle | undefined
  numberingSystem?: string | undefined
}
export interface Formatter {
  dateTime(value: Moment, format?: FormatName<'dateTime'> | DateTimeOptions, changes?: DateTimeOptions): string
  dateTimeRange(start: Moment, end: Moment, format?: FormatName<'dateTime'> | DateTimeOptions, changes?: DateTimeOptions): string
  number(value: number | bigint, format?: FormatName<'number'> | NumberOptions, changes?: NumberOptions): string
  /** 'in 2 hours'. The second argument is the moment of the comparison. Default: now of the configuration, or this moment. */
  relativeTime(value: Moment, options?: Moment | RelativeOptions): string
  /** Texts, or elements. With elements, the answer is a list. */
  list<T>(items: Iterable<T>, format?: FormatName<'list'> | Intl.ListFormatOptions, changes?: Intl.ListFormatOptions): T extends object ? (T | string)[] : string
  displayName(code: string, format: FormatName<'displayName'> | Intl.DisplayNamesOptions, changes?: Partial<Intl.DisplayNamesOptions>): string | undefined
}
export function createFormatter(config: IntlConfig): Formatter {
  const { locale, timeZone, formats } = config
  function using<O extends object, T>(styles: Record<string, O> | undefined, format: string | O | undefined, changes: object | undefined, run: (options: O) => T, instead: () => T): T {
    try {
      return run({ ...(typeof format === 'string' ? named(styles ?? {}, format) : format), ...changes } as O)
    } catch (error) {
      reported(config, error instanceof IntlError ? error : new IntlError('FORMATTING_ERROR', (error as Error).message))
      return instead()
    }
  }
  const zoned = (options: DateTimeOptions) => dates(locale, { ...(timeZone && { timeZone }), ...options })
  const own: Formatter = {
    dateTime: (value, format, changes) => using(formats?.dateTime, format as never, changes, (options: DateTimeOptions) => zoned(options).format(value), () => String(value)),
    dateTimeRange: (start, end, format, changes) =>
      using(formats?.dateTime, format as never, changes, (options: DateTimeOptions) => zoned(options).formatRange(start, end), () => own.dateTime(start) + ' – ' + own.dateTime(end)),
    number: (value, format, changes) => using(formats?.number, format as never, changes, (options: NumberOptions) => numbers(locale, options).format(value), () => String(value)),
    relativeTime(value, given) {
      const options: RelativeOptions = given instanceof Date || typeof given === 'number' ? { now: given } : (given ?? {})
      return using(undefined, options, undefined, ({ now, unit, style, numberingSystem }) => {
        const distance = (new Date(value).getTime() - new Date(now ?? config.now ?? Date.now()).getTime()) / 1000
        const size = (unit?.replace(/s$/, '') ?? units.find((name) => Math.abs(distance) >= seconds[name]) ?? 'second') as Unit
        const rest: Intl.RelativeTimeFormatOptions = { numeric: size === 'second' ? 'auto' : 'always', ...(style && { style }), ...(numberingSystem && { numberingSystem }) }
        return kept('r', locale, rest, () => new Intl.RelativeTimeFormat(locale, rest)).format(Math.round(distance / seconds[size]), size)
      }, () => String(value))
    },
    list(items, format, changes) {
      const all = [...items]
      const elements = all.some((item) => item !== null && typeof item === 'object')
      const texts = all.map((item, i) => (elements ? String(i) : String(item)))
      return using(formats?.list, format as never, changes, (options: Intl.ListFormatOptions) => {
        const lists = kept('l', locale, options, () => new Intl.ListFormat(locale, options))
        return elements ? lists.formatToParts(texts).map((part) => (part.type === 'element' ? all[Number(part.value)]! : part.value)) : lists.format(texts)
      }, () => (elements ? (all as unknown[]) : texts.join(', '))) as never
    },
    displayName: (code, format, changes) =>
      using(formats?.displayName, format as never, changes, (options: Intl.DisplayNamesOptions) => kept('c', locale, options, () => new Intl.DisplayNames(locale, options)).of(code), () => code),
  }
  return own
}
/** Without the configuration of the page, such as in a job or in a test. */
export function createTranslator<N extends Namespace | undefined = undefined>({ namespace, ...config }: IntlConfig & { namespace?: N }): Translator<N> {
  return makeTranslator(config, namespace as string | undefined, same)
}
/** Whether a text is one of the languages, for the types. */
export const hasLocale = <L extends string>(locales: readonly L[], value: unknown): value is L => locales.includes(value as L)

// ---------- The page ----------
export interface IntlRequest {
  /** Language asked for in getTranslations({ locale }), or else the one of the address. */
  locale: string | undefined
  /** The same, for code that waits for it. */
  requestLocale: Promise<string | undefined>
}
/** export default of src/pages/_intl.server.ts. It runs once for each page that is drawn. */
export const defineIntl = (load: (request: IntlRequest) => IntlConfig | Promise<IntlConfig>) => load

interface Server {
  /** Configuration of the page that is being drawn. */
  now(): IntlConfig | undefined
  load(locale?: string): Promise<IntlConfig>
}
const server = () => (globalThis as { [key: symbol]: unknown })[Symbol.for('tessurix.intl')] as Server | undefined
function join(a: Tree, b: Tree): Tree {
  const all = { ...a }
  for (const [name, value] of Object.entries(b)) all[name] = value && typeof value === 'object' && !Array.isArray(value) && all[name] && typeof all[name] === 'object' ? join(all[name], value) : value
  return all
}
let read: { list: Element[]; config: IntlConfig } | undefined
/** In the browser, what the IntlProvider of the page sent. */
function fromPage(): IntlConfig {
  const list = [...document.querySelectorAll('script[data-tx-intl]')]
  if (read && read.list.length === list.length && list.every((el, i) => el === read!.list[i])) return read.config
  let config: IntlConfig = { locale: document.documentElement.lang || 'en' }
  for (const el of list) {
    const next = JSON.parse(el.textContent!) as IntlConfig
    const now = el.getAttribute('data-now')
    config = { ...config, ...next, messages: join(config.messages ?? {}, next.messages ?? {}), ...(now && { now: new Date(Number(now)) }) }
  }
  read = { list, config }
  return config
}
/** Configuration of the page, on the server and in the browser. */
export const intlNow = (): IntlConfig => (typeof document === 'undefined' ? (server()?.now() ?? { locale: addressLocale() || 'en' }) : fromPage())

const translators = new WeakMap<IntlConfig, Map<string, unknown>>()
/** The same configuration and namespace give the same function. */
export function translatorOf<T>(config: IntlConfig, namespace: string | undefined, create: () => T): T {
  let own = translators.get(config)
  if (!own) translators.set(config, (own = new Map()))
  const key = namespace ?? ''
  if (!own.has(key)) own.set(key, create())
  return own.get(key) as T
}
const formatters = new WeakMap<IntlConfig, Formatter>()
export function formatterOf(config: IntlConfig): Formatter {
  let own = formatters.get(config)
  if (!own) formatters.set(config, (own = createFormatter(config)))
  return own
}
const translate = <N>(config: IntlConfig, namespace?: string) => translatorOf(config, namespace, () => makeTranslator<N, Child>(config, namespace, same))

const extractor = (config: IntlConfig) => translatorOf(config, 'extract:', () => makeExtractor<Child>(config, same))

/** Texts of the page: const t = useTranslations('Cart'), and then t('title'). */
export const useTranslations = <N extends Namespace | undefined = undefined>(namespace?: N): Translator<N> => translate<N>(intlNow(), namespace as string | undefined)
/** Texts written in the component: const t = useExtracted(), and then t('Hello!'). The build puts them in the files of messages. */
export const useExtracted = (_namespace?: string): Extractor => extractor(intlNow())
export const useFormatter = (): Formatter => formatterOf(intlNow())
export const useLocale = (): Locale => intlNow().locale as Locale
export const useTimeZone = (): string => zoneOf(intlNow())
export const useMessages = (): Messages => (intlNow().messages ?? {}) as Messages
export const zoneOf = (config: IntlConfig) => config.timeZone ?? new Intl.DateTimeFormat().resolvedOptions().timeZone
/** now of the configuration, or this moment. With updateInterval, in milliseconds, a signal that follows the clock. */
export function useNow(): Date
export function useNow(options: { updateInterval: number }): Readable<Date>
export function useNow(options?: { updateInterval: number }): Date | Readable<Date> {
  const first = intlNow().now ?? new Date()
  if (!options) return first
  const now = signal(first)
  effect(() => {
    const timer = setInterval(() => now.set(new Date()), options.updateInterval)
    return () => clearInterval(timer)
  })
  return now
}

interface Asked<N> {
  /** Another language, or the one of the arguments inside cache(). */
  locale?: string | undefined
  namespace?: N
}
async function loaded(locale?: string): Promise<IntlConfig> {
  const own = server()
  if (!own) throw Error('This function only works in .server files, with src/pages/_intl.server.ts')
  return own.load(locale)
}
/** The same as useTranslations(), for async functions, metadata, actions and handlers. */
export async function getTranslations<N extends Namespace | undefined = undefined>(asked?: N | Asked<N>): Promise<Translator<N>> {
  const { locale, namespace } = (typeof asked === 'object' ? asked : { namespace: asked }) as Asked<string>
  return translate<N>(await loaded(locale), namespace)
}
/** The same as useExtracted(), for async functions, metadata, actions and handlers. */
export const getExtracted = async (asked?: string | Asked<string>): Promise<Extractor> => extractor(await loaded(typeof asked === 'object' ? asked.locale : undefined))
export const getFormatter = async (asked?: Asked<never>): Promise<Formatter> => formatterOf(await loaded(asked?.locale))
export const getMessages = async (asked?: Asked<never>): Promise<Messages> => ((await loaded(asked?.locale)).messages ?? {}) as Messages
export const getTimeZone = async (asked?: Asked<never>): Promise<string> => zoneOf(await loaded(asked?.locale))
export const getNow = async (asked?: Asked<never>): Promise<Date> => (await loaded(asked?.locale)).now ?? new Date()
export const getLocale = async (): Promise<Locale> => (await loaded()).locale as Locale

function pick(messages: Tree, paths: readonly string[]): Tree {
  let all: Tree = {}
  for (const path of paths) {
    const value = find(messages, path)
    if (value === undefined) throw Error('IntlProvider: there are no messages in "' + path + '"')
    all = join(all, path.split('.').reduceRight((inside: unknown, name) => ({ [name]: inside }), value) as Tree)
  }
  return all
}
export interface IntlProviderProps {
  /** Only these groups of messages, or messages, go to the browser. */
  namespaces?: readonly (Known extends true ? Paths<Messages> : string)[] | undefined
  /** Other messages, or null for none. Default: all the messages of the page. */
  messages?: Tree | null | undefined
  locale?: string | undefined
  timeZone?: string | undefined
  now?: Date | undefined
  formats?: Formats | null | undefined
  children?: Child
}
/** In a .server.tsx layout or page: sends the texts to the client components. Without it, they stay on the server. */
export function IntlProvider({ namespaces, messages, locale, timeZone, now, formats, children }: IntlProviderProps): HTMLElement {
  const page = intlNow()
  const texts = messages === null ? undefined : (messages ?? page.messages)
  const own = { locale: locale ?? page.locale, timeZone: timeZone ?? zoneOf(page), formats: formats === null ? undefined : (formats ?? page.formats), messages: texts && namespaces ? pick(texts, namespaces) : texts }
  const moment = now ?? page.now
  return [
    h(Script, { type: 'application/json', 'data-tx-intl': '', ...(moment && { 'data-now': String(moment.getTime()) }), children: JSON.stringify(own).replaceAll('<', '\\u003c') }),
    children,
  ] as unknown as HTMLElement
}

// ---------- Addresses ----------
type Value = string | number | boolean
/** A page and its values: { pathname: '/blog/[slug]', params: { slug: 'oi' }, query: { page: 2 } }. */
export interface IntlAddress {
  pathname: string
  params?: Readonly<Record<string, Value | readonly Value[] | undefined>> | undefined
  query?: Readonly<Record<string, Value | readonly Value[] | null | undefined>> | undefined
  hash?: string | undefined
}
export type IntlHref = string | IntlAddress
/** Text of an address, without the language. */
export function addressIn(href: IntlHref): string {
  if (typeof href === 'string') return href
  const { pathname, params = {}, query = {}, hash } = href
  const path = pathname.replace(/\/?\[(\[?)(?:\.\.\.)?([\w-]+)\]\]?/g, (part, optional: string, name: string) => {
    const value = params[name]
    if (value === undefined && !optional) throw Error('Missing param ' + name + ' in ' + pathname)
    const parts = [value ?? []].flat().map((item) => encodeURIComponent(String(item)))
    return parts.length ? (part.startsWith('/') ? '/' : '') + parts.join('/') : ''
  })
  const search = new URLSearchParams()
  for (const [name, value] of Object.entries(query)) for (const item of [value ?? []].flat()) search.append(name, String(item))
  return (path || '/') + (search.size ? '?' + search : '') + (hash ? hash.replace(/^#?/, '#') : '')
}
interface Place {
  href: IntlHref
  locale?: string | undefined
}
/** Address of a page in a language, such as for a sitemap or an e-mail. */
export const getPathname = ({ href, locale }: Place): string => localePath(addressIn(href), locale, false)
/** The server changes the address to the one of its language. */
const target = (to: IntlHref | Place) => {
  const { href, locale } = typeof to === 'object' && 'href' in to ? to : { href: to, locale: undefined }
  const path = addressIn(href)
  return locale && getLocales().includes(locale) && /^\/(?![\\/])/.test(path) ? '/' + locale + (path === '/' ? '' : path) : path
}
/** redirect() that also opens another language: redirect({ href: '/about', locale: 'pt-BR' }). */
export function redirect(to: IntlHref | Place, type?: RedirectType): never {
  return move(target(to) as Route<string>, type)
}
export function permanentRedirect(to: IntlHref | Place): never {
  return moveForever(target(to))
}
export type IntlLinkProps = Omit<Parameters<typeof PageLink>[0], 'href'> & { href: IntlHref }
/** Link that also receives { pathname, params, query, hash }. */
export const Link = ({ href, ...props }: IntlLinkProps): HTMLElement => h(PageLink as (props: object) => HTMLElement, { ...props, href: addressIn(href) })
