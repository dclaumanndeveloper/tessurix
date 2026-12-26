// What a component of React asks for while the server draws it, with <Suspense>, goes in the HTML of the page and reaches the browser, as in Next.js.
// Also the names that a file of public/ may have.
import assert from 'node:assert/strict'
import { createServer } from 'node:http'
import { rm } from 'node:fs/promises'
import { join } from 'node:path'
import { installedApp, launchBrowser } from './tools/installed-app.mjs'

const react = '/** @jsxRuntime automatic */\n/** @jsxImportSource react */\n'
const rt = (names) => `import { ${names} } from '@tessurix/runtime'\n`
const { app, put, build, serve, remove } = await installedApp('suspense', { '@tessurix/react': '', react: '^19', 'react-dom': '^19', '@types/react': '^19', '@types/react-dom': '^19', sharp: '*' })
const browser = await launchBrowser()
const asked = []
const api = createServer((req, res) => {
  asked.push(req.url + ' ' + (req.headers.origin ? 'navegador' : 'servidor'))
  res.setHeader('Access-Control-Allow-Origin', '*')
  if (req.url === '/falha') return res.writeHead(500).end()
  setTimeout(() => res.end(JSON.stringify('dado' + req.url)), 80)
})
await new Promise((done) => api.listen(0, '127.0.0.1', done))
const origin = 'http://127.0.0.1:' + api.address().port
const visible = (html) => html.replace(/<script[\s\S]*?<\/script>/g, '').replace(/<!--.*?-->/g, '')
const count = (text) => asked.filter((item) => item === text).length
try {
  await rm(join(app, 'src/pages/index.tsx'), { force: true })
  await put('public/logo@2x.txt', 'dobro')
  await put('public/foto da sala.svg', '<svg xmlns="http://www.w3.org/2000/svg" width="10" height="10"/>')
  await put('public/100%.txt', 'cem')
  await put('public/ação.txt', 'acento')
  await put('public/pasta/dados.zip', 'zip')
  await put('public/pasta/outro.desconhecido', 'bytes')
  await put('public/.well-known/apple-app-site-association', '{"applinks":{}}')
  await put('public/.escondido', 'não')
  // The way that the libraries of data work: a cache in a context, a promise for <Suspense> and a script that takes the values to the browser.
  await put('src/components/dados.tsx', react + `import { createContext, use, useContext, useState, type ReactNode } from 'react'
import { ServerInsertedHTMLContext } from '@tessurix/react/navigation'
type Cache = Map<string, Promise<string>>
const Dados = createContext<Cache | null>(null)
const chegou = (valor: string) => Object.assign(Promise.resolve(valor), { status: 'fulfilled', value: valor })
export function Provedor({ children, iniciais }: { children?: ReactNode; iniciais?: Record<string, Promise<string>> }) {
  const inserir = useContext(ServerInsertedHTMLContext)
  const [cache] = useState<Cache>(() => {
    const novo: Cache = new Map(Object.entries(iniciais ?? {}))
    if (typeof document !== 'undefined') return novo
    return Object.assign(novo, { set(chave: string, valor: Promise<string>) {
      void valor.then((texto) => inserir?.(() => <script dangerouslySetInnerHTML={{ __html: '(window.dados ??= {})[' + JSON.stringify(chave) + '] = ' + JSON.stringify(texto) }} />), () => {})
      return Map.prototype.set.call(novo, chave, valor)
    } })
  })
  return <Dados value={cache}>{children}</Dados>
}
export function useDados(chave: string): string {
  const cache = useContext(Dados)!
  const veio = typeof document === 'undefined' ? undefined : (window as unknown as { dados?: Record<string, string> }).dados?.[chave]
  if (!cache.has(chave)) cache.set(chave, veio === undefined ? fetch('${origin}' + chave).then((r) => { if (!r.ok) throw Error('falhou'); return r.json() as Promise<string> }) : chegou(veio))
  return use(cache.get(chave)!)
}
`)
  await put('src/pages/provedor.client.tsx', `import { reactComponent } from '@tessurix/react'
import { Provedor } from '../components/dados.js'
export default reactComponent(Provedor)`)
  await put('src/pages/lista.client.tsx', react + `import { reactComponent } from '@tessurix/react'
import { Head } from '@tessurix/react/head'
import { Component, Suspense, useId, useState, type ReactNode } from 'react'
import { useDados } from '../components/dados.js'
class Limite extends Component<{ children: ReactNode }, { erro: boolean }> {
  override state = { erro: false }
  static getDerivedStateFromError() { return { erro: true } }
  override render() { return this.state.erro ? <i>sem dados</i> : this.props.children }
}
function Item({ chave, children }: { chave: string; children?: ReactNode }) {
  const [n, somar] = useState(0)
  const texto = useDados(chave)
  return <><Head><meta name={'dado' + chave.slice(1)} content={texto} /></Head><button id={'b' + chave.slice(1)} data-id={useId()} onClick={() => somar(n + 1)}>{texto}:{n}</button>{children}</>
}
export default reactComponent(({ chave, espera, children }: { chave: string; espera?: boolean; children?: ReactNode }) =>
  <Limite>{espera ? <Suspense fallback={<i>espera</i>}><Item chave={chave}>{children}</Item></Suspense> : <Item chave={chave}>{children}</Item>}</Limite>)`)
  await put('src/pages/_layout.server.tsx', rt('h, Link, type LayoutProps') + `import Provedor from './provedor.client.js'
export default ({ children }: LayoutProps) => <Provedor><nav><Link href="/">Início</Link> <Link href="/tarde">Tarde</Link> <Link href="/dentro">Dentro</Link></nav>{children}</Provedor>`)
  await put('src/pages/_routes.server.ts', `export const csp = { 'connect-src': ['${origin}'] }\n`)
  await put('src/pages/index.server.tsx', rt('h, Image') + `import Lista from './lista.client.js'
export const dynamic = 'force-dynamic'
export default ({ query }: { query: URLSearchParams }) => <main data-q={query.get('q') ?? ''}><h1>Início</h1><Lista chave="/a" espera /><Lista chave="/b" /><Image src="/foto da sala.svg" alt="Sala" width={10} height={10} /></main>`)
  await put('src/pages/tarde.server.tsx', rt('h, Defer, Script') + `import Lista from './lista.client.js'
export default ({ query }: { query: URLSearchParams }) => <main data-q={query.get('q') ?? ''}><h1>Tarde</h1><Defer fallback={<i>carregando</i>}>{() => <div><Lista chave="/c" /><Script>{'window.tarde = 1'}</Script></div>}</Defer></main>`)
  await put('src/pages/dentro.server.tsx', rt('h') + `import Lista from './lista.client.js'
export default ({ query }: { query: URLSearchParams }) => <main data-q={query.get('q') ?? ''}><h1>Dentro</h1><Lista chave="/d" espera><section><Lista chave="/e" espera /></section></Lista></main>`)
  // A promise that one island keeps in a context and another one reads.
  await put('src/pages/guardado.server.tsx', rt('h, Defer') + `import Lista from './lista.client.js'
import Provedor from './provedor.client.js'
const depois = (texto: string) => new Promise<string>((pronto) => setTimeout(pronto, 60, texto))
export default ({ query }: { query: URLSearchParams }) => <main data-q={query.get('q') ?? ''}><Provedor iniciais={{ '/x': depois('do servidor') }}><Defer fallback={<i>carregando</i>}>{() => <Lista chave="/x" />}</Defer></Provedor></main>`)
  await put('src/pages/falha.server.tsx', rt('h') + `import Lista from './lista.client.js'
export default ({ query }: { query: URLSearchParams }) => <main data-q={query.get('q') ?? ''}><h1>Falha</h1><Lista chave="/falha" espera /></main>`)
  const made = await build()
  assert.equal(made.status, 0, made.stdout + made.stderr)
  const check = async (base, log, dev) => {
    const get = async (path) => (await fetch(base + path)).text()
    // Twice: the second time the server already knows that these components wait.
    for (const time of [1, 2]) {
      const html = await get('/')
      assert.match(visible(html), /dado\/a:0/, 'the HTML has the data, time ' + time + log())
      assert.match(visible(html), /dado\/b:0/, 'also without <Suspense>, time ' + time)
      assert.doesNotMatch(html, /tx-wait|<i>espera/)
      assert.match(html.split('</head>')[0], /name="dadoa"[^>]*content="dado\/a"/, 'Head works in a component that waits')
      const inner = visible(await get('/dentro'))
      assert.match(inner, /dado\/d:0[\s\S]*<section>[\s\S]*dado\/e:0/, 'a component inside the children of another one' + inner)
      assert.equal(inner.split('<section>').length, 2, 'the children go once' + inner)
      const ids = [...inner.matchAll(/data-id="([^"]+)"/g)].map(([, id]) => id)
      assert.equal(new Set(ids).size, 2, 'each one has its own identifiers: ' + ids)
    }
    assert.match(await get('/tarde'), /carregando[\s\S]*dado\/c/, 'a Defer region arrives later')
    const started = Date.now()
    assert.match(visible(await get('/guardado')), /carregando[\s\S]*do servidor:0/, 'a promise kept by another island')
    assert.ok(Date.now() - started < 5000, 'without waiting for the limit')
    assert.match(visible(await get('/falha')), /<i>espera<\/i>/, 'an error leaves the fallback, and the browser tries again')
    const page = await browser.newPage({ locale: 'pt-BR' })
    const errors = []
    page.on('pageerror', (error) => errors.push('pageerror ' + error.message))
    page.on('console', (message) => message.type() === 'error' && !message.location().url.includes('favicon') && errors.push(message.text()))
    const ready = () => page.waitForFunction(() => performance.getEntriesByName('tessurix:boot').length)
    asked.length = 0
    await page.goto(base + '/')
    await ready()
    await page.click('#ba')
    await page.click('#bb')
    assert.equal(await page.textContent('#ba'), 'dado/a:1')
    assert.equal(await page.textContent('#bb'), 'dado/b:1')
    assert.equal(asked.filter((item) => item.endsWith('navegador')).length, 0, 'the browser does not ask again: ' + asked)
    assert.equal(await page.evaluate(() => document.querySelector('img').naturalWidth), 10, 'an image whose name has spaces')
    await page.goto(base + '/tarde')
    await page.waitForSelector('#bc')
    await page.waitForFunction(() => window.tarde === 1)
    await page.click('#bc')
    await page.waitForFunction(() => document.querySelector('#bc').textContent === 'dado/c:1')
    assert.equal(count('/c navegador'), 0, 'the data of a region also comes with it')
    await page.goto(base + '/guardado')
    await page.waitForSelector('#bx')
    await ready()
    await page.click('#bx')
    await page.waitForFunction(() => document.querySelector('#bx').textContent === 'do servidor:1')
    await page.goto(base + '/dentro')
    await ready()
    await page.click('#be')
    await page.click('#bd')
    assert.equal(await page.textContent('#be'), 'dado/e:1')
    assert.equal(await page.textContent('#bd'), 'dado/d:1')
    assert.equal(count('/e navegador'), 0)
    // In a navigation the content comes at once, and the browser reads the data again.
    await page.click('text=Tarde')
    await page.waitForSelector('#bc')
    await page.click('#bc')
    await page.waitForFunction(() => document.querySelector('#bc').textContent === 'dado/c:1')
    assert.deepEqual(errors, [], dev ? 'development' : 'production')
    await page.goto(base + '/falha')
    await page.waitForSelector('text=sem dados')
    await page.close()
    for (const [path, text, type] of [
      ['/logo@2x.txt', 'dobro', 'text/plain'],
      ['/logo%402x.txt', 'dobro', 'text/plain'],
      ['/100%25.txt', 'cem', 'text/plain'],
      ['/' + encodeURIComponent('ação') + '.txt', 'acento', 'text/plain'],
      ['/pasta/dados.zip', 'zip', 'application/zip'],
      ['/pasta/outro.desconhecido', 'bytes', 'application/octet-stream'],
      ['/.well-known/apple-app-site-association', '{"applinks":{}}', 'application/json'],
    ]) {
      const answer = await fetch(base + path)
      assert.equal(answer.status, 200, path)
      assert.ok(answer.headers.get('content-type').startsWith(type), path + ' ' + answer.headers.get('content-type'))
      assert.equal(await answer.text(), text, path)
    }
    assert.equal((await fetch(base + '/.escondido')).status, 404)
  }
  await serve('start', (base, log) => check(base, log, false))
  await serve('dev', (base, log) => check(base, log, true))
  console.log('ok suspense')
} finally {
  await browser.close()
  api.close()
  await remove()
}
