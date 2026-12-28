// The optional React package in an independent app: HTML of the server, hydration, children and navigation.
import assert from 'node:assert/strict'
import { readdir, readFile, rm, writeFile, mkdir } from 'node:fs/promises'
import { join } from 'node:path'
import { spawnSync } from 'node:child_process'
import { installedApp, launchBrowser } from './tools/installed-app.mjs'

const root = JSON.parse(await readFile('package.json', 'utf8')).devDependencies
const { app, put, build, serve, remove } = await installedApp('react', {
  '@tessurix/react': '',
  react: root.react,
  'react-dom': root['react-dom'],
  '@types/react': root['@types/react'],
  '@types/react-dom': root['@types/react-dom'],
  '@types/node': root['@types/node'],
  // Only for the last part, which turns the compiler on.
  '@babel/core': '^7.29.0', 'babel-plugin-react-compiler': '^1.0.0',
})
// Biome comes ready in each new project, and the project already follows it.
const biome = (...args) =>
  spawnSync(process.execPath, [join(app, 'node_modules/@biomejs/biome/bin/biome'), ...args], { cwd: app, encoding: 'utf8' })
const clean = biome('check', '--error-on-warnings', 'src', 'biome.json', 'tsconfig.json', 'vercel.json')
assert.equal(clean.status, 0, clean.stdout + clean.stderr)
await put('src/erro.tsx', `import { h, signal } from '@tessurix/runtime'\nexport const Erro = () => <button>Sem tipo</button>\n`)
const wrong = biome('lint', 'src')
assert.equal(wrong.status, 1)
assert.match(wrong.stderr, /noUnusedImports/)
assert.match(wrong.stderr, /useButtonType/)
await rm(join(app, 'src/erro.tsx'))
await rm(join(app, 'src/pages/index.tsx'))
// The pragmas of a file written for React.
const react = '/** @jsxRuntime automatic */\n/** @jsxImportSource react */\n'
await put('src/pages/_layout.server.tsx', `import { h, Link, type LayoutProps } from '@tessurix/runtime'
import Menu from './menu.client.js'
export default function Layout({ children }: LayoutProps) {
  return <div><header><Menu titulo="Menu" /><Link href="/sobre">Sobre</Link></header>{children}</div>
}`)
await put('src/components/menu.tsx', react + `import { useState } from 'react'
import { Link } from '@tessurix/react/link'
import { useLinkStatus } from '@tessurix/react/link'
import { usePathname } from '@tessurix/react/navigation'
function Espera() {
  const { pending } = useLinkStatus()
  const { esperas = [] } = globalThis as { esperas?: boolean[] }
  if (esperas.at(-1) !== pending) Object.assign(globalThis, { esperas: [...esperas, pending] })
  return <span aria-hidden="true" data-espera={String(pending)} />
}
export function Menu({ titulo }: { titulo: string }) {
  const path = usePathname()
  const [aberto, abrir] = useState(false)
  return <nav aria-label={titulo}>
    <button onClick={() => abrir(!aberto)} aria-expanded={aberto}>Abrir</button>
    {['/', '/busca'].map((href) => <Link key={href} href={href} aria-current={path === href ? 'page' : undefined}>{href}<Espera /></Link>)}
  </nav>
}`)
await put('src/pages/menu.client.tsx', `import { reactComponent } from '@tessurix/react'
import { Menu } from '../components/menu.js'
export default reactComponent(Menu)`)
await put('src/components/painel.tsx', react + `import { createContext, useContext, useId, useState, type ReactNode } from 'react'
const Tema = createContext('sem tema')
export function Painel({ nome, inicial, rodape, children }: { nome: string; inicial: number; rodape?: ReactNode; children?: ReactNode }) {
  const [n, mudar] = useState(inicial)
  const id = useId()
  return <section aria-labelledby={id}>
    <h2 id={id}>{nome}</h2>
    <button onClick={() => mudar(n + 1)}>{nome} {n}</button>
    {n % 2 ? null : <div className="corpo">{children}</div>}
    <footer>{rodape}</footer>
  </section>
}
export function Provedor({ tema, children }: { tema: string; children?: ReactNode }) {
  return <Tema.Provider value={tema}>{children}</Tema.Provider>
}
export function Leitor() { return <em>{useContext(Tema)}</em> }
export function Valor({ valor }: { valor: number }) { return <output>{valor * 2}</output> }
export function Icone({ className }: { className?: string }) { return <svg className={className} viewBox="0 0 1 1"><path strokeWidth={2} d="M0 0" /></svg> }`)
await put('src/components/pesado.tsx', react + `import { useState } from 'react'
export default function Pesado({ nome }: { nome: string }) { const [n, mudar] = useState(0); return <button onClick={() => mudar(n + 1)}>{nome} {n}</button> }`)
await put('src/components/tardio.tsx', react + `import { useState } from 'react'
import dynamic from '@tessurix/react/dynamic'
const Junto = dynamic(() => import('./pesado.js'))
const Navegador = dynamic(() => import('./pesado.js'), { ssr: false, loading: () => <i>esperando</i> })
export function Tardio() { const [v, ver] = useState(false); return <div><Junto nome="junto" /><Navegador nome="navegador" /><button onClick={() => ver(true)}>ver</button>{v && <Junto nome="depois" />}</div> }`)
await put('src/pages/tardio.client.tsx', `import { reactComponent } from '@tessurix/react'
import { Tardio } from '../components/tardio.js'
export default reactComponent(Tardio)`)
await put('src/components/grande.tsx', `import { h, signal, usePathname, type Child } from '@tessurix/runtime'
export default function Grande({ nome, children }: { nome: string; children?: Child }) {
  const n = signal(0)
  const path = usePathname()
  return <div><button onClick={() => n.set(n.get() + 1)}>{nome} {n.bind(String)}</button><b>{path.bind(String)}</b>{children}</div>
}`)
await put('src/components/raro.tsx', `import { h } from '@tessurix/runtime'
export default function Raro() { return <strong>raro</strong> }`)
await put('src/pages/sinais.client.tsx', `import { h, controlled, dynamic, signal, type Child } from '@tessurix/runtime'
const Grande = dynamic(() => import('../components/grande.js'))
const Raro = dynamic(() => import('../components/raro.js'), { loading: ({ error, retry }) => (error ? <button onClick={retry}>De novo</button> : <i>vem raro</i>) })
const Fora = dynamic(() => import('../components/grande.js'), { ssr: false, loading: () => <i>vem fora</i> })
export default function Sinais({ children }: { children?: Child }) {
  const v = signal(false)
  return <section><Grande nome="cedo">{children}</Grande><Fora nome="fora" /><button onClick={() => v.set(true)}>raro</button>{controlled(v, (x) => <p>{x ? <Raro /> : null}</p>)}</section>
}`)
await put('src/pages/tardio.server.tsx', `import { h } from '@tessurix/runtime'
import Tardio from './tardio.client.js'
import Sinais from './sinais.client.js'
export default function P() { return <main><h1>Tardio</h1><Tardio /><Sinais><em>filho</em></Sinais></main> }`)
await put('src/pages/painel.client.tsx', `import { reactComponent } from '@tessurix/react'
import { Painel } from '../components/painel.js'
export default reactComponent(Painel)`)
await put('src/pages/toque.client.tsx', `import { h, signal } from '@tessurix/runtime'
export default function Toque({ nome }: { nome: string }) {
  const n = signal(0)
  return <button onClick={() => n.set(n.get() + 1)}>{nome} {n.bind(String)}</button>
}`)
// A component of Tessurix that uses React inside, with a signal as a prop and children with events.
await put('src/pages/misto.client.tsx', `import { h, signal } from '@tessurix/runtime'
import { reactComponent } from '@tessurix/react'
import { Leitor as LeitorReact, Painel, Provedor, Valor } from '../components/painel.js'
const Leitor = reactComponent(Leitor_())
const Quadro = reactComponent(Painel)
const Tema = reactComponent(Provedor)
const Dobro = reactComponent(Valor)
function Leitor_() { return LeitorReact }
export default function Misto() {
  const n = signal(3)
  return <div>
    <Dobro valor={n.bind(Number)} />
    <Tema tema="escuro"><Leitor /><b>texto</b></Tema>
    <Quadro nome="Interno" inicial={0}><button onClick={() => n.set(n.get() + 1)}>Somar {n.bind(String)}</button></Quadro>
  </div>
}`)
await put('src/pages/index.server.tsx', `import { h } from '@tessurix/runtime'
import { reactComponent } from '@tessurix/react'
import { Icone as IconeReact } from '../components/painel.js'
import Painel from './painel.client.js'
import Toque from './toque.client.js'
import Misto from './misto.client.js'
const Icone = reactComponent(IconeReact)
async function Lento() { await new Promise((ok) => setTimeout(ok, 5)); return <i>assíncrono</i> }
export const title = 'Início'
export default function Page() {
  return <main><h1>Início</h1><p><Icone className="w-6" /></p>
    <Painel nome="A" inicial={0} rodape={<small>pé <Lento /></small>}><Toque nome="dentro" /></Painel>
    <Painel nome="B" inicial={1}><Toque nome="oculto" /></Painel>
    <Misto />
  </main>
}`)
await put('src/pages/estatica.server.tsx', `import { h } from '@tessurix/runtime'
import { reactComponent } from '@tessurix/react'
import { Icone as IconeReact } from '../components/painel.js'
const Icone = reactComponent(IconeReact)
export const prerender = true
export default function Page() { return <main><h1>Estática</h1><Icone className="grande" /></main> }`)
await put('src/components/busca.tsx', react + `import { usePathname, useRouter, useSearchParams, useParams } from '@tessurix/react/navigation'
export function Busca() {
  const { replace, push } = useRouter()
  const path = usePathname()
  const query = useSearchParams()
  return <p><input placeholder="Buscar" defaultValue={query.get('q') ?? ''} onChange={(e) => replace(path + '?q=' + e.target.value)} />
    <button onClick={() => push('/item/42?aba=notas')}>Ir</button>
    <span data-lido>{JSON.stringify(useParams())}</span></p>
}`)
await put('src/pages/busca.client.tsx', `import { reactComponent } from '@tessurix/react'
import { Busca } from '../components/busca.js'
export default reactComponent(Busca)`)
const page = (extra = '') => `import { h, notFound, redirect, type ServerProps } from '@tessurix/runtime'
import Busca from '${extra}busca.client.js'
async function Dados({ q }: { q: string | null }) { if (q === 'nada') notFound(); if (q === 'sair') redirect('/sobre'); return <output>{q ?? 'vazio'}</output> }
export default function Page({ query, params, path }: ServerProps) { return <main data-path={path}><h1>Busca</h1><Busca /><Dados q={query.get('q')} /><b>{JSON.stringify(params)}</b></main> }`
await put('src/pages/busca/index.server.tsx', page('../'))
await put('src/pages/api/acoes.server.ts', `import { actionHandler } from '@tessurix/react/actions-server'
import { redirect } from '@tessurix/runtime'
export const acoes = { troca: async (modo: 'push' | 'replace') => { redirect('/item/' + modo, modo) } }
export const POST = actionHandler(acoes, { authorize: () => true })`)
await put('src/components/trocar.tsx', react + `import { serverAction } from '@tessurix/react/actions'
const troca = serverAction<(modo: string) => Promise<void>>('/api/acoes', 'troca')
export function Trocar() { return <><button onClick={() => troca('push')}>Soma</button><button onClick={() => troca('replace')}>Substitui</button></> }`)
await put('src/pages/trocar.client.tsx', `import { reactComponent } from '@tessurix/react'
import { Trocar } from '../components/trocar.js'
export default reactComponent(Trocar)`)
await put('src/pages/trocas.server.tsx', `import { h } from '@tessurix/runtime'
import Trocar from './trocar.client.js'
export default function Page() { return <main><h1>Trocas</h1><Trocar /></main> }`)
await put('src/pages/item/[id].server.tsx', page('../'))
await put('src/pages/sobre.server.tsx', `import { h } from '@tessurix/runtime'
export default function Page() { return <main><h1>Sobre</h1></main> }`)
// New data for components that are already in the page.
await put('src/components/ficha.tsx', react + `import { useId, useState, type ReactNode } from 'react'
export function Ficha({ nome, preco, children }: { nome: string; preco: number; children?: ReactNode }) {
  const [n, mudar] = useState(0)
  const [primeiro] = useState(preco)
  return <article id={nome} data-id={useId()}>
    <button onClick={() => mudar(n + 1)}>{nome} {n}</button>
    <data value={preco}>{primeiro}</data>
    <input aria-label={nome} />
    {children}
  </article>
}`)
await put('src/pages/ficha.client.tsx', `import { reactComponent } from '@tessurix/react'
import { Ficha } from '../components/ficha.js'
export default reactComponent(Ficha)`)
await put('src/pages/clique.client.tsx', `import { h, signal } from '@tessurix/runtime'
export default function Clique({ nome }: { nome: string }) {
  const n = signal(0)
  return <button onClick={() => n.set(n.get() + 1)}>{nome} {n.bind(String)}</button>
}`)
await put('src/pages/precos.server.tsx', `import { h, Defer, Link, type ServerProps } from '@tessurix/runtime'
import Ficha from './ficha.client.js'
import Clique from './clique.client.js'
export default function Precos({ query }: ServerProps) {
  const v = Number(query.get('v') ?? 1)
  return <main><h1>Preços {v}</h1>
    <Link href={'/precos?v=' + (v + 1)}>mais</Link>
    <Ficha nome="fora" preco={v}><p>texto {v}</p><Clique nome="interno" /></Ficha>
    <Ficha nome="chave" preco={v} key={v} />
    <label>Nota <input id="nota" /></label>
    <Defer fallback={<i>esperando</i>}>{async () => { await new Promise((ok) => setTimeout(ok, 300)); return <section><Ficha nome="tarde" preco={v}><b>junto {v}</b></Ficha></section> }}</Defer>
  </main>
}`)
// Packages in CommonJS that load modules of Node, and packages with compiled code.
await put('src/pages/api/pacotes.server.ts', `import comum from 'pacote-comum'
import nativo from 'pacote-nativo'
import { createRequire } from 'node:module'
const require = createRequire(import.meta.url)
export const GET = () => Response.json({ comum: comum('x'), nativo: nativo.local, proprio: typeof require, modo: process.env.NODE_ENV })`)
await put('src/pacotes.d.ts', `declare module 'pacote-comum' { export default function (x: string): string }
declare module 'pacote-nativo' { const x: { local: boolean }; export default x }`)
for (const [name, code, extra] of [
  ['pacote-comum', "const { createHash } = require('crypto'); module.exports = (x) => createHash('sha256').update(x).digest('hex').slice(0, 6)", {}],
  ['pacote-nativo', "module.exports = { local: __filename.includes('node_modules') }", { gypfile: true }],
]) {
  const folder = join(app, 'node_modules', name)
  await mkdir(folder, { recursive: true })
  await writeFile(join(folder, 'package.json'), JSON.stringify({ name, version: '1.0.0', main: 'index.js', ...extra }))
  await writeFile(join(folder, 'index.js'), code)
}

const built = build()
assert.equal(built.status, 0, built.stdout + built.stderr)
const [release] = (await readdir(join(app, '.tessurix-releases'))).filter((name) => name.startsWith('release-'))
const files = join(app, '.tessurix-releases', release, '.tessurix')
const chunks = JSON.parse(await readFile(join(files, 'chunks.json'), 'utf8'))
const vendor = Object.values(chunks).filter((code) => code.includes('react.transitional.element'))
assert.equal(vendor.length, 1, 'every island shares one copy of React')
// Each file asks a shared one only for what it uses, and what nobody asks for does not go to the browser.
{
  const sources = [...Object.values(chunks), ...(await Promise.all((await readdir(files)).filter((name) => /^\d+\.js$/.test(name)).map((name) => readFile(join(files, name), 'utf8'))))]
  assert.ok(!sources.some((code) => code.includes('maps/embed/v1')), 'a map that no page shows')
  for (const code of sources)
    for (const [line, list] of code.matchAll(/import\s*\{([^{}]*)\}\s*from\s*["']\.\/chunk-[0-9A-F]{24}\.js["']/g))
      for (const name of list.split(',').map((item) => item.trim().split(/\s+as\s+/).at(-1)))
        assert.ok(code.replaceAll(line, '').split(name).length > 1, 'an import that nobody uses: ' + name + ' in ' + line.slice(0, 200))
}
for (const { id, kind } of JSON.parse(await readFile(join(files, 'routes.json'), 'utf8')))
  if (kind === 'island') {
    const { length } = await readFile(join(files, id + '.js'))
    assert(length < 40_000, 'island without its own copy of React: ' + length)
  }

const browser = await launchBrowser()
try {
  await serve('start', async (url) => {
    const get = async (path) => (await fetch(url + path)).text()
    const html = await get('/')
    assert.match(html, /<p><svg class="w-6" viewBox="0 0 1 1"><path stroke-width="2" d="M0 0"><\/path><\/svg><\/p>/)
    assert.match(html, /<button>A<!-- --> <!-- -->0<\/button>/)
    assert.match(html, /<small>pé <i>assíncrono<\/i><\/small>/)
    assert.match(html, /<template data-slot="children">/, 'hidden children still reach the browser')
    assert.match(html, /<output>6<\/output>/)
    assert.match(html, /<em>escuro<\/em>/, 'the context crosses components written in Tessurix')
    assert.equal(html, await get('/'), 'the identifiers of React are stable')
    const ids = [...html.matchAll(/<h2 id="([^"]+)"/g)].map(([, id]) => id)
    assert.equal(new Set(ids).size, 3)
    const fixed = await get('/estatica')
    assert.match(fixed, /<svg class="grande"/)
    assert.deepEqual(await (await fetch(url + '/api/pacotes')).json(), {
      comum: '2d7116', nativo: true, proprio: 'function', modo: 'production',
    })
    assert.equal((await fetch(url + '/busca?q=nada')).status, 404)
    assert.match(await get('/busca?q=x'), /<main data-path="\/busca">/)
    assert.match(await get('/busca?q=nada'), /Página não encontrada|not found/i)
    const away = await fetch(url + '/busca?q=sair', { redirect: 'manual' })
    assert.equal(away.headers.get('location'), '/sobre')

    {
      const page = await browser.newPage()
      for (const [name, mode, steps] of [['Soma', 'push', 1], ['Substitui', 'replace', 0]]) {
        await page.goto(url + '/trocas')
        await page.waitForFunction(() => performance.getEntriesByName('tessurix:boot').length)
        const before = await page.evaluate(() => history.length)
        await page.getByRole('button', { name }).click()
        await page.waitForURL(url + '/item/' + mode)
        assert.equal(await page.evaluate(() => history.length), before + steps, name)
      }
      await page.close()
    }
    const context = await browser.newContext()
    const page = await context.newPage()
    const problems = []
    page.on('pageerror', (error) => problems.push(error.message))
    page.on('console', (message) => message.type() === 'error' && !message.location().url.endsWith('/favicon.ico') && problems.push(message.text()))
    const vendors = []
    page.on('request', (request) => /chunk-/.test(request.url()) && vendors.push(request.url()))
    await page.goto(url + '/')
    const press = (name) => page.getByRole('button', { name, exact: true }).click()
    // Children keep their state while React hides and shows them.
    await press('dentro 0')
    await press('dentro 1')
    await press('A 0')
    assert.equal(await page.getByRole('button', { name: 'dentro 2' }).count(), 0)
    await press('A 1')
    await press('dentro 2')
    await page.getByRole('button', { name: 'dentro 3' }).waitFor()
    // Children that were not in the first HTML.
    await press('B 1')
    await press('oculto 0')
    await page.getByRole('button', { name: 'oculto 1' }).waitFor()
    // A signal given to React, changed by a Tessurix button inside React.
    await press('Somar 3')
    await page.getByRole('button', { name: 'Somar 4' }).waitFor()
    assert.equal(await page.locator('output').textContent(), '8')
    await press('Interno 0')
    await press('Interno 1')
    await press('Somar 4')
    assert.equal(await page.locator('output').textContent(), '10')

    // The menu of the layout keeps its state and follows the address.
    await press('Abrir')
    await page.getByRole('link', { name: '/busca' }).click()
    await page.getByRole('heading', { name: 'Busca' }).waitFor()
    assert.equal(await page.getByRole('button', { name: 'Abrir' }).getAttribute('aria-expanded'), 'true')
    assert.equal(await page.locator('nav [aria-current]').textContent(), '/busca')
    assert.equal(await page.evaluate(() => performance.getEntriesByType('navigation').length), 1)
    await page.waitForFunction(() => !document.querySelector('[data-espera=true]'))
    assert.deepEqual(await page.evaluate(() => globalThis.esperas.slice(0, 3)), [false, true, false], 'useLinkStatus')
    // Search while typing: the address changes in place, and the field keeps the focus and the text.
    const field = page.getByPlaceholder('Buscar')
    const before = await page.evaluate(() => history.length)
    await field.pressSequentially('café', { delay: 120 })
    await page.locator('output', { hasText: 'café' }).waitFor()
    assert.equal(await field.inputValue(), 'café')
    assert(await field.evaluate((el) => el === document.activeElement))
    assert.equal(await page.evaluate(() => history.length), before)
    assert.equal(await page.evaluate(() => new URLSearchParams(location.search).get('q')), 'café')
    await press('Ir')
    await page.locator('b', { hasText: '"id":"42"' }).waitFor()
    await page.locator('[data-lido]', { hasText: '{"id":"42"}' }).waitFor()
    assert.equal(await page.locator('nav [aria-current]').count(), 0)
    await page.goBack()
    await page.locator('output', { hasText: 'café' }).waitFor()
    // A full load of an address with a query gives the same HTML to React.
    await page.reload()
    assert.equal(await field.inputValue(), 'café')
    await press('Abrir')
    await page.locator('nav button[aria-expanded=true]').waitFor()
    assert.deepEqual(problems, [])
    const copies = await Promise.all([...new Set(vendors)].map(async (url) => (await (await fetch(url)).text()).includes('react.dev/errors/')))
    assert.equal(copies.filter(Boolean).length, 1, 'React arrives once')
    // Code that arrives after the page: the server already sent the HTML, and its nodes stay.
    const slow = await context.newPage()
    slow.on('pageerror', (error) => problems.push(error.message))
    const sent = (await get('/tardio')).replaceAll(/<!--.*?-->/g, '')
    for (const part of ['junto 0</button>', '<i>esperando</i>', 'cedo 0</button><b>/tardio</b>', '<em>filho</em>', '<i>vem fora</i>']) assert(sent.includes(part), part)
    assert(!/navegador 0|fora 0|raro<\/strong>/.test(sent))
    await slow.addInitScript(() => document.addEventListener('DOMContentLoaded', () => (globalThis.nos = [...document.querySelectorAll('button')])))
    await slow.goto(url + '/tardio')
    const named = (name) => slow.getByRole('button', { name, exact: true })
    await named('navegador 0').waitFor()
    await named('fora 0').waitFor()
    for (const name of ['junto', 'cedo', 'fora', 'navegador']) {
      await named(name + ' 0').click()
      await named(name + ' 1').waitFor()
    }
    assert(await slow.evaluate(() => ['junto 1', 'cedo 1'].every((text) => globalThis.nos.some((el) => el.isConnected && el.textContent === text))))
    await named('ver').click()
    await named('depois 0').waitFor()
    // The file does not arrive: loading receives the error and may try again.
    const before404 = new Set(await slow.evaluate(() => performance.getEntriesByType('resource').map(({ name }) => name)))
    await slow.route(/chunk-/, (route) => (before404.has(route.request().url()) ? route.continue() : route.abort()))
    await named('raro').click()
    await named('De novo').waitFor()
    await slow.unroute(/chunk-/)
    await slow.reload()
    await named('raro').click()
    await slow.locator('strong', { hasText: 'raro' }).waitFor()
    assert.deepEqual(problems, [])
    // A new version of the same page: the components take the new data and keep their state.
    const same = await context.newPage()
    same.on('pageerror', (error) => problems.push(error.message))
    same.on('console', (message) => message.type() === 'error' && problems.push(message.text()))
    await same.goto(url + '/precos')
    const button = (name) => same.getByRole('button', { name, exact: true })
    await same.locator('#tarde').waitFor()
    for (const name of ['fora', 'interno', 'tarde', 'chave'])
      await same.waitForFunction((name) => {
        const el = [...document.querySelectorAll('button')].find(({ textContent }) => textContent.startsWith(name))
        if (el.textContent === name + ' 0') el.click()
        return el.textContent === name + ' 1'
      }, name)
    for (const name of ['fora', 'tarde']) await same.getByLabel(name, { exact: true }).fill('meu ' + name)
    await same.fill('#nota', 'minha nota')
    await same.evaluate(() => (globalThis.antes = [...document.querySelectorAll('#fora, #tarde, #fora button')]))
    for (const v of [2, 3]) {
      await same.getByRole('link', { name: 'mais' }).click()
      await same.getByRole('heading', { name: 'Preços ' + v }).waitFor()
      // What the region showed stays there until the new data arrives.
      assert.equal(await same.locator('#tarde').count(), 1)
      assert.equal(await same.getByText('esperando').count(), 0)
      await same.getByText('junto ' + v).waitFor()
      assert.deepEqual(
        await same.evaluate(() => [...document.querySelectorAll('article')].map((el) => [el.querySelector('button').textContent, el.querySelector('data').value, el.querySelector('data').textContent, el.querySelector('input').value])),
        [['fora 1', String(v), '1', 'meu fora'], ['chave 0', String(v), String(v), ''], ['tarde 1', String(v), '1', 'meu tarde']],
      )
      assert.equal(await same.getByText('texto ' + v).count(), 1)
      assert.equal(await button('interno 1').count(), 1)
      assert.equal(await same.inputValue('#nota'), 'minha nota')
      assert(await same.evaluate(() => globalThis.antes.every((el) => el.isConnected)))
      assert.equal(new Set(await same.locator('article').evaluateAll((all) => all.map((el) => el.dataset.id))).size, 3)
    }
    for (const name of ['fora', 'interno', 'tarde']) {
      await button(name + ' 1').click()
      await button(name + ' 2').waitFor()
    }
    assert.deepEqual(problems, [])
    await context.close()
    const plain = await (await browser.newContext({ javaScriptEnabled: false })).newPage()
    await plain.goto(url + '/busca?q=sem-js')
    assert.equal(await plain.getByPlaceholder('Buscar').inputValue(), 'sem-js')
    assert.equal(await plain.locator('nav [aria-current]').textContent(), '/busca')
  })
  await serve('dev', async (url) => {
    const page = await browser.newPage()
    const problems = []
    page.on('pageerror', (error) => problems.push(error.message))
    page.on('console', (message) => ['error', 'warning'].includes(message.type()) && !message.location().url.endsWith('/favicon.ico') && problems.push(message.text()))
    await page.goto(url + '/')
    await page.getByRole('button', { name: 'A 0' }).click()
    await page.getByRole('button', { name: 'A 1' }).waitFor()
    // React in development reports any difference between the server and the browser.
    assert.deepEqual(problems, [])
    assert.equal((await (await fetch(url + '/api/pacotes')).json()).modo, 'development')
  })
  // The compiler keeps the child that did not change. Without it, each click draws both.
  const manifest = join(app, 'package.json')
  const pkg = JSON.parse(await readFile(manifest, 'utf8'))
  const compiler = async (reactCompiler) => {
    await writeFile(manifest, JSON.stringify({ ...pkg, tessurix: { ...pkg.tessurix, reactCompiler } }))
    return build()
  }
  await put('src/lib/dobro.ts', `import { useState } from 'react'
export function useDobro(n: number): { valor: number } { 'use memo'; const [um] = useState(2); return { valor: n * um } }`)
  await put('src/components/memo.tsx', react + `import { useState } from 'react'
import { useDobro } from '../lib/dobro.js'
declare global { var desenhos: number | undefined }
function Filho({ dado }: { dado: { valor: number } }) { globalThis.desenhos = (globalThis.desenhos ?? 0) + 1; return <i>{dado.valor}</i> }
export function Memo({ base }: { base: number }) { 'use memo'
  const [n, mudar] = useState<number>(0)
  const dado = useDobro(base)
  return <p><button onClick={() => mudar(n + 1)}>memo {n}</button><Filho dado={dado} /></p>
}`)
  await put('src/pages/memo.client.tsx', `import { reactComponent } from '@tessurix/react'\nimport { Memo } from '../components/memo.js'\nexport default reactComponent(Memo)`)
  await put('src/pages/memo.server.tsx', `import { h } from '@tessurix/runtime'\nimport Memo from './memo.client.js'\nexport default () => <Memo base={4} />`)
  const draws = () =>
    serve('start', async (url) => {
      const page = await browser.newPage()
      const problems = []
      page.on('pageerror', (error) => problems.push(error.message))
      await page.goto(url + '/memo')
      assert.equal(await page.textContent('i'), '8')
      await page.waitForFunction(() => performance.getEntriesByName('tessurix:boot').length > 0)
      for (const n of [0, 1, 2]) await page.getByRole('button', { name: 'memo ' + n }).click()
      await page.getByRole('button', { name: 'memo 3' }).waitFor()
      assert.deepEqual(problems, [])
      const all = await page.evaluate(() => globalThis.desenhos)
      await page.close()
      counted.push(all)
    })
  const counted = []
  for (const mode of [false, true, { compilationMode: 'annotation' }]) {
    const made = await compiler(mode)
    assert.equal(made.status, 0, made.stdout + made.stderr)
    await draws()
  }
  assert.deepEqual(counted, [4, 1, 1])
  assert.match((await compiler('sim')).stderr, /reactCompiler needs true/)
} finally {
  await browser.close()
  await remove()
}
console.log('OK React in an installed app: server HTML, hydration, children, signals, navigation and packages')
