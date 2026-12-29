// Several applications in one domain, several domains in one application, and a site that opens without the network.
import assert from 'node:assert/strict'
import { once } from 'node:events'
import { createServer, request } from 'node:http'
import { rm } from 'node:fs/promises'
import { join } from 'node:path'
import { installedApp, launchBrowser } from './tools/installed-app.mjs'

const rt = (names) => `import {${names}} from '@tessurix/runtime'\n`
const site = await installedApp('principal')
const blog = await installedApp('blog')
/** fetch() does not send another Host. */
const ask = (base, host, path) =>
  new Promise((resolve, reject) => {
    request(base + path, { headers: { host } }, (res) => {
      let text = ''
      res.setEncoding('utf8').on('data', (part) => (text += part)).on('end', () => resolve({ status: res.statusCode, cache: res.headers['x-tessurix-cache'], text }))
    })
      .on('error', reject)
      .end()
  })
const free = createServer().listen(0, '127.0.0.1')
await once(free, 'listening')
const port = String(free.address().port)
free.close()
const main = 'http://127.0.0.1:' + port
let browser
try {
  for (const { app } of [site, blog]) await rm(join(app, 'src/pages/index.tsx'))
  await blog.put('src/pages/_routes.server.ts', `export const basePath='/blog'\nexport const allowedOrigins=[process.env.SITE]\n`)
  await blog.put('src/pages/index.server.tsx', rt('h,Link') + `export default ()=><main><h1>Blog</h1><Link id="post" href="/post">Post</Link><a id="volta" href={process.env.SITE+'/'}>Site</a></main>\n`)
  await blog.put(
    'src/pages/post.server.tsx',
    rt('h,Form,defineAction') + `let nome='ninguém'\nexport const actions={salvar:defineAction({authorize:()=>true,parse:(form)=>String(form.get('nome')),run(valor){nome=valor}})}
export default ()=><main><h1>Post</h1><p id="nome">{nome}</p><Form action="salvar"><input name="nome"/><button>Enviar</button></Form></main>\n`,
  )
  await blog.put('src/pages/clique.tsx', rt('h,signal') + `export default function C(){const n=signal(0);return <button id="b" onClick={()=>n.set(n.get()+1)}>{n}</button>}\n`)
  await blog.put('public/foto.txt', 'do blog')

  await site.put(
    'src/pages/_routes.server.ts',
    rt('type Rewrites') + `export const rewrites:Rewrites=[{source:'/blog/:path*',destination:process.env.BLOG+'/blog/:path*'}]\n`,
  )
  await site.put('src/pages/index.server.tsx', rt('h,Link') + `export default ()=><main><h1>Site</h1><Link id="blog" href="/blog">Blog</Link><Link id="sobre" href="/sobre">Sobre</Link></main>\n`)
  await site.put('src/pages/sobre.server.tsx', rt('h') + `export const prerender=true\nexport default ()=><main><h1>Sobre</h1></main>\n`)
  await site.put('src/pages/sem-rede.server.tsx', rt('h') + `export const prerender=true\nexport default ()=><main><h1>Sem rede</h1></main>\n`)
  await site.put('src/pages/_instrumentation.client.ts', `navigator.serviceWorker?.register('/sw.js').catch(()=>{})\nexport {}\n`)
  await site.put('public/sw.js', `const cache='paginas-1'
addEventListener('install',(event)=>event.waitUntil(caches.open(cache).then((store)=>store.addAll(['/sem-rede','/style.css']))))
addEventListener('activate',(event)=>event.waitUntil(clients.claim()))
addEventListener('fetch',(event)=>{
  if(event.request.mode==='navigate')event.respondWith(fetch(event.request).catch(()=>caches.match('/sem-rede')))
})\n`)
  // Each domain opens its folder.
  await site.put('src/pages/_middleware.server.ts', rt('type MiddlewareContext') + `export default function m(request:Request,{rewrite}:MiddlewareContext){
  const url=new URL(request.url)
  const loja=/^([\\w-]+)\\.localhost(:\\d+)?$/.exec(request.headers.get('host')??'')?.[1]
  if(loja)rewrite('/lojas/'+loja+url.pathname.replace(/\\/$/,'')+url.search)
}\n`)
  await site.put('src/pages/lojas/[loja]/index.server.tsx', rt('h,Link') + `export const revalidate=3600\nexport const generateStaticParams=()=>[{loja:'ana'}]\nexport default ({params}:{params:{loja:string}})=><main><h1>Loja {params.loja}</h1><Link id="itens" href="/itens">Itens</Link></main>\n`)
  await site.put('src/pages/lojas/[loja]/itens.server.tsx', rt('h') + `export default ({params}:{params:{loja:string}})=><main><h1>Itens de {params.loja}</h1></main>\n`)

  const built = blog.build({ SITE: main })
  assert.equal(built.status, 0, built.stdout + built.stderr)
  await blog.serve('start', async (blogBase) => {
    const env = { BLOG: blogBase, PORT: port }
    const done = site.build(env)
    assert.equal(done.status, 0, done.stdout + done.stderr)
    await site.serve(
      'start',
      async (base) => {
        assert.equal(await (await fetch(base + '/blog/foto.txt')).text(), 'do blog')
        assert.match(await (await fetch(base + '/blog')).text(), /data-base="\/blog"/)
        for (const [host, name] of [['ana.localhost', 'ana'], ['bia.localhost', 'bia']]) {
          assert.match((await ask(base, host, '/')).text, new RegExp('Loja (<!--sep-->)?' + name))
          assert.match((await ask(base, host, '/itens')).text, new RegExp('Itens de (<!--sep-->)?' + name))
        }
        assert.match((await ask(base, 'site.example', '/')).text, /<h1>Site/)
        browser = await launchBrowser()
        const context = await browser.newContext()
        const page = await context.newPage()
        const errors = []
        page.on('pageerror', (error) => errors.push(error.message))
        page.on('console', (message) => message.type() === 'error' && !/status of 404/.test(message.text()) && errors.push(message.text()))
        // From one application to the other the document changes, and inside each one it does not.
        await page.goto(base + '/')
        const mark = () => page.evaluate(() => { window.marca = true })
        await mark()
        await page.click('#blog')
        await page.waitForSelector('h1:text("Blog")')
        assert.equal(await page.evaluate(() => window.marca), undefined)
        assert.equal(await page.locator('main').count(), 1)
        // Until the page starts, a link opens as in any site.
        await page.waitForFunction(() => performance.getEntriesByName('tessurix:boot').length)
        await mark()
        await page.click('#post')
        await page.waitForSelector('h1:text("Post")')
        assert.equal(await page.evaluate(() => window.marca), true)
        assert.equal(new URL(page.url()).pathname, '/blog/post')
        await page.fill('input', 'Bia')
        await page.click('main button')
        await page.waitForFunction(() => document.getElementById('nome')?.textContent === 'Bia')
        await page.goto(base + '/blog/clique')
        await page.click('#b')
        await page.waitForFunction(() => document.getElementById('b').textContent === '1')
        // Each domain stays in its folder during the navigation.
        await page.goto(base.replace('127.0.0.1', 'ana.localhost') + '/')
        await mark()
        await page.click('#itens')
        await page.waitForSelector('h1:text("Itens de ana")')
        assert.equal(await page.evaluate(() => window.marca), true)
        assert.equal(new URL(page.url()).pathname, '/itens')
        // Without the network, the service worker answers.
        await page.goto(base + '/')
        await page.evaluate(() => navigator.serviceWorker.ready.then(() => navigator.serviceWorker.controller || new Promise((resolve) => navigator.serviceWorker.addEventListener('controllerchange', resolve))))
        assert.deepEqual(errors, [])
        await context.setOffline(true)
        await page.goto(base + '/sobre')
        assert.equal(await page.textContent('h1'), 'Sem rede')
        await context.setOffline(false)
        await page.goto(base + '/sobre')
        assert.equal(await page.textContent('h1'), 'Sobre')
        assert.match((await fetch(base + '/sw.js')).headers.get('cache-control') ?? '', /max-age=0|no-cache/)
      },
      env,
    )
  }, { SITE: main })
  console.log('OK · várias aplicações em um domínio, vários domínios em uma aplicação e service worker')
} finally {
  await browser?.close()
  await site.remove()
  await blog.remove()
}
