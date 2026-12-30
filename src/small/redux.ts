/**
 * Redux and redux-thunk: one state for the application, changed only by a reducer that receives the state and an action.
 * `const store = createStore(reducer, applyMiddleware(thunk))`.
 */
// biome-ignore-all lint/complexity/noBannedTypes: {} is "adds nothing" in the types of an enhancer, and a middleware can add any function.
// biome-ignore-all lint/style/useShorthandFunctionType: the types of an interface are found again by TypeScript: Middleware<infer Dispatch>.

// biome-ignore lint/suspicious/noExplicitAny: the state and the actions are of any type
type Any = any
declare const process: { env: { NODE_ENV?: string } }

declare global {
  interface SymbolConstructor {
    readonly observable: symbol
  }
}

export type Action<T extends string = string> = {
  type: T
}
export interface UnknownAction extends Action {
  [extraProps: string]: unknown
}
export interface AnyAction extends Action {
  [extraProps: string]: Any
}
export interface ActionCreator<A, P extends Any[] = Any[]> {
  (...args: P): A
}
export interface ActionCreatorsMapObject<A = Any, P extends Any[] = Any[]> {
  [key: string]: ActionCreator<A, P>
}
export type Reducer<S = Any, A extends Action = UnknownAction, PreloadedState = S> = (
  state: S | PreloadedState | undefined,
  action: A
) => S
export type ReducersMapObject<
  S = Any,
  A extends Action = UnknownAction,
  PreloadedState = S
> = keyof PreloadedState extends keyof S
  ? {
      [K in keyof S]: Reducer<S[K], A, K extends keyof PreloadedState ? PreloadedState[K] : never>
    }
  : never
export type StateFromReducersMapObject<M> = M[keyof M] extends Reducer<Any, Any, Any> | undefined
  ? {
      [P in keyof M]: M[P] extends Reducer<infer S, Any, Any> ? S : never
    }
  : never
export type ReducerFromReducersMapObject<M> = M[keyof M] extends Reducer<Any, Any, Any> | undefined ? M[keyof M] : never
export type ActionFromReducer<R> = R extends Reducer<Any, infer A, Any> ? A : never
export type ActionFromReducersMapObject<M> = ActionFromReducer<ReducerFromReducersMapObject<M>>
export type PreloadedStateShapeFromReducersMapObject<M> = M[keyof M] extends Reducer<Any, Any, Any> | undefined
  ? {
      [P in keyof M]: M[P] extends (inputState: infer InputState, action: UnknownAction) => Any ? InputState : never
    }
  : never
export interface Dispatch<A extends Action = UnknownAction> {
  <T extends A>(action: T, ...extraArgs: Any[]): T
}
export interface Unsubscribe {
  (): void
}
export type ListenerCallback = () => void
export type Observable<T> = {
  subscribe: (observer: Observer<T>) => {
    unsubscribe: Unsubscribe
  }
  [Symbol.observable](): Observable<T>
}
export type Observer<T> = {
  next?(value: T): void
}
export interface Store<S = Any, A extends Action = UnknownAction, StateExt = unknown> {
  dispatch: Dispatch<A>
  getState(): S & StateExt
  subscribe(listener: ListenerCallback): Unsubscribe
  replaceReducer(nextReducer: Reducer<S, A>): void
  [Symbol.observable](): Observable<S & StateExt>
}
export type UnknownIfNonSpecific<T> = {} extends T ? unknown : T
export interface StoreCreator {
  <S, A extends Action, Ext extends {} = {}, StateExt extends {} = {}>(
    reducer: Reducer<S, A>,
    enhancer?: StoreEnhancer<Ext, StateExt>
  ): Store<S, A, UnknownIfNonSpecific<StateExt>> & Ext
  <S, A extends Action, Ext extends {} = {}, StateExt extends {} = {}, PreloadedState = S>(
    reducer: Reducer<S, A, PreloadedState>,
    preloadedState?: PreloadedState | undefined,
    enhancer?: StoreEnhancer<Ext>
  ): Store<S, A, UnknownIfNonSpecific<StateExt>> & Ext
}
export type StoreEnhancer<Ext extends {} = {}, StateExt extends {} = {}> = <NextExt extends {}, NextStateExt extends {}>(
  next: StoreEnhancerStoreCreator<NextExt, NextStateExt>
) => StoreEnhancerStoreCreator<NextExt & Ext, NextStateExt & StateExt>
export type StoreEnhancerStoreCreator<Ext extends {} = {}, StateExt extends {} = {}> = <S, A extends Action, PreloadedState>(
  reducer: Reducer<S, A, PreloadedState>,
  preloadedState?: PreloadedState | undefined
) => Store<S, A, StateExt> & Ext
export interface MiddlewareAPI<D extends Dispatch = Dispatch, S = Any> {
  dispatch: D
  getState(): S
}
export interface Middleware<_DispatchExt = {}, S = Any, D extends Dispatch = Dispatch> {
  (api: MiddlewareAPI<D, S>): (next: (action: unknown) => unknown) => (action: unknown) => unknown
}
export interface ThunkDispatch<State, ExtraThunkArg, BasicAction extends Action> {
  <ReturnType>(thunkAction: ThunkAction<ReturnType, State, ExtraThunkArg, BasicAction>): ReturnType
  <Action extends BasicAction>(action: Action): Action
  <ReturnType, Action extends BasicAction>(
    action: Action | ThunkAction<ReturnType, State, ExtraThunkArg, BasicAction>
  ): Action | ReturnType
}
export type ThunkAction<ReturnType, State, ExtraThunkArg, BasicAction extends Action> = (
  dispatch: ThunkDispatch<State, ExtraThunkArg, BasicAction>,
  getState: () => State,
  extraArgument: ExtraThunkArg
) => ReturnType
export type ThunkActionDispatch<ActionCreator extends (...args: Any[]) => ThunkAction<Any, Any, Any, Any>> = (
  ...args: Parameters<ActionCreator>
) => ReturnType<ReturnType<ActionCreator>>
export type ThunkMiddleware<State = Any, BasicAction extends Action = AnyAction, ExtraThunkArg = undefined> = Middleware<
  ThunkDispatch<State, ExtraThunkArg, BasicAction>,
  State,
  ThunkDispatch<State, ExtraThunkArg, BasicAction>
>

// What a value is

/** Made with {}, or with Object.create(null). */
export function isPlainObject(value: Any): value is object {
  if (typeof value !== 'object' || value === null) return false
  const proto = Object.getPrototypeOf(value)
  return proto === Object.prototype || proto === null || Object.getPrototypeOf(proto) === null
}
export function isAction(action: unknown): action is Action<string> {
  return isPlainObject(action) && 'type' in action && typeof action.type === 'string'
}

const kinds = /* @__PURE__ */ new Set(['Symbol', 'Promise', 'WeakMap', 'WeakSet', 'Map', 'Set'])
/** The name of the kind of a value, for the messages. */
function kindOf(value: Any): string {
  if (value === null) return 'null'
  if (typeof value !== 'object') return typeof value
  if (Array.isArray(value)) return 'array'
  if (value instanceof Date) return 'date'
  if (value instanceof Error) return 'error'
  const name = typeof value.constructor === 'function' ? value.constructor.name : ''
  return kinds.has(name) ? name : Object.prototype.toString.call(value).slice(8, -1).toLowerCase().replace(/\s/g, '')
}
function mustBeFunction(value: unknown, what: string): void {
  if (typeof value !== 'function') throw new Error(`Expected the ${what} to be a function. Instead, received: '${kindOf(value)}'`)
}

const observable = /* @__PURE__ */ (() => (typeof Symbol === 'function' && Symbol.observable) || '@@observable')()
const chance = (): string => Math.random().toString(36).substring(7).split('').join('.')
/** The types of the actions of redux itself: a reducer answers them with the state it received. */
export const __DO_NOT_USE__ActionTypes = /* @__PURE__ */ (() => ({
  INIT: `@@redux/INIT${chance()}`,
  REPLACE: `@@redux/REPLACE${chance()}`,
  PROBE_UNKNOWN_ACTION: () => `@@redux/PROBE_UNKNOWN_ACTION${chance()}`
}))()

// The store

const executing = 'while the reducer is executing.'

export function createStore<S, A extends Action, Ext extends {} = {}, StateExt extends {} = {}>(reducer: Reducer<S, A>, enhancer?: StoreEnhancer<Ext, StateExt>): Store<S, A, UnknownIfNonSpecific<StateExt>> & Ext
export function createStore<S, A extends Action, Ext extends {} = {}, StateExt extends {} = {}, PreloadedState = S>(reducer: Reducer<S, A, PreloadedState>, preloadedState?: PreloadedState | undefined, enhancer?: StoreEnhancer<Ext, StateExt>): Store<S, A, UnknownIfNonSpecific<StateExt>> & Ext
export function createStore(reducer: Any, preloaded?: Any, enhancer?: Any, extra?: Any): Any {
  mustBeFunction(reducer, 'root reducer')
  if (typeof enhancer === 'function' && (typeof preloaded === 'function' || typeof extra === 'function')) {
    throw new Error('It looks like you are passing several store enhancers to createStore(). This is not supported. Instead, compose them together to a single function.')
  }
  if (typeof preloaded === 'function' && enhancer === undefined) {
    enhancer = preloaded
    preloaded = undefined
  }
  if (enhancer !== undefined) {
    mustBeFunction(enhancer, 'enhancer')
    return enhancer(createStore)(reducer, preloaded)
  }

  let state = preloaded
  let reducing = false
  // A dispatch calls the functions that were there when it began: a change while they are in use makes a copy.
  let listeners = new Set<{ call: ListenerCallback }>()
  let inUse: typeof listeners | undefined
  const ownList = (): void => {
    if (listeners === inUse) listeners = new Set(listeners)
  }

  function getState(): Any {
    if (reducing) throw new Error(`You may not call store.getState() ${executing} The reducer has already received the state as an argument.`)
    return state
  }
  function subscribe(call: ListenerCallback): Unsubscribe {
    mustBeFunction(call, 'listener')
    if (reducing) throw new Error(`You may not call store.subscribe() ${executing}`)
    const entry = { call }
    let active = true
    ownList()
    listeners.add(entry)
    return () => {
      if (!active) return
      if (reducing) throw new Error(`You may not unsubscribe from a store listener ${executing}`)
      active = false
      ownList()
      listeners.delete(entry)
      inUse = undefined
    }
  }
  function dispatch(action: Any): Any {
    if (!isPlainObject(action)) {
      throw new Error(`Actions must be plain objects. Instead, the actual type was: '${kindOf(action)}'. You may need to add middleware to your store setup to handle dispatching other values, such as 'redux-thunk' to handle dispatching functions.`)
    }
    const { type } = action as Action
    if (type === undefined) throw new Error('Actions may not have an undefined "type" property. You may have misspelled an action type string constant.')
    if (typeof type !== 'string') throw new Error(`Action "type" property must be a string. Instead, the actual type was: '${kindOf(type)}'. Value was: '${type}' (stringified)`)
    if (reducing) throw new Error('Reducers may not dispatch actions.')
    try {
      reducing = true
      state = reducer(state, action)
    } finally {
      reducing = false
    }
    inUse = listeners
    for (const entry of inUse) entry.call()
    return action
  }
  function replaceReducer(next: Any): void {
    mustBeFunction(next, 'nextReducer')
    reducer = next
    dispatch({ type: __DO_NOT_USE__ActionTypes.REPLACE })
  }
  /** For the libraries of observables: from(store). */
  const observe = (): Any => ({
    subscribe(observer: Any) {
      if (typeof observer !== 'object' || observer === null) throw new Error(`Expected the observer to be an object. Instead, received: '${kindOf(observer)}'`)
      const tell = (): void => {
        if (observer.next) observer.next(getState())
      }
      tell()
      return { unsubscribe: subscribe(tell) }
    },
    [observable]() {
      return this
    }
  })

  dispatch({ type: __DO_NOT_USE__ActionTypes.INIT })
  return { dispatch, subscribe, getState, replaceReducer, [observable]: observe }
}
/** The same createStore, for who does not use Redux Toolkit. */
export const legacy_createStore: typeof createStore = (reducer: Any, preloaded?: Any, enhancer?: Any): Any => createStore(reducer, preloaded, enhancer)

// One reducer from many

const mayBeNull = 'If you want this reducer to hold no value, you can return null instead of undefined.'
const notUndefined = "The initial state may not be undefined. If you don't want to set a value for this reducer, you can use null instead of undefined."

/** In development: what is wrong with the state that the reducers received. */
function complaint(state: Any, reducers: Record<string, Reducer>, action: Action, told: Set<string>): string | undefined {
  const names = Object.keys(reducers)
  const where = action?.type === __DO_NOT_USE__ActionTypes.INIT ? 'preloadedState argument passed to createStore' : 'previous state received by the reducer'
  if (!names.length) return 'Store does not have a valid reducer. Make sure the argument passed to combineReducers is an object whose values are reducers.'
  if (!isPlainObject(state)) return `The ${where} has unexpected type of "${kindOf(state)}". Expected argument to be an object with the following keys: "${names.join('", "')}"`
  const unknown = Object.keys(state).filter((key) => !Object.hasOwn(reducers, key) && !told.has(key))
  for (const key of unknown) told.add(key)
  if (!unknown.length || action?.type === __DO_NOT_USE__ActionTypes.REPLACE) return
  return `Unexpected ${unknown.length > 1 ? 'keys' : 'key'} "${unknown.join('", "')}" found in ${where}. Expected to find one of the known reducer keys instead: "${names.join('", "')}". Unexpected keys will be ignored.`
}

/** { user, cart } as one reducer: each one has its own part of the state. */
export function combineReducers<M>(reducers: M): M[keyof M] extends Reducer<Any, Any, Any> | undefined ? Reducer<StateFromReducersMapObject<M>, ActionFromReducersMapObject<M>, Partial<PreloadedStateShapeFromReducersMapObject<M>>> : never
export function combineReducers(reducers: Any): Any {
  const parts: Record<string, Reducer> = {}
  for (const key of Object.keys(reducers)) {
    if (typeof reducers[key] === 'function') parts[key] = reducers[key]
    else if (process.env.NODE_ENV !== 'production' && reducers[key] === undefined) console.error(`No reducer provided for key "${key}"`)
  }
  const keys = Object.keys(parts)
  const calls = Object.values(parts)
  const told = new Set<string>()
  let failure: unknown
  try {
    for (const [i, reducer] of calls.entries()) {
      const { INIT, PROBE_UNKNOWN_ACTION } = __DO_NOT_USE__ActionTypes
      if (reducer(undefined, { type: INIT }) === undefined) {
        throw new Error(`The slice reducer for key "${keys[i]}" returned undefined during initialization. If the state passed to the reducer is undefined, you must explicitly return the initial state. ${notUndefined}`)
      }
      if (reducer(undefined, { type: PROBE_UNKNOWN_ACTION() }) === undefined) {
        throw new Error(`The slice reducer for key "${keys[i]}" returned undefined when probed with a random type. You must return the current state for any unknown actions, unless it is undefined, in which case you must return the initial state. ${notUndefined}`)
      }
    }
  } catch (error) {
    failure = error
  }
  return (state: Any = {}, action: Any): Any => {
    if (failure) throw failure
    if (process.env.NODE_ENV !== 'production') {
      const message = complaint(state, parts, action, told)
      if (message) console.error(message)
    }
    // The new object is only made when a part changed: most actions change one of them.
    let next: Any
    for (let i = 0; i < keys.length; i++) {
      const key = keys[i] as string
      const before = state[key]
      const after = (calls[i] as Reducer)(before, action)
      if (after === undefined) {
        const type = action?.type
        throw new Error(`When called with an action of type ${type ? `"${String(type)}"` : '(unknown type)'}, the slice reducer for key "${key}" returned undefined. To ignore an action, you must explicitly return the previous state. ${mayBeNull}`)
      }
      if (next) next[key] = after
      else if (after !== before) {
        next = {}
        for (let j = 0; j < i; j++) next[keys[j] as string] = state[keys[j] as string]
        next[key] = after
      }
    }
    if (next || keys.length === Object.keys(state).length) return next ?? state
    next = {}
    for (const key of keys) next[key] = state[key]
    return next
  }
}

// Actions and middleware

type Func<T extends Any[], R> = (...a: T) => R
/** compose(a, b, c)(x) is a(b(c(x))). */
export function compose(): <R>(a: R) => R
export function compose<F extends Function>(f: F): F
export function compose<A, T extends Any[], R>(f1: (a: A) => R, f2: Func<T, A>): Func<T, R>
export function compose<A, B, T extends Any[], R>(f1: (b: B) => R, f2: (a: A) => B, f3: Func<T, A>): Func<T, R>
export function compose<A, B, C, T extends Any[], R>(f1: (c: C) => R, f2: (b: B) => C, f3: (a: A) => B, f4: Func<T, A>): Func<T, R>
export function compose<R>(f1: (a: Any) => R, ...funcs: Function[]): (...args: Any[]) => R
export function compose<R>(...funcs: Function[]): (...args: Any[]) => R
export function compose(...funcs: Any[]): Any {
  if (!funcs.length) return (value: Any) => value
  return funcs.reduce((a, b) => (...args: Any[]) => a(b(...args)))
}

/** The functions between dispatch and the reducer: each one receives the action, and decides what goes on. */
export function applyMiddleware(): StoreEnhancer
export function applyMiddleware<Ext1, S>(middleware1: Middleware<Ext1, S, Any>): StoreEnhancer<{ dispatch: Ext1 }>
export function applyMiddleware<Ext1, Ext2, S>(middleware1: Middleware<Ext1, S, Any>, middleware2: Middleware<Ext2, S, Any>): StoreEnhancer<{ dispatch: Ext1 & Ext2 }>
export function applyMiddleware<Ext1, Ext2, Ext3, S>(middleware1: Middleware<Ext1, S, Any>, middleware2: Middleware<Ext2, S, Any>, middleware3: Middleware<Ext3, S, Any>): StoreEnhancer<{ dispatch: Ext1 & Ext2 & Ext3 }>
export function applyMiddleware<Ext1, Ext2, Ext3, Ext4, S>(middleware1: Middleware<Ext1, S, Any>, middleware2: Middleware<Ext2, S, Any>, middleware3: Middleware<Ext3, S, Any>, middleware4: Middleware<Ext4, S, Any>): StoreEnhancer<{ dispatch: Ext1 & Ext2 & Ext3 & Ext4 }>
export function applyMiddleware<Ext1, Ext2, Ext3, Ext4, Ext5, S>(middleware1: Middleware<Ext1, S, Any>, middleware2: Middleware<Ext2, S, Any>, middleware3: Middleware<Ext3, S, Any>, middleware4: Middleware<Ext4, S, Any>, middleware5: Middleware<Ext5, S, Any>): StoreEnhancer<{ dispatch: Ext1 & Ext2 & Ext3 & Ext4 & Ext5 }>
export function applyMiddleware<Ext, S = Any>(...middlewares: Middleware<Any, S, Any>[]): StoreEnhancer<{ dispatch: Ext }>
export function applyMiddleware(...middlewares: Any[]): Any {
  return (create: Any) => (reducer: Any, preloaded: Any) => {
    const store = create(reducer, preloaded)
    let dispatch: Any = () => {
      throw new Error('Dispatching while constructing your middleware is not allowed. Other middleware would not be applied to this dispatch.')
    }
    const api = { getState: store.getState, dispatch: (action: Any, ...args: Any[]) => dispatch(action, ...args) }
    dispatch = compose(...middlewares.map((middleware) => middleware(api)))(store.dispatch)
    return { ...store, dispatch }
  }
}

/** The functions that make actions, already with dispatch: bindActionCreators({ add }, dispatch).add(1). */
export function bindActionCreators<A, C extends ActionCreator<A>>(actionCreator: C, dispatch: Dispatch): C
export function bindActionCreators<A extends ActionCreator<Any>, B extends ActionCreator<Any>>(actionCreator: A, dispatch: Dispatch): B
export function bindActionCreators<A, M extends ActionCreatorsMapObject<A>>(actionCreators: M, dispatch: Dispatch): M
export function bindActionCreators<M extends ActionCreatorsMapObject, N extends ActionCreatorsMapObject>(actionCreators: M, dispatch: Dispatch): N
export function bindActionCreators(creators: Any, dispatch: Dispatch): Any {
  const bind = (creator: Any) =>
    function (this: Any, ...args: Any[]): Any {
      return dispatch(creator.apply(this, args))
    }
  if (typeof creators === 'function') return bind(creators)
  if (typeof creators !== 'object' || creators === null) {
    throw new Error(`bindActionCreators expected an object or a function, but instead received: '${kindOf(creators)}'. Did you write "import ActionCreators from" instead of "import * as ActionCreators from"?`)
  }
  const bound: Any = {}
  for (const key in creators) if (typeof creators[key] === 'function') bound[key] = bind(creators[key])
  return bound
}

// redux-thunk

/** A thunk that also gives a value of yours to the functions: (dispatch, getState, extra) => … */
export function withExtraArgument<State = Any, BasicAction extends Action = AnyAction, ExtraThunkArg = undefined>(extra?: ExtraThunkArg): ThunkMiddleware<State, BasicAction, ExtraThunkArg> {
  return ({ dispatch, getState }) =>
    (next) =>
    (action) =>
      typeof action === 'function' ? action(dispatch, getState, extra) : next(action)
}
/** Lets dispatch receive a function: dispatch(async (dispatch, getState) => { … }). */
export const thunk: ThunkMiddleware = /* @__PURE__ */ withExtraArgument()
