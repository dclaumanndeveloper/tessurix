// What Tessurix has in place of the packages that most projects with Next.js install, and the conversion to it.
import assert from 'node:assert/strict'
import { mkdir, readFile, readdir, rm, writeFile } from 'node:fs/promises'
import { spawnSync } from 'node:child_process'
import { dirname, join } from 'node:path'
import { clsx, cva } from './dist/classes.js'
import * as query from './dist/search.js'
import { createJSONStorage, createStore, devtools, persist, shallow, subscribeWithSelector } from './dist/store.js'
import { ownPackages } from './tools/next-own.mjs'
import { installedApp, launchBrowser } from './tools/installed-app.mjs'

assert.equal(clsx('a', false, null, undefined, 0, true, '', { b: 1, c: 0 }, ['d', ['e', { f: true }]], 7), 'a b d e f 7')
const look = cva(['base', { x: true }], {
  variants: { tom: { claro: 'claro', forte: ['forte', 'cor'] }, largo: { true: 'largo', false: 'curto' }, nivel: { 0: 'zero', 1: 'um' } },
  defaultVariants: { tom: 'claro', nivel: 0 },
  compoundVariants: [{ tom: ['forte', 'claro'], largo: true, class: 'junto' }, { tom: 'forte', nivel: 1, className: 'topo' }],
})
for (const [props, wanted] of [
  [undefined, 'base x claro zero'],
  [{ largo: true }, 'base x claro largo zero junto'],
  [{ tom: 'forte', largo: false, nivel: 1, class: 'fim' }, 'base x forte cor curto um topo fim'],
  [{ tom: null, className: 'fim' }, 'base x zero fim'],
  [{ tom: undefined }, 'base x claro zero'],
])
  assert.equal(look(props), wanted)
assert.equal(cva('a')({ class: 'b' }), 'a b')

{
  const saved = new Map([['a', '{"state":{"n":5},"version":0}'], ['velho', '{"state":{"n":1},"version":1}']])
  const storage = createJSONStorage(() => ({ getItem: (name) => saved.get(name) ?? null, setItem: (name, text) => void saved.set(name, text), removeItem: (name) => void saved.delete(name) }))
  const base = (set) => ({ n: 0, mais: () => set((now) => ({ n: now.n + 1 })) })
  const a = createStore(persist(base, { name: 'a', storage }))
  // What was saved is there at once, and the first state is still the one of the HTML.
  assert.deepEqual([a.getState().n, a.getInitialState().n, a.persist.hasHydrated(), saved.get('a')], [5, 0, true, '{"state":{"n":5},"version":0}'])
  a.getState().mais()
  assert.equal(saved.get('a'), '{"state":{"n":6},"version":0}')
  const old = createStore(persist(base, { name: 'velho', storage, version: 2, migrate: async (was, version) => ({ n: was.n + version * 10 }) }))
  assert.deepEqual([old.getState().n, old.persist.hasHydrated()], [0, false])
  await new Promise((done) => setTimeout(done, 5))
  assert.deepEqual([old.getState().n, saved.get('velho')], [11, '{"state":{"n":11},"version":2}'])
  const seen = []
  const parts = createStore(subscribeWithSelector(() => ({ n: 1, t: 'a' })))
  parts.subscribe((now) => now.n, (now, before) => seen.push([before, now]))
  parts.setState({ t: 'b' })
  parts.setState({ n: 2 })
  assert.deepEqual(seen, [[1, 2]])
  const sent = []
  let hear
  globalThis.__REDUX_DEVTOOLS_EXTENSION__ = { connect: () => ({ init: (now) => sent.push(['init', now.n]), send: ({ type }, now) => sent.push([type, now.n]), subscribe: (listener) => void (hear = listener) }) }
  const watched = createStore(devtools((set) => ({ n: 0, mais: () => set({ n: 1 }, undefined, 'mais') })))
  watched.getState().mais()
  hear({ type: 'DISPATCH', payload: { type: 'JUMP_TO_STATE' }, state: '{"n":3}' })
  delete globalThis.__REDUX_DEVTOOLS_EXTENSION__
  assert.deepEqual([sent, watched.getState().n], [[['init', 0], ['mais', 1]], 3])
  assert.deepEqual([shallow([1, 2], [1, 2]), shallow({ a: 1 }, { b: 1 }), shallow(new Map([[1, 2]]), new Map([[1, 2]])), shallow(new Set([1]), new Set([2]))], [true, false, true, false])

  const names = { q: query.parseAsString.withDefault(''), p: query.parseAsInteger.withDefault(1), d: query.parseAsIsoDate, e: query.parseAsStringLiteral(['a', 'b']), cor: query.parseAsArrayOf(query.parseAsString), m: query.parseAsNativeArrayOf(query.parseAsInteger) }
  const load = query.createLoader(names, { urlKeys: { q: 'busca' } })
  assert.deepEqual(load('?busca=ol%C3%A1+a&p=3.7&d=2024-02-30&e=c&cor=a%252Cb,c&m=1&m=x&m=2'), { q: 'olá a', p: 3, d: null, e: null, cor: ['a,b', 'c'], m: [1, 2] })
  assert.deepEqual(await load(Promise.resolve({ p: 'x', m: ['4'] })), { q: '', p: 1, d: null, e: null, cor: null, m: [4] })
  assert.throws(() => load('?p=x', { strict: true }), /não|not accepted/)
  const href = query.createSerializer(names, { urlKeys: { q: 'busca' } })
  assert.equal(href({ q: 'a b&c/d', p: 1, cor: ['a,b', 'c'], m: [1, 2] }), '?busca=a+b%26c/d&cor=a%252Cb,c&m=1&m=2')
  assert.equal(href('/x?p=2&k=1#fim', { p: null, q: 'x' }), '/x?k=1&busca=x#fim')
}

// A name without an equivalent keeps the package in the whole project, and the others change.
const files = new Map([
  ['a.tsx', "import clsx, { type ClassValue } from 'clsx'\nimport { useTheme as tema } from 'next-themes'\nexport { cx as junta } from 'class-variance-authority'\nconst texto = 'clsx'"],
  ['b.ts', "import { ThemeProvider, outro } from 'next-themes'\nconst c = await import('class-variance-authority')"],
])
assert.deepEqual([...ownPackages(files)], ['clsx'])
assert.equal(files.get('a.tsx').split('\n').slice(0, 2).join('\n'), "import { clsx } from '@tessurix/runtime/classes'\nimport type { ClassValue } from '@tessurix/runtime/classes'")
assert.match(files.get('a.tsx'), /from 'next-themes'\nexport \{ cx as junta \} from 'class-variance-authority'\nconst texto = 'clsx'/)

const libraries = { '@tessurix/react': '', react: '^19', 'react-dom': '^19', '@types/react': '^19', '@types/react-dom': '^19', '@types/node': '^24' }
const { app, root, cli, put, build, serve, remove } = await installedApp('pacotes-proprios', libraries)
const slow = 'export default async function Devagar() { await new Promise((pronto) => setTimeout(pronto, 900)); return <h1>Devagar</h1> }'
const files2 = {
  'tsconfig.json': JSON.stringify({ compilerOptions: { jsx: 'preserve', paths: { '@/*': ['./*'] } } }),
  'package.json': JSON.stringify({ name: 'loja', dependencies: { next: '16.5.3', react: '^19', 'react-dom': '^19', clsx: '^2', 'class-variance-authority': '^0.7', 'next-themes': '^0.4', 'nextjs-toploader': '^3', zustand: '^5', nuqs: '^2' } }),
  'lib/utils.ts': 'import { clsx, type ClassValue } from "clsx"\nexport function cn(...inputs: ClassValue[]) { return clsx(inputs) }',
  'components/theme-provider.tsx': `"use client"
import * as React from "react"
import { ThemeProvider as NextThemesProvider } from "next-themes"
export function ThemeProvider({ children, ...props }: React.ComponentProps<typeof NextThemesProvider>) { return <NextThemesProvider {...props}>{children}</NextThemesProvider> }`,
  'components/botao.tsx': `"use client"
import * as React from "react"
import { useEffect, useState } from "react"
import { useTheme } from "next-themes"
import { cva, type VariantProps } from "class-variance-authority"
import { cn } from "@/lib/utils"
const variantes = cva("base", { variants: { tom: { claro: "claro", forte: "forte" }, largo: { true: "largo" } }, defaultVariants: { tom: "claro" } })
function Botao({ className, tom, largo, ...props }: React.ComponentProps<"button"> & VariantProps<typeof variantes>) { return <button className={cn(variantes({ tom, largo, className }))} {...props} /> }
export function Tema() {
  const { theme, setTheme, resolvedTheme, themes, systemTheme } = useTheme()
  const [pronto, muda] = useState(false)
  useEffect(() => muda(true), [])
  return <div><output>{pronto ? [theme, resolvedTheme, systemTheme, themes.join("/")].join(" ") : "?"}</output><Botao id="escuro" tom="forte" largo onClick={() => setTheme("dark")}>escuro</Botao><Botao id="sistema" className="p" onClick={() => setTheme((antes) => antes === "dark" ? "system" : "light")}>sistema</Botao></div>
}`,
  'lib/loja.ts': `import { create } from "zustand"
import { createJSONStorage, devtools, persist } from "zustand/middleware"
interface Loja { itens: string[]; aberta: boolean; poe: (item: string) => void }
export const useLoja = create<Loja>()(devtools(persist((set, get) => ({ itens: [], aberta: false, poe: (item) => set({ itens: [...get().itens, item] }, undefined, "poe") }), { name: "loja", storage: createJSONStorage(() => localStorage), partialize: ({ itens }) => ({ itens }) })))`,
  'lib/filtros.ts': `import { createLoader, createSerializer, parseAsInteger, parseAsString, parseAsStringLiteral } from "nuqs/server"
export const filtros = { q: parseAsString.withDefault(""), pagina: parseAsInteger.withDefault(1), ordem: parseAsStringLiteral(["nome", "preco"]) }
export const leFiltros = createLoader(filtros)
export const href = createSerializer(filtros)`,
  'components/loja.tsx': `"use client"
import { useShallow } from "zustand/react/shallow"
import { useLoja } from "@/lib/loja"
export function Carrinho() { const [itens, poe] = useLoja(useShallow((loja) => [loja.itens, loja.poe])); return <button id="carrinho" onClick={() => poe("livro")}>{itens.length + " itens"}</button> }
export function Resumo() { const itens = useLoja((loja) => loja.itens); return <p id="resumo">{itens.join(",")}</p> }`,
  'components/filtros.tsx': `"use client"
import { debounce, useQueryState, useQueryStates, parseAsInteger } from "nuqs"
import { filtros } from "@/lib/filtros"
export function Filtros() {
  const [{ q, ordem }, muda] = useQueryStates(filtros, { shallow: false })
  return <div><input id="q" value={q} onChange={(e) => muda({ q: e.target.value, pagina: null }, { limitUrlUpdates: debounce(150) })} /><button id="ordem" onClick={() => muda((antes) => ({ ordem: antes.ordem === "nome" ? "preco" : "nome" }))}>{ordem ?? "sem ordem"}</button></div>
}
export function Pagina() { const [pagina, muda] = useQueryState("pagina", parseAsInteger.withDefault(1).withOptions({ history: "push" })); return <button id="pagina" onClick={() => { muda((antes) => antes + 1); muda((antes) => antes + 1) }}>{"pagina " + pagina}</button> }`,
  'app/busca/page.tsx': `import { Carrinho, Resumo } from "@/components/loja"
import { Filtros, Pagina } from "@/components/filtros"
import { href, leFiltros } from "@/lib/filtros"
export default async function Busca({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) { const { q, pagina, ordem } = await leFiltros(searchParams); return <main><h1>Busca</h1><p id="servidor">{[q, pagina, ordem].join("|")}</p><a id="link" href={href("/busca", { q: "x y", pagina: 2 })}>link</a><Filtros /><Pagina /><Carrinho /><Resumo /></main> }`,
  'app/layout.tsx': `import { ThemeProvider } from "@/components/theme-provider"
import NextTopLoader from "nextjs-toploader"
import { NuqsAdapter } from "nuqs/adapters/next/app"
import { Tema } from "@/components/botao"
import Link from "next/link"
export const metadata = { title: "Loja" }
export default function Root({ children }: { children: React.ReactNode }) { return <html lang="pt-BR" suppressHydrationWarning><body><NextTopLoader color="rgb(1, 2, 3)" showSpinner={false} height={5} /><ThemeProvider attribute="class" defaultTheme="system" enableSystem disableTransitionOnChange><Tema /><Link href="/devagar">Devagar</Link><NuqsAdapter>{children}</NuqsAdapter></ThemeProvider></body></html> }`,
  'app/page.tsx': 'export default function Home() { return <h1>Início</h1> }',
  'app/devagar/page.tsx': 'export const dynamic = "force-dynamic"\n' + slow,
}
async function states(address, log) {
  const errors = []
  const context = await browser.newContext({ locale: 'pt-BR' })
  const page = await context.newPage()
  page.on('pageerror', (error) => errors.push(String(error)))
  page.on('console', (message) => !message.location().url.endsWith('/favicon.ico') && errors.push(message.text()))
  const text = (id, wanted) => page.waitForFunction(([id, wanted]) => document.getElementById(id).textContent === wanted, [id, wanted])
  const address2 = address + '/busca?q=caf%C3%A9&pagina=3&ordem=errada&outro=1'
  const html = await (await fetch(address2)).text()
  assert.match(html.replaceAll(/<!--.*?-->/g, ''), /id="servidor">café\|3\|<.*href="\/busca\?q=x\+y&(amp;)?pagina=2".*value="café".*sem ordem.*pagina 3.*0 itens/s)
  await page.goto(address2)
  await ready(page)
  await page.click('#carrinho')
  await page.click('#carrinho')
  await text('carrinho', '2 itens')
  await text('resumo', 'livro,livro')
  assert.equal(await page.evaluate(() => localStorage.loja), '{"state":{"itens":["livro","livro"]},"version":0}')
  // Two changes in one click are one step of the address.
  await page.click('#pagina')
  await text('pagina', 'pagina 5')
  await page.waitForURL('**/busca?q=caf%C3%A9&pagina=5&ordem=errada&outro=1')
  await text('servidor', 'café|3|')
  await page.goBack()
  await text('pagina', 'pagina 3')
  // The field changes at once, and the address when the visitor stops.
  await page.locator('#q').fill('')
  await page.locator('#q').pressSequentially('chá', { delay: 20 })
  assert.equal(await page.locator('#q').inputValue(), 'chá')
  await page.waitForURL('**/busca?q=ch%C3%A1&ordem=errada&outro=1')
  await text('servidor', 'chá|1|')
  await text('pagina', 'pagina 1')
  await page.click('#ordem')
  await text('servidor', 'chá|1|nome')
  await page.click('#ordem')
  await text('servidor', 'chá|1|preco')
  assert.equal(await page.locator('#ordem').textContent(), 'preco')
  await page.reload()
  await ready(page)
  await text('carrinho', '2 itens')
  await text('ordem', 'preco')
  assert.deepEqual(errors, [], log())
  await context.close()
}
const browser = await launchBrowser()
const ready = (page) => page.waitForFunction(() => performance.getEntriesByName('tessurix:boot').length)
const scheme = (page) => page.evaluate(() => document.documentElement.style.colorScheme)
/** classes: whether the theme is a class of <html>. */
async function checked(address, log, classes) {
  const errors = []
  const context = await browser.newContext({ locale: 'pt-BR', colorScheme: 'dark' })
  const page = await context.newPage()
  page.on('pageerror', (error) => errors.push(String(error)))
  page.on('console', (message) => !message.location().url.endsWith('/favicon.ico') && errors.push(message.text()))
  const theme = () => page.evaluate((classes) => (classes ? document.documentElement.className : document.documentElement.dataset.theme), classes)
  const shows = (text) => page.waitForFunction((text) => document.querySelector('output').textContent === text, text)
  // Before any file of JavaScript arrives, the page already has its colors.
  await page.route('**/*.js*', async (route) => {
    await new Promise((done) => setTimeout(done, 300))
    await route.continue()
  })
  await page.goto(address, { waitUntil: 'commit' })
  await page.locator('h1').waitFor()
  assert.equal(await page.evaluate(() => performance.getEntriesByName('tessurix:boot').length), 0)
  assert.equal(await theme(), 'dark')
  assert.equal(await scheme(page), 'dark')
  await ready(page)
  await page.unroute('**/*.js*')
  await shows('system dark dark light/dark/system')
  await page.emulateMedia({ colorScheme: 'light' })
  await shows('system light light light/dark/system')
  assert.equal(await theme(), 'light')
  // Another tab follows, and the choice stays.
  const other = await context.newPage()
  await other.goto(address)
  await ready(other)
  await page.click('#escuro')
  await shows('dark dark light light/dark/system')
  assert.equal(await theme(), 'dark')
  await other.waitForFunction(() => document.documentElement.style.colorScheme === 'dark')
  await other.close()
  await page.reload()
  await ready(page)
  await shows('dark dark light light/dark/system')
  await page.click('#sistema')
  await shows('system light light light/dark/system')
  assert.equal(await page.evaluate(() => document.adoptedStyleSheets.length < 2), true)

  const bar = page.locator('[data-tx-progress]')
  assert.equal(await bar.count(), 0)
  await page.getByRole('link', { name: 'Devagar' }).click()
  await bar.waitFor({ state: 'attached' })
  assert.deepEqual(await bar.evaluate((el) => [getComputedStyle(el).backgroundColor, getComputedStyle(el).height, el.getAttribute('role'), el.getAttribute('aria-label')]), ['rgb(1, 2, 3)', '5px', 'progressbar', 'Carregando'])
  const early = Number(await bar.getAttribute('aria-valuenow'))
  await page.waitForFunction((early) => Number(document.querySelector('[data-tx-progress]').getAttribute('aria-valuenow')) > early, early)
  await page.getByRole('heading', { name: 'Devagar' }).waitFor()
  await bar.waitFor({ state: 'detached' })
  assert.equal(await theme(), 'light')
  assert.deepEqual(errors, [], log())
  await context.close()
}
try {
  const next = join(root, 'next')
  for (const [path, text] of Object.entries(files2)) {
    await mkdir(dirname(join(next, path)), { recursive: true })
    await writeFile(join(next, path), text)
  }
  // Only the converter reads them, to know that they run in the browser.
  for (const name of ['clsx', 'class-variance-authority', 'next-themes', 'nextjs-toploader', 'zustand', 'nuqs']) {
    await mkdir(join(next, 'node_modules', name), { recursive: true })
    await writeFile(join(next, 'node_modules', name, 'package.json'), JSON.stringify({ name, version: '1.0.0', main: 'index.js' }))
    await writeFile(join(next, 'node_modules', name, 'index.js'), /^next/.test(name) ? '"use client"\n' : '')
    await mkdir(join(next, 'node_modules', name, 'adapters/next'), { recursive: true })
    await writeFile(join(next, 'node_modules', name, 'adapters/next/app.js'), '"use client"\n')
  }
  for (const path of await readdir(join(app, 'src'))) if (path !== 'tessurix.d.ts') await rm(join(app, 'src', path), { recursive: true })
  const run = spawnSync(process.execPath, [cli, 'migrate-next', next, '--write', app, '--force'], { cwd: app, encoding: 'utf8' })
  assert.equal(run.status, 0, run.stdout + run.stderr)
  const { dependencies } = JSON.parse(await readFile(join(app, 'package.json'), 'utf8'))
  for (const name of ['clsx', 'class-variance-authority', 'next-themes', 'nextjs-toploader', 'zustand', 'nuqs']) assert(!(name in dependencies), name + '\n' + run.stdout)
  let made = build()
  assert.equal(made.status, 0, made.stdout + made.stderr + (await readFile(join(app, 'MIGRACAO-NEXT.md'), 'utf8')))
  await serve('start', async (address, log) => {
    const html = await (await fetch(address)).text()
    assert.match(html, /<button class="base forte largo" id="escuro">/)
    await checked(address, log, true)
    await states(address, log)
  })

  // The same with signals.
  for (const path of await readdir(join(app, 'src'))) if (path !== 'tessurix.d.ts') await rm(join(app, 'src', path), { recursive: true })
  await put('src/pages/_layout.server.tsx', `import { h, Link, type Child } from '@tessurix/runtime'
import { Theme } from '@tessurix/runtime/theme'
import Tema from './tema.client.js'
export default function Layout({ children }: { children: Child }) { return <div><Theme disableTransitionOnChange /><Tema /><Link href="/devagar">Devagar</Link>{children}</div> }`)
  await put('src/pages/tema.client.tsx', `import { h } from '@tessurix/runtime'
import { useTheme } from '@tessurix/runtime/theme'
import { clsx } from '@tessurix/runtime/classes'
export default function Tema() {
  const { state, themes, setTheme } = useTheme()
  return <div class={clsx('a', { b: true })}><output>{state.bind((agora) => [agora.theme, agora.resolvedTheme, agora.systemTheme, themes.join('/')].join(' '))}</output><button id="escuro" onClick={() => setTheme('dark')}>escuro</button><button id="sistema" onClick={() => setTheme('system')}>sistema</button></div>
}`)
  await put('src/style.css', "@import 'tailwindcss';\n")
  await put('src/pages/_instrumentation.client.ts', "import { showProgress } from '@tessurix/runtime/progress'\nshowProgress({ color: 'rgb(1, 2, 3)', height: 5 })\n")
  await put('src/loja.ts', `import { createStore, persist } from '@tessurix/runtime/store'
export const loja = createStore<{ itens: string[]; poe: (item: string) => void }>()(persist((set, get) => ({ itens: [], poe: (item) => set({ itens: [...get().itens, item] }) }), { name: 'loja', partialize: ({ itens }) => ({ itens }) }))`)
  await put('src/filtros.ts', files2['lib/filtros.ts'].replace('nuqs/server', '@tessurix/runtime/search'))
  await put('src/pages/busca.server.tsx', `import { h } from '@tessurix/runtime'
import { href, leFiltros } from '../filtros.js'
import Carrinho from './carrinho.client.js'
import Filtros from './filtros.client.js'
import Pagina from './pagina.client.js'
import Resumo from './resumo.client.js'
export const prerender = false
export default function Busca({ query }: { query: URLSearchParams }) { const { q, pagina, ordem } = leFiltros(query); return <main><h1>Busca</h1><p id="servidor">{[q, pagina, ordem].join('|')}</p><a id="link" href={href('/busca', { q: 'x y', pagina: 2 })}>link</a><Filtros /><Pagina /><Carrinho /><Resumo /></main> }`)
  for (const name of ['Carrinho', 'Filtros', 'Pagina', 'Resumo']) await put('src/pages/' + name.toLowerCase() + '.client.tsx', `export { ${name} as default } from '../partes.js'\n`)
  await put('src/partes.tsx', `import { h } from '@tessurix/runtime'
import { debounce, parseAsInteger, useQueryState, useQueryStates } from '@tessurix/runtime/search'
import { useStore } from '@tessurix/runtime/store'
import { filtros } from './filtros.js'
import { loja } from './loja.js'
export function Carrinho() { const itens = useStore(loja, (agora) => agora.itens); return <button id="carrinho" onClick={() => loja.getState().poe('livro')}>{itens.bind((lista) => lista.length + ' itens')}</button> }
export function Resumo() { const itens = useStore(loja, (agora) => agora.itens); return <p id="resumo">{itens.bind((lista) => lista.join(','))}</p> }
export function Filtros() {
  const [estado, muda] = useQueryStates(filtros, { shallow: false })
  return <div><input id="q" value={estado.bind(({ q }) => q)} onInput={(event) => muda({ q: (event.currentTarget as HTMLInputElement).value, pagina: null }, { limitUrlUpdates: debounce(150) })} /><button id="ordem" onClick={() => muda((antes) => ({ ordem: antes.ordem === 'nome' ? 'preco' : 'nome' }))}>{estado.bind(({ ordem }) => ordem ?? 'sem ordem')}</button></div>
}
export function Pagina() { const [pagina, muda] = useQueryState('pagina', parseAsInteger.withDefault(1).withOptions({ history: 'push' })); return <button id="pagina" onClick={() => { muda((antes) => antes + 1); muda((antes) => (antes ?? 0) + 1) }}>{pagina.bind((agora) => 'pagina ' + agora)}</button> }`)
  await put('src/pages/index.server.tsx', "import { h } from '@tessurix/runtime'\nexport default function Home() { return <h1>Início</h1> }")
  await put('src/pages/devagar.server.tsx', "import { h } from '@tessurix/runtime'\nexport const prerender = false\n" + slow)
  made = build()
  assert.equal(made.status, 0, made.stdout + made.stderr)
  await serve('start', async (address, log) => {
    await checked(address, log, false)
    await states(address, log)
  })
} finally {
  await browser.close()
  await remove()
}
console.log('Theme, classes, progress bar, store and state in the address passed')
