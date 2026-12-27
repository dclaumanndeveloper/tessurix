// migrate-next: patterns of real projects. A policy with nonce in the proxy, names that collide, actions in properties, public variables and fields with a value.
import assert from 'node:assert/strict'
import { mkdir, readFile, readdir, rm, writeFile } from 'node:fs/promises'
import { spawnSync } from 'node:child_process'
import { dirname, join } from 'node:path'
import { installedApp, launchBrowser } from './tools/installed-app.mjs'

const libraries = { '@tessurix/react': '', react: '^19', 'react-dom': '^19', '@types/react': '^19', '@types/react-dom': '^19', '@types/node': '^24' }
const { app, root, cli, put, build, serve, remove } = await installedApp('migracao-padroes', libraries)
const files = {
  'tsconfig.json': JSON.stringify({ compilerOptions: { jsx: 'preserve', paths: { '@/*': ['./*'] } } }),
  'package.json': JSON.stringify({ name: 'oficina', dependencies: { next: '16.5.3', react: '^19', 'react-dom': '^19' }, pnpm: { onlyBuiltDependencies: ['canvas'] }, scripts: {
    dev: 'next dev', build: 'next build', start: 'next start', lint: 'eslint', typecheck: 'tsc --noEmit', test: 'node --test tests/*.test.mjs',
    'pecas:lista': 'node --env-file=.env.local scripts/lista.mjs', 'pecas:tudo': 'npm run pecas:lista && node ./scripts/velho.js', historias: 'storybook dev -p 6006', tudo: 'npm run historias',
  } }),
  // Tools around the site.
  'drizzle.config.ts': 'import { banco } from "./lib/banco"\nexport default { schema: "./lib/tabelas/*.ts", out: "./migracoes", dbCredentials: { url: banco } }',
  'lib/banco.ts': 'export const banco = "postgres://localhost/oficina"',
  'lib/tabelas/pecas.ts': 'export const tabela = "pecas"',
  'lib/tabelas/clientes.ts': 'export const tabela = "clientes"',
  'migracoes/0000_inicio.sql': 'create table pecas (id int);',
  'scripts/lista.mjs': 'import { preco } from "../lib/preco.ts"\nimport { readFileSync } from "node:fs"\nconsole.log(preco(2), readFileSync("scripts/textos.txt", "utf8").trim())',
  'scripts/textos.txt': 'da oficina',
  'scripts/velho.js': 'const { join } = require("node:path")\nconsole.log(join("a", "b"))',
  'tests/preco.test.mjs': 'import { test } from "node:test"\nimport assert from "node:assert/strict"\nimport { preco } from "../lib/preco.ts"\ntest("preço", () => assert.equal(preco(1), "R$ 1"))',
  'lib/preco.ts': 'export const preco = (valor: number) => "R$ " + valor',
  'docker-compose.yml': 'services:\n  db:\n    image: postgres:16\n',
  'anotacoes/ideias.md': '# Ideias',
  'pnpm-workspace.yaml': "packages:\n  - .\nallowBuilds:\n  sharp: true\n  '@exemplo/nativo': false\n",
  'next.config.ts': `import type { NextConfig } from "next"
const dono = "Oficina"
const seguranca = [{ key: "X-Dono", value: dono }, { key: "X-Frame-Options", value: "DENY" }]
const nextConfig: NextConfig = {
  turbopack: {},
  async headers() { return [{ source: "/:path*", headers: seguranca }] },
}
export default nextConfig`,
  'proxy.ts': `import { NextResponse } from "next/server"
import type { NextRequest } from "next/server"
export function proxy(req: NextRequest) {
  const nonce = Buffer.from(crypto.randomUUID()).toString("base64")
  const pedido = new Headers(req.headers)
  pedido.set("x-nonce", nonce)
  pedido.set("x-caminho", req.nextUrl.pathname)
  const res = NextResponse.next({ request: { headers: pedido } })
  res.headers.set("Content-Security-Policy", "default-src 'self'; script-src 'self' 'nonce-" + nonce + "' 'strict-dynamic'; style-src 'self' 'unsafe-inline'; img-src 'self' data:")
  return res
}`,
  // It reads the variables as a whole, so the name of the environment is not a constant of the build.
  'app/api/modo/route.ts': `const lidas = { ...process.env }
export async function GET() { return Response.json({ modo: lidas.NODE_ENV ?? "nenhum" }) }`,
  'app/icon.svg': '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1 1"><path d="M0 0h1v1H0z"/></svg>',
  'app/layout.tsx': `import { headers } from "next/headers"
import type { Metadata } from "next"
export const metadata: Metadata = { title: "Oficina", metadataBase: new URL("http://localhost:3000"), openGraph: { title: "Oficina" } }
export default async function RootLayout({ children }: { children: React.ReactNode }) {
  const h = await headers()
  return <html lang="en"><body><header id="caminho">{h.get("x-caminho")}</header><script nonce={h.get("x-nonce") ?? undefined} dangerouslySetInnerHTML={{ __html: "document.documentElement.dataset.tema='claro'" }} />{children}</body></html>
}`,
  'app/page.tsx': `import { publico } from "@/lib/env"
import { preco } from "@/lib/preco"
import { tabela } from "@/lib/tabelas/pecas"
import { Contador } from "./contador"
export const revalidate = 60
const colunas = ["Peça", "Preço"]
export default function Home() {
  const h = 1
  return <main><h1>{publico.NEXT_PUBLIC_NOME}</h1><table><thead><tr>{colunas.map((h) => <th key={h}>{h}</th>)}</tr></thead></table><i id="um">{h}</i><b id="preco">{tabela} {preco(3)}</b><a id="baixar" href="/icon.svg" download>Baixar</a><Contador /></main>
}`,
  'app/contador.tsx': '"use client"\nimport { useState } from "react"\nexport function Contador() { const [n, mais] = useState(0); return <button id="contador" onClick={() => mais(n + 1)}>{n}</button> }',
  'lib/env.ts': `const lido = { NEXT_PUBLIC_NOME: process.env.NEXT_PUBLIC_NOME ?? "Sem nome" }
export const publico: { NEXT_PUBLIC_NOME: string } = lido`,
  'lib/pecas.ts': `export const pecas = new Map([["1", { nome: "Correia", nota: "\\nPrimeira linha\\nSegunda <b>", tipo: "motor" }]])`,
  'lib/acoes.ts': `"use server"
import { pecas } from "./pecas"
import { redirect } from "next/navigation"
export async function salvar(id: string, dados: FormData): Promise<void> {
  pecas.set(id, { nome: String(dados.get("nome")), nota: String(dados.get("nota")), tipo: String(dados.get("tipo")) })
  redirect("/pecas/" + id)
}
export async function excluir(id: string): Promise<void> {
  pecas.delete(id)
  redirect("/busca?q=excluida")
}`,
  'components/barra.tsx': `export function Barra({ excluirAction, texto = "Salvar" }: { excluirAction?: () => Promise<void>; texto?: string }) {
  return <div><button id="salvar" type="submit">{texto}</button>{excluirAction && <button id="excluir" type="submit" formAction={excluirAction} formNoValidate>Excluir</button>}</div>
}`,
  'app/pecas/[id]/page.tsx': `import { notFound } from "next/navigation"
import { Barra } from "@/components/barra"
import { excluir, salvar } from "@/lib/acoes"
import { pecas } from "@/lib/pecas"
export default async function Peca({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  const peca = pecas.get(id)
  if (!peca) notFound()
  const salvarEsta = salvar.bind(null, id)
  const excluirEsta = excluir.bind(null, id)
  return <form action={salvarEsta}>
    <input name="nome" defaultValue={peca.nome} />
    <textarea name="nota" defaultValue={peca.nota} />
    <select name="tipo" defaultValue={peca.tipo}><option value="">Escolha</option><option value="freio">Freio</option><option value="motor">Motor</option></select>
    <Barra excluirAction={excluirEsta} />
  </form>
}`,
  'app/busca/page.tsx': `interface Props { searchParams: Promise<{ q?: string }> }
export default async function Busca({ searchParams }: Props) {
  const { q } = await searchParams
  const query = q?.trim() ?? ""
  return <p id="busca">{query}</p>
}`,
}
const browser = await launchBrowser()
try {
  const next = join(root, 'next')
  for (const [path, text] of Object.entries(files)) {
    await mkdir(dirname(join(next, path)), { recursive: true })
    await writeFile(join(next, path), text)
  }
  for (const path of await readdir(join(app, 'src'))) if (path !== 'tessurix.d.ts') await rm(join(app, 'src', path), { recursive: true })
  const before = await readFile(join(app, 'pnpm-workspace.yaml'), 'utf8').catch(() => '')
  const run = spawnSync(process.execPath, [cli, 'migrate-next', next, '--write', app, '--force'], { cwd: app, encoding: 'utf8' })
  assert.equal(run.status, 0, run.stdout + run.stderr)
  const text = async (path) => (await readFile(join(app, path), 'utf8')).replaceAll('\r\n', '\n')
  const report = await text('MIGRACAO-NEXT.md')
  // Scripts of installation that the project had allowed.
  const allowed = await text('pnpm-workspace.yaml')
  for (const line of ["'sharp': true", "'@exemplo/nativo': false", "'canvas': true"]) assert.ok(allowed.includes('  ' + line + '\n'), allowed)
  assert.equal(allowed.match(/^allowBuilds:/gm).length, 1, before)
  assert.match(report, /revalidate não tem efeito, como no Next\.js: app\/layout\.tsx/)
  assert.match(report, /metadataBase aponta para http:\/\/localhost:3000/)
  assert.doesNotMatch(report, /usa outros valores|turbopack|\*\*ação/)
  assert.match(await text('src/pages/_routes.server.ts'), /origin: process\.env\.TESSURIX_ORIGIN \?\? 'http:\/\/localhost:3000'/)
  assert.match(await text('src/components/barra.tsx'), /excluirAction\?: FormAction/)
  // The commands of the project, with the files that they run and the new addresses.
  const { scripts } = JSON.parse(await text('package.json'))
  assert.equal(scripts.build, 'tessurix build')
  assert.equal(scripts.typecheck, 'tsc --noEmit')
  assert.equal(scripts.test, 'node --test tests/*.test.mjs')
  assert.equal(scripts['pecas:lista'], 'node --env-file=.env.local scripts/lista.mjs')
  assert.equal(scripts['pecas:tudo'], 'npm run pecas:lista && node ./scripts/velho.cjs')
  assert(!('historias' in scripts) && !('tudo' in scripts))
  assert.match(report, /outro nome: historias, tudo\./)
  assert.match(report, /não foram copiados: anotacoes\./)
  const config = await text('drizzle.config.ts')
  for (const part of ['from "./src/lib/banco.ts"', 'schema: "./src/lib/tabelas/*.ts"', 'out: "./migracoes"']) assert.ok(config.includes(part), config)
  // The pattern of the configuration also names a table that no page uses. Without it, the tool would erase the table.
  for (const path of ['src/lib/tabelas/clientes.ts', 'migracoes/0000_inicio.sql', 'docker-compose.yml', 'scripts/textos.txt']) await text(path)
  await put('.env.local', '')
  const typed = ['--disable-warning=ExperimentalWarning', '--experimental-strip-types']
  const list = spawnSync(process.execPath, [...typed, 'scripts/lista.mjs'], { cwd: app, encoding: 'utf8' })
  assert.equal(list.stdout.trim(), 'R$ 2 da oficina', list.stderr)
  assert.equal(spawnSync(process.execPath, ['scripts/velho.cjs'], { cwd: app, encoding: 'utf8' }).stdout.trim(), join('a', 'b'))
  const tested = spawnSync(process.execPath, [...typed, '--test', 'tests/preco.test.mjs'], { cwd: app, encoding: 'utf8' })
  assert.equal(tested.status, 0, tested.stdout + tested.stderr)
  const page = 'src/pages/pecas/[id]/index.server.tsx'
  const written = await text(page)
  assert.doesNotMatch(written, /clientAction/)
  await put(page, written.replaceAll('authorize: () => false', 'authorize: () => true'))
  const made = build({ PUBLIC_NOME: 'Oficina do Zé' })
  assert.equal(made.status, 0, made.stdout + made.stderr + report)
  // The map of each file of the server stays beside it, so the process does not keep it in memory.
  const release = join(app, '.tessurix-releases', JSON.parse(await text('.tessurix-releases/current.json')).id, '.tessurix')
  const code = (await readdir(release)).filter((name) => /^\d+\.mjs$/.test(name))
  assert.ok(code.length)
  for (const name of code) {
    const last = (await readFile(join(release, name), 'utf8')).trimEnd().split('\n').at(-1)
    assert.equal(last.slice(last.lastIndexOf('//#')), '//# sourceMappingURL=' + name + '.map')
    assert.equal(JSON.parse(await readFile(join(release, name + '.map'), 'utf8')).version, 3)
  }
  await serve('start', async (base, log) => {
    const ask = async (path) => {
      const answer = await fetch(base + path)
      return [answer.status, await answer.text(), answer.headers]
    }
    const [status, html, head] = await ask('/')
    assert.equal(status, 200, log())
    assert.equal(head.get('x-dono'), 'Oficina')
    const nonce = /'nonce-([^']+)' 'strict-dynamic'/.exec(head.get('content-security-policy'))[1]
    // Every script of the answer has the value of this answer.
    for (const [tag] of html.matchAll(/<script(?![^>]*json)[^>]*>|<link rel="modulepreload"[^>]*>/g)) assert.ok(tag.includes(' nonce="' + nonce + '"'), tag)
    // A hash would turn 'unsafe-inline' off.
    assert.match(head.get('content-security-policy'), /style-src 'self' 'unsafe-inline'(;|$)/)
    for (const part of [/<h1>Oficina do Zé<\/h1>/, /<th>Peça<\/th><th>Preço<\/th>/, /<i id="um">1<\/i>/, /<header id="caminho">\/<\/header>/, / download=""/, /twitter:card" content="summary"/]) assert.match(html, part)
    assert.equal((await ask('/busca?q=%20correia%20'))[1].match(/<p id="busca">([^<]*)/)[1], 'correia')
    assert.equal((await ask('/icon.svg'))[0], 200)
    assert.deepEqual(JSON.parse((await ask('/api/modo'))[1]), { modo: 'production' })
    // Without not-found.tsx, the text stays inside the layouts, with the language and the title of the site.
    for (const path of ['/pecas/9', '/nada/disso']) {
      const [code, missing] = await ask(path)
      assert.equal(code, 404)
      for (const part of [/<html lang="en"/, /<title>404: This page could not be found\.<\/title>/, /<header id="caminho">/, /content="noindex"/]) assert.match(missing, part, path)
      assert.doesNotMatch(missing, /canonical|og:url/)
    }
    assert.equal((await ask('/foto.png'))[1], '')

    const errors = []
    const context = await browser.newContext()
    const tab = await context.newPage()
    tab.on('pageerror', (error) => errors.push(String(error)))
    tab.on('console', (message) => message.type() === 'error' && errors.push(message.text()))
    await tab.goto(base + '/')
    await tab.click('#contador')
    await tab.waitForFunction(() => document.querySelector('#contador').textContent === '1')
    assert.equal(await tab.evaluate(() => document.documentElement.dataset.tema), 'claro')
    await tab.goto(base + '/pecas/1')
    assert.equal(await tab.inputValue('textarea'), '\nPrimeira linha\nSegunda <b>')
    assert.equal(await tab.inputValue('select'), 'motor')
    await tab.fill('input[name=nome]', 'Polia')
    await tab.selectOption('select', 'freio')
    await tab.click('#salvar')
    await tab.waitForFunction(() => document.querySelector('select')?.value === 'freio')
    assert.equal(await tab.inputValue('input[name=nome]'), 'Polia')
    // What nobody changed is still there.
    assert.equal(await tab.inputValue('textarea'), '\nPrimeira linha\nSegunda <b>')
    await tab.click('#excluir')
    await tab.waitForSelector('#busca')
    assert.equal(await tab.textContent('#busca'), 'excluida')
    assert.deepEqual(errors, [], log())
    await context.close()
  })
  await serve('dev', async (base) => {
    assert.deepEqual(await (await fetch(base + '/api/modo')).json(), { modo: 'development' })
  })
} finally {
  await browser.close()
  await remove()
}
console.log('OK · migrate-next: nonce no proxy, nomes que colidem, ações em propriedades e campos com valor')
