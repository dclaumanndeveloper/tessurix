// Images from other places, a loader for the whole site, fonts in several files, and what the middleware may change.
import assert from 'node:assert/strict'
import { createServer } from 'node:http'
import { mkdtemp, readdir, readFile, rm, utimes, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { setTimeout as sleep } from 'node:timers/promises'
import sharp from 'sharp'
import { imageDisk, imagePattern, imageSettings, imageCache } from './ssr/images.mjs'
import { installedApp } from './tools/installed-app.mjs'

// Patterns
const fits = (entry, address, local = false) => new RegExp(imagePattern(entry, local).whole).test(address)
for (const [entry, address, expected] of [
  ['https://a.example/fotos', 'https://a.example/fotos/x.png?v=1', true],
  ['https://a.example/fotos', 'https://a.example/fotos-privadas/x.png', false],
  ['https://a.example', 'https://a.example.evil/x.png', false],
  ['https://**.a.example/', 'https://b.c.a.example/x.png', true],
  ['https://**.a.example/', 'https://a.example/x.png', false],
  ['https://**.a.example/', 'https://evil.com/b.a.example/x.png', false],
  ['https://**.a.example/', 'https://evil.com?b.a.example/x.png', false],
  ['https://*.a.example/', 'https://b.c.a.example/x.png', false],
  ['https://*.a.example/', 'https://b.a.example:8443/x.png', false],
  ['https://a.example:8443/', 'https://a.example:8443/x.png', true],
  ['https://a.example/*/capa.png', 'https://a.example/7/capa.png', true],
  ['https://a.example/*/capa.png', 'https://a.example/7/8/capa.png', false],
  ['https://a.example/conta/**', 'https://a.example/conta/7/8.png?w=2', true],
  ['https://a.example/f.png?v=1', 'https://a.example/f.png?v=1', true],
  ['https://a.example/f.png?v=1', 'https://a.example/f.png?v=12', false],
  ['https://**/', 'https://qualquer.example/x.png', true],
  ['http://a.example/', 'https://a.example/x.png', false],
])
  assert.equal(fits(entry, address), expected, entry + ' ' + address)
assert(fits('/api/foto/**', '/api/foto/1?x=2', true))
assert(!fits('/api/foto/**', '/api/fotos/1', true))
for (const entry of ['ftp://a.example/', 'a.example', 'https://a.example/x**', 'https://a*.example/', 'https://a.**.example/', 'https://u:p@a.example/', 'https://a.example/../x', 'https://a.example/#x', '/x', 7])
  assert.throws(() => imagePattern(entry, false), /Invalid images\.remote/, String(entry))
for (const entry of ['/', '/_tessurix/**', '//a.example/', 'https://a.example/']) assert.throws(() => imagePattern(entry, true), /Invalid images\.local/, entry)

for (const [sharp, error] of [[{ concurrency: 0 }, /Invalid images\.sharp\.concurrency/], [{ cache: 1 }, /sharp\.cache must be/], [{ threads: 1 }, /Unknown images\.sharp option: threads/]]) assert.throws(() => imageSettings({ sharp }), error)
assert.deepEqual(imageSettings().sharp, { concurrency: undefined, cache: undefined, sequentialRead: undefined, maxPixels: 40000000, timeout: 7 })

// The folder: what was made before the server started again, a limit, and nothing of others removed.
const folder = await mkdtemp(join(tmpdir(), 'tessurix-imagens-'))
try {
  await writeFile(join(folder, 'outro.txt'), 'x'.repeat(5000))
  const value = (n) => ({ type: 'image/webp', age: 60, body: Buffer.alloc(1000, n) })
  let made = 0
  const make = async () => value(++made)
  const first = imageCache({ stale: true, disk: imageDisk(folder, 3000) })
  assert.equal((await first('a', 60, make)).body[0], 1)
  const second = imageCache({ stale: true, disk: imageDisk(folder, 3000) })
  assert.equal((await second('a', 60, make)).body[0], 1)
  assert.equal(made, 1)
  const old = new Date(Date.now() - 60000)
  for (const name of await readdir(folder)) await utimes(join(folder, name), old, old)
  for (const key of ['b', 'c', 'd']) {
    await sleep(20)
    await second(key, 60, make)
  }
  const third = imageDisk(folder, 3000)
  assert.equal(await third.read('a'), undefined)
  assert.equal((await third.read('d')).value.body[0], 4)
  assert((await readdir(folder)).includes('outro.txt'))
  // An old image goes at once, and the next visitor has the new one.
  const quick = imageCache({ stale: true })
  let n = 0
  const soon = async () => ({ type: 'image/webp', age: 0.05, body: Buffer.alloc(1, ++n) })
  assert.equal((await quick('k', 1, soon)).body[0], 1)
  await sleep(80)
  assert.equal((await quick('k', 1, soon)).body[0], 1)
  await sleep(5)
  assert.equal((await quick('k', 1, soon)).body[0], 2)
} finally {
  await rm(folder, { recursive: true, force: true })
}

const photo = await sharp({ create: { width: 900, height: 600, channels: 3, background: '#a33' } }).png().toBuffer()
const seen = []
const other = createServer((req, res) => {
  seen.push(req.url)
  const png = () => res.writeHead(200, { 'content-type': 'image/png', 'cache-control': 'public, max-age=200000' }).end(photo)
  if (req.url === '/f/a.png') return png()
  if (req.url === '/f/vai.png') return res.writeHead(302, { location: '/fim/a.png' }).end()
  if (req.url === '/f/fora.png') return res.writeHead(302, { location: 'https://other-host.example/x.png' }).end()
  if (req.url === '/fim/a.png') return png()
  if (req.url === '/f/volta.png') return res.writeHead(302, { location: '/f/volta.png' }).end()
  if (req.url === '/f/x.svg') return res.writeHead(200, { 'content-type': 'image/svg+xml' }).end('<svg xmlns="http://www.w3.org/2000/svg"><script>1</script></svg>')
  if (req.url.startsWith('/outro')) return res.end(req.url + ' ' + req.headers['x-loja'] + ' ' + req.headers['x-tirar'])
  res.writeHead(404).end()
})
await new Promise((done) => other.listen(0, '127.0.0.1', done))
const origin = 'http://127.0.0.1:' + other.address().port
const { put, build, serve, remove } = await installedApp('images')
const rt = (names) => `import {${names}} from '@tessurix/runtime'\n`
const settings = (images) => put('src/pages/_routes.server.ts', rt('localFont') + `export const redirectOrigins=['${origin}']
  export const images=${images}
  export const site={fonts:[localFont({family:'Marca',variable:'--marca',fallback:['Arial','system-ui'],declarations:{'font-feature-settings':'"tnum"'},
    src:[{path:'/fonts/n.woff2'},{path:'/fonts/b.woff2',weight:700}]})]}\n`)
try {
  await settings(`{remote:['${origin}/f/','https://**.fotos.example/**'],local:['/api/foto/**'],allowLocalIP:true,allowSVG:true,widths:[320,640]}`)
  await put('public/fonts/n.woff2', await readFile('ssr/inter.woff2'))
  await put('public/fonts/b.woff2', await readFile('ssr/inter.woff2'))
  await put('public/perto.png', photo)
  await put('src/pages/galeria.server.tsx', rt('h,Image') + `export const prerender=true
    const i=(src:string)=><Image src={src} alt="" width={200} height={100}/>
    export default ()=><main>{['${origin}/f/a.png','https://a.b.fotos.example/x.png','/api/foto/1?t=2','/perto.png','https://fora.example/x.png'].map(i)}</main>\n`)
  await put('src/pages/api/foto/[id].server.ts', `const data=Uint8Array.from(atob('${photo.toString('base64')}'),(c)=>c.charCodeAt(0))\nexport async function GET(){return new Response(data,{headers:{'content-type':'image/png'}})}\n`)
  await put('src/pages/api/eco.server.ts', `export function GET(request:Request){return Response.json([request.headers.get('x-loja'),request.headers.get('x-tirar')])}\n`)
  await put('src/pages/_middleware.server.ts', `import type {MiddlewareContext} from '@tessurix/runtime'
    export default (request:Request,ctx:MiddlewareContext)=>{
      request.headers.set('x-loja','sul');request.headers.delete('x-tirar')
      if(ctx.path==='/fora')ctx.rewrite('${origin}/outro?a=1')
      if(ctx.path==='/longe')ctx.rewrite('https://longe.example/')
      if(ctx.path==='/mudou')return ctx.redirect('/',301)
      return undefined}\n`)
  { const made = build(); assert.equal(made.status, 0, made.stdout + made.stderr) }
  await serve('start', async (base) => {
    const get = (path, options) => fetch(base + path, { redirect: 'manual', ...options })
    const html = await (await get('/galeria')).text()
    const sources = [...html.matchAll(/<img[^>]* src="([^"]+)"/g)].map(([, src]) => src.replaceAll('&amp;', '&'))
    assert.deepEqual(sources.map((src) => src.startsWith('/_tessurix/image?')), [true, true, true, false, false], html)
    assert.match(html, /\/_tessurix\/img\/320\/perto\.png\.webp/)
    // A path of this site, made by a handler.
    const own = await get(sources[2])
    assert.equal(own.status, 200)
    assert.equal(own.headers.get('content-type'), 'image/webp')
    assert.match(own.headers.get('content-security-policy'), /sandbox/)
    const at = (url) => '/_tessurix/image?w=320&url=' + encodeURIComponent(url)
    assert.equal((await get(at('/api/eco'))).status, 400)
    assert.equal((await get(at('//' + other.address().port))).status, 400)
    // The time that the origin gives is longer than the one of the site.
    assert.match((await get(at(origin + '/f/a.png'))).headers.get('cache-control'), /max-age=200000/)
    assert.equal((await get(at(origin + '/f/vai.png'))).status, 200)
    assert.equal((await get(at(origin + '/f/volta.png'))).status, 502)
    assert.equal(seen.filter((url) => url === '/f/volta.png').length, 4)
    const svg = await get(at(origin + '/f/x.svg'))
    assert.deepEqual([svg.status, svg.headers.get('content-type'), svg.headers.get('content-disposition')], [200, 'image/svg+xml', 'attachment; filename="image.svg"'])
    // The middleware
    assert.deepEqual(await (await get('/api/eco', { headers: { 'x-tirar': 'x', 'x-loja': 'falsa' } })).json(), ['sul', null])
    assert.equal(await (await get('/fora', { headers: { 'x-tirar': 'x' } })).text(), '/outro?a=1 sul undefined')
    assert.equal((await get('/longe')).status, 500)
    assert.equal((await get('/mudou')).status, 301)
    // The fonts
    const css = html + (await (await get('/style.css')).text())
    assert.match(css, /n\.woff2"\);font-weight:400;[^}]*font-feature-settings:"tnum"\}/)
    assert.match(css, /b\.woff2"\);font-weight:700/)
    assert.match(css, /--marca:"Marca","Marca Fallback","Arial",system-ui\}/)
  })
  // What was made is still there for the next server.
  const before = seen.length
  await serve('start', async (base) => {
    assert.equal((await fetch(base + '/_tessurix/image?w=320&url=' + encodeURIComponent(origin + '/f/a.png'))).status, 200)
    assert.equal(seen.length, before)
  })
  // Without the permission, a private address only goes when the project wrote it, and never by a redirect.
  await settings(`{remote:['${origin}/f/','http://*.0.0.1:${other.address().port}/','https://nonexistent.invalid/'],maxDiskBytes:0,widths:[320],sharp:{concurrency:1,cache:false,sequentialRead:true,timeout:5}}`)
  await put('src/image-loader.ts', `export default ({src,width,quality}:{src:string;width:number;quality?:number|undefined})=>'https://img.example'+src+'?w='+width+'&q='+(quality??75)\n`)
  await put('src/pages/galeria.server.tsx', rt('h,Image') + `import Ilha from './ilha.client.js'\nexport default ()=><main><Image src="/perto.png" alt="" width={200} height={100}/><Ilha/></main>\n`)
  await put('src/pages/ilha.client.tsx', rt('h,Image') + `export default function Ilha(){return <Image src="/perto.png" alt="" width={200} height={100} quality={50}/>}\n`)
  { const made = build(); assert.equal(made.status, 0, made.stdout + made.stderr) }
  await serve('start', async (base) => {
    const at = (url) => fetch(base + '/_tessurix/image?w=320&url=' + encodeURIComponent(url)).then((r) => r.status)
    assert.equal(await at(origin + '/f/a.png'), 200)
    assert.equal(await at(origin + '/f/vai.png'), 502)
    assert.equal(await at(origin + '/f/fora.png'), 502)
    assert.equal(await at('https://nonexistent.invalid/x.png'), 502)
    assert.equal(await at(origin + '/fim/a.png'), 400)
    const html = await (await fetch(base + '/galeria')).text()
    assert.match(html, /srcset="https:\/\/img\.example\/perto\.png\?w=320&amp;q=75 320w"/i)
    assert.match(html, /perto\.png\?w=320&amp;q=50/)
    const [, script] = /<script[^>]+src="([^"]+)"/.exec(html) ?? []
    assert(script, html)
  })
} finally {
  other.close()
  await remove()
}
console.log('OK images: patterns, redirects, private networks, folder, loader, fonts and middleware')
