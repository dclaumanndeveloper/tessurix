/** Redux Toolkit: the store. configureStore, the checks of development, autoBatchEnhancer and createDynamicMiddleware. */
// biome-ignore-all lint/complexity/noBannedTypes: {} is "adds nothing" in the types.
// biome-ignore-all lint/style/useShorthandFunctionType: the types of an interface are found again by TypeScript.
import {
  type Action, type ActionCreator, applyMiddleware, combineReducers, compose, createStore, type Dispatch, isAction, isPlainObject, type Middleware, type MiddlewareAPI,
  type Reducer, type ReducersMapObject, type Store, type StoreEnhancer, type ThunkMiddleware, thunk as thunkMiddleware, type UnknownAction, type UnknownIfNonSpecific, withExtraArgument
} from './redux.js'
import {
  type BaseActionCreator, createAction, type ExcludeFromTuple, type ExtractDispatchExtensions, type ExtractStateExtensions, type ExtractStoreExtensions, type FallbackIfUnknown,
  type GetState, isActionCreator, madeOnce, nanoid, type PayloadAction
} from './redux-toolkit-action.js'

// biome-ignore lint/suspicious/noExplicitAny: the state and the actions are of any type
type Any = any
declare const process: { env: { NODE_ENV?: string } }

// Types

type DevToolsOptions = DevToolsEnhancerOptions
export type AutoBatchOptions =
  | {
      type: 'tick'
    }
  | {
      type: 'timer'
      timeout: number
    }
  | {
      type: 'raf'
    }
  | {
      type: 'callback'
      queueNotification: (notify: () => void) => void
    }
export interface ConfigureStoreOptions<
  S = Any,
  A extends Action = UnknownAction,
  M extends Tuple<Middlewares<S>> = Tuple<Middlewares<S>>,
  E extends Tuple<Enhancers> = Tuple<Enhancers>,
  P = S
> {
  reducer: Reducer<S, A, P> | ReducersMapObject<S, A, P>
  middleware?: (getDefaultMiddleware: GetDefaultMiddleware<S>) => M
  devTools?: boolean | DevToolsOptions
  duplicateMiddlewareCheck?: boolean
  preloadedState?: P
  enhancers?: (getDefaultEnhancers: GetDefaultEnhancers<M>) => E
}
export type Middlewares<S> = ReadonlyArray<Middleware<{}, S>>
type Enhancers = ReadonlyArray<StoreEnhancer>
export type EnhancedStore<
  S = Any,
  A extends Action = UnknownAction,
  E extends Enhancers = Enhancers
> = ExtractStoreExtensions<E> & Store<S, A, UnknownIfNonSpecific<ExtractStateExtensions<E>>>
type GetDefaultEnhancersOptions = {
  autoBatch?: boolean | AutoBatchOptions
}
export type GetDefaultEnhancers<M extends Middlewares<Any>> = (options?: GetDefaultEnhancersOptions) => Tuple<
  [
    StoreEnhancer<{
      dispatch: ExtractDispatchExtensions<M>
    }>
  ]
>
interface ThunkOptions<E = Any> {
  extraArgument: E
}
interface GetDefaultMiddlewareOptions {
  thunk?: boolean | ThunkOptions
  immutableCheck?: boolean | ImmutableStateInvariantMiddlewareOptions
  serializableCheck?: boolean | SerializableStateInvariantMiddlewareOptions
  actionCreatorCheck?: boolean | ActionCreatorInvariantMiddlewareOptions
}
export type ThunkMiddlewareFor<S, O extends GetDefaultMiddlewareOptions = {}> = O extends {
  thunk: false
}
  ? never
  : O extends {
        thunk: {
          extraArgument: infer E
        }
      }
    ? ThunkMiddleware<S, UnknownAction, E>
    : ThunkMiddleware<S, UnknownAction>
export type GetDefaultMiddleware<S = Any> = <
  O extends GetDefaultMiddlewareOptions = {
    thunk: true
    immutableCheck: true
    serializableCheck: true
    actionCreatorCheck: true
  }
>(
  options?: O
) => Tuple<ExcludeFromTuple<[ThunkMiddlewareFor<S, O>], never>>
export interface ActionCreatorInvariantMiddlewareOptions {
  isActionCreator?: (action: unknown) => action is Function & {
    type?: unknown
  }
}
type IsImmutableFunc = (value: Any) => boolean
export interface ImmutableStateInvariantMiddlewareOptions {
  isImmutable?: IsImmutableFunc
  ignoredPaths?: IgnoredPaths
  warnAfter?: number
}
export type IgnoredPaths = readonly (string | RegExp)[]
export interface SerializableStateInvariantMiddlewareOptions {
  isSerializable?: (value: Any) => boolean
  getEntries?: (value: Any) => [string, Any][]
  ignoredActions?: string[]
  ignoredActionPaths?: (string | RegExp)[]
  ignoredPaths?: (string | RegExp)[]
  warnAfter?: number
  ignoreState?: boolean
  ignoreActions?: boolean
  disableCache?: boolean
}
export interface DevToolsEnhancerOptions {
  name?: string
  actionCreators?:
    | ActionCreator<Any>[]
    | {
        [key: string]: ActionCreator<Any>
      }
  latency?: number
  maxAge?: number
  serialize?:
    | boolean
    | {
        options?:
          | undefined
          | boolean
          | {
              date?: true
              regex?: true
              undefined?: true
              error?: true
              symbol?: true
              map?: true
              set?: true
              function?: true | ((fn: (...args: Any[]) => Any) => string)
            }
        replacer?: (key: string, value: unknown) => Any
        reviver?: (key: string, value: unknown) => Any
        immutable?: Any
        refs?: Any
      }
  actionSanitizer?: <A extends Action>(action: A, id: number) => A
  stateSanitizer?: <S>(state: S, index: number) => S
  actionsDenylist?: string | string[]
  actionsAllowlist?: string | string[]
  predicate?: <S, A extends Action>(state: S, action: A) => boolean
  shouldRecordChanges?: boolean
  pauseActionType?: string
  autoPause?: boolean
  shouldStartLocked?: boolean
  shouldHotReload?: boolean
  shouldCatchErrors?: boolean
  features?: {
    pause?: boolean
    lock?: boolean
    persist?: boolean
    export?: boolean | 'custom'
    import?: boolean | 'custom'
    jump?: boolean
    skip?: boolean
    reorder?: boolean
    dispatch?: boolean
    test?: boolean
  }
  trace?: boolean | (<A extends Action>(action: A) => string)
  traceLimit?: number
}
export type GetMiddlewareApi<MiddlewareApiConfig> = MiddlewareAPI<
  GetDispatchType<MiddlewareApiConfig>,
  GetState<MiddlewareApiConfig>
>
export type MiddlewareApiConfig = {
  state?: unknown
  dispatch?: Dispatch
}
export type GetDispatchType<MiddlewareApiConfig> = MiddlewareApiConfig extends {
  dispatch: infer DispatchType
}
  ? FallbackIfUnknown<DispatchType, Dispatch>
  : Dispatch
export type AddMiddleware<State = Any, DispatchType extends Dispatch<UnknownAction> = Dispatch<UnknownAction>> = {
  (...middlewares: Middleware<Any, State, DispatchType>[]): void
  withTypes<MiddlewareConfig extends MiddlewareApiConfig>(): AddMiddleware<
    GetState<MiddlewareConfig>,
    GetDispatchType<MiddlewareConfig>
  >
}
export type WithMiddleware<
  State = Any,
  DispatchType extends Dispatch<UnknownAction> = Dispatch<UnknownAction>
> = BaseActionCreator<
  Middleware<Any, State, DispatchType>[],
  'dynamicMiddleware/add',
  {
    instanceId: string
  }
> & {
  <Middlewares extends Middleware<Any, State, DispatchType>[]>(
    ...middlewares: Middlewares
  ): PayloadAction<
    Middlewares,
    'dynamicMiddleware/add',
    {
      instanceId: string
    }
  >
  withTypes<MiddlewareConfig extends MiddlewareApiConfig>(): WithMiddleware<
    GetState<MiddlewareConfig>,
    GetDispatchType<MiddlewareConfig>
  >
}
export interface DynamicDispatch {
  <Middlewares extends Middleware<Any>[]>(
    action: PayloadAction<Middlewares, 'dynamicMiddleware/add'>
  ): ExtractDispatchExtensions<Middlewares> & this
}
export type DynamicMiddleware<
  State = unknown,
  DispatchType extends Dispatch<UnknownAction> = Dispatch<UnknownAction>
> = Middleware<DynamicDispatch, State, DispatchType>
export type DynamicMiddlewareInstance<State = unknown, DispatchType extends Dispatch<UnknownAction> = Dispatch<UnknownAction>> = {
  middleware: DynamicMiddleware<State, DispatchType>
  addMiddleware: AddMiddleware<State, DispatchType>
  withMiddleware: WithMiddleware<State, DispatchType>
  instanceId: string
}

/** A list that knows the type of each item: configureStore receives the middleware in one. */
export class Tuple<Items extends ReadonlyArray<unknown> = []> extends Array<Items[number]> {
  constructor(length: number)
  constructor(...items: Items)
  constructor(...items: Any[]) {
    super(...items)
  }
  static override get [Symbol.species](): Any {
    return Tuple
  }
  override concat<AdditionalItems extends ReadonlyArray<unknown>>(items: Tuple<AdditionalItems>): Tuple<[...Items, ...AdditionalItems]>
  override concat<AdditionalItems extends ReadonlyArray<unknown>>(items: AdditionalItems): Tuple<[...Items, ...AdditionalItems]>
  override concat<AdditionalItems extends ReadonlyArray<unknown>>(...items: AdditionalItems): Tuple<[...Items, ...AdditionalItems]>
  override concat(...items: Any[]): Any {
    return super.concat(...items)
  }
  prepend<AdditionalItems extends ReadonlyArray<unknown>>(items: Tuple<AdditionalItems>): Tuple<[...AdditionalItems, ...Items]>
  prepend<AdditionalItems extends ReadonlyArray<unknown>>(items: AdditionalItems): Tuple<[...AdditionalItems, ...Items]>
  prepend<AdditionalItems extends ReadonlyArray<unknown>>(...items: AdditionalItems): Tuple<[...AdditionalItems, ...Items]>
  prepend(...items: Any[]): Any {
    const first = items.length === 1 && Array.isArray(items[0]) ? items[0] : items
    const all = new Tuple<Any[]>()
    all.push(...first, ...this)
    return all
  }
}

// autoBatchEnhancer

/** In the `meta` of an action: the functions of subscribe() can wait a moment. */
export const SHOULD_AUTOBATCH = 'RTK_autoBatch'
export const prepareAutoBatched =
  <T>() =>
  (payload: T): { payload: T; meta: unknown } => ({ payload, meta: { [SHOULD_AUTOBATCH]: true } })

/** The next frame, or 100 ms when the page is hidden and has no frames. */
const nextFrame = (call: () => void): void => {
  let called = false
  const once = (): void => {
    if (called) return
    called = true
    window.cancelAnimationFrame?.(frame)
    clearTimeout(timer)
    call()
  }
  const frame = window.requestAnimationFrame(once)
  const timer = setTimeout(once, 100)
}
function queueOf(options: AutoBatchOptions): (call: () => void) => void {
  if (options.type === 'tick') return queueMicrotask
  if (options.type === 'callback') return options.queueNotification
  if (options.type === 'raf' && typeof window !== 'undefined' && typeof window.requestAnimationFrame === 'function') return nextFrame
  const wait = options.type === 'timer' ? options.timeout : 10
  return (call) => {
    setTimeout(call, wait)
  }
}
/** Many actions of low priority in a row tell the page once. */
export const autoBatchEnhancer =
  (options: AutoBatchOptions = { type: 'raf' }): StoreEnhancer =>
  (next: Any): Any =>
  (...args: Any[]) => {
    const store = next(...args)
    const queue = queueOf(options)
    const listeners = new Map<() => void, () => void>()
    let list: (() => void)[] | undefined
    let telling = true
    let late = false
    let queued = false
    const tellAll = (): void => {
      queued = false
      if (!late) return
      late = false
      list ??= [...listeners.values()]
      for (const listener of list) listener()
    }
    return {
      ...store,
      subscribe(listener: () => void) {
        const wrapped = (): void => {
          if (telling) listener()
        }
        const stop = store.subscribe(wrapped)
        listeners.set(wrapped, listener)
        list = undefined
        return () => {
          stop()
          listeners.delete(wrapped)
          list = undefined
        }
      },
      dispatch(action: Any) {
        try {
          telling = !action?.meta?.[SHOULD_AUTOBATCH]
          late = !telling
          if (late && !queued) {
            queued = true
            queue(tellAll)
          }
          return store.dispatch(action)
        } finally {
          telling = true
        }
      }
    }
  }

// The checks of development

const pass: Middleware = () => (next) => (action) => next(action)
/** How long the checks take, and a message when it is too much. */
function watch(limit: number, name: string): { time: (call: () => void) => void; warn: () => void } {
  let total = 0
  return {
    time(call) {
      const start = Date.now()
      try {
        call()
      } finally {
        total += Date.now() - start
      }
    },
    warn() {
      if (total <= limit) return
      console.warn(`${name} took ${total}ms, which is more than the warning threshold of ${limit}ms. 
If your state or actions are very large, you may want to disable the middleware as it might cause too much of a slowdown in development mode. See https://redux-toolkit.js.org/api/getDefaultMiddleware for instructions.
It is disabled in production builds, so you don't need to worry about that.`)
    }
  }
}
const isIgnored = (paths: IgnoredPaths, path: string): boolean => paths.some((ignored) => (ignored instanceof RegExp ? ignored.test(path) : path === ignored))
const inside = (path: string, key: string): string => (path ? `${path}.${key}` : key)

/** Warns of dispatch(add), written in place of dispatch(add()). */
export function createActionCreatorInvariantMiddleware({ isActionCreator: isCreator = isActionCreator as Any }: ActionCreatorInvariantMiddlewareOptions = {}): Middleware {
  if (process.env.NODE_ENV === 'production') return pass
  return () => (next) => (action) => {
    if (isCreator(action)) {
      const { type } = action
      const name = `${type || ''}`.split('/').pop() || 'actionCreator'
      console.warn(`Detected an action creator with type "${type || 'unknown'}" being dispatched.
Make sure you're calling the action creator before dispatching, i.e. \`dispatch(${name}())\` instead of \`dispatch(${name})\`. This is necessary even if the action has no payload.`)
    }
    return next(action)
  }
}

export function isImmutableDefault(value: unknown): boolean {
  return typeof value !== 'object' || value === null || Object.isFrozen(value)
}
/** A value as it was, with what was in it. */
interface Was {
  value: Any
  children?: Record<string, Was>
}
function remember(isImmutable: IsImmutableFunc, ignored: IgnoredPaths, value: Any, path = '', open = new Map<Any, Was>()): Was {
  const was: Was = { value }
  if (isImmutable(value)) return was
  const above = open.get(value)
  if (above) return above
  const children: Record<string, Was> = {}
  was.children = children
  open.set(value, was)
  for (const key in value) {
    const at = inside(path, key)
    if (!isIgnored(ignored, at)) children[key] = remember(isImmutable, ignored, value[key], at, open)
  }
  open.delete(value)
  return was
}
/** The path of what changed without a new object around it. */
function changedPath(isImmutable: IsImmutableFunc, ignored: IgnoredPaths, was: Was | undefined, value: Any, sameParent = false, path = '', seen = new Map<Was | undefined, Set<unknown>>()): string | undefined {
  const before = was?.value
  const same = before === value
  if (sameParent && !same && !Number.isNaN(value)) return path
  if (isImmutable(before) || isImmutable(value)) return
  const values = madeOnce(seen, was, () => new Set())
  if (values.has(value)) return
  values.add(value)
  const keys = new Set<string>()
  for (const key in was?.children) keys.add(key)
  for (const key in value) keys.add(key)
  for (const key of keys) {
    const at = inside(path, key)
    if (isIgnored(ignored, at)) continue
    const found = changedPath(isImmutable, ignored, was?.children?.[key], value[key], same, at, seen)
    if (found !== undefined) return found
  }
}
/** JSON, also of an object that is inside of itself. */
function textOf(value: Any): string {
  const above: Any[] = []
  const keys: string[] = []
  return JSON.stringify(value, function (this: Any, key, item) {
    if (!above.length) {
      above.push(item)
      return item
    }
    const at = above.indexOf(this)
    if (at >= 0) {
      above.splice(at + 1)
      keys.splice(at, Infinity, key)
    } else {
      above.push(this)
      keys.push(key)
    }
    const loop = above.indexOf(item)
    if (loop < 0) return item
    return loop ? `[Circular ~.${keys.slice(0, loop).join('.')}]` : '[Circular ~]'
  })
}
/** Throws when the state was changed outside of a reducer, or by a reducer that did not make a new one. */
export function createImmutableStateInvariantMiddleware({ isImmutable = isImmutableDefault, ignoredPaths = [], warnAfter = 32 }: ImmutableStateInvariantMiddlewareOptions = {}): Middleware {
  if (process.env.NODE_ENV === 'production') return pass
  return ({ getState }) => {
    let state = getState()
    let was = remember(isImmutable, ignoredPaths, state)
    const changed = (): string | undefined => {
      const before = state
      state = getState()
      // The state of before is the one that is compared: a new state is not a mutation.
      const path = changedPath(isImmutable, ignoredPaths, was, before)
      was = remember(isImmutable, ignoredPaths, state)
      return path
    }
    return (next) => (action) => {
      const { time, warn } = watch(warnAfter, 'ImmutableStateInvariantMiddleware')
      time(() => {
        const path = changed()
        if (path !== undefined) throw new Error(`A state mutation was detected between dispatches, in the path '${path}'.  This may cause incorrect behavior. (https://redux.js.org/style-guide/style-guide#do-not-mutate-state)`)
      })
      const result = next(action)
      time(() => {
        const path = changed()
        if (path !== undefined) throw new Error(`A state mutation was detected inside a dispatch, in the path: ${path}. Take a look at the reducer(s) handling the action ${textOf(action)}. (https://redux.js.org/style-guide/style-guide#do-not-mutate-state)`)
      })
      warn()
      return result
    }
  }
}

/** A value that JSON keeps as it is. */
export function isPlain(value: Any): boolean {
  const type = typeof value
  return value == null || type === 'string' || type === 'boolean' || type === 'number' || Array.isArray(value) || isPlainObject(value)
}
function isAllFrozen(value: object, seen: Set<object>, cache: WeakSet<object>): boolean {
  if (!Object.isFrozen(value)) return false
  if (seen.has(value)) return true
  seen.add(value)
  return Object.values(value).every((item) => typeof item !== 'object' || item === null || cache.has(item) || isAllFrozen(item, seen, cache))
}
export function findNonSerializableValue(value: unknown, path = '', isSerializable: (value: unknown) => boolean = isPlain, getEntries?: (value: unknown) => [string, Any][], ignoredPaths: IgnoredPaths = [], cache?: WeakSet<object>): { keyPath: string; value: unknown } | false {
  const above = new Set<object>()
  const find = (value: unknown, path: string): { keyPath: string; value: unknown } | false => {
    if (!isSerializable(value)) return { keyPath: path || '<root>', value }
    if (typeof value !== 'object' || value === null || cache?.has(value)) return false
    if (above.has(value)) return { keyPath: path || '<root>', value }
    above.add(value)
    for (const [key, item] of getEntries ? getEntries(value) : Object.entries(value)) {
      const at = inside(path, key)
      if (isIgnored(ignoredPaths, at)) continue
      if (!isSerializable(item)) return { keyPath: at, value: item }
      const found = typeof item === 'object' && find(item, at)
      if (found) return found
    }
    above.delete(value)
    // What is frozen in every part cannot change: it is not read again.
    if (cache && isAllFrozen(value, new Set(), cache)) cache.add(value)
    return false
  }
  return find(value, path)
}
/** Warns of a function, a promise or an object of a class in an action or in the state. */
export function createSerializableStateInvariantMiddleware(options: SerializableStateInvariantMiddlewareOptions = {}): Middleware {
  if (process.env.NODE_ENV === 'production') return pass
  const { isSerializable = isPlain, getEntries, ignoredActions = [], ignoredActionPaths = ['meta.arg', 'meta.baseQueryMeta', 'payload.options.pollingInterval'], ignoredPaths = [], warnAfter = 32, ignoreState = false, ignoreActions = false, disableCache = false } = options
  const cache = disableCache ? undefined : new WeakSet<object>()
  return ({ getState }) =>
    (next) =>
    (action) => {
      if (!isAction(action)) return next(action)
      const result = next(action)
      const { time, warn } = watch(warnAfter, 'SerializableStateInvariantMiddleware')
      if (!ignoreActions && !ignoredActions.includes(action.type)) {
        time(() => {
          const found = findNonSerializableValue(action, '', isSerializable, getEntries, ignoredActionPaths, cache)
          if (!found) return
          console.error(`A non-serializable value was detected in an action, in the path: \`${found.keyPath}\`. Value:`, found.value, '\nTake a look at the logic that dispatched this action: ', action, '\n(See https://redux.js.org/faq/actions#why-should-type-be-a-string-why-should-my-action-types-be-constants)', '\n(To allow non-serializable values see: https://redux-toolkit.js.org/usage/usage-guide#working-with-non-serializable-data)')
        })
      }
      if (!ignoreState) {
        time(() => {
          const found = findNonSerializableValue(getState(), '', isSerializable, getEntries, ignoredPaths, cache)
          if (!found) return
          console.error(`A non-serializable value was detected in the state, in the path: \`${found.keyPath}\`. Value:`, found.value, `
Take a look at the reducer(s) handling this action type: ${action.type}.
(See https://redux.js.org/faq/organizing-state#can-i-put-functions-promises-or-other-non-serializable-items-in-my-store-state)`)
        })
        warn()
      }
      return result
    }
}

// configureStore

const optionsOf = <T extends object>(value: boolean | T): T => (typeof value === 'boolean' ? ({} as T) : value)
function getDefaultMiddleware({ thunk = true, immutableCheck = true, serializableCheck = true, actionCreatorCheck = true }: GetDefaultMiddlewareOptions = {}): Any {
  const all = new Tuple<Middleware[]>()
  if (thunk) all.push(typeof thunk === 'boolean' ? (thunkMiddleware as Middleware) : (withExtraArgument(thunk.extraArgument) as Middleware))
  if (process.env.NODE_ENV !== 'production') {
    if (immutableCheck) all.unshift(createImmutableStateInvariantMiddleware(optionsOf(immutableCheck)))
    if (serializableCheck) all.push(createSerializableStateInvariantMiddleware(optionsOf(serializableCheck)))
    if (actionCreatorCheck) all.unshift(createActionCreatorInvariantMiddleware(optionsOf(actionCreatorCheck)))
  }
  return all
}
function check(isWrong: Any, message: string): void {
  if (isWrong) throw new Error(message)
}
const notFunction = (item: unknown): boolean => typeof item !== 'function'

/** configureStore({ reducer: { user, cart } }): the store, with thunks, the extension of the browser and the checks of development. */
export function configureStore<S = Any, A extends Action = UnknownAction, M extends Tuple<Middlewares<S>> = Tuple<[ThunkMiddlewareFor<S>]>, E extends Tuple<Enhancers> = Tuple<[StoreEnhancer<{ dispatch: ExtractDispatchExtensions<M> }>, StoreEnhancer]>, P = S>(options: ConfigureStoreOptions<S, A, M, E, P>): EnhancedStore<S, A, E>
export function configureStore(options: Any): Any {
  const { reducer, middleware, devTools = true, duplicateMiddlewareCheck = true, preloadedState, enhancers } = options || {}
  const isDev = process.env.NODE_ENV !== 'production'
  const isMap = typeof reducer !== 'function'
  check(isMap && !isPlainObject(reducer), '`reducer` is a required argument, and must be a function or an object of functions that can be passed to combineReducers')
  const root = isMap ? combineReducers(reducer) : reducer
  if (isDev) check(middleware && notFunction(middleware), '`middleware` field must be a callback')
  const functions = typeof middleware === 'function' ? middleware(getDefaultMiddleware) : getDefaultMiddleware()
  if (isDev) {
    check(!Array.isArray(functions), 'when using a middleware builder function, an array of middleware must be returned')
    check(functions.some(notFunction), 'each middleware provided to configureStore must be a function')
    check(duplicateMiddlewareCheck && new Set(functions).size !== functions.length, 'Duplicate middleware references found when creating the store. Ensure that each middleware is only included once.')
    check(enhancers && notFunction(enhancers), '`enhancers` field must be a callback')
  }
  const withMiddleware = applyMiddleware(...functions)
  const getDefaultEnhancers = ({ autoBatch = true }: GetDefaultEnhancersOptions = {}): Any => {
    const all = new Tuple<Any[]>(withMiddleware)
    if (autoBatch) all.push(autoBatchEnhancer(typeof autoBatch === 'object' ? autoBatch : undefined))
    return all
  }
  const all = typeof enhancers === 'function' ? enhancers(getDefaultEnhancers) : getDefaultEnhancers()
  if (isDev) {
    check(!Array.isArray(all), '`enhancers` callback must return an array')
    check(all.some(notFunction), 'each enhancer provided to configureStore must be a function')
    if (functions.length && !all.includes(withMiddleware)) console.error('middlewares were provided, but middleware enhancer was not included in final enhancers - make sure to call `getDefaultEnhancers`')
  }
  const extension = devTools && typeof window !== 'undefined' && (window as Any).__REDUX_DEVTOOLS_EXTENSION_COMPOSE__
  const join = extension ? extension({ trace: isDev, ...(typeof devTools === 'object' && devTools) }) : compose
  return createStore(root, preloadedState, join(...all))
}

// createDynamicMiddleware

/** Middleware that can be added after the store exists. */
export const createDynamicMiddleware = <State = Any, DispatchType extends Dispatch<UnknownAction> = Dispatch<UnknownAction>>(): DynamicMiddlewareInstance<State, DispatchType> => {
  const instanceId = nanoid()
  const applied = new Map<Any, Map<Any, Any>>()
  let version = 0
  const withMiddleware: Any = Object.assign(createAction('dynamicMiddleware/add', (...payload: Any[]) => ({ payload, meta: { instanceId } })), { withTypes: () => withMiddleware })
  const addMiddleware: Any = Object.assign(
    (...added: Any[]) => {
      const before = applied.size
      for (const middleware of added) madeOnce(applied, middleware, () => new Map())
      if (applied.size !== before) version++
    },
    { withTypes: () => addMiddleware }
  )
  const middleware: Any = (api: Any) => (next: Any) => {
    let usedVersion = -1
    let dispatch = next
    return (action: Any) => {
      if (withMiddleware.match(action) && action.meta?.instanceId === instanceId) {
        addMiddleware(...action.payload)
        return api.dispatch
      }
      if (usedVersion !== version) {
        dispatch = compose(...[...applied].map(([each, ready]) => madeOnce(ready, api, each)))(next)
        usedVersion = version
      }
      return dispatch(action)
    }
  }
  return { middleware, addMiddleware, withMiddleware, instanceId }
}
