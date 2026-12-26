// The smaller functions and options of Next.js: connection, prepared and kept pages, images, protected values and settings.
import assert from 'node:assert/strict'
import { spawn, spawnSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import { once } from 'node:events'
import { X509Certificate } from 'node:crypto'
import { get as secureGet } from 'node:https'
import { cp, mkdtemp, readdir, readFile, rm } from 'node:fs/promises'
import { createServer } from 'node:http'
import { networkInterfaces, tmpdir } from 'node:os'
import { join } from 'node:path'
import { setTimeout as sleep } from 'node:timers/promises'
import sharp from 'sharp'
import { indicator } from './ssr/logging.mjs'
import { senders } from './ssr/origins.mjs'
import { createCertificate } from './tools/certificate.mjs'
import { installedApp, launchBrowser } from './tools/installed-app.mjs'

{
  const accept = senders(['https://proxy.example', 'https://*.loja.example', 'http://localhost:3000'])
  for (const [origin, expected] of [
    ['https://proxy.example', true],
    ['http://proxy.example', false],
    ['https://proxy.example.evil', false],
    ['https://a.loja.example', true],
    ['https://a.b.loja.example', true],
    ['https://loja.example', false],
    ['https://evil.example/.loja.example', false],
    ['http://localhost:3000', true],
    ['http://localhost:3001', false],
    ['null', false],
  ])
    assert.equal(accept(origin), expected, origin)
  for (const wrong of ['proxy.example', 'https://*.com', 'https://a.example/', '*', 'https://a.example/x', 7]) assert.throws(() => senders([wrong]), /allowedOrigins/, String(wrong))
}

{
  const { ca, cert } = createCertificate(['localhost', '127.0.0.1', '::1', '10.1.2.3', 'fd00::1:2'])
  const [root, own] = [new X509Certificate(ca), new X509Certificate(cert)]
  assert(root.ca && !own.ca && own.checkIssued(root) && own.verify(root.publicKey) && root.verify(root.publicKey))
  assert(own.checkHost('localhost') && own.checkIP('127.0.0.1') && own.checkIP('::1') && own.checkIP('10.1.2.3') && own.checkIP('fd00::1:2'))
  assert(!own.checkHost('evil.example') && !own.checkIP('10.1.2.4'))
  assert(Date.parse(own.validTo) - Date.parse(own.validFrom) < 825 * 86400000)
  assert.deepEqual([indicator(), indicator(false), indicator({ position: 'top-left' })], ['bottom-left', false, 'top-left'])
  for (const wrong of [true, 'top-left', { position: 'meio' }, { lado: 1 }]) assert.throws(() => indicator(wrong), /devIndicators/)
}
const rt = (names) => `import {${names}} from '@tessurix/runtime'\n`
const jsx = '/** @jsxRuntime automatic */\n/** @jsxImportSource react */\n'
const { app, cli, put, build, serve, remove } = await installedApp('extras', {
  '@tessurix/react': '', react: '^19', 'react-dom': '^19', '@types/react': '^19', '@types/react-dom': '^19', 'styled-components': '^6.7.0',
  // The types of styled-components use the ones of Node.
  '@types/node': JSON.parse(await readFile('package.json', 'utf8')).devDependencies['@types/node'],
})
await put('public/foto.png', await sharp({ create: { width: 900, height: 600, channels: 3, background: '#369' } }).png().toBuffer())
const pixel = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg=='
const settings = (extra = '') => `export const viewTransitions=true
  export const staleTimes={dynamic:30,static:60}
  export const expireTime=100
  export const allowedOrigins=['https://proxy.example']
  export const browserSourceMaps=true
  export const skipTrailingSlashRedirect=true
  export const maxDuration=60
  export const preferredRegion=['gru1','iad1']
  export const csp={'img-src':['data:']}
  export const logging={requests:{ignore:[/^\\/ignorada/]},fetches:true,browser:'warn'}
  ${extra}\n`
const pages = {
  '_routes.server.ts': settings(),
  '_layout.server.tsx': rt('h,Link,type LayoutProps') + `import Rede from './rede.client.js'\nimport Menu from './menu.client.js'
    export default function L({children}:LayoutProps){return <div><nav><Link href="/" prefetch="none">Início</Link> <Link href="/b" prefetch="none" transitionTypes={['frente','leve']}>B</Link> <Link href="/fixa" prefetch="none">Fixa</Link> <Link href="/c" prefetch="none" replace>C</Link> <Link href="/form" prefetch="none">Formulário</Link></nav><Rede/><Menu/>{children}</div>}\n`,
  'index.server.tsx': rt('h,Image,getImageProps') + `let n=0
    export default function I(){n++
      const {props}=getImageProps({src:'/foto.png',alt:'solta',width:900,height:600,quality:75})
      return <main><h1>Início {n}</h1>
        <Image src="/foto.png" alt="crua" width={90} height={60} unoptimized id="crua" decoding="sync" title="t"/>
        <Image src="/foto.png" alt="outra" width={90} height={60} overrideSrc="/antiga.png" preload/>
        <Image src="/foto.png" alt="borrada" width={90} height={60} placeholder="blur" blurDataURL="${pixel}"/>
        <picture><img {...props} class="solta"/></picture></main>}\n`,
  'b.server.tsx': rt('h') + `let n=0\nexport default function B(){n++;return <main><h1>B {n}</h1></main>}\n`,
  'c.server.tsx': rt('h') + `export default function C(){return <main><h1>C</h1></main>}\n`,
  'fixa.server.tsx': rt('h') + `export const prerender=true\nexport const cdn=60\nexport default function F(){return <main><h1>Fixa</h1></main>}\n`,
  'form.server.tsx': rt('h,Form,defineAction,type ServerProps') + `let total=0
    export const actions={somar:defineAction({authorize:()=>true,parse:(d:FormData)=>String(d.get('v')),run:()=>{total++}})}
    export default function F(_:ServerProps){return <main><h1>Total {total}</h1><Form action="somar"><input name="v"/><button>Enviar</button></Form></main>}\n`,
  'react.server.tsx': rt('h') + `import Estilo from './estilo.client.js'\nexport default function R(){return <main><h1>React</h1><Estilo/></main>}\n`,
  'segredo.server.tsx': rt('h,taintObjectReference,taintUniqueValue,type ServerProps') + `import Mostra from './mostra.client.js'
    const conta={nome:'Ana',chave:'k-123'}
    taintObjectReference('Não envie a conta inteira',conta)
    taintUniqueValue('Não envie a chave',conta,conta.chave)
    export default function S({query}:ServerProps){const q=query.get('q');return <main><h1>Segredo</h1><Mostra valor={q==='objeto'?conta:q==='chave'?{a:[conta.chave]}:q==='copia'?{...conta,chave:''}:conta.nome}/></main>}\n`,
  'fluxo.server.tsx': rt('h,notFound,unstable_rethrow') + `export default function F(){try{notFound()}catch(e){unstable_rethrow(e)}return <h1>não chega aqui</h1>}\n`,
  'api/busca.server.ts': `export const GET=async()=>{await fetch(process.env.FONTE!,{next:{revalidate:60}});return Response.json({ok:true})}\nexport const POST=()=>Response.json({ok:true})\n`,
  'ignorada.server.tsx': rt('h') + `export default function X(){return <h1>Ignorada</h1>}\n`,
}
await rm(join(app, 'src/pages/index.tsx'))
for (const [path, text] of Object.entries(pages)) await put('src/pages/' + path, text)
await put('src/pages/_instrumentation.client.ts', `import type {WebVital} from '@tessurix/runtime'\nconst medidas:WebVital[]=[];Object.assign(globalThis,{medidas})\nexport const reportWebVitals=(v:WebVital)=>{medidas.push(v)}\n`)
await put('src/pages/rede.client.tsx', rt('h,useOffline') + `export default function Rede(){const fora=useOffline();return <p id="rede">{fora.bind((v)=>v?'sem conexão':'conectado')}</p>}\n`)
await put('src/pages/menu.client.tsx', rt('h,Image,Link,navigate,prefetch') + `export default function Menu(){let fica=true;return <p>
  <Link href="/c" prefetch="none" onNavigate={(e)=>{Object.assign(globalThis,{destino:e.detail.url.pathname});if(fica)e.preventDefault();fica=false}}>Pergunta</Link>
  <Image src="/foto.png" alt="menu" width={9} height={6} unoptimized onLoad={(e)=>{Object.assign(globalThis,{carregou:(e.currentTarget as HTMLImageElement).alt})}}/>
  <Image src="/nada.png" alt="falta" width={9} height={6} unoptimized onError={()=>{Object.assign(globalThis,{falhou:true})}}/>
  <button onClick={()=>prefetch('/fixa')}>Preparar</button>
  <button onClick={()=>navigate('/b',{transitionTypes:['volta']})}>Ir para B</button>
  <button onClick={()=>console.warn('aviso da página',{a:1})}>Avisar</button></p>}\n`)
await put('src/pages/mostra.client.tsx', rt('h') + `export default function Mostra({valor}:{valor:unknown}){return <p>{JSON.stringify(valor)}</p>}\n`)
await put('src/registro.tsx', jsx + `import {useState,type ReactNode} from 'react'
import {useServerInsertedHTML} from '@tessurix/react/navigation'
import {ServerStyleSheet,StyleSheetManager} from 'styled-components'
export default function Registro({children}:{children:ReactNode}){
  const [folha]=useState(()=>new ServerStyleSheet())
  useServerInsertedHTML(()=>{const estilos=folha.getStyleElement();folha.instance.clearTag();return <>{estilos}</>})
  if(typeof window!=='undefined')return <>{children}</>
  return <StyleSheetManager sheet={folha.instance}>{children}</StyleSheetManager>}\n`)
await put('src/estilo.tsx', jsx + `import {useState} from 'react'
import styled from 'styled-components'
import Registro from './registro.js'
import {catchError,type ErrorInfo} from '@tessurix/react/error'
import {useOffline,useRouter} from '@tessurix/react/navigation'
import Link from '@tessurix/react/link'
import Image,{getImageProps} from '@tessurix/react/image'
const Caixa=styled.div<{$alta:boolean}>\`color:rgb(1, 2, 3);height:\${(p)=>p.$alta?'50px':'20px'}\`
const Limite=catchError(({titulo}:{titulo:string},{error,reset}:ErrorInfo)=><p role="alert">{titulo}: {(error as Error).message} <button onClick={reset}>De novo</button></p>)
let quebrado=true
function Quebra(){const [ligado,ligar]=useState(false);if(ligado&&quebrado){throw Error('caiu')}return <button onClick={()=>ligar(true)}>Quebrar</button>}
export function Estilo(){const [alta,mudar]=useState(false);const fora=useOffline();const router=useRouter()
  const {props}=getImageProps({src:'/foto.png',alt:'props',width:900,height:600})
  return <Registro><Caixa id="caixa" $alta={alta}>{fora?'fora':'dentro'}</Caixa><button onClick={()=>mudar(!alta)}>Altura</button>
  <Limite titulo="Falhou"><Quebra/></Limite><button onClick={()=>{quebrado=false}}>Consertar</button>
  <button onClick={()=>router.prefetch('/fixa')}>Preparar React</button>
  <Link href="/c" onNavigate={(e)=>{e.preventDefault();document.title='ficou'}}>Fica</Link>
  <Image src="/foto.png" alt="React" width={9} height={6} unoptimized id="ri" onLoad={()=>{Object.assign(globalThis,{react:true})}}/><img {...props} id="rp"/></Registro>}\n`)
await put('src/pages/estilo.client.tsx', rt('h') + `import {reactComponent} from '@tessurix/react'\nimport {Estilo} from '../estilo.js'\nconst V=reactComponent(Estilo)\nexport default function E(){return <V/>}\n`)

for (const [line, message] of [
  ['export const staleTimes={dinamico:1}', /staleTimes/],
  ["export const preferredRegion='São Paulo'", /preferredRegion/],
]) {
  const name = /const (\w+)/.exec(line)[1]
  await put('src/pages/_routes.server.ts', settings().split('\n').filter((text) => !text.includes('const ' + name + '=')).join('\n') + line + '\n')
  const wrong = build()
  assert.notEqual(wrong.status, 0)
  assert.match(wrong.stdout + wrong.stderr, message)
}
await put('src/pages/_routes.server.ts', settings())
let result = build()
assert.equal(result.status, 0, result.stdout + result.stderr)

const browser = await launchBrowser()
const watched = async (context, problems) => {
  const page = await context.newPage()
  page.on('pageerror', (error) => problems.push(error.message))
  page.on('console', (message) => /Content Security|Refused|hydrat/i.test(message.text()) && problems.push(message.text()))
  return page
}
const heading = (page, text) => page.waitForFunction((text) => document.querySelector('h1')?.textContent.trim() === text, text)
const ready = (page) => page.waitForFunction(() => performance.getEntriesByName('tessurix:boot').length)
try {
  await serve('start', async (base, log) => {
    const get = (path, init) => fetch(base + path, { redirect: 'manual', ...init })
    const text = async (path) => (await get(path)).text()
    const home = await text('/')
    const tag = (alt) => new RegExp('<img [^>]*alt="' + alt + '"[^>]*>').exec(home)[0]
    assert.match(tag('crua'), /src="\/foto\.png"/)
    assert.match(tag('crua'), /decoding="sync"/)
    assert.match(tag('crua'), /id="crua"/)
    assert.doesNotMatch(tag('crua'), /srcset|sizes/)
    assert.match(tag('outra'), /srcset="[^"]*\/_tessurix\/img\//)
    assert.match(tag('outra'), /src="\/antiga\.png"/)
    assert.match(tag('outra'), /loading="eager"/)
    assert.match(tag('borrada'), /data:image\/png;base64/)
    assert.match(tag('solta'), /srcset="[^"]*\/_tessurix\/img\/640[^"]* 640w/)
    // The addresses with and without the slash answer without a redirect.
    assert.deepEqual([(await get('/b/')).status, (await get('/b')).status, (await get('/nada/')).status], [200, 200, 404])
    assert.match((await get('/fixa')).headers.get('cache-control'), /s-maxage=60, stale-while-revalidate=40$/)
    assert.equal((await get('/fluxo')).status, 404)
    // Tainted values stop the page. Fields and copies do not.
    assert.equal((await get('/segredo')).status, 200)
    assert.equal((await get('/segredo?q=copia')).status, 200)
    assert.equal((await get('/segredo?q=objeto')).status, 500)
    assert.equal((await get('/segredo?q=chave')).status, 500)
    assert.match(log(), /Não envie a conta inteira/)
    assert.match(log(), /Não envie a chave/)
    // Forms and handlers that arrive through a known proxy.
    const send = (origin, path = '/form?_action=somar') => get(path, { method: 'POST', headers: { origin }, body: new URLSearchParams({ v: '1' }) }).then((res) => res.status)
    assert.deepEqual([await send(base), await send('https://proxy.example'), await send('https://outro.example')], [303, 303, 403])
    assert.deepEqual([await send('https://proxy.example', '/api/busca'), await send('https://outro.example', '/api/busca')], [200, 403])
    // Source maps of the browser.
    const island = '/_tessurix/' + /data-tx-island="([a-f0-9]{24})"/.exec(await text('/react'))[1] + '.js'
    const map = /sourceMappingURL=(\S+)/.exec(await text(island))[1]
    const answer = await get('/_tessurix/' + map)
    assert.match(answer.headers.get('content-type'), /application\/json/)
    assert((await answer.json()).sources.some((name) => /src\/.*\.tsx?$/.test(name)))
    // CSS written in JavaScript arrives with the page, and the policy accepts only it.
    const react = await get('/react')
    const [, css] = /<style data-tx-style="" data-styled[^>]*>([^<]*)<\/style>/.exec(await react.text())
    assert.match(css, /color:\s?rgb\(1, 2, 3\)/)
    const policy = react.headers.get('content-security-policy')
    assert(policy.includes("'sha256-" + createHash('sha256').update(css).digest('base64') + "'"))
    assert.doesNotMatch(policy, /style-src [^;]*unsafe-inline/)

    const problems = []
    const context = await browser.newContext()
    const page = await watched(context, problems)
    // Without JavaScript the color is already there.
    const plain = await (await browser.newContext({ javaScriptEnabled: false })).newPage()
    await plain.goto(base + '/react')
    assert.equal(await plain.locator('#caixa').evaluate((el) => getComputedStyle(el).color), 'rgb(1, 2, 3)')
    const style = () => page.locator('#caixa').evaluate((el) => [getComputedStyle(el).color, getComputedStyle(el).height])
    await page.goto(base + '/react')
    await ready(page)
    assert.deepEqual(await style(), ['rgb(1, 2, 3)', '20px'])
    await page.getByRole('button', { name: 'Altura' }).click()
    await page.waitForFunction(() => document.querySelector('#caixa').offsetHeight === 50)
    assert.deepEqual(
      await page.evaluate(() => [document.querySelector('#ri').getAttribute('src'), document.querySelector('#ri').srcset, /640w/.test(document.querySelector('#rp').srcset)]),
      ['/foto.png', '', true],
    )
    // An error inside React: the fallback has the error, and the children come back.
    await page.getByRole('button', { name: 'Quebrar' }).click()
    await page.getByRole('alert').filter({ hasText: 'Falhou: caiu' }).waitFor()
    await page.getByRole('button', { name: 'Consertar' }).click()
    await page.getByRole('button', { name: 'De novo' }).click()
    await page.getByRole('button', { name: 'Quebrar' }).waitFor()
    problems.length = 0
    await page.getByRole('link', { name: 'Fica' }).click()
    await page.waitForFunction(() => document.title === 'ficou' && location.pathname === '/react')
    // prefetch() of both, only once for the same page.
    const asked = []
    page.on('request', (request) => asked.push(new URL(request.url()).pathname))
    const count = (path) => asked.filter((item) => item === path).length
    const prepared = page.waitForResponse((res) => res.url().endsWith('/fixa'))
    await page.getByRole('button', { name: 'Preparar React' }).click()
    await prepared
    await page.getByRole('link', { name: 'Fixa' }).click()
    await heading(page, 'Fixa')
    assert.equal(count('/fixa'), 1)
    // Images that were ready before the code arrived.
    const slow = await context.newPage()
    await slow.route(/_tessurix\/[\w-]+\.js/, async (route) => {
      await sleep(600)
      await route.continue()
    })
    await slow.goto(base + '/react')
    await slow.waitForFunction(() => globalThis.carregou === 'menu' && globalThis.falhou && globalThis.react)
    await slow.close()
    // Kept pages: the same visit within the time, and always when going back.
    await page.getByRole('link', { name: 'B', exact: true }).click()
    await page.waitForFunction(() => /^B \d/.test(document.querySelector('h1').textContent))
    const shown = await page.locator('h1').textContent()
    await page.getByRole('link', { name: 'Fixa' }).click()
    await heading(page, 'Fixa')
    await page.goBack()
    await heading(page, shown)
    await page.goForward()
    await heading(page, 'Fixa')
    await page.getByRole('link', { name: 'B', exact: true }).click()
    await heading(page, shown)
    assert.deepEqual([count('/fixa'), count('/b')], [1, 1])
    // CSS of a page that arrives by navigation.
    await page.goto(base + '/')
    await ready(page)
    await page.evaluate(() => history.pushState({}, '', '/'))
    await page.evaluate(() => {
      const link = document.createElement('a')
      link.href = '/react'
      link.textContent = 'Abrir React'
      document.querySelector('nav').append(link)
    })
    await page.getByRole('link', { name: 'Abrir React' }).click()
    await heading(page, 'React')
    await page.waitForFunction(() => getComputedStyle(document.querySelector('#caixa')).color === 'rgb(1, 2, 3)')
    // onNavigate decides, and does not run for a new tab.
    await page.getByRole('link', { name: 'Pergunta' }).click()
    await page.waitForFunction(() => globalThis.destino === '/c')
    assert.equal(new URL(page.url()).pathname, '/react')
    await page.getByRole('link', { name: 'Pergunta' }).click()
    await heading(page, 'C')
    // replace, and the names of the transition.
    const size = await page.evaluate(() => history.length)
    await page.getByRole('link', { name: 'C', exact: true }).click()
    await page.waitForFunction(() => !document.querySelector('[data-pending]'))
    assert.equal(await page.evaluate(() => history.length), size)
    await page.evaluate(() => {
      const original = document.startViewTransition.bind(document)
      globalThis.tipos = []
      document.startViewTransition = (options) => {
        globalThis.tipos.push([...(options.types ?? [])].join())
        return original(options)
      }
    })
    await page.getByRole('link', { name: 'B', exact: true }).click()
    await page.waitForFunction(() => /^B/.test(document.querySelector('h1').textContent))
    await page.getByRole('link', { name: 'Início' }).click()
    await page.waitForFunction(() => /^Início/.test(document.querySelector('h1').textContent))
    await page.getByRole('button', { name: 'Ir para B' }).click()
    await page.waitForFunction(() => /^B/.test(document.querySelector('h1').textContent))
    assert.deepEqual(await page.evaluate(() => globalThis.tipos), ['frente,leve', '', 'volta'])
    // Without a connection the page stays, says so, and what was asked arrives when it returns.
    await page.goto(base + '/form')
    await ready(page)
    await page.evaluate(() => (globalThis.mesma = true))
    const before = Number(/\d+/.exec(await page.locator('h1').textContent())[0])
    await context.setOffline(true)
    await page.waitForFunction(() => document.querySelector('#rede').textContent === 'sem conexão' && document.documentElement.hasAttribute('data-offline'))
    await page.fill('[name=v]', 'x')
    await page.getByRole('button', { name: 'Enviar' }).click()
    await sleep(400)
    assert.equal(await page.inputValue('[name=v]'), 'x')
    await context.setOffline(false)
    await heading(page, 'Total ' + (before + 1))
    await page.waitForFunction(() => document.querySelector('#rede').textContent === 'conectado' && !document.documentElement.hasAttribute('data-offline'))
    await context.setOffline(true)
    await page.waitForFunction(() => document.querySelector('#rede').textContent === 'sem conexão')
    await page.getByRole('link', { name: 'C', exact: true }).click()
    await sleep(400)
    assert.equal(await page.locator('h1').textContent(), 'Total ' + (before + 1))
    await context.setOffline(false)
    await heading(page, 'C')
    assert(await page.evaluate(() => globalThis.mesma), 'one document')
    // The cause of each value.
    await page.goto(base + '/')
    await ready(page)
    await page.waitForFunction(() => performance.getEntriesByType('paint').length)
    await page.getByRole('button', { name: 'Preparar', exact: true }).click()
    await page.waitForFunction(() => globalThis.medidas.some((item) => item.name === 'LCP'))
    const largest = await page.evaluate(() => globalThis.medidas.find((item) => item.name === 'LCP'))
    assert.equal(typeof largest.attribution.target, 'string')
    assert.deepEqual(problems, [])
  })

  // Google: no inline code, and nothing before the page is ready.
  for (const [path, text] of Object.entries({
    '_routes.server.ts': settings().replace("'img-src':['data:']", "'script-src':['https://www.googletagmanager.com'],'frame-src':['https://www.google.com','https://www.youtube-nocookie.com'],'img-src':['data:','https://i.ytimg.com']"),
    'google/_layout.server.tsx': rt('h,GoogleAnalytics,type LayoutProps') + `export default function L({children}:LayoutProps){return <section><GoogleAnalytics gaId="G-ABC" debugMode/>{children}</section>}\n`,
    'google/index.server.tsx': rt('h,Link,GoogleMapsEmbed,YouTubeEmbed') + `import Envia from '../envia.client.js'
      export default function G(){return <main><h1>Google</h1><Envia/><Link href="/google/gtm">GTM</Link>
      <GoogleMapsEmbed apiKey="chave&x" mode="place" q="Brooklyn+Bridge,New+York,NY" width="100%" height={200}/>
      <YouTubeEmbed videoid="ogfYd705cRs" height={180} params="controls=0&start=10" playlabel="Ver vídeo"/></main>}\n`,
    'google/gtm.server.tsx': rt('h,GoogleTagManager') + `export default function T(){return <main><h1>Etiquetas</h1><GoogleTagManager gtmId="GTM-X" dataLayerName="fila" dataLayer={{perfil:'</script>'}} auth="a&b" preview="p"/></main>}\n`,
    'envia.client.tsx': rt('h,sendGAEvent,sendGTMEvent') + `export default function E(){return <p><button onClick={()=>sendGAEvent('event','comprou',{value:1})}>GA</button><button onClick={()=>sendGTMEvent({event:'viu'})}>Evento</button></p>}\n`,
  })) await put('src/pages/' + path, text)
  result = build()
  assert.equal(result.status, 0, result.stdout + result.stderr)
  await serve('start', async (base) => {
    const page = await browser.newPage()
    const problems = []
    const asked = []
    page.on('pageerror', (error) => problems.push(error.message))
    page.on('console', (message) => /Content Security|Refused/.test(message.text()) && problems.push(message.text()))
    await page.route(/googletagmanager|google\.com|ytimg|youtube/, (route) => {
      asked.push(route.request().url())
      return route.fulfill({ contentType: /googletagmanager/.test(route.request().url()) ? 'text/javascript' : 'text/html', body: '' })
    })
    await page.goto(base + '/google')
    await ready(page)
    await page.getByRole('button', { name: 'GA' }).click()
    const queue = () => page.evaluate(() => globalThis.dataLayer.map((item) => [Object.prototype.toString.call(item), item[0], item[1] instanceof Date || item[1], item[2]]))
    assert.deepEqual(await queue(), [['[object Arguments]', 'js', true, undefined], ['[object Arguments]', 'config', 'G-ABC', { debug_mode: true }], ['[object Arguments]', 'event', 'comprou', { value: 1 }]].map((row) => row.map((item) => item ?? undefined)))
    await page.waitForFunction(() => document.querySelector('script[src="https://www.googletagmanager.com/gtag/js?id=G-ABC"]'))
    const map = new URL(await page.locator('iframe[title="Google Maps"]').getAttribute('src'))
    assert.deepEqual([map.pathname, map.searchParams.get('key'), map.searchParams.get('q')], ['/maps/embed/v1/place', 'chave&x', 'Brooklyn Bridge,New York,NY'])
    const video = page.getByRole('link', { name: 'Ver vídeo' })
    assert.equal(await video.getAttribute('href'), 'https://www.youtube.com/watch?v=ogfYd705cRs')
    assert(!asked.some((url) => /youtube-nocookie/.test(url)), 'the player waits for the click')
    const size = await video.boundingBox()
    await video.click()
    const player = page.locator('iframe[title="Ver vídeo"]')
    assert.equal(await player.getAttribute('src'), 'https://www.youtube-nocookie.com/embed/ogfYd705cRs?controls=0&start=10&autoplay=1')
    const after = await player.boundingBox()
    assert.deepEqual([after.width, after.height], [size.width, size.height], 'nothing moves')
    assert.deepEqual([size.width, size.height], [320, 180])
    await page.getByRole('link', { name: 'GTM' }).click()
    await page.getByRole('heading', { name: 'Etiquetas' }).waitFor()
    await page.waitForFunction(() => [...document.scripts].some((el) => el.src === 'https://www.googletagmanager.com/gtm.js?id=GTM-X&l=fila&gtm_auth=a%26b&gtm_preview=p&gtm_cookies_win=x'))
    assert.deepEqual(await page.evaluate(() => globalThis.fila.map((item) => item.event ?? item.perfil)), ['</script>', 'gtm.js'])
    assert.equal((await queue()).length, 3, 'the layout stays, so the configuration does not repeat')
    assert.deepEqual(problems, [])
  })

  // Another folder for the builds. The ones that hold the project are refused.
  const manifest = await readFile(join(app, 'package.json'), 'utf8')
  const folder = (distDir) => put('package.json', JSON.stringify({ ...JSON.parse(manifest), tessurix: { ...JSON.parse(manifest).tessurix, distDir } }))
  for (const wrong of ['.', '..', '../fora', 'src', 'public/site', 'dist', '', 7]) {
    await folder(wrong)
    const refused = build()
    assert.notEqual(refused.status, 0, String(wrong))
    assert.match(refused.stderr, /distDir inválido/, String(wrong))
  }
  await folder('saida/site')

  // The server of development: address, port, HTTPS and what it prints.
  const child = spawn(process.execPath, [cli, 'dev', '-p', '23917', '-H', '0.0.0.0'], {
    cwd: app, env: { ...process.env, FONTE: 'http://127.0.0.1:23917/ignorada' }, stdio: ['ignore', 'pipe', 'pipe'], windowsHide: true,
  })
  let log = ''
  for (const stream of [child.stdout, child.stderr]) stream.on('data', (data) => (log += data))
  const until = async (pattern) => {
    for (let i = 0; i < 600 && !pattern.test(log); i++) await sleep(50)
    assert.match(log, pattern)
  }
  try {
    await until(/Tessurix dev 23917/)
    const outside = Object.values(networkInterfaces()).flat().find((item) => item.family === 'IPv4' && !item.internal)?.address
    if (outside) await until(new RegExp('Na rede: http://' + outside.replaceAll('.', '\\.') + ':23917'))
    for (const base of ['http://localhost:23917', ...(outside ? ['http://' + outside + ':23917'] : [])]) {
      const res = await fetch(base + '/form?_action=somar', { method: 'POST', redirect: 'manual', headers: { origin: base }, body: new URLSearchParams({ v: '1' }) })
      assert.equal(res.status, 303, base)
      assert.equal((await fetch(base + '/form?_action=somar', { method: 'POST', redirect: 'manual', headers: { origin: 'http://evil.example' }, body: new URLSearchParams({ v: '1' }) })).status, 403)
      assert.equal((await fetch(base + '/_tessurix/dev', { method: 'POST', headers: { origin: 'http://evil.example' }, body: '{}' })).status, 403)
    }
    await until(/POST \/form\?_action=somar 303 em \d+ ms/)
    const base = 'http://127.0.0.1:23917'
    for (let i = 0; i < 2; i++) assert.equal((await fetch(base + '/api/busca')).status, 200)
    await until(/fetch GET http:\/\/127\.0\.0\.1:23917\/ignorada 200 em \d+ ms\n/)
    await until(/fetch GET http:\/\/127\.0\.0\.1:23917\/ignorada 200 em \d+ ms \(cache\)/)
    assert.doesNotMatch(log, /^GET \/ignorada/m)
    const page = await browser.newPage()
    await page.goto(base + '/')
    await ready(page)
    const badge = (state) => page.locator('tessurix-dev[data-state=' + state + ']').waitFor()
    await badge('dynamic')
    await page.goto(base + '/fixa')
    await badge('static')
    await page.goto(base + '/')
    await ready(page)
    await page.getByRole('button', { name: 'Avisar' }).click()
    await until(/\[navegador\] aviso da página \{"a":1\} \(src\/pages\/menu\.client\.tsx:\d+:\d+\)/)
    await page.goto(base + '/react')
    await ready(page)
    await page.getByRole('button', { name: 'Quebrar' }).click()
    await until(/\[navegador\] [\s\S]*caiu[\s\S]*src\/estilo\.tsx:\d+:\d+/)
  } finally {
    child.kill()
    if (child.exitCode === null) await once(child, 'exit')
  }
  assert((await readdir(join(app, 'saida/site'))).some((name) => name.startsWith('release-')))
  // HTTPS with a certificate of its own, trusted only through its authority.
  const secure = spawn(process.execPath, [cli, 'dev', '-p', '23918', '--https'], { cwd: app, env: { ...process.env, FONTE: 'http://127.0.0.1:9/' }, stdio: ['ignore', 'pipe', 'pipe'], windowsHide: true })
  log = ''
  for (const stream of [secure.stdout, secure.stderr]) stream.on('data', (data) => (log += data))
  try {
    await until(/Tessurix dev 23918/)
    await until(/Certificado criado[^\n]*\n[^\n]*ca\.pem/)
    const ca = await readFile(join(app, 'saida/site/https/ca.pem'))
    const status = (options) =>
      new Promise((ok, fail) => secureGet('https://localhost:23918/fixa', { agent: false, ...options }, (res) => ok(res.resume().statusCode)).on('error', fail))
    assert.equal(await status({ ca }), 200)
    await assert.rejects(status({}), /certificate/)
  } finally {
    secure.kill()
    if (secure.exitCode === null) await once(secure, 'exit')
  }
  await put('package.json', manifest)
  assert.match(spawnSync(process.execPath, [cli, 'dev', '-p'], { cwd: app, encoding: 'utf8' }).stderr, /Informe um valor para --port/)

  // What Vercel receives. A package listed as external goes along whole, with what it uses.
  const own = JSON.parse(await readFile(join(app, 'package.json'), 'utf8'))
  await put('package.json', JSON.stringify({ ...own, tessurix: { ...own.tessurix, external: ['de-fora'] } }))
  await put('node_modules/de-fora/package.json', JSON.stringify({ name: 'de-fora', version: '1.0.0', main: 'index.js', dependencies: { 'de-dentro': '1' } }))
  await put('node_modules/de-fora/index.js', "module.exports = require('de-dentro') + __dirname.includes('node_modules')")
  await put('node_modules/de-dentro/package.json', JSON.stringify({ name: 'de-dentro', version: '1.0.0', main: 'index.js' }))
  await put('node_modules/de-dentro/index.js', "module.exports = 'dentro '")
  await put('src/de-fora.d.ts', "declare module 'de-fora' { const texto: string; export default texto }")
  await put('src/pages/api/fora.server.ts', "import texto from 'de-fora'\nexport const GET = () => new Response(texto)\n")
  await put('src/pages/lento/_layout.server.tsx', rt('h,type LayoutProps') + 'export const maxDuration=300\nexport default function L({children}:LayoutProps){return <section>{children}</section>}\n')
  await put('src/pages/lento/fixo.server.tsx', rt('h') + `export const preferredRegion='gru1'\nexport default function F(){return <h1>Fixo</h1>}\n`)
  await put('src/pages/lento/[...resto].server.tsx', rt('h') + `export default function R(){return <h1>Resto</h1>}\n`)
  await put('src/pages/lento/comum.server.tsx', rt('h') + `export const maxDuration=60\nexport default function C(){return <h1>Comum</h1>}\n`)
  await put('src/pages/api/longa.server.ts', `export const maxDuration=300\nexport const GET=()=>new Response('longa')\n`)
  await put('src/pages/_routes.server.ts', settings('export const images={unoptimized:true}\nexport const cacheMaxMemorySize=0'))
  result = build({}, '--vercel')
  const copies = process.platform === 'linux' && process.arch === 'x64'
  if (!copies) {
    // The packages of this system would not run there.
    assert.notEqual(result.status, 0)
    assert.match(result.stdout + result.stderr, /Linux x64[^\n]*de-fora/)
    await rm(join(app, 'src/pages/api/fora.server.ts'))
    result = build({}, '--vercel')
  }
  assert.equal(result.status, 0, result.stdout + result.stderr)
  const hosted = JSON.parse(await readFile(join(app, '.vercel/output/functions/tessurix.func/.vc-config.json'), 'utf8'))
  assert.deepEqual([hosted.maxDuration, hosted.regions], [60, ['gru1', 'iad1']])
  // Each address goes to the function with its own limit, and the others to the first one.
  const { routes: rules } = JSON.parse(await readFile(join(app, '.vercel/output/config.json'), 'utf8'))
  const answers = async (path) => {
    const { dest } = rules.find((rule) => rule.dest && new RegExp(rule.src).test(path))
    const { maxDuration, regions } = JSON.parse(await readFile(join(app, '.vercel/output/functions' + dest + '.func/.vc-config.json'), 'utf8'))
    assert((await readFile(join(app, '.vercel/output/functions' + dest + '.func/ssr/handler.mjs'), 'utf8')).length > 1000)
    return [dest, maxDuration, regions.join()]
  }
  const all = 'gru1,iad1'
  for (const [path, seconds, regions, own] of [
    ['/', 60, all], ['/b', 60, all], ['/nada', 60, all], ['/lento/comum', 60, all], ['/lento', 60, all], ['/api/busca', 60, all],
    ['/lento/fixo', 300, 'gru1', true], ['/lento/a/b', 300, all, true], ['/lento/a/', 300, all, true], ['/api/longa', 300, all, true],
  ]) {
    const [dest, ...found] = await answers(path)
    assert.deepEqual(found, [seconds, regions], path)
    assert.equal(dest !== '/tessurix', own === true, path)
  }
  assert.equal((await answers('/api/longa'))[0], (await answers('/lento/x'))[0], 'the same options share a function')
  if (copies) {
    // Away from the project, so nothing comes from its node_modules.
    const alone = await mkdtemp(join(tmpdir(), 'tessurix-funcao-'))
    await cp(join(app, '.vercel/output/functions/tessurix.func'), alone, { recursive: true })
    const run = "const {createServer}=require('node:http');import('./ssr/handler.mjs').then(({default:handler})=>{const server=createServer(handler).listen(0,'127.0.0.1',async()=>{const res=await fetch('http://127.0.0.1:'+server.address().port+'/api/fora');console.log('=>'+await res.text());process.exit()})})"
    const answer = spawnSync(process.execPath, ['-e', run], { cwd: alone, encoding: 'utf8', timeout: 20000, env: { ...process.env, TESSURIX_ORIGIN: 'https://demo.example' } })
    assert.match(answer.stdout, /=>dentro true/, answer.stdout + answer.stderr)
    await rm(alone, { recursive: true })
  }
  let asked = 0
  const source = createServer((_, res) => res.end(String(++asked))).listen(0, '127.0.0.1')
  await once(source, 'listening')
  await serve('start', async (base) => {
    const html = await (await fetch(base + '/')).text()
    assert.doesNotMatch(html, /srcset|_tessurix\/img/, 'every image is sent as it is')
    for (let i = 0; i < 2; i++) await fetch(base + '/api/busca')
    assert.equal(asked, 2, 'nothing stays in memory')
  }, { FONTE: 'http://127.0.0.1:' + source.address().port })
  source.close()
  await rm(join(app, '.vercel'), { recursive: true })
} finally {
  await browser.close()
}
await remove()
console.log('OK extras: connection, prepared and kept pages, images, protected values, CSS in JavaScript and settings')
