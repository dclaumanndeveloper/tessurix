// Details of the API of the server: cookies, matcher, robots, videos of the sitemap, images as files, errors and prefetch.
import assert from 'node:assert/strict'
import { join } from 'node:path'
import sharp from 'sharp'
import { sizeOf } from './ssr/build-metadata.mjs'
import { compileRules } from './ssr/rules.mjs'
import { cookies } from './ssr/http.mjs'
import { installedApp, launchBrowser } from './tools/installed-app.mjs'

assert.equal(await compileRules({}), undefined)
{
  // Every attribute, and what is refused.
  const sent = []
  const jar = (header, secure) => cookies({ headers: { cookie: header } }, { appendHeader: (_, value) => sent.push(value) }, secure)
  const own = jar('a=1; b=dois%20; a=3', true)
  assert.deepEqual([own.getAll(), own.getAll('a'), own.has('b'), own.has('c'), String(own)], [[{ name: 'a', value: '1' }, { name: 'b', value: 'dois ' }], [{ name: 'a', value: '1' }], true, false, 'a=1; b=dois%20'])
  own.set({ name: 'c', value: 'x', domain: 'site.example', expires: new Date(Date.UTC(2100, 0, 1)), sameSite: 'none', partitioned: true, priority: 'high', httpOnly: false })
  own.set('d', '1', { sameSite: true, secure: false, path: '/a.b/ç'.replace('ç', '~') })
  own.set('e', '1', { sameSite: false, expires: 0 })
  own.delete('a', { path: '/x', domain: 'site.example' })
  own.delete({ name: 'b' })
  assert.deepEqual(sent, [
    'c=x; Path=/; Domain=site.example; SameSite=None; Secure; Partitioned; Priority=High; Expires=Fri, 01 Jan 2100 00:00:00 GMT',
    'd=1; Path=/a.b/~; SameSite=Strict; HttpOnly',
    'e=1; Path=/; Secure; HttpOnly; Expires=Thu, 01 Jan 1970 00:00:00 GMT',
    'a=; Path=/x; Domain=site.example; SameSite=Lax; Secure; HttpOnly; Max-Age=0',
    'b=; Path=/; SameSite=Lax; Secure; HttpOnly; Max-Age=0',
  ])
  assert.equal(String(own), 'c=x; d=1')
  const open = jar('', false)
  for (const [name, options] of [['a b', {}], ['a;b', {}], ['a', { path: '/x; Domain=y' }], ['a', { path: '/\n' }], ['a', { domain: 'x; Secure' }], ['a', { sameSite: 'outro' }], ['a', { sameSite: 'none' }], ['a', { partitioned: true }], ['a', { priority: 'x' }], ['a', { expires: new Date('x') }], ['a', { maxAge: 1.5 }]])
    assert.throws(() => open.set(name, '1', options), /Invalid cookie/, name + JSON.stringify(options))
}
const image = (width, height, format) => sharp({ create: { width, height, channels: 3, background: 'red' } })[format]().toBuffer()
const [png, jpeg, gif, wide] = await Promise.all([image(64, 48, 'png'), image(120, 63, 'jpeg'), image(30, 20, 'gif'), image(200, 100, 'png')])
const ico = Buffer.concat([Buffer.from([0, 0, 1, 0, 2, 0, 16, 16, 0, 0, 1, 0, 32, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 1, 0, 32, 0, 0, 0, 0, 0, 0, 0, 0, 0]), png])
assert.deepEqual([sizeOf(png, 'image/png'), sizeOf(jpeg, 'image/jpeg'), sizeOf(gif, 'image/gif'), sizeOf(ico, 'image/x-icon')], [{ width: 64, height: 48 }, { width: 120, height: 63 }, { width: 30, height: 20 }, { width: 256, height: 256 }])
assert.deepEqual(sizeOf(await sharp({ create: { width: 77, height: 33, channels: 3, background: 'red' } }).withMetadata().jpeg({ progressive: true }).toBuffer(), 'image/jpeg'), { width: 77, height: 33 })
for (const type of ['image/png', 'image/jpeg', 'image/gif', 'image/x-icon']) for (const data of [Buffer.alloc(0), Buffer.from('texto comum de mais de vinte bytes'), Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0, 0, 0, 0, 0, 0, 0, 0])]) assert.throws(() => sizeOf(data, type), /not a valid/)

const { app, put, build, serve, remove } = await installedApp('detalhes')
const rt = (names) => `import {${names}} from '@tessurix/runtime'\n`
const page = (name, more = '') => rt('h') + more + `export default function P(){return <h1>${name}</h1>}\n`
const shared = 'export const prerender=true\nexport const cdn=60\n'
const files = {
  '_routes.server.ts': rt('type Robots,type SitemapEntry') + `export const cacheComponents=true
    export const sitemap=():SitemapEntry[]=>[{path:'/blog',videos:[{title:'Um & dois',thumbnail_loc:'/capa.png',description:'Texto',duration:60,tag:['a','b'],family_friendly:true,publication_date:new Date(0),restriction:{relationship:'allow',content:'BR PT'},uploader:{info:'https://site.example/eu',content:'Eu'}}]}]
    const robots:Robots={rules:[{userAgent:'Googlebot',allow:'/',disallow:'/busca'},{userAgent:['Applebot','Bingbot'],disallow:['/'],crawlDelay:5,other:{'Request-Rate':'10/1m'}}],host:'site.example',sitemap:['/sitemap.xml','https://outro.example/mapa.xml']}
    export const site={origin:'https://site.example',disallow:['/fechado'],robots}\n`,
  '_middleware.server.ts': rt('type Matcher,type MiddlewareContext') + `export const matcher:(string|Matcher)[]=['/pasta/[id]','/regra/:resto*','/((?!api|blog|pasta|regra|com|sem|falha|quebra|$).*)',
      {source:'/com',has:[{type:'header',key:'x-chave',value:'ab.'},{type:'query',key:'q'}]},{source:'/sem',missing:[{type:'cookie',key:'sessao'}]},'/falha']
    export default function m(_:Request,{headers,path}:MiddlewareContext){if(path==='/falha')throw Error('no middleware');headers.set('x-passou',path)}\n`,
  '_instrumentation.server.ts': rt('type RequestErrorHandler') + `import {erros} from '../erros.server.js'
    export const onRequestError:RequestErrorHandler=(error,request)=>{const {headers,id,...rest}=request;erros.push({...rest,temId:id.length>0,agente:headers['user-agent'],mensagem:(error as Error).message})}\n`,
  '../erros.server.ts': `export const erros:object[]=[]\n`,
  'api/erros.server.ts': `import {erros} from '../../erros.server.js'\nexport const GET=()=>Response.json(erros.splice(0))\n`,
  'api/quebra.server.ts': `export const GET=()=>{throw Error('no handler')}\n`,
  'api/bolos.server.ts': rt('cookies') + `export const GET=()=>{const c=cookies();c.set({name:'novo',value:'1',priority:'low'});return Response.json([c.getAll(),c.has('x'),c.toString()])}\n`,
  'quebra/[id].server.tsx': rt('h,Form,defineAction,connection') + `export const instant=false
    export const actions={ir:defineAction({authorize:()=>true,parse:()=>null,run:()=>{throw Error('na ação')}})}
    export default async function P(){await connection();throw Error('na página')}\n`,
  'velha.server.tsx': rt('h,cache') + `let n=0\nconst ler=cache(async()=>{if(n++)throw Error('na atualização');return 'primeira'},{key:'velha',revalidate:1})
    export const instant=false\nexport default async function P(){return <p>{await ler()}</p>}\n`,
  'index.tsx': rt('h') + `export default function I(){return <h1>Início</h1>}\n`,
  'com.server.tsx': page('com', shared), 'sem.server.tsx': page('sem', shared), 'falha.server.tsx': page('falha'), 'outra.server.tsx': page('outra'),
  'pasta/[id].server.tsx': page('pasta', `export const generateStaticParams=()=>[{id:'1'}]\n`), 'regra/a/b.server.tsx': page('regra'),
  'blog/index.server.tsx': page('blog', shared),
  'blog/dentro/index.server.tsx': page('dentro', `export const metadata={openGraph:{images:['/do-codigo.png']}}\n`),
  'blog/perto/index.server.tsx': page('perto', `export const metadata={openGraph:{images:['/do-codigo.png']}}\n`),
}
for (const [path, text] of Object.entries(files)) await put('src/pages/' + path, text)
for (const [path, data] of Object.entries({ '_icon.svg': '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1 1"/>', '_apple-icon.png': png, '_opengraph-image.jpg': jpeg, '_opengraph-image.alt.txt': 'A "capa"\n', '_twitter-image.gif': gif, 'blog/_icon1.png': png, 'blog/_icon2.ico': ico, 'blog/_opengraph-image.png': wide, 'blog/perto/_opengraph-image.png': png }))
  await put('src/pages/' + path, data)
const built = build()
assert.equal(built.status, 0, built.stdout + built.stderr)
await serve('start', async (base, log) => {
  const get = (path, init) => fetch(base + path, { redirect: 'manual', ...init })
  const text = async (path, init) => (await get(path, init)).text()
  // matcher: the pattern of the folders, the one of the rules, and conditions.
  const passed = async (path, headers) => (await get(path, { headers })).headers.has('x-passou')
  assert.deepEqual(await Promise.all([
    passed('/pasta/1'), passed('/regra/a/b'), passed('/outra'), passed('/'), passed('/blog'), passed('/api/bolos'),
    passed('/com'), passed('/com?q=1'), passed('/com?q=1', { 'x-chave': 'abc' }), passed('/com', { 'x-chave': 'abc' }), passed('/com?q=1', { 'x-chave': 'abcd' }),
    passed('/sem'), passed('/sem', { cookie: 'sessao=1' }),
  ]), [true, true, true, false, false, false, false, false, true, false, false, true, false], log())
  // A page that only some requests take through it is never shared by a CDN.
  for (const path of ['/com', '/sem']) assert.doesNotMatch((await get(path)).headers.get('cache-control') ?? '', /s-maxage/, path)
  assert.match((await get('/blog')).headers.get('cache-control'), /s-maxage/)
  const bolos = await get('/api/bolos', { headers: { cookie: 'x=a%20b' } })
  assert.equal(bolos.headers.get('set-cookie'), 'novo=1; Path=/; SameSite=Lax; HttpOnly; Priority=Low')
  assert.deepEqual(await bolos.json(), [[{ name: 'x', value: 'a b' }, { name: 'novo', value: '1' }], true, 'x=a%20b; novo=1'])

  const shut = ['/login', '/conta', '/api', '/_actions', '/fechado'].map((path) => 'Disallow: ' + path + '\n').join('')
  const bot = (name) => `User-agent: ${name}\nDisallow: /\n${shut}Crawl-delay: 5\nRequest-Rate: 10/1m\n`
  assert.equal(await text('/robots.txt'), `User-agent: *\n${shut}\nUser-agent: Googlebot\nAllow: /\nDisallow: /busca\n${shut}\n${bot('Applebot')}\n${bot('Bingbot')}Host: site.example\nSitemap: https://site.example/sitemap.xml\nSitemap: https://outro.example/mapa.xml\n`)
  const map = await text('/sitemap.xml')
  assert.match(map, /xmlns:video="http:\/\/www\.google\.com\/schemas\/sitemap-video\/1\.1"/)
  assert(map.includes('<video:video><video:title>Um &amp; dois</video:title><video:thumbnail_loc>https://site.example/capa.png</video:thumbnail_loc><video:description>Texto</video:description><video:duration>60</video:duration><video:publication_date>1970-01-01T00:00:00.000Z</video:publication_date><video:family_friendly>yes</video:family_friendly><video:restriction relationship="allow">BR PT</video:restriction><video:uploader info="https://site.example/eu">Eu</video:uploader><video:tag>a</video:tag><video:tag>b</video:tag></video:video>'), map)

  // Images that are files of src/pages.
  const head = async (path) => (await text(path)).split('</head>')[0].replaceAll('data-tx-head ', '')
  const [home, blog, inner, near] = await Promise.all(['/outra', '/blog', '/blog/dentro', '/blog/perto'].map(head))
  const og = (html) => [...html.matchAll(/property="(og:image[^"]*)" content="([^"]*)"/g)].map(([, name, value]) => name.slice(8) + '=' + value.replace(/[a-f0-9]{24}/, 'X'))
  assert.match(home, /<link rel="icon" type="image\/svg\+xml" sizes="any" href="\/_tessurix\/icon\/[a-f0-9]{24}\.svg">/)
  assert.match(home, /<link rel="apple-touch-icon" type="image\/png" sizes="64x48"/)
  assert.deepEqual(og(home).sort(), [':alt=A &quot;capa&quot;', ':height=63', ':type=image/jpeg', ':width=120', '=https://site.example/_tessurix/icon/X.jpg'], home)
  assert.match(home, /name="twitter:image" content="https:\/\/site\.example\/_tessurix\/icon\/[a-f0-9]{24}\.gif"/)
  assert.deepEqual([...blog.matchAll(/rel="icon" type="([^"]+)" sizes="([^"]+)"/g)].map(([, type, sizes]) => type + ' ' + sizes), ['image/png 64x48', 'image/x-icon 256x256'])
  assert.match(blog, /rel="apple-touch-icon"/)
  assert(og(blog).includes(':width=200') && !og(blog).some((line) => line.startsWith(':alt')))
  assert(og(inner).includes('=https://site.example/do-codigo.png'), 'metadata of a page wins over the file of a folder above')
  assert(og(near).includes(':width=64'), 'and the file beside the page wins over metadata')
  const file = await get(/property="og:image" content="https:\/\/site\.example([^"]+)"/.exec(home)[1])
  assert.deepEqual([file.status, file.headers.get('content-type'), Buffer.from(await file.arrayBuffer()).equals(jpeg)], [200, 'image/jpeg', true])

  // onRequestError: what was running.
  const agent = { 'user-agent': 'teste' }
  await get('/quebra/7?q=1', { headers: agent })
  await get('/api/quebra', { headers: agent })
  await get('/falha', { headers: agent })
  await get('/quebra/7?_action=ir', { method: 'POST', body: new URLSearchParams({ a: '1' }), headers: { ...agent, origin: base } })
  await text('/velha')
  await new Promise((resolve) => setTimeout(resolve, 1200))
  assert.match(await text('/velha'), /primeira/)
  await new Promise((resolve) => setTimeout(resolve, 200))
  const errors = JSON.parse(await text('/api/erros'))
  assert.deepEqual(errors, [
    { method: 'GET', route: '/quebra/:id', path: '/quebra/7?q=1', type: 'render', temId: true, agente: 'teste', mensagem: 'na página' },
    { method: 'GET', route: '/api/quebra', path: '/api/quebra', type: 'route', temId: true, agente: 'teste', mensagem: 'no handler' },
    { method: 'GET', route: '/falha', path: '/falha', type: 'middleware', temId: true, agente: 'teste', mensagem: 'no middleware' },
    { method: 'POST', route: '/quebra/:id', path: '/quebra/7?_action=ir', type: 'action', temId: true, agente: 'teste', mensagem: 'na ação' },
    { method: 'GET', route: 'cache("velha")', path: '', type: 'render', revalidate: 'stale', temId: false, mensagem: 'na atualização' },
  ], log())
})

// prefetch() with its depths, and onInvalidate.
await put('src/pages/alvo.server.tsx', rt('h,Defer,cookies,navigation,privateCache') + `const nome=privateCache(async()=>cookies().get('nome'),{stale:60})\nexport default function P(){return <main><h1 id="alvo">Alvo</h1><Defer fallback={<i>.</i>}>{async()=><p id="nome">{await nome()}</p>}</Defer><Defer fallback={<i>.</i>}>{async()=>{await navigation();return <p id="cara" title={await nome()}>cara</p>}}</Defer></main>}\n`)
await put('src/pages/botoes.client.tsx', rt('h,navigate,prefetch') + `export default function B(){return <div>{(['shell','full','navigation'] as const).map(kind=><button id={kind} onClick={()=>prefetch('/alvo?k='+kind as '/alvo',{kind,onInvalidate:()=>{document.body.dataset.velho=(document.body.dataset.velho??'')+kind+' '}})}>{kind}</button>)}<button id="muda" onClick={()=>document.dispatchEvent(new Event('tessurix:changed'))}>muda</button><button id="vai" onClick={()=>navigate('/alvo')}>vai</button></div>}\n`)
await put('src/pages/partida.server.tsx', rt('h,Link') + `import B from './botoes.client.js'\nexport default function P(){return <main><B/><Link id="fundo" href="/alvo?k=link" prefetch="navigation">ir</Link></main>}\n`)
const again = build()
assert.equal(again.status, 0, again.stdout + again.stderr)
await serve('start', async (base) => {
  const browser = await launchBrowser()
  const context = await browser.newContext()
  await context.addCookies([{ name: 'nome', value: 'Ana', url: base }])
  const view = await context.newPage()
  // A copy of what each prefetch() brought.
  await view.addInitScript(() => {
    const own = window.fetch
    window.seen = {}
    window.fetch = async (url, init) => {
      const response = await own(url, init)
      const { searchParams, pathname } = new URL(url, location.href)
      if (pathname === '/alvo' && init?.headers?.['X-Tessurix-Prefetch']) response.clone().text().then((body) => (window.seen[searchParams.get('k')] = ['id=\\"alvo\\"', 'Ana', '>cara<'].map((part) => body.includes(part) || body.includes(part.replaceAll('\\', '')))))
      return response
    }
  })
  const brought = async (kind) => (await view.waitForFunction((kind) => window.seen[kind], kind)).jsonValue()
  await view.goto(base + '/partida')
  assert.deepEqual(await brought('link'), [true, true, true])
  for (const [kind, parts] of Object.entries({ shell: [true, false, false], full: [true, true, false], navigation: [true, true, true] })) {
    await view.click('#' + kind)
    assert.deepEqual(await brought(kind), parts, kind)
  }
  assert.equal(await view.evaluate(() => document.body.dataset.velho), undefined)
  // The function runs once.
  await view.click('#muda')
  await view.waitForFunction(() => document.body.dataset.velho === 'shell full navigation ')
  await view.click('#muda')
  assert.equal(await view.evaluate(() => document.body.dataset.velho), 'shell full navigation ')
  await browser.close()
})

// The code of an error, actions that redirect, and the values of each visit.
await put('src/pages/quebra/_error.server.tsx', rt('h,type ErrorProps') + `export default function E({errorId}:ErrorProps){return <main><h1>Falhou</h1><code>{errorId}</code></main>}\n`)
await put('src/pages/muda.server.tsx', rt('h,Form,Link,defineAction,redirect') + `export const actions={
    soma:defineAction({authorize:()=>true,parse:()=>null,run:()=>redirect('/outra')}),
    troca:defineAction({authorize:()=>true,parse:()=>null,run:(_,{redirect})=>redirect('/outra','replace')})}
  export default function P(){return <main><h1>Muda</h1><Link href="/longe">longe</Link><Form<typeof actions> action="soma"><button>soma</button></Form><Form<typeof actions> action="troca"><button>troca</button></Form></main>}\n`)
await put('src/pages/longe.server.tsx', page('longe'))
await put('src/pages/_instrumentation.client.ts', `import type {WebVital} from '@tessurix/runtime'\nconst medidas:WebVital[]=[];Object.assign(globalThis,{medidas})\nexport const reportWebVitals=(v:WebVital)=>{medidas.push(v)}\n`)
const last = build()
assert.equal(last.status, 0, last.stdout + last.stderr)
await serve('start', async (base) => {
  const failed = await fetch(base + '/quebra/1')
  const id = failed.headers.get('x-request-id')
  assert.deepEqual([failed.status, id.length > 20, (await failed.text()).includes('<code>' + id + '</code>')], [500, true, true])
  const browser = await launchBrowser()
  const view = await browser.newPage()
  const steps = async (name) => {
    await view.goto(base + '/muda')
    await view.waitForFunction(() => performance.getEntriesByName('tessurix:boot').length)
    const before = await view.evaluate(() => history.length)
    await view.getByRole('button', { name }).click()
    await view.waitForURL(base + '/outra')
    await view.getByRole('heading', { name: 'outra' }).waitFor()
    return (await view.evaluate(() => history.length)) - before
  }
  assert.deepEqual([await steps('soma'), await steps('troca')], [1, 0])
  await view.goto(base + '/muda')
  await view.waitForFunction(() => performance.getEntriesByName('tessurix:boot').length && performance.getEntriesByType('paint').length)
  await view.getByRole('link', { name: 'longe' }).click()
  await view.getByRole('heading', { name: 'longe' }).waitFor()
  const softly = await view.evaluate(() => PerformanceObserver.supportedEntryTypes.includes('soft-navigation'))
  if (softly) await view.waitForFunction(() => globalThis.medidas.some((item) => item.navigationType === 'soft-navigation' && item.name === 'FCP'))
  const hide = (state) =>
    view.evaluate((state) => {
      Object.defineProperty(document, 'visibilityState', { value: state, configurable: true })
      document.dispatchEvent(new Event('visibilitychange'))
    }, state)
  await hide('hidden')
  await hide('visible')
  await hide('hidden')
  const values = await view.evaluate(() => globalThis.medidas.map(({ entries, ...item }) => ({ ...item, entries: entries.length })))
  const of = (type) => values.filter((item) => item.navigationType === type)
  const first = of('navigate')
  assert.deepEqual([...new Set(first.map((item) => item.name))].sort().filter((name) => name !== 'INP'), ['CLS', 'FCP', 'LCP', 'TTFB'], JSON.stringify(values))
  assert(first.every((item) => item.navigationURL === base + '/muda' && item.navigationStartTime === 0 && item.delta === item.value), JSON.stringify(values))
  if (softly) {
    const second = of('soft-navigation')
    assert.deepEqual([...new Set(second.map((item) => item.name))].sort().filter((name) => name !== 'INP'), ['CLS', 'FCP', 'LCP', 'TTFB'], JSON.stringify(values))
    assert(second.every((item) => item.navigationURL === base + '/longe' && item.navigationStartTime > 0 && item.navigationInteractionId), JSON.stringify(values))
    assert(second.find((item) => item.name === 'LCP').attribution.target)
  }
  // Nothing changed after the first time, so nothing is told twice.
  assert.equal(new Set(values.map((item) => item.id)).size, values.length)
  await browser.close()
})

// What is wrong stops the build, with the name of the file.
for (const [path, data, reason] of [
  ['_icon.png', 'texto', /_icon\.png: not a valid png/],
  ['_twitter-image.svg', '<svg/>', /_twitter-image\.svg: use jpg, jpeg, png, gif/],
]) {
  await put('src/pages/errado/' + path, data)
  const { status, stdout, stderr } = build()
  assert.notEqual(status, 0)
  assert.match(stdout + stderr, reason)
  await import('node:fs/promises').then(({ rm }) => rm(join(app, 'src/pages/errado'), { recursive: true }))
}
await remove()
console.log('OK details: cookies, matcher, robots, sitemap videos, metadata images, onRequestError and prefetch')
