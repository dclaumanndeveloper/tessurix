/** The hooks of the package jotai: `const [count, setCount] = useAtom(countAtom)`. The atoms are in `@tessurix/runtime/small/jotai`. */
import { createContext, createElement, type FunctionComponent, type ReactElement, type ReactNode, use, useCallback, useContext, useDebugValue, useEffect, useReducer, useRef, useSyncExternalStore } from 'react'
import { type Atom, createStore, type ExtractAtomArgs, type ExtractAtomResult, type ExtractAtomValue, getDefaultStore, isPromiseLike, onAbort, type PrimitiveAtom, type SetStateAction, type Store, type WritableAtom } from '../../small/jotai.js'

export { atom, createStore, getDefaultStore } from '../../small/jotai.js'
export type { Atom, ExtractAtomArgs, ExtractAtomResult, ExtractAtomValue, Getter, PrimitiveAtom, SetStateAction, Setter, Store, WritableAtom } from '../../small/jotai.js'

// biome-ignore lint/suspicious/noExplicitAny: the values are of any type
type Any = any
type StoreOptions = { store?: Store }
type ValueOptions = StoreOptions & { delay?: number; unstable_promiseStatus?: boolean }
type SetAtom<Args extends unknown[], Result> = (...args: Args) => Result

const Context = /* @__PURE__ */ createContext<Store | undefined>(undefined)
export function useStore(options?: StoreOptions): Store {
  const store = useContext(Context)
  return options?.store || store || getDefaultStore()
}
/** The atoms in it have their own values. */
export function Provider({ children, store }: { children?: ReactNode; store?: Store }): ReactElement<{ value: Store | undefined }, FunctionComponent<{ value: Store }>> {
  const own = useRef<Store | null>(null)
  if (!store) own.current ??= createStore()
  return createElement(Context.Provider, { value: store ?? (own.current as Store) }, children) as Any
}

const lasting = /* @__PURE__ */ new WeakMap<PromiseLike<Any>, Promise<Any>>()
/** A promise that goes on with the next one when the atom changes before it ends, so that the page waits only once. */
function lastingOf(store: Store, promise: PromiseLike<Any>, read: () => Any): Promise<Any> {
  const found = lasting.get(promise)
  if (found) return found
  let resolve: (value: Any) => void = () => {}
  let reject: (error: unknown) => void = () => {}
  const result = new Promise<Any>((done, fail) => {
    resolve = done
    reject = fail
  })
  let current = promise
  const follow = (one: PromiseLike<Any>) => {
    current = one
    lasting.set(one, result)
    one.then(
      (value) => current === one && resolve(value),
      (error) => current === one && reject(error),
    )
    onAbort(store, one, () => {
      try {
        const value = read()
        if (isPromiseLike(value)) follow(value)
        else resolve(value)
      } catch (error) {
        reject(error)
      }
    })
  }
  follow(promise)
  return result
}

type Kept = [value: Any, store: Store, atom: Atom<Any>, subscribe: (call: () => void) => () => void]
function keep(store: Store, atom: Atom<Any>, value: Any): Kept {
  let changed = false
  return [
    value,
    store,
    atom,
    (call) => {
      const listen = () => {
        changed = true
        call()
      }
      const stop = store.sub(atom, listen)
      let isOld = true
      try {
        isOld = changed || !Object.is(value, store.get(atom))
      } catch {
        // The next render shows the error.
      }
      if (isOld) listen()
      return stop
    },
  ]
}
/** The value as it is, also when it is a promise. */
export function useAtomValueRaw<Value>(atom: Atom<Value>, options?: StoreOptions): Value
export function useAtomValueRaw<AtomType extends Atom<unknown>>(atom: AtomType, options?: StoreOptions): ExtractAtomValue<AtomType>
export function useAtomValueRaw(atom: Atom<Any>, options?: StoreOptions): Any {
  const store = useStore(options)
  const [kept, update] = useReducer(
    (old: Kept): Kept => {
      const value = store.get(atom)
      if (old[1] !== store || old[2] !== atom) return keep(store, atom, value)
      return Object.is(old[0], value) ? old : [value, store, atom, old[3]]
    },
    undefined,
    () => keep(store, atom, store.get(atom)),
  )
  let [value, ofStore, ofAtom, subscribe] = kept
  if (ofStore !== store || ofAtom !== atom) {
    update()
    value = store.get(atom)
  }
  useEffect(() => subscribe(update), [subscribe])
  useDebugValue(value)
  return isPromiseLike(value) ? lastingOf(store, value, () => store.get(atom)) : value
}
/** The same with `useSyncExternalStore`, for code that needs every component to see the change at once. */
export function useAtomValueRawSync<Value>(atom: Atom<Value>, options?: StoreOptions): Value
export function useAtomValueRawSync<AtomType extends Atom<unknown>>(atom: AtomType, options?: StoreOptions): ExtractAtomValue<AtomType>
export function useAtomValueRawSync(atom: Atom<Any>, options?: StoreOptions): Any {
  const store = useStore(options)
  const read = useCallback(() => {
    const value = store.get(atom)
    return isPromiseLike(value) ? lastingOf(store, value, () => store.get(atom)) : value
  }, [store, atom])
  const value = useSyncExternalStore(
    useCallback((call: () => void) => store.sub(atom, call), [store, atom]),
    read,
    read,
  )
  useDebugValue(value)
  return value
}
/** The value. The component waits for a promise in `Suspense`. */
export function useAtomValue<Value>(atom: Atom<Value>, options?: ValueOptions): Awaited<Value>
export function useAtomValue<AtomType extends Atom<unknown>>(atom: AtomType, options?: ValueOptions): Awaited<ExtractAtomValue<AtomType>>
export function useAtomValue(atom: Atom<Any>, options?: ValueOptions): Any {
  const value = useAtomValueRaw(atom, options)
  return isPromiseLike(value) ? use(value as Promise<Any>) : value
}
export function useSetAtom<Value, Args extends unknown[], Result>(atom: WritableAtom<Value, Args, Result>, options?: StoreOptions): SetAtom<Args, Result>
export function useSetAtom<AtomType extends WritableAtom<Any, Any[], Any>>(atom: AtomType, options?: StoreOptions): SetAtom<ExtractAtomArgs<AtomType>, ExtractAtomResult<AtomType>>
export function useSetAtom(atom: WritableAtom<Any, Any[], Any>, options?: StoreOptions): Any {
  const store = useStore(options)
  return useCallback(
    (...args: Any[]) => {
      if (!('write' in atom)) throw new Error('not writable atom')
      return store.set(atom, ...args)
    },
    [store, atom],
  )
}
/** The value and the function that changes it. */
export function useAtom<Value, Args extends unknown[], Result>(atom: WritableAtom<Value, Args, Result>, options?: ValueOptions): [Awaited<Value>, SetAtom<Args, Result>]
export function useAtom<Value>(atom: PrimitiveAtom<Value>, options?: ValueOptions): [Awaited<Value>, SetAtom<[SetStateAction<Value>], void>]
export function useAtom<Value>(atom: Atom<Value>, options?: ValueOptions): [Awaited<Value>, never]
export function useAtom<AtomType extends WritableAtom<Any, Any[], Any>>(atom: AtomType, options?: ValueOptions): [Awaited<ExtractAtomValue<AtomType>>, SetAtom<ExtractAtomArgs<AtomType>, ExtractAtomResult<AtomType>>]
export function useAtom<AtomType extends Atom<unknown>>(atom: AtomType, options?: ValueOptions): [Awaited<ExtractAtomValue<AtomType>>, never]
export function useAtom(atom: Any, options?: ValueOptions): Any {
  return [useAtomValue(atom, options), useSetAtom(atom, options)]
}
