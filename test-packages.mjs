// The packages that most Next.js projects use, converted and running in a browser: theme, toasts, tabs and scroll areas.
// Their inline code passes the policy of the page, and the same code in HTML of a visitor does not.
import assert from 'node:assert/strict'
import { mkdir, readFile, rm, writeFile } from 'node:fs/promises'
import { spawnSync } from 'node:child_process'
import { SourceMap } from 'node:module'
import { dirname, join } from 'node:path'
import { build as esbuild } from 'esbuild'
import { markBrowser } from './ssr/build-code.mjs'
import { installedApp, launchBrowser } from './tools/installed-app.mjs'

const own = { 'next-themes': '^0.4.6', sonner: '^2.0.7', '@radix-ui/react-tabs': '^1.1.13', '@radix-ui/react-scroll-area': '^1.2.10' }
const { app, root, put, cli, build, serve, remove } = await installedApp('pacotes', { '@tessurix/react': '', react: '^19', 'react-dom': '^19', '@types/react': '^19', '@types/react-dom': '^19', ...own })
const browser = await launchBrowser()
const next = join(root, 'next-pacotes')
const file = async (path, text) => {
  await mkdir(dirname(join(next, path)), { recursive: true })
  await writeFile(join(next, path), text)
}
const react = '/** @jsxRuntime automatic */\n/** @jsxImportSource react */\n'
try {
  await file('package.json', JSON.stringify({ name: 'pacotes', dependencies: { next: '16', react: '19', 'react-dom': '19', ...own } }))
  await file('tsconfig.json', JSON.stringify({ compilerOptions: { jsx: 'preserve', paths: { '@/*': ['./*'] } } }))
  await file('app/layout.tsx', `import type { ReactNode } from 'react'
import { ThemeProvider } from 'next-themes'
import { Toaster } from 'sonner'
export const metadata = { title: 'Pacotes' }
export default function RootLayout({ children }: { children: ReactNode }) {
  return <html lang="pt-BR" suppressHydrationWarning><body><ThemeProvider attribute="class" defaultTheme="light" disableTransitionOnChange>{children}<Toaster /></ThemeProvider></body></html>
}`)
  await file('app/page.tsx', `import * as Tabs from '@radix-ui/react-tabs'
import { ScrollArea, ScrollAreaViewport } from '@radix-ui/react-scroll-area'
import { Botoes } from '@/components/botoes'
export default function Home() {
  return <><h1>Início</h1><Botoes /><Tabs.Root defaultValue="um"><Tabs.List><Tabs.Trigger value="um">Um</Tabs.Trigger><Tabs.Trigger value="dois">Dois</Tabs.Trigger></Tabs.List><Tabs.Content value="um">Primeira</Tabs.Content><Tabs.Content value="dois">Segunda</Tabs.Content></Tabs.Root><ScrollArea><ScrollAreaViewport>Lista</ScrollAreaViewport></ScrollArea><Tabs.Root className="so">Só</Tabs.Root></>
}`)
  await file('components/botoes.tsx', `'use client'
import { useTheme } from 'next-themes'
import { toast } from 'sonner'
export function Botoes() {
  const { setTheme } = useTheme()
  return <p><button id="tema" onClick={() => setTheme('dark')}>Escuro</button><button id="aviso" onClick={() => toast('Salvo')}>Avisar</button></p>
}`)
  await rm(join(app, 'src/pages/index.tsx'), { force: true })
  const done = spawnSync(process.execPath, [cli, 'migrate-next', next, '--write', '.', '--force'], { cwd: app, encoding: 'utf8' })
  assert.equal(done.status, 0, done.stdout + done.stderr)
  const page = await readFile(join(app, 'src/pages/index.server.tsx'), 'utf8')
  // What a package marks with "use client" runs in the browser, also as <Tabs.Root>.
  assert.match(page, /import TabsRoot from '\.\/react\/tabs-root\.client\.js'/)
  assert.match(page, /<TabsRoot className="so">Só<\/TabsRoot>/)
  // The parts of one component stay together, as in React.
  assert.match(page, /<HomeTabsRoot \/><HomeScrollArea \/>/)
  assert.match(await readFile(join(app, 'src/app/home-tabs-root.tsx'), 'utf8'), /<Tabs\.Root defaultValue="um"><Tabs\.List>/)
  assert.doesNotMatch(page, /reactComponent|react-tabs/)
  assert.match(await readFile(join(app, 'src/pages/_layout.server.tsx'), 'utf8'), /import ThemeProvider from '\.\/react\/theme-provider\.client\.js'/)
  assert.match(await readFile(join(app, 'src/pages/react/theme-provider.client.tsx'), 'utf8'), /import \{ ThemeProvider as View \} from '@tessurix\/react\/theme'/)

  await put('src/components/estilo.tsx', react + `import { useState } from 'react'
export default function Estilo() {
  const [cor, trocar] = useState('rgb(1, 2, 3)')
  const [mais, abrir] = useState(false)
  return <div><style>{'#pintado{color:' + cor + '}'}</style><b id="pintado">Pintado</b><button id="cor" onClick={() => trocar('rgb(4, 5, 6)')}>Cor</button><button id="mais" onClick={() => abrir(!mais)}>Mais</button>{mais && <style dangerouslySetInnerHTML={{ __html: '@media all{#pintado{font-size:41px}}/* } */ #pintado::after{content:"};{"}#pintado{letter-spacing:3px' }} />}</div>
}`)
  await put('src/pages/estilo.client.tsx', `import { reactComponent } from '@tessurix/react'\nimport Estilo from '../components/estilo.js'\nexport default reactComponent(Estilo)\n`)
  await put('src/pages/estilos.server.tsx', `import { h } from '@tessurix/runtime'\nimport Estilo from './estilo.client.js'\nexport default function Page() { return <main><h1>Estilos</h1><Estilo /></main> }\n`)
  // Some packages turn the HTML of a visitor into elements of React.
  await put('src/components/visitante.tsx', react + `import { createElement, useEffect, useState } from 'react'
const lista: [string, Record<string, unknown>, string][] = [
  ['script', {}, 'window.invadiu=1'], ['script', { 'data-tx-code': 'x' }, 'window.invadiu=2'],
  ['style', { 'data-tx-code': '' }, '#alvo{color:rgb(9, 9, 9)}'], ['style', { 'data-tx-code': 'x' }, '#alvo{color:rgb(9, 9, 9)}'],
]
export default function Visitante() {
  const [pronto, avisar] = useState(false)
  useEffect(() => avisar(true), [])
  const partes = lista.map(([tipo, dados, texto], i) => createElement(tipo, { ...dados, key: i }, texto))
  return <div><p id="alvo">{pronto ? 'pronto' : ''}</p>{partes}{pronto && <div>{partes}</div>}<div dangerouslySetInnerHTML={{ __html: '<style data-tx-style>#alvo{color:rgb(9, 9, 9)}</style><style title=">" data-tx-code=x>#alvo{color:rgb(9, 9, 9)}</style><script data-tx-code="x">window.invadiu=3</script>' }} /></div>
}`)
  await put('src/pages/visita.client.tsx', `import { reactComponent } from '@tessurix/react'\nimport Visitante from '../components/visitante.js'\nexport default reactComponent(Visitante)\n`)
  await put('src/pages/visitante.server.tsx', `import { h } from '@tessurix/runtime'\nimport Visita from './visita.client.js'\nexport default function Page() { return <main><h1>Visitante</h1><Visita /></main> }\n`)

  const built = await build({})
  assert.equal(built.status, 0, built.stdout + built.stderr)
  await serve('start', async (base, log) => {
    const page = await browser.newPage({ locale: 'pt-BR' })
    const errors = []
    page.on('pageerror', (error) => errors.push(String(error)))
    page.on('console', (message) => message.type() === 'error' && !message.location().url.endsWith('/favicon.ico') && errors.push(message.text()))
    const open = async (path) => {
      await page.goto(base + path)
      await page.waitForFunction(() => performance.getEntriesByName('tessurix:boot').length)
    }
    const style = (id, name) => page.locator(id).evaluate((el, name) => getComputedStyle(el)[name], name)
    const until = (id, name, value) => page.waitForFunction(([id, name, value]) => getComputedStyle(document.querySelector(id))[name] === value, [id, name, value])

    await open('/')
    await page.click('#tema')
    await page.waitForFunction(() => document.documentElement.classList.contains('dark'))
    await page.click('#aviso')
    await page.locator('[data-sonner-toast]').waitFor()
    // The CSS that sonner puts in the page when its code loads.
    assert.equal(await style('[data-sonner-toaster]', 'position'), 'fixed')
    assert.equal(await page.getByText('Primeira').isVisible(), true)
    await page.getByRole('tab', { name: 'Dois' }).click()
    await page.getByText('Segunda').waitFor()
    assert.equal(await style('[data-radix-scroll-area-viewport]', 'scrollbarWidth'), 'none')
    // The script of the theme runs before the first paint, so before the code of the page.
    await page.route('**/_tessurix/*.js*', (route) => route.abort())
    await page.reload()
    assert.equal(await page.evaluate(() => document.documentElement.className), 'dark')
    await page.unroute('**/_tessurix/*.js*')
    errors.splice(0, errors.length, ...errors.filter((text) => !/ERR_FAILED|dynamically imported/.test(text)))

    // The CSS of a component: in the HTML, changed, and created later.
    await open('/estilos')
    assert.equal(await style('#pintado', 'color'), 'rgb(1, 2, 3)')
    await page.click('#cor')
    await until('#pintado', 'color', 'rgb(4, 5, 6)')
    await page.click('#mais')
    await until('#pintado', 'fontSize', '41px')
    assert.equal(await style('#pintado', 'letterSpacing'), '3px')
    await page.click('#mais')
    await until('#pintado', 'letterSpacing', 'normal')
    assert.deepEqual(errors, [], log())
    // In a navigation, the policy is still the one of the first page.
    await open('/')
    await page.evaluate(() => { const link = Object.assign(document.createElement('a'), { href: '/estilos', id: 'ir', textContent: 'Ir' }); document.querySelector('h1').after(link) })
    await page.click('#ir')
    await page.getByRole('heading', { name: 'Estilos' }).waitFor()
    await until('#pintado', 'color', 'rgb(1, 2, 3)')
    await page.click('#cor')
    await until('#pintado', 'color', 'rgb(4, 5, 6)')

    const answer = await fetch(base + '/visitante')
    assert.doesNotMatch(await answer.text(), /<style[^>]* data-tx-style|data-tx-code="?x["\s>]/)
    await page.goto(base + '/visitante')
    await page.getByText('pronto').waitFor()
    assert.notEqual(await style('#alvo', 'color'), 'rgb(9, 9, 9)')
    assert.equal(await page.evaluate(() => window.invadiu), undefined)
    await page.close()
  })
} finally {
  await browser.close()
  await remove()
}
// The mark in the code keeps the map of the sources right.
{
  const source = "import {jsx as j} from './chunk-AAAAAAAAAAAAAAAAAAAAAAAA.js'\nexport const a=()=>[j('style',{children:'x'}),falha('depois')]\nexport const b=()=>j('style',null)\nexport const c=()=>outra('style',{fica:1})\n"
  const { outputFiles } = await esbuild({ stdin: { contents: source, sourcefile: 'a.js', loader: 'js' }, minify: true, sourcemap: 'external', write: false, outfile: 'a.js', format: 'esm', bundle: true, external: ['./chunk-*'] })
  const before = position(outputFiles, 'falha')
  const files = markBrowser(outputFiles.map(({ path, text }) => ({ path, text })), 'chunk-AAAAAAAAAAAAAAAAAAAAAAAA.js')
  const { text } = files.find(({ path }) => path.endsWith('.js'))
  assert.equal(text.split('__txCode').length - 1, 0, 'jsx without the name of the shared file of React')
  const named = markBrowser(outputFiles.map(({ path, text }) => ({ path, text: path.endsWith('.map') ? text : text.replace('{jsx as', '{m3_jsx as') })), 'chunk-AAAAAAAAAAAAAAAAAAAAAAAA.js')
  assert.equal(named.find(({ path }) => path.endsWith('.js')).text.split('__txCode').length - 1, 2)
  assert.deepEqual(position(named, 'falha', 3), before)
}
/** Line and column in the source of a word of the output. extra: characters that the test itself added before it. */
function position(files, word, extra = 0) {
  const { text } = files.find(({ path }) => path.endsWith('.js'))
  const at = text.indexOf(word)
  const line = text.slice(0, at).split('\n').length - 1
  const map = new SourceMap(JSON.parse(files.find(({ path }) => path.endsWith('.map')).text))
  const { originalLine, originalColumn } = map.findEntry(line, at - (text.lastIndexOf('\n', at) + 1) - extra)
  return [originalLine, originalColumn]
}
console.log('packages: theme, toasts, tabs and inline CSS pass')
