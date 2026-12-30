/** `useState` and `useReducer` that take a change of a draft, as in the package use-immer: `setPerson((draft) => { draft.name = 'Ana' })`. */
import { type Dispatch, useCallback, useMemo, useReducer, useState } from 'react'
import { type Draft, freeze, type nothing, produce } from '../../small/immer.js'

// biome-ignore lint/suspicious/noExplicitAny: the values are of any type
type Any = any
export type DraftFunction<S> = (draft: Draft<S>) => void
export type Updater<S> = (arg: S | DraftFunction<S>) => void
export type ImmerHook<S> = [S, Updater<S>]
export type ImmerReducer<S, A> = (draftState: Draft<S>, action: A) => void | (S extends undefined ? typeof nothing : S)
/** @deprecated The name is `ImmerReducer`. */
export type Reducer<S = Any, A = Any> = ImmerReducer<S, A>

export function useImmer<S = Any>(initialValue: S | (() => S)): ImmerHook<S>
export function useImmer(initialValue: Any): Any {
  const [value, set] = useState(() => freeze(typeof initialValue === 'function' ? initialValue() : initialValue, true))
  return [value, useCallback((update: Any) => set(typeof update === 'function' ? produce(update) : freeze(update)), [])]
}
export function useImmerReducer<S, A, I>(reducer: ImmerReducer<S, A>, initializerArg: S & I, initializer: (arg: S & I) => S): [S, Dispatch<A>]
export function useImmerReducer<S, A, I>(reducer: ImmerReducer<S, A>, initializerArg: I, initializer: (arg: I) => S): [S, Dispatch<A>]
export function useImmerReducer<S, A>(reducer: ImmerReducer<S, A>, initialState: S, initializer?: undefined): [S, Dispatch<A>]
export function useImmerReducer(reducer: Any, initial: Any, initializer?: Any): Any {
  return useReducer(
    useMemo(() => produce(reducer) as Any, [reducer]),
    initial,
    initializer,
  )
}
