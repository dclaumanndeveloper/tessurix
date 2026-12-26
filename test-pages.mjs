// One application of React for every page, as in a folder pages/ with _app: router, Head, props of the server and handlers with (req, res).
import assert from 'node:assert/strict'
import { readFile, rm } from 'node:fs/promises'
import { join } from 'node:path'
import { installedApp, launchBrowser } from './tools/installed-app.mjs'

const root = JSON.parse(await readFile('package.json', 'utf8')).devDependencies
const { app, put, build, serve, remove } = await installedApp('paginas', {
  '@tessurix/react': '',
  react: root.react,
  'react-dom': root['react-dom'],
  '@types/react': root['@types/react'],
  '@types/react-dom': root['@types/react-dom'],
  '@types/node': root['@types/node'],
})
await rm(join(app, 'src/pages/index.tsx'))
const react = '/** @jsxRuntime automatic */\n/** @jsxImportSource react */\n'
await put('src/views/app.tsx', react + `import { useEffect, useState } from 'react'
import { Head } from '@tessurix/react/head'
import { Link } from '@tessurix/react/link'
import { useRouter } from '@tessurix/react/router'
import type { AppProps } from '@tessurix/react/pages'
export function App({ Component, pageProps, router }: AppProps) {
  const [n, mudar] = useState(0)
  const { asPath } = useRouter()
  useEffect(() => {
    const anota = (nome: string) => (...dados: unknown[]) => {
      const [primeiro] = dados
      const alvo = globalThis as { eventos?: string[] }
      alvo.eventos = [...(alvo.eventos ?? []), nome + ' ' + (primeiro instanceof Error ? primeiro.message : String(primeiro))]
    }
    const lista = (['routeChangeStart', 'beforeHistoryChange', 'routeChangeComplete', 'routeChangeError', 'hashChangeStart', 'hashChangeComplete'] as const).map((nome) => [nome, anota(nome)] as const)
    for (const [nome, corre] of lista) router.events.on(nome, corre)
    return () => { for (const [nome, corre] of lista) router.events.off(nome, corre) }
  }, [])
  return <><Head><title>Padrão</title><meta key="d" name="description" content="do app" /><meta name="viewport" content="width=500" /></Head>
    <nav><button type="button" id="conta" onClick={() => mudar(n + 1)}>{n}</button><b id="asPath">{asPath}</b>
    <Link href="/">inicio</Link> <Link href="/blog/um">um</Link> <Link href="/blog/dois?x=1">dois</Link></nav>
    <Component {...pageProps} /></>
}`)
await put('src/views/inicio.tsx', react + `import { useRouter } from '@tessurix/react/router'
export default function Inicio({ feito }: { feito: string }) {
  const router = useRouter()
  return <main><h1>Inicio {feito}</h1><output>{JSON.stringify([router.pathname, router.query, router.isReady])}</output>
    <button type="button" id="raso" onClick={() => router.push({ query: { aba: '2' } }, undefined, { shallow: true })}>raso</button>
    <button type="button" id="objeto" onClick={async () => { const certo = await router.push({ pathname: '/blog/[slug]', query: { slug: 'a b', y: ['1', '2'] } }); Object.assign(globalThis, { certo }) }}>objeto</button></main>
}`)
await put('src/views/blog.tsx', react + `import { useState } from 'react'
import { Head } from '@tessurix/react/head'
import { withRouter, type WithRouterProps } from '@tessurix/react/router'
function Blog({ post, router }: { post: { titulo: string } } & WithRouterProps) {
  const [aberto, abrir] = useState(false)
  return <main><Head><title>{\`\${post.titulo} & <b>\`}</title><meta key="d" name="description" content={post.titulo} /><link rel="canonical" href={'https://x.test/' + post.titulo} /></Head>
    <h1>{post.titulo}</h1><output>{JSON.stringify([router.pathname, router.query, router.isReady])}</output>
    <button type="button" id="abre" onClick={() => abrir(!aberto)}>{String(aberto)}</button><a href="#fim">fim</a><p id="fim" /></main>
}
export default withRouter(Blog)`)
await put('src/pages/app.client.tsx', `import { reactComponent } from '@tessurix/react'
import { pagesApp } from '@tessurix/react/pages'
import { App } from '../views/app.js'
const app = pagesApp({ App, pages: { '/': () => import('../views/inicio.js'), '/blog/[slug]': () => import('../views/blog.js') } })
export const persist = true
export const prepare = app.prepare
export default reactComponent(app.Pages)`)
await put('src/pages/index.server.tsx', `import { servePage } from '@tessurix/react/pages-server'
import Pages from './app.client.js'
import Page from '../views/inicio.js'
export const prerender = true
export const revalidate = 60
export default servePage({ page: '/', Pages, Page, getStaticProps: async ({ preview, previewData }) => ({ props: { feito: preview ? 'rascunho ' + JSON.stringify(previewData) : 'estatico' } }) })`)
await put('src/pages/blog/[slug].server.tsx', `import { servePage } from '@tessurix/react/pages-server'
import Pages from '../app.client.js'
import Page from '../../views/blog.js'
export default servePage({ page: '/blog/[slug]', Pages, Page, getServerSideProps: async ({ req, res, params, query, resolvedUrl }) => {
  if (params?.slug === 'nada') return { notFound: true }
  if (params?.slug === 'velho') return { redirect: { destination: '/blog/um', permanent: false } }
  if (params?.slug === 'cru') { res.setHeader('Content-Type', 'text/csv'); res.end('a,b'); return { props: {} } }
  res.setHeader('X-Endereco', resolvedUrl)
  res.setHeader('Cache-Control', 'public, s-maxage=10')
  if (query.criado) res.statusCode = 201
  return { props: { post: { titulo: String(params?.slug) + (req.cookies.nome ?? '') } } }
} })`)
await put('src/pages/api/tudo/[...id].server.ts', `import { nodeHandlers } from '@tessurix/runtime/node'
export const { GET, HEAD, POST, PUT, PATCH, DELETE, OPTIONS } = nodeHandlers(async (req, res) => {
  if (req.query.volta) return res.redirect('/blog/um')
  if (req.query.texto) return res.send('<b>oi</b>')
  if (req.query.renova) { await res.revalidate('/'); return res.json({ renovado: true }) }
  res.status(req.method === 'POST' ? 201 : 200).json({ metodo: req.method, query: req.query, corpo: req.body, cookies: req.cookies, url: req.url })
}, { api: { bodyParser: { sizeLimit: '1kb' } } })`)
await put('src/pages/api/previa.server.ts', `import { nodeHandlers } from '@tessurix/runtime/node'
export const { GET } = nodeHandlers((req, res) => {
  const { liga, desliga, tudo, prazo, path } = req.query
  if (liga) res.setPreviewData(tudo ? { id: 'x'.repeat(3000) } : { id: liga }, { ...(prazo && { maxAge: Number(prazo) }), ...(path && { path: String(path) }) })
  if (desliga) res.clearPreviewData({ ...(path && { path: String(path) }) })
  res.json([req.preview ?? false, req.previewData ?? null])
})`)
await put('src/pages/api/cru.server.ts', `import { nodeHandlers } from '@tessurix/runtime/node'
export const { POST } = nodeHandlers(async (req, res) => {
  let n = 0
  for await (const parte of req) n += (parte as Uint8Array).length
  res.write('lidos ')
  setTimeout(() => res.end(String(n)), 20)
}, { api: { bodyParser: false } })`)
const made = build()
assert.equal(made.status, 0, made.stdout + made.stderr)

const browser = await launchBrowser()
try {
  await serve('start', async (base, log) => {
    const get = (path, init) => fetch(base + path, { redirect: 'manual', ...init })
    // Head of the server, with the last element of each kind.
    const home = await (await get('/')).text()
    assert.match(home, /<title>Padrão<\/title>/)
    assert.equal(home.match(/<title/g).length, 1)
    assert.match(home, /<meta name="viewport" content="width=500"/)
    assert.doesNotMatch(home, /data-tx-heads/)
    const post = await get('/blog/um?x=1', { headers: { cookie: 'nome=%C3%A9' } })
    const html = await post.text()
    assert.match(html, /<title>umé &#38; &#60;b&#62;<\/title>/)
    assert.equal(html.match(/name="description"/g).length, 1)
    assert.match(html, /name="description" content="umé"/)
    assert.match(html.slice(0, html.indexOf('</head>')), /rel="canonical" href="https:\/\/x\.test\/umé"/)
    assert.equal(html.match(/rel="canonical"/g).length, 1)
    assert.equal(post.headers.get('x-endereco'), '/blog/um?x=1')
    assert.equal(post.headers.get('cache-control'), 'public, s-maxage=10')
    assert.equal((await get('/blog/um?criado=1')).status, 201)
    assert.equal((await get('/blog/nada')).status, 404)
    const moved = await get('/blog/velho')
    assert.deepEqual([moved.status, moved.headers.get('location')], [307, '/blog/um'])
    const raw = await get('/blog/cru')
    assert.deepEqual([raw.headers.get('content-type'), await raw.text()], ['text/csv', 'a,b'])

    // Handlers with (req, res).
    const json = async (path, init) => { const answer = await get(path, init); return [answer.status, await answer.json()] }
    assert.deepEqual(await json('/api/tudo/a/b?q=1&q=2&w=3', { headers: { cookie: 'c=1' } }), [200, { metodo: 'GET', query: { q: ['1', '2'], w: '3', id: ['a', 'b'] }, corpo: '', cookies: { c: '1' }, url: '/api/tudo/a/b?q=1&q=2&w=3' }])
    const send = (type, body) => ({ method: 'POST', headers: { 'content-type': type, origin: base }, body })
    assert.deepEqual((await json('/api/tudo/x', send('application/json', '{"a":1}')))[1].corpo, { a: 1 })
    assert.deepEqual((await json('/api/tudo/x', send('application/x-www-form-urlencoded', 'a=1&b=2&b=3')))[1].corpo, { a: '1', b: ['2', '3'] })
    assert.equal((await get('/api/tudo/x', send('application/json', '{a'))).status, 400)
    assert.equal((await get('/api/tudo/x', send('text/plain', 'x'.repeat(2000)))).status, 413)
    assert.equal((await get('/api/tudo/x?volta=1')).headers.get('location'), '/blog/um')
    const texto = await get('/api/tudo/x?texto=1')
    assert.deepEqual([texto.headers.get('content-type'), await texto.text()], ['text/html; charset=utf-8', '<b>oi</b>'])
    assert.equal(await (await get('/api/tudo/x', { method: 'HEAD' })).text(), '')
    assert.deepEqual(await json('/api/tudo/x?renova=1'), [200, { renovado: true }])
    assert.equal(await (await get('/api/cru', send('application/octet-stream', 'x'.repeat(5000)))).text(), 'lidos 5000')

    // Preview mode, with data that only the server reads.
    const jar = (answer) => answer.headers.getSetCookie().map((line) => line.split(';')[0]).join('; ')
    const on = await get('/api/previa?liga=7')
    assert.deepEqual(await on.json(), [false, null])
    const cookie = jar(on)
    assert.doesNotMatch(cookie, /"id"|7%22/)
    const drafted = async (path, cookie) => /<h1>(.*?)<\/h1>/.exec((await (await get(path, { headers: { cookie } })).text()).replace(/<!--.*?-->|&#34;|&quot;/g, ''))[1]
    assert.equal(await drafted('/', cookie), 'Inicio rascunho {id:7}')
    assert.equal(await drafted('/', ''), 'Inicio estatico')
    assert.deepEqual(await json('/api/previa', { headers: { cookie } }), [200, [true, { id: '7' }]])
    const [bypass, data] = cookie.split('; ')
    assert.equal(await drafted('/', data), 'Inicio estatico')
    for (const other of ['', '; ' + data.slice(0, -4) + 'AAAA', '; tessurixPreview=x']) assert.equal(await drafted('/', bypass + other), 'Inicio rascunho {}')
    const some = await get('/api/previa?liga=1&prazo=1&path=/blog')
    for (const line of some.headers.getSetCookie()) assert.match(line, /; Path=\/blog;.*Max-Age=1$/)
    const off = await get('/api/previa?desliga=1', { headers: { cookie } })
    assert.deepEqual(off.headers.getSetCookie().map((line) => /^(\w+)=;.*Max-Age=0$/.exec(line)?.[1]), ['tessurixDraft', 'tessurixPreview'])
    assert.equal((await get('/api/previa?liga=1&tudo=1')).status, 500)
    await new Promise((done) => setTimeout(done, 1100))
    assert.deepEqual((await json('/api/previa', { headers: { cookie: jar(some) } }))[1], [true, {}])

    const page = await browser.newPage()
    const errors = []
    page.on('pageerror', (error) => errors.push(error.message))
    page.on('console', (line) => ['error', 'warning'].includes(line.type()) && !line.location().url.endsWith('/favicon.ico') && errors.push(line.text() + ' ' + line.location().url))
    const open = async (path) => {
      await page.goto(base + path)
      await page.waitForFunction(() => performance.getEntriesByName('tessurix:boot').length)
    }
    const text = (selector) => page.locator(selector).textContent()
    const until = (selector, value) => page.waitForFunction(([s, v]) => document.querySelector(s)?.textContent === v, [selector, value])
    // A stored page knows its query only in the browser.
    await open('/?z=9')
    await until('output', '["/",{"z":"9"},true]')
    await page.click('#conta')
    await until('#conta', '1')
    await page.evaluate(() => { window.vivo = true })
    // The application stays, with its state, and only the page changes.
    await page.click('text=um')
    await until('h1', 'um')
    assert.equal(await text('#conta'), '1')
    assert.equal(await page.title(), 'um & <b>')
    assert.equal(await page.getAttribute('meta[name=description]', 'content'), 'um')
    assert.equal(await page.locator('link[rel=canonical]').count(), 1)
    assert.equal(await text('output'), '["/blog/[slug]",{"slug":"um"},true]')
    assert.deepEqual(await page.evaluate(() => window.eventos), ['routeChangeStart /blog/um', 'beforeHistoryChange /blog/um', 'routeChangeComplete /blog/um'])
    // The same page with other props keeps its state too.
    await page.click('#abre')
    await page.click('text=dois')
    await until('h1', 'dois')
    assert.equal(await text('#abre'), 'true')
    assert.equal(await text('output'), '["/blog/[slug]",{"x":"1","slug":"dois"},true]')
    await page.evaluate(() => { window.eventos = [] })
    await page.click('text=fim')
    await page.waitForFunction(() => window.eventos.length === 2)
    assert.deepEqual(await page.evaluate(() => window.eventos), ['hashChangeStart /blog/dois?x=1#fim', 'hashChangeComplete /blog/dois?x=1#fim'])
    await until('#asPath', '/blog/dois?x=1#fim')
    await page.click('text=inicio')
    await until('h1', 'Inicio estatico')
    assert.equal(await page.title(), 'Padrão')
    assert.doesNotMatch(await page.getAttribute('link[rel=canonical]', 'href'), /x\.test/)
    // Only the address: nothing is asked of the server.
    const asked = []
    page.on('request', (request) => asked.push(request.url()))
    await page.click('#raso')
    await until('output', '["/",{"aba":"2"},true]')
    assert.equal(new URL(page.url()).search, '?aba=2')
    assert.deepEqual(asked, [])
    await page.goBack()
    await until('output', '["/",{},true]')
    await page.click('#objeto')
    await until('h1', 'a b')
    assert.equal(new URL(page.url()).pathname + new URL(page.url()).search, '/blog/a%20b?y=1&y=2')
    await page.waitForFunction(() => window.certo === true)
    await page.goBack()
    await until('h1', 'Inicio estatico')
    assert.equal(await text('#conta'), '1')
    assert.equal(await page.evaluate(() => window.vivo), true)
    assert.deepEqual(errors, [])
    assert.doesNotMatch(log().replace('Error: Preview data is limited to 2KB', ''), /Error/)
  })
  await serve('dev', async (base) => {
    const page = await browser.newPage()
    const errors = []
    page.on('pageerror', (error) => errors.push(error.message))
    await page.goto(base + '/')
    await page.waitForFunction(() => performance.getEntriesByName('tessurix:boot').length)
    await page.click('#conta')
    await page.click('text=um')
    await page.waitForFunction(() => document.querySelector('h1')?.textContent === 'um')
    assert.equal(await page.locator('#conta').textContent(), '1')
    assert.deepEqual(errors, [])
  })
} finally {
  await browser.close()
  await remove()
}
console.log('Pages with one application passed')
