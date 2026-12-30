/** `@tanstack/react-store`: `const name = useSelector(store, (state) => state.name)`. The component draws again only when that part changes. */
import { createContext, createElement as h, type PropsWithChildren, type ReactElement, useCallback, useContext, useDebugValue, useLayoutEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react'
import { type Atom, type AtomOptions, createAtom, createStore, type ReadonlyAtom, type ReadonlyStore, type Store, type StoreActionMap, type StoreActionsFactory } from '../../small/tanstack-store.js'

export * from '../../small/tanstack-store.js'

// biome-ignore lint/suspicious/noExplicitAny: the values are of any type
type Any = any
type NonFunction<T> = T extends (...args: Any[]) => Any ? never : T
type SelectionSource<T> = { get: () => T; subscribe: (listener: (value: T) => void) => { unsubscribe: () => void } }
export interface UseSelectorOptions<TSelected> {
  compare?: (a: TSelected, b: TSelected) => boolean
}
const whole = (state: Any) => state
const same = (a: unknown, b: unknown) => a === b

export function useSelector<TSource, TSelected = NoInfer<TSource>>(source: SelectionSource<TSource>, selector: (snapshot: TSource) => TSelected = whole, options?: UseSelectorOptions<TSelected>): TSelected {
  const compare = options?.compare ?? same
  // The part that is on the screen: an equal one keeps it.
  const shown = useRef<{ value: TSelected } | undefined>(undefined)
  const read = useMemo(() => {
    let last: { state: TSource; value: TSelected } | undefined
    return () => {
      const state = source.get()
      if (last && Object.is(last.state, state)) return last.value
      const value = selector(state)
      const old = [shown.current, last].find((one) => one && compare(one.value, value))
      last = { state, value: old ? old.value : value }
      return last.value
    }
  }, [source, selector, compare])
  const subscribe = useCallback((listener: () => void) => source.subscribe(listener).unsubscribe, [source])
  const value = useSyncExternalStore(subscribe, read, read)
  useLayoutEffect(() => {
    shown.current = { value }
  }, [value])
  useDebugValue(value)
  return value
}
/** The older name of useSelector. */
export const useStore = <TSource, TSelected = NoInfer<TSource>>(source: SelectionSource<TSource>, selector?: (snapshot: TSource) => TSelected, compare?: (a: TSelected, b: TSelected) => boolean): TSelected =>
  useSelector(source, selector, compare && { compare })
export function useAtom<TValue>(atom: Atom<TValue>, options?: UseSelectorOptions<TValue>): [TValue, Atom<TValue>['set']] {
  return [useSelector(atom, undefined, options), atom.set]
}
export function _useStore<TState, TActions extends StoreActionMap, TSelected = NoInfer<TState>>(
  store: Store<TState, TActions>,
  selector: (state: NoInfer<TState>) => TSelected,
  options?: UseSelectorOptions<TSelected>,
): [TSelected, [TActions] extends [never] ? Store<TState>['setState'] : TActions] {
  return [useSelector(store, selector, options), (store.actions ?? store.setState) as Any]
}
/** One for each time that the component is mounted. */
export function useCreateAtom<T>(getValue: (prev?: NoInfer<T>) => T, options?: AtomOptions<T>): ReadonlyAtom<T>
export function useCreateAtom<T>(initialValue: T, options?: AtomOptions<T>): Atom<T>
export function useCreateAtom(valueOrFn: Any, options?: Any): Any {
  return useState(() => createAtom(valueOrFn, options))[0]
}
export function useCreateStore<T>(getValue: (prev?: NoInfer<T>) => T): ReadonlyStore<T>
export function useCreateStore<T>(initialValue: T): Store<T>
export function useCreateStore<T, TActions extends StoreActionMap>(initialValue: NonFunction<T>, actions: StoreActionsFactory<T, TActions>): Store<T, TActions>
export function useCreateStore(valueOrFn: Any, actions?: Any): Any {
  return useState(() => createStore(valueOrFn, actions))[0]
}
export function createStoreContext<TValue extends object>(): { StoreProvider: (props: { value: TValue } & PropsWithChildren) => ReactElement; useStoreContext: () => TValue } {
  const Context = createContext<TValue | null>(null)
  Context.displayName = 'StoreContext'
  return {
    StoreProvider: ({ children, value }) => h(Context.Provider, { value }, children),
    useStoreContext() {
      const value = useContext(Context)
      if (value === null) throw new Error('Missing StoreProvider for StoreContext')
      return value
    },
  }
}
