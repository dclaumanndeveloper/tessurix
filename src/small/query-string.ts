// Query texts of addresses, with several ways of writing lists. The names of the query-string package.
export type ArrayFormat = 'bracket' | 'index' | 'comma' | 'separator' | 'bracket-separator' | 'colon-list-separator' | 'none'
type Sort = ((itemLeft: string, itemRight: string) => number) | boolean
export interface ParseOptions {
  readonly decode?: boolean
  readonly arrayFormat?: ArrayFormat
  readonly arrayFormatSeparator?: string
  readonly sort?: Sort
  readonly parseNumbers?: boolean
  readonly parseBooleans?: boolean
  readonly parseFragmentIdentifier?: boolean
  /** The type of each name, whatever the other options say. */
  readonly types?: Record<string, 'boolean' | 'string' | 'number' | 'string[]' | 'number[]' | ((value: string) => unknown)>
}
// biome-ignore lint/suspicious/noExplicitAny: with the types option, the value can be anything.
export type ParsedQuery<T = string> = Record<string, T | null | (T | null)[] | any>
export interface ParsedUrl {
  readonly url: string
  readonly query: ParsedQuery
  readonly fragmentIdentifier?: string
}
export interface StringifyOptions {
  readonly strict?: boolean
  readonly encode?: boolean
  readonly arrayFormat?: ArrayFormat
  readonly arrayFormatSeparator?: string
  readonly sort?: Sort
  readonly skipNull?: boolean
  readonly skipEmptyString?: boolean
  readonly replacer?: (key: string, value: unknown) => unknown
}
export type Stringifiable = string | boolean | number | bigint | null | undefined
export type StringifiableRecord = Record<string, Stringifiable | readonly Stringifiable[]>
export interface UrlObject {
  readonly url: string
  readonly query?: StringifiableRecord
  readonly fragmentIdentifier?: string
}

type Query = Record<string, unknown>
type Settings = { decode: boolean; encode: boolean; strict: boolean; arrayFormat: ArrayFormat; arrayFormatSeparator: string } & Omit<ParseOptions, 'types'> & StringifyOptions & { types?: ParseOptions['types'] }

function settings(options: object | undefined): Settings {
  const given = Object.fromEntries(Object.entries(options ?? {}).filter(([, value]) => value !== undefined))
  const result = { decode: true, encode: true, strict: true, arrayFormat: 'none', arrayFormatSeparator: ',', ...given } as Settings
  const mark = result.arrayFormatSeparator
  if (typeof mark !== 'string' || mark.length !== 1) throw TypeError('arrayFormatSeparator must be a single character')
  if (!mark.trim()) throw TypeError('arrayFormatSeparator must not be whitespace, since parse() ignores leading and trailing whitespace in the query')
  if (/\p{Surrogate}/u.test(mark)) throw TypeError('arrayFormatSeparator must not be a lone surrogate, since it cannot be percent-encoded')
  return result
}
/** These have all the items in one value, with something between them. */
const joins = ({ arrayFormat }: Settings) => /^(comma|(bracket-)?separator)$/.test(arrayFormat)
const hex = (sign: string) => '%' + (sign.codePointAt(0) as number).toString(16).toUpperCase().padStart(2, '0')

/** A code that is not right becomes the replacement sign, and the rest of the text is still read. */
function decodeText(text: string): string {
  try {
    return decodeURIComponent(text)
  } catch {
    const decoder = new TextDecoder('utf-8', { ignoreBOM: true })
    return text.replace(/(?:%[\da-f]{2})+/gi, (codes) => decoder.decode(Uint8Array.from(codes.slice(1).split('%'), (code) => Number.parseInt(code, 16))))
  }
}
function encode(value: unknown, options: Settings): string {
  const type = typeof value
  if (type === 'function' || type === 'symbol' || (type === 'object' && value !== null)) {
    throw TypeError(`Unsupported value type: ${type}. Supported types are string, number, bigint, boolean, null, and undefined. Use the \`replacer\` option to transform other types.`)
  }
  if (!options.encode) return value as string
  const text = encodeURIComponent(String(value).replace(/\p{Surrogate}/gu, '\ufffd'))
  return options.strict ? text.replace(/[!'()*]/g, hex) : text
}
/** The separator inside an item is written with its code, so it does not cut the item. */
function encodeItem(value: unknown, options: Settings): string {
  const whole = encode(value, options)
  const mark = options.arrayFormatSeparator
  if (!options.encode || !String(value).includes(mark)) return whole
  const code = encodeURIComponent(mark)
  return String(value)
    .split(mark)
    .map((item) => encode(item, options))
    .join(code === mark ? hex(mark) : code)
}

const split = (text: string, mark: string): [string, string | undefined] => {
  const at = text.indexOf(mark)
  return at === -1 ? [text, undefined] : [text.slice(0, at), text.slice(at + 1)]
}
const afterOf = (text: string, mark: string) => {
  const at = text.indexOf(mark)
  return at === -1 ? '' : text.slice(at)
}
const readNumber = (value: unknown) => {
  const text = typeof value === 'string' ? value.trim() : ''
  const number = Number(text)
  return text && (Number.isFinite(number) || /^[+-]?Infinity$/.test(text)) ? number : value
}
function readValue(value: string | null, options: Settings, type?: string | ((value: string) => unknown)): unknown {
  if (typeof value === 'string' && type === 'string') return value
  if (typeof value === 'string' && typeof type === 'function') return type(value)
  const lower = value?.toLowerCase()
  if (type === 'boolean') return value === null || lower === 'true' || lower === '1' ? true : lower === 'false' || lower === '0' ? false : value
  if (type === 'string[]' || type === 'number[]') return options.arrayFormat === 'none' ? value : [readValue(value, options, type.slice(0, -2))]
  if (type === 'number') return readNumber(value)
  if (value !== null && options.parseBooleans && (lower === 'true' || lower === 'false')) return lower === 'true'
  return options.parseNumbers ? readNumber(value) : value
}

/** The query of an address, without the ?. */
export function extract(url: string): string {
  return afterOf(split(url, '#')[0], '?').slice(1)
}

export function parse(query: string, given?: ParseOptions): ParsedQuery {
  const options = settings(given)
  const { arrayFormat, arrayFormatSeparator: separator } = options
  const decode = (text: string) => (options.decode ? decodeText(text) : text)
  const found = Object.create(null) as Query
  if (typeof query !== 'string') return found
  const text = query.trim().replace(/^[#&?]/, '')
  /** The number that the next item of each name gets. */
  const next = new Map<string, number>()
  const mark = { bracket: /\[\]$/, 'bracket-separator': /\[\]$/, 'colon-list-separator': /:list$/, index: /\[(\d*)\]$/ }[arrayFormat as 'index']

  for (const part of text.split('&')) {
    if (!part) continue
    const [name, raw = null] = split(options.decode ? part.replaceAll('+', ' ') : part, '=')
    const marked = mark?.exec(decode(name))
    const key = mark ? decode(name).replace(mark, '') : decode(name)
    const before = found[key]
    if (arrayFormat === 'index') {
      const value = raw === null ? null : decode(raw)
      if (before === undefined && !marked) {
        found[key] = value
        continue
      }
      if (before === undefined) found[key] = {}
      else if (typeof before !== 'object' || before === null) {
        found[key] = { '': before }
        next.set(key, 1)
      }
      const index = marked?.[1] || (next.get(key) ?? 0)
      ;(found[key] as Query)[index] = value
      next.set(key, Math.max(next.get(key) ?? 0, Number(index) + 1))
      continue
    }
    const cuts = raw !== null && (arrayFormat === 'bracket-separator' ? !!marked : joins(options) && raw.includes(separator))
    const values = cuts ? raw.split(separator).map(decode) : marked && raw === null && arrayFormat === 'bracket-separator' ? [] : [raw === null ? null : decode(raw)]
    if (before !== undefined) found[key] = [...(Array.isArray(before) ? before : [before]), ...values]
    else found[key] = cuts || marked ? values : values[0]
  }

  const types = given?.types ?? {}
  const keys = Object.keys(found)
  if (options.sort !== false) keys.sort(typeof options.sort === 'function' ? options.sort : undefined)
  const result = Object.create(null) as Query
  for (const key of keys) {
    const type = Object.hasOwn(types, key) ? types[key] : undefined
    let value = found[key]
    if (typeof value === 'object' && value !== null && !Array.isArray(value)) {
      const items = value as Query
      const order = Object.keys(items).sort()
      value = order.sort((a, b) => Number(a) - Number(b)).map((index) => items[index])
    }
    if (!Array.isArray(value)) result[key] = readValue(value as string | null, options, type)
    else if (type === 'string') result[key] = value.join(separator)
    else result[key] = value.map((item) => readValue(item, options, typeof type === 'string' ? type.replace('[]', '') : type))
  }
  return result
}

export function stringify(object: Record<string, unknown> | object, given?: StringifyOptions): string {
  if (!object) return ''
  const options = settings(given)
  const { arrayFormat, replacer } = options
  const isOut = (value: unknown) => value === undefined || (options.skipNull && value === null) || (options.skipEmptyString && value === '')
  const inOne = joins(options)
  const source = object as Query
  const keys = Object.keys(source).filter((key) => key !== '__proto__')
  if (options.sort !== false) keys.sort(typeof options.sort === 'function' ? options.sort : undefined)
  const parts: (string | undefined)[] = keys.map((key) => {
    const value = replacer ? replacer(key, source[key]) : source[key]
    if (isOut(value)) return undefined
    if (value === null) return encode(key, options)
    if (!Array.isArray(value)) return `${encode(key, options)}=${arrayFormat === 'comma' || arrayFormat === 'separator' ? encodeItem(value, options) : encode(value, options)}`
    // An item that the replacer takes out does not count. Without it, neither does an empty one.
    const items = (replacer ? value.map((item, index) => replacer(`${key}[${index}]`, item)) : value).filter((item) => !isOut(item))
    const name = () => encode(key, options)
    if (!items.length) return arrayFormat === 'bracket-separator' ? `${name()}[]` : undefined
    if (inOne) return `${name()}${arrayFormat === 'bracket-separator' ? '[]' : ''}=${items.map((item) => encodeItem(item === null ? '' : item, options)).join(options.arrayFormatSeparator)}`
    return items
      .map((item, index) => {
        const mark = arrayFormat === 'index' ? `[${index}]` : arrayFormat === 'bracket' ? '[]' : arrayFormat === 'colon-list-separator' ? ':list' : ''
        return name() + mark + (item === null ? '' : '=' + encode(item, options))
      })
      .join('&')
  })
  return parts.filter(Boolean).join('&')
}

export function parseUrl(url: string, options?: ParseOptions): ParsedUrl {
  const [address, hash] = split(url.trim(), '#')
  const query = parse(extract(address), options)
  return { url: split(address, '?')[0], query, ...(options?.parseFragmentIdentifier && hash && { fragmentIdentifier: (options.decode ?? true) ? decodeText(hash) : hash }) }
}

export function stringifyUrl(object: UrlObject, given?: StringifyOptions): string {
  const options = settings(given)
  const input = object.url.trim()
  const { types: _types, parseNumbers: _numbers, parseBooleans: _booleans, ...rest } = { ...given } as Record<string, unknown>
  let query: Query = parse(extract(input), { sort: false, ...rest, decode: options.encode } as ParseOptions)
  const added = { ...object.query } as Query
  if (!options.encode) {
    // The names are not decoded here, so the same name can come in two ways.
    const same = (key: string) => decodeText(key.replaceAll('+', ' '))
    query = Object.fromEntries(
      Object.entries(query).map(([key, value]) => {
        const other = Object.keys(added).find((one) => same(one) === same(key))
        return other === undefined ? [key, value] : [other, added[other]]
      }),
    )
  }
  const text = stringify({ ...query, ...added }, options)
  let hash = afterOf(input, '#')
  if (typeof object.fragmentIdentifier === 'string') {
    hash = object.fragmentIdentifier && `#${object.fragmentIdentifier}`
    if (options.encode) {
      const page = new URL('https://localhost')
      page.hash = hash.replace(/[\t\n\r%]/g, hex)
      hash = page.hash
    }
  }
  return split(split(input, '#')[0], '?')[0] + (text && `?${text}`) + hash
}

type Filter = readonly string[] | ((key: string, value: unknown) => boolean)
const tester = (filter: Filter) => (typeof filter === 'function' ? filter : (key: string) => filter.includes(key))

/** The address with only these names in the query. */
export function pick(url: string, filter: Filter, options?: ParseOptions & StringifyOptions): string {
  const test = tester(filter)
  const decode = options?.encode === undefined ? true : !!options.encode
  const { types: _types, parseNumbers: _numbers, parseBooleans: _booleans, ...rest } = { ...options }
  const { url: address, query } = parseUrl(url, { ...rest, decode })
  const values = parse(extract(url), { ...options, decode })
  const kept = Object.fromEntries(Object.entries(query).filter(([key]) => test(key, values[key])))
  return stringifyUrl({ url: address + afterOf(url, '#'), query: kept as StringifiableRecord }, options)
}
/** The address without these names in the query. */
export function exclude(url: string, filter: Filter, options?: ParseOptions & StringifyOptions): string {
  const test = tester(filter)
  return pick(url, (key, value) => !test(key, value), options)
}

export default { parse, stringify, extract, parseUrl, stringifyUrl, pick, exclude }
