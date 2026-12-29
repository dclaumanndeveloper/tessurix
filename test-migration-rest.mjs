// migrate-next: intercepted routes from two levels up and from the root, a script before everything, the hooks of forms of React and the edge runtime.
import assert from 'node:assert/strict'
import { mkdir, readdir, readFile, rm, writeFile } from 'node:fs/promises'
import { spawnSync } from 'node:child_process'
import { Agent, get as request } from 'node:http'
import { dirname, join } from 'node:path'
import { installedApp, launchBrowser } from './tools/installed-app.mjs'

const { app, root, cli, build, serve, remove } = await installedApp('migracao-resto', {
  '@tessurix/react': '', react: '^19', 'react-dom': '^19', '@types/react': '^19', '@types/react-dom': '^19', '@types/node': '^24',
})
const region = (name) => `export default function Layout({ children, janela }: { children: React.ReactNode; janela: React.ReactNode }) { return <section id="${name}">{children}<aside>{janela}</aside></section> }`
const files = {
  'tsconfig.json': JSON.stringify({ compilerOptions: { jsx: 'preserve', paths: { '@/*': ['./*'] } } }),
  'package.json': JSON.stringify({ name: 'loja', dependencies: { next: '16.5.3', react: '^19', 'react-dom': '^19' } }),
  'public/antes.js': 'window.ordem = ["antes " + document.querySelectorAll("[data-tx-island]").length, document.readyState]; performance.mark("antes")',
  'app/layout.tsx': `import Script from "next/script"
export const metadata = { title: "Loja" }
export default function RootLayout({ children }: { children: React.ReactNode }) { return <html lang="pt-BR"><head><Script id="cabeca" strategy="beforeInteractive">{"window.cabeca = !document.querySelector('h1')"}</Script></head><body>{children}<Script src="/antes.js" strategy="beforeInteractive" /></body></html> }`,
  'app/page.tsx': 'import { Formulario } from "./formulario"\nexport default function Home() { return <main><h1>Início</h1><Formulario /></main> }',
  'app/lenta/page.tsx': 'import { Suspense } from "react"\nimport { Formulario } from "../formulario"\nexport const dynamic = "force-dynamic"\nasync function Tarde() { await new Promise((ok) => setTimeout(ok, 2500)); return <h2>Chegou</h2> }\nexport default function Lenta() { return <main><h1>Lenta</h1><Formulario /><Suspense fallback={<h2>Esperando</h2>}><Tarde /></Suspense></main> }',
  'app/acoes.ts': '"use server"\nconst textos: string[] = ["primeiro"]\nexport async function guardar(texto: string) { await new Promise((ok) => setTimeout(ok, 700)); if (texto === "ruim") throw new Error("não"); textos.push(texto + "!"); return [...textos] }',
  'app/formulario.tsx': `"use client"
import { useOptimistic, useState } from "react"
import { useFormStatus } from "react-dom"
import { guardar } from "./acoes"
function Enviar() { const { pending, data, method } = useFormStatus(); return <button id="enviar" disabled={pending}>{pending ? "enviando " + data?.get("texto") + " " + method : "enviar"}</button> }
export function Formulario() {
  const [lista, mudar] = useState(["primeiro"])
  const [vista, somar] = useOptimistic(lista, (atual: string[], novo: string) => [...atual, novo + " (indo)"])
  return <form action={async (dados) => { const texto = String(dados.get("texto")); somar(texto); try { mudar(await guardar(texto)) } catch {} }}><input name="texto" /><Enviar /><ul>{vista.map((texto) => <li key={texto}>{texto}</li>)}</ul></form>
}`,
  // (..)(..): two levels up. (...): from the root.
  'app/loja/pecas/layout.tsx': region('pecas'),
  'app/loja/pecas/page.tsx': 'import Link from "next/link"\nexport default function Pecas() { return <main><h1>Peças</h1><Link href="/foto/1">Foto</Link> <Link href="/ajuda/frete/sul">Ajuda</Link></main> }',
  'app/loja/pecas/@janela/default.tsx': 'export default function Nada() { return null }',
  'app/loja/pecas/@janela/(..)(..)foto/[id]/page.tsx': 'export default async function Foto({ params }: { params: Promise<{ id: string }> }) { return <dialog open><h2>Foto {(await params).id} por cima</h2></dialog> }',
  'app/loja/pecas/@janela/(...)ajuda/[...tema]/page.tsx': 'export default async function Ajuda({ params }: { params: Promise<{ tema: string[] }> }) { return <dialog open><h2>Ajuda {(await params).tema.join("+")} por cima</h2></dialog> }',
  'app/foto/[id]/page.tsx': 'export default async function Foto({ params }: { params: Promise<{ id: string }> }) { return <h1>Foto {(await params).id} inteira</h1> }',
  'app/ajuda/[...tema]/page.tsx': 'export default async function Ajuda({ params }: { params: Promise<{ tema: string[] }> }) { return <h1>Ajuda {(await params).tema.join("+")} inteira</h1> }',
  'app/api/borda/route.ts': 'export const runtime = "edge"\nexport const preferredRegion = "gru1"\nexport async function GET(request: Request) { const hash = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(new URL(request.url).search)); return new Response(new ReadableStream({ start(c) { c.enqueue(new TextEncoder().encode(String(hash.byteLength))); c.close() } })) }',
}
const next = join(root, 'next')
for (const [path, text] of Object.entries(files)) {
  await mkdir(dirname(join(next, path)), { recursive: true })
  await writeFile(join(next, path), text)
}
await rm(join(app, 'src/pages'), { recursive: true, force: true })
const run = spawnSync(process.execPath, [cli, 'migrate-next', next, '--write', app, '--force'], { cwd: app, encoding: 'utf8' })
assert.equal(run.status, 0, run.stdout + run.stderr)
const report = await readFile(join(app, 'MIGRACAO-NEXT.md'), 'utf8')
assert.match(report, /runtime = 'edge'/)
// Each action waits for the project to say who may call it.
for (const path of (await readdir(join(app, 'src/pages/api/actions'), { recursive: true })).filter((name) => name.endsWith('.ts'))) {
  const file = join(app, 'src/pages/api/actions', path)
  const text = await readFile(file, 'utf8')
  assert.match(text, /=> false/)
  await writeFile(file, text.replaceAll('=> false', '=> true'))
}
const made = build()
assert.equal(made.status, 0, made.stdout + made.stderr + report)
const browser = await launchBrowser()
try {
  await serve(
    'start',
    async (address, log) => {
      assert.equal(await (await fetch(address + '/api/borda?a=1')).text(), '32')
      // The connection stays open for as long as the option says.
      const agent = new Agent({ keepAlive: true, maxSockets: 1 })
      const ask = () =>
        new Promise((done, fail) =>
          request(address + '/_tessurix/live', { agent }, (answer) => {
            const { socket } = answer
            answer.resume().on('end', () => done({ socket, header: answer.headers['keep-alive'] }))
          }).on('error', fail),
        )
      const first = await ask()
      assert.equal(first.header, 'timeout=2')
      await new Promise((done) => setTimeout(done, 50))
      assert.equal((await ask()).socket, first.socket)
      const started = Date.now()
      await new Promise((done) => first.socket.once('close', done))
      // The header above says the time. A busy machine only closes it later.
      assert(Date.now() - started > 1000 && Date.now() - started < 60_000, String(Date.now() - started))
      agent.destroy()

      const context = await browser.newContext({ locale: 'pt-BR' })
      const page = await context.newPage()
      const errors = []
      page.on('pageerror', (error) => errors.push(String(error)))
      // The script takes long, and the page still waits for it.
      await page.route('**/antes.js', async (route) => {
        await new Promise((done) => setTimeout(done, 400))
        await route.continue()
      })
      const ready = () => page.waitForFunction(() => performance.getEntriesByName('tessurix:boot').length)
      for (const path of ['/lenta', '/']) {
        await page.goto(address + path, { waitUntil: 'commit' })
        await ready()
        assert.deepEqual(await page.evaluate(() => [globalThis.ordem, globalThis.cabeca, performance.getEntriesByName('antes')[0].startTime < performance.getEntriesByName('tessurix:boot')[0].startTime]), [['antes 1', 'loading'], true, true], path)
        // It starts before the last region arrives.
        if (path !== '/') assert.equal(await page.locator('h2').textContent(), 'Esperando')
      }

      const list = () => page.locator('li').allTextContents()
      await page.fill('input', 'segundo')
      await page.locator('#enviar').click()
      await page.getByText('enviando segundo').waitFor()
      assert.equal(await page.locator('#enviar').isDisabled(), true)
      assert.deepEqual(await list(), ['primeiro', 'segundo (indo)'])
      await page.getByText('segundo!').waitFor()
      assert.deepEqual(await list(), ['primeiro', 'segundo!'])
      assert.equal(await page.locator('#enviar').textContent(), 'enviar')
      // An action that fails gives the old list back.
      await page.fill('input', 'ruim')
      await page.locator('#enviar').click()
      await page.getByText('ruim (indo)').waitFor()
      await page.waitForFunction(() => document.querySelector('#enviar').textContent === 'enviar')
      assert.deepEqual(await list(), ['primeiro', 'segundo!'])

      for (const [link, above, whole, path] of [['Foto', 'Foto 1 por cima', 'Foto 1 inteira', '/foto/1'], ['Ajuda', 'Ajuda frete+sul por cima', 'Ajuda frete+sul inteira', '/ajuda/frete/sul']]) {
        await page.goto(address + '/loja/pecas')
        await ready()
        await page.getByRole('link', { name: link }).click()
        await page.getByRole('heading', { name: above }).waitFor()
        assert.equal(new URL(page.url()).pathname, path)
        assert.equal(await page.getByRole('heading', { name: 'Peças' }).count(), 1)
        await page.reload()
        await page.getByRole('heading', { name: whole }).waitFor()
        assert.equal(await page.locator('dialog').count(), 0)
      }
      assert.deepEqual(errors, [], log())
      await context.close()
    },
    {},
    '--keep-alive-timeout',
    '2000',
  )
} finally {
  await browser.close()
  await remove()
}
console.log('OK · migrate-next: rotas interceptadas, beforeInteractive, useFormStatus, useOptimistic, edge e keep-alive')
