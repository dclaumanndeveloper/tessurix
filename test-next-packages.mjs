// Packages written for Next.js, installed in a converted site: next/headers, next/cache, next/server, next/web-vitals,
// next/constants and next/package.json receive the equivalents of Tessurix, and the fonts of geist become fonts of the site.
// A package with WebAssembly runs from node_modules, and an error outside a request keeps the server open.
// next-safe-action keeps its state inside the provider of a layout, and cache() of React runs once in each page.
import assert from 'node:assert/strict'
import { mkdir, readFile, readdir, rm, writeFile } from 'node:fs/promises'
import { spawnSync } from 'node:child_process'
import { dirname, join } from 'node:path'
import { installedApp, launchBrowser } from './tools/installed-app.mjs'

const own = { geist: '^1.7.0', '@vercel/analytics': '^1.6.1', 'next-safe-action': '^8.0.0', 'nextjs-toploader': '^3.8.16', zod: '^4.1.0' }
const { app, root, cli, put, build, serve, remove } = await installedApp('pacotes-next', { '@tessurix/react': '', react: '^19', 'react-dom': '^19', '@types/react': '^19', '@types/react-dom': '^19', ...own })
const next = join(root, 'next-pacotes')
const files = {
  'app/layout.tsx': `import { GeistSans } from "geist/font/sans"
import { GeistMono as Mono } from "geist/font/mono"
import { Analytics } from "@vercel/analytics/next"
import { Vitals } from "exemplo/client"
import NextTopLoader from "nextjs-toploader"
import { Tema } from "@/components/tema"
import { ler } from "@/lib/dados"
export const metadata = { title: "Pacotes" }
export default async function RootLayout({ children }: { children: React.ReactNode }) {
  const vez = await ler("a")
  return (
    <html lang="pt-BR" className={\`\${GeistSans.variable} \${Mono.variable}\`}>
      <body className={GeistSans.className}><i id="layout">{vez}</i><NextTopLoader color="#f00" /><Tema>{children}</Tema><code className={Mono.className}>mono</code><Vitals /><Analytics /></body>
    </html>
  )
}`,
  'app/page.tsx': `import { session, count, versions } from "exemplo/server"
export default async function Home() {
  const s = await session()
  const [a, b] = [await count("a"), await count("b")]
  return <main><p id="s">{JSON.stringify(s)}</p><p id="n">{a + "," + b}</p><p id="v">{versions()}</p></main>
}`,
  'app/api/entrar/route.ts': `import { enter } from "exemplo/server"
export const POST = enter`,
  'app/api/limpar/route.ts': `import { clear } from "exemplo/server"
export async function POST() { return clear() }`,
  'middleware.ts': `import { guard } from "exemplo/middleware"
export default guard({ closed: "/fechado" })
export const config = { matcher: ["/((?!_next).*)"] }`,
  'app/fechado/page.tsx': `export default function Fechado() { return <h1>Fechado</h1> }`,
  'app/tarefas/page.tsx': `import { Nova } from "@/components/nova"
import { ler, tarefas } from "@/lib/dados"
export const dynamic = "force-dynamic"
export async function generateMetadata() { return { title: await ler("a") } }
export default async function Tarefas() {
  return <main><h1>Tarefas</h1><p id="vez">{String([await ler("a"), await ler("a"), await ler("b")])}</p><ul>{tarefas.map((item) => <li key={item}>{item}</li>)}</ul><Nova /></main>
}`,
  'app/acoes.ts': `"use server"
import { z } from "zod"
import { revalidatePath } from "next/cache"
import { cliente, Recusa } from "@/lib/cliente"
import { tarefas } from "@/lib/dados"
export const criar = cliente.inputSchema(z.object({ titulo: z.string().min(3, "Curto") })).action(async ({ parsedInput: { titulo }, ctx }) => {
  if (titulo === "ruim") throw new Recusa("Título ruim")
  tarefas.push(titulo + " de " + ctx.nome)
  revalidatePath("/tarefas")
  return { titulo }
})`,
  'lib/cliente.ts': `import { createSafeActionClient } from "next-safe-action"
import { cookies } from "next/headers"
export class Recusa extends Error {}
export const cliente = createSafeActionClient({ handleServerError: (e) => (e instanceof Recusa ? e.message : "Erro") })
  .use(async ({ next }) => next({ ctx: { nome: (await cookies()).get("id")?.value ?? "visitante" } }))`,
  // One list for the page and for the action, and one reading for the layout and the page.
  'lib/dados.ts': `import { cache } from "react"
export const tarefas: string[] = ["Primeira"]
let vezes = 0
export const ler = cache(async (nome: string) => nome + ++vezes)`,
  'components/tema.tsx': `"use client"
import { createContext, useContext, useState } from "react"
const Contexto = createContext("claro")
export function Tema({ children }: { children: React.ReactNode }) { const [tema] = useState("escuro"); return <Contexto.Provider value={tema}>{children}</Contexto.Provider> }
export const useTema = () => useContext(Contexto)`,
  'components/nova.tsx': `"use client"
import { useState } from "react"
import { useAction } from "next-safe-action/hooks"
import { criar } from "@/app/acoes"
import { useTema } from "./tema"
export function Nova() {
  const [titulo, setTitulo] = useState("")
  const { execute, result } = useAction(criar, { onSuccess: () => setTitulo("") })
  return (
    <form onSubmit={(e) => { e.preventDefault(); execute({ titulo }) }}>
      <input aria-label="titulo" value={titulo} onChange={(e) => setTitulo(e.target.value)} />
      <button>Criar em {useTema()}</button>
      <p id="r">{result.data?.titulo ?? result.serverError ?? result.validationErrors?.titulo?._errors?.[0] ?? ""}</p>
    </form>
  )
}`,
  'app/globals.css': `body { margin: 0 }`,
  'app/maquina/page.tsx': `import { dobro, vezes } from "maquina"
import { quatro } from "ponte"
import { Marca } from "@/components/marca"
export const dynamic = "force-dynamic"
export default async function Maquina() {
  const antes = vezes()
  const contas = [await dobro(21), await quatro(3)]
  return <main><p id="contas">{contas.join()} {vezes() - antes}</p><Marca /></main>
}`,
  'components/marca.tsx': `"use client"
import { useState } from "react"
import { useRouter } from "next/navigation"
export function Marca() {
  const [marcada, setMarcada] = useState(false)
  const [confiavel, setConfiavel] = useState("")
  const router = useRouter()
  return <><input type="checkbox" checked={marcada} onChange={(e) => { setMarcada(e.target.checked); setConfiavel(String(e.nativeEvent.isTrusted)) }} /><p id="marca">{marcada ? "sim" : "não"} {confiavel}</p><button onClick={() => router.push("/maquina?")}>Limpar</button></>
}`,
  'app/api/solta/route.ts': `export function GET() {
  void Promise.reject(new Error("promessa solta"))
  setTimeout(() => { throw new Error("erro solto") })
  return new Response("ok")
}`,
}
// Both forms in which packages are published.
const library = {
  'package.json': JSON.stringify({ name: 'exemplo', version: '1.0.0', exports: { './server': { types: './server.d.ts', default: './server.js' }, './client': { types: './client.d.ts', default: './client.js' }, './middleware': { types: './middleware.d.ts', default: './middleware.cjs' } } }),
  'server.js': `import { cookies, headers, draftMode } from 'next/headers'
import { unstable_cache, revalidateTag, unstable_noStore } from 'next/cache.js'
import { NextResponse, after, userAgent } from 'next/server'
import { PHASE_PRODUCTION_BUILD } from 'next/constants'
import pkg from 'next/package.json'
let runs = 0
export async function session() {
  unstable_noStore()
  const jar = await cookies()
  const { isEnabled } = await draftMode()
  const list = await headers()
  return { id: jar.get('id')?.value ?? null, all: jar.getAll().length, size: jar.size, names: [...jar].map(([name, { value }]) => name + value), has: jar.has('id'), draft: isEnabled, via: list.get('x-via'), bot: userAgent({ headers: list }).isBot }
}
export const count = unstable_cache(async (name) => name + ++runs, ['count'], { tags: ['count'] })
export const versions = () => PHASE_PRODUCTION_BUILD + ' ' + pkg.version.split('.')[0]
export async function enter(request) {
  const { id } = await request.json()
  const jar = await cookies()
  jar.set('id', id, { path: '/' }).set({ name: 'outro', value: '1', httpOnly: true })
  after(() => console.log('entrou ' + id))
  return NextResponse.json({ ok: true })
}
export async function clear() {
  revalidateTag('count', { expire: 0 })
  ;(await cookies()).delete('id')
  return new NextResponse(null, { status: 204 })
}`,
  'server.d.ts': `export function session(): Promise<Record<string, unknown>>
export function count(name: string): Promise<string>
export function versions(): string
export function enter(request: Request): Promise<Response>
export function clear(): Promise<Response>`,
  'client.js': `'use client'
import { useReportWebVitals } from 'next/web-vitals'
const save = (metric) => { (globalThis.vitals ??= []).push(metric.name) }
export function Vitals() { useReportWebVitals(save); return null }`,
  'client.d.ts': 'export function Vitals(): null',
  'middleware.cjs': `const { NextResponse } = require('next/server')
exports.guard = ({ closed }) => (request) => {
  if (request.nextUrl.pathname === '/antigo') return NextResponse.redirect(new URL('/', request.url))
  if (request.nextUrl.searchParams.has('fechar')) { const url = request.nextUrl.clone(); url.pathname = closed; url.search = ''; return NextResponse.rewrite(url) }
  const headers = new Headers(request.headers)
  headers.set('x-via', 'exemplo:' + (request.cookies.get('id')?.value ?? ''))
  const response = NextResponse.next({ request: { headers } })
  response.cookies.set('visto', 'sim')
  return response
}`,
  'middleware.d.ts': `export function guard(options: { closed: string }): (request: any) => Response`,
}
// It reads a file from beside its code, which only exists in node_modules. Another package uses the same copy.
const machine = {
  'maquina/package.json': JSON.stringify({ name: 'maquina', version: '1.0.0', type: 'module', exports: { types: './index.d.ts', default: './index.js' } }),
  'maquina/index.js': `import { readFile } from 'node:fs/promises'
let count = 0
const ready = readFile(new URL('./dobro.wasm', import.meta.url)).then((bytes) => WebAssembly.instantiate(bytes))
export const vezes = () => count
export async function dobro(n) { count++; return (await ready).instance.exports.d(n) }`,
  'maquina/index.d.ts': 'export function dobro(n: number): Promise<number>\nexport function vezes(): number',
  'maquina/dobro.wasm': Buffer.from('0061736d0100000001060160017f017f03020100070501016400000a09010700200020006a0b', 'hex'),
  'ponte/package.json': JSON.stringify({ name: 'ponte', version: '1.0.0', type: 'module', exports: { types: './index.d.ts', default: './index.js' } }),
  'ponte/index.js': "import { dobro } from 'maquina'\nexport const quatro = async (n) => dobro(await dobro(n))",
  'ponte/index.d.ts': 'export function quatro(n: number): Promise<number>',
}
const browser = await launchBrowser()
try {
  files['package.json'] = JSON.stringify({ name: 'pacotes', dependencies: { next: '16', react: '19', 'react-dom': '19', exemplo: '1', maquina: '1', ponte: '1', ...own } })
  files['tsconfig.json'] = JSON.stringify({ compilerOptions: { jsx: 'preserve', paths: { '@/*': ['./*'] } } })
  for (const [path, text] of Object.entries(files)) {
    await mkdir(dirname(join(next, path)), { recursive: true })
    await writeFile(join(next, path), text)
  }
  for (const [path, text] of Object.entries(library)) await put('node_modules/exemplo/' + path, text)
  for (const [path, text] of Object.entries(machine)) await put('node_modules/' + path, text)
  await rm(join(app, 'src/pages/index.tsx'), { force: true })
  const done = spawnSync(process.execPath, [cli, 'migrate-next', next, '--write', '.', '--force'], { cwd: app, encoding: 'utf8' })
  assert.equal(done.status, 0, done.stdout + done.stderr)
  const read = (path) => readFile(join(app, path), 'utf8')
  assert.doesNotMatch(await read('MIGRACAO-NEXT.md'), /geist|\| fonte|next\//i)
  // The files of the fonts go along, so their package is not needed any more.
  assert.deepEqual((await readdir(join(app, 'public/fonts'))).sort(), ['Geist-Variable.woff2', 'GeistMono-Variable.woff2'])
  assert.match(await read('src/pages/_routes.server.ts'), /localFont\(\{ family: 'GeistSans', src: '\/fonts\/Geist-Variable\.woff2', weight: ["']100 900["'] \}\)/)
  assert.match(await read('src/style.css'), /\.font-geist-mono-variable \{\n {2}--font-geist-mono: 'GeistMono', 'GeistMono Fallback', ui-monospace,/)
  assert.match(await read('src/lib/dados.server.ts'), /import \{ remember \} from '@tessurix\/runtime'[\s\S]*export const ler = remember\(async/)
  const doors = 'src/pages/api/actions/acoes.server.ts'
  await put(doors, (await read(doors)).replace('() => false', '() => true'))
  const made = build()
  assert.equal(made.status, 0, made.stdout + made.stderr)
  await serve('start', async (base, log) => {
    const shown = async (path = '/', headers = {}) => {
      const answer = await fetch(base + path, { headers })
      const html = await answer.text()
      const text = (id) => new RegExp('id="' + id + '">([^<]*)<').exec(html)?.[1].replaceAll('&quot;', '"')
      return { html, answer, session: text('s') && JSON.parse(text('s')), count: text('n'), version: text('v') }
    }
    const first = await shown()
    assert.equal(first.answer.status, 200, first.answer.headers.get('location') + log())
    assert.match(first.html, /<html[^>]*class="font-geist-sans-variable font-geist-mono-variable"/)
    assert.deepEqual(first.session, { id: null, all: 1, size: 1, names: ['vistosim'], has: false, draft: false, via: 'exemplo:', bot: false })
    assert.match(first.answer.headers.get('set-cookie'), /^visto=sim; Path=\/$/)
    assert.equal(first.count, 'a1,b2')
    assert.equal(first.version, 'phase-production-build 16')
    assert.equal((await shown()).count, 'a1,b2')
    const entered = await fetch(base + '/api/entrar', { method: 'POST', headers: { origin: base }, body: '{"id":"ana"}' })
    assert.deepEqual(await entered.json(), { ok: true }, log())
    // As in Next.js, the page reads the cookie that does not ask for httpOnly.
    const sent = entered.headers.getSetCookie()
    assert.match(sent.find((line) => line.startsWith('id=')), /^id=ana; Path=\/(?!.*HttpOnly)/)
    assert.match(sent.find((line) => line.startsWith('outro=')), /HttpOnly/)
    for (let n = 0; n < 50 && !log().includes('entrou ana'); n++) await new Promise((done) => setTimeout(done, 50))
    assert.match(log(), /entrou ana/)
    const { session } = await shown('/', { cookie: 'id=ana' })
    assert.equal(session.id, 'ana')
    assert.equal(session.via, 'exemplo:ana')
    const cleared = await fetch(base + '/api/limpar', { method: 'POST', headers: { origin: base } })
    assert.equal(cleared.status, 204, log())
    assert.equal((await shown()).count, 'a3,b4')
    assert.match((await shown('/?fechar=1')).html, /<h1>Fechado<\/h1>/)
    const moved = await fetch(base + '/antigo', { redirect: 'manual' })
    assert.equal(moved.status, 307)
    assert.equal(new URL(moved.headers.get('location'), base).pathname, '/')

    const page = await browser.newPage({ locale: 'pt-BR' })
    const errors = []
    page.on('pageerror', (error) => errors.push(String(error)))
    await page.goto(base)
    await page.waitForFunction(() => globalThis.vitals?.includes('FCP'))
    assert.equal(await page.evaluate(() => document.fonts.ready.then(() => document.fonts.check('16px GeistSans') && [...document.fonts].some((font) => font.family.includes('GeistSans') && font.status === 'loaded'))), true)
    // The component of the package found the address of the page.
    assert.equal(await page.evaluate(() => document.querySelectorAll('script[src*="_vercel/insights"]').length), 1)
    await page.goto(base + '/tarefas')
    await page.waitForFunction(() => performance.getEntriesByName('tessurix:boot').length)
    const [one, two, other] = (await page.textContent('#vez')).split(',')
    assert.deepEqual([one, await page.textContent('#layout'), await page.title()], [two, two, two])
    assert.notEqual(one, other)
    // The library of actions keeps its result when the page receives the new list, inside the provider of the layout.
    const send = async (title, answer) => {
      await page.getByLabel('titulo').fill(title)
      await page.getByRole('button', { name: 'Criar em escuro' }).click()
      await page.waitForFunction((text) => document.querySelector('#r').textContent === text, answer)
    }
    await send('ab', 'Curto')
    await send('ruim', 'Título ruim')
    await send('Nova', 'Nova')
    await page.getByText('Nova de visitante').waitFor()
    assert.equal(await page.textContent('#r'), 'Nova')
    assert.equal(await page.inputValue('input'), '')

    assert.equal((await page.goto(base + '/maquina')).status(), 200, log())
    assert.equal(await page.textContent('#contas'), '42,12 3')
    await page.waitForFunction(() => performance.getEntriesByName('tessurix:boot').length)
    // The first click goes straight to the component.
    await page.locator('input').check()
    assert.equal(await page.textContent('#marca'), 'sim true')
    await page.getByRole('button', { name: 'Limpar' }).click()
    await page.waitForFunction(() => history.length > 3)
    assert.equal(page.url(), base + '/maquina')
    // One that comes before the code is repeated when the code arrives.
    let open
    const held = new Promise((done) => (open = done))
    await page.route('**/_tessurix/*.js', (route) => (route.request().url().endsWith('/navigation.js') ? route.continue() : held.then(() => route.continue())))
    await page.goto(base + '/maquina', { waitUntil: 'commit' })
    await page.waitForRequest(/_tessurix\/(?!navigation)[^/]+\.js$/)
    await page.waitForTimeout(500)
    await page.locator('input').click()
    assert.equal(await page.textContent('#marca'), 'não ')
    await page.waitForTimeout(300)
    open()
    await page.waitForFunction(() => /^sim/.test(document.querySelector('#marca').textContent))
    assert.equal(await page.locator('input').isChecked(), true)
    // An error that nobody waits for does not close the server.
    assert.equal(await (await fetch(base + '/api/solta')).text(), 'ok')
    for (let n = 0; n < 50 && !log().includes('erro solto'); n++) await new Promise((done) => setTimeout(done, 50))
    assert.match(log(), /unhandledRejection: Error: promessa solta[\s\S]*uncaughtException: Error: erro solto/)
    assert.equal((await fetch(base + '/maquina')).status, 200)
    assert.deepEqual(errors, [], log())
  })
  // A package that calls next/font by itself is explained.
  await put('node_modules/exemplo/client.js', library['client.js'] + "\nimport local from 'next/font/local'\nexport const f = local({ src: './a.woff2' })")
  const refused = build()
  assert.notEqual(refused.status, 0)
  assert.match(refused.stdout + refused.stderr, /Este pacote usa next\/font\. Declare a fonte com localFont\(\)/)
  console.log('Packages of Next.js: headers, cache, server, web-vitals, constants, middleware and the fonts of geist')
} finally {
  await browser.close()
  await remove()
}
