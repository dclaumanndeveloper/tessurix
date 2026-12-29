// The versions 4 to 6 of lru-cache: max is of the size, and the time is maxAge.
declare namespace LRUCache {
  interface Options<K, V> {
    max?: number | undefined
    /** In milliseconds. */
    maxAge?: number | undefined
    /** The size of an item. Without it, each one is 1. */
    length?(value: V, key?: K): number
    dispose?(key: K, value: V): void
    stale?: boolean | undefined
    noDisposeOnSet?: boolean | undefined
    updateAgeOnGet?: boolean | undefined
  }
  interface Entry<K, V> {
    k: K
    v: V
    e: number
  }
}
interface Hit<V> {
  value: V
  length: number
  now: number
  maxAge: number
}
const one = () => 1

class LRUCache<K, V> {
  #max = 0
  #maxAge = 0
  #lengthOf: (value: V, key?: K) => number = one
  #length = 0
  /** From the oldest to the newest. */
  #items = new Map<K, Hit<V>>()
  #dispose: ((key: K, value: V) => void) | undefined
  #noDisposeOnSet: boolean
  #updateAgeOnGet: boolean
  allowStale: boolean

  constructor(given?: LRUCache.Options<K, V> | number) {
    const options = typeof given === 'number' ? { max: given } : (given ?? {})
    if (options.max && (typeof options.max !== 'number' || options.max < 0)) throw TypeError('max must be a non-negative number')
    if (options.maxAge && typeof options.maxAge !== 'number') throw TypeError('maxAge must be a number')
    this.#max = options.max || Number.POSITIVE_INFINITY
    this.#maxAge = options.maxAge || 0
    if (typeof options.length === 'function') this.#lengthOf = options.length
    this.#dispose = options.dispose
    this.#noDisposeOnSet = !!options.noDisposeOnSet
    this.#updateAgeOnGet = !!options.updateAgeOnGet
    this.allowStale = !!options.stale
  }
  get max(): number {
    return this.#max
  }
  set max(value: number) {
    if (typeof value !== 'number' || value < 0) throw TypeError('max must be a non-negative number')
    this.#max = value || Number.POSITIVE_INFINITY
    this.#trim()
  }
  get maxAge(): number {
    return this.#maxAge
  }
  set maxAge(value: number) {
    if (typeof value !== 'number') throw TypeError('maxAge must be a non-negative number')
    this.#maxAge = value
    this.#trim()
  }
  get lengthCalculator(): (value: V, key?: K) => number {
    return this.#lengthOf
  }
  set lengthCalculator(value: (value: V, key?: K) => number) {
    this.#lengthOf = typeof value === 'function' ? value : one
    this.#length = 0
    for (const [key, hit] of [...this.#items].reverse()) {
      hit.length = this.#lengthOf(hit.value, key)
      this.#length += hit.length
    }
    this.#trim()
  }
  /** The size of all of them together. */
  get length(): number {
    return this.#length
  }
  get itemCount(): number {
    return this.#items.size
  }

  #isStale(hit: Hit<V>): boolean {
    const time = hit.maxAge || this.#maxAge
    return !!time && Date.now() - hit.now > time
  }
  #remove(key: K, hit: Hit<V> | undefined): void {
    if (!hit) return
    this.#dispose?.(key, hit.value)
    if (this.#items.delete(key)) this.#length -= hit.length
  }
  #trim(): void {
    for (const [key, hit] of this.#items) {
      if (this.#length <= this.#max) return
      this.#remove(key, hit)
    }
  }
  #read(key: K, isUse: boolean): V | undefined {
    const hit = this.#items.get(key)
    if (!hit) return
    if (this.#isStale(hit)) {
      this.#remove(key, hit)
      return this.allowStale ? hit.value : undefined
    }
    if (isUse) {
      if (this.#updateAgeOnGet) hit.now = Date.now()
      this.#items.delete(key)
      this.#items.set(key, hit)
    }
    return hit.value
  }
  #each(items: [K, Hit<V>][], fn: (value: V, key: K, cache: this) => void, thisp: unknown): void {
    for (const [key, hit] of items) {
      const isStale = this.#isStale(hit)
      if (isStale) this.#remove(key, hit)
      if (!isStale || this.allowStale) fn.call(thisp, hit.value, key, this)
    }
  }

  /** From the newest one. */
  forEach<T = this>(fn: (this: T, value: V, key: K, cache: this) => void, thisp?: T): void {
    this.#each([...this.#items].reverse(), fn, thisp || this)
  }
  rforEach<T = this>(fn: (this: T, value: V, key: K, cache: this) => void, thisp?: T): void {
    this.#each([...this.#items], fn, thisp || this)
  }
  keys(): K[] {
    return [...this.#items.keys()].reverse()
  }
  values(): V[] {
    return Array.from(this.#items.values(), (hit) => hit.value).reverse()
  }
  reset(): void {
    if (this.#dispose) for (const [key, hit] of [...this.#items].reverse()) this.#dispose(key, hit.value)
    this.#items = new Map()
    this.#length = 0
  }
  dump(): LRUCache.Entry<K, V>[] {
    return [...this.#items]
      .reverse()
      .filter(([, hit]) => !this.#isStale(hit))
      .map(([k, hit]) => ({ k, v: hit.value, e: hit.now + hit.maxAge }))
  }
  load(entries: readonly LRUCache.Entry<K, V>[]): void {
    this.reset()
    const now = Date.now()
    for (const { k, v, e } of [...entries].reverse()) {
      if (!e) this.set(k, v)
      else if (e > now) this.set(k, v, e - now)
    }
  }
  /** false when it is too big. */
  set(key: K, value: V, given?: number): boolean {
    const maxAge = given || this.#maxAge
    if (maxAge && typeof maxAge !== 'number') throw TypeError('maxAge must be a number')
    const hit: Hit<V> = { value, length: this.#lengthOf(value, key), now: maxAge ? Date.now() : 0, maxAge }
    const before = this.#items.get(key)
    if (hit.length > this.#max) {
      if (before) this.#remove(key, before)
      else this.#dispose?.(key, value)
      return false
    }
    if (before) {
      if (!this.#noDisposeOnSet) this.#dispose?.(key, before.value)
      if (this.#updateAgeOnGet) hit.now = Date.now()
      this.#length -= before.length
      this.#items.delete(key)
    }
    this.#length += hit.length
    this.#items.set(key, hit)
    this.#trim()
    return true
  }
  has(key: K): boolean {
    const hit = this.#items.get(key)
    return !!hit && !this.#isStale(hit)
  }
  get(key: K): V | undefined {
    return this.#read(key, true)
  }
  peek(key: K): V | undefined {
    return this.#read(key, false)
  }
  /** Takes out the oldest one. */
  pop(): { key: K; value: V; length: number; now: number; maxAge: number } | null {
    for (const [key, hit] of this.#items) {
      this.#remove(key, hit)
      return { key, ...hit }
    }
    return null
  }
  del(key: K): void {
    this.#remove(key, this.#items.get(key))
  }
  /** Takes out the ones that ended. */
  prune(): void {
    for (const key of [...this.#items.keys()]) this.#read(key, false)
  }
}
export default LRUCache
