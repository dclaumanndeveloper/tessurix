/**
 * `@tanstack/store`: values that tell who reads them when they change, and values made of other ones.
 * `const count = createStore(1)`, `const double = createStore(() => count.state * 2)`.
 */

// biome-ignore lint/suspicious/noExplicitAny: the values and the errors are of any type
type Any = any

export type Observer<T> = {
  next?: (value: T) => void
  error?: (err: unknown) => void
  complete?: () => void
}
export interface Subscription {
  unsubscribe: () => void
}
export interface InteropSubscribable<T> {
  subscribe: (observer: Observer<T>) => Subscription
}
export interface Subscribable<T> extends InteropSubscribable<T> {
  subscribe: ((observer: Observer<T>) => Subscription) & ((next: (value: T) => void, error?: (error: Any) => void, complete?: () => void) => Subscription)
}
export interface Readable<T> extends Subscribable<T> {
  get: () => T
}
export type Selection<TSelected> = Readable<TSelected>
export interface BaseAtom<T> extends Subscribable<T>, Readable<T> {}
export interface InternalBaseAtom<T> extends Subscribable<T>, Readable<T> {
  /** @internal */
  _snapshot: T
  /** @internal */
  _update: (getValue?: T | ((snapshot: T) => T)) => boolean
}
export interface Atom<T> extends BaseAtom<T> {
  /** Sets the value of the atom using a function. */
  set: ((fn: (prevVal: T) => T) => void) & ((value: T) => void)
}
export interface AtomOptions<T> {
  compare?: (prev: T, next: T) => boolean
}
export type AnyAtom = BaseAtom<Any>
export interface InternalReadonlyAtom<T> extends InternalBaseAtom<T>, Node {}
/** An atom that is read-only and cannot be set. */
export interface ReadonlyAtom<T> extends BaseAtom<T> {}

/** Something it was made of changed, or could have changed: only the second one asks its sources before it runs again. */
const CLEAN = 0
const MAYBE = 1
const DIRTY = 2

/** A point of the graph: who it reads, and who reads it, in the order of the first time. */
interface Node {
  /** @internal */
  deps: Set<Node>
  /** @internal */
  subs: Set<Node>
  /** @internal What it read until now, while it runs. */
  reads?: Set<Node> | undefined
  /** @internal */
  state: number
  /** @internal It changed its own source while it ran. */
  again?: boolean
  /** @internal */
  queued?: boolean
  /** @internal Runs it again. true: it has another value. An effect has none. */
  redo?: (() => boolean) | undefined
  /** @internal */
  effect?: boolean
}

let active: Node | undefined
let depth = 0
let queue: Node[] = []
let at = 0

const node = (): Node => ({ deps: new Set(), subs: new Set(), state: CLEAN })
const read = (dep: Node) => {
  if (!active?.reads) return
  active.reads.add(dep)
  dep.subs.add(active)
}
const enqueue = (sub: Node) => {
  sub.queued = true
  queue.push(sub)
}
const leave = (sub: Node, dep: Node) => {
  dep.subs.delete(sub)
  // Nobody reads it: it lets its sources go, and is made again when someone asks.
  if (!dep.subs.size && dep.deps.size) {
    const { deps } = dep
    dep.deps = new Set()
    dep.state = DIRTY
    for (const one of deps) leave(dep, one)
  }
}
/** Runs a function, and what it reads becomes what the node depends on. */
function track<T>(sub: Node, run: () => T): T {
  const outside = active
  const outer = sub.reads
  const mine = new Set<Node>()
  active = sub
  sub.reads = mine
  sub.state = CLEAN
  sub.again = false
  try {
    return run()
  } finally {
    active = outside
    sub.reads = outer
    const before = sub.deps
    sub.deps = mine
    for (const dep of before) if (!mine.has(dep)) leave(sub, dep)
  }
}
/** The ones that read a value that changed may change too. */
function mark(dep: Node) {
  for (const sub of dep.subs) {
    if (sub.reads) {
      if (sub.state || sub.again || !sub.reads.has(dep)) continue
      sub.again = true
    } else {
      if (sub.state && !sub.again) continue
      sub.again = false
      if (sub.effect && !sub.queued) enqueue(sub)
    }
    sub.state ||= MAYBE
    if (!sub.effect) mark(sub)
  }
}
/** The value is another one for sure: the direct readers have to run. */
function confirm(dep: Node) {
  for (const sub of dep.subs) {
    if (sub.state !== MAYBE) continue
    sub.state = DIRTY
    if (sub.effect && !sub.queued && !sub.reads) enqueue(sub)
  }
}
/** Does it have to run again? The sources that may have changed run first, in order, until one has another value. */
function stale(sub: Node): boolean {
  if (sub.state !== MAYBE) return sub.state === DIRTY
  for (const dep of sub.deps) {
    if (dep.redo && dep.state && refresh(dep)) return true
    if ((sub.state as number) === DIRTY) return true
  }
  return false
}
function refresh(dep: Node): boolean {
  if (!stale(dep)) {
    dep.state = CLEAN
    return false
  }
  const changed = !!dep.redo?.()
  if (changed) confirm(dep)
  return changed
}

export function toObserver<T>(nextHandler?: Observer<T> | ((value: T) => void), errorHandler?: (error: Any) => void, completionHandler?: () => void): Observer<T> {
  const given: Observer<T> = typeof nextHandler === 'object' ? nextHandler : ({ next: nextHandler, error: errorHandler, complete: completionHandler } as Observer<T>)
  const self = typeof nextHandler === 'object' ? given : undefined
  return { next: given.next?.bind(self), error: given.error?.bind(self), complete: given.complete?.bind(self) } as Observer<T>
}

/** Many changes, and the readers run once at the end. */
export function batch(fn: () => void): void {
  depth++
  try {
    fn()
  } finally {
    if (!--depth) flush()
  }
}
export function flush(): void {
  if (depth) return
  while (at < queue.length) {
    const effect = queue[at++] as Node
    const again = stale(effect)
    // Only now: what it finds out about its sources does not put it in the list once more.
    effect.queued = false
    if (again) effect.redo?.()
    else effect.state = CLEAN
  }
  queue = []
  at = 0
}

interface Inner<T> extends InternalReadonlyAtom<T> {
  set?: (value: T | ((prev: T) => T)) => void
}
const spread = (atom: Node) => {
  if (!atom.subs.size) return
  mark(atom)
  confirm(atom)
  flush()
}

export function createAtom<T>(getValue: (prev?: NoInfer<T>) => T, options?: AtomOptions<T>): ReadonlyAtom<T>
export function createAtom<T>(initialValue: T, options?: AtomOptions<T>): Atom<T>
export function createAtom<T>(valueOrFn: T | ((prev?: T) => T), options?: AtomOptions<T>): Atom<T> | ReadonlyAtom<T> {
  const make = typeof valueOrFn === 'function' ? (valueOrFn as (prev?: T) => T) : undefined
  const put = (next: T) => {
    const old = atom._snapshot
    if (old !== undefined && (options?.compare ?? Object.is)(old, next)) return false
    atom._snapshot = next
    return true
  }
  const atom = Object.assign(node(), {
    _snapshot: make ? undefined : valueOrFn,
    get() {
      if (atom.state && make) refresh(atom)
      read(atom)
      return atom._snapshot
    },
    subscribe(nextHandler: Observer<T> | ((value: T) => void)) {
      const observer = toObserver(nextHandler)
      const effect = node()
      let first = true
      effect.effect = true
      effect.redo = () =>
        track(effect, () => {
          atom.get()
          if (!first) {
            active = undefined
            observer.next?.(atom._snapshot)
          }
          first = false
          return false
        })
      effect.redo()
      return {
        unsubscribe() {
          effect.state = CLEAN
          effect.again = false
          const { deps } = effect
          effect.deps = new Set()
          for (const dep of deps) leave(effect, dep)
        },
      }
    },
    _update(value?: T | ((snapshot: T) => T)) {
      const next = () => (typeof value === 'function' ? (value as (snapshot: T) => T)(atom._snapshot) : value === undefined && make ? make(atom._snapshot) : (value as T))
      return make ? track(atom, () => put(next())) : value !== undefined && put(next())
    },
  }) as Inner<T>
  if (make) {
    atom.state = DIRTY
    atom.redo = () => atom._update()
  } else
    atom.set = (value) => {
      if (atom._update(value)) spread(atom)
    }
  return atom
}

type AsyncAtomState<TData, TError = unknown> = { status: 'pending' } | { status: 'done'; data: TData } | { status: 'error'; error: TError }

/** The answer of a promise, with its state. */
export function createAsyncAtom<T>(getValue: () => Promise<T>, options?: AtomOptions<AsyncAtomState<T>>): ReadonlyAtom<AsyncAtomState<T>> {
  const put = (state: AsyncAtomState<T>) => {
    if (atom._update(state)) spread(atom)
  }
  const atom = createAtom((): AsyncAtomState<T> => {
    getValue().then(
      (data) => put({ status: 'done', data }),
      (error) => put({ status: 'error', error }),
    )
    return { status: 'pending' }
  }, options) as Inner<AsyncAtomState<T>>
  return atom
}

export type StoreAction = (...args: Any[]) => Any
export type StoreActionMap = Record<string, StoreAction>
export type StoreActionsFactory<T, TActions extends StoreActionMap> = (store: { setState: Store<T>['setState']; get: Store<T>['get'] }) => TActions
type NonFunction<T> = T extends (...args: Any[]) => Any ? never : T

export class Store<T, TActions extends StoreActionMap = never> {
  // biome-ignore lint/suspicious/noExplicitAny: without a type in the declarations, like in the package: a store of a part can be used as a store of the whole.
  private atom: any
  readonly actions!: TActions
  constructor(getValue: (prev?: NoInfer<T>) => T)
  constructor(initialValue: T)
  constructor(initialValue: NonFunction<T>, actionsFactory: StoreActionsFactory<T, TActions>)
  constructor(valueOrFn: T | ((prev?: T) => T), actionsFactory?: StoreActionsFactory<T, TActions>) {
    this.atom = createAtom(valueOrFn as T)
    this.get = this.get.bind(this)
    this.setState = this.setState.bind(this)
    this.subscribe = this.subscribe.bind(this)
    if (actionsFactory) this.actions = actionsFactory(this as Any)
  }
  setState(updater: (prev: T) => T) {
    this.atom.set(updater)
  }
  get state(): T {
    return this.atom.get()
  }
  get(): T {
    return this.state
  }
  subscribe(observerOrFn: Observer<T> | ((value: T) => void)): Subscription {
    return this.atom.subscribe(toObserver(observerOrFn))
  }
}

export class ReadonlyStore<T> implements Omit<Store<T>, 'setState' | 'actions'> {
  // biome-ignore lint/suspicious/noExplicitAny: without a type in the declarations, like in the package: a store of a part can be used as a store of the whole.
  private atom: any
  constructor(getValue: (prev?: NoInfer<T>) => T)
  constructor(initialValue: T)
  constructor(valueOrFn: T | ((prev?: T) => T)) {
    this.atom = createAtom(valueOrFn as T)
  }
  get state(): T {
    return this.atom.get()
  }
  get(): T {
    return this.state
  }
  subscribe(observerOrFn: Observer<T> | ((value: T) => void)): Subscription {
    return this.atom.subscribe(toObserver(observerOrFn))
  }
}

export function createStore<T>(getValue: (prev?: NoInfer<T>) => T): ReadonlyStore<T>
export function createStore<T>(initialValue: T): Store<T>
export function createStore<T, TActions extends StoreActionMap>(initialValue: NonFunction<T>, actions: StoreActionsFactory<T, TActions>): Store<T, TActions>
export function createStore(valueOrFn: Any, actions?: Any): Any {
  return typeof valueOrFn === 'function' ? new ReadonlyStore(valueOrFn) : new Store(valueOrFn, actions)
}

const keysOf = (value: object): PropertyKey[] => [...Object.keys(value), ...Object.getOwnPropertySymbols(value)]
const has = (set: Set<unknown>, value: unknown) => set.has(value)
const isObject = (value: unknown): value is Record<PropertyKey, unknown> => typeof value === 'object' && value !== null
/** @internal Collections and dates. undefined: it is a plain object, or the two are of different kinds. */
export function sameInside(a: object, b: object, same: (a: unknown, b: unknown) => boolean, find: (set: Set<unknown>, value: unknown) => boolean = has): boolean | undefined {
  if (a instanceof Map && b instanceof Map) return a.size === b.size && [...a].every(([key, value]) => b.has(key) && same(value, b.get(key)))
  if (a instanceof Set && b instanceof Set) return a.size === b.size && [...a].every((value) => find(b, value))
  if (a instanceof Date && b instanceof Date) return a.getTime() === b.getTime()
  return undefined
}
function sameKeys(a: Record<PropertyKey, unknown>, b: Record<PropertyKey, unknown>, same: (a: unknown, b: unknown) => boolean) {
  const keys = keysOf(a)
  return keys.length === keysOf(b).length && keys.every((key) => Object.hasOwn(b, key) && same(a[key], b[key]))
}
/** The same keys with the same values, one level deep. */
export function shallow<T>(objA: T, objB: T): boolean {
  if (Object.is(objA, objB)) return true
  if (!isObject(objA) || !isObject(objB)) return false
  return sameInside(objA, objB, Object.is) ?? sameKeys(objA, objB, Object.is)
}
function compare(a: unknown, b: unknown, seen?: WeakMap<object, WeakSet<object>>): boolean {
  if (Object.is(a, b)) return true
  if (!isObject(a) || !isObject(b)) return false
  if (seen) {
    let others = seen.get(a)
    if (others?.has(b)) return true
    if (!others) seen.set(a, (others = new WeakSet()))
    others.add(b)
  }
  if (Object.getPrototypeOf(a) !== Object.getPrototypeOf(b)) return false
  const same = seen ? (x: unknown, y: unknown) => compare(x, y, seen) : Object.is
  if (typeof File !== 'undefined' && a instanceof File && b instanceof File) return a.name === b.name && a.size === b.size && a.type === b.type && a.lastModified === b.lastModified
  const inside = sameInside(a, b, same, seen ? (set, value) => [...set].some((other) => same(value, other)) : has)
  if (inside !== undefined) return inside
  if (a.constructor === b.constructor && typeof a.equals === 'function' && typeof b.equals === 'function') return a.equals(b)
  return sameKeys(a, b, same)
}
/** Like shallow, and it also knows files and what has a method `equals`. */
export function compareShallow<T>(objA: T, objB: T): boolean {
  return compare(objA, objB)
}
/** The same values at any depth. */
export function compareDeep<T>(objA: T, objB: T): boolean {
  return compare(objA, objB, new WeakMap())
}
