// The objects of lodash: what is in them, what changes, and how they join.
import { type Any, allKeysIn, assignValue, type Call, copyBuffer, copyInto, copyOf, copyTyped, type Dictionary, eachOf, emptyLike, eq, flat, get, hasIn, identity, isArguments, isArray, isArrayLikeObject, isBuffer, isFunction, isIndex, isInLoop, isMap, isObject, isPlainObject, isSet, isTypedArray, iterateeOf, keys, keysIn, type List, type Many, matchesOf, matchesPropertyOf, type None, type NumericDictionary, ownsKey, type PropertyPath, pathOf, put, type Shorthand, toKey, type ValueIteratee, valueAt } from './lodash-lang.js'

type ObjectIteratee<T, R = unknown> = (value: T[keyof T], key: string, collection: T) => R

// Writing in a path

const unsafe = (key: Any) => key === '__proto__' || key === 'constructor' || key === 'prototype'
export function writeAt(object: Any, path: Any, make: (old: Any) => Any, customizer?: Call): Any {
  if (!isObject(object)) return object
  const steps = pathOf(path, object)
  let nested: Any = object
  for (let at = 0; nested != null && at < steps.length; at++) {
    const key = toKey(steps[at])
    if (unsafe(key)) return object
    let value: Any
    if (at === steps.length - 1) value = make(nested[key])
    else {
      const old = nested[key]
      value = customizer?.(old, key, nested)
      if (value === undefined) value = isObject(old) ? old : isIndex(steps[at + 1]) ? [] : {}
    }
    assignValue(nested, key, value)
    nested = nested[key]
  }
  return object
}
export function set<T extends object>(object: T, path: PropertyPath, value: Any): T
export function set<R>(object: object, path: PropertyPath, value: Any): R
export function set(object: Any, path: Any, value: Any): Any {
  return object == null ? object : writeAt(object, path, () => value)
}
type SetCustomizer<T> = (value: Any, key: string, object: T) => Any
export function setWith<T extends object>(object: T, path: PropertyPath, value: Any, customizer?: SetCustomizer<T>): T
export function setWith<T extends object, R>(object: T, path: PropertyPath, value: Any, customizer?: SetCustomizer<T>): R
export function setWith(object: Any, path: Any, value: Any, customizer?: Any): Any {
  return object == null ? object : writeAt(object, path, () => value, typeof customizer === 'function' ? customizer : undefined)
}
export function update(object: object, path: PropertyPath, updater: (value: Any) => Any): Any {
  // The value is read with the path as it is, before the change.
  const old = object == null ? undefined : valueAt(object, path)
  return object == null ? object : writeAt(object, path, () => (typeof updater === 'function' ? updater : identity)(old))
}
export function updateWith<T extends object>(object: T, path: PropertyPath, updater: (value: Any) => Any, customizer?: SetCustomizer<T>): T
export function updateWith<T extends object, R>(object: T, path: PropertyPath, updater: (value: Any) => Any, customizer?: SetCustomizer<T>): R
export function updateWith(object: Any, path: Any, updater: Any, customizer?: Any): Any {
  const old = object == null ? undefined : valueAt(object, path)
  return object == null ? object : writeAt(object, path, () => (typeof updater === 'function' ? updater : identity)(old), typeof customizer === 'function' ? customizer : undefined)
}
export function unset(object: Any, path: PropertyPath): boolean {
  if (object == null) return true
  const steps = pathOf(path, object).map(toKey)
  if (!steps.length) return true
  let cur: Any = object
  for (let i = 0; i < steps.length - 1; i++) {
    const key = steps[i]!
    if (key === 'constructor' || key === 'prototype' || (key === '__proto__' && !ownsKey(cur, key))) return false
    if (cur == null) return true
    cur = cur[key]
  }
  const last = steps.at(-1)!
  if (last === '__proto__' && !ownsKey(cur, last)) return false
  return cur == null || Reflect.deleteProperty(Object(cur), last)
}

// Choosing keys

function choose(object: Any, paths: Any[], test: (value: Any, path: Any) => boolean): Any {
  const result = {}
  for (const path of paths) {
    const value = valueAt(object, path)
    if (test(value, path)) writeAt(result, pathOf(path, object), () => value)
  }
  return result
}
const listOf = (paths: Any[]) => flat(paths, 1)
export function pick<T extends object, K extends keyof T>(object: T, ...keys: Many<K>[]): Pick<T, K>
export function pick<T>(object: T | None, ...keys: PropertyPath[]): Partial<T>
export function pick(object: Any, ...paths: Any[]): Any {
  return object == null ? {} : choose(object, listOf(paths), (_, path) => hasIn(object, path))
}
export function pickBy<T, S extends T>(object: Dictionary<T> | None, predicate: (value: T, key: string) => value is S): Dictionary<S>
export function pickBy<T>(object: Dictionary<T> | None, predicate?: ((value: T, key: string) => unknown) | Shorthand<T>): Dictionary<T>
export function pickBy<T extends object>(object: T | None, predicate?: ((value: T[keyof T], key: string) => unknown) | Shorthand<T[keyof T]>): Partial<T>
export function pickBy(object: Any, predicate?: Any): Any {
  if (object == null) return {}
  const test = iterateeOf(predicate)
  return choose(
    object,
    allKeysIn(object).map((key) => [key]),
    (value, [key]) => test(value, key),
  )
}
export function omit<T extends object, K extends PropertyKey[]>(object: T | None, ...paths: K): Pick<T, Exclude<keyof T, K[number]>>
export function omit<T extends object, K extends keyof T>(object: T | None, ...paths: Many<K>[]): Omit<T, K>
export function omit<T extends object>(object: T | None, ...paths: PropertyPath[]): Partial<T>
export function omit(object: Any, ...paths: Any[]): Any {
  if (object == null) return {}
  const steps = listOf(paths).map((path) => pathOf(path, object))
  let result = copyInto(object, allKeysIn(object), {})
  // The object of the project does not change, so the ones inside are copies.
  if (steps.some((path) => path.length > 1)) result = copyOf(result, { deep: true, flat: true, symbols: true, customizer: (value: Any) => (isPlainObject(value) ? undefined : value) })
  for (const path of steps.reverse()) unset(result, path)
  return result
}
export function omitBy<T>(object: Dictionary<T> | None, predicate?: ((value: T, key: string) => unknown) | Shorthand<T>): Dictionary<T>
export function omitBy<T extends object>(object: T | None, predicate?: ((value: T[keyof T], key: string) => unknown) | Shorthand<T[keyof T]>): Partial<T>
export function omitBy(object: Any, predicate?: Any): Any {
  const test = iterateeOf(predicate)
  return pickBy(object, (value: Any, key: Any) => !test(value, key))
}

// Joining

type Joined<T, S extends unknown[]> = S extends [infer A, ...infer R] ? Joined<T & A, R> : T
type Assign = <T, S extends unknown[]>(object: T, ...sources: S) => Joined<T, S>
type AssignCustomizer = (value: Any, source: Any, key: string | undefined, object: Any, sources: Any) => Any
interface AssignWith {
  <T, A>(object: T, source: A, customizer: AssignCustomizer): T & A
  (object: Any, ...others: Any[]): Any
}
function assigner(write: (object: Any, source: Any, customizer: Call | undefined) => void, custom?: boolean) {
  return (object: Any, ...sources: Any[]): Any => {
    let { length } = sources
    let customizer = custom && length > 1 && typeof sources[length - 1] === 'function' ? sources[--length] : undefined
    if (sources.length > 2 && sources[2] && isInLoop(sources[0], sources[1], sources[2])) {
      if (sources.length > 2 && length < 3) customizer = undefined
      length = 1
    }
    object = Object(object)
    for (let at = 0; at < length; at++) if (sources[at]) write(object, sources[at], customizer)
    return object
  }
}
export const assign: Assign = /* @__PURE__ */ assigner((object, source) => copyInto(source, keys(source), object))
export const assignIn: Assign = /* @__PURE__ */ assigner((object, source) => copyInto(source, keysIn(source), object))
export const assignWith: AssignWith = /* @__PURE__ */ assigner((object, source, customizer) => copyInto(source, keys(source), object, customizer), true)
export const assignInWith: AssignWith = /* @__PURE__ */ assigner((object, source, customizer) => copyInto(source, keysIn(source), object, customizer), true)
export const extend: Assign = assignIn
export const extendWith: AssignWith = assignInWith

type WithDefaults<T, S extends unknown[]> = S extends [infer A, ...infer R] ? WithDefaults<NonNullable<A & T>, R> : NonNullable<T>
export function defaults<T, S extends unknown[]>(object: T, ...sources: S): WithDefaults<T, S>
export function defaults(object: Any, ...sources: Any[]): Any {
  object = Object(object)
  const length = sources[2] && isInLoop(sources[0], sources[1], sources[2]) ? 1 : sources.length
  for (const source of sources.slice(0, length))
    for (const key of keysIn(source)) {
      const value = object[key]
      if (value === undefined || (eq(value, (Object.prototype as Any)[key]) && !ownsKey(object, key))) object[key] = source[key]
    }
  return object
}
const read = (object: Any, key: Any): Any => ((key === 'constructor' && typeof object[key] === 'function') || key === '__proto__' ? undefined : object[key])
const join = (object: Any, key: Any, value: Any): void => {
  if (value !== undefined ? !eq(object[key], value) : !(key in object)) put(object, key, value)
}
export function mergeInto(object: Any, source: Any, customizer?: Call, stack: Map<Any, Any> = new Map()): void {
  if (object === source) return
  for (const key of keysIn(source)) {
    const old = read(object, key)
    let next = source[key]
    if (!isObject(next)) {
      const chosen = customizer?.(old, next, key, object, source, stack)
      join(object, key, chosen === undefined ? next : chosen)
      continue
    }
    next = read(source, key)
    if (stack.get(next)) {
      join(object, key, stack.get(next))
      continue
    }
    let value = customizer?.(old, next, key, object, source, stack)
    if (value === undefined) {
      let goes = true
      value = next
      const [buffer, typed] = [isBuffer(next), isTypedArray(next)]
      if (isArray(next) || buffer || typed) {
        if (isArray(old)) value = old
        else if (isArrayLikeObject(old)) value = Array.from({ length: old.length }, (_, at) => (old as Any)[at])
        else if (buffer || typed) {
          goes = false
          value = buffer ? copyBuffer(next, true) : copyTyped(next, true)
        } else value = []
      } else if (isPlainObject(next) || isArguments(next)) {
        value = old
        if (isArguments(old)) value = toPlainObject(old)
        else if (!isObject(old) || isFunction(old)) value = emptyLike(next)
      } else goes = false
      if (goes) {
        stack.set(next, value)
        mergeInto(value, next, customizer, stack)
        stack.delete(next)
      }
    }
    join(object, key, value)
  }
}
export const merge: Assign = /* @__PURE__ */ assigner((object, source) => mergeInto(object, source))
type MergeCustomizer = (value: Any, source: Any, key: string, object: Any, sources: Any, stack: Any) => Any
interface MergeWith {
  <T, A>(object: T, source: A, customizer: MergeCustomizer): T & A
  <T, A, B>(object: T, first: A, second: B, customizer: MergeCustomizer): T & A & B
  (object: Any, ...others: Any[]): Any
}
export const mergeWith: MergeWith = /* @__PURE__ */ assigner((object, source, customizer) => mergeInto(object, source, customizer), true)
const fillIn: Call = (old, next, _key, _object, _source, stack) => {
  if (isObject(old) && isObject(next)) {
    stack.set(next, old)
    mergeInto(old, next, fillIn, stack)
    stack.delete(next)
  }
  return old
}
export function defaultsDeep(object: Any, ...sources: Any[]): Any {
  return mergeWith(object, ...sources, undefined, fillIn)
}
export function toPlainObject(value?: Any): Any {
  return copyInto(value, keysIn(value))
}
export function create<T extends object, U extends object>(prototype: T, properties?: U): T & U {
  const result = isObject(prototype) ? Object.create(prototype) : {}
  return properties == null ? result : copyInto(properties, keys(properties), result)
}

// Going through

export function forIn<T>(object: T, iteratee?: ObjectIteratee<NonNullable<T>, Any>): T {
  const call = typeof iteratee === 'function' ? (iteratee as Call) : identity
  if (object != null) for (const key of keysIn(object)) if (call((object as Any)[key], key, object) === false) break
  return object
}
export function forInRight<T>(object: T, iteratee?: ObjectIteratee<NonNullable<T>, Any>): T {
  const call = typeof iteratee === 'function' ? (iteratee as Call) : identity
  if (object != null) for (const key of keysIn(object).reverse()) if (call((object as Any)[key], key, object) === false) break
  return object
}
export function forOwn<T>(object: T, iteratee?: ObjectIteratee<NonNullable<T>, Any>): T {
  const call = typeof iteratee === 'function' ? (iteratee as Call) : identity
  if (object != null) for (const key of keys(object)) if (call((object as Any)[key], key, object) === false) break
  return object
}
export function forOwnRight<T>(object: T, iteratee?: ObjectIteratee<NonNullable<T>, Any>): T {
  const call = typeof iteratee === 'function' ? (iteratee as Call) : identity
  if (object != null) for (const key of keys(object).reverse()) if (call((object as Any)[key], key, object) === false) break
  return object
}
type Predicate<T> = ObjectIteratee<T> | Shorthand<T[keyof T]>
export function findKey<T>(object: T | None, predicate?: Predicate<T>): string | undefined {
  const test = iterateeOf(predicate)
  return object == null ? undefined : keys(object).find((key) => test((object as Any)[key], key, object))
}
export function findLastKey<T>(object: T | None, predicate?: Predicate<T>): string | undefined {
  const test = iterateeOf(predicate)
  return object == null
    ? undefined
    : keys(object)
        .reverse()
        .find((key) => test((object as Any)[key], key, object))
}
export function mapKeys<T>(object: List<T> | None, iteratee?: ((value: T, key: number, collection: List<T>) => unknown) | Shorthand<T>): Dictionary<T>
export function mapKeys<T extends object>(object: T | None, iteratee?: Predicate<T>): Dictionary<T[keyof T]>
export function mapKeys(object: Any, iteratee?: Any): Any {
  const call = iterateeOf(iteratee)
  const result = {}
  forOwn(object, (value: Any, key) => put(result, call(value, key, object), value))
  return result
}
export function mapValues<T extends object, R>(object: T, iteratee: ObjectIteratee<T, R>): { [K in keyof T]: R }
export function mapValues<T extends object, R>(object: T | None, iteratee: ObjectIteratee<T, R>): { [K in keyof T]: R }
export function mapValues<T, K extends keyof T>(object: Dictionary<T> | NumericDictionary<T> | None, iteratee: K): Dictionary<T[K]>
export function mapValues<T, K extends keyof T[keyof T]>(object: T, iteratee: K): { [P in keyof T]: T[P][K & keyof T[P]] }
export function mapValues<T>(object: Dictionary<T> | None, iteratee: object): Dictionary<boolean>
export function mapValues<T>(object: Dictionary<T> | None, iteratee: string): Dictionary<Any>
export function mapValues<T extends object>(object: T): T
export function mapValues(object: Any, iteratee?: Any): Any {
  const call = iterateeOf(iteratee)
  const result = {}
  forOwn(object, (value: Any, key) => put(result, key, call(value, key, object)))
  return result
}
export function transform<T, R>(object: readonly T[], iteratee: (result: R[], value: T, index: number, object: T[]) => void, accumulator?: R[]): R[]
export function transform<T, R>(object: readonly T[], iteratee: (result: Dictionary<R>, value: T, index: number, object: T[]) => void, accumulator: Dictionary<R>): Dictionary<R>
export function transform<T, R>(object: Dictionary<T>, iteratee: (result: Dictionary<R>, value: T, key: string, object: Dictionary<T>) => void, accumulator?: Dictionary<R>): Dictionary<R>
export function transform<T, R>(object: Dictionary<T>, iteratee: (result: R[], value: T, key: string, object: Dictionary<T>) => void, accumulator: R[]): R[]
export function transform(object: Any, iteratee?: Call, accumulator?: Any): Any
export function transform(object: Any, iteratee?: Any, accumulator?: Any): Any {
  const call = iterateeOf(iteratee)
  const list = isArray(object) || isBuffer(object) || isTypedArray(object)
  if (accumulator == null) accumulator = list ? (isArray(object) ? new (object as Any).constructor() : []) : isObject(object) && isFunction(object.constructor) ? Object.create(Object.getPrototypeOf(object)) : {}
  const step: Call = (value, key) => call(accumulator, value, key, object)
  if (list) eachOf(object, step)
  else forOwn(object, step)
  return accumulator
}
export function invert(object: object): Dictionary<string> {
  return Object.fromEntries(turned(object).map(([key, value]) => [value, key]))
}
function turned(object: Any): [string, Any][] {
  return keys(object).map((key) => {
    const value = object[key]
    return [key, value != null && typeof value.toString !== 'function' ? Object.prototype.toString.call(value) : value]
  })
}
export function invertBy<T>(object: List<T> | Dictionary<T> | NumericDictionary<T> | None, iteratee?: ValueIteratee<T>): Dictionary<string[]>
export function invertBy<T extends object>(object: T | None, iteratee?: ValueIteratee<T[keyof T]>): Dictionary<string[]>
export function invertBy(object: Any, iteratee?: Any): Any {
  const call = iterateeOf(iteratee)
  const result: Any = {}
  for (const key of keys(object)) {
    let value = call(object[key])
    if (value != null && typeof value.toString !== 'function') value = Object.prototype.toString.call(value)
    if (ownsKey(result, value)) result[value].push(key)
    else put(result, value, [key])
  }
  return result
}

// Reading

export function values<T>(object: Dictionary<T> | NumericDictionary<T> | List<T> | None): T[]
export function values<T extends object>(object: T | None): T[keyof T][]
export function values(object: Any): Any[]
export function values(object?: Any): Any[] {
  return keys(object).map((key) => object[key])
}
export function valuesIn<T>(object: Dictionary<T> | NumericDictionary<T> | List<T> | None): T[]
export function valuesIn<T extends object>(object: T | None): T[keyof T][]
export function valuesIn(object?: Any): Any[] {
  return keysIn(object).map((key) => object[key])
}
function pairs(object: Any, list: string[]): Any[] {
  if (isMap(object)) return [...object]
  return isSet(object) ? [...object].map((value) => [value, value]) : list.map((key) => [key, object[key]])
}
export function toPairs<T>(object?: Dictionary<T> | NumericDictionary<T>): [string, T][]
export function toPairs(object?: object | None): [string, Any][]
export function toPairs(object?: Any): Any[] {
  return pairs(object, keys(object))
}
export function toPairsIn<T>(object?: Dictionary<T> | NumericDictionary<T>): [string, T][]
export function toPairsIn(object?: object | None): [string, Any][]
export function toPairsIn(object?: Any): Any[] {
  return pairs(object, keysIn(object))
}
export { toPairs as entries, toPairsIn as entriesIn }
export function functions(object: Any): string[] {
  return keys(object).filter((key) => isFunction(object[key]))
}
export function functionsIn(object: Any): string[] {
  return keysIn(object).filter((key) => isFunction(object[key]))
}
export function at<T>(object: Dictionary<T> | NumericDictionary<T> | List<T> | None, ...paths: PropertyPath[]): T[]
export function at<T extends object>(object: T | None, ...paths: Many<keyof T>[]): T[keyof T][]
export function at(object: Any, ...paths: Any[]): Any[] {
  return listOf(paths).map((path) => get(object, path))
}
export function result<R>(object: Any, path: PropertyPath, fallback?: R | ((...values: Any[]) => R)): R {
  const steps = pathOf(path, object)
  if (!steps.length) return isFunction(fallback) ? fallback.call(undefined) : (fallback as R)
  for (let at = 0; at < steps.length; at++) {
    let value = object == null ? undefined : object[toKey(steps[at])]
    if (value === undefined) {
      at = steps.length
      value = fallback
    }
    object = isFunction(value) ? value.call(object) : value
  }
  return object
}
export function call(object: Any, path: Any, values: Any[]): Any {
  const steps = pathOf(path, object)
  const parent = steps.length < 2 ? object : valueAt(object, steps.slice(0, -1))
  const found = parent?.[toKey(steps.at(-1))]
  return found == null ? undefined : Reflect.apply(found, parent, values)
}
export function invoke(object: Any, path: PropertyPath, ...values: Any[]): Any {
  return call(object, path, values)
}
export function conformsTo<T>(object: T, source: { [K in keyof T]?: (value: T[K]) => unknown }): boolean {
  const names = keys(source)
  if (object == null) return !names.length
  const from = Object(object)
  return names.every((key) => !(from[key] === undefined && !(key in from)) && (source as Any)[key](from[key]))
}
export function conforms<T>(source: { [K in keyof T]?: (value: T[K]) => unknown }): (value: T) => boolean {
  const copy = copyOf(source, { deep: true })
  return (value) => conformsTo(value, copy)
}
export function matches<T>(source: T): (value: Any) => boolean
export function matches<T, V>(source: T): (value: V) => boolean
export function matches(source: Any): Call {
  return matchesOf(copyOf(source, { deep: true }))
}
export function matchesProperty<T>(path: PropertyPath, value: T): (value: Any) => boolean
export function matchesProperty<T, V>(path: PropertyPath, value: T): (value: V) => boolean
export function matchesProperty(path: Any, value: Any): Call {
  return matchesPropertyOf(path, copyOf(value, { deep: true }))
}
export function propertyOf<T extends object>(object: T): (path: PropertyPath) => Any {
  return (path) => (object == null ? undefined : valueAt(object, path))
}
export function method(path: PropertyPath, ...values: Any[]): (object: Any) => Any {
  return (object) => call(object, path, values)
}
export function methodOf(object: object, ...values: Any[]): (path: PropertyPath) => Any {
  return (path) => call(object, path, values)
}

