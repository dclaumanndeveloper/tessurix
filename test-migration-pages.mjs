// tessurix migrate-next --write: a project with the Pages Router.
import assert from 'node:assert/strict'
import { mkdir, readFile, writeFile } from 'node:fs/promises'
import { dirname, join } from 'node:path'
import { spawnSync } from 'node:child_process'
import { installedApp, launchBrowser } from './tools/installed-app.mjs'

async function migrate(name, files, run) {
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
    const built = build()
    assert.equal(built.status, 0, built.stdout + built.stderr)
    await serve('start', (base, log) => run({ base, log, report, read }))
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
    'components/Layout.tsx': `import Link from 'next/link'
import { useRouter } from 'next/router'
import type { ReactNode } from 'react'
export default function Layout({ children }: { children: ReactNode }) {
  const { pathname } = useRouter()
  return <div><nav>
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
} finally {
  await browser.close()
}
console.log('Migration of the Pages Router passed')
