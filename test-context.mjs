// Contexts of React and modules with state across islands: a provider in the layout reaches the islands of the page, as in Next.js.
import assert from 'node:assert/strict'
import { rm } from 'node:fs/promises'
import { join } from 'node:path'
import { installedApp, launchBrowser } from './tools/installed-app.mjs'

const react = '/** @jsxRuntime automatic */\n/** @jsxImportSource react */\n'
const rt = (names) => `import { ${names} } from '@tessurix/runtime'\n`
const { app, put, build, serve, remove } = await installedApp('contexto', { '@tessurix/react': '', react: '^19', 'react-dom': '^19', '@types/react': '^19', '@types/react-dom': '^19' })
const browser = await launchBrowser()
const island = (name, more = '') => put(`src/pages/${name}.client.tsx`, `import { reactComponent } from '@tessurix/react'
import ${name[0].toUpperCase() + name.slice(1)} from '../components/${name}.js'
${more}export default reactComponent(${name[0].toUpperCase() + name.slice(1)})`)
const plain = (html) => html.replace(/<!--.*?-->/g, '')
const count = (text, part) => text.split(part).length - 1
try {
  await rm(join(app, 'src/pages/index.tsx'), { force: true })
  await put('src/components/contexto.ts', `import { createContext, useContext } from 'react'
export const TemaContext = createContext<{ tema: string; mudar: () => void } | null>(null)
export const NivelContext = createContext(0)
export function useTema() {
  const valor = useContext(TemaContext)
  if (!valor) throw Error('useTema fora do provider')
  return valor
}
`)
  await put('src/components/loja.ts', `import { useSyncExternalStore } from 'react'
let itens = 0
const ouvintes = new Set<() => void>()
export const adicionar = () => { itens++; for (const avisar of ouvintes) avisar() }
export const useItens = () => useSyncExternalStore((avisar) => { ouvintes.add(avisar); return () => ouvintes.delete(avisar) }, () => itens, () => 0)
`)
  await put('src/components/provedor.tsx', react + `import { useContext, useEffect, useState, type ReactNode } from 'react'
import { NivelContext, TemaContext } from './contexto.js'
export default function Provedor({ children, inicial }: { children?: ReactNode; inicial: string }) {
  const [tema, trocar] = useState(inicial)
  const nivel = useContext(NivelContext)
  useEffect(() => { const guardado = localStorage.getItem('tema'); if (guardado) trocar(guardado) }, [])
  return <TemaContext value={{ tema, mudar: () => trocar((atual) => (atual === 'claro' ? 'escuro' : 'claro')) }}><NivelContext value={nivel + 1}>{children}</NivelContext></TemaContext>
}
`)
  await put('src/components/mostra.tsx', react + `import { useContext, useEffect, useState } from 'react'
import { NivelContext, useTema } from './contexto.js'
import { adicionar, useItens } from './loja.js'
export default function Mostra({ nome }: { nome: string }) {
  const { tema, mudar } = useTema()
  const nivel = useContext(NivelContext)
  const itens = useItens()
  const [n, somar] = useState(0)
  useEffect(() => { const lista = ((window as unknown as { montadas?: string[] }).montadas ??= []); lista.push(nome) }, [nome])
  return <p id={nome}><span>{nome}:{tema}:{nivel}:{itens}:{n}</span> <button className="tema" onClick={mudar}>tema</button> <button className="item" onClick={adicionar}>item</button> <button className="n" onClick={() => somar(n + 1)}>n</button></p>
}
`)
  await island('provedor')
  await island('mostra')
  await put('src/pages/visivel.client.tsx', `import { reactComponent } from '@tessurix/react'
import Mostra from '../components/mostra.js'
export const hydrateOn = 'interaction'
export default reactComponent(Mostra)`)
  await put('src/pages/_layout.server.tsx', rt('h, Link, type LayoutProps') + `import Provedor from './provedor.client.js'
import Mostra from './mostra.client.js'
export default ({ children, lado }: LayoutProps & { lado?: LayoutProps['children'] }) => <Provedor inicial="claro"><nav><Link href="/">Início</Link> <Link href="/fundo">Fundo</Link> <Link href="/vivo">Vivo</Link></nav><Mostra nome="menu" />{children}{lado}</Provedor>
`)
  await put('src/pages/_slot-lado.server.tsx', rt('h') + `import Mostra from './mostra.client.js'
export default () => <Mostra nome="lado" />
`)
  await put('src/pages/index.server.tsx', rt('h') + `import Mostra from './mostra.client.js'
import Visivel from './visivel.client.js'
export default () => <main><h1>Início</h1><Mostra nome="pagina" /><Visivel nome="tarde" /></main>
`)
  await put('src/pages/fundo/_layout.server.tsx', rt('h, type LayoutProps') + `import Provedor from '../provedor.client.js'
export default ({ children }: LayoutProps) => <Provedor inicial="fundo">{children}</Provedor>
`)
  await put('src/pages/fundo/index.server.tsx', rt('h') + `import Mostra from '../mostra.client.js'
export default () => <main><h1>Fundo</h1><Mostra nome="interna" /></main>
`)
  await put('src/pages/vivo.server.tsx', rt('h, Defer') + `import Mostra from './mostra.client.js'
const Tarde = async ({ quem }: { quem: string }) => { await new Promise((done) => setTimeout(done, 60)); return <Mostra nome={quem} /> }
export default ({ query }: { query: URLSearchParams }) => <main><h1>Vivo</h1><Defer fallback={<i>espera</i>}>{() => <Tarde quem={'depois' + (query.get('q') ?? '')} />}</Defer></main>
`)
  // Packages keep one state too: in CommonJS, with every kind of export, and behind an import() of two islands.
  const pacote = (name, files) => Promise.all(Object.entries(files).map(([path, text]) => put('node_modules/' + name + '/' + path, text)))
  await pacote('conta-cjs', {
    'package.json': JSON.stringify({ name: 'conta-cjs', version: '1.0.0', main: 'index.js', types: 'index.d.ts' }),
    'estado.js': 'let n = 0; exports.somar = () => ++n; exports.ler = () => n;',
    'index.js': "Object.defineProperty(exports, '__esModule', { value: true }); const e = require('./estado.js'); exports.somar = e.somar; exports.ler = e.ler; ",
    'index.d.ts': 'export declare const somar: () => number\nexport declare const ler: () => number\n',
  })
  await pacote('conta-esm', {
    'package.json': JSON.stringify({ name: 'conta-esm', version: '1.0.0', type: 'module', sideEffects: false, exports: { types: './index.d.ts', default: './index.js' } }),
    'estado.js': 'const estado = { n: 0 }; export const somar = () => ++estado.n; export const ler = () => estado.n; export default class Conta { nome = "esm" }; export const sobra = [1, 2, "naousado"];',
    'index.js': "export * from './estado.js'; export { default } from './estado.js'",
    'index.d.ts': 'export declare const somar: () => number\nexport declare const ler: () => number\nexport default class Conta { nome: string }\n',
  })
  await put('src/components/registro.ts', 'export const eventos: string[] = []\n')
  await put('src/pages/_instrumentation.client.ts', "import { eventos } from '../components/registro.js'\neventos.push('inicio')\n")
  await put('src/components/tardio.tsx', react + `import { useState } from 'react'
import * as cjs from 'conta-cjs'
import Conta, { ler, somar } from 'conta-esm'
import { useTema } from './contexto.js'
import { eventos } from './registro.js'
export default function Tardio({ nome }: { nome: string }) {
  const [, desenhar] = useState(0)
  return <button id={nome} onClick={() => { cjs.somar(); somar(); eventos.push(nome); desenhar((n) => n + 1) }}>{[nome, 'cjs', new Conta().nome, useTema().tema, cjs.ler(), ler(), eventos.join('+')].join(':')}</button>
}
`)
  for (const name of ['um', 'dois']) {
    await put(`src/components/${name}.tsx`, react + `import dynamic from '@tessurix/react/dynamic'
const Tardio = dynamic(() => import('./tardio.js'), { ssr: false })
export default function ${name === 'um' ? 'Um' : 'Dois'}() { return <p><Tardio nome="${name}" /></p> }
`)
    await island(name)
  }
  await put('src/pages/pacotes.server.tsx', rt('h') + `import Um from './um.client.js'
import Dois from './dois.client.js'
export default () => <main><h1>Pacotes</h1><Um /><Dois /></main>
`)
  for (const partial of [false, true]) {
    await put('src/pages/_routes.server.ts', partial ? 'export const cacheComponents = true\n' : 'export {}\n')
    const done = build()
    assert.equal(done.status, 0, done.stdout + done.stderr)
    await serve('start', async (base, log) => {
      const get = async (path) => plain(await (await fetch(base + path)).text())
      const inicio = await get('/')
      for (const text of ['menu:claro:1:0:0', 'pagina:claro:1:0:0', 'tarde:claro:1:0:0', 'lado:claro:1:0:0']) assert.equal(count(inicio, text), 1, text + '\n' + inicio.replace(/<style[\s\S]*?<\/style>/g, '') + log())
      const fundo = await get('/fundo')
      for (const text of ['menu:claro:1', 'interna:fundo:2', 'lado:claro:1']) assert(fundo.includes(text), text + log())
      for (let i = 0; i < 2; i++) assert((await get('/vivo?q=' + i)).includes('depois' + i + ':claro:1:0:0'), log())

      const context = await browser.newContext({ locale: 'pt-BR' })
      const page = await context.newPage()
      const errors = []
      page.on('pageerror', (error) => errors.push(String(error)))
      page.on('console', (message) => message.type() === 'error' && !/favicon/.test(message.location().url) && errors.push(message.text()))
      const shows = async (...texts) => {
        for (const text of texts) await page.locator('span', { hasText: new RegExp('^' + text + '$') }).waitFor({ timeout: 8000 }).catch(async (error) => { throw Error(text + '\n' + (await page.locator('body').innerText()) + '\n' + errors.join('\n') + error.message) })
      }
      await page.goto(base)
      await page.waitForFunction(() => window.montadas?.length === 3)
      // A change of the provider reaches every island, and none of them starts again.
      await page.locator('#pagina .n').click()
      await page.locator('#pagina .tema').click()
      await shows('menu:escuro:1:0:0', 'pagina:escuro:1:0:1', 'lado:escuro:1:0:0')
      // This one starts with the click, with the value of now.
      await page.locator('#tarde .item').click()
      await shows('tarde:escuro:1:1:0', 'menu:escuro:1:1:0', 'pagina:escuro:1:1:1', 'lado:escuro:1:1:0')
      assert.deepEqual(await page.evaluate(() => window.montadas.toSorted()), ['lado', 'menu', 'pagina', 'tarde'])

      // The next pages enter the same provider, which keeps its state.
      await page.getByRole('link', { name: 'Fundo' }).click()
      await shows('menu:escuro:1:1:0', 'interna:fundo:2:1:0')
      await page.locator('#menu .tema').click()
      await shows('menu:claro:1:1:0', 'interna:fundo:2:1:0')
      await page.locator('#interna .tema').click()
      await shows('interna:claro:2:1:0')
      await page.getByRole('link', { name: 'Vivo' }).click()
      await page.locator('#menu .tema').click()
      await shows('menu:escuro:1:1:0', 'depois:escuro:1:1:0')
      assert.equal(await page.evaluate(() => window.montadas.filter((nome) => nome === 'menu').length), 1)

      // A value that only the browser has arrives after the first drawing, without a difference from the HTML.
      await page.evaluate(() => localStorage.setItem('tema', 'guardado'))
      await page.goto(base + '/fundo')
      await shows('menu:guardado:1:0:0', 'interna:guardado:2:0:0', 'lado:guardado:1:0:0')
      const says = (nome, texto) => page.locator('#' + nome, { hasText: new RegExp('^' + texto.replaceAll('+', '\\+') + '$') }).waitFor({ timeout: 8000 }).catch(async (error) => { throw Error(texto + '\n' + (await page.locator('body').innerText()) + errors.join('\n') + error.message) })
      await page.goto(base + '/pacotes')
      await says('um', 'um:cjs:esm:guardado:0:0:inicio')
      await says('dois', 'dois:cjs:esm:guardado:0:0:inicio')
      await page.locator('#um').click()
      await says('um', 'um:cjs:esm:guardado:1:1:inicio+um')
      await page.locator('#dois').click()
      await says('dois', 'dois:cjs:esm:guardado:2:2:inicio+um+dois')
      assert.deepEqual(errors, [])
      await context.close()
    })
  }
  console.log('OK context: React contexts and shared modules across islands, layouts, regions and navigation')
} finally {
  await browser.close()
  await remove()
}
