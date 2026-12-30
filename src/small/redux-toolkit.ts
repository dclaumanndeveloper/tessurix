/**
 * Redux Toolkit: Redux with less to write. `const cart = createSlice({ name: 'cart', initialState: [], reducers: { add(state, action) { state.push(action.payload) } } })`
 * and `const store = configureStore({ reducer: { cart: cart.reducer } })`.
 */
export type { Draft, WritableDraft, WritableNonArrayDraft } from './immer.js'
export { current, freeze, isDraft, original, produce as createNextState } from './immer.js'
export * from './redux.js'
export type {
  ActionCreatorWithNonInferrablePayload, ActionCreatorWithOptionalPayload, ActionCreatorWithoutPayload, ActionCreatorWithPayload, ActionCreatorWithPreparedPayload, ActionMatchingAllOf, ActionMatchingAnyOf,
  AsyncThunk, AsyncThunkAction, AsyncThunkConfig, AsyncThunkDispatchConfig, AsyncThunkOptions, AsyncThunkPayloadCreator, AsyncThunkPayloadCreatorReturnValue, AsyncThunkPromise, CreateAsyncThunkFunction,
  ExtractDispatchExtensions as TSHelpersExtractDispatchExtensions, GetState, GetThunkAPI, PayloadAction, PayloadActionCreator, PrepareAction, SafePromise, SerializedError
} from './redux-toolkit-action.js'
export {
  createAction, createAsyncThunk, isActionCreator, isAllOf, isAnyOf, isAsyncThunkAction, isFluxStandardAction, isFulfilled, isPending, isRejected, isRejectedWithValue, miniSerializeError, nanoid, unwrapResult
} from './redux-toolkit-action.js'
export type { Comparer, EntityAdapter, EntityId, EntitySelectors, EntityState, EntityStateAdapter, IdSelector, RemoveManyFilter, Update } from './redux-toolkit-entity.js'
export { createDraftSafeSelector, createDraftSafeSelectorCreator, createEntityAdapter } from './redux-toolkit-entity.js'
export type {
  AnyListenerPredicate, AsyncTaskExecutor, CreateListenerMiddlewareOptions, ForkedTask, ForkedTaskAPI, ForkedTaskExecutor, ListenerEffect, ListenerEffectAPI, ListenerErrorHandler, ListenerMiddleware, ListenerMiddlewareDispatch,
  ListenerMiddlewareInstance, ListenerWaitOptions, SyncTaskExecutor, TaskCancelled, TaskRejected, TaskResolved, TaskResult, TypedAddListener, TypedAddListenerAction, TypedRemoveListener, TypedRemoveListenerAction,
  TypedStartListening, TypedStopListening, UnsubscribeListener, UnsubscribeListenerOptions
} from './redux-toolkit-listener.js'
export { addListener, clearAllListeners, createListenerMiddleware, removeListener, TaskAbortError } from './redux-toolkit-listener.js'
export type {
  ActionReducerMapBuilder, Actions, AsyncThunkReducers, CaseReducer, CaseReducerActions, CaseReducers, CaseReducerWithPrepare, CombinedSliceReducer, CreateSliceOptions, ReducerCreators, Slice, SliceCaseReducers, SliceSelectors,
  ValidateSliceCaseReducers, WithSlice, WithSlicePreloadedState
} from './redux-toolkit-slice.js'
export { asyncThunkCreator, buildCreateSlice, combineSlices, createReducer, createSlice, ReducerType } from './redux-toolkit-slice.js'
export type {
  ActionCreatorInvariantMiddlewareOptions, AddMiddleware, AutoBatchOptions, ConfigureStoreOptions, DevToolsEnhancerOptions, DynamicDispatch, DynamicMiddlewareInstance, EnhancedStore, GetDispatchType as GetDispatch,
  ImmutableStateInvariantMiddlewareOptions, MiddlewareApiConfig, SerializableStateInvariantMiddlewareOptions, WithMiddleware
} from './redux-toolkit-store.js'
export {
  autoBatchEnhancer, configureStore, createActionCreatorInvariantMiddleware, createDynamicMiddleware, createImmutableStateInvariantMiddleware, createSerializableStateInvariantMiddleware, findNonSerializableValue,
  isImmutableDefault, isPlain, prepareAutoBatched, SHOULD_AUTOBATCH, Tuple
} from './redux-toolkit-store.js'
export type { OutputSelector, Selector } from './reselect.js'
export { createSelector, createSelectorCreator, lruMemoize, weakMapMemoize } from './reselect.js'
/** The text of an error of the package in production, where it has only its number. The errors here have their whole text. */
export function formatProdErrorMessage(code: number): string {
  return `Minified Redux Toolkit error #${code}; visit https://redux-toolkit.js.org/Errors?code=${code} for the full message or use the non-minified dev environment for full errors. `
}
