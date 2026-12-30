/** Redux Toolkit: code that runs after an action, and can wait for others. createListenerMiddleware. */
// biome-ignore-all lint/style/useShorthandFunctionType: the types of an interface are found again by TypeScript.
import { type Action, type Dispatch, isAction, type Middleware, type MiddlewareAPI, type ThunkDispatch, type UnknownAction } from './redux.js'
import { type BaseActionCreator, createAction, type PayloadAction, type SerializedError } from './redux-toolkit-action.js'
import type { TypedActionCreator } from './redux-toolkit-slice.js'

// biome-ignore lint/suspicious/noExplicitAny: the state and the actions are of any type
type Any = any

// Types

type TypedActionCreatorWithMatchFunction<Type extends string> = TypedActionCreator<Type> & {
  match: MatchFunction<Any>
}
export type AnyListenerPredicate<State> = (action: UnknownAction, currentState: State, originalState: State) => boolean
export type ListenerPredicate<ActionType extends Action, State> = (
  action: UnknownAction,
  currentState: State,
  originalState: State
) => action is ActionType
export interface ListenerWaitOptions {
  timeout?: number | undefined
  checkCurrent?: boolean | undefined
}
export interface ConditionFunction<State> {
  (predicate: AnyListenerPredicate<State>, timeoutOrOptions?: number | ListenerWaitOptions): Promise<boolean>
  (predicate: () => boolean, timeoutOrOptions?: number | ListenerWaitOptions): Promise<boolean>
}
export type MatchFunction<T> = (v: Any) => v is T
export interface ForkedTaskAPI<State = unknown, DispatchType extends Dispatch = Dispatch<UnknownAction>>
  extends MiddlewareAPI<DispatchType, State> {
  pause<W>(waitFor: Promise<W>): Promise<W>
  delay(timeoutMs: number): Promise<void>
  signal: AbortSignal
  fork<T>(executor: ForkedTaskExecutor<T, State, DispatchType>, options?: ForkOptions): ForkedTask<T>
}
export interface AsyncTaskExecutor<T, State = unknown, DispatchType extends Dispatch = Dispatch<UnknownAction>> {
  (forkApi: ForkedTaskAPI<State, DispatchType>): Promise<T>
}
export interface SyncTaskExecutor<T, State = unknown, DispatchType extends Dispatch = Dispatch<UnknownAction>> {
  (forkApi: ForkedTaskAPI<State, DispatchType>): T
}
export type ForkedTaskExecutor<T, State = unknown, DispatchType extends Dispatch = Dispatch<UnknownAction>> =
  AsyncTaskExecutor<T, State, DispatchType> | SyncTaskExecutor<T, State, DispatchType>
export type TaskResolved<T> = {
  readonly status: 'ok'
  readonly value: T
}
export type TaskRejected = {
  readonly status: 'rejected'
  readonly error: unknown
}
export type TaskCancelled = {
  readonly status: 'cancelled'
  readonly error: TaskAbortError
}
export type TaskResult<Value> = TaskResolved<Value> | TaskRejected | TaskCancelled
export interface ForkedTask<T> {
  result: Promise<TaskResult<T>>
  cancel(): void
}
export interface ForkOptions {
  autoJoin: boolean
}
export interface ListenerEffectAPI<State, DispatchType extends Dispatch, ExtraArgument = unknown>
  extends MiddlewareAPI<DispatchType, State> {
  getOriginalState: () => State
  unsubscribe(): void
  subscribe(): void
  condition: ConditionFunction<State>
  take: TakePattern<State>
  cancelActiveListeners: () => void
  cancel: () => void
  throwIfCancelled: () => void
  signal: AbortSignal
  delay(timeoutMs: number): Promise<void>
  fork<T>(executor: ForkedTaskExecutor<T, State, DispatchType>, options?: ForkOptions): ForkedTask<T>
  pause<M>(promise: Promise<M>): Promise<M>
  extra: ExtraArgument
}
export type ListenerEffect<ActionType extends Action, State, DispatchType extends Dispatch, ExtraArgument = unknown> = (
  action: ActionType,
  api: ListenerEffectAPI<State, DispatchType, ExtraArgument>
) => void | Promise<void>
export interface ListenerErrorInfo {
  raisedBy: 'effect' | 'predicate' | 'fork'
}
export interface ListenerErrorHandler {
  (error: unknown, errorInfo: ListenerErrorInfo): void
}
export interface CreateListenerMiddlewareOptions<ExtraArgument = unknown> {
  extra?: ExtraArgument
  onError?: ListenerErrorHandler
}
export interface ListenerMiddlewareDispatch {
  (action: Action<'listenerMiddleware/add'>): UnsubscribeListener
  (
    action: Action<'listenerMiddleware/remove'> & {
      payload: object
    }
  ): boolean
  (action: Action<'listenerMiddleware/removeAll'>): void
}
export type ListenerMiddleware<
  State = unknown,
  DispatchType extends ThunkDispatch<State, unknown, Action> = ThunkDispatch<State, unknown, UnknownAction>,
  _ExtraArgument = unknown
> = Middleware<ListenerMiddlewareDispatch, State, DispatchType>
export interface ListenerMiddlewareInstance<
  StateType = unknown,
  DispatchType extends ThunkDispatch<StateType, unknown, Action> = ThunkDispatch<StateType, unknown, UnknownAction>,
  ExtraArgument = unknown
> {
  middleware: ListenerMiddleware<StateType, DispatchType, ExtraArgument>
  startListening: AddListenerOverloads<UnsubscribeListener, StateType, DispatchType, ExtraArgument> &
    TypedStartListening<StateType, DispatchType, ExtraArgument>
  stopListening: RemoveListenerOverloads<StateType, DispatchType> & TypedStopListening<StateType, DispatchType>
  clearListeners: () => void
}
export type TakePatternOutputWithoutTimeout<State, Predicate extends AnyListenerPredicate<State>> =
  Predicate extends MatchFunction<infer ActionType> ? Promise<[ActionType, State, State]> : Promise<[UnknownAction, State, State]>
export type TakePatternOutputWithTimeout<State, Predicate extends AnyListenerPredicate<State>> =
  Predicate extends MatchFunction<infer ActionType>
    ? Promise<[ActionType, State, State] | null>
    : Promise<[UnknownAction, State, State] | null>
export interface TakePattern<State> {
  <Predicate extends AnyListenerPredicate<State>>(predicate: Predicate): TakePatternOutputWithoutTimeout<State, Predicate>
  <Predicate extends AnyListenerPredicate<State>>(
    predicate: Predicate,
    options: ListenerWaitOptions & {
      timeout?: undefined
    }
  ): TakePatternOutputWithoutTimeout<State, Predicate>
  <Predicate extends AnyListenerPredicate<State>>(
    predicate: Predicate,
    timeout: number
  ): TakePatternOutputWithTimeout<State, Predicate>
  <Predicate extends AnyListenerPredicate<State>>(
    predicate: Predicate,
    timeoutOrOptions?: number | ListenerWaitOptions | undefined
  ): TakePatternOutputWithTimeout<State, Predicate>
}
export interface UnsubscribeListenerOptions {
  cancelActive?: true
}
export type UnsubscribeListener = (unsubscribeOptions?: UnsubscribeListenerOptions) => void
export type AddListenerOverloads<
  Return,
  StateType = unknown,
  DispatchType extends Dispatch = ThunkDispatch<StateType, unknown, UnknownAction>,
  ExtraArgument = unknown,
  AdditionalOptions = unknown
> = {
  <MiddlewareActionType extends UnknownAction, ListenerPredicateType extends ListenerPredicate<MiddlewareActionType, StateType>>(
    options: {
      actionCreator?: never
      type?: never
      matcher?: never
      predicate: ListenerPredicateType
      effect: ListenerEffect<ListenerPredicateGuardedActionType<ListenerPredicateType>, StateType, DispatchType, ExtraArgument>
    } & AdditionalOptions
  ): Return
  <ActionCreatorType extends TypedActionCreatorWithMatchFunction<Any>>(
    options: {
      actionCreator: ActionCreatorType
      type?: never
      matcher?: never
      predicate?: never
      effect: ListenerEffect<ReturnType<ActionCreatorType>, StateType, DispatchType, ExtraArgument>
    } & AdditionalOptions
  ): Return
  <T extends string>(
    options: {
      actionCreator?: never
      type: T
      matcher?: never
      predicate?: never
      effect: ListenerEffect<Action<T>, StateType, DispatchType, ExtraArgument>
    } & AdditionalOptions
  ): Return
  <MatchFunctionType extends MatchFunction<Action>>(
    options: {
      actionCreator?: never
      type?: never
      matcher: MatchFunctionType
      predicate?: never
      effect: ListenerEffect<GuardedType<MatchFunctionType>, StateType, DispatchType, ExtraArgument>
    } & AdditionalOptions
  ): Return
  <ListenerPredicateType extends AnyListenerPredicate<StateType>>(
    options: {
      actionCreator?: never
      type?: never
      matcher?: never
      predicate: ListenerPredicateType
      effect: ListenerEffect<UnknownAction, StateType, DispatchType, ExtraArgument>
    } & AdditionalOptions
  ): Return
}
export type RemoveListenerOverloads<
  StateType = unknown,
  DispatchType extends Dispatch = ThunkDispatch<StateType, unknown, UnknownAction>,
  ExtraArgument = unknown
> = AddListenerOverloads<boolean, StateType, DispatchType, ExtraArgument, UnsubscribeListenerOptions>
export interface RemoveListenerAction<ActionType extends UnknownAction, State, DispatchType extends Dispatch> {
  type: 'listenerMiddleware/remove'
  payload: {
    type: string
    listener: ListenerEffect<ActionType, State, DispatchType>
  }
}
export type TypedAddListenerAction<
  StateType,
  DispatchType extends Dispatch = ThunkDispatch<StateType, unknown, UnknownAction>,
  ExtraArgument = unknown
> = PayloadAction<
  {
    actionCreator?: TypedActionCreatorWithMatchFunction<string>
    type?: string
    matcher?: MatchFunction<Action>
    predicate?: AnyListenerPredicate<StateType>
    effect: ListenerEffect<UnknownAction, StateType, DispatchType, ExtraArgument>
  },
  'listenerMiddleware/add'
>
export type TypedRemoveListenerAction<
  StateType,
  DispatchType extends Dispatch = ThunkDispatch<StateType, unknown, UnknownAction>,
  ExtraArgument = unknown
> = PayloadAction<
  TypedAddListenerAction<StateType, DispatchType, ExtraArgument>['payload'] & UnsubscribeListenerOptions,
  'listenerMiddleware/remove'
>
export type TypedAddListener<
  StateType,
  DispatchType extends Dispatch = ThunkDispatch<StateType, unknown, UnknownAction>,
  ExtraArgument = unknown,
  Payload = TypedAddListenerAction<StateType, DispatchType, ExtraArgument>['payload'],
  T extends string = 'listenerMiddleware/add'
> = BaseActionCreator<Payload, T> &
  AddListenerOverloads<PayloadAction<Payload, T>, StateType, DispatchType, ExtraArgument> & {
    withTypes: <
      OverrideStateType extends StateType,
      OverrideDispatchType extends Dispatch = ThunkDispatch<OverrideStateType, unknown, UnknownAction>,
      OverrideExtraArgument = unknown
    >() => TypedAddListener<OverrideStateType, OverrideDispatchType, OverrideExtraArgument>
  }
export type TypedRemoveListener<
  StateType,
  DispatchType extends Dispatch = ThunkDispatch<StateType, unknown, UnknownAction>,
  ExtraArgument = unknown,
  Payload = TypedRemoveListenerAction<StateType, DispatchType, ExtraArgument>['payload'],
  T extends string = 'listenerMiddleware/remove'
> = BaseActionCreator<Payload, T> &
  AddListenerOverloads<PayloadAction<Payload, T>, StateType, DispatchType, ExtraArgument, UnsubscribeListenerOptions> & {
    withTypes: <
      OverrideStateType extends StateType,
      OverrideDispatchType extends Dispatch = ThunkDispatch<OverrideStateType, unknown, UnknownAction>,
      OverrideExtraArgument = unknown
    >() => TypedRemoveListener<OverrideStateType, OverrideDispatchType, OverrideExtraArgument>
  }
export type TypedStartListening<
  StateType,
  DispatchType extends Dispatch = ThunkDispatch<StateType, unknown, UnknownAction>,
  ExtraArgument = unknown
> = AddListenerOverloads<UnsubscribeListener, StateType, DispatchType, ExtraArgument> & {
  withTypes: <
    OverrideStateType extends StateType,
    OverrideDispatchType extends Dispatch = ThunkDispatch<OverrideStateType, unknown, UnknownAction>,
    OverrideExtraArgument = unknown
  >() => TypedStartListening<OverrideStateType, OverrideDispatchType, OverrideExtraArgument>
}
export type TypedStopListening<
  StateType,
  DispatchType extends Dispatch = ThunkDispatch<StateType, unknown, UnknownAction>,
  ExtraArgument = unknown
> = RemoveListenerOverloads<StateType, DispatchType, ExtraArgument> & {
  withTypes: <
    OverrideStateType extends StateType,
    OverrideDispatchType extends Dispatch = ThunkDispatch<OverrideStateType, unknown, UnknownAction>,
    OverrideExtraArgument = unknown
  >() => TypedStopListening<OverrideStateType, OverrideDispatchType, OverrideExtraArgument>
}
export type GuardedType<T> = T extends (x: Any, ...args: Any[]) => x is infer T ? T : never
export type ListenerPredicateGuardedActionType<T> = T extends ListenerPredicate<infer ActionType, Any> ? ActionType : never

// Work that can be cancelled

/** The error of a wait when the listener, or the task, was cancelled. */
export class TaskAbortError implements Omit<SerializedError, 'code'> {
  name = 'TaskAbortError'
  message: string
  code: string | undefined
  constructor(code: string | undefined) {
    this.code = code
    this.message = `task cancelled (reason: ${code})`
  }
}
const nothing = (): void => {}
function mustBeFunction(value: unknown, name: string): void {
  if (typeof value !== 'function') throw new TypeError(`${name} is not a function`)
}
/** The same promise, that does not complain when nobody waits for it. */
const quiet = <T>(promise: Promise<T>): Promise<T> => {
  promise.catch(nothing)
  return promise
}
function mustBeActive(signal: AbortSignal): void {
  if (signal.aborted) throw new TaskAbortError(signal.reason)
}
function onAbort(signal: AbortSignal, call: () => void): () => void {
  signal.addEventListener('abort', call, { once: true })
  return () => signal.removeEventListener('abort', call)
}
/** The promise, or the error of the signal, what comes first. */
function orAbort<T>(signal: AbortSignal, promise: Promise<T>): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const fail = (): void => reject(new TaskAbortError(signal.reason))
    if (signal.aborted) {
      quiet(promise)
      fail()
      return
    }
    const stop = onAbort(signal, fail)
    promise.finally(stop).then(resolve, reject)
  })
}
const pauseOf =
  (signal: AbortSignal) =>
  (promise: Promise<Any>): Promise<Any> =>
    quiet(
      orAbort(signal, promise).then((value) => {
        mustBeActive(signal)
        return value
      })
    )
const delayOf = (signal: AbortSignal) => {
  const pause = pauseOf(signal)
  return (ms: number): Promise<void> => {
    let timer: ReturnType<typeof setTimeout> | undefined
    const wait = new Promise<void>((resolve) => {
      timer = setTimeout(resolve, ms)
    })
    return quiet(pause(wait).finally(() => clearTimeout(timer)))
  }
}
async function allOf(tasks: Set<Promise<unknown>>): Promise<void> {
  while (tasks.size) await Promise.all(tasks)
}
/** A function of yours for errors that fails: its error goes to the page, not to the listener. */
function tell(onError: ListenerErrorHandler, error: unknown, raisedBy: ListenerErrorInfo['raisedBy']): void {
  try {
    onError(error, { raisedBy })
  } catch (another) {
    setTimeout(() => {
      throw another
    }, 0)
  }
}

const forkOf =
  (parent: AbortSignal, waited: Set<Promise<unknown>>, api: Any, onError: ListenerErrorHandler): Any =>
  (run: Any, options?: ForkOptions): ForkedTask<Any> => {
    mustBeFunction(run, 'taskExecutor')
    const controller = new AbortController()
    const { signal } = controller
    const unlink = onAbort(parent, () => controller.abort(parent.reason))
    const task = (async (): Promise<TaskResult<Any>> => {
      try {
        await Promise.resolve()
        mustBeActive(parent)
        mustBeActive(signal)
        const own = new Set<Promise<unknown>>()
        let value: Any
        try {
          value = await run({ getState: api.getState, dispatch: api.dispatch, pause: pauseOf(signal), delay: delayOf(signal), signal, fork: forkOf(signal, own, api, onError) })
        } finally {
          await allOf(own)
        }
        mustBeActive(signal)
        return { status: 'ok', value }
      } catch (error) {
        return { status: error instanceof TaskAbortError ? 'cancelled' : 'rejected', error } as Any
      } finally {
        unlink()
        controller.abort('task-completed')
      }
    })()
    if (options?.autoJoin) {
      const blocking: Promise<void> = task.then((result) => {
        waited.delete(blocking)
        if (result.status === 'rejected') tell(onError, result.error, 'fork')
      })
      waited.add(blocking)
    }
    return { result: quiet(orAbort(parent, task)), cancel: () => controller.abort('task-cancelled') }
  }

// The listeners

interface Listener {
  type: string | undefined
  predicate: Any
  effect: Any
  pending: Set<AbortController>
  unsubscribe: () => void
}
function listenerOf({ type, actionCreator, matcher, predicate, effect }: Any): Listener {
  if (type) predicate = createAction(type).match
  else if (actionCreator) {
    type = actionCreator.type
    predicate = actionCreator.match
  } else if (matcher) predicate = matcher
  else if (!predicate) throw new Error('Creating or removing a listener requires one of the known fields for matching an action')
  mustBeFunction(effect, 'options.listener')
  return { type, predicate, effect, pending: new Set(), unsubscribe: nothing }
}
const CANCELLED = 'listener-cancelled'
const NAME = 'listenerMiddleware'
const typed = (creator: Any): Any => Object.assign(creator, { withTypes: () => creator })

/** dispatch(addListener({ actionCreator: add, effect })): the same as startListening. */
export const addListener: TypedAddListener<unknown> = /* @__PURE__ */ typed(/* @__PURE__ */ createAction('listenerMiddleware/add'))
export const clearAllListeners: BaseActionCreator<undefined, 'listenerMiddleware/removeAll'> & (() => PayloadAction<undefined, 'listenerMiddleware/removeAll'>) = /* @__PURE__ */ createAction('listenerMiddleware/removeAll') as Any
export const removeListener: TypedRemoveListener<unknown> = /* @__PURE__ */ typed(/* @__PURE__ */ createAction('listenerMiddleware/remove'))

/** startListening({ actionCreator: add, effect: async (action, api) => { await api.delay(500); … } }). */
export const createListenerMiddleware = <StateType = unknown, DispatchType extends Dispatch<Action> = ThunkDispatch<StateType, unknown, UnknownAction>, ExtraArgument = unknown>({
  extra,
  onError = (...args) => console.error(`${NAME}/error`, ...args)
}: CreateListenerMiddlewareOptions<ExtraArgument> = {}): ListenerMiddlewareInstance<StateType, DispatchType extends ThunkDispatch<StateType, unknown, Action> ? DispatchType : never, ExtraArgument> => {
  mustBeFunction(onError, 'onError')
  const listeners = new Set<Listener>()
  const running = new Set<AbortController>()
  // The list and the types of it: most actions have no listener.
  let ready: { list: Listener[]; types: Set<string>; any: boolean } | undefined
  const readyNow = (): NonNullable<typeof ready> => {
    if (ready) return ready
    const list = [...listeners]
    const types = new Set<string>()
    for (const { type } of list) if (typeof type === 'string') types.add(type)
    ready = { list, types, any: list.some(({ type }) => typeof type !== 'string') }
    return ready
  }
  const include = (listener: Listener): void => {
    if (listeners.has(listener)) return
    listeners.add(listener)
    ready = undefined
  }
  const find = (options: Any): [Listener, Listener | undefined] => {
    const wanted = listenerOf(options)
    for (const each of listeners) {
      if (each.effect === wanted.effect && (typeof wanted.type === 'string' ? each.type === wanted.type : each.predicate === wanted.predicate)) return [wanted, each]
    }
    return [wanted, undefined]
  }
  const stop = (listener: Listener, options?: UnsubscribeListenerOptions): void => {
    listener.unsubscribe()
    if (options?.cancelActive) for (const controller of listener.pending) controller.abort(CANCELLED)
  }
  const startListening: Any = typed((options: Any) => {
    const [made, there] = find(options)
    const listener = there ?? made
    listener.unsubscribe = () => {
      if (listeners.delete(listener)) ready = undefined
    }
    include(listener)
    return (cancel?: UnsubscribeListenerOptions) => stop(listener, cancel)
  })
  const stopListening: Any = typed((options: Any) => {
    const [, there] = find(options)
    if (there) stop(there, options)
    return !!there
  })
  const clearListeners = (): void => {
    for (const controller of running) controller.abort(CANCELLED)
    listeners.clear()
    ready = undefined
  }

  const takeOf =
    (signal: AbortSignal, action: Any, getState: () => Any) =>
    async (predicate: Any, options: Any): Promise<Any> => {
      mustBeActive(signal)
      const { timeout, checkCurrent = false } = typeof options === 'number' ? { timeout: options } : (options ?? {})
      let unsubscribe = nothing
      const waits: Promise<Any>[] = [
        new Promise((resolve, reject) => {
          if (checkCurrent) {
            const state = getState()
            if (predicate(action, state, state)) {
              resolve([action, state, state])
              return
            }
          }
          const stopThis = startListening({
            predicate,
            effect: (next: Any, api: Any) => {
              api.unsubscribe()
              resolve([next, api.getState(), api.getOriginalState()])
            }
          })
          unsubscribe = () => {
            stopThis()
            reject()
          }
        })
      ]
      let timer: ReturnType<typeof setTimeout> | undefined
      if (timeout != null) {
        waits.push(
          new Promise((resolve) => {
            timer = setTimeout(resolve, timeout, null)
          })
        )
      }
      try {
        const result = await orAbort(signal, Promise.race(waits))
        mustBeActive(signal)
        return result
      } finally {
        clearTimeout(timer)
        unsubscribe()
      }
    }

  const run = async (listener: Listener, action: Any, api: Any, getOriginalState: () => Any): Promise<void> => {
    const controller = new AbortController()
    const { signal } = controller
    const { pending } = listener
    const takeNow = takeOf(signal, action, api.getState)
    const take = (predicate: Any, options?: Any): Promise<Any> => quiet(takeNow(predicate, options))
    const waited = new Set<Promise<unknown>>()
    try {
      pending.add(controller)
      running.add(controller)
      await listener.effect(action, {
        ...api,
        getOriginalState,
        condition: (predicate: Any, options?: Any) => take(predicate, options).then(Boolean),
        take,
        delay: delayOf(signal),
        pause: pauseOf(signal),
        extra,
        signal,
        fork: forkOf(signal, waited, api, onError),
        unsubscribe: listener.unsubscribe,
        subscribe: () => include(listener),
        cancelActiveListeners() {
          for (const other of pending) {
            if (other === controller) continue
            other.abort(CANCELLED)
            pending.delete(other)
          }
        },
        cancel() {
          controller.abort(CANCELLED)
          pending.delete(controller)
        },
        throwIfCancelled: () => mustBeActive(signal)
      })
    } catch (error) {
      if (!(error instanceof TaskAbortError)) tell(onError, error, 'effect')
    } finally {
      await allOf(waited)
      controller.abort('listener-completed')
      running.delete(controller)
      pending.delete(controller)
    }
  }

  const middleware: Any = (api: MiddlewareAPI) => (next: Any) => (action: Any) => {
    if (!isAction(action)) return next(action)
    if (action.type === addListener.type) return startListening((action as Any).payload)
    if (action.type === clearAllListeners.type) return clearListeners()
    if (action.type === removeListener.type) return stopListening((action as Any).payload)
    let before: Any = api.getState()
    let isNow = true
    const getOriginalState = (): Any => {
      if (!isNow) throw new Error(`${NAME}: getOriginalState can only be called synchronously`)
      return before
    }
    try {
      const result = next(action)
      const { list, types, any } = readyNow()
      if (any || types.has(action.type)) {
        const state = api.getState()
        for (const listener of list) {
          if (typeof listener.type === 'string' && listener.type !== action.type) continue
          let runs = false
          try {
            runs = listener.predicate(action, state, before)
          } catch (error) {
            tell(onError, error, 'predicate')
          }
          if (runs) run(listener, action, api, getOriginalState)
        }
      }
      return result
    } finally {
      isNow = false
      before = undefined
    }
  }
  return { middleware, startListening, stopListening, clearListeners } as Any
}
