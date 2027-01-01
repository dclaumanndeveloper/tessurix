// i18n of _routes.server.ts: addresses, first visit, rules, links, search engines, domains and export.
import assert from 'node:assert/strict'
import { readFile, rm } from 'node:fs/promises'
import { request } from 'node:http'
import { join } from 'node:path'
import { installedApp, launchBrowser } from './tools/installed-app.mjs'

const rt = (names) => `import {${names}} from '@tessurix/runtime'\n`
const has = (text, ...parts) => parts.forEach((part) => assert(text.includes(part), part + '\n' + text.replace(/<style.*?<\/style>/gs, '')))
const { app, put, build, serve, remove } = await installedApp('idiomas', {
  '@tessurix/react': 'latest', react: '^19', 'react-dom': '^19', '@types/react': '^19', '@types/react-dom': '^19',
})
const config = (i18n, extra = '') => `import type {I18n,Redirect,Rewrite,HeaderRule} from '@tessurix/runtime'
export const typedRoutes=true
export const site={origin:'https://site.example'}
export const i18n:I18n=${i18n}
${extra}`
const three = `{locales:['en','fr','pt-BR'],defaultLocale:'en'}`
const rules = `export const protectedPaths=['/cofre']
export const redirects:Redirect[]=[{source:'/antigo',destination:'/sobre',permanent:true},{source:'/fr/so',destination:'/en/sobre',permanent:false,locale:false}]
export const rewrites:Rewrite[]=[{source:'/apelido',destination:'/sobre'}]
export const headers:HeaderRule[]=[{source:'/sobre',headers:[{key:'x-regra',value:'sim'}]}]
`
const files = {
  '_routes.server.ts': config(three, rules),
  '[locale]/_layout.server.tsx': rt('h,Link,Form,getLocale,type LayoutProps') + `import Ilha from './ilha.client.js'
    export default function L({children}:LayoutProps){return <div><b id="idioma">{getLocale()}</b><nav><Link href="/">Início</Link> <Link id="sobre" href="/sobre">Sobre</Link> <Link href="/sobre?a=1#b">Parte</Link>
      <Link id="fr" href="/sobre" locale="fr">Français</Link> <Link id="en" href="/" locale="en">English</Link> <Link href="/fr/sobre">Fixo</Link> <Link href="/sobre" locale={false}>Cru</Link> <Link href="/admin">Admin</Link> <a href="/crua">Crua</a></nav>
      <Form action="/busca"><input name="q"/></Form><Ilha/>{children}</div>}\n`,
  'reacao.tsx': `/** @jsxRuntime automatic */\n/** @jsxImportSource react */
    import {Link} from '@tessurix/react/link'\nimport {useLocale,useRouter} from '@tessurix/react/navigation'
    export function R(){const l=useLocale();const r=useRouter();return <p><i id="react">{l}</i><Link id="rl" href="/item/3">Item</Link><button id="ir" onClick={()=>r.push('/sobre',{locale:'pt-BR'})}>Ir</button></p>}\n`,
  '[locale]/ilha.client.tsx': rt('h,useLocale,navigate') + `import {reactComponent} from '@tessurix/react'\nimport {R} from '../../reacao.js'\nconst V=reactComponent(R)
    export default function I(){const l=useLocale();return <div><em id="ilha">{l.bind((x)=>x)}</em><button id="item" onClick={()=>navigate('/item/7')}>Item</button><V/></div>}\n`,
  '[locale]/index.server.tsx': rt('h,type ServerProps') + `export default function P({locale}:ServerProps){return <h1>Home {locale}</h1>}\n`,
  '[locale]/sobre.server.tsx': rt('h,usePathname,type ServerProps') + `export const metadata={title:'Sobre'}
    export const prerender=true
    export const generateStaticParams=()=>[{locale:'en'},{locale:'fr'},{locale:'pt-BR'}]
    export default function P({params,path}:ServerProps){return <h1>Sobre {String(params.locale)} {path}</h1>}\n`,
  '[locale]/item/[id].server.tsx': rt('h,type ServerProps') + `export const revalidate=60\nexport const generateStaticParams=()=>[{id:'1'}]
    export default function P({params}:ServerProps){return <h1 data-hora={String(performance.now())}>Item {String(params.id)} {String(params.locale)}</h1>}\n`,
  '[locale]/entrar.server.tsx': rt('redirect') + `export default function P(){return redirect('/sobre')}\n`,
  '[locale]/cofre.server.tsx': rt('h') + `export default function P(){return <h1>Cofre</h1>}\n`,
  '[locale]/busca.server.tsx': rt('h,Form,formAction,redirect,revalidatePath,type ServerProps') + `const voltar=formAction(async()=>{await revalidatePath('/item/1');redirect('/sobre')},{key:'voltar',authorize:()=>true})
    export default function P({query}:ServerProps){return <Form action={voltar}><h1>Busca {query.get('q')??''}</h1></Form>}\n`,
  '[locale]/memoria.server.tsx': rt('h,cache,Link,type ServerProps') + `const Menu=cache(async(locale:string,certo:boolean)=><Link href="/sobre" locale={certo?locale:undefined}>Menu {locale}</Link>,{key:'menu'})
    export default async function P({params,query}:ServerProps){return <div>{await Menu(String(params.locale),!query.has('erro'))}</div>}\n`,
  '[locale]/_not-found.server.tsx': rt('h,getLocale') + `export default function N(){return <h1>Nada {getLocale()}</h1>}\n`,
  'admin.server.tsx': rt('h') + `export default function P(){return <h1>Admin</h1>}\n`,
  'api/escolha.server.ts': rt('matchLocale,localePath') + `export function GET(r:Request){return Response.json([matchLocale(r.headers.get('accept-language'),['en-US','nl','pt-BR'],'en-US'),localePath('/sobre?x=1','fr'),localePath('/sobre','en'),localePath('/api/x','fr'),localePath('/','en')])}\n`,
}
await rm(join(app, 'src/pages'), { recursive: true })
for (const [path, body] of Object.entries(files)) await put(path === 'reacao.tsx' ? 'src/reacao.tsx' : 'src/pages/' + path, body)

const get = (base, path, headers = {}) => fetch(base + path, { redirect: 'manual', headers })
const goes = async (base, path, to, headers, status = 307) => {
  const answer = await get(base, path, headers)
  assert.deepEqual([answer.status, answer.headers.get('location')], [status, to], path)
  return answer
}
const shows = async (base, path, text, headers, status = 200) => {
  const answer = await get(base, path, headers)
  const html = (await answer.text()).replace(/<!--.*?-->| data-tx-head| data-prefetch="auto"/g, '')
  assert.equal(answer.status, status, path + ' ' + answer.headers.get('location') + html)
  has(html, text)
  return { answer, html }
}
const french = { 'accept-language': 'fr-CA,fr;q=0.9,en;q=0.5' }
try {
  let result = build()
  assert.equal(result.status, 0, result.stdout + result.stderr)
  const types = await readFile(join(app, 'src/tessurix-routes.d.ts'), 'utf8')
  has(types, '"/sobre"', '"/item/[id]"', '"/[locale]/item/[id]"', '"/admin"')

  await serve('start', async (base, log) => {
    // One address for each page: the default language has no prefix.
    const { html } = await shows(base, '/sobre', 'Sobre en /sobre')
    has(html, '<html lang="en"', '<link rel="canonical" href="https://site.example/sobre"', 'hreflang="fr" href="https://site.example/fr/sobre"', 'hreflang="pt-BR" href="https://site.example/pt-BR/sobre"', 'hreflang="en" href="https://site.example/sobre"')
    has(html, 'href="/"', 'href="/sobre?a=1#b"', 'id="fr" href="/fr/sobre"', 'id="en" href="/en"', 'href="/fr/sobre">Fixo')
    const fr = (await shows(base, '/fr/sobre', 'Sobre fr /fr/sobre')).html
    has(fr, '<html lang="fr"', '<b id="idioma">fr</b>', 'href="/fr"', 'id="sobre" href="/fr/sobre"', 'href="/fr/sobre?a=1#b"', 'action="/fr/busca"', 'id="rl" href="/fr/item/3"', 'href="/sobre">Cru', 'href="/crua"', '<em id="ilha">fr</em>', '<i id="react">fr</i>')
    await goes(base, '/en/sobre?x=1', '/sobre?x=1')
    for (const bad of ['/en//evil.com/phish', '/en/%5Cevil.com/phish', '/en/\\evil.com/phish', '/pt//evil.com/phish']) {
      const answer = await get(base, bad)
      assert.equal(answer.headers.get('location'), null, bad)
      assert.equal(answer.status, 404, bad)
    }
    await goes(base, '/FR/sobre', '/fr/sobre', {}, 308)
    await goes(base, '/pt-br/sobre', '/pt-BR/sobre', {}, 308)
    await shows(base, '/item/9', 'Item 9 en')
    await shows(base, '/fr/item/9', 'Item 9 fr')
    // The first visit, and the choice of the visitor.
    await shows(base, '/', 'Home en')
    await goes(base, '/', '/fr', french)
    await goes(base, '/?a=1', '/pt-BR?a=1', { 'accept-language': 'pt' })
    await goes(base, '/', '/pt-BR', { ...french, cookie: 'a=b; locale=pt-BR' })
    await shows(base, '/', 'Home en', { ...french, cookie: 'locale=en' })
    await shows(base, '/', 'Home en', { ...french, 'sec-fetch-site': 'same-origin' })
    await shows(base, '/sobre', 'Sobre en', french)
    has((await goes(base, '/en', '/', french)).headers.get('set-cookie'), 'locale=en')
    assert.equal((await get(base, '/en', { 'x-tessurix-prefetch': 'shell' })).headers.get('set-cookie'), null)
    // The rest of the server.
    await shows(base, '/admin', 'Admin')
    await goes(base, '/fr/admin', '/admin')
    await shows(base, '/fr/nada', 'Nada fr', {}, 404)
    await shows(base, '/nada', 'Nada en', {}, 404)
    for (const path of ['/cofre', '/fr/cofre']) assert.equal((await get(base, path)).status, 401, path)
    await goes(base, '/entrar', '/sobre', {}, 303)
    await goes(base, '/fr/entrar', '/fr/sobre', {}, 303)
    await goes(base, '/antigo', '/sobre', {}, 308)
    await goes(base, '/fr/antigo', '/fr/sobre', {}, 308)
    await goes(base, '/fr/so', '/en/sobre')
    await shows(base, '/apelido', 'Sobre en')
    const alias = await shows(base, '/fr/apelido', 'Sobre fr')
    assert.equal(alias.answer.headers.get('x-regra'), null)
    assert.equal((await get(base, '/fr/sobre')).headers.get('x-regra'), 'sim')
    assert.equal((await get(base, '/sobre')).headers.get('x-regra'), 'sim')
    assert.deepEqual(await (await get(base, '/api/escolha', { 'accept-language': 'nl-BE,pt;q=0.9' })).json(), ['nl', '/fr/sobre?x=1', '/sobre', '/api/x', '/en'])
    const map = await (await get(base, '/sitemap.xml')).text()
    has(map, '<loc>https://site.example/sobre</loc>', '<loc>https://site.example/fr/sobre</loc>')
    assert(!map.includes('https://site.example/en'), map)
    has(await (await get(base, '/robots.txt')).text(), 'Disallow: /fr/cofre')
    // What cache() stores has no page, so the language comes in the arguments.
    await shows(base, '/fr/memoria', '<a href="/fr/sobre">Menu fr</a>')
    await shows(base, '/memoria', '<a href="/sobre">Menu en</a>')
    assert.equal((await get(base, '/fr/memoria?erro')).status, 500)
    has(log(), 'pass the locale as an argument')
    // Both addresses of the default language share what is stored, and a form names it without the language.
    const stored = async (path) => /data-hora="([^"]+)/.exec(await (await get(base, path)).text())[1]
    const [en, french1] = [await stored('/item/1'), await stored('/fr/item/1')]
    assert.equal(await stored('/item/1'), en)
    const form = (await shows(base, '/fr/busca?q=oi', 'Busca oi')).html
    const action = /action="([^"]*_action=[^"]+)"/.exec(form)[1].replaceAll('&amp;', '&')
    const sent = await fetch(new URL(action, base + '/fr/busca'), { method: 'POST', redirect: 'manual', headers: { origin: base }, body: new FormData() })
    assert.deepEqual([sent.status, sent.headers.get('location')], [303, '/fr/sobre'], await sent.text())
    assert.notEqual(await stored('/item/1'), en)
    assert.equal(await stored('/fr/item/1'), french1)

    const browser = await launchBrowser()
    try {
      const page = await browser.newPage({ locale: 'fr-FR' })
      const errors = []
      page.on('pageerror', (error) => errors.push(error.message))
      await page.goto(base + '/')
      await page.waitForURL(base + '/fr')
      // Until the page starts, a link opens the document as any other.
      await page.waitForFunction(() => performance.getEntriesByName('tessurix:boot').length)
      await page.evaluate(() => (window.kept = true))
      const kept = async () => assert.equal(await page.evaluate(() => window.kept), true, page.url())
      await page.click('#sobre')
      await page.waitForURL(base + '/fr/sobre')
      await kept()
      await page.click('#item')
      await page.waitForURL(base + '/fr/item/7')
      await kept()
      await page.click('#ir')
      await page.waitForURL(base + '/pt-BR/sobre')
      await kept()
      await page.locator('#ilha', { hasText: 'pt-BR' }).waitFor()
      await page.locator('#react', { hasText: 'pt-BR' }).waitFor()
      assert.equal(await page.locator('html').getAttribute('lang'), 'pt-BR')
      assert.equal(await page.locator('#rl').getAttribute('href'), '/pt-BR/item/3')
      await page.click('#en')
      await page.waitForURL(base + '/')
      await page.locator('h1', { hasText: 'Home en' }).waitFor()
      // A redirect opens the whole document, and the cookie keeps the choice for the next visit.
      await page.goto(base + '/')
      await page.locator('h1', { hasText: 'Home en' }).waitFor()
      assert.deepEqual(errors, [])
    } finally {
      await browser.close()
    }
  })

  // A static host has only the files.
  result = build({}, '--export')
  assert.notEqual(result.status, 0)
  has(result.stdout + result.stderr, 'protectedPaths precisa de um servidor')

  // The pages of createAuth() open in the language of the visitor.
  const login = async (prefix, basePath = '') => {
    await put('src/pages/_routes.server.ts', config(`{locales:['en','fr','pt-BR'],defaultLocale:'en',cookie:'idioma',prefix:'${prefix}'}`, basePath && `export const basePath='${basePath}'\n`))
    await put('src/auth.server.ts', `import {createAuth,credentials} from '@tessurix/runtime/auth'
export const {handlers,middleware}=createAuth({secret:'x'.repeat(40),providers:[credentials({fields:{nome:{label:'Nome'}},authorize:()=>null})],pages:{signIn:'/entrar',error:'/falha'},callbacks:{authorized:({auth})=>auth!==null}})\n`)
    await put('src/pages/api/auth/[...auth].server.ts', `import {handlers} from '../../../auth.server.js'\nexport const {GET,POST}=handlers\n`)
    await put('src/pages/_middleware.server.ts', `import {middleware} from '../auth.server.js'\nexport const matcher=['/item/:id','/entrar']\nexport default middleware\n`)
    await put('src/pages/[locale]/entrar.server.tsx', rt('h,type ServerProps') + `export default function P({locale}:ServerProps){return <h1>Entrar {locale}</h1>}\n`)
    result = build()
    assert.equal(result.status, 0, result.stdout + result.stderr)
    const bare = basePath + (prefix === 'always' ? '/en' : '')
    await serve('start', async (base) => {
      await goes(base, basePath + '/fr/item/9', basePath + '/fr/entrar?callbackUrl=%2Ffr%2Fitem%2F9')
      await goes(base, bare + '/item/9', bare + '/entrar?callbackUrl=' + encodeURIComponent(bare.slice(basePath.length) + '/item/9'))
      await shows(base, basePath + '/fr/entrar', 'Entrar fr')
      await goes(base, basePath + '/api/auth/signin?callbackUrl=/fr/item/9', basePath + '/fr/entrar?callbackUrl=%2Ffr%2Fitem%2F9', {}, 303)
      await goes(base, basePath + '/api/auth/signin', basePath + '/fr/entrar', { cookie: 'idioma=fr' }, 303)
      await goes(base, basePath + '/api/auth/signin', bare + '/entrar', { cookie: 'idioma=en' }, 303)
    })
  }
  await login('as-needed')
  await login('always', '/loja')
  for (const path of ['auth.server.ts', 'pages/api/auth', 'pages/_middleware.server.ts']) await rm(join(app, 'src', path), { recursive: true })
  await put('src/pages/[locale]/entrar.server.tsx', files['[locale]/entrar.server.tsx'])

  // Prefixes with other names, also with two parts.
  await put('src/pages/_routes.server.ts', config(`{locales:['en','fr','pt-BR'],defaultLocale:'en',prefixes:{fr:'/eu/fr','pt-BR':'/br'},pathnames:{'/sobre':{fr:'/a-propos'}}}`, rules))
  result = build()
  assert.equal(result.status, 0, result.stdout + result.stderr)
  await serve('start', async (base) => {
    const { html } = await shows(base, '/eu/fr/a-propos', 'Sobre fr /eu/fr/a-propos')
    has(html, '<html lang="fr"', '<link rel="canonical" href="https://site.example/eu/fr/a-propos"', 'hreflang="pt-BR" href="https://site.example/br/sobre"', '<b id="idioma">fr</b>', 'href="/eu/fr"', 'id="sobre" href="/eu/fr/a-propos"', 'id="en" href="/en"', 'action="/eu/fr/busca"', 'id="rl" href="/eu/fr/item/3"', '<em id="ilha">fr</em>', '<i id="react">fr</i>')
    await goes(base, '/fr/sobre', '/eu/fr/a-propos', {}, 308)
    await goes(base, '/EU/fr/sobre', '/eu/fr/a-propos', {}, 308)
    await goes(base, '/pt-BR/item/9?a=1', '/br/item/9?a=1', {}, 308)
    await goes(base, '/', '/eu/fr', french)
    await shows(base, '/br', 'Home pt-BR')
    await shows(base, '/eu/fr/nada', 'Nada fr', {}, 404)
    await goes(base, '/eu/fr/entrar', '/eu/fr/a-propos', {}, 303)
    await goes(base, '/br/antigo', '/br/sobre', {}, 308)
    assert.equal((await get(base, '/br/cofre')).status, 401)
    has(await (await get(base, '/sitemap.xml')).text(), '<loc>https://site.example/br/sobre</loc>', '<loc>https://site.example/eu/fr/a-propos</loc>')
    has(await (await get(base, '/robots.txt')).text(), 'Disallow: /eu/fr/cofre')
    const browser = await launchBrowser()
    try {
      const page = await browser.newPage({ locale: 'fr-FR' })
      await page.goto(base + '/')
      await page.waitForURL(base + '/eu/fr')
      await page.waitForFunction(() => performance.getEntriesByName('tessurix:boot').length)
      await page.evaluate(() => (window.kept = true))
      await page.click('#item')
      await page.waitForURL(base + '/eu/fr/item/7')
      await page.click('#ir')
      await page.waitForURL(base + '/br/sobre')
      await page.locator('#ilha', { hasText: 'pt-BR' }).waitFor()
      assert.equal(await page.evaluate(() => window.kept), true)
    } finally {
      await browser.close()
    }
  })

  // One address for all the languages.
  await put('src/pages/[locale]/rede.server.tsx', rt('h,type ServerProps') + `export const prerender=true\nexport const cdn=60\nexport default function P({locale}:ServerProps){return <h1>Rede {locale}</h1>}\n`)
  await put('src/pages/_routes.server.ts', config(`{locales:['en','fr','pt-BR'],defaultLocale:'en',prefix:'never',pathnames:{'/sobre':{fr:'/a-propos'}}}`, rules))
  result = build()
  assert.equal(result.status, 0, result.stdout + result.stderr)
  await serve('start', async (base) => {
    const { html, answer } = await shows(base, '/a-propos', 'Sobre fr /a-propos', french)
    has(html, '<html lang="fr"', '<link rel="canonical" href="https://site.example/a-propos"', '<b id="idioma">fr</b>', 'id="sobre" href="/a-propos"', 'id="fr" href="/a-propos"', 'id="en" href="/en"', 'action="/busca"', 'id="rl" href="/item/3"', '<em id="ilha">fr</em>', '<i id="react">fr</i>')
    assert(!html.includes('hreflang'), html)
    // A shared cache would give the language of one visitor to the others.
    const kept = await get(base, '/rede', { 'accept-language': 'fr' })
    for (const { headers } of [answer, kept]) assert.doesNotMatch(headers.get('cache-control') ?? '', /s-maxage|public/)
    has(kept.headers.get('vary'), 'Accept-Language')
    has(kept.headers.get('vary'), 'Sec-Fetch-Dest')
    await shows(base, '/sobre', 'Sobre en', { cookie: 'locale=en' })
    await shows(base, '/item/9', 'Item 9 pt-BR', { ...french, cookie: 'locale=pt-BR' })
    await shows(base, '/item/9', 'Item 9 fr', { ...french, cookie: 'locale=xx', 'sec-fetch-site': 'same-origin' })
    await goes(base, '/sobre', '/a-propos', french)
    has((await goes(base, '/pt-BR/item/9', '/item/9', french)).headers.get('set-cookie'), 'locale=pt-BR')
    assert.equal((await get(base, '/fr/item/9', { 'x-tessurix-prefetch': 'shell' })).headers.get('set-cookie'), null)
    await shows(base, '/nada', 'Nada fr', french, 404)
    await shows(base, '/admin', 'Admin', french)
    await goes(base, '/entrar', '/a-propos', french, 303)
    await goes(base, '/antigo', '/a-propos', french, 308)
    assert.equal((await get(base, '/cofre', french)).status, 401)
    const map = await (await get(base, '/sitemap.xml')).text()
    has(map, '<loc>https://site.example/a-propos</loc>')
    assert.equal(map.split('<loc>https://site.example/item/1</loc>').length, 2, map)
    // The address of a page is the one of every language.
    const stored = async (path, lang) => /data-hora="([^"]+)/.exec(await (await get(base, path, { cookie: 'locale=' + lang })).text())[1]
    const before = [await stored('/item/1', 'en'), await stored('/item/1', 'fr')]
    assert.deepEqual([await stored('/item/1', 'en'), await stored('/item/1', 'fr')], before)
    const form = (await shows(base, '/busca?q=oi', 'Busca oi', french)).html
    const action = /action="([^"]*_action=[^"]+)"/.exec(form)[1].replaceAll('&amp;', '&')
    const sent = await fetch(new URL(action, base + '/busca'), { method: 'POST', redirect: 'manual', headers: { ...french, origin: base }, body: new FormData() })
    assert.deepEqual([sent.status, sent.headers.get('location')], [303, '/a-propos'], await sent.text())
    for (const [i, lang] of ['en', 'fr'].entries()) assert.notEqual(await stored('/item/1', lang), before[i], lang)
    const browser = await launchBrowser()
    try {
      const page = await browser.newPage({ locale: 'fr-FR' })
      const errors = []
      page.on('pageerror', (error) => errors.push(error.message))
      await page.goto(base + '/')
      await page.locator('h1', { hasText: 'Home fr' }).waitFor()
      const ready = () => page.waitForFunction(() => performance.getEntriesByName('tessurix:boot').length)
      await ready()
      await page.evaluate(() => (window.kept = true))
      await page.click('#item')
      await page.waitForURL(base + '/item/7')
      await page.locator('h1', { hasText: 'Item 7 fr' }).waitFor()
      assert.equal(await page.evaluate(() => window.kept), true)
      assert.equal(await page.locator('#rl').getAttribute('href'), '/item/3')
      // Another language changes the cookie, and opens the whole document.
      await page.click('#ir')
      await page.waitForURL(base + '/sobre')
      await page.locator('h1', { hasText: 'Sobre pt-BR' }).waitFor()
      await page.locator('#ilha', { hasText: 'pt-BR' }).waitFor()
      await ready()
      await page.click('#item')
      await page.locator('h1', { hasText: 'Item 7 pt-BR' }).waitFor()
      await page.hover('#en')
      await page.click('#en')
      await page.locator('h1', { hasText: 'Home en' }).waitFor()
      assert.equal(page.url(), base + '/')
      assert.deepEqual(errors, [])
    } finally {
      await browser.close()
    }
  })
  result = build({}, '--export')
  has(result.stdout + result.stderr, "i18n.prefix: 'never' precisa de um servidor")

  // Every language with its prefix, under a base path.
  await put('src/pages/_routes.server.ts', config(`{locales:['en','fr'],defaultLocale:'en',prefix:'always',cookie:'idioma'}`, `export const basePath='/loja'\nexport const trailingSlash=true\n`))
  await put('src/pages/[locale]/sobre.server.tsx', files['[locale]/sobre.server.tsx'].replace(",{locale:'pt-BR'}", ''))
  await put('src/reacao.tsx', files['reacao.tsx'].replace('pt-BR', 'fr'))
  await put('src/pages/_middleware.server.ts', rt('type MiddlewareContext') + `export const matcher=['/sobre','/troca']
export default async function middleware(_:Request,c:MiddlewareContext){c.headers.set('x-idioma',c.locale+' '+c.path);if(c.path.endsWith('/troca')) c.rewrite('/fr/sobre')}\n`)
  result = build()
  assert.equal(result.status, 0, result.stdout + result.stderr)
  await serve('start', async (base) => {
    await goes(base, '/loja', '/loja/en/')
    await goes(base, '/loja/sobre/?a=1', '/loja/fr/sobre/?a=1', french)
    await goes(base, '/loja/sobre/', '/loja/en/sobre/', { ...french, cookie: 'idioma=en' })
    has((await shows(base, '/loja/en/sobre/', 'Sobre en /en/sobre')).html, 'href="/loja/en/"', 'id="fr" href="/loja/fr/sobre/"', '<link rel="canonical" href="https://site.example/loja/en/sobre/"')
    await shows(base, '/loja/admin/', 'Admin')
    assert.equal((await get(base, '/loja/fr/sobre/')).headers.get('x-idioma'), 'fr /fr/sobre')
    assert.equal((await get(base, '/loja/fr/')).headers.get('x-idioma'), null)
    await shows(base, '/loja/en/troca/', 'Sobre fr')
  })
  await rm(join(app, 'src/pages/_middleware.server.ts'))

  // One domain for each language.
  await put('src/pages/_routes.server.ts', config(`{locales:['en','fr'],defaultLocale:'en',domains:[{domain:'site.example',defaultLocale:'en'},{domain:'site.fr',defaultLocale:'fr'}]}`))
  result = build()
  assert.equal(result.status, 0, result.stdout + result.stderr)
  await serve('start', async (base) => {
    // fetch() does not change the Host.
    const at = (host, path, headers = {}) =>
      new Promise((resolve, reject) => {
        request(base + path, { headers: { host, ...headers } }, async (res) => {
          let body = ''
          for await (const part of res) body += part
          resolve({ status: res.statusCode, to: res.headers.location, body: body.replace(/<!--.*?-->| data-tx-head| data-prefetch="auto"/g, '') })
        }).on('error', reject).end()
      })
    const fr = await at('site.fr', '/sobre')
    has(fr.body, 'Sobre fr', '<link rel="canonical" href="https://site.fr/sobre"', 'hreflang="en" href="https://site.example/sobre"', 'id="fr" href="/sobre"', 'id="en" href="https://site.example/"', '<b id="idioma">fr</b>', '<em id="ilha">fr</em>', '<i id="react">fr</i>')
    assert.equal((await at('site.example', '/fr/sobre')).to, 'https://site.fr/sobre')
    assert.equal((await at('site.fr', '/fr/sobre')).to, '/sobre')
    has((await at('site.example', '/sobre')).body, 'Sobre en')
    assert.equal((await at('site.example', '/', french)).to, 'https://site.fr/')
    has((await at('site.fr', '/', french)).body, 'Home fr')
    has((await at('previa.example', '/fr/sobre')).body, 'Sobre fr')
    assert.equal((await at('previa.example', '/sobre', { referer: 'http://previa.example/fr' })).to, '/fr/sobre')
    has(await (await get(base, '/sitemap.xml')).text(), '<loc>https://site.fr/sobre</loc>', '<loc>https://site.example/sobre</loc>')
  })

  // Addresses in each language. The code names the folder.
  await put('src/pages/_routes.server.ts', config(`{locales:['en','fr','pt-BR'],defaultLocale:'en',pathnames:{'/sobre':{en:'/about',fr:'/a-propos'},'/item/[id]':{fr:'/article/[id]'},'/docs/[[...parte]]':{fr:'/aide/[[...parte]]'}}}`, rules))
  await put('src/reacao.tsx', files['reacao.tsx'].replace('</button></p>', '</button><Troca/></p>').replace('export function R', `import {Link as Lugar,usePathname,useRouter as useRota} from '@tessurix/react/intl'
    export function Troca(){const p=usePathname();const r=useRota();return <span><u id="pagina">{p}</u><Lugar id="lugar" href={{pathname:'/item/[id]',params:{id:'a b'},query:{q:1}}}>Lugar</Lugar><button id="troca" onClick={()=>r.replace({pathname:p,params:{id:'a b'}},{locale:'en'})}>Troca</button></span>}
    export function R`))
  await put('src/pages/[locale]/mudar.server.tsx', rt('type ServerProps') + `import {redirect} from '@tessurix/runtime/intl'\nexport default function P({query}:ServerProps){return redirect({href:{pathname:'/item/[id]',params:{id:4}},locale:query.get('l')??undefined})}\n`)
  await put('src/pages/api/lugar.server.ts', `import {getPathname} from '@tessurix/runtime/intl'\nexport const GET=()=>Response.json([getPathname({href:'/',locale:'en'}),getPathname({href:{pathname:'/docs/[[...parte]]'},locale:'fr'}),getPathname({href:{pathname:'/docs/[[...parte]]',params:{parte:['a','b']},hash:'c'},locale:'fr'})])\n`)
  await put('src/pages/[locale]/sobre.server.tsx', files['[locale]/sobre.server.tsx'])
  await put('src/pages/[locale]/docs/[[...parte]].server.tsx', rt('h,type ServerProps') + `export default function P({params}:ServerProps){return <h1>Docs {String(params.parte??'-')}</h1>}\n`)
  result = build()
  assert.equal(result.status, 0, result.stdout + result.stderr)
  await serve('start', async (base) => {
    const { html } = await shows(base, '/about', 'Sobre en /about')
    has(html, '<link rel="canonical" href="https://site.example/about"', 'hreflang="fr" href="https://site.example/fr/a-propos"', 'hreflang="pt-BR" href="https://site.example/pt-BR/sobre"', 'id="sobre" href="/about"', 'href="/about?a=1#b"', 'id="fr" href="/fr/a-propos"', 'href="/sobre">Cru')
    has((await shows(base, '/fr/a-propos', 'Sobre fr /fr/a-propos')).html, 'id="sobre" href="/fr/a-propos"', 'id="rl" href="/fr/article/3"')
    // One address for each page, whoever wrote the link.
    await goes(base, '/sobre?x=1', '/about?x=1')
    await goes(base, '/fr/sobre', '/fr/a-propos', {}, 308)
    await goes(base, '/a-propos', '/about')
    await goes(base, '/en/about', '/about')
    await shows(base, '/fr/article/9', 'Item 9 fr')
    await goes(base, '/fr/item/9', '/fr/article/9', {}, 308)
    await shows(base, '/item/9', 'Item 9 en')
    await shows(base, '/docs', 'Docs -')
    await shows(base, '/fr/aide', 'Docs -')
    await shows(base, '/fr/aide/a/b', 'Docs a,b')
    await goes(base, '/fr/entrar', '/fr/a-propos', {}, 303)
    await goes(base, '/antigo', '/about', {}, 308)
    await shows(base, '/fr/apelido', 'Sobre fr')
    assert.equal((await get(base, '/fr/a-propos')).headers.get('x-regra'), 'sim')
    assert.equal((await get(base, '/fr/cofre')).status, 401)
    await goes(base, '/fr/mudar', '/fr/article/4', {}, 303)
    await goes(base, '/fr/mudar?l=en', '/item/4', {}, 303)
    await goes(base, '/mudar?l=fr', '/fr/article/4', {}, 303)
    assert.deepEqual(await (await get(base, '/api/lugar')).json(), ['/', '/fr/aide', '/fr/aide/a/b#c'])
    const map = await (await get(base, '/sitemap.xml')).text()
    has(map, '<loc>https://site.example/about</loc>', '<loc>https://site.example/fr/a-propos</loc>')
    assert.deepEqual((await (await get(base, '/api/escolha')).json()).slice(1, 3), ['/fr/a-propos?x=1', '/about'])
    const browser = await launchBrowser()
    try {
      const page = await browser.newPage({ locale: 'fr-FR' })
      const errors = []
      page.on('pageerror', (error) => errors.push(error.message))
      await page.goto(base + '/fr')
      await page.waitForFunction(() => performance.getEntriesByName('tessurix:boot').length)
      await page.evaluate(() => (window.kept = true))
      for (const [button, address, text] of [['#sobre', '/fr/a-propos', 'Sobre fr'], ['#item', '/fr/article/7', 'Item 7 fr'], ['#ir', '/pt-BR/sobre', 'Sobre pt-BR'], ['#fr', '/fr/a-propos', 'Sobre fr']]) {
        await page.click(button)
        await page.waitForURL(base + address)
        await page.locator('h1', { hasText: text }).waitFor()
        assert.equal(await page.evaluate(() => window.kept), true, page.url())
      }
      await page.click('#lugar')
      await page.waitForURL(base + '/fr/article/a%20b?q=1')
      await page.locator('#pagina', { hasText: '/item/[id]' }).waitFor()
      await page.click('#troca')
      await page.waitForURL(base + '/item/a%20b')
      await page.locator('h1', { hasText: ' en' }).waitFor()
      // The language that the visitor opened by a link is the one of the next visit.
      await page.waitForFunction(() => document.cookie.includes('locale=en'))
      await page.goto(base + '/')
      await page.locator('h1', { hasText: 'Home en' }).waitFor()
      assert.deepEqual(errors, [])
    } finally {
      await browser.close()
    }
  })
  await rm(join(app, 'src/pages/[locale]/docs'), { recursive: true })
  await rm(join(app, 'src/pages/[locale]/mudar.server.tsx'))
  await put('src/pages/[locale]/sobre.server.tsx', files['[locale]/sobre.server.tsx'].replace(",{locale:'pt-BR'}", ''))

  // Only files.
  await put('src/pages/_routes.server.ts', config(`{locales:['en','fr'],defaultLocale:'en',detect:false}`))
  for (const path of ['busca', 'cofre', 'entrar', 'memoria', 'item/[id]']) await rm(join(app, 'src/pages/[locale]/' + path + '.server.tsx'))
  await rm(join(app, 'src/pages/api'), { recursive: true })
  await put('src/pages/[locale]/_layout.server.tsx', rt('h,Link,type LayoutProps') + `export default function L({children}:LayoutProps){return <div><Link href="/sobre">Sobre</Link>{children}</div>}\n`)
  await put('src/pages/[locale]/index.server.tsx', 'export const prerender=true\n' + files['[locale]/index.server.tsx'])
  await put('src/pages/admin.server.tsx', 'export const prerender=true\n' + files['admin.server.tsx'])
  await rm(join(app, 'src/pages/[locale]/ilha.client.tsx'))
  await rm(join(app, 'src/reacao.tsx'))
  result = build({}, '--export')
  assert.equal(result.status, 0, result.stdout + result.stderr)
  const out = async (path) => (await readFile(join(app, 'out', path), 'utf8')).replace(/<!--.*?-->| data-prefetch="auto"/g, '')
  has(await out('index.html'), 'Home en')
  has(await out('fr.html'), 'Home fr', 'href="/fr/sobre"')
  has(await out('sobre.html'), 'Sobre en')
  has(await out('fr/sobre.html'), 'Sobre fr')

  // Mistakes stop the build.
  for (const [wrong, message] of [
    [`{locales:['en'],defaultLocale:'fr'}`, 'i18n.defaultLocale needs to be in locales'],
    [`{locales:['en','fr'],defaultLocale:'en',domains:[{domain:'a.example',defaultLocale:'en'}]}`, 'Each language of i18n needs a domain: fr'],
    [`{locales:['en'],defaultLocale:'en',pathnames:{'/item/[id]':'/article/[slug]'}}`, 'i18n.pathnames needs the same parameters'],
  ]) {
    await put('src/pages/_routes.server.ts', config(wrong))
    result = build()
    assert.notEqual(result.status, 0)
    has(result.stdout + result.stderr, message)
  }
  console.log('i18n: addresses, first visit, rules, links, search engines, domains and export')
} finally {
  await remove()
}
