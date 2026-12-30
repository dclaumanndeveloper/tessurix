/** Redux Toolkit: the reducers. createReducer, createSlice and combineSlices. */
// biome-ignore-all lint/complexity/noBannedTypes: {} is "adds nothing" in the types.
// biome-ignore-all lint/suspicious/noConfusingVoidType: a case reducer can change the draft and return nothing.
// biome-ignore-all lint/style/useShorthandFunctionType: the types of an interface are found again by TypeScript.
import { type Draft, isDraft, isDraftable, produce } from './immer.js'
import { type Action, combineReducers, type PreloadedStateShapeFromReducersMapObject, type Reducer, type StateFromReducersMapObject, type UnknownAction } from './redux.js'
import {
  type _ActionCreatorWithPreparedPayload, type ActionCreatorWithoutPayload, type AsyncThunk, type AsyncThunkConfig, type AsyncThunkOptions, type AsyncThunkPayloadCreator,
  createAction, createAsyncThunk, type Id, madeOnce, type NonUndefined, nanoid, type OverrideThunkApiConfigs, type PayloadAction, type PayloadActionCreator, type PrepareAction,
  type Tail, type TypeGuard, type UnionToIntersection, type WithOptionalProp
} from './redux-toolkit-action.js'
import type { Selector } from './reselect.js'

// biome-ignore lint/suspicious/noExplicitAny: the state and the actions are of any type
type Any = any
declare const process: { env: { NODE_ENV?: string } }

// Types

export type Actions<T extends keyof Any = string> = Record<T, Action>
export type ActionMatcherDescription<S, A extends Action> = {
  matcher: TypeGuard<A>
  reducer: CaseReducer<S, NoInfer<A>>
}
export type ReadonlyActionMatcherDescriptionCollection<S> = ReadonlyArray<ActionMatcherDescription<S, Any>>
export type ActionMatcherDescriptionCollection<S> = Array<ActionMatcherDescription<S, Any>>
export type CaseReducer<S = Any, A extends Action = UnknownAction> = (
  state: Draft<S>,
  action: A
) => NoInfer<S> | void | Draft<NoInfer<S>>
export type CaseReducers<S, AS extends Actions> = {
  [T in keyof AS]: AS[T] extends Action ? CaseReducer<S, AS[T]> : void
}
export type NotFunction<T> = T extends Function ? never : T
export type ReducerWithInitialState<S extends NotFunction<Any>> = Reducer<S> & {
  getInitialState: () => S
}
export type AsyncThunkReducers<State, ThunkArg, Returned = unknown, ThunkApiConfig extends AsyncThunkConfig = {}> = {
  pending?: CaseReducer<State, ReturnType<AsyncThunk<Returned, ThunkArg, ThunkApiConfig>['pending']>>
  rejected?: CaseReducer<State, ReturnType<AsyncThunk<Returned, ThunkArg, ThunkApiConfig>['rejected']>>
  fulfilled?: CaseReducer<State, ReturnType<AsyncThunk<Returned, ThunkArg, ThunkApiConfig>['fulfilled']>>
  settled?: CaseReducer<State, ReturnType<AsyncThunk<Returned, ThunkArg, ThunkApiConfig>['rejected' | 'fulfilled']>>
}
export type TypedActionCreator<Type extends string> = {
  (...args: Any[]): Action<Type>
  type: Type
}
export interface ActionReducerMapBuilder<State> {
  addCase<ActionCreator extends TypedActionCreator<string>>(
    actionCreator: ActionCreator,
    reducer: CaseReducer<State, ReturnType<ActionCreator>>
  ): ActionReducerMapBuilder<State>
  addCase<Type extends string, A extends Action<Type>>(type: Type, reducer: CaseReducer<State, A>): ActionReducerMapBuilder<State>
  addAsyncThunk<Returned, ThunkArg, ThunkApiConfig extends AsyncThunkConfig = {}>(
    asyncThunk: AsyncThunk<Returned, ThunkArg, ThunkApiConfig>,
    reducers: AsyncThunkReducers<State, ThunkArg, Returned, ThunkApiConfig>
  ): Omit<ActionReducerMapBuilder<State>, 'addCase'>
  addMatcher<A>(
    matcher: TypeGuard<A> | ((action: Any) => boolean),
    reducer: CaseReducer<State, A extends Action ? A : A & Action>
  ): Omit<ActionReducerMapBuilder<State>, 'addCase' | 'addAsyncThunk'>
  addDefaultCase(reducer: CaseReducer<State, Action>): {}
}
type InjectIntoConfig<NewReducerPath extends string> = InjectConfig & {
  reducerPath?: NewReducerPath
}
export interface Slice<
  State = Any,
  CaseReducers extends SliceCaseReducers<State> = SliceCaseReducers<State>,
  Name extends string = string,
  ReducerPath extends string = Name,
  Selectors extends SliceSelectors<State> = SliceSelectors<State>
> {
  name: Name
  reducerPath: ReducerPath
  reducer: Reducer<State>
  actions: CaseReducerActions<CaseReducers, Name>
  caseReducers: SliceDefinedCaseReducers<CaseReducers>
  getInitialState: () => State
  getSelectors(): Id<SliceDefinedSelectors<State, Selectors, State>>
  getSelectors<RootState>(selectState: (rootState: RootState) => State): Id<SliceDefinedSelectors<State, Selectors, RootState>>
  get selectors(): Id<
    SliceDefinedSelectors<
      State,
      Selectors,
      {
        [K in ReducerPath]: State
      }
    >
  >
  injectInto<NewReducerPath extends string = ReducerPath>(
    this: this,
    injectable: {
      inject: (
        slice: {
          reducerPath: string
          reducer: Reducer
        },
        config?: InjectConfig
      ) => void
    },
    config?: InjectIntoConfig<NewReducerPath>
  ): InjectedSlice<State, CaseReducers, Name, NewReducerPath, Selectors>
  selectSlice(
    state: {
      [K in ReducerPath]: State
    }
  ): State
}
type InjectedSlice<
  State = Any,
  CaseReducers extends SliceCaseReducers<State> = SliceCaseReducers<State>,
  Name extends string = string,
  ReducerPath extends string = Name,
  Selectors extends SliceSelectors<State> = SliceSelectors<State>
> = Omit<Slice<State, CaseReducers, Name, ReducerPath, Selectors>, 'getSelectors' | 'selectors'> & {
  getSelectors(): Id<SliceDefinedSelectors<State, Selectors, State | undefined>>
  getSelectors<RootState>(
    selectState: (rootState: RootState) => State | undefined
  ): Id<SliceDefinedSelectors<State, Selectors, RootState>>
  get selectors(): Id<
    SliceDefinedSelectors<
      State,
      Selectors,
      {
        [K in ReducerPath]?: State | undefined
      }
    >
  >
  selectSlice(
    state: {
      [K in ReducerPath]?: State | undefined
    }
  ): State
}
export interface CreateSliceOptions<
  State = Any,
  CR extends SliceCaseReducers<State> = SliceCaseReducers<State>,
  Name extends string = string,
  ReducerPath extends string = Name,
  Selectors extends SliceSelectors<State> = SliceSelectors<State>
> {
  name: Name
  reducerPath?: ReducerPath
  initialState: State | (() => State)
  reducers: ValidateSliceCaseReducers<State, CR> | ((creators: ReducerCreators<State>) => CR)
  extraReducers?: (builder: ActionReducerMapBuilder<State>) => void
  selectors?: Selectors
}
type ReducerDefinition<T extends ReducerType = ReducerType> = {
  _reducerDefinitionType: T
}
export type CaseReducerDefinition<S = Any, A extends Action = UnknownAction> = CaseReducer<S, A> &
  ReducerDefinition<KindOf<'reducer'>>
export type CaseReducerWithPrepare<State, Action extends PayloadAction> = {
  reducer: CaseReducer<State, Action>
  prepare: PrepareAction<Action['payload']>
}
export interface CaseReducerWithPrepareDefinition<State, Action extends PayloadAction>
  extends CaseReducerWithPrepare<State, Action>,
    ReducerDefinition<KindOf<'reducerWithPrepare'>> {}
type AsyncThunkSliceReducerConfig<
  State,
  ThunkArg,
  Returned = unknown,
  ThunkApiConfig extends AsyncThunkConfig = {}
> = AsyncThunkReducers<State, ThunkArg, Returned, ThunkApiConfig> & {
  options?: AsyncThunkOptions<ThunkArg, ThunkApiConfig>
}
type AsyncThunkSliceReducerDefinition<
  State,
  ThunkArg,
  Returned = unknown,
  ThunkApiConfig extends AsyncThunkConfig = {}
> = AsyncThunkSliceReducerConfig<State, ThunkArg, Returned, ThunkApiConfig> &
  ReducerDefinition<KindOf<'asyncThunk'>> & {
    payloadCreator: AsyncThunkPayloadCreator<Returned, ThunkArg, ThunkApiConfig>
  }
type PreventCircular<ThunkApiConfig> = {
  [K in keyof ThunkApiConfig]: K extends 'state' | 'dispatch' ? undefined : ThunkApiConfig[K]
}
interface AsyncThunkCreator<
  State,
  CurriedThunkApiConfig extends PreventCircular<AsyncThunkConfig> = PreventCircular<AsyncThunkConfig>
> {
  <Returned, ThunkArg = void>(
    payloadCreator: AsyncThunkPayloadCreator<Returned, ThunkArg, CurriedThunkApiConfig>,
    config?: AsyncThunkSliceReducerConfig<State, ThunkArg, Returned, CurriedThunkApiConfig>
  ): AsyncThunkSliceReducerDefinition<State, ThunkArg, Returned, CurriedThunkApiConfig>
  <Returned, ThunkArg, ThunkApiConfig extends PreventCircular<AsyncThunkConfig> = {}>(
    payloadCreator: AsyncThunkPayloadCreator<Returned, ThunkArg, ThunkApiConfig>,
    config?: AsyncThunkSliceReducerConfig<State, ThunkArg, Returned, ThunkApiConfig>
  ): AsyncThunkSliceReducerDefinition<State, ThunkArg, Returned, ThunkApiConfig>
  withTypes<ThunkApiConfig extends PreventCircular<AsyncThunkConfig>>(): AsyncThunkCreator<
    State,
    OverrideThunkApiConfigs<CurriedThunkApiConfig, ThunkApiConfig>
  >
}
export interface ReducerCreators<State> {
  reducer(caseReducer: CaseReducer<State, PayloadAction>): CaseReducerDefinition<State, PayloadAction>
  reducer<Payload>(caseReducer: CaseReducer<State, PayloadAction<Payload>>): CaseReducerDefinition<State, PayloadAction<Payload>>
  asyncThunk: AsyncThunkCreator<State>
  preparedReducer<Prepare extends PrepareAction<Any>>(
    prepare: Prepare,
    reducer: CaseReducer<State, ReturnType<_ActionCreatorWithPreparedPayload<Prepare>>>
  ): {
    _reducerDefinitionType: KindOf<'reducerWithPrepare'>
    prepare: Prepare
    reducer: CaseReducer<State, ReturnType<_ActionCreatorWithPreparedPayload<Prepare>>>
  }
}
export type SliceCaseReducers<State> =
  | Record<string, ReducerDefinition>
  | Record<string, CaseReducer<State, PayloadAction<Any>> | CaseReducerWithPrepare<State, PayloadAction<Any, string, Any, Any>>>
export type SliceSelectors<State> = {
  [K: string]: (sliceState: State, ...args: Any[]) => Any
}
type SliceActionType<SliceName extends string, ActionName extends keyof Any> = ActionName extends string | number
  ? `${SliceName}/${ActionName}`
  : string
export type CaseReducerActions<CaseReducers extends SliceCaseReducers<Any>, SliceName extends string> = {
  [Type in keyof CaseReducers]: CaseReducers[Type] extends infer Definition
    ? Definition extends {
        prepare: Any
      }
      ? ActionCreatorForCaseReducerWithPrepare<Definition, SliceActionType<SliceName, Type>>
      : Definition extends AsyncThunkSliceReducerDefinition<Any, infer ThunkArg, infer Returned, infer ThunkApiConfig>
        ? AsyncThunk<Returned, ThunkArg, ThunkApiConfig>
        : Definition extends {
              reducer: Any
            }
          ? ActionCreatorForCaseReducer<Definition['reducer'], SliceActionType<SliceName, Type>>
          : ActionCreatorForCaseReducer<Definition, SliceActionType<SliceName, Type>>
    : never
}
type ActionCreatorForCaseReducerWithPrepare<
  CR extends {
    prepare: Any
  },
  Type extends string
> = _ActionCreatorWithPreparedPayload<CR['prepare'], Type>
type ActionCreatorForCaseReducer<CR, Type extends string> = CR extends (state: Any, action: infer Action) => Any
  ? Action extends {
      payload: infer P
    }
    ? PayloadActionCreator<P, Type>
    : ActionCreatorWithoutPayload<Type>
  : ActionCreatorWithoutPayload<Type>
type SliceDefinedCaseReducers<CaseReducers extends SliceCaseReducers<Any>> = {
  [Type in keyof CaseReducers]: CaseReducers[Type] extends infer Definition
    ? Definition extends AsyncThunkSliceReducerDefinition<Any, Any, Any>
      ? Id<Pick<Required<Definition>, 'fulfilled' | 'rejected' | 'pending' | 'settled'>>
      : Definition extends {
            reducer: infer Reducer
          }
        ? Reducer
        : Definition
    : never
}
type RemappedSelector<S extends Selector, NewState> =
  S extends Selector<Any, infer R, infer P>
    ? Selector<NewState, R, P> & {
        unwrapped: S
      }
    : never
type SliceDefinedSelectors<State, Selectors extends SliceSelectors<State>, RootState> = {
  [K in keyof Selectors as string extends K ? never : K]: RemappedSelector<Selectors[K], RootState>
}
export type ValidateSliceCaseReducers<S, ACR extends SliceCaseReducers<S>> = {
  [T in keyof ACR]: ACR[T] extends {
    reducer(s: S, action?: infer A): Any
  }
    ? {
        prepare(...a: never[]): Omit<A, 'type'>
      }
    : {}
} & ACR
interface BuildCreateSliceConfig {
  creators?: {
    asyncThunk?: typeof asyncThunkCreator | undefined
  }
}
type SliceLike<ReducerPath extends string, State, PreloadedState = State> = {
  reducerPath: ReducerPath
  reducer: Reducer<State, Any, PreloadedState>
}
type AnySliceLike = SliceLike<string, Any>
type SliceLikeReducerPath<A extends AnySliceLike> = A extends SliceLike<infer ReducerPath, Any> ? ReducerPath : never
type SliceLikeState<A extends AnySliceLike> = A extends SliceLike<Any, infer State, Any> ? State : never
type SliceLikePreloadedState<A extends AnySliceLike> =
  A extends SliceLike<Any, Any, infer PreloadedState> ? PreloadedState : never
export type WithSlice<A extends AnySliceLike> = {
  [Path in SliceLikeReducerPath<A>]: SliceLikeState<A>
}
export type WithSlicePreloadedState<A extends AnySliceLike> = {
  [Path in SliceLikeReducerPath<A>]: SliceLikePreloadedState<A>
}
type ReducerMap = Record<string, Reducer>
type ExistingSliceLike<DeclaredState, PreloadedState> = {
  [ReducerPath in keyof DeclaredState]: SliceLike<
    ReducerPath & string,
    NonUndefined<DeclaredState[ReducerPath]>,
    NonUndefined<PreloadedState[ReducerPath & keyof PreloadedState]>
  >
}[keyof DeclaredState]
export type InjectConfig = {
  overrideExisting?: boolean
}
export interface CombinedSliceReducer<
  InitialState,
  DeclaredState extends InitialState = InitialState,
  PreloadedState extends Partial<Record<keyof PreloadedState, Any>> = Partial<DeclaredState>
> extends Reducer<DeclaredState, UnknownAction, PreloadedState> {
  withLazyLoadedSlices<Lazy = {}, LazyPreloaded = Lazy>(): CombinedSliceReducer<
    InitialState,
    Id<DeclaredState & Partial<Lazy>>,
    Id<PreloadedState & Partial<LazyPreloaded>>
  >
  inject<Sl extends Id<ExistingSliceLike<DeclaredState, PreloadedState>>>(
    slice: Sl,
    config?: InjectConfig
  ): CombinedSliceReducer<
    InitialState,
    Id<DeclaredState & WithSlice<Sl>>,
    Id<PreloadedState & Partial<WithSlicePreloadedState<Sl>>>
  >
  inject<ReducerPath extends string, State, PreloadedState = State>(
    slice: SliceLike<
      ReducerPath,
      State & (ReducerPath extends keyof DeclaredState ? never : State),
      PreloadedState & (ReducerPath extends keyof PreloadedState ? never : PreloadedState)
    >,
    config?: InjectConfig
  ): CombinedSliceReducer<
    InitialState,
    Id<DeclaredState & WithSlice<SliceLike<ReducerPath, State>>>,
    Id<PreloadedState & WithSlicePreloadedState<SliceLike<ReducerPath, State, PreloadedState>>>
  >
  selector: {
    <Selector extends (state: DeclaredState, ...args: Any[]) => unknown>(
      selectorFn: Selector
    ): (
      state: WithOptionalProp<Parameters<Selector>[0], Exclude<keyof DeclaredState, keyof InitialState>>,
      ...args: Tail<Parameters<Selector>>
    ) => ReturnType<Selector>
    <Selector extends (state: DeclaredState, ...args: Any[]) => unknown, RootState>(
      selectorFn: Selector,
      selectState: (
        rootState: RootState,
        ...args: Tail<Parameters<Selector>>
      ) => WithOptionalProp<Parameters<Selector>[0], Exclude<keyof DeclaredState, keyof InitialState>>
    ): (state: RootState, ...args: Tail<Parameters<Selector>>) => ReturnType<Selector>
    original: (state: DeclaredState) => InitialState & Partial<DeclaredState>
  }
}
type InitialState<Slices extends Array<AnySliceLike | ReducerMap>> = UnionToIntersection<
  Slices[number] extends infer S ? (S extends AnySliceLike ? WithSlice<S> : StateFromReducersMapObject<S>) : never
>
type InitialPreloadedState<Slices extends Array<AnySliceLike | ReducerMap>> = UnionToIntersection<
  Slices[number] extends infer S
    ? S extends AnySliceLike
      ? WithSlicePreloadedState<S>
      : PreloadedStateShapeFromReducersMapObject<S>
    : never
>

// createReducer

/** What the callback of a builder said: a function by type, and the others with what they accept. */
interface Cases {
  byType: Map<string, Any>
  matchers: { matcher: Any; reducer: Any }[]
  other: Any
}
function casesOf(callback: (builder: Any) => void): Cases {
  const cases: Cases = { byType: new Map(), matchers: [], other: undefined }
  const isDev = process.env.NODE_ENV !== 'production'
  const mustComeBefore = (name: string, next: 'addMatcher' | 'addDefaultCase'): void => {
    if (isDev && (next === 'addMatcher' ? cases.matchers.length : cases.other)) throw new Error(`\`builder.${name}\` should only be called before calling \`builder.${next}\``)
  }
  const builder = {
    addCase(creator: Any, reducer: Any) {
      mustComeBefore('addCase', 'addMatcher')
      mustComeBefore('addCase', 'addDefaultCase')
      const type = typeof creator === 'string' ? creator : creator.type
      if (!type) throw new Error('`builder.addCase` cannot be called with an empty action type')
      if (cases.byType.has(type)) throw new Error(`\`builder.addCase\` cannot be called with two reducers for the same action type '${type}'`)
      cases.byType.set(type, reducer)
      return builder
    },
    addAsyncThunk(thunk: Any, reducers: Any) {
      mustComeBefore('addAsyncThunk', 'addDefaultCase')
      for (const status of ['pending', 'rejected', 'fulfilled']) if (reducers[status]) cases.byType.set(thunk[status].type, reducers[status])
      if (reducers.settled) cases.matchers.push({ matcher: thunk.settled, reducer: reducers.settled })
      return builder
    },
    addMatcher(matcher: Any, reducer: Any) {
      mustComeBefore('addMatcher', 'addDefaultCase')
      cases.matchers.push({ matcher, reducer })
      return builder
    },
    addDefaultCase(reducer: Any) {
      if (isDev && cases.other) throw new Error('`builder.addDefaultCase` can only be called once')
      cases.other = reducer
      return builder
    }
  }
  callback(builder)
  return cases
}

const frozen = <T>(value: T): T => (isDraftable(value) ? (produce(value as Any, () => {}) as T) : value)

function change(state: Any, reducer: Any, action: Any): Any {
  if (isDraft(state)) {
    const result = reducer(state, action)
    return result === undefined ? state : result
  }
  if (isDraftable(state)) return produce(state, (draft: Any) => reducer(draft, action))
  const result = reducer(state, action)
  if (result !== undefined) return result
  if (state === null) return state
  throw new Error('A case reducer on a non-draftable value must not return undefined')
}
function reducerFrom(initialState: Any, { byType, matchers, other }: Cases): Any {
  let getInitialState: () => Any
  if (typeof initialState === 'function') getInitialState = () => frozen(initialState())
  else {
    const first = frozen(initialState)
    getInitialState = () => first
  }
  const reducer = (state: Any = getInitialState(), action: Any): Any => {
    const own = byType.get(action.type)
    if (!matchers.length) return own ? change(state, own, action) : other ? change(state, other, action) : state
    const matched = matchers.filter((each) => each.matcher(action) && each.reducer)
    if (!own && !matched.length) return other ? change(state, other, action) : state
    if (own) state = change(state, own, action)
    for (const each of matched) state = change(state, each.reducer, action)
    return state
  }
  return Object.assign(reducer, { getInitialState })
}

/** createReducer(0, (builder) => builder.addCase(add, (state, action) => state + action.payload)): a draft can be changed. */
export function createReducer<S extends NotFunction<Any>>(initialState: S | (() => S), mapOrBuilderCallback: (builder: ActionReducerMapBuilder<S>) => void): ReducerWithInitialState<S>
export function createReducer(initialState: Any, callback: Any): Any {
  if (process.env.NODE_ENV !== 'production' && typeof callback === 'object') {
    throw new Error("The object notation for `createReducer` has been removed. Please use the 'builder callback' notation instead: https://redux-toolkit.js.org/api/createReducer")
  }
  return reducerFrom(initialState, casesOf(callback))
}

// createSlice

const ASYNC_THUNK = /* @__PURE__ */ Symbol.for('rtk-slice-createasyncthunk')
/** For buildCreateSlice({ creators: { asyncThunk: asyncThunkCreator } }): thunks inside of a slice. */
export const asyncThunkCreator: { [key: symbol]: typeof createAsyncThunk } = /* @__PURE__ */ (() => ({ [ASYNC_THUNK]: createAsyncThunk }))()

export const ReducerType = { reducer: 'reducer', reducerWithPrepare: 'reducerWithPrepare', asyncThunk: 'asyncThunk' } as const
export type ReducerType = (typeof ReducerType)[keyof typeof ReducerType]
type KindOf<K extends keyof typeof ReducerType> = (typeof ReducerType)[K]

const nothing = (): void => {}
function creators(): Any {
  const asyncThunk = (payloadCreator: Any, config: Any): Any => ({ _reducerDefinitionType: ReducerType.asyncThunk, payloadCreator, ...config })
  asyncThunk.withTypes = () => asyncThunk
  return {
    // A new function each time, with the name of the one that came: the mark must not stay in a function of yours.
    reducer: (reducer: Any) => Object.assign({ [reducer.name]: (...args: Any[]) => reducer(...args) }[reducer.name] as Any, { _reducerDefinitionType: ReducerType.reducer }),
    preparedReducer: (prepare: Any, reducer: Any) => ({ _reducerDefinitionType: ReducerType.reducerWithPrepare, prepare, reducer }),
    asyncThunk
  }
}

/** A selector of the state of a slice, that now reads the state of the store. */
function fromRoot(selector: Any, selectState: Any, getInitial: () => Any, injected: boolean): Any {
  const select = (root: Any, ...args: Any[]): Any => {
    let state = selectState(root)
    if (state === undefined) {
      if (injected) state = getInitial()
      else if (process.env.NODE_ENV !== 'production') throw new Error('selectState returned undefined for an uninjected slice reducer')
    }
    return selector(state, ...args)
  }
  return Object.assign(select, { unwrapped: selector })
}
const itself = (state: Any): Any => state

type CreateSlice = <State, CaseReducers extends SliceCaseReducers<State>, Name extends string, Selectors extends SliceSelectors<State>, ReducerPath extends string = Name>(options: CreateSliceOptions<State, CaseReducers, Name, ReducerPath, Selectors>) => Slice<State, CaseReducers, Name, ReducerPath, Selectors>
export function buildCreateSlice({ creators: given }: BuildCreateSliceConfig = {}): CreateSlice {
  const makeThunk = given?.asyncThunk?.[ASYNC_THUNK]
  return ((options: Any): Any => {
    const { name, reducerPath = name } = options
    if (!name) throw new Error('`name` is a required option for createSlice')
    if (process.env.NODE_ENV === 'development' && options.initialState === undefined) {
      console.error('You must provide an `initialState` value that is not `undefined`. You may have misspelled `initialState`')
    }
    const withCreators = typeof options.reducers === 'function'
    const definitions = (withCreators ? options.reducers(creators()) : options.reducers) || {}
    const actions: Any = {}
    const caseReducers: Any = {}
    const byType = new Map<string, Any>()
    const matchers: Cases['matchers'] = []
    const add = (type: string, reducer: Any): void => {
      if (byType.has(type)) throw new Error(`\`context.addCase\` cannot be called with two reducers for the same action type: ${type}`)
      byType.set(type, reducer)
    }
    for (const key of Object.keys(definitions)) {
      const definition = definitions[key]
      const type = `${name}/${key}`
      if (definition._reducerDefinitionType === ReducerType.asyncThunk) {
        if (!makeThunk) {
          throw new Error('Cannot use `create.asyncThunk` in the built-in `createSlice`. Use `buildCreateSlice({ creators: { asyncThunk: asyncThunkCreator } })` to create a customised version of `createSlice`.')
        }
        const { payloadCreator, fulfilled, pending, rejected, settled } = definition
        const thunk: Any = makeThunk(type, payloadCreator, definition.options)
        actions[key] = thunk
        if (fulfilled) add(thunk.fulfilled.type, fulfilled)
        if (pending) add(thunk.pending.type, pending)
        if (rejected) add(thunk.rejected.type, rejected)
        if (settled) matchers.push({ matcher: thunk.settled, reducer: settled })
        caseReducers[key] = { fulfilled: fulfilled || nothing, pending: pending || nothing, rejected: rejected || nothing, settled: settled || nothing }
        continue
      }
      const prepared = 'reducer' in definition
      if (prepared && withCreators && definition._reducerDefinitionType !== ReducerType.reducerWithPrepare) {
        throw new Error('Please use the `create.preparedReducer` notation for prepared action creators with the `create` notation.')
      }
      const reducer = prepared ? definition.reducer : definition
      add(type, reducer)
      caseReducers[key] = reducer
      actions[key] = prepared && definition.prepare ? createAction(type, definition.prepare) : createAction(type)
    }

    // Made when it is first used: extraReducers can name slices that did not exist when this one was made.
    let made: Any
    const get = (): Any => {
      if (made) return made
      const { extraReducers } = options
      if (process.env.NODE_ENV !== 'production' && typeof extraReducers === 'object') {
        throw new Error("The object notation for `createSlice.extraReducers` has been removed. Please use the 'builder callback' notation instead: https://redux-toolkit.js.org/api/createSlice")
      }
      const extra = typeof extraReducers === 'function' ? casesOf(extraReducers) : undefined
      made = reducerFrom(options.initialState, {
        byType: extra ? new Map([...extra.byType, ...byType]) : byType,
        matchers: extra ? [...matchers, ...extra.matchers] : matchers,
        other: extra?.other
      })
      return made
    }
    const reducer = (state: Any, action: Any): Any => (made ?? get())(state, action)
    const getInitialState = (): Any => get().getInitialState()

    const selectorsOf = { yes: new WeakMap<object, Any>(), no: new WeakMap<object, Any>() }
    const initialOf = new WeakMap<object, Any>()
    const readers = (path: string, injected: boolean): Any => {
      const selectSlice = (root: Any): Any => {
        const state = root[path]
        if (state !== undefined) return state
        if (injected) return madeOnce(initialOf, selectSlice, getInitialState)
        if (process.env.NODE_ENV !== 'production') throw new Error('selectSlice returned undefined for an uninjected slice reducer')
        return state
      }
      const getSelectors = (selectState: Any = itself): Any =>
        madeOnce(selectorsOf[injected ? 'yes' : 'no'], selectState, () => {
          const all: Any = {}
          for (const [key, selector] of Object.entries(options.selectors ?? {})) all[key] = fromRoot(selector, selectState, () => madeOnce(initialOf, selectState, getInitialState), injected)
          return all
        })
      return {
        reducerPath: path,
        getSelectors,
        get selectors() {
          return getSelectors(selectSlice)
        },
        selectSlice
      }
    }
    const slice: Any = {
      name,
      reducer,
      actions,
      caseReducers,
      getInitialState,
      ...readers(reducerPath, false),
      injectInto(injectable: Any, { reducerPath: other, ...config }: Any = {}) {
        const path = other ?? reducerPath
        injectable.inject({ reducerPath: path, reducer }, config)
        return { ...slice, ...readers(path, true) }
      }
    }
    return slice
  }) as Any
}
/** A name, a first state and the functions that change it: gives the reducer and the actions, `cart/add` for the reducer `add`. */
export const createSlice: CreateSlice = /* @__PURE__ */ buildCreateSlice()

// combineSlices

const ORIGINAL = /* @__PURE__ */ Symbol.for('rtk-state-proxy-original')
const noReducer = (state: Any = {}): Any => state

/** combineReducers that also takes slices, and more of them later with inject(slice). */
export function combineSlices<Slices extends Array<AnySliceLike | ReducerMap>>(...slices: Slices): CombinedSliceReducer<Id<InitialState<Slices>>, Id<InitialState<Slices>>, Partial<Id<InitialPreloadedState<Slices>>>>
export function combineSlices(...slices: Any[]): Any {
  const reducers: Record<string, Any> = {}
  for (const slice of slices) {
    if (typeof slice.reducerPath === 'string') reducers[slice.reducerPath] = slice.reducer
    else Object.assign(reducers, slice)
  }
  const combine = (): Any => (Object.keys(reducers).length ? combineReducers(reducers) : noReducer)
  let reducer = combine()
  const initial: Record<PropertyKey, Any> = {}
  const views = new WeakMap<object, object>()
  /** The state, where a slice that is not there yet has its first state. */
  const view = (state: Any): Any =>
    madeOnce(
      views,
      state,
      () =>
        new Proxy(state, {
          get(target, key, receiver) {
            if (key === ORIGINAL) return target
            const value = Reflect.get(target, key, receiver)
            if (value !== undefined) return value
            if (initial[key] !== undefined) return initial[key]
            const missing = reducers[key as string]
            if (!missing) return value
            const first = missing(undefined, { type: nanoid() })
            if (first === undefined) {
              throw new Error(`The slice reducer for key "${key.toString()}" returned undefined when called for selector(). If the state passed to the reducer is undefined, you must explicitly return the initial state. The initial state may not be undefined. If you don't want to set a value for this reducer, you can use null instead of undefined.`)
            }
            initial[key] = first
            return first
          }
        })
    )
  const combined = (state: Any, action: Any): Any => reducer(state, action)
  return Object.assign(combined, {
    withLazyLoadedSlices: () => combined,
    inject({ reducerPath, reducer: added }: Any, { overrideExisting }: InjectConfig = {}) {
      const now = reducers[reducerPath]
      if (!overrideExisting && now && now !== added) {
        if (process.env.NODE_ENV === 'development') console.error(`called \`inject\` to override already-existing reducer ${reducerPath} without specifying \`overrideExisting: true\``)
        return combined
      }
      if (overrideExisting && now !== added) delete initial[reducerPath]
      if (now !== added) {
        reducers[reducerPath] = added
        reducer = combine()
      }
      return combined
    },
    selector: Object.assign(
      (select: Any, selectState?: Any) =>
        (state: Any, ...args: Any[]) =>
          select(view(selectState ? selectState(state, ...args) : state), ...args),
      {
        original(state: Any) {
          const from = state?.[ORIGINAL]
          if (!from) throw new Error('original must be used on state Proxy')
          return from
        }
      }
    )
  })
}
