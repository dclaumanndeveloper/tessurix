// migrate-next: the rules of turbopack and webpack in next.config become tessurix.loaders, and the drawings of SVGR become components.
import assert from 'node:assert/strict'
import { mkdir, readdir, readFile, rm, writeFile } from 'node:fs/promises'
import { spawnSync } from 'node:child_process'
import { dirname, join } from 'node:path'
import { installedApp, launchBrowser } from './tools/installed-app.mjs'

const { app, root, cli, put, build, serve, remove } = await installedApp('migracao-loaders', {
  '@tessurix/react': '', react: '^19', 'react-dom': '^19', '@types/react': '^19', '@types/react-dom': '^19', '@types/node': '^24',
})
const drawing = (color) => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 8 8" width="8"><path fill="${color}" d="M0 0h8v8H0z"/></svg>`
const files = {
  'tsconfig.json': JSON.stringify({ compilerOptions: { jsx: 'preserve', paths: { '@/*': ['./*'] } } }),
  'package.json': JSON.stringify({ name: 'loja', dependencies: { next: '16.0.0', react: '^19', 'react-dom': '^19' }, devDependencies: { '@svgr/webpack': '^8', 'yaml-loader': '^0.8.0', '@types/node': '^24' } }),
  'svg.d.ts': 'declare module "*.svg" { const C: React.FC<React.SVGProps<SVGSVGElement>>; export default C }\ndeclare module "*.svg?url" { const c: any; export default c }\ndeclare module "*.yaml" { const v: any; export default v }',
  'app/layout.tsx': 'export const metadata = { title: "Loja" }\nexport default function RootLayout({ children }: { children: React.ReactNode }) { return <html lang="pt-BR"><body>{children}</body></html> }',
  'app/page.tsx': `import Image from "next/image"
import Marca from "@/icons/marca.svg"
import endereco from "@/icons/marca.svg?url"
import { Seta, soma } from "@/icons"
import dados from "../dados.yaml"
import { Botao } from "./botao"
export default function Home() {
  return <main><Marca className="marca" strokeWidth={2} aria-label="Loja" /><Seta className="seta" /><Image src={endereco} alt="Foto" /><p>{dados.nome}{soma(1, 1)}</p><Botao /></main>
}`,
  'app/botao.tsx': `"use client"
import { useState } from "react"
import { Seta } from "@/icons"
import Marca from "@/icons/marca.svg"
export function Botao() { const [n, mais] = useState(0); return <button onClick={() => mais(n + 1)}><Seta className="na-ilha" strokeWidth={n} /><Marca className="outra" />{n}</button> }`,
  'icons/index.ts': 'export { default as Seta } from "./seta.svg"\nexport const soma = (a: number, b: number) => a + b',
  'icons/marca.svg': drawing('#010203'),
  'icons/seta.svg': drawing('#040506'),
  'dados.yaml': 'nome: Ana',
  'loaders/yaml.cjs': 'module.exports = function (texto) { const { prefixo } = this.getOptions(); return "export default " + JSON.stringify({ nome: prefixo + texto.split(": ")[1].trim() }) }',
}
const configs = {
  turbopack: `import type { NextConfig } from "next"
const nextConfig: NextConfig = { turbopack: { rules: {
  "*.svg": { condition: { not: { query: "?url" } }, loaders: [{ loader: "@svgr/webpack", options: { icon: true } }], as: "*.js" },
  "*.yaml": { condition: { all: [{ not: "foreign" }, { path: /dados/ }] }, loaders: [{ loader: "./loaders/yaml.cjs", options: { prefixo: "Dona " } }], as: "*.js" },
} } }
export default nextConfig`,
  webpack: `const nextConfig = {
  webpack(config) {
    const fileLoaderRule = config.module.rules.find((rule) => rule.test?.test?.(".svg"))
    config.module.rules.push(
      { ...fileLoaderRule, test: /\\.svg$/i, resourceQuery: /url/ },
      { test: /\\.svg$/i, issuer: fileLoaderRule.issuer, resourceQuery: { not: [...fileLoaderRule.resourceQuery.not, /url/] }, use: ["@svgr/webpack"] },
      { test: /\\.te?xt$/, use: "raw-loader" },
      { test: /\\.frag$/, include: __dirname, use: "raw-loader" },
    )
    config.module.rules.push({ test: /\\.yaml$/, use: [{ loader: "./loaders/yaml.cjs", options: { prefixo: "Dona " } }] })
    fileLoaderRule.exclude = /\\.svg$/i
    return config
  },
}
module.exports = nextConfig`,
}
const browser = await launchBrowser()
const base = await readFile(join(app, 'package.json'), 'utf8')
try {
  for (const [kind, config] of Object.entries(configs)) {
    const next = join(root, 'next-' + kind)
    for (const [path, text] of Object.entries({ ...files, ['next.config.' + (kind === 'webpack' ? 'js' : 'ts')]: config })) {
      await mkdir(dirname(join(next, path)), { recursive: true })
      await writeFile(join(next, path), text)
    }
    await rm(join(app, 'src/pages'), { recursive: true, force: true })
    await rm(join(app, 'loaders'), { recursive: true, force: true })
    await put('package.json', base)
    const run = spawnSync(process.execPath, [cli, 'migrate-next', next, '--write', app, '--force'], { cwd: app, encoding: 'utf8' })
    assert.equal(run.status, 0, run.stdout + run.stderr)
    const read = (path) => readFile(join(app, path), 'utf8')
    const pkg = JSON.parse(await read('package.json'))
    const loader = { loader: './loaders/yaml.cjs', options: { prefixo: 'Dona ' } }
    const report = await read('MIGRACAO-NEXT.md')
    if (kind === 'turbopack') {
      assert.deepEqual(pkg.tessurix.loaders, { '*.yaml': { condition: { all: [{ not: 'foreign' }, { path: '/dados/' }] }, loaders: [loader], as: '*.js' } })
      assert.doesNotMatch(report, /turbopack/)
    } else {
      assert.deepEqual(pkg.tessurix.loaders, { ...Object.fromEntries(['txt', 'text', 'frag'].map((end) => ['*.' + end, { loaders: ['raw-loader'], as: '*.js' }])), '*.yaml': { loaders: [loader], as: '*.js' } })
      // One of the rules only covers a folder.
      assert.match(report, /webpack: as regras simples/)
    }
    assert.equal(pkg.devDependencies['@svgr/webpack'], undefined)
    assert.equal(pkg.devDependencies['yaml-loader'], '^0.8.0')
    const icon = kind === 'turbopack' ? '&icon' : ''
    const home = await read('src/pages/index.server.tsx')
    assert(home.includes(`import Marca from '../icons/marca.svg?component${icon}'`), home)
    assert(home.includes(`import Seta from '../icons/seta.svg?component${icon}'`), home)
    assert.match(home, /import endereco from '\.\.\/icons\/marca\.svg'/)
    assert.match(home, /<Marca class="marca" stroke-width=\{2\}/)
    const button = (await Promise.all((await readdir(join(app, 'src'), { recursive: true })).filter((path) => path.endsWith('.tsx')).map((path) => read(join('src', path))))).find((text) => text.includes('useState')) ?? ''
    assert(button.includes(`import Seta from`) && button.includes(`seta.svg?react${icon}'`), button)
    pkg.devDependencies['yaml-loader'] = undefined
    await put('package.json', JSON.stringify(pkg))
    const built = build()
    assert.equal(built.status, 0, built.stdout + built.stderr + home + button)
    await serve('start', async (address, log) => {
      const errors = []
      const page = await browser.newPage({ locale: 'pt-BR' })
      page.on('pageerror', (error) => errors.push(String(error)))
      await page.goto(address)
      await page.waitForFunction(() => performance.getEntriesByName('tessurix:boot').length)
      await page.locator('button').click()
      await page.waitForFunction(() => document.querySelector('.na-ilha').getAttribute('stroke-width') === '1')
      assert.deepEqual(
        await page.evaluate(() => [
          document.querySelector('p').textContent,
          document.querySelector('img').getAttribute('alt'),
          ...['.marca', '.seta', '.na-ilha', '.outra'].map((name) => [document.querySelector(name).getAttribute('width'), document.querySelector(name + ' path').getAttribute('fill')].join()),
          document.querySelector('.marca').getAttribute('aria-label'),
        ]),
        ['Dona Ana2', 'Foto', ...['#010203', '#040506', '#040506', '#010203'].map((color) => (icon ? '1em,' : '8,') + color), 'Loja'],
        log(),
      )
      assert.deepEqual(errors, [])
      await page.close()
    })
  }
} finally {
  await browser.close()
  await remove()
}
console.log('OK · migrate-next: regras de loaders e desenhos do SVGR')
