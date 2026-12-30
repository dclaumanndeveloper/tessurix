// The immer package: change a draft as if it was the value, and receive a new value where only the changed parts are new.
// biome-ignore lint/suspicious/noExplicitAny: a draft can be of any value.
type Any = any

/** Return it to say that the new value is undefined. */
export const nothing: unique symbol = /* @__PURE__ */ Symbol.for('immer-nothing') as Any
/** class Box { [immerable] = true }: the objects of the class can have drafts. */
export const immerable: unique symbol = /* @__PURE__ */ Symbol.for('immer-draftable') as Any
const STATE: unique symbol = /* @__PURE__ */ Symbol.for('immer-state') as Any

// Types

type Simple = number | string | boolean
// biome-ignore lint/complexity/noBannedTypes: every function stays as it is.
type Whole = Function | Promise<Any> | Date | RegExp
type IfThere<T> = true | false extends (T extends never ? true : false) ? never : keyof T extends never ? never : T
type Weak = IfThere<WeakMap<Any, Any>> | IfThere<WeakSet<Any>>
type PlainList<T extends readonly Any[]> = T extends readonly (infer U)[] ? (U[] extends T ? true : false) : false
export type WritableNonArrayDraft<T> = { -readonly [K in keyof T]: { _: T[K] } extends { _: infer V } ? (V extends object ? Draft<V> : V) : never }
export type WritableDraft<T> = T extends readonly Any[] ? (number extends T['length'] ? (PlainList<T> extends true ? Draft<T[number]>[] : WritableNonArrayDraft<T>) : WritableNonArrayDraft<T>) : WritableNonArrayDraft<T>
/** The value, without readonly. */
export type Draft<T> = T extends Simple ? T : T extends Whole ? T : T extends ReadonlyMap<infer K, infer V> ? Map<Draft<K>, Draft<V>> : T extends ReadonlySet<infer V> ? Set<Draft<V>> : T extends Weak ? T : T extends object ? WritableDraft<T> : T
/** The value, with readonly in every part. */
export type Immutable<T> = T extends Simple
  ? T
  : T extends Whole
    ? T
    : T extends ReadonlyMap<infer K, infer V>
      ? ReadonlyMap<Immutable<K>, Immutable<V>>
      : T extends ReadonlySet<infer V>
        ? ReadonlySet<Immutable<V>>
        : T extends Weak
          ? T
          : T extends object
            ? { readonly [K in keyof T]: Immutable<T[K]> }
            : T
export interface Patch {
  op: 'replace' | 'remove' | 'add'
  path: (string | number)[]
  value?: Any
}
export type PatchListener = (patches: Patch[], inversePatches: Patch[]) => void
type WithPatches<T> = readonly [T, Patch[], Patch[]]
type Answer<S> = S | void | undefined | (S extends undefined ? typeof nothing : never)
type Out<S, P extends boolean> = P extends true ? WithPatches<S> : S
type RecipeOf<C> = C extends (base: infer S, ...rest: infer A) => Any ? (ReturnType<C> extends S ? (draft: Draft<S>, ...rest: A) => Answer<Draft<S>> : never) : never
type StartOf<C> = C extends (base: infer S, ...rest: Any[]) => Any ? S : never
type Curried<R, P extends boolean> = R extends (draft: infer D, ...values: infer A) => Any ? (ReturnType<R> extends Answer<D> ? (base: Immutable<D>, ...values: A) => Out<D, P> : never) : never
type CurriedFrom<S, R, P extends boolean> = R extends (draft: Draft<S>, ...rest: infer A) => Answer<S> ? (base?: S | undefined, ...values: A) => Out<S, P> : never
export type Producer<T> = (draft: Draft<T>) => Answer<Draft<T>>
export interface IProduce {
  <C>(recipe: RecipeOf<C>, initialState?: StartOf<C>): C
  <R extends (...values: Any[]) => Any>(recipe: R): Curried<R, false>
  <S, A extends Any[]>(recipe: (state: Draft<S>, ...values: A) => Answer<S>, initialState: S): (state?: S, ...values: A) => S
  <S>(recipe: (state: Draft<S>) => Answer<S>): (state: S) => S
  <S, A extends Any[]>(recipe: (state: Draft<S>, ...values: A) => Answer<S>): (state: S, ...values: A) => S
  // biome-ignore lint/complexity/noBannedTypes: the type of the recipe comes from the first value.
  <S, R extends Function>(recipe: R, initialState: S): CurriedFrom<S, R, false>
  <B, D = Draft<B>>(base: B, recipe: (draft: D) => Answer<D>, listener?: PatchListener): B
}
export interface IProduceWithPatches {
  <R extends (...values: Any[]) => Any>(recipe: R): Curried<R, true>
  <S, A extends Any[]>(recipe: (state: Draft<S>, ...values: A) => Answer<S>, initialState: S): (state?: S, ...values: A) => WithPatches<S>
  <S>(recipe: (state: Draft<S>) => Answer<S>): (state: S) => WithPatches<S>
  <S, A extends Any[]>(recipe: (state: Draft<S>, ...values: A) => Answer<S>): (state: S, ...values: A) => WithPatches<S>
  // biome-ignore lint/complexity/noBannedTypes: the type of the recipe comes from the first value.
  <S, R extends Function>(recipe: R, initialState: S): CurriedFrom<S, R, true>
  <B, D = Draft<B>>(base: B, recipe: (draft: D) => Answer<D>, listener?: PatchListener): WithPatches<B>
}
export type Objectish = { [key: string]: Any } | Any[] | Set<Any> | Map<Any, Any>
export type StrictMode = boolean | 'class_only'

// Inside

const OBJECT = 0
const LIST = 1
const MAP = 2
const SET = 3
type Kind = typeof OBJECT | typeof LIST | typeof MAP | typeof SET
/** One call of produce(). */
interface Scope {
  owner: Immer
  parent: Scope | undefined
  drafts: State[]
  seen: Set<Any> | undefined
}
/** What is known of one draft. */
interface State {
  kind: Kind
  scope: Scope
  parent: State | undefined
  key: Any
  base: Any
  /** Made in the first change. */
  copy: Any
  draft: Any
  /** The drafts of the parts that were read, by their key. In a set, by their value. */
  kids: Map<Any, Any> | undefined
  /** true: written. false: deleted. */
  assigned: Map<Any, boolean> | undefined
  changed: boolean
  done: boolean
  manual: boolean
  revoke: () => void
}
let current_: Scope | undefined

const stop = (message: string): never => {
  throw new Error(`[Immer] ${message}`)
}
const owns = (object: Any, key: PropertyKey): boolean => Object.hasOwn(object, key)
const stateOf = (value: Any): State | undefined => (value !== null && typeof value === 'object' ? value[STATE] : undefined)
const latest = (state: State): Any => state.copy ?? state.base
const read = (object: Any, key: Any, kind: Kind): Any => (kind === MAP ? object.get(key) : object[key])
const kindOf = (value: Any): Kind => (Array.isArray(value) ? LIST : value instanceof Map ? MAP : value instanceof Set ? SET : OBJECT)
const same = (a: unknown, b: unknown): boolean => (a === b ? a !== 0 || 1 / (a as number) === 1 / (b as number) : Number.isNaN(a) && Number.isNaN(b))

export function isDraft(value: Any): boolean {
  return !!value?.[STATE]
}
/** Was the draft changed? */
export function isModified(value: Any): boolean {
  return stateOf(value)?.changed ?? false
}
const objectCode = /* @__PURE__ */ Function.prototype.toString.call(Object)
function isPlain(value: Any): boolean {
  const proto = Object.getPrototypeOf(value)
  if (proto === null || proto === Object.prototype) return true
  const maker = owns(proto, 'constructor') && proto.constructor
  // The objects of an iframe have another Object.
  return typeof maker === 'function' && Function.prototype.toString.call(maker) === objectCode
}
export function isDraftable(value: Any): boolean {
  if (!value || (typeof value !== 'object' && typeof value !== 'function')) return false
  return Array.isArray(value) || (typeof value === 'object' && isPlain(value)) || !!value[immerable] || !!value.constructor?.[immerable] || value instanceof Map || value instanceof Set
}
/** The value that the draft had in the start. */
export function original<T>(value: Draft<T>): T
export function original(value: Any): Any {
  return (stateOf(value) ?? stop(`'original' expects a draft, got: ${value}`)).base
}

function copyOf(base: Any, strict: StrictMode): Any {
  if (base instanceof Map) return new Map(base)
  if (base instanceof Set) return new Set(base)
  // A frozen list is copied faster by its values, but without its empty places.
  if (Array.isArray(base)) return Object.isFrozen(base) && Object.getPrototypeOf(base) === Array.prototype && (strict !== true || !base.includes(undefined)) ? [...base] : Array.prototype.slice.call(base)
  const plain = isPlain(base)
  const proto = Object.getPrototypeOf(base)
  if (strict !== true && (strict !== 'class_only' || plain)) return plain && proto ? { ...base } : Object.assign(Object.create(proto), base)
  const copy = Object.create(proto)
  for (const key of Reflect.ownKeys(base)) {
    if (key === STATE) continue
    const { enumerable } = Object.getOwnPropertyDescriptor(base, key) as PropertyDescriptor
    Object.defineProperty(copy, key, { configurable: true, enumerable: !!enumerable, value: base[key], writable: true })
  }
  return copy
}
const frozen = (value: Any): boolean => value === null || typeof value !== 'object' || Object.isFrozen(value)
const noChange = { value: () => stop('This object has been frozen and should not be mutated') }
const noChanges = { add: noChange, clear: noChange, delete: noChange, getOrInsert: noChange, getOrInsertComputed: noChange, set: noChange }
function freezeOne(value: Any): boolean {
  if (frozen(value) || isDraft(value) || !isDraftable(value)) return false
  if (value instanceof Map || value instanceof Set) Object.defineProperties(value, noChanges)
  Object.freeze(value)
  return true
}
/** The value cannot change any more. deep: nor its parts. */
export function freeze<T>(value: T, deep?: boolean): T
export function freeze(value: Any, deep = false): Any {
  if (!freezeOne(value) || !deep) return value
  const waiting = [value]
  const next = (part: Any) => {
    if (freezeOne(part)) waiting.push(part)
  }
  while (waiting.length) {
    const one = waiting.pop()
    if (one instanceof Map || one instanceof Set) one.forEach(next)
    else if (Array.isArray(one)) one.forEach(next)
    else for (const key of Object.keys(one)) next(one[key])
  }
  return value
}

/** The copy that receives the changes, with the drafts that already exist. */
function prepare(state: State): Any {
  if (state.copy) return state.copy
  state.assigned = new Map()
  state.copy = copyOf(state.base, state.scope.owner.strictCopy)
  if (state.kids) for (const [key, draft] of state.kids) if (state.kind === MAP) state.copy.set(key, draft)
    else state.copy[key] = draft
  return state.copy
}
function changed(state: State | undefined): void {
  for (let one = state; one && !one.changed; one = one.parent) {
    one.changed = true
    if (one.kind !== SET) prepare(one)
  }
}
/** The value of a part: its draft, when it can have one. */
function part(state: State, key: Any): Any {
  const value = read(latest(state), key, state.kind)
  if (state.done || value === null || (typeof value !== 'object' && typeof value !== 'function')) return value
  if (value !== read(state.base, key, state.kind)) return value
  const known = state.kids?.get(key)
  if (known && !state.copy) return known
  if (!isDraftable(value)) return value
  const draft = makeDraft(state.scope, value, state, key)
  state.kids ??= new Map()
  state.kids.set(key, draft)
  if (state.copy)
    if (state.kind === MAP) state.copy.set(key, draft)
    else state.copy[key] = draft
  return draft
}
function inherited(object: Any, key: PropertyKey): PropertyDescriptor | undefined {
  if (key in object)
    for (let proto = Object.getPrototypeOf(object); proto; proto = Object.getPrototypeOf(proto)) {
      const found = Object.getOwnPropertyDescriptor(proto, key)
      if (found) return found
    }
}
type Trap = State & [State]
const own = (target: Trap): State => (Array.isArray(target) ? target[0] : target)
const traps: ProxyHandler<Trap> = {
  get(target, key) {
    const state = own(target)
    if (key === STATE) return state
    const source = latest(state)
    if (owns(source, key)) return part(state, key)
    const found = inherited(source, key)
    return found && ('value' in found ? found.value : found.get?.call(state.draft))
  },
  has: (target, key) => key in latest(own(target)),
  ownKeys: (target) => Reflect.ownKeys(latest(own(target))),
  set(target, key, value) {
    const state = own(target)
    const list = state.kind === LIST
    if (list && key !== 'length' && Number.isNaN(Number.parseInt(key as string, 10))) stop("Immer only supports setting array indices and the 'length' property")
    const setter = !list && !owns(latest(state), key) && inherited(latest(state), key)?.set
    if (setter) {
      setter.call(state.draft, value)
      return true
    }
    const before = latest(state).length
    if (!state.changed) {
      const now = (!state.copy && state.kids?.get(key)) || latest(state)[key]
      // Its own first value, or the same one: nothing changes.
      if ((stateOf(now)?.base ?? nothing) === value && stateOf(now)?.scope === state.scope) {
        state.kids?.delete(key)
        if (state.copy) state.copy[key] = value
        return true
      }
      if (same(value, now) && (value !== undefined || owns(state.base, key))) return true
      changed(state)
    }
    const { assigned, copy } = state
    if ((copy[key] === value && (value !== undefined || owns(copy, key))) || (Number.isNaN(value) && Number.isNaN(copy[key]))) return true
    copy[key] = value
    assigned?.set(key, true)
    // The places that a shorter list lost can come back with other values.
    if (list && key === 'length') for (let at = +value; at < Math.min(before, state.base.length); at++) assigned?.set(`${at}`, true)
    return true
  },
  deleteProperty(target, key) {
    const state = own(target)
    if (state.kind === LIST) {
      if (Number.isNaN(Number.parseInt(key as string, 10))) stop('Immer only supports deleting array indices')
      return traps.set?.(target, key, undefined, state.draft) ?? true
    }
    const there = key in state.base
    if (there) changed(state)
    const copy = prepare(state)
    if (there) state.assigned?.set(key, false)
    else state.assigned?.delete(key)
    delete copy[key]
    return true
  },
  getOwnPropertyDescriptor(target, key) {
    const state = own(target)
    const source = latest(state)
    const found = Object.getOwnPropertyDescriptor(source, key)
    return found && { configurable: state.kind !== LIST || key !== 'length', enumerable: !!found.enumerable, value: (!state.copy && state.kids?.get(key)) || source[key], writable: true }
  },
  defineProperty: () => stop('Object.defineProperty() cannot be used on an Immer draft'),
  getPrototypeOf: (target) => Object.getPrototypeOf(own(target).base),
  setPrototypeOf: () => stop('Object.setPrototypeOf() cannot be used on an Immer draft'),
}
let collections: ((state: State) => Any) | undefined
function makeDraft(scope: Scope, base: Any, parent?: State, key?: Any): Any {
  const kind = kindOf(base)
  const state: State = { assigned: undefined, base, changed: false, copy: undefined, done: false, draft: undefined, key, kids: undefined, kind, manual: false, parent, revoke: () => {}, scope }
  scope.drafts.push(state)
  if (kind > LIST) {
    state.draft = collections?.(state) ?? stop(missing('MapSet'))
    return state.draft
  }
  const { proxy, revoke } = Proxy.revocable((kind === LIST ? [state] : state) as Trap, traps)
  state.revoke = revoke
  state.draft = proxy
  return proxy
}
const missing = (name: string) => `The plugin for '${name}' has not been loaded into Immer. To enable the plugin, import and call \`enable${name}()\` when initializing your application.`

// The end of a call

const freezes = (scope: Scope): boolean => !scope.parent && scope.owner.autoFreeze
/** The value of a draft, without drafts inside. */
function finish(state: State): Any {
  if (!state.changed) return state.base
  if (state.done) return state.copy
  state.done = true
  const { assigned, copy, kids, kind, scope } = state
  if (kind === SET) {
    const values = [...copy]
    copy.clear()
    for (const value of values) copy.add(settle(value, scope))
  } else {
    const put = (key: Any, value: Any) => (kind === MAP ? copy.set(key, value) : (copy[key] = value))
    if (kids) for (const [key, draft] of kids) if (read(copy, key, kind) === draft) put(key, finish(stateOf(draft) as State))
    if (assigned)
      for (const [key, written] of assigned) {
        if (!written || (kind === LIST && key === 'length')) continue
        const value = read(copy, key, kind)
        if (value !== null && typeof value === 'object') {
          const last = settle(value, scope, kind === MAP || (typeof key === 'string' && Object.prototype.propertyIsEnumerable.call(copy, key)))
          if (last !== value) put(key, last)
        }
      }
  }
  return copy
}
/** The value of a draft, or a new value after the drafts inside of it are finished. */
function settle(value: Any, scope: Scope, freezable = true): Any {
  const state = stateOf(value)
  if (state) return state.scope === scope ? finish(state) : value
  if (!isDraftable(value)) return value
  const freezing = freezable && freezes(scope)
  const waiting = [value]
  const strict = scope.owner.strictIteration
  while (waiting.length) {
    const one = waiting.pop()
    if (frozen(one) || scope.seen?.has(one)) continue
    if (!freezing) {
      scope.seen ??= new Set()
      scope.seen.add(one)
    }
    const last = (inner: Any): Any => {
      const other = stateOf(inner)
      if (other) {
        if (other.scope !== scope) return inner
        if (freezing && !other.changed) waiting.push(other.base)
        return finish(other)
      }
      if (inner !== null && typeof inner === 'object' && isDraftable(inner)) waiting.push(inner)
      return inner
    }
    if (one instanceof Set) {
      const values = [...one]
      one.clear()
      for (const inner of values) one.add(last(inner))
    } else if (one instanceof Map) for (const [key, inner] of one) one.set(key, last(inner))
    else
      for (const key of Array.isArray(one) ? one.keys() : strict ? Reflect.ownKeys(one) : Object.keys(one)) {
        const inner = one[key as string]
        const result = last(inner)
        if (result !== inner) one[key as string] = result
      }
    if (freezing) freeze(one)
  }
  return value
}
let patcher: { apply(draft: Any, patches: readonly Patch[]): Any; make(scope: Scope, patches: Patch[], inverse: Patch[]): void } | undefined
const patching = () => patcher ?? stop(missing('Patches'))
const replaced = (value: Any): Patch => ({ op: 'replace', path: [], value: value === nothing ? undefined : value })
function close(scope: Scope): void {
  leave(scope)
  for (const state of scope.drafts) state.revoke()
}
function leave(scope: Scope): void {
  if (current_ === scope) current_ = scope.parent
}
function end(result: Any, scope: Scope, listener?: PatchListener): Any {
  const root = scope.drafts[0] as State
  const [patches, inverse]: Patch[][] = [[], []]
  if (listener) patching()
  const isNew = result !== undefined && result !== root.draft
  if (isNew) {
    if (root.changed) {
      close(scope)
      stop('An immer producer returned a new value *and* modified its draft. Either return a new value *or* modify the draft.')
    }
    result = settle(result, scope)
    patches?.push(replaced(result))
    inverse?.push({ op: 'replace', path: [], value: root.base })
  } else result = finish(root)
  if (freezes(scope)) {
    // The parts of a frozen value are already frozen, and do not need another visit.
    for (const { base, copy, done, kind } of scope.drafts) if (done) freeze(copy, kind === SET || !Object.isFrozen(base))
    freeze(result, true)
  }
  if (listener && !isNew && root.changed) patching().make(scope, patches as Patch[], inverse as Patch[])
  close(scope)
  listener?.(patches as Patch[], inverse as Patch[])
  return result === nothing ? undefined : result
}

export class Immer {
  /** @internal */
  autoFreeze = true
  /** @internal */
  strictCopy: StrictMode = false
  /** @internal */
  strictIteration = false
  constructor(config?: { autoFreeze?: boolean; useStrictShallowCopy?: StrictMode; useStrictIteration?: boolean }) {
    if (config?.autoFreeze !== undefined) this.autoFreeze = config.autoFreeze
    if (config?.useStrictShallowCopy !== undefined) this.strictCopy = config.useStrictShallowCopy
    if (config?.useStrictIteration !== undefined) this.strictIteration = config.useStrictIteration
  }
  produce: IProduce = (base: Any, recipe?: Any, listener?: Any): Any => {
    if (typeof base === 'function' && typeof recipe !== 'function') {
      const { produce } = this
      // produce(recipe): a function that receives the value later.
      return function (this: unknown, value: Any = recipe, ...values: Any[]) {
        return produce(value, (draft: Any) => base.call(this, draft, ...values))
      }
    }
    if (typeof recipe !== 'function') stop('The first or second argument to `produce` must be a function')
    if (listener !== undefined && typeof listener !== 'function') stop('The third argument to `produce` must be a function or undefined')
    if (isDraftable(base)) {
      const scope: Scope = { drafts: [], owner: this, parent: current_, seen: undefined }
      current_ = scope
      let result: Any
      let failed = true
      try {
        result = recipe(makeDraft(scope, base))
        failed = false
      } finally {
        if (failed) close(scope)
        else leave(scope)
      }
      return end(result, scope, listener)
    }
    if (base && typeof base === 'object') stop(`produce can only be called on things that are draftable: plain objects, arrays, Map, Set or classes that are marked with '[immerable]: true'. Got '${base}'`)
    let result = recipe(base)
    if (result === undefined) result = base
    if (result === nothing) result = undefined
    if (this.autoFreeze) freeze(result, true)
    if (listener) {
      patching()
      listener([replaced(result)], [replaced(base)])
    }
    return result
  }
  produceWithPatches: IProduceWithPatches = (base: Any, recipe?: Any): Any => {
    if (typeof base === 'function') {
      const { produceWithPatches } = this
      return function (this: unknown, value: Any = recipe, ...values: Any[]) {
        return produceWithPatches(value, (draft: Any) => base.call(this, draft, ...values))
      }
    }
    let changes: [Patch[], Patch[]] | undefined
    const result = this.produce(base, recipe, (...lists) => {
      changes = lists
    })
    return [result, ...(changes as [Patch[], Patch[]])]
  }
  createDraft<T extends Objectish>(base: T): Draft<T> {
    if (!isDraftable(base)) stop('First argument to `createDraft` must be a plain object, an array, or an immerable object')
    const scope: Scope = { drafts: [], owner: this, parent: current_, seen: undefined }
    const draft = makeDraft(scope, isDraft(base) ? current(base as Any) : base)
    ;(scope.drafts[0] as State).manual = true
    return draft
  }
  finishDraft<D extends Draft<Any>>(draft: D, listener?: PatchListener): D extends Draft<infer T> ? T : never {
    const state = stateOf(draft)
    if (!state?.manual) return stop('First argument to `finishDraft` must be a draft returned by `createDraft`')
    return end(undefined, state.scope, listener)
  }
  /** Do the results freeze? The default is true. */
  setAutoFreeze(value: boolean): void {
    this.autoFreeze = value
  }
  /** true: also copies what is not enumerable. 'class_only': only in the classes. */
  setUseStrictShallowCopy(value: StrictMode): void {
    this.strictCopy = value
  }
  /** true: also looks for drafts in the symbols and in what is not enumerable. */
  setUseStrictIteration(value: boolean): void {
    this.strictIteration = value
  }
  applyPatches<T extends Objectish>(base: T, patches: readonly Patch[]): T {
    // What comes before a patch of the whole value does not matter.
    const from = patches.reduce((last, { op, path }, at) => (op === 'replace' && !path.length ? at : last), -1)
    if (from >= 0) {
      base = (patches[from] as Patch).value
      patches = patches.slice(from + 1)
    }
    const { apply } = patching()
    return isDraft(base) ? apply(base, patches) : this.produce(base, (draft: Any) => apply(draft, patches))
  }
}

/** The draft as a normal value, as it is now. Good for console.log() and to take it out of the recipe. */
export function current<T>(value: Draft<T>): T
export function current(value: Any): Any {
  if (!isDraft(value)) stop(`'current' expects a draft, got: ${value}`)
  return snapshot(value)
}
function snapshot(value: Any): Any {
  if (!isDraftable(value) || frozen(value)) return value
  const state = stateOf(value)
  const nested = isDraft(state?.base)
  if (state && !state.changed) return nested ? snapshot(state.base) : state.base
  const kind = state?.kind ?? kindOf(value)
  const source = state ? state.copy : value
  if (kind === SET) return new Set(Array.from(source, snapshot))
  const copy = copyOf(source, state ? state.scope.owner.strictCopy : true)
  const strict = state?.scope.owner.strictIteration ?? true
  const keys = kind === MAP ? source.keys() : kind === LIST ? source.keys() : strict ? Reflect.ownKeys(source) : Object.keys(source)
  for (const key of keys) {
    const inner = read(source, key, kind)
    if (state && !nested && inner === read(state.base, key, kind)) continue
    const last = snapshot(inner)
    if (last !== inner) if (kind === MAP) copy.set(key, last)
      else copy[key] = last
  }
  return copy
}

// The plugins

/** Drafts of Map and Set. */
export function enableMapSet(): void {
  const check = (state: State): State => (state.manual === undefined ? stop(`Cannot use a proxy that has been revoked. Did you pass an object from inside an immer function to an async process? ${JSON.stringify(latest(state))}`) : state)
  const over = (state: State) => () => {
    state.manual = undefined as Any
  }
  function* each<T>(keys: Iterable<Any>, call: (key: Any) => T): Generator<T, undefined> {
    for (const key of keys) yield call(key)
  }
  class DraftMap extends Map<Any, Any> {
    declare [STATE]: State
    override get size(): number {
      return latest(check(this[STATE])).size
    }
    override has(key: Any): boolean {
      return latest(check(this[STATE])).has(key)
    }
    override get(key: Any): Any {
      return part(check(this[STATE]), key)
    }
    override set(key: Any, value: Any): this {
      const state = check(this[STATE])
      const now = (!state.copy && state.kids?.get(key)) || latest(state).get(key)
      if (this.has(key) && same(now, value)) return this
      changed(state)
      state.copy.set(key, value)
      state.assigned?.set(key, true)
      return this
    }
    override delete(key: Any): boolean {
      const state = check(this[STATE])
      if (!this.has(key)) return false
      changed(state)
      if (state.base.has(key)) state.assigned?.set(key, false)
      else state.assigned?.delete(key)
      return state.copy.delete(key)
    }
    override clear(): void {
      const state = check(this[STATE])
      if (!latest(state).size) return
      changed(state)
      state.assigned = new Map(Array.from(state.base.keys(), (key) => [key, false]))
      state.copy.clear()
    }
    override forEach(call: (value: Any, key: Any, map: Any) => void, self?: Any): void {
      for (const key of prepare(check(this[STATE])).keys()) call.call(self, this.get(key), key, this)
    }
    getOrInsert(key: Any, value: Any): Any {
      if (this.has(key)) return this.get(key)
      this.set(key, value)
      return value
    }
    getOrInsertComputed(key: Any, call: (key: Any) => Any): Any {
      check(this[STATE])
      if (typeof call !== 'function') throw new TypeError('getOrInsertComputed callback is not a function')
      return this.has(key) ? this.get(key) : this.getOrInsert(key, call(key === 0 ? 0 : key))
    }
    override keys(): Any {
      return prepare(check(this[STATE])).keys()
    }
    override values(): Any {
      return each(this.keys(), (key) => this.get(key))
    }
    override entries(): Any {
      return each(this.keys(), (key) => [key, this.get(key)])
    }
    override [Symbol.iterator](): Any {
      return this.entries()
    }
  }
  /** Every object of the set receives a draft, so that the order stays. */
  const open = (state: State): Set<Any> => {
    if (!state.copy) {
      state.kids = new Map()
      state.copy = new Set()
      for (const value of state.base) {
        const draft = isDraftable(value) ? makeDraft(state.scope, value, state, value) : value
        if (draft !== value) state.kids.set(value, draft)
        state.copy.add(draft)
      }
    }
    return state.copy
  }
  class DraftSet extends Set<Any> {
    declare [STATE]: State
    override get size(): number {
      return latest(check(this[STATE])).size
    }
    override has(value: Any): boolean {
      const { base, copy, kids } = check(this[STATE])
      return copy ? copy.has(value) || (!!kids?.has(value) && copy.has(kids.get(value))) : base.has(value)
    }
    override add(value: Any): this {
      const state = check(this[STATE])
      if (!this.has(value)) {
        open(state).add(value)
        changed(state)
      }
      return this
    }
    override delete(value: Any): boolean {
      const state = check(this[STATE])
      if (!this.has(value)) return false
      const copy = open(state)
      changed(state)
      return copy.delete(value) || copy.delete(state.kids?.get(value))
    }
    override clear(): void {
      const state = check(this[STATE])
      if (!latest(state).size) return
      if (state.copy) state.copy.clear()
      else state.copy = new Set()
      changed(state)
    }
    override values(): Any {
      return open(check(this[STATE])).values()
    }
    override keys(): Any {
      return this.values()
    }
    override entries(): Any {
      return open(check(this[STATE])).entries()
    }
    override [Symbol.iterator](): Any {
      return this.values()
    }
    override forEach(call: (value: Any, key: Any, set: Any) => void, self?: Any): void {
      for (const value of this) call.call(self, value, value, this)
    }
  }
  // The native ones do not see the values of the draft, and an object is the same as its own draft.
  for (const name of ['union', 'intersection', 'difference', 'symmetricDifference', 'isSubsetOf', 'isSupersetOf', 'isDisjointFrom']) {
    const native = (Set.prototype as Any)[name]
    if (!native) continue
    ;(DraftSet.prototype as Any)[name] = function (this: DraftSet, other: Any) {
      const drafts = new Map()
      const first = (list: Any) =>
        new Set(
          Array.from(list.keys(), (value: Any) => {
            let base = value
            for (let state = stateOf(base); state; state = stateOf(base)) base = state.base
            drafts.set(base, value)
            return base
          }),
        )
      const result = native.call(first(this), other.size >= 0 ? first(other) : other)
      return result instanceof Set ? new Set(Array.from(result, (value) => drafts.get(value))) : result
    }
  }
  collections = (state) => {
    const draft: Any = state.kind === MAP ? new DraftMap() : new DraftSet()
    draft[STATE] = state
    state.revoke = over(state)
    return draft
  }
}

/** produceWithPatches(), applyPatches() and the listener of produce(). */
export function enablePatches(): void {
  const pathOf = (state: State): Any[] | undefined => {
    const path: Any[] = []
    for (let one = state; one.parent; one = one.parent) {
      const { key, parent } = one
      if (parent.kind === SET || read(latest(parent), key, parent.kind) !== (one.changed ? one.copy : one.base)) return
      path.unshift(parent.kind === LIST ? +key : key)
    }
    return path
  }
  const make = (scope: Scope, patches: Patch[], inverse: Patch[]): void => {
    for (const state of [...scope.drafts].reverse()) {
      const path = state.changed && pathOf(state)
      if (!path) continue
      const { assigned, base, copy, kind } = state
      if (kind === SET) ofSet(base, copy, path, patches, inverse)
      else if (kind === LIST) copy.length < base.length ? ofList(copy, base, assigned, path, inverse, patches) : ofList(base, copy, assigned, path, patches, inverse)
      else
        for (const [key, written] of assigned ?? []) {
          const [before, after] = [read(base, key, kind), read(copy, key, kind)]
          const had = kind === MAP ? base.has(key) : owns(base, key)
          if (written && had && before === after) continue
          const here = [...path, key]
          patches.push(written ? { op: had ? 'replace' : 'add', path: here, value: after } : { op: 'remove', path: here })
          inverse.push(written && !had ? { op: 'remove', path: here } : { op: written ? 'replace' : 'add', path: here, value: before })
        }
    }
  }
  /** The first list is never the longer one. */
  const ofList = (short: Any[], long: Any[], assigned: State['assigned'], path: Any[], patches: Patch[], inverse: Patch[]): void => {
    const places = [...(assigned ?? [])].filter(([key, written]) => written && key !== 'length' && +key < short.length).map(([key]) => +key)
    for (const at of places.sort((a, b) => a - b)) {
      if (long[at] === short[at]) continue
      patches.push({ op: 'replace', path: [...path, at], value: long[at] })
      inverse.push({ op: 'replace', path: [...path, at], value: short[at] })
    }
    for (let at = short.length; at < long.length; at++) patches.push({ op: 'add', path: [...path, at], value: long[at] })
    for (let at = long.length - 1; at >= short.length; at--) inverse.push({ op: 'remove', path: [...path, at] })
  }
  const ofSet = (base: Set<Any>, copy: Set<Any>, path: Any[], patches: Patch[], inverse: Patch[]): void => {
    const back: Patch[] = []
    for (const [from, to, op, undo] of [
      [base, copy, 'remove', 'add'],
      [copy, base, 'add', 'remove'],
    ] as const) {
      let at = 0
      for (const value of from) {
        if (!to.has(value)) {
          patches.push({ op, path: [...path, at], value })
          back.unshift({ op: undo, path: [...path, at], value })
        }
        at++
      }
    }
    inverse.push(...back)
  }
  /** The value of a patch is not the value of the state: who changes one does not change the other. */
  const clone = (value: Any, strict: StrictMode): Any => {
    if (!isDraftable(value)) return value
    if (Array.isArray(value)) return value.map((one) => clone(one, strict))
    if (value instanceof Map) return new Map(Array.from(value, ([key, one]) => [key, clone(one, strict)]))
    if (value instanceof Set) return new Set(Array.from(value, (one) => clone(one, strict)))
    const copy = copyOf(value, strict)
    for (const key of Reflect.ownKeys(copy)) if (typeof copy[key] === 'object') copy[key] = clone(copy[key], strict)
    return copy
  }
  const apply = (draft: Any, patches: readonly Patch[]): Any => {
    for (const { op, path, value: given } of patches) {
      let target = draft
      for (const step of path.slice(0, -1)) {
        const kind = kindOf(target)
        const key: Any = typeof step === 'object' ? `${step as Any}` : step
        if ((kind < MAP && (key === '__proto__' || key === 'constructor')) || (typeof target === 'function' && key === 'prototype')) stop('Patching reserved attributes like __proto__, prototype and constructor is not allowed')
        target = read(target, key, kind)
        if (target === null || typeof target !== 'object') stop(`Cannot apply patch, path doesn't resolve: ${path.join('/')}`)
      }
      const kind = kindOf(target)
      const key: Any = path.at(-1)
      const value = clone(given, (stateOf(draft) as State).scope.owner.strictCopy)
      if (op !== 'replace' && op !== 'add' && op !== 'remove') stop(`Unsupported patch operation: ${op}`)
      if (kind === SET) {
        if (op === 'replace') stop('Sets cannot have "replace" patches.')
        else if (op === 'add') target.add(value)
        else target.delete(given)
      } else if (op === 'remove') {
        if (kind === LIST) target.splice(key, 1)
        else if (kind === MAP) target.delete(key)
        else delete target[key]
      } else if (kind === MAP) target.set(key, value)
      else if (kind === LIST && op === 'add') key === '-' ? target.push(value) : target.splice(key, 0, value)
      else target[key] = value
    }
    return draft
  }
  patcher = { apply, make }
}
/** The methods of the lists are always ready here. It exists for the code that calls it. */
export function enableArrayMethods(): void {}

// The functions of the page

const shared = /* @__PURE__ */ new Immer()
/** produce(state, (draft) => { draft.name = 'Ana' }), or produce(recipe) to receive a function. */
export const produce: IProduce = (...values: Any[]): Any => (shared.produce as Any)(...values)
/** [state, patches, inversePatches]. */
export const produceWithPatches: IProduceWithPatches = (...values: Any[]): Any => (shared.produceWithPatches as Any)(...values)
export const setAutoFreeze = (value: boolean): void => shared.setAutoFreeze(value)
export const setUseStrictShallowCopy = (value: StrictMode): void => shared.setUseStrictShallowCopy(value)
export const setUseStrictIteration = (value: boolean): void => shared.setUseStrictIteration(value)
export const applyPatches = <T extends Objectish>(base: T, patches: readonly Patch[]): T => shared.applyPatches(base, patches)
export const createDraft = <T extends Objectish>(base: T): Draft<T> => shared.createDraft(base)
export const finishDraft = <D extends Draft<Any>>(draft: D, listener?: PatchListener): D extends Draft<infer T> ? T : never => shared.finishDraft(draft, listener)
export const castDraft = <T>(value: T): Draft<T> => value as Any
export const castImmutable = <T>(value: T): Immutable<T> => value as Any
