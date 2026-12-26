// postcss.config, the plugins of Babel, the browsers of browserslist and moduleSuffixes, also in a project converted from Next.js.
import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { mkdir, mkdtemp, readdir, readFile, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { babelStep, browserTargets, postcssSteps } from './ssr/build-config.mjs'
import { installedApp, launchBrowser } from './tools/installed-app.mjs'

const write = async (root, files) => {
  for (const [path, text] of Object.entries(files)) {
    await mkdir(dirname(join(root, path)), { recursive: true })
    await writeFile(join(root, path), text)
  }
}
{
  const root = await mkdtemp(join(tmpdir(), 'tessurix-config-'))
  const usual = await browserTargets('.')
  assert.deepEqual(usual, { target: ['chrome111', 'edge111', 'firefox111', 'safari16.4'], own: false })
  const targets = async (browserslist) => {
    await write(root, { 'package.json': JSON.stringify({ browserslist }) })
    return (await browserTargets(root)).target
  }
  assert.deepEqual(await targets(['Chrome >= 100', 'ios_saf 15.4', 'and_chr 98']), ['chrome98', 'ios15.4'])
  assert.deepEqual(await targets(['chrome 60']), ['chrome89'])
  assert.deepEqual(await targets({ production: 'firefox >= 90', development: 'chrome 120' }), ['firefox90'])
  await assert.rejects(targets(['> 1%']), /browserslist precisa do pacote browserslist/)
  await write(root, { 'package.json': '{}', '.browserslistrc': '# ours\nsafari >= 15\nedge 100 # old\n' })
  assert.deepEqual((await browserTargets(root)).target, ['safari15', 'edge100'])
  // What the build already does needs no package.
  for (const plugins of ["['@tailwindcss/postcss']", "{ tailwindcss: {}, autoprefixer: false }", "['postcss-import', ['tailwindcss', {}]]"]) {
    await write(root, { 'postcss.config.cjs': 'module.exports = { plugins: ' + plugins + ' }' })
    assert.equal(await postcssSteps(root), undefined)
    await rm(join(root, 'postcss.config.cjs'))
  }
  await write(root, { 'package.json': '{"postcss":{"plugins":["falta"]}}' })
  await assert.rejects(postcssSteps(root), /precisa do pacote falta/)
  await write(root, { 'package.json': '{}', '.babelrc': '{"presets":["next/babel",["@babel/preset-env",{}]]}' })
  assert.equal(await babelStep(root), undefined)
  await rm(root, { recursive: true, force: true })
}

const shared = {
  'postcss.config.mjs': `const marca = (nome) => ({ postcssPlugin: 'marca-' + nome, Declaration(item) { if (item.prop === '--' + nome) item.value = '"passou"' } })
export default { plugins: ['postcss-simple-vars', marca('antes'), '@tailwindcss/postcss', marca('depois')] }
`,
  'babel.config.js': `module.exports = { presets: ['next/babel'], plugins: ['./babel/troca.cjs', ['transform-define', { __VERSAO__: 'v7' }]] }`.replace('module.exports =', 'export default'),
  'babel/troca.cjs': "module.exports = ({ types }) => ({ visitor: { ReferencedIdentifier(path) { if (path.node.name === '__ARQUIVO__') path.replaceWith(types.stringLiteral(this.filename.replaceAll('\\\\\\\\', '/').split('/').slice(-2).join('/'))) } } })\n",
}
const css = "$cor: rgb(1, 2, 3);\n.global-cor { color: $cor; --antes: \"nada\"; --depois: \"nada\"; }\n"
const moduleCss = '$lado: 7px;\n.caixa { padding: $lado; & b { color: rgb(4, 5, 6); } }\n'
const deps = { '@tessurix/react': '', react: '19.2.0', 'react-dom': '19.2.0', '@types/react': '19.2.0', '@types/react-dom': '19.2.0', postcss: '^8.5.0', 'postcss-simple-vars': '^7.0.1', '@babel/core': '^7.29.0', 'babel-plugin-transform-define': '^2.1.4', browserslist: '^4.28.0' }
const { app, root, put, cli, build, serve, remove } = await installedApp('configs', deps)
const browser = await launchBrowser()
const visit = async (url) => {
  const page = await browser.newPage()
  const errors = []
  const scripts = []
  page.on('pageerror', (error) => errors.push(error.message))
  page.on('response', async (response) => {
    if (/\.js$/.test(new URL(response.url()).pathname)) scripts.push(await response.text().catch(() => ''))
  })
  await page.goto(url)
  await page.waitForFunction(() => document.querySelector('#cliente')?.textContent)
  const style = (id, name) => page.$eval(id, (el, name) => getComputedStyle(el).getPropertyValue(name), name)
  assert.equal(await style('#servidor', 'color'), 'rgb(1, 2, 3)')
  assert.equal(await style('#servidor', '--antes'), '"passou"')
  assert.equal(await style('#servidor', '--depois'), '"passou"')
  assert.equal(await style('#servidor', 'display'), 'flex')
  assert.equal(await style('#caixa', 'padding-top'), '7px')
  assert.equal(await style('#caixa b', 'color'), 'rgb(4, 5, 6)')
  const [server, client] = [await page.textContent('#servidor'), await page.textContent('#cliente')]
  assert.match(server, /^v7 \w[\w./]*\/[\w.]+\.ts web$/)
  assert.equal(client, server)
  // chrome 92 knows ??= and not static blocks.
  assert(scripts.some((text) => text.includes('valor-antigo')))
  assert.doesNotMatch(scripts.find((text) => text.includes('valor-antigo')), /static\s*\{/)
  assert.deepEqual(errors, [])
  await page.close()
}
const check = async () => {
  const made = build()
  assert.equal(made.status, 0, made.stdout + made.stderr)
  await serve('start', visit)
  await serve('dev', visit)
}
const empty = async () => {
  for (const path of await readdir(join(app, 'src'))) if (path !== 'tessurix.d.ts') await rm(join(app, 'src', path), { recursive: true })
}
const lib = {
  'lib/versao.ts': `import { alvo } from './alvo'
class Antigo { static valor: string; static { this.valor = 'valor-antigo' } }
export const antigo = (): string => Antigo.valor
export const versao = [__VERSAO__, __ARQUIVO__, alvo].join(' ')
`,
  'lib/nomes.d.ts': 'declare const __VERSAO__: string\ndeclare const __ARQUIVO__: string\n',
  'lib/alvo.ts': "export const alvo = 'comum'\n",
  'lib/alvo.web.ts': "export const alvo = 'web'\n",
}
try {
  const next = join(root, 'next')
  await write(next, {
    ...shared,
    ...lib,
    'package.json': JSON.stringify({ browserslist: ['chrome >= 92', 'safari >= 15'], dependencies: { next: '16.5.3', ...Object.fromEntries(Object.entries(deps).filter(([name]) => name !== '@tessurix/react')), tailwindcss: '^4', '@tailwindcss/postcss': '^4' } }),
    'next.config.ts': "export default { turbopack: { resolveExtensions: ['.web.tsx', '.web.ts', '.tsx', '.ts', '.js'] } }\n",
    'app/globals.css': "@import 'tailwindcss';\n" + css,
    'app/caixa.module.css': moduleCss,
    'app/layout.tsx': "import './globals.css'\nexport default function Layout({ children }: { children: React.ReactNode }) { return <html lang=\"pt\"><body>{children}</body></html> }",
    'app/page.tsx': `import { versao } from '../lib/versao'
import Cliente from './cliente'
import styles from './caixa.module.css'
export default function Page() { return <main><p id="servidor" className="global-cor flex">{versao}</p><p id="caixa" className={styles.caixa}><b>b</b></p><Cliente /></main> }`,
    'app/cliente.tsx': `'use client'
import { useEffect, useState } from 'react'
import { antigo, versao } from '../lib/versao'
export default function Cliente() { const [texto, setTexto] = useState(''); useEffect(() => { if (antigo()) setTexto(versao) }, []); return <p id="cliente">{texto}</p> }`,
  })
  await empty()
  const run = spawnSync(process.execPath, [cli, 'migrate-next', next, '--write', app, '--force'], { cwd: app, encoding: 'utf8' })
  assert.equal(run.status, 0, run.stdout + run.stderr)
  const pkg = JSON.parse(await readFile(join(app, 'package.json'), 'utf8'))
  assert.deepEqual(pkg.browserslist, ['chrome >= 92', 'safari >= 15'])
  await check()

  await empty()
  await write(app, shared)
  await write(join(app, 'src'), { ...lib, 'lib/versao.ts': lib['lib/versao.ts'].replace("'./alvo'", "'./alvo.js'") })
  await put('src/style.css', "@import 'tailwindcss';\n" + css)
  await put('src/pages/caixa.module.css', moduleCss)
  await put('src/pages/_routes.server.ts', 'export const accounts = false\n')
  await put('src/pages/index.server.tsx', `import { h } from '@tessurix/runtime'
import { versao } from '../lib/versao.js'
import Cliente from './cliente.client.js'
import styles from './caixa.module.css'
export default function Home() { return <main><p id="servidor" class="global-cor flex">{versao}</p><p id="caixa" class={styles.caixa}><b>b</b></p><Cliente /></main> }`)
  await put('src/pages/cliente.client.tsx', `import { h } from '@tessurix/runtime'
import { antigo, versao } from '../lib/versao.js'
export default function Cliente() { return <p id="cliente">{antigo() && versao}</p> }`)
  const types = join(app, 'tsconfig.json')
  const config = JSON.parse(await readFile(types, 'utf8'))
  config.compilerOptions.moduleSuffixes = ['.web', '']
  await writeFile(types, JSON.stringify(config))
  await check()
  await put('src/lib/versao.test.ts', `import assert from 'node:assert/strict'
import { test } from 'node:test'
import { versao } from './versao.js'
test('plugins of Babel', () => assert.match(versao, /^v7 .*versao\\.ts/))
`)
  const tested = spawnSync(process.execPath, [cli, 'test'], { cwd: app, encoding: 'utf8' })
  assert.equal(tested.status, 0, tested.stdout + tested.stderr)
  await rm(join(app, 'src/lib/versao.test.ts'))
  // A change in a configuration builds again.
  await serve('dev', async (base) => {
    const page = await browser.newPage()
    await page.goto(base)
    await put('postcss.config.mjs', shared['postcss.config.mjs'].replace('"passou"', '"mudou"'))
    await assert.doesNotReject(page.waitForFunction(() => getComputedStyle(document.querySelector('#servidor')).getPropertyValue('--depois') === '"mudou"', undefined, { timeout: 60000 }))
    await page.close()
  })
} finally {
  await browser.close()
  await remove()
}
console.log('Configurations of the project passed')
