import { createContext, createElement, useContext, type ComponentType } from 'react'
import { basePath, getLocales, localeAt, navigate, pageUrl, prefetch, withoutLocale, type PrefetchOptions } from '../runtime.js'

type Value = string | number | boolean | null | undefined
export interface Address {
  protocol?: string | null | undefined
  host?: string | null | undefined
  hostname?: string | null | undefined
  port?: string | number | null | undefined
  pathname?: string | null | undefined
  query?: string | { [name: string]: Value | readonly Value[] } | null | undefined
  search?: string | null | undefined
  hash?: string | null | undefined
}
export type Url = string | Address
export interface RouterOptions {
  /** Changes the address without asking the server for the page again. */
  shallow?: boolean | undefined
  /** false keeps the scroll where it is. */
  scroll?: boolean | undefined
  locale?: string | false | undefined
}
export type Query = Record<string, string | string[] | undefined>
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

const parameter = /^\[(\[?)(\.\.\.)?([^[\]]+)\]\]?$/
/** Parameters of an address in a page such as /blog/[slug]. */
function match(page: string, path: string): Query | undefined {
  const found: Query = {}
  const parts = path.split('/').filter(Boolean)
  const names = page.split('/').filter(Boolean)
  for (const [i, name] of names.entries()) {
    const [, , many, key] = parameter.exec(name) ?? []
    if (key && many) {
      const rest = parts.slice(i).map(decode)
      if (rest.length) found[key] = rest
      return found
    }
    const part = parts[i]
    if (part === undefined) return
    if (key) found[key] = decode(part)
    else if (name !== part && name !== decode(part)) return
  }
  return parts.length === names.length ? found : undefined
}
const decode = (text: string) => {
  try {
    return decodeURIComponent(text)
  } catch {
    return text
  }
}
const items = (value: Value | readonly Value[]) => (Array.isArray(value) ? (value as readonly Value[]) : [value as Value]).filter((item) => item != null).map(String)
/** Text of an address. The parameters of the page leave the query and enter the path. here: for an address without pathname. */
export function addressOf(url: Url, here = ''): string {
  if (typeof url === 'string') {
    // Only the query: the path is the one of the browser.
    return url.startsWith('?') ? here.replace(/[?#].*$/s, '') + url : url
  }
  const { protocol, hostname, port, pathname, search, hash } = url
  const query = typeof url.query === 'string' ? Object.fromEntries(new URLSearchParams(url.query)) : { ...url.query }
  const path = (pathname ?? here.replace(/[?#].*$/s, ''))
    .split('/')
    .flatMap((part) => {
      const [, , many, key] = parameter.exec(part) ?? []
      if (!key) return [part]
      const values = items(query[key])
      delete query[key]
      return many ? values.map(encodeURIComponent) : [values[0] === undefined ? part : encodeURIComponent(values[0])]
    })
    .join('/')
  const text = new URLSearchParams()
  for (const [name, value] of Object.entries(query)) for (const item of items(value)) text.append(name, item)
  const host = url.host ?? (hostname ? hostname + (port ? ':' + port : '') : '')
  const start = host ? (protocol ? protocol.replace(/:?$/, ':') : '') + '//' + host : ''
  const tail = search ? search.replace(/^\??/, '?') : text.size ? '?' + text : ''
  return start + path + tail + (hash ? hash.replace(/^#?/, '#') : '')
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
    } else if (going) {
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
    ...(locales.length && { locale: localeAt([path, search, params]), locales, defaultLocale: locales[0]! }),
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
