// Query texts with objects and lists inside: a[b][]=c. The names of the qs package.
export type defaultEncoder = (str: unknown, defaultEncoder?: unknown, charset?: string) => string
export type defaultDecoder = (str: string, decoder?: unknown, charset?: string) => string
export type BooleanOptional = boolean | undefined
export interface IStringifyBaseOptions {
  delimiter?: string | undefined
  strictNullHandling?: boolean | undefined
  skipNulls?: boolean | undefined
  encode?: boolean | undefined
  // biome-ignore lint/suspicious/noExplicitAny: the type of the package.
  encoder?: ((str: any, defaultEncoder: defaultEncoder, charset: string, type: 'key' | 'value') => string) | undefined
  // biome-ignore lint/suspicious/noExplicitAny: the type of the package.
  filter?: (string | number)[] | ((prefix: string, value: any) => any) | undefined
  arrayFormat?: 'indices' | 'brackets' | 'repeat' | 'comma' | undefined
  indices?: boolean | undefined
  sort?: ((a: string, b: string) => number) | undefined
  serializeDate?: ((d: Date) => string) | undefined
  format?: 'RFC1738' | 'RFC3986' | 'WHATWG' | undefined
  encodeValuesOnly?: boolean | undefined
  addQueryPrefix?: boolean | undefined
  charset?: 'utf-8' | 'iso-8859-1' | undefined
  charsetSentinel?: boolean | undefined
  allowEmptyArrays?: boolean | undefined
  commaRoundTrip?: boolean | undefined
  /** The most levels of objects inside objects. */
  depth?: number | undefined
}
export type IStringifyDynamicOptions<AllowDots extends BooleanOptional> = AllowDots extends true ? { allowDots?: AllowDots; encodeDotInKeys?: boolean } : { allowDots?: boolean; encodeDotInKeys?: false }
export type IStringifyOptions<AllowDots extends BooleanOptional = undefined> = IStringifyBaseOptions & IStringifyDynamicOptions<AllowDots>
export interface IParseBaseOptions {
  comma?: boolean | undefined
  delimiter?: string | RegExp | undefined
  depth?: number | false | undefined
  // biome-ignore lint/suspicious/noExplicitAny: the type of the package.
  decoder?: ((str: string, defaultDecoder: defaultDecoder, charset: string, type: 'key' | 'value') => any) | undefined
  /** The most items of a list. After it, the list becomes an object, so a short text cannot make a giant list. */
  arrayLimit?: number | undefined
  parseArrays?: boolean | undefined
  plainObjects?: boolean | undefined
  allowPrototypes?: boolean | undefined
  allowSparse?: boolean | undefined
  parameterLimit?: number | undefined
  strictNullHandling?: boolean | undefined
  ignoreQueryPrefix?: boolean | undefined
  charset?: 'utf-8' | 'iso-8859-1' | undefined
  charsetSentinel?: boolean | undefined
  interpretNumericEntities?: boolean | undefined
  allowEmptyArrays?: boolean | undefined
  duplicates?: 'combine' | 'first' | 'last' | undefined
  strictDepth?: boolean | undefined
  strictMerge?: boolean | undefined
  throwOnLimitExceeded?: boolean | undefined
}
export type IParseDynamicOptions<AllowDots extends BooleanOptional> = AllowDots extends true ? { allowDots?: AllowDots; decodeDotInKeys?: boolean } : { allowDots?: boolean; decodeDotInKeys?: false }
export type IParseOptions<AllowDots extends BooleanOptional = undefined> = IParseBaseOptions & IParseDynamicOptions<AllowDots>
export interface ParsedQs {
  [key: string]: undefined | string | ParsedQs | (string | ParsedQs)[]
}

type Bag = Record<string, unknown>
const { isArray } = Array
const isRecord = (value: unknown): value is Bag => typeof value === 'object' && value !== null
const own = (value: unknown, key: string) => Object.hasOwn(value as object, key)
const isInherited = (key: string) => own(Object.prototype, key)
/** Only true or false, or nothing. */
function checkBooleans(options: Bag, names: string[], text = (name: string) => `\`${name}\` option can only be \`true\` or \`false\`, when provided`): void {
  for (const name of names) if (options[name] !== undefined && typeof options[name] !== 'boolean') throw TypeError(text(name))
}
/** The options that have the right type. The others stay as in the defaults. */
function pickOptions<T extends object>(defaults: T, options: Bag): T {
  const result = { ...defaults } as Bag
  for (const name of Object.keys(defaults)) if (typeof options[name] === typeof result[name]) result[name] = options[name]
  return result as T
}
function checkCharset(charset: unknown): void {
  if (charset !== undefined && charset !== 'utf-8' && charset !== 'iso-8859-1') throw TypeError('The charset option must be either utf-8, iso-8859-1, or undefined')
}

// ---- From the text to the object.

const decode: defaultDecoder = (text, _decoder, charset) => {
  const spaced = text.replace(/\+/g, ' ')
  if (charset === 'iso-8859-1') return spaced.replace(/%[\da-f]{2}/gi, (code) => String.fromCharCode(Number.parseInt(code.slice(1), 16)))
  try {
    return decodeURIComponent(spaced)
  } catch {
    return spaced
  }
}
const parseDefaults = {
  allowDots: false,
  allowEmptyArrays: false,
  allowPrototypes: false,
  allowSparse: false,
  arrayLimit: 20,
  charset: 'utf-8',
  charsetSentinel: false,
  comma: false,
  decodeDotInKeys: false,
  decoder: decode as (text: string, decoder: defaultDecoder, charset: string, type: 'key' | 'value') => unknown,
  delimiter: '&' as string | RegExp,
  depth: 5,
  duplicates: 'combine',
  ignoreQueryPrefix: false,
  interpretNumericEntities: false,
  parameterLimit: 1000,
  parseArrays: true,
  plainObjects: false,
  strictDepth: false,
  strictMerge: true,
  strictNullHandling: false,
  throwOnLimitExceeded: false,
}
type ParseSettings = typeof parseDefaults

function readParseOptions(given: IParseOptions<BooleanOptional> | undefined): ParseSettings {
  if (!given) return parseDefaults
  const options = given as Bag
  checkBooleans(options, ['allowEmptyArrays', 'decodeDotInKeys'])
  if (options.decoder !== null && options.decoder !== undefined && typeof options.decoder !== 'function') throw TypeError('Decoder has to be a function.')
  checkCharset(options.charset)
  checkBooleans(options, ['throwOnLimitExceeded'], (name) => `\`${name}\` option must be a boolean`)
  if (!['combine', 'first', 'last', undefined].includes(options.duplicates as string)) throw TypeError('The duplicates option must be either combine, first, or last')
  const result = pickOptions(parseDefaults, options)
  result.allowDots = options.allowDots === undefined ? options.decodeDotInKeys === true : !!options.allowDots
  if (options.depth === false) result.depth = 0
  if (options.delimiter instanceof RegExp) result.delimiter = options.delimiter
  return result
}

function limitError(limit: number, what = 'Array', item = 'element', where = ' in an array'): RangeError {
  return RangeError(`${what} limit exceeded. Only ${limit} ${item}${limit === 1 ? '' : 's'} allowed${where}.`)
}
/** The lists that passed the limit and became objects, with the greatest index that they have. */
const overflow = /* @__PURE__ */ new WeakMap<object, number>()
/** Those of them that also have names. */
const withNames = /* @__PURE__ */ new WeakSet<object>()
/** The lists that were made from an object and a value with the same name: a[b]=1&a=2. */
const conflicts = /* @__PURE__ */ new WeakMap<object, number>()
const isOver = (value: unknown): value is Bag => overflow.has(value as object)
const topOf = (value: object) => overflow.get(value) as number
function over(value: object, top: number): object {
  overflow.set(value, top)
  return value
}
const isIndex = (key: string) => /^(0|[1-9]\d*)$/.test(key) && String(Number(key)) === key
const indexesOf = (list: unknown[]) => Object.keys(list).filter((key) => isIndex(key) && Number(key) < list.length)
const emptyObject = (options: ParseSettings) => (options.plainObjects ? Object.create(null) : {}) as Bag
/** With __proto__ as any other name. */
function put(object: object, key: string, value: unknown): void {
  if (key === '__proto__') Object.defineProperty(object, key, { value, configurable: true, enumerable: true, writable: true })
  else (object as Bag)[key] = value
}
function toObject(list: unknown[], options: ParseSettings): Bag {
  const object = emptyObject(options)
  for (const index of indexesOf(list)) if (list[Number(index)] !== undefined) object[index] = list[Number(index)]
  return object
}
/** A list, or an object when it has too many items. */
function limited(list: unknown[], options: ParseSettings, count = list.length): object {
  if (count <= options.arrayLimit) return list
  if (options.throwOnLimitExceeded) throw limitError(options.arrayLimit)
  return over(toObject(list, options), list.length - 1)
}
function appendOver(target: object, start: number, source: Bag): object {
  for (const key of Object.keys(source)) (target as Bag)[start + Number.parseInt(key, 10)] = source[key]
  return over(target, start + topOf(source))
}
function combine(first: unknown, second: unknown, options: ParseSettings): object {
  if (isOver(first)) {
    if (options.throwOnLimitExceeded) throw limitError(options.arrayLimit)
    let top = topOf(first)
    if (isOver(second)) return appendOver(first, top + 1, second)
    for (const value of isArray(second) ? second : [second]) first[++top] = value
    return over(first, top)
  }
  const head = ([] as unknown[]).concat(first)
  return isOver(second) ? appendOver(toObject(head, options), head.length, second) : limited(head.concat(second), options)
}
/** A date, for example: an object that is one value. */
const isValue = (value: unknown) => isRecord(value) && !isArray(value) && Object.prototype.toString.call(value) !== '[object Object]'
const countItems = (list: unknown[]) => list.reduce<number>((count) => count + 1, 0)

/** The pairs that are being joined, because an object that is not a text can have itself inside. */
type Joining = Map<unknown, unknown[]> | undefined

function merge(target: unknown, source: unknown, options: ParseSettings, joining?: Joining, entered?: boolean): unknown {
  if (source === undefined) return target
  if (source === null || (typeof source !== 'object' && typeof source !== 'function') || isValue(source)) return addValue(target, source, options)
  if (!isRecord(target) || isValue(target)) return addBefore(target, source as Bag, options)
  if (joining && !entered) {
    const sources = joining.get(target) ?? []
    if (sources.includes(source)) return target
    joining.set(target, [...sources, source])
    const merged = merge(target, source, options, joining, true)
    joining.set(target, sources)
    return merged
  }
  return isArray(target) && isArray(source) && !overTarget(target, source, options) ? mergeLists(target, source, options, joining) : mergeObjects(target, source as Bag, options, joining)
}
function addValue(target: unknown, value: unknown, options: ParseSettings): unknown {
  const { strictMerge, throwOnLimitExceeded, arrayLimit } = options
  if (isArray(target)) {
    if (target.length >= arrayLimit && countItems(target) >= arrayLimit) return limited(target.concat(value), options, Number.POSITIVE_INFINITY)
    target.push(value)
    return target
  }
  if (!isRecord(target) || isValue(target)) return limited([target, value], options)
  const object: Bag = target
  if (isOver(target)) {
    const next = topOf(target) + 1
    object[next] = value
    overflow.set(target, next)
  } else if (strictMerge && conflicts.has(target)) {
    const next = (conflicts.get(target) as number) + 1
    if (throwOnLimitExceeded && next >= arrayLimit) throw limitError(arrayLimit)
    object[next] = value
    conflicts.set(target, next)
  } else if (strictMerge) {
    const pair = limited([target, value], options)
    if (isArray(pair)) conflicts.set(pair, 1)
    return pair
  } else if (isValue(value)) return limited([target, value], options)
  else if (value !== null && value !== '' && (options.plainObjects || options.allowPrototypes || !isInherited(value as string))) object[value as string] = true
  return target
}
/** The value that was there is the first item. */
function addBefore(value: unknown, source: Bag, options: ParseSettings): unknown {
  if (isOver(source)) {
    const shift = own(source, '0') ? 1 : 0
    const result = emptyObject(options)
    result[0] = value
    for (const key of Object.keys(source)) result[Number.parseInt(key, 10) + shift] = source[key]
    return over(result, topOf(source) + shift)
  }
  const list = [value].concat(source)
  const result = limited(list, options, countItems(list))
  if (options.strictMerge && !isArray(source) && result === list) conflicts.set(list, list.length - 1)
  return result
}
function mergeLists(target: unknown[], source: unknown[], options: ParseSettings, joining: Joining): unknown {
  for (const key of Object.keys(source)) {
    const index = key as unknown as number
    const item = source[index]
    if (!own(target, key)) target[index] = item
    else if (isRecord(target[index]) && isRecord(item)) target[index] = merge(target[index], item, options, joining)
    else target.push(item)
  }
  return target.length > options.arrayLimit ? limited(target, options, countItems(target)) : target
}
/** The object of a list that passed the limit, when the source continues that list. */
function overTarget(target: Bag | unknown[], source: object, options: ParseSettings): Bag | undefined {
  if (!isArray(source)) {
    if (!isOver(source) || conflicts.has(target)) return
    if (isArray(target)) return over(toObject(target, options), target.length - 1) as Bag
  }
  return isOver(target) && !withNames.has(target) ? target : undefined
}
function mergeObjects(given: Bag | unknown[], source: Bag, options: ParseSettings, joining: Joining): unknown {
  const list = overTarget(given, source, options)
  if (list) {
    for (const key of Object.keys(source)) {
      const item = source[key]
      if (!own(list, key)) {
        put(list, key, item)
        if (!isIndex(key)) withNames.add(list)
        else if (Number(key) > topOf(list)) overflow.set(list, Number(key))
      } else if (isRecord(list[key]) && isRecord(item)) put(list, key, merge(list[key], item, options, joining))
      else {
        const next = topOf(list) + 1
        list[next] = item
        overflow.set(list, next)
      }
    }
    return list
  }
  const target = isArray(given) && !isArray(source) ? toObject(given, options) : (given as Bag)
  if (target !== given && conflicts.has(given)) conflicts.set(target, (given as unknown[]).length - 1)
  for (const key of Object.keys(source)) {
    put(target, key, own(target, key) ? merge(target[key], source[key], options, joining) : source[key])
    const index = isIndex(key) ? Number(key) : -1
    if (isOver(source) && !isOver(target)) over(target, Math.max(topOf(source), ...Object.keys(target).filter(isIndex).map(Number)))
    if (isOver(target)) {
      withNames.add(target)
      if (index > topOf(target)) overflow.set(target, index)
    }
    if (conflicts.has(target) && index > (conflicts.get(target) as number)) conflicts.set(target, index)
  }
  return target
}

const mapValue = (value: unknown, change: (value: unknown) => unknown): unknown => (isArray(value) ? Array.from(value, change) : change(value))
const readEntities = (text: string) =>
  text.replace(/&#(\d+);(?:&#(\d+);)?/g, function read(_, one: string, two?: string): string {
    const code = Number.parseInt(one, 10)
    const next = two ? Number.parseInt(two, 10) : 0
    // Two halves of the same sign.
    if (code >= 0xd800 && code <= 0xdbff && next >= 0xdc00 && next <= 0xdfff) return String.fromCharCode(code, next)
    const first = code > 0x10ffff || (code >= 0xd800 && code <= 0xdfff) ? '\ufffd' : String.fromCodePoint(code)
    return two ? first + readEntities(`&#${two};`) : first
  })
function splitCommas(value: unknown, options: ParseSettings, length: number): unknown {
  const { comma, throwOnLimitExceeded, arrayLimit } = options
  if (comma && typeof value === 'string' && value.includes(',')) {
    const list = value.split(',')
    if (throwOnLimitExceeded && list.length > arrayLimit) throw limitError(arrayLimit)
    return list
  }
  if (throwOnLimitExceeded && length >= arrayLimit && length > 0) throw limitError(arrayLimit)
  return value
}
/** Each name of the text, still with its brackets, and its value. */
function readPairs(text: string, options: ParseSettings): Bag {
  const { arrayLimit, decoder, duplicates, parameterLimit } = options
  const result = Object.create(null) as Bag
  const raw = options.ignoreQueryPrefix ? text.replace(/^\?/, '') : text
  const limit = parameterLimit === Number.POSITIVE_INFINITY ? undefined : parameterLimit
  const split = (query: string) => query.split(options.delimiter, options.throwOnLimitExceeded && limit !== undefined ? limit + 1 : limit)
  const parts = split(raw.replace(/%5B/gi, '[').replace(/%5D/gi, ']'))
  if (options.throwOnLimitExceeded && limit !== undefined && parts.length > limit) throw limitError(limit, 'Parameter', 'parameter', '')
  let rawParts: string[] | undefined
  const isWritten = (index: number) => {
    rawParts ??= split(raw)
    return rawParts.length !== parts.length || (rawParts[index] as string).includes(']=')
  }
  let { charset } = options
  // The mark that says which letters the page used.
  const mark = options.charsetSentinel ? parts.findIndex((part) => part.startsWith('utf8=')) : -1
  const sign = parts[mark]?.toLowerCase()
  if (sign === 'utf8=%e2%9c%93') charset = 'utf-8'
  else if (sign === 'utf8=%26%2310003%3b') charset = 'iso-8859-1'
  // The lists that were made here, so they can grow in their place.
  const made = new Set<unknown>()

  for (const [index, part] of parts.entries()) {
    if (index === mark) continue
    const equals = part.indexOf('=')
    const bracket = part.indexOf(']=')
    const at = bracket === -1 || bracket + 1 === equals || (part.lastIndexOf('[', equals) === -1 && !isWritten(index)) ? equals : bracket + 1
    const name = at === -1 ? part : part.slice(0, at)
    const isList = name.endsWith('[]')
    let key = decoder(name, decode, charset, 'key') as string
    if (key === null) continue
    if (typeof key === 'string' && options.decodeDotInKeys) key = key.replace(/%2e/g, '%2E')
    const joins = duplicates === 'combine' || isList
    const there = result[key]
    let value: unknown = options.strictNullHandling ? null : ''
    if (at !== -1) value = mapValue(splitCommas(part.slice(at + 1), options, isArray(there) && joins ? there.length : 0), (one) => decoder(one as string, decode, charset, 'value'))
    if (value && options.interpretNumericEntities && charset === 'iso-8859-1') value = mapValue(value, (one) => (one ? readEntities(String(one)) : one))
    if (isList && isArray(value)) value = [value]
    if (options.comma && isArray(value) && value.length > arrayLimit) value = combine([], value, options)
    const exists = own(result, key)
    if (exists && joins) {
      const items = isArray(value) ? value : [value]
      if (made.has(there) && isArray(there) && !isOver(value) && there.length + items.length <= arrayLimit) there.push(...items)
      else {
        result[key] = combine(there, value, options)
        made.add(result[key])
      }
    } else if (!exists || duplicates === 'last') result[key] = value
  }
  return result
}

const withoutBrackets = (key: string) => (key.startsWith('[') && key.endsWith(']') ? key.slice(1, -1) : key)
/** a.b.c to a[b][c], but not the dots that are in brackets. */
function dotsToBrackets(key: string): string {
  let result = ''
  let depth = 0
  for (let at = 0; at < key.length; at++) {
    const sign = key[at] as string
    const name = sign === '.' && depth === 0 ? /^[^.[]+/.exec(key.slice(at + 1))?.[0] : undefined
    if (name) at += name.length
    if (sign === '[') depth++
    else if (sign === ']' && depth) depth--
    result += name ? `[${name}]` : sign
  }
  return result
}
/** a[b][c] to a, [b] and [c]. Nothing when a name is one of those that all the objects have. */
function splitKey(given: string, options: ParseSettings): string[] | undefined {
  const { depth, plainObjects, allowPrototypes } = options
  const key = options.allowDots ? dotsToBrackets(given) : given
  const isBad = (name: string) => !plainObjects && !allowPrototypes && isInherited(name)
  if (depth <= 0) return isBad(withoutBrackets(key)) ? undefined : [key]
  let open = key.indexOf('[')
  const parent = open === -1 ? key : key.slice(0, open)
  if (parent && isBad(parent)) return
  const names = parent ? [parent] : []
  for (let count = 0; open !== -1; count++) {
    let level = 1
    let end = open
    if (count < depth) while (level && ++end < key.length) level += key[end] === '[' ? 1 : key[end] === ']' ? -1 : 0
    if (level) {
      if (count >= depth && options.strictDepth) throw RangeError(`Input depth exceeded depth option of ${depth} and strictDepth is true`)
      names.push(`[${key.slice(open)}]`)
      break
    }
    if (isBad(key.slice(open + 1, end))) return
    names.push(key.slice(open, end + 1))
    open = key.indexOf('[', end + 1)
  }
  return names
}
/** The value inside the objects and the lists of its name. */
function nest(names: string[], value: unknown, options: ParseSettings, isText: boolean): unknown {
  const { arrayLimit, parseArrays } = options
  let leaf = value
  if (!isText) {
    const before = names.at(-1) === '[]' && isArray(value) ? (value as unknown as Bag)[names.slice(0, -1).join('')] : undefined
    leaf = splitCommas(value, options, before ? (before as unknown[]).length : 0)
    if (leaf !== value && isArray(leaf)) leaf = limited(leaf, options)
  }
  for (const name of names.reverse()) {
    if (name === '[]' && parseArrays) {
      if (isOver(leaf)) continue
      if (options.allowEmptyArrays && (leaf === '' || (options.strictNullHandling && leaf === null))) leaf = []
      else leaf = combine([], leaf, options)
      continue
    }
    const clean = withoutBrackets(name)
    const key = options.decodeDotInKeys ? clean.replace(/%2E/gi, '.') : clean
    let object: object = emptyObject(options)
    if (!parseArrays && key === '') (object as Bag)[0] = leaf
    else if (name !== key && isIndex(key) && parseArrays) {
      const index = Number(key)
      if (index < arrayLimit) object = []
      else if (options.throwOnLimitExceeded) throw limitError(arrayLimit)
      else over(object, index)
      ;(object as Bag)[key] = leaf
    } else if (key !== '__proto__') (object as Bag)[key] = leaf
    leaf = object
  }
  return leaf
}

/** An object that is given in place of a text is not changed. */
function copyInput(input: object, options: ParseSettings): Bag {
  const copies = new Map<object, object>()
  const result = {}
  const queue: [object, object][] = [[input, result]]
  for (const [source, target] of queue) {
    for (const key of Object.keys(source)) {
      let value = (source as Bag)[key]
      const type = isRecord(value) ? Object.getPrototypeOf(value) : undefined
      if (isRecord(value) && (isArray(value) || type === Object.prototype || type === null)) {
        let copy = copies.get(value)
        if (!copy) {
          copy = isArray(value) ? Array(value.length) : type ? emptyObject(options) : (Object.create(null) as object)
          copies.set(value, copy)
          queue.push([value, copy])
        }
        value = copy
      }
      put(target, key, value)
    }
  }
  return result
}
/** Takes the empty places out of the lists. */
function compact(root: Bag): Bag {
  const seen = new Set<unknown>()
  const queue: [Bag, string][] = []
  const look = (object: object) => {
    for (const key of Object.keys(object)) {
      const value = (object as Bag)[key]
      if (isRecord(value) && !seen.has(value)) {
        seen.add(value)
        queue.push([object as Bag, key])
      }
    }
  }
  look(root)
  for (const [object, key] of queue) look(object[key] as object)
  for (const [object, key] of queue.reverse()) {
    const list = object[key]
    if (isArray(list)) object[key] = indexesOf(list).flatMap((index) => (list[Number(index)] === undefined ? [] : [list[Number(index)]]))
  }
  return root
}

export function parse(str: string, options?: IParseOptions<BooleanOptional> & { decoder?: never | undefined }): ParsedQs
export function parse(str: string | Record<string, string>, options?: IParseOptions<BooleanOptional>): { [key: string]: unknown }
export function parse(input: string | Record<string, string>, given?: IParseOptions<BooleanOptional>): { [key: string]: unknown } {
  const options = readParseOptions(given)
  let result: unknown = emptyObject(options)
  if (input === '' || input === null || input === undefined) return result as Bag
  const isText = typeof input === 'string'
  const pairs = isText ? readPairs(input, options) : copyInput(input, options)
  const joining: Joining = isText ? undefined : new Map()
  for (const key of Object.keys(pairs)) {
    const names = key && splitKey(key, options)
    if (names) result = merge(result, nest(names, pairs[key], options, isText), options, joining)
  }
  return options.allowSparse ? (result as Bag) : compact(result as Bag)
}

// ---- From the object to the text.

const plusSpaces = (value: unknown) => String(value).replace(/%20/g, '+')
const formatters = { RFC1738: plusSpaces, RFC3986: (value: unknown) => String(value), WHATWG: plusSpaces }
export const formats = { default: 'RFC3986', formatters, RFC1738: 'RFC1738', RFC3986: 'RFC3986', WHATWG: 'WHATWG' } as const

const isCommonList = (value: unknown): value is unknown[] => isArray(value) && value.toString === Array.prototype.toString && value.join === Array.prototype.join
/** A value that String() accepts, also with symbols, itself inside or no toString. */
function printable(value: unknown, parents: unknown[] = []): unknown {
  if (typeof value === 'symbol') return String(value)
  if (!value || (typeof value !== 'object' && typeof value !== 'function') || (value as { [Symbol.toPrimitive]?: unknown })[Symbol.toPrimitive]) return value
  if (isCommonList(value)) return parents.includes(value) ? '' : value.map((item) => printable(item, [...parents, value]))
  if (typeof value.toString === 'function') return value
  const simple = typeof value.valueOf === 'function' ? value.valueOf() : value
  return !simple || (typeof simple !== 'object' && typeof simple !== 'function') ? String(simple) : Object.prototype.toString.call(value)
}
function writeDates(value: unknown, write: (date: Date) => string, parents: unknown[] = []): unknown {
  if (value instanceof Date) return write(value)
  if (!isCommonList(value)) return value
  return parents.includes(value) ? '' : value.map((item) => writeDates(item, write, [...parents, value]))
}
const hexOf = (sign: string) => '%' + sign.charCodeAt(0).toString(16).toUpperCase()
function encode(value: unknown, _encoder: unknown, charset: string, _type: string, format: string): string {
  if ((typeof value === 'string' || isArray(value)) && !value.length) return value as string
  const text = typeof value === 'string' ? value : String(printable(value))
  if (charset === 'iso-8859-1') {
    // The letters that are not there go as &#number;
    return text.replace(/[^\w@*./-]/gu, (sign) => {
      const code = sign.codePointAt(0) as number
      return code > 255 ? `%26%23${code >= 0xd800 && code <= 0xdfff ? 0xfffd : code}%3B` : '%' + code.toString(16).toUpperCase().padStart(2, '0')
    })
  }
  const keep = format === 'RFC1738' ? /[!'*]/g : format === 'WHATWG' ? /[!'()~]/g : /[!'()*]/g
  return encodeURIComponent(text.replace(/\p{Surrogate}/gu, '\ufffd')).replace(keep, hexOf)
}
type Encoder = (value: unknown, encoder: defaultEncoder, charset: string, type: 'key' | 'value', format: string) => string

const stringifyDefaults = {
  addQueryPrefix: false,
  allowDots: false,
  allowEmptyArrays: false,
  charset: 'utf-8',
  charsetSentinel: false,
  commaRoundTrip: false,
  depth: Number.POSITIVE_INFINITY,
  encode: true,
  encodeDotInKeys: false,
  encoder: encode as Encoder,
  encodeValuesOnly: false,
  serializeDate: (date: Date) => Date.prototype.toISOString.call(date),
  skipNulls: false,
  strictNullHandling: false,
}
type StringifySettings = typeof stringifyDefaults & { arrayFormat: string; delimiter: string; format: keyof typeof formatters; filter?: unknown; sort?: ((a: string, b: string) => number) | undefined }

function readStringifyOptions(options: Bag): StringifySettings {
  checkBooleans(options, ['allowEmptyArrays', 'encodeDotInKeys'])
  if (options.encoder !== null && options.encoder !== undefined && typeof options.encoder !== 'function') throw TypeError('Encoder has to be a function.')
  checkCharset(options.charset)
  if (options.format !== undefined && !own(formatters, options.format as string)) throw TypeError('Unknown format option provided.')
  checkBooleans(options, ['commaRoundTrip'], (name) => `\`${name}\` must be a boolean, or absent`)
  const known = ['indices', 'brackets', 'repeat', 'comma'].includes(options.arrayFormat as string)
  return {
    ...pickOptions(stringifyDefaults, options),
    allowDots: options.allowDots === undefined ? options.encodeDotInKeys === true : !!options.allowDots,
    arrayFormat: known ? (options.arrayFormat as string) : 'indices' in options && !options.indices ? 'repeat' : 'indices',
    delimiter: options.delimiter === undefined ? '&' : (options.delimiter as string),
    format: (options.format as keyof typeof formatters) ?? 'RFC3986',
    filter: typeof options.filter === 'function' || isArray(options.filter) ? options.filter : undefined,
    sort: typeof options.sort === 'function' ? (options.sort as (a: string, b: string) => number) : undefined,
  }
}

// biome-ignore lint/suspicious/noExplicitAny: the type of the package.
export function stringify(obj: any, given?: IStringifyOptions<BooleanOptional>): string {
  const options = readStringifyOptions((given || {}) as Bag)
  const { allowDots, arrayFormat, charset, delimiter, encodeDotInKeys, encodeValuesOnly, filter, serializeDate, skipNulls, sort } = options
  const change = typeof filter === 'function' ? (filter as (prefix: string, value: unknown) => unknown) : undefined
  const only = isArray(filter) ? (filter as string[]) : undefined
  const commas = arrayFormat === 'comma'
  const format = formatters[options.format]
  const result: string[] = []
  /** Where each object that is open was found: its level, and how many levels it takes to come back to it. */
  const open = new Map<unknown, { depth: number; step: number }>()
  const nameOf = (encoder: Encoder | undefined, name: string) => format(encoder && !encodeValuesOnly ? encoder(name, encode as defaultEncoder, charset, 'key', options.format) : name)

  const write = (source: unknown, name: string, encoder: Encoder | undefined, depth: number): void => {
    if (depth > options.depth) throw RangeError(`Input depth exceeded depth option of ${options.depth}`)
    const before = open.get(source)
    const step = before && before.depth > 0 ? depth - before.depth : 0
    if (step && before?.step === step) throw RangeError('Cyclic object value')
    let value = change ? change(name, source) : source
    if (value instanceof Date) value = serializeDate(value)
    else if (commas && isArray(value)) value = Array.from(value, (item) => writeDates(item, serializeDate))
    if (value === null) {
      if (options.strictNullHandling) {
        result.push(nameOf(encoder, name))
        return
      }
      value = ''
    }
    if (value === undefined) return
    const isBuffer = isRecord(value) && (value.constructor as { isBuffer?: (value: unknown) => boolean } | undefined)?.isBuffer
    if ((typeof value !== 'object' && typeof value !== 'function') || (typeof isBuffer === 'function' && isBuffer(value))) {
      result.push(`${nameOf(encoder, name)}=${format(encoder ? encoder(value, encode as defaultEncoder, charset, 'value', options.format) : String(value))}`)
      return
    }

    const list = isArray(value) ? (value as unknown[]) : undefined
    const prefix = commas && options.commaRoundTrip && list?.length === 1 ? name + '[]' : name
    if (options.allowEmptyArrays && list && !list.length && !Object.keys(list).length) {
      result.push(nameOf(encoder, prefix) + '[]')
      return
    }
    open.set(source, { depth, step })
    if (commas && list) {
      const items = encoder ? list.map((item) => (item == null ? item : encoder(item, encode as defaultEncoder, charset, 'value', options.format))) : list
      const text = items.length === 1 && items[0] == null ? null : items.length ? (printable(items) as unknown[]).join(',') : undefined
      // The value is ready, so only the name is still to encode.
      const forName: Encoder | undefined = encoder && !encodeValuesOnly ? (one, ...rest) => (rest[2] === 'value' && one === text ? (one as string) : encoder(one, ...rest)) : undefined
      if (!(skipNulls && text === null)) write(text, prefix, forName, depth + 1)
    } else {
      const keys = only ?? Object.keys(value as object)
      for (const key of only || !sort ? keys : keys.sort(sort)) {
        const item = (value as Bag)[key]
        if (key == null || (skipNulls && item === null)) continue
        const clean = allowDots && encodeDotInKeys ? String(key).replace(/\./g, '%2E') : String(key)
        const next = list ? (arrayFormat === 'indices' ? `[${clean}]` : arrayFormat === 'brackets' ? '[]' : '') : allowDots ? '.' + clean : `[${clean}]`
        write(item, prefix + next, encoder, depth + 1)
      }
    }
    if (before) open.set(source, before)
    else open.delete(source)
  }

  const root = change ? change('', obj) : obj
  if (!isRecord(root)) return ''
  const keys = only?.slice() ?? Object.keys(root)
  for (const key of sort ? keys.sort(sort) : keys) {
    if (key == null || (skipNulls && root[key] === null)) continue
    write(root[key], encodeDotInKeys ? String(key).replace(/\./g, '%2E') : String(key), options.encode ? options.encoder : undefined, 0)
  }
  const text = result.join(delimiter)
  if (!text) return ''
  const mark = charset === 'iso-8859-1' ? 'utf8=%26%2310003%3B' : 'utf8=%E2%9C%93'
  return (options.addQueryPrefix ? '?' : '') + (options.charsetSentinel ? mark + delimiter : '') + text
}
export default { formats, parse, stringify }
