// tessurix migrate-next --write: a project with the Pages Router.
import assert from 'node:assert/strict'
import { mkdir, readFile, writeFile } from 'node:fs/promises'
import { dirname, join } from 'node:path'
import { spawnSync } from 'node:child_process'
import { installedApp, launchBrowser } from './tools/installed-app.mjs'

const only = process.env.ONLY
async function migrate(name, files, run, env = {}) {
  if (only && !name.endsWith(only)) return
  const { app, root, cli, build, serve, remove } = await installedApp(name, { '@tessurix/react': '' })
  try {
    for (const [path, text] of Object.entries(files)) {
      await mkdir(dirname(join(root, 'next', path)), { recursive: true })
      await writeFile(join(root, 'next', path), text)
    }
    const made = spawnSync(process.execPath, [cli, 'migrate-next', join(root, 'next'), '--write', '.'], { cwd: app, encoding: 'utf8' })
    assert.equal(made.status, 0, made.stdout + made.stderr)
    const report = await readFile(join(app, 'MIGRACAO-NEXT.md'), 'utf8')
    if (process.env.VER) console.log(report)
    const install = spawnSync(process.execPath, [process.env.npm_execpath, 'install', '--ignore-scripts', '--prefer-offline', '--no-frozen-lockfile'], { cwd: app, encoding: 'utf8' })
    assert.equal(install.status, 0, install.stdout + install.stderr)
    const read = (path) => readFile(join(app, path), 'utf8')
    for (const path of process.env.SHOW?.split(',') ?? []) console.log('=== ' + path + '\n' + (await read(path).catch(() => 'absent')))
    const types = spawnSync(process.execPath, [join(app, 'node_modules/typescript/bin/tsc'), '--noEmit'], { cwd: app, encoding: 'utf8' })
    assert.equal(types.status, 0, types.stdout)
    const built = build(env)
    assert.equal(built.status, 0, built.stdout + built.stderr)
    await serve('start', (base, log) => run({ base, log, report, read }), env)
  } finally {
    await remove()
  }
}
const pkg = (more = {}) => JSON.stringify({ dependencies: { next: 'latest', react: '^19', 'react-dom': '^19', ...more }, devDependencies: { typescript: '^5', '@types/node': '^22', '@types/react': '^19' } })
const tsconfig = '{ "compilerOptions": { "paths": { "@/*": ["./*"] } } }'
const get = (url, init) => fetch(url, { redirect: 'manual', ...init })

const browser = await launchBrowser()
async function visit(base) {
  const page = await browser.newPage()
  const errors = []
  page.on('pageerror', (error) => errors.push(error.message))
  page.on('console', (line) => line.type() === 'error' && !/favicon/.test(line.location().url) && errors.push(line.text() + ' ' + line.location().url))
  const until = (selector, value) => page.waitForFunction(([s, v]) => document.querySelector(s)?.textContent === v, [selector, value])
  const open = async (path) => {
    await page.goto(base + path)
    await page.waitForFunction(() => performance.getEntriesByName('tessurix:boot').length).catch((error) => { throw Error(error.message + '\n' + errors.join('\n')) })
  }
  return { page, errors, until, open }
}

try {
  await migrate('migracao-paginas', {
    'package.json': pkg(),
    'tsconfig.json': tsconfig,
    'next.config.js': `module.exports = { reactStrictMode: true, async redirects() { return [{ source: '/antigo', destination: '/sobre', permanent: true }] } }`,
    'styles/globals.css': 'body { margin: 0 } .fundo { color: rgb(1, 2, 3) }',
    'styles/Home.module.css': '.titulo { color: rgb(4, 5, 6); }',
    'public/medida.js': 'window.medida = (window.medida ?? 0) + 1\n',
    'lib/banco.ts': `import { readFileSync } from 'node:fs'
import { join } from 'node:path'
export interface Post { slug: string; titulo: string }
const todos: Post[] = [{ slug: 'um', titulo: 'Um' }, { slug: 'dois', titulo: 'Dois' }]
export const posts = async () => todos
export const post = async (slug: string) => todos.find((item) => item.slug === slug)
export const segredo = () => readFileSync(join(process.cwd(), 'package.json'), 'utf8').length > 0 ? 'segredo-do-servidor' : ''
`,
    'public/logo.svg': '<svg xmlns="http://www.w3.org/2000/svg" width="20" height="20"/>',
    'components/Layout.tsx': `import Link from 'next/link'
import Foto from 'next/legacy/image'
import { useRouter } from 'next/router'
import type { ReactNode } from 'react'
export default function Layout({ children }: { children: ReactNode }) {
  const { pathname } = useRouter()
  return <div><div style={{ position: 'relative', width: 20, height: 20 }}><Foto src="/logo.svg" alt="logo" layout="fill" objectFit="cover" /></div><nav>
    <Link href="/">inicio</Link>
    <Link href="/sobre"><a className={pathname === '/sobre' ? 'ativo' : ''}>sobre</a></Link>
    <Link href={{ pathname: '/blog/[slug]', query: { slug: 'um' } }}>um</Link>
    <Link href="/blog/[slug]" as="/blog/dois">dois</Link>
    <Link href="/painel?nome=ana">painel</Link>
  </nav>{children}</div>
}
`,
    'pages/_app.tsx': `import '../styles/globals.css'
import type { ReactElement, ReactNode } from 'react'
import { useState } from 'react'
import type { NextPage } from 'next'
import type { AppProps } from 'next/app'
import Head from 'next/head'
import Script from 'next/script'
export type NextPageWithLayout<P = {}, IP = P> = NextPage<P, IP> & { getLayout?: (page: ReactElement) => ReactNode }
type AppPropsWithLayout = AppProps & { Component: NextPageWithLayout }
export default function MyApp({ Component, pageProps }: AppPropsWithLayout) {
  const [n, setN] = useState(0)
  const getLayout = Component.getLayout ?? ((page) => page)
  return <>
    <Head><title>Meu site</title><meta name="viewport" content="width=device-width" /></Head>
    <Script src="/medida.js" strategy="afterInteractive" />
    <button type="button" id="conta" onClick={() => setN(n + 1)}>{n}</button>
    {getLayout(<Component {...pageProps} />)}
  </>
}
`,
    'pages/_document.tsx': `import Document, { Html, Head, Main, NextScript } from 'next/document'
export default class MyDocument extends Document {
  render() {
    return <Html lang="pt-BR"><Head><meta name="author" content="Ana" /><link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="anonymous" /></Head>
      <body className="fundo"><Main /><div id="modal" /><NextScript /></body></Html>
  }
}
`,
    'pages/index.tsx': `import type { InferGetStaticPropsType, GetStaticProps } from 'next'
import Head from 'next/head'
import Layout from '../components/Layout'
import styles from '../styles/Home.module.css'
import { posts, segredo, type Post } from '../lib/banco'
import type { NextPageWithLayout } from './_app'

const TEMPO = 60
const formata = (lista: Post[]) => lista.map((item) => item.titulo).join(', ')

const Home: NextPageWithLayout<InferGetStaticPropsType<typeof getStaticProps>> = ({ lista, tamanho }) => (
  <main><Head><title>Inicio</title></Head><h1 className={styles.titulo}>{formata(lista)}</h1><i>{tamanho}</i></main>
)
Home.getLayout = (page) => <Layout>{page}</Layout>

export const getStaticProps = (async () => {
  const lista = await posts()
  return { props: { lista, tamanho: segredo().length }, revalidate: TEMPO }
}) satisfies GetStaticProps<{ lista: Post[]; tamanho: number }>

export default Home
`,
    'pages/sobre.tsx': `import Layout from '@/components/Layout'
import type { ReactElement } from 'react'
export default function Sobre() { return <h1>Sobre</h1> }
Sobre.getLayout = function getLayout(page: ReactElement) { return <Layout>{page}</Layout> }
`,
    'pages/blog/[slug].tsx': `import type { GetStaticPaths, GetStaticProps } from 'next'
import Head from 'next/head'
import { useRouter } from 'next/router'
import type { ParsedUrlQuery } from 'querystring'
import Layout from '../../components/Layout'
import { post, posts, type Post } from '../../lib/banco'
interface Params extends ParsedUrlQuery { slug: string }
export default function Blog({ item }: { item: Post }) {
  const router = useRouter()
  if (router.isFallback) return <p>carregando</p>
  return <Layout><Head><title>{item.titulo}</title></Head><h1>{item.titulo}</h1><output>{JSON.stringify([router.pathname, router.query, router.asPath])}</output></Layout>
}
export const getStaticPaths: GetStaticPaths<Params> = async () => ({
  paths: (await posts()).map(({ slug }) => ({ params: { slug } })),
  fallback: false,
})
export const getStaticProps: GetStaticProps<{ item: Post }, Params> = async ({ params }) => {
  const item = await post(params!.slug)
  if (!item) return { notFound: true }
  return { props: { item } }
}
`,
    'pages/painel.tsx': `import type { GetServerSideProps, InferGetServerSidePropsType } from 'next'
import { withRouter, type NextRouter } from 'next/router'
import Layout from '../components/Layout'
import { segredo } from '../lib/banco'
export const getServerSideProps: GetServerSideProps<{ nome: string; agente: string }> = async ({ req, res, query }) => {
  if (!query.nome) return { redirect: { destination: '/sobre', permanent: false } }
  res.setHeader('Cache-Control', 'private, max-age=5')
  return { props: { nome: String(query.nome), agente: (req.headers['x-teste'] as string) ?? segredo().slice(0, 3) } }
}
function Painel({ nome, agente, router }: InferGetServerSidePropsType<typeof getServerSideProps> & { router: NextRouter }) {
  return <Layout><h1>{nome}</h1><i>{agente}</i><button type="button" id="troca" onClick={() => router.push({ pathname: '/painel', query: { nome: 'bia' } })}>troca</button></Layout>
}
export default withRouter(Painel)
`,
    'pages/legado.tsx': `import type { NextPageContext } from 'next'
interface Props { via: string }
export default function Legado({ via }: Props) { return <h1>{via}</h1> }
Legado.getInitialProps = async ({ req, pathname }: NextPageContext): Promise<Props> => ({ via: pathname + (req ? ' servidor' : ' navegador') })
`,
    'pages/falha.tsx': `export default function Falha() { return <h1>nunca</h1> }
export async function getServerSideProps() { throw new Error('de propósito') }
`,
    'pages/404.tsx': `export default function NaoAchou() { return <h1>Nada aqui</h1> }
`,
    'pages/_error.tsx': `import type { NextPageContext } from 'next'
function Erro({ statusCode }: { statusCode?: number }) { return <h1>Erro {statusCode}</h1> }
Erro.getInitialProps = ({ res, err }: NextPageContext) => ({ statusCode: res ? res.statusCode : err ? err.statusCode : 404 })
export default Erro
`,
    'pages/api/ola.ts': `import type { NextApiRequest, NextApiResponse } from 'next'
type Dados = { nome: string } | { erro: string }
export default function handler(req: NextApiRequest, res: NextApiResponse<Dados>) {
  if (req.method !== 'POST') { res.setHeader('Allow', ['POST']); return res.status(405).json({ erro: 'metodo' }) }
  res.status(200).json({ nome: req.body.nome })
}
`,
    'pages/api/item/[id].ts': `import type { NextApiHandler } from 'next'
import { post } from '../../../lib/banco'
const handler: NextApiHandler = async (req, res) => {
  const { id } = req.query
  const item = await post(String(id))
  if (!item) return res.status(404).end()
  res.setHeader('Set-Cookie', 'visto=' + id + '; Path=/')
  res.json(item)
}
export const config = { api: { bodyParser: { sizeLimit: '2mb' } } }
export default handler
`,
    'pages/api/borda.ts': `import type { NextRequest } from 'next/server'
export const config = { runtime: 'edge' }
export default async function borda(req: NextRequest) { return new Response('borda ' + req.nextUrl.searchParams.get('q')) }
`,
  }, async ({ base, log, report, read }) => {
    const home = await (await get(base + '/')).text()
    assert.match(home, /<html lang="pt-BR"/)
    assert.match(home, /<title>Inicio<\/title>/)
    assert.match(home, /<meta[^>]* name="author" content="Ana"/)
    assert.match(home, /<div class="fundo"/)
    assert.match(home, /<div id="modal"/)
    assert.match(home, />Um, Dois<\/h1><i>19<\/i>/)
    assert.equal((await get(base + '/blog/um')).status, 200)
    const lost = await get(base + '/blog/tres')
    assert.equal(lost.status, 404)
    assert.match(await lost.text(), /<h1>Nada aqui<\/h1>/)
    assert.equal((await get(base + '/nao/existe')).status, 404)
    const broken = await get(base + '/falha')
    assert.equal(broken.status, 500)
    assert.match(await broken.text(), /<h1>Erro (<!-- -->)?500<\/h1>/)
    assert.match(await (await get(base + '/blog/um')).text(), /<img(?=[^>]*alt="logo")[^>]*object-fit:cover/)
    const panel = await get(base + '/painel?nome=ana', { headers: { 'x-teste': 'sim' } })
    assert.equal(panel.headers.get('cache-control'), 'private, max-age=5')
    assert.match(await panel.text(), /<h1>ana<\/h1><i>sim<\/i>/)
    const out = await get(base + '/painel')
    assert.deepEqual([out.status, out.headers.get('location')], [307, '/sobre'])
    assert.match(await (await get(base + '/legado')).text(), /<h1>\/legado servidor<\/h1>/)
    assert.equal((await get(base + '/antigo')).headers.get('location'), '/sobre')
    // API
    assert.equal((await get(base + '/api/ola')).status, 405)
    const sent = await get(base + '/api/ola', { method: 'POST', headers: { 'content-type': 'application/json' }, body: '{"nome":"Ana"}' })
    assert.deepEqual(await sent.json(), { nome: 'Ana' })
    const item = await get(base + '/api/item/um')
    assert.deepEqual([await item.json(), item.headers.get('set-cookie')], [{ slug: 'um', titulo: 'Um' }, 'visto=um; Path=/'])
    assert.equal((await get(base + '/api/item/nada')).status, 404)
    assert.equal(await (await get(base + '/api/borda?q=1')).text(), 'borda 1')
    // What brings the data is not in the code of the browser.
    assert.doesNotMatch(await read('src/views/index.tsx'), /segredo|getStaticProps = /)
    assert.match(await read('src/pages/index.server.tsx'), /export const revalidate = 60/)
    assert.doesNotMatch(report, /Pages Router|não existe no Tessurix/)

    const { page, errors, until, open } = await visit(base)
    await open('/')
    assert.equal(await page.evaluate(() => getComputedStyle(document.querySelector('h1')).color), 'rgb(4, 5, 6)')
    await page.click('#conta')
    await page.click('text=sobre')
    await until('h1', 'Sobre')
    assert.equal(await page.title(), 'Meu site')
    assert.equal(await page.getAttribute('text=sobre', 'class'), 'ativo')
    await page.click('text=um')
    await until('output', '["/blog/[slug]",{"slug":"um"},"/blog/um"]')
    await page.click('text=dois')
    await until('h1', 'Dois')
    assert.equal(await page.title(), 'Dois')
    await page.click('text=painel')
    await until('h1', 'ana')
    await page.click('#troca')
    await until('h1', 'bia')
    // The state of _app stayed, and its script ran once.
    await until('#conta', '1')
    assert.equal(await page.evaluate(() => window.medida), 1)
    const code = await page.evaluate(async () => (await Promise.all(performance.getEntriesByType('resource').filter(({ name }) => name.includes('.js')).map(({ name }) => fetch(name).then((r) => r.text())))).join(''))
    assert.doesNotMatch(code, /segredo-do-servidor|readFileSync/)
    assert.deepEqual(errors, [])
    await page.close()
    assert.equal(log().match(/de propósito/g)?.length >= 1, true)
  })

  // Languages of next.config, an _app written as a class, and parameters known only on demand.
  await migrate('migracao-paginas-idiomas', {
    'package.json': pkg(),
    'tsconfig.json': tsconfig,
    'next.config.mjs': `/** @type {import('next').NextConfig} */
const nextConfig = { i18n: { locales: ['en', 'pt'], defaultLocale: 'en', localeDetection: false } }
export default nextConfig
`,
    'pages/_app.tsx': `import App, { type AppContext, type AppInitialProps } from 'next/app'
import Router from 'next/router'
export default class MeuApp extends App<{ hora: string }> {
  static async getInitialProps(context: AppContext): Promise<AppInitialProps & { hora: string }> {
    const base = await App.getInitialProps(context)
    return { ...base, hora: 'h' + (context.ctx.locale ?? '') }
  }
  render() {
    const { Component, pageProps, hora, router } = this.props
    return <><b id="hora">{hora}</b><button type="button" id="ir" onClick={() => Router.push('/post/novo')}>ir</button>
      <button type="button" id="idioma" onClick={() => router.push(router.asPath, undefined, { locale: 'pt' })}>pt</button><Component {...pageProps} /></>
  }
}
`,
    'pages/index.tsx': `import Link from 'next/link'
import { useRouter } from 'next/router'
export default function Inicio() {
  const { locale, locales, defaultLocale, asPath } = useRouter()
  return <main><h1>{JSON.stringify([locale, locales, defaultLocale, asPath])}</h1><Link href="/post/um">um</Link> <Link href="/post/um" locale="pt">um em pt</Link></main>
}
`,
    'pages/post/[id].tsx': `import type { GetStaticPaths, GetStaticProps } from 'next'
export const getStaticPaths: GetStaticPaths = ({ locales = [] }) => ({ paths: locales.map((locale) => ({ params: { id: 'um' }, locale })), fallback: 'blocking' })
export const getStaticProps: GetStaticProps<{ texto: string }> = async ({ params, locale }) => {
  if (params?.id === 'velho') return { redirect: { destination: '/post/um', permanent: true } }
  if (params?.id === 'nada') return { notFound: true, revalidate: 10 }
  return { props: { texto: String(params?.id) + ' ' + locale }, revalidate: 10 }
}
export default function Post({ texto }: { texto: string }) { return <h1>{texto}</h1> }
`,
    'pages/api/renova.ts': `import type { NextApiRequest, NextApiResponse } from 'next'
export default async (req: NextApiRequest, res: NextApiResponse) => { await res.revalidate('/post/um'); return res.json({ ok: true }) }
`,
  }, async ({ base, log, report }) => {
    const text = async (path) => (await get(base + path)).text()
    assert.match(await text('/'), /<html lang="en"/)
    assert.match(await text('/'), /<b id="hora">hen<\/b>/)
    assert.match(await text('/pt'), /<b id="hora">hpt<\/b>/)
    assert.match(await text('/post/um'), /<h1>um en<\/h1>/)
    assert.match(await text('/pt/post/um'), /<h1>um pt<\/h1>/)
    assert.match(await text('/pt/post/outro'), /<h1>outro pt<\/h1>/)
    assert.equal((await get(base + '/post/nada')).status, 404, log())
    const old = await get(base + '/post/velho')
    assert.deepEqual([old.status, old.headers.get('location')], [308, '/post/um'])
    assert.deepEqual(await (await get(base + '/api/renova')).json(), { ok: true })
    assert.doesNotMatch(report, /i18n/)
    const { page, errors, until, open } = await visit(base)
    await open('/')
    await until('h1', '["en",["en","pt"],"en","/"]')
    await page.click('#idioma')
    await until('h1', '["pt",["en","pt"],"en","/"]')
    await page.click('text="um"')
    await until('h1', 'um pt')
    await page.click('#ir')
    await until('h1', 'novo pt')
    assert.equal(new URL(page.url()).pathname, '/pt/post/novo')
    assert.deepEqual(errors, [])
    await page.close()
  })

  // Texts in MDX as pages, a base path and one domain for each language.
  await migrate('migracao-paginas-texto', {
    'package.json': pkg({ '@next/mdx': '^16', '@mdx-js/react': '^3' }),
    'tsconfig.json': tsconfig,
    'next.config.mjs': `import createMDX from '@next/mdx'
const withMDX = createMDX({ extension: /\\.mdx?$/ })
export default withMDX({
  basePath: '/loja',
  pageExtensions: ['ts', 'tsx', 'md', 'mdx'],
  i18n: { locales: ['en', 'pt', 'es'], defaultLocale: 'en', domains: [{ domain: 'site.example', defaultLocale: 'en' }, { domain: 'site.com.br', defaultLocale: 'pt', locales: ['es'] }] },
})
`,
    'mdx-components.tsx': `import type { MDXComponents } from 'mdx/types'
import { useState, type ReactNode } from 'react'
function Titulo({ children }: { children?: ReactNode }) {
  const [n, setN] = useState(0)
  return <h1 className="titulo" onClick={() => setN(n + 1)}>{children} {n}</h1>
}
const components: MDXComponents = { h1: Titulo }
export function useMDXComponents(): MDXComponents { return components }
`,
    'components/conta.tsx': `import { useState } from 'react'
export default function Conta({ passo }: { passo: number }) {
  const [n, setN] = useState(0)
  return <button type="button" id="soma" onClick={() => setN(n + passo)}>{n}</button>
}
`,
    'pages/_app.tsx': `import type { AppProps } from 'next/app'
export default function App({ Component, pageProps }: AppProps) { return <div id="app"><Component {...pageProps} /></div> }
`,
    'pages/index.tsx': `import Link from 'next/link'
import { useRouter } from 'next/router'
import Aviso, { metadata } from '../textos/aviso.mdx'
export default function Inicio() {
  const { domainLocales, isLocaleDomain } = useRouter()
  return <main><Aviso components={{ strong: 'b' }} /><i>{String(metadata?.title)}</i><output>{JSON.stringify([domainLocales, isLocaleDomain])}</output><Link href="/guia/um">guia</Link></main>
}
`,
    'pages/guia/um.mdx': `import Link from 'next/link'
import Head from 'next/head'
import Conta from '../../components/conta'
import Aviso from '../../textos/aviso.mdx'

export const metadata = { title: 'Um' }

<Head><title>{metadata.title}</title></Head>

# Guia *um*

<div className="caixa" style={{ marginTop: 4 }}><Link href="/nota">nota</Link></div>

<Conta passo={2} />

<Aviso />
`,
    'pages/nota.md': '# Nota\n\nSem `componentes`.\n',
    'pages/404.mdx': '# Nada aqui\n',
    'pages/fora.tsx': `import type { GetServerSideProps } from 'next'
export const getServerSideProps: GetServerSideProps = async ({ query }) => ({ redirect: { destination: '/outra?a=1', permanent: false, ...(query.dentro ? {} : { basePath: false as const }) } })
export default function Fora() { return null }
`,
    'textos/aviso.mdx': "export const metadata = { title: 'Aviso' }\n\nTexto **importante**.\n",
  }, async ({ base, log, report, read }) => {
    const text = async (path) => (await (await get(base + path)).text()).replaceAll('<!-- -->', '')
    const home = await text('/loja')
    assert.match(home, /<div id="app"><main><p>Texto <b>importante<\/b>\.<\/p><i>Aviso<\/i>/, log())
    const guide = await text('/loja/guia/um')
    assert.match(guide, /<title>Um<\/title>/)
    assert.match(guide, /<h1 class="titulo">Guia <em>um<\/em> 0<\/h1>/)
    assert.match(guide, /<div class="caixa" style="margin-top:4px"><a[^>]* href="\/loja\/nota"/)
    assert.match(await text('/loja/pt/nota'), /<h1 class="titulo">Nota 0<\/h1>\s*<p>Sem <code>componentes<\/code>/)
    const lost = await get(base + '/loja/nada')
    assert.equal(lost.status, 404, log())
    assert.match((await lost.text()).replaceAll('<!-- -->', ''), /<h1 class="titulo">Nada aqui 0<\/h1>/)
    for (const [path, to] of [['/loja/fora', '/outra?a=1'], ['/loja/fora?dentro=1', '/loja/outra?a=1']]) assert.equal((await get(base + path)).headers.get('location'), to)
    assert.doesNotMatch(report, /não é convertido/)
    assert.match(await read('src/views/guia/um.react.mdx'), /from '@tessurix\/react\/head'/)
    const { page, errors, until, open } = await visit(base)
    await open('/loja')
    await until('output', '[[{"domain":"site.example","defaultLocale":"en"},{"domain":"site.com.br","defaultLocale":"pt","locales":["es"]}],false]')
    await page.click('text=guia')
    await until('h1', 'Guia um 0')
    assert.equal(await page.title(), 'Um')
    await page.click('#soma')
    await until('#soma', '2')
    await page.click('h1')
    await until('h1', 'Guia um 1')
    await page.click('text=nota')
    await until('h1', 'Nota 0')
    assert.deepEqual(errors, [])
    await page.close()
  })

  // pages/ and app/ in the same project, and NextAuth 4.
  await migrate('migracao-paginas-junto', {
    'package.json': pkg({ 'next-auth': '^4' }),
    'tsconfig.json': tsconfig,
    'app/layout.tsx': `import type { ReactNode } from 'react'
export const metadata = { title: 'App' }
export default function RootLayout({ children }: { children: ReactNode }) { return <html lang="pt"><body className="do-app"><header>topo</header>{children}</body></html> }
`,
    'app/novo/page.tsx': `import Link from 'next/link'
export default function Novo() { return <h1>novo <Link href="/velho">velho</Link></h1> }
`,
    'lib/auth.ts': `import type { NextAuthOptions } from 'next-auth'
import GithubProvider from 'next-auth/providers/github'
export const authOptions: NextAuthOptions = { providers: [GithubProvider({ clientId: process.env.GITHUB_ID!, clientSecret: process.env.GITHUB_SECRET! })] }
`,
    'pages/api/auth/[...nextauth].ts': `import NextAuth from 'next-auth'
import { authOptions } from '../../../lib/auth'
export default NextAuth(authOptions)
`,
    'pages/_app.tsx': `import type { AppProps } from 'next/app'
import { SessionProvider } from 'next-auth/react'
export default function App({ Component, pageProps: { session, ...pageProps } }: AppProps) { return <SessionProvider session={session}><Component {...pageProps} /></SessionProvider> }
`,
    'pages/velho.tsx': `import type { GetServerSidePropsContext } from 'next'
import { getServerSession } from 'next-auth/next'
import { useSession } from 'next-auth/react'
import { authOptions } from '../lib/auth'
export async function getServerSideProps(context: GetServerSidePropsContext) {
  const session = await getServerSession(context.req, context.res, authOptions)
  return { props: { session, tem: !!session } }
}
export default function Velho({ tem }: { tem: boolean }) {
  const { status } = useSession()
  return <h1>{String(tem)} {status}</h1>
}
`,
  }, async ({ base }) => {
    const first = await (await get(base + '/novo')).text()
    assert.match(first, /topo/)
    assert.match(first, /class="do-app"/)
    const second = await (await get(base + '/velho')).text()
    assert.doesNotMatch(second, /topo|do-app/)
    assert.match(second, /<h1>false(<!-- -->)? /)
    assert.equal((await get(base + '/api/auth/session')).status, 200)
    const { page, errors, until, open } = await visit(base)
    await open('/novo')
    await page.click('text=velho')
    await until('h1', 'false unauthenticated')
    assert.deepEqual(errors, [])
    await page.close()
  }, { AUTH_SECRET: 'x'.repeat(40), GITHUB_ID: 'a', GITHUB_SECRET: 'b' })
} finally {
  await browser.close()
}
console.log('Migration of the Pages Router passed')
