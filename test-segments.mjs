// Regions with pages of their own, selected segments, several images, a CDN for the files and Sass.
import assert from 'node:assert/strict'
import { readFile, rm, writeFile } from 'node:fs/promises'
import { createServer } from 'node:http'
import { once } from 'node:events'
import { join } from 'node:path'
import sharp from 'sharp'
import { installedApp, launchBrowser } from './tools/installed-app.mjs'

const rt = (names) => `import {${names}} from '@tessurix/runtime'\n`
const has = (text, part) => assert(text.includes(part), part + '\n' + text)
const { app, put, build, serve, remove } = await installedApp('segmentos', {
  '@tessurix/react': 'latest', react: '^19', 'react-dom': '^19', '@types/react': '^19', '@types/react-dom': '^19', sass: '^2.3.0',
})
// The CDN asks the app for what it does not have.
let origin = ''
const asked = []
const cdn = createServer(async (req, res) => {
  asked.push(req.url)
  const from = await fetch(origin + req.url)
  res.writeHead(from.status, Object.fromEntries(['content-type', 'cache-control', 'access-control-allow-origin'].flatMap((name) => (from.headers.has(name) ? [[name, from.headers.get(name)]] : []))))
  res.end(Buffer.from(await from.arrayBuffer()))
}).listen(0, '127.0.0.1')
await once(cdn, 'listening')
const cdnUrl = 'http://127.0.0.1:' + cdn.address().port

await rm(join(app, 'src/pages'), { recursive: true })
const spec = JSON.parse(await readFile(join(app, 'package.json'), 'utf8'))
await writeFile(join(app, 'package.json'), JSON.stringify({ ...spec, tessurix: { sass: { additionalData: '$extra: rgb(7, 8, 9);', loadPaths: ['estilos'] } } }))
const text = (tag, body) => `export default function P(){return <${tag}>${body}</${tag}>}\n`
const routes = (extra = '') => `export const typedRoutes=true\nexport const site={origin:'https://site.example'}\n${extra}`
for (const [path, body] of Object.entries({
  'pages/_routes.server.ts': routes(),
  'pages/_layout.server.tsx': rt('h,Link,type LayoutProps') + `import Ativo from './ativo.client.js'
    export default function L({children}:LayoutProps){return <div><Ativo nome="raiz"/><nav><Link href="/">Início</Link> <Link href="/painel">Painel</Link> <Link href="/painel/visitas">Visitas</Link> <Link href="/painel/ajustes">Ajustes</Link> <Link href="/painel/membro/7">Membro</Link> <Link href="/loja/a/b">Loja</Link></nav>{children}</div>}\n`,
  'ativo.tsx': `/** @jsxRuntime automatic */\n/** @jsxImportSource react */
    import {useSelectedLayoutSegment,useSelectedLayoutSegments} from '@tessurix/react/navigation'
    export function A({nome,regiao='equipe'}:{nome:string;regiao?:string}){const um=useSelectedLayoutSegment();const equipe=useSelectedLayoutSegments(regiao);return <i id={nome}>{JSON.stringify([um,useSelectedLayoutSegments(),equipe])}</i>}\n`,
  'pages/ativo.client.tsx': rt('h') + `import {reactComponent} from '@tessurix/react'\nimport {A} from '../ativo.js'
    const View=reactComponent(A)
    export default function Ativo({nome,regiao='equipe'}:{nome:string;regiao?:string}){return <View nome={nome} regiao={regiao}/>}\n`,
  'pages/conta.client.tsx': rt('h,signal') + `export default function C(){const n=signal(0);return <button id="conta" onClick={()=>n.set(n.get()+1)}>{n.bind((x)=>'cliques '+x)}</button>}\n`,
  'pages/index.server.tsx': rt('h') + `import s from '../tema.module.scss'\nexport default function I(){return <main class={s.caixa}><h1 class="titulo">Início</h1></main>}\n`,
  'tema.module.scss': `@use 'cores';\n.caixa { color: cores.$base; .titulo & { margin: 0 } &:hover { color: $extra } }\n`,
  'style.scss': `@use 'cores';\n.titulo { color: cores.$base; span { color: $extra } }\n`,
  'pages/_icon.server.tsx': rt('h') + `export const generateImageMetadata=()=>[{id:'p',size:{width:16,height:16}},{id:'g'}]
    export default function I({id}:{id?:string}){const n=id==='p'?16:48;return <svg viewBox="0 0 10 10" width={n} height={n}><rect width={10} height={10} fill="#f00"/></svg>}\n`,
  'pages/painel/_apple-icon.server.tsx': rt('h') + `export default function I(){return <svg viewBox="0 0 10 10" width={180} height={180}><rect width={10} height={10} fill="#0f0"/></svg>}\n`,
  'pages/painel/_layout.server.tsx': rt('h,type LayoutProps') + `import Ativo from '../ativo.client.js'\nexport default function L({children}:LayoutProps){return <section><Ativo nome="painel"/>{children}</section>}\n`,
  'pages/painel/index.server.tsx': rt('h') + text('h1', 'Painel'),
  'pages/painel/(numeros)/visitas.server.tsx': rt('h') + text('h1', 'Visitas'),
  'pages/painel/_default.server.tsx': rt('h') + text('h1', 'Padrão do painel'),
  'pages/painel/_slot-equipe/index.server.tsx': rt('h') + `import C from '../../conta.client.js'\nexport default function P(){return <aside><h2>Equipe</h2><C/></aside>}\n`,
  'pages/painel/_slot-equipe/ajustes.server.tsx': rt('h') + text('h2', 'Ajustes da equipe'),
  'pages/painel/_slot-equipe/membro/[id].server.tsx': rt('h,type ServerProps') + `export default function P({params}:ServerProps){return <h2>Membro {String(params.id)}</h2>}\n`,
  'pages/painel/_slot-equipe/_default.server.tsx': rt('h') + text('h2', 'Equipe padrão'),
  'pages/loja/_slot-aviso.server.tsx': `export default function P(){return null}\n`,
  'pages/loja/[...partes].server.tsx': rt('h,type ServerProps') + `export const prerender=false
    export const generateImageMetadata=({params}:ServerProps)=>(params.partes as string[]).map((id,i)=>({id,alt:'Foto '+id,size:{width:40+i,height:20}}))
    export function openGraphImage({params,id}:ServerProps&{id?:string}){const w=40+(params.partes as string[]).indexOf(id!);return <svg viewBox="0 0 40 20" width={w} height={20}><rect width={40} height={20} fill="#00f"/></svg>}
    export default function P({params}:ServerProps){return <main><h1>{(params.partes as string[]).join(' ')}</h1></main>}\n`,
  'pages/quadro/_layout.server.tsx': rt('h,Link,type LayoutProps') + `export default function L({children,lista,aviso}:LayoutProps&{lista:HTMLElement;aviso:HTMLElement}){return <div id="quadro"><nav id="menu"><Link href="/quadro">Quadro</Link> <Link href="/quadro/a">A</Link> <Link href="/quadro/b">B</Link> <Link href="/">Sair</Link></nav><aside id="lado">{lista}</aside><div id="meio">{children}</div><footer>{aviso}</footer></div>}\n`,
  'pages/quadro/_loading.server.tsx': rt('h') + text('p', 'Abrindo página'),
  'pages/quadro/_default.server.tsx': rt('h') + text('h1', 'Quadro padrão'),
  'pages/quadro/index.server.tsx': rt('h') + `export default async function P(){await new Promise((ok)=>setTimeout(ok,150));return <h1>Quadro</h1>}\n`,
  'pages/quadro/a.server.tsx': rt('h') + text('h1', 'Página A'),
  'pages/quadro/_slot-lista/_layout.server.tsx': rt('h,type LayoutProps') + `export default function L({children}:LayoutProps){return <section class="lista">{children}</section>}\n`,
  'pages/quadro/_slot-lista/_error.server.tsx': rt('h') + text('em', 'A lista falhou'),
  'pages/quadro/_slot-lista/_loading.server.tsx': rt('h') + text('em', 'Abrindo lista'),
  'pages/quadro/_slot-lista/_default.server.tsx': rt('h') + text('b', 'Lista padrão'),
  'pages/quadro/_slot-lista/index.server.tsx': rt('h') + `import C from '../../conta.client.js'\nexport default async function P(){await new Promise((ok)=>setTimeout(ok,60));return <div><b>Lista</b><C/></div>}\n`,
  'pages/quadro/_slot-lista/b.server.tsx': rt('h') + `export default async function P():Promise<HTMLElement>{await null;throw Error('sem lista')}\n`,
  'pages/quadro/_slot-aviso.server.tsx': rt('h,type ServerProps') + `export default function P({path}:ServerProps){return <small>{path}</small>}\n`,
  // Photos open above the gallery, and the whole page opens by the address.
  'pages/voltar.client.tsx': rt('h,signal') + `export default function V(){const n=signal(0);return <span><button id="fechar" onClick={()=>history.back()}>Fechar</button><button id="mais" onClick={()=>n.set(n.get()+1)}>{n.bind((x)=>'curtidas '+x)}</button></span>}\n`,
  'pages/galeria/_layout.server.tsx': rt('h,Link,type LayoutProps') + `import Ativo from '../ativo.client.js'\nexport default function L({children,modal}:LayoutProps&{modal:HTMLElement}){return <div><nav id="fotos"><Link href="/foto/1?cor=azul">Um</Link> <Link href="/foto/2">Dois</Link> <Link href="/galeria/filtro">Filtro</Link> <Link href="/galeria/outra">Outra</Link> <Link href="/galeria">Galeria</Link> <Link href="/">Sair</Link></nav><Ativo nome="onde" regiao="modal"/>{children}<div id="modal">{modal}</div></div>}\n`,
  'pages/galeria/index.server.tsx': rt('h') + `import C from '../conta.client.js'\nexport default function P(){return <main style="height:3000px"><h1>Galeria</h1><C/></main>}\n`,
  'pages/galeria/outra.server.tsx': rt('h') + text('h1', 'Outra'),
  'pages/galeria/filtro.server.tsx': rt('h') + text('h1', 'Filtro inteiro'),
  'pages/galeria/_slot-modal/(..)foto/_layout.server.tsx': rt('h,type LayoutProps') + `export default function L({children}:LayoutProps){return <section role="dialog">{children}</section>}\n`,
  'pages/galeria/_slot-modal/(..)foto/[id].server.tsx': rt('h,Link,type ServerProps') + `import V from '../../../voltar.client.js'\nlet vezes=0\nexport const metadata={title:'Foto aberta'}\nexport default function M({params,query,notFound}:ServerProps<{id:string}>){if(params.id==='9')notFound();return <div><h2>Foto {params.id} {query.get('cor')??''}</h2><i>{++vezes}</i><V/><Link href="/foto/3">Três</Link></div>}\n`,
  'pages/galeria/(.)filtro.server.tsx': rt('h') + `export const metadata={title:'Filtro aqui'}\n` + text('h1', 'Filtro na galeria'),
  'pages/foto/[id].server.tsx': rt('h,Link,type ServerProps') + `export const metadata={title:'Foto'}\nexport default function P({params}:ServerProps<{id:string}>){return <main><h1>Página da foto {params.id}</h1><Link href="/">Início</Link></main>}\n`,
  'pages/fixa.server.tsx': rt('h') + `export const prerender=true
    export const generateImageMetadata=()=>[{id:'um',alt:'Um'},{id:'dois',alt:'Dois'}]
    export function openGraphImage({id}:{id?:string}){return <svg viewBox="0 0 4 2" width={id==='um'?4:8} height={2}><rect width={4} height={2} fill="#00f"/></svg>}
    export default function P(){return <main><h1>Fixa</h1></main>}\n`,
}))
  await put('src/' + path, body)
await put('estilos/_cores.scss', '$base: rgb(1, 2, 3);\n')
const done = build()
assert.equal(done.status, 0, done.stdout + done.stderr)
const types = await readFile(join(app, 'src/tessurix-routes.d.ts'), 'utf8')
for (const path of ['"/painel/ajustes"', '`/painel/membro/$' + '{string}`']) has(types, path)
assert(!types.includes('_slot') && !types.includes('(.'))

async function pages(url) {
  const get = async (path) => (await fetch(url + path)).text()
  const team = (html) => /data-parallel="equipe">([\s\S]*?)<\/h2>/.exec(html)?.[1].replace(/<!--.*?-->|<[^>]*>/g, '')
  for (const [path, title, region] of [
    ['/painel', 'Painel', 'Equipe'],
    ['/painel/visitas', 'Visitas', 'Equipe padrão'],
    ['/painel/ajustes', 'Padrão do painel', 'Ajustes da equipe'],
    ['/painel/membro/7', 'Padrão do painel', 'Membro 7'],
  ]) {
    const html = await get(path)
    has(html, '<h1>' + title + '</h1>')
    assert.equal(team(html), region, path)
  }
  assert.equal((await fetch(url + '/painel/nada')).status, 404)
  assert.equal((await fetch(url + '/painel/_slot-equipe/ajustes')).status, 404)
  // The layout places the regions, each with its own layout, error and loading files.
  const plain = (await get('/quadro/a')).replace(/<!--.*?-->/g, '')
  assert.match(plain, /<aside id="lado"><div class="contents" data-tx-region="lista"><section class="lista">[\s\S]*<footer><div class="contents" data-tx-region="aviso"><small>\/quadro\/a<\/small><\/div><\/footer>/)
  has(plain, 'Lista padrão')
  assert(!plain.includes('data-parallel="') && !plain.replaceAll('data-tx-region', '').includes('tx-region'), plain.replace(/<style[\s\S]*?<\/style>/g, ''))
  has(await get('/quadro/b'), 'A lista falhou')
  // The part of an address that opens inside another page.
  const part = (query) => fetch(url + '/_tessurix/region?' + new URLSearchParams(query))
  const photo = await part({ name: 'modal', path: '/foto/5', from: '/galeria', search: 'cor=rosa' })
  assert.match((await photo.text()).replace(/<!--.*?-->/g, ''), /<title>Foto aberta<\/title>.*data-params="{&quot;id&quot;:&quot;5&quot;}" data-segments="\[&quot;foto&quot;,&quot;5&quot;\]"><section role="dialog"><div><h2>Foto 5 rosa/)
  for (const [query, status] of [
    [{ name: 'modal', path: '/foto/5', from: '/painel' }, 404],
    [{ name: 'modal', path: '/foto/9', from: '/galeria' }, 404],
    [{ name: 'outra', path: '/foto/5', from: '/galeria' }, 404],
    [{ name: 'modal', path: '//evil.example', from: '/galeria' }, 400],
    [{ name: 'modal', path: '/foto/5' }, 400],
  ])
    assert.equal((await part(query)).status, status, JSON.stringify(query))
  const css = await get('/style.css')
  has(css, '.titulo span')
  has(css, 'rgb(7, 8, 9)')
  assert.match(css, /_caixa\{color:#010203\}/)
  // Icons: the nearest folder wins, and each kind is separate.
  const icons = (html) => [...html.matchAll(/rel="(icon|apple-touch-icon)" type="image\/png" sizes="(\d+x\d+)" href="([^"]+)"/g)].map(([, ...item]) => item)
  assert.deepEqual(icons(await get('/')).map(([rel, size]) => rel + size), ['icon16x16', 'icon48x48'])
  const all = icons(await get('/painel'))
  assert.deepEqual(all.map(([rel, size]) => rel + size), ['icon16x16', 'icon48x48', 'apple-touch-icon180x180'])
  for (const [, size, href] of all) {
    const info = await sharp(Buffer.from(await (await fetch(url + href)).arrayBuffer())).metadata()
    assert.equal(info.format + info.width + 'x' + info.height, 'png' + size)
  }
  const images = async (path) => {
    const html = await get(path)
    const list = [...html.matchAll(/property="og:image" content="([^"]+)"/g)].map(([, address]) => address.replaceAll('&amp;', '&').replace('https://site.example', url))
    return [html, await Promise.all(list.map(async (address) => (await sharp(Buffer.from(await (await fetch(address)).arrayBuffer())).metadata()).width))]
  }
  const [shop, widths] = await images('/loja/a/b')
  assert.deepEqual(widths, [40, 41])
  has(shop, 'og:image:alt" content="Foto b"')
  has(shop, 'og:image:width" content="41"')
  assert.equal((await fetch(url + '/_tessurix/og.png?path=/loja/a/b&id=c')).status, 404)
  assert.equal((await fetch(url + '/_tessurix/og.png?path=/loja/a/b')).status, 404)
  assert.deepEqual((await images('/fixa'))[1], [4, 8])
}
async function gallery(page, url) {
  const heading = (text, selector = 'h1') => page.waitForFunction(([text, selector]) => [...document.querySelectorAll(selector)].find((el) => el.checkVisibility())?.textContent.replace(/\s+$/, '') === text, [text, selector])
  const link = (name) => page.click(`#fotos >> text="${name}"`)
  const place = () => page.evaluate((base) => [location.pathname.slice(base.length) + location.search, document.title, JSON.parse(document.querySelector('[data-tx-page]').dataset.params).id ?? null, document.querySelectorAll('[role=dialog]').length], new URL(url).pathname.replace(/\/$/, ''))
  await page.goto(url + '/galeria')
  await page.waitForFunction(() => performance.getEntriesByName('tessurix:boot').length)
  await page.evaluate(() => (globalThis.mesma = true))
  const title = await page.title()
  await page.click('#conta')
  await page.waitForFunction(() => document.querySelector('#conta').textContent === 'cliques 1')
  await page.evaluate(() => scrollTo(0, 500))
  await page.evaluate(() => [...document.querySelectorAll('#fotos a')].find((a) => a.textContent === 'Um').click())
  await heading('Foto 1 azul', 'h2')
  assert.deepEqual(await place(), ['/foto/1?cor=azul', 'Foto aberta', '1', 1])
  assert.equal(await page.evaluate(() => scrollY), 500)
  assert.deepEqual(JSON.parse(await page.textContent('#onde')), [null, [], ['foto', '1']])
  assert.equal(await page.textContent('#conta'), 'cliques 1')
  await page.click('#mais')
  assert.equal(await page.textContent('#mais'), 'curtidas 1')
  // A link of the region changes only the region. Back and forward follow each address.
  await page.click('[role=dialog] a')
  await heading('Foto 3', 'h2')
  assert.deepEqual(await place(), ['/foto/3', 'Foto aberta', '3', 1])
  await page.goBack()
  await heading('Foto 1 azul', 'h2')
  await page.click('#fechar')
  await page.waitForFunction(() => !document.querySelector('[role=dialog]'))
  assert.deepEqual(await place(), ['/galeria', title, null, 0])
  assert.equal(await page.textContent('#conta'), 'cliques 1')
  await page.goForward()
  await heading('Foto 1 azul', 'h2')
  // The same address again brings new data to the region, and the page keeps its state.
  const times = await page.textContent('[role=dialog] i')
  await page.evaluate(() => document.dispatchEvent(new CustomEvent('tessurix:navigate', { detail: { url: new URL(location.href), replace: true }, cancelable: true })))
  await page.waitForFunction((times) => ![undefined, times].includes(document.querySelector('[role=dialog] i')?.textContent), times)
  assert.deepEqual(await place(), ['/foto/1?cor=azul', 'Foto aberta', '1', 1])
  // The page of the gallery changes too, while the modal stays above it.
  await page.evaluate(() => [...document.querySelectorAll('#fotos a')].find((a) => a.textContent === 'Filtro').click())
  await heading('Filtro na galeria')
  assert.deepEqual(await place(), ['/galeria/filtro', 'Filtro aqui', '1', 1])
  assert.equal(await page.evaluate(() => scrollY), 0)
  await page.goBack()
  await heading('Galeria')
  assert.equal((await place())[3], 1)
  // Another page of the folder closes the regions. Going back opens the page of the address.
  await link('Outra')
  await heading('Outra')
  assert.deepEqual((await place()).slice(2), [null, 0])
  await link('Dois')
  await heading('Foto 2', 'h2')
  await link('Outra')
  await page.waitForFunction(() => !document.querySelector('[role=dialog]'))
  assert.equal((await place())[0], '/galeria/outra')
  await link('Dois')
  await heading('Foto 2', 'h2')
  await link('Galeria')
  await heading('Galeria')
  assert.deepEqual(await place(), ['/galeria', title, null, 0])
  await page.goBack()
  await heading('Página da foto 2')
  assert.equal(await page.evaluate(() => globalThis.mesma), true, 'one document')
  await page.goBack()
  await heading('Outra')
  await link('Dois')
  await heading('Foto 2', 'h2')
  await page.reload()
  await heading('Página da foto 2')
  assert.equal(await page.title(), 'Foto')
}
async function browse(url) {
  const browser = await launchBrowser()
  try {
    const page = await browser.newPage()
    const errors = []
    page.on('pageerror', (error) => errors.push(error.message))
    page.on('console', (m) => m.type() === 'error' && !m.location().url.endsWith('/favicon.ico') && errors.push(m.text()))
    const read = (id) => page.evaluate((id) => JSON.parse(document.getElementById(id)?.textContent ?? 'null'), id)
    // Before this mark a link is a full load, even when an island already runs.
    const started = () => page.waitForFunction(() => performance.getEntriesByName('tessurix:boot').length)
    const go = async (name, title) => {
      await page.click(`nav >> text="${name}"`)
      await page.waitForFunction((title) => document.querySelector('h1')?.textContent === title, title)
    }
    await page.goto(url + '/painel')
    await started()
    await page.evaluate(() => (globalThis.mesma = true))
    assert.deepEqual(await read('raiz'), ['painel', ['painel'], []])
    assert.deepEqual(await read('painel'), [null, [], []])
    await page.waitForFunction(() => {
      document.querySelector('#conta').click()
      return document.querySelector('#conta').textContent !== 'cliques 0'
    })
    const clicks = await page.textContent('#conta')
    // The region has no page for this address, so it stays with its state.
    await go('Visitas', 'Visitas')
    assert.equal(await page.textContent('#conta'), clicks)
    await page.click('#conta')
    assert.notEqual(await page.textContent('#conta'), clicks)
    assert.deepEqual(await read('raiz'), ['painel', ['painel', '(numeros)', 'visitas'], []])
    assert.deepEqual(await read('painel'), ['(numeros)', ['(numeros)', 'visitas'], []])
    await go('Ajustes', 'Padrão do painel')
    assert.equal(await page.textContent('[data-parallel=equipe]'), 'Ajustes da equipe')
    assert.deepEqual((await read('painel'))[2], ['ajustes'])
    await page.click('nav >> text="Membro"')
    await page.waitForFunction(() => document.querySelector('[data-parallel=equipe]')?.textContent === 'Membro 7')
    assert.deepEqual((await read('painel'))[2], ['membro', '7'])
    await page.goto(url + '/quadro')
    await started()
    await page.evaluate(() => (globalThis.mesma = true))
    await page.waitForFunction(() => document.querySelector('#meio h1')?.textContent === 'Quadro' && document.querySelector('#lado b')?.textContent === 'Lista')
    await page.waitForFunction(() => {
      document.querySelector('#lado #conta').click()
      return document.querySelector('#lado #conta').textContent !== 'cliques 0'
    })
    const count = await page.textContent('#lado #conta')
    const inside = async (name, title, address) => {
      await page.click(`#menu >> text="${name}"`)
      await page.waitForFunction(([title, address]) => document.querySelector('#meio h1')?.textContent === title && document.querySelector('footer small')?.textContent === address, [title, address])
    }
    await page.evaluate(() => (document.querySelector('#quadro').marca = 1))
    await inside('A', 'Página A', '/quadro/a')
    assert.equal(await page.textContent('#lado #conta'), count, 'the region stays with its state')
    await page.click('#lado #conta')
    assert.notEqual(await page.textContent('#lado #conta'), count)
    await inside('B', 'Quadro padrão', '/quadro/b')
    await page.waitForFunction(() => document.querySelector('#lado em')?.textContent === 'A lista falhou')
    await inside('Quadro', 'Quadro', '/quadro')
    await page.waitForFunction(() => document.querySelector('#lado #conta')?.textContent === 'cliques 0')
    await page.waitForFunction(() => {
      document.querySelector('#lado #conta').click()
      return document.querySelector('#lado #conta').textContent !== 'cliques 0'
    })
    assert.equal(await page.evaluate(() => document.querySelector('#quadro').marca), 1, 'the layout stays')
    assert.equal(await page.locator('[data-tx-region]').count(), 2)
    await page.click('#menu >> text="Sair"')
    await page.waitForFunction(() => document.querySelector('h1')?.textContent === 'Início')
    assert.equal(await page.locator('[data-tx-region]').count(), 0)
    assert(await page.evaluate(() => globalThis.mesma), 'one document')
    await go('Loja', 'a b')
    assert.deepEqual(await read('raiz'), ['loja', ['loja', 'a/b'], []])
    await go('Visitas', 'Visitas')
    assert.equal(await page.textContent('[data-parallel=equipe]'), 'Equipe padrão')
    await page.reload()
    assert.equal(await page.textContent('[data-parallel=equipe]'), 'Equipe padrão')
    await gallery(page, url)
    await page.goto(url + '/')
    assert.equal(await page.evaluate(() => getComputedStyle(document.querySelector('main')).color), 'rgb(1, 2, 3)')
    assert.equal(await page.evaluate(() => getComputedStyle(document.querySelector('h1')).color), 'rgb(1, 2, 3)')
    assert.deepEqual(errors, [])
  } finally {
    await browser.close()
  }
}
try {
  await serve('start', async (url) => {
    await pages(url)
    await browse(url)
  })
  // The files of the build come from the CDN. The ones of public/ and the images do not.
  await put('src/pages/_routes.server.ts', routes(`export const inlineCss=false\nexport const assetPrefix='${cdnUrl}/app'\nexport const basePath='/x'\n`))
  assert.equal(build().status, 0)
  await serve('start', async (url) => {
    origin = url
    cdn.removeAllListeners('request')
    cdn.on('request', async (req, res) => {
      asked.push(req.url)
      const from = await fetch(url + req.url.replace(/^\/app/, ''))
      res.writeHead(from.status, { 'Content-Type': from.headers.get('content-type'), 'Access-Control-Allow-Origin': from.headers.get('access-control-allow-origin') ?? 'none', 'X-Cache': from.headers.get('cache-control') })
      res.end(Buffer.from(await from.arrayBuffer()))
    })
    for (const path of ['/x/painel', '/x/fixa']) {
      const res = await fetch(url + path)
      const html = await res.text()
      const files = [...html.matchAll(/ (?:src|href)="(http:\/\/127[^"]*)"/g)].map(([, address]) => address).filter((address) => address.startsWith(cdnUrl))
      assert(files.some((file) => /\/app\/x\/style\.css\?v=[a-f0-9]{12}$/.test(file)) && files.some((file) => /navigation\.js\?v=[a-f0-9]{12}$/.test(file)), path + files)
      for (const file of files) {
        const got = await fetch(file)
        assert.equal(got.status, 200, file)
        assert.equal(got.headers.get('access-control-allow-origin'), '*', file)
        assert.match(got.headers.get('x-cache'), /immutable/, file)
      }
      for (const name of ['script-src', 'style-src', 'font-src']) assert.match(res.headers.get('content-security-policy'), new RegExp(name + '[^;]* ' + cdnUrl))
    }
    asked.length = 0
    await browse(url + '/x')
    assert(asked.length > 3 && asked.every((path) => /^\/app\/x\/(_tessurix\/|style\.css)/.test(path)), String(asked))
  })
  const wrong = async (path, body, message) => {
    const old = await readFile(join(app, 'src', path), 'utf8').catch(() => undefined)
    if (body === undefined) await rm(join(app, 'src', path))
    else await put('src/' + path, body)
    const result = build()
    assert.notEqual(result.status, 0, path)
    assert.match(result.stdout + result.stderr, message)
    if (old === undefined) await rm(join(app, 'src', path))
    else await put('src/' + path, old)
  }
  await wrong('pages/painel/_slot-equipe/_default.server.tsx', undefined, /_slot-equipe não tem página para \/painel\/.*Crie painel\/_slot-equipe\/_default\.server\.tsx/)
  await wrong('pages/painel/_slot-equipe.server.tsx', rt('h') + text('h2', 'x'), /não os dois/)
  await wrong('pages/painel/_slot-equipe/_template.server.tsx', rt('h') + text('h2', 'x'), /uma região aceita/)
  await wrong('pages/painel/_slot-equipe/outra.tsx', rt('h') + text('h2', 'x'), /uma região aceita/)
  await wrong('tema.module.scss', '.caixa {\n  color: $nada;\n}\n', /src\/tema\.module\.scss:\d+:\d+ Undefined variable/)
  await wrong('pages/_routes.server.ts', "export const assetPrefix='cdn.example'\n", /assetPrefix needs an address/)
  await wrong('pages/fixa.server.tsx', rt('h') + `export const generateImageMetadata=()=>[{id:'a'},{id:'a'}]\nexport const prerender=true\nexport function openGraphImage(){return <svg viewBox="0 0 4 2" width={4} height={2}></svg>}\n` + text('h1', 'x'), /different id/)
} finally {
  cdn.close()
  await remove?.()
}
console.log('Segments: regions with pages, _default, useSelectedLayoutSegment, several images, icons by code, assetPrefix and Sass passed')
