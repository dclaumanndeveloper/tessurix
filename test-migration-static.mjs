// migrate-next: the pages that Next.js makes in the build are also made in it, texts in MDX read from a folder or by the browser,
// the CSS of a package, and a React component that counts its children.
import assert from 'node:assert/strict'
import { mkdir, readFile, rm, writeFile } from 'node:fs/promises'
import { spawnSync } from 'node:child_process'
import { dirname, join } from 'node:path'
import { installedApp, launchBrowser } from './tools/installed-app.mjs'

const { app, root, cli, build, serve, remove } = await installedApp('migracao-estatica', {
  '@tessurix/react': '', react: '^19', 'react-dom': '^19', '@types/react': '^19', '@types/react-dom': '^19',
  'next-mdx-remote': '^6.0.0', '@mdx-js/mdx': '^3.1.1', yaml: '^2.8.0', 'react-day-picker': '^9.14.0', '@types/node': '^24',
})
const next = join(root, 'next-estatico')
const page = (body, more = '') => more + `\nexport default async function Page() { ${body} }`
const files = {
  'package.json': JSON.stringify({ name: 'estatico', dependencies: { next: '16.0.0', react: '^19', 'react-dom': '^19', 'next-mdx-remote': '^6.0.0', 'react-day-picker': '^9.14.0' }, devDependencies: { '@types/node': '^24' } }),
  'tsconfig.json': JSON.stringify({ compilerOptions: { jsx: 'preserve', paths: { '@/*': ['./*'] } } }),
  'app/layout.tsx': `import "react-day-picker/style.css"
export const metadata = { title: "Estático" }
export default function RootLayout({ children }: { children: React.ReactNode }) { return <html lang="pt-BR"><body>{children}</body></html> }`,
  'app/page.tsx': `import { Passos } from "@/components/passos"
export default function Home() { return <main><h1>{String(Math.random())}</h1><Passos><p>um</p><p>dois</p></Passos></main> }`,
  'app/busca/page.tsx': `export default async function Busca({ searchParams }: { searchParams: Promise<{ q?: string }> }) { const { q } = await searchParams; return <h1>{q ?? "nada"}</h1> }`,
  'app/sempre/page.tsx': page('return <h1>{String(Math.random())}</h1>', 'export const dynamic = "force-dynamic"'),
  'app/zero/page.tsx': page('return <h1>{String(Math.random())}</h1>', 'export const revalidate = 0'),
  'app/solta/page.tsx': page('return <h1>{String(Math.random())}</h1>', 'export const revalidate = false'),
  'app/conta/layout.tsx': 'export const dynamic = "force-dynamic"\nexport default function Layout({ children }: { children: React.ReactNode }) { return <section>{children}</section> }',
  'app/conta/page.tsx': page('return <h1>{String(Math.random())}</h1>'),
  // Common addresses, which the accounts of the framework also use.
  'app/login/page.tsx': page('return <h1>Entrar</h1>'),
  'app/auth/callback/route.ts': 'export async function GET(request: Request) { return Response.json({ code: new URL(request.url).searchParams.get("code") }) }',
  'app/api/me/route.ts': 'export async function GET() { return Response.json({ nome: "Ana" }) }',
  'app/eu/page.tsx': page('const lista = await cookies(); return <h1>{lista.get("nome")?.value ?? "sem nome"}</h1>', 'import { cookies } from "next/headers"'),
  'app/dia/page.tsx': page('return <main><Agenda /></main>', 'import { Agenda } from "@/components/agenda"'),
  'app/texto/page.tsx': `import { readFile } from "node:fs/promises"
import { join } from "node:path"
import { compileMDX } from "next-mdx-remote/rsc"
const components = { Marca: ({ cor, children }: { cor: string; children: React.ReactNode }) => <mark className={cor}>{children}</mark> }
export default async function Texto() {
  const source = await readFile(join(process.cwd(), "content", "ola.mdx"), "utf8")
  const { content, frontmatter } = await compileMDX<{ titulo: string }>({ source, components, options: { parseFrontmatter: true } })
  return <article><h1>{frontmatter.titulo}</h1>{content}</article>
}`,
  'app/remoto/page.tsx': `import { serialize } from "next-mdx-remote/serialize"
import { Remoto } from "@/components/remoto"
export default async function Page() { return <main><Remoto source={await serialize("Oi **mundo**")} /></main> }`,
  'content/ola.mdx': '---\ntitulo: Olá\n---\n\nTexto <Marca cor="azul">vivo</Marca>\n',
  'components/passos.tsx': `"use client"
import { Children, useState } from "react"
export function Passos({ children }: { children: React.ReactNode }) {
  const [n, setN] = useState(0)
  return <div><b>{Children.count(children)}</b>{Children.map(children, (item, i) => <div className="passo" hidden={i !== n}>{item}</div>)}<button onClick={() => setN(n + 1)}>Próximo</button></div>
}`,
  'components/agenda.tsx': `"use client"
import { DayPicker } from "react-day-picker"
import { hy } from "react-day-picker/locale"
export function Agenda() { return <DayPicker locale={hy} mode="single" defaultMonth={new Date(2025, 0, 1)} /> }`,
  'components/remoto.tsx': `"use client"
import { MDXRemote, type MDXRemoteSerializeResult } from "next-mdx-remote"
export function Remoto({ source }: { source: MDXRemoteSerializeResult }) { return <div id="remoto"><MDXRemote {...source} /></div> }`,
}
for (const [path, text] of Object.entries(files)) {
  await mkdir(dirname(join(next, path)), { recursive: true })
  await writeFile(join(next, path), text)
}
const read = (path) => readFile(join(app, path), 'utf8')
try {
  await rm(join(app, 'src/pages/index.tsx'), { force: true })
  const done = spawnSync(process.execPath, [cli, 'migrate-next', next, '--write', '.', '--force'], { cwd: app, encoding: 'utf8' })
  assert.equal(done.status, 0, done.stdout + done.stderr)
  const report = await read('MIGRACAO-NEXT.md')
  const settings = await read('src/pages/_routes.server.ts')
  assert.match(settings, /export const prerender = 'auto'/)
  assert.match(settings, /export const accounts = false/)
  assert.match(settings, /unsafe-eval/)
  assert.match(report, /unsafe-eval/)
  for (const path of ['sempre/index', 'zero/index', 'conta/_layout']) assert.match(await read(`src/pages/${path}.server.tsx`).catch(() => read(`src/pages/${path.replace('/index', '')}.server.tsx`)), /export const prerender = false/, path)
  // A language that is not in Tessurix keeps the package, with its CSS.
  assert.match(await read('src/style.css'), /@import ['"]react-day-picker\/style\.css['"]/)
  assert.match(await read('content/ola.mdx'), /titulo: Olá/)

  const made = build()
  assert.equal(made.status, 0, made.stdout + made.stderr + report)
  const shown = Object.fromEntries([...made.stdout.matchAll(/^([○ƒ◐]) (\S+)/gm)].map(([, sign, path]) => [path, sign]))
  const expected = { '/': '○', '/busca': 'ƒ', '/sempre': 'ƒ', '/zero': 'ƒ', '/solta': '○', '/conta': 'ƒ', '/login': '○', '/eu': 'ƒ', '/dia': '○', '/texto': '○', '/remoto': '○' }
  assert.deepEqual(Object.fromEntries(Object.keys(expected).map((path) => [path, shown[path]])), expected, made.stdout + made.stderr)

  const browser = await launchBrowser()
  try {
    await serve('start', async (base, log) => {
      const get = async (path, options) => (await (await fetch(base + path, options)).text()).replaceAll('<!--sep-->', '')
      const title = async (path, options) => /<h1[^>]*>(.*?)<\/h1>/.exec(await get(path, options))?.[1]
      for (const path of ['/', '/solta']) assert.equal(await title(path), await title(path), path)
      for (const path of ['/sempre', '/zero', '/conta']) assert.notEqual(await title(path), await title(path), path)
      assert.equal(await title('/busca?q=oi'), 'oi')
      assert.equal(await title('/eu', { headers: { cookie: 'nome=Ana' } }), 'Ana')
      assert.equal(await title('/login'), 'Entrar')
      assert.equal(await get('/auth/callback?code=7'), '{"code":"7"}')
      assert.equal(await get('/api/me'), '{"nome":"Ana"}')
      assert.doesNotMatch(await get('/robots.txt'), /login|conta/)
      const text = await get('/texto')
      assert.match(text, /<h1>Olá<\/h1>/)
      assert.match(text, /<p>Texto <mark class="azul">vivo<\/mark><\/p>/)

      const tab = await browser.newPage({ locale: 'pt-BR' })
      const problems = []
      tab.on('pageerror', (error) => problems.push(String(error)))
      tab.on('console', (message) => message.type() === 'error' && !/favicon/.test(message.location().url) && problems.push(message.text()))
      const open = async (path) => {
        await tab.goto(base + path)
        await tab.waitForFunction(() => performance.getEntriesByName('tessurix:boot').length)
      }
      await open('/')
      assert.equal(await tab.locator('b').innerText(), '2')
      assert.equal(await tab.locator('.passo:visible').innerText(), 'um')
      await tab.getByRole('button', { name: 'Próximo' }).click()
      await tab.waitForFunction(() => document.querySelector('.passo:not([hidden])')?.textContent.trim() === 'dois')
      await open('/remoto')
      await tab.waitForFunction(() => document.querySelector('#remoto strong')?.textContent === 'mundo')
      await open('/dia')
      // The CSS of the package arrived.
      assert.equal(await tab.locator('.rdp-day_button').nth(8).evaluate((el) => getComputedStyle(el).cursor), 'pointer')
      assert.deepEqual(problems, [], log())
    })
  } finally {
    await browser.close()
  }
  console.log('OK migration: static pages, MDX, CSS of packages and children')
} finally {
  await remove()
}
