// The lists and the collections of lodash. A collection is a list, or an object with its values.
import { type Any, between, type Call, type Dictionary, eachOf, eq, type Falsy, flat, get, identity, isArray, isArrayLike, isArrayLikeObject, isIndex, isInLoop, isMap, isSet, isString, isSymbol, iterateeOf, keys, type List, type Many, type None, type NumericDictionary, oneByOne, type PropertyPath, put, type Shorthand, sizeOf, textOf, toFinite, toInteger, toLength, toNumber, type ValueIteratee, valueAt } from './lodash-lang.js'
import { call, unset, values, writeAt } from './lodash-object.js'

type ListIteratee<T, R = unknown> = (value: T, index: number, collection: List<T>) => R
type ListPredicate<T> = ListIteratee<T> | Shorthand<T>
type ObjectCallback<T, R = unknown> = (value: T[keyof T], key: string, collection: T) => R
type ObjectPredicate<T> = ObjectCallback<T> | Shorthand<T[keyof T]>
type StringCallback<R = unknown> = (letter: string, index: number, text: string) => R
type Comparator<T, U = T> = (a: T, b: U) => boolean
type Order = boolean | 'asc' | 'desc'

/** Every place of the list has a value, also the empty ones. */
const dense = (list: Any): Any[] => (list == null ? [] : Array.isArray(list) ? [...list] : Array.from({ length: toLength(list.length) }, (_, at) => list[at]))
const cut = (list: Any, start: number, end: number): Any[] => dense(list).slice(start, end)
const placeOf = (list: Any, value: unknown, from = 0): number => {
  for (let at = from; at < list.length; at++) if (value === list[at] || (Number.isNaN(value) && Number.isNaN(list[at]))) return at
  return -1
}

// Parts of a list

export function chunk<T>(array: List<T> | None, size?: number, guard?: unknown): T[][] {
  const each = (guard ? isInLoop(array, size, guard) : size === undefined) ? 1 : Math.max(toInteger(size), 0)
  const list = each < 1 ? [] : dense(array)
  const result: T[][] = []
  for (let at = 0; at < list.length; at += each) result.push(list.slice(at, at + each))
  return result
}
export function compact<T>(array: List<T | Falsy> | None): T[] {
  return dense(array).filter(Boolean)
}
export function concat<T>(...values: Many<T>[]): T[]
export function concat(...values: Any[]): Any[] {
  if (!values.length) return []
  const [first, ...others] = values
  return [...(isArray(first) ? dense(first) : [first]), ...flat(others, 1)]
}
export function drop<T>(array: List<T> | None, n?: number, guard?: unknown): T[] {
  return cut(array, Math.max(guard || n === undefined ? 1 : toInteger(n), 0), array?.length ?? 0)
}
export function dropRight<T>(array: List<T> | None, n?: number, guard?: unknown): T[] {
  return cut(array, 0, Math.max((array?.length ?? 0) - (guard || n === undefined ? 1 : toInteger(n)), 0))
}
export function take<T>(array: List<T> | None, n?: number, guard?: unknown): T[] {
  return cut(array, 0, Math.max(guard || n === undefined ? 1 : toInteger(n), 0))
}
export function takeRight<T>(array: List<T> | None, n?: number, guard?: unknown): T[] {
  const length = array?.length ?? 0
  return cut(array, Math.max(length - (guard || n === undefined ? 1 : toInteger(n)), 0), length)
}
/** The first place, from one side, where the question has the answer no. */
function endOf(array: Any, predicate: Any, right?: boolean): number {
  const test = iterateeOf(predicate)
  const length = array?.length ?? 0
  let at = right ? length - 1 : 0
  while ((right ? at >= 0 : at < length) && test(array[at], at, array)) at += right ? -1 : 1
  return at
}
export function dropWhile<T>(array: List<T> | None, predicate?: ListPredicate<T>): T[] {
  return cut(array, endOf(array, predicate), array?.length ?? 0)
}
export function dropRightWhile<T>(array: List<T> | None, predicate?: ListPredicate<T>): T[] {
  return cut(array, 0, endOf(array, predicate, true) + 1)
}
export function takeWhile<T>(array: List<T> | None, predicate?: ListPredicate<T>): T[] {
  return cut(array, 0, endOf(array, predicate))
}
export function takeRightWhile<T>(array: List<T> | None, predicate?: ListPredicate<T>): T[] {
  return cut(array, endOf(array, predicate, true) + 1, array?.length ?? 0)
}
export function head<T>(array: readonly [T, ...unknown[]]): T
export function head<T>(array: List<T> | None): T | undefined
export function head(array: Any): Any {
  return array?.length ? array[0] : undefined
}
export { head as first }
export function last<T>(array: List<T> | None): T | undefined {
  const length = array == null ? 0 : array.length
  return length ? (array as List<T>)[length - 1] : undefined
}
export function nth<T>(array: List<T> | None, n?: number): T | undefined {
  if (!array?.length) return undefined
  const at = toInteger(n)
  const place = at < 0 ? at + array.length : at
  return isIndex(place, array.length) ? array[place] : undefined
}
export function initial<T>(array: List<T> | None): T[] {
  return array?.length ? cut(array, 0, -1) : []
}
export function tail<T>(array: List<T> | None): T[] {
  return array?.length ? cut(array, 1, array.length) : []
}
export function slice<T>(array: List<T> | None, start?: number, end?: number): T[] {
  const length = array?.length ?? 0
  if (!length) return []
  if (end && typeof end !== 'number' && isInLoop(array, start, end)) return cut(array, 0, length)
  return cut(array, start == null ? 0 : toInteger(start), end === undefined ? length : toInteger(end))
}
export function fill<T>(array: Any[] | None, value: T): T[]
export function fill<T, U>(array: List<U> | None, value: T, start?: number, end?: number): (T | U)[]
export function fill(array: Any, value: Any, start?: Any, end?: Any): Any {
  const length = array?.length ?? 0
  if (!length) return []
  if (start && typeof start !== 'number' && isInLoop(array, value, start)) {
    start = 0
    end = length
  }
  start = toInteger(start)
  if (start < 0) start = -start > length ? 0 : length + start
  end = end === undefined || end > length ? length : toInteger(end)
  if (end < 0) end += length
  for (end = start > end ? 0 : toLength(end); start < end; start++) array[start] = value
  return array
}
export function flatten<T>(array: List<Many<T>> | None): T[] {
  return array?.length ? flat(array, 1) : []
}
export function flattenDeep<T>(array: List<unknown> | None): T extends unknown ? Any[] : never {
  return (array?.length ? flat(array, Number.POSITIVE_INFINITY) : []) as Any
}
export function flattenDepth<T>(array: List<unknown> | None, depth?: number): T[] {
  return array?.length ? flat(array, depth === undefined ? 1 : toInteger(depth)) : []
}
export function fromPairs<T>(pairs: List<readonly [PropertyKey, T]> | None): Dictionary<T>
export function fromPairs(pairs: List<Any[]> | None): Dictionary<Any>
export function fromPairs(pairs: Any): Any {
  const result: Any = {}
  for (const pair of dense(pairs)) put(result, pair[0], pair[1])
  return result
}
export function join(array: List<Any> | None, separator?: string): string {
  return array == null ? '' : Array.prototype.join.call(array, separator)
}
export function reverse<L extends List<Any>>(array: L): L
export function reverse(array: Any): Any {
  return array == null ? array : Array.prototype.reverse.call(array)
}

// Places

export function indexOf<T>(array: List<T> | None, value: T, from?: number): number {
  if (!array?.length) return -1
  const start = from == null ? 0 : toInteger(from)
  return placeOf(array, value, start < 0 ? Math.max(array.length + start, 0) : start)
}
export function lastIndexOf<T>(array: List<T> | None, value: T, from?: true | number): number {
  if (!array?.length) return -1
  let at = array.length - 1
  if (from !== undefined) at = toInteger(from) < 0 ? Math.max(array.length + toInteger(from), 0) : Math.min(toInteger(from), at)
  while (at >= 0 && !(array[at] === value || (Number.isNaN(value) && Number.isNaN(array[at])))) at--
  return at
}
export function findIndex<T>(array: List<T> | None, predicate?: ListPredicate<T>, from?: number): number {
  if (!array?.length) return -1
  const test = iterateeOf(predicate)
  const start = from == null ? 0 : toInteger(from)
  for (let at = start < 0 ? Math.max(array.length + start, 0) : start; at < array.length; at++) if (test(array[at], at, array)) return at
  return -1
}
export function findLastIndex<T>(array: List<T> | None, predicate?: ListPredicate<T>, from?: number): number {
  if (!array?.length) return -1
  const test = iterateeOf(predicate)
  let at = array.length - 1
  if (from !== undefined) at = toInteger(from) < 0 ? Math.max(array.length + toInteger(from), 0) : Math.min(toInteger(from), at)
  while (at >= 0 && !test(array[at], at, array)) at--
  return at
}
/** In order: the values, the symbols, null, undefined and NaN. */
const rank = (one: unknown): number => (typeof one === 'string' ? 0 : typeof one === 'number' ? (Number.isNaN(one) ? 4 : 0) : one === undefined ? 3 : one === null ? 2 : isSymbol(one) ? 1 : 0)
function sortedPlace(array: Any, value: Any, call: Call, high?: boolean): number {
  let end = array?.length ?? 0
  if (!end) return 0
  const wanted = call(value)
  const place = rank(wanted)
  let start = 0
  while (start < end) {
    const middle = Math.floor((start + end) / 2)
    const found = call(array[middle])
    const other = rank(found)
    if (other < place || (other === place && (place ? high : high ? found <= wanted : found < wanted))) start = middle + 1
    else end = middle
  }
  return end
}
export function sortedIndex<T>(array: List<T> | None, value: T): number {
  return sortedPlace(array, value, identity)
}
export function sortedIndexBy<T>(array: List<T> | None, value: T, iteratee?: ValueIteratee<T>): number {
  return sortedPlace(array, value, oneByOne(iterateeOf(iteratee)))
}
export function sortedIndexOf<T>(array: List<T> | None, value: T): number {
  const at = sortedPlace(array, value, identity)
  return at < (array?.length ?? 0) && eq((array as List<T>)[at], value) ? at : -1
}
export function sortedLastIndex<T>(array: List<T> | None, value: T): number {
  return sortedPlace(array, value, identity, true)
}
export function sortedLastIndexBy<T>(array: List<T> | None, value: T, iteratee?: ValueIteratee<T>): number {
  return sortedPlace(array, value, oneByOne(iterateeOf(iteratee)), true)
}
export function sortedLastIndexOf<T>(array: List<T> | None, value: T): number {
  if (!array?.length) return -1
  const at = sortedPlace(array, value, identity, true) - 1
  return eq(array[at], value) ? at : -1
}

// Without the same value two times

/** Answers if a value was already there. */
function memory(list: Any[], comparator?: Call) {
  if (comparator) {
    const seen = [...list]
    return { has: (value: Any) => seen.some((one) => comparator(value, one)), add: (value: Any) => seen.push(value) }
  }
  return new Set(list)
}
const clean = (value: Any, comparator?: Call) => (value === 0 && !comparator ? 0 : value)
function unique(list: Any[], call: Call = identity, comparator?: Call): Any[] {
  const seen = memory([], comparator)
  const result: Any[] = []
  for (const value of list) {
    const key = call(value)
    if (seen.has(key)) continue
    seen.add(key)
    result.push(clean(value, comparator))
  }
  return result
}
function without_(list: Any[], others: Any[], call: Call = identity, comparator?: Call): Any[] {
  const seen = memory(others.map(oneByOne(call)), comparator)
  const result: Any[] = []
  for (const value of list) if (!seen.has(call(value))) result.push(clean(value, comparator))
  return result
}
function common(lists: Any[][], call: Call = identity, comparator?: Call): Any[] {
  const [first = [], ...others] = lists
  const seen = others.map((list) => memory(list.map(oneByOne(call)), comparator))
  return unique(first, call, comparator).filter((value) => {
    const key = call(value)
    return seen.every((one) => one.has(key))
  })
}
/** The last value, when it is the function and not one more list. */
const lastCall = (values: Any[], comparator?: boolean): Any => {
  const value = values.at(-1)
  return comparator ? (typeof value === 'function' ? value : undefined) : isArrayLikeObject(value) ? undefined : value
}
const lists = (values: Any[]): Any[][] => values.filter(isArrayLikeObject).map(dense)
const together = (values: Any[]): Any[] => lists(values).flat()
const byKey = (iteratee: Any): Call => oneByOne(iterateeOf(iteratee))

export function uniq<T>(array: List<T> | None): T[] {
  return unique(dense(array))
}
export function uniqBy<T>(array: List<T> | None, iteratee: ValueIteratee<T>): T[] {
  return unique(dense(array), byKey(iteratee))
}
export function uniqWith<T>(array: List<T> | None, comparator?: Comparator<T>): T[] {
  return unique(dense(array), identity, typeof comparator === 'function' ? comparator : undefined)
}
function sorted(array: Any, call: Call): Any[] {
  let before: Any
  return dense(array)
    .filter((value, at) => {
      const key = call(value)
      const other = !at || !eq(key, before)
      if (other) before = key
      return other
    })
    .map((value) => clean(value))
}
export function sortedUniq<T>(array: List<T> | None): T[] {
  return sorted(array, identity)
}
export function sortedUniqBy<T>(array: List<T> | None, iteratee: ValueIteratee<T>): T[] {
  return sorted(array, byKey(iteratee))
}
export function union<T>(...arrays: (List<T> | None)[]): T[] {
  return unique(together(arrays))
}
export function unionBy<T>(...values: (List<T> | None | ValueIteratee<T>)[]): T[]
export function unionBy(...values: Any[]): Any[] {
  return unique(together(values), byKey(lastCall(values)))
}
export function unionWith<T>(...values: (List<T> | None | Comparator<T>)[]): T[]
export function unionWith(...values: Any[]): Any[] {
  return unique(together(values), identity, lastCall(values, true))
}
export function intersection<T>(...arrays: (List<T> | None)[]): T[] {
  return isArrayLikeObject(arrays[0]) ? common(arrays.map((list) => (isArrayLikeObject(list) ? dense(list) : []))) : []
}
export function intersectionBy<T, U = T>(...values: (List<T> | List<U> | None | ValueIteratee<T | U>)[]): T[]
export function intersectionBy(...values: Any[]): Any[] {
  return joined(values, byKey(lastCall(values)))
}
export function intersectionWith<T, U = T>(...values: (List<T> | List<U> | None | Comparator<T, U>)[]): T[]
export function intersectionWith(...values: Any[]): Any[] {
  return joined(values, identity, lastCall(values, true))
}
function joined(values: Any[], call: Call, comparator?: Call): Any[] {
  const rest = values.length > 1 && (call === identity ? comparator : !isArrayLikeObject(values.at(-1))) ? values.slice(0, -1) : values
  return isArrayLikeObject(rest[0]) ? common(rest.map((list) => (isArrayLikeObject(list) ? dense(list) : [])), call, comparator) : []
}
export function difference<T>(array: List<T> | None, ...others: List<T>[]): T[] {
  return isArrayLikeObject(array) ? without_(dense(array), together(others)) : []
}
export function differenceBy<T, U = T>(array: List<T> | None, ...values: (List<U> | ValueIteratee<T | U>)[]): T[]
export function differenceBy(array: Any, ...values: Any[]): Any[] {
  return isArrayLikeObject(array) ? without_(dense(array), together(values), byKey(lastCall(values))) : []
}
export function differenceWith<T, U = T>(array: List<T> | None, ...values: (List<U> | Comparator<T, U>)[]): T[]
export function differenceWith(array: Any, ...values: Any[]): Any[] {
  return isArrayLikeObject(array) ? without_(dense(array), together(values), identity, lastCall(values, true)) : []
}
export function without<T>(array: List<T> | None, ...values: T[]): T[] {
  return isArrayLikeObject(array) ? without_(dense(array), values) : []
}
function only(all: Any[][], call?: Call, comparator?: Call): Any[] {
  if (all.length < 2) return unique(all[0] ?? [])
  return unique(
    all.flatMap((list, at) => all.reduce((left, other, place) => (place === at ? left : without_(left, other, call, comparator)), list)),
    call,
    comparator,
  )
}
export function xor<T>(...arrays: (List<T> | None)[]): T[] {
  return only(lists(arrays))
}
export function xorBy<T>(...values: (List<T> | None | ValueIteratee<T>)[]): T[]
export function xorBy(...values: Any[]): Any[] {
  return only(lists(values), byKey(lastCall(values)))
}
export function xorWith<T>(...values: (List<T> | None | Comparator<T>)[]): T[]
export function xorWith(...values: Any[]): Any[] {
  return only(lists(values), undefined, lastCall(values, true))
}

// Taking out of the list itself

function takeOut(array: Any, others: Any, call: Call | undefined, comparator?: Call): Any {
  if (!array?.length || !others?.length) return array
  const seen: Any[] = call ? dense(array).map(oneByOne(call)) : array
  for (const value of dense(others)) {
    const key = call ? call(value) : value
    for (let at = 0; ; ) {
      at = comparator ? dense(seen).findIndex((one, place) => place >= at && comparator(key, one)) : placeOf(seen, key, at)
      if (at < 0) break
      if (seen !== array) seen.splice(at, 1)
      Array.prototype.splice.call(array, at, 1)
    }
  }
  return array
}
export function pull<L extends List<Any>>(array: L, ...values: L[number][]): L {
  return takeOut(array, values, undefined)
}
export function pullAll<L extends List<Any>>(array: L, values?: List<L[number]>): L {
  return takeOut(array, values, undefined)
}
export function pullAllBy<L extends List<Any>>(array: L, values?: List<Any>, iteratee?: ValueIteratee<L[number]>): L {
  return takeOut(array, values, iterateeOf(iteratee))
}
export function pullAllWith<L extends List<Any>>(array: L, values?: List<Any>, comparator?: Comparator<L[number], Any>): L {
  return takeOut(array, values, undefined, comparator)
}
function removeAt(array: Any, indexes: Any[]): void {
  let before: Any
  for (const [at, index] of [...indexes].reverse().entries()) {
    if (at && index === before) continue
    before = index
    if (isIndex(index)) Array.prototype.splice.call(array, index, 1)
    else unset(array, index)
  }
}
export function pullAt<T>(array: List<T>, ...indexes: Many<number>[]): T[]
export function pullAt(array: Any, ...indexes: Any[]): Any[] {
  const places = flat(indexes, 1)
  const result = places.map((path) => get(array, path))
  const length = array?.length ?? 0
  if (array) {
    const order = places.map((index) => (isIndex(index, length) ? +index : index))
    // Numbers first and in order, as in a sort of the original.
    removeAt(array, order.sort((a, b) => compare(a, b)))
  }
  return result
}
export function remove<T>(array: List<T> | None, predicate?: ListPredicate<T>): T[] {
  const result: T[] = []
  if (!array?.length) return result
  const test = iterateeOf(predicate)
  const places: number[] = []
  for (let at = 0; at < array.length; at++)
    if (test(array[at], at, array)) {
      result.push(array[at] as T)
      places.push(at)
    }
  removeAt(array, places)
  return result
}

// Side by side

export function unzip<T>(array: List<List<T>> | None): T[][]
export function unzip(array: Any): Any[][] {
  const groups = lists(dense(array))
  return Array.from({ length: Math.max(0, ...groups.map((group) => group.length)) }, (_, at) => groups.map((group) => group[at]))
}
export function unzipWith<T, R>(array: List<List<T>> | None, iteratee: (...values: T[]) => R): R[]
export function unzipWith<T>(array: List<List<T>> | None): T[][]
export function unzipWith(array: Any, iteratee?: Call): Any[] {
  const result = unzip(array)
  return iteratee == null ? result : result.map((group) => iteratee(...group))
}
export function zip<A, B>(a: List<A>, b: List<B>): [A | undefined, B | undefined][]
export function zip<A, B, C>(a: List<A>, b: List<B>, c: List<C>): [A | undefined, B | undefined, C | undefined][]
export function zip<A, B, C, D>(a: List<A>, b: List<B>, c: List<C>, d: List<D>): [A | undefined, B | undefined, C | undefined, D | undefined][]
export function zip<T>(...arrays: (List<T> | None)[]): (T | undefined)[][]
export function zip(...arrays: Any[]): Any[] {
  return unzip(arrays)
}
export function zipWith<A, R>(a: List<A>, iteratee: (a: A) => R): R[]
export function zipWith<A, B, R>(a: List<A>, b: List<B>, iteratee: (a: A, b: B) => R): R[]
export function zipWith<A, B, C, R>(a: List<A>, b: List<B>, c: List<C>, iteratee: (a: A, b: B, c: C) => R): R[]
export function zipWith<T, R>(...values: (((...group: T[]) => R) | List<T> | None)[]): R[]
export function zipWith(...values: Any[]): Any[] {
  const iteratee = values.length > 1 && typeof values.at(-1) === 'function' ? values.pop() : undefined
  return unzipWith(values, iteratee)
}
export function zipObject<T>(names: List<PropertyKey>, values: List<T>): Dictionary<T>
export function zipObject(names?: List<PropertyKey>): Dictionary<undefined>
export function zipObject(names?: Any, list?: Any): Any {
  const result = {}
  for (const [at, name] of dense(names).entries()) put(result, name, list && at < list.length ? list[at] : undefined)
  return result
}
export function zipObjectDeep(paths?: List<PropertyPath>, values?: List<Any>): object {
  const result = {}
  for (const [at, path] of dense(paths).entries()) writeAt(result, path, () => (values && at < values.length ? values[at] : undefined))
  return result
}

// Collections

export function forEach<T>(collection: T[], iteratee?: (value: T, index: number, collection: T[]) => Any): T[]
export function forEach(collection: string, iteratee?: StringCallback<Any>): string
export function forEach<T, L extends List<T> | None>(collection: L & (List<T> | None), iteratee?: ListIteratee<T, Any>): L
export function forEach<T extends object, L extends T | None>(collection: L & (T | None), iteratee?: ObjectCallback<T, Any>): L
export function forEach(collection: Any, iteratee?: Any): Any {
  return eachOf(collection, typeof iteratee === 'function' ? iteratee : identity)
}
export function forEachRight<T>(collection: T[], iteratee?: (value: T, index: number, collection: T[]) => Any): T[]
export function forEachRight(collection: string, iteratee?: StringCallback<Any>): string
export function forEachRight<T, L extends List<T> | None>(collection: L & (List<T> | None), iteratee?: ListIteratee<T, Any>): L
export function forEachRight<T extends object, L extends T | None>(collection: L & (T | None), iteratee?: ObjectCallback<T, Any>): L
export function forEachRight(collection: Any, iteratee?: Any): Any {
  return eachOf(collection, typeof iteratee === 'function' ? iteratee : identity, true)
}
export { forEach as each, forEachRight as eachRight }
export function map<T, R>(collection: T[] | None, iteratee: (value: T, index: number, collection: T[]) => R): R[]
export function map<T, R>(collection: List<T> | None, iteratee: ListIteratee<T, R>): R[]
export function map<T extends object, R>(collection: T | None, iteratee: ObjectCallback<T, R>): R[]
export function map<T, K extends keyof T>(collection: List<T> | Dictionary<T> | NumericDictionary<T> | None, iteratee: K): T[K][]
export function map<T>(collection: List<T> | None): T[]
export function map<T extends object>(collection: T | None): T[keyof T][]
export function map(collection: Any, iteratee?: string): Any[]
export function map(collection: Any, iteratee?: object): boolean[]
export function map(collection: Any, iteratee?: Any): Any[] {
  const call = iterateeOf(iteratee)
  const result: Any[] = []
  eachOf(collection, (value, key, all) => {
    result.push(call(value, key, all))
  })
  return result
}
type Deep<T> = T extends List<infer U> ? U : T
export function flatMap<T, R>(collection: List<T> | None, iteratee: ListIteratee<T, Many<R>>): R[]
export function flatMap<T extends object, R>(collection: T | None, iteratee: ObjectCallback<T, Many<R>>): R[]
export function flatMap<T, K extends keyof T>(collection: List<T> | None, iteratee: K): Deep<T[K]>[]
export function flatMap<T>(collection: List<Many<T>> | Dictionary<Many<T>> | None): T[]
export function flatMap(collection: Any, iteratee: string | object): Any[]
export function flatMap(collection: Any, iteratee?: Any): Any[] {
  return flat(map(collection, iteratee), 1)
}
export function flatMapDeep<R = Any>(collection: Any, iteratee?: ((value: Any, key: Any, collection: Any) => unknown) | string | object): R[] {
  return flat(map(collection, iteratee as Any), Number.POSITIVE_INFINITY)
}
export function flatMapDepth<R = Any>(collection: Any, iteratee?: ((value: Any, key: Any, collection: Any) => unknown) | string | object, depth?: number): R[] {
  return flat(map(collection, iteratee as Any), depth === undefined ? 1 : toInteger(depth))
}
export function filter(collection: string | None, predicate?: StringCallback): string[]
export function filter<T, S extends T>(collection: List<T> | None, predicate: (value: T, index: number, collection: List<T>) => value is S): S[]
export function filter<T>(collection: List<T> | None, predicate?: ListPredicate<T>): T[]
export function filter<T extends object, S extends T[keyof T]>(collection: T | None, predicate: (value: T[keyof T], key: string, collection: T) => value is S): S[]
export function filter<T extends object>(collection: T | None, predicate?: ObjectPredicate<T>): T[keyof T][]
export function filter(collection: Any, predicate?: Any): Any[] {
  const test = iterateeOf(predicate)
  const result: Any[] = []
  eachOf(collection, (value, key, all) => {
    if (test(value, key, all)) result.push(value)
  })
  return result
}
export function reject(collection: string | None, predicate?: StringCallback): string[]
export function reject<T>(collection: List<T> | None, predicate?: ListPredicate<T>): T[]
export function reject<T extends object>(collection: T | None, predicate?: ObjectPredicate<T>): T[keyof T][]
export function reject(collection: Any, predicate?: Any): Any[] {
  const test = iterateeOf(predicate)
  return filter(collection, (value: Any, key: Any, all: Any) => !test(value, key, all))
}
export function find<T, S extends T>(collection: List<T> | None, predicate: (value: T, index: number, collection: List<T>) => value is S, from?: number): S | undefined
export function find<T>(collection: List<T> | None, predicate?: ListPredicate<T>, from?: number): T | undefined
export function find<T extends object>(collection: T | None, predicate?: ObjectPredicate<T>, from?: number): T[keyof T] | undefined
export function find(collection: Any, predicate?: Any, from?: number): Any {
  return found(collection, predicate, from, findIndex)
}
export function findLast<T, S extends T>(collection: List<T> | None, predicate: (value: T, index: number, collection: List<T>) => value is S, from?: number): S | undefined
export function findLast<T>(collection: List<T> | None, predicate?: ListPredicate<T>, from?: number): T | undefined
export function findLast<T extends object>(collection: T | None, predicate?: ObjectPredicate<T>, from?: number): T[keyof T] | undefined
export function findLast(collection: Any, predicate?: Any, from?: number): Any {
  return found(collection, predicate, from, findLastIndex)
}
function found(collection: Any, predicate: Any, from: Any, search: (list: Any, test: Any, from: Any) => number): Any {
  if (isArrayLike(collection) || collection == null) {
    const at = search(collection, predicate, from)
    return at > -1 ? collection[at] : undefined
  }
  const test = iterateeOf(predicate)
  const names = keys(collection)
  const at = search(names, (key: string) => test(collection[key], key, collection), from)
  return at > -1 ? collection[names[at] as string] : undefined
}
export function every<T>(collection: List<T> | None, predicate?: ListPredicate<T>, guard?: unknown): boolean
export function every<T extends object>(collection: T | None, predicate?: ObjectPredicate<T>, guard?: unknown): boolean
export function every(collection: Any, predicate?: Any, guard?: Any): boolean {
  const test = iterateeOf(guard && isInLoop(collection, predicate, guard) ? undefined : predicate)
  let result = true
  eachOf(collection, (value, key, all) => {
    result = !!test(value, key, all)
    return result
  })
  return result
}
export function some<T>(collection: List<T> | None, predicate?: ListPredicate<T>, guard?: unknown): boolean
export function some<T extends object>(collection: T | None, predicate?: ObjectPredicate<T>, guard?: unknown): boolean
export function some(collection: Any, predicate?: Any, guard?: Any): boolean {
  const test = iterateeOf(guard && isInLoop(collection, predicate, guard) ? undefined : predicate)
  let result = false
  eachOf(collection, (value, key, all) => {
    result = !!test(value, key, all)
    return !result
  })
  return result
}
export function includes<T>(collection: List<T> | Dictionary<T> | NumericDictionary<T> | None, value: T, from?: number, guard?: unknown): boolean
export function includes(collection: Any, value: Any, from?: Any, guard?: Any): boolean {
  const list = isArrayLike(collection) ? (collection as Any) : values(collection)
  const start = from && !guard ? toInteger(from) : 0
  const at = start < 0 ? Math.max(list.length + start, 0) : start
  return isString(list) ? at <= list.length && list.indexOf(value, at) > -1 : placeOf(list, value, at) > -1
}
export function invokeMap(collection: object | None, method: string, ...values: Any[]): Any[]
export function invokeMap<R>(collection: object | None, method: (...values: Any[]) => R, ...values: Any[]): R[]
export function invokeMap(collection: Any, method: Any, ...values: Any[]): Any[] {
  return map(collection, (value: Any) => (typeof method === 'function' ? Reflect.apply(method, value, values) : call(value, method, values)))
}
function gather(collection: Any, iteratee: Any, add: (value: Any, key: Any) => void): void {
  const call = iterateeOf(iteratee)
  eachOf(collection, (value) => {
    add(value, call(value))
  })
}
export function groupBy<T>(collection: List<T> | None, iteratee?: ValueIteratee<T>): Dictionary<T[]>
export function groupBy<T extends object>(collection: T | None, iteratee?: ValueIteratee<T[keyof T]>): Dictionary<T[keyof T][]>
export function groupBy(collection: Any, iteratee?: Any): Any {
  const result: Any = {}
  gather(collection, iteratee, (value, key) => {
    if (Object.hasOwn(result, key)) result[key].push(value)
    else put(result, key, [value])
  })
  return result
}
export function countBy<T>(collection: List<T> | None, iteratee?: ValueIteratee<T>): Dictionary<number>
export function countBy<T extends object>(collection: T | None, iteratee?: ValueIteratee<T[keyof T]>): Dictionary<number>
export function countBy(collection: Any, iteratee?: Any): Any {
  const result: Any = {}
  gather(collection, iteratee, (_, key) => {
    if (Object.hasOwn(result, key)) result[key]++
    else put(result, key, 1)
  })
  return result
}
export function keyBy<T>(collection: List<T> | None, iteratee?: ValueIteratee<T>): Dictionary<T>
export function keyBy<T extends object>(collection: T | None, iteratee?: ValueIteratee<T[keyof T]>): Dictionary<T[keyof T]>
export function keyBy(collection: Any, iteratee?: Any): Any {
  const result = {}
  gather(collection, iteratee, (value, key) => put(result, key, value))
  return result
}
export function partition<T, S extends T>(collection: List<T> | None, predicate: (value: T) => value is S): [S[], Exclude<T, S>[]]
export function partition<T>(collection: List<T> | None, predicate?: ValueIteratee<T>): [T[], T[]]
export function partition<T extends object>(collection: T | None, predicate?: ValueIteratee<T[keyof T]>): [T[keyof T][], T[keyof T][]]
export function partition(collection: Any, predicate?: Any): Any {
  const result: [Any[], Any[]] = [[], []]
  gather(collection, predicate, (value, yes) => result[yes ? 0 : 1].push(value))
  return result
}
function fold(collection: Any, iteratee: Any, values: Any[], right?: boolean): Any {
  const call = iterateeOf(iteratee)
  let [result] = values
  let first = !values.length
  eachOf(
    collection,
    (value, key, all) => {
      result = first ? value : call(result, value, key, all)
      first = false
    },
    right,
  )
  return result
}
export function reduce<T, R>(collection: T[] | None, iteratee: (result: R, value: T, index: number, collection: T[]) => R, start: R): R
export function reduce<T, R>(collection: List<T> | None, iteratee: (result: R, value: T, index: number, collection: List<T>) => R, start: R): R
export function reduce<T extends object, R>(collection: T | None, iteratee: (result: R, value: T[keyof T], key: string, collection: T) => R, start: R): R
export function reduce<T>(collection: T[] | None, iteratee: (result: T, value: T, index: number, collection: T[]) => T): T | undefined
export function reduce<T extends object>(collection: T | None, iteratee: (result: T[keyof T], value: T[keyof T], key: string, collection: T) => T[keyof T]): T[keyof T] | undefined
export function reduce(collection: Any, iteratee: Any, ...start: Any[]): Any {
  return fold(collection, iteratee, start)
}
export function reduceRight<T, R>(collection: T[] | None, iteratee: (result: R, value: T, index: number, collection: T[]) => R, start: R): R
export function reduceRight<T, R>(collection: List<T> | None, iteratee: (result: R, value: T, index: number, collection: List<T>) => R, start: R): R
export function reduceRight<T extends object, R>(collection: T | None, iteratee: (result: R, value: T[keyof T], key: string, collection: T) => R, start: R): R
export function reduceRight<T>(collection: T[] | None, iteratee: (result: T, value: T, index: number, collection: T[]) => T): T | undefined
export function reduceRight(collection: Any, iteratee: Any, ...start: Any[]): Any {
  return fold(collection, iteratee, start, true)
}
export function size(collection: object | string | None): number
export function size(collection: Any): number {
  if (collection == null) return 0
  if (isArrayLike(collection)) return isString(collection) ? sizeOf(`${collection}`) : (collection as Any).length
  return isMap(collection) || isSet(collection) ? collection.size : keys(collection).length
}

// Order

function compare(a: Any, b: Any): number {
  if (a === b) return 0
  if (typeof a === 'string' && typeof b === 'string') return a > b ? 1 : -1
  const one = rank(a)
  const other = rank(b)
  if (one || other) return one === 4 ? 1 : Math.sign(one - other)
  return a > b ? 1 : a < b ? -1 : 0
}
export function orderBy<T>(collection: List<T> | None, iteratees?: Many<ListIteratee<T> | ((value: T) => unknown) | PropertyPath | { [K in keyof T]?: unknown }>, orders?: Many<Order>): T[]
export function orderBy<T extends object>(collection: T | None, iteratees?: Many<((value: T[keyof T]) => unknown) | PropertyPath | object>, orders?: Many<Order>): T[keyof T][]
export function orderBy(collection: Any, iteratees?: Any, orders?: Any, guard?: Any): Any[] {
  if (collection == null) return []
  const list = isArray(iteratees) ? iteratees : iteratees == null ? [] : [iteratees]
  const ways = guard || orders == null ? [] : isArray(orders) ? orders : [orders]
  return ordered(collection, list, ways)
}
function ordered(collection: Any, iteratees: Any[], ways: Any[]): Any[] {
  const calls = (iteratees.length ? iteratees : [identity]).map((one) => (isArray(one) ? (value: Any) => (value == null ? undefined : valueAt(value, one.length === 1 ? one[0] : one)) : oneByOne(iterateeOf(one))))
  const rows = map(collection, (value: Any) => ({ value, keys: calls.map((call) => call(value)) })) as { value: Any; keys: Any[] }[]
  return rows
    .sort((a, b) => {
      for (let at = 0; at < calls.length; at++) {
        const result = compare(a.keys[at], b.keys[at])
        if (result) return `${ways[at]}` === 'desc' ? -result : result
      }
      return 0
    })
    .map(({ value }) => value)
}
export function sortBy<T>(collection: List<T> | None, ...iteratees: Many<ListIteratee<T> | ((value: T) => unknown) | Shorthand<T>>[]): T[]
export function sortBy<T extends object>(collection: T | None, ...iteratees: Many<ObjectCallback<T> | Shorthand<T[keyof T]>>[]): T[keyof T][]
export function sortBy(collection: Any, ...iteratees: Any[]): Any[] {
  if (collection == null) return []
  if (iteratees.length > 1 && isInLoop(collection, iteratees[0], iteratees[1])) iteratees = []
  else if (iteratees.length > 2 && isInLoop(iteratees[0], iteratees[1], iteratees[2])) iteratees = [iteratees[0]]
  return ordered(collection, flat(iteratees, 1), [])
}
const whole = (upTo: number) => Math.floor(Math.random() * (upTo + 1))
function mixed(list: Any[], size = list.length): Any[] {
  const last = list.length - 1
  for (let at = 0; at < size; at++) {
    const other = at + whole(last - at)
    ;[list[at], list[other]] = [list[other], list[at]]
  }
  return list.slice(0, size)
}
const all = (collection: Any): Any[] => (isArray(collection) ? dense(collection) : values(collection))
export function sample<T>(collection: readonly [T, ...T[]]): T
export function sample<T>(collection: List<T> | Dictionary<T> | NumericDictionary<T> | None): T | undefined
export function sample<T extends object>(collection: T | None): T[keyof T] | undefined
export function sample(collection: Any): Any {
  const list = all(collection)
  return list.length ? list[whole(list.length - 1)] : undefined
}
export function sampleSize<T>(collection: List<T> | Dictionary<T> | NumericDictionary<T> | None, n?: number, guard?: unknown): T[]
export function sampleSize<T extends object>(collection: T | None, n?: number, guard?: unknown): T[keyof T][]
export function sampleSize(collection: Any, n?: Any, guard?: Any): Any[] {
  const list = all(collection)
  const wanted = (guard ? isInLoop(collection, n, guard) : n === undefined) ? 1 : toInteger(n)
  return mixed(list, Math.min(Math.max(wanted, 0), list.length))
}
export function shuffle<T>(collection: List<T> | None): T[]
export function shuffle<T extends object>(collection: T | None): T[keyof T][]
export function shuffle(collection: Any): Any[] {
  return mixed(all(collection))
}

// Numbers

const plain = (value: Any): number => (typeof value === 'number' ? value : isSymbol(value) ? Number.NaN : +value)
function total(array: Any, call: Call): Any {
  let result: Any
  for (const value of dense(array)) {
    const one = call(value)
    if (one !== undefined) result = result === undefined ? one : result + one
  }
  return result
}
export function sum(array: List<Any> | None): number {
  return array?.length ? total(array, identity) : 0
}
export function sumBy<T>(array: List<T> | None, iteratee?: ((value: T) => number) | string): number {
  return array?.length ? total(array, iterateeOf(iteratee)) : 0
}
export function mean(array: List<Any> | None): number {
  return meanBy(array)
}
export function meanBy<T>(array: List<T> | None, iteratee?: ((value: T) => number) | string): number {
  return array?.length ? total(array, iterateeOf(iteratee)) / array.length : Number.NaN
}
function extreme(array: Any, call: Call, wins: (value: Any, best: Any) => boolean): Any {
  let best: Any
  let result: Any
  for (const value of dense(array)) {
    const one = call(value)
    if (one != null && (best === undefined ? !Number.isNaN(one) && !isSymbol(one) : wins(one, best))) {
      best = one
      result = value
    }
  }
  return result
}
export function max<T>(array: readonly [T, ...T[]]): T
export function max<T>(array: List<T> | None): T | undefined
export function max(array: Any): Any {
  return extreme(array, identity, (value, best) => value > best)
}
export function maxBy<T>(array: List<T> | None, iteratee?: ValueIteratee<T>): T | undefined {
  return extreme(array, iterateeOf(iteratee), (value, best) => value > best)
}
export function min<T>(array: readonly [T, ...T[]]): T
export function min<T>(array: List<T> | None): T | undefined
export function min(array: Any): Any {
  return extreme(array, identity, (value, best) => value < best)
}
export function minBy<T>(array: List<T> | None, iteratee?: ValueIteratee<T>): T | undefined {
  return extreme(array, iterateeOf(iteratee), (value, best) => value < best)
}
const math = (value: Any, other: Any, start: number, run: (a: Any, b: Any) => Any): Any => {
  if (value === undefined) return other === undefined ? start : other
  if (other === undefined) return value
  if (typeof value === 'string' || typeof other === 'string') return run(textOf(value), textOf(other))
  return run(plain(value), plain(other))
}
export function add(value: number, other: number): number {
  return math(value, other, 0, (a, b) => a + b)
}
export function subtract(value: number, other: number): number {
  return math(value, other, 0, (a, b) => a - b)
}
export function multiply(value: number, other: number): number {
  return math(value, other, 1, (a, b) => a * b)
}
export function divide(value: number, other: number): number {
  return math(value, other, 1, (a, b) => a / b)
}
function rounded(call: (number: number) => number, number: Any, precision: Any): number {
  const value = toNumber(number)
  const places = precision == null ? 0 : Math.min(toInteger(precision), 292)
  if (!places || !Number.isFinite(value)) return call(value)
  const move = (value: number, places: number) => {
    const [digits, power] = `${Object.is(value, -0) ? '-0' : value}e`.split('e')
    return +`${digits}e${+(power as string) + places}`
  }
  return move(call(move(value, places)), -places)
}
export function round(number: number, precision?: number): number {
  return rounded(Math.round, number, precision)
}
export function floor(number: number, precision?: number): number {
  return rounded(Math.floor, number, precision)
}
export function ceil(number: number, precision?: number): number {
  return rounded(Math.ceil, number, precision)
}
export function clamp(number: number, lower: number, upper: number): number
export function clamp(number: number, upper: number): number
export function clamp(number: Any, lower: Any, upper?: Any): number {
  if (upper === undefined) [lower, upper] = [undefined, lower]
  const edge = (one: Any) => (one === undefined ? undefined : Number.isNaN(toNumber(one)) ? 0 : toNumber(one))
  return between(toNumber(number), edge(lower), edge(upper))
}
export function inRange(number: number, start: number, end?: number): boolean {
  let [from, to] = [toFinite(start), end]
  if (to === undefined) [from, to] = [0, from]
  else to = toFinite(to)
  const value = toNumber(number)
  return value >= Math.min(from, to) && value < Math.max(from, to)
}
export function random(floating?: boolean): number
export function random(max: number, floating?: boolean): number
export function random(min: number, max: number, floating?: boolean): number
export function random(min: number, index: string | number, guard: object): number
export function random(lower?: Any, upper?: Any, floating?: Any): number {
  if (floating && typeof floating !== 'boolean' && isInLoop(lower, upper, floating)) upper = floating = undefined
  if (floating === undefined) {
    if (typeof upper === 'boolean') [upper, floating] = [undefined, upper]
    else if (typeof lower === 'boolean') [lower, floating] = [undefined, lower]
  }
  if (lower === undefined && upper === undefined) [lower, upper] = [0, 1]
  else if (upper === undefined) [lower, upper] = [0, toFinite(lower)]
  else [lower, upper] = [toFinite(lower), toFinite(upper)]
  if (lower > upper) [lower, upper] = [upper, lower]
  if (!floating && !(lower % 1) && !(upper % 1)) return lower + whole(upper - lower)
  const value = Math.random()
  return Math.min(lower + value * (upper - lower + Number.parseFloat(`1e-${`${value}`.length - 1}`)), upper)
}
function steps(start: Any, end: Any, step: Any): number[] {
  if (step && typeof step !== 'number' && isInLoop(start, end, step)) end = step = undefined
  start = toFinite(start)
  if (end === undefined) [start, end] = [0, start]
  else end = toFinite(end)
  const each = step === undefined ? (start < end ? 1 : -1) : toFinite(step)
  const result: number[] = []
  for (let left = Math.max(Math.ceil((end - start) / (each || 1)), 0); left--; start += each) result.push(start)
  return result
}
export function range(start: number, end?: number, step?: number): number[]
export function range(end: number, index: string | number, guard: object): number[]
export function range(start: Any, end?: Any, step?: Any): number[] {
  return steps(start, end, step)
}
export function rangeRight(start: number, end?: number, step?: number): number[]
export function rangeRight(end: number, index: string | number, guard: object): number[]
export function rangeRight(start: Any, end?: Any, step?: Any): number[] {
  return steps(start, end, step).reverse()
}
