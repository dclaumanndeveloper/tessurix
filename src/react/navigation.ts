import { useMemo } from 'react'
import { navigate } from '../runtime.js'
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
const router = {
  push: (href: string, _options?: { scroll?: boolean }) => navigate(href),
  replace: (href: string, _options?: { scroll?: boolean }) => navigate(href, { replace: true }),
  /** Loads the data of the current page again. */
  refresh: () => navigate(),
  back: () => history.back(),
  forward: () => history.forward(),
  /** Links load the next page by themselves. */
  prefetch: (_href: string) => {},
}
export const useRouter = (): typeof router => router
