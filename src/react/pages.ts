import { Component as ReactPart, createElement, useMemo, useSyncExternalStore, type ComponentType, type ReactNode } from 'react'
import { usePlace } from './core.js'
import { RouterContext, routerOf, type PagesRouter, type Query } from './router.js'

declare const __TX_BROWSER__: boolean
// biome-ignore lint/suspicious/noExplicitAny: each page has its own props.
type AnyPage = ComponentType<any>
// biome-ignore lint/suspicious/noExplicitAny: each page has its own props.
export interface AppProps<P = any> {
  Component: AnyPage
  pageProps: P
  router: PagesRouter
}
export interface PagesOptions {
  /** Component around every page. It keeps its state when the page changes. */
  App?: AnyPage | undefined
  /** Drawn before the App in every page, such as a Head with what is common to all. */
  Common?: ComponentType | undefined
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
// Each page of the server has its own copy of React, whose hooks work only in the components of that copy.
export const registry: Map<string, AnyPage> = (() => {
  const slot = Symbol.for('tessurix.pages')
  const all = (Reflect.get(globalThis, slot) as WeakMap<object, Map<string, AnyPage>> | undefined) ?? new WeakMap()
  Reflect.set(globalThis, slot, all)
  const found = all.get(createElement) ?? new Map<string, AnyPage>()
  all.set(createElement, found)
  return found
})()
const Plain = ({ Component, pageProps }: AppProps) => createElement(Component, pageProps)
interface AppContextLike {
  Component: AnyPage & { getInitialProps?: (context: never) => unknown }
  ctx: unknown
}
/** Base of an App written as a class. */
export class App<P = object, S = object> extends ReactPart<P & AppProps, S> {
  static async getInitialProps({ Component, ctx }: AppContextLike): Promise<{ pageProps: object }> {
    return { pageProps: ((await Component.getInitialProps?.(ctx as never)) as object | undefined) ?? {} }
  }
  override render(): ReactNode {
    return createElement(Plain, this.props)
  }
}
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
export function pagesApp({ App = Plain, Common, pages }: PagesOptions): { Pages: ComponentType<PageState>; prepare(state: PageState): Promise<void> } {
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
    return createElement(RouterContext.Provider, { value: router }, Common && createElement(Common), createElement(App as ComponentType<AppProps>, { ...(props.app as object), Component, pageProps: props.pageProps as Record<string, unknown>, router }))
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
