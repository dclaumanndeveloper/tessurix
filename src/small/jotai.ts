/**
 * State in small pieces, as in the package jotai: `atom(0)` is a value, `atom((get) => get(count) * 2)` is made from others,
 * and a store keeps the values. Only what depends on a change is made again.
 */

// biome-ignore lint/suspicious/noExplicitAny: the values are of any type
type Any = any

export type Getter = <Value>(atom: Atom<Value>) => Value
export type Setter = <Value, Args extends unknown[], Result>(atom: WritableAtom<Value, Args, Result>, ...args: Args) => Result
type SetAtom<Args extends unknown[], Result> = <A extends Args>(...args: A) => Result
type ReadOptions<Self> = { readonly signal: AbortSignal; readonly setSelf: Self }
type Read<Value, Self = never> = (get: Getter, options: ReadOptions<Self>) => Value
type Write<Args extends unknown[], Result> = (get: Getter, set: Setter, ...args: Args) => Result
type WithInitialValue<Value> = { init: Value }
type OnMount<Args extends unknown[], Result> = <S extends SetAtom<Args, Result>>(setAtom: S) => (() => void) | void
export interface Atom<Value> {
  toString: () => string
  read: Read<Value>
  debugLabel?: string
  debugPrivate?: boolean
  /** Called when a store meets the atom. */
  INTERNAL_onInit?: (store: Store) => void
}
export interface WritableAtom<Value, Args extends unknown[], Result> extends Atom<Value> {
  read: Read<Value, SetAtom<Args, Result>>
  write: Write<Args, Result>
  onMount?: OnMount<Args, Result>
}
export type SetStateAction<Value> = Value | ((prev: Value) => Value)
export type PrimitiveAtom<Value> = WritableAtom<Value, [SetStateAction<Value>], void>
export type ExtractAtomValue<AtomType> = AtomType extends Atom<infer Value> ? Value : never
export type ExtractAtomArgs<AtomType> = AtomType extends WritableAtom<Any, infer Args, Any> ? Args : never
export type ExtractAtomResult<AtomType> = AtomType extends WritableAtom<Any, Any, infer Result> ? Result : never
export type Store = {
  get: <Value>(atom: Atom<Value>) => Value
  set: <Value, Args extends unknown[], Result>(atom: WritableAtom<Value, Args, Result>, ...args: Args) => Result
  sub: (atom: Atom<unknown>, listener: () => void) => () => void
}
type AnyAtom = Atom<Any> & Partial<Pick<WritableAtom<Any, Any[], Any>, 'write' | 'onMount'>> & { init?: Any }

let count = 0
export function atom<Value, Args extends unknown[], Result>(read: Read<Value, SetAtom<Args, Result>>, write: Write<Args, Result>): WritableAtom<Value, Args, Result>
export function atom<Value>(read: Read<Value>): Atom<Value>
export function atom<Value, Args extends unknown[], Result>(initialValue: Value, write: Write<Args, Result>): WritableAtom<Value, Args, Result> & WithInitialValue<Value>
export function atom<Value>(): PrimitiveAtom<Value | undefined> & WithInitialValue<Value | undefined>
export function atom<Value>(initialValue: Value): PrimitiveAtom<Value> & WithInitialValue<Value>
export function atom(read?: Any, write?: Any): Any {
  const key = `atom${++count}`
  const result: Any = {
    toString() {
      return this.debugLabel ? `${key}:${this.debugLabel}` : key
    },
  }
  if (typeof read === 'function') result.read = read
  else {
    result.init = read
    result.read = readSelf
    result.write = writeSelf
  }
  if (write) result.write = write
  return result
}
function readSelf(this: Any, get: Any): Any {
  return get(this)
}
function writeSelf(this: Any, get: Any, set: Any, value: Any): Any {
  return set(this, typeof value === 'function' ? value(get(this)) : value)
}
export const isPromiseLike = (value: Any): value is PromiseLike<Any> => typeof value?.then === 'function'

type Mount = { listeners: Set<() => void>; from: Set<State>; to: Set<State>; end?: () => void }
/** What a store knows of an atom. */
class State {
  readonly atom: AnyAtom
  /** 0: nothing yet, 1: a value, 2: an error. */
  kind: 0 | 1 | 2 = 0
  value: Any = undefined
  error: unknown = undefined
  version = 0
  /** The epoch of the store in which the value was right. */
  epoch = -1
  /** The atoms that it reads, with the version it read. */
  deps: Map<State, number> = new Map()
  /** The atoms with a promise that read this one. */
  waiting: Set<State> | undefined
  mount: Mount | undefined
  /** The version that a change of another atom made old. */
  stale = -1
  mark = 0
  constructor(atom: AnyAtom) {
    this.atom = atom
  }
}
const valueOf = (state: State): Any => {
  if (state.kind === 2) throw state.error
  return state.value
}
function wait(state: State, promise: PromiseLike<Any>, from: State): void {
  from.waiting ??= new Set()
  const { waiting } = from
  if (waiting.has(state)) return
  waiting.add(state)
  const end = () => waiting.delete(state)
  promise.then(end, end)
}
const none: Set<State> = /* @__PURE__ */ new Set()
function dependents({ mount, waiting }: State): Set<State> {
  if (!mount?.to.size) return waiting ?? none
  return waiting?.size ? new Set([...mount.to, ...waiting]) : mount.to
}
const isTooDeep = (error: unknown) => error instanceof Error && /^(RangeError|InternalError)$/.test(error.name) && /call stack|too much recursion|stack overflow/i.test(error.message)

let marks = 0
type OnAbort = (promise: PromiseLike<Any>, call: () => void) => void
const aborts = /* @__PURE__ */ new WeakMap<Store, OnAbort>()
/** Calls the function when a newer value takes the place of the promise. */
export const onAbort = (store: Store, promise: PromiseLike<Any>, call: () => void): void => aborts.get(store)?.(promise, call)

export function createStore(): Store {
  const states = new WeakMap<AnyAtom, State>()
  const abortsOf = new WeakMap<PromiseLike<Any>, Set<() => void>>()
  const changed = new Set<State>()
  const mounts = new Set<() => void>()
  const unmounts = new Set<() => void>()
  /** The ones that read other atoms than before. */
  const moved = new Set<State>()
  let epoch = 0

  const whenAborted: OnAbort = (promise, call) => {
    let calls = abortsOf.get(promise)
    if (!calls) {
      calls = new Set()
      abortsOf.set(promise, calls)
      const end = () => abortsOf.delete(promise)
      promise.then(end, end)
    }
    calls.add(call)
  }
  function stateOf(atom: AnyAtom): State {
    let state = states.get(atom)
    if (!state) {
      state = new State(atom)
      states.set(atom, state)
      atom.INTERNAL_onInit?.(store)
    }
    return state
  }
  function put(state: State, value: Any): void {
    const { kind, value: old } = state
    if (isPromiseLike(value)) for (const from of state.deps.keys()) wait(state, value, from)
    state.kind = 1
    state.value = value
    state.error = undefined
    if (kind === 1 && Object.is(old, value)) return
    state.version++
    if (isPromiseLike(old)) for (const call of abortsOf.get(old) ?? []) call()
  }
  function read(state: State): State {
    if (state.kind) {
      // What is mounted is made again after each change. The others are looked at when something changed.
      if ((state.mount && state.stale !== state.version) || state.epoch === epoch) {
        state.epoch = epoch
        return state
      }
      let same = true
      for (const [from, version] of state.deps)
        if (read(from).version !== version) {
          same = false
          break
        }
      if (same) {
        state.epoch = epoch
        return state
      }
    }
    return make(state)
  }
  function make(state: State): State {
    const { atom, deps, version } = state
    const now = epoch
    const wasStale = state.stale === version
    const old = new Set(deps.keys())
    let isSync = true
    let isMoved = false
    const prune = () => {
      for (const from of old) if (deps.delete(from)) isMoved = true
      old.clear()
    }
    const remount = () => {
      if (!isMoved || !state.mount) return
      isMoved = false
      moved.add(state)
      if (!isSync && !changed.size) flush()
    }
    const get = (one: AnyAtom): Any => {
      if (one === atom) {
        if (!state.kind) {
          if (!('init' in one)) throw new Error('no atom init')
          put(state, one.init)
        }
        return valueOf(state)
      }
      const from = read(stateOf(one))
      try {
        return valueOf(from)
      } finally {
        if (!old.delete(from) && !deps.has(from)) isMoved = true
        deps.set(from, from.version)
        if (isPromiseLike(state.value)) wait(state, state.value, from)
        if (state.mount) from.mount?.to.add(state)
        if (!isSync) remount()
      }
    }
    let controller: AbortController | undefined
    const options: ReadOptions<Any> = {
      get signal() {
        controller ??= new AbortController()
        return controller.signal
      },
      get setSelf() {
        // As the atom is still being read, it can change only later.
        return atom.write && ((...args: Any[]) => (isSync ? undefined : later(state, args)))
      },
    }
    try {
      const value = atom.read(get as Getter, options as ReadOptions<never>)
      put(state, value)
      if (isPromiseLike(value)) {
        whenAborted(value, () => controller?.abort())
        const end = () => {
          if (state.value === value) prune()
          remount()
        }
        value.then(end, end)
      } else prune()
    } catch (error) {
      if (isTooDeep(error)) throw error
      state.kind = 2
      state.value = undefined
      state.error = error
      state.version++
    } finally {
      state.epoch = now
      remount()
      isSync = false
      if (wasStale && state.version !== version) {
        state.stale = state.version
        changed.add(state)
      }
    }
    return state
  }
  function spoil(state: State): void {
    const stack = [state]
    for (let one = stack.pop(); one; one = stack.pop())
      for (const to of dependents(one))
        if (to.stale !== to.version) {
          to.stale = to.version
          stack.push(to)
        }
  }
  /** Makes again what depends on the changes, each one after the ones that it reads. */
  function remake(): void {
    if (!changed.size) return
    const order: State[] = []
    const stack = [...changed]
    const seen = ++marks
    const done = ++marks
    while (stack.length) {
      const state = stack[stack.length - 1] as State
      if (state.mark === seen) {
        if (state.stale === state.version) order.push(state)
        state.mark = done
      } else if (state.mark !== done) {
        state.mark = seen
        for (const to of dependents(state)) if (to.mark !== seen && to.mark !== done) stack.push(to)
        continue
      }
      stack.pop()
    }
    for (let at = order.length - 1; at >= 0; at--) {
      const state = order[at] as State
      let again = moved.has(state)
      if (!again)
        for (const from of state.deps.keys())
          if (from !== state && changed.has(from)) {
            again = true
            break
          }
      if (again) {
        state.stale = state.version
        read(state)
        if (moved.delete(state)) mountDeps(state)
      }
      state.stale = -1
    }
  }
  function flush(): void {
    let errors: unknown[] | undefined
    while (changed.size || mounts.size || unmounts.size || moved.size) {
      if (moved.size) {
        for (const state of moved) mountDeps(state)
        moved.clear()
        remake()
      }
      const calls = new Set<() => void>()
      for (const { mount } of changed) if (mount) for (const listener of mount.listeners) calls.add(listener)
      changed.clear()
      for (const list of [unmounts, mounts]) {
        for (const call of list) calls.add(call)
        list.clear()
      }
      for (const call of calls)
        try {
          call()
        } catch (error) {
          errors ??= []
          errors.push(error)
        }
      remake()
    }
    if (errors) throw new AggregateError(errors)
  }
  function settle(): void {
    remake()
    flush()
  }
  function write(state: State, args: Any[]): Any {
    const { atom } = state
    let isSync = true
    const set = (one: AnyAtom, ...values: Any[]): Any => {
      const to = stateOf(one)
      try {
        if (one !== atom) return write(to, values)
        if (!('init' in one)) throw new Error('atom not writable')
        const { version } = to
        put(to, values[0])
        mountDeps(to)
        if (to.version !== version) {
          epoch++
          changed.add(to)
          spoil(to)
        }
      } finally {
        if (!isSync) settle()
      }
    }
    try {
      return (atom as WritableAtom<Any, Any[], Any>).write(((one: AnyAtom) => valueOf(read(stateOf(one)))) as Getter, set as Setter, ...args)
    } finally {
      isSync = false
    }
  }
  function later(state: State, args: Any[]): Any {
    try {
      return write(state, args)
    } finally {
      settle()
    }
  }
  function mountDeps(state: State): void {
    const { mount, deps } = state
    if (!mount) return
    for (const [from, version] of deps) {
      if (mount.from.has(from)) continue
      mountOf(from).to.add(state)
      mount.from.add(from)
      if (version !== from.version) {
        changed.add(from)
        spoil(from)
      }
    }
    for (const from of mount.from) {
      if (deps.has(from)) continue
      mount.from.delete(from)
      unmount(from)?.to.delete(state)
    }
  }
  function mountOf(state: State): Mount {
    if (state.mount) return state.mount
    read(state)
    const { atom, deps } = state
    for (const from of deps.keys()) mountOf(from).to.add(state)
    const mount: Mount = { listeners: new Set(), from: new Set(deps.keys()), to: new Set() }
    state.mount = mount
    if (typeof atom.write === 'function' && atom.onMount)
      mounts.add(() => {
        if (state.mount !== mount) return
        let isSync = true
        try {
          const end = atom.onMount?.(((...args: Any[]) => (isSync ? write(state, args) : later(state, args))) as Any)
          if (end)
            mount.end = () => {
              isSync = true
              try {
                end()
              } finally {
                isSync = false
              }
            }
        } finally {
          isSync = false
        }
      })
    return mount
  }
  /** Gives the mount when something still uses the atom. */
  function unmount(state: State): Mount | undefined {
    const { mount } = state
    if (!mount || mount.listeners.size) return mount
    for (const to of mount.to) if (to.mount?.from.has(state)) return mount
    if (mount.end) unmounts.add(mount.end)
    state.mount = undefined
    for (const from of state.deps.keys()) unmount(from)?.to.delete(state)
    if (state.stale >= 0) {
      let isWaiting = false
      for (const from of state.deps.keys()) if (from.waiting?.has(state)) isWaiting = true
      if (!isWaiting) state.stale = -1
    }
    return undefined
  }

  const store: Store = {
    get: (atom) => valueOf(read(stateOf(atom))),
    set(atom, ...args) {
      const before = epoch
      try {
        return write(stateOf(atom), args)
      } finally {
        if (epoch !== before) settle()
      }
    },
    sub(atom, listener) {
      const state = stateOf(atom)
      const { listeners } = mountOf(state)
      listeners.add(listener)
      settle()
      return () => {
        listeners.delete(listener)
        unmount(state)
        settle()
      }
    },
  }
  aborts.set(store, whenAborted)
  return store
}

let shared: Store | undefined
/** The store of the components that are not in a `Provider`. */
export function getDefaultStore(): Store {
  shared ??= createStore()
  return shared
}
