// The pages share one file with React in the server, and nothing that belongs to a page goes to another one.
import assert from 'node:assert/strict'
import { existsSync } from 'node:fs'
import { mkdir, readdir, readFile, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { spawn } from 'node:child_process'
import { once } from 'node:events'
import { installedApp } from './tools/installed-app.mjs'

const versions = JSON.parse(await readFile('package.json', 'utf8')).devDependencies
const { app, put, build, serve, remove } = await installedApp('one-react', {
  '@tessurix/react': '',
  ...Object.fromEntries(['react', 'react-dom', '@types/react', '@types/react-dom', '@types/node'].map((name) => [name, versions[name]])),
})
const releases = join(app, '.tessurix-releases')
const current = async () => join(releases, JSON.parse(await readFile(join(releases, 'current.json'), 'utf8')).id, '.tessurix')
const good = (result) => assert.equal(result.status, 0, result.stdout + result.stderr)
const react = '/** @jsxRuntime automatic */\n/** @jsxImportSource react */\n'
try {
  // A package in CommonJS that asks for React too, and says when it started.
  const folder = join(app, 'node_modules/pacote-react')
  await mkdir(folder, { recursive: true })
  await writeFile(join(folder, 'package.json'), '{"name":"pacote-react","version":"1.0.0","main":"index.js"}')
  await writeFile(join(folder, 'index.js'), `const React=require('react');const {version}=require('react-dom');(globalThis.ordem??=[]).push('pacote')
exports.Marca=React.createContext('fora');exports.version=version;exports.React=React`)
  await put('src/pacote.d.ts', `declare module 'pacote-react' { import type { Context } from 'react'; export const Marca: Context<string>; export const version: string; export const React: typeof import('react') }`)
  await put('src/lib/antes.ts', "const lista = ((globalThis as { ordem?: string[] }).ordem ??= [])\nlista.push('projeto')\nexport const ordem = lista")
  for (const name of ['um', 'dois']) {
    await put('src/components/' + name + '.tsx', react + `import { ordem } from '../lib/antes.js'
import { Marca, React as DoPacote, version } from 'pacote-react'
import * as React from 'react'
import { createContext, useContext, useId } from 'react'
import { flushSync } from 'react-dom'
const Tema = createContext('sem tema')
const inicio = ordem.join()
const Dentro = () => <i data-id={useId()}>{useContext(Tema)} {useContext(Marca)}</i>
const contextos = (React.createContext as unknown as Record<symbol, Set<unknown>>)[Symbol.for('tessurix.contexts')]!
export const Tela = () => <Tema.Provider value="tema ${name}"><Marca.Provider value="marca ${name}"><Dentro /></Marca.Provider></Tema.Provider>
export const dados = { ordem: inicio, react: DoPacote.use === React.use && version === React.version && typeof flushSync === 'function', contextos: contextos.has(Tema) && contextos.has(Marca), total: contextos.size }`)
    await put('src/pages/' + name + '.server.tsx', `import { h } from '@tessurix/runtime'
import { reactComponent } from '@tessurix/react'
import { Tela, dados } from '../components/${name}.js'
const Parte = reactComponent(Tela)
export default () => <main><pre>{JSON.stringify(dados)}</pre><Parte /></main>`)
  }
  good(build())

  const files = async () => {
    const dir = await current()
    const list = (await readdir(dir)).filter((name) => name.endsWith('.mjs'))
    return Object.fromEntries(await Promise.all(list.map(async (name) => [name, await readFile(join(dir, name), 'utf8')])))
  }
  const holds = (code) => code.includes('react.transitional.element') && code.includes('Minified React error')
  const first = await files()
  const [whole, ...others] = Object.keys(first).filter((name) => holds(first[name]))
  assert.deepEqual(others, [], 'more than one file has React')
  assert.match(whole, /^shared-[0-9a-f]{24}\.mjs$/)
  assert.ok(JSON.parse(await readFile(join(await current(), 'shared.json'), 'utf8')).includes(whole))

  const check = async (url) => {
    // At the same time, so a value of one page could reach the other.
    const answers = await Promise.all(['um', 'dois', 'um', 'dois', 'um', 'dois'].map(async (name) => [name, /<main[\s\S]*/.exec(await (await fetch(url + '/' + name)).text())[0].replaceAll('<!-- -->', '')]))
    for (const [name, html] of answers) {
      const data = JSON.parse(/<pre>(.*?)<\/pre>/.exec(html)[1].replaceAll('&quot;', '"'))
      // Each page started its own module before the package, and has only its own contexts.
      assert.match(data.ordem, /projeto,pacote$/)
      assert.equal(data.react, true)
      assert.equal(data.contextos, true)
      assert.ok(data.total < 20, 'contexts of other pages: ' + data.total)
      assert.match(html, new RegExp(`<i data-id="[^"]+">tema ${name} marca ${name}</i>`))
    }
    const [, one] = answers[0]
    assert.equal(one.replaceAll(/nonce="[^"]*"/g, ''), answers[2][1].replaceAll(/nonce="[^"]*"/g, ''))
  }
  await serve('start', check)

  // The file is found again when the pages come from the cache, and when only one of them does.
  good(build())
  assert.deepEqual(await files(), first)
  await put('src/pages/tres.server.tsx', "import { h } from '@tessurix/runtime'\nexport default () => <main>três</main>")
  good(build())
  assert.equal(holds((await files())[whole]), true)
  await serve('start', check)

  // The folders that run in other places have it too.
  good(build({}, '--standalone', 'pronto'))
  assert.ok(existsSync(join(app, 'pronto/.tessurix', whole)))
  const child = spawn(process.execPath, ['server.mjs'], { cwd: join(app, 'pronto'), env: { ...process.env, PORT: '0' }, stdio: ['ignore', 'pipe', 'inherit'] })
  try {
    let log = ''
    while (!/Tessurix (\d{2,5})/.test(log)) log += String((await once(child.stdout, 'data'))[0])
    await check('http://127.0.0.1:' + /Tessurix (\d{2,5})/.exec(log)[1])
  } finally {
    child.kill()
    if (child.exitCode === null) await once(child, 'exit')
  }
  good(build({}, '--vercel'))
  assert.ok(existsSync(join(app, '.vercel/output/functions/tessurix.func/.tessurix', whole)))
  await serve('dev', check, {})
  console.log('One React passed')
} finally {
  await remove()
}
