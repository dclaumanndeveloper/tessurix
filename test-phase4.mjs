import assert from 'node:assert/strict'
import { once } from 'node:events'
import { readFile, writeFile } from 'node:fs/promises'
import { execFileSync, fork, spawn } from 'node:child_process'
import { createApp } from './tessurix-server.mjs'
import { loadRoutes } from './ssr/routes.mjs'
import { version } from './ssr/operations.mjs'
import { setTimeout as sleep } from 'node:timers/promises'

const json = async (path) => JSON.parse(await readFile(path, 'utf8'))
assert.equal(version, (await json('package.json')).version)
// On Windows child.kill() terminates directly. Emit the signal inside the
// child to exercise the same graceful shutdown path on both CI platforms.
const child = spawn(process.execPath, ['--input-type=module', '-e', `
  import {server, bindShutdown} from './server.mjs'
  bindShutdown()
  server.once('close', () => process.send('drained'))
  server.listen(0, '127.0.0.1', () => process.emit('SIGTERM'))
`], { stdio: ['ignore', 'ignore', 'inherit', 'ipc'], windowsHide: true })
try {
  const signal = AbortSignal.timeout(15000)
  const [[message], [code]] = await Promise.all([
    once(child, 'message', { signal }),
    once(child, 'exit', { signal }),
  ])
  assert.equal(message, 'drained')
  assert.equal(code, 0)
} finally {
  if (child.exitCode === null && child.signalCode === null) child.kill('SIGKILL')
}
// A connection that the project left open, such as the one of a database, does not hold the process. What the project does with the signal does.
for (const [own, least, most] of [['', 0, 5000], ["process.on('SIGTERM', () => setTimeout(() => { console.log('banco fechado'); held.destroy(); other.close() }, 700));", 700, 9000]]) {
  const child = spawn(process.execPath, ['--input-type=module', '-e', `
    import {createServer, connect} from 'node:net'
    import {server, bindShutdown} from './server.mjs'
    bindShutdown()
    const other = createServer(() => {}).listen(0, '127.0.0.1')
    await new Promise((next) => other.once('listening', next))
    const held = connect(other.address().port, '127.0.0.1')
    ${own}
    setTimeout(() => process.exit(7), 12000).unref()
    server.listen(0, '127.0.0.1', () => { console.log('ouvindo'); process.emit('SIGTERM') })
  `], { stdio: ['ignore', 'pipe', 'inherit'], windowsHide: true })
  let log = ''
  let since
  child.stdout.on('data', (data) => { since ??= Date.now(); log += data })
  const [code] = await once(child, 'exit')
  const time = Date.now() - since
  assert.equal(code, 0, log)
  assert.ok(time >= least - 50 && time < most, time + ' ms')
  if (own) assert.match(log, /banco fechado/)
}
// The process that opened it may end while it starts. It must not stay alone.
for (const wait of [0, 40, 80, 120, 160, 200, 300]) {
  const orphan = fork('server.mjs', [], { env: { ...process.env, PORT: '0' }, stdio: ['ignore', 'ignore', 'inherit', 'ipc'], windowsHide: true })
  const ended = once(orphan, 'exit', { signal: AbortSignal.timeout(15000) })
  ended.catch(() => orphan.kill('SIGKILL'))
  await sleep(wait)
  if (orphan.connected) orphan.disconnect()
  await ended
}
const catalog = await json('tools/shadcn-catalog.json')
const cli = JSON.parse(
  execFileSync(process.execPath, ['tools/tessurix.mjs', 'list', '--json'], { encoding: 'utf8' }),
)
const ui = await import('./dist/ui.js')
const barrel = await readFile('src/ui.tsx', 'utf8')
const extra = cli.filter((slug) => !catalog.components.includes(slug))
const checks = []
for (const slug of new Set([...catalog.components, ...cli])) {
  const line = barrel.split('\n').find((line) => line.includes('/' + slug + '.js'))
  const name = line?.match(/export\s*{\s*(\w+)/)?.[1]
  const mod = await import('./dist/ui-kit/' + slug + '.js')
  assert(
    cli.includes(slug) && name && typeof ui[name] === 'function' && typeof mod[name] === 'function',
    slug,
  )
  checks.push({ slug, name, official: catalog.components.includes(slug) })
}
await writeFile(
  'ui-catalog-results.json',
  JSON.stringify(
    { at: new Date(), source: catalog.source, official: catalog.components.length, extra, checks },
    null,
    2,
  ) + '\n',
)
console.log('UI catalog', catalog.components.length, 'extra', extra)
const router = await loadRoutes()
const logs = []
async function listen(app) {
  app.listen(0, '127.0.0.1')
  await once(app, 'listening')
  const base = 'http://127.0.0.1:' + app.address().port
  return (path, init) => fetch(base + path, init)
}
const redis = { status: 'ready', disconnect() {} }
const app = createApp({ router, redis, monitoring: { logger: (event) => logs.push(event) } })
const get = await listen(app)
try {
  assert.equal((await get('/_tessurix/ready')).status, 200)
  redis.status = 'end'
  assert.equal((await get('/_tessurix/ready')).status, 503)
  assert.equal((await get('/_tessurix/live')).status, 200)
  redis.status = 'ready'
  const res = await get('/phase/limits/error?token=neverlog', {
    headers: { cookie: 'token=neverlog', 'X-Request-Id': 'neverlog' },
  })
  assert.equal(res.status, 500)
  const event = logs.find((e) => e.id === res.headers.get('x-request-id'))
  assert.equal(event.route, '/phase/limits/:name')
  assert.equal(event.failure, 'render')
  assert.equal(event.version, version)
  assert.equal(event.release, router.release)
  await get('/neverlog')
  assert.doesNotMatch(JSON.stringify(logs), /neverlog|internal-only/)
  const metrics = app.metrics()
  assert.equal(metrics.active, 0)
  assert.equal(metrics.routes[event.route].errors, 1)
  assert(metrics.routes[event.route].p95)
  assert.equal(new Set(logs.map((e) => e.id)).size, logs.length)
  const sample = {}
  for (const path of [
    '/',
    '/phase',
    '/seo/en',
    '/phase/items/um',
    '/phase/limits/error',
    '/robots.txt',
    '/sitemap.xml',
    '/fonts/inter.woff2',
    '/_tessurix/img/320/banner.png.webp',
  ]) {
    const response = await get(path)
    const data = await response.arrayBuffer()
    const body = response.headers.get('content-type')?.startsWith('text/')
      ? Buffer.from(data)
          .toString()
          .replace(/[a-f0-9]{24}/g, 'HASH')
          .replace(/<output>\d{13}<\/output>/g, '<output>TIME</output>')
      : data
    sample[path] = [
      response.status,
      response.headers.get('content-type'),
      Buffer.from(
        await crypto.subtle.digest('SHA-256', typeof body === 'string' ? Buffer.from(body) : body),
      ).toString('hex'),
    ]
  }
  const file = '.tessurix/phase4-contract.json'
  if (process.argv.includes('--compare')) assert.deepEqual(sample, await json(file))
  else await writeFile(file, JSON.stringify(sample))
} finally {
  await app.drain()
}
let start, release
const started = new Promise((r) => (start = r))
const hold = new Promise((r) => (release = r))
const busy = createApp({
  monitoring: {
    maxActive: 1,
    logger() {
      throw Error('logger offline')
    },
  },
  api: {
    '/slow': async () => {
      start()
      await hold
      return true
    },
  },
})
const request = await listen(busy)
try {
  const slow = request('/slow')
  await started
  assert.equal((await request('/other')).status, 503)
  const closing = busy.drain(3000)
  assert(!busy.metrics().ready)
  release()
  assert.equal((await slow).status, 200)
  await closing
  assert.equal(busy.metrics().dropped, 2)
} finally {
  release()
  busy.closeAllConnections()
  busy.close()
}
const timed = createApp({
  monitoring: { timeoutMs: 40, logger: false },
  api: {
    '/slow': async () => {
      await sleep(130)
      return true
    },
  },
})
const ask = await listen(timed)
try {
  assert.equal((await ask('/slow')).status, 504)
  await sleep(160)
  assert.equal(timed.metrics().active, 0)
  assert.equal(timed.metrics().routes.other.errors, 1)
} finally {
  await timed.drain()
}
console.log('OK operations, bounded labels, privacy, probes, deadlines, overload, drain, route contract')
