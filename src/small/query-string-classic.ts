// The versions 7 to 9 of query-string. 7 and 8 cut a list at a comma that came with its code, and all of them keep a text that has a wrong code.
import type { ArrayFormat, ParsedQuery, ParsedUrl, ParseOptions as OptionsOfToday, StringifiableRecord, StringifyOptions as TextOptionsOfToday, UrlObject } from './query-string.js'

export type { ParsedQuery, ParsedUrl, Stringifiable, StringifiableRecord, UrlObject } from './query-string.js'
export type ParseOptions = Omit<OptionsOfToday, 'types'>
export type StringifyOptions = Omit<TextOptionsOfToday, 'replacer'>
type Query = Record<string, unknown>
type Settings = { decode: boolean; encode: boolean; strict: boolean; arrayFormat: ArrayFormat; arrayFormatSeparator: string } & ParseOptions & StringifyOptions

function settings(options: object | undefined): Settings {
  const result = { decode: true, encode: true, strict: true, arrayFormat: 'none', arrayFormatSeparator: ',', ...options } as Settings
  if (typeof result.arrayFormatSeparator !== 'string' || result.arrayFormatSeparator.length !== 1) throw TypeError('arrayFormatSeparator must be single character string')
  return result
}
/** cuts: a comma with its code also cuts. reads: stringifyUrl() reads the address with the same options. hash: how the text after # is written. */
type Rules = { cuts: boolean; reads?: boolean; hash: (text: string, options: StringifyOptions | undefined) => string }
const joins = (format: ArrayFormat) => /^(comma|(bracket-)?separator)$/.test(format)

function decodeText(text: string): string {
  try {
    return decodeURIComponent(text)
  } catch {
    // Each letter by itself. What is not a letter stays as it came.
    return text.replace(/(%[\da-f]{2})+/gi, (codes) => {
      let result = ''
      for (let at = 0; at < codes.length; ) {
        let end = Math.min(codes.length, at + 12)
        for (; end > at; end -= 3) {
          try {
            result += decodeURIComponent(codes.slice(at, end))
            break
          } catch {}
        }
        if (end === at) result += codes.slice(at, (end = at + 3))
        at = end
      }
      return result
    })
  }
}
const encode = (value: unknown, options: Settings): string => {
  if (!options.encode) return value as string
  const text = encodeURIComponent(value as string)
  return options.strict ? text.replace(/[!'()*]/g, (sign) => '%' + sign.charCodeAt(0).toString(16).toUpperCase()) : text
}
const split = (text: string, mark: string): [string, string | undefined] => {
  const at = text.indexOf(mark)
  return at === -1 ? [text, undefined] : [text.slice(0, at), text.slice(at + 1)]
}
const hashOf = (url: string) => {
  const hash = split(url, '#')[1]
  return hash === undefined ? '' : '#' + hash
}
const readValue = (value: string | null, { parseNumbers, parseBooleans }: Settings): unknown => {
  if (value === null) return value
  if (parseNumbers && value.trim() && !Number.isNaN(Number(value))) return Number(value)
  const lower = value.toLowerCase()
  return parseBooleans && (lower === 'true' || lower === 'false') ? lower === 'true' : value
}

/** The query of an address, without the ?. */
export function extract(url: string): string {
  return split(split(url, '#')[0], '?')[1] ?? ''
}

function read(query: string, given: ParseOptions | undefined, { cuts }: Rules): ParsedQuery {
  const options = settings(given)
  const { arrayFormat, arrayFormatSeparator: separator } = options
  const decode = (text: string) => (options.decode ? decodeText(text) : text)
  const found = Object.create(null) as Query
  if (typeof query !== 'string') return found
  const mark = { bracket: /\[\]$/, 'bracket-separator': /\[\]$/, 'colon-list-separator': /:list$/, index: /\[(\d*)\]$/ }[arrayFormat as 'index']

  for (const part of query
    .trim()
    .replace(/^[?#&]/, '')
    .split('&')) {
    if (!part) continue
    const [rawName, raw = null] = split(options.decode ? part.replace(/\+/g, ' ') : part, '=')
    const name = decode(rawName)
    const marked = mark?.exec(name)
    const key = mark ? name.replace(mark, '') : name
    const before = found[key]
    const value = raw === null ? null : decode(raw)
    if (arrayFormat === 'comma' || arrayFormat === 'separator') {
      const cut = raw?.includes(separator) ? raw : cuts && value?.includes(separator) ? value : undefined
      found[key] = cut === undefined ? value : cut.split(separator).map(decode)
    } else if (mark && !marked) found[key] = value
    else if (arrayFormat === 'index') {
      if (before === undefined) found[key] = {}
      ;(found[key] as Query)[marked?.[1] as string] = value
    } else {
      const items = arrayFormat !== 'bracket-separator' ? [value] : raw === null ? [] : raw.split(separator).map(decode)
      if (before !== undefined) found[key] = ([] as unknown[]).concat(before, items)
      else found[key] = mark ? items : value
    }
  }

  const keys = Object.keys(found)
  if (options.sort !== false) keys.sort(typeof options.sort === 'function' ? options.sort : undefined)
  const result = Object.create(null) as Query
  for (const key of keys) {
    const value = found[key]
    if (Array.isArray(value)) result[key] = value.map((item) => readValue(item, options))
    else if (typeof value === 'object' && value !== null) {
      const items = Object.fromEntries(Object.entries(value).map(([index, item]) => [index, readValue(item as string | null, options)]))
      const order = Object.keys(items).sort()
      result[key] = options.sort === false ? items : order.sort((a, b) => Number(a) - Number(b)).map((index) => items[index])
    } else result[key] = readValue(value as string | null, options)
  }
  return result
}

export function stringify(object: Record<string, unknown> | object, given?: StringifyOptions): string {
  if (!object) return ''
  const options = settings(given)
  const { arrayFormat, arrayFormatSeparator: separator } = options
  const isOut = (value: unknown) => value === undefined || (options.skipNull && value === null) || (options.skipEmptyString && value === '')
  const source = object as Query
  const keys = Object.keys(source).filter((key) => !isOut(source[key]))
  if (options.sort !== false) keys.sort(typeof options.sort === 'function' ? options.sort : undefined)
  const parts = keys.map((key) => {
    const value = source[key]
    const name = encode(key, options)
    if (value === null) return name
    if (!Array.isArray(value)) return `${name}=${encode(value, options)}`
    if (!value.length) return arrayFormat === 'bracket-separator' ? `${name}[]` : ''
    const items = value.filter((item) => !isOut(item))
    if (joins(arrayFormat)) return items.length ? `${name}${arrayFormat === 'bracket-separator' ? '[]' : ''}=${items.map((item) => encode(item === null ? '' : item, options)).join(separator)}` : ''
    return items
      .map((item, index) => {
        const mark = arrayFormat === 'index' ? `[${index}]` : arrayFormat === 'bracket' ? '[]' : arrayFormat === 'colon-list-separator' ? ':list' : ''
        return name + mark + (item === null ? (arrayFormat === 'colon-list-separator' ? '=' : '') : '=' + encode(item, options))
      })
      .join('&')
  })
  return parts.filter(Boolean).join('&')
}

function readUrl(url: string, options: ParseOptions | undefined, rules: Rules): ParsedUrl {
  const [address, hash] = split(url, '#')
  return { url: split(address, '?')[0], query: read(extract(url), options, rules), ...(options?.parseFragmentIdentifier && hash && { fragmentIdentifier: (options.decode ?? true) ? decodeText(hash) : hash }) }
}

function write(object: UrlObject, options: StringifyOptions | undefined, rules: Rules): string {
  const text = stringify({ ...read(extract(object.url), { sort: false, ...(rules.reads && options) }, rules), ...object.query }, options)
  const hash = object.fragmentIdentifier ? rules.hash(object.fragmentIdentifier, options) : hashOf(object.url)
  return split(split(object.url, '#')[0], '?')[0] + (text && `?${text}`) + hash
}

type Filter = readonly string[] | ((key: string, value: unknown) => boolean)
type AllOptions = ParseOptions & StringifyOptions
const tester = (filter: Filter) => (typeof filter === 'function' ? filter : (key: string) => filter.includes(key))
function choose(url: string, test: (key: string, value: unknown) => boolean, options: AllOptions | undefined, rules: Rules): string {
  const { query, ...rest } = readUrl(url, { parseFragmentIdentifier: true, ...options }, rules)
  const kept = Object.fromEntries(Object.entries(query).filter(([key, value]) => test(key, value))) as StringifiableRecord
  return write({ ...rest, query: kept }, options, { ...rules, hash: (text) => '#' + text })
}

const make = (rules: Rules) => ({
  parse: (query: string, options?: ParseOptions): ParsedQuery => read(query, options, rules),
  stringify,
  extract,
  parseUrl: (url: string, options?: ParseOptions): ParsedUrl => readUrl(url, options, rules),
  stringifyUrl: (object: UrlObject, options?: StringifyOptions): string => write(object, options, rules),
  /** The address with only these names in the query. */
  pick: (url: string, filter: Filter, options?: AllOptions): string => choose(url, tester(filter), options, rules),
  /** The address without these names in the query. */
  exclude: (url: string, filter: Filter, options?: AllOptions): string => choose(url, (key, value) => !tester(filter)(key, value), options, rules),
})
const asInAddress = (text: string) => {
  const page = new URL('https://localhost')
  page.hash = text
  return page.hash
}
const seven = /* @__PURE__ */ make({ cuts: true, hash: (text, options) => '#' + encode(text, settings(options)) })
export const queryString8 = /* @__PURE__ */ make({ cuts: true, hash: asInAddress })
export const queryString9 = /* @__PURE__ */ make({ cuts: false, reads: true, hash: asInAddress })
export const { parse, parseUrl, stringifyUrl, pick, exclude } = seven
export default seven
