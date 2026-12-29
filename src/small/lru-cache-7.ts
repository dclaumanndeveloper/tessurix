// The version 7 of lru-cache: the same class, that also accepts the names of the version 6.
import { LRUCache as Base } from './lru-cache.js'

type Old<K, V> = { maxAge?: number; stale?: boolean; length?: Base.SizeCalculator<K, V> }

class LRUCache<K extends {}, V extends {}, FC = unknown> extends Base<K, V, FC> {
  constructor(options: Base.Options<K, V, FC> | (Base.OptionsBase<K, V, FC> & Old<K, V>)) {
    const { maxAge, stale, length, ...rest } = options as Base.OptionsBase<K, V, FC> & Old<K, V>
    if (rest.maxSize && rest.maxEntrySize) rest.maxEntrySize = Math.min(rest.maxSize, rest.maxEntrySize)
    super({ ...rest, ttl: rest.ttl ?? maxAge, allowStale: rest.allowStale ?? stale, sizeCalculation: rest.sizeCalculation ?? length } as Base.Options<K, V, FC>)
  }
  get length(): number {
    return this.size
  }
  del(key: K): boolean {
    return this.delete(key)
  }
  prune(): boolean {
    return this.purgeStale()
  }
  reset(): void {
    this.clear()
  }
}
declare namespace LRUCache {
  type Options<K, V> = Base.Options<K, V, unknown>
  type Fetcher<K, V> = Base.Fetcher<K, V>
  type Entry<V> = Base.Entry<V>
}
export { LRUCache }
export default LRUCache
