// State shared by components that are far from each other, with its actions, and what may be added to it.
import { effect, type Readable, signal } from './runtime.js'
import type { DraftCreator } from './small/zustand-immer.js'

type Change<T> = T | Partial<T> | ((state: T) => T | Partial<T>)
/** replace: the new value takes the place of the whole state. action: name in the browser tools. */
export type SetState<T> = (change: Change<T>, replace?: boolean, action?: string | { type: string }) => void
export interface StoreApi<T> {
  setState: SetState<T>
  getState: () => T
  /** The first state, which the HTML of the server also has. */
  getInitialState: () => T
  subscribe: (listener: (state: T, before: T) => void) => () => void
}
// biome-ignore lint/complexity/noBannedTypes: nothing was added to the store
type Nothing = {}
/** Writes the state and its actions. X: what the functions around it add to the store. */
export type Creator<T, X = Nothing, U = T> = ((set: SetState<T>, get: () => T, store: StoreApi<T>) => U) & { adds?: X }
/** The same type, with the parameters of zustand. `[['zustand/immer', never]]` says that set() gives a draft. */
export type StateCreator<T, In extends [string, unknown][] = [], _Out extends [string, unknown][] = [], U = T> = 'zustand/immer' extends In[number][0] ? DraftCreator<T, Nothing, U> : Creator<T, Nothing, U>
export type Store<T, X = Nothing> = StoreApi<T> & X
export type ExtractState<S> = S extends { getState: () => infer T } ? T : never

export interface CreateStore {
  <T, X = Nothing>(creator: Creator<T, X>): Store<T, X>
  <T>(): <X = Nothing>(creator: Creator<T, X>) => Store<T, X>
}
function make<T>(creator: Creator<T, unknown>): StoreApi<T> {
  let state: T
  const listeners = new Set<(state: T, before: T) => void>()
  const store: StoreApi<T> = {
    getState: () => state,
    getInitialState: () => first,
    setState(change, replace) {
      const next = typeof change === 'function' ? (change as (state: T) => T | Partial<T>)(state) : change
      if (Object.is(next, state)) return
      const before = state
      state = (replace ?? (typeof next !== 'object' || next === null)) ? (next as T) : Object.assign({}, state, next)
      for (const listener of [...listeners]) listener(state, before)
    },
    subscribe(listener) {
      listeners.add(listener)
      return () => void listeners.delete(listener)
    },
  }
  const first = creator(store.setState, store.getState, store) as T
  // A saved state may already have arrived.
  state = state! === undefined ? first : state
  return store
}
export const createStore = ((creator?: Creator<unknown>) => (creator ? make(creator) : make)) as CreateStore

/** Whether two lists or objects have the same items, without looking inside them. */
export function shallow<T>(a: T, b: T): boolean {
  if (Object.is(a, b)) return true
  if (typeof a !== 'object' || !a || typeof b !== 'object' || !b || Object.getPrototypeOf(a) !== Object.getPrototypeOf(b)) return false
  if (a instanceof Map && b instanceof Map) return a.size === b.size && [...a].every(([key, value]) => b.has(key) && Object.is(value, b.get(key)))
  if (a instanceof Set && b instanceof Set) return a.size === b.size && [...a].every((value) => b.has(value))
  const names = Object.keys(a)
  return names.length === Object.keys(b).length && names.every((name) => Object.hasOwn(b, name) && Object.is(a[name as keyof T], b[name as keyof T]))
}
/** Part of a store as a signal, for components of Tessurix. It starts with the first state, the same as the HTML. */
export function useStore<T>(store: Pick<StoreApi<T>, 'getState' | 'getInitialState' | 'subscribe'>): Readable<T>
export function useStore<T, U>(store: Pick<StoreApi<T>, 'getState' | 'getInitialState' | 'subscribe'>, select: (state: T) => U, equal?: (a: U, b: U) => boolean): Readable<U>
export function useStore<T, U>(store: Pick<StoreApi<T>, 'getState' | 'getInitialState' | 'subscribe'>, select = (state: T) => state as unknown as U, equal: (a: U, b: U) => boolean = shallow): Readable<U> {
  let now = select(store.getInitialState())
  const part = signal(now)
  effect(() => {
    const follow = () => {
      const next = select(store.getState())
      if (!equal(now, next)) part.set((now = next))
    }
    follow()
    return store.subscribe(follow)
  })
  return part
}

// ---- what is saved in the browser
type Later<T> = T | PromiseLike<T>
export interface StateStorage {
  getItem: (name: string) => Later<string | null>
  setItem: (name: string, value: string) => unknown
  removeItem: (name: string) => unknown
}
export interface StorageValue<S> {
  state: S
  version?: number
}
export interface PersistStorage<S> {
  getItem: (name: string) => Later<StorageValue<S> | null>
  setItem: (name: string, value: StorageValue<S>) => unknown
  removeItem: (name: string) => unknown
}
export interface PersistOptions<T, P = T> {
  /** Name in the storage. */
  name: string
  /** Default: localStorage, as JSON. */
  storage?: PersistStorage<P> | undefined
  /** What is saved. Functions are never saved. */
  partialize?: (state: T) => P
  /** When it changes, what was saved goes through migrate, or is left out. */
  version?: number
  migrate?: (saved: unknown, version: number) => Later<P>
  /** Default: what was saved over the first state. */
  merge?: (saved: unknown, state: T) => T
  /** Waits for persist.rehydrate(). */
  skipHydration?: boolean
  /** Runs before the saved state is read. What it returns runs after. */
  onRehydrateStorage?: (state: T) => ((state?: T, error?: unknown) => void) | void
}
export interface PersistApi<T, P = T> {
  persist: {
    setOptions: (options: Partial<PersistOptions<T, P>>) => void
    getOptions: () => Partial<PersistOptions<T, P>>
    clearStorage: () => void
    rehydrate: () => Promise<void>
    hasHydrated: () => boolean
    onHydrate: (listener: (state: T) => void) => () => void
    onFinishHydration: (listener: (state: T) => void) => () => void
  }
}
/** Undefined where the storage does not exist, such as on the server, or is blocked. */
export function createJSONStorage<P>(open: () => StateStorage, { reviver, replacer }: { reviver?: (key: string, value: unknown) => unknown; replacer?: (key: string, value: unknown) => unknown } = {}): PersistStorage<P> | undefined {
  let place: StateStorage
  try {
    place = open()
  } catch {
    return
  }
  if (!place) return
  const read = (text: string | null) => (text === null ? null : (JSON.parse(text, reviver) as StorageValue<P>))
  return {
    getItem(name) {
      const text = place.getItem(name) ?? null
      return waits(text) ? text.then(read) : read(text)
    },
    setItem: (name, value) => place.setItem(name, JSON.stringify(value, replacer)),
    removeItem: (name) => place.removeItem(name),
  }
}
const waits = <T>(value: Later<T>): value is PromiseLike<T> => typeof (value as PromiseLike<T> | null)?.then === 'function'
/** Continues now when the value is here, so a state of localStorage is ready before the first drawing in the browser. */
const after = <T, U>(value: Later<T>, next: (value: T) => Later<U>): Later<U> => (waits(value) ? value.then(next) : next(value))

/** Keeps the state in the browser. */
export function persist<T, X = Nothing, P = T>(creator: Creator<T, X>, given: PersistOptions<T, P>): Creator<T, X & PersistApi<T, P>> {
  return (set, get, store) => {
    let options = { storage: createJSONStorage<P>(() => localStorage), partialize: (state: T) => state as unknown as P, version: 0, merge: (saved: unknown, state: T) => ({ ...state, ...(saved as object) }), ...given }
    if (!options.storage) {
      const blocked: SetState<T> = (...values) => {
        console.warn('[tessurix] The state "' + options.name + '" is not saved here: there is no storage.')
        set(...values)
      }
      return creator(blocked, get, store)
    }
    const starting = new Set<(state: T) => void>()
    const finished = new Set<(state: T) => void>()
    let hydrated = false
    const save = () => {
      try {
        const result = options.storage!.setItem(options.name, { state: options.partialize({ ...get() }), version: options.version })
        if (result && typeof (result as PromiseLike<void>).then === 'function')
          return Promise.resolve(result).catch((error) => console.warn('[tessurix] The state "' + options.name + '" could not be saved', error))
      } catch (error) {
        console.warn('[tessurix] The state "' + options.name + '" could not be saved', error)
      }
      return undefined
    }
    const plain = store.setState
    store.setState = (...values) => {
      plain(...values)
      void save()
    }
    let turn = 0
    const rehydrate = (): Later<void> => {
      const mine = ++turn
      hydrated = false
      for (const listener of starting) listener(get() ?? first)
      const end = options.onRehydrateStorage?.(get() ?? first) || undefined
      const failed = (error: unknown) => {
        if (end) end(undefined, error)
        else console.error('[tessurix] The state "' + options.name + '" could not be read', error)
      }
      try {
        const done = after(options.storage!.getItem(options.name), (found) => {
          const old = found && typeof found.version === 'number' && found.version !== options.version
          if (old && !options.migrate) console.error('[tessurix] The state "' + options.name + '" was saved by version ' + found.version + ', and there is no migrate().')
          const saved = !found ? undefined : !old ? found.state : options.migrate?.(found.state, found.version!)
          return after(saved, (value) => {
            // A newer reading already started.
            if (mine !== turn) return
            if (value !== undefined) set(options.merge(value, get() ?? first), true)
            if (old && value !== undefined) void save()
            end?.(get() ?? first, undefined)
            hydrated = true
            for (const listener of finished) listener(get() ?? first)
          })
        })
        return waits(done) ? done.then(undefined, failed) : done
      } catch (error) {
        failed(error)
      }
    }
    const listen = (list: typeof starting) => (listener: (state: T) => void) => {
      list.add(listener)
      return () => void list.delete(listener)
    }
    ;(store as unknown as PersistApi<T, P>).persist = {
      setOptions(more) {
        options = { ...options, ...more } as typeof options
      },
      getOptions: () => options,
      clearStorage: () => void options.storage!.removeItem(options.name),
      rehydrate: async () => rehydrate(),
      hasHydrated: () => hydrated,
      onHydrate: listen(starting),
      onFinishHydration: listen(finished),
    }
    const first = creator((...values) => {
      set(...values)
      void save()
    }, get, store)
    const { getInitialState } = store
    store.getInitialState = () => getInitialState() ?? first
    if (!options.skipHydration) {
      // The state is not in the store yet, and set() joins what was saved with it.
      set(first, true)
      void rehydrate()
    }
    return first
  }
}

// ---- other additions
export interface SubscribeApi<T> {
  subscribe: <U>(select: (state: T) => U, listener: (part: U, before: U) => void, options?: { equalityFn?: (a: U, b: U) => boolean; fireImmediately?: boolean }) => () => void
}
/** store.subscribe(part, listener) runs only when that part changes. */
export function subscribeWithSelector<T, X = Nothing>(creator: Creator<T, X>): Creator<T, X & SubscribeApi<T>> {
  return (set, get, store) => {
    const plain = store.subscribe
    const parts = <U>(select: (state: T) => U, listener?: (part: U, before: U) => void, { equalityFn = Object.is, fireImmediately = false }: { equalityFn?: (a: U, b: U) => boolean; fireImmediately?: boolean } = {}) => {
      if (!listener) return plain(select as unknown as (state: T, before: T) => void)
      let now = select(get())
      if (fireImmediately) listener(now, now)
      return plain((state) => {
        const next = select(state)
        if (equalityFn(now, next)) return
        const before = now
        listener((now = next), before)
      })
    }
    store.subscribe = parts as typeof plain
    return creator(set, get, store)
  }
}
/** The first state gives its type to the actions. */
export const combine =
  <T extends object, U extends object, X = Nothing>(first: T, creator: Creator<T, X, U>): Creator<Omit<T, keyof U> & U, X> =>
  (...values) =>
    Object.assign({}, first, creator(...(values as unknown as Parameters<Creator<T>>))) as never
export interface ReduxApi<A> {
  dispatch: (action: A) => A
}
/** A state that only changes with reducer(state, action). */
export const redux =
  <T, A extends { type: string }>(reducer: (state: T, action: A) => T, first: T): Creator<T & ReduxApi<A>, ReduxApi<A>> =>
  (set, _get, store) => {
    const dispatch = (action: A) => {
      set((state) => reducer(state, action) as never, false, action)
      return action
    }
    Object.assign(store, { dispatch })
    return { ...first, dispatch }
  }

interface Tools {
  init(state: unknown): void
  send(action: { type: string }, state: unknown): void
  subscribe(listener: (message: { type: string; payload?: { type?: string } | string; state?: string }) => void): (() => void) | undefined
}
export interface DevtoolsOptions {
  name?: string
  /** Default: only in development. */
  enabled?: boolean
  anonymousActionType?: string
  store?: string
}
/** Shows each change in the Redux DevTools of the browser, and goes back to any of them. */
export function devtools<T, X = Nothing, U = T>(creator: Creator<T, X, U>, { enabled = process.env.NODE_ENV !== 'production', anonymousActionType = 'anonymous', store: _part, ...options }: DevtoolsOptions = {}): Creator<T, X & { devtools: { cleanup: () => void } }, U> {
  return (set, get, store) => {
    const { __REDUX_DEVTOOLS_EXTENSION__: extension } = globalThis as { __REDUX_DEVTOOLS_EXTENSION__?: { connect(options: object): Tools } }
    if (!enabled || !extension) {
      Object.assign(store, { devtools: { cleanup() {} } })
      return creator(set, get, store)
    }
    const tools = extension.connect(options)
    let quiet = false
    const plain = store.setState
    const told: SetState<T> = (change, replace, action) => {
      plain(change, replace)
      if (!quiet) tools.send(typeof action === 'string' ? { type: action } : (action ?? { type: anonymousActionType }), get())
    }
    store.setState = told
    const first = creator(told, get, store)
    tools.init(first)
    const back = (state: unknown) => {
      quiet = true
      plain(state as T, false)
      quiet = false
    }
    const stop = tools.subscribe(({ type, payload, state }) => {
      if (type !== 'DISPATCH' || typeof payload !== 'object') return
      if (payload.type === 'RESET') back(store.getInitialState())
      else if (payload.type === 'COMMIT') return tools.init(get())
      else if (state && /^(ROLLBACK|JUMP_TO_(STATE|ACTION))$/.test(payload.type ?? '')) back(JSON.parse(state))
      if (payload.type === 'RESET' || payload.type === 'ROLLBACK') tools.init(get())
    })
    Object.assign(store, { devtools: { cleanup: () => stop?.() } })
    return first
  }
}
