import assert from 'node:assert/strict'
import { createRequire } from 'node:module'
import { spawn } from 'node:child_process'
import { createServer } from 'node:net'
import { once } from 'node:events'
import { setTimeout as sleep } from 'node:timers/promises'
import { writeFile } from 'node:fs/promises'
import { cpus } from 'node:os'
import { chromium } from 'playwright'
import axe from 'axe-core'
import { startTessurix } from './tools/instance.mjs'
import { fixtures, sessions } from './bench-next/sustained.mjs'
import { version } from './ssr/operations.mjs'
const require = createRequire(import.meta.url)
assert(process.env.TESSURIX_TEST_CONTAINER && process.env.TESSURIX_REDIS_URL?.startsWith('redis://:'))
const plan = JSON.parse(
  (await import('node:child_process')).execFileSync(
    process.execPath,
    ['tools/project.mjs', 'migrate-next', 'bench-next'],
    { encoding: 'utf8' },
  ),
)
for (const path of [
  'src/pages/journal/[slug]/index.server.tsx',
  'src/pages/workspace/index.tsx',
  'src/pages/api/workspace.server.ts',
])
  assert(
    plan.some((row) => row.target === path),
    path,
  )
const users = (await fixtures()).slice(0, 2)
const accounts = JSON.stringify(users.map((u) => u.account))
const probe = createServer().listen(0, '127.0.0.1')
await once(probe, 'listening')
const { port } = probe.address()
await new Promise((ok) => probe.close(ok))
const base = 'http://127.0.0.1:' + port
const next = (args, start = false) => {
  const env = { ...process.env, NEXT_TELEMETRY_DISABLED: '1', NODE_ENV: 'production' }
  for (const key of Object.keys(env))
    if (
      key.startsWith('TESSURIX_') &&
      (!start ||
        !['TESSURIX_REDIS_URL', 'TESSURIX_CACHE_NAMESPACE', 'TESSURIX_TEST_CONTAINER'].includes(key))
    )
      delete env[key]
  if (start) Object.assign(env, { TX_BENCH_ORIGIN: base, TESSURIX_BENCH_ACCOUNTS: accounts })
  return spawn(process.execPath, [require.resolve('next/dist/bin/next'), ...args], {
    env,
    windowsHide: true,
    stdio: 'inherit',
  })
}
if (!process.argv.includes('--skip-build'))
  assert.equal((await once(next(['build', 'bench-next', '--webpack']), 'exit'))[0], 0)
const tx = await startTessurix({
  TESSURIX_ACCOUNTS: accounts,
  TESSURIX_ORIGIN: '',
  TESSURIX_SSO: '',
  TESSURIX_ACCOUNT: '',
})
const child = next(['start', 'bench-next', '-H', '127.0.0.1', '-p', String(port)], true)
let browser
const results = {
  at: new Date(),
  version,
  next: require('next/package.json').version,
  node: process.version,
  cpu: cpus()[0].model,
  samples: 100,
  results: {},
}
try {
  for (let i = 0; i < 150; i++) {
    if (child.exitCode !== null) throw Error('Next exited')
    if (
      await fetch(base + '/workspace').then(
        (r) => r.ok,
        () => false,
      )
    )
      break
    await sleep(150)
  }
  const tokens = await sessions(tx.url, users)
  browser = await chromium.launch({ channel: process.env.BROWSER_CHANNEL || 'msedge' })
  for (const [name, url] of Object.entries({ Tessurix: tx.url, Next: base })) {
    const out = (results.results[name] = {})
    const get = (path, init) => fetch(url + path, { ...init, signal: AbortSignal.timeout(10000) })
    const api = '/api/workspace'
    const post = (cookie, qty) =>
      get(api, {
        method: 'POST',
        headers: { cookie, origin: url, 'content-type': 'application/json' },
        body: JSON.stringify({ qty, account: 'ignored' }),
      })
    assert.equal((await get(api)).status, 401, name)
    assert.equal((await post('', 2)).status, 401)
    for (const { cookie, name: account } of tokens) {
      const r = await get(api, { headers: { cookie } })
      assert.equal(r.status, 200)
      assert.match(r.headers.get('cache-control') ?? '', /no-store/)
      assert.deepEqual(await r.json(), { account })
      assert.deepEqual(await (await post(cookie, 3)).json(), { account, total: 75 })
      assert.equal((await post(cookie, -2)).status, 422)
    }
    assert.equal((await get('/journal/missing')).status, 404)
    const cached = await get('/journal/cache')
    out.cache = cached.headers.get('x-tessurix-cache') ?? cached.headers.get('x-nextjs-cache')
    assert.match(out.cache ?? '', /HIT|STALE|MISS/)
    for (const path of ['/journal/cache', '/workspace']) {
      const context = await browser.newContext()
      try {
        const cookie = tokens[0].cookie
        await context.addCookies([
          { name: cookie.split('=')[0], value: cookie.slice(cookie.indexOf('=') + 1), url },
        ])
        const page = await context.newPage()
        page.setDefaultTimeout(12000)
        const errors = []
        page.on('pageerror', (e) => errors.push(e.message))
        await page.goto(url + path, { waitUntil: 'networkidle' })
        const js = await page.evaluate(() =>
          performance
            .getEntriesByType('resource')
            .filter((e) => new URL(e.name).pathname.endsWith('.js'))
            .reduce((n, r) => n + r.transferSize, 0),
        )
        await page.evaluate(axe.source)
        const violations = await page.evaluate(async () =>
          (
            await window.axe.run(document, {
              runOnly: { type: 'tag', values: ['wcag2a', 'wcag2aa', 'wcag21aa'] },
            })
          ).violations.map((v) => v.id),
        )
        out[path] = { js, violations }
        if (path === '/workspace') {
          await page.getByLabel('Quantidade').fill('3')
          await page.getByRole('button', { name: 'Calcular' }).click()
          await page.getByText(tokens[0].name + ' · R$ 75', { exact: true }).waitFor()
        } else {
          await page.getByRole('heading', { name: 'Cache de páginas' }).waitFor()
          await page.getByRole('link', { name: 'Rotas por arquivos' }).click()
          await page.getByRole('heading', { name: 'Rotas por arquivos' }).waitFor()
        }
        assert.deepEqual(errors, [])
        assert.deepEqual(violations, [], name + path)
      } finally {
        await context.close()
      }
    }
    for (const path of ['/journal/cache', api]) {
      const ms = []
      for (let i = -10; i < results.samples; i++) {
        const t = performance.now()
        const res = await get(path, {
          headers: {
            'accept-encoding': 'identity',
            ...(path === api ? { cookie: tokens[0].cookie } : {}),
          },
        })
        await res.arrayBuffer()
        assert.equal(res.status, 200)
        if (i >= 0) ms.push(performance.now() - t)
      }
      ms.sort((a, b) => a - b)
      out[path] = {
        ...out[path],
        ...Object.fromEntries([50, 95, 99].map((p) => ['p' + p, Number(ms[p - 1].toFixed(3))])),
      }
    }
    console.log(name, JSON.stringify(out))
  }
  const logout = await fetch(tx.url + '/_actions/logout', {
    method: 'POST',
    headers: {
      origin: tx.url,
      cookie: tokens[0].cookie,
      'x-tessurix-action': '1',
      'content-type': 'application/json',
    },
    body: '{}',
  })
  assert.equal(logout.status, 200)
  for (const url of [tx.url, base])
    assert.equal(
      (await fetch(url + '/api/workspace', { headers: { cookie: tokens[0].cookie } })).status,
      401,
    )
  await writeFile('phase5-results.json', JSON.stringify(results, null, 2) + '\n')
} finally {
  child.kill()
  tx.close()
  await browser?.close()
}
