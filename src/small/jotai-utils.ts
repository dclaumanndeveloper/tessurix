/** Atoms for common needs, as in `jotai/utils`: kept in the browser, with a start value to go back to, parts of a list. */
import { type Atom, atom, type Getter, isPromiseLike, type PrimitiveAtom, type WritableAtom } from './jotai.js'

// biome-ignore lint/suspicious/noExplicitAny: the values are of any type
type Any = any
type Reader<Value, Args extends unknown[], Result> = WritableAtom<Value, Args, Result>['read']
type Writer<Value, Args extends unknown[], Result> = WritableAtom<Value, Args, Result>['write']

/** Puts back the first value: `set(name, RESET)`. */
export const RESET: unique symbol = /* @__PURE__ */ Symbol('RESET')
type Reset = typeof RESET
type SetWithReset<Value> = Value | Reset | ((prev: Value) => Value | Reset)
const next = (update: Any, old: () => Any) => (typeof update === 'function' ? update(old()) : update)

const made = /* @__PURE__ */ new WeakMap()
/** The same keys give the same result. */
function once<T>(make: () => T, ...keys: object[]): T {
  let level: WeakMap<object, Any> = made
  for (const [at, key] of keys.entries()) {
    if (!level.has(key)) level.set(key, at === keys.length - 1 ? make() : new WeakMap())
    level = level.get(key)
  }
  return level as T
}

export function atomWithReset<Value>(initialValue: Value): WritableAtom<Value, [SetWithReset<Value>], void> & { init: Value } {
  const result: Any = atom(initialValue, (get, set, update: Any) => {
    const value = next(update, () => get(result))
    set(result, value === RESET ? initialValue : value)
  })
  return result
}
export function atomWithReducer<Value, Action>(initialValue: Value, reducer: (value: Value, action?: Action) => Value): WritableAtom<Value, [Action?], void>
export function atomWithReducer<Value, Action>(initialValue: Value, reducer: (value: Value, action: Action) => Value): WritableAtom<Value, [Action], void>
export function atomWithReducer(initialValue: Any, reducer: Any): Any {
  return atom(initialValue, function (this: Any, get: Any, set: Any, action: Any) {
    set(this, reducer(get(this), action))
  })
}
export function atomWithDefault<Value>(getDefault: Reader<Value, [SetWithReset<Value>], void>): WritableAtom<Value, [SetWithReset<Value>], void> {
  const empty = Symbol()
  const written = atom<Any>(empty)
  const result: Any = atom(
    (get, options: Any) => {
      const value = get(written)
      return value === empty ? getDefault(get, options) : value
    },
    (get, set, update: Any) => {
      const value = next(update, () => get(result))
      // As a function, the value would be called.
      set(written, value === RESET ? empty : () => value)
    },
  )
  return result
}
export function atomWithLazy<Value>(makeInitial: () => Value): PrimitiveAtom<Value> {
  return Object.defineProperty(atom<Any>(), 'init', { get: () => makeInitial() })
}
export function atomWithRefresh<Value, Args extends unknown[], Result>(read: Reader<Value, Args, Result>, write: Writer<Value, Args, Result>): WritableAtom<Value, Args | [], Result | void>
export function atomWithRefresh<Value>(read: Reader<Value, [], void>): WritableAtom<Value, [], void>
export function atomWithRefresh(read: Any, write?: Any): Any {
  const times = atom(0)
  return atom(
    (get, options) => {
      get(times)
      return read(get, options)
    },
    (get, set, ...args: Any[]) => {
      if (!args.length) return set(times, (old) => old + 1)
      if (!write) throw new Error('refresh must be called without arguments')
      return write(get, set, ...args)
    },
  )
}

export function selectAtom<Value, Slice>(anAtom: Atom<Value>, selector: (value: Value, prevSlice?: Slice) => Slice, equalityFn: (a: Slice, b: Slice) => boolean = Object.is): Atom<Slice> {
  return once(
    () => {
      const empty = Symbol()
      const result: Any = atom((get) => {
        const old: Any = get(result)
        const value = get(anAtom)
        if (old === empty) return selector(value)
        const slice = selector(value, old)
        return equalityFn(old, slice) ? old : slice
      })
      // With it the atom can read its own last value.
      result.init = empty
      return result
    },
    anAtom,
    selector,
    equalityFn,
  )
}

function deepFreeze(value: Any, seen: WeakSet<object> = new WeakSet()): Any {
  if (typeof value !== 'object' || value === null || ArrayBuffer.isView(value) || seen.has(value)) return value
  seen.add(value)
  Object.freeze(value)
  for (const key of Object.getOwnPropertyNames(value)) deepFreeze(value[key], seen)
  return value
}
const frozen = /* @__PURE__ */ new WeakSet()
export function freezeAtom<AtomType extends Atom<unknown>>(anAtom: AtomType): AtomType {
  if (frozen.has(anAtom)) return anAtom
  frozen.add(anAtom)
  const target: Any = anAtom
  const { read, write } = target
  target.read = function (get: Any, options: Any) {
    return deepFreeze(read.call(this, get, options))
  }
  if ('write' in target)
    target.write = function (get: Any, set: Any, ...args: Any[]) {
      return write.call(this, get, (one: Any, ...values: Any[]) => set(one, ...(one === target ? [deepFreeze(values[0]), ...values.slice(1)] : values)), ...args)
    }
  return anAtom
}
/** @deprecated The name is `freezeAtom(createAtom())`. */
export function freezeAtomCreator<Create extends (...args: Any[]) => Atom<unknown>>(create: Create): Create {
  return ((...args: Any[]) => freezeAtom(create(...args))) as Create
}

type SplitAtomAction<Item> =
  | { type: 'remove'; atom: PrimitiveAtom<Item> }
  | { type: 'insert'; value: Item; before?: PrimitiveAtom<Item> }
  | { type: 'move'; atom: PrimitiveAtom<Item>; before?: PrimitiveAtom<Item> }
type Parts = { list: Any[]; atoms: Any[]; keys: Any[] }
const noKey = {}
export function splitAtom<Item, Key>(arrAtom: WritableAtom<Item[], [Item[]], void>, keyExtractor?: (item: Item) => Key): WritableAtom<PrimitiveAtom<Item>[], [SplitAtomAction<Item>], void>
export function splitAtom<Item, Key>(arrAtom: Atom<Item[]>, keyExtractor?: (item: Item) => Key): Atom<Atom<Item>[]>
export function splitAtom(arrAtom: Any, keyExtractor?: Any): Any {
  return once(
    () => {
      const known = new WeakMap<Any[], Parts>()
      const isWritable = !!arrAtom.write
      function partsOf(list: Any[], before?: Any[]): Parts {
        const found = known.get(list)
        if (found) return found
        const old = before && known.get(before)
        const keys: Any[] = list.map(keyExtractor ? (item) => keyExtractor(item) : (_, at) => at)
        const isSame = old?.keys.length === keys.length && old.keys.every((key, at) => key === keys[at])
        const parts = isSame && old ? old : { list, keys, atoms: keys.map((key) => old?.atoms[old.keys.indexOf(key)] ?? partOf(list, key)) }
        known.set(list, parts)
        return parts
      }
      const placeOf = (get: Getter, key: Any): [list: Any[], at: number] => {
        const old: Any = get(all)
        const list: Any[] = get(arrAtom)
        const at = partsOf(list, old?.list).keys.indexOf(key)
        return [list, at < list.length ? at : -1]
      }
      function partOf(first: Any[], key: Any): Any {
        const read = (get: Getter) => {
          const [list, at] = placeOf(get, key)
          if (at >= 0) return list[at]
          // The last value, for a component that is leaving the page.
          const last = first[partsOf(first).keys.indexOf(key)]
          if (last) return last
          throw new Error('splitAtom: index out of bounds for read')
        }
        if (!isWritable) return atom(read)
        return atom(read, (get, set, update: Any) => {
          const [list, at] = placeOf(get, key)
          if (at < 0) throw new Error('splitAtom: index out of bounds for write')
          const value = next(update, () => list[at])
          if (!Object.is(list[at], value)) set(arrAtom, [...list.slice(0, at), value, ...list.slice(at + 1)])
        })
      }
      const all: Any = atom((get) => {
        const old: Any = get(all)
        return partsOf(get(arrAtom as Any), old?.list)
      })
      all.init = undefined
      const read = (get: Getter) => get(all as Atom<Parts>).atoms
      if (!isWritable) return atom(read)
      return atom(read, (get, set, action: Any) => {
        const { atoms } = get(all as Atom<Parts>)
        const from = action.type === 'insert' ? 0 : atoms.indexOf(action.atom)
        const to = action.type === 'remove' ? 0 : action.before ? atoms.indexOf(action.before) : atoms.length
        if (from < 0 || to < 0 || !/^(remove|insert|move)$/.test(action.type)) return
        const list = [...get(arrAtom as Atom<Any[]>)]
        const [item] = action.type === 'insert' ? [action.value] : list.splice(from, 1)
        if (action.type !== 'remove') list.splice(action.type === 'move' && from < to ? to - 1 : to, 0, item)
        set(arrAtom, list)
      })
    },
    arrAtom,
    keyExtractor || noKey,
  )
}

type Subscribe<Value> = (key: string, callback: (value: Value) => void, initialValue: Value) => (() => void) | undefined
type StringSubscribe = (key: string, callback: (value: string | null) => void) => (() => void) | undefined
export interface AsyncStorage<Value> {
  getItem: (key: string, initialValue: Value) => PromiseLike<Value>
  setItem: (key: string, newValue: Value) => PromiseLike<void>
  removeItem: (key: string) => PromiseLike<void>
  subscribe?: Subscribe<Value>
}
export interface SyncStorage<Value> {
  getItem: (key: string, initialValue: Value) => Value
  setItem: (key: string, newValue: Value) => void
  removeItem: (key: string) => void
  subscribe?: Subscribe<Value>
}
export interface AsyncStringStorage {
  getItem: (key: string) => PromiseLike<string | null>
  setItem: (key: string, newValue: string) => PromiseLike<void>
  removeItem: (key: string) => PromiseLike<void>
  subscribe?: StringSubscribe
}
export interface SyncStringStorage {
  getItem: (key: string) => string | null
  setItem: (key: string, newValue: string) => void
  removeItem: (key: string) => void
  subscribe?: StringSubscribe
}
export function unstable_withStorageValidator<Value>(validator: (value: unknown) => value is Value): {
  (storage: AsyncStorage<unknown>): AsyncStorage<Value>
  (storage: SyncStorage<unknown>): SyncStorage<Value>
}
export function unstable_withStorageValidator(validator: Any): Any {
  return (storage: Any) => ({
    ...storage,
    getItem(key: string, initialValue: Any) {
      const check = (value: Any) => (validator(value) ? value : initialValue)
      const value = storage.getItem(key, initialValue)
      return isPromiseLike(value) ? value.then(check) : check(value)
    },
  })
}
type JsonStorageOptions = {
  reviver?: (key: string, value: unknown) => unknown
  replacer?: (key: string, value: unknown) => unknown
}
function localStore(): Any {
  try {
    return window.localStorage
  } catch {
    return undefined
  }
}
export function createJSONStorage<Value>(): SyncStorage<Value>
export function createJSONStorage<Value>(getStringStorage: () => AsyncStringStorage, options?: JsonStorageOptions): AsyncStorage<Value>
export function createJSONStorage<Value>(getStringStorage: () => SyncStringStorage, options?: JsonStorageOptions): SyncStorage<Value>
export function createJSONStorage(getStore: () => Any = localStore, options?: JsonStorageOptions): Any {
  const { reviver, replacer } = options ?? {}
  let lastText: string | undefined
  let lastValue: Any
  const storage: Any = {
    getItem(key: string, initialValue: Any) {
      const parse = (value: string | null) => {
        const text = value || ''
        // The same text gives the same object.
        if (lastText !== text) {
          try {
            lastValue = JSON.parse(text, reviver as Any)
          } catch {
            return initialValue
          }
          lastText = text
        }
        return lastValue
      }
      const text = getStore()?.getItem(key) ?? null
      return isPromiseLike(text) ? text.then(parse) : parse(text)
    },
    setItem: (key: string, value: Any) => getStore()?.setItem(key, JSON.stringify(value, replacer as Any)),
    removeItem: (key: string) => getStore()?.removeItem(key),
  }
  let subscribe: Any
  try {
    subscribe = getStore()?.subscribe
  } catch {
    // Without it, only this page sees the changes.
  }
  if (!subscribe && typeof window !== 'undefined' && typeof window.addEventListener === 'function' && window.Storage)
    subscribe = (key: string, call: (value: string | null) => void) => {
      if (!(getStore() instanceof window.Storage)) return () => {}
      const listen = (event: StorageEvent) => {
        if (event.storageArea === getStore() && event.key === key) call(event.newValue)
      }
      window.addEventListener('storage', listen)
      return () => window.removeEventListener('storage', listen)
    }
  if (subscribe)
    storage.subscribe = (key: string, call: (value: Any) => void, initialValue: Any) =>
      subscribe(key, (text: string | null) => {
        let value = initialValue
        try {
          value = JSON.parse(text || '', reviver as Any)
        } catch {
          // The first value.
        }
        call(value)
      })
  return storage
}
let localJson: SyncStorage<Any> | undefined
export function atomWithStorage<Value>(key: string, initialValue: Value, storage: AsyncStorage<Value>, options?: { getOnInit?: boolean }): WritableAtom<Value | Promise<Value>, [SetWithReset<Value | Promise<Value>>], Promise<void>>
export function atomWithStorage<Value>(key: string, initialValue: Value, storage?: SyncStorage<Value>, options?: { getOnInit?: boolean }): WritableAtom<Value, [SetWithReset<Value>], void>
export function atomWithStorage(key: string, initialValue: Any, given?: Any, options?: { getOnInit?: boolean }): Any {
  localJson ??= createJSONStorage<Any>()
  const storage = given ?? localJson
  const base: Any = atom(options?.getOnInit ? storage.getItem(key, initialValue) : initialValue)
  base.onMount = (set: Any) => {
    set(storage.getItem(key, initialValue))
    return storage.subscribe?.(key, set, initialValue)
  }
  return atom(
    (get) => get(base),
    (get, set, update: Any) => {
      const value = next(update, () => get(base))
      if (value === RESET) {
        set(base, initialValue)
        return storage.removeItem(key)
      }
      const save = (value: Any) => {
        set(base, value)
        return storage.setItem(key, value)
      }
      return isPromiseLike(value) ? value.then(save) : save(value)
    },
  )
}

type Observer<T> = { next: (value: T) => void; error: (error: unknown) => void; complete: () => void }
type Subscription = { unsubscribe: () => void }
type Subscribable<T> =
  | { subscribe(observer: Observer<T>): Subscription }
  | { subscribe(observer: Partial<Observer<T>>): Subscription }
  | { subscribe(observer: Partial<Observer<T>>): Subscription; subscribe(next: (value: T) => void): Subscription }
type ObservableLike<T> = Subscribable<T> | { [key: PropertyKey]: () => Subscribable<T> }
type SubjectLike<T> = ObservableLike<T> & Observer<T>
type ObservableOptions<Data> = { initialValue?: Data | (() => Data); unstable_timeout?: number }
type WithInitial<Data> = { initialValue: Data | (() => Data); unstable_timeout?: number }
type Result = { value: Any } | { error: unknown }
export function atomWithObservable<Data>(getObservable: (get: Getter) => SubjectLike<Data>, options: WithInitial<Data>): WritableAtom<Data, [Data], void>
export function atomWithObservable<Data>(getObservable: (get: Getter) => SubjectLike<Data>, options?: ObservableOptions<Data>): WritableAtom<Data | Promise<Data>, [Data], void>
export function atomWithObservable<Data>(getObservable: (get: Getter) => ObservableLike<Data>, options: WithInitial<Data>): Atom<Data>
export function atomWithObservable<Data>(getObservable: (get: Getter) => ObservableLike<Data>, options?: ObservableOptions<Data>): Atom<Data | Promise<Data>>
export function atomWithObservable(getObservable: (get: Getter) => Any, options?: ObservableOptions<Any>): Any {
  const wait = options?.unstable_timeout
  const open = (result: Result) => {
    if ('error' in result) throw result.error
    return result.value
  }
  const source = atom((get) => {
    const observable = getObservable(get)
    const from = observable[(Symbol as Any).observable ?? 'undefined']?.() || observable
    let resolve: ((result: Result) => void) | undefined
    let set: ((result: Result) => void) | undefined
    let last: Result | undefined
    let subscription: Subscription | undefined
    let timer: ReturnType<typeof setTimeout> | undefined
    const pending = () =>
      new Promise<Result>((done) => {
        resolve = done
      })
    const first = options && 'initialValue' in options ? { value: next(options.initialValue, () => undefined) } : pending()
    const listen = (result: Result) => {
      last = result
      resolve?.(result)
      set?.(result)
    }
    const stop = () => {
      subscription?.unsubscribe()
      subscription = undefined
    }
    const start = () => {
      if (subscription) {
        clearTimeout(timer)
        subscription.unsubscribe()
      }
      subscription = from.subscribe({ next: (value: Any) => listen({ value }), error: (error: unknown) => listen({ error }), complete: () => {} })
      if (!set && wait) timer = setTimeout(stop, wait)
    }
    start()
    const result: Any = atom<Any>(last || first)
    result.onMount = (update: Any) => {
      set = update
      if (last) update(last)
      if (subscription) clearTimeout(timer)
      else start()
      return () => {
        set = undefined
        if (wait) timer = setTimeout(stop, wait)
        else stop()
      }
    }
    return { result, observable, pending, start, isMounted: () => !!set }
  })
  return atom(
    (get) => {
      const result: Any = get(get(source).result)
      return isPromiseLike(result) ? result.then(open) : open(result)
    },
    (get, set, value: Any) => {
      const { result, observable, pending, start, isMounted } = get(source)
      if (!('next' in observable)) throw new Error('observable is not subject')
      if (!isMounted()) {
        set(result, pending())
        start()
      }
      observable.next(value)
    },
  )
}

const nothing = () => undefined
/** The value of a promise when it comes, and the one of `fallback` until then. */
export function unwrap<Value, Args extends unknown[], Result>(anAtom: WritableAtom<Value, Args, Result>): WritableAtom<Awaited<Value> | undefined, Args, Result>
export function unwrap<Value, Args extends unknown[], Result, PendingValue>(anAtom: WritableAtom<Value, Args, Result>, fallback: (prev?: Awaited<Value>) => PendingValue): WritableAtom<Awaited<Value> | PendingValue, Args, Result>
export function unwrap<Value>(anAtom: Atom<Value>): Atom<Awaited<Value> | undefined>
export function unwrap<Value, PendingValue>(anAtom: Atom<Value>, fallback: (prev?: Awaited<Value>) => PendingValue): Atom<Awaited<Value> | PendingValue>
export function unwrap(anAtom: Any, fallback: Any = nothing): Any {
  return once(
    () => {
      type Seen = { promise?: Any; value?: Any; error?: unknown; pending?: Any }
      const settled = new WeakMap<Any, { value: Any } | { error: unknown }>()
      const times = atom(0)
      const refresh: Any = atom([])
      refresh.INTERNAL_onInit = (store: Any) => store.set(refresh, [() => store.set(times, (old: number) => old + 1)])
      const base: Any = atom((get): Seen => {
        get(times)
        let old: Seen | undefined
        try {
          old = get(base) as Seen | undefined
        } catch {
          // An error from before does not matter now.
        }
        const promise: Any = get(anAtom)
        if (!isPromiseLike(promise)) return { value: promise }
        if (promise !== old?.promise) {
          const end = (result: { value: Any } | { error: unknown }) => {
            settled.set(promise, result)
            ;(get(refresh) as Any)[0]()
          }
          promise.then(
            (value) => end({ value }),
            (error) => end({ error }),
          )
        }
        const result = settled.get(promise)
        const last = old && 'value' in old ? { value: old.value } : {}
        if (!result) return { promise, pending: fallback(...('value' in last ? [last.value] : [])), ...last }
        if (!('error' in result)) return { promise, ...result }
        return old && 'error' in old && old.promise === promise ? old : { promise, ...last, ...result }
      })
      base.init = undefined
      return atom(
        (get) => {
          const seen = get(base) as Seen
          if ('error' in seen) throw seen.error
          return 'pending' in seen ? seen.pending : seen.value
        },
        (_, set, ...args: Any[]) => set(anAtom, ...args),
      )
    },
    anAtom,
    fallback,
  )
}

export type Loadable<Value> = { state: 'loading' } | { state: 'hasError'; error: unknown } | { state: 'hasData'; data: Awaited<Value> }
const loading: Loadable<Any> = { state: 'loading' }
/** The promise as an object, for a component that does not want to suspend. In jotai until version 2. */
export function loadable<Value>(anAtom: Atom<Value>): Atom<Loadable<Value>> {
  return once(() => {
    const value = unwrap(anAtom, () => loading)
    return atom((get): Loadable<Any> => {
      try {
        const data: Any = get(value)
        return data === loading ? data : { state: 'hasData', data }
      } catch (error) {
        return { state: 'hasError', error }
      }
    })
  }, anAtom)
}

type FamilyEvent<Param, AtomType> = { type: 'CREATE' | 'REMOVE'; param: Param; atom: AtomType }
export interface AtomFamily<Param, AtomType> {
  (param: Param): AtomType
  getParams(): Iterable<Param>
  remove(param: Param): void
  setShouldRemove(shouldRemove: ((createdAt: number, param: Param) => boolean) | null): void
  unstable_listen(callback: (event: FamilyEvent<Param, AtomType>) => void): () => void
}
/** One atom for each parameter. In jotai until version 2, and then in `jotai-family`. */
export function atomFamily<Param, AtomType extends Atom<unknown>>(create: (param: Param) => AtomType, areEqual?: (a: Param, b: Param) => boolean): AtomFamily<Param, AtomType> {
  const atoms = new Map<Param, [atom: AtomType, at: number]>()
  const listeners = new Set<(event: FamilyEvent<Param, AtomType>) => void>()
  let shouldRemove: ((createdAt: number, param: Param) => boolean) | null = null
  const tell = (type: 'CREATE' | 'REMOVE', param: Param, atom: AtomType) => {
    for (const listener of listeners) listener({ type, param, atom })
  }
  const keyOf = (param: Param): Param => {
    if (areEqual) for (const key of atoms.keys()) if (areEqual(key, param)) return key
    return param
  }
  const drop = (key: Param) => {
    const found = atoms.get(key)
    if (!found) return
    atoms.delete(key)
    tell('REMOVE', key, found[0])
  }
  const family = (param: Param): AtomType => {
    const key = keyOf(param)
    const found = atoms.get(key)
    if (found) {
      if (!shouldRemove?.(found[1], key)) return found[0]
      drop(key)
    }
    const one = create(param)
    atoms.set(param, [one, Date.now()])
    tell('CREATE', param, one)
    return one
  }
  return Object.assign(family, {
    getParams: () => atoms.keys(),
    remove: (param: Param) => drop(keyOf(param)),
    setShouldRemove(test: typeof shouldRemove) {
      shouldRemove = test
      if (test) for (const [key, [, at]] of atoms) if (test(at, key)) drop(key)
    },
    unstable_listen(callback: (event: FamilyEvent<Param, AtomType>) => void) {
      listeners.add(callback)
      return () => {
        listeners.delete(callback)
      }
    },
  })
}
