// <style jsx>, the files that styles name, and what packages of the server ask from Node.
import assert from 'node:assert/strict'
import { mkdir, readFile, readdir, rm, writeFile } from 'node:fs/promises'
import { spawnSync } from 'node:child_process'
import { dirname, join } from 'node:path'
import sharp from 'sharp'
import { scopeCss, scopedStyles } from './ssr/build-scoped.mjs'
import { installedApp, launchBrowser } from './tools/installed-app.mjs'

// The selectors, one by one.
const scoped = (css, more) => scopeCss(css, { name: 'x', global: false, choices: () => undefined, ...more }).css.replace(/;\}/g, '}')
for (const [css, wanted] of [
  ['p{a:b}div a:hover,span > b::before{a:b}', 'p.x{a:b}div.x a.x:hover,span.x>b.x::before{a:b}'],
  ['.a .b.c{a:b}*{a:b}', '.a.x .b.c.x{a:b}*.x{a:b}'],
  ['@media (width<9px){p{a:b}}@supports (a:b){@media print{p{a:b}}}', '@media (width<9px){p.x{a:b}}@supports (a:b){@media print{p.x{a:b}}}'],
  ['@keyframes gira{to{a:b}}p{animation:gira 1s}', '@keyframes gira-x{to{a:b}}p.x{animation:gira-x 1s}'],
  ['@keyframes -global-gira{to{a:b}}p{animation-name:gira}', '@keyframes gira{to{a:b}}p.x{animation-name:gira}'],
  ['div :global(.y) p{a:b}p:global(.on){a:b}', 'div.x .y p.x{a:b}p.on.x{a:b}'],
  ['p:not(.y) a[href="b c"]>i:nth-child(2n + 1){a:b}', 'p.x:not(.y) a.x[href="b c"]>i.x:nth-child(2n + 1){a:b}'],
  ['.a::after{content:"}"}/* } */p{b:url(data:x;y)}', '.a.x::after{content:"}"}p.x{b:url(data:x;y)}'],
  ['p{a:b;&:hover{c:d}i{e:f}}', 'p.x{a:b;&:hover{c:d}i.x{e:f}}'],
])
  assert.equal(scoped(css), wanted.replace('a.x[href="b c"]', 'a[href="b c"].x'), css)
const page = scoped(':global(body){a:b}')
assert.match(page, /^body:where\(:root:has\(\[data-tx-jsx~="x"\]\),.*\)\{a:b\}$/)
const at = (code, place = 'a.server.tsx') => scopedStyles(code, place)
const style = (css) => 'export default ({ v, on }) => <p>a<style jsx>{`' + css + '`}</style></p>'
assert.equal(at('export default () => <p>a</p>'), undefined)
for (const [css, message] of [
  ['$' + '{v} p { a: b }', /a\.server\.tsx:1 .*options|cannot be in a selector/],
  ['@media ($' + '{v}) { p { a: b } }', /a condition/],
  ['p { $' + '{v}: b }', /name of a property|options/],
  [':global(body) { color: $' + '{v} }', /only knows this value later/],
  ['p { a: b', /A \} is missing/],
])
  assert.throws(() => at(style(css)), message, css)
// The lines stay where they were, for the messages of errors.
const long = 'export default () => <p>\n<style jsx>{`\np {\n a: b }\n`}</style>\n{falha}</p>'
assert.equal(at(long).text.split('\n').findIndex((line) => line.includes('{falha}')), 5)

const libraries = { '@tessurix/react': '', react: '^19', 'react-dom': '^19', '@types/react': '^19', '@types/react-dom': '^19', '@types/node': '^24' }
const { app, root, cli, put, build, serve, remove } = await installedApp('migracao-estilos', libraries)
const drawing = await sharp({ create: { width: 4, height: 3, channels: 3, background: 'red' } }).png().toBuffer()
const packages = {
  // Its styles have a name without .css, and a font beside them.
  'carrossel/package.json': '{"name":"carrossel","version":"1.0.0","type":"module","exports":{".":{"types":"./index.d.ts","default":"./index.js"},"./css":"./estilo/tudo.css","./css/*":"./estilo/*.css","./marca.png":"./marca.png"}}',
  'carrossel/index.js': 'export const nome = "carrossel"',
  'carrossel/index.d.ts': 'export declare const nome: string',
  'carrossel/estilo/tudo.css': '@import "./parte.css";\n.faixa { background: url("../marca.png") }',
  'carrossel/estilo/parte.css': "@font-face { font-family: Faixa; src: url(./fontes/faixa.woff2?v=1#x) format('woff2') }\n.faixa { font-family: Faixa; mask: url(#so-aqui) }",
  'carrossel/estilo/fontes/faixa.woff2': await readFile('node_modules/@fontsource/inter/files/inter-latin-400-normal.woff2'),
  'carrossel/marca.png': drawing,
  // It reads its own folder, and asks for a driver that nobody installed.
  'banco/package.json': '{"name":"banco","version":"1.0.0","main":"index.js","types":"index.d.ts"}',
  'banco/index.js': 'exports.pasta = __dirname.split(/[\\\\/]/).pop() + "/" + __filename.split(/[\\\\/]/).pop()\nexports.abre = () => { try { return require("driver-ausente/fila") } catch (error) { return error.code } }\nexports.simples = require("punycode/")',
  'banco/index.d.ts': 'export declare const pasta: string\nexport declare const abre: () => string\nexport declare const simples: string',
  'punycode/package.json': '{"name":"punycode","version":"9.0.0","main":"index.js"}',
  'punycode/index.js': 'module.exports = "do pacote"',
  'textos/package.json': '{"name":"textos","version":"1.0.0","type":"module","exports":{"types":"./index.d.ts","default":"./index.js"},"peerDependencies":{"react":"*"}}',
  'textos/index.js': 'import { createElement } from "react"\nexport const Textos = ({ components, value }) => createElement(components.block.h2, null, value)',
  'textos/index.d.ts': 'import type { ComponentType, ReactElement, ReactNode } from "react"\nexport type Partes = { block: { h2: ComponentType<{ children?: ReactNode }> } }\nexport declare const Textos: (props: { components: Partes; value: string }) => ReactElement',
}
const files = {
  'tsconfig.json': JSON.stringify({ compilerOptions: { jsx: 'preserve', paths: { '@/*': ['./*'] } } }),
  'package.json': JSON.stringify({ name: 'loja', dependencies: { next: '16.5.3', ...libraries, '@tessurix/react': undefined, carrossel: '1.0.0', banco: '1.0.0', textos: '1.0.0', 'styled-jsx': '5.1.6' } }),
  'app/layout.tsx': `import "carrossel/css"
import { Registro } from "./registro"
export const metadata = { title: "Loja" }
export default function RootLayout({ children }: { children: React.ReactNode }) { return <html lang="pt-BR"><body><Registro>{children}</Registro></body></html> }`,
  'app/registro.tsx': `"use client"
import { useState } from "react"
import { useServerInsertedHTML } from "next/navigation"
import { StyleRegistry, createStyleRegistry } from "styled-jsx"
export function Registro({ children }: { children: React.ReactNode }) {
  const [folha] = useState(() => createStyleRegistry())
  useServerInsertedHTML(() => { const estilos = folha.styles(); folha.flush(); return <>{estilos}</> })
  return <StyleRegistry registry={folha}>{children}</StyleRegistry>
}`,
  'app/page.tsx': `import { abre, pasta, simples } from "banco"
import { Textos, type Partes } from "textos"
import { Cartao } from "./cartao"
import { partes } from "@/lib/partes"
const aqui: Partes = { block: { h2: ({ children }) => <h2 className="titulo">{children}</h2> } }
export default async function Home() { const texto = await Promise.resolve("Oi"); return <main className="faixa"><p id="banco">{pasta} {abre()} {simples}</p><Textos value={texto} components={aqui} /><Textos value="Outro" components={partes} /><Cartao cor="rgb(1, 2, 3)" /></main> }`,
  'lib/partes.tsx': 'import type { Partes } from "textos"\nexport const partes: Partes = { block: { h2: ({ children }) => <h2 className="de-fora">{children}</h2> } }',
  'lib/tema.ts': 'export const tema = { telas: { pequena: "1px" }, cores: { fraca: "rgb(9, 9, 9)" } } as const',
  'app/estilos.ts': 'import css from "styled-jsx/css"\nexport default css`em { color: rgb(5, 5, 5) }`\nexport const corpo = css.global`body { letter-spacing: 3px }`',
  'app/cartao.tsx': `"use client"
import { useState } from "react"
import Image from "next/image"
import css from "styled-jsx/css"
import marca from "carrossel/marca.png"
import estilos, { corpo } from "./estilos"
import { tema } from "@/lib/tema"
const { className, styles } = css.resolve\`b { color: rgb(6, 6, 6) }\`
function Fora({ className }: { className?: string }) { return <b id="fora" className={className}>fora</b> }
function Linha({ cor, forte, ...resto }: { cor: string; forte?: boolean; id: string; className?: string; style?: React.CSSProperties }) {
  return <>
    <i {...resto}>linha</i>
    <style jsx>{\`
      i { color: \${cor}; \${forte ? "opacity: 0.5;" : ""} margin: 0 \${forte ? 2 : 1}px }
      @media (min-width: \${tema.telas.pequena}) { i { outline: 1px solid \${tema.cores.fraca} } }
    \`}</style>
  </>
}
export function Cartao({ cor }: { cor: string }) {
  const [vezes, mais] = useState(0)
  return (
    <section>
      <p id="cor">texto</p><em id="em">em</em>
      <Linha id="linha" className="dele" style={{ padding: 7 }} cor={vezes ? "rgb(8, 8, 8)" : cor} forte={vezes > 0} />
      <Fora className={className} />{styles}
      <Image id="marca" src={marca} alt="" />
      {vezes < 2 && <style jsx global>{corpo}</style>}
      <button onClick={() => mais(vezes + 1)}>mais</button>
      <style jsx>{estilos}</style>
      <style jsx>{\`p { color: \${cor}; animation: surge 1ms } p:hover { color: red } @keyframes surge { from { opacity: 0 } }\`}</style>
    </section>
  )
}`,
  'app/cartao.test.tsx': 'test("nada", () => {})',
}
const browser = await launchBrowser()
const look = (page, name, ...keys) => page.locator(name).evaluate((el, keys) => keys.map((key) => getComputedStyle(el)[key]).join(' '), keys)
async function visit(address, log, run) {
  const errors = []
  const context = await browser.newContext({ locale: 'pt-BR' })
  const page = await context.newPage()
  page.on('pageerror', (error) => errors.push(String(error)))
  page.on('console', (message) => (message.type() !== 'error' || !message.location().url.endsWith('/favicon.ico')) && errors.push(message.text()))
  await page.goto(address)
  await page.waitForFunction(() => performance.getEntriesByName('tessurix:boot').length)
  await run(page)
  assert.deepEqual(errors, [], log())
  await context.close()
}
try {
  const next = join(root, 'next')
  for (const [path, text] of Object.entries(files)) {
    await mkdir(dirname(join(next, path)), { recursive: true })
    await writeFile(join(next, path), text)
  }
  for (const [path, text] of Object.entries(packages)) {
    await mkdir(dirname(join(next, 'node_modules', path)), { recursive: true })
    await writeFile(join(next, 'node_modules', path), text)
    await put('node_modules/' + path, text)
  }
  for (const path of await readdir(join(app, 'src'))) if (path !== 'tessurix.d.ts') await rm(join(app, 'src', path), { recursive: true })
  const run = spawnSync(process.execPath, [cli, 'migrate-next', next, '--write', app, '--force'], { cwd: app, encoding: 'utf8' })
  assert.equal(run.status, 0, run.stdout + run.stderr)
  const report = await readFile(join(app, 'MIGRACAO-NEXT.md'), 'utf8')
  assert.match(report, /cartao\.test\.tsx\n\n- \[ \] \*\*testes\*\*/)
  assert.doesNotMatch(report, /<style>|styled-jsx|não usado/)
  assert.match(await readFile(join(app, 'src/style.css'), 'utf8'), /@import 'carrossel\/css';/)
  assert(!('styled-jsx' in JSON.parse(await readFile(join(app, 'package.json'), 'utf8')).dependencies))
  let made = build()
  assert.equal(made.status, 0, made.stdout + made.stderr + report)
  await serve('start', async (address, log) => {
    const html = (await (await fetch(address)).text()).replace(/<!--.*?-->/g, '')
    assert.match(html, /<p id="banco">banco\/index\.js MODULE_NOT_FOUND do pacote<\/p>/)
    assert.match(html, /<h2 class="titulo">Oi<\/h2>/)
    assert.match(html, /<h2 class="de-fora">Outro<\/h2>/)
    // Only the styles of the site: the ones of the components are in them.
    const [css, ...others] = [...html.matchAll(/<style[^>]*>(.*?)<\/style>/gs)].map(([, text]) => text)
    assert.deepEqual(others, [])
    const own = [...css.matchAll(/url\("?([^")]+)"?\)/g)].map(([, path]) => path)
    assert(own.includes('#so-aqui'), css)
    const placed = own.filter((path) => path.startsWith('/_media/'))
    assert(placed.some((path) => /^\/_media\/faixa\.\w{12}\.woff2\?v=1#x$/.test(path)) && placed.some((path) => /^\/_media\/marca\.\w{12}\.png$/.test(path)), css)
    for (const path of placed) assert.equal((await fetch(address + path)).status, 200, path)
    await visit(address, log, async (page) => {
      assert.equal(await look(page, '#cor', 'color'), 'rgb(1, 2, 3)')
      assert.match(await look(page, '#cor', 'animationName'), /^surge-jsx-/)
      assert.equal(await look(page, '#em', 'color'), 'rgb(5, 5, 5)')
      assert.equal(await look(page, '#fora', 'color'), 'rgb(6, 6, 6)')
      assert.equal(await look(page, '#linha', 'color', 'opacity', 'marginLeft', 'padding', 'outlineColor'), 'rgb(1, 2, 3) 1 1px 7px rgb(9, 9, 9)')
      assert.match(await page.locator('#linha').getAttribute('class'), /^jsx-\w+ dele$/)
      assert.equal(await look(page, 'body', 'letterSpacing'), '3px')
      await page.click('button')
      await page.waitForFunction(() => getComputedStyle(document.querySelector('#linha')).opacity === '0.5')
      assert.equal(await look(page, '#linha', 'color', 'marginLeft'), 'rgb(8, 8, 8) 2px')
      // The global styles leave with the component that has them.
      await page.click('button')
      await page.waitForFunction(() => getComputedStyle(document.body).letterSpacing === 'normal')
    })
  })

  // The same in the components of Tessurix, with signals, and in a site inside a folder.
  for (const path of await readdir(join(app, 'src'))) if (path !== 'tessurix.d.ts') await rm(join(app, 'src', path), { recursive: true })
  await put('src/pages/_routes.server.ts', "export const basePath = '/loja'\n")
  await put('src/fundo.png', drawing)
  await put('src/style.css', "@import './base.css';\n.fundo { background-image: url(./fundo.png) }\n")
  await put('src/base.css', 'body { margin: 0 }')
  await put('src/caixa.module.css', '.caixa { background-image: url(./fundo.png) }')
  await put('src/pages/index.server.tsx', `import { h } from '@tessurix/runtime'
import Luz from './luz.client.js'
import estilos from '../caixa.module.css'
export default function Home() {
  const cor = 'rgb(3, 3, 3)'
  return <main class="fundo"><h1 style="padding:1px">Início</h1><div id="caixa" class={estilos.caixa} /><Luz /><style jsx>{\`h1 { color: \${cor} }\`}</style></main>
}`)
  await put('src/pages/luz.client.tsx', `import { h, signal } from '@tessurix/runtime'
export default function Luz() {
  const acesa = signal(false)
  const cor = signal('rgb(1, 1, 1)')
  return (
    <div>
      <p id="luz" class={acesa.bind((sim) => (sim ? 'sim' : 'nao'))} style="margin:2px">luz</p>
      <button onClick={() => { acesa.set(true); cor.set('rgb(2, 2, 2)') }}>acende</button>
      <style jsx>{\`p { color: \${cor.get()}; \${acesa.get() ? 'opacity: 0.5' : ''} }\`}</style>
    </div>
  )
}`)
  made = build()
  assert.equal(made.status, 0, made.stdout + made.stderr)
  await serve('start', async (address, log) => {
    const answer = await fetch(address + '/loja')
    assert.equal(answer.status, 200, (await answer.text()) + log())
    await visit(address + '/loja', log, async (page) => {
      assert.equal(await look(page, 'h1', 'color', 'padding'), 'rgb(3, 3, 3) 1px')
      for (const name of ['.fundo', '#caixa']) {
        const image = /url\("(.+)"\)/.exec(await look(page, name, 'backgroundImage'))[1]
        assert.match(image, /\/loja\/_media\/fundo\.\w{12}\.png$/)
        assert.equal((await fetch(image)).status, 200)
      }
      assert.equal(await look(page, '#luz', 'color', 'opacity', 'margin'), 'rgb(1, 1, 1) 1 2px')
      await page.click('button')
      await page.waitForFunction(() => getComputedStyle(document.querySelector('#luz')).opacity === '0.5')
      assert.equal(await look(page, '#luz', 'color', 'margin'), 'rgb(2, 2, 2) 2px')
      assert.match(await page.locator('#luz').getAttribute('class'), / sim$/)
    })
  })
  // An edit of a style arrives at the page that is open.
  await serve('dev', async (address, log) => {
    await visit(address + '/loja', log, async (page) => {
      assert.equal(await look(page, 'h1', 'color', 'padding'), 'rgb(3, 3, 3) 1px')
      const view = await readFile(join(app, 'src/pages/index.server.tsx'), 'utf8')
      await put('src/pages/index.server.tsx', view.replace('rgb(3, 3, 3)', 'rgb(4, 4, 4)'))
      await page.waitForFunction(() => getComputedStyle(document.querySelector('h1')).color === 'rgb(4, 4, 4)')
      await page.click('button')
      await page.waitForFunction(() => getComputedStyle(document.querySelector('#luz')).opacity === '0.5')
    })
  })
  // The build says where the problem is.
  await put('src/pages/index.server.tsx', "import { h, type ServerProps } from '@tessurix/runtime'\nexport default function Home({ path }: ServerProps) {\n  return <main><p>a</p><style jsx>{`@media (min-width: $" + '{path}) { p { color: red } }`}</style></main>\n}')
  made = build()
  assert.notEqual(made.status, 0)
  assert.match(made.stdout + made.stderr, /pages\/index\.server\.tsx:3 .*cannot be in a selector or in a condition/)
} finally {
  await browser.close()
  await remove()
}
console.log('Styles of components, files of packages and packages of the server passed')
