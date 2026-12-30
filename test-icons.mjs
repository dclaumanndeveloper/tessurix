// The icons: the same names and the same HTML as lucide-react, with and without React, and the conversion of a project.
import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { mkdir, readdir, readFile, rm, writeFile } from 'node:fs/promises'
import { dirname, join } from 'node:path'
import { installedApp, launchBrowser } from './tools/installed-app.mjs'
import { ownIcons } from './tools/next-icons.mjs'

const { version } = JSON.parse(await readFile('src/icons/lucide.json', 'utf8'))
const { version: radixVersion } = JSON.parse(await readFile('src/icons/radix.json', 'utf8'))

const output = new Map([
  ['a.tsx', "import { Home, type LucideProps as P, Github } from 'lucide-react'\nimport Sino from 'lucide-react/dist/esm/icons/bell.js'\nexport { X as Fecha } from 'lucide-react'\nimport * as I from 'lucide-react'\nconst s = I.Sun\nconst t = () => import('lucide-react/icons/home')"],
  ['b.ts', "import { LucideProvider, Icon } from 'lucide-react'\nimport tudo from 'lucide-react/dynamicIconImports'\nexport * from 'lucide-react'\ntype L = import('lucide-react').LucideIcon"],
  ['c.mdx', "import { Sun } from 'lucide-react'\n\nTexto com import { Sun } from 'lucide-react' no meio."],
  ['d.ts', "import * as I from 'lucide-react'\nI.Github"],
])
const found = ownIcons(output, new Set(['a.tsx', 'c.mdx']))
assert.deepEqual([found.used, [...found.left].filter(([, names]) => names.size), found.gone.includes('lucide-react'), found.gone.includes('@radix-ui/react-icons')], [true, [['lucide-react', new Set(['Github'])]], false, true])
assert.equal(output.get('a.tsx'), "import { Home, type LucideProps as P } from '@tessurix/icons'\nimport { Github } from 'lucide-react'\nimport { Bell as Sino } from '@tessurix/icons'\nexport { X as Fecha } from '@tessurix/icons'\nimport * as I from '@tessurix/icons'\nconst s = I.Sun\nconst t = () => import('@tessurix/icons').then((icons) => ({ default: icons.House }))")
assert.equal(output.get('b.ts'), "import { LucideProvider, Icon } from '@tessurix/icons/react'\nimport { default as tudo } from '@tessurix/icons/react/dynamic'\nexport * from '@tessurix/icons/react'\ntype L = import('@tessurix/icons/react').LucideIcon")
assert.equal(output.get('c.mdx'), "import { Sun } from '@tessurix/icons'\n\nTexto com import { Sun } from 'lucide-react' no meio.")
assert.match(output.get('d.ts'), /'lucide-react'/)
{
  // The ones of Radix. A name that they do not have stays.
  const radix = new Map([
    ['a.tsx', "import { HomeIcon, Cross2Icon as X } from '@radix-ui/react-icons'\nimport * as R from '@radix-ui/react-icons'\nR.SunIcon"],
    ['b.tsx', "import { MoonIcon, NadaIcon } from '@radix-ui/react-icons'\nimport type { IconProps } from '@radix-ui/react-icons'"],
  ])
  const { left, gone } = ownIcons(radix, new Set(['a.tsx']))
  assert.deepEqual([[...left.get('@radix-ui/react-icons')], gone.includes('@radix-ui/react-icons')], [['NadaIcon'], false])
  assert.equal(radix.get('a.tsx'), "import { HomeIcon, Cross2Icon as X } from '@tessurix/icons/radix'\nimport * as R from '@tessurix/icons/radix'\nR.SunIcon")
  assert.equal(radix.get('b.tsx'), "import { MoonIcon } from '@tessurix/icons/react/radix'\nimport { NadaIcon } from '@radix-ui/react-icons'\nimport type { IconProps } from '@tessurix/icons/react/radix'")
}

const { app, cli, put, build, serve, remove } = await installedApp('icones', {
  '@tessurix/react': '', '@tessurix/icons': '', react: '^19', 'react-dom': '^19', '@types/react': '^19', '@types/react-dom': '^19', 'lucide-react': version, '@radix-ui/react-icons': radixVersion,
})
const browser = await launchBrowser()
try {
  await put('compara.mjs', `import assert from 'node:assert/strict'
import { createElement as c } from 'react'
import { renderToStaticMarkup as html } from 'react-dom/server'
import * as lucide from 'lucide-react'
import * as names from 'lucide-react/dynamic'
import * as react from '@tessurix/icons/react'
import * as chosen from '@tessurix/icons/react/dynamic'
const own = await import('@tessurix/icons')
const all = Object.keys(lucide).filter((name) => !/^(default|module\\.exports)$/.test(name)).sort()
assert.deepEqual(Object.keys(react).sort(), all)
assert.deepEqual(Object.keys(react.icons).sort(), Object.keys(lucide.icons).sort())
assert.deepEqual([...chosen.iconNames].sort(), [...names.iconNames].sort())
const icons = all.filter((name) => lucide[name]?.render && name !== 'Icon')
assert(icons.length > 7000)
for (const name of icons) {
  assert.equal(html(c(react[name])), html(c(lucide[name])), name)
  assert.equal(react[name].displayName, lucide[name].displayName)
  assert.equal(typeof own[name], 'function', name)
}
for (const name of chosen.iconNames.filter((_, at) => at % 40 === 0)) assert.equal(html(c((await chosen.dynamicIconImports[name]()).default)), html(c((await names.dynamicIconImports[name]()).default)), name)
const looks = [{ size: 16 }, { size: '2em', color: 'red' }, { size: 48, absoluteStrokeWidth: true }, { width: 12, strokeWidth: 1, absoluteStrokeWidth: true }, { size: '1em', absoluteStrokeWidth: true }, { nonScalingStroke: true }, { className: 'w-4  lucide-house a' }, { 'aria-label': 'x' }, { 'aria-hidden': false }, { role: 'img' }, { title: 't' }, { 'aria-label': undefined }, { style: { color: 'red' }, id: 'k', 'data-x': 1 }, { children: c('title', null, 'oi') }, { strokeLinecap: 'butt', fill: 'blue', viewBox: '0 0 1 1' }, { size: 0, color: '' }, { size: null }, { height: 3 }]
const data = { name: 'casa', size: 32, node: [['path', { d: 'M1 1', key: 'a' }]], aliases: ['lar'] }
const views = [...looks.map((look) => (from) => c(from.House, look)), ({ createLucideIcon }) => c(createLucideIcon('MinhaCasa2', data.node, ['lar'])), ({ createLucideIcon }) => c(createLucideIcon(data)), ({ Icon }) => c(Icon, { iconNode: data.node, className: 'x' }), ({ Icon }) => c(Icon, { icon: data, size: 9, absoluteStrokeWidth: true })]
const usual = { size: 10, color: 'green', strokeWidth: 3, absoluteStrokeWidth: true, className: 'ctx', nonScalingStroke: true }
for (const view of views) {
  assert.equal(html(view(react)), html(view(lucide)))
  assert.equal(html(c(react.LucideProvider, usual, view(react))), html(c(lucide.LucideProvider, usual, view(lucide))))
}
`)
  execFileSync(process.execPath, ['compara.mjs'], { cwd: app, stdio: 'inherit' })
  await put('compara-radix.mjs', `import assert from 'node:assert/strict'
import { createElement as c } from 'react'
import { renderToStaticMarkup as html } from 'react-dom/server'
import * as radix from '@radix-ui/react-icons'
import * as react from '@tessurix/icons/react/radix'
import * as own from '@tessurix/icons/radix'
const names = Object.keys(radix).filter((name) => !/^(default|module\\.exports|__esModule)$/.test(name)).sort()
assert(names.length > 300)
assert.deepEqual(Object.keys(react).sort(), names)
assert.deepEqual(Object.keys(own).sort(), names)
// The attributes do not always come in the same order.
const read = (text) => [...text.matchAll(/<(\\w+)([^>]*)>/g)].map(([, tag, attrs]) => [tag, (attrs.match(/[\\w:-]+="[^"]*"/g) ?? []).sort()])
for (const name of names) for (const look of [{}, { color: 'red', width: 20, className: 'w-4', 'aria-label': 'x' }]) assert.deepEqual(read(html(c(react[name], look))), read(html(c(radix[name], look))), name)
`)
  execFileSync(process.execPath, ['compara-radix.mjs'], { cwd: app, stdio: 'inherit' })

  // Without React, the same HTML too, and signals in the look.
  await put('src/pages/index.tsx', `import { h, signal } from '@tessurix/runtime'
import { Bell, createLucideIcon, House, icons, withIcons } from '@tessurix/icons'
const Meu = createLucideIcon('Meu', [['path', { d: 'M3 9h18' }]])
export default function Home() {
  const n = signal(20)
  return <main>
    <p id="iguais"><House /><House size={48} absoluteStrokeWidth class="a" className="b" strokeLinecap="butt" aria-label="Casa" style={{ color: 'red' }} /></p>
    <p id="todos">{withIcons({ size: 10, color: 'green' }, () => [<House />, <House size={12} />])}</p>
    <Meu id="meu" /><Bell id="sino" size={n} strokeWidth={2} absoluteStrokeWidth class={n.bind((n) => 'n' + n)} onClick={() => n.set(n.get() * 2)} />
  </main>
}`)
  await put('src/pages/servidor.server.tsx', `import { h } from '@tessurix/runtime'
import { icons } from '@tessurix/icons'
export default function Servidor() { return <main>{Object.entries(icons).map(([nome, Icone]) => <Icone data-nome={nome} />)}</main> }`)
  await put('src/pages/radix.server.tsx', `import { h } from '@tessurix/runtime'
import * as icons from '@tessurix/icons/radix'
export default function Radix() { return <main>{Object.entries(icons).map(([nome, Icone]) => <Icone data-nome={nome} color="red" className="w-4" />)}</main> }`)
  const ran = build()
  assert.equal(ran.status, 0, ran.stdout + ran.stderr)
  const files = async (folder) => (await readdir(folder, { recursive: true, withFileTypes: true })).filter((item) => item.isFile()).map((item) => join(item.parentPath, item.name))
  await serve('start', async (address, log) => {
    await put('lista.mjs', "import { createElement as c } from 'react'\nimport { renderToStaticMarkup as html } from 'react-dom/server'\nimport { House, icons } from 'lucide-react'\nimport * as radix from '@radix-ui/react-icons'\nconst a = { size: 48, absoluteStrokeWidth: true, className: 'a b', strokeLinecap: 'butt', 'aria-label': 'Casa', style: { color: 'red' } }\nconsole.log(JSON.stringify([html(c('p', null, c(House), c(House, a))), html(c('p', null, c(House, { size: 10, color: 'green' }), c(House, { size: 12, color: 'green' }))), Object.entries(icons).map(([nome, icone]) => html(c(icone, { 'data-nome': nome }))).join(''), Object.entries(radix).filter(([nome]) => /Icon$/.test(nome)).map(([nome, icone]) => html(c(icone, { 'data-nome': nome, color: 'red', className: 'w-4' }))).join('')]))")
    const wanted = JSON.parse(execFileSync(process.execPath, ['lista.mjs'], { cwd: app, encoding: 'utf8', maxBuffer: 9e6 }))
    const page = await browser.newPage()
    const errors = []
    page.on('pageerror', (error) => errors.push(String(error)))
    page.on('console', (message) => !message.location().url.endsWith('/favicon.ico') && errors.push(message.text()))
    // Compares what the browser reads, not the way of writing it.
    const tree = (html) => page.evaluate((html) => {
      const read = (el) => [el.localName, el.namespaceURI, Object.fromEntries([...el.attributes].filter(({ name }) => !/^data-(?!nome)/.test(name)).map(({ name, value }) => [name, name === 'style' ? value.replace(/[;\s]/g, '') : value]).sort()), [...el.children].map(read)]
      if (html.startsWith('#') || html === 'main') return [...document.querySelector(html).children].map(read)
      const box = document.createElement('div')
      box.innerHTML = html
      return (box.children.length === 1 && box.firstChild.localName === 'p' ? [...box.firstChild.children] : [...box.children]).map(read)
    }, html)
    const loaded = []
    page.on('response', (answer) => /\.m?js(\?|$)/.test(answer.url()) && loaded.push(answer.text()))
    await page.goto(address, { waitUntil: 'networkidle' })
    await page.waitForFunction(() => performance.getEntriesByName('tessurix:boot').length)
    // The page takes the two icons that it uses, and none of the others.
    const script = (await Promise.all(loaded)).join('\n')
    assert(script.includes('M10.268 21a2 2 0 0 0 3.464 0') && script.includes('M15 21v-8a1 1 0 0 0-1-1h-4'))
    assert.equal(script.match(/lucide-|"lucide/g)?.length, 2)
    assert(!script.includes('M18 6 6 18'))
    assert.deepEqual(await tree('#iguais'), await tree(wanted[0]))
    assert.deepEqual(await tree('#todos'), await tree(wanted[1]))
    const bell = () => page.evaluate(() => ['width', 'height', 'stroke-width', 'class', 'aria-hidden'].map((name) => document.getElementById('sino').getAttribute(name)))
    assert.deepEqual(await bell(), ['20', '20', '2.4', 'lucide lucide-bell n20', 'true'])
    await page.locator('#sino').dispatchEvent('click')
    assert.deepEqual(await bell(), ['40', '40', '1.2', 'lucide lucide-bell n40', 'true'])
    assert.equal(await page.locator('#meu').getAttribute('class'), 'lucide lucide-meu')
    await page.goto(address + '/servidor')
    const [here, there] = [await tree('main'), await tree(wanted[2])]
    assert(here.length > 2000)
    assert.deepEqual(here, there)
    await page.goto(address + '/radix')
    const [ours, theirs] = [await tree('main'), await tree(wanted[3])]
    assert(ours.length > 300)
    // The names of a module come in another order.
    const byName = (list) => list.sort((a, b) => (a[2]['data-nome'] < b[2]['data-nome'] ? -1 : 1))
    assert.deepEqual(byName(ours), byName(theirs))
    assert.deepEqual(errors, [], log())
    await page.close()
  })

  // A project with lucide-react: the pages of the server draw without React, and the client components with it.
  const next = join(dirname(app), 'next')
  for (const [path, text] of Object.entries({
    'package.json': JSON.stringify({ name: 'loja', dependencies: { next: '16.5.3', react: '^19', 'react-dom': '^19', 'lucide-react': '^0.500.0' } }),
    'tsconfig.json': JSON.stringify({ compilerOptions: { jsx: 'preserve', paths: { '@/*': ['./*'] } } }),
    'app/layout.tsx': 'export default function Root({ children }: { children: React.ReactNode }) { return <html lang="pt-BR"><body>{children}</body></html> }',
    'lib/tipos.ts': 'import type { LucideIcon } from "lucide-react"\nexport interface Item { nome: string; icone: LucideIcon }',
    'lib/itens.ts': 'import { Menu, Trash2Icon } from "lucide-react"\nimport type { Item } from "./tipos"\nexport const itens: Item[] = [{ nome: "menu", icone: Menu }, { nome: "lixo", icone: Trash2Icon }]',
    'components/cartao.tsx': 'import type { LucideIcon, LucideProps } from "lucide-react"\nexport function Cartao({ icone: Icone, ...props }: { icone: LucideIcon } & Omit<LucideProps, "ref">) { return <p><Icone {...props} /></p> }',
    'components/menu.tsx': `"use client"
import { useState } from "react"
import dynamic from "next/dynamic"
import { LucideProvider, X } from "lucide-react"
import { DynamicIcon, type IconName } from "lucide-react/dynamic"
import { itens } from "@/lib/itens"
import { Cartao } from "./cartao"
const Tarde = dynamic(() => import("lucide-react").then((m) => m.Sunset))
export function Menu() {
  const [nome, muda] = useState<IconName>("home")
  return <nav><button id="muda" onClick={() => muda("bell")}><X size={20} /></button>{itens.map((item) => <item.icone key={item.nome} />)}<Cartao icone={X} color="blue" /><LucideProvider size={9}><DynamicIcon name={nome} id="nome" fallback={() => <i id="espera" />} /></LucideProvider><Tarde id="tarde" /></nav>
}`,
    'app/page.tsx': `import { House, ChevronRight as Seta, type LucideIcon } from "lucide-react"
import * as Icones from "lucide-react"
import { Cartao } from "@/components/cartao"
import { Menu } from "@/components/menu"
import { itens } from "@/lib/itens"
const lista: { nome: string; icone: LucideIcon }[] = [{ nome: "casa", icone: House }]
export default function Home() {
  return <main><h1><House className="w-4" aria-label="Casa" /></h1><section><Seta size={16} strokeWidth={1.5} /><Icones.Bell />{lista.map(({ nome, icone: Icone }) => <Icone key={nome} />)}{itens.map((item) => <item.icone key={item.nome} size={12} />)}<Cartao icone={House} color="red" /></section><Menu /></main>
}`,
  })) {
    await mkdir(dirname(join(next, path)), { recursive: true })
    await writeFile(join(next, path), text)
  }
  for (const path of ['index.tsx', 'servidor.server.tsx', 'radix.server.tsx']) await rm(join(app, 'src/pages', path))
  execFileSync(process.execPath, [cli, 'migrate-next', next, '--write', '.', '--force'], { cwd: app, stdio: 'inherit' })
  const pkg = JSON.parse(await readFile(join(app, 'package.json'), 'utf8'))
  assert(pkg.dependencies['@tessurix/icons'])
  assert.match(await readFile(join(app, 'MIGRACAO-NEXT.md'), 'utf8'), /Alguns foram redesenhados/)
  const code = await Promise.all((await files(join(app, 'src'))).filter((path) => /\.tsx?$/.test(path)).map((path) => readFile(path, 'utf8')))
  assert(!code.some((text) => /['"]lucide-react/.test(text)))
  assert.match(await readFile(join(app, 'src/pages/index.server.tsx'), 'utf8'), /import \{ House, ChevronRight as Seta \} from '@tessurix\/icons'/)
  const again = build()
  assert.equal(again.status, 0, again.stdout + again.stderr)
  await serve('start', async (address, log) => {
    const page = await browser.newPage()
    const errors = []
    page.on('pageerror', (error) => errors.push(String(error)))
    page.on('console', (message) => !message.location().url.endsWith('/favicon.ico') && errors.push(message.text()))
    const html = await (await fetch(address)).text()
    assert.match(html, /<h1><svg[^>]*class="lucide lucide-house lucide-home w-4"[^>]*>/)
    await page.goto(address)
    const names = (place) => page.locator(place + ' svg').evaluateAll((list) => list.map((el) => el.classList[1].slice(7) + ' ' + el.getAttribute('width') + ' ' + el.getAttribute('stroke')))
    assert.deepEqual(await names('section'), ['chevron-right 16 currentColor', 'bell 24 currentColor', 'house 24 currentColor', 'menu 12 currentColor', 'trash 12 currentColor', 'house 24 red'])
    await page.locator('#nome.lucide-house').waitFor({ state: 'attached' })
    await page.locator('#tarde').waitFor({ state: 'attached' })
    assert.deepEqual(await names('nav'), ['x 20 currentColor', 'menu 24 currentColor', 'trash 24 currentColor', 'x 24 blue', 'house 9 currentColor', 'sunset 24 currentColor'])
    await page.click('#muda')
    await page.locator('#nome.lucide-bell').waitFor({ state: 'attached' })
    assert.deepEqual(errors, [], log())
    await page.close()
  })
} finally {
  await browser.close()
  await remove()
}
console.log('OK icons: names, HTML, signals, size of the page and conversion')
