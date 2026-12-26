import type { ComponentType } from 'react'
import { nodeContext, previewData, type NodeRequest, type QueryValues } from '../node.js'
import { basePath, getLocales, h, localeAt, localeOf, notFound, permanentRedirect, redirect, withoutLocale, type ErrorProps, type ServerProps } from '../runtime.js'
import { App as BaseApp, registry, type AppProps, type PageState } from './pages.js'
import { match } from './address.js'
import { routerOf, type PagesRouter, type Query } from './router.js'

// biome-ignore lint/suspicious/noExplicitAny: each page has its own props.
type Any = any
interface Common {
  params?: Any
  draftMode?: boolean
  preview?: boolean
  previewData?: Any
  locale?: string
  locales?: string[]
  defaultLocale?: string
}
export interface StaticContext<Q = Any> extends Common {
  params?: Q
  revalidateReason: 'build' | 'stale' | 'on-demand'
}
export interface ServerSideContext<Q = Any> extends Common {
  params?: Q
  req: NodeRequest
  res: import('node:http').ServerResponse
  query: QueryValues
  resolvedUrl: string
}
export interface InitialContext extends Common {
  pathname: string
  query: QueryValues
  asPath: string
  req?: NodeRequest
  res?: import('node:http').ServerResponse
  err?: (Error & { statusCode?: number }) | null
}
export type Destination = { destination: string; basePath?: false } & ({ permanent: boolean } | { statusCode: 301 | 302 | 303 | 307 | 308 })
export type PropsResult<P = Any> = { props: P | Promise<P> } | { redirect: Destination } | { notFound: true }
export type StaticResult<P = Any> = PropsResult<P> & { revalidate?: number | boolean }
export type GetStaticProps<P extends object = Any, Q extends QueryValues = Any, D = Any> = (context: StaticContext<Q> & { previewData?: D }) => Promise<StaticResult<P>> | StaticResult<P>
export type GetServerSideProps<P extends object = Any, Q extends QueryValues = Any, D = Any> = (context: ServerSideContext<Q> & { previewData?: D }) => Promise<PropsResult<P>>
export interface StaticPaths<Q extends QueryValues = Any> {
  paths: (string | { params: Q; locale?: string })[]
  fallback: boolean | 'blocking'
}
export type GetStaticPaths<Q extends QueryValues = Any> = (context: { locales?: string[]; defaultLocale?: string }) => Promise<StaticPaths<Q>> | StaticPaths<Q>
export type StaticPathsContext = { locales?: string[]; defaultLocale?: string }
export interface AppContext {
  Component: PageComponent<Any, Any>
  AppTree: ComponentType<Any>
  ctx: InitialContext
  router: PagesRouter
}
export interface AppInitialProps<P = Any> {
  pageProps: P
}
export type AppType<P = object> = ComponentType<P & AppProps<Any>> & { getInitialProps?: (context: AppContext) => P | Promise<P> }
type PropsOf<F> = F extends (...args: never[]) => infer R ? (Extract<Awaited<R>, { props: unknown }> extends { props: infer P } ? Awaited<P> : never) : never
export type InferGetStaticPropsType<F> = PropsOf<F>
export type InferGetServerSidePropsType<F> = PropsOf<F>
type Initial = { getInitialProps?: (context: Any) => Any }
/** A page with getLayout() or getInitialProps(). */
export type PageComponent<P = object, I = P> = ComponentType<P> & { getInitialProps?: (context: InitialContext) => I | Promise<I> }

export interface PageOptions {
  /** File of the page: /blog/[slug]. */
  page: string
  /** The island with pagesApp(). */
  Pages: (props: PageState) => HTMLElement
  Page: ComponentType<Any>
  /** Only an App with getInitialProps(). */
  App?: ComponentType<Any> | undefined
  // The annotation of each function checks its result.
  getStaticProps?: ((context: Any) => unknown) | undefined
  getServerSideProps?: ((context: Any) => unknown) | undefined
  /** Of the pages for errors. */
  status?: number | undefined
}
/** Page of the server for a page with getStaticProps(), getServerSideProps() or getInitialProps(). */
export function servePage({ page, Pages, Page, App, getStaticProps, getServerSideProps, status }: PageOptions): (props: ServerProps | ErrorProps) => Promise<HTMLElement> {
  registry.set(page, Page)
  const own = (Page as Initial).getInitialProps
  const mine = (App as Initial | undefined)?.getInitialProps
  // The one of the base class only repeats what is done here.
  const whole = mine === BaseApp.getInitialProps ? undefined : mine
  return async (given) => {
    const locales = [...getLocales()]
    const { params: all, path } = given
    const locale = locales.length ? localeAt([path, '', all]) : undefined
    const params: Record<string, string | string[]> = {}
    for (const name of page.matchAll(/\[(?:\.\.\.)?([^[\].]+)\]/g)) {
      const value = all[name[1]!]
      if (value !== undefined) params[name[1]!] = value
    }
    const about: Common = {
      ...(page.includes('[') && { params }),
      ...(given.draft && { draftMode: true, preview: true, previewData: previewData() }),
      ...(locale !== undefined && { locale, locales, defaultLocale: localeOf('/') }),
    }
    const live = !!getServerSideProps || ((!!own || !!whole) && !getStaticProps)
    let result: StaticResult<object> = { props: {} }
    let app: object | undefined
    if (getStaticProps) result = (await getStaticProps({ ...about, revalidateReason: 'stale' })) as StaticResult
    if (live || whole) {
      // A stored page has no request, and a page for a status may be one.
      const { req, res } = live && !status ? nodeContext() : { req: undefined, res: undefined }
      const { query, asPath } = routerOf({ page, path, search: req ? String(given.query) : '', hash: '', params: params as Query, ready: true, preview: !!given.draft })
      if (getServerSideProps) result = (await getServerSideProps({ ...about, req, res, query, resolvedUrl: asPath })) as PropsResult
      if (own || whole) {
        const err = status === 500 ? Object.assign(Error('Internal Server Error'), { statusCode: 500 }) : null
        const context = { ...about, pathname: page, query, asPath, err, ...(req && { req }), ...(res ? { res } : status && { res: { statusCode: status } }) }
        const { pageProps, ...rest } = whole
          ? await whole({ Component: Page, ctx: context, router: { pathname: page, route: page, query, asPath }, AppTree: () => null })
          : { pageProps: (await own?.(context)) ?? {} }
        app = rest
        if ('props' in result) result = { ...result, props: { ...pageProps, ...(await result.props) } }
      }
      // It already answered, with a file for example.
      if (res?.writableEnded || res?.headersSent) return h('div', {})
    }
    if ('notFound' in result && result.notFound) return notFound()
    if ('redirect' in result) {
      const { destination, ...how } = result.redirect
      const permanent = 'statusCode' in how ? [301, 308].includes(how.statusCode) : how.permanent
      if (live) nodeContext().res.statusCode = 'statusCode' in how ? how.statusCode : permanent ? 308 : 307
      // Another application of the same domain.
      if (basePath && how.basePath === false && /^\/(?![\\/])/.test(destination)) throw Object.assign(Error('redirect'), { txRedirect: { outside: destination }, txPermanent: permanent })
      return permanent ? permanentRedirect(destination) : redirect(destination)
    }
    const pageProps = { ...('props' in result ? await result.props : {}), ...(status && !own && { statusCode: status }) }
    return h(Pages as never, { page, props: { pageProps, ...(app && { app }) }, ...(live && { live }), ...(given.draft && { preview: true }) } as never)
  }
}
/** Parameters of the pages that getStaticPaths() asks for in the build. param: the folder with the language. */
export async function pathsOf(page: string, getStaticPaths: GetStaticPaths, param = 'locale'): Promise<Record<string, string | string[]>[]> {
  const locales = [...getLocales()]
  const start = localeOf('/')
  const { paths } = await getStaticPaths(locales.length ? { locales, defaultLocale: start } : {})
  return paths.map((item) => {
    const path = typeof item === 'string' ? item.replace(/[?#].*$/s, '') : ''
    const params = typeof item === 'string' ? match(page, withoutLocale(path)) : (item.params as Query)
    if (!params) throw Error('getStaticPaths() of ' + page + ' gave the address of another page: ' + path)
    const known = Object.entries(params).filter((entry): entry is [string, string | string[]] => entry[1] !== undefined && (entry[1] as unknown) !== false && entry[1] !== null)
    return { ...Object.fromEntries(known), ...(locales.length && { [param]: typeof item === 'string' ? localeOf(path) : (item.locale ?? start) }) }
  })
}
