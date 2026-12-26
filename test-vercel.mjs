import assert from 'node:assert/strict'
import { createServer } from 'node:http'
import { once } from 'node:events'
import { readFile, readdir, utimes } from 'node:fs/promises'
import { pathToFileURL } from 'node:url'
import { resolve } from 'node:path'

const json = async (file) => JSON.parse(await readFile(file, 'utf8'))
const config = await json('.vercel/output/config.json')
assert.equal(config.version, 3)
assert.equal(config.routes.at(-1).dest, '/tessurix')
assert.equal(config.routes[1].handle, 'filesystem')
for (const r of await json('.tessurix/routes.json'))
  if (!r.serverOnly) {
    const url = '/_tessurix/' + r.asset + '.js'
    assert.match(url, new RegExp(config.routes[0].src))
    assert.deepEqual(
      await readFile('.vercel/output/static' + url),
      await readFile('.tessurix/' + r.id + '.js'),
    )
  }
process.chdir('.vercel/output/functions/tessurix.func')
const spec = await json('.vc-config.json')
assert.equal(spec.runtime, 'nodejs24.x')
assert(spec.supportsResponseStreaming && spec.shouldAddHelpers === false)
for (const path of await readdir('.', { recursive: true })) {
  assert(!/users|\.env|redis-port|\.exe|benchmark-|\.log$/.test(path))
}
for (const key of Object.keys(process.env)) if (key.startsWith('TESSURIX_')) delete process.env[key]
process.env.VERCEL_URL = 'demo.example'
const catalog = (await json('.tessurix/routes.json')).find(
  (r) => r.segments.join('/') === 'lab/catalogo',
)
const page = '.tessurix/' + catalog.id + '.html'
const { stat } = await import('node:fs/promises')
const original = await stat(page)
const pending = []
globalThis[Symbol.for('@vercel/request-context')] = {
  get: () => ({ waitUntil: (p) => pending.push(p) }),
}
let app
try {
  await utimes(page, new Date(0), new Date(0))
  const handler = (await import(pathToFileURL(resolve(spec.handler)).href)).default
  app = createServer(handler).listen(0, '127.0.0.1')
  await once(app, 'listening')
  const url = 'http://127.0.0.1:' + app.address().port
  const get = async (path, status = 200, init) => {
    const res = await fetch(url + path, { redirect: 'manual', ...init })
    assert.equal(res.status, status, path)
    return res
  }
  const html = await (await get('/')).text()
  assert.match(html, /Tessurix/)
  assert.match(await (await get('/seo/en')).text(), /Explore Tessurix/)
  assert.equal(
    (await get('/_tessurix/img/320/banner.png.webp')).headers.get('content-type'),
    'image/webp',
  )
  assert.match(await (await get('/sitemap.xml')).text(), /seo\/pt-BR/)
  const gallery = await (await get('/ui')).text()
  assert.equal(gallery.match(/data-example=/g)?.length, 67)
  assert.match(await (await get('/style.css')).text(), /tx-gallery/)
  await get('/_tessurix/navigation.js')
  await get(html.match(/href="(\/_tessurix\/[a-f0-9]{24}\.js)"/)[1])
  assert.match(await (await get('/phase/docs/guia/in%C3%ADcio')).text(), /início/)
  const partial = await get('/phase/partial/demo', 200, {
    headers: { Accept: 'application/x-tessurix-stream', Cookie: 'phaseColor=verde' },
  })
  assert.equal(partial.headers.get('cache-control'), 'no-store')
  assert.match(partial.headers.get('content-type'), /^application\/x-tessurix-stream;/)
  const frames = (await partial.text()).trimEnd().split('\n').map((line) => JSON.parse(line))
  assert.equal(frames.length, 3)
  assert.match(frames[0], /Preferências do painel/)
  assert.doesNotMatch(frames[0], /verde/)
  assert.match(frames[1], /<output>verde<\/output>/)
  assert.equal(frames[2], null)
  const interactive = await (await get('/phase')).text()
  await get('/_tessurix/' + interactive.match(/data-tx-island="([a-f0-9]{24})"/)[1] + '.js')
  await get('/api/phase/one', 201, { method: 'PUT', body: 'sample' })
  await get('/pedidos/1')
  await get('/api/pedidos')
  await get('/api/me', 401)
  await get('/.tessurix/routes.json', 404)
  await get('/_actions/favorite', 403, { method: 'POST' })
  const first = await get('/lab/catalogo')
  assert.equal(first.headers.get('x-tessurix-cache'), 'STALE')
  assert.equal(pending.length, 1)
  await Promise.all(pending)
  assert.equal((await get('/lab/catalogo')).headers.get('x-tessurix-cache'), 'HIT')
  const stream = await get('/lab/fluxo')
  assert.match(await stream.text(), /Dados recebidos/)
  console.log('OK · Tessurix Vercel · SSR, assets, API, actions, ISR, waitUntil, streaming')
} finally {
  app?.close()
  await utimes(page, original.atime, original.mtime)
}
