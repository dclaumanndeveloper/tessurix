/** `create<State>()(immer((set) => ({ user: { age: 1 }, older: () => set((state) => { state.user.age++ }) })))`: the state of a store changes by writing in a draft. */
import type { Creator } from '../store.js'
import { type Draft, produce } from './immer.js'

type Action = string | { type: string }
/** Like SetState, and a function gets the draft: it writes in it and does not need to answer. */
export type DraftSet<T> = (change: T | Partial<T> | ((draft: Draft<T>) => T | Partial<T> | undefined | void), replace?: boolean, action?: Action) => void
export interface DraftApi<T> {
  setState: DraftSet<T>
}
// biome-ignore lint/complexity/noBannedTypes: nothing was added to the store
type Nothing = {}
export type DraftCreator<T, X = Nothing, U = T> = ((set: DraftSet<T>, get: () => T, store: Parameters<Creator<T>>[2] & DraftApi<T>) => U) & { adds?: X }

export function immer<T, X = Nothing, U = T>(creator: DraftCreator<T, X, U>): Creator<T, X & DraftApi<T>, U> {
  return (set, get, store) => {
    const write = (change: unknown, replace?: boolean, action?: Action): void => set((typeof change === 'function' ? produce(change as (draft: unknown) => unknown) : change) as T, replace, action)
    store.setState = write as typeof store.setState
    return creator(write as DraftSet<T>, get, store as never)
  }
}
