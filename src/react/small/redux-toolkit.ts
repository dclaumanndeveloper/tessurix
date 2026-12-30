/** Redux Toolkit with what it has for React: `createDynamicMiddleware` also makes hooks. The rest is the same of `@tessurix/runtime/small/redux-toolkit`. */
// biome-ignore-all lint/style/useShorthandFunctionType: the types of an interface are found again by TypeScript.
import type { Context } from 'react'
import type { Action, Dispatch, Middleware, UnknownAction } from '../../small/redux.js'
import { createDynamicMiddleware as create, type DynamicMiddlewareInstance, type GetDispatch, type GetState, type MiddlewareApiConfig, type TSHelpersExtractDispatchExtensions } from '../../small/redux-toolkit.js'
import { createDispatchHook, ReactReduxContext, type ReactReduxContextValue } from './react-redux.js'

export * from '../../small/redux-toolkit.js'
// biome-ignore lint/suspicious/noExplicitAny: the types of the package are open.
type Any = any
export type UseDispatchWithMiddlewareHook<
  Middlewares extends Middleware<Any, State, DispatchType>[] = [],
  State = Any,
  DispatchType extends Dispatch<UnknownAction> = Dispatch<UnknownAction>
> = () => TSHelpersExtractDispatchExtensions<Middlewares> & DispatchType
export type CreateDispatchWithMiddlewareHook<
  State = Any,
  DispatchType extends Dispatch<UnknownAction> = Dispatch<UnknownAction>
> = {
  <Middlewares extends [Middleware<Any, State, DispatchType>, ...Middleware<Any, State, DispatchType>[]]>(
    ...middlewares: Middlewares
  ): UseDispatchWithMiddlewareHook<Middlewares, State, DispatchType>
  withTypes<MiddlewareConfig extends MiddlewareApiConfig>(): CreateDispatchWithMiddlewareHook<
    GetState<MiddlewareConfig>,
    GetDispatch<MiddlewareConfig>
  >
}
type ActionFromDispatch<DispatchType extends Dispatch<Action>> = DispatchType extends Dispatch<infer Action> ? Action : never
type ReactDynamicMiddlewareInstance<
  State = Any,
  DispatchType extends Dispatch<UnknownAction> = Dispatch<UnknownAction>
> = DynamicMiddlewareInstance<State, DispatchType> & {
  createDispatchWithMiddlewareHookFactory: (
    context?: Context<ReactReduxContextValue<State, ActionFromDispatch<DispatchType>> | null>
  ) => CreateDispatchWithMiddlewareHook<State, DispatchType>
  createDispatchWithMiddlewareHook: CreateDispatchWithMiddlewareHook<State, DispatchType>
}

/** Middlewares that come in after the store is made. `createDispatchWithMiddlewareHook(middleware)` gives a `useDispatch` that knows them. */
export function createDynamicMiddleware<State = Any, DispatchType extends Dispatch<UnknownAction> = Dispatch<UnknownAction>>(): ReactDynamicMiddlewareInstance<State, DispatchType> {
  const instance = create<State, DispatchType>()
  const createDispatchWithMiddlewareHookFactory = (context: Context<Any> = ReactReduxContext): Any => {
    const useDispatch = createDispatchHook(context)
    const make = (...middlewares: Middleware[]): Any => {
      instance.addMiddleware(...(middlewares as Any))
      return useDispatch
    }
    return Object.assign(make, { withTypes: () => make })
  }
  return { ...instance, createDispatchWithMiddlewareHookFactory, createDispatchWithMiddlewareHook: createDispatchWithMiddlewareHookFactory() }
}
