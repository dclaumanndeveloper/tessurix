// Cached data, deferred regions, compression and the development cycle, in an app installed from the packages.
import assert from 'node:assert/strict'
import { rm } from 'node:fs/promises'
import { request } from 'node:http'
import { join } from 'node:path'
import { brotliDecompressSync, gunzipSync } from 'node:zlib'
import { installedApp, launchBrowser } from './tools/installed-app.mjs'

const rt = (names) => `import {${names}} from '@tessurix/runtime'\n`
const { app, put, build, serve, remove } = await installedApp('entrega')
const files = {
  'lib/estado.server.ts': `export const estado={leituras:0,estoque:5,portas:new Map<string,()=>void>()}
    export const esperar=(nome:string)=>new Promise<void>(ok=>void estado.portas.set(nome,ok))\n`,
  'lib/dados.server.tsx':
    rt('h,cache') +
    `import {estado} from './estado.server.js'
    export const estoque=cache(async(loja:string)=>({loja,total:estado.estoque,leituras:++estado.leituras}),{key:'estoque',revalidate:600,tags:['estoque']})
    export const Menu=cache(async({ativo}:{ativo:string})=><nav aria-label="Principal"><a href="/loja">Loja {ativo}</a><span id="n">{++estado.leituras}</span></nav>,{key:'menu'})\n`,
  'lib/rotulo.ts': `export const rotulo='mais'\n`,
  'pages/_routes.server.ts': `export const redirects=[]\n`,
  'pages/_error.server.tsx': rt('h') + `export default function Erro(){return <p role="alert">Região indisponível</p>}\n`,
  'pages/_layout.server.tsx':
    rt('h,type LayoutProps') +
    `import s from './base.module.css'\nexport default function Base({children}:LayoutProps){return <div class={s.base}>{children}<footer>rodapé</footer></div>}\n`,
  'pages/base.module.css': `.base{color:rgb(1,2,3)}\n`,
  'pages/conta.client.tsx':
    rt('h,signal') +
    `import {rotulo} from '../lib/rotulo.js'\nexport default function Conta({nome}:{nome:string}){const n=signal(0);return <button onClick={()=>n.set(n.get()+1)}>{nome} {rotulo} {n}</button>}\n`,
  'pages/curta.server.tsx':
    rt('h,type ServerProps') +
    `export const dynamic='force-dynamic',title='Curta é 🎉'
    export default ({query}:ServerProps)=><main><h1>Olá, {query.get('nome')??''}</h1></main>\n`,
  'pages/loja.server.tsx':
    rt('h') +
    `import {estoque} from '../lib/dados.server.js'
    export const prerender=true
    export default async function Loja(){const e=await estoque('centro');return <main><h1>Loja</h1><p id="total">{e.total}</p><p>{'texto '.repeat(300)}</p></main>}\n`,
  'pages/painel.server.tsx':
    rt('h,Defer,type ServerProps') +
    `import {Menu,estoque} from '../lib/dados.server.js'
    import {esperar} from '../lib/estado.server.js'
    import Conta from './conta.client.js'
    export const metadata={title:'Painel'}
    async function Pedidos({nome}:{nome:string}){
      await esperar(nome)
      return <section id={nome}><Conta nome={nome}/><Defer fallback={<i>dentro</i>}>{async()=>{await esperar(nome+'-2');return <b>{nome} completo</b>}}</Defer></section>
    }
    export default async function Painel({query}:ServerProps){
      const e=await estoque('centro')
      return <main><h1>Painel</h1><Menu ativo="x"/><Conta nome="topo"/>
        <Defer fallback={<p>Carregando pedidos</p>}>{()=><Pedidos nome="pedidos"/>}</Defer>
        <p id="meio">{e.total}</p>
        <Defer fallback="Carregando vendas">{()=><Pedidos nome="vendas"/>}</Defer>
        {query.has('falha')&&<Defer>{async()=>{throw Error('sem banco')}}</Defer>}
        <a href="/loja" id="ir">Ir</a></main>
    }\n`,
  'pages/api/porta.server.ts': `import {estado} from '../../lib/estado.server.js'
    export async function GET(req:Request){
      const nome=new URL(req.url).searchParams.get('nome')!
      for(let i=0;i<200&&!estado.portas.has(nome);i++)await new Promise(ok=>setTimeout(ok,10))
      const abrir=estado.portas.get(nome);estado.portas.delete(nome);abrir?.()
      return Response.json({aberta:!!abrir})
    }\n`,
  'pages/api/estoque.server.ts': `import {estado} from '../../lib/estado.server.js'
    import type {RouteContext} from '@tessurix/runtime'
    export async function POST(req:Request,{revalidateTag}:RouteContext){estado.estoque=Number(await req.text());await revalidateTag('estoque');return Response.json({ok:true})}
    export const GET=()=>Response.json({itens:Array.from({length:200},(_,i)=>'item '+i)})\n`,
  'pages/api/eventos.server.ts': `export function GET(req:Request){
      let t:ReturnType<typeof setInterval>
      const texto=new TextEncoder()
      return new Response(new ReadableStream({start(c){let n=0;t=setInterval(()=>c.enqueue(texto.encode('data: '+n+++'\\n\\n')),30)},cancel(){clearInterval(t);(globalThis as {fim?:boolean}).fim=true}}),{headers:{'content-type':new URL(req.url).searchParams.has('texto')?'text/plain':'text/event-stream'}})
    }
    export const HEAD=()=>new Response(null,{headers:{'x-fim':String(!!(globalThis as {fim?:boolean}).fim)}})\n`,
}
for (const [path, text] of Object.entries(files)) await put('src/' + path, text)
await rm(join(app, 'src/pages/index.tsx'))
/** A request without automatic decompression. onData sees the body while it arrives. */
const raw = (url, headers = {}, onData) =>
  new Promise((ok, fail) => {
    const req = request(url, { headers, agent: false }, (res) => {
      const chunks = []
      res.on('data', (chunk) => {
        chunks.push(chunk)
        onData?.(Buffer.concat(chunks), req)
      })
      res.on('end', () => ok({ status: res.statusCode, headers: res.headers, body: Buffer.concat(chunks) }))
      res.on('error', () => ok({ headers: res.headers, body: Buffer.concat(chunks) }))
    })
    req.on('error', fail)
    req.end()
  })
const browser = await launchBrowser()
const visit = async (base, options) => {
  const context = await browser.newContext(options)
  const tab = await context.newPage()
  tab.setDefaultTimeout(20000)
  const errors = []
  tab.on('pageerror', (e) => errors.push(e.message))
  return { context, tab, errors, open: (name) => fetch(base + '/api/porta?nome=' + name) }
}
try {
  const built = build()
  assert.equal(built.status, 0, built.stdout + built.stderr)
  await serve('start', async (base) => {
    // A static page follows the data that it read, without declaring its tags.
    const total = async () => /id="total">(\d+)/.exec(await (await fetch(base + '/loja')).text())[1]
    assert.equal(await total(), '5')
    // The data lasts 600 seconds, so the page does too.
    assert.equal((await fetch(base + '/loja')).headers.get('x-tessurix-cache'), 'HIT')
    await fetch(base + '/api/estoque', { method: 'POST', body: '8' })
    assert.equal(await total(), '8')

    // The page and its layout arrive before the regions, in any order of the regions.
    {
      const { context, tab, errors, open } = await visit(base)
      await tab.goto(base + '/painel', { waitUntil: 'commit' })
      await tab.getByText('Carregando pedidos').waitFor()
      await tab.getByText('rodapé').waitFor()
      assert.equal(await tab.locator('#meio').innerText(), '8')
      await tab.getByRole('button', { name: 'topo mais 0' }).click()
      await tab.getByRole('button', { name: 'topo mais 1' }).waitFor()
      await open('vendas')
      await tab.locator('#vendas').getByRole('button').click()
      await tab.getByRole('button', { name: 'vendas mais 1' }).waitFor()
      assert(await tab.getByText('Carregando pedidos').isVisible())
      assert.equal(await tab.evaluate(() => document.readyState), 'loading')
      await open('vendas-2')
      await open('pedidos')
      await tab.getByText('vendas completo').waitFor()
      await open('pedidos-2')
      await tab.getByText('pedidos completo').waitFor()
      await tab.waitForLoadState('load')
      // Each region took the place of its fallback, and the state survived.
      assert.deepEqual(
        await tab.evaluate(() => [...document.querySelectorAll('main section,#meio')].map((el) => el.id)),
        ['pedidos', 'meio', 'vendas'],
      )
      assert.equal(await tab.locator('[data-tx-fill],[data-tx-defer],[aria-busy],template[data-tx-done]').count(), 0)
      await tab.getByRole('button', { name: 'vendas mais 1' }).waitFor()

      // The same page through a navigation, left before the regions arrive.
      await tab.locator('#ir').click()
      await tab.getByRole('heading', { name: 'Loja' }).waitFor()
      await tab.goBack()
      await tab.getByText('Carregando vendas').waitFor()
      await open('pedidos')
      await tab.locator('#pedidos').getByRole('button').click()
      await tab.getByRole('button', { name: 'pedidos mais 1' }).waitFor()
      await tab.locator('#ir').click()
      await tab.getByRole('heading', { name: 'Loja' }).waitFor()
      await Promise.all(['vendas', 'vendas-2', 'pedidos-2'].map(open))
      assert.equal(await tab.locator('section').count(), 0)
      // Left while the document itself is arriving.
      await tab.goto(base + '/painel', { waitUntil: 'commit' })
      await tab.getByRole('button', { name: 'topo mais 0' }).click()
      await tab.getByRole('button', { name: 'topo mais 1' }).waitFor()
      await tab.locator('#ir').click()
      await tab.getByRole('heading', { name: 'Loja' }).waitFor()
      for (const name of ['pedidos', 'pedidos-2', 'vendas', 'vendas-2']) await open(name)
      await tab.waitForLoadState('load')
      assert.equal(await tab.locator('section').count(), 0)
      assert.equal(await tab.getByRole('heading', { name: 'Loja' }).count(), 1)
      assert.deepEqual(errors, [])
      await context.close()
    }
    // Without JavaScript the regions stay readable, at the end of the page. A failure affects only its region.
    {
      const { context, tab, open } = await visit(base, { javaScriptEnabled: false })
      const done = tab.goto(base + '/painel?falha')
      for (const name of ['pedidos', 'pedidos-2', 'vendas', 'vendas-2']) await open(name)
      await done
      const text = await tab.locator('body').innerText()
      assert.match(text, /rodapé[\s\S]*completo/)
      assert.match(text, /Região indisponível/)
      await context.close()
    }
    // The cached component ran once for all the visits above.
    const menu = async () => {
      const answer = fetch(base + '/painel')
      for (const name of ['pedidos', 'pedidos-2', 'vendas', 'vendas-2']) await (await fetch(base + '/api/porta?nome=' + name)).text()
      return /id="n">(\d+)/.exec(await (await answer).text())[1]
    }
    assert.equal(await menu(), await menu())

    // Compression: chosen by the browser, never for small bodies, and flushed in each part of a stream.
    const br = { 'accept-encoding': 'gzip, br' }
    const plain = await raw(base + '/loja')
    assert.equal(plain.headers['content-encoding'], undefined)
    assert.match(plain.headers.vary, /Accept-Encoding/)
    const page = await raw(base + '/loja', br)
    assert.equal(page.headers['content-encoding'], 'br')
    assert.equal(brotliDecompressSync(page.body).toString(), plain.body.toString())
    const zipped = await raw(base + '/loja', { 'accept-encoding': 'gzip, br;q=0' })
    assert.equal(gunzipSync(zipped.body).toString(), plain.body.toString())
    // The CSS is most of a small page, and was compressed when the server started. The rest joins it.
    const joined = await raw(base + '/curta?nome=' + encodeURIComponent('Ação 🎉'), br)
    assert.equal(joined.headers['content-encoding'], 'gzip')
    const short = gunzipSync(joined.body).toString()
    assert.match(short, /<title>Curta é 🎉<\/title>[\s\S]*<style data-tx-css>[\s\S]*<h1>Olá, <!--sep-->Ação 🎉<\/h1>[\s\S]*<\/html>$/)
    const alone = await raw(base + '/curta?nome=' + encodeURIComponent('Ação 🎉'), { 'accept-encoding': 'br' })
    assert.equal(alone.headers['content-encoding'], 'br')
    const sameKey = (html) => html.replace(/ data-key="[^"]*"/, '')
    assert.equal(sameKey(brotliDecompressSync(alone.body).toString()), sameKey(short))
    assert(joined.body.length < alone.body.length * 1.1, joined.body.length + ' ' + alone.body.length)
    const style = await raw(base + '/style.css', br)
    assert(style.headers['content-encoding'] === 'br' && style.headers.etag.startsWith('W/'))
    assert.equal((await raw(base + '/style.css', { ...br, 'if-none-match': style.headers.etag })).status, 304)
    assert.equal((await raw(base + '/_tessurix/navigation.js', br)).headers['content-encoding'], 'br')
    const list = await raw(base + '/api/estoque', br)
    assert.equal(JSON.parse(brotliDecompressSync(list.body)).itens.length, 200)
    const small = await raw(base + '/api/porta?nome=x', br)
    assert.deepEqual([small.headers['content-encoding'], small.body.toString()], [undefined, '{"aberta":false}'])
    const events = await raw(base + '/api/eventos', br, (body, req) => /data: 2/.test(body) && req.destroy())
    assert.equal(events.headers['content-encoding'], undefined)
    let parts = 0
    const stream = await raw(base + '/api/eventos?texto', br, (_, req) => ++parts === 3 && req.destroy())
    assert.equal(stream.headers['content-encoding'], 'br')
    await new Promise((ok) => setTimeout(ok, 100))
    assert.equal((await fetch(base + '/api/eventos', { method: 'HEAD' })).headers.get('x-fim'), 'true')
  })
  console.log('OK · cached data and components, deferred regions, compression')

  // Development: every kind of file reaches the page, also when most bundles are reused.
  await serve('dev', async (base, log) => {
    const { context, tab, errors } = await visit(base)
    await put('src/pages/teste.server.tsx', rt('h') + `import {estado} from '../lib/estado.server.js'\nimport Conta from './conta.client.js'\nexport default function T(){return <main><h1>Teste</h1><p id="e">{estado.estoque}</p><Conta nome="a"/></main>}\n`)
    await tab.goto(base + '/loja')
    for (let i = 0; i < 600 && (await fetch(base + '/teste')).status !== 200; i++) await new Promise((ok) => setTimeout(ok, 50))
    await tab.goto(base + '/teste')
    await tab.getByRole('button', { name: 'a mais 0' }).waitFor()
    const seen = (selector, text) => tab.locator(selector, { hasText: text }).waitFor()
    await put('src/lib/rotulo.ts', `export const rotulo='outra'\n`)
    await tab.getByRole('button', { name: 'a outra 0' }).waitFor()
    await put('src/lib/estado.server.ts', files['lib/estado.server.ts'].replace('estoque:5', 'estoque:77'))
    await seen('#e', '77')
    await put('src/pages/base.module.css', '.base{color:rgb(9,9,9)}\n')
    await tab.waitForFunction(() => getComputedStyle(document.querySelector('footer')).color === 'rgb(9, 9, 9)')
    await put('src/pages/_layout.server.tsx', files['pages/_layout.server.tsx'].replace('rodapé', 'fim'))
    await seen('footer', 'fim')
    // A type error does not hold the edit back. It is shown until it is corrected.
    const source = (title, code = '') => rt('h') + code + `export default function T(){return <main><h1>${title}</h1></main>}\n`
    await put('src/pages/teste.server.tsx', source('Editada', 'export const n:string=1\n'))
    await seen('h1', 'Editada')
    await tab.getByRole('alert').waitFor()
    assert.match(await tab.getByRole('alert').innerText(), /Erro de tipos[\s\S]*src\/pages\/teste\.server\.tsx\(2,14\): error TS2322/)
    await put('src/pages/teste.server.tsx', source('Certa'))
    await seen('h1', 'Certa')
    await tab.getByRole('alert').waitFor({ state: 'detached' })
    assert.match(log(), /error TS2322[\s\S]*Tipos corrigidos/)
    await rm(join(app, 'src/pages/teste.server.tsx'))
    for (let i = 0; i < 600 && (await fetch(base + '/teste')).status !== 404; i++) await new Promise((ok) => setTimeout(ok, 50))
    assert.equal((await fetch(base + '/teste')).status, 404)
    assert.deepEqual(errors, [])
    await context.close()
  })
  console.log('OK · development: reused bundles, types in parallel')
} finally {
  await browser.close()
}
await remove()
