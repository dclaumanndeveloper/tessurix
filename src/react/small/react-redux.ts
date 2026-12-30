/**
 * The hooks and the components of the package react-redux: `<Provider store={store}>`, `useSelector((state) => state.count)`, `useDispatch()`,
 * `useStore()` and `connect(...)`. The store is made by `@tessurix/runtime/small/redux-toolkit` or `@tessurix/runtime/small/redux`.
 */
// biome-ignore-all lint/complexity/noBannedTypes: {} is "adds nothing" in the types.
// biome-ignore-all lint/style/useShorthandFunctionType: the types of an interface are found again by TypeScript.
// biome-ignore-all lint/correctness/noUnusedVariables: people write the type parameters of connect in this order.
// biome-ignore-all lint/suspicious/noConfusingVoidType: the names and the types are the ones of the package.
import {
  type ClassAttributes, type ComponentClass, type ComponentType, type Context, createContext, createElement, type ForwardRefExoticComponent, type FunctionComponent, forwardRef as withRef, type JSX, type MemoExoticComponent, memo,
  type ReactElement, type ReactNode, useCallback, useContext, useDebugValue, useEffect, useLayoutEffect, useMemo, useRef, useSyncExternalStore
} from 'react'
import { type Action, type Dispatch, isPlainObject, type Store, type UnknownAction } from '../../small/redux.js'

declare const process: { env: { NODE_ENV?: string } }
// biome-ignore lint/suspicious/noExplicitAny: the types of the package are open.
type Any = any
type NoInfer<T> = [T][T extends unknown ? 0 : never]
export type EqualityFn<T> = (a: T, b: T) => boolean
export type ExtendedEqualityFn<T, P> = (a: T, b: T, c: P, d: P) => boolean
export type AnyIfEmpty<T extends object> = keyof T extends never ? Any : T
export type DistributiveOmit<T, K extends keyof T> = T extends unknown ? Omit<T, K> : never
export interface DispatchProp<A extends Action<string> = UnknownAction> {
  dispatch: Dispatch<A>
}
export type Matching<InjectedProps, DecorationTargetProps> = {
  [P in keyof DecorationTargetProps]: P extends keyof InjectedProps
    ? InjectedProps[P] extends DecorationTargetProps[P]
      ? DecorationTargetProps[P]
      : InjectedProps[P]
    : DecorationTargetProps[P]
}
export type Shared<InjectedProps, DecorationTargetProps> = {
  [P in Extract<keyof InjectedProps, keyof DecorationTargetProps>]?: InjectedProps[P] extends DecorationTargetProps[P]
    ? DecorationTargetProps[P]
    : never
}
export type GetProps<C> =
  C extends ComponentType<infer P> ? (C extends ComponentClass<P> ? ClassAttributes<InstanceType<C>> & P : P) : never
export type GetLibraryManagedProps<C> = JSX.LibraryManagedAttributes<C, GetProps<C>>
export type ConnectedComponent<C extends ComponentType<Any>, P> = FunctionComponent<P> &
  NonReactStatics<C> & {
    WrappedComponent: C
  }
export type ConnectPropsMaybeWithoutContext<TActualOwnProps> = TActualOwnProps extends {
  context: Any
}
  ? Omit<ConnectProps, 'context'>
  : ConnectProps
type Identity<T> = T
export type Mapped<T> = Identity<{
  [k in keyof T]: T[k]
}>
export type InferableComponentEnhancerWithProps<TInjectedProps, TNeedsProps> = <
  C extends ComponentType<Matching<TInjectedProps, GetProps<C>>>
>(
  component: C
) => ConnectedComponent<
  C,
  Mapped<
    DistributiveOmit<GetLibraryManagedProps<C>, keyof Shared<TInjectedProps, GetLibraryManagedProps<C>>> &
      TNeedsProps &
      ConnectPropsMaybeWithoutContext<TNeedsProps & GetProps<C>>
  >
>
export type InferableComponentEnhancer<TInjectedProps> = InferableComponentEnhancerWithProps<TInjectedProps, {}>
export type InferThunkActionCreatorType<TActionCreator extends (...args: Any[]) => Any> = TActionCreator extends (
  ...args: infer TParams
) => (...args: Any[]) => infer TReturn
  ? (...args: TParams) => TReturn
  : TActionCreator
export type HandleThunkActionCreator<TActionCreator> = TActionCreator extends (...args: Any[]) => Any
  ? InferThunkActionCreatorType<TActionCreator>
  : TActionCreator
export type ResolveThunks<TDispatchProps> = TDispatchProps extends {
  [key: string]: Any
}
  ? {
      [C in keyof TDispatchProps]: HandleThunkActionCreator<TDispatchProps[C]>
    }
  : TDispatchProps
export interface TypedUseSelectorHook<TState> {
  <TSelected>(selector: (state: TState) => TSelected, equalityFn?: EqualityFn<TSelected>): TSelected
  <Selected = unknown>(selector: (state: TState) => Selected, options?: UseSelectorOptions<Selected>): Selected
}
export interface ReactReduxContextValue<SS = Any, A extends Action<string> = UnknownAction>
  extends Pick<ProviderProps, 'stabilityCheck' | 'identityFunctionCheck'> {
  store: Store<SS, A>
  subscription: Subscription
  getServerState?: () => SS
}
export type ReactReduxContextInstance = typeof ReactReduxContext
export interface ProviderProps<A extends Action<string> = UnknownAction, S = unknown> {
  store: Store<S, A>
  serverState?: S
  context?: Context<ReactReduxContextValue<S, A> | null>
  stabilityCheck?: DevModeCheckFrequency
  identityFunctionCheck?: DevModeCheckFrequency
  children: ReactNode
}
type MapStateToPropsParamForMergeProps<TStateProps, TOwnProps, State> =
  ((state: State, ownProps: TOwnProps) => TStateProps | MapStateToProps<TStateProps, TOwnProps, State>) | null | undefined
export interface ConnectProps {
  context?: ReactReduxContextInstance
  store?: Store
}
export type ConnectedProps<TConnector> =
  TConnector extends InferableComponentEnhancerWithProps<infer TInjectedProps, Any>
    ? unknown extends TInjectedProps
      ? TConnector extends InferableComponentEnhancer<infer TInjectedProps>
        ? TInjectedProps
        : never
      : TInjectedProps
    : never
export interface ConnectOptions<State = unknown, TStateProps = {}, TOwnProps = {}, TMergedProps = {}> {
  forwardRef?: boolean
  context?: typeof ReactReduxContext
  areStatesEqual?: (nextState: State, prevState: State, nextOwnProps: TOwnProps, prevOwnProps: TOwnProps) => boolean
  areOwnPropsEqual?: (nextOwnProps: TOwnProps, prevOwnProps: TOwnProps) => boolean
  areStatePropsEqual?: (nextStateProps: TStateProps, prevStateProps: TStateProps) => boolean
  areMergedPropsEqual?: (nextMergedProps: TMergedProps, prevMergedProps: TMergedProps) => boolean
}
export interface Connect<DefaultState = unknown> {
  (): InferableComponentEnhancer<DispatchProp>
  <TStateProps = {}, no_dispatch = {}, TOwnProps = {}, State = DefaultState>(
    mapStateToProps: MapStateToPropsFactory<TStateProps, TOwnProps, State>
  ): InferableComponentEnhancerWithProps<TStateProps & DispatchProp, TOwnProps>
  <TStateProps = {}, no_dispatch = {}, TOwnProps = {}, State = DefaultState>(
    mapStateToProps: MapStateToProps<TStateProps, TOwnProps, State> | null | undefined
  ): InferableComponentEnhancerWithProps<TStateProps & DispatchProp, TOwnProps>
  <no_state = {}, TDispatchProps = {}, TOwnProps = {}>(
    mapStateToProps: null | undefined,
    mapDispatchToProps: MapDispatchToPropsFactory<TDispatchProps, TOwnProps>
  ): InferableComponentEnhancerWithProps<TDispatchProps, TOwnProps>
  <no_state = {}, TDispatchProps = {}, TOwnProps = {}>(
    mapStateToProps: null | undefined,
    mapDispatchToProps: MapDispatchToPropsFunction<TDispatchProps, TOwnProps>
  ): InferableComponentEnhancerWithProps<TDispatchProps, TOwnProps>
  <no_state = {}, TDispatchProps = {}, TOwnProps = {}>(
    mapStateToProps: null | undefined,
    mapDispatchToProps: MapDispatchToProps<TDispatchProps, TOwnProps>
  ): InferableComponentEnhancerWithProps<ResolveThunks<TDispatchProps>, TOwnProps>
  <TStateProps = {}, TDispatchProps = {}, TOwnProps = {}, State = DefaultState>(
    mapStateToProps: MapStateToPropsFactory<TStateProps, TOwnProps, State>,
    mapDispatchToProps: MapDispatchToPropsFactory<TDispatchProps, TOwnProps>
  ): InferableComponentEnhancerWithProps<TStateProps & TDispatchProps, TOwnProps>
  <TStateProps = {}, TDispatchProps = {}, TOwnProps = {}, State = DefaultState>(
    mapStateToProps: MapStateToPropsFactory<TStateProps, TOwnProps, State>,
    mapDispatchToProps: MapDispatchToPropsFunction<TDispatchProps, TOwnProps>
  ): InferableComponentEnhancerWithProps<TStateProps & TDispatchProps, TOwnProps>
  <TStateProps = {}, TDispatchProps = {}, TOwnProps = {}, State = DefaultState>(
    mapStateToProps: MapStateToProps<TStateProps, TOwnProps, State> | null | undefined,
    mapDispatchToProps: MapDispatchToPropsFactory<TDispatchProps, TOwnProps>
  ): InferableComponentEnhancerWithProps<TStateProps & TDispatchProps, TOwnProps>
  <TStateProps = {}, TDispatchProps = {}, TOwnProps = {}, State = DefaultState>(
    mapStateToProps: MapStateToProps<TStateProps, TOwnProps, State> | null | undefined,
    mapDispatchToProps: MapDispatchToPropsFunction<TDispatchProps, TOwnProps>
  ): InferableComponentEnhancerWithProps<TStateProps & TDispatchProps, TOwnProps>
  <TStateProps = {}, TDispatchProps = {}, TOwnProps = {}, State = DefaultState>(
    mapStateToProps: MapStateToPropsFactory<TStateProps, TOwnProps, State>,
    mapDispatchToProps: null | undefined
  ): InferableComponentEnhancerWithProps<TStateProps, TOwnProps>
  <TStateProps = {}, TDispatchProps = {}, TOwnProps = {}, State = DefaultState>(
    mapStateToProps: MapStateToProps<TStateProps, TOwnProps, State> | null | undefined,
    mapDispatchToProps: null | undefined
  ): InferableComponentEnhancerWithProps<TStateProps, TOwnProps>
  <TStateProps = {}, TDispatchProps = {}, TOwnProps = {}, State = DefaultState>(
    mapStateToProps: MapStateToPropsFactory<TStateProps, TOwnProps, State>,
    mapDispatchToProps: MapDispatchToProps<TDispatchProps, TOwnProps>
  ): InferableComponentEnhancerWithProps<TStateProps & ResolveThunks<TDispatchProps>, TOwnProps>
  <TStateProps = {}, TDispatchProps = {}, TOwnProps = {}, State = DefaultState>(
    mapStateToProps: MapStateToProps<TStateProps, TOwnProps, State> | null | undefined,
    mapDispatchToProps: MapDispatchToProps<TDispatchProps, TOwnProps>
  ): InferableComponentEnhancerWithProps<TStateProps & ResolveThunks<TDispatchProps>, TOwnProps>
  <no_state = {}, no_dispatch = {}, TOwnProps = {}, TMergedProps = {}>(
    mapStateToProps: null | undefined,
    mapDispatchToProps: null | undefined,
    mergeProps: MergeProps<undefined, DispatchProp, TOwnProps, TMergedProps>
  ): InferableComponentEnhancerWithProps<TMergedProps, TOwnProps>
  <TStateProps = {}, no_dispatch = {}, TOwnProps = {}, TMergedProps = {}, State = DefaultState>(
    mapStateToProps: MapStateToPropsParamForMergeProps<TStateProps, TOwnProps, State>,
    mapDispatchToProps: null | undefined,
    mergeProps: MergeProps<TStateProps, DispatchProp, TOwnProps, TMergedProps>
  ): InferableComponentEnhancerWithProps<TMergedProps, TOwnProps>
  <no_state = {}, TDispatchProps = {}, TOwnProps = {}, TMergedProps = {}>(
    mapStateToProps: null | undefined,
    mapDispatchToProps: MapDispatchToPropsParam<TDispatchProps, TOwnProps>,
    mergeProps: MergeProps<undefined, TDispatchProps, TOwnProps, TMergedProps>
  ): InferableComponentEnhancerWithProps<TMergedProps, TOwnProps>
  <TStateProps = {}, no_dispatch = {}, TOwnProps = {}, State = DefaultState>(
    mapStateToProps: MapStateToPropsFactory<TStateProps, TOwnProps, State>,
    mapDispatchToProps: null | undefined,
    mergeProps: null | undefined,
    options: ConnectOptions<State, TStateProps, TOwnProps>
  ): InferableComponentEnhancerWithProps<DispatchProp & TStateProps, TOwnProps>
  <TStateProps = {}, no_dispatch = {}, TOwnProps = {}, State = DefaultState>(
    mapStateToProps: MapStateToProps<TStateProps, TOwnProps, State> | null | undefined,
    mapDispatchToProps: null | undefined,
    mergeProps: null | undefined,
    options: ConnectOptions<State, TStateProps, TOwnProps>
  ): InferableComponentEnhancerWithProps<DispatchProp & TStateProps, TOwnProps>
  <TStateProps = {}, TDispatchProps = {}, TOwnProps = {}>(
    mapStateToProps: null | undefined,
    mapDispatchToProps: MapDispatchToPropsFactory<TDispatchProps, TOwnProps>,
    mergeProps: null | undefined,
    options: ConnectOptions<{}, TStateProps, TOwnProps>
  ): InferableComponentEnhancerWithProps<TDispatchProps, TOwnProps>
  <TStateProps = {}, TDispatchProps = {}, TOwnProps = {}>(
    mapStateToProps: null | undefined,
    mapDispatchToProps: MapDispatchToPropsFunction<TDispatchProps, TOwnProps>,
    mergeProps: null | undefined,
    options: ConnectOptions<{}, TStateProps, TOwnProps>
  ): InferableComponentEnhancerWithProps<TDispatchProps, TOwnProps>
  <TStateProps = {}, TDispatchProps = {}, TOwnProps = {}>(
    mapStateToProps: null | undefined,
    mapDispatchToProps: MapDispatchToProps<TDispatchProps, TOwnProps>,
    mergeProps: null | undefined,
    options: ConnectOptions<{}, TStateProps, TOwnProps>
  ): InferableComponentEnhancerWithProps<ResolveThunks<TDispatchProps>, TOwnProps>
  <TStateProps = {}, TDispatchProps = {}, TOwnProps = {}, State = DefaultState>(
    mapStateToProps: MapStateToPropsFactory<TStateProps, TOwnProps, State>,
    mapDispatchToProps: MapDispatchToPropsFactory<TDispatchProps, TOwnProps>,
    mergeProps: null | undefined,
    options: ConnectOptions<State, TStateProps, TOwnProps>
  ): InferableComponentEnhancerWithProps<TStateProps & TDispatchProps, TOwnProps>
  <TStateProps = {}, TDispatchProps = {}, TOwnProps = {}, State = DefaultState>(
    mapStateToProps: MapStateToPropsFactory<TStateProps, TOwnProps, State>,
    mapDispatchToProps: MapDispatchToPropsFunction<TDispatchProps, TOwnProps>,
    mergeProps: null | undefined,
    options: ConnectOptions<State, TStateProps, TOwnProps>
  ): InferableComponentEnhancerWithProps<TStateProps & TDispatchProps, TOwnProps>
  <TStateProps = {}, TDispatchProps = {}, TOwnProps = {}, State = DefaultState>(
    mapStateToProps: MapStateToProps<TStateProps, TOwnProps, State> | null | undefined,
    mapDispatchToProps: MapDispatchToPropsFactory<TDispatchProps, TOwnProps>,
    mergeProps: null | undefined,
    options: ConnectOptions<State, TStateProps, TOwnProps>
  ): InferableComponentEnhancerWithProps<TStateProps & TDispatchProps, TOwnProps>
  <TStateProps = {}, TDispatchProps = {}, TOwnProps = {}, State = DefaultState>(
    mapStateToProps: MapStateToProps<TStateProps, TOwnProps, State> | null | undefined,
    mapDispatchToProps: MapDispatchToPropsFunction<TDispatchProps, TOwnProps>,
    mergeProps: null | undefined,
    options: ConnectOptions<State, TStateProps, TOwnProps>
  ): InferableComponentEnhancerWithProps<TStateProps & TDispatchProps, TOwnProps>
  <TStateProps = {}, TDispatchProps = {}, TOwnProps = {}, State = DefaultState>(
    mapStateToProps: MapStateToPropsFactory<TStateProps, TOwnProps, State>,
    mapDispatchToProps: MapDispatchToProps<TDispatchProps, TOwnProps>,
    mergeProps: null | undefined,
    options: ConnectOptions<State, TStateProps, TOwnProps>
  ): InferableComponentEnhancerWithProps<TStateProps & ResolveThunks<TDispatchProps>, TOwnProps>
  <TStateProps = {}, TDispatchProps = {}, TOwnProps = {}, State = DefaultState>(
    mapStateToProps: MapStateToProps<TStateProps, TOwnProps, State> | null | undefined,
    mapDispatchToProps: MapDispatchToProps<TDispatchProps, TOwnProps>,
    mergeProps: null | undefined,
    options: ConnectOptions<State, TStateProps, TOwnProps>
  ): InferableComponentEnhancerWithProps<TStateProps & ResolveThunks<TDispatchProps>, TOwnProps>
  <TStateProps = {}, TDispatchProps = {}, TOwnProps = {}, TMergedProps = {}, State = DefaultState>(
    mapStateToProps: MapStateToPropsParamForMergeProps<TStateProps, TOwnProps, State>,
    mapDispatchToProps: MapDispatchToPropsParam<TDispatchProps, TOwnProps>,
    mergeProps: MergeProps<TStateProps, TDispatchProps, TOwnProps, TMergedProps>,
    options?: ConnectOptions<State, TStateProps, TOwnProps, TMergedProps>
  ): InferableComponentEnhancerWithProps<TMergedProps, TOwnProps>
}
export type SelectorFactory<S, TProps, TOwnProps, TFactoryOptions> = (
  dispatch: Dispatch<Action<string>>,
  factoryOptions: TFactoryOptions
) => Selector<S, TProps, TOwnProps>
export type Selector<S, TProps, TOwnProps = null> = TOwnProps extends null | undefined
  ? (state: S) => TProps
  : (state: S, ownProps: TOwnProps) => TProps
export type MapStateToProps<TStateProps, TOwnProps, State> = (state: State, ownProps: TOwnProps) => TStateProps
export type MapStateToPropsFactory<TStateProps, TOwnProps, State> = (
  initialState: State,
  ownProps: TOwnProps
) => MapStateToProps<TStateProps, TOwnProps, State>
export type MapStateToPropsParam<TStateProps, TOwnProps, State> =
  MapStateToPropsFactory<TStateProps, TOwnProps, State> | MapStateToProps<TStateProps, TOwnProps, State> | null | undefined
export type MapDispatchToPropsFunction<TDispatchProps, TOwnProps> = (
  dispatch: Dispatch<Action<string>>,
  ownProps: TOwnProps
) => TDispatchProps
export type MapDispatchToProps<TDispatchProps, TOwnProps> = MapDispatchToPropsFunction<TDispatchProps, TOwnProps> | TDispatchProps
export type MapDispatchToPropsFactory<TDispatchProps, TOwnProps> = (
  dispatch: Dispatch<Action<string>>,
  ownProps: TOwnProps
) => MapDispatchToPropsFunction<TDispatchProps, TOwnProps>
export type MapDispatchToPropsParam<TDispatchProps, TOwnProps> =
  MapDispatchToPropsFactory<TDispatchProps, TOwnProps> | MapDispatchToProps<TDispatchProps, TOwnProps>
export type MapDispatchToPropsNonObject<TDispatchProps, TOwnProps> =
  MapDispatchToPropsFactory<TDispatchProps, TOwnProps> | MapDispatchToPropsFunction<TDispatchProps, TOwnProps>
export type MergeProps<TStateProps, TDispatchProps, TOwnProps, TMergedProps> = (
  stateProps: TStateProps,
  dispatchProps: TDispatchProps,
  ownProps: TOwnProps
) => TMergedProps
export interface UseDispatch<DispatchType extends Dispatch<UnknownAction> = Dispatch<UnknownAction>> {
  <AppDispatch extends DispatchType = DispatchType>(): AppDispatch
  withTypes: <OverrideDispatchType extends DispatchType>() => UseDispatch<OverrideDispatchType>
}
export type DevModeCheckFrequency = 'never' | 'once' | 'always'
export interface DevModeChecks {
  stabilityCheck: DevModeCheckFrequency
  identityFunctionCheck: DevModeCheckFrequency
}
export interface UseSelectorOptions<Selected = unknown> {
  equalityFn?: EqualityFn<Selected>
  devModeChecks?: Partial<DevModeChecks>
}
export interface UseSelector<StateType = unknown> {
  <TState extends StateType = StateType, Selected = unknown>(
    selector: (state: TState) => Selected,
    equalityFnOrOptions?: EqualityFn<Selected> | UseSelectorOptions<Selected>
  ): Selected
  withTypes: <OverrideStateType extends StateType>() => UseSelector<OverrideStateType>
}
export type ExtractStoreActionType<StoreType extends Store> = StoreType extends Store<Any, infer ActionType> ? ActionType : never
export interface UseStore<StoreType extends Store> {
  (): StoreType
  <
    StateType extends ReturnType<StoreType['getState']> = ReturnType<StoreType['getState']>,
    ActionType extends Action = ExtractStoreActionType<Store>
  >(): Store<StateType, ActionType>
  withTypes: <OverrideStoreType extends StoreType>() => UseStore<OverrideStoreType>
}
export interface Subscription {
  addNestedSub: (listener: () => void) => () => void
  notifyNestedSubs: () => void
  handleChangeWrapper: () => void
  isSubscribed: () => boolean
  onStateChange?: (() => void) | null
  trySubscribe: () => void
  tryUnsubscribe: () => void
  getListeners: () => { get: () => unknown[]; notify: () => void }
}
export type NonReactStatics<Source, C extends { [key: string]: true } = {}> = {
  [key in Exclude<
    keyof Source,
    Source extends MemoExoticComponent<Any>
      ? '$$typeof' | 'compare' | 'defaultProps' | 'displayName' | 'propTypes' | 'type' | keyof C
      : Source extends ForwardRefExoticComponent<Any>
        ? '$$typeof' | 'render' | 'defaultProps' | 'displayName' | 'propTypes' | keyof C
        : Kept | keyof C
  >]: Source[key]
}

const useBeforePaint = typeof document === 'undefined' ? useEffect : useLayoutEffect
const same = (a: unknown, b: unknown): boolean => a === b
/** Says if both have the same names with the same values, one level deep. */
export function shallowEqual(a: Any, b: Any): boolean {
  if (Object.is(a, b)) return true
  if (typeof a !== 'object' || a === null || typeof b !== 'object' || b === null) return false
  const names = Object.keys(a)
  if (names.length !== Object.keys(b).length) return false
  for (const name of names) if (!Object.hasOwn(b, name) || !Object.is(a[name], b[name])) return false
  return true
}
/** React groups the updates by itself: it only calls. */
export function batch(callback: () => void): void {
  callback()
}

/** Who listens below a component. With a parent it hears the store after the parent, so that a component never reads the state with old props. */
function createSubscription(store: Any, parent?: Subscription): Subscription {
  type Entry = { call: () => void }
  let stop: (() => void) | undefined
  let entries = new Set<Entry>()
  let amount = 0
  let self = false
  const start = (): void => {
    amount++
    stop ??= parent ? parent.addNestedSub(subscription.handleChangeWrapper) : (store.subscribe(subscription.handleChangeWrapper) as () => void)
  }
  const end = (): void => {
    if (--amount || !stop) return
    stop()
    stop = undefined
    entries = new Set()
  }
  const subscription: Subscription = {
    addNestedSub(call) {
      start()
      const entry = { call }
      entries.add(entry)
      return () => {
        if (entries.delete(entry)) end()
      }
    },
    notifyNestedSubs() {
      for (const entry of entries) entry.call()
    },
    handleChangeWrapper: () => subscription.onStateChange?.(),
    isSubscribed: () => self,
    trySubscribe() {
      if (self) return
      self = true
      start()
    },
    tryUnsubscribe() {
      if (!self) return
      self = false
      end()
    },
    getListeners: () => ({ get: () => [...entries], notify: subscription.notifyNestedSubs })
  }
  return subscription
}

/** The store that `<Provider>` gives. It is the same one of the package react-redux, for libraries that bring it. */
export const ReactReduxContext: Context<ReactReduxContextValue | null> = /* @__PURE__ */ (() => {
  const place = globalThis as Any
  const key = Symbol.for('react-redux-context')
  const known: Map<unknown, Context<Any>> = (place[key] ??= new Map())
  let found = known.get(createContext)
  if (!found) {
    found = createContext<Any>(null)
    if (process.env.NODE_ENV !== 'production') found.displayName = 'ReactRedux'
    known.set(createContext, found)
  }
  return found
})()

/** Gives the store to what is in it. `serverState` is the state that the server used, for the first render. */
export function Provider<A extends Action<string> = UnknownAction, S = unknown>(props: ProviderProps<A, S>): ReactElement {
  const { children, context, serverState, store } = props
  const value = useMemo(() => {
    const base = { store, subscription: createSubscription(store), getServerState: serverState == null ? undefined : () => serverState }
    return process.env.NODE_ENV === 'production' ? base : { ...base, stabilityCheck: props.stabilityCheck ?? 'once', identityFunctionCheck: props.identityFunctionCheck ?? 'once' }
  }, [store, serverState])
  const before = useMemo(() => store.getState(), [store])
  useBeforePaint(() => {
    const { subscription } = value
    subscription.onStateChange = subscription.notifyNestedSubs
    subscription.trySubscribe()
    if (before !== store.getState()) subscription.notifyNestedSubs()
    return () => {
      subscription.tryUnsubscribe()
      subscription.onStateChange = null
    }
  }, [value, before])
  return createElement((context || ReactReduxContext).Provider as Any, { value }, children)
}

const contextHook = (context: Context<Any>) => (): ReactReduxContextValue => {
  const value = useContext(context)
  if (process.env.NODE_ENV !== 'production' && !value) throw new Error('could not find react-redux context value; please ensure the component is wrapped in a <Provider>')
  return value
}
const typed = <F extends object>(hook: F): Any => Object.assign(hook, { withTypes: () => hook })

export function createStoreHook<StateType = unknown, ActionType extends Action = Action>(context: Context<ReactReduxContextValue<StateType, ActionType & Any> | null> = ReactReduxContext as Any): UseStore<Store<StateType, ActionType>> {
  const useIt = contextHook(context)
  return typed(() => useIt().store)
}
export const useStore: UseStore<Store<unknown, Action>> = /* @__PURE__ */ createStoreHook()

export function createDispatchHook<StateType = unknown, ActionType extends Action = UnknownAction>(context: Context<ReactReduxContextValue<StateType, ActionType & Any> | null> = ReactReduxContext as Any): UseDispatch<Dispatch<ActionType>> {
  const useIt = contextHook(context)
  return typed(() => useIt().store.dispatch)
}
export const useDispatch: UseDispatch<Dispatch<UnknownAction>> = /* @__PURE__ */ createDispatchHook()

/** Development only: a selector that gives another value for the same state, or the whole state, makes useless renders. */
function useChecked(selector: (state: Any) => Any, equal: EqualityFn<Any>, options: UseSelectorOptions<Any>, context: ReactReduxContextValue): (state: Any) => Any {
  const first = useRef(true)
  const check = (state: Any): Any => {
    const selected = selector(state)
    const { stabilityCheck, identityFunctionCheck } = { stabilityCheck: context.stabilityCheck, identityFunctionCheck: context.identityFunctionCheck, ...options.devModeChecks }
    const now = (when: DevModeCheckFrequency | undefined): boolean => when === 'always' || (when === 'once' && first.current)
    const name = selector.name || 'unknown'
    if (now(stabilityCheck)) {
      const selected2 = selector(state)
      if (!equal(selected, selected2)) {
        console.warn(`Selector ${name} returned a different result when called with the same parameters. This can lead to unnecessary rerenders.\nSelectors that return a new reference (such as an object or an array) should be memoized: https://redux.js.org/usage/deriving-data-selectors#optimizing-selectors-with-memoization`, { state, selected, selected2, stack: new Error().stack })
      }
    }
    if (now(identityFunctionCheck) && selected === state) {
      console.warn(`Selector ${name} returned the root state when called. This can lead to unnecessary rerenders.\nSelectors that return the entire state are almost certainly a mistake, as they will cause a rerender whenever *anything* in state changes.`, { stack: new Error().stack })
    }
    first.current = false
    return selected
  }
  return useCallback(check, [selector])
}

type Cache = { full: boolean; value: Any; selector?: unknown; equal?: unknown; getState?: unknown; getServerState?: unknown; now: () => Any; server: () => Any }
/** The functions that React reads the value with: they run the selector once for each state, and keep the old value when it is equal. */
function snapshots(cache: Cache, selector: (state: Any) => Any, equal: EqualityFn<Any>, getState: () => Any, getServerState: (() => Any) | undefined): void {
  let ready = false
  let lastState: Any
  let last: Any
  const select = (state: Any): Any => {
    if (ready && Object.is(lastState, state)) return last
    const next = selector(state)
    const old = ready ? last : cache.value
    last = (ready || cache.full) && equal(old, next) ? old : next
    lastState = state
    ready = cache.full = true
    cache.value = last
    return last
  }
  Object.assign(cache, { selector, equal, getState, getServerState, now: () => select(getState()), server: () => select((getServerState || getState)()) })
}

export function createSelectorHook(context: Context<ReactReduxContextValue<Any, Any> | null> = ReactReduxContext): UseSelector {
  const useIt = contextHook(context)
  return typed(<TState, Selected>(selector: (state: TState) => Selected, options: EqualityFn<NoInfer<Selected>> | UseSelectorOptions<NoInfer<Selected>> = {}): Selected => {
    const equal = typeof options === 'function' ? options : options.equalityFn === undefined ? same : options.equalityFn
    if (process.env.NODE_ENV !== 'production') {
      if (!selector) throw new Error('You must pass a selector to useSelector')
      if (typeof selector !== 'function') throw new Error('You must pass a function as a selector to useSelector')
      if (typeof equal !== 'function') throw new Error('You must pass a function as an equality function to useSelector')
    }
    const value = useIt()
    const { store, subscription, getServerState } = value
    const run = process.env.NODE_ENV === 'production' ? selector : useChecked(selector, equal, typeof options === 'function' ? {} : options, value)
    const ref = useRef<Cache>(null as Any)
    ref.current ??= { full: false, value: undefined } as Cache
    const cache = ref.current
    if (cache.selector !== run || cache.equal !== equal || cache.getState !== store.getState || cache.getServerState !== getServerState) snapshots(cache, run, equal, store.getState, getServerState)
    const selected = useSyncExternalStore(subscription.addNestedSub, cache.now, cache.server)
    useDebugValue(selected)
    return selected
  })
}
/** A part of the state; the component renders again when it changes. */
export const useSelector: UseSelector = /* @__PURE__ */ createSelectorHook()

type Mapper = ((from: Any, ownProps: Any) => Any) & { own: boolean }
type Options = { displayName: string; wrappedComponentName: string }
const fail = (message: string): void => console.error(message)
function mustBePlain(value: unknown, displayName: string, name: string): void {
  if (process.env.NODE_ENV !== 'production' && !isPlainObject(value)) fail(`${name}() in ${displayName} must return a plain object. Instead received ${value}.`)
}
function invalid(value: unknown, name: string, { wrappedComponentName }: Options): never {
  throw new Error(`Invalid value of type ${typeof value} for ${name} argument when connecting component ${wrappedComponentName}.`)
}
const constant = (value: Any): Mapper => Object.assign(() => value, { own: false })
/** `mapState` and `mapDispatch`: they can give a function in the first call, and only the ones that ask for the props get them. */
function mapperOf(map: Any, name: string, { displayName }: Options): Mapper {
  const wants = (fn: Any): boolean => (fn.dependsOnOwnProps == null ? fn.length !== 1 : Boolean(fn.dependsOnOwnProps))
  const call = (from: Any, ownProps: Any): Any => run(from, mapper.own ? ownProps : undefined)
  let run = (from: Any, ownProps: Any): Any => {
    run = map
    mapper.own = wants(map)
    let props = call(from, ownProps)
    if (typeof props === 'function') {
      run = props
      mapper.own = wants(props)
      props = call(from, ownProps)
    }
    mustBePlain(props, displayName, name)
    return props
  }
  const mapper: Mapper = Object.assign(call, { own: true })
  return mapper
}
function mergerOf(merge: Any, { displayName }: Options, equal: EqualityFn<Any>): (state: Any, dispatch: Any, own: Any) => Any {
  let ready = false
  let last: Any
  return (state, dispatch, own) => {
    const next = merge(state, dispatch, own)
    if (ready) {
      if (!equal(next, last)) last = next
      return last
    }
    ready = true
    last = next
    mustBePlain(last, displayName, 'mergeProps')
    return last
  }
}

const KEPT = 'childContextTypes contextType contextTypes defaultProps displayName getDefaultProps getDerivedStateFromError getDerivedStateFromProps mixins propTypes type name length prototype caller callee arguments arity $$typeof render compare'
type Kept =
  | 'childContextTypes' | 'contextType' | 'contextTypes' | 'defaultProps' | 'displayName' | 'getDefaultProps' | 'getDerivedStateFromError' | 'getDerivedStateFromProps' | 'mixins' | 'propTypes' | 'type'
  | 'name' | 'length' | 'prototype' | 'caller' | 'callee' | 'arguments' | 'arity'
/** The static members of the component go to the one that wraps it, except the ones that React uses. */
function withStatics<T extends object>(target: T, source: Any): T {
  if (typeof source !== 'object' && typeof source !== 'function') return target
  const parent = Object.getPrototypeOf(source)
  if (parent && parent !== Object.prototype) withStatics(target, parent)
  const kept = new Set<unknown>(KEPT.split(' '))
  if (typeof source === 'function' && !('render' in target)) kept.delete('render')
  for (const key of Reflect.ownKeys(source)) {
    if (kept.has(key)) continue
    try {
      Object.defineProperty(target, key, Object.getOwnPropertyDescriptor(source, key) as PropertyDescriptor)
    } catch {
      // A member that can not be written stays as it is.
    }
  }
  return target
}
const isReact = (value: Any, ...names: string[]): boolean => names.some((name) => value === Symbol.for(`react.${name}`))
const isComponent = (type: Any): boolean =>
  typeof type === 'string' || typeof type === 'function' || isReact(type, 'fragment', 'profiler', 'strict_mode', 'suspense', 'suspense_list', 'offscreen') ||
  (typeof type === 'object' && type !== null && (isReact(type.$$typeof, 'lazy', 'memo', 'context', 'consumer', 'forward_ref', 'client.reference') || type.getModuleId !== undefined))
const textOf = (value: unknown): string => {
  try {
    return JSON.stringify(value)
  } catch {
    return String(value)
  }
}
let toldPure = false

function connectWith(mapState?: Any, mapDispatch?: Any, mergeProps?: Any, options: ConnectOptions<Any, Any, Any, Any> & { pure?: unknown } = {}): Any {
  const { areStatesEqual = same, areOwnPropsEqual = shallowEqual, areStatePropsEqual = shallowEqual, areMergedPropsEqual = shallowEqual, forwardRef = false, context = ReactReduxContext } = options
  if (process.env.NODE_ENV !== 'production' && options.pure !== undefined && !toldPure) {
    toldPure = true
    fail('The `pure` option has been removed. `connect` is now always a "pure/memoized" component')
  }
  const listens = Boolean(mapState)

  /** The props of the component for a state and its own props; each part is only made again when what it reads changes. */
  function propsWith(dispatch: Dispatch<Any>, names: Options): (state: Any, own: Any) => Any {
    const stateOf = !mapState ? constant({}) : typeof mapState === 'function' ? mapperOf(mapState, 'mapStateToProps', names) : invalid(mapState, 'mapStateToProps', names)
    const actionsOf =
      mapDispatch && typeof mapDispatch === 'object' ? constant(actionsBound(mapDispatch, dispatch)) :
      !mapDispatch ? constant({ dispatch }) :
      typeof mapDispatch === 'function' ? mapperOf(mapDispatch, 'mapDispatchToProps', names) : invalid(mapDispatch, 'mapDispatchToProps', names)
    const merge = !mergeProps ? (s: Any, d: Any, own: Any) => ({ ...own, ...s, ...d }) : typeof mergeProps === 'function' ? mergerOf(mergeProps, names, areMergedPropsEqual) : invalid(mergeProps, 'mergeProps', names)
    let ready = false
    let state: Any
    let own: Any
    let fromState: Any
    let fromDispatch: Any
    let merged: Any
    return (nextState, nextOwn) => {
      if (!ready) {
        state = nextState
        own = nextOwn
        fromState = stateOf(state, own)
        fromDispatch = actionsOf(dispatch, own)
        merged = merge(fromState, fromDispatch, own)
        ready = true
        return merged
      }
      const newProps = !areOwnPropsEqual(nextOwn, own)
      const newState = !areStatesEqual(nextState, state, nextOwn, own)
      state = nextState
      own = nextOwn
      if (newProps) {
        if (newState || stateOf.own) fromState = stateOf(state, own)
        if (actionsOf.own) fromDispatch = actionsOf(dispatch, own)
        merged = merge(fromState, fromDispatch, own)
      } else if (newState) {
        const next = stateOf(state, own)
        const changed = !areStatePropsEqual(next, fromState)
        fromState = next
        if (changed) merged = merge(fromState, fromDispatch, own)
      }
      return merged
    }
  }

  return (Wrapped: Any) => {
    if (process.env.NODE_ENV !== 'production' && !isComponent(Wrapped)) throw new Error(`You must pass a component to the function returned by connect. Instead received ${textOf(Wrapped)}`)
    const wrappedComponentName: string = Wrapped.displayName || Wrapped.name || 'Component'
    const displayName = `Connect(${wrappedComponentName})`
    const names = { displayName, wrappedComponentName }

    function ConnectFunction(props: Any): Any {
      const [givenContext, ref, own] = useMemo(() => {
        const { reactReduxForwardedRef, ...rest } = props
        return [props.context, reactReduxForwardedRef, rest]
      }, [props])
      let used: Context<Any> = context
      if (givenContext?.Consumer) {
        if (process.env.NODE_ENV !== 'production' && !isReact(givenContext.Consumer.$$typeof, 'consumer', 'context')) throw new Error('You must pass a valid React context consumer as `props.context`')
        used = givenContext
      }
      const value = useContext(used)
      const ownStore = Boolean(props.store?.getState && props.store.dispatch)
      if (process.env.NODE_ENV !== 'production' && !ownStore && !value?.store) {
        throw new Error(`Could not find "store" in the context of "${displayName}". Either wrap the root component in a <Provider>, or pass a custom React context provider to <Provider> and the corresponding React context consumer to ${displayName} in connect options.`)
      }
      const store: Store = ownStore ? props.store : value.store
      const getServerState = value?.store ? value.getServerState : store.getState
      const propsOf = useMemo(() => propsWith(store.dispatch, names), [store])
      const subscription = useMemo(() => (listens ? createSubscription(store, ownStore ? undefined : value.subscription) : null), [store, ownStore, value])
      const below = useMemo(() => (ownStore ? value : { ...value, subscription }), [ownStore, value, subscription])
      // What the store said since the last render: `child` are the props that are on the page, `coming` the ones that the store asked for.
      const live = useRef<{ child: Any; own: Any; coming: Any; planned: boolean; mounted: boolean }>(null as Any)
      live.current ??= { child: undefined, own, coming: undefined, planned: false, mounted: false }
      const now = live.current
      useBeforePaint(() => {
        now.mounted = true
        return () => {
          now.mounted = false
        }
      }, [])
      const read = useMemo(() => () => (now.coming && own === now.own ? now.coming : propsOf(store.getState(), own)), [store, own])
      const subscribe = useMemo(
        () => (told: () => void) => {
          if (!subscription) return () => {}
          let over = false
          let error: unknown = null
          const look = (): void => {
            if (over || !now.mounted) return
            let next: Any
            let problem: unknown
            try {
              next = propsOf(store.getState(), now.own)
            } catch (e) {
              problem = error = e
              if (process.env.NODE_ENV !== 'production') console.error(`An error occurred in \`mapStateToProps\` (or a selector) of the \`connect()\`-ed component "${displayName}". See https://github.com/reduxjs/react-redux/issues/1942 for details.`, e)
            }
            if (!problem) error = null
            if (next === now.child) {
              if (!now.planned) subscription.notifyNestedSubs()
              return
            }
            now.child = now.coming = next
            now.planned = true
            told()
          }
          subscription.onStateChange = look
          subscription.trySubscribe()
          look()
          return () => {
            over = true
            subscription.tryUnsubscribe()
            subscription.onStateChange = null
            if (error) throw error
          }
        },
        [subscription]
      )
      useBeforePaint(() => {
        now.own = own
        now.planned = false
        if (now.coming) {
          now.coming = null
          subscription?.notifyNestedSubs()
        }
      })
      const child = useSyncExternalStore(subscribe, read, getServerState ? () => propsOf(getServerState(), own) : read)
      useBeforePaint(() => {
        now.coming = undefined
        now.child = child
      })
      const element = useMemo(() => createElement(Wrapped, forwardRef ? { ...child, ref } : { ...child }), [ref, child])
      return useMemo(() => (listens ? createElement(used.Provider, { value: below }, element) : element), [used, element, below])
    }
    ConnectFunction.displayName = displayName
    let result: Any = Object.assign(memo(ConnectFunction), { WrappedComponent: Wrapped, displayName })
    if (forwardRef) {
      const inner = result
      result = Object.assign(withRef((props: object, ref) => createElement(inner, { ...props, reactReduxForwardedRef: ref } as Any)), { WrappedComponent: Wrapped, displayName })
    }
    return withStatics(result, Wrapped)
  }
}
/** Only what is a function is an action creator. */
function actionsBound(creators: Any, dispatch: Dispatch<Any>): Any {
  const bound: Any = {}
  for (const name in creators) if (typeof creators[name] === 'function') bound[name] = (...args: Any[]) => dispatch(creators[name](...args))
  return bound
}

/** The way before the hooks: `connect(mapState, mapDispatch)(Component)`. */
export const connect: Connect = connectWith as Any
export const legacy_connect: Connect = connectWith as Any
