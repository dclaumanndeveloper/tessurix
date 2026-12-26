// migrate-next: what a project with a service worker (Serwist, next-pwa), next-sitemap, a package of sessions and the client of Apollo for the server has.
import assert from 'node:assert/strict'
import { mkdir, readFile, rm, writeFile } from 'node:fs/promises'
import { spawnSync } from 'node:child_process'
import { dirname, join } from 'node:path'
import { installedApp, launchBrowser } from './tools/installed-app.mjs'

const { app, root, cli, put, build, serve, remove } = await installedApp('migracao-ferramentas', {
  '@tessurix/react': '', react: '^19', 'react-dom': '^19', '@types/react': '^19', '@types/react-dom': '^19', '@types/node': '^24',
})
const base = {
  'tsconfig.json': JSON.stringify({ compilerOptions: { jsx: 'preserve', paths: { '@/*': ['./*'] } } }),
  'app/layout.tsx': 'export const metadata = { title: "Loja" }\nexport default function RootLayout({ children }: { children: React.ReactNode }) { return <html lang="pt-BR"><body>{children}</body></html> }',
  'app/page.tsx': 'export default function Home() { return <h1>Início</h1> }',
  'app/~offline/page.tsx': 'export default function Offline() { return <h1>Sem rede</h1> }',
  'public/foto grande@2x.txt': 'foto',
}
const packed = (more) => JSON.stringify({ name: 'loja', dependencies: { next: '16.0.0', react: '^19', 'react-dom': '^19', ...more }, devDependencies: { '@types/node': '^24' } })
const serwist = {
  ...base,
  'package.json': packed({ '@serwist/next': '9', 'next-sitemap': '4', sessao: '1', '@apollo/client': '4', '@apollo/client-integration-nextjs': '1' }),
  'next.config.mjs': `import withSerwistInit from "@serwist/next"
const withSerwist = withSerwistInit({ swSrc: "app/sw.ts", swDest: "public/sw.js", additionalPrecacheEntries: [{ url: "/~offline", revision: "1" }] })
export default withSerwist({})`,
  'next-sitemap.config.js': 'module.exports = { siteUrl: process.env.SITE_URL || "https://exemplo.com/", generateRobotsTxt: true, exclude: ["/painel", "/interno/*"], changefreq: "daily" }',
  'app/sw.ts': `import { NOME } from "@/lib/nome"
declare const self: ServiceWorkerGlobalScope & { __SW_MANIFEST: { url: string; revision: string | null }[] | undefined }
const lista = self.__SW_MANIFEST ?? []
self.addEventListener("install", (e) => { e.waitUntil(caches.open(NOME).then((c) => c.addAll(lista.map((x) => x.url))).then(() => self.skipWaiting())) })
self.addEventListener("activate", (e) => e.waitUntil(self.clients.claim()))
self.addEventListener("fetch", (e) => { if (e.request.mode === "navigate") e.respondWith(fetch(e.request).catch(async () => (await caches.match("/~offline")) ?? Response.error())) })`,
  'lib/nome.ts': 'export const NOME = "loja-v1"',
  'lib/sessao.ts': `import { abrir } from "sessao"
import { cookies } from "next/headers"
export async function lerSessao() { return abrir(await cookies(), { nome: "s" }) }`,
  'lib/apollo.ts': `import { registerApolloClient, ApolloClient, InMemoryCache } from "@apollo/client-integration-nextjs"
export const { getClient, query, PreloadQuery } = registerApolloClient(() => new ApolloClient({ cache: new InMemoryCache() }))`,
  'app/painel/page.tsx': `import { lerSessao } from "@/lib/sessao"
export default async function Painel() { const s = await lerSessao(); return <h1>{s.valor ?? "ninguém"}</h1> }`,
  'app/interno/contas/page.tsx': 'export default function Contas() { return <h1>Contas</h1> }',
  'app/livros/page.tsx': `import { getClient, query, PreloadQuery } from "@/lib/apollo"
export const dynamic = "force-dynamic"
export default async function Livros() {
  const { data } = await query({ query: "livros" })
  const outro = await getClient().query({ query: "autores" })
  return <PreloadQuery query="livros"><h1>{data}|{outro.data}</h1></PreloadQuery>
}`,
  'app/api/entrar/route.ts': `import { lerSessao } from "@/lib/sessao"
export async function POST() { const s = await lerSessao(); s.guardar("Ana"); return Response.json({ ok: true }) }`,
}
const pwa = {
  ...base,
  'package.json': packed({ '@ducanh2912/next-pwa': '10' }),
  'next.config.mjs': `import withPWAInit from "@ducanh2912/next-pwa"
const withPWA = withPWAInit({ dest: "public", fallbacks: { document: "/~offline" } })
export default withPWA({})`,
}
const turbopack = {
  ...base,
  'package.json': packed({ '@serwist/turbopack': '9' }),
  'app/sw.ts': serwist['app/sw.ts'],
  'lib/nome.ts': serwist['lib/nome.ts'],
  'app/serwist/[path]/route.ts': `import { createSerwistRoute } from "@serwist/turbopack"
export const { dynamic, dynamicParams, revalidate, generateStaticParams, GET } = createSerwistRoute({ additionalPrecacheEntries: [{ url: "/~offline", revision: "1" }], swSrc: "app/sw.ts" })`,
  'components/registro.tsx': '"use client"\nexport { SerwistProvider } from "@serwist/turbopack/react"',
  'app/layout.tsx': `import { SerwistProvider } from "@/components/registro"
export default function RootLayout({ children }: { children: React.ReactNode }) { return <html lang="pt-BR"><body><SerwistProvider swUrl="/serwist/sw.js">{children}</SerwistProvider></body></html> }`,
}
const packages = {
  // The form that iron-session asks for.
  'sessao/package.json': JSON.stringify({ name: 'sessao', version: '1.0.0', type: 'module', exports: { types: './index.d.ts', default: './index.js' } }),
  'sessao/index.js': 'export const abrir = async (jar, { nome }) => ({ valor: jar.get(nome)?.value, guardar: (valor) => jar.set(nome, valor, { httpOnly: true, path: "/" }) })',
  'sessao/index.d.ts': `export interface CookieStore { get(name: string): { name: string; value: string } | undefined; set: { (name: string, value: string, options?: { httpOnly?: boolean; path?: string }): unknown; (options: { name: string; value: string }): unknown } }
export function abrir(jar: CookieStore, options: { nome: string }): Promise<{ valor: string | undefined; guardar(valor: string): void }>`,
  '@apollo/client/package.json': JSON.stringify({ name: '@apollo/client', version: '4.0.0', type: 'module', exports: { types: './index.d.ts', default: './index.js' } }),
  '@apollo/client/index.js': 'let n = 0\nexport class InMemoryCache {}\nexport class ApolloClient { id = ++n; async query({ query }) { return { data: query + this.id } } }',
  '@apollo/client/index.d.ts': 'export class InMemoryCache {}\nexport class ApolloClient { constructor(options: { cache: InMemoryCache }); query<T = string>(options: { query: string }): Promise<{ data: T }> }',
}
const browser = await launchBrowser()
try {
  for (const [path, text] of Object.entries(packages)) await put('node_modules/' + path, text)
  const read = (path) => readFile(join(app, path), 'utf8')
  const convert = async (name, files) => {
    const next = join(root, name)
    for (const [path, text] of Object.entries(files)) {
      await mkdir(dirname(join(next, path)), { recursive: true })
      await writeFile(join(next, path), text)
    }
    await rm(join(app, 'src'), { recursive: true, force: true })
    await rm(join(app, 'public'), { recursive: true, force: true })
    const done = spawnSync(process.execPath, [cli, 'migrate-next', next, '--write', '.', '--force'], { cwd: app, encoding: 'utf8' })
    assert.equal(done.status, 0, done.stdout + done.stderr)
    return read('MIGRACAO-NEXT.md')
  }
  const offline = async (base, log) => {
    const context = await browser.newContext({ locale: 'pt-BR' })
    const page = await context.newPage()
    await page.goto(base + '/')
    await page.evaluate(() => navigator.serviceWorker.ready.then(({ active }) => active.state === 'activated' || new Promise((done) => active.addEventListener('statechange', () => active.state === 'activated' && done()))))
    const saved = await page.evaluate(async () => (await Promise.all((await caches.keys()).map(async (name) => (await (await caches.open(name)).keys()).map(({ url }) => new URL(url).pathname)))).flat())
    for (const path of ['/style.css', '/_tessurix/navigation.js', '/~offline', '/foto%20grande%402x.txt']) assert.ok(saved.includes(path), path + ' in ' + saved + log())
    await page.goto(base + '/')
    await context.setOffline(true)
    await page.goto(base + '/outra').catch(() => {})
    assert.equal(await page.textContent('h1'), 'Sem rede')
    await context.close()
  }

  const report = await convert('serwist', serwist)
  assert.match(report, /changefreq/, 'an option of next-sitemap without an equivalent is in the report')
  assert.match(await read('src/pages/_routes.server.ts'), /origin: new URL\(process\.env\.SITE_URL \|\| ["']https:\/\/exemplo\.com\/["']\)\.origin[\s\S]*serviceWorker = \{ precache: \['\/~offline'\] \}/)
  assert.doesNotMatch(await read('package.json'), /next-sitemap/)
  const made = await build()
  assert.equal(made.status, 0, made.stdout + made.stderr)
  await serve('start', async (base, log) => {
    const map = await (await fetch(base + '/sitemap.xml')).text()
    assert.match(map, /https:\/\/exemplo\.com\/livros/)
    assert.doesNotMatch(map, /painel|interno/)
    const before = await fetch(base + '/painel')
    assert.match(await before.text(), /ninguém/)
    const login = await fetch(base + '/api/entrar', { method: 'POST', headers: { origin: base } })
    const [cookie] = login.headers.getSetCookie()
    assert.match(cookie, /^s=Ana;.*HttpOnly/i, log())
    assert.match(await (await fetch(base + '/painel', { headers: { cookie: 's=Ana' } })).text(), /<h1>Ana<\/h1>/)
    // One client for each request.
    const books = async () => /<h1>(?:livros)(\d+)(?:<!--.*?-->)*\|(?:<!--.*?-->)*autores(\d+)/.exec(await (await fetch(base + '/livros')).text())
    const [, a, b] = await books()
    const [, c] = await books()
    assert.equal(a, b)
    assert.notEqual(a, c)
    await offline(base, log)
  })

  assert.match(await convert('pwa', pwa), /next-pwa saiu/)
  assert.doesNotMatch(await read('package.json'), /next-pwa/)
  const again = await build()
  assert.equal(again.status, 0, again.stdout + again.stderr)
  await serve('start', offline)
  // Development does not keep files, and the worker still compiles.
  await serve('dev', async (base) => {
    assert.equal((await fetch(base + '/sw.js')).status, 200)
    const page = await browser.newPage({ locale: 'pt-BR' })
    await page.goto(base + '/')
    await page.waitForFunction(() => document.readyState === 'complete' && performance.getEntriesByName('tessurix:boot').length)
    await page.waitForTimeout(300)
    assert.equal(await page.evaluate(async () => (await navigator.serviceWorker.getRegistrations()).length), 0)
    await page.close()
  })

  await convert('turbopack', turbopack)
  assert.match(await read('src/pages/_layout.server.tsx'), /swUrl="\/sw\.js"/)
  assert.match(await read('src/pages/_routes.server.ts'), /serviceWorker = \{ register: false, precache: \['\/~offline'\] \}/)
  assert.match(await read('src/pages/_service-worker.ts'), /loja-v1|NOME/)
  await assert.rejects(read('src/pages/serwist/[path].server.ts'))
  console.log('ok migration tools')
} finally {
  await browser.close()
  await remove()
}
