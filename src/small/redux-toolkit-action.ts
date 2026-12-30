/** Redux Toolkit: the actions. createAction, createAsyncThunk, and the functions that tell what an action is. */
// biome-ignore-all lint/complexity/noBannedTypes: {} is "adds nothing" in the types.
// biome-ignore-all lint/style/useShorthandFunctionType: the types of an interface are found again by TypeScript.
import { type Dispatch, isAction, type Middleware, type StoreEnhancer, type ThunkDispatch, type UnknownAction } from './redux.js'
import type { Tuple } from './redux-toolkit-store.js'

// biome-ignore lint/suspicious/noExplicitAny: the actions carry any value
type Any = any

// Types

export type IsAny<T, True, False = never> = true | false extends (T extends never ? true : false) ? True : False
export type CastAny<T, CastTo> = IsAny<T, CastTo, T>
export type IsUnknown<T, True, False = never> = unknown extends T ? IsAny<T, False, True> : False
export type FallbackIfUnknown<T, Fallback> = IsUnknown<T, Fallback, T>
export type IfMaybeUndefined<P, True, False> = [undefined] extends [P] ? True : False
export type IfVoid<P, True, False> = [void] extends [P] ? True : False
export type IsEmptyObj<T, True, False = never> = T extends Any
  ? keyof T extends never
    ? IsUnknown<T, False, IfMaybeUndefined<T, False, IfVoid<T, False, True>>>
    : False
  : never
export type UnionToIntersection<U> = (U extends Any ? (k: U) => void : never) extends (k: infer I) => void ? I : never
export type ExcludeFromTuple<T, E, Acc extends unknown[] = []> = T extends [infer Head, ...infer Tail]
  ? ExcludeFromTuple<Tail, E, [...Acc, ...([Head] extends [E] ? [] : [Head])]>
  : Acc
type ExtractDispatchFromMiddlewareTuple<MiddlewareTuple extends readonly Any[], Acc extends {}> = MiddlewareTuple extends [
  infer Head,
  ...infer Tail
]
  ? ExtractDispatchFromMiddlewareTuple<Tail, Acc & (Head extends Middleware<infer D> ? IsAny<D, {}, D> : {})>
  : Acc
export type ExtractDispatchExtensions<M> =
  M extends Tuple<infer MiddlewareTuple>
    ? ExtractDispatchFromMiddlewareTuple<MiddlewareTuple, {}>
    : M extends ReadonlyArray<Middleware>
      ? ExtractDispatchFromMiddlewareTuple<[...M], {}>
      : never
type ExtractStoreExtensionsFromEnhancerTuple<EnhancerTuple extends readonly Any[], Acc extends {}> = EnhancerTuple extends [
  infer Head,
  ...infer Tail
]
  ? ExtractStoreExtensionsFromEnhancerTuple<Tail, Acc & (Head extends StoreEnhancer<infer Ext> ? IsAny<Ext, {}, Ext> : {})>
  : Acc
export type ExtractStoreExtensions<E> =
  E extends Tuple<infer EnhancerTuple>
    ? ExtractStoreExtensionsFromEnhancerTuple<EnhancerTuple, {}>
    : E extends ReadonlyArray<StoreEnhancer>
      ? UnionToIntersection<E[number] extends StoreEnhancer<infer Ext> ? (Ext extends {} ? IsAny<Ext, {}, Ext> : {}) : {}>
      : never
type ExtractStateExtensionsFromEnhancerTuple<EnhancerTuple extends readonly Any[], Acc extends {}> = EnhancerTuple extends [
  infer Head,
  ...infer Tail
]
  ? ExtractStateExtensionsFromEnhancerTuple<
      Tail,
      Acc & (Head extends StoreEnhancer<Any, infer StateExt> ? IsAny<StateExt, {}, StateExt> : {})
    >
  : Acc
export type ExtractStateExtensions<E> =
  E extends Tuple<infer EnhancerTuple>
    ? ExtractStateExtensionsFromEnhancerTuple<EnhancerTuple, {}>
    : E extends ReadonlyArray<StoreEnhancer>
      ? UnionToIntersection<
          E[number] extends StoreEnhancer<Any, infer StateExt> ? (StateExt extends {} ? IsAny<StateExt, {}, StateExt> : {}) : {}
        >
      : never
export type NonUndefined<T> = T extends undefined ? never : T
export type WithRequiredProp<T, K extends keyof T> = Omit<T, K> & Required<Pick<T, K>>
export type WithOptionalProp<T, K extends keyof T> = Omit<T, K> & Partial<Pick<T, K>>
export interface TypeGuard<T> {
  (value: Any): value is T
}
export interface HasMatchFunction<T> {
  match: TypeGuard<T>
}
export type Matcher<T> = HasMatchFunction<T> | TypeGuard<T>
export type ActionFromMatcher<M extends Matcher<Any>> = M extends Matcher<infer T> ? T : never
export type Id<T> = {
  [K in keyof T]: T[K]
} & {}
export type Tail<T extends Any[]> = T extends [Any, ...infer Tail] ? Tail : never
export type SafePromise<T> = Promise<T> & {
  __linterBrands: 'SafePromise'
}
export type PayloadAction<P = void, T extends string = string, M = never, E = never> = {
  payload: P
  type: T
} & ([M] extends [never]
  ? {}
  : {
      meta: M
    }) &
  ([E] extends [never]
    ? {}
    : {
        error: E
      })
export type PrepareAction<P> =
  | ((...args: Any[]) => {
      payload: P
    })
  | ((...args: Any[]) => {
      payload: P
      meta: Any
    })
  | ((...args: Any[]) => {
      payload: P
      error: Any
    })
  | ((...args: Any[]) => {
      payload: P
      meta: Any
      error: Any
    })
export type _ActionCreatorWithPreparedPayload<PA extends PrepareAction<Any> | void, T extends string = string> =
  PA extends PrepareAction<infer P>
    ? ActionCreatorWithPreparedPayload<
        Parameters<PA>,
        P,
        T,
        ReturnType<PA> extends {
          error: infer E
        }
          ? E
          : never,
        ReturnType<PA> extends {
          meta: infer M
        }
          ? M
          : never
      >
    : void
export type BaseActionCreator<P, T extends string, M = never, E = never> = {
  type: T
  match: (action: unknown) => action is PayloadAction<P, T, M, E>
}
export interface ActionCreatorWithPreparedPayload<Args extends unknown[], P, T extends string = string, E = never, M = never>
  extends BaseActionCreator<P, T, M, E> {
  (...args: Args): PayloadAction<P, T, M, E>
}
export interface ActionCreatorWithOptionalPayload<P, T extends string = string> extends BaseActionCreator<P, T> {
  (payload?: P): PayloadAction<P, T>
}
export interface ActionCreatorWithoutPayload<T extends string = string> extends BaseActionCreator<undefined, T> {
  (noArgument: void): PayloadAction<undefined, T>
}
export interface ActionCreatorWithPayload<P, T extends string = string> extends BaseActionCreator<P, T> {
  (payload: P): PayloadAction<P, T>
}
export interface ActionCreatorWithNonInferrablePayload<T extends string = string> extends BaseActionCreator<unknown, T> {
  <PT>(payload: PT): PayloadAction<PT, T>
}
export type PayloadActionCreator<
  P = void,
  T extends string = string,
  PA extends PrepareAction<P> | void = void
> = IfPrepareActionMethodProvided<
  PA,
  _ActionCreatorWithPreparedPayload<PA, T>,
  IsAny<
    P,
    ActionCreatorWithPayload<Any, T>,
    IsUnknownOrNonInferrable<
      P,
      ActionCreatorWithNonInferrablePayload<T>,
      IfVoid<
        P,
        ActionCreatorWithoutPayload<T>,
        IfMaybeUndefined<P, ActionCreatorWithOptionalPayload<P, T>, ActionCreatorWithPayload<P, T>>
      >
    >
  >
>
type IfPrepareActionMethodProvided<PA extends PrepareAction<Any> | void, True, False> = PA extends (...args: Any[]) => Any
  ? True
  : False
export type ActionMatchingAnyOf<Matchers extends Matcher<Any>[]> = ActionFromMatcher<Matchers[number]>
export type ActionMatchingAllOf<Matchers extends Matcher<Any>[]> = UnionToIntersection<ActionMatchingAnyOf<Matchers>>
export type UnknownAsyncThunkPendingAction = ReturnType<AsyncThunkPendingActionCreator<unknown>>
export type PendingActionFromAsyncThunk<T extends AnyAsyncThunk> = ActionFromMatcher<T['pending']>
export type UnknownAsyncThunkRejectedAction = ReturnType<AsyncThunkRejectedActionCreator<unknown, unknown>>
export type RejectedActionFromAsyncThunk<T extends AnyAsyncThunk> = ActionFromMatcher<T['rejected']>
export type UnknownAsyncThunkRejectedWithValueAction = ReturnType<AsyncThunkRejectedActionCreator<unknown, unknown>>
export type RejectedWithValueActionFromAsyncThunk<T extends AnyAsyncThunk> = ActionFromMatcher<T['rejected']> &
  (T extends AsyncThunk<
    Any,
    Any,
    {
      rejectValue: infer RejectedValue
    }
  >
    ? {
        payload: RejectedValue
      }
    : unknown)
export type UnknownAsyncThunkFulfilledAction = ReturnType<AsyncThunkFulfilledActionCreator<unknown, unknown>>
export type FulfilledActionFromAsyncThunk<T extends AnyAsyncThunk> = ActionFromMatcher<T['fulfilled']>
export type UnknownAsyncThunkAction =
  UnknownAsyncThunkPendingAction | UnknownAsyncThunkRejectedAction | UnknownAsyncThunkFulfilledAction
export type AnyAsyncThunk = {
  pending: {
    match: (action: Any) => action is Any
  }
  fulfilled: {
    match: (action: Any) => action is Any
  }
  rejected: {
    match: (action: Any) => action is Any
  }
}
export type ActionsFromAsyncThunk<T extends AnyAsyncThunk> =
  ActionFromMatcher<T['pending']> | ActionFromMatcher<T['fulfilled']> | ActionFromMatcher<T['rejected']>
export type BaseThunkAPI<
  S,
  E,
  D extends Dispatch = Dispatch,
  RejectedValue = unknown,
  RejectedMeta = unknown,
  FulfilledMeta = unknown
> = {
  dispatch: D
  getState: () => S
  extra: E
  requestId: string
  signal: AbortSignal
  abort: (reason?: string) => void
  rejectWithValue: IsUnknown<
    RejectedMeta,
    (value: RejectedValue) => RejectWithValue<RejectedValue, RejectedMeta>,
    (value: RejectedValue, meta: RejectedMeta) => RejectWithValue<RejectedValue, RejectedMeta>
  >
  fulfillWithValue: IsUnknown<
    FulfilledMeta,
    <FulfilledValue>(value: FulfilledValue) => FulfilledValue,
    <FulfilledValue>(value: FulfilledValue, meta: FulfilledMeta) => FulfillWithMeta<FulfilledValue, FulfilledMeta>
  >
}
export interface SerializedError {
  name?: string
  message?: string
  stack?: string
  code?: string
}
export type AsyncThunkConfig = {
  state?: unknown
  dispatch?: ThunkDispatch<unknown, unknown, UnknownAction> | undefined
  extra?: unknown
  rejectValue?: unknown
  serializedErrorType?: unknown
  pendingMeta?: unknown
  fulfilledMeta?: unknown
  rejectedMeta?: unknown
}
export type GetState<ThunkApiConfig> = ThunkApiConfig extends {
  state: infer State
}
  ? State
  : unknown
type GetExtra<ThunkApiConfig> = ThunkApiConfig extends {
  extra: infer Extra
}
  ? Extra
  : unknown
type GetDispatch<ThunkApiConfig> = ThunkApiConfig extends {
  dispatch: infer Dispatch
}
  ? FallbackIfUnknown<Dispatch, ThunkDispatch<GetState<ThunkApiConfig>, GetExtra<ThunkApiConfig>, UnknownAction>>
  : ThunkDispatch<GetState<ThunkApiConfig>, GetExtra<ThunkApiConfig>, UnknownAction>
export type GetThunkAPI<ThunkApiConfig> = BaseThunkAPI<
  GetState<ThunkApiConfig>,
  GetExtra<ThunkApiConfig>,
  GetDispatch<ThunkApiConfig>,
  GetRejectValue<ThunkApiConfig>,
  GetRejectedMeta<ThunkApiConfig>,
  GetFulfilledMeta<ThunkApiConfig>
>
type GetRejectValue<ThunkApiConfig> = ThunkApiConfig extends {
  rejectValue: infer RejectValue
}
  ? RejectValue
  : unknown
type GetPendingMeta<ThunkApiConfig> = ThunkApiConfig extends {
  pendingMeta: infer PendingMeta
}
  ? PendingMeta
  : unknown
type GetFulfilledMeta<ThunkApiConfig> = ThunkApiConfig extends {
  fulfilledMeta: infer FulfilledMeta
}
  ? FulfilledMeta
  : unknown
type GetRejectedMeta<ThunkApiConfig> = ThunkApiConfig extends {
  rejectedMeta: infer RejectedMeta
}
  ? RejectedMeta
  : unknown
type GetSerializedErrorType<ThunkApiConfig> = ThunkApiConfig extends {
  serializedErrorType: infer GetSerializedErrorType
}
  ? GetSerializedErrorType
  : SerializedError
type MaybePromise<T> = T | Promise<T> | (T extends Any ? Promise<T> : never)
export type AsyncThunkPayloadCreatorReturnValue<Returned, ThunkApiConfig extends AsyncThunkConfig> = MaybePromise<
  | IsUnknown<GetFulfilledMeta<ThunkApiConfig>, Returned, FulfillWithMeta<Returned, GetFulfilledMeta<ThunkApiConfig>>>
  | RejectWithValue<GetRejectValue<ThunkApiConfig>, GetRejectedMeta<ThunkApiConfig>>
>
export type AsyncThunkPayloadCreator<Returned, ThunkArg = void, ThunkApiConfig extends AsyncThunkConfig = {}> = (
  arg: ThunkArg,
  thunkAPI: GetThunkAPI<ThunkApiConfig>
) => AsyncThunkPayloadCreatorReturnValue<Returned, ThunkApiConfig>
export type AsyncThunkAction<Returned, ThunkArg, ThunkApiConfig extends AsyncThunkConfig> = (
  dispatch: NonNullable<GetDispatch<ThunkApiConfig>>,
  getState: () => GetState<ThunkApiConfig>,
  extra: GetExtra<ThunkApiConfig>
) => AsyncThunkPromise<Returned, ThunkArg, ThunkApiConfig>
export type AsyncThunkPromise<Returned, ThunkArg, ThunkApiConfig extends AsyncThunkConfig> = SafePromise<
  | ReturnType<AsyncThunkFulfilledActionCreator<Returned, ThunkArg>>
  | ReturnType<AsyncThunkRejectedActionCreator<ThunkArg, ThunkApiConfig>>
> & {
  abort: (reason?: string) => void
  requestId: string
  arg: ThunkArg
  unwrap: () => Promise<Returned>
}
export interface AsyncThunkDispatchConfig {
  signal?: AbortSignal
}
type AsyncThunkActionCreator<Returned, ThunkArg, ThunkApiConfig extends AsyncThunkConfig> = IsAny<
  ThunkArg,
  (arg: ThunkArg, config?: AsyncThunkDispatchConfig) => AsyncThunkAction<Returned, ThunkArg, ThunkApiConfig>,
  unknown extends ThunkArg
    ? (arg: ThunkArg, config?: AsyncThunkDispatchConfig) => AsyncThunkAction<Returned, ThunkArg, ThunkApiConfig>
    : [ThunkArg] extends [void] | [undefined]
      ? (arg?: undefined, config?: AsyncThunkDispatchConfig) => AsyncThunkAction<Returned, ThunkArg, ThunkApiConfig>
      : [void] extends [ThunkArg]
        ? (arg?: ThunkArg, config?: AsyncThunkDispatchConfig) => AsyncThunkAction<Returned, ThunkArg, ThunkApiConfig>
        : [undefined] extends [ThunkArg]
          ? WithStrictNullChecks<
              (arg?: ThunkArg, config?: AsyncThunkDispatchConfig) => AsyncThunkAction<Returned, ThunkArg, ThunkApiConfig>,
              (arg: ThunkArg, config?: AsyncThunkDispatchConfig) => AsyncThunkAction<Returned, ThunkArg, ThunkApiConfig>
            >
          : (arg: ThunkArg, config?: AsyncThunkDispatchConfig) => AsyncThunkAction<Returned, ThunkArg, ThunkApiConfig>
>
export type AsyncThunkOptions<ThunkArg = void, ThunkApiConfig extends AsyncThunkConfig = {}> = {
  condition?(arg: ThunkArg, api: Pick<GetThunkAPI<ThunkApiConfig>, 'getState' | 'extra'>): MaybePromise<boolean | undefined>
  dispatchConditionRejection?: boolean
  serializeError?: (x: unknown) => GetSerializedErrorType<ThunkApiConfig>
  idGenerator?: (arg: ThunkArg) => string
} & IsUnknown<
  GetPendingMeta<ThunkApiConfig>,
  {
    getPendingMeta?(
      base: {
        arg: ThunkArg
        requestId: string
      },
      api: Pick<GetThunkAPI<ThunkApiConfig>, 'getState' | 'extra'>
    ): GetPendingMeta<ThunkApiConfig>
  },
  {
    getPendingMeta(
      base: {
        arg: ThunkArg
        requestId: string
      },
      api: Pick<GetThunkAPI<ThunkApiConfig>, 'getState' | 'extra'>
    ): GetPendingMeta<ThunkApiConfig>
  }
>
export type AsyncThunkPendingActionCreator<ThunkArg, ThunkApiConfig = {}> = ActionCreatorWithPreparedPayload<
  [string, ThunkArg, GetPendingMeta<ThunkApiConfig>?],
  undefined,
  string,
  never,
  {
    arg: ThunkArg
    requestId: string
    requestStatus: 'pending'
  } & GetPendingMeta<ThunkApiConfig>
>
export type AsyncThunkRejectedActionCreator<ThunkArg, ThunkApiConfig = {}> = ActionCreatorWithPreparedPayload<
  [Error | null, string, ThunkArg, GetRejectValue<ThunkApiConfig>?, GetRejectedMeta<ThunkApiConfig>?],
  GetRejectValue<ThunkApiConfig> | undefined,
  string,
  GetSerializedErrorType<ThunkApiConfig>,
  {
    arg: ThunkArg
    requestId: string
    requestStatus: 'rejected'
    aborted: boolean
    condition: boolean
  } & (
    | ({
        rejectedWithValue: false
      } & {
        [K in keyof GetRejectedMeta<ThunkApiConfig>]?: undefined
      })
    | ({
        rejectedWithValue: true
      } & GetRejectedMeta<ThunkApiConfig>)
  )
>
export type AsyncThunkFulfilledActionCreator<Returned, ThunkArg, ThunkApiConfig = {}> = ActionCreatorWithPreparedPayload<
  [Returned, string, ThunkArg, GetFulfilledMeta<ThunkApiConfig>?],
  Returned,
  string,
  never,
  {
    arg: ThunkArg
    requestId: string
    requestStatus: 'fulfilled'
  } & GetFulfilledMeta<ThunkApiConfig>
>
export type AsyncThunk<Returned, ThunkArg, ThunkApiConfig extends AsyncThunkConfig> = AsyncThunkActionCreator<
  Returned,
  ThunkArg,
  ThunkApiConfig
> & {
  pending: AsyncThunkPendingActionCreator<ThunkArg, ThunkApiConfig>
  rejected: AsyncThunkRejectedActionCreator<ThunkArg, ThunkApiConfig>
  fulfilled: AsyncThunkFulfilledActionCreator<Returned, ThunkArg, ThunkApiConfig>
  settled: (
    action: Any
  ) => action is ReturnType<
    | AsyncThunkRejectedActionCreator<ThunkArg, ThunkApiConfig>
    | AsyncThunkFulfilledActionCreator<Returned, ThunkArg, ThunkApiConfig>
  >
  typePrefix: string
}
export type OverrideThunkApiConfigs<OldConfig, NewConfig> = Id<NewConfig & Omit<OldConfig, keyof NewConfig>>
export type CreateAsyncThunkFunction<CurriedThunkApiConfig extends AsyncThunkConfig> = {
  <Returned, ThunkArg = void>(
    typePrefix: string,
    payloadCreator: AsyncThunkPayloadCreator<Returned, ThunkArg, CurriedThunkApiConfig>,
    options?: AsyncThunkOptions<ThunkArg, CurriedThunkApiConfig>
  ): AsyncThunk<Returned, ThunkArg, CurriedThunkApiConfig>
  <Returned, ThunkArg, ThunkApiConfig extends AsyncThunkConfig>(
    typePrefix: string,
    payloadCreator: AsyncThunkPayloadCreator<Returned, ThunkArg, OverrideThunkApiConfigs<CurriedThunkApiConfig, ThunkApiConfig>>,
    options?: AsyncThunkOptions<ThunkArg, OverrideThunkApiConfigs<CurriedThunkApiConfig, ThunkApiConfig>>
  ): AsyncThunk<Returned, ThunkArg, OverrideThunkApiConfigs<CurriedThunkApiConfig, ThunkApiConfig>>
}
type CreateAsyncThunk<CurriedThunkApiConfig extends AsyncThunkConfig> = CreateAsyncThunkFunction<CurriedThunkApiConfig> & {
  withTypes<ThunkApiConfig extends AsyncThunkConfig>(): CreateAsyncThunk<
    OverrideThunkApiConfigs<CurriedThunkApiConfig, ThunkApiConfig>
  >
}
interface UnwrappableAction {
  payload: Any
  meta?: Any
  error?: Any
}
type UnwrappedActionPayload<T extends UnwrappableAction> = Exclude<
  T,
  {
    error: Any
  }
>['payload']
type WithStrictNullChecks<True, False> = undefined extends boolean ? False : True
export type IsUnknownOrNonInferrable<T, True, False> = IsUnknown<T, True, False>

// Small parts

export const nanoid = (size = 21): string => {
  const letters = 'ModuleSymbhasOwnPr-0123456789ABCDEFGHNRVfgctiUvz_KqYTJkLxpZXIjQW'
  let id = ''
  for (let i = size; i--; ) id += letters[(Math.random() * 64) | 0]
  return id
}
export const hasMatchFunction = <T>(value: Matcher<T>): value is HasMatchFunction<T> => typeof (value as Any)?.match === 'function'
/** The value of a key, made the first time it is asked for. */
export function madeOnce<K, V>(map: { has(key: K): boolean; get(key: K): V | undefined; set(key: K, value: V): unknown }, key: K, make: (key: K) => V): V {
  if (map.has(key)) return map.get(key) as V
  const value = make(key)
  map.set(key, value)
  return value
}

// createAction

/** createAction<number>('cart/add'): add(2) is { type: 'cart/add', payload: 2 }. */
export function createAction<P = void, T extends string = string>(type: T): PayloadActionCreator<P, T>
export function createAction<PA extends PrepareAction<Any>, T extends string = string>(type: T, prepareAction: PA): PayloadActionCreator<ReturnType<PA>['payload'], T, PA>
export function createAction(type: string, prepare?: Any): Any {
  const create = prepare
    ? (...args: Any[]) => {
        const prepared = prepare(...args)
        if (!prepared) throw new Error('prepareAction did not return an object')
        const action: Any = { type, payload: prepared.payload }
        if ('meta' in prepared) action.meta = prepared.meta
        if ('error' in prepared) action.error = prepared.error
        return action
      }
    : (payload: Any) => ({ type, payload })
  return Object.assign(create, {
    toString: () => `${type}`,
    type,
    match: (action: Any) => action != null && action.type === type && isAction(action)
  })
}
export function isActionCreator(action: unknown): action is BaseActionCreator<unknown, string> & Function {
  return typeof action === 'function' && 'type' in action && hasMatchFunction(action as Any)
}
/** An action with only type, payload, error and meta. */
export function isFluxStandardAction(action: unknown): action is { type: string; payload?: unknown; error?: unknown; meta?: unknown } {
  return isAction(action) && Object.keys(action).every((key) => key === 'type' || key === 'payload' || key === 'error' || key === 'meta')
}

// What an action is

const matches = (matcher: Any, action: Any): boolean => (hasMatchFunction(matcher) ? matcher.match(action) : matcher(action))
/** isAnyOf(add, remove)(action): one of them made it. */
export function isAnyOf<Matchers extends Matcher<Any>[]>(...matchers: Matchers): (action: Any) => action is ActionMatchingAnyOf<Matchers> {
  return (action: Any): action is ActionMatchingAnyOf<Matchers> => matchers.some((matcher) => matches(matcher, action))
}
export function isAllOf<Matchers extends Matcher<Any>[]>(...matchers: Matchers): (action: Any) => action is ActionMatchingAllOf<Matchers> {
  return (action: Any): action is ActionMatchingAllOf<Matchers> => matchers.every((matcher) => matches(matcher, action))
}

type Status = 'pending' | 'fulfilled' | 'rejected'
/** With nothing: a function for every thunk. With thunks: a function for the actions of them. With an action: the answer. */
function statusMatcher(thunks: Any[], statuses: Status[]): Any {
  const first = thunks[0]
  const ofAny = (action: Any): boolean => !!action?.meta && typeof action.meta.requestId === 'string' && statuses.includes(action.meta.requestStatus)
  if (!thunks.length) return ofAny
  if (!(typeof first === 'function' && 'pending' in first && 'fulfilled' in first && 'rejected' in first)) return ofAny(first)
  return isAnyOf(...thunks.flatMap((thunk) => statuses.map((status) => thunk[status])))
}
export function isPending(): (action: Any) => action is UnknownAsyncThunkPendingAction
export function isPending<AsyncThunks extends [AnyAsyncThunk, ...AnyAsyncThunk[]]>(...asyncThunks: AsyncThunks): (action: Any) => action is PendingActionFromAsyncThunk<AsyncThunks[number]>
export function isPending(action: Any): action is UnknownAsyncThunkPendingAction
export function isPending(...thunks: Any[]): Any {
  return statusMatcher(thunks, ['pending'])
}
export function isRejected(): (action: Any) => action is UnknownAsyncThunkRejectedAction
export function isRejected<AsyncThunks extends [AnyAsyncThunk, ...AnyAsyncThunk[]]>(...asyncThunks: AsyncThunks): (action: Any) => action is RejectedActionFromAsyncThunk<AsyncThunks[number]>
export function isRejected(action: Any): action is UnknownAsyncThunkRejectedAction
export function isRejected(...thunks: Any[]): Any {
  return statusMatcher(thunks, ['rejected'])
}
export function isFulfilled(): (action: Any) => action is UnknownAsyncThunkFulfilledAction
export function isFulfilled<AsyncThunks extends [AnyAsyncThunk, ...AnyAsyncThunk[]]>(...asyncThunks: AsyncThunks): (action: Any) => action is FulfilledActionFromAsyncThunk<AsyncThunks[number]>
export function isFulfilled(action: Any): action is UnknownAsyncThunkFulfilledAction
export function isFulfilled(...thunks: Any[]): Any {
  return statusMatcher(thunks, ['fulfilled'])
}
export function isAsyncThunkAction(): (action: Any) => action is UnknownAsyncThunkAction
export function isAsyncThunkAction<AsyncThunks extends [AnyAsyncThunk, ...AnyAsyncThunk[]]>(...asyncThunks: AsyncThunks): (action: Any) => action is ActionsFromAsyncThunk<AsyncThunks[number]>
export function isAsyncThunkAction(action: Any): action is UnknownAsyncThunkAction
export function isAsyncThunkAction(...thunks: Any[]): Any {
  return statusMatcher(thunks, ['pending', 'rejected', 'fulfilled'])
}
export function isRejectedWithValue(): (action: Any) => action is UnknownAsyncThunkRejectedAction
export function isRejectedWithValue<AsyncThunks extends [AnyAsyncThunk, ...AnyAsyncThunk[]]>(...asyncThunks: AsyncThunks): (action: Any) => action is RejectedWithValueActionFromAsyncThunk<AsyncThunks[number]>
export function isRejectedWithValue(action: Any): action is UnknownAsyncThunkRejectedAction
export function isRejectedWithValue(...thunks: Any[]): Any {
  const rejected = statusMatcher(thunks, ['rejected'])
  const withValue = (action: Any): boolean => !!action?.meta?.rejectedWithValue
  return typeof rejected === 'function' ? (action: Any) => rejected(action) && withValue(action) : rejected && withValue(thunks[0])
}

// createAsyncThunk

class RejectWithValue<Payload, RejectedMeta> {
  readonly payload: Payload
  readonly meta: RejectedMeta
  declare readonly _type: 'RejectWithValue'
  constructor(payload: Payload, meta: RejectedMeta) {
    this.payload = payload
    this.meta = meta
  }
}
class FulfillWithMeta<Payload, FulfilledMeta> {
  readonly payload: Payload
  readonly meta: FulfilledMeta
  declare readonly _type: 'FulfillWithMeta'
  constructor(payload: Payload, meta: FulfilledMeta) {
    this.payload = payload
    this.meta = meta
  }
}

/** The parts of an error that can be in the state. */
export const miniSerializeError = (value: Any): SerializedError => {
  if (typeof value !== 'object' || value === null) return { message: String(value) }
  const error: SerializedError = {}
  for (const name of ['name', 'message', 'stack', 'code'] as const) if (typeof value[name] === 'string') error[name] = value[name]
  return error
}
/** The payload of an action of a thunk, or its error thrown. */
export function unwrapResult<R extends UnwrappableAction>(action: R): UnwrappedActionPayload<R> {
  if (action.meta?.rejectedWithValue) throw action.payload
  if (action.error) throw action.error
  return action.payload
}

const EXTERNAL = 'External signal was aborted'
/** createAsyncThunk('users/load', async (id) => …): dispatches users/load/pending, and then /fulfilled or /rejected. */
export const createAsyncThunk: CreateAsyncThunk<AsyncThunkConfig> = /* @__PURE__ */ (() => {
  const make = (typePrefix: string, payloadCreator: Any, options?: Any): Any => {
    const creator = (status: Status, prepare: Any): Any => createAction(`${typePrefix}/${status}`, prepare)
    const fulfilled = creator('fulfilled', (payload: Any, requestId: string, arg: Any, meta?: Any) => ({ payload, meta: { ...meta, arg, requestId, requestStatus: 'fulfilled' } }))
    const pending = creator('pending', (requestId: string, arg: Any, meta?: Any) => ({ payload: undefined, meta: { ...meta, arg, requestId, requestStatus: 'pending' } }))
    const rejected = creator('rejected', (error: Any, requestId: string, arg: Any, payload?: Any, meta?: Any) => ({
      payload,
      error: (options?.serializeError || miniSerializeError)(error || 'Rejected'),
      meta: {
        ...meta,
        arg,
        requestId,
        rejectedWithValue: payload !== undefined,
        requestStatus: 'rejected',
        aborted: error?.name === 'AbortError',
        condition: error?.name === 'ConditionError'
      }
    }))

    const actionCreator =
      (arg: Any, { signal: external }: AsyncThunkDispatchConfig = {}): Any =>
      (dispatch: Any, getState: Any, extra: Any): Any => {
        const requestId = options?.idGenerator ? options.idGenerator(arg) : nanoid()
        const controller = new AbortController()
        const { signal } = controller
        let reason: string | undefined
        const abort = (why?: string): void => {
          reason = why
          controller.abort()
        }
        const abortError = (): Any => ({ name: 'AbortError', message: reason || 'Aborted' })
        if (external?.aborted) abort(EXTERNAL)
        else external?.addEventListener('abort', () => abort(EXTERNAL), { once: true })

        const promise = (async () => {
          let action: Any
          let onAbort: (() => void) | undefined
          try {
            let allowed = options?.condition?.(arg, { getState, extra })
            if (allowed !== null && typeof allowed === 'object' && typeof allowed.then === 'function') allowed = await allowed
            if (allowed === false) throw { name: 'ConditionError', message: 'Aborted due to condition callback returning false.' }
            if (signal.aborted) throw abortError()
            const aborted = new Promise<never>((_, reject) => {
              onAbort = () => reject(abortError())
              signal.addEventListener('abort', onAbort, { once: true })
            })
            dispatch(pending(requestId, arg, options?.getPendingMeta?.({ requestId, arg }, { getState, extra })))
            const api = {
              dispatch,
              getState,
              extra,
              requestId,
              signal,
              abort,
              rejectWithValue: (value: Any, meta?: Any) => new RejectWithValue(value, meta),
              fulfillWithValue: (value: Any, meta?: Any) => new FulfillWithMeta(value, meta)
            }
            action = await Promise.race([
              aborted,
              Promise.resolve(payloadCreator(arg, api)).then((result: Any) => {
                if (result instanceof RejectWithValue) throw result
                return result instanceof FulfillWithMeta ? fulfilled(result.payload, requestId, arg, result.meta) : fulfilled(result, requestId, arg)
              })
            ])
          } catch (error) {
            action = error instanceof RejectWithValue ? rejected(null, requestId, arg, error.payload, error.meta) : rejected(error, requestId, arg)
          } finally {
            if (onAbort) signal.removeEventListener('abort', onAbort)
          }
          if (!(options && !options.dispatchConditionRejection && rejected.match(action) && action.meta.condition)) dispatch(action)
          return action
        })()
        return Object.assign(promise, { abort, requestId, arg, unwrap: () => promise.then(unwrapResult) })
      }
    return Object.assign(actionCreator, { pending, rejected, fulfilled, settled: isAnyOf(rejected, fulfilled), typePrefix })
  }
  return Object.assign(make, { withTypes: () => make }) as Any
})()
