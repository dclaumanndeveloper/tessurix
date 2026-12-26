// migrate-next: global-not-found, forbidden, unauthorized, the retry of an error, and compiler and env of next.config.
import assert from 'node:assert/strict'
import { mkdir, readFile, readdir, rm, writeFile } from 'node:fs/promises'
import { spawnSync } from 'node:child_process'
import { dirname, join } from 'node:path'
import { compileText, compilerOptions } from './ssr/build-compiler.mjs'
import { installedApp, launchBrowser } from './tools/installed-app.mjs'

// The changes, one by one.
const react = '/** @jsxImportSource react */\n'
const styled = (text, options = true, extra) => compileText(react + "import styled, { css } from 'styled-components'\n" + text, 'botao/index.tsx', { styledComponents: options }, extra).split('\n').slice(2).join('\n')
assert.match(styled('const Botao = styled.button`color: red`'), /^const Botao = styled\.button\.withConfig\(\{ componentId: "sc-[a-f0-9]{8}-0" \}\)`color: red`$/)
assert.match(styled('const A = styled(B).attrs({ a: 1 })<{ x: string }>`a:b`', true, { dev: true }), /styled\(B\)\.withConfig\(\{ displayName: "botao__A", componentId: "[^"]+" \}\)\.attrs/)
// The names that the project wrote stay.
assert.throws(() => styled('const A = styled.a.withConfig({ componentId: "meu" })`a:b`'), /undefined/)
assert.match(styled('const A = styled.a`a:b`', { namespace: 'loja', pure: true }), /^const A = \/\* @__PURE__ \*\/ styled\.a\.withConfig\(\{ componentId: "loja__sc-/)
const emotion = (text, extra) => compileText("import styled from '@emotion/styled'\nimport { css } from '@emotion/react'\n" + text, 'a/b.tsx', { emotion: true }, extra)?.split('\n').slice(2).join('\n')
assert.match(emotion('const A = styled.div`a:b`'), /^const A = styled\("div", \{ target: "e[a-f0-9]{8}0" \}\)`a:b`$/)
assert.match(emotion('const A = styled(B, { shouldForwardProp: f })`a:b`', { dev: true }), /styled\(B, \{ target: "e\w+", label: "A", \.\.\.\{ shouldForwardProp: f \} \}\)/)
assert.equal(emotion('const a = css`x:y`\nconst b = css({ x: 1 })', { dev: true }), 'const a = css`x:y;label:a;`\nconst b = css({ x: 1 }, "label:b;")')
assert.equal(emotion('const a = css`x:y`'), undefined)
assert.equal(compileText('const a = 1\nconsole.log(a,\n  2)\nconsole.error(a)', 'a.ts', { removeConsole: { exclude: ['error'] } }), 'const a = 1\nvoid 0\n\nconsole.error(a)')
assert.equal(compileText('console.log(1)', 'a.ts', { removeConsole: { production: true } }, { dev: true }), undefined)
assert.equal(compileText('const a = <p data-test-id="x" data-ok="y" />', 'a.tsx', { reactRemoveProperties: true }), 'const a = <p  data-ok="y" />')
assert.throws(() => compileText("import { graphql } from 'react-relay'\ngraphql`{ a }`", 'a.tsx', { relay: { src: './src' } }), /precisa de um nome/)
for (const [value, message] of [[{ outro: true }, /Unknown option/], [{ define: true }, /needs names/], [{ define: { 'a-b': 1 } }, /Invalid name/], [{ removeConsole: { exclude: 'error' } }, /exclude/]]) assert.throws(() => compilerOptions(value), message)

const libraries = { '@tessurix/react': '', react: '^19', 'react-dom': '^19', '@types/react': '^19', '@types/react-dom': '^19', '@types/node': '^24', 'styled-components': '^6.7.0', '@emotion/react': '^11', '@emotion/styled': '^11', 'react-relay': '^20', '@types/react-relay': '^18', 'relay-runtime': '^20', '@types/relay-runtime': '^19', 'reflect-metadata': '^0.2.2' }
const { app, root, cli, put, build, serve, remove } = await installedApp('migracao-lacunas', libraries)
const layout = (body) => `import Link from "next/link"
export const metadata = { title: "Loja" }
export default function RootLayout({ children }: { children: React.ReactNode }) { return <html lang="pt-BR"><body>${body}{children}</body></html> }`
const common = {
  'tsconfig.json': JSON.stringify({ compilerOptions: { jsx: 'preserve', experimentalDecorators: true, emitDecoratorMetadata: true, paths: { '@/*': ['./*'] } } }),
  'package.json': JSON.stringify({ name: 'loja', dependencies: { next: '16.5.3', ...libraries, '@tessurix/react': undefined } }),
  'app/layout.tsx': layout('<nav><Link href="/quebra">Quebra</Link> <Link href="/nada/disso">Nada</Link></nav><Memoria />').replace('export const', 'import { Memoria } from "./memoria"\nexport const'),
  'app/memoria.tsx': '"use client"\nimport { useState } from "react"\nexport function Memoria() { const [n, mais] = useState(0); return <button id="memoria" onClick={() => mais(n + 1)}>{n}</button> }',
}
const first = {
  ...common,
  'next.config.ts': `import type { NextConfig } from "next"
const nextConfig: NextConfig = {
  env: { LOJA: "Centro", VARIAVEL: process.env.VARIAVEL_DO_BUILD ?? "padrão", CALCULADO: String(1 + 1) },
  experimental: { globalNotFound: true, authInterrupts: true },
  compiler: {
    styledComponents: true,
    removeConsole: process.env.NODE_ENV === "production" ? { exclude: ["error"] } : false,
    reactRemoveProperties: { properties: ["^data-prova$"] },
    define: { VERSAO: "1.2.3" },
    defineServer: { "process.env.SO_AQUI": "servidor" },
    relay: { src: "./", artifactDirectory: "./__generated__", language: "typescript" },
    runAfterProductionCompile: async () => {},
  },
}
export default nextConfig`,
  '__generated__/lojaQuery.graphql.ts': 'const node: any = { kind: "Request", params: { name: "lojaQuery" } }\nexport default node',
  'globals.d.ts': 'declare const VERSAO: string',
  'app/global-not-found.tsx': `import type { Metadata } from "next"
export const metadata: Metadata = { title: "Perdido", description: "Nada neste endereço" }
export default function GlobalNotFound() { return <html lang="pt-BR" className="fora"><body className="corpo"><h1>Endereço desconhecido</h1></body></html> }`,
  'app/not-found.tsx': 'export default function NotFound() { return <h1>Item não encontrado</h1> }',
  'app/forbidden.tsx': 'import Link from "next/link"\nexport default function Forbidden() { return <main><h1>Só para a equipe</h1><Link href="/">Voltar</Link></main> }',
  'app/unauthorized.tsx': '"use client"\nexport default function Unauthorized() { return <h1>Entre na conta</h1> }',
  'app/page.tsx': 'import { Estilo } from "./estilo"\nexport default function Home() { console.log("escondido"); return <main><h1 data-prova="x" data-fica="y">Início {VERSAO} {process.env.LOJA} {process.env.VARIAVEL} {process.env.SO_AQUI}</h1><Estilo /></main> }',
  'app/estilo.tsx': `"use client"
import { useState } from "react"
import styled from "styled-components"
import { graphql } from "react-relay"
import { Registro } from "./registro"
import { tipos } from "@/lib/servico"
const Caixa = styled.div\`color: rgb(1, 2, 3);\`
const consulta: any = graphql\`
  query lojaQuery { loja { nome } }
\`
export function Estilo() {
  const [cor, mudar] = useState("rgb(4, 5, 6)")
  console.info("não aparece")
  return <Registro><Caixa id="caixa">{consulta.params.name}</Caixa><p id="css" css={\`color: \${cor}; &:hover { font-style: normal; }\`} onClick={() => mudar("rgb(7, 8, 9)")}>{process.env.LOJA} {VERSAO} {tipos()}</p></Registro>
}`,
  'app/registro.tsx': `"use client"
import { useState } from "react"
import { useServerInsertedHTML } from "next/navigation"
import { ServerStyleSheet, StyleSheetManager } from "styled-components"
export function Registro({ children }: { children: React.ReactNode }) {
  const [folha] = useState(() => new ServerStyleSheet())
  useServerInsertedHTML(() => { const estilos = folha.getStyleElement(); folha.instance.clearTag(); return <>{estilos}</> })
  if (typeof window !== "undefined") return <>{children}</>
  return <StyleSheetManager sheet={folha.instance}>{children}</StyleSheetManager>
}`,
  'css.d.ts': 'import "react"\ndeclare module "react" { interface Attributes { css?: any } }',
  'lib/servico.ts': `import "reflect-metadata"
class Banco {}
const Servico = (alvo: any) => alvo
@Servico
class Pedidos { constructor(public banco: Banco, public nome: string) {} }
export const tipos = () => (Reflect as any).getMetadata("design:paramtypes", Pedidos).map((tipo: any) => tipo === Banco ? "Banco" : tipo.name).join("+")`,
  'app/restrito/[quem]/page.tsx': `import { forbidden, notFound, unauthorized } from "next/navigation"
export default async function Restrito({ params }: { params: Promise<{ quem: string }> }) { const { quem } = await params; if (quem === "visita") unauthorized(); if (quem === "sumiu") notFound(); if (quem !== "chefe") forbidden(); return <h1>Oi, chefe</h1> }`,
  'app/quebra/page.tsx': 'import { vez } from "@/lib/vez"\nexport const dynamic = "force-dynamic"\nexport default function Quebra() { if (vez() < 4) throw new Error("ainda não"); return <h1>Consertou</h1> }',
  'lib/vez.ts': 'let n = 0\nexport const vez = () => ++n',
  'app/quebra/error.tsx': '"use client"\nexport default function Falha({ error, retry }: { error: Error & { digest?: string }; retry: () => void }) { return <main><h1>Falhou</h1><code>{error.digest}</code><button id="de-novo" onClick={() => retry()}>De novo</button></main> }',
}
const second = {
  ...common,
  'next.config.mjs': 'export default { compiler: { emotion: { autoLabel: "always", labelFormat: "loja-[local]" } } }',
  'app/page.tsx': 'import { Cartao } from "./cartao"\nexport default function Home() { return <Cartao /> }',
  'app/quebra/page.tsx': 'export default function Quebra() { return <h1>Quebra</h1> }',
  'app/cartao.tsx': `"use client"
import styled from "@emotion/styled"
const Filho = styled.b\`color: rgb(1, 1, 1);\`
const Pai = styled("div")\`\${Filho} { color: rgb(2, 2, 2); }\`
export function Cartao() { return <Pai><Filho id="filho">a</Filho><i id="css" css={{ color: "rgb(3, 3, 3)" }}>b</i></Pai> }`,
  'css.d.ts': 'import "react"\ndeclare module "react" { interface Attributes { css?: any } }',
}
const browser = await launchBrowser()
const base = await readFile(join(app, 'package.json'), 'utf8')
async function converted(name, files) {
  const next = join(root, name)
  for (const [path, text] of Object.entries(files)) {
    await mkdir(dirname(join(next, path)), { recursive: true })
    await writeFile(join(next, path), text)
  }
  for (const path of await readdir(join(app, 'src'))) if (path !== 'tessurix.d.ts') await rm(join(app, 'src', path), { recursive: true })
  await put('package.json', base)
  const run = spawnSync(process.execPath, [cli, 'migrate-next', next, '--write', app, '--force'], { cwd: app, encoding: 'utf8' })
  assert.equal(run.status, 0, run.stdout + run.stderr)
  return { report: await readFile(join(app, 'MIGRACAO-NEXT.md'), 'utf8'), options: JSON.parse(await readFile(join(app, 'package.json'), 'utf8')).tessurix }
}
async function visit(address, log, run) {
  const errors = []
  const context = await browser.newContext({ locale: 'pt-BR' })
  const page = await context.newPage()
  page.on('pageerror', (error) => errors.push(String(error)))
  page.on('console', (message) => message.type() !== 'error' && errors.push(message.text()))
  await page.goto(address)
  await page.waitForFunction(() => performance.getEntriesByName('tessurix:boot').length)
  await run(page)
  assert.deepEqual(errors, [], log())
  await context.close()
}
const colorOf = (page, name) => page.locator(name).evaluate((el) => getComputedStyle(el).color)
try {
  let { report, options } = await converted('next-a', first)
  assert.deepEqual(options.compiler, {
    define: { 'process.env.LOJA': 'Centro', 'process.env.VARIAVEL': { env: 'VARIAVEL_DO_BUILD', default: 'padrão' }, VERSAO: '1.2.3' },
    styledComponents: true,
    removeConsole: { exclude: ['error'], production: true },
    reactRemoveProperties: { properties: ['^data-prova$'] },
    defineServer: { 'process.env.SO_AQUI': 'servidor' },
    relay: { src: './', artifactDirectory: 'src/__generated__', language: 'typescript' },
  })
  for (const part of [/env\.CALCULADO/, /runAfterProductionCompile: rode/, /relay\.config/]) assert.match(report, part)
  assert.doesNotMatch(report, /global-not-found|forbidden|unauthorized/)
  let made = build({ VARIAVEL_DO_BUILD: 'do build' })
  assert.equal(made.status, 0, made.stdout + made.stderr + report)
  await serve('start', async (address, log) => {
    const ask = async (path) => {
      const answer = await fetch(address + path)
      return [answer.status, await answer.text()]
    }
    let [status, html] = await ask('/nada/disso')
    assert.equal(status, 404)
    assert.match(html, /<title>Perdido<\/title>/)
    assert.match(html, /<div class="fora"><div class="corpo"[^>]*><h1>Endereço desconhecido<\/h1>/)
    assert.doesNotMatch(html, /<nav>|Item não encontrado/)
    for (const [who, code, text] of [['visita', 401, 'Entre na conta'], ['ana', 403, 'Só para a equipe'], ['sumiu', 404, 'Item não encontrado'], ['chefe', 200, 'Oi, chefe']]) {
      ;[status, html] = await ask('/restrito/' + who)
      assert.equal(status, code)
      assert(html.includes(text) && html.includes('<nav>'), html)
    }
    ;[status, html] = await ask('/')
    html = html.replace(/<!--.*?-->/g, '')
    assert.match(html, /<h1 data-fica="y">Início 1\.2\.3 Centro do build servidor<\/h1>/)
    assert.doesNotMatch(log(), /escondido|não aparece/)
    await visit(address, log, async (page) => {
      assert.equal(await page.locator('#caixa').textContent(), 'lojaQuery')
      assert.equal(await page.locator('#css').textContent(), 'Centro 1.2.3 Banco+String')
      assert.equal(await colorOf(page, '#caixa'), 'rgb(1, 2, 3)')
      assert.equal(await colorOf(page, '#css'), 'rgb(4, 5, 6)')
      await page.locator('#css').click()
      await page.waitForFunction(() => getComputedStyle(document.querySelector('#css')).color === 'rgb(7, 8, 9)')
      // The layout, and what is in it, stays while the page fails, is asked again and works.
      await page.locator('#memoria').click()
      await page.evaluate(() => Object.assign(globalThis, { mesma: true }))
      await page.getByText('Quebra', { exact: true }).click()
      await page.getByRole('heading', { name: 'Falhou' }).waitFor()
      for (let i = 0; i < 4 && (await page.locator('#de-novo').count()); i++) {
        await page.locator('#de-novo').click()
        await page.waitForTimeout(300)
      }
      await page.getByRole('heading', { name: 'Consertou' }).waitFor()
      assert.deepEqual(await page.evaluate(() => [globalThis.mesma, document.querySelector('#memoria').textContent]), [true, '1'])
      await page.getByText('Nada', { exact: true }).click()
      await page.getByRole('heading', { name: 'Endereço desconhecido' }).waitFor()
      assert.equal(await page.title(), 'Perdido')
      await page.goBack()
      await page.getByRole('heading', { name: 'Consertou' }).waitFor()
    })
  })

  ;({ report, options } = await converted('next-b', second))
  assert.deepEqual(options.compiler, { emotion: { autoLabel: 'always', labelFormat: 'loja-[local]' } })
  made = build()
  assert.equal(made.status, 0, made.stdout + made.stderr + report)
  await serve('start', async (address, log) =>
    visit(address, log, async (page) => {
      assert.equal(await colorOf(page, '#filho'), 'rgb(2, 2, 2)')
      assert.equal(await colorOf(page, '#css'), 'rgb(3, 3, 3)')
      assert.match(await page.locator('#filho').getAttribute('class'), /loja-Filho/)
    }),
  )
} finally {
  await browser.close()
  await remove()
}
console.log('OK · migrate-next: 404 global, 401, 403, retry, compiler e env')
