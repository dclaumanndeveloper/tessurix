// Latency of the two reference applications in Tessurix and Next.js, on the same machine.
// The two servers run together and take turns, so a slow moment of the machine reaches both.
import assert from 'node:assert/strict'
import { spawn } from 'node:child_process'
import { once } from 'node:events'
import { writeFile } from 'node:fs/promises'
import { Agent, request } from 'node:http'
import { createRequire } from 'node:module'
import { createServer } from 'node:net'
import { cpus } from 'node:os'
import { setTimeout as sleep } from 'node:timers/promises'
import { gunzipSync } from 'node:zlib'
import { startTessurix } from '../tools/instance.mjs'
import { version } from '../ssr/operations.mjs'
import { fixtures, sessions } from './sustained.mjs'

const require = createRequire(import.meta.url)
const rounds = Number(process.env.ROUNDS ?? 12)
const users = (await fixtures()).slice(0, 2)
const accounts = JSON.stringify(users.map((user) => user.account))
const probe = createServer().listen(0, '127.0.0.1')
await once(probe, 'listening')
const { port } = probe.address()
await new Promise((ok) => probe.close(ok))
const base = 'http://127.0.0.1:' + port
const env = { ...process.env, NEXT_TELEMETRY_DISABLED: '1', NODE_ENV: 'production' }
const next = (...args) =>
  spawn(process.execPath, [require.resolve('next/dist/bin/next'), ...args], { env, stdio: 'inherit', windowsHide: true })
if (!process.argv.includes('--skip-build')) assert.equal((await once(next('build', 'bench-next', '--webpack'), 'exit'))[0], 0)
Object.assign(env, { TX_BENCH_ORIGIN: base, TESSURIX_BENCH_ACCOUNTS: accounts })
const tx = await startTessurix({
  TESSURIX_ACCOUNTS: accounts,
  TESSURIX_ORIGIN: '',
  TESSURIX_SSO: '',
  TESSURIX_ACCOUNT: '',
  TESSURIX_COMPRESS: '1',
})
const child = next('start', 'bench-next', '-H', '127.0.0.1', '-p', String(port))
const agent = new Agent({ keepAlive: true, maxSockets: 16 })
const get = (url, headers) =>
  new Promise((ok, fail) => {
    const start = performance.now()
    request(url, { agent, headers }, (res) => {
      const chunks = []
      res.on('data', (chunk) => chunks.push(chunk))
      res.on('end', () =>
        ok({ ms: performance.now() - start, status: res.statusCode, headers: res.headers, body: Buffer.concat(chunks) }),
      )
    })
      .on('error', fail)
      .end()
  })
try {
  for (let i = 0; i < 200; i++) {
    if (await get(base + '/workspace').then((r) => r.status === 200, () => false)) break
    await sleep(100)
  }
  const [{ cookie }] = await sessions(tx.url, users)
  const routes = {
    'artigo ISR': { path: '/journal/cache', text: 'Cache de páginas' },
    'formulário SaaS': { path: '/workspace', text: 'Quantidade' },
    'API privada SaaS': { path: '/api/workspace', text: users[0].name, headers: { cookie } },
  }
  const servers = [
    ['Tessurix', tx.url],
    ['Next.js', base],
  ]
  const samples = {}
  const encodings = {}
  async function measure(name, url, _label, { path, headers }, encoding, count, parallel) {
    const target = url + path
    const options = { ...headers, 'accept-encoding': encoding }
    const times = []
    await Promise.all(
      Array.from({ length: parallel }, async (_, i) => {
        for (let n = i; n < count; n += parallel) {
          const { ms, status } = await get(target, options)
          if (status !== 200) throw Error(name + ' ' + path + ' ' + status)
          times.push(ms)
        }
      }),
    )
    return times
  }
  for (const [name, url] of servers)
    for (const [label, route] of Object.entries(routes)) {
      for (const encoding of ['identity', 'gzip']) {
        const r = await get(url + route.path, { ...route.headers, 'accept-encoding': encoding })
        const body = r.headers['content-encoding'] === 'gzip' ? gunzipSync(r.body) : r.body
        assert(r.status === 200 && body.includes(route.text), name + ' ' + route.path)
        encodings[[label, encoding, name].join('|')] = (r.headers['content-encoding'] ?? 'nenhuma') + ' ' + r.body.length
        await measure(name, url, label, route, encoding, 600, 8)
      }
    }
  for (let round = 0; round < rounds; round++)
    for (const [label, route] of Object.entries(routes))
      for (const encoding of ['identity', 'gzip'])
        for (const [parallel, count] of [[1, 150], [16, 400]])
          for (const [name, url] of round % 2 ? servers : servers.toReversed()) {
            const key = [label, encoding, parallel, name].join('|')
            ;(samples[key] ??= []).push(await measure(name, url, label, route, encoding, count, parallel))
          }
  const quantile = (list, q) => list[Math.min(list.length - 1, Math.ceil(q * list.length) - 1)]
  const rows = []
  for (const [key, groups] of Object.entries(samples)) {
    const [rota, codificação, paralelas, servidor] = key.split('|')
    const all = groups.flat().sort((a, b) => a - b)
    const round = (n) => Math.round(n * 1000) / 1000
    rows.push({
      rota,
      codificação,
      paralelas: Number(paralelas),
      servidor,
      amostras: all.length,
      p50: round(quantile(all, 0.5)),
      p95: round(quantile(all, 0.95)),
      p99: round(quantile(all, 0.99)),
      resposta: encodings[[rota, codificação, servidor].join('|')],
    })
  }
  rows.sort((a, b) => (a.rota + a.codificação + a.paralelas < b.rota + b.codificação + b.paralelas ? -1 : 1))
  console.table(rows)
  const result = { at: new Date(), version, next: require('next/package.json').version, node: process.version, cpu: cpus()[0].model, cores: cpus().length, rounds, rows }
  await writeFile('latency-results.json', JSON.stringify(result, null, 2) + '\n')
} finally {
  agent.destroy()
  child.kill()
  await tx.close?.()
}
process.exit()
