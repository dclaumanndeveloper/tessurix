// Values in the memory of the server, with a time to live. The names of the node-cache package.
import { EventEmitter } from 'node:events'

declare namespace NodeCache {
  type Key = string | number
  // biome-ignore lint/suspicious/noExplicitAny: the type of the package.
  interface ValueSetItem<T = any> {
    key: Key
    val: T
    ttl?: number
  }
  interface WrappedValue<T> {
    /** When it ends, in milliseconds. 0: never. */
    t: number
    v: T
  }
  // biome-ignore lint/suspicious/noExplicitAny: the type of the package.
  type Data = Record<string, WrappedValue<any>>
  interface Options {
    forceString?: boolean
    objectValueSize?: number
    promiseValueSize?: number
    arrayValueSize?: number
    /** In seconds. 0: the values do not end. */
    stdTTL?: number
    checkperiod?: number
    useClones?: boolean
    errorOnMissing?: boolean
    deleteOnExpire?: boolean
    enableLegacyCallbacks?: boolean
    maxKeys?: number
  }
  interface Stats {
    hits: number
    misses: number
    keys: number
    ksize: number
    vsize: number
  }
  // biome-ignore lint/suspicious/noExplicitAny: the type of the package.
  type Callback<T> = (err: any, data: T | undefined) => void
}
export type Key = NodeCache.Key
export type Options = NodeCache.Options
export type Stats = NodeCache.Stats

/** A copy of all of it, also with a circle inside, that keeps its class. */
function clone<T>(value: T, copies = new Map<unknown, unknown>()): T {
  if (typeof value !== 'object' || value === null) return value
  if (Buffer.isBuffer(value)) return Buffer.from(value) as T
  if (copies.has(value)) return copies.get(value) as T
  const prototype = Object.getPrototypeOf(value) as object | null
  let copy: object
  if (value instanceof Map) copy = new Map()
  else if (value instanceof Set) copy = new Set()
  else if (value instanceof Promise) {
    copy = value.then(
      (one) => clone(one),
      (error) => Promise.reject(clone(error)),
    )
  } else if (Array.isArray(value)) copy = Array(value.length)
  else if (value instanceof RegExp) {
    copy = new RegExp(value)
    ;(copy as RegExp).lastIndex = value.lastIndex
  } else if (value instanceof Date) copy = new Date(value.getTime())
  else copy = Object.create(value instanceof Error ? value : prototype) as object
  copies.set(value, copy)
  if (value instanceof Map) for (const [key, one] of value) (copy as Map<unknown, unknown>).set(clone(key, copies), clone(one, copies))
  if (value instanceof Set) for (const one of value) (copy as Set<unknown>).add(clone(one, copies))
  const names: PropertyKey[] = []
  for (const name in value) names.push(name)
  for (const name of [...names, ...Object.getOwnPropertySymbols(value).filter((symbol) => Object.prototype.propertyIsEnumerable.call(value, symbol))]) {
    // What the class gives comes with the class.
    const inherited = prototype && Object.getOwnPropertyDescriptor(prototype, name)
    if (!inherited || inherited.set) (copy as Record<PropertyKey, unknown>)[name] = clone((value as Record<PropertyKey, unknown>)[name], copies)
  }
  return copy as T
}

const messages: Record<string, string> = {
  ENOTFOUND: 'Key `__key` not found',
  ECACHEFULL: 'Cache max keys amount exceeded',
  EKEYTYPE: 'The key argument has to be of type `string` or `number`. Found: `__key`',
  EKEYSTYPE: 'The keys argument has to be an array.',
  ETTLTYPE: 'The ttl argument has to be a number.',
}
function failure(name: string, data: { type?: string } = {}): Error {
  return Object.assign(new Error((messages[name] as string).replace('__key', data.type as string)), { name, errorcode: name, data })
}
function checkKey(key: unknown): void {
  if (typeof key !== 'string' && typeof key !== 'number') throw failure('EKEYTYPE', { type: typeof key })
}
const noStats = (): NodeCache.Stats => ({ hits: 0, misses: 0, keys: 0, ksize: 0, vsize: 0 })
const defaults = { forceString: false, objectValueSize: 80, promiseValueSize: 80, arrayValueSize: 40, stdTTL: 0, checkperiod: 600, useClones: true, deleteOnExpire: true, enableLegacyCallbacks: false, maxKeys: -1 }
const methods = ['get', 'mget', 'set', 'mset', 'del', 'take', 'ttl', 'getTtl', 'keys', 'has', 'getStats', 'flushAll', 'flushStats', 'close'] as const

class NodeCache extends EventEmitter {
  data: NodeCache.Data = {}
  options: NodeCache.Options
  stats: NodeCache.Stats = noStats()
  /** @internal */ checkTimeout: NodeJS.Timeout | undefined

  constructor(options: NodeCache.Options = {}) {
    super()
    this.options = { ...defaults, ...options }
    // They can be taken out of the object: const { get } = cache.
    const own = this as unknown as Record<string, (...args: unknown[]) => unknown>
    for (const name of methods) own[name] = (own[name] as () => unknown).bind(this)
    if (this.options.enableLegacyCallbacks) {
      console.warn('WARNING! node-cache legacy callback support will drop in v6.x')
      for (const name of ['get', 'mget', 'set', 'del', 'ttl', 'getTtl', 'keys', 'has']) {
        const method = own[name] as (...args: unknown[]) => unknown
        own[name] = (...args) => {
          const callback = args.at(-1)
          if (typeof callback !== 'function') return method(...args)
          try {
            callback(null, method(...args.slice(0, -1)))
          } catch (error) {
            callback(error)
          }
          return
        }
      }
    }
    this.look()
  }
  get<T>(key: NodeCache.Key): T | undefined {
    checkKey(key)
    const found = this.data[key]
    if (found && this.lives(key, found)) {
      this.stats.hits++
      return this.read(found) as T
    }
    this.stats.misses++
    return
  }
  mget<T>(keys: NodeCache.Key[]): { [key: string]: T } {
    if (!Array.isArray(keys)) throw failure('EKEYSTYPE')
    const result: { [key: string]: T } = {}
    for (const key of keys) {
      const { hits } = this.stats
      const value = this.get<T>(key)
      if (this.stats.hits > hits) result[key] = value as T
    }
    return result
  }
  /** The time is in seconds. */
  set<T>(key: NodeCache.Key, value: T, ttl?: number | string): boolean {
    this.checkRoom(this.stats.keys)
    checkKey(key)
    const before = this.data[key]
    if (before) this.stats.vsize -= this.sizeOf(this.read(before, false))
    this.data[key] = { t: this.endOf(ttl), v: this.options.useClones ? clone(value) : value }
    this.stats.vsize += this.sizeOf(value)
    if (!before) {
      this.stats.ksize += String(key).length
      this.stats.keys++
    }
    this.emit('set', key, value)
    return true
  }
  mset<T>(items: NodeCache.ValueSetItem<T>[]): boolean {
    this.checkRoom(this.stats.keys + items.length)
    for (const { key, ttl } of items) {
      if (ttl && typeof ttl !== 'number') throw failure('ETTLTYPE')
      checkKey(key)
    }
    for (const { key, val, ttl } of items) this.set(key, val, ttl)
    return true
  }
  del(keys: NodeCache.Key | NodeCache.Key[]): number {
    let count = 0
    for (const key of Array.isArray(keys) ? keys : [keys]) {
      checkKey(key)
      const before = this.data[key]
      if (!before) continue
      this.stats.vsize -= this.sizeOf(this.read(before, false))
      this.stats.ksize -= String(key).length
      this.stats.keys--
      count++
      delete this.data[key]
      this.emit('del', key, before.v)
    }
    return count
  }
  /** Reads it and takes it out. */
  take<T>(key: NodeCache.Key): T | undefined {
    const value = this.get<T>(key)
    if (value != null) this.del(key)
    return value
  }
  /** Another time to live for a value that is there. Less than 0 takes it out. */
  ttl(key: NodeCache.Key, ttl?: number): boolean {
    const time = ttl || (this.options.stdTTL as number)
    if (!key) return false
    checkKey(key)
    const found = this.data[key]
    if (!found || !this.lives(key, found)) return false
    if (time >= 0) this.data[key] = { t: this.endOf(time), v: found.v }
    else this.del(key)
    return true
  }
  /** When it ends, in milliseconds. */
  getTtl(key: NodeCache.Key): number | undefined {
    if (!key) return
    checkKey(key)
    const found = this.data[key]
    return found && this.lives(key, found) ? found.t : undefined
  }
  keys(): string[] {
    return Object.keys(this.data)
  }
  has(key: NodeCache.Key): boolean {
    const found = this.data[key]
    return !!found && this.lives(key, found)
  }
  getStats(): NodeCache.Stats {
    return this.stats
  }
  flushAll(startPeriod = true): void {
    this.data = {}
    this.stats = noStats()
    this.close()
    this.look(startPeriod)
    this.emit('flush')
  }
  flushStats(): void {
    this.stats = noStats()
    this.emit('flush_stats')
  }
  close(): void {
    clearTimeout(this.checkTimeout)
  }

  private checkRoom(count: number): void {
    const { maxKeys = -1 } = this.options
    if (maxKeys > -1 && count >= maxKeys) throw failure('ECACHEFULL')
  }
  private endOf(ttl?: number | string | null): number {
    const seconds = ttl === 0 ? 0 : ttl || this.options.stdTTL
    return seconds ? Date.now() + (seconds as number) * 1000 : 0
  }
  private read(item: NodeCache.WrappedValue<unknown>, asClone = this.options.useClones): unknown {
    return item.v == null ? null : asClone ? clone(item.v) : item.v
  }
  private lives(key: NodeCache.Key, item: NodeCache.WrappedValue<unknown>): boolean {
    if (item.t === 0 || !(item.t < Date.now())) return true
    if (this.options.deleteOnExpire) this.del(key)
    this.emit('expired', key, this.read(item))
    return !this.options.deleteOnExpire
  }
  /** Takes out the values that ended, now and from time to time. The timer does not keep the server open. */
  private look(startPeriod = true): void {
    for (const [key, item] of Object.entries(this.data)) this.lives(key, item)
    const { checkperiod = 0 } = this.options
    if (startPeriod && checkperiod > 0) this.checkTimeout = setTimeout(() => this.look(), checkperiod * 1000).unref()
  }
  private sizeOf(value: unknown): number {
    const { arrayValueSize = 0, forceString, objectValueSize = 0, promiseValueSize = 0 } = this.options
    if (typeof value === 'string') return value.length
    if (forceString) return JSON.stringify(value).length
    if (Array.isArray(value)) return arrayValueSize * value.length
    if (typeof value === 'number' || typeof value === 'boolean') return 8
    if (typeof (value as PromiseLike<unknown> | null)?.then === 'function') return promiseValueSize
    if (Buffer.isBuffer(value)) return value.length
    return typeof value === 'object' && value !== null ? objectValueSize * Object.keys(value).length : 0
  }
}
export default NodeCache
