// migrate-next: what a project with an error monitor, e-mails, PDFs and workers has. instrumentation, global-error, an env.ts of both sides,
// elements that go to a package instead of a page, files beside the code and the csp of the services.
import assert from 'node:assert/strict'
import { createServer } from 'node:http'
import { mkdir, readFile, readdir, rm, writeFile } from 'node:fs/promises'
import { spawn, spawnSync } from 'node:child_process'
import { dirname, join } from 'node:path'
import { installedApp, launchBrowser } from './tools/installed-app.mjs'

const own = { '@react-pdf/renderer': '^4.9.2', '@react-email/render': '^2.0.6', '@react-email/text': '^0.1.5' }
const { app, root, cli, put, build, serve, remove } = await installedApp('migracao-servicos', {
  '@tessurix/react': '', react: '^19', 'react-dom': '^19', '@types/react': '^19', '@types/react-dom': '^19', '@types/node': '^24', ...own,
})
const next = join(root, 'next-servicos')
const files = {
  'package.json': JSON.stringify({ name: 'servicos', dependencies: { next: '16.0.0', react: '^19', 'react-dom': '^19', monitor: '1', peca: '1', ...own }, devDependencies: { '@types/node': '^24' } }),
  'tsconfig.json': JSON.stringify({ compilerOptions: { jsx: 'preserve', paths: { '@/*': ['./*'] } } }),
  'instrumentation.ts': `import { capture } from "monitor"
export async function register() {
  if (process.env.NEXT_RUNTIME === "nodejs") await import("./monitor.server.config")
  if (process.env.NEXT_RUNTIME === "edge") {
    await import("./monitor.edge.config")
  }
}
export const onRequestError = capture`,
  'monitor.server.config.ts': 'import { init } from "monitor"\ninit("servidor")',
  'monitor.edge.config.ts': 'import { init } from "monitor"\ninit("edge")',
  'instrumentation-client.ts': `const quem = globalThis as unknown as { visitas: string[] }
quem.visitas = ["inicio"]
export function onRouterTransitionStart(url: string, tipo: "push" | "replace" | "traverse") { quem.visitas.push(tipo + " " + new URL(url, location.href).pathname) }`,
  'env.ts': `const definir = <T extends Record<string, string | undefined>>(valores: T) => valores
export const env = definir({ SEGREDO: process.env.SEGREDO, NEXT_PUBLIC_API_URL: process.env.NEXT_PUBLIC_API_URL })`,
  'app/layout.tsx': `import Link from "next/link"
export const metadata = { title: "Serviços" }
export default function RootLayout({ children }: { children: React.ReactNode }) { return <html lang="pt-BR"><body><Link href="/trabalho">Trabalho</Link>{children}</body></html> }`,
  'app/global-error.tsx': `"use client"
export default function GlobalError({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  return <html lang="pt-BR"><body className="falha"><h1>Algo deu errado</h1><p id="id">{error.digest}</p><button onClick={reset}>De novo</button></body></html>
}`,
  'app/page.tsx': 'export default function Home() { return <h1>Início</h1> }',
  'app/falha/page.tsx': 'export const dynamic = "force-dynamic"\nexport default async function Falha() { throw new Error("falha da página") }',
  'app/previa/page.tsx': 'import { BemVindo } from "@/emails/bem-vindo"\nexport default function Previa() { return <main><h1>Prévia</h1><BemVindo nome="Bia" /></main> }',
  'app/trabalho/page.tsx': 'import { Soma } from "@/components/soma"\nexport default function Trabalho() { return <main><h1>Trabalho</h1><Soma /></main> }',
  'app/api/erro/[id]/route.ts': 'export async function GET() { throw new Error("falha da rota") }',
  'app/api/visto/route.ts': 'import { seen } from "monitor"\nimport { env } from "@/env"\nimport { cor } from "peca"\nexport const dynamic = "force-dynamic"\nexport async function GET() { return Response.json({ seen, segredo: env.SEGREDO, cor }) }',
  'app/api/recibo/route.tsx': `import { renderToBuffer } from "@react-pdf/renderer"
import { type NextRequest } from "next/server"
import { Recibo } from "@/lib/recibo"
export async function GET(request: NextRequest) {
  const buffer = await renderToBuffer(<Recibo nome={request.nextUrl.searchParams.get("nome") ?? "Ana"} />)
  return new Response(new Uint8Array(buffer), { headers: { "Content-Type": "application/pdf" } })
}`,
  'app/api/email/route.ts': 'import { escrever } from "@/lib/enviar"\nexport async function GET() { return new Response(await escrever("Ana"), { headers: { "content-type": "text/html" } }) }',
  'app/api/modelo/route.ts': `import { readFile } from "node:fs/promises"
import { Worker } from "node:worker_threads"
export const dynamic = "force-dynamic"
export async function GET() {
  const lido = await readFile(new URL("./modelo.txt", import.meta.url), "utf8")
  const pedido = await fetch(new URL("./modelo.txt", import.meta.url)).then((r) => r.text())
  const conta = await new Promise((resolve, reject) => { const w = new Worker(new URL("../../../lib/conta.ts", import.meta.url), { workerData: 21 }); w.on("message", resolve); w.on("error", reject) })
  return Response.json({ lido, pedido, conta })
}`,
  'app/api/modelo/modelo.txt': 'Olá, modelo',
  'lib/conta.ts': 'import { parentPort, workerData } from "node:worker_threads"\nimport { vezes } from "./vezes"\nparentPort?.postMessage(vezes(workerData as number))',
  'lib/vezes.ts': 'export const vezes = (n: number) => n * 2',
  'lib/enviar.tsx': 'import { render } from "@react-email/render"\nimport { BemVindo } from "@/emails/bem-vindo"\nexport const escrever = (nome: string) => render(<BemVindo nome={nome} />)',
  'lib/recibo.tsx': `import { Document, Page, StyleSheet, Text } from "@react-pdf/renderer"
const styles = StyleSheet.create({ page: { padding: 30 } })
export function Recibo({ nome }: { nome: string }) { return <Document title="Recibo"><Page size="A4" style={styles.page}><Text>Recibo de {nome}</Text></Page></Document> }`,
  'emails/bem-vindo.tsx': `import { Text } from "@react-email/text"
import { Rodape } from "./rodape"
export function BemVindo({ nome }: { nome: string }) { return <div className="carta"><Text style={{ color: "red" }}>Olá, {nome}</Text><Rodape /></div> }`,
  'emails/rodape.tsx': 'export const Rodape = () => <p className="rodape">Até logo</p>',
  'components/soma.tsx': `"use client"
import { useEffect, useState } from "react"
import { env } from "@/env"
export function Soma() {
  const [texto, setTexto] = useState("")
  const [foto, setFoto] = useState("")
  const [segredo, setSegredo] = useState("")
  useEffect(() => {
    setSegredo(String(env.SEGREDO))
    const ouvir = (nome: string, w: Worker) => { w.onmessage = (e) => { setTexto((t) => t + nome + e.data + ";"); w.terminate() }; w.postMessage(4) }
    ouvir("modulo", new Worker(new URL("../lib/soma.worker.ts", import.meta.url), { type: "module" }))
    ouvir("classico", new Worker(new URL("../lib/soma.worker.ts", import.meta.url)))
    fetch(new URL("./dados.txt", import.meta.url)).then((r) => r.text()).then((t) => setTexto((x) => x + t + ";"))
    fetch(env.NEXT_PUBLIC_API_URL + "/oi").then((r) => r.text()).then((t) => setTexto((x) => x + t + ";"))
    setFoto(URL.createObjectURL(new Blob(['<svg xmlns="http://www.w3.org/2000/svg" width="7" height="7"/>'], { type: "image/svg+xml" })))
  }, [])
  return <div><p id="texto">{texto}</p>{foto && <img id="foto" src={foto} alt="" />}<p id="segredo">{segredo}</p></div>
}`,
  'components/dados.txt': 'dados do navegador',
  'lib/soma.worker.ts': 'import { vezes } from "./vezes"\nself.onmessage = (event: MessageEvent<number>) => { self.postMessage(vezes(event.data)) }',
}
const packages = {
  'monitor/package.json': JSON.stringify({ name: 'monitor', version: '1.0.0', type: 'module', exports: { types: './index.d.ts', default: './index.js' } }),
  'monitor/index.js': `export const seen = (globalThis[Symbol.for('monitor')] ??= [])
export const init = (name) => { seen.push(name) }
export const capture = (error, request, context) => { seen.push([error.message, request.method, request.path, typeof request.headers.host, context]) }`,
  'monitor/index.d.ts': `export const seen: unknown[]
export function init(name: string): void
export function capture(error: unknown, request: { path: string; method: string; headers: Record<string, string | string[] | undefined> }, context: { routerKind: string; routePath: string; routeType: string }): void`,
  // Its own files, asked by a require made for the module.
  'peca/package.json': JSON.stringify({ name: 'peca', version: '1.0.0', type: 'module', exports: { types: './index.d.ts', default: './index.js' } }),
  'peca/index.js': "import { createRequire } from 'node:module'\nconst require = createRequire(import.meta.url)\nconst { sep } = require('node:path')\nexport const { cor } = sep ? require('./dados.json') : {}",
  'peca/index.d.ts': 'export const cor: string',
  'peca/dados.json': '{"cor":"azul"}',
}
const api = createServer((_, res) => res.writeHead(200, { 'access-control-allow-origin': '*' }).end('oi da api')).listen(0, '127.0.0.1')
await new Promise((done) => api.once('listening', done))
const env = { SEGREDO: 'so-no-servidor', PUBLIC_API_URL: 'http://127.0.0.1:' + api.address().port }
const browser = await launchBrowser()
try {
  for (const [path, text] of Object.entries(files)) {
    await mkdir(dirname(join(next, path)), { recursive: true })
    await writeFile(join(next, path), text)
  }
  for (const [path, text] of Object.entries(packages)) await put('node_modules/' + path, text)
  await rm(join(app, 'src/pages/index.tsx'), { force: true })
  const done = spawnSync(process.execPath, [cli, 'migrate-next', next, '--write', '.', '--force'], { cwd: app, encoding: 'utf8' })
  assert.equal(done.status, 0, done.stdout + done.stderr)
  const read = (path) => readFile(join(app, path), 'utf8')
  const report = await read('MIGRACAO-NEXT.md')
  assert.doesNotMatch(report, /global-error|instrumentation|não usado/)
  assert.doesNotMatch(await read('src/pages/_instrumentation.server.ts'), /edge/)
  assert.match(await read('src/env.ts'), /typeof window === 'undefined' \? process\.env\.SEGREDO : undefined/)

  /** What both servers answer. */
  const check = async (base, log) => {
    const json = (path) => fetch(base + path).then((r) => r.json())
    assert.deepEqual(await json('/api/modelo'), { lido: 'Olá, modelo', pedido: 'Olá, modelo', conta: 42 }, log())
    assert.equal((await fetch(base + '/api/erro/7?a=1')).status, 500)
    const { seen, segredo, cor } = await json('/api/visto')
    assert.deepEqual([segredo, cor, seen[0]], ['so-no-servidor', 'azul', 'servidor'])
    assert.deepEqual(seen[1], ['falha da rota', 'GET', '/api/erro/7?a=1', 'string', { routerKind: 'App Router', routePath: '/api/erro/[id]', routeType: 'route', renderSource: 'server-rendering' }])
    const pdf = await fetch(base + '/api/recibo?nome=Bia')
    assert.equal(pdf.status, 200, log())
    assert.equal(Buffer.from(await pdf.arrayBuffer()).subarray(0, 5).toString(), '%PDF-')
    const letter = await fetch(base + '/api/email').then((r) => r.text())
    assert.match(letter, /class="carta"/)
    assert.match(letter, /Até logo/)
    assert.match(await fetch(base + '/previa').then((r) => r.text()), /class="carta"[\s\S]*Bia/)
  }
  const visit = async (base, log) => {
    const page = await browser.newPage({ locale: 'pt-BR' })
    const problems = []
    page.on('pageerror', (error) => problems.push(String(error)))
    page.on('console', (item) => item.type() === 'error' && !/favicon/.test(item.location().url) && problems.push(item.text()))
    await page.goto(base + '/')
    await page.waitForFunction(() => performance.getEntriesByName('tessurix:boot').length)
    await page.getByRole('link', { name: 'Trabalho' }).click()
    await page.waitForFunction(() => new Set(document.querySelector('#texto')?.textContent.split(';')).size === 5, undefined, { timeout: 15000 }).catch(() => {})
    // React runs each effect twice in development.
    const texts = [...new Set((await page.locator('#texto').textContent()).split(';').filter(Boolean))].sort()
    assert.deepEqual(texts, ['classico8', 'dados do navegador', 'modulo8', 'oi da api'], problems.join('\n') + log())
    assert.equal(await page.locator('#segredo').textContent(), 'undefined')
    await page.waitForFunction(() => document.querySelector('#foto')?.naturalWidth === 7)
    assert.deepEqual(await page.evaluate(() => globalThis.visitas), ['inicio', 'push /trabalho'])
    assert.deepEqual(problems, [])
    return page
  }
  const made = build(env)
  assert.equal(made.status, 0, made.stdout + made.stderr)
  await serve('start', async (base, log) => {
    await check(base, log)
    const page = await visit(base, log)
    // The page of global-error, inside the document of the site.
    await page.goto(base + '/falha')
    assert.equal(await page.locator('.falha h1').textContent(), 'Algo deu errado')
    assert.ok(await page.locator('#id').textContent())
    assert.equal(await page.locator('html').count(), 1)
    await page.close()
  }, env)

  // The files beside the code go along with the server.
  const folder = join(app, 'pronto')
  const alone = build(env, '--standalone', 'pronto')
  assert.equal(alone.status, 0, alone.stdout + alone.stderr)
  const child = spawn(process.execPath, ['server.mjs'], { cwd: folder, env: { ...process.env, ...env, PORT: '0' }, stdio: ['ignore', 'pipe', 'pipe'] })
  let log = ''
  for (const stream of [child.stdout, child.stderr]) stream.on('data', (data) => (log += data))
  try {
    for (let n = 0; n < 200 && !/Tessurix \d+/.test(log); n++) await new Promise((done) => setTimeout(done, 100))
    await check('http://127.0.0.1:' + /Tessurix (\d+)/.exec(log)[1], () => log)
  } finally {
    child.kill()
  }

  // The function of Vercel has them too.
  const vercel = build(env, '--vercel')
  assert.equal(vercel.status, 0, vercel.stdout + vercel.stderr)
  const inside = await readdir(join(app, '.vercel/output/functions/tessurix.func/.tessurix'))
  assert.ok(inside.some((name) => /^file-[a-f0-9]{24}\.txt$/.test(name)) && inside.some((name) => /^file-[a-f0-9]{24}\.mjs$/.test(name)), inside.join())

  // Twice, so the second build finds the first one stored.
  for (let n = 0; n < 2; n++) await serve('dev', async (base, log) => {
    await check(base, log)
    await (await visit(base, log)).close()
  }, env)
  console.log('PASS instrumentation, global-error, e-mails, PDFs, workers and services')
} finally {
  await browser.close()
  api.close()
  await remove()
}
