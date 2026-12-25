import { createElement, useMemo, useSyncExternalStore, type ComponentType, type ReactNode } from 'react'
import { usePlace } from './core.js'
import { RouterContext, routerOf, type PagesRouter, type Query } from './router.js'

declare const __TX_BROWSER__: boolean
// biome-ignore lint/suspicious/noExplicitAny: each page has its own props.
type AnyPage = ComponentType<any>
export interface AppProps<P = Record<string, unknown>> {
  Component: AnyPage
  pageProps: P
  router: PagesRouter
}
export interface PagesOptions {
  /** Component around every page. It keeps its state when the page changes. */
  App?: ComponentType<AppProps<never>> | undefined
  /** Code of each page: { '/blog/[slug]': () => import('./blog.js') }. Only the browser uses it. */
  pages: Record<string, () => Promise<{ default: AnyPage }>>
}
/** What servePage() sends. */
export interface PageState {
  page: string
  props: Record<string, unknown>
  /** The page knows the query on the server. */
  live?: boolean
  preview?: boolean
}
export const registry: Map<string, AnyPage> = (() => {
  const slot = Symbol.for('tessurix.pages')
  const found = Reflect.get(globalThis, slot) as Map<string, AnyPage> | undefined
  if (found) return found
  const created = new Map<string, AnyPage>()
  Reflect.set(globalThis, slot, created)
  return created
})()
const Plain = ({ Component, pageProps }: AppProps) => createElement(Component, pageProps)
const later = () => () => {}
const listen = (notify: () => void) => {
  addEventListener('hashchange', notify)
  document.addEventListener('tessurix:navigated', notify)
  return () => {
    removeEventListener('hashchange', notify)
    document.removeEventListener('tessurix:navigated', notify)
  }
}
/** One application of React for every page, as in a folder pages/ with _app. */
export function pagesApp({ App = Plain as ComponentType<AppProps<never>>, pages }: PagesOptions): { Pages: ComponentType<PageState>; prepare(state: PageState): Promise<void> } {
  function Pages({ page, props, live = false, preview = false }: PageState): ReactNode {
    const [path, search, params] = usePlace()
    const started = useSyncExternalStore(later, () => true, () => false)
    const hash = useSyncExternalStore(listen, () => location.hash, () => '')
    const router = useMemo(
      () => routerOf({ page, path, search, hash, params: params as Query, ready: started || live, preview }),
      [page, path, search, hash, params, started, live, preview],
    )
    const Component = registry.get(page)
    if (!Component) throw Error('Unknown page: ' + page)
    return createElement(RouterContext.Provider, { value: router }, createElement(App as ComponentType<AppProps>, { ...(props.app as object), Component, pageProps: props.pageProps as Record<string, unknown>, router }))
  }
  return {
    Pages,
    async prepare({ page }) {
      if (!__TX_BROWSER__ || registry.has(page)) return
      const load = pages[page]
      if (!load) throw Error('Unknown page: ' + page)
      registry.set(page, (await load()).default)
    },
  }
}
