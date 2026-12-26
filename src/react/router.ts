import { createContext, createElement, useContext, type ComponentType } from 'react'
import { basePath, getDomains, getLocales, localeAt, localeOf, navigate, pageUrl, prefetch, withoutLocale, type PrefetchOptions } from '../runtime.js'
import { addressOf, match, type Query, type Url } from './address.js'

export type { Address, Query, Url } from './address.js'
export { addressOf } from './address.js'

export interface RouterOptions {
  /** Changes the address without asking the server for the page again. */
  shallow?: boolean | undefined
  /** false keeps the scroll where it is. */
  scroll?: boolean | undefined
  locale?: string | false | undefined
}
export interface RouterEvents {
  routeChangeStart: [url: string, about: { shallow: boolean }]
  beforeHistoryChange: [url: string, about: { shallow: boolean }]
  routeChangeComplete: [url: string, about: { shallow: boolean }]
  routeChangeError: [error: Error & { cancelled: boolean }, url: string, about: { shallow: boolean }]
  hashChangeStart: [url: string, about: { shallow: boolean }]
  hashChangeComplete: [url: string, about: { shallow: boolean }]
}
export interface HistoryState {
  url: string
  as: string
  options: RouterOptions
}
/** What the page is: [page, path, search, hash, whether the address is complete]. */
export interface Shown {
  page: string
  path: string
  search: string
  hash: string
  params: Query
  ready: boolean
  preview: boolean
}

type Handler<K extends keyof RouterEvents> = (...args: RouterEvents[K]) => void
const handlers = new Map<string, Set<(...args: never[]) => void>>()
const events = {
  on<K extends keyof RouterEvents>(name: K, run: Handler<K>): void {
    handlers.set(name, (handlers.get(name) ?? new Set()).add(run as never))
  },
  off<K extends keyof RouterEvents>(name: K, run: Handler<K>): void {
    handlers.get(name)?.delete(run as never)
  },
  emit<K extends keyof RouterEvents>(name: K, ...args: RouterEvents[K]): void {
    for (const run of [...(handlers.get(name) ?? [])]) (run as unknown as Handler<K>)(...args)
  },
}
type Pop = (state: HistoryState) => boolean
let onPop: Pop | undefined
let going: string | undefined
if (typeof document !== 'undefined') {
  const text = (url: URL) => url.pathname + url.search + url.hash
  let hash = false
  document.addEventListener('tessurix:route', (event) => {
    const { phase, url, shallow = false, cancelled = false, error } = (event as CustomEvent<{ phase: string; url: URL; shallow?: boolean; cancelled?: boolean; error?: unknown }>).detail
    const to = text(url)
    if (phase === 'start') {
      // The browser also tells about a new #part of the same page.
      hash = !shallow && !!url.hash && url.pathname + url.search === last
      if (hash) return
      going = to
      events.emit('routeChangeStart', to, { shallow })
    } else if (phase === 'history') {
      if (!hash) events.emit('beforeHistoryChange', to, { shallow })
    } else if (phase === 'error' && going) {
      going = undefined
      const failure = Object.assign(cancelled ? Error('Route Cancelled') : error instanceof Error ? error : Error('Failed to load ' + to), { cancelled })
      events.emit('routeChangeError', failure, to, { shallow })
    }
  })
  let last = location.pathname + location.search
  document.addEventListener('tessurix:navigated', (event) => {
    const { shallow = false } = (event as CustomEvent<{ shallow?: boolean }>).detail
    last = location.pathname + location.search
    const to = going
    going = undefined
    if (to !== undefined) events.emit('routeChangeComplete', to, { shallow })
  })
  addEventListener('hashchange', (event) => {
    const [from, to] = [new URL(event.oldURL), new URL(event.newURL)]
    if (from.pathname + from.search !== to.pathname + to.search) return
    events.emit('hashChangeStart', text(to), { shallow: false })
    events.emit('hashChangeComplete', text(to), { shallow: false })
  })
  document.addEventListener('tessurix:pop', (event) => {
    const { url } = (event as CustomEvent<{ url: URL }>).detail
    if (onPop?.({ url: text(url), as: text(url), options: {} }) === false) event.preventDefault()
  })
}
/** Resolves when the page is open, with false when it could not be. */
function go(url: Url, as: Url | undefined, { shallow, scroll = true, locale }: RouterOptions = {}, replace = false): Promise<boolean> {
  const path = addressOf(as ?? url, latest?.asPath)
  return new Promise((done) => {
    const end = (result: boolean) => () => {
      events.off('routeChangeComplete', yes)
      events.off('routeChangeError', no)
      document.removeEventListener('tessurix:navigated', yes)
      done(result)
    }
    const yes = end(true)
    const no = end(false)
    const now = new URL(pageUrl(path), location.href)
    // Only another page accepts it.
    const same = now.pathname === location.pathname || (!!latest && !!match(latest.pathname, withoutLocale(path.replace(/[?#].*$/s, ''))))
    navigate(path, { replace, scroll, locale, shallow: shallow && same })
    events.on('routeChangeComplete', yes)
    events.on('routeChangeError', no)
    document.addEventListener('tessurix:navigated', yes)
    if (shallow && same) yes()
  })
}
export interface PagesRouter {
  /** The file of the page: /blog/[slug]. */
  pathname: string
  /** Same as pathname. */
  route: string
  /** Parameters of the page and of the query. Stored pages start without the query. */
  query: Query
  /** The address that the browser shows, without basePath and language. */
  asPath: string
  basePath: string
  locale?: string
  locales?: readonly string[]
  defaultLocale?: string
  /** domains of i18n. */
  domainLocales?: readonly { domain: string; defaultLocale: string; locales?: readonly string[]; http?: true }[]
  /** The browser is in one of these domains. */
  isLocaleDomain: boolean
  /** Always false: the server waits for the page. */
  isFallback: boolean
  /** false while the query of a stored page is not known. */
  isReady: boolean
  isPreview: boolean
  push(url: Url, as?: Url, options?: RouterOptions): Promise<boolean>
  replace(url: Url, as?: Url, options?: RouterOptions): Promise<boolean>
  prefetch(url: string, as?: Url, options?: { locale?: string | false | undefined } & PrefetchOptions): Promise<void>
  back(): void
  forward(): void
  reload(): void
  beforePopState(run: Pop): void
  events: typeof events
}
const methods = {
  push: (url: Url, as?: Url, options?: RouterOptions) => go(url, as, options),
  replace: (url: Url, as?: Url, options?: RouterOptions) => go(url, as, options, true),
  prefetch: async (url: string, as?: Url, options?: { locale?: string | false | undefined } & PrefetchOptions) => prefetch(addressOf(as ?? url, latest?.asPath), options),
  back: () => history.back(),
  forward: () => history.forward(),
  reload: () => location.reload(),
  beforePopState(run: Pop) {
    onPop = run
  },
  events,
}
let latest: PagesRouter | undefined
export function routerOf({ page, path, search, hash, params, ready, preview }: Shown): PagesRouter {
  const own = withoutLocale(path)
  const query: Query = {}
  const list = new URLSearchParams(search)
  for (const name of new Set(list.keys())) {
    const values = list.getAll(name)
    query[name] = values.length > 1 ? values : values[0]
  }
  const locales = getLocales()
  const domainLocales = getDomains()
  const router: PagesRouter = {
    ...methods,
    pathname: page,
    route: page,
    // The address may have changed without another page.
    query: { ...query, ...(match(page, own) ?? params) },
    asPath: own + (list.size ? search.replace(/^\??/, '?') : '') + hash,
    basePath,
    isFallback: false,
    isReady: ready,
    isPreview: preview,
    isLocaleDomain: ready && typeof location !== 'undefined' && domainLocales.some(({ domain }) => domain === location.host),
    ...(domainLocales.length && { domainLocales }),
    ...(locales.length && { locale: localeAt([path, search, params]), locales, defaultLocale: localeOf('/') }),
  }
  if (typeof document !== 'undefined') latest = router
  return router
}
export const RouterContext: React.Context<PagesRouter | null> = /* @__PURE__ */ createContext<PagesRouter | null>(null)
/** Router of the applications that pagesApp() draws. */
export function useRouter(): PagesRouter {
  const router = useContext(RouterContext)
  if (!router) throw Error('useRouter() of @tessurix/react/router needs pagesApp(). In other components, use @tessurix/react/navigation')
  return router
}
export interface WithRouterProps {
  router: PagesRouter
}
export function withRouter<P extends WithRouterProps>(View: ComponentType<P>): ComponentType<Omit<P, 'router'>> {
  const Routed = (props: Omit<P, 'router'>) => createElement(View, { ...props, router: useRouter() } as P)
  Routed.displayName = 'withRouter(' + (View.displayName ?? View.name) + ')'
  return Routed
}
/** The same router outside of components, only in the browser. */
export const Router: PagesRouter = /* @__PURE__ */ new Proxy(methods as unknown as PagesRouter, {
  get: (target, name) => Reflect.get(target, name) ?? (latest && Reflect.get(latest, name)),
})
export default Router
