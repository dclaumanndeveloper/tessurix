// The library of documentations: the menu by the files, the search, the text for agents and the screens, in Tessurix and in React.
import assert from 'node:assert/strict'
import { existsSync } from 'node:fs'
import { mkdir, readFile, rm, writeFile } from 'node:fs/promises'
import { dirname, join } from 'node:path'
import { createDocs, createGetUrl, createSearch, defineI18n, findNeighbour, getBreadcrumbItems, iconsOf, isMarkdownPreferred, llms, rewritePath } from './dist/docs.js'
import { simpleYaml, headingIds } from './ssr/mdx-docs.mjs'
import sharp from 'sharp'
import { installedApp, launchBrowser } from './tools/installed-app.mjs'
import { writeMigration } from './tools/migrate-next-write.mjs'

const text = (values = {}, more = {}) => ({ default: () => null, frontmatter: values, toc: [], structuredData: { headings: [], contents: [] }, source: 'Texto.', ...more })
{
  const files = {
    '../content/docs/index.mdx': text({ title: 'Início' }),
    '../content/docs/meta.json': { default: { title: 'Manual', pages: ['index', '---Começo---', 'guia', '...', '[Site](https://exemplo.dev)', 'api', '!rascunho'] } },
    '../content/docs/guia.mdx': text({ title: 'Guia', description: 'Os primeiros passos', icon: 'Book' }, { structuredData: { headings: [{ id: 'instalação', content: 'Instalação' }], contents: [{ heading: 'instalação', content: 'Execute o comando para instalar.' }] }, source: 'Execute o comando para instalar.' }),
    '../content/docs/rascunho.mdx': text(),
    '../content/docs/z-fim.mdx': text(),
    '../content/docs/(extra)/dicas.mdx': text({ title: 'Dicas' }),
    '../content/docs/api/meta.json': { root: true, title: 'API' },
    '../content/docs/api/index.mdx': text({ title: 'Visão' }),
    '../content/docs/api/rotas.mdx': text({ title: 'Rotas' }),
  }
  const docs = createDocs({ files, icon: (name) => 'icon:' + name })
  const tree = docs.getPageTree()
  assert.equal(tree.name, 'Manual')
  assert.deepEqual(tree.children.map((node) => node.type + ':' + (node.name ?? '')), ['page:Início', 'separator:Começo', 'page:Guia', 'page:Z fim', 'folder:Extra', 'page:Site', 'folder:API'])
  assert.equal(tree.children[2].icon, 'icon:Book')
  assert.deepEqual(docs.getPage(['dicas']).url, '/docs/dicas')
  assert.equal(docs.getPage(['api', 'rotas']).data.title, 'Rotas')
  assert.equal(docs.getPage(['nada']), undefined)
  assert.equal(docs.getPage([]).url, '/docs')
  assert.equal(docs.resolveHref('./api/rotas.mdx#x', docs.getPage(['guia'])), '/docs/api/rotas#x')
  assert.deepEqual(findNeighbour(tree, '/docs/guia').previous.url, '/docs')
  assert.deepEqual(findNeighbour(tree, '/docs/api/rotas').next, undefined)
  assert.deepEqual(getBreadcrumbItems('/docs/dicas', tree, { includePage: true }).map((item) => item.name), ['Extra', 'Dicas'])
  assert(docs.generateParams().some(({ slug }) => slug.join('/') === 'api/rotas'))
  const search = createSearch(docs)
  assert.deepEqual(search.search('instalacao').map(({ type, url }) => type + ' ' + url), ['page /docs/guia', 'heading /docs/guia#instalação'])
  assert.equal(search.search('coma instal')[0].url, '/docs/guia')
  assert.equal(search.search('instalaçao girafa').length, 0)
  assert.equal(search.search('comamdo')[0].url, '/docs/guia', 'one wrong letter')
  assert.deepEqual(search.search('  '), [])
  assert.deepEqual(search.search('rotas')[0].breadcrumbs, ['Começo', 'API'])
  assert.equal((await search.GET(new Request('http://x/api/search?query=guia&limit=1')).json()).length, 1)
  assert.equal((await search.staticGET().json()).type, 'tessurix')
  assert.match(llms(docs).index(), /^# Manual\n\n- \[Início\]\(\/docs\)\n\n- \*\*Começo\*\*\n- \[Guia\]\(\/docs\/guia\): Os primeiros passos\n/)
  assert.match(await (await llms(docs).serve('/docs/guia.md')).text(), /^# Guia \(\/docs\/guia\)\n\nExecute/)
  assert.throws(() => createDocs({ files: { './a.mdx': text(), './(b)/a.mdx': text() } }), /mesmo endereço/)
  assert.throws(() => createDocs({ files: { './a.mdx': { default: 1 } } }), /"docs": true/)
  assert.throws(() => createDocs({ files: { './a.mdx': () => {} } }), /eager/)
}
{
  const docs = createDocs({ baseUrl: '/manual', i18n: { languages: ['pt', 'en'], defaultLanguage: 'pt', hideLocale: 'default-locale' }, files: { './a.mdx': text({ title: 'Um' }), './a.en.mdx': text({ title: 'One' }), './b.mdx': text({ title: 'Dois' }), './meta.en.json': { title: 'Guide' } } })
  assert.deepEqual(docs.getPages().map((page) => page.url + ' ' + page.data.title), ['/manual/a Um', '/manual/b Dois', '/en/manual/a One', '/en/manual/b Dois'])
  assert.equal(docs.getPageTree('en').name, 'Guide')
  assert.equal(docs.getPageByUrl('/en/manual/a').data.title, 'One')
  assert.equal(createSearch(docs).search('one', { locale: 'pt' }).length, 0)
}
{
  assert.deepEqual(simpleYaml("title: 'It''s'\nn: 2\nok: true\nlist:\n  - a\n  - \"b c\"\ntags: [x, y]\nnone:\n# no\n"), { title: "It's", n: 2, ok: true, list: ['a', 'b c'], tags: ['x', 'y'], none: null })
  for (const other of ['a: { b: 1 }', 'a: |\n  x', 'a:\n  b: 1', 'date: 2026-01-01', 'a: b: c']) assert.equal(simpleYaml(other), undefined, other)
  const id = headingIds()
  assert.deepEqual(['Olá, Mundo!', 'Olá Mundo', 'a_b-C  d', 'olá-mundo-1'].map(id), ['olá-mundo', 'olá-mundo-1', 'a_b-c--d', 'olá-mundo-1-1'])
}
{
  const files = { './a.mdx': text({ title: 'A', nivel: '3' }) }
  const schema = { '~standard': { version: 1, vendor: 'teste', validate: (value) => (Number(value.nivel) ? { value: { nivel: Number(value.nivel) } } : { issues: [{ message: 'não é número', path: ['nivel'] }] }) } }
  assert.equal(createDocs({ files, schema }).getPage(['a']).data.nivel, 3)
  assert.throws(() => createDocs({ files: { './a.mdx': text({ nivel: 'x' }) }, schema }), /a\.mdx: nivel: não é número/)
  const i18n = defineI18n({ languages: ['pt', 'en'], defaultLanguage: 'pt', hideLocale: 'default-locale' })
  const url = createGetUrl('/docs', i18n)
  assert.deepEqual([url(['a', 'é'], 'en'), url([], 'pt')], ['/en/docs/a/é', '/docs'])
  assert.deepEqual((await llms(createDocs({ files })).files()).sort(), ['/docs/a.md', '/llms-full.txt', '/llms.txt'])
  const { rewrite } = rewritePath('/docs{/*path}', '/llms.mdx/docs{/*path}.md')
  assert.deepEqual([rewrite('/docs/a/b'), rewrite('/outra')], ['/llms.mdx/docs/a/b.md', false])
  const wants = (accept) => isMarkdownPreferred(new Request('http://a.dev', { headers: { accept } }))
  assert.deepEqual([wants('text/markdown, text/html;q=0.5'), wants('text/html,*/*;q=0.8'), wants('text/plain, */*')], [true, false, true])
  assert.equal(iconsOf({})('Nada'), undefined)
}
console.log('docs: files, search and llms')

const content = {
  'content/docs/meta.json': JSON.stringify({ title: 'Manual', pages: ['index', '---Começo---', 'guia', 'partes', 'api'] }),
  'content/docs/index.mdx': '---\ntitle: Início\ndescription: Comece aqui\n---\n\nVeja o [guia](./guia.mdx) e as [rotas](./api/rotas.mdx#pedir).\n\n<Cards>\n  <Card title="Guia" href="/docs/guia">Os passos</Card>\n  <Card title="Fora" href="https://exemplo.dev" />\n</Cards>\n',
  'content/docs/guia.mdx': `---
title: 'Guia: rápido'
description: Os primeiros passos
nivel: 2
---

import { Soma } from './soma.ts'

## Instalar

Texto com \`código\` e {Soma(2)}.

\`\`\`npm
npm i pacote
\`\`\`

\`\`\`ts title="src/a.ts" {1} lineNumbers=5 /segredo/
const segredo = 1
const b = 2 // [!code --]
const c = '<b>' // [!code ++]
\`\`\`

\`\`\`js tab="Um"
um()
\`\`\`

\`\`\`js tab="Dois"
dois()
\`\`\`

## Usar [#uso-proprio]

> [!WARNING]
> Cuidado com isto.

:::note[Atenção]
Um aviso **forte**.
:::

<Tabs groupId="so" items={['Linux', 'Mac OS']}>
  <Tab>No Linux</Tab>
  <Tab>No Mac</Tab>
</Tabs>

<Accordions>
  <Accordion title="Primeira" id="primeira">Resposta um</Accordion>
  <Accordion title="Segunda">Resposta dois</Accordion>
</Accordions>

### Detalhe

<include>../pedacos/comum.mdx</include>

<include lang="ts">../pedacos/conta.ts#soma</include>

## Escondido [!toc]

| A | B |
| - | - |
| 1 | 2 |

<Steps>
<Step>Um passo</Step>
<Step>Outro passo</Step>
</Steps>

<TypeTable type={{ nome: { type: 'string', description: 'O nome', default: "'x'", required: true } }} />

<Files><Folder name="src" defaultOpen><File name="a.ts" /></Folder></Files>
`,
  'content/docs/soma.ts': 'export const Soma = (n: number): number => n + 40\n',
  'content/pedacos/comum.mdx': 'Um parágrafo **incluído**.\n\n![Uma tela](./tela.png)\n',
  'content/pedacos/tela.png': await sharp({ create: { width: 900, height: 300, channels: 3, background: '#3b3bc4' } }).png().toBuffer(),
  'public/fora.png': await sharp({ create: { width: 200, height: 100, channels: 3, background: '#c02a37' } }).png().toBuffer(),
  'content/pedacos/conta.ts': '// #region soma\nexport const soma = 1\n// #endregion\nexport const outra = 2\n',
  'content/docs/partes/um.mdx': '---\ntitle: Parte um\n---\n\nParte. ![Fora](/fora.png "O título")\n',
  'content/docs/api/meta.json': JSON.stringify({ title: 'API', root: true, description: 'As rotas' }),
  'content/docs/api/index.mdx': '---\ntitle: Visão\n---\n\nVisão da API.\n',
  'content/docs/api/rotas.mdx': '---\ntitle: Rotas\n---\n\n## Pedir\n\nFaça um pedido.\n',
}
const shared = (runtime) => ({
  'src/lib/docs.ts': `import { createDocs } from '@tessurix/runtime/docs'
export const docs = createDocs<{ description?: string; nivel?: number; full?: boolean }>({ files: import.meta.glob('../../content/docs/**/*.{md,mdx,json}', { eager: true }) })
`,
  'src/pages/api/search.server.ts': `import { createSearch } from '@tessurix/runtime/docs'
import { docs } from '../../lib/docs.js'
export const { GET } = createSearch(docs)
`,
  'src/pages/_instrumentation.client.ts': `import { startDocs } from '@tessurix/runtime/docs-client'
startDocs()
`,
  'src/style.css': "@import 'tailwindcss';\n@import '@tessurix/runtime/docs.css';\n",
  ...runtime,
})
const write = async (root, files) => {
  for (const [path, value] of Object.entries(files)) {
    await mkdir(dirname(join(root, path)), { recursive: true })
    await writeFile(join(root, path), value)
  }
}
const tessurix = shared({
  'src/pages/_layout.server.tsx': `import { h, type Child } from '@tessurix/runtime'
import { RootProvider } from '@tessurix/runtime/docs-ui'
export default function Layout({ children }: { children: Child }) { return <RootProvider>{children}</RootProvider> }
`,
  'src/pages/docs/_layout.server.tsx': `import { h, type Child } from '@tessurix/runtime'
import { DocsLayout } from '@tessurix/runtime/docs-ui'
import { docs } from '../../lib/docs.js'
export default function Layout({ children }: { children: Child }) {
  return <DocsLayout tree={docs.getPageTree()} nav={{ title: 'Meu manual' }} githubUrl="https://github.com/exemplo/x" links={[{ text: 'Início', url: '/' }]}>{children}</DocsLayout>
}
`,
  'src/pages/docs/[[...slug]].server.tsx': `import { h, notFound } from '@tessurix/runtime'
import { createRelativeLink, docsComponents, DocsBody, DocsDescription, DocsPage, DocsTitle, Accordion, Accordions, File, Files, Folder, Step, Steps, Tab, Tabs, TypeTable } from '@tessurix/runtime/docs-ui'
import { docs } from '../../lib/docs.js'
export const staticParams = () => docs.generateParams()
export const generateMetadata = ({ params: { slug } }: { params: { slug?: string[] } }) => ({ title: docs.getPage(slug)?.data.title })
export default function Page({ params: { slug } }: { params: { slug?: string[] } }) {
  const page = docs.getPage(slug)
  if (!page) notFound()
  const { body: Text, toc, title, description, nivel } = page.data
  return <DocsPage toc={toc}><DocsTitle>{title}</DocsTitle><DocsDescription>{description}</DocsDescription><DocsBody data-nivel={nivel}><Text components={{ ...docsComponents, Accordion, Accordions, File, Files, Folder, Step, Steps, Tab, Tabs, TypeTable, a: createRelativeLink(docs, page) }} /></DocsBody></DocsPage>
}
`,
  'src/pages/index.server.tsx': `import { h } from '@tessurix/runtime'
import { HomeLayout } from '@tessurix/runtime/docs-ui'
export default function Home() { return <HomeLayout nav={{ title: 'Casa' }} links={[{ text: 'Manual', url: '/docs', active: 'nested-url' }]}><h1>Casa</h1></HomeLayout> }
`,
  'src/pages/llms.txt/route.server.ts': `import { llms } from '@tessurix/runtime/docs'
import { docs } from '../../lib/docs.js'
export const GET = () => new Response(llms(docs).index())
`,
})

const versions = { '@mdx-js/mdx': '^3', shiki: '^4', 'remark-gfm': '^4' }
async function check(base, name, log, { dev = false } = {}) {
  const first = await fetch(base + '/docs/guia')
  assert.equal(first.status, 200, (await first.text()) + log())
  const html = (await (await fetch(base + '/docs/guia')).text()).replace(/<style[\s\S]*?<\/style>/g, '').replaceAll('<!--sep-->', '')
  assert.match(html, /<h1[^>]*>Guia: rápido<\/h1>/)
  assert.match(html, /<title>Guia: rápido<\/title>/)
  assert.match(html, /Texto com <code>código<\/code> e 42\./)
  assert.match(html, /aria-current="page"[^>]*>Guia: rápido|<a[^>]*href="\/docs\/guia"[^>]*aria-current="page"/)
  assert.match(html, /id="uso-proprio"/)
  assert.match(html, /<strong>incluído<\/strong>/)
  assert(!html.includes('outra'), 'only the region')
  assert.match(html, /--shiki-light/)
  assert.match(html, /<table>/)
  assert.match(html, /<img(?=[^>]*alt="Uma tela")(?=[^>]*width="900")(?=[^>]*height="300")[^>]*srcset="[^"]*_media/i)
  const part = await (await fetch(base + '/docs/partes/um')).text()
  assert.match(part, /<img(?=[^>]*alt="Fora")(?=[^>]*title="O título")(?=[^>]*width="200")[^>]*fora\.png/i)
  const browser = await launchBrowser()
  try {
    const context = await browser.newContext({ viewport: { width: 1400, height: 900 }, permissions: ['clipboard-read', 'clipboard-write'] })
    const page = await context.newPage()
    const errors = []
    page.on('console', (message) => message.type() === 'error' && !/favicon/.test(message.location().url) && errors.push(message.text()))
    page.on('pageerror', (error) => errors.push(String(error)))
    const ready = () => page.waitForFunction(() => performance.getEntriesByName('tessurix:boot').length)
    await page.goto(base + '/docs')
    await ready()
    await page.evaluate(() => (window.same = true))
    await page.locator('.td-body a', { hasText: 'guia' }).first().click()
    await page.waitForURL('**/docs/guia')
    await page.locator('h1', { hasText: 'Guia: rápido' }).waitFor()
    assert(dev || (await page.evaluate(() => window.same)), 'the same document')
    await page.waitForFunction(() => document.querySelector('.td-side-link[aria-current]')?.textContent === 'Guia: rápido')
    if (process.env.SHOT) await page.screenshot({ path: process.env.SHOT + name + '.png', fullPage: true })
    // The headings: the hidden one is out of the list.
    assert.deepEqual(await page.locator('.td-toc [data-td-toc]').allTextContents(), ['Instalar', 'Usar', 'Detalhe'])
    await page.locator('.td-toc a[data-active]').first().waitFor()
    // npm in tabs, and the choice goes to the storage.
    const npm = page.locator('.td-code-tabs').first()
    assert.equal(await npm.locator('pre:visible').textContent(), 'npm i pacote')
    await npm.getByRole('tab', { name: 'pnpm' }).click()
    assert.equal(await npm.locator('pre:visible').textContent(), 'pnpm add pacote')
    await page.locator('.td-code-tabs').nth(1).getByRole('tab', { name: 'Dois' }).click()
    assert.equal(await page.locator('.td-code-tabs').nth(1).locator('pre:visible').textContent(), 'dois()')
    // The code, its marks and the copy.
    const code = page.locator('.td-code', { hasText: 'src/a.ts' })
    assert.equal(await code.locator('.line').count(), 3)
    assert.equal(await code.locator('.highlighted').count(), 1)
    assert.equal(await code.locator('.highlighted-word').textContent(), 'segredo')
    assert.equal(await code.locator('.diff.add').count(), 1)
    await code.getByRole('button').click()
    await code.locator('[data-done]').waitFor()
    // Windows keeps its own line ends.
    assert.equal((await page.evaluate(() => navigator.clipboard.readText())).replaceAll('\r\n', '\n'), "const segredo = 1\nconst c = '<b>'")
    // The components.
    const tabs = page.locator('.td-tabs', { hasText: 'Linux' }).last()
    assert(await tabs.getByText('No Linux').isVisible())
    await tabs.getByRole('tab', { name: 'Linux' }).focus()
    await page.keyboard.press('ArrowRight')
    assert(await tabs.getByText('No Mac').isVisible())
    assert(!(await tabs.getByText('No Linux').isVisible()))
    await page.locator('summary', { hasText: 'Primeira' }).click()
    await page.getByText('Resposta um').waitFor()
    await page.locator('summary', { hasText: 'Segunda' }).click()
    await page.getByText('Resposta dois').waitFor()
    await page.getByText('Resposta um').waitFor({ state: 'hidden' })
    assert.equal(await page.locator('.td-callout[data-type=warn]').count(), 1)
    assert.match(await page.locator('.td-callout[data-type=info]').textContent(), /Atenção\s*Um aviso forte/)
    // The search.
    await page.keyboard.press('Control+k')
    const dialog = page.locator('dialog.td-search')
    await dialog.getByRole('combobox').fill('pedido')
    await dialog.getByRole('option').first().waitFor()
    assert.match(await dialog.getByRole('option').first().textContent(), /Rotas/)
    assert.equal(await dialog.locator('mark').first().textContent(), 'pedido')
    await page.keyboard.press('ArrowDown')
    await page.keyboard.press('Enter')
    await page.waitForURL('**/docs/api/rotas#pedir')
    // Another part has its own menu.
    await page.locator('.td-side-link[aria-current]', { hasText: 'Rotas' }).waitFor()
    assert.deepEqual(await page.locator('.td-side-list:visible .td-side-link').allTextContents(), ['Visão', 'Rotas'])
    assert.equal(await page.locator('[data-td-part-name]').textContent(), 'API')
    await page.keyboard.press('/')
    await dialog.getByRole('combobox').fill('zzzzzz')
    await dialog.locator('.td-none').waitFor()
    await page.keyboard.press('Escape')
    // The theme stays after a new visit.
    const theme = () => page.evaluate(() => document.documentElement.className)
    assert.match(await theme(), /light/)
    await page.locator('.td-sidebar .td-theme').click()
    assert.match(await theme(), /dark/)
    await page.goto(base + '/docs/guia#primeira')
    assert.match(await theme(), /dark/)
    await ready()
    assert(await page.getByText('Resposta um').isVisible(), 'the address opens what is closed')
    assert.equal(await page.locator('.td-code-tabs').first().locator('pre:visible').textContent(), 'pnpm add pacote')
    if (process.env.SHOT) await page.screenshot({ path: process.env.SHOT + name + '-dark.png' })
    // A small screen.
    await page.setViewportSize({ width: 390, height: 800 })
    assert(!(await page.locator('.td-sidebar').isVisible()))
    await page.locator('.td-bar').getByRole('button', { name: 'Menu' }).click()
    await page.locator('.td-sidebar').waitFor()
    if (process.env.SHOT) await page.screenshot({ path: process.env.SHOT + name + '-small.png' })
    await page.locator('.td-side-link', { hasText: 'Início' }).click()
    await page.waitForURL('**/docs')
    await page.locator('.td-sidebar').waitFor({ state: 'hidden' })
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true, 'nothing leaves the screen')
    await page.goto(base + '/')
    await page.getByRole('heading', { name: 'Casa' }).waitFor()
    assert.deepEqual(errors, [])
    await context.close()
    // Without scripts the menu, the lists and the first tab still work.
    const still = await browser.newContext({ javaScriptEnabled: false, viewport: { width: 1400, height: 900 } })
    const quiet = await still.newPage()
    await quiet.goto(base + '/docs/guia')
    assert.equal(await quiet.locator('.td-code-tabs').first().locator('pre:visible').textContent(), 'npm i pacote')
    await quiet.locator('summary', { hasText: 'Primeira' }).click()
    await quiet.getByText('Resposta um').waitFor()
    await still.close()
  } finally {
    await browser.close()
  }
}
const setup = async (root) => {
  const pkg = JSON.parse(await readFile(join(root, 'package.json'), 'utf8'))
  await writeFile(join(root, 'package.json'), JSON.stringify({ ...pkg, tessurix: { mdx: { docs: true, remarkPlugins: ['remark-gfm'] } } }))
}
{
  const { app: root, build, serve, remove } = await installedApp('docs', versions)
  try {
    await rm(join(root, 'src/pages/index.tsx'))
    await write(root, { ...content, ...tessurix })
    await setup(root)
    const { status, stdout, stderr } = build()
    assert.equal(status, 0, stdout + stderr)
    await serve('start', async (base, log) => {
      await check(base, 'tessurix', log)
      assert.match(await (await fetch(base + '/llms.txt')).text(), /- \[Guia: rápido\]\(\/docs\/guia\): Os primeiros passos/)
      assert.equal((await fetch(base + '/docs/nada')).status, 404)
    })
    await serve('dev', async (base, log) => {
      await check(base, 'dev', log, { dev: true })
      const waits = async (path, found) => {
        for (let n = 0; !(await (await fetch(base + path)).text()).includes(found); n++) {
          assert(n < 100, found + '\n' + log().slice(-1500))
          await new Promise((done) => setTimeout(done, 200))
        }
      }
      // A text that changes, and one that appears, with its place in the menu.
      await write(root, { 'content/docs/partes/um.mdx': '---\ntitle: Parte nova\n---\n\nOutro texto.\n' })
      await waits('/docs/partes/um', 'Outro texto.')
      await write(root, { 'content/docs/partes/dois.mdx': '---\ntitle: Parte dois\n---\n\nChegou.\n' })
      await waits('/docs/guia', 'Parte dois')
      await waits('/docs/partes/dois', 'Chegou.')
    })
    // Two languages, an address before all of them, and the search in the browser.
    const text = (title, body) => `---\ntitle: ${title}\n---\n\n## ${body}\n\n[Guia](./guia.mdx)\n`
    await rm(join(root, 'content'), { recursive: true })
    await rm(join(root, 'src/pages'), { recursive: true })
    await write(root, {
      'content/docs/index.mdx': text('Início', 'Bem-vindo'),
      'content/docs/index.en.mdx': text('Start', 'Welcome'),
      'content/docs/guia.mdx': text('Guia', 'Instalação'),
      'content/docs/guia.en.mdx': text('Guide', 'Installation'),
      'src/lib/docs.ts': `import { createDocs, createSearch, english, portuguese } from '@tessurix/runtime/docs'
export const docs = createDocs({
  files: import.meta.glob('../../content/docs/**/*.mdx', { eager: true }),
  i18n: { languages: ['pt', 'en'], defaultLanguage: 'pt', hideLocale: 'default-locale', names: { pt: 'Português', en: 'English' } },
  labels: { pt: portuguese, en: english },
})
export const search = createSearch(docs)
`,
      'src/pages/_routes.server.ts': `export const basePath = '/loja'
export const i18n = { locales: ['pt', 'en'], defaultLocale: 'pt', param: 'lang' }
`,
      'src/pages/_layout.server.tsx': tessurix['src/pages/_layout.server.tsx'].replace('<RootProvider>', "<RootProvider search={{ options: { type: 'static', api: '/api/busca' } }}>"),
      'src/pages/_instrumentation.client.ts': tessurix['src/pages/_instrumentation.client.ts'],
      'src/pages/api/busca.server.ts': "import { search } from '../../lib/docs.js'\nexport const GET = search.staticGET\n",
      'src/pages/[lang]/docs/_layout.server.tsx': `import { h, type LayoutProps } from '@tessurix/runtime'
import { DocsLayout } from '@tessurix/runtime/docs-ui'
import { docs } from '../../../lib/docs.js'
export default function Layout({ children, params }: LayoutProps<{ lang: string }>) { return <DocsLayout tree={docs.getPageTree(params.lang)} nav={{ title: 'Manual' }}>{children}</DocsLayout> }
`,
      'src/pages/[lang]/docs/[[...slug]].server.tsx': `import { h, notFound, type ServerProps } from '@tessurix/runtime'
import { createRelativeLink, docsComponents, DocsBody, DocsPage, DocsTitle } from '@tessurix/runtime/docs-ui'
import { docs } from '../../../lib/docs.js'
export const staticParams = () => docs.generateParams()
export default function Page({ params: { lang, slug } }: ServerProps<{ lang: string; slug?: string[] }>) {
  const page = docs.getPage(slug, lang)
  if (!page) notFound()
  const { body: Text, toc, title } = page.data
  return <DocsPage toc={toc}><DocsTitle>{title}</DocsTitle><DocsBody><Text components={{ ...docsComponents, a: createRelativeLink(docs, page) }} /></DocsBody></DocsPage>
}
`,
    })
    const again = build()
    assert.equal(again.status, 0, again.stdout + again.stderr)
    await serve('start', async (base) => {
      const browser = await launchBrowser()
      try {
        const page = await browser.newPage({ viewport: { width: 1400, height: 900 }, locale: 'pt-BR' })
        const errors = []
        page.on('console', (message) => message.type() === 'error' && !/favicon/.test(message.location().url) && errors.push(message.text() + message.location().url))
        page.on('pageerror', (error) => errors.push(String(error)))
        await page.goto(base + '/loja/en/docs')
        await page.waitForFunction(() => performance.getEntriesByName('tessurix:boot').length)
        assert.deepEqual(await page.locator('.td-side-link').allTextContents(), ['Start', 'Guide'])
        await page.locator('.td-toc-title', { hasText: 'On this page' }).waitFor()
        await page.locator('.td-body a', { hasText: 'Guia' }).click()
        await page.waitForURL('**/loja/en/docs/guia')
        await page.locator('.td-side-link[aria-current]', { hasText: 'Guide' }).waitFor()
        // The search downloads all once, and only shows this language.
        await page.keyboard.press('Control+k')
        await page.getByRole('combobox').fill('insta')
        await page.getByRole('option', { name: 'Installation' }).waitFor()
        assert.equal(await page.getByRole('option', { name: 'Instalação' }).count(), 0)
        await page.getByRole('option', { name: 'Installation' }).click()
        await page.waitForURL('**/loja/en/docs/guia#installation')
        if (process.env.SHOT) await page.screenshot({ path: process.env.SHOT + 'i18n.png' })
        await page.locator('.td-sidebar').getByLabel('Language').click()
        await page.getByRole('link', { name: 'Português' }).click()
        await page.locator('h1', { hasText: 'Guia' }).waitFor()
        assert.equal(await page.evaluate(() => document.documentElement.lang), 'pt')
        await page.locator('.td-toc-title', { hasText: 'Nesta página' }).waitFor()
        assert.deepEqual(errors, [])
      } finally {
        await browser.close()
      }
    })
  } finally {
    await remove()
  }
}
console.log('docs: the screens of Tessurix')

// A project of Fumadocs, converted.
const fumadocs = {
  'package.json': JSON.stringify({ name: 'manual', dependencies: { next: '16.5.3', react: '^19', 'react-dom': '^19', 'fumadocs-core': '17.0.7', 'fumadocs-ui': '17.0.7', 'fumadocs-mdx': '16.1.7', 'lucide-react': '^1', zod: '^4' } }),
  'tsconfig.json': JSON.stringify({ compilerOptions: { paths: { '@/*': ['./*'], 'fumadocs-mdx:collections/*': ['.source/*'] } } }),
  'next.config.mjs': `import { createMDX } from 'fumadocs-mdx/next'
const withMDX = createMDX()
export default withMDX({
  reactStrictMode: true,
  async rewrites() {
    return [{ source: '/docs/:path*.md', destination: '/llms.mdx/docs/:path*.md' }]
  },
})
`,
  'source.config.ts': `import { defineConfig, defineDocs } from 'fumadocs-mdx/config'
import { metaSchema, pageSchema } from 'fumadocs-core/source/schema'
import { z } from 'zod'
export const docs = defineDocs({
  dir: 'content/docs',
  docs: { schema: pageSchema.extend({ nivel: z.number().default(1) }), postprocess: { includeProcessedMarkdown: true } },
  meta: { schema: metaSchema },
})
export default defineConfig({ mdxOptions: { rehypeCodeOptions: { themes: { light: 'github-light', dark: 'github-dark' } } } })
`,
  'lib/source.ts': `import { docs } from 'fumadocs-mdx:collections/server'
import { type InferPageType, loader } from 'fumadocs-core/source'
import { lucideIconsPlugin } from 'fumadocs-core/source/lucide-icons'
export const source = loader({ baseUrl: '/docs', source: docs.toFumadocsSource(), plugins: [lucideIconsPlugin()] })
export function getPageImage(page: InferPageType<typeof source>) {
  const segments = [...page.slugs, 'image.png']
  return { segments, url: '/og/docs/' + segments.join('/') }
}
export async function getLLMText(page: InferPageType<typeof source>) {
  const processed = await page.data.getText('processed')
  return '# ' + page.data.title + '\\n\\n' + processed
}
`,
  'lib/layout.shared.tsx': `import type { BaseLayoutProps } from 'fumadocs-ui/layouts/shared'
export function baseOptions(): BaseLayoutProps {
  return { nav: { title: <b>Manual</b> }, links: [{ text: 'Docs', url: '/docs', active: 'nested-url' }] }
}
`,
  'components/mdx.tsx': `import defaultMdxComponents from 'fumadocs-ui/mdx'
import * as TabsComponents from 'fumadocs-ui/components/tabs'
import { Step, Steps } from 'fumadocs-ui/components/steps'
import type { MDXComponents } from 'mdx/types'
import { Painel } from './painel'
export function getMDXComponents(components?: MDXComponents): MDXComponents {
  return { ...defaultMdxComponents, ...TabsComponents, Step, Steps, Painel, ...components }
}
`,
  'components/painel.tsx': `'use client'
import { useState } from 'react'
import { Tab, Tabs } from 'fumadocs-ui/components/tabs'
import { Callout } from 'fumadocs-ui/components/callout'
export function Painel() {
  const [vezes, setVezes] = useState(0)
  return (
    <div id="painel">
      <button type="button" onClick={() => setVezes(vezes + 1)}>Vezes: {vezes}</button>
      <Tabs items={['Um', 'Dois']}><Tab value="Um">Primeira</Tab><Tab value="Dois">Segunda {vezes}</Tab></Tabs>
      <Callout title="React" type="warn">Aviso</Callout>
    </div>
  )
}
`,
  'app/global.css': "@import 'tailwindcss';\n@import 'fumadocs-ui/css/neutral.css';\n@import 'fumadocs-ui/css/preset.css';\n",
  'app/layout.tsx': `import { RootProvider } from 'fumadocs-ui/provider/next'
import './global.css'
import type { ReactNode } from 'react'
export default function Layout({ children }: { children: ReactNode }) {
  return <html lang="en" suppressHydrationWarning><body className="flex flex-col min-h-screen"><RootProvider>{children}</RootProvider></body></html>
}
`,
  'app/(home)/layout.tsx': `import { HomeLayout } from 'fumadocs-ui/layouts/home'
import { baseOptions } from '@/lib/layout.shared'
export default function Layout({ children }: LayoutProps<'/'>) { return <HomeLayout {...baseOptions()}>{children}</HomeLayout> }
`,
  'app/(home)/page.tsx': `import Link from 'next/link'
export default function Home() { return <div className="flex flex-col flex-1 justify-center border-b"><h1>Home</h1><Link href="/docs">Docs</Link></div> }
`,
  'app/docs/layout.tsx': `import { DocsLayout } from 'fumadocs-ui/layouts/docs'
import { source } from '@/lib/source'
import { baseOptions } from '@/lib/layout.shared'
export default function Layout({ children }: LayoutProps<'/docs'>) {
  return <DocsLayout tree={source.pageTree} {...baseOptions()}>{children}</DocsLayout>
}
`,
  'app/docs/[[...slug]]/page.tsx': `import { getPageImage, source } from '@/lib/source'
import { DocsBody, DocsDescription, DocsPage, DocsTitle } from 'fumadocs-ui/layouts/docs/page'
import { notFound } from 'next/navigation'
import { getMDXComponents } from '@/components/mdx'
import type { Metadata } from 'next'
import { createRelativeLink } from 'fumadocs-ui/mdx'
export default async function Page(props: PageProps<'/docs/[[...slug]]'>) {
  const params = await props.params
  const page = source.getPage(params.slug)
  if (!page) notFound()
  const MDX = page.data.body
  return (
    <DocsPage toc={page.data.toc} full={page.data.full}>
      <DocsTitle>{page.data.title}</DocsTitle>
      <DocsDescription>{page.data.description}</DocsDescription>
      <p id="nivel">Nível {page.data.nivel}</p>
      <DocsBody><MDX components={getMDXComponents({ a: createRelativeLink(source, page) })} /></DocsBody>
    </DocsPage>
  )
}
export async function generateStaticParams() { return source.generateParams() }
export async function generateMetadata(props: PageProps<'/docs/[[...slug]]'>): Promise<Metadata> {
  const page = source.getPage((await props.params).slug)
  if (!page) notFound()
  return { title: page.data.title, description: page.data.description, openGraph: { images: getPageImage(page).url } }
}
`,
  'app/api/search/route.ts': `import { source } from '@/lib/source'
import { createFromSource } from 'fumadocs-core/search/server'
export const { GET } = createFromSource(source, { language: 'english' })
`,
  'app/og/docs/[...slug]/route.tsx': `import { getPageImage, source } from '@/lib/source'
import { notFound } from 'next/navigation'
import { generate as DefaultImage } from 'fumadocs-ui/og'
import { ImageResponse } from 'next/og'
export const revalidate = false
export async function GET(_req: Request, { params }: RouteContext<'/og/docs/[...slug]'>) {
  const { slug } = await params
  const page = source.getPage(slug.slice(0, -1))
  if (!page) notFound()
  return new ImageResponse(<DefaultImage title={page.data.title} description={page.data.description} site="Manual" />, { width: 1200, height: 630 })
}
export function generateStaticParams() { return source.getPages().map((page) => ({ slug: getPageImage(page).segments })) }
`,
  'app/llms.mdx/docs/[[...slug]]/route.ts': `import { getLLMText, source } from '@/lib/source'
import { notFound } from 'next/navigation'
export const revalidate = false
export async function GET(_req: Request, { params }: RouteContext<'/llms.mdx/docs/[[...slug]]'>) {
  const { slug } = await params
  const page = source.getPage(slug?.map((part) => part.replace(/\\.md$/, '')))
  if (!page) notFound()
  return new Response(await getLLMText(page), { headers: { 'Content-Type': 'text/markdown' } })
}
export function generateStaticParams() { return source.generateParams() }
`,
  'app/llms-full.txt/route.ts': `import { getLLMText, source } from '@/lib/source'
export const revalidate = false
export async function GET() { return new Response((await Promise.all(source.getPages().map(getLLMText))).join('\\n\\n')) }
`,
  'content/docs/meta.json': JSON.stringify({ title: 'Manual', pages: ['index', 'guia'] }),
  'content/docs/index.mdx': '---\ntitle: Start\nicon: BookOpen\n---\n\nSee the [guide](./guia.mdx).\n\n<Painel />\n',
  'content/docs/guia.mdx': `---
title: Guide
description: The steps
nivel: 3
---

import { Accordion, Accordions } from 'fumadocs-ui/components/accordion'

## Install

<Tabs items={['A', 'B']}>
  <Tab value="A">First</Tab>
  <Tab value="B">Second</Tab>
</Tabs>

<Accordions><Accordion title="Why">Because</Accordion></Accordions>

\`\`\`ts
const a = 1
\`\`\`
`,
}
{
  const { app: root, root: outer, build, serve, remove } = await installedApp('docs-next', { ...versions, '@tessurix/react': '', react: '^19', 'react-dom': '^19', '@types/react': '^19', '@types/react-dom': '^19', lucide: '^1', zod: '^4' })
  try {
    await write(join(outer, 'next'), fumadocs)
    const result = writeMigration(join(outer, 'next'), root, { force: true })
    assert.deepEqual(result.review.map(({ file, kind, text }) => [file, kind, text]), [])
    const pkg = JSON.parse(await readFile(join(root, 'package.json'), 'utf8'))
    assert(!Object.keys({ ...pkg.dependencies, ...pkg.devDependencies }).some((name) => /fumadocs|lucide-react/.test(name)))
    assert.deepEqual(pkg.tessurix.mdx, { docs: { themes: { light: 'github-light', dark: 'github-dark' } }, remarkPlugins: ['remark-gfm'] })
    const { status, stdout, stderr } = build()
    assert.equal(status, 0, stdout + stderr)
    await serve('start', async (base) => {
      const get = async (path) => (await fetch(base + path)).text()
      const guide = await get('/docs/guia')
      if (process.env.SHOT) await writeFile(process.env.SHOT + 'guia.html', guide)
      assert.match(guide, /<p id="nivel">Nível (<!--sep-->)?3/)
      assert.match(guide, /<summary[^>]*>.*Why/)
      assert.match(await get('/docs'), /<svg viewBox="0 0 24 24"[^>]*>(?:(?!<\/svg>).)*<\/svg>Start/)
      assert.match(await get('/docs'), /Nível (<!--sep-->)?1/)
      assert.match(await get('/docs/guia.md'), /^# Guide\n\nimport/)
      assert.match(await get('/llms-full.txt'), /# Start\n/)
      assert.equal((await (await fetch(base + '/api/search?query=install')).json())[1].url, '/docs/guia#install')
      const picture = await fetch(base + '/og/docs/guia/image.png')
      assert.equal(picture.headers.get('content-type'), 'image/png')
      if (process.env.SHOT) await writeFile(process.env.SHOT + 'og.png', Buffer.from(await picture.arrayBuffer()))
      const browser = await launchBrowser()
      try {
        const page = await browser.newPage({ viewport: { width: 1400, height: 900 } })
        const errors = []
        page.on('console', (message) => message.type() === 'error' && !/favicon/.test(message.location().url) && errors.push(message.text()))
        page.on('pageerror', (error) => errors.push(String(error)))
        await page.goto(base)
        await page.getByRole('button', { name: 'Search' }).first().waitFor()
        // The page fills the window, as the <body> of the project asks.
        const { y } = await page.getByRole('heading', { name: 'Home' }).boundingBox()
        assert(y > 300 && y < 600, 'home at ' + y)
        await page.goto(base + '/docs')
        const panel = page.locator('#painel')
        await panel.getByRole('button', { name: 'Vezes: 0' }).click()
        await panel.getByRole('button', { name: 'Vezes: 1' }).waitFor()
        await panel.getByRole('tab', { name: 'Dois' }).click()
        await panel.getByText('Segunda 1').waitFor()
        await panel.getByRole('button', { name: 'Vezes: 1' }).click()
        // The choice of the reader is not lost when React draws again.
        await panel.getByText('Segunda 2').waitFor()
        assert(!(await panel.getByText('Primeira').isVisible()))
        if (process.env.SHOT) await page.screenshot({ path: process.env.SHOT + 'next.png' })
        await page.keyboard.press('Control+k')
        await page.getByRole('combobox').fill('install')
        await page.getByRole('option').first().click()
        await page.locator('h1', { hasText: 'Guide' }).waitFor()
        await page.getByRole('tab', { name: 'B' }).click()
        await page.getByText('Second').waitFor()
        assert.deepEqual(errors, [])
      } finally {
        await browser.close()
      }
    })
  } finally {
    await remove()
  }
}
console.log('docs: a project of Fumadocs')
{
  // The same one in two languages, as its guide says.
  const moved = Object.fromEntries(Object.entries(fumadocs).filter(([name]) => !/^(app\/(og|llms)|content\/docs\/meta)/.test(name)).map(([name, value]) => [/^app\/(?!api|global)/.test(name) ? name.replace('app/', 'app/[lang]/') : name, value]))
  const files = {
    ...moved,
    'lib/i18n.ts': `import { defineI18n } from 'fumadocs-core/i18n'
export const i18n = defineI18n({ defaultLanguage: 'en', languages: ['en', 'pt'], hideLocale: 'default-locale' })
`,
    'proxy.ts': `import { createI18nMiddleware } from 'fumadocs-core/i18n/middleware'
import { i18n } from '@/lib/i18n'
export default createI18nMiddleware(i18n)
export const config = { matcher: ['/((?!api|_next/static|_next/image|favicon.ico).*)'] }
`,
    'lib/source.ts': fumadocs['lib/source.ts'].replace("baseUrl: '/docs',", "i18n, baseUrl: '/docs',").replace(/export function getPageImage[\s\S]*/, '') + "import { i18n } from './i18n'\n",
    'lib/layout.shared.tsx': `import type { BaseLayoutProps } from 'fumadocs-ui/layouts/shared'
import { uiTranslations } from 'fumadocs-ui/i18n'
import { i18n } from '@/lib/i18n'
export const translations = i18n.translations().extend(uiTranslations()).add({
  en: { displayName: 'English' },
  pt: { displayName: 'Português', 'Search(search trigger)': 'Procurar', 'On this page(table of contents)': 'Nesta página' },
})
export function baseOptions(_locale: string): BaseLayoutProps { return { nav: { title: 'Manual' } } }
`,
    'app/[lang]/layout.tsx': fumadocs['app/layout.tsx'].replace('./global.css', '../global.css').replace("import type { ReactNode } from 'react'", "import type { ReactNode } from 'react'\nimport { i18nProvider } from 'fumadocs-ui/i18n'\nimport { translations } from '@/lib/layout.shared'").replace('function Layout({ children }: { children: ReactNode }) {', "async function Layout({ params, children }: { params: Promise<{ lang: string }>; children: ReactNode }) {\n  const { lang } = await params").replace('lang="en"', 'lang={lang}').replace('<RootProvider>', '<RootProvider i18n={i18nProvider(translations, lang)}>'),
    'app/[lang]/docs/layout.tsx': `import { DocsLayout } from 'fumadocs-ui/layouts/docs'
import { source } from '@/lib/source'
import { baseOptions } from '@/lib/layout.shared'
export default async function Layout({ params, children }: LayoutProps<'/[lang]/docs'>) {
  const { lang } = await params
  return <DocsLayout tree={source.pageTree[lang]} {...baseOptions(lang)}>{children}</DocsLayout>
}
`,
    'app/[lang]/(home)/layout.tsx': fumadocs['app/(home)/layout.tsx'].replace("function Layout({ children }: LayoutProps<'/'>) {", "async function Layout({ params, children }: LayoutProps<'/[lang]'>) { const { lang } = await params;").replace('baseOptions()', 'baseOptions(lang)'),
    'app/[lang]/docs/[[...slug]]/page.tsx': fumadocs['app/docs/[[...slug]]/page.tsx'].replaceAll("'/docs/[[...slug]]'", "'/[lang]/docs/[[...slug]]'").replace('getPage(params.slug)', 'getPage(params.slug, params.lang)').replace(/export async function generateMetadata[\s\S]*/, '').replace('getPageImage, ', ''),
    'content/docs/index.pt.mdx': '---\ntitle: Início\n---\n\n## Olá\n\nVeja o [guia](./guia.mdx).\n',
  }
  const { app: root, root: outer, build, serve, remove } = await installedApp('docs-lang', { ...versions, '@tessurix/react': '', react: '^19', 'react-dom': '^19', '@types/react': '^19', '@types/react-dom': '^19', lucide: '^1', zod: '^4' })
  try {
    await write(join(outer, 'next'), files)
    const result = writeMigration(join(outer, 'next'), root, { force: true })
    assert.deepEqual(result.review.map(({ file, kind, text }) => [file, kind, text]), [])
    assert(!existsSync(join(root, 'src/pages/_middleware.server.ts')), 'the site chooses the language')
    const { status, stdout, stderr } = build()
    assert.equal(status, 0, stdout + stderr)
    await serve('start', async (base) => {
      const get = async (path) => (await (await fetch(base + path)).text()).replace(/<style[\s\S]*?<\/style>/g, '')
      const [first, other] = [await get('/docs'), await get('/pt/docs')]
      assert.match(first, /<html[^>]*lang="en"/)
      assert.match(first, />Start<\/h1>/)
      assert.match(first, />Search</)
      assert.match(other, /<html[^>]*lang="pt"/)
      assert.match(other, />Início<\/h1>/)
      assert.match(other, /Procurar</)
      assert.match(other, /Nesta página/)
      assert.match(other, /href="\/pt\/docs\/guia"/)
      assert.match(other, />Português</)
      // A text that only exists in the first language.
      assert.match(await get('/pt/docs/guia'), />Guide<\/h1>/)
      const found = await (await fetch(base + '/api/search?query=ola&locale=pt')).json()
      assert.equal(found[0].url, '/pt/docs')
    })
  } finally {
    await remove()
  }
}
console.log('docs: a project of Fumadocs in two languages')
