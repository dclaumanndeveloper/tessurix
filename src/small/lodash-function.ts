// The functions of lodash that make other functions: when they run, how many times, and with what values.
import { type Any, type Call, copyOf, flat, identity, isArray, isError, isIndex, isObject, iterateeOf, type Many, notAFunction, oneByOne, put, toInteger, toKey, toNumber, type ValueIteratee } from './lodash-lang.js'

type Args<F extends Call> = Parameters<F>

// When

export interface DebounceSettings {
  /** Also runs in the first call. */
  leading?: boolean
  /** The most that it waits. */
  maxWait?: number
  /** Runs after the last call. The default is true. */
  trailing?: boolean
}
export interface DebouncedFunc<F extends Call> {
  (...values: Args<F>): ReturnType<F> | undefined
  cancel(): void
  /** Runs now what was waiting. */
  flush(): ReturnType<F> | undefined
}
export interface DebounceSettingsLeading extends DebounceSettings {
  leading: true
}
export interface DebouncedFuncLeading<F extends Call> extends DebouncedFunc<F> {
  (...values: Args<F>): ReturnType<F>
  flush(): ReturnType<F>
}
export function debounce<F extends Call>(func: F, wait: number | undefined, options: DebounceSettingsLeading): DebouncedFuncLeading<F>
export function debounce<F extends Call>(func: F, wait?: number, options?: DebounceSettings): DebouncedFunc<F>
export function debounce(func: Any, wait?: Any, options?: Any): Any {
  notAFunction(func)
  const time = toNumber(wait) || 0
  const { leading, maxWait, trailing = true } = (isObject(options) ? options : {}) as DebounceSettings
  const most = isObject(options) && 'maxWait' in options ? Math.max(toNumber(maxWait) || 0, time) : undefined
  let values: Any[] | undefined
  let self: unknown
  let result: Any
  let timer: ReturnType<typeof setTimeout> | undefined
  let called: number | undefined
  let ran = 0
  const run = (now: number) => {
    const [list, object] = [values as Any[], self]
    values = self = undefined
    ran = now
    result = (func as Call).apply(object, list)
    return result
  }
  const isTime = (now: number) => called === undefined || now - called >= time || now < called || (most !== undefined && now - ran >= most)
  const finish = (now: number) => {
    timer = undefined
    if (trailing && values) return run(now)
    values = self = undefined
    return result
  }
  const look = () => {
    const now = Date.now()
    if (isTime(now)) return finish(now)
    const left = time - (now - (called as number))
    timer = setTimeout(look, most === undefined ? left : Math.min(left, most - (now - ran)))
  }
  function debounced(this: unknown, ...list: Any[]) {
    const now = Date.now()
    const runs = isTime(now)
    values = list
    self = this
    called = now
    if (runs) {
      if (timer === undefined) {
        ran = now
        timer = setTimeout(look, time)
        return leading ? run(now) : result
      }
      if (most !== undefined) {
        clearTimeout(timer)
        timer = setTimeout(look, time)
        return run(now)
      }
    }
    timer ??= setTimeout(look, time)
    return result
  }
  debounced.cancel = () => {
    clearTimeout(timer)
    ran = 0
    values = called = self = timer = undefined
  }
  debounced.flush = () => (timer === undefined ? result : finish(Date.now()))
  return debounced
}
export type ThrottleSettings = Omit<DebounceSettings, 'maxWait'>
export type ThrottleSettingsLeading = ThrottleSettings & { leading: true }
export function throttle<F extends Call>(func: F, wait?: number, options?: ThrottleSettingsLeading): DebouncedFuncLeading<F>
export function throttle<F extends Call>(func: F, wait?: number, options?: ThrottleSettings): DebouncedFunc<F>
export function throttle(func: Any, wait?: Any, options?: Any): Any {
  const { leading = true, trailing = true } = (isObject(options) ? options : {}) as ThrottleSettings
  return debounce(func, wait, { leading: !!leading, maxWait: wait, trailing: !!trailing })
}
export function delay(func: Call, wait: number, ...values: Any[]): number
export function delay(func: Any, wait: Any, ...values: Any[]): Any {
  notAFunction(func)
  return setTimeout(() => func(...values), toNumber(wait) || 0)
}
export function defer(func: Call, ...values: Any[]): number {
  return delay(func, 1, ...values)
}
export function now(): number {
  return Date.now()
}

// How many times

export function after<F extends Call>(n: number, func: F): F
export function after(n: Any, func: Any): Any {
  notAFunction(func)
  let left = toInteger(n)
  return function (this: unknown, ...values: Any[]) {
    return --left < 1 ? (func as Call).apply(this, values) : undefined
  }
}
export function before<F extends Call>(n: number, func: F): F
export function before(n: Any, func: Any): Any {
  notAFunction(func)
  let left = toInteger(n)
  let result: Any
  return function (this: unknown, ...values: Any[]) {
    if (--left > 0) result = (func as Call).apply(this, values)
    return result
  }
}
export function once<F extends Call>(func: F): F {
  return before(2, func)
}
export interface MapCache {
  delete(key: Any): boolean
  get(key: Any): Any
  has(key: Any): boolean
  set(key: Any, value: Any): this
  clear?: (() => void) | undefined
}
export interface MemoizedFunction {
  cache: MapCache
}
interface Memoize {
  <F extends Call>(func: F, resolver?: (...values: Parameters<F>) => Any): F & MemoizedFunction
  Cache: new () => MapCache
}
/** The answer of the same value is made only once. resolver: makes the key, when there is more than one value. */
export const memoize: Memoize = /* @__PURE__ */ Object.assign(
  (func: Any, resolver?: Any): Any => {
    notAFunction(func)
    if (resolver != null) notAFunction(resolver)
    function memoized(this: unknown, ...values: Any[]) {
      const key = resolver ? resolver.apply(this, values) : values[0]
      const { cache } = memoized
      if (cache.has(key)) return cache.get(key)
      const result = (func as Call).apply(this, values)
      memoized.cache = cache.set(key, result) || cache
      return result
    }
    memoized.cache = new memoize.Cache()
    return memoized
  },
  { Cache: Map as new () => MapCache },
)

// With what values

/** In the place of a value that comes later: partial(greet, partial.placeholder, 'Ana'). */
const hole: Any = {}
const holder = { placeholder: hole }
/** Puts the new values in the holes, and the others after them, or before when it is from the right. */
function fillHoles(first: Any[], next: Any[], right?: boolean, keeps?: boolean): Any[] {
  const holes = first.filter((value) => value === hole).length
  const extra = Math.max(next.length - holes, 0)
  const [before, inside] = right ? [next.slice(0, extra), next.slice(extra)] : [[], next.slice(0, holes)]
  let at = 0
  const filled = first.map((value) => (value !== hole || (keeps && at >= inside.length) ? value : inside[at++]))
  return right ? [...before, ...filled] : [...filled, ...next.slice(holes)]
}
/** new wrapped() makes one of the original. */
const run = (made: unknown, func: Any, self: unknown, values: Any[]): Any => (made ? Reflect.construct(func, values) : Reflect.apply(func, self, values))
interface Bind {
  (func: Call, self: Any, ...values: Any[]): Call
  placeholder: Any
}
export const bind: Bind = /* @__PURE__ */ Object.assign((func: Any, self: Any, ...first: Any[]): Any => {
  notAFunction(func)
  return function (this: unknown, ...values: Any[]) {
    return run(new.target, func, self, fillHoles(first, values))
  }
}, holder)
interface BindKey {
  (object: object, key: string, ...values: Any[]): Call
  placeholder: Any
}
export const bindKey: BindKey = /* @__PURE__ */ Object.assign((object: Any, key: Any, ...first: Any[]): Any => {
  return function (this: unknown, ...values: Any[]) {
    return run(new.target, object[key], object, fillHoles(first, values))
  }
}, holder)
export function bindAll<T>(object: T, ...names: Many<string>[]): T
export function bindAll(object: Any, ...names: Any[]): Any {
  for (const name of flat(names, 1)) put(object, toKey(name), bind(object[toKey(name)], object))
  return object
}
interface Partial {
  <F extends Call>(func: F): (...values: Parameters<F>) => ReturnType<F>
  <A, R>(func: (a: A) => R, a: A): () => R
  <A, B extends Any[], R>(func: (a: A, ...others: B) => R, a: A): (...others: B) => R
  <A, B, C extends Any[], R>(func: (a: A, b: B, ...others: C) => R, a: A, b: B): (...others: C) => R
  <A, B, C, D extends Any[], R>(func: (a: A, b: B, c: C, ...others: D) => R, a: A, b: B, c: C): (...others: D) => R
  (func: Call, ...values: Any[]): Call
  placeholder: Any
}
export const partial: Partial = /* @__PURE__ */ Object.assign((func: Any, ...first: Any[]): Any => {
  notAFunction(func)
  return function (this: unknown, ...values: Any[]) {
    return run(new.target, func, this, fillHoles(first, values))
  }
}, holder)
interface PartialRight {
  (func: Call, ...values: Any[]): Call
  placeholder: Any
}
export const partialRight: PartialRight = /* @__PURE__ */ Object.assign((func: Any, ...last: Any[]): Any => {
  notAFunction(func)
  return function (this: unknown, ...values: Any[]) {
    return run(new.target, func, this, fillHoles(last, values, true))
  }
}, holder)
/** A function that takes its values one by one, or some at a time. */
export interface CurriedFunction2<A, B, R> {
  (a: A): (b: B) => R
  (a: A, b: B): R
}
export interface CurriedFunction3<A, B, C, R> {
  (a: A): CurriedFunction2<B, C, R>
  (a: A, b: B): (c: C) => R
  (a: A, b: B, c: C): R
}
export interface CurriedFunction4<A, B, C, D, R> {
  (a: A): CurriedFunction3<B, C, D, R>
  (a: A, b: B): CurriedFunction2<C, D, R>
  (a: A, b: B, c: C): (d: D) => R
  (a: A, b: B, c: C, d: D): R
}
interface Curry {
  <A, R>(func: (a: A) => R, arity?: number): (a: A) => R
  <A, B, R>(func: (a: A, b: B) => R, arity?: number): CurriedFunction2<A, B, R>
  <A, B, C, R>(func: (a: A, b: B, c: C) => R, arity?: number): CurriedFunction3<A, B, C, R>
  <A, B, C, D, R>(func: (a: A, b: B, c: C, d: D) => R, arity?: number): CurriedFunction4<A, B, C, D, R>
  (func: Call, arity?: number): Any
  placeholder: Any
}
const curried = (right: boolean) =>
  Object.assign((func: Any, arity?: Any, guard?: Any): Any => {
    notAFunction(func)
    const count = guard || arity === undefined ? (func as Call).length : Math.max(toInteger(arity), 0)
    const wait = (known: Any[]) =>
      function (this: unknown, ...values: Any[]): Any {
        const all = fillHoles(known, values, right, true)
        return all.filter((value) => value !== hole).length < count ? wait(all) : run(new.target, func, this, all)
      }
    return wait([])
  }, holder)
export const curry: Curry = /* @__PURE__ */ curried(false)
export const curryRight: Curry = /* @__PURE__ */ curried(true)
export function ary(func: Call, n?: number): Call
export function ary(func: Any, n?: Any, guard?: Any): Any {
  notAFunction(func)
  const count = Math.max(toInteger(guard || n == null ? (func as Call).length : n), 0)
  return function (this: unknown, ...values: Any[]) {
    return run(new.target, func, this, values.slice(0, count))
  }
}
export function unary<T, R>(func: (value: T, ...others: Any[]) => R): (value: T) => R {
  return ary(func, 1)
}
export function flip<F extends Call>(func: F): Call {
  notAFunction(func)
  return function (this: unknown, ...values: Any[]) {
    return run(new.target, func, this, values.reverse())
  }
}
export function negate<A extends Any[]>(predicate: (...values: A) => Any): (...values: A) => boolean {
  notAFunction(predicate)
  return function (this: unknown, ...values: A) {
    return !(predicate as Call).apply(this, values)
  }
}
export function rearg(func: Call, ...indexes: Many<number>[]): Call {
  notAFunction(func)
  const order = flat(indexes, 1)
  return function (this: unknown, ...values: Any[]) {
    const moved = values.map((value, at) => (at < order.length ? (isIndex(order[at], values.length) ? values[order[at]] : undefined) : value))
    return run(new.target, func, this, moved)
  }
}
export function rest(func: Call, start?: number): Call {
  notAFunction(func)
  const from = Math.max(start === undefined ? func.length - 1 : toInteger(start), 0)
  return function (this: unknown, ...values: Any[]) {
    const list = Array.from({ length: from }, (_, at) => values[at])
    return func.apply(this, [...list, values.slice(from)])
  }
}
export function spread<R>(func: (...values: Any[]) => R, start?: number): (...values: Any[]) => R {
  notAFunction(func)
  const from = start == null ? 0 : Math.max(toInteger(start), 0)
  return function (this: unknown, ...values: Any[]) {
    return func.apply(this, [...values.slice(0, from), ...Array.from(values[from] ?? [])])
  }
}
export function overArgs(func: Call, ...transforms: Many<Call>[]): Call {
  notAFunction(func)
  const calls = flat(transforms, 1).map((one) => oneByOne(iterateeOf(one)))
  return function (this: unknown, ...values: Any[]) {
    return func.apply(
      this,
      values.map((value, at) => (calls[at] ? calls[at]?.(value) : value)),
    )
  }
}
export function wrap<T, A extends Any[], R>(value: T, wrapper?: (value: T, ...values: A) => R): (...values: A) => R {
  return partial(typeof wrapper === 'function' ? wrapper : (identity as Any), value) as Any
}

// Together

type Step<A, B> = (value: A) => B
interface Flow {
  <A extends Any[], B>(a: (...values: A) => B): (...values: A) => B
  <A extends Any[], B, C>(a: (...values: A) => B, b: Step<B, C>): (...values: A) => C
  <A extends Any[], B, C, D>(a: (...values: A) => B, b: Step<B, C>, c: Step<C, D>): (...values: A) => D
  <A extends Any[], B, C, D, E>(a: (...values: A) => B, b: Step<B, C>, c: Step<C, D>, d: Step<D, E>): (...values: A) => E
  <A extends Any[], B, C, D, E, F>(a: (...values: A) => B, b: Step<B, C>, c: Step<C, D>, d: Step<D, E>, e: Step<E, F>): (...values: A) => F
  (...calls: Many<Call>[]): Call
}
interface FlowRight {
  <A extends Any[], B>(a: (...values: A) => B): (...values: A) => B
  <A extends Any[], B, C>(b: Step<B, C>, a: (...values: A) => B): (...values: A) => C
  <A extends Any[], B, C, D>(c: Step<C, D>, b: Step<B, C>, a: (...values: A) => B): (...values: A) => D
  <A extends Any[], B, C, D, E>(d: Step<D, E>, c: Step<C, D>, b: Step<B, C>, a: (...values: A) => B): (...values: A) => E
  (...calls: Many<Call>[]): Call
}
function inOrder(calls: Any[]): Call {
  for (const call of calls) notAFunction(call)
  return function (this: unknown, ...values: Any[]) {
    let result = calls.length ? calls[0].apply(this, values) : values[0]
    for (const call of calls.slice(1)) result = call.call(this, result)
    return result
  }
}
export const flow: Flow = (...calls: Any[]): Any => inOrder(flat(calls, 1))
export const flowRight: FlowRight = (...calls: Any[]): Any => inOrder(flat(calls, 1).reverse())
export function over<R>(...calls: Many<(...values: Any[]) => R>[]): (...values: Any[]) => R[] {
  const list = flat(calls, 1).map((one) => iterateeOf(one))
  return function (this: unknown, ...values: Any[]) {
    return list.map((call) => call.apply(this, values))
  }
}
export function overEvery<T>(...calls: Many<((...values: T[]) => unknown) | ValueIteratee<T>>[]): (...values: T[]) => boolean {
  const list = flat(calls, 1).map((one) => iterateeOf(one))
  return function (this: unknown, ...values: Any[]) {
    return list.every((call) => call.apply(this, values))
  }
}
export function overSome<T>(...calls: Many<((...values: T[]) => unknown) | ValueIteratee<T>>[]): (...values: T[]) => boolean {
  const list = flat(calls, 1).map((one) => iterateeOf(one))
  return function (this: unknown, ...values: Any[]) {
    return list.some((call) => call.apply(this, values))
  }
}
export function cond<T, R>(pairs: (readonly [ValueIteratee<T> | ((value: T) => unknown), (value: T) => R])[]): (value: T) => R
export function cond(pairs: Any): Call {
  const list = Array.from(pairs ?? [], (pair: Any): [Call, Call] => {
    notAFunction(pair[1])
    return [iterateeOf(pair[0]), pair[1]]
  })
  return function (this: unknown, ...values: Any[]) {
    for (const [test, call] of list) if (test.apply(this, values)) return call.apply(this, values)
  }
}
export function attempt<R>(func: (...values: Any[]) => R, ...values: Any[]): R | Error {
  try {
    return func(...values)
  } catch (error) {
    return isError(error) ? error : new Error(error as string)
  }
}

// Small ones

export function iteratee<F extends Call>(func: F): F
export function iteratee(func: string | object): Call
export function iteratee(func: Any): Any {
  // The object can change later.
  return iterateeOf(func !== null && typeof func === 'object' ? copyOf(func, { deep: true }) : func)
}
export function constant<T>(value: T): () => T {
  return () => value
}
export function noop(..._values: Any[]): void {}
export function nthArg(n?: number): Call {
  const at = toInteger(n)
  return (...values) => values.at(at)
}
export function castArray<T>(value?: Many<T>): T[]
export function castArray(...values: Any[]): Any[] {
  return values.length ? (isArray(values[0]) ? values[0] : [values[0]]) : []
}
export function defaultTo<T, D>(value: T | null | undefined, fallback: D): T | D {
  return value == null || Number.isNaN(value) ? fallback : value
}
export function tap<T>(value: T, interceptor: (value: T) => void): T {
  interceptor(value)
  return value
}
export function thru<T, R>(value: T, interceptor: (value: T) => R): R {
  return interceptor(value)
}
export function times<R>(n: number, iteratee: (at: number) => R): R[]
export function times(n: number): number[]
export function times(n: number, iteratee?: Call): Any[] {
  const count = toInteger(n)
  return count < 1 ? [] : Array.from({ length: count }, (_, at) => (typeof iteratee === 'function' ? iteratee(at) : at))
}
const compared = (test: (a: Any, b: Any) => boolean) => (value: Any, other: Any) => (typeof value === 'string' && typeof other === 'string' ? test(value, other) : test(toNumber(value), toNumber(other)))
export const gt: (value: Any, other: Any) => boolean = /* @__PURE__ */ compared((a, b) => a > b)
export const gte: (value: Any, other: Any) => boolean = /* @__PURE__ */ compared((a, b) => a >= b)
export const lt: (value: Any, other: Any) => boolean = /* @__PURE__ */ compared((a, b) => a < b)
export const lte: (value: Any, other: Any) => boolean = /* @__PURE__ */ compared((a, b) => a <= b)
export function stubArray(): Any[] {
  return []
}
export function stubFalse(): false {
  return false
}
export function stubObject(): Any {
  return {}
}
export function stubString(): string {
  return ''
}
export function stubTrue(): true {
  return true
}
