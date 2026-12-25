import { Suspense, createElement, lazy, useSyncExternalStore, type ComponentType, type ReactNode } from 'react'

type Module<P> = ComponentType<P> | { default: ComponentType<P> }
export interface DynamicOptions {
  /** false draws the component only in the browser. The server sends loading. */
  ssr?: boolean | undefined
  /** Shown until the code arrives. */
  loading?: (() => ReactNode) | undefined
}
const never = () => () => {}
/** Component of React whose code is loaded when it is first shown. Call it outside of components. */
export function dynamic<P extends object>(load: () => Promise<Module<P>>, { ssr = true, loading }: DynamicOptions = {}): ComponentType<P> {
  type Props = { [key: string]: unknown }
  const find = async () => {
    const found = await load()
    return (typeof found === 'object' && 'default' in found ? found.default : found) as ComponentType<Props>
  }
  const Lazy = lazy(async () => ({ default: await find() }))
  let ready: ComponentType<Props> | undefined
  let failure: unknown
  const server = typeof document === 'undefined'
  if (server && ssr) {
    // The page waits for these before it is drawn.
    const slot = Symbol.for('tessurix.loading')
    const waiting: Set<Promise<void>> = Reflect.get(globalThis, slot) ?? new Set()
    Reflect.set(globalThis, slot, waiting)
    const job = find()
      .then(
        (view) => {
          ready = view
        },
        (error) => {
          failure = error
        },
      )
      .finally(() => waiting.delete(job))
    waiting.add(job)
  }
  return function Dynamic(props: P) {
    // The first render of the browser is the same as the one of the server.
    const shown = useSyncExternalStore(never, () => true, () => ssr)
    const fallback = loading?.() ?? null
    if (!shown) return fallback
    if (server && !ready) throw failure ?? Error('Call dynamic() outside of components')
    return createElement(Suspense, { fallback }, createElement(server ? ready! : Lazy, props as Props))
  }
}
export default dynamic
