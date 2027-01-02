// Texts in MDX, fonts of Google and typed addresses, in an app installed from the packages.
import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { copyFile, mkdir, readFile, rm, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { routeCss } from './ssr/route-css.mjs'
import { fallback, googleAddress } from './ssr/fonts.mjs'
import { fontMirror, installedApp, launchBrowser } from './tools/installed-app.mjs'

const rt = (names) => `import {${names}} from '@tessurix/runtime'\n`
const has = (text, part) => assert(text.includes(part), part + '\n' + text)
// Preserve rule boundaries, cascade order, escaped selectors, strings and nested conditions.
const extract = routeCss('@layer theme{.unused{color:red}.kept,.other{content:"}{"}@media print{.gone{margin:0}.kept{margin:3px}}}.complex:hover{color:red}.x\\:y{display:flex}/* } */')
const documentFor = (body) => '<html><head><script type="module"></script></head><body data-tx-page="">' + body + '</body></html>'
assert.equal(extract(documentFor('<p class="kept">'), String), '@layer theme{.kept,.other{content:"}{"}@media print{.kept{margin:3px}}}.complex:hover{color:red}.x\\:y{display:flex}/* } */')
for (const body of ['<p class="ke&#112;t">', '<div data-tx-island>', '<script></script>', '<template>']) assert.equal(extract(documentFor(body), String), undefined)
assert.equal(routeCss('.bad{color:red'), undefined)
assert.equal(
  googleAddress({ family: 'Open Sans', weight: ['700', 400], style: ['italic', 'normal'], display: 'swap' }).split('?')[1],
  'family=Open+Sans:ital,wght@0,400;0,700;1,400;1,700&display=swap',
)
assert.equal(googleAddress({ family: 'Inter', weight: '100..900', axes: { opsz: '14..32', GRAD: 0 }, display: 'swap' }).split('?')[1], 'family=Inter:opsz,wght,GRAD@14..32,100..900,0&display=swap')
assert.throws(() => googleAddress({ family: 'Inter', weight: '400&x=1' }), /Invalid/)
const inter = fallback('Inter', await readFile('public/fonts/inter.woff2'))
const ratio = Number(/size-adjust:([\d.]+)%/.exec(inter)[1])
assert(Math.abs(ratio - 107.1) < 1, inter)

const { app, put, build, serve, remove } = await installedApp('conteudo', { '@mdx-js/mdx': '^3.1.1', 'remark-gfm': '^4.0.1' })
const mirror = await fontMirror()
const env = { TESSURIX_GOOGLE_FONTS: mirror.url }
await rm(join(app, 'src/pages'), { recursive: true })
await mkdir(join(app, 'public/fonts'), { recursive: true })
await copyFile('public/fonts/inter.woff2', join(app, 'public/fonts/local.woff2'))
const spec = JSON.parse(await readFile(join(app, 'package.json'), 'utf8'))
await writeFile(join(app, 'package.json'), JSON.stringify({ ...spec, tessurix: { mdx: { remarkPlugins: ['remark-gfm'] } } }))
for (const [path, text] of Object.entries({
  'pages/_routes.server.ts':
    rt('googleFont,localFont') +
    `export const typedRoutes = true
export const protectedPaths=['/privado']
export const site={fonts:[googleFont({family:'Inter Tight',weight:'100..900',variable:'--texto'}),localFont({family:'Titulo',src:'/fonts/local.woff2',weight:'100 900',preload:false,fallback:'Times New Roman'})]}\n`,
  'pages/index.server.tsx':
    rt('h,Link,type Route') +
    `import Aviso,{metadata} from '../textos/aviso.mdx'
    export default function I(){return <main style="font-family:var(--texto)"><h1>Início</h1><Aviso components={{strong:({children}:{children:never})=><b class="meu">{children}</b>}}/><i>{String(metadata?.title)}</i>
    <Link href="/guia">Guia</Link><Link href="/textos/um?a=1">Um</Link><Link href="#x">x</Link><Link href="https://site.example">y</Link><Link href={('/fora' as string) as Route}>z</Link></main>}\n`,
  'pages/_layout.server.tsx': rt('h,type LayoutProps') + `export default function L({children}:LayoutProps){return <div id="moldura">{children}</div>}\n`,
  'pages/conta.client.tsx': rt('h,signal') + `export default function C({inicio}:{inicio:number}){const n=signal(inicio);return <button onClick={()=>n.set(n.get()+1)}>{n.bind((x)=>'cliques '+x)}</button>}\n`,
  'pages/guia.mdx': `import Conta from './conta.client.js'

export const metadata = { title: 'Guia', description: 'Texto' }

# Guia *rápido*

Olá, **mundo** em {props.path} com \`<código>\`.

| a | b |
| - | -: |
| 1 | 2 |

<div className="caixa" style={{ marginTop: 4, lineHeight: 2 }}>

- item

</div>

<Conta inicio={3} />
`,
  'pages/privado/nota.mdx': '# Nota\n',
  'pages/textos/[nome].server.tsx':
    rt('h,notFound,type ServerProps') +
    `const nomes=['um','dois']
    export const generateStaticParams=()=>nomes.map((nome)=>({nome}))
    export default async function T({params}:ServerProps<{nome:string}>){if(!nomes.includes(params.nome))notFound();const {default:Texto}=await import(\`../../textos/\${params.nome}.mdx\`);return <article><Texto/></article>}\n`,
  'mdx-components.tsx': rt('h,type Child') + `export function useMDXComponents(){return {h1:({children}:{children?:Child})=><h1 class="titulo">{children}</h1>}}\n`,
  'textos/aviso.mdx': "export const metadata = { title: 'Aviso' }\n\nTexto **importante**.\n",
  'textos/um.mdx': '# Texto um\n',
  'textos/dois.mdx': '# Texto dois\n',
}))
  await put('src/' + path, text)
let result = build(env)
assert.equal(result.status, 0, result.stdout + result.stderr)
const types = await readFile(join(app, 'src/tessurix-routes.d.ts'), 'utf8')
for (const line of ['| "/"', '| "/guia"', '| "/privado/nota"', '| `/textos/$' + '{string}`']) has(types, line)
assert(!types.includes('conta'), types)
// Each part of the address is compared, not only its start.
const typed = (code) => put('src/enderecos.ts', "import {navigate,type Route} from '@tessurix/runtime'\nexport const ir=(id:string,rota:Route)=>{" + code + '}\n')
await typed("navigate(rota);navigate('/textos/um?a=1#b');navigate(`/textos/$" + "{id}`);navigate(`/textos/$" + "{id}?q=$" + "{id}`);navigate('?x=1');navigate('/privado/nota')")
result = build(env)
assert.equal(result.status, 0, result.stdout + result.stderr)
for (const wrong of ["'/textos/um/dois'", '`/textos/$' + '{id}/dois`', "'/textos/'", "'/guia/x'", "'/nada'", 'id']) {
  await typed('navigate(' + wrong + ')')
  result = build(env)
  assert.notEqual(result.status, 0, wrong)
  assert.match(result.stdout + result.stderr, /enderecos\.ts.*TS2345/, wrong)
}
await rm(join(app, 'src/enderecos.ts'))
result = build(env)
assert.equal(result.status, 0, result.stdout + result.stderr)

const visit = async (url) => {
  const home = await (await fetch(url)).text()
  has(home, '<p>Texto <b class="meu">importante</b>.</p>')
  has(home, '<i>Aviso</i>')
  const [, font] = /<link data-tx-head rel="preload" as="font" type="font\/woff2" crossorigin href="(\/_tessurix\/fonts\/[a-f0-9]{24}\.woff2)">/.exec(home)
  assert.equal(home.match(/rel="preload" as="font"/g).length, 1)
  const file = await fetch(url + font)
  assert.deepEqual([file.status, file.headers.get('content-type')], [200, 'font/woff2'])
  assert.match(file.headers.get('cache-control'), /max-age=31536000/)
  const css = await (await fetch(url + '/_tessurix/fonts.css')).text()
  assert(!css.includes('http'), css)
  for (const part of ['font-family:"Inter Tight Fallback";src:local("Arial")', 'font-family:"Titulo Fallback";src:local("Times New Roman")', ':root{--texto:"Inter Tight","Inter Tight Fallback"}', 'unicode-range:U+0000-00FF,U+0131'])
    has(css, part)
  const guide = await fetch(url + '/guia')
  const html = (await guide.text()).replaceAll('<!--sep-->', '')
  for (const part of ['<title>Guia</title>', 'content="Texto"', '<div id="moldura">', '<h1 class="titulo">Guia <em>rápido</em></h1>', '<strong>mundo</strong> em /guia', '<code>&lt;código&gt;</code>', '<table>', '<div class="caixa" style="margin-top:4px;line-height:2">', '<li>item</li>'])
    has(html, part)
  has(await (await fetch(url + '/textos/dois')).text(), 'Texto dois</h1>')
  assert.equal((await fetch(url + '/textos/tres')).status, 404)
  const browser = await launchBrowser()
  try {
    const page = await browser.newPage()
    await page.goto(url + '/guia')
    await page.click('text=cliques 3')
    await page.waitForSelector('text=cliques 4')
    await page.goto(url)
    assert(await page.evaluate(() => document.fonts.ready.then(() => document.fonts.check('16px "Inter Tight"'))))
  } finally {
    await browser.close()
  }
}
await serve('start', async (url) => {
  await visit(url)
  assert.notEqual((await fetch(url + '/privado/nota', { redirect: 'manual' })).status, 200)
  const guide = await fetch(url + '/guia')
  assert.equal(guide.headers.get('x-tessurix-cache'), 'SSG')
  // A document has its CSS, allowed by hash. An internal navigation receives only the links.
  const html = await guide.text()
  assert(!html.includes('rel="stylesheet"'), html)
  const sheets = [...html.matchAll(/<style data-tx-(?:css|fonts)>([\s\S]*?)<\/style>/g)]
  assert.equal(sheets.length, 2)
  for (const [, css] of sheets)
    has(guide.headers.get('content-security-policy'), "'sha256-" + createHash('sha256').update(css).digest('base64') + "'")
  const inside = await (await fetch(url + '/guia', { headers: { 'sec-fetch-dest': 'empty' } })).text()
  assert(!inside.includes('<style'), inside)
  assert.equal(inside.match(/rel="stylesheet"/g).length, 2)
  const browser = await launchBrowser()
  try {
    const page = await browser.newPage()
    const requests = []
    const problems = []
    page.on('request', (request) => requests.push(new URL(request.url()).pathname))
    page.on('console', (message) => message.type() === 'error' && !message.location().url.endsWith('/favicon.ico') && problems.push(message.text() + ' ' + message.location().url))
    await page.goto(url)
    const look = () => page.evaluate(() => [document.styleSheets.length, getComputedStyle(document.documentElement).getPropertyValue('--texto')])
    const before = await look()
    assert.equal(before[0], 2)
    has(before[1], 'Inter Tight')
    await page.evaluate(() => (globalThis.same = true))
    await page.click('text=Guia')
    await page.waitForSelector('.titulo')
    assert(await page.evaluate(() => globalThis.same))
    assert.deepEqual(await look(), before)
    assert(!requests.some((path) => path.endsWith('.css')), requests.join())
    assert.deepEqual(problems, [])
  } finally {
    await browser.close()
  }
})
process.env.TESSURIX_GOOGLE_FONTS = mirror.url
await serve('dev', async (url) => {
  await visit(url)
  await put('src/textos/aviso.mdx', "export const metadata = { title: 'Aviso' }\n\nTexto **novo**.\n")
  for (let i = 0; ; i++) {
    if ((await (await fetch(url)).text()).includes('>novo</b>')) break
    assert(i < 100, 'edited text')
    await new Promise((done) => setTimeout(done, 100))
  }
})
// Mistakes stop the build with a message that names the cause.
const index = await readFile(join(app, 'src/pages/index.server.tsx'), 'utf8')
const fails = async (path, text, expected) => {
  const old = await readFile(join(app, path), 'utf8').catch(() => undefined)
  await put(path, text)
  result = build(env)
  assert.equal(result.status, 1, path)
  assert.match(result.stdout + result.stderr, expected)
  if (old === undefined) await rm(join(app, path))
  else await put(path, old)
}
await fails('src/pages/index.server.tsx', index.replace('"/guia"', '"/gia"'), /index\.server\.tsx.*"\/gia"/)
await fails('src/pages/guia.mdx', '# Guia\n\n<div>\n', /src\/pages\/guia\.mdx:\d+/)
const config = await readFile(join(app, 'src/pages/_routes.server.ts'), 'utf8')
await fails('src/pages/_routes.server.ts', config.replace('Inter Tight', 'Falta'), /baixar a fonte Falta/)
mirror.stop()
// Without the option, the addresses are free again. The fonts come from the copy of the last build.
await put('src/pages/_routes.server.ts', config.replace('typedRoutes = true', 'typedRoutes = false'))
await put('src/pages/index.server.tsx', index.replace('"/guia"', '"/gia"'))
result = build(env)
assert.equal(result.status, 0, result.stdout + result.stderr)
await assert.rejects(readFile(join(app, 'src/tessurix-routes.d.ts')))
// A relative address in the CSS only works from its own file.
const links = async (expected) => {
  result = build(env)
  assert.equal(result.status, 0, result.stdout + result.stderr)
  await serve('start', async (url) => {
    const html = await (await fetch(url + '/guia')).text()
    assert.deepEqual([...html.matchAll(/rel="stylesheet" href="([^"]+)"/g)].map(([, path]) => path), expected)
  })
}
const style = await readFile(join(app, 'src/style.css'), 'utf8')
await put('src/style.css', style + '\n.relativo{background:url(foto.png)}\n')
await links(['/style.css'])
await put('src/style.css', style)
await put('src/pages/_routes.server.ts', config.replace('typedRoutes = true', 'inlineCss = false'))
const combined = '/_tessurix-style.css'
await links([combined])
await put('src/pages/_routes.server.ts', config.replace('typedRoutes = true', 'typedRoutes = false'))
await put('src/pages/index.server.tsx', index.replace('</main>', '<Link href="/simples">Simples</Link></main>'))
await put('src/pages/simples.server.tsx', rt('h,Link') + 'export const stylesheet=false;export default function Simple(){return <main><Link href="/">Voltar</Link></main>}')
await put('src/pages/relativa.server.tsx', rt('h') + 'export const criticalCss="main{background:url(./foto.png)}";export default function Relative(){return <main>Foto</main>}')
await put('src/pages/leitura.server.tsx', rt('h,Link') + 'export const criticalCss=":root{--project:yes}";export default function Reading(){return <main class="item99"><Link href="/guia">Guia</Link></main>}')
await put('src/pages/um.server.tsx', rt('h,Link') + 'export default function One(){return <main class="item31"><Link href="/dois" prefetch="none">Seguinte</Link></main>}')
await put('src/pages/dois.server.tsx', rt('h,Link') + 'export default function Two(){return <main class="item77"><Link href="/um" prefetch="intent">Anterior</Link></main>}')
await put('src/pages/inteira.server.tsx', rt('h') + 'export const criticalCss=false;export default function Full(){return <main>Inteira</main>}')
await put('src/pages/nota.server.tsx', rt('h') + 'export default function Note(){return <main class="item31">Nota</main>}')
await put('src/pages/formulario.server.tsx', rt('h') + 'export default function Form(){return <form action="/nota"><button>Abrir</button></form>}')
await put('src/pages/manual.server.tsx', rt('h') + 'export const criticalCss=":root{--project:yes}";export default function Manual(){return <main>Manual</main>}')
const large = style + '\n:root{--project:yes}\n' + Array.from({ length: 2500 }, (_, i) => '.item' + i + '{margin:' + i + 'px}').join('')
await put('src/style.css', large)
await links([combined])
await serve('start', async (url) => {
  const css = async (path) => {
    const response = await fetch(url + path)
    assert.equal(response.status, 200)
    return response.text()
  }
  const project = await css('/style.css')
  const fonts = await css('/_tessurix/fonts.css')
  assert(project.length > 40 * 1024)
  assert.equal(await css(combined), project + '\n' + fonts)
  const simple = await (await fetch(url + '/simples')).text()
  has(simple, 'href="/_tessurix/fonts.css"')
  assert(!simple.includes(combined) && !simple.includes('href="/style.css"'))
  const browser = await launchBrowser()
  try {
    const page = await browser.newPage()
    const requests = []
    page.on('request', (request) => {
      if (request.resourceType() === 'stylesheet') requests.push(new URL(request.url()).pathname)
    })
    await page.goto(url)
    await page.evaluate(() => (globalThis.original = document.querySelector('[data-tx-combined]')))
    const check = async (value) => {
      const [project, family] = await page.evaluate(() => {
        const style = getComputedStyle(document.documentElement)
        return [style.getPropertyValue('--project').trim(), style.getPropertyValue('--texto')]
      })
      assert.equal(project, value)
      has(family, 'Inter Tight')
    }
    await check('yes')
    await page.click('text=Simples')
    await page.waitForSelector('text=Voltar')
    await check('')
    await page.click('text=Voltar')
    await page.waitForSelector('text=Simples')
    await check('yes')
    await page.click('text=Guia')
    await page.waitForSelector('.titulo')
    await check('yes')
    assert(await page.evaluate(() => globalThis.original === document.querySelector('[data-tx-combined]')))
    assert.deepEqual(requests, [combined, '/_tessurix/fonts.css'])
    const note = await fetch(url + '/nota')
    const markup = await note.text()
    const [, bootstrap] = /<script type="module" data-tx-reading>([\s\S]*?)<\/script>/.exec(markup)
    assert(!markup.includes('/_tessurix/navigation.js'))
    has(markup, '<style data-tx-critical>')
    has(note.headers.get('content-security-policy'), "'sha256-" + createHash('sha256').update(bootstrap).digest('base64') + "'")
    const navigation = '/_tessurix/navigation.js'
    for (const path of ['/um', '/guia', '/formulario', '/manual']) has(await (await fetch(url + path)).text(), navigation)
    const partial = await (await fetch(url + '/nota', { headers: { 'sec-fetch-dest': 'empty' } })).text()
    has(partial, navigation)
    assert(!partial.includes('data-tx-reading'))
    const reading = await browser.newPage()
    const scripts = []
    reading.on('request', (request) => {
      if (request.resourceType() === 'script') scripts.push(request.url())
    })
    await reading.addInitScript(() => localStorage.setItem('tessurix-theme', 'contrast'))
    await reading.goto(url + '/nota')
    await reading.waitForFunction(() => performance.getEntriesByName('tessurix:boot').length)
    assert.equal(await reading.locator('html').getAttribute('data-theme'), 'contrast')
    assert.equal(await reading.locator('main').evaluate((el) => getComputedStyle(el).marginTop), '31px')
    await reading.context().setOffline(true)
    await reading.waitForFunction(() => document.documentElement.hasAttribute('data-offline'))
    await reading.context().setOffline(false)
    await reading.waitForFunction(() => !document.documentElement.hasAttribute('data-offline'))
    assert.deepEqual(scripts, [])
    await reading.close()
    const first = await fetch(url + '/um')
    const [, subset] = /<style data-tx-critical>([\s\S]*?)<\/style>/.exec(await first.text())
    assert(subset.length <= 40 * 1024 && subset.endsWith(fonts))
    has(subset, '.item31{')
    assert(!subset.includes('.item77{'))
    has(first.headers.get('content-security-policy'), "'sha256-" + createHash('sha256').update(subset).digest('base64') + "'")
    const other = await (await fetch(url + '/dois')).text()
    has(other, '.item77{')
    assert(!other.includes('.item31{'))
    const whole = await (await fetch(url + '/inteira')).text()
    has(whole, '<link data-tx-combined rel="stylesheet"')
    assert(!whole.includes('data-tx-critical'))
    const tab = await browser.newPage()
    const blocked = Promise.withResolvers()
    let downloads = 0
    await tab.route('**' + combined, async (route) => {
      downloads++
      await blocked.promise
      await route.continue()
    })
    const margin = () => tab.locator('main').evaluate((item) => getComputedStyle(item).marginTop)
    try {
      await tab.goto(url + '/um')
      assert.equal(await margin(), '31px')
      assert.equal(downloads, 0)
      await tab.evaluate(() => (globalThis.same = true))
      await tab.hover('text=Seguinte')
      assert.equal(downloads, 0)
      await Promise.all([tab.waitForRequest('**' + combined), tab.click('text=Seguinte')])
      assert.equal(await margin(), '31px')
    } finally {
      blocked.resolve()
    }
    await tab.waitForSelector('.item77')
    assert.equal(await margin(), '77px')
    assert(await tab.evaluate(() => globalThis.same))
    assert.equal(await tab.locator('style[data-tx-critical]').count(), 0)
    await tab.goBack()
    await tab.waitForSelector('.item31')
    assert.equal(downloads, 1)
    const intent = await browser.newPage()
    await intent.goto(url + '/dois')
    assert.equal(await intent.locator('style[data-tx-critical]').count(), 1)
    await Promise.all([intent.waitForRequest('**' + combined), intent.hover('text=Anterior')])
    await intent.waitForSelector('style[data-tx-critical]', { state: 'detached' })
    assert.equal(await intent.locator('main').evaluate((item) => getComputedStyle(item).marginTop), '77px')
    const noScript = await browser.newPage({ javaScriptEnabled: false })
    await noScript.goto(url + '/um')
    assert.equal(await noScript.locator('main').evaluate((item) => getComputedStyle(item).marginTop), '31px')
    const relative = await (await fetch(url + '/relativa')).text()
    assert(!relative.includes('data-tx-critical') && !relative.includes('data-tx-deferred'))
    has(relative, '<link data-tx-combined rel="stylesheet"')
    const response = await fetch(url + '/leitura')
    const html = await response.text()
    const [, initial] = /<style data-tx-critical>([\s\S]*?)<\/style>/.exec(html)
    assert.equal(initial, ':root{--project:yes}\n' + fonts)
    has(response.headers.get('content-security-policy'), "'sha256-" + createHash('sha256').update(initial).digest('base64') + "'")
    has(html, '<noscript><link data-tx-combined rel="stylesheet" href="' + combined + '"></noscript>')
    const inside = await (await fetch(url + '/leitura', { headers: { 'sec-fetch-dest': 'empty' } })).text()
    assert(!inside.includes('data-tx-critical') && !inside.includes('data-tx-deferred'))
    has(inside, '<link data-tx-combined rel="stylesheet"')
    const reader = await browser.newPage()
    const gate = Promise.withResolvers()
    let count = 0
    await reader.route('**' + combined, async (route) => {
      count++
      await gate.promise
      await route.continue()
    })
    const color = () => reader.evaluate(() => getComputedStyle(document.documentElement).getPropertyValue('--project').trim())
    try {
      await reader.goto(url + '/leitura', { waitUntil: 'commit' })
      await reader.waitForSelector('main')
      assert.equal(await color(), 'yes')
      assert.equal(await reader.locator('style[data-tx-critical]').count(), 1)
    } finally {
      gate.resolve()
    }
    await reader.waitForSelector('style[data-tx-critical]', { state: 'detached' })
    assert.equal(await color(), 'yes')
    await reader.click('text=Guia')
    await reader.waitForSelector('.titulo')
    assert.equal(count, 1)
    const plain = await browser.newPage({ javaScriptEnabled: false })
    await plain.goto(url + '/leitura')
    assert.equal(await plain.locator('.item99').evaluate((element) => getComputedStyle(element).marginTop), '99px')
  } finally {
    await browser.close()
  }
})
await put('src/pages/_routes.server.ts', 'export const typedRoutes = false')
await links(['/style.css'])
await remove()
console.log('OK content: MDX pages and texts, Google fonts served by the site, and typed addresses')
