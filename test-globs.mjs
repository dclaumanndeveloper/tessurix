// import.meta.glob, import.meta.env, the comments of import() and the attributes of import, on the server, in the browser and in development.
import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { mkdir, mkdtemp, readdir, readFile, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { bundlerSyntax, globExpression, globFiles } from './tools/bundler-syntax.mjs'
import { installedApp, launchBrowser } from './tools/installed-app.mjs'

const write = async (root, files) => {
  for (const [path, text] of Object.entries(files)) {
    await mkdir(dirname(join(root, path)), { recursive: true })
    // On Windows the file is busy while the server reads it, as an editor also finds.
    for (let left = 20; ; left--)
      try {
        await writeFile(join(root, path), text)
        break
      } catch (error) {
        if (error.code !== 'EBUSY' || !left) throw error
        await new Promise((done) => setTimeout(done, 100))
      }
  }
}
{
  for (const [glob, yes, no] of [
    ['a/*.js', ['a/b.js', 'a/.js'], ['a/b/c.js', 'a/b.jsx', 'b.js']],
    ['a/**/*.js', ['a/b.js', 'a/b/c/d.js'], ['b/a/c.js']],
    ['a/**', ['a/b', 'a/b/c.js'], ['b']],
    ['a/{b,c}?.[jt]s', ['a/b1.js', 'a/c2.ts'], ['a/b.js', 'a/b1.cs', 'a/d1.js']],
    ['a/[!b]+(1).js', ['a/c+(1).js'], ['a/b+(1).js']],
    ['a/[slug]/x.js', ['a/s/x.js'], ['a/[slug]/x.js']],
  ]) {
    for (const path of yes) assert(globExpression(glob).test(path), glob + ' ' + path)
    for (const path of no) assert(!globExpression(glob).test(path), glob + ' ' + path)
  }
  const root = await mkdtemp(join(tmpdir(), 'tessurix-glob-'))
  await write(root, Object.fromEntries(['src/a/self.ts', 'src/a/Bc.ts', 'src/a/b.ts', 'src/a/b.test.ts', 'src/a/types.d.ts', 'src/a/deep/c.ts', 'src/z.ts', 'texts/é.md', 'texts/z.md', 'node_modules/p/x.js', '.tessurix/y.md', 'other/node_modules/q/k.md'].map((path) => [path, ''])))
  const keys = (patterns, options) => globFiles(root, 'src/a/self.ts', patterns, options).files.map(([key]) => key)
  assert.deepEqual(keys('./*.ts'), ['./Bc.ts', './b.test.ts', './b.ts'])
  assert.deepEqual(keys(['./**/*.ts', '!**/*.test.ts']), ['./Bc.ts', './b.ts', './deep/c.ts'])
  assert.deepEqual(keys(['../*.ts', './deep/*', '!./b.ts']), ['../z.ts', './deep/c.ts'])
  assert.deepEqual(keys('/texts/*.md'), ['/texts/z.md', '/texts/é.md'])
  assert.deepEqual(keys('/**/*.md'), ['/texts/z.md', '/texts/é.md'])
  assert.deepEqual(keys('./*.md', { base: '/texts' }), ['./z.md', './é.md'])
  assert.deepEqual(keys('*.md', { base: '../../texts' }), ['./z.md', './é.md'])
  assert.deepEqual(keys('./b*.TS'), [])
  assert.deepEqual(keys('./b*.TS', { caseSensitive: false }), ['./Bc.ts', './b.test.ts', './b.ts'])
  assert.deepEqual(keys('/node_modules/p/*.js'), ['/node_modules/p/x.js'])
  assert.deepEqual(globFiles(root, 'src/a/self.ts', '/texts/*.md').folders, ['texts'])
  const fails = (code, error) => assert.throws(() => bundlerSyntax(code, 'src/a/self.ts', { root }), error)
  fails("\n  import.meta.glob(name)", /src\/a\/self\.ts:2:3 import\.meta\.glob takes only fixed texts/)
  fails("import.meta.glob('a/*.ts')", /start with/)
  fails("import.meta.glob('../../../*.ts')", /outside the project/)
  fails("import.meta.glob('./*.ts', { as: 'raw' })", /Use query/)
  const text = (code) => bundlerSyntax(code, 'src/a/self.ts', { root })?.text
  assert.equal(text("const a = import.meta.glob('./d*/*.ts')"), 'const a = ({"./deep/c.ts":()=>import("./deep/c.ts")})')
  assert.equal(text("const a = import.meta.glob<\n{ a: 1 }>('./d*/*.ts', { eager: true, import: 'a' })\nb"), 'const a = ({"./deep/c.ts":__glob10_0})\n\nb\n;import {a as __glob10_0} from "./deep/c.ts"')
  assert.equal(text("import(/* turbopackIgnore: true */ name)"), 'import(/* webpackIgnore: true */ name)')
  assert.equal(text("require(/* webpackIgnore: true */ 'x')"), "(0,require)(/* webpackIgnore: true */ 'x')")
  assert.equal(text("import(/* turbopackOptional: true */ './deep/c')"), undefined)
  assert.match(text("import(/* turbopackOptional: true */ './none')"), /^Promise\.reject\(.*MODULE_NOT_FOUND/)
  assert.equal(text("import(/* webpackChunkName: 'a' */ './none')"), undefined)
  assert.equal(text("'import.meta.glob(x)' // turbopackIgnore"), undefined)
  await rm(root, { recursive: true, force: true })
}

const shared = {
  'public/extra.js': 'export default "data"\n',
  'content/a.mdx': "import { dobro } from './conta.ts'\n\nexport const titulo = 'Primeiro'\n\n# Olá do MDX {dobro(4)}\n",
  'content/conta.ts': 'export const dobro = (n: number): number => n * 2\n',
  'content/dados/um.json': '{ "nome": "um" }',
  'content/dados/dois.json': '{ "nome": "dois" }',
  'content/nota.txt': 'uma nota',
  'loaders/upper.cjs': 'module.exports = function (text) { return "export default " + JSON.stringify(text.trim().toUpperCase() + (this.getOptions().fim || "")) }\n',
}
const parts = (ui) => ({
  'pecas/a.ts': "export const nome = 'peça a'\nexport default 1\n",
  'pecas/b.ts': "export const nome = 'peça b'\nexport default 2\n",
  'pecas/b.test.ts': "throw Error('not this one')\n",
  'textos/oi.txt': 'oi do texto\n',
  'textos/bytes.dat': 'abc',
  'opcional.ts': `export async function opcional(): Promise<string> {
  try {
    // @ts-ignore: it does not exist
    await import(/* turbopackOptional: true */ './nao-existe')
    return 'existe'
  } catch (error) {
    return (error as { code: string }).code
  }
}
export const ignorado = (url: string): Promise<{ default: string }> => import(/* turbopackIgnore: true */ url)
export const endereco = (): string => new URL(/* turbopackIgnore: true */ './nada.txt', 'http://site/pasta/').href
`,
  'junto.ts': `import oi from '${ui}/textos/oi.txt' with { turbopackLoader: './loaders/upper.cjs', turbopackLoaderOptions: '{"fim":"!"}', turbopackAs: '*.js' }
import cru from '${ui}/textos/oi.txt' with { type: 'text' }
import bytes from '${ui}/textos/bytes.dat' with { type: 'bytes' }
const prontas = import.meta.glob<number>(['${ui}/pecas/*.ts', '!**/*.test.ts'], { eager: true, import: 'default' })
const nomes = import.meta.glob<string>(['${ui}/pecas/*.ts', '!**/*.test.ts'], { import: 'nome' })
const crus = import.meta.glob<string>('${ui}/pecas/a.ts', { eager: true, query: '?raw', import: 'default' })
const dados = import.meta.glob<{ nome: string }>('/content/dados/*.json', { eager: true, import: 'default' })
export async function junto(): Promise<string> {
  const lidos: string[] = []
  for (const [key, load] of Object.entries(nomes)) lidos.push(key.split('/').pop() + '=' + (await load()))
  return JSON.stringify([oi, cru.trim(), bytes.length, Object.values(prontas), lidos, Object.values(crus)[0]?.includes('peça a'), Object.entries(dados).map(([key, { nome }]) => key + '=' + nome)])
}
const { MODE } = import.meta.env
export const ambiente = JSON.stringify([import.meta.env.DEV, import.meta.env.PROD, MODE, import.meta.env['BASE_URL'], import.meta.env.SSR])
if (import.meta.env.DEV) console.debug('so-no-desenvolvimento')
`,
})
const expected = ['OI DO TEXTO!', 'oi do texto', 3, [1, 2], ['a.ts=peça a', 'b.ts=peça b'], true, ['/content/dados/dois.json=dois', '/content/dados/um.json=um']]
const { app, root, put, cli, build, serve, remove } = await installedApp('globs', { '@tessurix/react': '', react: '19.2.0', 'react-dom': '19.2.0', '@types/react': '19.2.0', '@types/react-dom': '19.2.0', '@mdx-js/mdx': '^3.1.1' })
const browser = await launchBrowser()
/** Where the texts are. The conversion takes a project without src/ to src/. */
let place = ''
const visit = (development, base = '/') => async (url, log) => {
  const page = await browser.newPage()
  const errors = []
  const scripts = []
  page.on('pageerror', (error) => errors.push(error.message))
  page.on('response', async (response) => {
    if (/\.js$/.test(new URL(response.url()).pathname)) scripts.push(await response.text().catch(() => ''))
  })
  const answer = await fetch(url + base)
  assert.equal(answer.status, 200, (await answer.text()).slice(0, 2000) + log().slice(-3000))
  await page.goto(url + base)
  await page.waitForFunction(() => document.querySelector('#cliente')?.textContent?.startsWith('['), undefined, { timeout: 15000 }).catch((error) => assert.fail(error.message + '\n' + errors.join('\n') + log().slice(-1500)))
  const read = async (id) => JSON.parse(await page.textContent(id))
  const mode = [development, !development, development ? 'development' : 'production', base === '/' ? '/' : base + '/']
  assert.deepEqual(await read('#servidor'), expected)
  assert.deepEqual(await read('#cliente'), expected)
  assert.deepEqual(await read('#ambiente'), [...mode, true])
  assert.deepEqual(await read('#ambiente-cliente'), [...mode, false])
  assert.equal(await page.textContent('#opcional'), 'MODULE_NOT_FOUND data http://site/pasta/nada.txt')
  assert.equal(await page.textContent('#opcional-cliente'), 'MODULE_NOT_FOUND data http://site/pasta/nada.txt')
  assert.match(await page.textContent('#mdx'), /Olá do MDX 8/)
  assert.equal(await page.textContent('#titulo'), 'Primeiro')
  if (!development) assert(!scripts.join('').includes('so-no-desenvolvimento'))
  if (development) {
    const waits = async (id, text) => {
      for (let n = 0; ; n++) {
        const html = await (await fetch(url)).text()
        const [, found] = new RegExp('id="' + id + '"[^>]*>([^<]*(?:<(?!/main)[^<]*)*)').exec(html) ?? []
        if (found?.includes(text)) return
        assert(n < 100, 'No ' + text + '\n' + log().slice(-1500))
        await new Promise((done) => setTimeout(done, 200))
      }
    }
    await write(app, { [place + 'content/dados/tres.json']: '{ "nome": "novo" }' })
    await waits('servidor', 'tres.json=novo')
    await write(app, { [place + 'content/dados/tres.json']: '{ "nome": "outro" }' })
    await waits('servidor', 'tres.json=outro')
    await rm(join(app, place + 'content/dados/tres.json'))
    await write(app, { [place + 'content/a.mdx']: shared['content/a.mdx'].replace('Olá', 'Tchau') })
    await waits('mdx', 'Tchau')
    await write(app, { [place + 'content/a.mdx']: shared['content/a.mdx'] })
  }
  assert.deepEqual(errors, [])
  await page.close()
}
const check = async () => {
  const made = build()
  assert.equal(made.status, 0, made.stdout + made.stderr)
  await serve('start', visit(false))
  await serve('dev', visit(true))
}
const empty = async () => {
  for (const path of await readdir(join(app, 'src'))) if (path !== 'tessurix.d.ts') await rm(join(app, 'src', path), { recursive: true })
}
const data = "'data:text/javascript,export default \"data\"'"
const address = "import.meta.env.BASE_URL + 'extra.js'"
try {
  // A project of Next.js, converted.
  const next = join(root, 'next')
  await write(next, {
    ...shared,
    ...Object.fromEntries(Object.entries(parts('.')).map(([path, text]) => ['lib/' + path, text])),
    'package.json': JSON.stringify({ dependencies: { next: '16.5.3', react: '19.2.0', 'react-dom': '19.2.0' } }),
    'app/layout.tsx': "import './globals.css'\nexport default function Layout({ children }: { children: React.ReactNode }) { return <html lang=\"pt\"><body>{children}</body></html> }",
    'app/globals.css': "@import 'tailwindcss';\n",
    'app/page.tsx': `import { ambiente, junto } from '../lib/junto'
import { endereco, ignorado, opcional } from '../lib/opcional'
import Cliente from './cliente'
const posts = import.meta.glob<{ default: React.ComponentType; titulo: string }>('/content/*.mdx')
export default async function Page() {
  const { default: Post, titulo } = await posts['/content/a.mdx']!()
  return <main><p id="servidor">{await junto()}</p><p id="ambiente">{ambiente}</p><p id="opcional">{await opcional()} {(await ignorado(${data})).default} {endereco()}</p><p id="titulo">{titulo}</p><Cliente /><div id="mdx"><Post /></div></main>
}`,
    'app/cliente.tsx': `'use client'
import { useEffect, useState } from 'react'
import { ambiente, junto } from '../lib/junto'
import { endereco, ignorado, opcional } from '../lib/opcional'
export default function Cliente() {
  const [texto, setTexto] = useState('')
  const [outro, setOutro] = useState('')
  const [meu, setMeu] = useState('')
  useEffect(() => { (async () => { setMeu(ambiente); setOutro(await opcional() + ' ' + (await ignorado(${address})).default + ' ' + endereco()); setTexto(await junto()) })() }, [])
  return <div><p id="cliente">{texto}</p><p id="ambiente-cliente">{meu}</p><p id="opcional-cliente">{outro}</p></div>
}`,
  })
  await empty()
  const run = spawnSync(process.execPath, [cli, 'migrate-next', next, '--write', app, '--force'], { cwd: app, encoding: 'utf8' })
  assert.equal(run.status, 0, run.stdout + run.stderr)
  place = 'src/'
  await check()
  place = ''

  // The same written for Tessurix, with an address before the pages, and a test.
  await empty()
  await write(app, shared)
  const { globRoot, ...options } = JSON.parse(await readFile(join(app, 'package.json'), 'utf8')).tessurix
  assert.equal(globRoot, 'src')
  await writeFile(join(app, 'package.json'), JSON.stringify({ ...JSON.parse(await readFile(join(app, 'package.json'), 'utf8')), tessurix: options }))
  await write(join(app, 'src/lib'), parts('.'))
  await put('src/style.css', "@import 'tailwindcss';\n")
  await put('src/pages/_routes.server.ts', 'export const accounts = false\n')
  await put('src/pages/index.server.tsx', `import { h } from '@tessurix/runtime'
import { ambiente, junto } from '../lib/junto.js'
import { endereco, ignorado, opcional } from '../lib/opcional.js'
import Cliente from './cliente.client.js'
const posts = import.meta.glob<{ default: () => HTMLElement; titulo: string }>('/content/*.mdx', { eager: true })
export default async function Home() {
  const { default: Post, titulo } = posts['/content/a.mdx']!
  return <main><p id="servidor">{await junto()}</p><p id="ambiente">{ambiente}</p><p id="opcional">{await opcional()} {(await ignorado(${data})).default} {endereco()}</p><p id="titulo">{titulo}</p><Cliente /><div id="mdx"><Post /></div></main>
}`)
  await put('src/pages/cliente.client.tsx', `import { h, signal } from '@tessurix/runtime'
import { ambiente, junto } from '../lib/junto.js'
import { endereco, ignorado, opcional } from '../lib/opcional.js'
export default function Cliente() {
  const texto = signal('')
  const outro = signal('')
  const meu = signal('')
  if (!import.meta.env.SSR) void (async () => { meu.set(ambiente); outro.set(await opcional() + ' ' + (await ignorado(${address})).default + ' ' + endereco()); texto.set(await junto()) })()
  return <div><p id="cliente">{texto}</p><p id="ambiente-cliente">{meu}</p><p id="opcional-cliente">{outro}</p></div>
}`)
  await put('src/lib/globs.test.ts', `import assert from 'node:assert/strict'
import { test } from 'node:test'
test('glob', () => {
  assert.deepEqual(Object.keys(import.meta.glob('./pecas/[ab].ts')), ['./pecas/a.ts', './pecas/b.ts'])
  assert.deepEqual(import.meta.glob('./textos/*.txt', { eager: true, query: 'raw', import: 'default' }), { './textos/oi.txt': 'oi do texto\\n' })
  assert.equal(import.meta.env.MODE, 'test')
})
`)
  const tested = spawnSync(process.execPath, [cli, 'test', 'globs.test'], { cwd: app, encoding: 'utf8' })
  assert.equal(tested.status, 0, tested.stdout + tested.stderr)
  await rm(join(app, 'src/lib/globs.test.ts'))
  await check()
  const file = join(app, 'package.json')
  const pkg = JSON.parse(await readFile(file, 'utf8'))
  // The address of a file, with a rule that has no loader.
  await writeFile(file, JSON.stringify({ ...pkg, tessurix: { ...pkg.tessurix, loaders: { '*.pdf': { type: 'asset' } } } }))
  await put('src/lib/manual.pdf', 'conteúdo do manual')
  await put('src/pages/manual.server.tsx', "import { h } from '@tessurix/runtime'\nimport manual from '../lib/manual.pdf'\nexport default function Manual() { return <a href={manual}>manual</a> }")
  await put('src/pages/_routes.server.ts', "export const accounts = false\nexport const basePath = '/loja'\n")
  const made = build()
  assert.equal(made.status, 0, made.stdout + made.stderr)
  await serve('start', async (url, log) => {
    await visit(false, '/loja')(url, log)
    const [, address] = /<a href="([^"]+)">manual/.exec(await (await fetch(url + '/loja/manual')).text())
    assert.match(address, /^\/loja\/_tessurix\/file\/\w+\/manual\.pdf$/)
    const file = await fetch(url + address)
    assert.equal(file.headers.get('content-type'), 'application/pdf')
    assert.equal(await file.text(), 'conteúdo do manual')
  })
} finally {
  await browser.close()
  await remove()
}
console.log('Globs passed')
