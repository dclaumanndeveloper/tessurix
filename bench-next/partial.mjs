// A page with a part that is the same for everyone and a region of the visitor, which waits 20 ms for its data.
// Tessurix with and without cacheComponents, and Next.js with it. The servers run together and take turns.
import assert from 'node:assert/strict'
import { spawn } from 'node:child_process'
import { once } from 'node:events'
import { writeFile } from 'node:fs/promises'
import { Agent, createServer, request } from 'node:http'
import { createRequire } from 'node:module'
import { cpus } from 'node:os'
import { setTimeout as sleep } from 'node:timers/promises'
import { installedApp } from '../tools/installed-app.mjs'

const require = createRequire(import.meta.url)
const rounds = Number(process.env.ROUNDS ?? 8)
const probe = createServer().listen(0, '127.0.0.1')
await once(probe, 'listening')
const { port } = probe.address()
await new Promise((done) => probe.close(done))
const base = 'http://127.0.0.1:' + port
const env = { ...process.env, NEXT_TELEMETRY_DISABLED: '1', NODE_ENV: 'production' }
const next = (...args) =>
  spawn(process.execPath, [require.resolve('next/dist/bin/next'), ...args], { env, stdio: ['ignore', 'ignore', 'inherit'], windowsHide: true })

const page = `import {h,Defer,cache,cookies} from '@tessurix/runtime'
const Produtos=cache(async()=><ul>{Array.from({length:200},(_,i)=><li><b>Produto {i}</b> <span>{i*7} reais</span></li>)}</ul>,{key:'produtos'})
async function Conta(){const nome=cookies().get('nome')??'visitante';await new Promise(done=>setTimeout(done,20));return <p id="conta">{nome}</p>}
export default function Page(){return <main><h1>Loja</h1><Produtos/><Defer fallback={<p>...</p>}>{()=><Conta/>}</Defer></main>}\n`
const make = async (on) => {
  const app = await installedApp('partial-bench-' + on)
  await app.put('src/pages/_routes.server.ts', 'export const cacheComponents=' + on + '\n')
  await app.put('src/pages/loja.server.tsx', page)
  const built = app.build()
  assert.equal(built.status, 0, built.stdout + built.stderr)
  return app
}
const apps = await Promise.all([make(true), make(false)])
const [code] = await once(next('build', 'bench-next/partial'), 'exit')
assert.equal(code, 0)

const agent = new Agent({ keepAlive: true, maxSockets: 32 })
/** first: until the bytes with the list. total: until the end. */
const get = (url) =>
  new Promise((done, fail) => {
    const start = performance.now()
    request(url, { agent, headers: { cookie: 'nome=Ana' } }, (res) => {
      let body = '', first
      res.on('data', (part) => {
        body += part
        if (!first && body.includes('Produto')) first = performance.now() - start
      })
      res.on('end', () => done({ first, total: performance.now() - start, status: res.statusCode, body }))
    })
      .on('error', fail)
      .end()
  })
const child = next('start', 'bench-next/partial', '-H', '127.0.0.1', '-p', String(port))
try {
  await apps[0].serve('start', (on) =>
    apps[1].serve('start', async (off) => {
      for (let i = 0; i < 200 && !(await get(base).then((r) => r.status === 200, () => false)); i++) await sleep(100)
      const servers = [['Tessurix', on + '/loja'], ['Tessurix sem cacheComponents', off + '/loja'], ['Next.js', base + '/']]
      const samples = {}
      // A fixed time for each one, so the slow server does not make the others wait.
      const run = async (url, ms, parallel) => {
        const list = []
        const start = performance.now()
        await Promise.all(
          Array.from({ length: parallel }, async () => {
            while (performance.now() - start < ms) {
              const { status, body, first, total } = await get(url)
              if (status !== 200 || !/Ana/.test(body) || !body.includes('Produto 199') && !/Produto (<!-- -->|<!--sep-->)199/.test(body)) throw Error(url)
              list.push([first, total])
            }
          }),
        )
        return { list, rate: (list.length / (performance.now() - start)) * 1000 }
      }
      for (const [, url] of servers) await run(url, 3000, 16)
      for (let round = 0; round < rounds; round++)
        for (const [parallel, ms] of [[1, 800], [32, 1200]])
          for (const [name, url] of round % 2 ? servers : servers.toReversed()) {
            const { list, rate } = await run(url, ms, parallel)
            const to = (samples[name + '|' + parallel] ??= { list: [], rates: [] })
            to.list.push(...list)
            to.rates.push(rate)
          }
      const at = (list, q) => Math.round(list.toSorted((a, b) => a - b)[Math.ceil(q * list.length) - 1] * 100) / 100
      const rows = [1, 32].flatMap((parallel) =>
        servers.map(([name]) => {
          const { list, rates } = samples[name + '|' + parallel]
          const [first, total] = [0, 1].map((i) => list.map((item) => item[i]))
          return { servidor: name, paralelas: parallel, 'lista p50': at(first, 0.5), 'lista p95': at(first, 0.95), 'fim p50': at(total, 0.5), 'páginas/s': Math.round(at(rates, 0.5)) }
        }),
      )
      console.table(rows)
      await writeFile(
        'partial-results.json',
        JSON.stringify({ at: new Date(), node: process.version, cpu: cpus()[0].model, cores: cpus().length, next: require('next/package.json').version, rounds, rows }, null, 2) + '\n',
      )
    }),
  )
} finally {
  child.kill()
  agent.destroy()
  await Promise.all(apps.map((app) => app.remove()))
}
