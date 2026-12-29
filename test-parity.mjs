// Functions of Next.js with the same behaviour in Tessurix, in an app installed from the packages.
import assert from 'node:assert/strict'
import { createServer } from 'node:http'
import { once } from 'node:events'
import { mkdir, readFile, rm, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { Worker } from 'node:worker_threads'
import { setTimeout as sleep } from 'node:timers/promises'
import { installedApp, launchBrowser } from './tools/installed-app.mjs'
import sharp from 'sharp'
import { compileRules } from './ssr/rules.mjs'
import { parseAgent } from './ssr/agent.mjs'

// Patterns, without a server.
{
  const ask = (path, headers = {}) => {
    const [name, query] = path.split('?')
    return [name, { headers: { host: 'site.example', ...headers } }, new URLSearchParams(query)]
  }
  const go = async (rule, path, headers) =>
    (await compileRules({ redirects: [{ permanent: false, ...rule }] })).redirect(...ask(path, headers))?.location
  for (const [source, destination, path, expected, extra, headers] of [
    ['/old-blog/:path*', '/blog/:path*', '/old-blog/post-1?hello=world', '/blog/post-1?hello=world'],
    ['/old-blog/:path*', '/blog/:path*', '/old-blog', '/blog'],
    ['/old-blog/:path*', '/blog/:path*', '/OLD-blog/a/b/c', '/blog/a/b/c'],
    ['/a/:x+', '/b/:x+', '/a', undefined],
    ['/post/:slug(\\d{1,})', '/news/:slug', '/post/123', '/news/123'],
    ['/post/:slug(\\d{1,})', '/news/:slug', '/post/abc', undefined],
    ['/english\\(default\\)/:slug', '/en-us/:slug', '/english(default)/x', '/en-us/x'],
    ['/caf\u00e9/:x', '/c/:x', '/caf%C3%A9/%C3%A1', '/c/%C3%A1'],
    ['/s/:q', '/busca?q=:q&tipo=1', '/s/a%26b?tipo=2&p=3', '/busca?q=a%26b&tipo=1&p=3'],
    ['/About', '/about', '/about', undefined],
    ['/x/:p(.*)', '/:p', '/x//evil.example', undefined],
    ['/x/:p*', '/y/:p*', '/x/%2e%2e/z', undefined],
    ['/x/:p*', '/y/:p*', '/x/a%2f..%2fb', undefined],
    ['/fora/:p*', 'https://outro.example/z/:p*', '/fora/a?b=1', 'https://outro.example/z/a?b=1'],
    ['/h', '/com/:authorized', '/h', '/com/yes', { has: [{ type: 'header', key: 'x-a', value: '(?<authorized>yes|true)' }] }, { 'x-a': 'yes' }],
    ['/h', '/com', '/h', undefined, { has: [{ type: 'header', key: 'x-a', value: 'yes' }] }, { 'x-a': 'yes!' }],
    ['/h', '/com', '/h', undefined, { missing: [{ type: 'cookie', key: 'ok' }] }, { cookie: 'a=1; ok=2' }],
    ['/h', '/com', '/h', '/com', { has: [{ type: 'host', value: 'site.example' }] }, { host: 'site.example:80' }],
    ['/h', '/u/:id', '/h?id=7', '/u/7?id=7', { has: [{ type: 'query', key: 'id' }] }],
    ['/h', '/u/:id', '/h?id=../x', undefined, { has: [{ type: 'query', key: 'id', value: '(?<id>.*)' }] }],
  ])
    assert.equal(await go({ source, destination, ...extra }, path, headers), expected, source + ' ' + path)
  const refuse = (config, message) => assert.rejects(compileRules(config), message)
  await refuse({ redirects: [{ source: '/a', destination: '/b' }] }, /permanent/)
  await refuse({ redirects: [{ source: '/a', destination: '/:b', permanent: true }] }, /Unknown parameter/)
  await refuse({ redirects: [{ source: '/a/:h', destination: 'https://:h.example/', permanent: true }] }, /origin/)
  await refuse({ headers: [{ source: '/a', headers: [{ key: 'Set-Cookie', value: 'a=1' }] }] }, /Invalid header/)
  assert.equal(await compileRules({ redirects: { '/a': '/b' } }), undefined)
  // The three moments of a rewrite.
  const rules = await compileRules({
    rewrites: {
      beforeFiles: [{ source: '/fixa', has: [{ type: 'query', key: 'troca' }], destination: '/outra' }],
      afterFiles: [{ source: '/fixa', destination: '/nunca' }, { source: '/blog/:x', destination: '/post/:x' }],
      fallback: [{ source: '/:p*', destination: 'https://antigo.example/:p*' }],
    },
  })
  const known = (path) => ({ '/fixa': 'fixed', '/outra': 'fixed', '/nunca': 'fixed', '/post/1': 'dynamic', '/blog/2': 'dynamic' })[path]
  const move = (path) => {
    const next = rules.rewrite(...ask(path), known)
    return next.external?.href ?? next.path
  }
  assert.equal(move('/fixa'), '/fixa')
  assert.equal(move('/fixa?troca=1'), '/outra')
  assert.equal(move('/blog/1'), '/post/1')
  assert.equal(move('/blog/2'), '/blog/2')
  assert.equal(move('/resto/a?b=1'), 'https://antigo.example/resto/a?b=1')
  assert.equal(rules.rewrite(...ask('/_actions/login'), known), undefined)
}

// What the visitor uses.
for (const [ua, expected] of [
  ['Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.1 Mobile/15E148 Safari/604.1', ['Mobile Safari', '18.1', 'mobile', 'Apple', 'iOS', 'WebKit', false]],
  ['Mozilla/5.0 (Linux; Android 14; SM-S918B Build/UP1A) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Mobile Safari/537.36', ['Chrome', '131.0.0.0', 'mobile', 'Samsung', 'Android', 'Blink', false]],
  ['Mozilla/5.0 (Linux; Android 10; K) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36', ['Chrome', '131.0.0.0', 'tablet', undefined, 'Android', 'Blink', false]],
  ['Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36 Edg/131.0.2903.51', ['Edge', '131.0.2903.51', undefined, undefined, 'Windows', 'Blink', false]],
  ['Mozilla/5.0 (X11; Linux x86_64; rv:133.0) Gecko/20100101 Firefox/133.0', ['Firefox', '133.0', undefined, undefined, 'Linux', 'Gecko', false]],
  ['Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.1 Safari/605.1.15', ['Safari', '18.1', undefined, 'Apple', 'macOS', 'WebKit', false]],
  ['Mozilla/5.0 (compatible; Googlebot/2.1; +http://www.google.com/bot.html)', [undefined, undefined, undefined, undefined, undefined, undefined, true]],
  [undefined, [undefined, undefined, undefined, undefined, undefined, undefined, false]],
]) {
  const { browser, device, os, engine, isBot } = parseAgent(ua)
  assert.deepEqual([browser.name, browser.version, device.type, device.vendor, os.name, engine.name, isBot], expected, ua)
}

const rt = (names) => `import {${names}} from '@tessurix/runtime'\n`
const { app, put, build, serve, remove } = await installedApp('paridade', {
  '@tessurix/react': 'latest', react: '^19', 'react-dom': '^19', '@types/react': '^19', '@types/react-dom': '^19', sass: '^2.3.0',
})
const seen = []
const legacy = createServer(async (req, res) => {
  let body = ''
  for await (const part of req) body += part
  seen.push({ url: req.url, method: req.method, headers: req.headers, body })
  res.setHeader('Set-Cookie', ['a=1', 'b=2'])
  if (req.url === '/base/vai') return res.writeHead(302, { Location: '/base/chegou' }).end()
  res.writeHead(req.url === '/base/erro' ? 418 : 200, { 'Content-Type': 'text/html' }).end('<h1>antigo ' + req.url + '</h1>')
})
legacy.listen(0, '127.0.0.1')
await once(legacy, 'listening')
const old = 'http://127.0.0.1:' + legacy.address().port

// Another service: it counts the requests of each address. A thread answers while the build blocks this one.
const service = new Worker(
  `const {createServer}=require('node:http'),{parentPort}=require('node:worker_threads'),counts={}
  createServer(async(req,res)=>{const n=counts[req.url]=(counts[req.url]??0)+1;let body='';for await(const part of req)body+=part
    if(req.url==='/lenta')await new Promise((ok)=>setTimeout(ok,200))
    res.writeHead(req.url==='/erro'?503:200,{'x-n':n}).end(req.method+' '+n+' '+body)}).listen(0,'127.0.0.1',function(){parentPort.postMessage(this.address().port)})`,
  { eval: true },
)
const source = 'http://127.0.0.1:' + (await once(service, 'message'))[0]
const pages = {
  '_routes.server.ts': `import type {Redirect,Rewrites,HeaderRule} from '@tessurix/runtime'
    export const redirects:Redirect[]=[
      {source:'/velho/:slug*',destination:'/artigo/:slug*',permanent:true},
      {source:'/celular',has:[{type:'header',key:'x-celular'}],destination:'/artigo/celular',permanent:false},
      {source:'/fora',destination:'https://outro.example/x',statusCode:302}]
    export const rewrites=async():Promise<Rewrites>=>({
      beforeFiles:[{source:'/artigo/fixo',has:[{type:'cookie',key:'teste',value:'b'}],destination:'/artigo/variante'}],
      afterFiles:[{source:'/noticia/:slug',destination:'/artigo/:slug?origem=noticia'},{source:'/segredo',destination:'/restrito'}],
      fallback:[{source:'/antigo/:path*',destination:'${old}/base/:path*'}]})
    export const headers:HeaderRule[]=[
      {source:'/:path*',headers:[{key:'X-Site',value:'um'}]},
      {source:'/artigo/:slug',headers:[{key:'X-Site',value:'dois'},{key:'X-Slug',value:':slug'}]},
      {source:'/logo.txt',headers:[{key:'Cache-Control',value:'public, max-age=60'}]}]
    export const cacheLife={instante:{revalidate:1,stale:0},minutes:{revalidate:7}}
    export const protectedPaths=['/restrito']
    export const sitemap=()=>[{path:'/artigo/foto',images:['/logo.txt'],alternates:{en:'/artigo/photo'}},...Array.from({length:50001},(_,i)=>({path:'/artigo/'+i}))]
    export const site={origin:'https://paridade.example',metadata:{viewport:{viewportFit:'cover'},colorScheme:'light dark',themeColor:[{media:'(prefers-color-scheme: dark)',color:'black'},{color:'white'}]},manifest:{name:'Paridade',icons:[{src:'/logo.txt',sizes:'any'}]}}\n`,
  'artigo/[slug].server.tsx':
    rt('h,type ServerProps') +
    `export default function Artigo({params,query}:ServerProps<{slug:string}>){return <main><h1>{params.slug}</h1><p>{query.toString()}</p></main>}\n`,
  'preco.server.tsx': rt('h') + `import {preco} from '../lib/preco.server.js'\nexport const prerender=true\nexport default async function P(){return <b>preço {await preco()}</b>}\n`,
  'api/preco.server.ts': rt('type RouteContext') + `export const GET=async(r:Request,c:RouteContext)=>{const p=new URL(r.url).searchParams.get('perfil');await c.revalidateTag('preco',p==='zero'?{expire:0}:p??undefined);return new Response('ok')}\n`,
  'iguais.server.tsx': rt('h,Defer') + `const ler=async()=>(await fetch('${source}/iguais')).text()\nasync function Um(){return <b>{await ler()}</b>}\nexport default async function P(){return <main><Um/><Um/><i>{await ler()}</i><Defer fallback={<p>…</p>}>{async()=><u>{await ler()}</u>}</Defer></main>}\n`,
  'marcada.server.tsx': rt('h') + `export const prerender=true\nexport default async function P(){return <b>{await (await fetch('${source}/marcada',{next:{tags:['marcada']}})).text()}</b>}\n`,
  'prazo.server.tsx': rt('h') + `export const prerender=true\nexport default async function P(){return <b>{await (await fetch('${source}/prazo',{next:{revalidate:1}})).text()}</b>}\n`,
  'prazo/[id].server.tsx': rt('h') + `export const revalidate=3600\nexport const generateStaticParams=()=>[{id:'a'}]\nexport default async function P({params}:{params:{id:string}}){return <b>{await (await fetch('${source}/prazo/'+params.id,{next:{revalidate:1}})).text()}</b>}\n`,
  'api/marcada.server.ts': rt('type RouteContext') + `export const GET=async(r:Request,c:RouteContext)=>{await c.revalidateTag(new URL(r.url).searchParams.get('t')!);return new Response('ok')}\n`,
  'api/origem.server.ts': `export async function POST(r:Request){const {url,init={},form,signal}=await r.json();if(form){init.body=new FormData();for(const [k,v] of form)init.body.append(k,v)}
    try{const a=await fetch('${source}'+url,{...init,...(signal&&{signal:AbortSignal.timeout(signal)})});return Response.json([a.status,await a.text(),a.headers.get('x-n')])}catch(e){return Response.json([0,(e as Error).name+': '+(e as Error).message])}}\n`,
  'tela.server.tsx': rt('h,type Metadata') + `export const metadata:Metadata={viewport:{initialScale:undefined,maximumScale:2,userScalable:false}}\nexport default function T(){return <h1>Tela</h1>}\n`,
  'api/vida.server.ts': rt('cache') + `let n=0\nconst ler=cache(async()=>++n,{key:'vida',life:'instante'})\nconst erro=cache(async()=>1,{key:'erro',life:'nenhuma'})\nexport const GET=async()=>Response.json([await ler(),await erro().catch((e:Error)=>e.message)])\n`,
  '_not-found.server.tsx': rt('h') + `export default function N(){return <h1>Nada</h1>}\n`,
  'restrito.server.tsx': rt('h') + `export default function R(){return <p>restrito</p>}\n`,
  '_forbidden.server.tsx': rt('h') + `export default function F(){return <h1>Sem permissão</h1>}\n`,
  '_unauthorized.server.tsx': rt('h') + `export default function U(){return <h1>Entre na conta</h1>}\n`,
  'admin.server.tsx':
    rt('h,forbidden,unauthorized,notFound,Defer,type ServerProps') +
    `async function Sala({quem}:{quem:string|null}){await 0;if(!quem)unauthorized();if(quem==='sumiu')notFound();if(quem!=='chefe')forbidden();return <h1>Sala</h1>}
    export default function Admin({query}:ServerProps){const quem=query.get('quem')
      return query.has('parte')?<main><h1>Painel</h1><Defer fallback="…">{()=><Sala quem={quem}/>}</Defer></main>:<main><Sala quem={quem}/></main>}\n`,
  'api/admin.server.ts': rt('forbidden,redirect,notFound') + `export function GET(req:Request){const q=new URL(req.url).searchParams;if(q.has('ir'))redirect('/artigo/x');if(q.has('nada'))notFound();forbidden()}\n`,
  'quem.server.tsx':
    rt('h,headers,cookies,userAgent') +
    `import {idioma} from '../lib/visita.server.js'
    export default function Quem(){return <p>{[idioma(),cookies().get('tema')??'',userAgent().browser.name??'',String(headers()===headers())].join('|')}</p>}\n`,
  'guardado/[id].server.tsx': rt('h') + `import {idioma} from '../../lib/visita.server.js'\nexport const revalidate=60\nexport default function G(){return <p>{idioma()}</p>}\n`,
  'api/guardado.server.ts': `import {guardado} from '../../lib/visita.server.js'\nexport const GET=async()=>Response.json(await guardado().catch((e:Error)=>e.message))\n`,
  'mudou.server.tsx': rt('h,permanentRedirect') + `export default function M(){permanentRedirect('/artigo/novo');return <p/>}\n`,
  'quebra/_layout.server.tsx': rt('h,type LayoutProps') + `export default function L({children}:LayoutProps){if(children)throw Error('layout quebrado');return <div/>}\n`,
  'quebra/_error.server.tsx': rt('h') + `export default function E(){return <h1>Erro contido</h1>}\n`,
  'quebra/index.server.tsx': rt('h') + `export default function I(){return <p>nunca</p>}\n`,
  'noticias.server.tsx':
    rt('h,after,draftMode') +
    `import {estado,lista} from '../lib/estado.server.js'
    export const revalidate=600
    export default async function Noticias(){const {isEnabled}=draftMode();after(()=>{estado.eventos.push('pagina')});return <main><h1>{isEnabled?'Rascunho':'Publicado'}</h1><p>{await lista()}</p></main>}\n`,
  'api/rascunho.server.ts': rt('draftMode') + `export function GET(req:Request){const d=draftMode();if(new URL(req.url).searchParams.has('sair'))d.disable();else d.enable();return new Response(String(d.isEnabled))}\n`,
  'api/depois.server.ts':
    rt('after') +
    `import {estado} from '../../lib/estado.server.js'
    export function POST(){after(async()=>{await new Promise(ok=>setTimeout(ok,150));estado.eventos.push('tarde');after(()=>{estado.eventos.push('dentro')})});after(()=>{throw Error('falha no depois')});estado.eventos.push('resposta');return new Response('ok')}
    export const GET=()=>Response.json(estado.eventos)\n`,
}
for (const [path, text] of Object.entries(pages)) await put('src/pages/' + path, text)
await put('src/lib/estado.server.ts', rt('cache') + `export const estado={eventos:[] as string[],leituras:0}\nexport const lista=cache(async()=>'leitura '+ ++estado.leituras,{key:'lista'})\n`)
await put('src/lib/visita.server.ts', rt('headers,cache') + `export const idioma=()=>headers().get('accept-language')??''\nexport const guardado=cache(async()=>idioma(),{key:'g',life:'hours'})\n`)
await put('src/lib/preco.server.ts', rt('cache') + `let n=0\nexport const preco=cache(async()=>{await new Promise((ok)=>setTimeout(ok,150));return ++n},{key:'preco',tags:['preco']})\n`)
await put('public/logo.txt', 'logo')
await rm(join(app, 'src/pages/index.tsx'))
let result = build()
assert.equal(result.status, 0, result.stdout + result.stderr)
await serve('start', async (base, log) => {
  const get = (path, headers = {}, init = {}) => fetch(base + path, { redirect: 'manual', headers, ...init })
  const text = async (...args) => (await get(...args)).text()
  // The viewport and the colors of the site, with the fields of the page over them.
  const screen = await text('/tela')
  assert.match(screen, /<meta name="viewport" content="width=device-width,viewport-fit=cover,maximum-scale=2,user-scalable=no">/)
  assert.match(screen, /name="theme-color" media="\(prefers-color-scheme: dark\)" content="black"><meta data-tx-head name="theme-color" content="white"><meta data-tx-head name="color-scheme" content="light dark">/)
  assert.match(await text('/artigo/a'), /<meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover">/)
  // A life of the project.
  assert.deepEqual(JSON.parse(await text('/api/vida')), [1, 'Invalid life in cache(): nenhuma'])
  assert.equal(JSON.parse(await text('/api/vida'))[0], 1)
  await new Promise((done) => setTimeout(done, 1100))
  assert.equal(JSON.parse(await text('/api/vida'))[0], 2)
  // With a profile the old page is still sent, and the next version is ready soon after.
  const price = async () => /preço (?:<!--.*?-->)?(\d+)/.exec(await text('/preco'))[1]
  await price()
  await get('/api/preco')
  const second = await price()
  assert.equal(await price(), second)
  await get('/api/preco?perfil=minutes')
  assert.equal(await price(), second)
  let third = second
  for (let i = 0; i < 40 && third === second; i++) {
    await new Promise((done) => setTimeout(done, 50))
    third = await price()
  }
  assert.notEqual(third, second)
  assert.equal(await price(), third)
  await get('/api/preco?perfil=zero')
  assert.notEqual(await price(), third)
  assert.equal((await get('/api/preco?perfil=nenhum')).status, 500)
  // The cache options of fetch.
  const ask = async (url, init, extra) =>
    JSON.parse(await (await fetch(base + '/api/origem', { method: 'POST', headers: { origin: base }, body: JSON.stringify({ url, init, ...extra }) })).text())
  const kept = { cache: 'force-cache' }
  assert.deepEqual(await ask('/a'), [200, 'GET 1 ', '1'])
  assert.deepEqual(await ask('/a', { cache: 'no-store' }), [200, 'GET 2 ', '2'])
  assert.deepEqual(await ask('/a', kept), [200, 'GET 3 ', '3'])
  assert.deepEqual(await ask('/a', kept), [200, 'GET 3 ', '3'])
  assert.deepEqual(await ask('/a', { next: { revalidate: false } }), [200, 'GET 3 ', '3'])
  assert.deepEqual(await ask('/a', { next: { revalidate: 0 } }), [200, 'GET 4 ', '4'])
  // Method, headers and body separate the answers. The trace of the visit does not.
  assert.equal((await ask('/a', { ...kept, headers: { authorization: 'x' } }))[1], 'GET 5 ')
  assert.equal((await ask('/a', { ...kept, headers: { traceparent: 'x' } }))[1], 'GET 3 ')
  for (const body of ['um', 'dois', 'um']) assert.match((await ask('/post', { ...kept, method: 'POST', body }))[1], body === 'um' ? /^POST 1 um$/ : /^POST 2 dois$/)
  for (const [field, n] of [['x', 1], ['y', 2], ['x', 1]]) assert.match((await ask('/form', { ...kept, method: 'POST' }, { form: [['campo', field]] }))[1], new RegExp('^POST ' + n + ' [\\s\\S]*campo'))
  // Only a 200 is stored. Tags discard it, and tags alone store nothing.
  assert.deepEqual((await ask('/erro', kept)).slice(0, 2), [503, 'GET 1 '])
  assert.deepEqual((await ask('/erro', kept)).slice(0, 2), [503, 'GET 2 '])
  const tagged = { ...kept, next: { tags: ['origem'] } }
  assert.equal((await ask('/t', tagged))[1], 'GET 1 ')
  await get('/api/marcada?t=origem')
  assert.equal((await ask('/t', tagged))[1], 'GET 2 ')
  assert.equal((await ask('/t', { next: { tags: ['origem'] } }))[1], 'GET 3 ')
  // The old answer is sent while the new one arrives.
  const short = { next: { revalidate: 1 } }
  assert.equal((await ask('/r', short))[1], 'GET 1 ')
  await new Promise((done) => setTimeout(done, 1100))
  assert.equal((await ask('/r', short))[1], 'GET 1 ')
  for (let i = 0; i < 40 && (await ask('/r', short))[1] === 'GET 1 '; i++) await new Promise((done) => setTimeout(done, 25))
  assert.equal((await ask('/r', short))[1], 'GET 2 ')
  // Options that disagree are ignored, and wrong ones say so.
  assert.equal((await ask('/c', { cache: 'no-store', next: { revalidate: 9 } }))[1], 'GET 1 ')
  assert.equal((await ask('/c', { cache: 'no-store', next: { revalidate: 9 } }))[1], 'GET 2 ')
  assert.match(log(), /\/c\) has cache: 'no-store' and revalidate: 9/)
  assert.match((await ask('/c', { next: { revalidate: 'x' } }))[1], /Invalid next.revalidate/)
  assert.match((await ask('/c', { next: { tags: [''] } }))[1], /Invalid next.tags/)
  // Who gives up does not cancel the request of the others.
  assert.match((await ask('/lenta', kept, { signal: 50 }))[1], /TimeoutError/)
  assert.equal((await ask('/lenta', kept))[1], 'GET 1 ')
  // One render makes the same request once, and the next render makes it again.
  for (const n of [1, 2]) assert.equal((await text('/iguais')).match(new RegExp('GET ' + n + ' ', 'g')).length, 4)
  const marked = async () => /GET \d+/.exec(await text('/marcada'))[0]
  const kind = await marked()
  assert.equal(await marked(), kind)
  await get('/api/marcada?t=marcada')
  assert.notEqual(await marked(), kind)
  // Data with a shorter interval shortens the one of the page, built or produced on request.
  for (const path of ['/prazo', '/prazo/a', '/prazo/b']) {
    const number = async () => /GET (\d+)/.exec(await text(path))[1]
    const first = await number()
    for (let i = 0; i < 80 && (await number()) === first; i++) await sleep(50)
    assert.notEqual(await number(), first, path)
  }
  // Redirects and headers.
  let res = await get('/velho/a/b?x=1')
  assert.equal(res.status, 308)
  assert.equal(res.headers.get('location'), '/artigo/a/b?x=1')
  assert.equal((await get('/celular')).status, 404)
  assert.equal((await get('/celular', { 'x-celular': '1' })).headers.get('location'), '/artigo/celular')
  res = await get('/fora')
  assert.deepEqual([res.status, res.headers.get('location')], [302, 'https://outro.example/x'])
  res = await get('/artigo/um')
  assert.deepEqual([res.headers.get('x-site'), res.headers.get('x-slug')], ['dois', 'um'])
  assert.equal((await get('/noticias')).headers.get('x-site'), 'um')
  assert.equal((await get('/logo.txt')).headers.get('cache-control'), 'public, max-age=60')
  // Rewrites.
  assert.match(await text('/noticia/ola?p=2'), /<h1>ola<\/h1><p>origem=noticia&amp;p=2<\/p>/)
  assert.match(await text('/artigo/fixo'), /<h1>fixo</)
  assert.match(await text('/artigo/fixo', { cookie: 'teste=b' }), /<h1>variante</)
  assert.equal((await get('/segredo')).status, 401, 'a rewrite does not open a protected page')
  // Another server.
  res = await get('/antigo/x/y?z=1', { cookie: 'tessurixSession=segredo; tema=claro; tessurixDraft=1' })
  assert.match(await res.text(), /antigo \/base\/x\/y\?z=1/)
  assert.equal(res.headers.get('content-security-policy'), null)
  assert.deepEqual(res.headers.getSetCookie(), ['a=1', 'b=2'])
  assert.equal(seen.at(-1).headers.cookie, 'tema=claro')
  assert.equal(await text('/antigo/form', {}, { method: 'POST', body: 'corpo' }), '<h1>antigo /base/form</h1>')
  assert.deepEqual([seen.at(-1).method, seen.at(-1).body], ['POST', 'corpo'])
  assert.equal((await get('/antigo/erro')).status, 418)
  assert.equal((await get('/antigo/vai')).headers.get('location'), '/base/chegou')
  const before = seen.length
  assert.notEqual((await get('/antigo/%2e%2e/segredo')).status, 200)
  assert.equal(seen.length, before, 'the prefix of the other server is kept')
  // forbidden() and unauthorized().
  for (const [path, status, body] of [
    ['/admin', 401, /Entre na conta/],
    ['/admin?quem=ana', 403, /Sem permissão/],
    ['/admin?quem=chefe', 200, /Sala/],
    ['/admin?quem=ana&parte', 200, /Painel[\s\S]*Sem permissão/],
    ['/admin?quem=sumiu&parte', 200, /Painel[\s\S]*Nada/],
  ]) {
    res = await get(path)
    assert.equal(res.status, status, path)
    const html = await res.text()
    assert.match(html, body)
    if (status > 400) assert.match(html, /noindex/)
  }
  assert.equal((await get('/api/admin')).status, 403)
  assert.equal((await get('/api/admin?nada')).status, 404)
  res = await get('/api/admin?ir')
  assert.deepEqual([res.status, res.headers.get('location')], [307, '/artigo/x'])
  assert(!log().includes('Error: forbidden'), 'an answer, not a failure')
  // The request, from any function.
  const visit = { 'accept-language': 'pt-BR', cookie: 'tema=claro', 'user-agent': 'Mozilla/5.0 (X11; Linux x86_64; rv:133.0) Gecko/20100101 Firefox/133.0' }
  assert.match(await text('/quem', visit), /<p>pt-BR\|claro\|Firefox\|true<\/p>/)
  assert.match(await text('/quem', { 'accept-language': 'en' }), /<p>en\|\|\|true<\/p>/)
  assert.equal((await get('/guardado/1', visit)).status, 500, 'a stored page cannot depend on the visitor')
  assert.match(log(), /headers\(\) needs a request/)
  assert.match(await text('/api/guardado', visit), /inside cache\(\)/)
  res = await get('/mudou')
  assert.deepEqual([res.status, res.headers.get('location')], [308, '/artigo/novo'])
  res = await get('/quebra')
  assert.equal(res.status, 500)
  assert.match(await res.text(), /Erro contido/)
  // A large sitemap becomes an index.
  assert.match(await text('/sitemap.xml'), /<sitemapindex[^>]*><sitemap><loc>https:\/\/paridade\.example\/sitemap\/1\.xml/)
  const part = await text('/sitemap/1.xml')
  assert.equal(part.match(/<url>/g).length, 50000)
  assert.match(part, /hreflang="en" href="https:\/\/paridade\.example\/artigo\/photo"\/><image:image><image:loc>https/)
  assert.match(await text('/sitemap/2.xml'), /<loc>https:\/\/paridade\.example\/artigo\/50000</)
  assert.equal((await get('/sitemap/3.xml')).status, 404)
  // Drafts.
  const published = await text('/noticias')
  assert.match(published, /Publicado<\/h1><p>leitura 1</)
  res = await get('/api/rascunho')
  const cookie = res.headers.get('set-cookie').split(';')[0]
  assert.match(res.headers.get('set-cookie'), /HttpOnly/)
  const first = await get('/noticias', { cookie })
  assert.match(first.headers.get('cache-control'), /no-store/)
  const one = /leitura (\d+)/.exec(await first.text())[1]
  const two = await text('/noticias', { cookie })
  assert.match(two, /Rascunho/)
  assert.notEqual(/leitura (\d+)/.exec(two)[1], one, 'a draft skips cache()')
  assert.equal(await text('/noticias'), published, 'the visitors keep the published page')
  assert.match(await text('/noticias', { cookie: 'tessurixDraft=1' }), /Publicado/)
  assert.match((await get('/api/rascunho?sair', { cookie })).headers.get('set-cookie'), /Max-Age=0/)
  // after().
  await get('/api/depois', {}, { method: 'POST' })
  let events = await (await get('/api/depois')).json()
  assert(events.includes('resposta') && !events.includes('tarde'), 'the visitor does not wait')
  for (let i = 0; i < 40 && !events.includes('dentro'); i++) {
    await sleep(50)
    events = await (await get('/api/depois')).json()
  }
  assert.deepEqual(events.slice(-3), ['resposta', 'tarde', 'dentro'])
  assert(events.includes('pagina'))
  assert.match(log(), /after\(\) \/api\/depois[\s\S]*falha no depois/)
  // A _not-found in the root does not hide the style sheet.
  assert.match((await get('/style.css')).headers.get('content-type'), /text\/css/)
  // Manifest.
  res = await get('/manifest.webmanifest')
  assert.match(res.headers.get('content-type'), /application\/manifest\+json/)
  assert.equal((await res.json()).name, 'Paridade')
  assert.match(await text('/artigo/um'), /rel="manifest" href="\/manifest.webmanifest"/)
})
legacy.close()

// The site as files.
result = build({}, '--export')
assert.notEqual(result.status, 0)
assert.match(result.stdout + result.stderr, /protectedPaths[\s\S]*\/artigo\/\[slug\]: exporte generateStaticParams/)
await rm(join(app, 'src/pages'), { recursive: true })
for (const [path, text] of Object.entries({
  '_layout.server.tsx': rt('h,Link,type LayoutProps') + `export default function L({children}:LayoutProps){return <div><nav><Link href="/">Início</Link> <Link href="/posts/ol%C3%A1">Post</Link> <Link href="/contador">Contador</Link></nav>{children}</div>}\n`,
  '_not-found.server.tsx': rt('h') + `export default function N(){return <h1>Nada aqui</h1>}\n`,
  'index.server.tsx': rt('h') + `export const prerender=true\nexport default function I(){return <h1>Início</h1>}\n`,
  'contador.tsx': rt('h,signal') + `export default function C(){const n=signal(0);return <main><h1>Contador</h1><button onClick={()=>n.set(n.get()+1)}>{n}</button></main>}\n`,
  'posts/[slug].server.tsx': rt('h,type ServerProps') + `export const generateStaticParams=()=>[{slug:'olá'},{slug:'dois'}]\nexport default function P({params}:ServerProps<{slug:string}>){return <h1>Post {params.slug}</h1>}\n`,
  'dados.json/route.server.ts': `export const prerender=true\nexport const GET=()=>Response.json({ok:true})\n`,
}))
  await put('src/pages/' + path, text)
await mkdir(join(app, 'out'))
await writeFile(join(app, 'out/meu.txt'), 'meu')
result = build({}, '--export')
assert.match(result.stdout + result.stderr, /já existe/)
assert.equal(await readFile(join(app, 'out/meu.txt'), 'utf8'), 'meu')
result = build({}, '--export', 'site')
assert.equal(result.status, 0, result.stdout + result.stderr)
assert.equal(build({}, '--export', 'site').status, 0, 'its own folder is replaced')
const file = (name) => readFile(join(app, 'site', name))
assert.equal(String(await file('dados.json')), '{"ok":true}')
assert.match(String(await file('404.html')), /Nada aqui/)
assert.match(String(await file('index.html')), /http-equiv="Content-Security-Policy"/)
const host = createServer(async (req, res) => {
  const path = decodeURIComponent(req.url.split('?')[0]).slice(1) || 'index'
  for (const name of [path, path + '.html']) {
    const body = await file(name).catch(() => undefined)
    if (!body) continue
    const type = { js: 'text/javascript', css: 'text/css', html: 'text/html', json: 'application/json' }[name.split('.').at(-1)]
    return res.writeHead(200, { 'Content-Type': type ?? 'text/plain' }).end(body)
  }
  res.writeHead(404, { 'Content-Type': 'text/html' }).end(await file('404.html'))
})
host.listen(0, '127.0.0.1')
await once(host, 'listening')
const browser = await launchBrowser()
try {
  const page = await browser.newPage()
  const errors = []
  page.on('pageerror', (error) => errors.push(error.message))
  page.on('response', (answer) => answer.status() >= 400 && !answer.url().endsWith('/favicon.ico') && errors.push(answer.url()))
  page.on('console', (message) => message.type() === 'error' && !/status of 404/.test(message.text()) && errors.push(message.text()))
  await page.goto('http://127.0.0.1:' + host.address().port + '/')
  await page.evaluate(() => (globalThis.same = true))
  await page.click('text=Post')
  await page.waitForSelector('text=Post olá')
  await page.click('text=Contador')
  await page.click('main button')
  await page.waitForFunction(() => document.querySelector('main button').textContent === '1')
  assert(await page.evaluate(() => globalThis.same), 'navigation without a new document')
  assert.deepEqual(errors, [])
} finally {
  await browser.close()
  host.close()
}

// What runs in the browser: hooks, templates, scripts, images and transitions.
await rm(join(app, 'src/pages'), { recursive: true })
const noise = Buffer.from(Array.from({ length: 800 * 400 * 3 }, (_, i) => (i * 7919) % 97 + (i % 2400) / 16))
await writeFile(join(app, 'public/foto.jpg'), await sharp(noise, { raw: { width: 800, height: 400, channels: 3 } }).jpeg().toBuffer())
for (const [path, text] of Object.entries({
  '_routes.server.ts': `export const viewTransitions=true\nexport const images={remote:['http://127.0.0.1:9/f/'],qualities:[75,40],formats:['image/avif','image/webp'],widths:[700,64,200,400]}\nexport const csp={'img-src':['https://img.example']}\n`,
  '_instrumentation.client.ts': `import type {NavigationStart,WebVital} from '@tessurix/runtime'
    const eventos:unknown[]=[];Object.assign(globalThis,{eventos,antes:!document.querySelector('[data-pronto]')})
    export const reportWebVitals=(v:WebVital)=>{eventos.push(v)}
    export const onNavigationStart:NavigationStart=(url,type)=>{eventos.push(type+' '+new URL(url).pathname);throw Error('do projeto')}\n`,
  '_layout.server.tsx': rt('h,Link,type LayoutProps') + `export default function L({children}:LayoutProps){return <div><nav><Link href="/">Início</Link> <Link href="/lista/a">A</Link> <Link href="/lista/b">B</Link></nav>{children}</div>}\n`,
  'direto.client.tsx': rt('h,signal') + `export default function D({nome}:{nome:string}){const n=signal(0);return <button onClick={()=>n.set(n.get()+1)}><svg width={20} height={20}><path d="M0 0h20v20z"/></svg>{nome} {n.bind(String)}</button>}\n`,
  'cedo/index.server.tsx': rt('h') + `import Direto from '../direto.client.js'\nexport default function C(){return <main><h1>Cedo</h1><Direto nome="um"/><Direto nome="dois"/></main>}\n`,
  'cliente.tsx': rt('h,signal') + `export default function P(){const n=signal(0);return <main><button onClick={()=>n.set(n.get()+1)}>página {n.bind(String)}</button></main>}\n`,
  'lista/_template.server.tsx': rt('h,type LayoutProps') + `import Campo from '../campo.client.js'\nexport default function T({children}:LayoutProps){return <section><Campo/>{children}</section>}\n`,
  'lista/[id].server.tsx': rt('h,Script,type ServerProps') + `export default function I({params}:ServerProps<{id:string}>){return <main><h1>Item {params.id}</h1><Script src="/preguicoso.js" strategy="lazyOnload" id="p"/></main>}\n`,
  'campo.client.tsx': rt('h,loadScript') + `export default function Campo(){return <p><input aria-label="Campo"/><button onClick={async()=>{await Promise.all([loadScript('/sob.js'),loadScript('/sob.js')]);document.title='sob '+Reflect.get(globalThis,'sob')}}>Carregar</button></p>}\n`,
  'busca.server.tsx': rt('h,Form,Link,type ServerProps') + `import BuscaReact from './buscareact.client.js'
    export default function B({query}:ServerProps){return <main style="height:3000px"><h1>Busca {query.toString()}</h1><div style="height:300px"></div>
    <Form action="/busca" id="rolar"><input name="q"/><input name="action" value="campo" type="hidden"/><button name="modo" value="lento">Ir</button></Form>
    <Form action="" id="parada" scroll={false} replace><input name="p"/><button>Ficar</button></Form>
    <Link href="/busca?l=1" scroll={false}>Parado</Link><BuscaReact/></main>}\n`,
  'index.server.tsx': rt('h,Image,Script') + `export default function I(){return <main><h1>Início</h1><Script src="/cedo.js" strategy="afterInteractive"/>
    <div style="position:relative;width:200px;height:100px"><Image fill src="/foto.jpg" alt="Foto" placeholder="blur" priority/></div>
    <Image src="http://127.0.0.1:9/f/a.jpg" alt="" width={10} height={10} quality={40}/>
    <Image src="fotos/b.jpg" alt="" width={90} height={10} quality={40} loader={({src,width,quality})=>'https://img.example/w_'+width+',q_'+quality+'/'+src}/></main>}\n`,
}))
  await put('src/pages/' + path, text)
await put('src/pages/buscareact.client.tsx', rt('h') + `import {reactComponent} from '@tessurix/react'\nimport {Busca} from '../buscareact.js'\nconst View=reactComponent(Busca)\nexport default function R(){return <View/>}\n`)
await put('src/buscareact.tsx', `/** @jsxRuntime automatic */\n/** @jsxImportSource react */\nimport Form from '@tessurix/react/form'\nexport function Busca(){return <Form action="/busca" id="react"><input name="r"/><button>React</button></Form>}\n`)
for (const name of ['cedo', 'preguicoso', 'sob']) await put('public/' + name + '.js', `globalThis.${name}=(globalThis.${name}??0)+1\n`)
result = build()
assert.equal(result.status, 0, result.stdout + result.stderr)
await serve('start', async (base) => {
  const get = (path, headers = {}) => fetch(base + path, { redirect: 'manual', headers })
  let res = await get('/lista/a/?x=1')
  assert.deepEqual([res.status, res.headers.get('location')], [308, '/lista/a?x=1'])
  assert.equal((await get('/nada/')).status, 404)
  assert.notEqual((await get('//evil.example/')).status, 308)
  const html = await (await get('/')).text()
  assert.match(html, /<script data-tx-script src="\/cedo\.js" async>/)
  assert.match(html, /image\?url=[^"]*&amp;q=40/)
  assert.match(html, /srcset="https:\/\/img\.example\/w_64,q_40\/fotos\/b\.jpg 64w, https:\/\/img\.example\/w_200,q_40\/fotos\/b\.jpg 200w"/i)
  assert.match(html, /\/_tessurix\/img\/64\/foto\.jpg\.webp 64w[^"]*\/_tessurix\/img\/700\/foto\.jpg\.webp 700w"/)
  assert.equal((await get('/_tessurix/image?url=' + encodeURIComponent('http://127.0.0.1:9/f/a.jpg') + '&w=320&q=40')).status, 400, 'only the widths of the project')
  const picture = '/_tessurix/img/700/foto.jpg.webp'
  res = await get(picture)
  assert.deepEqual([res.headers.get('content-type'), res.headers.get('vary')], ['image/webp', 'Accept'])
  const webp = (await res.arrayBuffer()).byteLength
  res = await get(picture, { accept: 'image/avif,image/webp' })
  assert.equal(res.headers.get('content-type'), 'image/avif')
  assert((await res.arrayBuffer()).byteLength < webp)
  const browser = await launchBrowser()
  try {
    const page = await browser.newPage()
    const errors = []
    page.on('pageerror', (error) => errors.push(error.message))
    page.on('console', (message) => /Content Security|Refused/.test(message.text()) && errors.push(message.text()))
    await page.goto(base + '/')
    const photo = page.locator('img[alt=Foto]')
    await page.waitForFunction(() => document.querySelector('img[alt=Foto]').complete && !document.querySelector('img[data-blur]'))
    assert.deepEqual(
      await photo.evaluate((el) => [el.offsetWidth, el.offsetHeight, el.style.background, getComputedStyle(el).objectFit]),
      [200, 100, '', 'cover'],
    )
    await page.evaluate(() => (globalThis.mesma = true))
    await page.click('text=A')
    await page.waitForSelector('text=Item a')
    await page.waitForFunction(() => globalThis.preguicoso === 1)
    await page.fill('input', 'texto')
    await page.click('text=Carregar')
    await page.waitForFunction(() => document.title === 'sob 1')
    let hold
    const held = new Promise((done) => (hold = done))
    await page.route('**/lista/b', async (route) => {
      await held
      await route.continue()
    })
    await page.click('nav >> text=B')
    assert.equal(await page.locator('a[data-pending]').textContent(), 'B')
    hold()
    await page.waitForSelector('text=Item b')
    await page.waitForFunction(() => !document.querySelector('a[data-pending]'))
    assert.equal(await page.inputValue('input'), '', 'a template starts again')
    await page.goBack()
    await page.waitForSelector('text=Item a')
    assert(await page.evaluate(() => globalThis.mesma && globalThis.preguicoso === 1), 'one document, one copy of the script')
    // The page ends when the tab is hidden.
    await page.evaluate(() => {
      Object.defineProperty(document, 'visibilityState', { value: 'hidden' })
      document.dispatchEvent(new Event('visibilitychange'))
    })
    const events = await page.evaluate(() => globalThis.eventos)
    assert.deepEqual(events.filter((e) => typeof e === 'string'), ['push /lista/a', 'push /lista/b', 'traverse /lista/a'])
    const names = events.filter((e) => e.navigationType === 'navigate').map((e) => e.name)
    for (const name of ['TTFB', 'FCP', 'LCP', 'CLS']) assert.equal(names.filter((n) => n === name).length, 1, name + ' ' + names)
    assert(events.filter((e) => e.name).every((e) => e.value >= 0 && e.rating))
    // Search forms open the page of the address without a new document.
    await page.goto(base + '/busca')
    await page.waitForFunction(() => performance.getEntriesByName('tessurix:boot').length)
    const title = (text) => page.waitForFunction((text) => document.querySelector('h1').textContent.replace(/\s+$/, '') === text, text)
    const state = () => page.evaluate(() => [location.search, scrollY, history.length - globalThis.inicio, !document.querySelector('[data-pending]')])
    await page.evaluate(() => { globalThis.inicio = history.length; scrollTo(0, 200) })
    await page.fill('#rolar [name=q]', 'a b&c')
    await page.evaluate(() => document.querySelector('#rolar button').click())
    await title('Busca q=a+b%26c&action=campo&modo=lento')
    await page.waitForFunction(() => scrollY === 0 && !document.querySelector('[data-pending]'))
    assert.deepEqual(await state(), ['?q=a+b%26c&action=campo&modo=lento', 0, 1, true])
    await page.evaluate(() => scrollTo(0, 150))
    await page.focus('#parada input')
    await page.keyboard.type('x')
    await page.keyboard.press('Enter')
    await title('Busca p=x')
    await page.waitForFunction(() => !document.querySelector('[data-pending]'))
    assert.deepEqual(await state(), ['?p=x', 150, 1, true])
    assert.deepEqual(await page.evaluate(() => [document.activeElement.name, document.activeElement.value]), ['p', 'x'])
    await page.evaluate(() => document.querySelector('main a').click())
    await title('Busca l=1')
    assert.deepEqual((await state()).slice(0, 3), ['?l=1', 150, 2])
    await page.fill('#react input', 'r')
    await page.click('#react button')
    await title('Busca r=r')
    assert.equal((await state())[2], 3)
    assert(await page.evaluate(() => globalThis.inicio > 0), 'one document')
    // A click made before the code arrives counts once, also on an icon.
    const early = await browser.newPage()
    await early.route(/_tessurix\/[a-f0-9]{24}\.js/, async (route) => {
      await new Promise((done) => setTimeout(done, 400))
      await route.continue()
    })
    await early.goto(base + '/cedo')
    await early.locator('svg').first().click()
    await early.click('button >> nth=1')
    await early.click('button >> nth=1')
    await early.waitForFunction(() => [...document.querySelectorAll('button')].map((b) => b.textContent.trim()).join() === 'um 1,dois 2')
    await early.goto(base + '/cliente')
    await early.click('button')
    await early.waitForSelector('text=página 1')
    // Without the code, a click does not get stuck.
    await early.route(/_tessurix\/[a-f0-9]{24}\.js/, (route) => route.abort())
    await early.goto(base + '/cedo')
    await early.evaluate(() => document.addEventListener('click', () => (globalThis.passou = true)))
    await early.click('button >> nth=0')
    await early.waitForFunction(() => globalThis.passou)
    assert.deepEqual(errors, [])
  } finally {
    await browser.close()
  }
})
await service.terminate()
await remove()
console.log('OK parity: redirects, rewrites, headers, after, drafts, 401 and 403, manifest and static export')
