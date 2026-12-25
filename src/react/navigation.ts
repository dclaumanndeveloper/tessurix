import { type ReactNode, useMemo, useSyncExternalStore } from 'react'
import { asksRequest, localeAt, navigate, prefetch, type PrefetchOptions, type Route } from '../runtime.js'
import { usePlace, useVisit } from './core.js'

/** Path of the page. On the server and after each navigation it is the address of the browser. */
export const usePathname = (): string => usePlace()[0]
/** Language of the page, with i18n. */
export const useLocale = (): string => localeAt(usePlace())
/** Query of the page, only for reading. Stored pages start without it. */
export function useSearchParams(): URLSearchParams {
  asksRequest('useSearchParams()')
  const search = usePlace()[1]
  return useMemo(() => new URLSearchParams(search), [search])
}
/** Dynamic segments of the page. */
export function useParams<T extends Record<string, string | string[] | undefined>>(): T {
  return usePlace()[2] as T
}
/** In a component of a layout: the active parts of the address below it, with the groups. region: name of a _slot. */
export function useSelectedLayoutSegments(region?: string): string[] {
  const [, , , segments, regions] = usePlace()
  return region === undefined ? segments : (regions[region] ?? [])
}
/** The first of those parts, or null. */
export const useSelectedLayoutSegment = (region?: string): string | null => useSelectedLayoutSegments(region)[0] ?? null
const connection = (notify: () => void) => {
  document.addEventListener('tessurix:connection', notify)
  return () => document.removeEventListener('tessurix:connection', notify)
}
const isOffline = () => !!(Reflect.get(globalThis, Symbol.for('tessurix.connection')) as { offline: boolean } | undefined)?.offline
/** True while the server cannot be reached. Pages asked meanwhile, and forms, wait for the connection. */
export const useOffline = (): boolean => useSyncExternalStore(connection, isOffline, () => false)
interface Options {
  scroll?: boolean
  /** With viewTransitions: names for the CSS, in :active-view-transition-type(name). */
  transitionTypes?: readonly string[]
  /** With i18n: another language, or false for the address as it is written. */
  locale?: string | false | undefined
}
/** For libraries that write CSS in JavaScript. The callback runs on the server, after the components are drawn. */
export function useServerInsertedHTML(callback: () => ReactNode): void {
  const list = Reflect.get(globalThis, Symbol.for('tessurix.inserted')) as (() => ReactNode)[] | undefined
  if (typeof document === 'undefined') list?.push(callback)
}
const router = {
  push: <T extends string>(href: Route<T>, options?: Options) => navigate(href, options),
  replace: <T extends string>(href: Route<T>, options?: Options) => navigate(href, { ...options, replace: true }),
  /** Loads the data of the current page again. */
  refresh: () => navigate(),
  back: () => history.back(),
  forward: () => history.forward(),
  /** Prepares a page before the visitor asks for it. kind: 'full' also brings the data of the visitor. */
  prefetch: <T extends string>(href: Route<T>, options?: PrefetchOptions) => prefetch(href, options),
}
/** bfcacheId: changes each time the page opens, and stays the same with back and forward. As a key, it starts a component again. */
export function useRouter(): typeof router & { bfcacheId: string } {
  const bfcacheId = useVisit()
  return useMemo(() => ({ ...router, bfcacheId }), [bfcacheId])
}
