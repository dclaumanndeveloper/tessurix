// prerender = 'auto', texts in MDX that come from elsewhere, and React components that receive each child of the page.
import assert from 'node:assert/strict'
import { spawn } from 'node:child_process'
import { once } from 'node:events'
import { rm, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { installedApp, launchBrowser } from './tools/installed-app.mjs'

// In another process, because the build of installedApp() stops this one until it ends.
const other = spawn(process.execPath, ['-e', "let n = 0; require('node:http').createServer((_, res) => res.end('dado ' + ++n)).listen(0, '127.0.0.1', function () { console.log(this.address().port) })"], { stdio: ['ignore', 'pipe', 'inherit'] })
const from = 'http://127.0.0.1:' + String((await once(other.stdout, 'data'))[0]).trim()
const { app, put, build, serve, remove } = await installedApp('auto', {
  '@tessurix/react': '', react: '^19', 'react-dom': '^19', '@types/react': '^19', '@types/react-dom': '^19',
  '@mdx-js/mdx': '^3.1.1', yaml: '^2.8.0', 'remark-gfm': '^4.0.1',
})
const rt = (names) => `import { ${names} } from '@tessurix/runtime'\n`
const react = '/** @jsxRuntime automatic */\n/** @jsxImportSource react */\n'
const page = (body, more = '', names = '') => rt('h' + (names && ', ' + names)) + more + `\nexport default async function P(props: import('@tessurix/runtime').ServerProps) { ${body} }\n`
await rm(join(app, 'src/pages/index.tsx'), { force: true })
for (const [path, text] of Object.entries({
  'pages/_routes.server.ts': `export const prerender = 'auto'\nexport const csp = { 'script-src': ["'unsafe-eval'"] }\n`,
  'pages/_middleware.server.ts': rt('type MiddlewareContext') + `export const matcher = ['/guardada']\nexport default function m(_: Request, { cookies, redirect }: MiddlewareContext) { if (cookies.get('sair')) return redirect('/') }\n`,
  'pages/index.server.tsx': page('await new Promise((r) => setTimeout(r, 60)); return <main><h1>{String(Math.random())}</h1></main>'),
  'pages/guardada.server.tsx': page('return <h1>guardada</h1>'),
  'pages/busca.server.tsx': page("return <h1>{props.query.get('q') ?? 'nada'}</h1>"),
  'pages/cabecalho.server.tsx': page("return <h1>{headers().get('x-a')}</h1>", '', 'headers'),
  // The error is caught, and the page still asked for the request.
  'pages/quieta.server.tsx': page("let a = 'sem'; try { a = cookies().get('a') ?? 'vazio' } catch {} return <h1>{a}</h1>", '', 'cookies'),
  'pages/lida.server.tsx': page(`return <h1>{await (await fetch('${from}')).text()}</h1>`),
  'pages/nova.server.tsx': page(`return <h1>{await (await fetch('${from}', { cache: 'no-store' })).text()}</h1>`),
  'pages/marcada.server.tsx': page(`return <h1>{await (await fetch('${from}/m', { next: { tags: ['m'], revalidate: 600 } })).text()}</h1>`),
  'pages/viva.server.tsx': page('await connection(); return <h1>viva</h1>', '', 'connection'),
  'pages/depois.server.tsx': page("await io(); after(() => {}); return <h1>depois</h1>", '', 'after, io'),
  'pages/propria.server.tsx': page('return <h1>{String(Math.random())}</h1>', 'export const prerender = false'),
  'pages/quebrada.server.tsx': page("if (!process.env.BANCO) throw Error('sem banco'); return <h1>banco</h1>"),
  'pages/sai.server.tsx': page("redirect('/busca?q=fim')", '', 'redirect'),
  'pages/grupo/_layout.server.tsx': rt('h, type LayoutProps') + 'export const prerender = false\nexport default function L({ children }: LayoutProps) { return <section>{children}</section> }\n',
  'pages/grupo/a.server.tsx': page('return <h1>a</h1>'),
  'pages/prazo/_layout.server.tsx': rt('h, type LayoutProps') + 'export const revalidate = 1\nexport default function L({ children }: LayoutProps) { return <section>{children}</section> }\n',
  'pages/prazo/a.server.tsx': page('return <h1>{String(Math.random())}</h1>'),
  'pages/api/renovar.server.ts': rt('revalidateTag') + "export async function GET() { await revalidateTag('m', { expire: 0 }); return new Response('ok') }\n",
  'pages/endereco.client.tsx': "import { reactComponent } from '@tessurix/react'\nimport { Endereco } from '../views/endereco.js'\nexport default reactComponent(Endereco)\n",
  'views/endereco.tsx': react + "import { useSearchParams } from '@tessurix/react/navigation'\nexport function Endereco() { return <i>{useSearchParams().get('q') ?? 'sem q'}</i> }\n",
  'pages/ilha.server.tsx': page('return <main><Endereco /></main>', "import Endereco from './endereco.client.js'"),
  // ---- children
  'views/passos.tsx': react + "import { Children, useState, type ReactNode } from 'react'\nexport function Passos({ children }: { children?: ReactNode }) { const [n, set] = useState(0); return <div><b>{Children.count(children)}</b><ol>{Children.map(children, (item, i) => <li hidden={i !== n}>{item}</li>)}</ol><button onClick={() => set(n + 1)}>+</button></div> }\nexport function Eval() { const [n, set] = useState(''); return <button id=\"eval\" onClick={() => set(String(Function('return 6*7')()))}>{n || 'eval'}</button> }\n",
  'pages/passos.client.tsx': "import { reactComponent } from '@tessurix/react'\nimport { Passos } from '../views/passos.js'\nexport default reactComponent(Passos, { children: 'list' })\n",
  'pages/eval.client.tsx': "import { reactComponent } from '@tessurix/react'\nimport { Eval } from '../views/passos.js'\nexport default reactComponent(Eval)\n",
  'pages/contador.client.tsx': rt('h, signal') + 'export default function C({ inicio }: { inicio: number }) { const n = signal(inicio); return <button id="contador" onClick={() => n.set(n.get() + 1)}>{n}</button> }\n',
  'pages/filhos.server.tsx': page("return <main><Passos>{['um', 'dois'].map((t) => <p>{t}</p>)}{null}<Contador inicio={5} />fim</Passos><Eval /></main>", "import Passos from './passos.client.js'\nimport Eval from './eval.client.js'\nimport Contador from './contador.client.js'"),
  // ---- MDX
  'pages/texto.server.tsx': rt('h, type Child') + `import { compileMDX, MDXRemote } from '@tessurix/runtime/mdx'
import gfm from 'remark-gfm'
import Contador from './contador.client.js'
const texto = ['---', 'titulo: Olá', 'nota: [1, 2]', '---', '## Um', '', '| a |', '| - |', '| {frontmatter.titulo} {soma(2)} |', '', '<Caixa cor="red" className="c">**b**</Caixa>', '', '<Contador inicio={3} />'].join('\\n')
const Caixa = async ({ cor, className, children }: { cor?: string; className?: string; children?: Child }) => <div class={className} style={{ color: cor }}>{children}</div>
async function falha(source: string, blockJS = false) { try { await compileMDX({ source, options: { blockJS } }); return 'passou' } catch (error) { return (error as Error).message } }
export default async function P() {
  const { content, frontmatter } = await compileMDX<{ titulo: string; nota: number[] }>({ source: texto, components: { Caixa, Contador, h2: ({ children }: { children?: Child }) => <h2 id="um">{children}</h2> }, options: { blockJS: false, parseFrontmatter: true, scope: { soma: (n: number) => n + 1 }, mdxOptions: { remarkPlugins: [gfm] } } })
  const erros = [await falha('ok\\n\\n<b'), await falha('{process.env.HOME}'), await falha("{''['constructor']}"), await falha('{[].at[1 + 1](2)}'), await falha("{(() => {})['cons' + 'tructor']}"), await (async () => { try { await compileMDX({ source: 'ok', options: { blockJS: false, scope: { 'a=1,b': 1 } } }); return 'passou' } catch (error) { return (error as Error).message } })(), await falha('{1 + 1}')]
  return <main><h1>{frontmatter.titulo + frontmatter.nota.length}</h1>{content}<MDXRemote source={'a {1+1} b <Caixa cor={"x"} {...props}>c</Caixa>\\n\\nexport const y = 1'} components={{ Caixa }} /><pre>{JSON.stringify(erros)}</pre></main>
}
`,
})) await put('src/' + path, text)

const text = (html) => html.replaceAll('<!--sep-->', '').replaceAll('&quot;', '"').replaceAll('&#39;', "'")
try {
  const made = build({ BANCO: '' })
  assert.equal(made.status, 0, made.stdout + made.stderr)
  const shown = Object.fromEntries([...made.stdout.matchAll(/^([○ƒ◐]) (\S+)/gm)].map(([, sign, path]) => [path, sign]))
  const expected = {
    '/': '○', '/guardada': '○', '/busca': 'ƒ', '/cabecalho': 'ƒ', '/quieta': 'ƒ', '/lida': '○', '/nova': 'ƒ', '/marcada': '○', '/viva': 'ƒ', '/depois': '○',
    '/propria': 'ƒ', '/quebrada': 'ƒ', '/sai': 'ƒ', '/grupo/a': 'ƒ', '/prazo/a': '○', '/ilha': 'ƒ', '/filhos': '○', '/texto': '○',
  }
  assert.deepEqual(Object.fromEntries(Object.keys(expected).map((path) => [path, shown[path]])), expected, made.stdout)
  assert.match(made.stdout + made.stderr, /\/quebrada não foi feita no build, e responde a cada visita: sem banco/)
  assert.doesNotMatch(made.stdout + made.stderr, /\/(busca|sai) não foi feita/)

  await serve('start', async (base, log) => {
    const get = async (path, options) => text(await (await fetch(base + path, options)).text())
    const title = async (path, options) => /<h1[^>]*>(.*?)<\/h1>/.exec(await get(path, options))?.[1]
    assert.equal(await title('/'), await title('/'))
    assert.notEqual(await title('/propria'), await title('/propria'))
    assert.equal(await title('/busca?q=oi'), 'oi')
    assert.equal(await title('/cabecalho', { headers: { 'x-a': 'eu' } }), 'eu')
    assert.equal(await title('/quieta', { headers: { cookie: 'a=b' } }), 'b')
    assert.equal(await title('/quebrada'), 'banco', log())
    assert.equal(await title('/sai'), 'fim')
    assert.match(await get('/ilha?q=z'), /<i>z<\/i>/)
    // The middleware runs before a page that is ready.
    assert.equal((await fetch(base + '/guardada', { redirect: 'manual', headers: { cookie: 'sair=1' } })).status, 303, log())
    assert.equal(await title('/guardada'), 'guardada')
    const [read, fresh] = [await title('/lida'), await title('/nova')]
    assert.equal(await title('/lida'), read)
    assert.notEqual(await title('/nova'), fresh)
    const marked = await title('/marcada')
    assert.equal(await title('/marcada'), marked)
    assert.equal(await get('/api/renovar'), 'ok')
    assert.notEqual(await title('/marcada'), marked)
    // revalidate of the layout, also after the first renewal.
    for (let i = 0, last = await title('/prazo/a'); i < 2; i++) {
      const end = Date.now() + 8000
      let next = last
      while (next === last && Date.now() < end) {
        await new Promise((done) => setTimeout(done, 200))
        next = await title('/prazo/a')
      }
      assert.notEqual(next, last, log())
      last = next
    }

    const mdx = await get('/texto')
    for (const part of ['<h1>Olá2</h1>', '<h2 id="um">Um</h2>', '<td>Olá 3</td>', '<div class="c" style="color:red"><strong>b</strong></div>', 'id="contador">3<', '<p>a  b <div>c</div></p>']) assert(mdx.includes(part), part + '\n' + mdx)
    const errors = JSON.parse(/<pre>(.*?)<\/pre>/s.exec(mdx)[1])
    assert.match(errors[0], /^MDX:3:\d+ /)
    assert.deepEqual(errors.slice(1), ['MDX process is not allowed in the text', 'MDX .constructor is not allowed in the text', 'MDX A call to a computed name is not allowed in the text', 'MDX A computed property is not allowed in the text', 'Invalid scope key in compileMDX(): a=1,b', 'passou'])

    const browser = await launchBrowser()
    try {
      const tab = await browser.newPage({ locale: 'pt-BR' })
      const problems = []
      tab.on('pageerror', (error) => problems.push(String(error)))
      tab.on('console', (message) => message.type() === 'error' && !/favicon/.test(message.location().url) && problems.push(message.text()))
      const ready = () => tab.waitForFunction(() => performance.getEntriesByName('tessurix:boot').length)
      await tab.goto(base + '/filhos')
      await ready()
      assert.equal(await tab.locator('b').innerText(), '4')
      const steps = tab.locator('ol > li:not([hidden])')
      assert.equal(await steps.innerText(), 'um')
      for (const name of ['dois', '5']) {
        await tab.getByRole('button', { name: '+' }).click()
        await tab.waitForFunction((name) => document.querySelector('ol > li:not([hidden])').textContent.trim() === name, name)
      }
      await tab.locator('#contador').click()
      await tab.waitForFunction(() => document.querySelector('#contador').textContent === '6')
      await tab.locator('#eval').click()
      await tab.waitForFunction(() => document.querySelector('#eval').textContent === '42')
      await tab.goto(base + '/texto')
      await ready()
      await tab.locator('#contador').click()
      await tab.waitForFunction(() => document.querySelector('#contador').textContent === '4')
      assert.deepEqual(problems, [])
    } finally {
      await browser.close()
    }
  }, { BANCO: '1' })

  await writeFile(join(app, 'src/pages/_routes.server.ts'), "export const prerender = 'sempre'\n")
  const wrong = build()
  assert.notEqual(wrong.status, 0)
  assert.match(wrong.stdout + wrong.stderr, /prerender in _routes\.server\.ts needs 'auto' or false/)
  console.log('auto static: passed')
} finally {
  other.kill()
  await remove()
}
