// Promises in the props of islands: the component receives a promise, and reads it with use().
import assert from 'node:assert/strict'
import { mkdir, rm, writeFile } from 'node:fs/promises'
import { dirname, join } from 'node:path'
import { installedApp, launchBrowser } from './tools/installed-app.mjs'

const { app, build, serve, remove } = await installedApp('promessas', { '@tessurix/react': '', react: '^19', 'react-dom': '^19', '@types/react': '^19', '@types/react-dom': '^19' })
const files = {
  'src/lib/dados.server.ts': `const espera = (ms: number) => new Promise((pronto) => setTimeout(pronto, ms))
const estado = ((globalThis as { estado?: { vez: number } }).estado ??= { vez: 0 })
export const somar = () => { estado.vez++ }
export async function lento(ms = 1000) { const { vez } = estado; await espera(ms); return { vez, em: new Date(0) } }
export async function falha(): Promise<string> { await espera(50); throw Error('segredo do banco') }
`,
  'src/pages/painel.client.tsx': `/** @jsxRuntime automatic */
/** @jsxImportSource react */
import { Component, Suspense, use, useState, type ReactNode } from 'react'
import { reactComponent } from '@tessurix/react'
type Dado = { vez: number; em: Date }
type Props = { lento: Promise<Dado>; pronto: Promise<string>; falha?: Promise<string>; somar?: () => Promise<void>; lista?: Promise<number>[] }
class Muro extends Component<{ children: ReactNode }, { erro?: string }> {
  override state: { erro?: string } = {}
  static getDerivedStateFromError(error: Error) { return { erro: error.message } }
  override render() { return this.state.erro ? <i id="erro">{this.state.erro}</i> : this.props.children }
}
function Lento({ dado }: { dado: Promise<Dado> }) { const { vez, em } = use(dado); return <b id="lento">vez {vez} {em.getUTCFullYear()}</b> }
function Texto({ texto }: { texto: Promise<string> }) { return <u id="pronto">{use(texto)}</u> }
function Soma({ lista }: { lista: Promise<number>[] }) { return <s id="lista">{lista.map((item) => use(item)).join('+')}</s> }
function Painel({ lento, pronto, falha, somar, lista }: Props) {
  const [conta, setConta] = useState(0)
  return <section>
    <button id="contar" onClick={() => setConta(conta + 1)}>{conta}</button>
    {somar && <button id="somar" onClick={() => somar()}>somar</button>}
    <Suspense fallback={<em id="espera">espera</em>}><Lento dado={lento} /></Suspense>
    <Suspense fallback="..."><Texto texto={pronto} /></Suspense>
    {lista && <Suspense fallback="..."><Soma lista={lista} /></Suspense>}
    {falha && <Muro><Suspense fallback="..."><Texto texto={falha} /></Suspense></Muro>}
  </section>
}
export default reactComponent(Painel)
`,
  'src/pages/direto.client.tsx': `/** @jsxRuntime automatic */
/** @jsxImportSource react */
import { use } from 'react'
import { reactComponent } from '@tessurix/react'
export default reactComponent(function Direto({ dado }: { dado: Promise<{ vez: number }> }) { return <b id="direto">direto {use(dado).vez}</b> })
`,
  'src/pages/sinal.client.tsx': `import { effect, h, signal } from '@tessurix/runtime'
export default function Sinal({ dado }: { dado: Promise<{ em: Date }> }) {
  const texto = signal('sem')
  effect(() => { void dado.then(({ em }) => texto.set('sinal ' + em.getUTCFullYear())); return () => {} })
  return <b id="sinal">{texto}</b>
}
`,
  'src/pages/index.server.tsx': `import { clientAction, connection, h, revalidatePath } from '@tessurix/runtime'
import { falha, lento, somar } from '../lib/dados.server.js'
import Painel from './painel.client.js'
import Sinal from './sinal.client.js'
const mais = clientAction(async () => { somar(); revalidatePath('/') }, { key: 'mais', authorize: () => true })
export default async function Inicio() {
  await connection()
  return <main><a id="fixa" href="/fixa">fixa</a><Painel lento={lento()} pronto={Promise.resolve('já')} falha={falha()} somar={mais} lista={[Promise.resolve(1), lento(100).then(() => 2)]} /><Sinal dado={lento(100)} /></main>
}
`,
  'src/pages/direto.server.tsx': `import { connection, h } from '@tessurix/runtime'
import { lento } from '../lib/dados.server.js'
import Direto from './direto.client.js'
export default async function Pagina() { await connection(); return <main><Direto dado={lento(50)} /></main> }
`,
  'src/pages/fixa.server.tsx': `import { h } from '@tessurix/runtime'
import { lento } from '../lib/dados.server.js'
import Painel from './painel.client.js'
export const prerender = true
export default function Fixa() { return <main><a id="inicio" href="/">inicio</a><Painel lento={lento(20)} pronto={Promise.resolve('fixo')} /></main> }
`,
  'src/pages/aviso.client.tsx': `/** @jsxRuntime automatic */
/** @jsxImportSource react */
import { Suspense, use } from 'react'
import { reactComponent } from '@tessurix/react'
function Vez({ dado }: { dado: Promise<{ vez: number }> }) { return <b id="aviso">aviso {use(dado).vez}</b> }
export default reactComponent(function Aviso({ dado }: { dado: Promise<{ vez: number }> }) { return <Suspense fallback={<b>sem aviso</b>}><Vez dado={dado} /></Suspense> })
`,
  'src/pages/parcial.server.tsx': `import { h } from '@tessurix/runtime'
import { lento } from '../lib/dados.server.js'
import Painel from './painel.client.js'
export default function Parcial() { return <main><h1>parte</h1><Painel lento={lento(300)} pronto={Promise.resolve('p')} /></main> }
`,
  'src/pages/elemento.server.tsx': `import { connection, h } from '@tessurix/runtime'
import Painel from './painel.client.js'
export default async function Pagina() { await connection(); return <main><Painel lento={Promise.resolve(<b>x</b>) as never} pronto={Promise.resolve('')} /></main> }
`,
}
for (const [path, text] of Object.entries(files)) {
  await mkdir(dirname(join(app, path)), { recursive: true })
  await writeFile(join(app, path), text)
}
const clean = (html) => html.split('</head>')[1].replaceAll(/<!--.*?-->/g, '')
async function check(partial) {
  await serve('start', async (base, log) => {
    const html = clean(await (await fetch(base + '/')).text())
    assert.match(html, /<em id="espera">espera<\/em>/, 'the page does not wait')
    assert(!html.includes('segredo do banco'))
    assert(html.indexOf('data-tx-value="') > html.indexOf('</main>'), 'the values come later')
    assert.match(clean(await (await fetch(base + '/direto')).text()), /<b id="direto">direto 0<\/b>/, 'nothing to show before the promise')
    const fixed = clean(await (await fetch(base + '/fixa')).text())
    assert.match(fixed, /<b id="lento">vez 0 1970<\/b>/, 'a stored page is complete')
    assert(!fixed.includes('data-tx-defer'))
    if (partial) {
      const shell = await fetch(base + '/parcial')
      const text = clean(await shell.text())
      assert.match(text, /<h1>parte<\/h1>[\s\S]*<em id="espera">espera<\/em>[\s\S]*<\/main>[\s\S]*data-tx-value="/)
      assert(!text.includes('data-tx-again'), 'the shared part is the same in each request')
    }
    await fetch(base + '/elemento').then((response) => response.text())
    assert.match(log(), /Client props must be JSON/)

    const browser = await launchBrowser()
    try {
      const page = await browser.newPage()
      const problems = []
      page.on('pageerror', (error) => problems.push('pageerror ' + error.message))
      page.on('console', (message) => message.type() === 'error' && !message.location().url.endsWith('/favicon.ico') && problems.push(message.text() + message.location().url))
      const shows = (id, text) =>
        page.waitForFunction(([id, text]) => document.getElementById(id)?.textContent === text, [id, text], { timeout: 5000 }).catch(async (error) => assert.fail(id + ' ' + text + ' ' + error.message + problems + (await page.evaluate(() => document.body.innerHTML))))
      await page.goto(base + '/', { waitUntil: 'commit' })
      await shows('espera', 'espera')
      // The rest of the component works before the value.
      await page.waitForFunction(() => performance.getEntriesByName('tessurix:boot').length)
      await page.click('#contar')
      await shows('contar', '1')
      await shows('lento', 'vez 0 1970')
      await shows('pronto', 'já')
      await shows('lista', '1+2')
      await shows('sinal', 'sinal 1970')
      await page.waitForSelector('#erro')
      assert(!(await page.textContent('#erro')).includes('segredo'))
      const known = problems.splice(0).filter((text) => !/could not read this promise/.test(text))
      assert.deepEqual(known, [])
      // The same page again keeps the state and what is on the screen until the new value arrives.
      await page.evaluate(() => {
        globalThis.flashes = 0
        new MutationObserver(() => document.querySelector('#espera')?.checkVisibility() && globalThis.flashes++).observe(document.body, { childList: true, subtree: true, attributes: true })
      })
      await page.click('#somar')
      await shows('lento', 'vez 1 1970')
      assert.deepEqual([await page.textContent('#contar'), await page.evaluate(() => globalThis.flashes)], ['1', 0])
      if (partial) await shows('aviso', 'aviso 1')
      problems.splice(0)
      await page.click('#fixa')
      await shows('pronto', 'fixo')
      await shows('lento', 'vez 0 1970')
      await page.click('#inicio')
      await shows('espera', 'espera')
      await shows('lento', 'vez 1 1970')
      await page.goto(base + '/fixa')
      await page.waitForFunction(() => performance.getEntriesByName('tessurix:boot').length)
      await page.click('#contar')
      await shows('contar', '1')
      await page.goto(base + '/direto')
      await page.waitForFunction(() => performance.getEntriesByName('tessurix:boot').length)
      await shows('direto', 'direto 1')
      if (partial) {
        await page.goto(base + '/parcial')
        await page.waitForFunction(() => /^vez \d+ 1970$/.test(document.querySelector('#lento')?.textContent), null, { timeout: 5000 })
      }
      assert.deepEqual(problems.filter((text) => !/could not read this promise/.test(text)), [], partial)
    } finally {
      await browser.close()
    }
  })
}
await rm(join(app, 'src/pages/index.tsx'), { force: true })
let result = build()
assert.equal(result.status, 0, result.stdout + result.stderr)
await check('')
await writeFile(join(app, 'src/pages/_routes.server.ts'), 'export const cacheComponents = true\n')
await writeFile(join(app, 'src/pages/_layout.server.tsx'), `import { Defer, h, type LayoutProps } from '@tessurix/runtime'
import { lento } from '../lib/dados.server.js'
import Direto from './direto.client.js'
import Aviso from './aviso.client.js'
export default function Molde({ children }: LayoutProps) { return <div><header><Defer fallback="...">{() => <Direto dado={lento(30)} />}</Defer><Aviso dado={lento(30)} /></header>{children}</div> }
`)
result = build()
assert.equal(result.status, 0, result.stdout + result.stderr)
await check('cacheComponents')
await remove()
console.log('OK promises in the props of islands')
