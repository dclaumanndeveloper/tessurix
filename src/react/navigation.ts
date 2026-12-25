import { useMemo } from 'react'
import { navigate, type Route } from '../runtime.js'
import { usePlace } from './core.js'

/** Path of the page. On the server and after each navigation it is the address of the browser. */
export const usePathname = (): string => usePlace()[0]
/** Query of the page, only for reading. Stored pages start without it. */
export function useSearchParams(): URLSearchParams {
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
const router = {
  push: <T extends string>(href: Route<T>, options?: { scroll?: boolean }) => navigate(href, options),
  replace: <T extends string>(href: Route<T>, options?: { scroll?: boolean }) => navigate(href, { ...options, replace: true }),
  /** Loads the data of the current page again. */
  refresh: () => navigate(),
  back: () => history.back(),
  forward: () => history.forward(),
  /** Links load the next page by themselves. */
  prefetch: <T extends string>(_href: Route<T>) => {},
}
export const useRouter = (): typeof router => router
