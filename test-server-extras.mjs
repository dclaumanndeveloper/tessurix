import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { spawn, spawnSync } from 'node:child_process'
import { readFile, rm } from 'node:fs/promises'
import { join } from 'node:path'
import { once } from 'node:events'
import { setTimeout as sleep } from 'node:timers/promises'
import { installedApp, launchBrowser } from './tools/installed-app.mjs'

const { app, put, build, serve, remove, cli } = await installedApp('servidor')
const rt = (names) => `import {${names}} from '@tessurix/runtime'\n`
const page = (path, text) => put('src/pages/' + path, text)
let browser
try {
  // The files of each mode, from the strongest to the weakest, with references.
  await put('.env', 'PUBLIC_A=base\nPUBLIC_B=base\nPUBLIC_C=base\nPUBLIC_D=base\nUSUARIO=ana\nPUBLIC_URL=https://x.example/$' + '{USUARIO}?p=$PUBLIC_A&q=\\$5&r=$' + '{FALTA:-nada}$FALTA\n')
  await put('.env.production', 'PUBLIC_B=producao\nPUBLIC_C=producao\nPUBLIC_D=producao\n')
  await put('.env.local', 'PUBLIC_C=local\nPUBLIC_D=local\n')
  await put('.env.production.local', 'PUBLIC_D=producao-local\n')
  await put('.env.development', 'PUBLIC_B=desenvolvimento\n')
  await put('.env.test', 'PUBLIC_B=teste\n')
  await page(
    'ambiente.server.tsx',
    rt('h') + `export const prerender=true\nexport default ()=><p id="v">{[process.env.PUBLIC_A,process.env.PUBLIC_B,process.env.PUBLIC_C,process.env.PUBLIC_D,process.env.PUBLIC_URL].join(' ')}</p>\n`,
  )
  await page(
    '_routes.server.ts',
    `export const site={origin:'https://site.example'}
export const sri={algorithm:'sha384'}
export const protectedPaths=['/fechado']\n`,
  )
  await page('clique.tsx', rt('h,signal,Link') + `export default function C(){const n=signal(0);return <main><button id="b" onClick={()=>n.set(n.get()+1)}>{n}</button><Link href="/outra">Outra</Link></main>}\n`)
  await page('outra.tsx', rt('h,signal') + `export default function O(){const n=signal(5);return <button id="o" onClick={()=>n.set(n.get()+1)}>{n}</button>}\n`)

  // Handlers that are ready before the request.
  await page('api/fixo.server.ts', `export const prerender=true\nlet n=0\nexport const GET=(r:Request)=>Response.json({n:++n,url:r.url,agente:r.headers.get('user-agent')},{headers:{'x-meu':'1'}})\nexport const POST=()=>Response.json('post')\n`)
  await page(
    'api/itens/[id].server.ts',
    rt('type RouteContext') + `let n=0
export const generateStaticParams=async()=>[{id:'1'},{id:'dois três'}]
export const GET=(_:Request,{params}:RouteContext)=>Response.json({id:params.id,n:++n})\n`,
  )
  await page('api/so/[id].server.ts', rt('type RouteContext') + `export const dynamicParams=false\nexport const generateStaticParams=()=>[{id:'1'}]\nexport const GET=(_:Request,{params}:RouteContext)=>new Response(String(params.id))\n`)
  await page(
    'api/hora/[id].server.ts',
    rt('cache,type RouteContext') + `const dado=cache(async()=>Math.random(),{key:'dado',tags:['dado']})
export const revalidate=3600
export const GET=async(_:Request,{params}:RouteContext)=>Response.json({id:params.id,n:await dado(),t:Math.random()})\n`,
  )
  await page('api/renova.server.ts', rt('type RouteContext') + `export const POST=async(_:Request,{revalidateTag}:RouteContext)=>{await revalidateTag('dado');return new Response('ok')}\n`)
  await page('foto.png/route.server.ts', `export const prerender=true\nexport const GET=()=>new Response(new Uint8Array([0,255,10,13,128]),{headers:{'content-type':'image/png'}})\n`)
  await page('api/conexao.server.ts', `if(process.env.NO_BUILD)throw Error('este módulo não roda no build')\nexport const GET=()=>new Response('ok')\n`)

  await page('_middleware.server.ts', rt('type MiddlewareContext') + `export const matcher=['/painel/:resto*']
export default function m(request:Request,{cookies,redirect,rewrite,headers,locals}:MiddlewareContext){
  if(!cookies.get('sessao'))return redirect('/entrar?de='+new URL(request.url).pathname)
  headers.set('x-usuario',cookies.get('sessao')!);locals.usuario='ana';request.headers.set('x-interno','1')
  if(request.url.endsWith('/antigo'))rewrite('/painel/novo')
}\n`)
  await put(
    'src/middleware.test.ts',
    `import { assert, middlewareMatches, runMiddleware, test } from '@tessurix/runtime/testing'
import * as middleware from './pages/_middleware.server.js'
test('caminhos', () => {
  assert.equal(middlewareMatches(middleware, '/painel/a?b=1'), true)
  assert.equal(middlewareMatches(middleware, '/sobre'), false)
  assert.equal(middlewareMatches({ ...middleware, matcher: { source: '/x', has: [{ type: 'cookie', key: 'c', value: '1' }] } }, '/x', { cookies: { c: '1' } }), true)
  assert.equal(middlewareMatches({ ...middleware, matcher: { source: '/x', has: [{ type: 'cookie', key: 'c' }] } }, '/x'), false)
})
test('decisões', async () => {
  const fora = await runMiddleware(middleware, '/painel')
  assert.equal(fora.redirect, '/entrar?de=/painel')
  assert.equal(fora.response?.status, 303)
  const dentro = await runMiddleware(middleware, '/painel/antigo', { cookies: { sessao: 'ana b' } })
  assert.equal(dentro.response, undefined)
  assert.equal(dentro.rewrite, '/painel/novo')
  assert.equal(dentro.headers.get('x-usuario'), 'ana b')
  assert.equal(dentro.request.headers.get('x-interno'), '1')
  assert.equal(dentro.locals.usuario, 'ana')
})
test('ambiente', () => assert.deepEqual([process.env.PUBLIC_B, process.env.PUBLIC_C], ['teste', 'base']))
`,
  )
  const tests = spawnSync(process.execPath, [cli, 'test'], { cwd: app, encoding: 'utf8' })
  assert.equal(tests.status, 0, tests.stdout + tests.stderr)

  const built = build({ NO_BUILD: '1' })
  assert.equal(built.status, 0, built.stdout + built.stderr)
  assert.match(built.stdout, /○ \/api\/fixo/)
  assert.match(built.stdout, /○ \/api\/itens\/\[id\] {2}\(2 endereços\)/)
  assert.match(built.stdout, /ƒ \/api\/renova/)

  browser = await launchBrowser()
  await serve('start', async (base) => {
    const get = async (path, init) => {
      const answer = await fetch(base + path, init)
      return [answer, Buffer.from(await answer.arrayBuffer())]
    }
    const json = async (path) => JSON.parse((await get(path))[1])
    assert.match(String((await get('/ambiente'))[1]), /base producao local producao-local https:\/\/x\.example\/ana\?p=base&amp;q=\$5&amp;r=nada</)

    const [first, text] = await get('/api/fixo?x=1')
    assert.deepEqual(JSON.parse(text), { n: 1, url: 'https://site.example/api/fixo', agente: null })
    assert.deepEqual([first.headers.get('x-tessurix-cache'), first.headers.get('x-meu'), first.headers.get('content-type')], ['SSG', '1', 'application/json'])
    assert.equal((await get('/api/fixo', { headers: { 'if-none-match': first.headers.get('etag') } }))[0].status, 304)
    const [head, none] = await get('/api/fixo', { method: 'HEAD' })
    assert.deepEqual([head.status, none.length], [200, 0])
    assert.equal(String((await get('/api/fixo', { method: 'POST' }))[1]), '"post"')

    assert.deepEqual(await json('/api/itens/1'), { id: '1', n: 1 })
    assert.deepEqual(await json('/api/itens/dois%20tr%C3%AAs'), { id: 'dois três', n: 2 })
    // The other addresses answer on each request.
    assert.deepEqual([await json('/api/itens/9'), await json('/api/itens/9')], [{ id: '9', n: 1 }, { id: '9', n: 2 }])
    assert.equal((await get('/api/so/1'))[0].status, 200)
    assert.equal((await get('/api/so/2'))[0].status, 404)
    assert.deepEqual([...(await get('/foto.png'))[1]], [0, 255, 10, 13, 128])

    const stored = await json('/api/hora/a')
    assert.deepEqual(await json('/api/hora/a'), stored)
    assert.equal((await json('/api/hora/b')).n, stored.n)
    await fetch(base + '/api/renova', { method: 'POST' })
    const again = await json('/api/hora/a')
    assert.notEqual(again.n, stored.n)
    assert.deepEqual(await json('/api/hora/a'), again)
    assert.doesNotMatch(String((await get('/sitemap.xml'))[1]), /api|foto/)

    // The browser checks every script against the hashes of the document.
    const [doc, html] = await get('/clique')
    const map = /<script type="importmap">(.*?)<\/script>/.exec(html)[1]
    assert(doc.headers.get('content-security-policy').includes("'sha256-" + createHash('sha256').update(map).digest('base64') + "'"))
    const { integrity } = JSON.parse(map)
    for (const [path, value] of Object.entries(integrity)) assert.equal(value, 'sha384-' + createHash('sha384').update((await get(path))[1]).digest('base64'))
    const tab = await browser.newPage()
    const errors = []
    tab.on('console', (message) => message.type() === 'error' && !/404/.test(message.text()) && errors.push(message.text()))
    tab.on('pageerror', (error) => errors.push(error.message))
    await tab.goto(base + '/clique')
    await tab.click('#b')
    await tab.waitForFunction(() => document.querySelector('#b').textContent === '1')
    await tab.click('text=Outra')
    await tab.waitForSelector('#o')
    await tab.click('#o')
    await tab.waitForFunction(() => document.querySelector('#o').textContent === '6')
    assert.deepEqual(errors, [])
    // A changed script does not run.
    const own = /data-tx-page="([^"]+)"/.exec(html)[1]
    await tab.route('**' + own, async (route) => {
      const answer = await route.fetch()
      await route.fulfill({ response: answer, body: (await answer.text()) + '\n;globalThis.trocado=1' })
    })
    await tab.goto(base + '/clique')
    // The browser says two errors, and only one of them says why.
    for (let n = 0; n < 50 && !/integrity/i.test(errors.join()); n++) await sleep(100)
    assert.match(errors.join('\n'), /integrity/i)
    assert.equal(await tab.evaluate(() => globalThis.trocado), undefined)
    await tab.close()
  })

  const exported = async (name, files) => {
    const answer = build({}, '--export', name)
    assert.equal(answer.status, 0, answer.stdout + answer.stderr)
    for (const [path, value] of Object.entries(files)) assert.match(await readFile(join(app, name, path), 'utf8'), value)
  }
  const removed = ['_middleware.server.ts', '_routes.server.ts', 'api/so/[id].server.ts', 'api/hora/[id].server.ts', 'api/renova.server.ts', 'api/conexao.server.ts']
  await rm(join(app, 'src/middleware.test.ts'))
  for (const file of removed) await rm(join(app, 'src/pages', file))
  await exported('out', { 'api/fixo': /"n":1/, 'api/itens/dois três': /"dois três"/ })

  // Visitor data does not fit in an answer that everyone receives.
  await page('api/errado.server.ts', rt('type RouteContext') + `export const prerender=true\nexport const GET=(_:Request,{cookies}:RouteContext)=>new Response(cookies.get('a'))\n`)
  const wrong = build()
  assert.notEqual(wrong.status, 0)
  assert.match(wrong.stdout + wrong.stderr, /cookies does not work in a handler with prerender/)
  await rm(join(app, 'src/pages/api/errado.server.ts'))

  // The application inside a server of the project.
  await page('api/quem.server.ts', `export const GET=(r:Request)=>Response.json([new URL(r.url).origin,process.env.PUBLIC_B])\nexport const POST=async(r:Request)=>new Response(await r.text())\n`)
  assert.equal(build().status, 0)
  await put(
    'servidor.mjs',
    `import { createServer } from 'node:http'
import { application } from '@tessurix/cli/server'
const server = createServer((req, res) => req.url === '/proprio' ? res.end('meu') : app.handle(req, res))
server.on('upgrade', (req, socket) => socket.end('HTTP/1.1 101 Switching Protocols\\r\\nUpgrade: eco\\r\\nConnection: Upgrade\\r\\n\\r\\nola'))
await new Promise((done) => server.listen(0, '127.0.0.1', done))
const origin = 'http://127.0.0.1:' + server.address().port
const app = await application({ dev: process.argv.includes('--dev'), origin })
console.log('PRONTO ' + origin)
process.once('message', async () => { server.close(); await app.close(); process.disconnect(); process.exitCode = 0 })
`,
  )
  for (const args of [[], ['--dev']]) {
    const child = spawn(process.execPath, ['servidor.mjs', ...args], { cwd: app, stdio: ['ignore', 'pipe', 'pipe', 'ipc'], windowsHide: true })
    let log = ''
    for (const stream of [child.stdout, child.stderr]) stream.on('data', (data) => (log += data))
    try {
      for (let n = 0; n < 600 && !/PRONTO/.test(log) && child.exitCode === null; n++) await sleep(100)
      const base = /PRONTO (\S+)/.exec(log)?.[1]
      assert(base, log)
      assert.equal(await (await fetch(base + '/proprio')).text(), 'meu')
      const quem = async () => (await fetch(base + '/api/quem')).json()
      assert.deepEqual(await quem(), [base, args.length ? 'desenvolvimento' : 'producao'])
      assert.equal(await (await fetch(base + '/api/quem', { method: 'POST', body: 'corpo', headers: { origin: base } })).text(), 'corpo')
      assert.equal((await fetch(base + '/api/quem', { method: 'POST', headers: { origin: 'https://fora.example' } })).status, 403)
      if (args.length) {
        // A change in the files of the environment reaches the open server.
        await put('.env.development', 'PUBLIC_B=mudou\n')
        for (let n = 0; n < 200 && (await quem())[1] !== 'mudou'; n++) await sleep(100)
        assert.equal((await quem())[1], 'mudou')
      }
      child.send('fim')
      const [code] = await once(child, 'exit')
      assert.equal(code, 0, log)
    } finally {
      if (child.exitCode === null) child.kill()
    }
  }

  // For the tools of the project that run outside the commands.
  await put('config.mjs', `import { loadEnvironment } from '@tessurix/cli/env'\nconsole.log(JSON.stringify([loadEnvironment('.', 'test'), process.env.PUBLIC_B, process.env.USUARIO]))\n`)
  const outside = spawnSync(process.execPath, ['config.mjs'], { cwd: app, encoding: 'utf8', env: { ...process.env, USUARIO: 'processo' } })
  assert.deepEqual(JSON.parse(outside.stdout), [['.env.test', '.env'], 'teste', 'processo'])
  await put('.env.test', 'X=$Y\nY=$X\n')
  assert.match(spawnSync(process.execPath, ['config.mjs'], { cwd: app, encoding: 'utf8' }).stderr, /Referência circular/)
} finally {
  await browser?.close()
  await remove()
}
console.log('OK · environment files, stored handlers, script hashes, custom server and middleware tests')
