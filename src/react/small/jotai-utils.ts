/** The hooks of `jotai/utils`. The atoms of the same package are in `@tessurix/runtime/small/jotai-utils`. */
import { useCallback, useMemo } from 'react'
import { atom, type Getter, type PrimitiveAtom, type Setter, type Store, type WritableAtom } from '../../small/jotai.js'
import { RESET } from '../../small/jotai-utils.js'
import { useAtom, useSetAtom, useStore } from './jotai.js'

export * from '../../small/jotai-utils.js'

// biome-ignore lint/suspicious/noExplicitAny: the values are of any type
type Any = any
type Options = { store?: Store }
type AnyWritable = WritableAtom<Any, Any[], Any>
type Pairs<T> = {
  [K in keyof T]: T[K] extends readonly [infer A, ...infer Rest] ? (A extends WritableAtom<Any, infer Args, Any> ? (Rest extends Args ? readonly [A, ...Rest] : never) : T[K]) : never
}

export function useResetAtom<T>(anAtom: WritableAtom<Any, [typeof RESET], T>, options?: Options): () => T {
  const set = useSetAtom(anAtom, options)
  return useCallback(() => set(RESET), [set])
}
/** A function that reads and changes atoms, without a new render of the component. */
export function useAtomCallback<Result, Args extends unknown[]>(callback: (get: Getter, set: Setter, ...args: Args) => Result, options?: Options): (...args: Args) => Result {
  const own = useMemo(() => atom(null, (get, set, ...args: Args) => callback(get, set, ...args)), [callback])
  return useSetAtom(own, options)
}
/** @deprecated In jotai until version 2. */
export function useReducerAtom<Value, Action>(anAtom: PrimitiveAtom<Value>, reducer: (value: Value, action?: Action) => Value, options?: Options): [Awaited<Value>, (action?: Action) => void]
export function useReducerAtom<Value, Action>(anAtom: PrimitiveAtom<Value>, reducer: (value: Value, action: Action) => Value, options?: Options): [Awaited<Value>, (action: Action) => void]
export function useReducerAtom(anAtom: PrimitiveAtom<Any>, reducer: Any, options?: Options): Any {
  const [value, set] = useAtom(anAtom, options)
  return [value, useCallback((action: Any) => set((old: Any) => reducer(old, action)), [set, reducer])]
}

const filled = /* @__PURE__ */ new WeakMap<Store, WeakSet<object>>()
/** The first values of the atoms, usually from the server. Each atom is filled once in a store. */
export function useHydrateAtoms<T extends (readonly [AnyWritable, ...unknown[]])[]>(values: Pairs<T>, options?: Options & { dangerouslyForceHydrate?: boolean }): void
export function useHydrateAtoms<T extends Map<AnyWritable, unknown>>(values: T, options?: Options & { dangerouslyForceHydrate?: boolean }): void
export function useHydrateAtoms<T extends Iterable<readonly [AnyWritable, ...unknown[]]>>(values: Pairs<T>, options?: Options & { dangerouslyForceHydrate?: boolean }): void
export function useHydrateAtoms(values: Any, options?: Options & { dangerouslyForceHydrate?: boolean }): void {
  const store = useStore(options)
  const seen = filled.get(store) ?? new WeakSet<object>()
  filled.set(store, seen)
  for (const [one, ...args] of values as Iterable<[AnyWritable, ...Any[]]>) {
    if (seen.has(one) && !options?.dangerouslyForceHydrate) continue
    seen.add(one)
    store.set(one, ...args)
  }
}
