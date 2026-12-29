// basePath and the folder of --standalone, in an app installed from the packages.
import assert from 'node:assert/strict'
import { spawn, spawnSync } from 'node:child_process'
import { once } from 'node:events'
import { createServer } from 'node:http'
import { mkdir, mkdtemp, readFile, readdir, rename, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { pathToFileURL } from 'node:url'
import { setTimeout as sleep } from 'node:timers/promises'
import sharp from 'sharp'
import { installedApp, launchBrowser } from './tools/installed-app.mjs'

const rt = (names) => `import {${names}} from '@tessurix/runtime'\n`
const { app, put, build, serve, remove } = await installedApp('hospedagem')
// The whole app inside an address, and a server that runs without node_modules.
await rm(join(app, 'src/pages'), { recursive: true })
const noise = Buffer.from(Array.from({ length: 400 * 200 * 3 }, (_, i) => (i * 7919) % 97))
await mkdir(join(app, 'public'), { recursive: true })
await writeFile(join(app, 'public/foto.jpg'), await sharp(noise, { raw: { width: 400, height: 200, channels: 3 } }).jpeg().toBuffer())
for (const [path, text] of Object.entries({
  '_routes.server.ts': `import {destination} from '../destino.server.js'\nexport const basePath='/loja'
    export const images={remote:['http://127.0.0.1:9/f/']}
    export const site={origin:'https://site.example',metadata:{icons:'/foto.jpg'},manifest:{name:'L',start_url:'/',icons:[{src:'/foto.jpg'}]}}
    export const redirects=[{source:'/velho',destination:destination,permanent:false}]\n`,
  '_layout.server.tsx': rt('h,Link,type LayoutProps') + `import Menu from './menu.client.js'\nexport default function L({children}:LayoutProps){return <div><Menu/><Link href="/">Início</Link> <Link href="/item/1">Item</Link> <a href="/api/ola">API</a>{children}</div>}\n`,
  'menu.client.tsx': rt('h,navigate,basePath') + `export default function M(){return <p><button onClick={()=>navigate('/item/2')}>Ir</button><button onClick={async()=>{document.title=await (await fetch(basePath+'/api/ola')).text()}}>Pedir</button></p>}\n`,
  'index.server.tsx': rt('h,Image,Form,redirect,defineAction') + `export const prerender=false
    export const actions={ir:defineAction({authorize:()=>true,parse:(f)=>String(f.get('n')),run(n){redirect('/item/'+n)}})}
    export default function I(){return <main><h1>Início</h1><Image src="/foto.jpg" alt="Foto" width={80} height={40}/><Form action="ir"><input name="n" aria-label="n"/><button>Enviar</button></Form></main>}\n`,
  'item/[id].server.tsx': rt('h,type ServerProps') + `export const interceptFrom='/nunca'\nexport default function I({params,path}:ServerProps<{id:string}>){return <main><h1>Item {params.id}</h1><i>{path}</i></main>}\n`,
  'tela.tsx': rt('h') + `export default function T({path}:{path:string}){return <main><h1>Tela</h1><i>{path}</i></main>}\n`,
  'fixa.server.tsx': rt('h') + `export const prerender=true\nexport default function F(){return <main><a href="/tela">Tela</a></main>}\n`,
  'tarde.server.tsx': rt('h,Defer,connection,redirect') + `async function R(){await connection();redirect('/item/3');return <b/>}\nexport default function T(){return <main><Defer fallback={<i>.</i>}>{()=><R/>}</Defer></main>}\n`,
  // Images drawn for a folder, for each page and by a handler.
  'quadro/_opengraph-image.server.tsx': rt('h,ImageResponse') + `export const alt='Quadro'\nexport const size={width:60,height:30}\nexport const contentType='image/png'
    export default async function Q(){return new ImageResponse(<div style="display:flex;width:100%;height:100%;background:red"><div style="width:50%;background:blue"/></div>,{...size})}\n`,
  'quadro/_twitter-image.server.tsx': rt('h') + `export default function T(){return <div style="width:100%;height:100%;background:lime">Olá</div>}\n`,
  'quadro/index.server.tsx': rt('h') + `export const prerender=true\nexport const metadata={openGraph:{images:'/foto.jpg'}}\nexport default function Q(){return <h1>Quadros</h1>}\n`,
  'quadro/[nome]/_icon.server.tsx': rt('h,type ServerProps') + `export default function N({params}:ServerProps){return <div style={'width:100%;height:100%;background:'+params.nome}/>}\n`,
  'quadro/[nome]/index.server.tsx': rt('h') + `export default function Q(){return <h1>Quadro</h1>}\n`,
  'quadro/[nome]/capa.server.tsx': rt('h') + `export const metadata={openGraph:{images:'/foto.jpg'}}\nexport default function Q(){return <h1>Capa</h1>}\n`,
  'cartaz/route.server.tsx': rt('h,ImageResponse') + `export function GET(r:Request){const cor=new URL(r.url).searchParams.get('cor');return new ImageResponse(<div style={'width:100%;height:100%;background:'+cor}><img src="/foto.jpg" alt="" width={10} height={10}/></div>,{width:20,height:20,status:201,headers:{'x-cartaz':'1'}})}\n`,
  'api/ola.server.ts': `// @ts-ignore: this app has no types of Node\nimport {readFileSync} from 'node:fs'\nexport const GET=(r:Request)=>new URL(r.url).pathname==='/api/ola'?new Response('olá '+readFileSync('textos/a.txt','utf8')):new Response('erro',{status:500})\n`,
}))
  await put('src/pages/' + path, text)
await put('src/destino.server.ts', "export const destination='/item/9'\n")
await put('textos/a.txt', 'texto')
const spec = JSON.parse(await readFile(join(app, 'package.json'), 'utf8'))
await writeFile(join(app, 'package.json'), JSON.stringify({ ...spec, tessurix: { files: ['textos'] } }))
await put('adaptador.ts', `import { writeFileSync } from 'node:fs'\nimport { join } from 'node:path'\nexport default { name: 'teste', modifyConfig: (config: object, { phase }: { phase: string }) => ({ ...config, phase }), onBuildComplete(saida: { outputDir: string }) { writeFileSync(join(saida.outputDir, 'saida.json'), JSON.stringify(saida)) } }\n`)
const result = build({}, '--standalone', 'servidor', '--adapter', './adaptador.ts')
assert.equal(result.status, 0, result.stdout + result.stderr)
const described = JSON.parse(await readFile(join(app, 'servidor/saida.json'), 'utf8'))
assert.equal(described.basePath, '/loja')
assert.deepEqual(described.routes.find(({ path }) => path === '/item/[id]'), { kind: 'page', path: '/item/[id]', prerendered: [] })
assert.deepEqual(described.routes.find(({ path }) => path === '/fixa').prerendered, ['/fixa'])
assert(described.immutable.length && described.immutable.every((path) => /^\/_tessurix\/[\w-]+\.js$/.test(path)))
// What an adapter for Next.js reads: the function, the files for a CDN and how to choose between them.
{
  const { outputs, routing, config, distDir } = described
  assert.deepEqual([config.phase, config.basePath, distDir], ['phase-production-build', '/loja', join(app, 'servidor')])
  const item = outputs.appPages.find(({ id }) => id === '/item/[id]')
  assert.deepEqual([item.type, item.pathname, item.runtime], ['APP_PAGE', '/loja/item/[id]', 'nodejs'])
  assert.equal(item.assets['servidor/handler.mjs'], item.filePath)
  assert.equal(outputs.appRoutes.find(({ id }) => id === '/api/ola').type, 'APP_ROUTE')
  const dynamic = routing.dynamicRoutes.find(({ destination }) => destination === '/loja/item/[id]')
  assert.equal(new RegExp(dynamic.sourceRegex).exec('/loja/item/7').groups.nxtPid, '7')
  const hosting = `import { createServer } from 'node:http'
const { handler } = await import(process.argv[2])
let waited = 0
const server = createServer((req, res) => handler(req, res, { waitUntil: () => waited++ }).then(() => { process.stdout.write('fim ' + req.url + '\\n') }))
server.listen(0, '127.0.0.1', () => console.log('porta ' + server.address().port))`
  await writeFile(join(app, 'hospedagem.mjs'), hosting)
  const child = spawn(process.execPath, [join(app, 'hospedagem.mjs'), pathToFileURL(item.filePath).href], { cwd: tmpdir(), env: { ...process.env, TESSURIX_ORIGIN: 'https://site.example' }, windowsHide: true })
  let out = ''
  for (const stream of [child.stdout, child.stderr]) stream.setEncoding('utf8').on('data', (text) => { out += text })
  try {
    for (let i = 0; i < 100 && !/porta/.test(out); i++) await new Promise((done) => setTimeout(done, 100))
    const address = 'http://127.0.0.1:' + /porta (\d+)/.exec(out)?.[1]
    const get = (path) => fetch(address + path, { redirect: 'manual' })
    assert.match(await (await get('/loja/item/1')).text(), /<i>\/item\/1<\/i>/, out)
    assert.equal((await get('/loja/velho')).headers.get('location'), '/loja/item/9')
    assert.equal(await (await get('/loja/api/ola')).text(), 'olá texto')
    assert(outputs.staticFiles.some(({ immutableHash }) => immutableHash) && outputs.staticFiles.some(({ pathname }) => pathname === '/loja/foto.jpg'))
    for (const file of outputs.staticFiles) assert(Buffer.from(await (await get(file.pathname)).arrayBuffer()).equals(await readFile(file.filePath)), file.pathname)
    assert.match(out, /fim \/item\/1/)
  } finally {
    child.kill()
  }
}
const based = async (url, forms) => {
  const get = (path, options = {}) => fetch(url + path, { redirect: 'manual', ...options })
  for (const path of ['/', '/item/1', '/lojas', '/style.css']) assert.equal((await get(path)).status, 404, path)
  assert.equal((await get('/_tessurix/live')).status, 200)
  const html = await (await get('/loja')).text()
  for (const [, address] of html.matchAll(/ (?:href|src)="(\/[^"]*)"/g)) assert.match(address, /^\/loja(\/|$)/)
  for (const [, set] of html.matchAll(/srcset="([^"]*)"/g)) for (const item of set.split(', ')) assert.match(item, /^\/loja\/_tessurix\/img\//)
  assert.match(html, /rel="canonical" href="https:\/\/site\.example\/loja"/)
  for (const [, address] of html.matchAll(/ (?:href|src|srcset)="(\/[^" ]*)/g)) assert.equal((await get(address)).status, 200, address)
  const res = await get('/loja/velho')
  assert.deepEqual([res.status, res.headers.get('location')], [307, '/loja/item/9'])
  assert.equal((await get('/loja/item/1/')).headers.get('location'), '/loja/item/1')
  // The page had started: the address goes in the HTML.
  assert.match(await (await get('/loja/tarde')).text(), /http-equiv="refresh" content="0;url=\/loja\/item\/3"/)
  assert.match(await (await get('/loja/item/1')).text(), /<i>\/item\/1<\/i>/)
  assert.match(await (await get('/loja/fixa')).text(), /<a href="\/loja\/tela">/)
  assert.match(await (await get('/loja/sitemap.xml')).text(), /site\.example\/loja\/fixa</)
  assert.equal((await (await get('/loja/manifest.webmanifest')).json()).icons[0].src, '/loja/foto.jpg')
  assert.equal(await (await get('/loja/api/ola')).text(), 'olá texto')
  const tag = (html, name) => /^="([^"]*)">/.exec(html.split('="' + name + '" content')[1] ?? '')?.[1]
  const seen = async (address, x = 5) => {
    const res = await get(address.replace('https://site.example', '').replaceAll('&amp;', '&'))
    assert.equal(res.headers.get('content-type'), 'image/png', address)
    const { data, info } = await sharp(Buffer.from(await res.arrayBuffer())).removeAlpha().raw().toBuffer({ resolveWithObject: true })
    // The last line, where nothing is written.
    const at = data.length - (info.width - x) * 3
    return [info.width, info.height, ...data.subarray(at, at + 3)].join()
  }
  const quadro = await (await get('/loja/quadro')).text()
  assert.match(tag(quadro, 'og:image'), /^https:\/\/site\.example\/loja\/_tessurix\/og\/[a-f0-9]{64}\.png$/)
  assert.deepEqual(['og:image:alt', 'og:image:width', 'og:image:height'].map((name) => tag(quadro, name)), ['Quadro', '60', '30'])
  assert.equal(await seen(tag(quadro, 'og:image')), '60,30,0,0,255')
  assert.equal(await seen(tag(quadro, 'og:image'), 50), '60,30,255,0,0')
  assert.equal(await seen(tag(quadro, 'twitter:image'), 1100), '1200,630,0,255,0')
  const red = await (await get('/loja/quadro/red')).text()
  assert.equal(await seen(tag(red, 'og:image')), '60,30,0,0,255')
  const [, icon] = /rel="icon" type="image\/png" sizes="32x32" href="([^"]+)"/.exec(red)
  assert.match(icon, /^\/loja\/_tessurix\/og\.png\?/)
  assert.equal(await seen(icon), '32,32,255,0,0')
  assert.equal(tag(await (await get('/loja/quadro/red/capa')).text(), 'og:image'), 'https://site.example/loja/foto.jpg')
  const poster = await get('/loja/cartaz?cor=red')
  assert.deepEqual([poster.status, poster.headers.get('x-cartaz')], [201, '1'])
  assert.match(poster.headers.get('cache-control'), /immutable/)
  assert.equal(await seen('/loja/cartaz?cor=red', 15), '20,20,255,0,0')
  const browser = await launchBrowser()
  try {
    const page = await browser.newPage()
    const errors = []
    page.on('pageerror', (error) => errors.push(error.message))
    page.on('response', (r) => r.status() >= 400 && !r.url().endsWith('/favicon.ico') && errors.push(r.status() + ' ' + r.url()))
    await page.goto(url + '/loja')
    await page.evaluate(() => (globalThis.mesma = true))
    await page.click('text=Item')
    await page.waitForSelector('text=Item 1')
    await page.click('text=Ir')
    await page.waitForSelector('text=Item 2')
    assert.equal(new URL(page.url()).pathname, '/loja/item/2')
    await page.click('text=Início')
    // Forms check the origin, and the development server does not know a port chosen by the system.
    if (forms) {
      await page.fill('[name=n]', '3')
      await page.click('text=Enviar')
      await page.waitForSelector('text=Item 3')
      assert.equal(new URL(page.url()).pathname, '/loja/item/3')
    }
    await page.click('text=Pedir')
    await page.waitForFunction(() => document.title === 'olá texto')
    assert(await page.evaluate(() => globalThis.mesma), 'one document')
    await page.goto(url + '/loja/tela')
    await page.waitForFunction(() => document.querySelector('i').textContent === '/tela')
    assert.deepEqual(errors, [])
  } finally {
    await browser.close()
  }
}
await serve('dev', (url) => based(url, false))
// Outside of the project, so nothing comes from its node_modules.
const alone = await mkdtemp(join(tmpdir(), 'tessurix-solo-'))
await rename(join(app, 'servidor'), join(alone, 'app'))
{
  const child = spawn(process.execPath, [join(alone, 'app/server.mjs')], { cwd: alone, env: { ...process.env, PORT: '0', TESSURIX_ORIGIN: '' }, stdio: ['ignore', 'pipe', 'pipe'] })
  let log = ''
  for (const stream of [child.stdout, child.stderr]) stream.on('data', (data) => (log += data))
  for (let i = 0; i < 100 && !/Tessurix (\d+)/.test(log) && child.exitCode === null; i++) await sleep(100)
  const port = /Tessurix (\d+)/.exec(log)?.[1]
  assert(port, log)
  try {
    await based('http://127.0.0.1:' + port, true)
    // sharp is in the folder, because the remote images need it.
    assert.equal((await fetch('http://127.0.0.1:' + port + '/loja/_tessurix/image?w=320&q=75&url=' + encodeURIComponent('http://127.0.0.1:9/f/a.png'))).status, 502)
    const { status, stderr } = spawnSync(process.execPath, ['--input-type=module', '-e', "await import('sharp')"], { cwd: join(alone, 'app'), encoding: 'utf8' })
    assert.equal(status, 0, stderr)
  } finally {
    child.kill()
    await once(child, 'exit')
  }
}
await rm(alone, { recursive: true })
// Vercel serves the static files by the whole address.
const vercel = build({}, '--vercel')
assert.equal(vercel.status, 0, vercel.stdout + vercel.stderr)
const output = join(app, '.vercel/output')
assert((await readdir(join(output, 'static/loja/_tessurix'))).some((name) => name.endsWith('.js')))
const { routes } = JSON.parse(await readFile(join(output, 'config.json'), 'utf8'))
assert.match('/loja/_tessurix/' + 'a'.repeat(24) + '.js', new RegExp(routes[0].src))
// Addresses that end with a slash, rules outside of the base, qualities of local images and the address as signals.
await rm(join(app, 'src/pages'), { recursive: true })
const far = createServer((req, res) => res.end('longe ' + req.url))
far.listen(0, '127.0.0.1')
await once(far, 'listening')
for (const [path, text] of Object.entries({
  '_routes.server.ts': `export const basePath='/loja'\nexport const trailingSlash=true
    export const images={qualities:[30,90],formats:['image/avif','image/webp']}
    export const site={origin:'https://site.example'}
    export const redirects=[{source:'/velho',destination:'/item/9',permanent:false},{source:'/raiz/:x',destination:'/outro/:x',permanent:true,basePath:false}]
    export const rewrites=[{source:'/fora/:p*',destination:'http://127.0.0.1:${far.address().port}/:p*',basePath:false}]
    export const headers=[{source:'/loja/item/:id',basePath:false,headers:[{key:'x-fora',value:':id'}]}]\n`,
  '_layout.server.tsx': rt('h,Link,type LayoutProps') + `import Menu from './menu.client.js'\nexport default function L({children}:LayoutProps){return <div><Menu/><Link href="/">Início</Link> <Link href="/item/1?q=1#x">Um</Link> <Link href="/item/2">Dois</Link> <a href="/foto.jpg">Arquivo</a> <a href="/api/ola">API</a>{children}</div>}\n`,
  'menu.client.tsx': rt('h,signal,usePathname,useSearchParams,useParams,useSelectedLayoutSegments,useSelectedLayoutSegment') + `export default function M(){const n=signal(0);const path=usePathname();const busca=useSearchParams();const params=useParams<{id?:string}>();const partes=useSelectedLayoutSegments();const parte=useSelectedLayoutSegment()
    return <p><button onClick={()=>n.set(n.get()+1)}>{n.bind(String)}</button><b class={path.bind((p)=>p==='/'?'inicio':'outra')}>{path.bind((p)=>p)}</b><u>{busca.bind((q)=>q.get('q')??'-')}</u><s>{params.bind((p)=>p.id??'-')}</s><em>{partes.bind((p)=>p.join('/'))}|{parte.bind((p)=>p??'-')}</em></p>}\n`,
  'corpo.client.tsx': rt('h,usePathname,useSearchParams') + `export default function C(){const p=usePathname().get();return useSearchParams().get().has('q')?<h2>com busca</h2>:<h3>{p}</h3>}\n`,
  'index.server.tsx': rt('h,Image,usePathname') + `import Corpo from './corpo.client.js'\nexport const prerender=true
    export default async function I(){await 0;return <main><h1>Início</h1><i>{usePathname().get()}</i><Corpo/><Image src="/foto.jpg" alt="Foto" width={80} height={40} quality={35}/><Image src="/foto.jpg" alt="Padrão" width={80} height={40}/></main>}\n`,
  'item/[id].server.tsx': rt('h,type ServerProps') + `export default function I({params,path}:ServerProps<{id:string}>){return <main><h1>Item {params.id}</h1><i>{path}</i></main>}\n`,
  'api/ola.server.ts': `export const GET=()=>new Response('olá')\n`,
}))
  await put('src/pages/' + path, text)
const slashes = build()
assert.equal(slashes.status, 0, slashes.stdout + slashes.stderr)
await serve('start', async (url) => {
  const get = (path) => fetch(url + path, { redirect: 'manual' })
  const go = async (path) => {
    const res = await get(path)
    return [res.status, res.headers.get('location')]
  }
  assert.deepEqual(await go('/loja'), [308, '/loja/'])
  assert.deepEqual(await go('/loja/item/1?a=1'), [308, '/loja/item/1/?a=1'])
  assert.deepEqual(await go('/loja/velho/'), [307, '/loja/item/9/'])
  assert.deepEqual(await go('/loja/foto.jpg/'), [308, '/loja/foto.jpg'])
  assert.deepEqual(await go('/loja/nada'), [404, null])
  for (const path of ['/loja/', '/loja/item/1/', '/loja/foto.jpg', '/loja/api/ola', '/loja/api/ola/', '/loja/style.css']) assert.equal((await get(path)).status === 308 ? (await go(path))[1] : path, path.replace(/ola\/$/, 'ola'), path)
  // The rules outside of the base.
  assert.deepEqual(await go('/raiz/a?b=1'), [308, '/outro/a?b=1'])
  assert.equal(await (await get('/fora/x/y?z=1')).text(), 'longe /x/y?z=1')
  assert.equal((await get('/nada')).status, 404)
  assert.equal((await get('/loja/item/7')).headers.get('x-fora'), '7')
  const html = await (await get('/loja/')).text()
  assert.match(html, /rel="canonical" href="https:\/\/site\.example\/loja\/"/)
  assert.match(html, /<a href="\/loja\/item\/1\/\?q=1#x"/)
  assert.match(html, /<a href="\/loja\/foto\.jpg">/)
  assert.match(html, /<a href="\/loja\/api\/ola">/)
  assert.match(html, /<i>\/<\/i>/)
  assert.match(html, /<h3>\/<\/h3>/)
  assert.match(await (await get('/loja/sitemap.xml')).text(), /<loc>https:\/\/site\.example\/loja\/<\/loc>/)
  assert.match(await (await get('/loja/item/5/?q=z')).text(), /<b class="outra">\/item\/5<\/b><u>z<\/u><s>5<\/s><em>item\/5(<!--sep-->)?\|(<!--sep-->)?item<\/em>/)
  // The closest quality has its own files.
  const [small, normal] = [...html.matchAll(/srcset="([^" ]+)/g)].map(([, address]) => address)
  assert.match(small, /\/img\/\d+q30\/foto\.jpg\.webp$/)
  assert.match(normal, /\/img\/\d+\/foto\.jpg\.webp$/)
  const size = async (address, accept) => {
    const res = await fetch(url + address, { headers: { accept } })
    assert.equal(res.headers.get('content-type'), accept)
    return (await res.arrayBuffer()).byteLength
  }
  assert((await size(small, 'image/webp')) < (await size(normal, 'image/webp')))
  assert((await size(small, 'image/avif')) < (await size(normal, 'image/webp')))
  const browser = await launchBrowser()
  try {
    const page = await browser.newPage()
    const errors = []
    page.on('pageerror', (error) => errors.push(error.message))
    page.on('console', (message) => message.type() === 'error' && !/favicon|status of 404/.test(message.text()) && errors.push(message.text()))
    // A stored page does not know the query. The island starts as in the server.
    await page.goto(url + '/loja/?q=z')
    await page.waitForFunction(() => document.querySelector('u').textContent === 'z')
    await page.waitForSelector('h3')
    await page.waitForFunction(() => performance.getEntriesByName('tessurix:boot').length)
    await page.click('button')
    const menu = () => page.evaluate(() => [location.pathname, ...['button', 'b', 'u', 's', 'em'].map((tag) => document.querySelector(tag).textContent), document.querySelector('b').className])
    await page.click('text=Um')
    await page.waitForSelector('text=Item 1')
    assert.deepEqual(await menu(), ['/loja/item/1/', '1', '/item/1', '1', '1', 'item/1|item', 'outra'])
    await page.click('text=Dois')
    await page.waitForSelector('text=Item 2')
    assert.deepEqual(await menu(), ['/loja/item/2/', '1', '/item/2', '-', '2', 'item/2|item', 'outra'])
    await page.goBack()
    await page.goBack()
    await page.waitForSelector('h3')
    assert.deepEqual(await menu(), ['/loja/', '1', '/', 'z', '-', '|-', 'inicio'])
    assert.deepEqual(errors, [])
  } finally {
    await browser.close()
  }
})
far.close()
await rm(join(app, 'src/pages/item'), { recursive: true })
await rm(join(app, 'src/pages/api'), { recursive: true })
await put('src/pages/sobre.server.tsx', rt('h') + `export const prerender=true\nexport default function S(){return <h1>Sobre</h1>}\n`)
const written = build({}, '--export', 'saida')
assert.equal(written.status, 0, written.stdout + written.stderr)
assert.match(await readFile(join(app, 'saida/sobre/index.html'), 'utf8'), /Sobre/)
// cacheHandler: two servers share pages and data in a folder.
await rm(join(app, 'src/pages'), { recursive: true })
await put('src/pages/_routes.server.ts', `import {mkdirSync,readFileSync,writeFileSync,renameSync} from 'node:fs'
import {createHash,randomUUID} from 'node:crypto'
import type {CacheHandler} from '@tessurix/runtime'
const pasta=process.env.PASTA??''
const nome=(key:string)=>pasta+'/'+createHash('sha256').update(key).digest('hex')
export const cacheHandler:CacheHandler={
  get(key){try{return readFileSync(nome(key))}catch{return}},
  set(key,value){mkdirSync(pasta,{recursive:true});const file=pasta+'/'+randomUUID();writeFileSync(file,value);renameSync(file,nome(key))},
}\n`)
await put('src/pages/index.server.tsx', rt('h,cache') + `const hora=cache(async()=>String(Math.random()),{key:'hora',tags:['hora']})
  export const prerender=true\nexport const revalidate=600\nexport default async function I(){return <h1>{await hora()}</h1>}\n`)
await put('src/node.d.ts', "declare module 'node:fs'\ndeclare module 'node:crypto'\n")
await put('src/pages/api/novo.server.ts', `import type {RouteContext} from '@tessurix/runtime'\nexport const POST=async(_:Request,{revalidateTag}:RouteContext)=>{await revalidateTag('hora');return new Response('ok')}\n`)
const kept = build({ PASTA: join(app, 'guardado') })
assert.equal(kept.status, 0, kept.stdout + kept.stderr)
process.env.PASTA = join(app, 'guardado')
await serve('start', (one) =>
  serve('start', async (two) => {
    const read = async (url) => /<h1>(.*?)<\/h1>/.exec(await (await fetch(url)).text())[1]
    const first = await read(one)
    assert.equal(await read(two), first)
    assert.equal((await fetch(one + '/api/novo', { method: 'POST', headers: { origin: one } })).status, 200)
    const next = await read(two)
    assert.notEqual(next, first)
    assert.equal(await read(one), next)
  }),
)
await remove()
console.log('OK hosting: basePath, trailingSlash, rules outside of the base, qualities, address as signals and a standalone folder')
