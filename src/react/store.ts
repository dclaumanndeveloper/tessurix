import { useDebugValue, useRef, useSyncExternalStore } from 'react'
import { type Creator, createStore, type ExtractState, shallow, type Store, type StoreApi } from '../store.js'

export { combine, type Creator, createJSONStorage, createStore, devtools, type DevtoolsOptions, type ExtractState, persist, type PersistApi, type PersistOptions, type PersistStorage, redux, type SetState, shallow, type StateCreator, type StateStorage, type StorageValue, type Store, type StoreApi, subscribeWithSelector } from '../store.js'

type Readable = Pick<StoreApi<unknown>, 'getState' | 'getInitialState' | 'subscribe'>
// biome-ignore lint/complexity/noBannedTypes: nothing was added to the store
type Nothing = {}
export type UseBoundStore<S> = { (): ExtractState<S>; <U>(select: (state: ExtractState<S>) => U): U } & S

/** The state, or the part that select() returns. The component draws again when that part changes. */
export function useStore<S extends Readable>(store: S): ExtractState<S>
export function useStore<S extends Readable, U>(store: S, select: (state: ExtractState<S>) => U): U
export function useStore(store: Readable, select: (state: never) => unknown = (state) => state): unknown {
  const part = useSyncExternalStore(
    store.subscribe,
    () => select(store.getState() as never),
    () => select(store.getInitialState() as never),
  )
  useDebugValue(part)
  return part
}
interface Create {
  <T, X = Nothing>(creator: Creator<T, X>): UseBoundStore<Store<T, X>>
  <T>(): <X = Nothing>(creator: Creator<T, X>) => UseBoundStore<Store<T, X>>
}
const make = (creator: Creator<unknown>) => {
  const store = createStore(creator)
  return Object.assign((select?: (state: unknown) => unknown) => (select ? useStore(store, select) : useStore(store)), store)
}
/** A store that is also a hook: const quantos = useLoja((loja) => loja.itens.length). */
export const create = ((creator?: Creator<unknown>) => (creator ? make(creator) : make)) as Create
/** For a part that is a new list or object each time: useLoja(useShallow((loja) => [loja.a, loja.b])). */
export function useShallow<S, U>(select: (state: S) => U): (state: S) => U {
  const last = useRef<U>(undefined)
  return (state) => {
    const next = select(state)
    return shallow(last.current, next) ? last.current! : (last.current = next)
  }
}
