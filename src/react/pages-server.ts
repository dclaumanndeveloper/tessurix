import type { ComponentType } from 'react'
import { nodeContext, type NodeRequest, type QueryValues } from '../node.js'
import { getLocales, h, localeAt, permanentRedirect, type ErrorProps, type ServerProps } from '../runtime.js'
import { registry, type PageState } from './pages.js'
import { routerOf, type Query } from './router.js'

// biome-ignore lint/suspicious/noExplicitAny: each page has its own props.
type Any = any
interface Common {
  params?: Any
  draftMode?: boolean
  preview?: boolean
  locale?: string
  locales?: string[]
  defaultLocale?: string
}
export interface StaticContext extends Common {
  revalidateReason: 'build' | 'stale' | 'on-demand'
}
export interface ServerSideContext extends Common {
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
export type PropsResult<P> = { props: P | Promise<P> } | { redirect: Destination } | { notFound: true }
export type StaticResult<P> = PropsResult<P> & { revalidate?: number | boolean }
export type GetStaticProps<P extends object = Any, Q extends QueryValues = Any> = (context: StaticContext & { params?: Q }) => Promise<StaticResult<P>> | StaticResult<P>
export type GetServerSideProps<P extends object = Any, Q extends QueryValues = Any> = (context: ServerSideContext & { params?: Q }) => Promise<PropsResult<P>>
export interface StaticPaths<Q extends QueryValues = Any> {
  paths: (string | { params: Q; locale?: string })[]
  fallback: boolean | 'blocking'
}
export type GetStaticPaths<Q extends QueryValues = Any> = (context: { locales?: string[]; defaultLocale?: string }) => Promise<StaticPaths<Q>> | StaticPaths<Q>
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
  getStaticProps?: GetStaticProps | undefined
  getServerSideProps?: GetServerSideProps | undefined
  /** Of the pages for errors. */
  status?: number | undefined
}
/** Page of the server for a page with getStaticProps(), getServerSideProps() or getInitialProps(). */
export function servePage({ page, Pages, Page, App, getStaticProps, getServerSideProps, status }: PageOptions): (props: ServerProps | ErrorProps) => Promise<HTMLElement> {
  registry.set(page, Page)
  const own = (Page as Initial).getInitialProps
  const whole = (App as Initial | undefined)?.getInitialProps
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
      ...(given.draft && { draftMode: true, preview: true }),
      ...(locale !== undefined && { locale, locales, defaultLocale: locales[0]! }),
    }
    const live = !!getServerSideProps || ((!!own || !!whole) && !getStaticProps)
    let result: StaticResult<object> = { props: {} }
    let app: object | undefined
    if (getStaticProps) result = await getStaticProps({ ...about, revalidateReason: 'stale' })
    if (live) {
      const { req, res } = nodeContext()
      const search = String(given.query)
      const { query, asPath } = routerOf({ page, path, search, hash: '', params: params as Query, ready: true, preview: !!given.draft })
      if (getServerSideProps) result = await getServerSideProps({ ...about, req, res, query, resolvedUrl: asPath } as ServerSideContext)
      if (own || whole) {
        const err = status === 500 ? Object.assign(Error('Internal Server Error'), { statusCode: 500 }) : null
        if (status) res.statusCode = status
        const context = { ...about, pathname: page, query, asPath, req, res, err }
        const load = async (View: Initial, ctx: unknown) => (await View.getInitialProps?.(ctx)) ?? {}
        const { pageProps, ...rest } = whole ? await whole({ Component: Page, ctx: context, router: { pathname: page, query, asPath, route: page }, AppTree: () => null }) : { pageProps: await load(Page as Initial, context) }
        app = rest
        if ('props' in result) result = { props: { ...pageProps, ...(await result.props) } }
      }
      // It already answered, with a file for example.
      if (res.writableEnded || res.headersSent) return h('div', {})
    }
    if ('notFound' in result && result.notFound) return given.notFound()
    if ('redirect' in result) {
      const { destination, ...how } = result.redirect
      const permanent = 'statusCode' in how ? [301, 308].includes(how.statusCode) : how.permanent
      if (live) nodeContext().res.statusCode = 'statusCode' in how ? how.statusCode : permanent ? 308 : 307
      return permanent ? permanentRedirect(destination) : given.redirect(destination)
    }
    const pageProps = { ...('props' in result ? await result.props : {}), ...(status && !own && { statusCode: status }) }
    return h(Pages as never, { page, props: { pageProps, ...(app && { app }) }, ...(live && { live }), ...(given.draft && { preview: true }) } as never)
  }
}
/** Parameters of the pages that getStaticPaths() asks for in the build. */
export async function pathsOf(page: string, getStaticPaths: GetStaticPaths): Promise<Record<string, string | string[]>[]> {
  const locales = [...getLocales()]
  const { paths } = await getStaticPaths(locales.length ? { locales, defaultLocale: locales[0]! } : {})
  return paths.map((item) => {
    if (typeof item !== 'string') return item.params as Record<string, string | string[]>
    const found = routerOf({ page, path: item, search: '', hash: '', params: {}, ready: false, preview: false }).query
    return Object.fromEntries(Object.entries(found).filter(([, value]) => value !== undefined)) as Record<string, string | string[]>
  })
}
