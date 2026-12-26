// migrate-next: libraries of components. MUI with its cache, Emotion alone, parts such as <Quadro.Corpo>, values of "use client" files, and the
// attributes and scripts that a library puts in the document. Their CSS comes with the HTML, and the policy of the page accepts it.
import assert from 'node:assert/strict'
import { mkdir, readFile, rm, writeFile } from 'node:fs/promises'
import { spawnSync } from 'node:child_process'
import { dirname, join } from 'node:path'
import { installedApp, launchBrowser } from './tools/installed-app.mjs'

const libraries = { react: '^19', 'react-dom': '^19', '@mui/material': '^9', '@mui/material-nextjs': '^9', '@emotion/react': '^11', '@emotion/styled': '^11', '@emotion/cache': '^11' }
const { app, root, cli, put, build, serve, remove } = await installedApp('migracao-bibliotecas', {
  '@tessurix/react': '', ...libraries, '@types/react': '^19', '@types/react-dom': '^19', '@types/node': '^24',
})
const next = join(root, 'next-bibliotecas')
const layout = (path, title, inside) => ({
  [`app/(${path})/layout.tsx`]: `import Link from "next/link"
${inside[0]}
export const metadata = { title: "${title}" }
export default function RootLayout(props: { children: React.ReactNode }) {
  return ${inside[1]}
}`,
})
const files = {
  'package.json': JSON.stringify({ name: 'bibliotecas', dependencies: { next: '16.0.0', ...libraries, quadros: '1' }, devDependencies: { '@types/node': '^24' } }),
  'tsconfig.json': JSON.stringify({ compilerOptions: { jsx: 'preserve', paths: { '@/*': ['./*'] } } }),
  'theme.ts': `'use client'
import { createTheme } from '@mui/material/styles'
export default createTheme({ palette: { primary: { main: '#00695c' } } })`,
  ...layout('app', 'Bibliotecas', [
    `import { AppRouterCacheProvider } from '@mui/material-nextjs/v16-appRouter'
import { ThemeProvider } from '@mui/material/styles'
import { Global, Topo } from '@/components/global'
import { MarcaScript, atributos } from 'quadros'
import theme from '../../theme'`,
    `<html lang="pt-BR" {...atributos}><head><MarcaScript /></head><body><Global /><Topo /><AppRouterCacheProvider><ThemeProvider theme={theme}><nav><Link href="/">Início</Link> <Link href="/outra">Outra</Link></nav>{props.children}</ThemeProvider></AppRouterCacheProvider></body></html>`,
  ]),
  // Emotion without a cache of the project: its CSS goes among the elements.
  'components/global.tsx': `/** @jsxImportSource @emotion/react */
'use client'
import { Global as Folha, css } from '@emotion/react'
export function Global() { return <Folha styles={css({ h2: { color: 'rgb(9, 8, 7)' } })} /> }
export function Topo() { return <div id="topo" css={{ color: 'rgb(6, 6, 6)' }}><i css={{ color: 'rgb(5, 5, 5)' }}>topo</i></div> }`,
  'components/solto.tsx': `/** @jsxImportSource @emotion/react */
'use client'
import { useState } from 'react'
export function Solto() {
  const [n, setN] = useState(0)
  return <p id="solto" css={{ color: 'rgb(1, 2, 3)' }}><b css={{ color: 'rgb(4, 5, 6)' }}>b</b><button css={{ color: n ? 'rgb(7, 7, 7)' : 'rgb(8, 8, 8)' }} onClick={() => setN(n + 1)}>Somar {n}</button></p>
}`,
  'app/(app)/page.tsx': `import Typography from '@mui/material/Typography'
import { Button } from '@mui/material'
import { Quadro, Aviso } from 'quadros'
import { Solto } from '@/components/solto'
export default function Home() {
  return <main><Typography variant="h4" component="h1" id="titulo">Início</Typography><Button id="ir" component="a" href="/outra" variant="contained">Ir</Button><Quadro tom="azul"><Quadro.Corpo>um</Quadro.Corpo></Quadro><Aviso.Raiz id="aviso"><Aviso.Titulo>dois</Aviso.Titulo></Aviso.Raiz><h2>Folha</h2><Solto /></main>
}`,
  'app/(app)/outra/page.tsx': `import Alert from '@mui/material/Alert'
import { Solto } from '@/components/solto'
export default async function Outra() { return <main><h1>Outra</h1><Alert severity="success" id="alerta">Certo</Alert><Solto /></main> }`,
}
const packages = {
  'quadros/package.json': JSON.stringify({ name: 'quadros', version: '1.0.0', type: 'module', exports: { types: './index.d.ts', default: './index.js' }, peerDependencies: { react: '*' } }),
  // The file that everybody imports has no "use client", and the ones that define the parts have it.
  'quadros/index.js': `import { QuadroRaiz, QuadroCorpo } from './quadro.js'
import * as Aviso from './aviso.js'
export { MarcaScript, atributos } from './marca.js'
const Quadro = Object.assign(QuadroRaiz, { Corpo: QuadroCorpo })
export { Quadro, Aviso }`,
  'quadros/quadro.js': `"use client"
import { createContext, createElement, use } from 'react'
const Tom = createContext('nenhum')
export const QuadroRaiz = ({ tom, children }) => createElement(Tom.Provider, { value: tom }, createElement('section', { id: 'quadro' }, children))
export const QuadroCorpo = ({ children }) => createElement('p', null, children, ' ', use(Tom))`,
  'quadros/aviso.js': "export { AvisoRaiz as Raiz, AvisoTitulo as Titulo } from './partes.js'",
  'quadros/partes.js': `"use client"
import { createContext, createElement, use } from 'react'
const Dono = createContext('ninguém')
export const AvisoRaiz = ({ id, children }) => createElement(Dono.Provider, { value: id }, createElement('div', { id }, children))
export const AvisoTitulo = ({ children }) => createElement('b', null, children, ' ', use(Dono))`,
  'quadros/marca.js': `"use client"
import { createElement } from 'react'
export const atributos = { suppressHydrationWarning: true, 'data-quadros': 'claro' }
export const MarcaScript = () => createElement('script', { dangerouslySetInnerHTML: { __html: 'document.documentElement.dataset.marca = "sim"' } })`,
  'quadros/index.d.ts': `import type { FC, ReactNode } from 'react'
type Parte = FC<{ id?: string; tom?: string; children?: ReactNode }>
export const Quadro: Parte & { Corpo: Parte }
export const Aviso: { Raiz: Parte; Titulo: Parte }
export const MarcaScript: FC
export const atributos: { suppressHydrationWarning: boolean; 'data-quadros': string }`,
}
const browser = await launchBrowser()
try {
  for (const [path, text] of Object.entries(files)) {
    await mkdir(dirname(join(next, path)), { recursive: true })
    await writeFile(join(next, path), text)
  }
  for (const [path, text] of Object.entries(packages)) await put('node_modules/' + path, text)
  await rm(join(app, 'src/pages/index.tsx'), { force: true })
  const done = spawnSync(process.execPath, [cli, 'migrate-next', next, '--write', '.', '--force'], { cwd: app, encoding: 'utf8' })
  assert.equal(done.status, 0, done.stdout + done.stderr)
  const report = await readFile(join(app, 'MIGRACAO-NEXT.md'), 'utf8')
  assert.doesNotMatch(report, /use client|<html>/)
  assert.match(await readFile(join(app, 'src/pages/_routes.server.ts'), 'utf8'), /html: \{ 'data-quadros': 'claro' \}/)

  const color = (page, selector, name = 'color') => page.locator(selector).evaluate((el, name) => getComputedStyle(el)[name], name)
  const seen = async (page) => {
    assert.deepEqual([await color(page, '#topo'), await color(page, '#topo i')], ['rgb(6, 6, 6)', 'rgb(5, 5, 5)'])
    assert.equal(await page.locator('#quadro').textContent(), 'um azul')
    assert.equal(await page.locator('#aviso').textContent(), 'dois aviso')
    assert.deepEqual([await color(page, '#ir', 'backgroundColor'), await color(page, 'h2'), await color(page, '#solto'), await color(page, '#solto b'), await color(page, '#solto button')], ['rgb(0, 105, 92)', 'rgb(9, 8, 7)', 'rgb(1, 2, 3)', 'rgb(4, 5, 6)', 'rgb(8, 8, 8)'])
  }
  const visit = async (base, log) => {
    const plain = await browser.newContext({ locale: 'pt-BR', javaScriptEnabled: false })
    const page = await browser.newPage({ locale: 'pt-BR' })
    page.setDefaultTimeout(10000)
    const problems = []
    page.on('pageerror', (error) => problems.push(String(error)))
    page.on('console', (item) => item.type() === 'error' && !/favicon/.test(item.location().url) && problems.push(item.text()))
    try {
      // The provider is in the layout, and the components that write the CSS are in the page.
      const still = await plain.newPage()
      await still.goto(base + '/')
      await seen(still)
      assert.equal(await still.locator('style[data-emotion^="css "]').count(), 1)

      await page.goto(base + '/')
      await page.waitForFunction(() => performance.getEntriesByName('tessurix:boot').length)
      await seen(page)
      assert.deepEqual(await page.evaluate(() => ({ ...document.documentElement.dataset })), { quadros: 'claro', marca: 'sim' })
      assert.equal(await page.locator('#titulo').evaluate((el) => el.localName), 'h1')
      await page.getByRole('button', { name: 'Somar 0' }).click()
      await page.getByRole('button', { name: 'Somar 1' }).waitFor()
      assert.equal(await color(page, '#solto button'), 'rgb(7, 7, 7)')

      await page.getByRole('link', { name: 'Outra' }).click()
      await page.locator('#alerta').waitFor()
      await page.getByRole('button', { name: 'Somar 0' }).click()
      await page.getByRole('button', { name: 'Somar 1' }).waitFor()
      assert.deepEqual([await color(page, '#alerta', 'display'), await color(page, '#solto'), await color(page, '#solto button')], ['flex', 'rgb(1, 2, 3)', 'rgb(7, 7, 7)'])
      await page.getByRole('link', { name: 'Início' }).click()
      await page.locator('#quadro').waitFor()
      await seen(page)
    } catch (error) {
      error.message += '\n' + problems.join('\n') + log()
      throw error
    }
    assert.deepEqual(problems, [])
    await page.close()
    await plain.close()
  }
  const made = build()
  assert.equal(made.status, 0, made.stdout + made.stderr)
  await serve('start', visit)
  await serve('dev', visit)
  console.log('PASS MUI, Emotion, parts of components, themes of client files, attributes and scripts of libraries')
} finally {
  await browser.close()
  await remove()
}
