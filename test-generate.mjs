// tessurix.generate: programs that write files of src/ before the build, JSX that a compiler wrote, and velite in migrate-next.
import assert from 'node:assert/strict'
import { existsSync } from 'node:fs'
import { mkdir, readFile, rm, writeFile } from 'node:fs/promises'
import { spawnSync } from 'node:child_process'
import { dirname, join } from 'node:path'
import { setTimeout as sleep } from 'node:timers/promises'
import { programsOf } from './tools/next-generate.mjs'
import { installedApp, launchBrowser } from './tools/installed-app.mjs'

assert.deepEqual(programsOf({ prebuild: 'npm-run-all limpa', build: 'prisma generate && npx graphql-codegen --config codegen.ts && next build && echo fim' }), ['npm-run-all limpa', 'graphql-codegen --config codegen.ts'])
assert.deepEqual(programsOf({ build: 'cross-env A=1 next build' }), [])
assert.deepEqual(programsOf(), [])

const { app, root, cli, put, build, serve, remove } = await installedApp('gerador', {
  '@tessurix/react': '', react: '^19', 'react-dom': '^19', '@types/react': '^19', '@types/react-dom': '^19',
})
// The part of velite that the test needs: it reads the addresses of the config and writes the data.
const velite = {
  'package.json': JSON.stringify({ name: 'velite', version: '0.4.0', type: 'module', types: 'index.d.ts', exports: { '.': { types: './index.d.ts', default: './index.js' } }, bin: { velite: './bin.js' } }),
  'index.js': 'export const defineConfig = (x) => x\nexport const defineCollection = (x) => x\n',
  'index.d.ts': 'export function defineConfig<T>(x: T): T\nexport function defineCollection<T>(x: T): T\n',
  'bin.js': `import { mkdirSync, readFileSync, readdirSync, watch, writeFileSync } from 'node:fs'
import { dirname, resolve } from 'node:path'
const args = process.argv.slice(2)
const config = resolve(args[args.indexOf('--config') + 1])
const text = readFileSync(config, 'utf8')
const at = (name) => resolve(dirname(config), new RegExp(name + ": '([^']+)'").exec(text)[1])
const code = (body) => 'const{Fragment:e,jsx:n,jsxs:o}=arguments[0];function c(t){const{Contador:r,Total:s}=t.components;return o(e,{children:[n("p",{className:"texto",style:{marginTop:4},children:' + JSON.stringify(body) + '}),n(r,{inicio:3}),n(s,{n:2})]})}return{default:c}'
function write() {
  const posts = readdirSync(at('root') + '/posts').map((name) => { const [title, body] = readFileSync(at('root') + '/posts/' + name, 'utf8').trim().split('\\n'); return { slug: name.replace('.mdx', ''), title, code: code(body), assets: at('assets').replaceAll('\\\\', '/').endsWith('/public/static') && !at('assets').includes('src') } })
  mkdirSync(at('data'), { recursive: true })
  writeFileSync(at('data') + '/posts.json', JSON.stringify(posts))
  writeFileSync(at('data') + '/index.js', "export { default as posts } from './posts.json' with { type: 'json' }\\n")
  writeFileSync(at('data') + '/index.d.ts', 'export interface Post { slug: string; title: string; code: string; assets: boolean }\\nexport declare const posts: Post[]\\n')
}
write()
console.log('dados prontos')
if (args.includes('--watch')) watch(at('root'), { recursive: true }, write)
`,
}
const next = join(root, 'next')
const project = {
  'package.json': JSON.stringify({ name: 'blog', scripts: { build: 'gera-tipos && next build' }, dependencies: { next: '16.0.0', react: '^19', 'react-dom': '^19' }, devDependencies: { velite: '0.4.0' } }),
  'tsconfig.json': JSON.stringify({ compilerOptions: { jsx: 'preserve', baseUrl: '.', paths: { '@/*': ['./*'], '#site/content': ['./.velite'] } } }),
  'next.config.mjs': "if (!process.env.VELITE_STARTED) { process.env.VELITE_STARTED = '1'; const { build } = await import('velite'); await build() }\nexport default {}",
  'velite.config.ts': `import { defineConfig, defineCollection } from "velite"
const posts = defineCollection({ name: "Post", pattern: "posts/**/*.mdx" })
export default defineConfig({ root: "content", output: { data: ".velite", base: "/static/", assets: "public/static" }, collections: { posts } })`,
  'content/posts/ola.mdx': 'Olá\nTexto do primeiro\n',
  // Written by velite in the Next.js project, so it does not go.
  '.velite/index.js': 'export const posts = 1',
  'components/contador.tsx': '"use client"\nimport { useState } from "react"\nexport function Contador({ inicio }: { inicio: number }) { const [n, setN] = useState(inicio); return <button onClick={() => setN(n + 1)}>Conta {n}</button> }',
  'components/total.tsx': 'export function Total(props: { n?: number }) { return <b id="total">Total {props.n}</b> }',
  'components/mdx-content.tsx': `import * as runtime from "react/jsx-runtime"
import { Contador } from "./contador"
const useMDXComponent = (code: string) => { const fn = new Function(code); return fn({ ...runtime }).default }
interface MDXProps { code: string; components?: Record<string, React.ComponentType> }
export const MDXContent = ({ code, components }: MDXProps) => { const Component = useMDXComponent(code); return <Component components={{ Contador, ...components }} /> }`,
  'app/layout.tsx': 'export const metadata = { title: "Blog" }\nexport default function RootLayout({ children }: { children: React.ReactNode }) { return <html lang="pt-BR"><body>{children}</body></html> }',
  'app/page.tsx': 'import { posts } from "#site/content"\nexport default function Home() { return <ul>{posts.map((p) => <li key={p.slug}>{p.title} {String(p.assets)}</li>)}</ul> }',
  'app/[slug]/page.tsx': `import { notFound } from "next/navigation"
import { posts, type Post } from "@/.velite"
import { MDXContent } from "@/components/mdx-content"
import { Total } from "@/components/total"
const getPost = (slug: string): Post | undefined => posts.find((p) => p.slug === slug)
export const generateStaticParams = () => posts.map((p) => ({ slug: p.slug }))
export default async function Page({ params }: { params: Promise<{ slug: string }> }) { const { slug } = await params; const post = getPost(slug); if (!post) notFound(); return <article><MDXContent code={post.code} components={{ Total }} /></article> }`,
}
const browser = await launchBrowser()
try {
  for (const [path, text] of Object.entries(velite)) await put('node_modules/velite/' + path, text)
  for (const [path, text] of Object.entries(project)) {
    await mkdir(dirname(join(next, path)), { recursive: true })
    await writeFile(join(next, path), text)
  }
  await rm(join(app, 'src/pages/index.tsx'), { force: true })
  const done = spawnSync(process.execPath, [cli, 'migrate-next', next, '--write', '.', '--force'], { cwd: app, encoding: 'utf8' })
  assert.equal(done.status, 0, done.stdout + done.stderr)
  const read = (path) => readFile(join(app, path), 'utf8')
  const pkg = JSON.parse(await read('package.json'))
  assert.equal(pkg.tessurix.generate[0].run, 'velite build --config src/velite.config.ts --clean')
  assert.equal(pkg.devDependencies.velite, '0.4.0')
  assert.match(await read('src/velite.config.ts'), /root: 'content'[\s\S]*data: '\.velite'[\s\S]*assets: '\.\.\/public\/static'/)
  assert.match(await read('.gitignore'), /^src\/\.velite\/$/m)
  assert.equal(await read('src/content/posts/ola.mdx'), project['content/posts/ola.mdx'])
  assert(!existsSync(join(app, 'src/.velite')), 'what velite writes does not go')
  assert.match(await read('src/components/mdx-content.tsx'), /@tessurix\/runtime\/jsx-runtime/)
  assert.match(await read('MIGRACAO-NEXT.md'), /gera-tipos[\s\S]*tessurix\.generate/)

  const made = build()
  assert.equal(made.status, 0, made.stdout + made.stderr)
  assert.match(made.stdout, /dados prontos/)
  const show = async (base, log) => {
    const page = await browser.newPage()
    const errors = []
    page.on('pageerror', (error) => errors.push(String(error)))
    page.on('console', (line) => line.type() === 'error' && !line.location().url.endsWith('/favicon.ico') && errors.push(line.text()))
    await page.goto(base + '/')
    assert.equal(await page.textContent('li'), 'Olá true')
    await page.goto(base + '/ola')
    assert.equal(await page.textContent('p.texto'), 'Texto do primeiro')
    assert.equal(await page.locator('p.texto').evaluate((e) => e.style.marginTop), '4px')
    assert.equal(await page.textContent('#total'), 'Total 2')
    await page.waitForFunction(() => performance.getEntriesByName('tessurix:boot').length)
    await page.getByRole('button', { name: 'Conta 3' }).click()
    await page.getByRole('button', { name: 'Conta 4' }).waitFor()
    assert.deepEqual(errors, [], log())
    return page
  }
  await serve('start', show)
  await serve('dev', async (base, log) => {
    const page = await show(base, log)
    await put('src/content/posts/ola.mdx', 'Olá\nTexto mudado\n')
    await page.waitForFunction(() => document.querySelector('p.texto')?.textContent === 'Texto mudado', undefined, { timeout: 30000 }).catch((error) => assert.fail(error.message + log()))
  })
  // The program ends together with tessurix dev.
  await sleep(500)
  const before = await read('src/.velite/posts.json')
  await put('src/content/posts/ola.mdx', 'Olá\nDepois\n')
  await sleep(1000)
  assert.equal(await read('src/.velite/posts.json'), before, 'the program stopped')

  const refused = async (generate, message) => {
    await put('package.json', JSON.stringify({ ...pkg, tessurix: { ...pkg.tessurix, generate } }))
    const { status, stderr } = build()
    assert.notEqual(status, 0)
    assert.match(stderr, message)
  }
  await put('falha.mjs', 'process.exit(3)')
  await refused(['node falha.mjs'], /Falha em node falha\.mjs/)
  await refused(['inexistente --x'], /nenhum pacote do package\.json tem o comando inexistente/)
  await refused(['node a.mjs && node b.mjs'], /um comando em cada item/)
  await refused([{ rode: 'x' }], /aceita um comando ou/)
  await refused('velite', /precisa ser uma lista/)
  console.log('ok generate')
} finally {
  await browser.close()
  await remove()
}
