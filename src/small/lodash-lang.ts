// The questions about a value, the paths, the copies and the comparisons of lodash. The other lodash files use them.
// biome-ignore lint/suspicious/noExplicitAny: these functions take any value.
export type Any = any
export type Call = (...values: Any[]) => Any
export type Many<T> = T | readonly T[]
export type List<T> = ArrayLike<T>
export type Dictionary<T> = Record<string, T>
export type NumericDictionary<T> = Record<number, T>
export type PropertyName = PropertyKey
/** 'a.b[0].c', or ['a', 'b', 0, 'c']. */
export type PropertyPath = Many<PropertyKey>
/** 'name', ['name', 'Ana'] or { name: 'Ana' }. */
export type Shorthand<T> = PropertyKey | [PropertyKey, unknown] | { [K in keyof T]?: unknown }
export type ValueIteratee<T> = ((value: T) => unknown) | Shorthand<T>
export type None = null | undefined
export type Falsy = false | null | undefined | 0 | 0n | ''

const own = (object: unknown, key: PropertyKey): boolean => Object.hasOwn(object as object, key)
export { own as ownsKey }

/** [object Map] → Map. A name that the object gives to itself does not count. */
export function tagOf(value: unknown): string {
  if (value === null) return 'Null'
  if (typeof value === 'object' && Object.getOwnPropertyDescriptor(value, Symbol.toStringTag)?.writable) return Array.isArray(value) ? 'Array' : 'Object'
  return Object.prototype.toString.call(value).slice(8, -1)
}

export const eq = (value: unknown, other: unknown): boolean => value === other || (Number.isNaN(value) && Number.isNaN(other))
export const isArray: { (value?: unknown): value is Any[]; <T>(value?: unknown): value is T[] } = Array.isArray
export function isObject(value?: unknown): value is object {
  return value !== null && (typeof value === 'object' || typeof value === 'function')
}
export function isObjectLike(value?: unknown): boolean {
  return value !== null && typeof value === 'object'
}
export function isLength(value?: unknown): boolean {
  return typeof value === 'number' && value > -1 && value % 1 === 0 && value <= Number.MAX_SAFE_INTEGER
}
export function isFunction(value: unknown): value is Call {
  return typeof value === 'function'
}
export function isArrayLike<T>(value: T & string & number): boolean
export function isArrayLike(value: ((...values: Any[]) => Any) | None): value is never
export function isArrayLike(value: unknown): value is { length: number }
export function isArrayLike(value: Any): boolean {
  return value != null && typeof value !== 'function' && isLength(value.length)
}
export function isArrayLikeObject<T>(value: T & string & number): boolean
export function isArrayLikeObject(value: ((...values: Any[]) => Any) | string | boolean | number | None): value is never
export function isArrayLikeObject(value: unknown): value is object & { length: number }
export function isArrayLikeObject(value: Any): boolean {
  return isObjectLike(value) && isArrayLike(value)
}
export function isArguments(value?: unknown): value is IArguments {
  return isObjectLike(value) && tagOf(value) === 'Arguments'
}
export function isArrayBuffer(value?: unknown): value is ArrayBuffer {
  return isObjectLike(value) && tagOf(value) === 'ArrayBuffer'
}
export function isBoolean(value?: unknown): value is boolean {
  return value === true || value === false || (isObjectLike(value) && tagOf(value) === 'Boolean')
}
/** The type of Node, when the project has it. */
type BufferOfNode = typeof globalThis extends { Buffer: { from(text: string): infer B } } ? B : Uint8Array
export function isBuffer(value?: unknown): value is BufferOfNode {
  const { Buffer } = globalThis as { Buffer?: { isBuffer?: (value: unknown) => boolean } }
  return Buffer?.isBuffer?.(value) ?? false
}
export function isDate(value?: unknown): value is Date {
  return isObjectLike(value) && tagOf(value) === 'Date'
}
export function isElement(value?: Any): boolean {
  return isObjectLike(value) && value.nodeType === 1 && !isPlainObject(value)
}
export function isError(value: Any): value is Error {
  if (!isObjectLike(value)) return false
  const tag = tagOf(value)
  return tag === 'Error' || tag === 'DOMException' || (typeof value.message === 'string' && typeof value.name === 'string' && !isPlainObject(value))
}
export function isInteger(value?: unknown): boolean {
  return Number.isInteger(value)
}
export function isSafeInteger(value: unknown): boolean {
  return Number.isSafeInteger(value)
}
const isFiniteNumber = (value?: unknown): boolean => Number.isFinite(value)
export { isFiniteNumber as isFinite }
export function isMap(value?: unknown): value is Map<Any, Any> {
  return isObjectLike(value) && tagOf(value) === 'Map'
}
export function isSet(value?: unknown): value is Set<Any> {
  return isObjectLike(value) && tagOf(value) === 'Set'
}
export function isWeakMap(value?: unknown): value is WeakMap<object, Any> {
  return isObjectLike(value) && tagOf(value) === 'WeakMap'
}
export function isWeakSet(value?: unknown): value is WeakSet<object> {
  return isObjectLike(value) && tagOf(value) === 'WeakSet'
}
export function isNumber(value?: unknown): value is number {
  return typeof value === 'number' || (isObjectLike(value) && tagOf(value) === 'Number')
}
const isNotNumber = (value?: unknown): boolean => isNumber(value) && Number.isNaN(+value)
export { isNotNumber as isNaN }
export function isNative(value: unknown): value is Call {
  return typeof value === 'function' && /^function [\w$ ]*\(\) \{\s*\[native code\]\s*\}$/.test(Function.prototype.toString.call(value))
}
export function isNil(value: unknown): value is null | undefined {
  return value == null
}
export function isNull(value: unknown): value is null {
  return value === null
}
export function isUndefined(value: unknown): value is undefined {
  return value === undefined
}
export function isPlainObject(value?: unknown): boolean {
  if (!isObjectLike(value) || tagOf(value) !== 'Object') return false
  const proto = Object.getPrototypeOf(value)
  if (proto === null) return true
  const maker = own(proto, 'constructor') && proto.constructor
  return typeof maker === 'function' && maker instanceof maker && Function.prototype.toString.call(maker) === Function.prototype.toString.call(Object)
}
export function isRegExp(value?: unknown): value is RegExp {
  return isObjectLike(value) && tagOf(value) === 'RegExp'
}
export function isString(value?: unknown): value is string {
  return typeof value === 'string' || (!Array.isArray(value) && isObjectLike(value) && tagOf(value) === 'String')
}
export function isSymbol(value: unknown): value is symbol {
  return typeof value === 'symbol' || (isObjectLike(value) && tagOf(value) === 'Symbol')
}
export function isTypedArray(value: unknown): value is NodeJS.TypedArray {
  return ArrayBuffer.isView(value) && tagOf(value) !== 'DataView'
}
const isPrototype = (value: Any): boolean => value === ((typeof value?.constructor === 'function' && value.constructor.prototype) || Object.prototype)
export function isEmpty(value?: Any): boolean {
  if (value == null) return true
  if (isArrayLike(value) && (Array.isArray(value) || typeof value === 'string' || typeof (value as Any).splice === 'function' || isBuffer(value) || isTypedArray(value) || isArguments(value))) return !value.length
  if (isMap(value) || isSet(value)) return !value.size
  if (isPrototype(value)) return !keys(value).length
  for (const key in value) if (own(value, key)) return false
  return true
}

/** Is it a place of a list? */
export function isIndex(value: Any, length: number = Number.MAX_SAFE_INTEGER): boolean {
  return !!length && (typeof value === 'number' || (typeof value !== 'symbol' && /^(?:0|[1-9]\d*)$/.test(value))) && value > -1 && value % 1 === 0 && value < length
}
/** Did map() or another one call the function, and give it the place and the list? */
export function isInLoop(value: unknown, index: Any, object: Any): boolean {
  if (!isObject(object)) return false
  return (typeof index === 'number' ? isArrayLike(object) && isIndex(index, (object as Any).length) : typeof index === 'string' && index in object) && eq((object as Any)[index], value)
}

export function toNumber(value: Any): number {
  if (typeof value === 'number') return value
  if (isSymbol(value)) return Number.NaN
  if (isObject(value)) {
    const other = typeof value.valueOf === 'function' ? value.valueOf() : value
    value = isObject(other) ? `${other as Any}` : other
  }
  if (typeof value !== 'string') return value === 0 ? value : +value
  const text = value.trim()
  const binary = /^0b[01]+$/i.test(text)
  if (binary || /^0o[0-7]+$/i.test(text)) return Number.parseInt(text.slice(2), binary ? 2 : 8)
  return /^[-+]0x[0-9a-f]+$/i.test(text) ? Number.NaN : +text
}
export function toFinite(value: unknown): number {
  if (!value) return value === 0 ? (value as number) : 0
  const number = toNumber(value)
  if (Math.abs(number) === Number.POSITIVE_INFINITY) return (number < 0 ? -1 : 1) * Number.MAX_VALUE
  return Number.isNaN(number) ? 0 : number
}
export function toInteger(value: unknown): number {
  const number = toFinite(value)
  const rest = number % 1
  return rest ? number - rest : number
}
export const between = (number: number, lower: number | undefined, upper: number | undefined): number => {
  if (Number.isNaN(number)) return number
  if (upper !== undefined && !(number <= upper)) number = upper
  return lower !== undefined && !(number >= lower) ? lower : number
}
export function toLength(value: unknown): number {
  return value ? between(toInteger(value), 0, 4294967295) : 0
}
export function toSafeInteger(value: unknown): number {
  return value ? between(toInteger(value), -Number.MAX_SAFE_INTEGER, Number.MAX_SAFE_INTEGER) : value === 0 ? (value as number) : 0
}
/** With -0, the symbols, and the lists inside of lists. */
export function textOf(value: Any): string {
  if (typeof value === 'string') return value
  if (Array.isArray(value)) return `${Array.from(value, textOf)}`
  if (isSymbol(value)) return Symbol.prototype.toString.call(value)
  return Object.is(value, -0) || (typeof value === 'object' && Object.is(+value, -0) && `${value}` === '0') ? '-0' : `${value}`
}
const toText = (value: unknown): string => (value == null ? '' : textOf(value))
export { toText as toString }

// Paths

export function toKey(value: Any): Any {
  if (typeof value === 'string' || isSymbol(value)) return value
  return Object.is(value, -0) ? '-0' : `${value}`
}
export function isKey(value: Any, object?: unknown): boolean {
  if (Array.isArray(value)) return false
  const kind = typeof value
  if (value == null || kind === 'number' || kind === 'symbol' || kind === 'boolean' || isSymbol(value)) return true
  return /^\w*$/.test(value) || !/\.|\[(?:[^[\]]*|(["'])(?:(?!\1)[^\\]|\\.)*?\1)\]/.test(value) || (object != null && value in Object(object))
}
function split(text: string): string[] {
  const path: string[] = text.startsWith('.') ? [''] : []
  text.replace(/[^.[\]]+|\[(?:(-?\d+(?:\.\d+)?)|(["'])((?:(?!\2)[^\\]|\\.)*?)\2)\]|(?=(?:\.|\[\])(?:\.|\[\]|$))/g, (match, number, quote, inside) => {
    path.push(quote ? inside.replace(/\\(\\)?/g, '$1') : number || match)
    return ''
  })
  return path
}
/** The same texts come again and again. */
let known = new Map<string, string[]>()
function steps(text: string): string[] {
  let path = known.get(text)
  if (!path) {
    if (known.size > 499) known = new Map()
    path = isKey(text) ? [text] : split(text)
    known.set(text, path)
  }
  return path
}
export const pathOf = (value: Any, object?: unknown): Any[] => (Array.isArray(value) ? value : typeof value === 'string' ? (object != null && value in Object(object) ? [value] : steps(value)) : isKey(value, object) ? [value] : steps(toText(value)))
export function toPath(value: Any): string[] {
  return Array.isArray(value) ? Array.from(value, toKey) : isSymbol(value) ? [value as Any] : split(toText(value))
}
export function valueAt(object: Any, path: Any): Any {
  // A simple name, that does not need a path.
  if (typeof path === 'string') {
    if (object == null) return undefined
    if (path in Object(object)) return object[path]
    for (const step of steps(path)) {
      if (object == null) return undefined
      object = object[step]
    }
    return object
  }
  const list = pathOf(path, object)
  let at = 0
  while (object != null && at < list.length) object = object[toKey(list[at++])]
  return at && at === list.length ? object : undefined
}
export function get<T extends object, K extends keyof T>(object: T, path: K | [K]): T[K]
export function get<T extends object, K extends keyof T>(object: T | None, path: K | [K]): T[K] | undefined
export function get<T extends object, K extends keyof T, D>(object: T | None, path: K | [K], fallback: D): Exclude<T[K], undefined> | D
export function get<T extends object, K extends keyof T, L extends keyof T[K]>(object: T, path: [K, L]): T[K][L]
export function get<T extends object, K extends keyof T, L extends keyof T[K]>(object: T | None, path: [K, L]): T[K][L] | undefined
export function get<T extends object, K extends keyof T, L extends keyof T[K], D>(object: T | None, path: [K, L], fallback: D): Exclude<T[K][L], undefined> | D
export function get<T>(object: NumericDictionary<T>, path: number): T
export function get<T>(object: NumericDictionary<T> | None, path: number): T | undefined
export function get<T, D>(object: NumericDictionary<T> | None, path: number, fallback: D): T | D
export function get<D>(object: None, path: PropertyPath, fallback: D): D
export function get(object: None, path: PropertyPath): undefined
export function get(object: Any, path: PropertyPath, fallback?: Any): Any
export function get(object: Any, path: Any, fallback?: Any): Any {
  const value = object == null ? undefined : valueAt(object, path)
  return value === undefined ? fallback : value
}
function hasPath(object: Any, path: Any, has: (object: Any, key: Any) => boolean): boolean {
  if (object == null) return false
  const steps = pathOf(path, object)
  let key: Any
  let at = 0
  for (; at < steps.length; at++) {
    key = toKey(steps[at])
    if (object == null || !has(object, key)) break
    object = object[key]
  }
  if (at && at === steps.length) return true
  if (steps.length && at + 1 < steps.length) return false
  // The empty places of a list are there too.
  const length = object == null ? 0 : object.length
  return !!length && isLength(length) && isIndex(key, length) && (Array.isArray(object) || isArguments(object))
}
export function has<T>(object: T, path: PropertyPath): boolean {
  return hasPath(object, path, own)
}
export function hasIn<T>(object: T, path: PropertyPath): boolean {
  return hasPath(object, path, (object, key) => key in Object(object))
}

// Keys

function keysOfList(value: Any, inherited: boolean): string[] {
  const skips = Array.isArray(value) || isArguments(value) || isBuffer(value) || isTypedArray(value)
  const result: string[] = skips ? Array.from({ length: value.length }, (_, at) => String(at)) : []
  const { length } = result
  const extra = Array.isArray(value) || !skips ? /^length$/ : isBuffer(value) ? /^(length|offset|parent)$/ : isArguments(value) ? /^length$/ : /^(length|buffer|byteLength|byteOffset)$/
  for (const key in Object(value)) if ((inherited || own(value, key)) && !(skips && (extra.test(key) || isIndex(key, length)))) result.push(key)
  return result
}
export function keys(object?: Any): string[] {
  if (object == null) return []
  if (isArrayLike(object)) return keysOfList(object, false)
  const list = Object.keys(object)
  return isPrototype(object) ? list.filter((key) => key !== 'constructor') : list
}
export function keysIn(object?: Any): string[] {
  if (object == null) return []
  if (isArrayLike(object)) return keysOfList(object, true)
  const result: string[] = []
  const proto = isObject(object) && isPrototype(object)
  for (const key in Object(object)) if (!isObject(object) || !(key === 'constructor' && (proto || !own(object, key)))) result.push(key)
  return result
}
const symbolsOf = (object: Any): symbol[] => {
  const all = object == null ? [] : Object.getOwnPropertySymbols(Object(object))
  return all.length ? all.filter((key) => Object.prototype.propertyIsEnumerable.call(object, key)) : all
}
function symbolsIn(object: Any): symbol[] {
  const result: symbol[] = []
  for (; object; object = Object.getPrototypeOf(Object(object))) result.push(...symbolsOf(object))
  return result
}
export const allKeys = (object: Any): Any[] => {
  const symbols = symbolsOf(object)
  return symbols.length ? [...keys(object), ...symbols] : keys(object)
}
export const allKeysIn = (object: Any): Any[] => [...keysIn(object), ...symbolsIn(object)]

/** Gives the value to the key, also when it is __proto__. */
export function put(object: Any, key: Any, value: unknown): void {
  if (key === '__proto__' || (Array.isArray(key) && `${key}` === '__proto__')) Object.defineProperty(object, key, { configurable: true, enumerable: true, value, writable: true })
  else object[key] = value
}
/** Writes only what changes. */
export function assignValue(object: Any, key: Any, value: unknown): void {
  if (!(own(object, key) && eq(object[key], value)) || (value === undefined && !(key in object))) put(object, key, value)
}
export function copyInto(source: Any, list: Any[], target?: Any, customizer?: Call): Any {
  const fresh = !target
  target ??= {}
  for (const key of list) {
    let value = customizer ? customizer(target[key], source[key], key, target, source) : undefined
    if (value === undefined) value = source[key]
    if (fresh) put(target, key, value)
    else assignValue(target, key, value)
  }
  return target
}

// Copies

export const emptyLike = (value: Any): Any => (typeof value.constructor === 'function' && !isPrototype(value) ? Object.create(Object.getPrototypeOf(value)) : {})
export const copyBuffer = (value: Any, deep?: boolean): Any => {
  if (!deep) return value.slice()
  const result = value.constructor.allocUnsafe(value.length)
  value.copy(result)
  return result
}
const copyBytes = (value: ArrayBuffer): ArrayBuffer => value.slice(0)
export const copyTyped = (value: Any, deep?: boolean): Any => new value.constructor(deep ? copyBytes(value.buffer) : value.buffer, value.byteOffset, value.length)
interface Copy {
  deep?: boolean
  /** Also what comes from the prototype, in a plain object. */
  flat?: boolean
  symbols?: boolean
  customizer?: Call | undefined
}
export function copyOf(value: Any, options: Copy, key?: Any, object?: Any, stack?: Map<Any, Any>): Any {
  const { deep, flat, symbols, customizer } = options
  if (customizer) {
    const chosen = object ? customizer(value, key, object, stack) : customizer(value)
    if (chosen !== undefined) return chosen
  }
  if (!isObject(value)) return value
  let result: Any
  const list = Array.isArray(value)
  if (list) {
    result = new (value.constructor as Any)(value.length)
    // The answer of exec() of a regular expression.
    if (value.length && typeof value[0] === 'string' && own(value, 'index')) {
      result.index = (value as Any).index
      result.input = (value as Any).input
    }
    if (!deep) {
      for (let at = 0; at < value.length; at++) result[at] = value[at]
      return result
    }
  } else {
    if (isBuffer(value)) return copyBuffer(value, deep)
    const tag = tagOf(value)
    const from = value as Any
    if (tag === 'Object' || tag === 'Arguments' || (typeof value === 'function' && !object)) {
      result = flat || typeof value === 'function' ? {} : emptyLike(value)
      if (!deep) return copyInto(value, flat ? allKeysIn(value) : allKeys(value), result)
    } else if (tag === 'ArrayBuffer') result = copyBytes(from)
    else if (tag === 'DataView') result = new from.constructor(deep ? copyBytes(from.buffer) : from.buffer, from.byteOffset, from.byteLength)
    else if (tag === 'Boolean' || tag === 'Date') result = new from.constructor(+from)
    else if (tag === 'Number' || tag === 'String') result = new from.constructor(from)
    else if (tag === 'RegExp') {
      result = new from.constructor(from.source, from.flags)
      result.lastIndex = from.lastIndex
    } else if (tag === 'Symbol') result = Object(Symbol.prototype.valueOf.call(from))
    else if (tag === 'Map' || tag === 'Set') result = new from.constructor()
    else if (isTypedArray(from)) result = copyTyped(from, deep)
    // An error, a function or a WeakMap has no copy.
    else return object ? value : {}
  }
  stack ??= new Map()
  const known = stack.get(value)
  if (known) return known
  stack.set(value, result)
  if (isSet(value)) for (const item of value) result.add(copyOf(item, options, item, value, stack))
  else if (isMap(value)) for (const [key, item] of value) result.set(key, copyOf(item, options, key, value, stack))
  const names = list ? Array.from(value as Any[], (_, at) => at) : symbols ? (flat ? allKeysIn(value) : allKeys(value)) : flat ? keysIn(value) : keys(value)
  for (const name of names) assignValue(result, name, copyOf((value as Any)[name], options, name, value, stack))
  return result
}
export type CloneCustomizer<T, R> = (value: Any, key: number | string | undefined, object: T | undefined, stack: unknown) => R
export function clone<T>(value: T): T {
  return copyOf(value, { symbols: true })
}
export function cloneDeep<T>(value: T): T {
  return copyOf(value, { deep: true, symbols: true })
}
export function cloneWith<T, R>(value: T, customizer: CloneCustomizer<T, R>): R extends undefined ? T : R
export function cloneWith<T>(value: T, customizer?: CloneCustomizer<T, Any>): Any
export function cloneWith(value: Any, customizer?: Any): Any {
  return copyOf(value, { symbols: true, customizer: typeof customizer === 'function' ? customizer : undefined })
}
export function cloneDeepWith<T>(value: T, customizer?: CloneCustomizer<T, Any>): Any {
  return copyOf(value, { deep: true, symbols: true, customizer: typeof customizer === 'function' ? customizer : undefined })
}

// Comparisons

interface Compare {
  /** The second one can have more. */
  partial?: boolean
  unordered?: boolean
  customizer?: Call | undefined
}
const groupOf = (value: Any): string => {
  if (Array.isArray(value)) return 'Array'
  if (Object.getPrototypeOf(value) === Object.prototype && !(Symbol.toStringTag in value) && !(value instanceof Error)) return 'Object'
  const tag = tagOf(value)
  return tag === 'Arguments' ? 'Object' : tag
}
const isDeep = (value: unknown) => value !== null && typeof value === 'object'
export function same(a: Any, b: Any, options: Compare, stack: Map<Any, Any> = new Map()): boolean {
  if (a === b) return true
  if (a == null || b == null || (typeof a !== 'object' && typeof b !== 'object')) return Number.isNaN(a) && Number.isNaN(b)
  const tag = groupOf(a)
  const equal = tag === groupOf(b)
  if (equal && tag === 'Uint8Array' && isBuffer(a)) return isBuffer(b) && sameLists(a, b, options, stack)
  if (equal && tag !== 'Object') return tag === 'Array' || isTypedArray(a) ? sameLists(a, b, options, stack) : sameThings(a, b, tag, options, stack)
  return equal && sameObjects(a, b, options, stack)
}
function sameLists(a: Any, b: Any, options: Compare, stack: Map<Any, Any>): boolean {
  const { partial, unordered, customizer } = options
  if (a.length !== b.length && !(partial && b.length > a.length)) return false
  if (stack.size && stack.has(a) && stack.has(b)) return stack.get(a) === b && stack.get(b) === a
  let kept = false
  const seen = unordered ? new Set<number>() : undefined
  let result = true
  for (let at = 0; result && at < a.length; at++) {
    const one = a[at]
    const other = b[at]
    if (!kept && (customizer || unordered || isDeep(one))) {
      kept = true
      stack.set(a, b)
      stack.set(b, a)
    }
    const answer = customizer && (partial ? customizer(other, one, at, b, a, stack) : customizer(one, other, at, a, b, stack))
    if (answer !== undefined) result = !!answer
    else if (unordered) {
      let place = 0
      while (place < b.length && (seen?.has(place) || !(one === b[place] || same(one, b[place], options, stack)))) place++
      result = place < b.length
      seen?.add(place)
    } else result = one === other || same(one, other, options, stack)
  }
  if (kept) {
    stack.delete(a)
    stack.delete(b)
  }
  return result
}
function sameThings(a: Any, b: Any, tag: string, options: Compare, stack: Map<Any, Any>): boolean {
  switch (tag) {
    case 'DataView':
      return a.byteLength === b.byteLength && a.byteOffset === b.byteOffset && sameThings(a.buffer, b.buffer, 'ArrayBuffer', options, stack)
    case 'ArrayBuffer':
      return a.byteLength === b.byteLength && same(new Uint8Array(a), new Uint8Array(b), options, stack)
    case 'Boolean':
    case 'Date':
    case 'Number':
      return eq(+a, +b)
    case 'Error':
      return a.name === b.name && a.message === b.message
    case 'RegExp':
    case 'String':
      return `${a}` === `${b}`
    case 'Map':
    case 'Set': {
      if (a.size !== b.size && !options.partial) return false
      if (stack.has(a)) return stack.get(a) === b
      stack.set(a, b)
      const result = sameLists([...a], [...b], { ...options, unordered: true }, stack)
      stack.delete(a)
      return result
    }
    case 'Symbol':
      return Symbol.prototype.valueOf.call(a) === Symbol.prototype.valueOf.call(b)
  }
  return false
}
function sameObjects(a: Any, b: Any, options: Compare, stack: Map<Any, Any>): boolean {
  const { partial, customizer } = options
  const names = allKeys(a)
  if (!partial && names.length !== allKeys(b).length) return false
  for (const key of names) if (!(partial ? key in b : own(b, key))) return false
  if (stack.size && stack.has(a) && stack.has(b)) return stack.get(a) === b && stack.get(b) === a
  let kept = false
  let result = true
  for (const key of names) {
    const one = a[key]
    const other = b[key]
    if (!kept && (customizer || isDeep(one))) {
      kept = true
      stack.set(a, b)
      stack.set(b, a)
    }
    const answer = customizer && (partial ? customizer(other, one, key, b, a, stack) : customizer(one, other, key, a, b, stack))
    result = answer === undefined ? one === other || same(one, other, options, stack) : !!answer
    if (!result) break
  }
  if (result && !partial && !names.includes('constructor')) {
    const [one, other] = [a.constructor, b.constructor]
    // The Object of another window is also Object.
    if (one !== other && 'constructor' in a && 'constructor' in b && !(typeof one === 'function' && one instanceof one && typeof other === 'function' && other instanceof other)) result = false
  }
  if (kept) {
    stack.delete(a)
    stack.delete(b)
  }
  return result
}
export function isEqual(value: unknown, other: unknown): boolean {
  return same(value, other, {})
}
export type IsEqualCustomizer = (value: Any, other: Any, key: PropertyKey | undefined, parent: Any, otherParent: Any, stack: Any) => boolean | undefined
export function isEqualWith(value: Any, other: Any, customizer?: IsEqualCustomizer): boolean {
  const call = typeof customizer === 'function' ? (customizer as Call) : undefined
  const result = call?.(value, other)
  return result === undefined ? same(value, other, { customizer: call }) : !!result
}
const partly: Compare = { partial: true, unordered: true }
type Part = [key: string, value: Any, simple: boolean]
const isSimple = (value: unknown) => !Number.isNaN(value) && !isObject(value)
export const partsOf = (source: Any): Part[] => keys(source).map((key) => [key, source[key], isSimple(source[key])])
export function hasParts(object: Any, source: Any, parts: Part[], customizer?: Call): boolean {
  if (object == null) return !parts.length
  object = Object(object)
  for (const [key, value, simple] of parts) if (!customizer && simple ? value !== object[key] : !(key in object)) return false
  for (const [key, value, simple] of parts) {
    if (!customizer && simple) {
      if (object[key] === undefined && !(key in object)) return false
      continue
    }
    const answer = customizer?.(object[key], value, key, object, source, new Map())
    if (!(answer === undefined ? same(value, object[key], { ...partly, customizer }) : answer)) return false
  }
  return true
}
export function isMatch(object: object, source: object): boolean {
  return object === source || hasParts(object, source, partsOf(source))
}
export type IsMatchWithCustomizer = (value: Any, other: Any, key: PropertyKey, object: object, source: object) => boolean | undefined
export function isMatchWith(object: object, source: object, customizer?: IsMatchWithCustomizer): boolean {
  return hasParts(object, source, partsOf(source), typeof customizer === 'function' ? customizer : undefined)
}

// What a function takes in place of a function: 'name', ['name', 'Ana'] or { name: 'Ana' }.

const isExactly =
  (key: Any, value: Any): Call =>
  (object) =>
    object != null && object[key] === value && (value !== undefined || key in Object(object))
export const matchesOf = (source: Any): Call => {
  const parts = partsOf(source)
  const [only] = parts
  if (parts.length === 1 && only?.[2]) return isExactly(only[0], only[1])
  return (object) => object === source || hasParts(object, source, parts)
}
export const matchesPropertyOf = (path: Any, value: Any): Call => {
  if (isKey(path) && isSimple(value)) return isExactly(toKey(path), value)
  return (object) => {
    const found = get(object, path)
    return found === undefined && found === value ? hasIn(object, path) : same(value, found, partly)
  }
}
export function property<T, R>(path: PropertyPath): (object: T) => R
export function property(path: Any): Call {
  if (!isKey(path)) return (object) => valueAt(object, path)
  const key = toKey(path)
  return (object) => object?.[key]
}
export const identity: { <T>(value: T): T; (): undefined } = (value?: Any): Any => value
export function iterateeOf(value: Any): Call {
  if (typeof value === 'function') return value
  if (value == null) return identity
  if (typeof value === 'object') return Array.isArray(value) ? matchesPropertyOf(value[0], value[1]) : matchesOf(value)
  return property(value)
}
export const oneByOne =
  (call: Call): Call =>
  (value) =>
    call(value)

export function toArray<T>(value: List<T> | Dictionary<T> | NumericDictionary<T> | None): T[]
export function toArray<T>(value: T): T[keyof T][]
export function toArray(value?: Any): Any[]
export function toArray(value?: Any): Any[] {
  if (!value) return []
  if (isArrayLike(value)) return typeof value === 'string' || isString(value) ? lettersOf(`${value}`) : Array.from({ length: value.length }, (_, at) => (value as Any)[at])
  if (value[Symbol.iterator]) return [...value]
  return keys(value).map((key) => value[key])
}
const marks = '\\u0300-\\u036f\\ufe20-\\ufe2f\\u20d0-\\u20ff\\u1ab0-\\u1aff\\u1dc0-\\u1dff'
const skin = '\\ud83c[\\udffb-\\udfff]'
const flag = '(?:\\ud83c[\\udde6-\\uddff]){2}'
const pair = '[\\ud800-\\udbff][\\udc00-\\udfff]'
const end = `(?:[${marks}]|${skin})?`
const after = `[\\ufe0e\\ufe0f]?${end}(?:\\u200d(?:[^\\ud800-\\udfff]|${flag}|${pair})[\\ufe0e\\ufe0f]?${end})*`
export const emojiParts = { marks, skin, flag, pair, after }
export const isWide = (text: string): boolean => /\u200d|[\ud800-\udfff]|[\u0300-\u036f]|[\ufe20-\ufe2f]|[\u20d0-\u20ff]|[\u1ab0-\u1aff]|[\u1dc0-\u1dff]|[\ufe0e\ufe0f]/.test(text)
let letters: RegExp | undefined
/** The letters of a text. An emoji, or a letter with its marks, is only one. */
export function lettersOf(text: string): string[] {
  if (!isWide(text)) return text.split('')
  letters ??= new RegExp(`${skin}(?=${skin})|(?:[^\\ud800-\\udfff][${marks}]?|[${marks}]|${flag}|${pair}|[\\ud800-\\udfff])${after}`, 'g')
  return text.match(letters) ?? []
}
export const sizeOf = (text: string): number => (isWide(text) ? lettersOf(text).length : text.length)
/** Calls with each value and its key, until one answers false. */
export function eachOf(collection: Any, call: Call, right?: boolean): Any {
  if (collection == null) return collection
  const object = Object(collection)
  const names = isArrayLike(collection) ? undefined : keys(collection)
  const length = names ? names.length : object.length
  for (let at = 0; at < length; at++) {
    const place = right ? length - 1 - at : at
    const key = names ? names[place] : place
    if (call(object[key as Any], key, object) === false) break
  }
  return collection
}
export function notAFunction(call: unknown): asserts call is Call {
  if (typeof call !== 'function') throw new TypeError('Expected a function')
}
export const flat = (list: Any, depth: number, result: Any[] = [], test: (value: Any) => boolean = isList, strict?: boolean): Any[] => {
  for (let at = 0; at < list.length; at++) {
    const value = list[at]
    if (depth > 0 && test(value)) {
      if (depth > 1) flat(value, depth - 1, result, test, strict)
      else for (let inner = 0; inner < value.length; inner++) result.push(value[inner])
    } else if (!strict) result.push(value)
  }
  return result
}
const isList = (value: Any): boolean => Array.isArray(value) || isArguments(value) || !!value?.[Symbol.isConcatSpreadable]
