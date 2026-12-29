// A cache that forgets what was not used for the longest time. The names of the lru-cache package, versions 8 to 11.

export interface Perf {
  now: () => number
}
type Background<V> = Promise<V | undefined> & {
  __abortController: AbortController
  __staleWhileFetching: V | undefined
  /** Someone waits for it, so an error is thrown. */
  __returned: Promise<V | undefined> | undefined
}
export type BackgroundFetch<V> = Background<V>

export declare namespace LRUCache {
  type Size = number
  type Milliseconds = number
  type Count = number
  type DisposeReason = 'evict' | 'set' | 'delete' | 'expire' | 'fetch'
  type Disposer<K, V> = (value: V, key: K, reason: DisposeReason) => void
  type InsertReason = 'add' | 'update' | 'replace'
  type Inserter<K, V> = (value: V, key: K, reason: InsertReason) => void
  type SizeCalculator<K, V> = (value: V, key: K) => Size
  interface FetcherOptions<K, V, FC = unknown> {
    signal: AbortSignal
    options: FetcherFetchOptions<K, V, FC>
    context: FC
  }
  /** What happened in the call, to look for errors. */
  interface Status<K, V, FC = unknown> {
    op?: 'get' | 'set' | 'memo' | 'fetch' | 'delete' | 'has' | 'peek'
    set?: 'add' | 'update' | 'replace' | 'miss' | 'deleted'
    delete?: DisposeReason
    peek?: 'hit' | 'miss' | 'stale'
    memo?: 'hit' | 'miss'
    context?: unknown
    ttl?: Milliseconds
    start?: Milliseconds
    now?: Milliseconds
    remainingTTL?: Milliseconds
    entrySize?: Size
    totalCalculatedSize?: Size
    maxEntrySizeExceeded?: true
    key?: K
    value?: V
    oldValue?: V
    has?: 'hit' | 'stale' | 'miss'
    fetch?: 'get' | 'inflight' | 'miss' | 'hit' | 'stale' | 'refresh'
    forceRefresh?: boolean
    fetchDispatched?: true
    fetchUpdated?: true
    fetchError?: Error
    fetchAborted?: true
    fetchAbortIgnored?: true
    fetchTimedOut?: true
    fetchResolved?: true
    fetchRejected?: true
    get?: 'stale' | 'hit' | 'miss' | 'fetching' | 'stale-fetching'
    returnedStale?: true
    trace?: boolean
    cache?: LRUCache<K & {}, V & {}, FC>
  }
  type SetNames = 'sizeCalculation' | 'ttl' | 'noDisposeOnSet' | 'noUpdateTTL'
  type GetNames = 'allowStale' | 'updateAgeOnGet' | 'noDeleteOnStaleGet'
  type FetchNames = 'noDeleteOnFetchRejection' | 'allowStaleOnFetchRejection' | 'ignoreFetchAbort' | 'allowStaleOnFetchAbort'
  interface FetcherFetchOptions<K, V, FC = unknown> extends Pick<OptionsBase<K, V, FC>, SetNames | GetNames | FetchNames | 'staleFetchTimeout'> {
    status?: Status<K, V, FC> | undefined
    size?: Size
  }
  interface FetchOptions<K, V, FC> extends FetcherFetchOptions<K, V, FC> {
    forceRefresh?: boolean
    context?: FC
    signal?: AbortSignal | undefined
  }
  interface FetchOptionsWithContext<K, V, FC> extends FetchOptions<K, V, FC> {
    context: FC
  }
  interface FetchOptionsNoContext<K, V, FC extends undefined | void = undefined> extends FetchOptions<K, V, FC> {
    context?: FC
  }
  interface MemoOptions<K, V, FC = unknown> extends Pick<OptionsBase<K, V, FC>, SetNames | GetNames | FetchNames> {
    forceRefresh?: boolean
    context?: FC
    status?: Status<K, V, FC>
  }
  interface MemoOptionsWithContext<K, V, FC> extends MemoOptions<K, V, FC> {
    context: FC
  }
  interface MemoOptionsNoContext<K, V, FC extends undefined | void = undefined> extends MemoOptions<K, V, FC> {
    context?: FC
  }
  interface MemoizerOptions<K, V, FC = unknown> {
    options: MemoizerMemoOptions<K, V, FC>
    context: FC
  }
  interface MemoizerMemoOptions<K, V, FC = unknown> extends Pick<OptionsBase<K, V, FC>, SetNames | GetNames> {
    status?: Status<K, V, FC>
    size?: Size
    start?: Milliseconds
  }
  interface HasOptions<K, V, FC> extends Pick<OptionsBase<K, V, FC>, 'updateAgeOnHas'> {
    status?: Status<K, V, FC>
  }
  interface GetOptions<K, V, FC> extends Pick<OptionsBase<K, V, FC>, GetNames> {
    status?: Status<K, V, FC> | undefined
  }
  interface PeekOptions<K, V, FC> extends Pick<OptionsBase<K, V, FC>, 'allowStale'> {
    status?: Status<K, V, FC>
  }
  interface SetOptions<K, V, FC> extends Pick<OptionsBase<K, V, FC>, SetNames> {
    size?: Size
    start?: Milliseconds
    status?: Status<K, V, FC> | undefined
  }
  type Fetcher<K, V, FC = unknown> = (key: K, staleValue: V | undefined, options: FetcherOptions<K, V, FC>) => Promise<V | undefined | void> | V | undefined | void
  type Memoizer<K, V, FC = unknown> = (key: K, staleValue: V | undefined, options: MemoizerOptions<K, V, FC>) => V
  interface OptionsBase<K, V, FC> {
    /** The most items. */
    max?: Count | undefined
    ttl?: Milliseconds | undefined
    ttlResolution?: Milliseconds | undefined
    ttlAutopurge?: boolean | undefined
    updateAgeOnGet?: boolean | undefined
    updateAgeOnHas?: boolean | undefined
    allowStale?: boolean | undefined
    dispose?: Disposer<K, V> | undefined
    onInsert?: Inserter<K, V> | undefined
    disposeAfter?: Disposer<K, V> | undefined
    noDisposeOnSet?: boolean | undefined
    noUpdateTTL?: boolean | undefined
    /** The most size of all the items together. */
    maxSize?: Size | undefined
    backgroundFetchSize?: number | undefined
    maxEntrySize?: Size | undefined
    sizeCalculation?: SizeCalculator<K, V> | undefined
    fetchMethod?: Fetcher<K, V, FC> | undefined
    memoMethod?: Memoizer<K, V, FC> | undefined
    noDeleteOnFetchRejection?: boolean | undefined
    noDeleteOnStaleGet?: boolean | undefined
    allowStaleOnFetchRejection?: boolean | undefined
    allowStaleOnFetchAbort?: boolean | undefined
    ignoreFetchAbort?: boolean | undefined
    staleFetchTimeout?: Milliseconds | undefined
    perf?: Perf | undefined
  }
  interface OptionsMaxLimit<K, V, FC> extends OptionsBase<K, V, FC> {
    max: Count
  }
  interface OptionsTTLLimit<K, V, FC> extends OptionsBase<K, V, FC> {
    ttl: Milliseconds
    ttlAutopurge: boolean
  }
  interface OptionsSizeLimit<K, V, FC> extends OptionsBase<K, V, FC> {
    maxSize: Size
  }
  type Options<K, V, FC> = OptionsMaxLimit<K, V, FC> | OptionsSizeLimit<K, V, FC> | OptionsTTLLimit<K, V, FC>
  interface Entry<V> {
    value: V
    ttl?: Milliseconds
    size?: Size
    start?: Milliseconds
  }
  type FetchArgument<K, V, FC> = unknown extends FC ? FetchOptions<K, V, FC> : FC extends undefined | void ? FetchOptionsNoContext<K, V, FC> : FetchOptionsWithContext<K, V, FC>
  type MemoArgument<K, V, FC> = unknown extends FC ? MemoOptions<K, V, FC> : FC extends undefined | void ? MemoOptionsNoContext<K, V, FC> : MemoOptionsWithContext<K, V, FC>
  /** With a context that must be given, the options cannot be left out. */
  type KeyAlone<K, FC> = unknown extends FC ? K : FC extends undefined | void ? K : never
}

/** One item, between the one used before it (older) and the one used after it (newer). */
interface Item<K, V> {
  key: K
  value: V | Background<V> | undefined
  size: number
  ttl: number
  start: number
  timer: ReturnType<typeof setTimeout> | undefined
  older: Item<K, V> | undefined
  newer: Item<K, V> | undefined
}
type Status<K, V, FC> = LRUCache.Status<K, V, FC> | undefined

const isCount = (value: unknown): value is number => typeof value === 'number' && value > 0 && Number.isFinite(value) && Math.floor(value) === value
const longest = 2 ** 31 - 1
const unref = (timer: ReturnType<typeof setTimeout>) => {
  if (typeof timer === 'object') timer.unref?.()
  return timer
}
let warned = false

export class LRUCache<K extends {}, V extends {}, FC = unknown> {
  ttl: LRUCache.Milliseconds
  ttlResolution: LRUCache.Milliseconds
  ttlAutopurge: boolean
  updateAgeOnGet: boolean
  updateAgeOnHas: boolean
  allowStale: boolean
  noDisposeOnSet: boolean
  noUpdateTTL: boolean
  maxEntrySize: LRUCache.Size
  sizeCalculation: LRUCache.SizeCalculator<K, V> | undefined
  noDeleteOnFetchRejection: boolean
  noDeleteOnStaleGet: boolean
  allowStaleOnFetchAbort: boolean
  allowStaleOnFetchRejection: boolean
  ignoreFetchAbort: boolean
  staleFetchTimeout: LRUCache.Milliseconds
  backgroundFetchSize: number
  readonly [Symbol.toStringTag]: string = 'LRUCache'

  readonly #max: number
  readonly #maxSize: number
  readonly #perf: Perf
  readonly #dispose: LRUCache.Disposer<K, V> | undefined
  readonly #onInsert: LRUCache.Inserter<K, V> | undefined
  readonly #disposeAfter: LRUCache.Disposer<K, V> | undefined
  readonly #fetchMethod: LRUCache.Fetcher<K, V, FC> | undefined
  readonly #memoMethod: LRUCache.Memoizer<K, V, FC> | undefined
  readonly #items = new Map<K, Item<K, V>>()
  #oldest: Item<K, V> | undefined
  #newest: Item<K, V> | undefined
  /** What disposeAfter still has to see. */
  #gone: [V, K, LRUCache.DisposeReason][] = []
  #total = 0
  readonly #hasSizes: boolean
  #hasTimes = false
  #now = 0

  constructor(options: LRUCache.Options<K, V, FC> | LRUCache<K, V, FC>) {
    const given = options as LRUCache.OptionsBase<K, V, FC>
    const { max = 0, maxSize = 0, maxEntrySize = 0, ttl = 0, ttlResolution = 1, staleFetchTimeout = 0, backgroundFetchSize = 1, perf, sizeCalculation, fetchMethod, memoMethod, dispose, onInsert, disposeAfter } = given
    const check = (isRight: unknown, message: string) => {
      if (!isRight) throw TypeError(message)
    }
    check(backgroundFetchSize === 0 || isCount(backgroundFetchSize), 'backgroundFetchSize must be a nonnegative integer')
    check(perf === undefined || typeof perf?.now === 'function', 'perf option must have a now() method if specified')
    check(max === 0 || isCount(max), 'max option must be a nonnegative integer')
    if (max > Number.MAX_SAFE_INTEGER) throw Error('invalid max value: ' + max)
    const entry = maxEntrySize === 0 ? maxSize : maxEntrySize
    check(!sizeCalculation || maxSize || entry, 'cannot set sizeCalculation without setting maxSize or maxEntrySize')
    check(!sizeCalculation || typeof sizeCalculation === 'function', 'sizeCalculation set to non-function')
    check(memoMethod === undefined || typeof memoMethod === 'function', 'memoMethod must be a function if defined')
    check(fetchMethod === undefined || typeof fetchMethod === 'function', 'fetchMethod must be a function if specified')
    check(staleFetchTimeout === 0 || isCount(staleFetchTimeout), 'staleFetchTimeout must be a positive integer if specified')
    check(maxSize === 0 || isCount(maxSize), 'maxSize must be a positive integer if specified')
    check(entry === 0 || isCount(entry), 'maxEntrySize must be a positive integer if specified')
    check(maxSize === 0 || entry <= maxSize, 'maxEntrySize cannot be larger than maxSize')
    check(ttl === 0 || isCount(ttl), 'ttl must be a positive integer if specified')
    check(max || ttl || maxSize, 'At least one of max, maxSize, or ttl is required')

    this.backgroundFetchSize = backgroundFetchSize
    this.#perf = perf ?? (typeof performance === 'object' ? performance : Date)
    this.#max = max
    this.#maxSize = maxSize
    this.maxEntrySize = entry
    this.#hasSizes = entry !== 0
    this.sizeCalculation = sizeCalculation
    this.#memoMethod = memoMethod
    this.#fetchMethod = fetchMethod
    this.#dispose = typeof dispose === 'function' ? dispose : undefined
    this.#onInsert = typeof onInsert === 'function' ? onInsert : undefined
    this.#disposeAfter = typeof disposeAfter === 'function' ? disposeAfter : undefined
    this.noDisposeOnSet = !!given.noDisposeOnSet
    this.noUpdateTTL = !!given.noUpdateTTL
    this.noDeleteOnFetchRejection = !!given.noDeleteOnFetchRejection
    this.allowStaleOnFetchRejection = !!given.allowStaleOnFetchRejection
    this.allowStaleOnFetchAbort = !!given.allowStaleOnFetchAbort
    this.ignoreFetchAbort = !!given.ignoreFetchAbort
    this.staleFetchTimeout = staleFetchTimeout
    this.allowStale = !!given.allowStale
    this.noDeleteOnStaleGet = !!given.noDeleteOnStaleGet
    this.updateAgeOnGet = !!given.updateAgeOnGet
    this.updateAgeOnHas = !!given.updateAgeOnHas
    this.ttlResolution = isCount(ttlResolution) || ttlResolution === 0 ? ttlResolution : 1
    this.ttlAutopurge = !!given.ttlAutopurge
    this.ttl = ttl
    this.#hasTimes = ttl !== 0

    if (this.ttlAutopurge || max || maxSize || warned) return
    warned = true
    const message = 'TTL caching without ttlAutopurge, max, or maxSize can result in unbounded memory consumption.'
    if (typeof process === 'object' && typeof process.emitWarning === 'function') process.emitWarning(message, 'UnboundedCacheWarning', 'LRU_CACHE_UNBOUNDED')
    else console.error(`[LRU_CACHE_UNBOUNDED] UnboundedCacheWarning: ${message}`)
  }
  get perf(): Perf {
    return this.#perf
  }
  get max(): LRUCache.Count {
    return this.#max
  }
  get maxSize(): LRUCache.Count {
    return this.#maxSize
  }
  get calculatedSize(): LRUCache.Size {
    return this.#total
  }
  get size(): LRUCache.Count {
    return this.#items.size
  }
  get fetchMethod(): LRUCache.Fetcher<K, V, FC> | undefined {
    return this.#fetchMethod
  }
  get memoMethod(): LRUCache.Memoizer<K, V, FC> | undefined {
    return this.#memoMethod
  }
  get dispose(): LRUCache.Disposer<K, V> | undefined {
    return this.#dispose
  }
  get onInsert(): LRUCache.Inserter<K, V> | undefined {
    return this.#onInsert
  }
  get disposeAfter(): LRUCache.Disposer<K, V> | undefined {
    return this.#disposeAfter
  }

  // ---- The time.

  /** To ask for the time is slow, so many calls together get the same one. */
  #time(): number {
    if (this.#now) return this.#now
    const now = this.#perf.now()
    if (this.ttlResolution > 0) {
      this.#now = now
      unref(
        setTimeout(() => {
          this.#now = 0
        }, this.ttlResolution),
      )
    }
    return now
  }
  #remaining(item: Item<K, V>): number {
    return item.ttl ? item.ttl - (this.#time() - item.start) : Number.POSITIVE_INFINITY
  }
  #isStale(item: Item<K, V>): boolean {
    return !!item.ttl && this.#time() - item.start > item.ttl
  }
  #setTime(item: Item<K, V>, ttl: number, start = this.#perf.now()): void {
    item.ttl = ttl
    item.start = ttl ? start : 0
    if (this.ttlAutopurge) this.#setTimer(item, ttl)
  }
  #setTimer(item: Item<K, V>, time: number): void {
    clearTimeout(item.timer)
    item.timer = undefined
    if (!time) return
    const look = () => {
      if (!this.#isStale(item)) return this.#setTimer(item, this.#remaining(item) || 1)
      item.timer = undefined
      this.#expire(item)
    }
    item.timer = unref(setTimeout(look, Math.min(time + 1, longest)))
  }
  #renew(item: Item<K, V>): void {
    if (this.#hasTimes) this.#setTime(item, item.ttl)
  }
  #writeTime(status: Status<K, V, FC>, item: Item<K, V>): void {
    if (!status || !item.ttl) return
    const now = this.#time()
    Object.assign(status, { ttl: item.ttl, start: item.start, now, remainingTTL: item.ttl - (now - item.start) })
  }
  /** Infinity for an item that does not end, and 0 for one that is not here. */
  getRemainingTTL(key: K): number {
    const item = this.#items.get(key)
    return item ? this.#remaining(item) : 0
  }

  // ---- The list.

  #isHere(item: Item<K, V> | undefined): item is Item<K, V> {
    return !!item && this.#items.get(item.key) === item
  }
  #unlink(item: Item<K, V>): void {
    const { older, newer } = item
    if (older) older.newer = newer
    else this.#oldest = newer
    if (newer) newer.older = older
    else this.#newest = older
  }
  #append(item: Item<K, V>): void {
    item.older = this.#newest
    item.newer = undefined
    if (this.#newest) this.#newest.newer = item
    else this.#oldest = item
    this.#newest = item
  }
  #use(item: Item<K, V>): void {
    if (item === this.#newest) return
    this.#unlink(item)
    this.#append(item)
  }
  /** Each item only once, also when the code of the loop changes the list. */
  *#fromNewest(allowStale = this.allowStale): Generator<Item<K, V>, void, unknown> {
    const seen = new Set<Item<K, V>>()
    let item = this.#newest
    while (this.#isHere(item)) {
      if (!seen.has(item)) {
        seen.add(item)
        if (allowStale || !this.#isStale(item)) yield item
      }
      item = item.older
    }
  }
  *#fromOldest(allowStale = this.allowStale): Generator<Item<K, V>, void, unknown> {
    const seen = new Set<Item<K, V>>()
    let item = this.#oldest
    while (this.#isHere(item)) {
      const isLast = item === this.#newest
      if (!seen.has(item)) {
        seen.add(item)
        if (allowStale || !this.#isStale(item)) yield item
      }
      const { newer }: Item<K, V> = item
      // An item that went out while it was used is followed by the one that came after it, if that one is still here.
      if (item !== this.#newest && this.#isHere(newer)) item = newer
      else if (isLast) return
      else item = this.#oldest
    }
  }
  /** Without what a fetch still did not bring. */
  *#pairs(items: Iterable<Item<K, V>>): Generator<[K, V], void, unknown> {
    for (const { key, value } of items) if (value !== undefined && !this.#isFetch(value)) yield [key, value]
  }
  entries(): Generator<[K, V], void, unknown> {
    return this.#pairs(this.#fromNewest())
  }
  rentries(): Generator<[K, V], void, unknown> {
    return this.#pairs(this.#fromOldest())
  }
  *keys(): Generator<K, void, unknown> {
    for (const [key] of this.entries()) yield key
  }
  *rkeys(): Generator<K, void, unknown> {
    for (const [key] of this.rentries()) yield key
  }
  *values(): Generator<V, void, unknown> {
    for (const [, value] of this.entries()) yield value
  }
  *rvalues(): Generator<V, void, unknown> {
    for (const [, value] of this.rentries()) yield value
  }
  [Symbol.iterator](): Generator<[K, V], void, unknown> {
    return this.entries()
  }
  #known(item: Item<K, V>): V | undefined {
    return this.#isFetch(item.value) ? item.value.__staleWhileFetching : item.value
  }
  find(fn: (v: V, k: K, self: LRUCache<K, V, FC>) => boolean, getOptions: LRUCache.GetOptions<K, V, FC> = {}): V | undefined {
    for (const item of this.#fromNewest(getOptions.allowStale)) {
      const value = this.#known(item)
      if (value !== undefined && fn(value, item.key, this)) return this.#get(item.key, getOptions)
    }
    return
  }
  forEach(fn: (v: V, k: K, self: LRUCache<K, V, FC>) => unknown, thisp: unknown = this): void {
    this.#each(this.#fromNewest(), fn, thisp)
  }
  rforEach(fn: (v: V, k: K, self: LRUCache<K, V, FC>) => unknown, thisp: unknown = this): void {
    this.#each(this.#fromOldest(), fn, thisp)
  }
  #each(items: Iterable<Item<K, V>>, fn: (v: V, k: K, self: LRUCache<K, V, FC>) => unknown, thisp: unknown): void {
    for (const item of items) {
      const value = this.#known(item)
      if (value !== undefined) fn.call(thisp, value, item.key, this)
    }
  }
  /** Takes out the items that ended. */
  purgeStale(): boolean {
    let isChanged = false
    for (const item of [...this.#fromOldest(true)]) {
      if (!this.#isHere(item) || !this.#isStale(item)) continue
      this.#expire(item)
      isChanged = true
    }
    return isChanged
  }

  // ---- To save it in another place, and to bring it back.

  info(key: K): LRUCache.Entry<V> | undefined {
    const item = this.#items.get(key)
    const value = item && this.#known(item)
    if (!item || value === undefined) return
    const entry: LRUCache.Entry<V> = { value }
    if (item.ttl) {
      entry.ttl = item.ttl - (this.#perf.now() - item.start)
      entry.start = Date.now()
    }
    if (this.#hasSizes) entry.size = item.size
    return entry
  }
  dump(): [K, LRUCache.Entry<V>][] {
    const list: [K, LRUCache.Entry<V>][] = []
    for (const item of this.#fromNewest(true)) {
      const value = this.#known(item)
      if (value === undefined) continue
      const entry: LRUCache.Entry<V> = { value }
      if (this.#hasTimes) {
        entry.ttl = item.ttl
        entry.start = Math.floor(Date.now() - (this.#perf.now() - item.start))
      }
      if (this.#hasSizes) entry.size = item.size
      list.push([item.key, entry])
    }
    return list.reverse()
  }
  load(arr: [K, LRUCache.Entry<V>][]): void {
    this.clear()
    for (const [key, entry] of arr) {
      const options = { ...entry }
      if (options.start !== undefined) options.start = this.#perf.now() - (Date.now() - options.start)
      this.#set(key, entry.value, options)
    }
  }

  // ---- To put in.

  set(k: K, v: V | undefined, setOptions: LRUCache.SetOptions<K, V, FC> = {}): this {
    const { status } = setOptions
    if (status) Object.assign(status, { op: 'set', key: k, cache: this }, v !== undefined && { value: v })
    return this.#set(k, v, setOptions)
  }
  #sizeOf(key: K, value: V | Background<V>, { size, sizeCalculation = this.sizeCalculation }: LRUCache.SetOptions<K, V, FC>): number {
    if (!this.#hasSizes) {
      if (size || sizeCalculation) throw TypeError('cannot set size without setting maxSize or maxEntrySize on cache')
      return 0
    }
    if (isCount(size)) return size
    if (this.#isFetch(value)) return this.backgroundFetchSize
    if (!sizeCalculation) throw TypeError('invalid size value (must be positive integer). When maxSize or maxEntrySize is used, sizeCalculation or size must be set.')
    if (typeof sizeCalculation !== 'function') throw TypeError('sizeCalculation must be a function')
    const result = sizeCalculation(value, key)
    if (!isCount(result)) throw TypeError('sizeCalculation return invalid (expect positive integer)')
    return result
  }
  /** The oldest ones go out until there is a place. */
  #addSize(item: Item<K, V>, size: number, status: Status<K, V, FC>): void {
    if (!this.#hasSizes) return
    this.#total -= item.size
    item.size = 0
    if (this.#maxSize) while (this.#total > this.#maxSize - size) this.#evict()
    item.size = size
    this.#total += size
    if (status) Object.assign(status, { entrySize: size, totalCalculatedSize: this.#total })
  }
  #set(key: K, value: V | Background<V> | undefined, options: LRUCache.SetOptions<K, V, FC>, from?: Background<V>): this {
    const { status, ttl = this.ttl, noDisposeOnSet = this.noDisposeOnSet } = options
    let { noUpdateTTL = this.noUpdateTTL } = options
    if (value === undefined) {
      if (status) status.set = 'deleted'
      this.delete(key)
      return this
    }
    const isFetch = this.#isFetch(value)
    if (status && !isFetch) status.value = value
    const size = this.#sizeOf(key, value, options)
    if (this.maxEntrySize && size > this.maxEntrySize) {
      this.#delete(key, 'set')
      if (status) Object.assign(status, { set: 'miss', maxEntrySizeExceeded: true })
      return this
    }
    let item = this.#items.get(key)
    let kind: LRUCache.InsertReason = 'add'
    if (!item) {
      if (this.#max && this.#items.size === this.#max) this.#evict(true)
      item = { key, value, size: 0, ttl: 0, start: 0, timer: undefined, older: undefined, newer: undefined }
      this.#items.set(key, item)
      this.#append(item)
      this.#addSize(item, size, status)
      noUpdateTTL = false
    } else {
      this.#use(item)
      const before = item.value
      const known = this.#known(item)
      kind = known === value ? 'update' : known === undefined ? 'add' : 'replace'
      if (value !== before) {
        if (this.#isFetch(before)) {
          if (before !== from) before.__abortController.abort(Error('replaced'))
          if (known === undefined) noUpdateTTL = false
        }
        if (!noDisposeOnSet && known !== undefined && known !== value) this.#tell(known, key, 'set')
        if (status && !isFetch && known !== undefined) status.oldValue = known
      }
      this.#addSize(item, size, status)
      item.value = value
    }
    if (status && (kind === 'add' || !isFetch)) status.set = kind
    if (!isFetch) this.#onInsert?.(value, key, kind)
    if (ttl !== 0) this.#hasTimes = true
    if (this.#hasTimes) {
      if (!noUpdateTTL) this.#setTime(item, ttl, options.start)
      this.#writeTime(status, item)
    }
    this.#tellAfter()
    return this
  }

  // ---- To take out.

  #tell(value: V, key: K, reason: LRUCache.DisposeReason): void {
    this.#dispose?.(value, key, reason)
    if (this.#disposeAfter) this.#gone.push([value, key, reason])
  }
  /** When the cache is ready again, so the function can change it. */
  #tellAfter(): void {
    for (let one = this.#gone.shift(); one; one = this.#gone.shift()) this.#disposeAfter?.(...one)
  }
  #leave(item: Item<K, V>, reason: LRUCache.DisposeReason, why: string): void {
    const known = this.#known(item)
    if (this.#isFetch(item.value)) item.value.__abortController.abort(Error(why))
    if (known !== undefined) this.#tell(known, item.key, reason)
  }
  #remove(item: Item<K, V>): void {
    clearTimeout(item.timer)
    item.timer = undefined
    this.#total -= item.size
    this.#items.delete(item.key)
    this.#unlink(item)
  }
  #evict(isReplaced = false): void {
    const item = this.#oldest as Item<K, V>
    this.#leave(item, 'evict', 'evicted')
    this.#remove(item)
    // null: another item has its place, so a fetch that ends later does not come back.
    item.value = (isReplaced ? null : undefined) as undefined
  }
  /** Takes out the oldest one, and gives its value. */
  pop(): V | undefined {
    try {
      while (this.#oldest) {
        const value = this.#known(this.#oldest)
        this.#evict()
        if (value !== undefined) return value
      }
      return
    } finally {
      this.#tellAfter()
    }
  }
  #expire(item: Item<K, V>): void {
    const { key, value } = item
    if (!this.#isFetch(value)) {
      this.#delete(key, 'expire')
      return
    }
    // The fetch goes on. Only the old value ends.
    const old = value.__staleWhileFetching as V
    value.__staleWhileFetching = undefined
    this.#setTime(item, 0)
    this.#dispose?.(old, key, 'expire')
    this.#disposeAfter?.(old, key, 'expire')
  }
  delete(k: K): boolean {
    return this.#delete(k, 'delete')
  }
  #delete(key: K, reason: LRUCache.DisposeReason): boolean {
    const item = this.#items.get(key)
    if (item) {
      this.#leave(item, reason, 'deleted')
      if (this.#isHere(item)) this.#remove(item)
      item.value = undefined
    }
    this.#tellAfter()
    return !!item
  }
  clear(): void {
    const items = [...this.#fromOldest(true)]
    for (const item of items) this.#leave(item, 'delete', 'deleted')
    for (const item of this.#items.values()) {
      clearTimeout(item.timer)
      item.value = undefined
    }
    this.#items.clear()
    this.#oldest = undefined
    this.#newest = undefined
    this.#total = 0
    this.#tellAfter()
  }

  // ---- To read.

  has(k: K, hasOptions: LRUCache.HasOptions<K, V, FC> = {}): boolean {
    const { status, updateAgeOnHas = this.updateAgeOnHas } = hasOptions
    if (status) Object.assign(status, { op: 'has', key: k, cache: this })
    const item = this.#items.get(k)
    if (item && this.#known(item) === undefined) return false
    const isHit = !!item && !this.#isStale(item)
    if (isHit && updateAgeOnHas) this.#renew(item)
    if (status) {
      status.has = isHit ? 'hit' : item ? 'stale' : 'miss'
      if (item) this.#writeTime(status, item)
    }
    return isHit
  }
  /** Without a change in the order. */
  peek(k: K, peekOptions: LRUCache.PeekOptions<K, V, FC> = {}): V | undefined {
    const { status, allowStale = this.allowStale } = peekOptions
    if (status) Object.assign(status, { op: 'peek', key: k, cache: this })
    const item = this.#items.get(k)
    const isOut = !!item && !allowStale && this.#isStale(item)
    const value = item && !isOut ? this.#known(item) : undefined
    if (status) Object.assign(status, { peek: isOut ? 'stale' : value === undefined ? 'miss' : 'hit' }, value !== undefined && { value })
    return value
  }
  get(k: K, getOptions: LRUCache.GetOptions<K, V, FC> = {}): V | undefined {
    const { status } = getOptions
    if (status) Object.assign(status, { op: 'get', key: k, cache: this })
    const value = this.#get(k, getOptions)
    if (status && value !== undefined) status.value = value
    return value
  }
  #get(key: K, options: LRUCache.GetOptions<K, V, FC>): V | undefined {
    const { status, allowStale = this.allowStale, updateAgeOnGet = this.updateAgeOnGet, noDeleteOnStaleGet = this.noDeleteOnStaleGet } = options
    const item = this.#items.get(key)
    if (!item) {
      if (status) status.get = 'miss'
      return
    }
    const value = this.#known(item)
    const isFetch = this.#isFetch(item.value)
    this.#writeTime(status, item)
    if (this.#isStale(item)) {
      if (!isFetch && !noDeleteOnStaleGet) this.#delete(key, 'expire')
      const isGiven = allowStale && value !== undefined
      if (status) Object.assign(status, { get: isFetch ? 'stale-fetching' : 'stale' }, isGiven && { returnedStale: true })
      return isGiven ? value : undefined
    }
    if (status) status.get = isFetch ? 'fetching' : 'hit'
    this.#use(item)
    if (updateAgeOnGet) this.#renew(item)
    return value
  }

  // ---- To read, and to make it when it is not here.

  memo(k: K, memoOptions: LRUCache.MemoArgument<K, V, FC>): V
  memo(k: LRUCache.KeyAlone<K, FC>, memoOptions?: LRUCache.MemoArgument<K, V, FC>): V
  memo(k: K, memoOptions: LRUCache.MemoOptions<K, V, FC> = {}): V {
    const { context, forceRefresh, ...options } = memoOptions
    const { status } = options
    if (status) Object.assign(status, { op: 'memo', key: k, cache: this }, context !== undefined && { context })
    if (!this.#memoMethod) throw Error('no memoMethod provided to constructor')
    if (status && forceRefresh) status.forceRefresh = true
    const { status: _status, ...rest } = options
    const old = this.#get(k, rest)
    const isHit = !forceRefresh && old !== undefined
    if (status) status.memo = isHit ? 'hit' : 'miss'
    const value = isHit ? old : this.#memoMethod(k, old, { options: rest, context: context as FC })
    if (status) status.value = value
    if (!isHit) this.#set(k, value, rest)
    return value
  }
  #isFetch(value: unknown): value is Background<V> {
    return !!this.#fetchMethod && value instanceof Promise && Object.hasOwn(value, '__staleWhileFetching')
  }
  async fetch(k: K, fetchOptions: LRUCache.FetchArgument<K, V, FC>): Promise<undefined | V>
  async fetch(k: LRUCache.KeyAlone<K, FC>, fetchOptions?: LRUCache.FetchArgument<K, V, FC>): Promise<undefined | V>
  async fetch(k: K, fetchOptions: LRUCache.FetchOptions<K, V, FC> = {}): Promise<undefined | V> {
    const { context, forceRefresh = false, signal, status } = fetchOptions
    if (status) Object.assign(status, { op: 'fetch', key: k, cache: this }, context !== undefined && { context }, forceRefresh && { forceRefresh })
    const { allowStale = this.allowStale, updateAgeOnGet = this.updateAgeOnGet, noDeleteOnStaleGet = this.noDeleteOnStaleGet } = fetchOptions
    if (!this.#fetchMethod) {
      if (status) status.fetch = 'get'
      return this.#get(k, { allowStale, updateAgeOnGet, noDeleteOnStaleGet, status })
    }
    const {
      ttl = this.ttl,
      noDisposeOnSet = this.noDisposeOnSet,
      size = 0,
      sizeCalculation = this.sizeCalculation,
      noUpdateTTL = this.noUpdateTTL,
      noDeleteOnFetchRejection = this.noDeleteOnFetchRejection,
      allowStaleOnFetchRejection = this.allowStaleOnFetchRejection,
      ignoreFetchAbort = this.ignoreFetchAbort,
      allowStaleOnFetchAbort = this.allowStaleOnFetchAbort,
      staleFetchTimeout = this.staleFetchTimeout,
    } = fetchOptions
    const options = { allowStale, updateAgeOnGet, noDeleteOnStaleGet, ttl, noDisposeOnSet, size, sizeCalculation, noUpdateTTL, noDeleteOnFetchRejection, allowStaleOnFetchRejection, allowStaleOnFetchAbort, ignoreFetchAbort, staleFetchTimeout, status, signal }

    const item = this.#items.get(k)
    const value = item?.value
    const isRunning = this.#isFetch(value)
    const isStale = !!item && !isRunning && this.#isStale(item)
    if (item && !isRunning && !forceRefresh && !isStale) {
      if (status) status.fetch = 'hit'
      this.#use(item)
      if (updateAgeOnGet) this.#renew(item)
      this.#writeTime(status, item)
      return value
    }
    const job = isRunning ? value : this.#start(k, item, options, context as FC)
    const old = allowStale ? job.__staleWhileFetching : undefined
    if (status) {
      status.fetch = isRunning ? 'inflight' : !item ? 'miss' : isStale ? 'stale' : 'refresh'
      if (old !== undefined && (isRunning || isStale)) status.returnedStale = true
    }
    if (item && old !== undefined) return old
    job.__returned = job
    return job
  }
  #start(key: K, found: Item<K, V> | undefined, options: LRUCache.FetchOptions<K, V, FC>, context: FC): Background<V> {
    const { signal, status, ignoreFetchAbort, allowStaleOnFetchAbort, staleFetchTimeout } = options
    const old = found?.value as V | undefined
    const controller = new AbortController()
    const inner = controller.signal
    let item = found
    let isLate = false
    let timer: ReturnType<typeof setTimeout> | undefined
    const follow = () => controller.abort(signal?.reason)
    let onAbort = () => {}
    const stop = () => {
      signal?.removeEventListener('abort', follow)
      inner.removeEventListener('abort', onAbort)
    }
    if (signal?.aborted) follow()
    else signal?.addEventListener('abort', follow)
    /** The place still waits for this fetch. */
    const isMine = () => !!item && item.value === job
    const goBack = (isKept: boolean | undefined) => {
      if (!isMine()) return
      if (isKept) (item as Item<K, V>).value = job.__staleWhileFetching
      else this.#delete(key, 'fetch')
    }

    const fail = (error: unknown, proceed: boolean): V | undefined => {
      const isStaleOnAbort = inner.aborted && !!allowStaleOnFetchAbort
      const isGiven = isStaleOnAbort || options.allowStaleOnFetchRejection
      const last = job.__staleWhileFetching
      const isKept = (isGiven || options.noDeleteOnFetchRejection) && (last !== undefined || (proceed && isStaleOnAbort))
      // After an abort that gives the old value, the fetch can still end well.
      if (!isKept || !isStaleOnAbort) goBack(isKept)
      if (!isGiven) {
        if (job.__returned === job) throw error
        return
      }
      if (status && last !== undefined) status.returnedStale = true
      return last
    }
    /** isAfter: the answer was already given, and this one is only for the cache. */
    const finish = (value: V | undefined, isAfter = false): V | undefined => {
      if (isLate && !isAfter) {
        if (status) Object.assign(status, { fetchTimedOut: true, returnedStale: true })
        return job.__staleWhileFetching
      }
      stop()
      const isAborted = inner.aborted && !isAfter
      const isIgnored = !!ignoreFetchAbort && value !== undefined
      if (status) Object.assign(status, isAborted ? { fetchAborted: true, fetchError: inner.reason, ...(isIgnored && { fetchAbortIgnored: true }) } : { fetchResolved: true })
      if (isAborted && !isIgnored) return fail(inner.reason, !!ignoreFetchAbort || !!(allowStaleOnFetchAbort && value !== undefined))
      if (isMine() || (item?.value === undefined && isIgnored && isAfter)) {
        if (value === undefined) goBack(job.__staleWhileFetching !== undefined)
        else {
          if (status) status.fetchUpdated = true
          this.#set(key, value, options, job)
        }
      }
      return value
    }
    const failAfter = () => {
      stop()
      goBack((options.noDeleteOnFetchRejection || options.allowStaleOnFetchRejection) && job.__staleWhileFetching !== undefined)
    }

    if (status) status.fetchDispatched = true
    const promise = new Promise<V | undefined>((resolve, reject) => {
      let done: (value: V | undefined) => unknown = resolve
      let failed: (error: unknown) => unknown = reject
      const answerNow = () => {
        resolve(undefined)
        done = (value) => finish(value, true)
        failed = failAfter
      }
      const result = this.#fetchMethod?.(key, old, { signal: inner, options, context })
      if (staleFetchTimeout && old !== undefined && result instanceof Promise) {
        timer = unref(
          setTimeout(() => {
            isLate = true
            answerNow()
          }, staleFetchTimeout),
        )
      }
      onAbort = () => {
        stop()
        if (isLate || (ignoreFetchAbort && !allowStaleOnFetchAbort)) return
        clearTimeout(timer)
        if (allowStaleOnFetchAbort) answerNow()
        else resolve(undefined)
      }
      inner.addEventListener('abort', onAbort)
      if (inner.aborted) onAbort()
      if (result instanceof Promise) {
        result.then(
          (value) => {
            clearTimeout(timer)
            done(value as V | undefined)
          },
          (error) => {
            clearTimeout(timer)
            failed(error)
          },
        )
      } else if (done === resolve) resolve(result as V | undefined)
      // The variable job is not ready yet.
      else queueMicrotask(() => done(result as V | undefined))
    }).then(
      (value) => finish(value),
      (error) => {
        stop()
        if (status) Object.assign(status, { fetchRejected: true, fetchError: error })
        return fail(error, false)
      },
    )
    const job: Background<V> = Object.assign(promise, { __abortController: controller, __staleWhileFetching: old, __returned: undefined })
    if (item) item.value = job
    else {
      this.#set(key, job, { ...options, status: undefined, ttl: 0 })
      item = this.#items.get(key)
    }
    return job
  }
  /** An error in place of undefined. */
  forceFetch(k: K, fetchOptions: LRUCache.FetchArgument<K, V, FC>): Promise<V>
  forceFetch(k: LRUCache.KeyAlone<K, FC>, fetchOptions?: LRUCache.FetchArgument<K, V, FC>): Promise<V>
  async forceFetch(k: K, fetchOptions?: LRUCache.FetchOptions<K, V, FC>): Promise<V> {
    const value = await this.fetch(k, fetchOptions as LRUCache.FetchArgument<K, V, FC>)
    if (value === undefined) throw Error('fetch() returned undefined')
    return value
  }
}
export default LRUCache
