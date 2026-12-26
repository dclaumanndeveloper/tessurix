// migrate-next: what a project with a database and accounts in the page has. Prisma and its generated client, actions that use what the
// component has, props passed on whole, client pages with promises, push followed by refresh, and packages with compiled code inside others.
import assert from 'node:assert/strict'
import { mkdir, readFile, readdir, rm, writeFile } from 'node:fs/promises'
import { existsSync } from 'node:fs'
import { spawn, spawnSync } from 'node:child_process'
import { dirname, join } from 'node:path'
import { installedApp, launchBrowser } from './tools/installed-app.mjs'

const { app, root, cli, put, build, serve, remove } = await installedApp('migracao-dados', {
  '@tessurix/react': '', react: '^19', 'react-dom': '^19', '@types/react': '^19', '@types/react-dom': '^19', '@types/node': '^24',
})
const next = join(root, 'next-dados')
const schema = `generator client {
  provider = "prisma-client"
  output   = "../generated/prisma"
}
datasource db { provider = "sqlite" }
model Nota { id Int @id }
`
const files = {
  'package.json': JSON.stringify({ name: 'dados', dependencies: { next: '16.0.0', react: '^19', 'react-dom': '^19', adaptador: '1', moldura: '1' }, devDependencies: { '@types/node': '^24', prisma: '^7' } }),
  'tsconfig.json': JSON.stringify({ compilerOptions: { jsx: 'preserve', paths: { '@/*': ['./*'] } } }),
  'prisma/schema.prisma': schema,
  'prisma/migrations/1_inicio/migration.sql': 'CREATE TABLE "Nota" ("id" INTEGER)',
  'prisma/dev.db': 'dados da máquina',
  'prisma.config.ts': 'export default { schema: "prisma/schema.prisma" }',
  // The generated client: files that name each other with .ts, and one name that is a value and a type.
  'generated/prisma/client.ts': `import { criar } from "./internal/class.ts"
import type * as Prisma from "./internal/tipos.ts"
export * from "./enums.ts"
export const PrismaClient = criar()
export type PrismaClient = Prisma.Cliente`,
  'generated/prisma/internal/class.ts': `import type { Cliente } from "./tipos.ts"
import { abrir } from "adaptador"
const mesa = (globalThis as unknown as { mesa?: { id: number; texto: string }[] })
export const criar = () => class { notas = (mesa.mesa ??= []); motor = abrir() } as unknown as new () => Cliente`,
  'generated/prisma/internal/tipos.ts': 'export interface Cliente { notas: { id: number; texto: string }[]; motor: string }',
  'generated/prisma/enums.ts': 'export const Cor = { azul: "azul" } as const',
  'lib/db.ts': `import { Cor, PrismaClient } from "@/generated/prisma/client"
export const db: PrismaClient = new PrismaClient()
export const cor = Cor.azul`,
  'app/layout.tsx': `import Link from "next/link"
import { cookies } from "next/headers"
import { connection } from "next/server"
export const metadata = { title: "Dados" }
export default async function RootLayout({ children }: { children: React.ReactNode }) {
  await connection()
  const nome = (await cookies()).get("nome")?.value
  return <html lang="pt-BR"><body><nav><Link href="/entrar">Entrar</Link> <Link href="/notas">Notas</Link> <Link href="/cliente/7?aba=x">Cliente</Link> <Link href="/marca">Marca</Link></nav><p id="quem">{nome ?? "visitante"}</p>{children}</body></html>
}`,
  'app/page.tsx': 'export default function Home() { return <h1>Início</h1> }',
  'app/entrar/page.tsx': `"use client"
import { useRouter } from "next/navigation"
export default function Entrar() {
  const router = useRouter()
  return <main><h1>Entrar</h1><button onClick={async () => { await fetch("/api/entrar", { method: "POST" }); router.push("/notas"); router.refresh() }}>Sou Ana</button></main>
}`,
  'app/api/entrar/route.ts': `import { cookies } from "next/headers"
export async function POST() { (await cookies()).set("nome", "Ana"); return Response.json({ ok: true }) }`,
  'app/notas/page.tsx': `import { cookies } from "next/headers"
import { revalidatePath } from "next/cache"
import { cor, db } from "@/lib/db"
export default async function Notas() {
  const nome = (await cookies()).get("nome")?.value
  async function autor() { return (await cookies()).get("nome")?.value ?? "ninguém" }
  async function criar(dados: FormData) {
    "use server"
    db.notas.push({ id: db.notas.length + 1, texto: String(dados.get("texto")) + " de " + (await autor()) })
    revalidatePath("/notas")
  }
  return <main><h1>Notas de {nome ?? "ninguém"}</h1><p id="motor">{db.motor} {cor}</p><form action={criar}><input name="texto" aria-label="Texto" /><button>Criar</button></form><ul id="lista">{db.notas.map((n) => <li key={n.id}>{n.texto}</li>)}</ul></main>
}`,
  'app/cliente/[id]/page.tsx': `"use client"
import { use } from "react"
import { Moldura } from "moldura"
export default function Cliente({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ aba?: string }> }) {
  const { id } = use(params)
  const { aba = "dados" } = use(searchParams)
  return <main><h1>Cliente {id}</h1><p id="aba">{aba}</p><Moldura>dentro</Moldura></main>
}`,
  'app/produto/[id]/page.tsx': `import { achar } from "@/lib/produto"
type Props = { params: Promise<{ id: string }>; searchParams: Promise<{ cor?: string }> }
export async function generateMetadata(props: Props) { return { title: (await achar(props)).nome } }
export default async function Produto(props: Props) {
  const { nome } = await achar(props)
  const { cor } = await props.searchParams
  return <main><h1>{nome}</h1><p id="cor">{cor ?? "sem cor"}</p></main>
}`,
  'lib/produto.ts': 'export async function achar({ params }: { params: Promise<{ id: string }> }) { return { nome: "Produto " + (await params).id } }',
  'app/marca/page.tsx': `"use client"
import Script from "next/script"
export default function Marca() { return <main><h1>Marca</h1><Script id="marca" strategy="afterInteractive">{\`globalThis.marcas = [...(globalThis.marcas ?? []), "sim"]\`}</Script></main> }`,
}
const packages = {
  'adaptador/package.json': JSON.stringify({ name: 'adaptador', version: '1.0.0', exports: { types: './index.d.ts', default: './index.js' }, dependencies: { motor: '1' } }),
  'adaptador/index.js': "const motor = require('motor')\nexports.abrir = () => 'motor ' + motor.nome",
  'adaptador/index.d.ts': 'export function abrir(): string',
  // Only the other package has it, and it chooses a file that the build cannot know.
  'adaptador/node_modules/motor/package.json': JSON.stringify({ name: 'motor', version: '1.0.0', gypfile: true, main: './index.js' }),
  'adaptador/node_modules/motor/index.js': "const parte = ['dados', 'cjs'].join('.')\nmodule.exports = require(require('node:path').join(__dirname, parte))",
  'adaptador/node_modules/motor/dados.cjs': "module.exports = { nome: 'ligado' }",
  // Its types use the JSX of React that is global.
  'moldura/package.json': JSON.stringify({ name: 'moldura', version: '1.0.0', type: 'module', exports: { types: './index.d.ts', default: './index.js' }, peerDependencies: { react: '*' } }),
  'moldura/index.js': "import { createElement } from 'react'\nexport const Moldura = ({ children }) => createElement('div', { id: 'moldura' }, children)",
  'moldura/index.d.ts': "import type { ReactNode } from 'react'\nexport function Moldura(props: { children: ReactNode }): JSX.Element",
}
const browser = await launchBrowser()
try {
  for (const [path, text] of Object.entries(files)) {
    await mkdir(dirname(join(next, path)), { recursive: true })
    await writeFile(join(next, path), text)
  }
  for (const [path, text] of Object.entries(packages)) await put('node_modules/' + path, text)
  await rm(join(app, 'src/pages/index.tsx'), { force: true })
  const migrate = () => {
    const done = spawnSync(process.execPath, [cli, 'migrate-next', next, '--write', '.', '--force'], { cwd: app, encoding: 'utf8' })
    assert.equal(done.status, 0, done.stdout + done.stderr)
  }
  const read = (path) => readFile(join(app, path), 'utf8')
  migrate()
  assert.match(await read('MIGRACAO-NEXT.md'), /npx prisma generate/)
  assert.equal(JSON.parse(await read('package.json')).scripts.postinstall, 'prisma generate')
  assert.match(await read('prisma/schema.prisma'), /output {3}= "\.\.\/src\/generated\/prisma"/)
  assert.ok(existsSync(join(app, 'prisma/migrations/1_inicio/migration.sql')) && existsSync(join(app, 'prisma.config.ts')))
  assert.ok(!existsSync(join(app, 'prisma/dev.db')))
  assert.equal(await read('src/generated/prisma/client.ts'), files['generated/prisma/client.ts'])

  // The helper of the component goes inside the action. The project still decides who may send it.
  const notes = await read('src/pages/notas/index.server.tsx')
  assert.match(notes, /formAction\(async[\s\S]*?async function autor\(\)[\s\S]*?authorize: \(\) => false/)
  assert.equal(notes.split('function autor').length, 2)
  await writeFile(join(app, 'src/pages/notas/index.server.tsx'), notes.replace('() => false', '() => true'))

  const visit = async (base, log) => {
    const page = await browser.newPage({ locale: 'pt-BR' })
    page.setDefaultTimeout(10000)
    const problems = []
    page.on('pageerror', (error) => problems.push(String(error)))
    page.on('console', (item) => item.type() === 'error' && !/favicon/.test(item.location().url) && problems.push(item.text()))
    try {
      await page.goto(base + '/entrar')
      await page.waitForFunction(() => performance.getEntriesByName('tessurix:boot').length)
      // refresh() belongs to the page that push() opens.
      await page.getByRole('button', { name: 'Sou Ana' }).click()
      await page.getByRole('heading', { name: 'Notas de Ana' }).waitFor()
      assert.equal(new URL(page.url()).pathname, '/notas')
      assert.equal(await page.locator('#motor').textContent(), 'motor ligado azul')
      await page.getByLabel('Texto').fill('uma')
      await page.getByRole('button', { name: 'Criar' }).click()
      await page.locator('#lista li', { hasText: 'uma de Ana' }).first().waitFor()

      await page.getByRole('link', { name: 'Cliente' }).click()
      await page.getByRole('heading', { name: 'Cliente 7' }).waitFor()
      assert.deepEqual([await page.locator('#aba').textContent(), await page.locator('#moldura').textContent()], ['x', 'dentro'])
      // The policy of the page has the hash of the code, also when a link opened it.
      await page.getByRole('link', { name: 'Marca' }).click()
      await page.waitForFunction(() => globalThis.marcas?.length)
      assert.deepEqual(await page.evaluate(() => globalThis.marcas), ['sim'])
      await page.goto(base + '/produto/3?cor=verde')
      assert.deepEqual([await page.title(), await page.locator('h1').textContent(), await page.locator('#cor').textContent()], ['Produto 3', 'Produto 3', 'verde'])
    } catch (error) {
      error.message += '\n' + problems.join('\n') + log()
      throw error
    }
    assert.deepEqual(problems, [])
    await page.close()
  }
  const made = build()
  assert.equal(made.status, 0, made.stdout + made.stderr)
  await serve('start', visit)

  // The compiled package goes along, inside the one that has it.
  const folder = join(app, 'pronto')
  const alone = build({}, '--standalone', 'pronto')
  assert.equal(alone.status, 0, alone.stdout + alone.stderr)
  assert.ok((await readdir(join(folder, 'node_modules'))).includes('motor'))
  const child = spawn(process.execPath, ['server.mjs'], { cwd: folder, env: { ...process.env, PORT: '0' }, stdio: ['ignore', 'pipe', 'pipe'] })
  let log = ''
  for (const stream of [child.stdout, child.stderr]) stream.on('data', (data) => (log += data))
  try {
    for (let n = 0; n < 200 && !/Tessurix \d+/.test(log); n++) await new Promise((done) => setTimeout(done, 100))
    assert.match(await fetch('http://127.0.0.1:' + /Tessurix (\d+)/.exec(log)[1] + '/notas').then((r) => r.text()), /motor ligado/, log)
  } finally {
    child.kill()
  }
  await serve('dev', visit)

  // Without the generated client, which most projects leave out of the repository.
  await rm(join(next, 'generated'), { recursive: true })
  migrate()
  assert.match(await read('src/lib/db.server.ts').catch(() => read('src/lib/db.ts')), /generated\/prisma\/client/)
  console.log('PASS Prisma, inline actions, whole props, promises in client pages, push and refresh, nested compiled packages')
} finally {
  await browser.close()
  await remove()
}
