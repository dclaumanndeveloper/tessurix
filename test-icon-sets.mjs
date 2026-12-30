// Heroicons, Tabler and Phosphor: the same names and the same HTML as the original packages, with and without React, and the conversion of a project.
import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { mkdir, readdir, readFile, rm, writeFile } from 'node:fs/promises'
import { dirname, join } from 'node:path'
import { installedApp, launchBrowser } from './tools/installed-app.mjs'
import { isIcon, isIcons, ownIcons } from './tools/next-icons.mjs'

const versions = Object.fromEntries(await Promise.all(['heroicons', 'tabler', 'phosphor'].map(async (set) => [set, JSON.parse(await readFile(`src/icons/${set}.json`, 'utf8'))])))
{
  const output = new Map([
    ['a.tsx', `import { HomeIcon, NadaIcon } from '@heroicons/react/24/outline'
import Sino from '@heroicons/react/20/solid/BellIcon'
import * as Antigos from '@heroicons/react/solid'
import { IconHome, type TablerIconsProps, IconNada } from '@tabler/icons-react'
import Casa from '@tabler/icons-react/dist/esm/icons/IconHome.mjs'
import { House, SSRBase, type Icon } from '@phosphor-icons/react/dist/ssr'
import { Bell } from '@phosphor-icons/react/Bell'
const tarde = () => import('@tabler/icons-react/icons/Icon123')
const outra = () => import('@phosphor-icons/react/dist/csr/House').then((m) => m.House)
Antigos.AdjustmentsIcon`],
    ['b.tsx', `import { HomeIcon } from '@heroicons/react/solid'
import { House, IconContext } from '@phosphor-icons/react'
import { Bell, SSRBase } from '@phosphor-icons/react/ssr'
import lista from '@tabler/icons-react/icons-list'
import todos from '@tabler/icons-react/dynamic-imports'
export * from '@tabler/icons-react'
type T = import('@tabler/icons-react').TablerIcon`],
    ['c.tsx', `import { Activity, House, IconContext } from 'phosphor-react'
import Casa from 'phosphor-react/dist/icons/House.esm.js'
import { IconBell } from '@tabler/icons'
import casa from '@tabler/icons/outline/home.svg'`],
    ['d.tsx', "import * as P from 'phosphor-react'\nP.Activity"],
  ])
  const { left, gone, notes } = ownIcons(output, new Set(['a.tsx']), { 'phosphor-react': '^1.4.1', '@tabler/icons-react': '^3.0.0', '@tabler/icons': '^1.119.0' })
  assert.equal(output.get('a.tsx'), `import { HomeIcon } from '@tessurix/icons/heroicons/24/outline'
import { NadaIcon } from '@heroicons/react/24/outline'
import { BellIcon as Sino } from '@tessurix/icons/heroicons/20/solid'
import * as Antigos from '@tessurix/icons/heroicons/solid'
import { IconHome, type IconProps as TablerIconsProps } from '@tessurix/icons/tabler'
import { IconNada } from '@tabler/icons-react'
import { IconHome as Casa } from '@tessurix/icons/tabler'
import { House, type Icon } from '@tessurix/icons/phosphor'
import { SSRBase } from '@phosphor-icons/react/dist/ssr'
import { Bell } from '@tessurix/icons/phosphor'
const tarde = () => import('@tessurix/icons/tabler').then((icons) => ({ default: icons.IconNumber123 }))
const outra = () => import('@tessurix/icons/phosphor').then((m) => m.House)
Antigos.AdjustmentsIcon`)
  assert.equal(output.get('b.tsx'), `import { HomeIcon } from '@tessurix/icons/react/heroicons/solid'
import { House, IconContext } from '@tessurix/icons/react/phosphor'
import { Bell, SSRBase } from '@tessurix/icons/react/phosphor/ssr'
import { default as lista } from '@tessurix/icons/react/tabler/icons-list'
import { default as todos } from '@tessurix/icons/react/tabler/dynamic-imports'
export * from '@tessurix/icons/react/tabler'
type T = import('@tessurix/icons/react/tabler').TablerIcon`)
  assert.equal(output.get('c.tsx'), `import { ActivityIcon as Activity, House, IconContext } from '@tessurix/icons/react/phosphor'
import { House as Casa } from '@tessurix/icons/react/phosphor'
import { IconBell } from '@tessurix/icons/react/tabler'
import casa from '@tabler/icons/outline/home.svg'`)
  // import * cannot give a name to another one.
  assert.match(output.get('d.tsx'), /'phosphor-react'/)
  assert.deepEqual(Object.fromEntries([...left].filter(([, names]) => names.size).map(([name, names]) => [name, [...names]])), { '@heroicons/react': ['NadaIcon'], '@tabler/icons-react': ['IconNada'], '@phosphor-icons/react': ['SSRBase'], 'phosphor-react': ['Activity'] })
  assert.deepEqual(gone, ['lucide-react', '@radix-ui/react-icons'])
  assert.deepEqual(notes.map((note) => /icons\/(\w+)/.exec(note)[1]), ['tabler', 'phosphor'])
  assert.deepEqual([isIcons('@tabler/icons/outline/home.svg'), isIcons('@tabler/icons-react/icons/IconHome'), isIcon('@phosphor-icons/react', 'IconContext'), isIcon('@phosphor-icons/react', 'House'), isIcon('lucide-react/dynamic', 'DynamicIcon')], [false, true, false, true, false])
}

const { app, cli, put, build, serve, remove } = await installedApp('conjuntos', {
  '@tessurix/react': '', '@tessurix/icons': '', react: '^19', 'react-dom': '^19', '@types/react': '^19', '@types/react-dom': '^19', '@heroicons/react': versions.heroicons.version, 'heroicons-1': 'npm:@heroicons/react@' + versions.heroicons.classic, '@tabler/icons-react': versions.tabler.version, '@phosphor-icons/react': versions.phosphor.version,
})
const sets = ['16/solid', '20/solid', '24/solid', '24/outline', 'solid', 'outline']
const browser = await launchBrowser()
try {
  // Everything with React, one by one, against the originals.
  await put('compara.mjs', `import assert from 'node:assert/strict'
import { createElement as c } from 'react'
import { renderToStaticMarkup as html } from 'react-dom/server'
import * as tabler from '@tabler/icons-react'
import tablerList from '@tabler/icons-react/icons-list'
import tablerLoad from '@tabler/icons-react/dynamic-imports'
import * as phosphor from '@phosphor-icons/react'
import * as phosphorSsr from '@phosphor-icons/react/ssr'
import * as ownTabler from '@tessurix/icons/react/tabler'
import ownList from '@tessurix/icons/react/tabler/icons-list'
import ownLoad from '@tessurix/icons/react/tabler/dynamic-imports'
import * as ownPhosphor from '@tessurix/icons/react/phosphor'
import * as ownPhosphorSsr from '@tessurix/icons/react/phosphor/ssr'
const namesOf = (all) => Object.keys(all).filter((name) => !/^(default|module\\.exports|__esModule)$/.test(name)).sort()
// The attributes do not always come in the same order.
const read = (text) => [...text.matchAll(/<(\\/?\\w+)([^>]*)>([^<]*)/g)].map(([, tag, attrs, inside]) => [tag, (attrs.match(/[\\w:-]+="[^"]*"/g) ?? []).sort(), inside])
const same = (own, original, ...note) => assert.deepEqual(read(html(own)), read(html(original)), note.join(' '))
const svg = { className: 'w-4', id: 'k', style: { color: 'red' }, 'data-x': 1, 'aria-hidden': false, 'aria-label': 'x', role: 'img', children: c('desc', null, 'oi') }
let count = 0
for (const set of ${JSON.stringify(sets)}) {
  const original = await import(/\\d/.test(set) ? '@heroicons/react/' + set : 'heroicons-1/' + set + '/esm/index.js')
  const own = await import('@tessurix/icons/react/heroicons/' + set)
  assert.deepEqual(namesOf(own), namesOf(original), set)
  for (const name of namesOf(original)) for (const look of [{}, { title: 'Casa', titleId: 't', fill: 'blue', ...svg, children: undefined }]) {
    if (!/\\d/.test(set)) delete look.titleId
    same(c(own[name], look), c(original[name], look), set, name), count++
  }
  same(c(own.HomeIcon, { children: 'x', title: '' }), c(original.HomeIcon, { children: 'x', title: '' }), set)
}
assert.deepEqual(namesOf(ownTabler), namesOf(tabler))
assert.deepEqual(namesOf(ownTabler.icons), namesOf(tabler.icons))
assert.deepEqual(ownList, tablerList)
assert.deepEqual(ownTabler.iconsList.default, tabler.iconsList.default)
assert.deepEqual(Object.keys(ownLoad).sort(), Object.keys(tablerLoad).sort())
for (const name of namesOf(tabler).filter((name) => /^Icon/.test(name))) {
  for (const look of [{}, { size: 16, color: 'red', stroke: 1.5, title: 'Casa', ...svg }]) same(c(ownTabler[name], look), c(tabler[name], look), name), count++
  assert.equal(ownTabler[name].displayName, tabler[name].displayName)
}
for (const look of [{ size: '1em' }, { color: '' }, { stroke: 0 }, { strokeWidth: 3, width: 9, fill: 'red' }, { children: [c('title', { key: 1 }, 'a'), 'b'] }]) for (const name of ['IconHome', 'IconHomeFilled']) same(c(ownTabler[name], look), c(tabler[name], look), name)
for (const type of ['outline', 'filled']) {
  const make = [type, 'casa-nova', 'CasaNova', [['path', { d: 'M1 1', key: 'a' }], ['circle', { cx: '1', key: 'b' }]]]
  same(c(ownTabler.createReactComponent(...make), { size: 9 }), c(tabler.createReactComponent(...make), { size: 9 }))
}
for (const name of ownList.filter((_, at) => at % 150 === 0)) same(c((await ownLoad[name]()).default), c((await tablerLoad[name]()).default), name)
const weights = ['thin', 'light', 'regular', 'bold', 'fill', 'duotone']
for (const [own, original] of [[ownPhosphor, phosphor], [ownPhosphorSsr, phosphorSsr], [ownPhosphor.SSR, phosphor.SSR]]) {
  assert.deepEqual(namesOf(own), namesOf(original))
  for (const name of namesOf(original).filter((name) => original[name].render && !/Base$/.test(name))) {
    same(c(own[name]), c(original[name]), name)
    assert.equal(own[name].displayName, original[name].displayName)
    if (/Icon$/.test(name)) for (const weight of weights) same(c(own[name], { weight }), c(original[name], { weight }), name, weight), count++
  }
  const looks = [{ size: 20, color: 'red', mirrored: true, alt: 'Casa', ...svg }, { size: '2em', weight: 'nada' }, { width: 3, fill: 'x', transform: 'y' }, { size: 0, alt: '', mirrored: false }]
  const usual = { size: 32, color: 'green', weight: 'bold', mirrored: true, className: 'ctx', 'aria-hidden': true }
  for (const look of looks) for (const context of [undefined, usual, {}, { alt: 'x', size: 5 }]) {
    const view = (from, lib) => (context ? c(lib.IconContext.Provider, { value: context }, c(from.HouseIcon, look)) : c(from.HouseIcon, look))
    same(view(own, ownPhosphor), view(original, phosphor), JSON.stringify([look, context]))
  }
}
const own = new Map([['regular', c('path', { d: 'M1 1' })], ['bold', c('g')]])
for (const [Own, Original] of [[ownPhosphor.IconBase, phosphor.IconBase], [ownPhosphorSsr.SSRBase, phosphorSsr.SSRBase]]) for (const look of [{}, { weight: 'bold', size: 9 }, { weight: 'thin', alt: 'a' }]) same(c(Own, { ...look, weights: own }), c(Original, { ...look, weights: own }))
assert(count > 40000, String(count))
`)
  execFileSync(process.execPath, ['compara.mjs'], { cwd: app, stdio: 'inherit' })

  // Without React: every drawing on the server, and signals in the browser.
  await put('src/pages/index.tsx', `import { h, signal } from '@tessurix/runtime'
import { BellIcon } from '@tessurix/icons/heroicons/24/outline'
import { IconBell } from '@tessurix/icons/tabler'
import { House, withIcons } from '@tessurix/icons/phosphor'
export default function Home() {
  const n = signal(20)
  const cor = signal('red')
  return <main>
    <BellIcon id="hero" class={n.bind((n) => 'n' + n)} title="Sino" titleId="t" />
    <IconBell id="tabler" size={n} color={cor} stroke={1.5} className={n.bind((n) => 'n' + n)} />
    <House id="phosphor" size={n} weight={n.bind((n) => (n > 20 ? 'duotone' : 'bold'))} mirrored={n.bind((n) => n > 20)} alt="Casa" />
    <p id="padrao">{withIcons({ size: 10, weight: 'thin', color: 'green' }, () => [<House />, <House size={12} weight="fill" />])}</p>
    <button onClick={() => { n.set(40); cor.set('currentColor') }}>muda</button>
  </main>
}`)
  await put('src/pages/todos.server.tsx', `import { h } from '@tessurix/runtime'
${sets.map((set, at) => `import * as h${at} from '@tessurix/icons/heroicons/${set}'`).join('\n')}
import * as tabler from '@tessurix/icons/tabler'
import iconsList from '@tessurix/icons/tabler/icons-list'
import dynamicImports from '@tessurix/icons/tabler/dynamic-imports'
import * as phosphor from '@tessurix/icons/phosphor'
const { withIcons, ...ofPhosphor } = phosphor
export default async function Todos() {
  const Casa = (await dynamicImports[iconsList.find((name) => name === 'home')!]!()).default
  const Minha = tabler.createReactComponent('outline', 'minha', 'Minha', [['path', { d: 'M1 1' }]])
  return <main>
    {[${sets.map((_, at) => 'h' + at).join(', ')}].map((set, at) => <section data-nome={'h' + at}>{Object.entries(set).map(([nome, Icone]) => <Icone data-nome={nome} title="T" className="w-4" />)}</section>)}
    <section data-nome="tabler">{Object.entries(tabler.icons).map(([nome, Icone]) => <Icone data-nome={nome} color="red" title="T" size={16} />)}</section>
    <section data-nome="phosphor">{Object.entries(ofPhosphor).filter(([nome]) => nome.endsWith('Icon')).map(([nome, Icone]) => (['thin', 'light', 'regular', 'bold', 'fill', 'duotone'] as const).map((weight) => <Icone data-nome={nome + weight} weight={weight} mirrored />))}</section>
    <section data-nome="soltos"><Casa /><Minha size={3} /></section>
  </main>
}`)
  const ran = build()
  assert.equal(ran.status, 0, ran.stdout + ran.stderr)
  await serve('start', async (address, log) => {
    await put('lista.mjs', `import { createElement as c } from 'react'
import { renderToStaticMarkup as html } from 'react-dom/server'
import { writeFileSync } from 'node:fs'
import * as tabler from '@tabler/icons-react'
import * as phosphor from '@phosphor-icons/react'
const icons = (all) => Object.entries(all).filter(([nome, icone]) => icone?.render && nome !== 'default' && !/Base$/.test(nome))
const parts = [${sets.map((set) => `await import('${/\d/.test(set) ? '@heroicons/react/' + set : 'heroicons-1/' + set + '/esm/index.js'}')`).join(', ')}].map((set, at) => c('section', { 'data-nome': 'h' + at }, icons(set).map(([nome, icone]) => c(icone, { key: nome, 'data-nome': nome, title: 'T', className: 'w-4' }))))
parts.push(c('section', { 'data-nome': 'tabler' }, icons(tabler.icons).map(([nome, icone]) => c(icone, { key: nome, 'data-nome': nome, color: 'red', title: 'T', size: 16 }))))
parts.push(c('section', { 'data-nome': 'phosphor' }, icons(phosphor).filter(([nome]) => nome.endsWith('Icon')).flatMap(([nome, icone]) => ['thin', 'light', 'regular', 'bold', 'fill', 'duotone'].map((weight) => c(icone, { key: nome + weight, 'data-nome': nome + weight, weight, mirrored: true })))))
parts.push(c('section', { 'data-nome': 'soltos' }, c(tabler.IconHome), c(tabler.createReactComponent('outline', 'minha', 'Minha', [['path', { d: 'M1 1', key: 'a' }]]), { size: 3 })))
writeFileSync('lista.html', html(c('main', null, parts)))`)
    execFileSync(process.execPath, ['lista.mjs'], { cwd: app, stdio: 'inherit' })
    const wanted = await readFile(join(app, 'lista.html'), 'utf8')
    const page = await browser.newPage()
    const errors = []
    page.on('pageerror', (error) => errors.push(String(error)))
    page.on('console', (message) => !message.location().url.endsWith('/favicon.ico') && errors.push(message.text()))
    // Compares what the browser reads, not the way of writing it.
    await page.goto(address + '/todos')
    const [count, different] = await page.evaluate((html) => {
      const read = (el) => JSON.stringify([el.localName, el.namespaceURI, [...el.attributes].filter(({ name }) => !/^data-(?!nome|slot)/.test(name)).map(({ name, value }) => [name, value]).sort(), el.children.length ? [...el.children].map(read) : el.textContent])
      const list = (main) => new Map([...main.children].flatMap((part) => [...part.children].map((el, at) => [part.dataset.nome + ' ' + (el.dataset.nome ?? at), read(el)])))
      const box = document.createElement('div')
      box.innerHTML = html
      const [own, original] = [list(document.querySelector('main')), list(box.firstChild)]
      return [own.size, [...new Set([...own.keys(), ...original.keys()])].filter((name) => own.get(name) !== original.get(name)).slice(0, 5).map((name) => [name, own.get(name), original.get(name)])]
    }, wanted)
    assert.deepEqual(different, [])
    assert(count > 17000, String(count))

    const loaded = []
    page.on('response', (answer) => /\.m?js(\?|$)/.test(answer.url()) && loaded.push(answer.text()))
    await page.goto(address, { waitUntil: 'networkidle' })
    await page.waitForFunction(() => performance.getEntriesByName('tessurix:boot').length)
    // The page takes the three icons that it uses, and none of the others.
    const script = (await Promise.all(loaded)).join('\n')
    const { icons } = versions.tabler
    assert(script.includes(icons.IconBell[2][0]) && script.includes(versions.phosphor.icons.House[0]) && script.includes(versions.heroicons['24/outline'].BellIcon[0]))
    assert(!script.includes(icons.IconHome[2][1]) && !script.includes(versions.phosphor.icons.Bell[0]) && !script.includes(versions.heroicons['24/outline'].HomeIcon[0]))
    const look = (id, ...names) => page.evaluate(([id, names]) => names.map((name) => document.getElementById(id).getAttribute(name)), [id, names])
    const paths = () => page.locator('#phosphor path').evaluateAll((list) => list.map((el) => [el.getAttribute('d'), el.getAttribute('opacity')]))
    const [bold, [[pale], dark]] = versions.phosphor.icons.House
    assert.deepEqual(await look('hero', 'class', 'aria-labelledby', 'stroke-width'), ['n20', 't', '1.5'])
    assert.equal(await page.locator('#hero title#t').textContent(), 'Sino')
    assert.deepEqual(await look('tabler', 'width', 'stroke', 'color', 'stroke-width', 'class'), ['20', 'red', 'red', '1.5', 'tabler-icon tabler-icon-bell n20'])
    assert.deepEqual(await look('phosphor', 'width', 'transform'), ['20', null])
    assert.deepEqual(await paths(), [[bold, null], [null, null]])
    await page.click('button')
    assert.deepEqual(await look('hero', 'class'), ['n40'])
    assert.deepEqual(await look('tabler', 'width', 'stroke', 'color', 'class'), ['40', 'currentColor', null, 'tabler-icon tabler-icon-bell n40'])
    assert.deepEqual(await look('phosphor', 'width', 'transform'), ['40', 'scale(-1, 1)'])
    assert.deepEqual(await paths(), [[pale, '0.2'], [dark, null]])
    assert.deepEqual(await page.locator('#padrao svg').evaluateAll((list) => list.map((el) => [el.getAttribute('width'), el.getAttribute('fill'), el.firstElementChild.getAttribute('d')])), [['10', 'green', versions.phosphor.icons.House[5]], ['12', 'green', versions.phosphor.icons.House[2]]])
    assert.deepEqual(errors, [], log())
    await page.close()
  })

  // A project with the three: the pages of the server draw without React, and the client components with it.
  const next = join(dirname(app), 'next')
  for (const [path, text] of Object.entries({
    'package.json': JSON.stringify({ name: 'loja', dependencies: { next: '16.5.3', react: '^19', 'react-dom': '^19', '@heroicons/react': '^2.2.0', '@tabler/icons-react': '^3.0.0', '@phosphor-icons/react': '^2.1.0' } }),
    'tsconfig.json': JSON.stringify({ compilerOptions: { jsx: 'preserve', paths: { '@/*': ['./*'] } } }),
    'app/layout.tsx': 'export default function Root({ children }: { children: React.ReactNode }) { return <html lang="pt-BR"><body>{children}</body></html> }',
    'lib/itens.ts': `import { IconHome, IconBell, type Icon } from "@tabler/icons-react"
import { HomeIcon } from "@heroicons/react/24/outline"
export const itens: { nome: string; icone: Icon }[] = [{ nome: "casa", icone: IconHome }, { nome: "sino", icone: IconBell }]
export const Casa = HomeIcon`,
    'components/menu.tsx': `"use client"
import { useState } from "react"
import { BellIcon } from "@heroicons/react/20/solid"
import { IconContext, House, type IconWeight } from "@phosphor-icons/react"
import { itens, Casa } from "@/lib/itens"
export function Menu() {
  const [peso, muda] = useState<IconWeight>("thin")
  return <nav><button id="muda" onClick={() => muda("duotone")}><BellIcon className="h-5" /></button>{itens.map((item) => <item.icone key={item.nome} stroke={1} />)}<Casa className="h-6" /><IconContext.Provider value={{ size: 18 }}><House weight={peso} id="casa" /></IconContext.Provider></nav>
}`,
    'app/page.tsx': `import { AcademicCapIcon } from "@heroicons/react/24/solid"
import { Bell, HouseIcon as Lar } from "@phosphor-icons/react/dist/ssr"
import { Menu } from "@/components/menu"
import { itens, Casa } from "@/lib/itens"
export default function Home() {
  return <main><h1><AcademicCapIcon className="w-4" title="Curso" /></h1><section><Bell size={16} weight="fill" /><Lar />{itens.map((item) => <item.icone key={item.nome} size={12} />)}<Casa /></section><Menu /></main>
}`,
  })) {
    await mkdir(dirname(join(next, path)), { recursive: true })
    await writeFile(join(next, path), text)
  }
  for (const path of ['index.tsx', 'todos.server.tsx']) await rm(join(app, 'src/pages', path))
  execFileSync(process.execPath, [cli, 'migrate-next', next, '--write', '.', '--force'], { cwd: app, stdio: 'inherit' })
  const files = (await readdir(join(app, 'src'), { recursive: true, withFileTypes: true })).filter((item) => item.isFile() && /\.tsx?$/.test(item.name)).map((item) => join(item.parentPath, item.name))
  const code = await Promise.all(files.map((path) => readFile(path, 'utf8')))
  assert(!code.some((text) => /['"](@heroicons|@tabler|@phosphor-icons)/.test(text)))
  const first = await readFile(join(app, 'src/pages/index.server.tsx'), 'utf8')
  assert.match(first, /from '@tessurix\/icons\/heroicons\/24\/solid'/)
  assert.match(first, /from '@tessurix\/icons\/phosphor'/)
  const again = build()
  assert.equal(again.status, 0, again.stdout + again.stderr)
  await serve('start', async (address, log) => {
    const html = await (await fetch(address)).text()
    assert.match(html, /<h1><svg[^>]*class="w-4"[^>]*><title>Curso<\/title>/)
    const page = await browser.newPage()
    const errors = []
    page.on('pageerror', (error) => errors.push(String(error)))
    page.on('console', (message) => !message.location().url.endsWith('/favicon.ico') && errors.push(message.text()))
    await page.goto(address)
    const looks = (place) => page.locator(place + ' svg').evaluateAll((list) => list.map((el) => [el.getAttribute('viewBox').slice(4), el.getAttribute('width'), el.getAttribute('class'), el.getAttribute('stroke-width')].join(' ')))
    assert.deepEqual(await looks('section'), ['256 256 16  ', '256 256 1em  ', '24 24 12 tabler-icon tabler-icon-home 2', '24 24 12 tabler-icon tabler-icon-bell 2', '24 24   1.5'])
    await page.locator('nav svg').first().waitFor({ state: 'attached' })
    assert.deepEqual(await looks('nav'), ['20 20  h-5 ', '24 24 24 tabler-icon tabler-icon-home 1', '24 24 24 tabler-icon tabler-icon-bell 1', '24 24  h-6 1.5', '256 256 18  '])
    assert.equal(await page.locator('#casa path').count(), 1)
    await page.click('#muda')
    await page.locator('#casa path[opacity="0.2"]').waitFor({ state: 'attached' })
    assert.deepEqual(errors, [], log())
    await page.close()
  })
} finally {
  await browser.close()
  await remove()
}
console.log('OK icon sets: names, HTML, signals, size of the page and conversion of Heroicons, Tabler and Phosphor')
