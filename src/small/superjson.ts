/**
 * JSON that keeps dates, `undefined`, `Map`, `Set`, `bigint`, errors and classes: `stringify({ at: new Date() })`,
 * and `parse` gives the date back. The text is the one of the package superjson, so that each reads what the other wrote.
 */

// biome-ignore lint/suspicious/noExplicitAny: the values are of any type
type Any = any
type None = null | undefined

export type Class = { new (...args: Any[]): Any }
export type PrimitiveJSONValue = string | number | boolean | undefined | null
export type JSONValue = PrimitiveJSONValue | JSONArray | JSONObject
export interface JSONArray extends Array<JSONValue> {}
export interface JSONObject {
  [key: string]: JSONValue
}
export type SerializableJSONValue = symbol | Set<SuperJSONValue> | Map<SuperJSONValue, SuperJSONValue> | undefined | bigint | Date | Any | RegExp
export type SuperJSONValue = JSONValue | SerializableJSONValue | SuperJSONArray | SuperJSONObject
export interface SuperJSONArray extends Array<SuperJSONValue> {}
export interface SuperJSONObject {
  [key: string]: SuperJSONValue
}
type SimpleType = 'undefined' | 'bigint' | 'Date' | 'Error' | 'regexp' | 'set' | 'map' | 'number' | 'URL'
type Type = SimpleType | ['class' | 'symbol' | 'custom' | 'typed-array', string]
/** What a value was, and what the values in it were, by path: `{ 'user.at': ['Date'] }`. */
type Tree = [Type] | [Type, Trees]
type Trees = { [path: string]: Tree } | Tree
type Places = Record<string, string[]>
type Equalities = Places | [string[]] | [string[], Places]
export interface SuperJSONResult {
  json: JSONValue
  meta?: { values?: Trees; referentialEqualities?: Equalities; v?: number }
}
export interface RegisterOptions {
  identifier?: string
  allowProps?: string[]
}
export interface CustomTransfomer<I, O extends JSONValue> {
  name: string
  isApplicable: (value: Any) => value is I
  serialize: (value: I) => O
  deserialize: (value: O) => I
}

// The names given by the project

class Registry<T> {
  private readonly values = new Map<string, T>()
  private readonly names = new Map<T, string>()
  private readonly nameOf: (value: T) => string
  constructor(nameOf: (value: T) => string) {
    this.nameOf = nameOf
  }
  get size(): number {
    return this.names.size
  }
  register(value: T, name?: string): void {
    if (this.names.get(value)) return
    const key = name || this.nameOf(value)
    this.values.set(key, value)
    this.names.set(value, key)
  }
  clear(): void {
    this.values.clear()
    this.names.clear()
  }
  getIdentifier(value: T): string | undefined {
    return this.names.get(value)
  }
  getValue(name: string): T | undefined {
    return this.values.get(name)
  }
}
class ClassRegistry extends Registry<Class> {
  private readonly allowed = new Map<Class, string[]>()
  constructor() {
    super((one) => one.name)
  }
  override register(value: Class, options?: RegisterOptions | string): void {
    const { allowProps, identifier }: RegisterOptions | { allowProps?: undefined; identifier: string | undefined } = typeof options === 'object' ? options : { identifier: options }
    if (allowProps) this.allowed.set(value, allowProps)
    super.register(value, identifier)
  }
  getAllowedProps(value: Class): string[] | undefined {
    return this.allowed.get(value)
  }
}
class CustomRegistry {
  private readonly all = new Map<string, CustomTransfomer<Any, Any>>()
  get size(): number {
    return this.all.size
  }
  register<I, O extends JSONValue>(transformer: CustomTransfomer<I, O>): void {
    this.all.set(transformer.name, transformer)
  }
  findApplicable<T>(value: T): CustomTransfomer<T, JSONValue> | undefined {
    for (const one of this.all.values()) if (one.isApplicable(value)) return one
    return undefined
  }
  findByName(name: string): CustomTransfomer<Any, Any> | undefined {
    return this.all.get(name)
  }
}

// From a value to JSON

const isPlain = (value: Any): boolean => {
  if (typeof value !== 'object' || value === null || value === Object.prototype) return false
  const proto = Object.getPrototypeOf(value)
  return proto === null || proto === Object.prototype
}
const isSymbol = (value: Any): boolean => typeof value === 'symbol' || (((typeof value === 'object' && value !== null) || typeof value === 'function') && value[Symbol.toStringTag] === 'Symbol')
const numberText = (value: unknown): string | undefined =>
  typeof value !== 'number' || (Number.isFinite(value) && !Object.is(value, -0)) ? undefined : value === 0 ? '-0' : String(value)
const classNameOf = (value: Any, json: SuperJSON): string | undefined => (json.classRegistry.size && value?.constructor ? json.classRegistry.getIdentifier(value.constructor) : undefined)

type Changed = { value: Any; type: Type }
/** What the project registered comes before the types of the language. */
function registered(value: Any, json: SuperJSON): Changed | undefined {
  const name = classNameOf(value, json)
  if (name) {
    const names = json.classRegistry.getAllowedProps(value.constructor)
    return { value: names ? Object.fromEntries(names.map((key) => [key, value[key]])) : { ...value }, type: ['class', name] }
  }
  if (json.symbolRegistry.size && isSymbol(value)) {
    const symbol = json.symbolRegistry.getIdentifier(value)
    if (symbol) return { value: value.description, type: ['symbol', symbol] }
  }
  const custom = json.customTransformerRegistry.size ? json.customTransformerRegistry.findApplicable(value) : undefined
  return custom && { value: custom.serialize(value), type: ['custom', custom.name] }
}
function changed(value: Any, json: SuperJSON): Changed | undefined {
  const own = registered(value, json)
  if (own) return own
  switch (typeof value) {
    case 'undefined':
      return { value: null, type: 'undefined' }
    case 'bigint':
      return { value: value.toString(), type: 'bigint' }
    case 'number': {
      const text = numberText(value)
      return text ? { value: text, type: 'number' } : undefined
    }
    case 'object':
    case 'function':
      break
    default:
      return undefined
  }
  if (value === null) return undefined
  if (ArrayBuffer.isView(value) && !(value instanceof DataView))
    return { value: Array.from(value as unknown as ArrayLike<Any>, (one) => (typeof one === 'bigint' ? String(one) : (numberText(one) ?? one))), type: ['typed-array', value.constructor.name] }
  if (value instanceof Date) return Number.isNaN(value.valueOf()) ? undefined : { value: textOf(value), type: 'Date' }
  if (value instanceof Error) {
    const error: Any = { name: value.name, message: value.message }
    if ('cause' in value) error.cause = value.cause
    for (const key of json.allowedErrorProps) error[key] = (value as Any)[key]
    return { value: error, type: 'Error' }
  }
  if (value instanceof RegExp) return { value: `${value}`, type: 'regexp' }
  if (value instanceof Set) return { value: [...value], type: 'set' }
  if (value instanceof Map) return { value: [...value], type: 'map' }
  if (typeof URL !== 'undefined' && value instanceof URL) return { value: value.toString(), type: 'URL' }
  return undefined
}

type Step = { parent: Step | None; key: string | None }
/** The first place of an object, with the other places where it is too. */
type Seen = Step & { more?: Step[]; done?: boolean; value?: Any; found?: Found }
/** The types found in an object or list: a key and its tree, or a key and what was found in it. */
class Inner {
  readonly list: Any[] = []
}
type Found = Tree | Inner | undefined
type Walk = { json: SuperJSON; seen: Map<unknown, Seen>; found: Found }

const escaped = (key: string) => (key.includes('.') || key.includes('\\') ? key.replace(/[\\.]/g, '\\$&') : key)
const isPlace = (key: string) => /^(0|[1-9]\d{0,9})$/.test(key) && +key < 4294967295
/** One object with all the paths. The places of a list come first, as in any object. */
function flat({ list }: Inner, prefix: string, out: Record<string, Tree>): Record<string, Tree> {
  const mixed = prefix && list.some((one) => one instanceof Inner)
  for (const places of mixed ? [true, false] : [undefined])
    for (let at = 0; at < list.length; at += 2) {
      const key: string = list[at]
      const tree: Tree | Inner = list[at + 1]
      const nested = tree instanceof Inner
      if (places !== undefined && places !== (!nested && isPlace(key))) continue
      if (nested) flat(tree, `${prefix + key}.`, out)
      else out[prefix + key] = tree
    }
  return out
}

function visit(value: Any, walk: Walk, parent: Step | None, key: string | None): Any {
  const { json } = walk
  walk.found = undefined
  const kind = typeof value
  const isObject = (kind === 'object' && value !== null) || kind === 'function'
  let seen: Seen | undefined
  if ((isObject && !isSymbol(value)) || kind === 'bigint' || (kind === 'number' && Number.isNaN(value))) {
    seen = walk.seen.get(value)
    if (seen) {
      seen.more ??= []
      seen.more.push({ parent, key })
      if (!seen.done || json.dedupe) return null
      walk.found = seen.found
      return seen.value
    }
    seen = { parent, key }
    walk.seen.set(value, seen)
  }
  const isList = Array.isArray(value)
  const plain = isObject && (isPlain(value) || (isList && Object.getPrototypeOf(value) === Array.prototype))
  const change = plain ? registered(value, json) : changed(value, json)
  let result = change ? change.value : value
  let inner: Inner | undefined
  if (plain || isList || (isObject && (value instanceof Map || value instanceof Set || value instanceof Error)) || classNameOf(value, json)) {
    const from = result ?? value
    const step = seen ?? (key == null ? parent : { parent, key })
    result = Array.isArray(from) ? [] : {}
    for (const name of Object.keys(from)) {
      if (name === '__proto__' || name === 'constructor' || name === 'prototype') throw new Error(`Detected property ${name}. This is a prototype pollution risk, please remove it from your object.`)
      const one = from[name]
      const simple = typeof one
      // Most of the values do not need a visit.
      if ((simple === 'string' || simple === 'boolean') && !json.registers) {
        result[name] = one
        continue
      }
      result[name] = visit(one, walk, step, name)
      if (walk.found) {
        inner ??= new Inner()
        inner.list.push(escaped(name), walk.found)
      }
    }
  }
  const found: Found = change ? (inner ? [change.type, flat(inner, '', {})] : [change.type]) : inner
  if (seen) {
    seen.done = true
    seen.value = result
    seen.found = found
  }
  walk.found = found
  return result
}

const pathTo = (step: Step | None): string[] => {
  const path: string[] = []
  for (let at = step; at; at = at.parent) if (at.key != null) path.push(at.key)
  return path.reverse()
}
/** The places of each object that is in more than one. */
function equalities(seen: Map<unknown, Seen>, dedupe: boolean): Equalities | undefined {
  const others: Places = {}
  let root: string[] | undefined
  for (const one of seen.values()) {
    if (!one.more) continue
    const paths = [one, ...one.more].map(pathTo)
    if (!dedupe) paths.sort((a, b) => a.length - b.length)
    const [first, ...rest] = paths.map((path) => path.map(escaped).join('.'))
    if (paths[0]?.length) others[first as string] = rest
    else root = rest
  }
  const some = Object.keys(others).length > 0
  return root ? (some ? [root, others] : [root]) : some ? others : undefined
}

// The dates are the most common of the values that change, and the functions of the language are slow with them.

const two = (value: number) => (value < 10 ? `0${value}` : value)
function textOf(date: Date): string {
  const year = date.getUTCFullYear()
  if (year < 1000 || year > 9999) return date.toISOString()
  const rest = date.getUTCMilliseconds()
  return `${year}-${two(date.getUTCMonth() + 1)}-${two(date.getUTCDate())}T${two(date.getUTCHours())}:${two(date.getUTCMinutes())}:${two(date.getUTCSeconds())}.${rest < 100 ? `0${two(rest)}` : rest}Z`
}
const isDate = /^[1-9]\d{3}-(?:0[1-9]|1[0-2])-\d\dT(?:[01]\d|2[0-3]):[0-5]\d:[0-5]\d\.\d{3}Z$/
const digits = (text: string, from: number, to: number) => {
  let value = 0
  for (; from < to; from++) value = value * 10 + text.charCodeAt(from) - 48
  return value
}
function dateOf(text: Any): Date {
  if (typeof text === 'string' && isDate.test(text)) {
    const day = digits(text, 8, 10)
    const date = new Date(Date.UTC(digits(text, 0, 4), digits(text, 5, 7) - 1, day, digits(text, 11, 13), digits(text, 14, 16), digits(text, 17, 19), digits(text, 20, 23)))
    // February 30 is not a date.
    if (date.getUTCDate() === day) return date
  }
  return new Date(text)
}

// From JSON to a value

function pathOf(text: string, legacy: boolean): string[] {
  const path: string[] = []
  if (!text.includes('\\')) {
    // Faster than split() with short texts.
    let from = 0
    for (let dot = text.indexOf('.'); dot >= 0; dot = text.indexOf('.', from)) {
      path.push(text.slice(from, dot))
      from = dot + 1
    }
    path.push(text.slice(from))
    return path
  }
  let part = ''
  for (let at = 0; at < text.length; at++) {
    const next = text[at + 1]
    if (text[at] === '\\' && (next === '.' || !legacy)) {
      if (next !== '.' && next !== '\\') throw new Error('invalid path')
      part += next
      at++
    } else if (text[at] === '.') {
      path.push(part)
      part = ''
    } else part += text[at]
  }
  path.push(part)
  return path
}
function check(path: string[]): void {
  if (!path.some((key) => key === '__proto__' || key === 'prototype' || key === 'constructor')) return
  for (const key of ['__proto__', 'prototype', 'constructor']) if (path.includes(key)) throw new Error(`${key} is not allowed as a property`)
}
function keyAt(value: Map<Any, Any> | Set<Any>, place: number): Any {
  if (place > value.size) throw new Error('index out of bounds')
  let row = 0
  for (const key of value.keys()) if (row++ >= place) return key
  return undefined
}
/** Where the last walk stopped. */
let at = 0
/** Goes down until the last step, which is the key, or the row and the side of a `Map`. */
function reach(object: Any, path: string[]): Any {
  check(path)
  at = 0
  for (; at < path.length - 1; at++) {
    const key = path[at] as string
    if (Array.isArray(object)) object = object[+key]
    else if (isPlain(object)) object = object[key]
    else if (object instanceof Set) object = keyAt(object, +key)
    else if (object instanceof Map) {
      if (at === path.length - 2) break
      const row = keyAt(object, +key)
      object = +(path[++at] as string) === 0 ? row : object.get(row)
    }
  }
  return object
}
function read(object: Any, path: string[]): Any {
  check(path)
  for (let at = 0; at < path.length; at++) {
    const key = path[at] as string
    if (object instanceof Set) object = keyAt(object, +key)
    else if (object instanceof Map) {
      const row = keyAt(object, +key)
      object = +(path[++at] as string) === 0 ? row : object.get(row)
    } else object = object[key]
  }
  return object
}
function write(object: Any, path: string[], make: (old: Any) => Any): Any {
  if (!path.length) return make(object)
  const parent = reach(object, path)
  const last = path[path.length - 1] as string
  if (Array.isArray(parent)) parent[+last] = make(parent[+last])
  else if (isPlain(parent)) parent[last] = make(parent[last])
  else if (parent instanceof Set) {
    const old = keyAt(parent, +last)
    const value = make(old)
    if (value !== old) {
      const values = [...parent]
      values[+last] = value
      parent.clear()
      for (const one of values) parent.add(one)
    }
  } else if (parent instanceof Map) {
    const row = keyAt(parent, +(path.at(-2) as string))
    if (+last !== 0) parent.set(row, make(parent.get(row)))
    else {
      const key = make(row)
      if (key !== row) {
        const rows = [...parent]
        parent.clear()
        for (const [name, value] of rows) parent.set(name === row ? key : name, value)
      }
    }
  }
  return object
}
function restored(value: Any, type: Type, json: SuperJSON): Any {
  if (Array.isArray(type)) {
    const [kind, name] = type
    if (kind === 'class') {
      const found = json.classRegistry.getValue(name)
      if (!found) throw new Error(`Trying to deserialize unknown class '${name}' - check https://github.com/blitz-js/superjson/issues/116#issuecomment-773996564`)
      return Object.assign(Object.create(found.prototype), value)
    }
    if (kind === 'symbol') {
      const found = json.symbolRegistry.getValue(name)
      if (!found) throw new Error('Trying to deserialize unknown symbol')
      return found
    }
    if (kind === 'custom') {
      const found = json.customTransformerRegistry.findByName(name)
      if (!found) throw new Error('Trying to deserialize unknown custom value')
      return found.deserialize(value)
    }
    if (kind === 'typed-array') {
      if (!/^(Int8|Uint8|Uint8Clamped|Int16|Uint16|Int32|Uint32|Float32|Float64|BigInt64|BigUint64)Array$/.test(name)) throw new Error('Trying to deserialize unknown typed array')
      return new (globalThis as Any)[name](value.map(name.startsWith('Big') ? BigInt : (one: Any) => (/^(NaN|-?Infinity|-0)$/.test(one) ? Number(one) : one)))
    }
  }
  switch (type) {
    case 'undefined':
      return undefined
    case 'bigint':
      return BigInt(value)
    case 'Date':
      return dateOf(value)
    case 'number':
      return Number(value)
    case 'set':
      return new Set(value)
    case 'map':
      return new Map(value)
    case 'URL':
      return new URL(value)
    case 'regexp': {
      const end = value.lastIndexOf('/')
      return new RegExp(value.slice(1, end), value.slice(end + 1))
    }
    case 'Error': {
      const error: Any = 'cause' in value ? new Error(value.message, { cause: value.cause }) : new Error(value.message)
      error.name = value.name
      error.stack = value.stack
      for (const key of json.allowedErrorProps) error[key] = value[key]
      return error
    }
  }
  throw new Error(`Unknown transformation: ${type}`)
}
function restore(node: Any, path: string[], tree: Trees | undefined, legacy: boolean, json: SuperJSON, failed?: unknown): Any {
  if (!tree) return node
  const isTree = Array.isArray(tree)
  const children = (isTree ? tree[1] : tree) as Record<string, Tree> | undefined
  if (children) {
    let parent = node
    let rest = path
    // A path that does not exist is an error only for the values that need it.
    if (path.length && !failed) {
      try {
        parent = reach(node, path)
        rest = path.slice(at)
      } catch (error) {
        failed = error
      }
    }
    for (const key of Object.keys(children)) restore(parent, rest.length ? [...rest, ...pathOf(key, legacy)] : pathOf(key, legacy), children[key], legacy, json, failed)
  }
  if (!isTree) return node
  if (failed) throw failed
  return write(node, path, (value) => restored(value, tree[0] as Type, json))
}
function join(value: Any, places: Equalities, legacy: boolean): Any {
  const [root, others] = Array.isArray(places) ? places : [[], places]
  for (const path of root) value = write(value, pathOf(path, legacy), () => value)
  for (const [path, same] of Object.entries(others ?? {})) {
    const object = read(value, pathOf(path, legacy))
    for (const one of same) value = write(value, pathOf(one, legacy), () => object)
  }
  return value
}
/** A copy of the objects and lists. What is not one of them stays the same. */
function copy(value: Any): Any {
  if (typeof value !== 'object' || value === null) return value
  if (Array.isArray(value)) return value.map(copy)
  if (Object.getPrototypeOf(value) !== Object.prototype || (Symbol.toStringTag in value && Object.prototype.toString.call(value) !== '[object Object]')) return value
  const result: Any = {}
  for (const key of Object.keys(value)) if (key !== '__proto__') result[key] = copy(value[key])
  for (const key of Object.getOwnPropertySymbols(value)) if (Object.prototype.propertyIsEnumerable.call(value, key)) result[key] = copy(value[key])
  return result
}

/** Each one has its own classes, symbols and types. The functions of the module share one. */
export class SuperJSON {
  readonly classRegistry: ClassRegistry = new ClassRegistry()
  readonly symbolRegistry: Registry<symbol> = new Registry<symbol>((symbol) => symbol.description ?? '')
  readonly customTransformerRegistry: CustomRegistry = new CustomRegistry()
  readonly allowedErrorProps: string[] = []
  /** An object that is in many places is written only in the first one. */
  readonly dedupe: boolean
  constructor({ dedupe = false }: { dedupe?: boolean } = {}) {
    this.dedupe = dedupe
  }
  /** Texts and booleans can also be of a registered class or type. */
  get registers(): boolean {
    return this.classRegistry.size + this.customTransformerRegistry.size > 0
  }
  serialize(object: SuperJSONValue): SuperJSONResult {
    const walk: Walk = { json: this, seen: new Map(), found: undefined }
    const result: SuperJSONResult = { json: visit(object, walk, null, null) }
    const values = walk.found instanceof Inner ? flat(walk.found, '', {}) : walk.found
    const same = equalities(walk.seen, this.dedupe)
    if (values || same) result.meta = { ...(values && { values }), ...(same && { referentialEqualities: same }), v: 1 }
    return result
  }
  deserialize<T = unknown>({ json, meta }: SuperJSONResult, options?: { inPlace?: boolean }): T {
    const legacy = !((meta?.v ?? 0) >= 1)
    let result = options?.inPlace ? json : copy(json)
    if (meta?.values) result = restore(result, [], meta.values, legacy, this)
    if (meta?.referentialEqualities) result = join(result, meta.referentialEqualities, legacy)
    return result
  }
  stringify(object: SuperJSONValue): string {
    return JSON.stringify(this.serialize(object))
  }
  parse<T = unknown>(text: string): T {
    return this.deserialize<T>(JSON.parse(text), { inPlace: true })
  }
  registerClass(one: Class, options?: RegisterOptions | string): void {
    this.classRegistry.register(one, options)
  }
  registerSymbol(symbol: symbol, name?: string): void {
    this.symbolRegistry.register(symbol, name)
  }
  registerCustom<I, O extends JSONValue>(transformer: Omit<CustomTransfomer<I, O>, 'name'>, name: string): void {
    this.customTransformerRegistry.register({ name, ...transformer })
  }
  allowErrorProps(...names: string[]): void {
    this.allowedErrorProps.push(...names)
  }
  static serialize(object: SuperJSONValue): SuperJSONResult {
    return shared.serialize(object)
  }
  static deserialize<T = unknown>(payload: SuperJSONResult, options?: { inPlace?: boolean }): T {
    return shared.deserialize<T>(payload, options)
  }
  static stringify(object: SuperJSONValue): string {
    return shared.stringify(object)
  }
  static parse<T = unknown>(text: string): T {
    return shared.parse<T>(text)
  }
  static registerClass(one: Class, options?: RegisterOptions | string): void {
    shared.registerClass(one, options)
  }
  static registerSymbol(symbol: symbol, name?: string): void {
    shared.registerSymbol(symbol, name)
  }
  static registerCustom<I, O extends JSONValue>(transformer: Omit<CustomTransfomer<I, O>, 'name'>, name: string): void {
    shared.registerCustom(transformer, name)
  }
  static allowErrorProps(...names: string[]): void {
    shared.allowErrorProps(...names)
  }
}
const shared = /* @__PURE__ */ new SuperJSON()
export default SuperJSON

export const serialize = (object: SuperJSONValue): SuperJSONResult => shared.serialize(object)
export const deserialize = <T = unknown>(payload: SuperJSONResult, options?: { inPlace?: boolean }): T => shared.deserialize<T>(payload, options)
export const stringify = (object: SuperJSONValue): string => shared.stringify(object)
export const parse = <T = unknown>(text: string): T => shared.parse<T>(text)
export const registerClass = (one: Class, options?: RegisterOptions | string): void => shared.registerClass(one, options)
export const registerSymbol = (symbol: symbol, name?: string): void => shared.registerSymbol(symbol, name)
export const registerCustom = <I, O extends JSONValue>(transformer: Omit<CustomTransfomer<I, O>, 'name'>, name: string): void => shared.registerCustom(transformer, name)
export const allowErrorProps = (...names: string[]): void => shared.allowErrorProps(...names)
