// Options of the build and of the development server, in an installed app.
import assert from 'node:assert/strict'
import { readdir, readFile, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { createServer } from 'node:http'
import { once } from 'node:events'
import { installedApp, launchBrowser } from './tools/installed-app.mjs'

const { app, put, build, serve, remove } = await installedApp('options', {
  '@tessurix/react': '', react: '^19', 'react-dom': '^19', '@types/react': '^19', '@types/react-dom': '^19',
})
const rt = (names) => `import {${names}} from '@tessurix/runtime'\n`
const settings = (extra) => put('src/pages/_routes.server.ts', extra + '\n')
const options = async (change) => {
  const file = join(app, 'package.json')
  const pkg = JSON.parse(await readFile(file, 'utf8'))
  await writeFile(file, JSON.stringify({ ...pkg, tessurix: change }))
}
await settings("export const crossOrigin='use-credentials'\nexport const headers=()=>[{source:'/propria',headers:[{key:'Cache-Control',value:'public, max-age=5'}]}]")
await put('src/pages/index.tsx', rt('h,signal') + `export default function I(){const n=signal(0);return <button onClick={()=>n.set(n.get()+1)}>n {n.bind(String)}</button>}`)
await put('src/pages/fixa.server.tsx', rt('h,Script') + `import Efeito from './efeito.client.js'
  export const prerender=true
  export default function F(){return <main><h1>Fixa</h1><Script src="/a.js"/><Script src="https://b.example/b.js" strategy="lazyOnload" crossorigin="anonymous"/><Efeito/></main>}`)
await put('src/pages/propria.server.tsx', rt('h') + 'export const prerender=true\nexport default ()=><h1>Própria</h1>')
await put('src/pages/viva.server.tsx', rt('h,cookies') + "export default ()=><h1>{cookies().get('a')??'nada'}</h1>")
await put('src/components/efeito.tsx', `/** @jsxRuntime automatic */\n/** @jsxImportSource react */
import { useEffect, useState } from 'react'
export function Efeito(){const [n,m]=useState(0);useEffect(()=>{globalThis.ligou=(globalThis.ligou??0)+1;return()=>{globalThis.parou=(globalThis.parou??0)+1}},[]);return <button onClick={()=>m(n+1)}>efeito {n}</button>}
declare global { var ligou: number | undefined; var parou: number | undefined }`)
await put('src/pages/efeito.client.tsx', `import { reactComponent } from '@tessurix/react'\nimport { Efeito } from '../components/efeito.js'\nexport default reactComponent(Efeito)`)
await put('public/a.js', '')

const names = async () => {
  const { id } = JSON.parse(await readFile(join(app, '.tessurix-releases/current.json'), 'utf8'))
  const folder = join(app, '.tessurix-releases', id)
  const chunks = Object.keys(JSON.parse(await readFile(join(folder, '.tessurix/chunks.json'), 'utf8')))
  const assets = JSON.parse(await readFile(join(folder, '.tessurix/routes.json'), 'utf8')).map(({ asset }) => asset).filter(Boolean)
  return { files: [...chunks, ...assets].sort(), css: await readFile(join(folder, 'dist/style.css'), 'utf8') }
}
const ok = (env) => {
  const { status, stdout, stderr } = build(env)
  assert.equal(status, 0, stdout + stderr)
}
const fails = (pattern) => {
  const { status, stdout, stderr } = build()
  assert.equal(status, 1)
  assert.match(stdout + stderr, pattern)
}
let calls = 0
const source = createServer((_, res) => res.end('resposta ' + ++calls)).listen(0, '127.0.0.1')
await once(source, 'listening')
const dados = (title) =>
  put('src/pages/dados.server.tsx', rt('h') + `export default async()=>{const texto=await(await fetch('http://127.0.0.1:${source.address().port}/',{cache:'no-store'})).text();return <main><h1>${title}</h1><p>{texto}</p></main>}`)
await dados('Um')
const browser = await launchBrowser()
try {
  ok()
  const first = await names()
  await serve('start', async (base) => {
    const get = (path, headers = {}) => fetch(base + path, { headers })
    const page = await get('/fixa')
    const html = await page.text()
    assert.match(html, /<script type="module" crossorigin="use-credentials" src="\/_tessurix\/navigation\.js"/)
    assert.match(html, /<script data-tx-script src="\/a\.js" crossorigin="use-credentials">/)
    assert.match(html, /data-src="https:\/\/b\.example\/b\.js"[^>]* crossorigin="anonymous"/)
    assert.match(await (await get('/')).text(), /<link rel="modulepreload" crossorigin="use-credentials"/)
    // A page that is the same for everyone is only confirmed.
    const tag = page.headers.get('etag')
    assert.match(tag, /^(W\/)?"[a-f0-9]{64}"$/)
    assert.equal(page.headers.get('cache-control'), 'private, no-cache')
    const again = await get('/fixa', { 'If-None-Match': tag })
    assert.deepEqual([again.status, await again.text(), again.headers.get('etag')], [304, '', tag])
    assert.equal((await get('/fixa', { 'If-None-Match': '"outra"' })).status, 200)
    const own = await get('/propria')
    assert.deepEqual([own.headers.get('cache-control'), own.headers.get('etag')], ['public, max-age=5', null])
    // The door of the tests is closed in production.
    assert.equal((await fetch(base + '/_tessurix/instant?hold=12345678', { method: 'POST' })).status, 405)
    const live = await get('/viva', { Cookie: 'a=Ana' })
    assert.deepEqual([live.headers.get('cache-control'), live.headers.get('etag')], ['no-store', null])
    const view = await browser.newPage()
    await view.goto(base + '/fixa')
    await view.getByRole('button', { name: 'efeito 0' }).click()
    await view.getByRole('button', { name: 'efeito 1' }).waitFor()
    assert.deepEqual(await view.evaluate(() => [globalThis.ligou, globalThis.parou ?? 0]), [1, 0])
    const answer = view.waitForResponse(base + '/fixa')
    await view.goto(base + '/')
    await view.goto(base + '/fixa')
    assert.equal(await view.textContent('h1'), 'Fixa')
    await answer
    await view.close()
  })
  // The type error stops the build, unless the project asks otherwise. The other file has another rule.
  await put('src/errado.ts', 'export const errado: number = "texto"\n')
  fails(/src\/errado\.ts.*TS2322/)
  await options({ typescript: { ignoreBuildErrors: true }, hashSalt: 'sal' })
  await settings('export const generateEtags=false\nexport const reactStrictMode=false')
  ok()
  const salted = await names()
  assert.equal(salted.files.length, first.files.length)
  assert(salted.files.every((name) => !first.files.includes(name)), 'every name changes with the salt')
  assert(!JSON.stringify(salted).includes('sal'), 'the salt is not public')
  assert.notEqual(salted.css, first.css)
  ok({ TESSURIX_HASH_SALT: 'outro' })
  const both = await names()
  assert(both.files.every((name) => !salted.files.includes(name)))
  await serve('start', async (base) => {
    const page = await fetch(base + '/fixa')
    assert.deepEqual([page.headers.get('cache-control'), page.headers.get('etag')], ['no-store', null])
    const view = await browser.newPage()
    await view.goto(base + '/fixa')
    await view.getByRole('button', { name: 'efeito 0' }).click()
    await view.getByRole('button', { name: 'efeito 1' }).waitFor()
    await view.close()
  })
  await put('tsconfig.build.json', JSON.stringify({ extends: './tsconfig.json', exclude: ['src/errado.ts'] }))
  await options({ typescript: { tsconfigPath: 'tsconfig.build.json' } })
  ok()
  for (const [wrong, message] of [
    [{ typescript: { tsconfigPath: '../fora.json' } }, /tsconfigPath inválido/],
    [{ typescript: { outro: 1 } }, /tessurix\.typescript/],
    [{ typescript: { native: 'sim' } }, /ignoreBuildErrors, tsconfigPath e native/],
    [{ typescript: { native: true } }, /"@typescript\/native": "npm:typescript@\^7"/],
    [{ hashSalt: 1, typescript: { ignoreBuildErrors: true } }, /hashSalt/],
  ]) {
    await options(wrong)
    fails(message)
  }
  await options({ typescript: { ignoreBuildErrors: true } })
  for (const [text, message] of [["crossOrigin='sim'", /crossOrigin needs/], ["reactStrictMode='sim'", /reactStrictMode needs/], ['generateEtags=1', /generateEtags needs/]]) {
    await settings('export const ' + text)
    fails(message)
  }
  // Development: Strict Mode runs each effect twice, and the agents receive the address of the guide.
  await settings('')
  await put('AGENTS.md', '# Projeto\n\nRegra da equipe.\n')
  await serve('dev', async (base) => {
    const text = await readFile(join(app, 'AGENTS.md'), 'utf8')
    assert.match(text, /^# Projeto\n\nRegra da equipe\.\n\n<!-- BEGIN:tessurix-agent-rules -->/)
    const docs = await readdir(join(app, 'node_modules/@tessurix/cli/docs'))
    for (const [name] of text.matchAll(/[A-Z]+\.md/g)) assert(docs.includes(name), name)
    const view = await browser.newPage()
    const problems = []
    view.on('pageerror', (error) => problems.push(error.message))
    await view.goto(base + '/fixa')
    await view.getByRole('button', { name: 'efeito 0' }).click()
    await view.getByRole('button', { name: 'efeito 1' }).waitFor()
    assert.deepEqual(await view.evaluate(() => [globalThis.ligou, globalThis.parou]), [2, 1])
    assert.deepEqual(problems, [])
    // A change in a file draws the page again with the same data. A full load asks for it.
    await view.goto(base + '/dados')
    const said = await view.textContent('p')
    await dados('Dois')
    await view.locator('h1', { hasText: 'Dois' }).waitFor()
    assert.equal(await view.textContent('p'), said)
    await view.reload()
    assert.notEqual(await view.textContent('p'), said)
    await view.close()
  })
  await options({ agentRules: false, typescript: { ignoreBuildErrors: true } })
  await settings('export const reactStrictMode=false\nexport const serverComponentsHmrCache=false')
  await serve('dev', async (base) => {
    assert.equal(await readFile(join(app, 'AGENTS.md'), 'utf8'), '# Projeto\n\nRegra da equipe.\n')
    const view = await browser.newPage()
    await view.goto(base + '/fixa')
    await view.getByRole('button', { name: 'efeito 0' }).click()
    await view.getByRole('button', { name: 'efeito 1' }).waitFor()
    assert.deepEqual(await view.evaluate(() => [globalThis.ligou, globalThis.parou ?? 0]), [1, 0])
    await view.goto(base + '/dados')
    const said = await view.textContent('p')
    await dados('Três')
    await view.locator('h1', { hasText: 'Três' }).waitFor()
    assert.notEqual(await view.textContent('p'), said)
    await view.close()
  })
} finally {
  source.close()
  await browser.close()
  await remove()
}
console.log('OK options: crossOrigin, page tags, Strict Mode, names of the files, types and rules for agents')
