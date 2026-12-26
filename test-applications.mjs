// Two reference applications built only with the public API, installed from the generated packages:
// a content site and a SaaS. Nothing here changes a file of the framework.
import assert from 'node:assert/strict'
import { createServer } from 'node:http'
import { spawnSync } from 'node:child_process'
import { cp, readFile, rm } from 'node:fs/promises'
import { join } from 'node:path'
import sharp from 'sharp'
import { installedApp, launchBrowser } from './tools/installed-app.mjs'

const rt = (names) => `import {${names}} from '@tessurix/runtime'\n`
const only = process.argv[2]

/** Every page fails the test on a script error or a hydration mismatch. */
async function visitor(browser, base) {
  const context = await browser.newContext()
  const tab = await context.newPage()
  tab.setDefaultTimeout(8000)
  const errors = []
  tab.on('pageerror', (e) => errors.push(e.message))
  tab.on('console', (m) => {
    if (m.type() === 'error' && !/Failed to load resource|ERR_/.test(m.text())) errors.push(m.text())
  })
  return {
    context,
    tab,
    errors,
    text: (selector) => tab.locator(selector).innerText(),
    async open(path) {
      await tab.goto(base + path)
      await tab.waitForFunction(() => performance.getEntriesByName('tessurix:boot').length)
    },
  }
}

async function content(browser) {
  const photo = await sharp({ create: { width: 1000, height: 500, channels: 3, background: '#c2410c' } })
    .png()
    .toBuffer()
  let downloads = 0
  const cdn = createServer((req, res) => {
    downloads++
    if (req.url === '/fotos/a.png') return res.writeHead(200, { 'content-type': 'image/png' }).end(photo)
    if (req.url === '/fotos/fora.png') return res.writeHead(302, { location: 'http://127.0.0.1:1/' }).end()
    if (req.url === '/fotos/x.svg')
      return res.writeHead(200, { 'content-type': 'image/svg+xml' }).end('<svg xmlns="http://www.w3.org/2000/svg"/>')
    if (req.url === '/fotos/grande.png')
      return res.writeHead(200, { 'content-type': 'image/png' }).end(Buffer.alloc(300000))
    res.writeHead(404).end()
  })
  await new Promise((done) => cdn.listen(0, '127.0.0.1', done))
  const origin = 'http://127.0.0.1:' + cdn.address().port
  const { app, root, put, build, serve, remove } = await installedApp('site')
  const files = {
    '../lib/posts.server.ts': `export const posts=[
      {slug:'primeiro',title:'Primeiro texto',date:'2026-01-02'},
      {slug:'café com pão',title:'Café & <pão>',date:'2026-02-03'}]
      export const find=(slug:unknown)=>posts.find(p=>p.slug===slug)\n`,
    '_routes.server.ts': `import {posts} from '../lib/posts.server.js'
      import type {Metadata,SitemapEntry} from '@tessurix/runtime'
      export const site={origin:'https://site.example',metadata:{openGraph:{siteName:'Site'},icons:'/icone.svg'} satisfies Metadata}
      export const csp={'script-src':["'nonce'"]}
      export const images={remote:['${origin}/fotos/'],maxBytes:200000}
      let reads=0
      export async function sitemap():Promise<SitemapEntry[]>{
        reads++
        return posts.map(p=>({path:'/blog/'+encodeURIComponent(p.slug),lastModified:p.date,priority:reads===1?0.5:0.6}))}\n`,
    '(site)/_layout.server.tsx':
      rt('h,Fragment,type LayoutProps') +
      `import s from './layout.module.css'
      export default function Layout({children}:LayoutProps){return <><header class={s.caixa}>Cabeçalho</header>{children}</>}\n`,
    '(site)/layout.module.css': `.caixa{color:rgb(1,2,3)}\n`,
    '(site)/index.server.tsx':
      rt('h,Link') +
      `export const prerender=true
      export default function Home(){return <main><h1>Início</h1><Link href="/blog/primeiro">primeiro</Link><Link href="/scripts">scripts</Link></main>}\n`,
    '(site)/blog/[slug].server.tsx':
      rt('h,Fragment,type ServerProps,type Metadata') +
      `import {posts,find} from '../../../lib/posts.server.js'
      import s from './post.module.css'
      export const prerender=true
      export const dynamicParams=false
      export const generateStaticParams=()=>posts.map(({slug})=>({slug}))
      export function generateMetadata({params}:ServerProps):Metadata{
        const post=find(params.slug)!
        return {title:post.title,description:'Sobre '+post.title,keywords:['a','b'],openGraph:{type:'article',imageAlt:post.title},
          twitter:{creator:'@site'},jsonLd:{'@context':'https://schema.org','@type':'BlogPosting',headline:post.title+'</script>'}}}
      export function openGraphImage({params}:ServerProps){
        return <svg viewBox="0 0 1200 630" width={1200} height={630}><rect width={1200} height={630} fill="#0f172a"/><text x={60} y={300} fill="#fff" font-size={64}>{find(params.slug)!.title}</text></svg>}
      async function Data({slug}:{slug:unknown}){await null;const p=find(slug)!;return <time datetime={p.date}>{p.date}</time>}
      async function Autor(){await null;return <><b>Ana</b> e <b>Bia</b></>}
      export default function Post({params}:ServerProps){const post=find(params.slug)!
        return <article class={s.caixa}><h1>{post.title}</h1><Data slug={post.slug}/><p>por <Autor/></p></article>}\n`,
    '(site)/blog/post.module.css': `.caixa{color:rgb(4,5,6)}\n`,
    'disco/_layout.server.tsx':
      rt('h,Fragment,type LayoutProps,type Metadata,type ResolvingMetadata') +
      `export const metadata:Metadata={title:{default:'Discos',template:'%s | Discos'},applicationName:'Loja',openGraph:{images:'/capa.png',title:{default:'Discos',template:'%s!'}},
        verification:{google:'g1',other:{'outro-site':['a','b']}},robots:{index:true,follow:false,'max-snippet':-1,googleBot:{index:false}}}
      export async function generateMetadata({params}:LayoutProps,parent:ResolvingMetadata):Promise<Metadata>{
        const {openGraph}=await parent;return {category:String(params.nome??'todos')+openGraph.siteName+openGraph.images.length}}
      export default function L({children}:LayoutProps){return <>{children}</>}\n`,
    'disco/index.server.tsx': rt('h') + `export default function P(){return <p>discos</p>}\n`,
    'disco/[nome].server.tsx':
      rt('h,type Metadata,type ServerProps,type ResolvingMetadata') +
      `export const metadata:Metadata={keywords:['x'],authors:[{name:'Ana',url:'/ana'},{name:'Bia'}],generator:'g',referrer:'origin',creator:'c',publisher:'p',abstract:'a',classification:'k',
        alternates:{canonical:'./',languages:{'en-US':'/en/disco'},media:{'only screen and (max-width: 600px)':'https://m.example/d'},types:{'application/rss+xml':[{url:'/feed.xml',title:'Novos & velhos'}]}},
        icons:{icon:[{url:'/icone.svg',type:'image/svg+xml',sizes:'any'},'/b.png?v=2'],shortcut:'/s.ico',apple:{url:'/a.png',sizes:'180x180'},other:{rel:'mask-icon',url:'/m.svg',color:'#000'}},
        manifest:'/meu.json',facebook:{appId:'1',admins:['2','3']},pinterest:{richPin:false},appleWebApp:{title:'Loja',startupImage:['/i.png',{url:'/j.png',media:'print'}]},
        formatDetection:{telephone:false,email:false,date:true},itunes:{appId:'9',appArgument:'/abrir'},appLinks:{ios:{url:'app://x',app_store_id:7},web:{url:'https://site.example/w',should_fallback:true}},
        archives:'https://site.example/antigos',assets:['/x'],bookmarks:'/y',pagination:{previous:'?p=1',next:'?p=3'},
        twitter:{card:'app',siteId:'5',creatorId:'6',images:{url:'/t.png',alt:'T'},app:{name:'App',id:{iphone:'i1',googleplay:'g1'},url:{iphone:'https://site.example/i'}}},other:{varios:['1',2]}}
      export async function generateMetadata({params}:ServerProps,parent:ResolvingMetadata):Promise<Metadata>{
        const {openGraph}=await parent
        return {title:String(params.nome),openGraph:{title:String(params.nome),type:'music.album',songs:[{url:'https://m.example/1',disc:1,track:2},'https://m.example/2'],musicians:'https://m.example/ana',releaseDate:new Date(0),
          images:[{url:'/nova.png',width:10,height:20,alt:'Nova',type:'image/png'},...openGraph.images],videos:{url:'https://v.example/a.mp4',secureUrl:'https://v.example/a.mp4',type:'video/mp4'},audio:'/a.mp3',
          alternateLocale:['en_US','fr_FR'],determiner:'the',countryName:'Brasil',ttl:60,emails:'a@site.example',phoneNumbers:['1','2'],faxNumbers:'3'}}}
      export default function P(){return <p>disco</p>}\n`,
    'live/[id].server.tsx':
      rt('h,type ServerProps') +
      `export const exists=({params}:ServerProps)=>params.id!=='nada'
      export function openGraphImage({params}:ServerProps){return <svg viewBox="0 0 40 20" width={40} height={20}><text y={15}>{String(params.id)}</text></svg>}
      export default function Live({params}:ServerProps){return <main><h1>{String(params.id)}</h1></main>}\n`,
    'feed.xml/route.server.ts': `import {posts} from '../../lib/posts.server.js'
      export function GET(){return new Response('<rss>'+posts.length+'</rss>',{headers:{'content-type':'application/rss+xml'}})}\n`,
    'api/publicar.server.ts': `import type {} from '@tessurix/runtime'
      export async function POST(_:Request,{revalidatePath}:{revalidatePath:(p:string)=>Promise<void>}){
        await revalidatePath('/sitemap.xml');await revalidatePath('/blog/café com pão'.replaceAll(' ','%20'));return new Response(null,{status:204})}\n`,
    'scripts.server.tsx':
      rt('h,Fragment,Script,Link,type ServerProps') +
      `export default function Page({nonce}:ServerProps){return <main><h1>Scripts</h1>
        <Script nonce={nonce}>{'window.inline=(window.inline||0)+1'}</Script><Script src="/externo.js" defer/><Link href="/">início</Link></main>}\n`,
    'foto.server.tsx':
      rt('h,Image') +
      `export default function Page(){return <main><h1>Foto</h1><Image src="${origin}/fotos/a.png" alt="Foto" width={400} height={200}/></main>}\n`,
  }
  for (const [path, text] of Object.entries(files)) await put('src/pages/' + path, text)
  await rm(join(app, 'src/pages/index.tsx'))
  await put('public/externo.js', 'window.outside=(window.outside||0)+1\n')
  await put('public/icone.svg', '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1 1"/>')
  const built = build()
  assert.equal(built.status, 0, built.stdout + built.stderr)
  try {
    await serve('start', async (base) => {
      const get = (path, init) => fetch(base + path, { redirect: 'manual', ...init })
      const read = async (path) => (await get(path)).text()
      const post = await read('/blog/primeiro')
      assert.match(post, /<header class="[\w-]+caixa">Cabeçalho<\/header><div data-tx-outlet>/)
      assert.match(post, /<time datetime="2026-01-02">2026-01-02<\/time><p>por(?:<!--sep-->)? /i)
      assert.match(post, /<b>Ana<\/b>.* e .*<b>Bia<\/b>/)
      for (const tag of [
        '<meta data-tx-head name="keywords" content="a, b">',
        '<meta data-tx-head property="og:site_name" content="Site">',
        '<meta data-tx-head property="og:type" content="article">',
        '<meta data-tx-head name="twitter:card" content="summary_large_image">',
        '<meta data-tx-head name="twitter:creator" content="@site">',
        '<link data-tx-head rel="icon" href="/icone.svg">',
        '"headline":"Primeiro texto\\u003c/script>"}</script>',
      ])
        assert(post.includes(tag), tag)
      // Every key of metadata, with the layout between the site and the page.
      const record = await read('/disco/azul')
      const tagsOf = (html) => html.slice(0, html.indexOf('</head>'))
      for (const tag of [
        '<title>azul | Discos</title>',
        'name="application-name" content="Loja"', 'name="category" content="azulSite0"',
        'rel="author" href="https://site.example/ana"', 'name="author" content="Ana"', 'name="author" content="Bia"',
        'name="generator" content="g"', 'name="referrer" content="origin"', 'name="creator" content="c"', 'name="publisher" content="p"', 'name="abstract" content="a"', 'name="classification" content="k"',
        'name="robots" content="index,nofollow,max-snippet:-1"', 'name="googlebot" content="noindex"',
        'rel="canonical" href="https://site.example/disco/azul"',
        'rel="alternate" hreflang="en-US" href="https://site.example/en/disco"', 'rel="alternate" media="only screen and (max-width: 600px)" href="https://m.example/d"',
        'rel="alternate" type="application/rss+xml" title="Novos &amp; velhos" href="https://site.example/feed.xml"',
        'rel="icon" type="image/svg+xml" sizes="any" href="/icone.svg"', 'rel="icon" href="/b.png?v=2"', 'rel="shortcut icon" href="/s.ico"',
        'rel="apple-touch-icon" sizes="180x180" href="/a.png"', 'rel="mask-icon" color="#000" href="/m.svg"', 'rel="manifest" href="/meu.json"',
        'property="fb:app_id" content="1"', 'property="fb:admins" content="3"', 'property="pinterest-rich-pin" content="false"',
        'name="mobile-web-app-capable" content="yes"', 'name="apple-mobile-web-app-title" content="Loja"', 'name="apple-mobile-web-app-status-bar-style" content="default"',
        'rel="apple-touch-startup-image" href="https://site.example/i.png"', 'rel="apple-touch-startup-image" media="print" href="https://site.example/j.png"',
        'name="format-detection" content="telephone=no, email=no"', 'name="apple-itunes-app" content="app-id=9, app-argument=https://site.example/abrir"',
        'property="al:ios:url" content="app://x"', 'property="al:ios:app_store_id" content="7"', 'property="al:web:should_fallback" content="true"',
        'rel="archives" href="https://site.example/antigos"', 'rel="assets" href="https://site.example/x"', 'rel="bookmarks" href="https://site.example/y"',
        'rel="prev" href="https://site.example/disco/azul?p=1"', 'rel="next" href="https://site.example/disco/azul?p=3"',
        'name="google-site-verification" content="g1"', 'name="outro-site" content="b"', 'name="varios" content="2"',
        'property="og:title" content="azul!"', 'property="og:site_name" content="Site"', 'property="og:type" content="music.album"',
        'property="music:song" content="https://m.example/1"><meta data-tx-head property="music:song:disc" content="1"><meta data-tx-head property="music:song:track" content="2"',
        'property="music:song" content="https://m.example/2"', 'property="music:musician" content="https://m.example/ana"', 'property="music:release_date" content="1970-01-01T00:00:00.000Z"',
        'property="og:image" content="https://site.example/nova.png"', 'property="og:image:width" content="10"', 'property="og:image:type" content="image/png"', 'property="og:image" content="https://site.example/capa.png"',
        'property="og:video:secure_url" content="https://v.example/a.mp4"', 'property="og:audio" content="https://site.example/a.mp3"', 'property="og:locale:alternate" content="fr_FR"',
        'property="og:determiner" content="the"', 'property="og:country_name" content="Brasil"', 'property="og:ttl" content="60"', 'property="og:email" content="a@site.example"', 'property="og:phone_number" content="2"', 'property="og:fax_number" content="3"',
        'name="twitter:card" content="app"', 'name="twitter:site:id" content="5"', 'name="twitter:creator:id" content="6"', 'name="twitter:image" content="https://site.example/t.png"', 'name="twitter:image:alt" content="T"',
        'name="twitter:app:id:googleplay" content="g1"', 'name="twitter:app:url:iphone" content="https://site.example/i"',
      ])
        assert(tagsOf(record).includes(tag), tag)
      assert(!/twitter:app:id:ipad|\[object|undefined/.test(tagsOf(record)))
      const records = tagsOf(await read('/disco'))
      assert(records.includes('<title>Discos</title>') && records.includes('og:title" content="Discos"') && records.includes('content="todosSite0"'))
      const drawn = /og:image" content="https:\/\/site\.example(\/_tessurix\/og\/[a-f0-9]{64}\.png)"/.exec(post)[1]
      const image = await get(drawn)
      assert.equal(image.headers.get('content-type'), 'image/png')
      const info = await sharp(Buffer.from(await image.arrayBuffer())).metadata()
      assert.deepEqual([info.format, info.width, info.height], ['png', 1200, 630])

      // Any text is a valid parameter, and the special characters stay escaped.
      const accents = await read('/blog/' + encodeURIComponent('café com pão'))
      assert.match(accents, /<h1>Café &amp; &lt;pão&gt;<\/h1>/)
      assert.equal((await get('/blog/outro')).status, 404)
      assert.equal((await get('/blog/a%2Fb')).status, 404)
      assert.match(await read('/live/a@b!%20c'), /<h1>a@b! c<\/h1>/)

      const live = await read('/live/7')
      const address = /og:image" content="https:\/\/site\.example([^"]+)"/.exec(live)[1]
      assert.equal(address, '/_tessurix/og.png?path=%2Flive%2F7')
      const [one, two] = await Promise.all([get(address), get(address)])
      assert.equal(one.status, 200)
      assert.equal(one.headers.get('etag'), two.headers.get('etag'))
      for (const [path, status] of [
        ['/_tessurix/og.png?path=/live/nada', 404],
        ['/_tessurix/og.png?path=/foto', 404],
        ['/_tessurix/og.png?path=//evil.example', 400],
        ['/_tessurix/og.png', 400],
      ])
        assert.equal((await get(path)).status, status, path)

      const feed = await get('/feed.xml')
      assert.equal(feed.headers.get('content-type'), 'application/rss+xml')
      assert.equal(await feed.text(), '<rss>2</rss>')
      const map = await read('/sitemap.xml')
      assert.match(map, /<loc>https:\/\/site\.example\/blog\/caf%C3%A9%20com%20p%C3%A3o<\/loc><lastmod>2026-02-03/)
      assert.match(map, /<loc>https:\/\/site\.example\/<\/loc>/)
      assert.equal(await read('/sitemap.xml'), map)
      assert.equal((await get('/api/publicar', { method: 'POST' })).status, 204)
      assert.match(await read('/sitemap.xml'), /<priority>0\.6<\/priority>/)

      // Remote images: only the allowed prefix, without redirects, SVG or files over the limit.
      const page = await read('/foto')
      const src = /src="([^"]+)" [^>]*srcset="([^"]+)"|srcset="([^"]+)"/.exec(page)
      assert(src, page)
      const small = '/_tessurix/image?url=' + encodeURIComponent(origin + '/fotos/a.png') + '&w=320&q=75'
      const [first, again] = await Promise.all([get(small), get(small)])
      assert.equal(first.headers.get('content-type'), 'image/webp')
      assert.equal((await sharp(Buffer.from(await first.arrayBuffer())).metadata()).width, 320)
      assert.equal(again.status, 200)
      assert.equal(downloads, 1)
      const etag = first.headers.get('etag')
      assert.equal((await get(small, { headers: { 'if-none-match': etag } })).status, 304)
      const remote = (url, w = 320) => '/_tessurix/image?url=' + encodeURIComponent(url) + '&w=' + w
      for (const [path, status] of [
        [remote(origin + '/fotos/a.png', 321), 400],
        [remote(origin + '/outra/a.png'), 400],
        [remote(origin + '/fotos/../segredo.png'), 400],
        [remote(origin + '/fotos/..%2fsegredo.png'), 400],
        [remote('http://127.0.0.1:1/fotos/a.png'), 400],
        [remote('file:///etc/passwd'), 400],
        [remote(origin + '/fotos/fora.png'), 502],
        [remote(origin + '/fotos/x.svg'), 415],
        [remote(origin + '/fotos/grande.png'), 413],
        [remote(origin + '/fotos/nada.png'), 404],
      ])
        assert.equal((await get(path)).status, status, path)

      // One nonce per response. A cached page has none.
      const nonces = await Promise.all(
        [1, 2].map(async () => {
          const res = await get('/scripts')
          const nonce = /'nonce-([^']+)'/.exec(res.headers.get('content-security-policy'))[1]
          assert((await res.text()).includes('<script data-tx-script nonce="' + nonce + '">window.inline'))
          return nonce
        }),
      )
      assert.notEqual(nonces[0], nonces[1])

      const { context, tab, open, errors, text } = await visitor(browser, base)
      await open('/')
      assert.equal(await tab.evaluate(() => getComputedStyle(document.querySelector('header')).color), 'rgb(1, 2, 3)')
      await tab.evaluate(() => (window.same = true))
      await tab.getByRole('link', { name: 'primeiro' }).click()
      await tab.getByRole('heading', { name: 'Primeiro texto' }).waitFor()
      assert.equal(await tab.evaluate(() => window.same), true)
      assert.equal(await tab.evaluate(() => getComputedStyle(document.querySelector('article')).color), 'rgb(4, 5, 6)')
      assert.equal(await tab.locator('script[type="application/ld+json"]').count(), 1)
      // Leaving to a page with scripts loads the document, so they run exactly once.
      await open('/')
      await tab.getByRole('link', { name: 'scripts' }).click()
      await tab.waitForFunction(() => window.outside === 1 && window.inline === 1)
      await tab.getByRole('link', { name: 'início' }).click()
      await tab.getByRole('heading', { name: 'Início' }).waitFor()
      assert.equal(await tab.evaluate(() => window.inline), 1)
      await open('/foto')
      await tab.waitForFunction(() => document.querySelector('img').naturalWidth > 0)
      assert.match(await tab.evaluate(() => document.querySelector('img').currentSrc), /\/_tessurix\/image\?url=/)
      assert.equal(await text('h1'), 'Foto')
      assert.deepEqual(errors, [])
      await context.close()
    })
    await serve('dev', async (base) => {
      const { context, tab, open } = await visitor(browser, base)
      tab.setDefaultTimeout(20000)
      await open('/')
      await put('src/pages/(site)/layout.module.css', '.caixa{color:rgb(7,8,9)}\n.nova{color:red}\n')
      await tab.waitForFunction(() => getComputedStyle(document.querySelector('header')).color === 'rgb(7, 8, 9)')
      await context.close()
    })
    // Vercel resizes the images and receives the drawn ones. Only the output is checked here.
    const output = build({}, '--vercel')
    assert.equal(output.status, 0, output.stdout + output.stderr)
    // On the system of Vercel, the library that draws goes along. The function runs alone, outside the app.
    if (process.platform === 'linux' && process.arch === 'x64') {
      const alone = join(root, 'funcao')
      await cp(join(app, '.vercel/output/functions/tessurix.func'), alone, { recursive: true })
      const code = `const { default: answer } = await import('./ssr/handler.mjs')
        const { createServer } = await import('node:http')
        const server = createServer(answer).listen(0, async () => {
          const res = await fetch('http://127.0.0.1:' + server.address().port + '/_tessurix/og.png?path=/live/7')
          console.log(res.status, res.headers.get('content-type'), (await res.arrayBuffer()).byteLength > 50)
          process.exit()
        })`
      const { stdout, stderr } = spawnSync(process.execPath, ['--input-type=module', '-e', code], { cwd: alone, encoding: 'utf8', env: { ...process.env, VERCEL_URL: 'site.example' } })
      assert.match(stdout, /^200 image\/png true$/m, stderr)
    } else assert.match(output.stdout + output.stderr, /build em Linux x64[^\n]*\/live\/:id/)
    const config = JSON.parse(await readFile(join(app, '.vercel/output/config.json'), 'utf8'))
    const [pattern] = config.images.remotePatterns
    assert.equal(pattern.port, String(cdn.address().port))
    assert(new RegExp(pattern.hostname).test('127.0.0.1') && !new RegExp(pattern.hostname).test('127a0b0c1'))
    assert(new RegExp(pattern.pathname).test('/fotos/a.png') && !new RegExp(pattern.pathname).test('/x/fotos/'))

    // Mistakes stop the build with a message that names them.
    const wrong = async (path, text, message) => {
      await put('src/pages/' + path, text)
      const result = build()
      assert.notEqual(result.status, 0, path)
      assert.match(result.stdout + result.stderr, message)
      await put('src/pages/' + path, rt('h') + 'export default function P(){return <p>x</p>}\n')
    }
    await wrong(
      'erro.server.tsx',
      rt('h') + `export const metadata={titulo:'x'}\nexport default function P(){return <p>x</p>}\n`,
      /Unknown metadata key: titulo/,
    )
    await wrong(
      'segredo.tsx',
      rt('h') + `export default function P(){return <p>{process.env.SENHA_DO_BANCO}</p>}\n`,
      /SENHA_DO_BANCO is not available in the browser/,
    )
  } finally {
    cdn.close()
  }
  await remove()
  console.log('OK · content site: static pages, metadata, images, sitemap, feed, CSS Modules and scripts')
}

async function saas(browser) {
  const { put, build, serve, remove } = await installedApp('saas')
  const files = {
    '../types.d.ts': `declare module '@tessurix/runtime'{interface Locals{conta?:string}}\nexport {}\n`,
    '../lib/dados.server.ts': `export interface Projeto{id:number;nome:string;anexo:string;bytes:number}
      export const projetos:Projeto[]=[{id:1,nome:'Inicial',anexo:'',bytes:0}]\n`,
    // Two server modules that import each other.
    '../lib/a.server.ts': `import {b} from './b.server.js'\nexport const a=():string=>'a'+b(false)\n`,
    '../lib/b.server.ts': `import {a} from './a.server.js'\nexport const b=(more:boolean):string=>more?a():'b'\n`,
    'ciclo/route.server.ts': `import {a} from '../../lib/a.server.js'\nimport {b} from '../../lib/b.server.js'\nexport const GET=()=>new Response(a()+b(true))\n`,
    '../lib/tema.ts': rt('createContext') + `export const Tema=createContext('claro')\n`,
    '_middleware.server.ts':
      rt('type MiddlewareContext') +
      `export const matcher=['/painel/[[...resto]]','/novidades']
      export default function middleware(request:Request,{cookies,locals,redirect,rewrite,headers,path}:MiddlewareContext){
        if(path==='/novidades')return rewrite('/entrar')
        headers.set('x-area','painel')
        const conta=cookies.get('conta')
        if(!conta)return request.method==='GET'?redirect('/entrar?volta='+encodeURIComponent(path)):new Response(null,{status:401})
        locals.conta=conta}\n`,
    '(publico)/entrar.server.tsx':
      rt('h,Form,defineAction,type ServerProps') +
      `export const actions={entrar:defineAction({authorize:()=>true,
        parse:(form,invalid)=>{const conta=String(form.get('conta')??'').trim()
          if(form.get('senha')!=='segredo')invalid({senha:'Senha incorreta'})
          return {conta}},
        run:({conta},{cookies,redirect,query})=>{cookies.set('conta',conta);redirect(query.get('volta')??'/painel')}})}
      export default function Entrar({action}:ServerProps){return <main><h1>Entrar</h1><Form<typeof actions> action="entrar">
        <label>Conta<input name="conta" value={action?.values.conta}/></label>
        <label>Senha<input name="senha" type="password" value={action?.values.senha} aria-invalid={action?.errors.senha?'true':undefined}/></label>
        <p id="erro">{action?.errors.senha}</p><button>Entrar</button></Form></main>}\n`,
    '(app)/painel/_layout.server.tsx':
      rt('h,type LayoutProps') +
      `import Contador from '../../contador.client.js'
      export default function Layout({children,locals}:LayoutProps){return <section><p id="conta">{locals?.conta}</p><Contador/>{children}</section>}\n`,
    '(app)/painel/index.server.tsx':
      rt('h,Fragment,Form,Link,defineAction,type ServerProps') +
      `import {projetos} from '../../../lib/dados.server.js'
      export const actions={
        criar:defineAction({maxBytes:200000,authorize:({locals})=>!!locals.conta,
          async parse(form,invalid){
            const nome=String(form.get('nome')??'').trim(),anexo=form.get('anexo')
            const errors:Record<string,string>={}
            if(nome.length<3)errors.nome='Use ao menos 3 letras'
            if(!(anexo instanceof File))errors.anexo='Envie um arquivo'
            if(Object.keys(errors).length)invalid(errors)
            const file=anexo as File
            return {nome,anexo:file.name,bytes:(await file.arrayBuffer()).byteLength}},
          run(input,{invalid}){
            if(projetos.some(p=>p.nome===input.nome))invalid({nome:'Este nome já existe'})
            projetos.push({id:projetos.length+1,...input})}}),
        contar:defineAction({authorize:()=>true,parse:()=>null,run:()=>({total:projetos.length})}),
        proibida:defineAction({authorize:()=>false,parse:()=>null,run:()=>undefined}),
        falha:defineAction({authorize:()=>true,parse:()=>null,run(){throw Error('gravação falhou')}})}
      const Campo=({nome,erro}:{nome:string;erro:string|undefined})=><><b class="campo">{nome}</b>{erro&&<em id={'erro-'+nome}>{erro}</em>}</>
      export default function Painel({action}:ServerProps){
        const total=action?.name==='contar'&&action.ok?(action.data as {total:number}).total:undefined
        return <main><h1>Projetos</h1><ul>{projetos.map(p=><li><Link href={'/painel/'+p.id}>{p.nome}</Link> {p.anexo} {p.bytes}</li>)}</ul>
        <Form<typeof actions> action="criar" id="criar"><Campo nome="nome" erro={action?.errors.nome}/>
          <input name="nome" value={action?.values.nome} aria-invalid={action?.errors.nome?'true':undefined}/>
          <input name="anexo" type="file"/><button>Criar</button><p role="status"></p></Form>
        <Form<typeof actions> action="contar" id="contar"><button>Contar</button><output>{total}</output></Form>
        <div style="height: 2000px"></div><Link href="/painel/ajustes">ajustes</Link></main>}\n`,
    '(app)/painel/[id].server.tsx':
      rt('h,Form,defineAction,type ServerProps') +
      `import {projetos} from '../../../lib/dados.server.js'
      export const interceptFrom='/painel'
      const find=(id:unknown)=>projetos.find(p=>String(p.id)===id)
      export const actions={renomear:defineAction({authorize:({locals})=>!!locals.conta,
        parse(form,invalid){const nome=String(form.get('nome'));if(!nome)invalid({nome:'Informe o nome'});return nome},
        run(nome,{params,redirect}){find(params.id)!.nome=nome;redirect('/painel')}})}
      export default function Projeto({params,action,notFound}:ServerProps){const p=find(params.id)??notFound()
        return <main><h2>Projeto {p.nome}</h2><Form<typeof actions> action="renomear">
          <input name="nome" value={action?.values.nome??p.nome} aria-invalid={action?.errors.nome?'true':undefined}/><i id="erro-nome">{action?.errors.nome}</i><button>Salvar</button></Form></main>}\n`,
    '(app)/painel/ajustes.tsx':
      rt('h,Fragment,signal,computed,effect,batch,controlled,errorBoundary,List') +
      `import {Tema} from '../../../lib/tema.js'
      const Etiqueta=()=><i class="tema">{Tema.use()}</i>
      export default function Ajustes(){
        const preco=signal(10),quantidade=signal(2),aberto=signal(true),quebra=signal(false),texto=signal('oi')
        const total=computed(()=>preco.get()*quantidade.get())
        const caro=computed(()=>total.get()>50)
        const itens=signal([1,2])
        let calculos=0
        effect(()=>{calculos++;document.documentElement.dataset.total=total.get()+':'+calculos;return ()=>{document.documentElement.dataset.limpo=String(calculos)}})
        return <><h1>Ajustes</h1>
          <p id="total" class={caro.bind(v=>v?'caro':'barato')} data-total={total} hidden={total.bind(v=>v===0)}>{total}</p>
          <button id="ambos" onClick={()=>batch(()=>{preco.set(preco.get()+10);quantidade.set(quantidade.get()+1)})}>ambos</button>
          <input id="texto" value={texto} onInput={(e)=>texto.set((e.target as HTMLInputElement).value)}/><span id="eco">{texto}</span>
          <button id="limpar" onClick={()=>texto.set('')}>limpar</button>
          {Tema.provide('escuro',()=><div><Etiqueta/>{controlled(aberto,(v)=>v?<Etiqueta/>:null)}
            <List each={itens} by={(i)=>i}>{(i)=><li>{i}<Etiqueta/></li>}</List></div>)}<Etiqueta/>
          <button id="alternar" onClick={()=>aberto.set(!aberto.get())}>alternar</button>
          <button id="mais" onClick={()=>itens.set([...itens.get(),itens.get().length+1])}>mais</button>
          {errorBoundary(()=><p id="fragil">{quebra.bind((v)=>{if(v)throw Error('valor inválido');return 'inteiro'})}</p>,
            (error,retry)=><p id="fragil">{(error as Error).message} <button onClick={()=>{quebra.set(false);retry()}}>tentar</button></p>)}
          <button id="quebrar" onClick={()=>quebra.set(true)}>quebrar</button>
          <a href="/painel">voltar</a></>}\n`,
    'contador.client.tsx':
      rt('h,signal') +
      `export default function Contador(){const n=signal(0);return <button id="contador" title={process.env.PUBLIC_NOME} onClick={()=>n.set(n.get()+1)}>{n}</button>}\n`,
    'webhook/route.server.ts': `export async function POST(request:Request){return Response.json({bytes:(await request.arrayBuffer()).byteLength})}\n`,
    'arquivos/[...caminho].server.tsx':
      rt('h,type ServerProps') +
      `export default function P({params}:ServerProps){return <p>{(params.caminho as string[]).join('|')}</p>}\n`,
    '_routes.server.ts': `export const protectedPaths=['/arquivos/privado']\n`,
  }
  for (const [path, text] of Object.entries(files)) await put('src/pages/' + path, text)
  await put('.env', 'PUBLIC_NOME=do-arquivo\nSEGREDO=nao-publicar\n')
  await put('.env.local', 'PUBLIC_NOME=local\n')
  const built = build()
  assert.equal(built.status, 0, built.stdout + built.stderr)
  await serve('start', async (base, log) => {
    const cookie = 'conta=ana'
    const send = (path, fields, headers = {}) => {
      const body = new FormData()
      for (const [name, value] of Object.entries(fields)) body.append(name, value)
      return fetch(base + path, { method: 'POST', body, redirect: 'manual', headers: { origin: base, cookie, ...headers } })
    }
    const get = (path, headers = { cookie }) => fetch(base + path, { redirect: 'manual', headers })

    // The middleware protects pages, actions and every spelling of the address.
    for (const path of ['/painel', '/painel/1', '/%70ainel/1']) {
      const res = await get(path, {})
      assert([303, 404].includes(res.status), path)
      if (res.status === 303) assert.match(res.headers.get('location'), /^\/entrar\?volta=%2Fpainel/)
    }
    assert.equal((await send('/painel?_action=contar', {}, { cookie: '' })).status, 401)
    const panel = await get('/painel')
    assert.equal(panel.headers.get('x-area'), 'painel')
    assert.match(await panel.text(), /<p id="conta">ana<\/p>/)
    assert.match(await (await get('/novidades')).text(), /<h1>Entrar<\/h1>/)
    assert.equal((await get('/arquivos/privado/x')).status, 401)
    assert.equal((await get('/arquivos/%70rivado/x')).status, 401)
    assert.match(await (await get('/arquivos/a%20b/@c')).text(), /a b\|@c/)

    // Forms work without JavaScript.
    const upload = new File([new Uint8Array(5)], 'nota.txt')
    const bad = await send('/painel?_action=criar', { nome: 'a"', anexo: upload })
    assert.equal(bad.status, 422)
    assert.equal(bad.headers.get('cache-control'), 'no-store')
    const html = await bad.text()
    assert.match(html, /<em id="erro-nome">Use ao menos 3 letras<\/em>/)
    assert.match(html, /value="a&quot;"/)
    const good = await send('/painel?x=1&_action=criar', { nome: 'Dois', anexo: upload })
    assert.deepEqual([good.status, good.headers.get('location')], [303, '/painel?x=1'])
    assert.match(await (await send('/painel?_action=criar', { nome: 'Dois', anexo: upload })).text(), /já existe/)
    assert.match(await (await get('/painel')).text(), /Dois<\/a>.*nota\.txt.*5/)
    const urlencoded = await fetch(base + '/painel?_action=contar', {
      method: 'POST',
      body: new URLSearchParams(),
      headers: { origin: base, cookie },
    })
    assert.match(await urlencoded.text(), /<output>2<\/output>/)
    const login = await send('/entrar?_action=entrar', { conta: 'ana', senha: 'errada' }, { cookie: '' })
    assert.equal(login.status, 422)
    assert(!(await login.text()).includes('errada'))
    for (const [path, fields, headers, status] of [
      ['/painel?_action=criar', { nome: 'x', anexo: new File([new Uint8Array(300000)], 'g') }, {}, 413],
      ['/painel?_action=proibida', {}, {}, 403],
      ['/painel?_action=contar', {}, { origin: 'https://evil.example' }, 403],
      ['/painel?_action=toString', {}, {}, 404],
      ['/painel?_action=nada', {}, {}, 404],
      ['/painel', {}, {}, 405],
      ['/painel?_action=falha', {}, {}, 500],
    ])
      assert.equal((await send(path, fields, headers)).status, status, path)
    assert.match(log(), /gravação falhou/)
    assert.equal((await fetch(base + '/painel?_action=contar', { method: 'POST', body: '{}', headers: { origin: base, cookie, 'content-type': 'application/json' } })).status, 415)
    assert.equal(await (await get('/ciclo')).text(), 'abab')
    const hook = await fetch(base + '/webhook', { method: 'POST', body: new Uint8Array(3) })
    assert.deepEqual(await hook.json(), { bytes: 3 })

    const { context, tab, open, errors, text } = await visitor(browser, base)
    await open('/painel')
    await tab.getByLabel('Conta').fill('bia')
    await tab.getByLabel('Senha').fill('errada')
    await tab.getByRole('button', { name: 'Entrar' }).click()
    await tab.getByText('Senha incorreta').waitFor()
    assert.equal(await tab.getByLabel('Conta').inputValue(), 'bia')
    assert.equal(await tab.evaluate(() => document.activeElement.name), 'senha')
    await tab.getByLabel('Senha').fill('segredo')
    await tab.getByRole('button', { name: 'Entrar' }).click()
    await tab.getByRole('heading', { name: 'Projetos' }).waitFor()
    assert.equal(await text('#conta'), 'bia')
    assert.equal(await tab.locator('#contador').getAttribute('title'), 'local')

    // The answer replaces the page. The layout keeps its state and the history does not grow.
    await tab.locator('#contador').click()
    const length = await tab.evaluate(() => history.length)
    await tab.locator('#criar input[name=nome]').fill('x')
    await tab.locator('#criar button').click()
    await tab.locator('#erro-nome').waitFor()
    await tab.locator('#criar input[name=nome]').fill('Três')
    await tab.locator('#criar input[type=file]').setInputFiles({ name: 'a.bin', mimeType: 'x/y', buffer: Buffer.alloc(300000) })
    await tab.locator('#criar button').click()
    await tab.getByText('O envio é maior que o permitido.').waitFor()
    await tab.locator('#criar input[type=file]').setInputFiles({ name: 'a.bin', mimeType: 'x/y', buffer: Buffer.alloc(1000) })
    await tab.evaluate(() => scrollTo(0, 120))
    await tab.locator('#criar button').click()
    await tab.getByText('a.bin 1000').waitFor()
    assert.equal(await tab.evaluate(() => scrollY), 120)
    await tab.locator('#contar button').click()
    await tab.waitForFunction(() => document.querySelector('output').textContent === '3')
    assert.equal(await text('#contador'), '1')
    assert.equal(await tab.evaluate(() => history.length), length)

    // In a modal, an error stays in the modal and success updates the page below.
    await tab.getByRole('link', { name: 'Três' }).click()
    await tab.locator('dialog input').fill('')
    await tab.locator('dialog form button').click()
    await tab.locator('dialog #erro-nome', { hasText: 'Informe o nome' }).waitFor()
    await tab.locator('dialog input').fill('Renomeado')
    await tab.locator('dialog form button').click()
    await tab.getByRole('link', { name: 'Renomeado' }).waitFor()
    assert.equal(await tab.locator('dialog').count(), 0)
    assert.equal(new URL(tab.url()).pathname, '/painel')

    // Client state: derived values, effects, reactive attributes, context and error boundary.
    const ssr = await (await get('/painel/ajustes')).text()
    assert.match(ssr, /<p id="total" class="barato" data-total="20">20<\/p>/)
    assert.match(ssr, /<i class="tema">escuro<\/i>/)
    await open('/painel/ajustes')
    const total = () => tab.evaluate(() => document.documentElement.dataset.total)
    assert.equal(await total(), '20:1')
    await tab.locator('#ambos').click()
    assert.deepEqual([await total(), await text('#total')], ['60:2', '60'])
    assert.equal(await tab.locator('#total').getAttribute('class'), 'caro')
    assert.equal(await tab.locator('#total').getAttribute('data-total'), '60')
    await tab.locator('#texto').fill('olá')
    assert.equal(await text('#eco'), 'olá')
    await tab.locator('#limpar').click()
    assert.equal(await tab.locator('#texto').inputValue(), '')
    await tab.locator('#mais').click()
    await tab.locator('#alternar').click()
    await tab.locator('#alternar').click()
    assert.deepEqual(await tab.locator('.tema').allInnerTexts(), ['escuro', 'escuro', 'escuro', 'escuro', 'escuro', 'claro'])
    assert.deepEqual(errors, [])
    await tab.locator('#quebrar').click()
    assert.match(await text('#fragil'), /valor inválido/)
    await tab.getByRole('button', { name: 'tentar' }).click()
    assert.equal(await text('#fragil'), 'inteiro')
    assert.match(errors.splice(0).join(), /valor inválido/)
    await tab.getByRole('link', { name: 'voltar' }).click()
    await tab.getByRole('heading', { name: 'Projetos' }).waitFor()
    assert.equal(await tab.evaluate(() => document.documentElement.dataset.limpo), '2')
    assert.deepEqual(errors, [])
    await context.close()
  })
  await put('src/pages/vazou.tsx', rt('h') + `export default function P(){const {SEGREDO}=process.env;return <p>{SEGREDO}</p>}\n`)
  const leaked = build()
  assert.notEqual(leaked.status, 0)
  assert.match(leaked.stdout + leaked.stderr, /process\.env\.PUBLIC_NAME directly/)
  await remove()
  console.log('OK · SaaS: groups, middleware, forms, uploads, modal, client state, webhook and environment')
}

const browser = await launchBrowser()
try {
  for (const [name, run] of Object.entries({ content, saas })) if (!only || only === name) await run(browser)
} finally {
  await browser.close()
}
