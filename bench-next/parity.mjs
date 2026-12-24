// Redirects, rewrites, headers and after() with the same rules in Tessurix and Next.js.
// The two servers run together and take turns, so a slow moment of the machine reaches both.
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
const rounds = Number(process.env.ROUNDS ?? 10)
const listen = async (server) => {
  server.listen(0, '127.0.0.1')
  await once(server, 'listening')
  return server.address().port
}
const legacy = createServer((_req, res) => res.end('<h1>antigo</h1>'))
const old = 'http://127.0.0.1:' + (await listen(legacy))
const probe = createServer()
const port = await listen(probe)
await new Promise((done) => probe.close(done))
const base = 'http://127.0.0.1:' + port
const env = { ...process.env, NEXT_TELEMETRY_DISABLED: '1', NODE_ENV: 'production', PARITY_LEGACY: old }
const next = (...args) =>
  spawn(process.execPath, [require.resolve('next/dist/bin/next'), ...args], { env, stdio: ['ignore', 'ignore', 'inherit'], windowsHide: true })

const app = await installedApp('paridade-bench')
await app.put(
  'src/pages/_routes.server.ts',
  `const rules=Array.from({length:50},(_,i)=>({source:'/regra-'+i+'/:path*',destination:'/artigo/:path*',permanent:true}))
export const redirects=[...rules,{source:'/velho/:slug',destination:'/artigo/:slug',permanent:true}]
export const rewrites=[{source:'/noticia/:slug',destination:'/artigo/:slug'},{source:'/antigo/:path*',destination:'${old}/:path*'}]
export const headers=[{source:'/:path*',headers:[{key:'X-Site',value:'um'}]}]\n`,
)
await app.put(
  'src/pages/artigo/[slug].server.tsx',
  `import {h,type ServerProps} from '@tessurix/runtime'\nexport default function Artigo({params}:ServerProps<{slug:string}>){return <main><h1>{params.slug}</h1></main>}\n`,
)
await app.put(
  'src/pages/api/depois.server.ts',
  `import {after} from '@tessurix/runtime'\nlet total=0\nexport function GET(){after(()=>{total++});return Response.json({ok:true,total:total>-1})}\n`,
)
const built = app.build()
assert.equal(built.status, 0, built.stdout + built.stderr)
const [code] = await once(next('build', 'bench-next/parity', '--webpack'), 'exit')
assert.equal(code, 0)

const agent = new Agent({ keepAlive: true, maxSockets: 16 })
const get = (url) =>
  new Promise((done, fail) => {
    const start = performance.now()
    request(url, { agent }, (res) => {
      let body = ''
      res.on('data', (part) => (body += part))
      res.on('end', () => done({ ms: performance.now() - start, status: res.statusCode, headers: res.headers, body }))
    })
      .on('error', fail)
      .end()
  })
const cases = {
  'página dinâmica': ['/artigo/um', 200, '<h1>um</h1>'],
  'redirecionamento, 51 regras': ['/velho/um', 308, ''],
  'reescrita interna': ['/noticia/um', 200, '<h1>um</h1>'],
  'reescrita para outro servidor': ['/antigo/x', 200, 'antigo'],
  'handler com after()': ['/api/depois', 200, '"ok":true'],
}
const child = next('start', 'bench-next/parity', '-H', '127.0.0.1', '-p', String(port))
try {
  await app.serve('start', async (url) => {
    for (let i = 0; i < 200; i++) {
      if (await get(base + '/artigo/um').then((r) => r.status === 200, () => false)) break
      await sleep(100)
    }
    const servers = [
      ['Tessurix', url],
      ['Next.js', base],
    ]
    const samples = {}
    const run = async (target, status, count, parallel) => {
      const times = []
      await Promise.all(
        Array.from({ length: parallel }, async (_, i) => {
          for (let n = i; n < count; n += parallel) {
            const answer = await get(target)
            if (answer.status !== status) throw Error(target + ' ' + answer.status)
            times.push(answer.ms)
          }
        }),
      )
      return times
    }
    for (const [name, origin] of servers)
      for (const [path, status, body] of Object.values(cases)) {
        const answer = await get(origin + path)
        assert.equal(answer.status, status, name + ' ' + path)
        assert(answer.body.includes(body), name + ' ' + path + ' ' + answer.body.slice(0, 200))
        if (status === 200 && !path.startsWith('/antigo')) assert.equal(answer.headers['x-site'], 'um', name + ' ' + path)
        if (status === 308) assert.equal(answer.headers.location, '/artigo/um')
        await run(origin + path, status, 1000, 8)
      }
    for (let round = 0; round < rounds; round++)
      for (const [label, [path, status]] of Object.entries(cases))
        for (const [parallel, count] of [[1, 150], [16, 400]])
          for (const [name, origin] of round % 2 ? servers : servers.toReversed())
            (samples[[label, parallel, name].join('|')] ??= []).push(...(await run(origin + path, status, count, parallel)))
    const at = (key, q) => {
      const list = samples[key].sort((a, b) => a - b)
      return Math.round(list[Math.ceil(q * list.length) - 1] * 100) / 100
    }
    const rows = Object.keys(cases).flatMap((label) =>
      [1, 16].map((parallel) => {
        const row = { caso: label, paralelas: parallel }
        for (const q of [0.5, 0.95])
          for (const [name] of servers) row[name + ' p' + q * 100] = at([label, parallel, name].join('|'), q)
        return row
      }),
    )
    console.table(rows)
    await writeFile(
      'parity-results.json',
      JSON.stringify({ at: new Date(), node: process.version, cpu: cpus()[0].model, cores: cpus().length, next: require('next/package.json').version, rounds, rows }, null, 2) + '\n',
    )
  })
} finally {
  child.kill()
  agent.destroy()
  legacy.close()
  await app.remove()
}
