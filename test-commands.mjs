// The commands of the CLI besides build and start, and the tools that tessurix dev gives to coding agents.
import assert from 'node:assert/strict'
import { existsSync } from 'node:fs'
import { readFile, readdir, rm, writeFile } from 'node:fs/promises'
import { createServer, request } from 'node:http'
import { once } from 'node:events'
import { spawnSync } from 'node:child_process'
import { join } from 'node:path'
import { installedApp, launchBrowser } from './tools/installed-app.mjs'

const { version, devDependencies } = JSON.parse(await readFile('package.json', 'utf8'))
const { app, root, cli, put, build, serve, remove } = await installedApp('comandos', {
  '@tessurix/react': '', react: devDependencies.react, 'react-dom': devDependencies['react-dom'], '@types/react': devDependencies['@types/react'], '@types/react-dom': devDependencies['@types/react-dom'],
})
const run = (args, cwd = app) => {
  const { status, stdout, stderr } = spawnSync(process.execPath, [cli, ...args], { cwd, encoding: 'utf8', windowsHide: true })
  return { status, text: stdout, error: stderr }
}
const right = (args, cwd) => {
  const result = run(args, cwd)
  assert.equal(result.status, 0, args.join(' ') + '\n' + result.text + result.error)
  return result.text
}
const outside = createServer((_, res) => res.end('fora')).listen(0, '127.0.0.1')
await once(outside, 'listening')
const far = 'http://127.0.0.1:' + outside.address().port + '/dado'
await put('src/pages/_routes.server.ts', 'export const typedRoutes = true')
await put('src/lib/texto.ts', `export const frase = (nome: string) => 'Uma frase bem comprida para ' + nome`)
await put('src/pages/clique.client.tsx', `import { h, signal } from '@tessurix/runtime'
import { frase } from '../lib/texto.js'
export default function Clique() { const contagemDeCliques = signal(0); return <button type="button" onClick={() => { contagemDeCliques.set(contagemDeCliques.get() + 1); if (contagemDeCliques.get() === 2) throw Error('quebrou no clique') }}>{contagemDeCliques.bind((n) => frase('você ' + n))}</button> }`)
await put('src/components/perfil.tsx', `/** @jsxRuntime automatic */
/** @jsxImportSource react */
import { Profiler, useState } from 'react'
export function Perfil() { const [n, mudar] = useState(0)
  return <Profiler id="um" onRender={() => { document.body.dataset.medido = 'sim' }}><button type="button" onClick={() => mudar(n + 1)}>medir {n}</button></Profiler> }`)
await put('src/pages/perfil.client.tsx', `import { reactComponent } from '@tessurix/react'\nimport { Perfil } from '../components/perfil.js'\nexport default reactComponent(Perfil)`)
await put('src/pages/medida.server.tsx', `import { h } from '@tessurix/runtime'\nimport Perfil from './perfil.client.js'\nexport default () => <main><Perfil /></main>`)
await put('src/pages/blog/_layout.server.tsx', `import { h, type LayoutProps } from '@tessurix/runtime'\nexport default ({ children }: LayoutProps) => <section>{children}</section>`)
await put('src/pages/blog/[id].server.tsx', `import { h } from '@tessurix/runtime'
import Clique from '../clique.client.js'
export default async function Post({ params }: { params: { id: string } }) { if (params.id === 'ruim') throw Error('falha do post'); const texto = await (await fetch('${far}')).text(); return <main><h1>{params.id} {texto}</h1><Clique /></main> }`)
await put('src/pages/api/oi.server.ts', `export const GET = () => new Response('oi')`)
const browser = await launchBrowser()
try {
  assert.equal(right(['--version']).trim(), version)
  for (const name of ['analyze', 'typegen', 'requests', 'info', 'upgrade', 'migrate-next']) assert.match(right(['--help']), new RegExp('^  ' + name + ' ', 'm'))
  assert.equal(run(['inventado']).status, 1)
  const info = right(['info'])
  assert.match(info, new RegExp('^@tessurix/server: ' + version.replaceAll('.', '\\.') + '$', 'm'))
  assert.match(info, /^typescript: \d/m)
  assert.match(info, /_routes\.server\.ts: typedRoutes$/m)
  assert(!info.includes(app), 'nothing says where the project is')

  // The folder of the project after the command, from another one.
  assert.match(right(['typegen', 'app'], root), /tessurix-routes\.d\.ts/)
  assert.match(await readFile(join(app, 'src/tessurix-routes.d.ts'), 'utf8'), /\/blog\/\$\{string\}/)
  assert.match(run(['build', 'nada'], root).error, /Não há um projeto em nada/)

  const commands = right(['upgrade', '--dry-run'])
  assert.match(commands, /^pnpm add .*@tessurix\/server@alpha/m)
  assert.match(right(['upgrade', '--revision', '0.9.0', '--dry-run']), /@tessurix\/cli@0\.9\.0/)
  for (const bad of ['1;ls', '$(ls)', 'a b']) assert.match(run(['upgrade', '--revision', bad, '--dry-run']).error, /Versão inválida/)
  {
    const pkgFile = join(app, 'package.json')
    const savedPkg = await readFile(pkgFile, 'utf8')
    try {
      const evil = JSON.parse(savedPkg)
      evil.dependencies['@tessurix/cli&echo_pwn'] = '0.1.0'
      await writeFile(pkgFile, JSON.stringify(evil, null, 2))
      assert.match(run(['upgrade', '--dry-run']).error, /Nome de pacote @tessurix inválido/)
    } finally {
      await writeFile(pkgFile, savedPkg)
    }
  }

  // JavaScript of each page, without a new version of the site.
  const data = JSON.parse(right(['analyze', '--json']))
  const page = (path) => data.pages.find((item) => item.path === path)
  assert.equal(page('/blog/[id]').file, 'src/pages/blog/[id].server.tsx')
  const island = page('/blog/[id]').files.map((name) => data.files[name]).find(({ of }) => of === 'ilha src/pages/clique.client.tsx')
  assert(island.modules['src/lib/texto.js'] > 0)
  assert(island.gzip > 0 && island.gzip < island.bytes)
  assert(page('/').files.every((name) => data.files[name].of !== 'ilha src/pages/clique.client.tsx'))
  const heavy = page('/medida')
  assert(heavy.files.some((name) => Object.keys(data.files[name].modules).some((path) => path.startsWith('node_modules/react-dom/'))))
  assert(heavy.gzip > page('/blog/[id]').gzip)
  assert.deepEqual((await readdir(join(app, '.tessurix-releases'))).filter((name) => name.startsWith('release-')), [])
  assert.match(right(['analyze', '--snapshot', 'antes']), /\/blog\/\[id\] +\d+,\d KB/)
  assert.match(run(['analyze', '--snapshot', '../fora']).error, /Nome inválido/)
  const report = await browser.newPage()
  await report.goto('file://' + join(app, '.tessurix/analyze/antes/index.html').replaceAll('\\', '/'))
  await report.getByRole('link', { name: 'ilha src/pages/clique.client.tsx' }).click()
  await report.getByRole('cell', { name: 'src/lib/texto.js' }).waitFor()
  await report.close()

  const sent = async () => {
    const text = []
    const { id } = JSON.parse(await readFile(join(app, '.tessurix-releases/current.json'), 'utf8'))
    const folder = join(app, '.tessurix-releases', id, '.tessurix')
    for (const name of await readdir(folder)) if (/^\d+\.js$/.test(name)) text.push(await readFile(join(folder, name), 'utf8'))
    return text.join('\n')
  }
  const normal = build()
  assert.equal(normal.status, 0, normal.stdout + normal.stderr)
  assert.match(normal.stdout, /^ƒ \/api\/oi$/m)
  assert.match(normal.stdout, /^ƒ \/blog\/\[id\]$/m)
  assert.match(normal.stdout, /ƒ dinâmica/)
  assert(!(await sent()).includes('contagemDeCliques'))
  const measured = async () => {
    let result
    await serve('start', async (url) => {
      const view = await browser.newPage()
      await view.goto(url + '/medida')
      await view.waitForFunction(() => performance.getEntriesByName('tessurix:boot').length > 0)
      await view.getByRole('button').click()
      await view.getByRole('button', { name: 'medir 1' }).waitFor()
      result = await view.evaluate(() => document.body.dataset.medido)
      await view.close()
    })
    return result
  }
  assert.equal(await measured(), undefined)
  const open = build({}, '--no-mangling', '--profile')
  assert.equal(open.status, 0, open.stdout + open.stderr)
  assert((await sent()).includes('contagemDeCliques'))
  assert.equal(await measured(), 'sim')

  await serve('dev', async (url, log) => {
    const { hostname, port } = new URL(url)
    const post = (body, headers = {}) =>
      new Promise((done, fail) => {
        const req = request({ hostname, port, path: '/_tessurix/mcp', method: 'POST', headers: { 'Content-Type': 'application/json', ...headers } }, async (res) => {
          let text = ''
          for await (const chunk of res) text += chunk
          done({ status: res.statusCode, body: text && JSON.parse(text) })
        })
        req.on('error', fail)
        req.end(typeof body === 'string' ? body : JSON.stringify({ jsonrpc: '2.0', id: 1, ...body }))
      })
    const tool = async (name, args) => {
      const { status, body } = await post({ method: 'tools/call', params: { name, arguments: args } })
      assert.equal(status, 200)
      return body.error ? body : JSON.parse(body.result.content[0].text)
    }
    const until = async (ask, check) => {
      for (let n = 0; n < 100; n++) {
        const value = await ask()
        if (check(value)) return value
        await new Promise((ok) => setTimeout(ok, 100))
      }
      assert.fail('never: ' + JSON.stringify(await ask()) + log())
    }
    // Clients before and after the revision without sessions.
    const hello = await post({ method: 'initialize', params: { protocolVersion: '2025-06-18', capabilities: {}, clientInfo: { name: 'teste', version: '1' } } })
    assert.deepEqual([hello.body.result.protocolVersion, hello.body.result.serverInfo], ['2025-06-18', { name: 'tessurix-dev', version }])
    assert.equal((await post(JSON.stringify({ jsonrpc: '2.0', method: 'notifications/initialized' }))).status, 202)
    const names = (await post({ method: 'tools/list' })).body.result.tools.map(({ name }) => name)
    assert.deepEqual(names, ['get_errors', 'get_routes', 'get_page_metadata', 'get_requests', 'get_logs', 'get_project_metadata'])
    const _meta = { 'io.modelcontextprotocol/protocolVersion': '2026-07-28' }
    const now = { 'MCP-Protocol-Version': '2026-07-28', 'Mcp-Method': 'tools/list' }
    const listed = (await post({ method: 'tools/list', params: { _meta } }, now)).body.result
    assert.deepEqual([listed.resultType, listed.ttlMs, listed.cacheScope], ['complete', 0, 'private'])
    assert((await post({ method: 'server/discover', params: { _meta } }, { ...now, 'Mcp-Method': 'server/discover' })).body.result.supportedVersions.includes('2026-07-28'))
    const called = { method: 'tools/call', params: { name: 'get_routes', _meta } }
    assert.equal((await post(called, { ...now, 'Mcp-Method': 'tools/call', 'Mcp-Name': 'get_routes' })).status, 200)
    const mismatch = await post(called, { ...now, 'Mcp-Method': 'tools/call', 'Mcp-Name': 'get_logs' })
    assert.deepEqual([mismatch.status, mismatch.body.error.code], [400, -32020])
    const unknown = await post({ method: 'tools/list', params: { _meta: { 'io.modelcontextprotocol/protocolVersion': '1900-01-01' } } }, { 'MCP-Protocol-Version': '1900-01-01' })
    assert.deepEqual([unknown.status, unknown.body.error.code], [400, -32022])
    assert.equal((await post({ method: 'nada', params: { _meta } }, { ...now, 'Mcp-Method': 'nada' })).status, 404)
    assert.deepEqual([(await post('{')).status, (await post('[]')).status], [400, 400])
    assert.equal((await post('x'.repeat(2 * 1024 * 1024))).status, 413)
    // Another site, and a name that points to this computer.
    assert.equal((await post({ method: 'tools/list' }, { Origin: 'https://outro.example' })).status, 403)
    assert.equal((await post({ method: 'tools/list' }, { Host: 'outro.example' })).status, 403)
    assert.equal((await fetch(url + '/_tessurix/mcp')).status, 405)

    // Nobody opened it yet, so nothing says how it is made.
    assert.equal((await tool('get_routes')).find(({ path }) => path === '/blog/[id]').kind, 'unbuilt')
    assert.equal((await fetch(url + '/blog/1')).status, 200)
    const routes = await tool('get_routes')
    assert.deepEqual(routes.find(({ path }) => path === '/blog/[id]'), { path: '/blog/[id]', file: 'src/pages/blog/[id].server.tsx', kind: 'dynamic', browser: 'islands', layouts: ['src/pages/blog/_layout.server.tsx'] })
    assert.equal(routes.find(({ path }) => path === '/api/oi').kind, 'handler')
    assert.deepEqual(await tool('get_page_metadata', { path: '/nada' }), [{ path: '/nada', page: null }])
    const project = await tool('get_project_metadata')
    assert.equal(project.version, version)
    assert(existsSync(join(project.docs, 'APLICACOES.md')))
    for (const args of [{ limit: 0 }, { limit: '5' }, { outro: 1 }]) assert.equal((await tool('get_requests', args)).error.code, -32602)
    assert.equal((await tool('constructor')).error.code, -32602)

    // Requests, with what the server fetched for them.
    assert.equal((await fetch(url + '/blog/um?x=1')).status, 200)
    const [first] = await until(() => tool('get_requests', { route: '/blog/[id]' }), (list) => list[0]?.url === '/blog/um?x=1')
    assert.deepEqual([first.url, first.status, first.fetches.map(({ url, status, cached }) => [url, status, cached])], ['/blog/um?x=1', 200, [[far, 200, false]]])
    assert.match(right(['requests', '--port', port, '--route', '/blog/um']), /^GET \/blog\/um\?x=1 200 em \d+ ms.*\n {2}\+\d+ ms {2}GET http:\S+ 200 em \d+ ms$/m)
    assert.match(right(['requests']), /blog/)
    // Errors of the server, the browser, the types and the build.
    assert.equal((await fetch(url + '/blog/ruim')).status, 500)
    const { server } = await until(() => tool('get_errors'), ({ server }) => server.length)
    assert.match(server[0].text, /falha do post[\s\S]*src\/pages\/blog\/\[id\]/)
    const view = await browser.newPage()
    await view.goto(url + '/blog/um')
    await view.waitForFunction(() => performance.getEntriesByName('tessurix:boot').length > 0)
    for (const n of [0, 1]) {
      await view.getByRole('button', { name: 'você ' + n }).click()
      if (!n) await view.getByRole('button', { name: 'você 1' }).waitFor()
    }
    const { browser: seen } = await until(() => tool('get_errors'), (all) => all.browser.length)
    assert.equal(seen[0].path, '/blog/um')
    assert.match(seen[0].text, /quebrou no clique[\s\S]*src\/pages\/clique\.client\.tsx:3/)
    assert(!log().includes('quebrou no clique'), 'the terminal shows the console only with logging.browser')
    const kept = await tool('get_logs', { lines: 200 })
    assert(kept.last.some((line) => line.includes('quebrou no clique')))
    assert(kept.last.some((line) => line.includes('falha do post')))
    assert(existsSync(kept.file))
    await until(() => tool('get_page_metadata'), (open) => open[0]?.page?.path === '/blog/[id]')
    await view.close()
    await put('src/lib/texto.ts', `export const frase = (nome: string): number => 'sem número ' + nome`)
    await until(() => tool('get_errors'), ({ types }) => /src\/lib\/texto\.ts/.test(types ?? ''))
    await put('src/lib/texto.ts', `export const frase = (nome: string) => 'aberto`)
    const broken = await until(() => tool('get_errors'), (all) => all.build)
    assert.match(broken.build, /texto/)
    await put('src/lib/texto.ts', `export const frase = (nome: string) => 'pronto ' + nome`)
    const fixed = await until(() => tool('get_errors'), (all) => !all.build && !all.types && !all.compiling)
    assert.deepEqual([fixed.server, fixed.browser], [[], []])
  })
  assert(!existsSync(join(app, '.tessurix-releases/dev.json')) || process.platform === 'win32')

  // The choices of a new project.
  const create = (name, ...args) => spawnSync(process.execPath, [join(root, 'node_modules/create-tessurix/create.mjs'), name, ...args], { cwd: root, encoding: 'utf8' })
  assert.equal(create('api', '--api', '--no-linter').status, 0)
  const read = async (path) => JSON.parse(await readFile(join(root, path), 'utf8'))
  const plain = await read('api/package.json')
  assert.deepEqual([plain.devDependencies['@biomejs/biome'], plain.scripts.lint, plain.dependencies['@tessurix/react']], [undefined, undefined, undefined])
  assert.deepEqual(await readdir(join(root, 'api/src/pages'), { recursive: true }).then((list) => list.length), 2)
  assert(!existsSync(join(root, 'api/biome.json')))
  assert.equal(create('comreact', '--react-compiler').status, 0)
  const full = await read('comreact/package.json')
  assert.equal(full.tessurix.reactCompiler, true)
  for (const name of ['@tessurix/react', 'react', 'react-dom', '@types/react', 'babel-plugin-react-compiler', '@babel/core']) assert({ ...full.dependencies, ...full.devDependencies }[name], name)
  assert.equal(create('outro', '--inventada').status, 1)
  assert(!existsSync(join(root, 'outro')))
  // Node may stay forever inside process.exit(). The build ends with the same answer.
  const stuck = `process.on('exit', () => { console.log('PRESO'); Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0) })\n`
  const tsc = join(app, 'node_modules/typescript/bin/tsc')
  const original = await readFile(tsc, 'utf8')
  // A new file: the old one may be the same as the one in the store of pnpm.
  await rm(tsc)
  await writeFile(tsc, stuck + original.replace(/^#!.*\n/, ''))
  await put('src/pages/presa.server.tsx', `import { h } from '@tessurix/runtime'\n// @ts-expect-error The project does not have the types of Node.\n${stuck}export const revalidate = 60\nexport default () => <h1>Presa</h1>`)
  const held = build({}, '--no-cache')
  assert.equal(held.status, 0, held.stdout + held.stderr)
  assert(held.stdout.split('PRESO').length > 2, 'the types and the pages: ' + held.stdout)
  await put('src/lib/texto.ts', `export const frase = (nome: string): number => 'sem número ' + nome`)
  const wrong = build({}, '--no-cache')
  assert.equal(wrong.status, 1)
  assert.match(wrong.stdout + wrong.stderr, /src\/lib\/texto\.ts.*TS2322/)
  await put('src/lib/texto.ts', `export const frase = (nome: string) => 'pronto ' + nome`)
  await rm(join(app, 'src/pages/presa.server.tsx'))
  await writeFile(tsc, original)
  // The endpoint of --api passes the types and answers.
  await put('src/pages/api/ola.server.ts', await readFile(join(root, 'api/src/pages/api/ola.server.ts'), 'utf8'))
  assert.equal(build().status, 0)
  await serve('start', async (url) => assert.deepEqual(await (await fetch(url + '/api/ola')).json(), { mensagem: 'Olá' }))
  assert.match(run(['requests', '--port', '9']).error, /Nenhum tessurix dev/)
} finally {
  await browser.close()
  outside.close()
  await remove()
}
console.log('OK commands: info, typegen, analyze, upgrade, requests, folder, and the tools of tessurix dev')
