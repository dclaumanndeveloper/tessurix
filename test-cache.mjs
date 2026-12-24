// cache(): keys, periods, tags, concurrency, nesting and limits. With Redis, two processes share results.
import assert from 'node:assert/strict'
import { setTimeout as sleep } from 'node:timers/promises'
import { dataCache, installCache, recordTags, stable } from './ssr/data.mjs'
import { h, cache, Defer, render, settle } from './ssr/renderer.mjs'

let time = 1e12
const now = () => time
const at = (store) => installCache(store)
at(dataCache({ now }))
{
  let runs = 0
  const get = cache(async (filter, page = 1) => ({ filter, page, n: ++runs, at: new Date(5) }), {
    key: 'lista',
    revalidate: 10,
    tags: (filter) => ['lista', 'cor:' + filter.cor],
  })
  const [a, b] = await Promise.all([get({ cor: 'azul', x: 1 }), get({ x: 1, cor: 'azul' })])
  assert.deepEqual([a.n, b.n, runs], [1, 1, 1])
  // Each reader has its own copy, with the types of the original.
  assert(a !== b && a.at instanceof Date)
  a.n = 99
  assert.equal((await get({ cor: 'azul', x: 1 })).n, 1)
  assert.equal((await get({ cor: 'verde' })).n, 2)
  // Old: sent once more while the new one is produced. Too old: the reader waits.
  time += 11000
  assert.equal((await get({ cor: 'azul', x: 1 })).n, 1)
  await sleep(5)
  assert.equal((await get({ cor: 'azul', x: 1 })).n, 3)
  time += 20000
  assert.equal((await get({ cor: 'azul', x: 1 })).n, 4)
  globalThis[Symbol.for('tessurix.cache')].invalidate('cor:azul')
  assert.equal((await get({ cor: 'azul', x: 1 })).n, 5)
  assert.equal((await get({ cor: 'azul', x: 1 })).n, 5)
}
// Failures are not stored. After a failed refresh the last value stays.
{
  let fail = true,
    runs = 0
  const get = cache(
    async () => {
      runs++
      if (fail) throw Error('banco')
      return runs
    },
    { key: 'falha', revalidate: 1, stale: 100 },
  )
  await assert.rejects(get(), /banco/)
  fail = false
  assert.equal(await get(), 2)
  fail = true
  time += 2000
  const error = console.error
  const logged = []
  console.error = (...args) => logged.push(args.join(' '))
  assert.equal(await get(), 2)
  await sleep(5)
  assert.match(logged[0], /cache\("falha"\).*banco/)
  assert.equal(await get(), 2)
  await sleep(5)
  console.error = error
}
// A result that started before the invalidation is not stored, and later readers do not wait for it.
{
  let runs = 0
  const get = cache(
    async () => {
      const n = ++runs
      await sleep(n === 1 ? 30 : 1)
      return n
    },
    { key: 'corrida', tags: ['corrida'] },
  )
  const first = get()
  await sleep(5)
  globalThis[Symbol.for('tessurix.cache')].invalidate('corrida')
  assert.equal(await get(), 2)
  assert.equal(await first, 1)
  assert.equal(await get(), 2)
}
// What was read inside also refreshes what is outside, up to the page.
{
  let runs = 0
  const inner = cache(async () => ++runs, { key: 'dentro', tags: ['dentro'] })
  const outer = cache(async () => 'v' + (await inner()), { key: 'fora', tags: ['fora'] })
  const tags = new Set()
  assert.equal(await recordTags(tags, outer), 'v1')
  assert.deepEqual([...tags].sort(), ['dentro', 'fora'])
  tags.clear()
  await recordTags(tags, outer)
  assert.deepEqual([...tags].sort(), ['dentro', 'fora'])
  globalThis[Symbol.for('tessurix.cache')].invalidate('dentro')
  assert.equal(await outer(), 'v2')
  globalThis[Symbol.for('tessurix.cache')].invalidate('fora')
  assert.equal(await outer(), 'v2')
  assert.equal(await outer(), 'v2')
}
// Components keep their HTML. Elements and unstable values are refused as arguments.
{
  let runs = 0
  const Menu = cache(async ({ nome }) => (runs++, h('nav', null, nome, h(async () => h('b', null, '<')))), { key: 'menu' })
  const page = async () => render(await settle(h('main', null, h(Menu, { nome: 'a' }))))
  assert.equal(await page(), '<main><nav>a<b>&lt;</b></nav></main>')
  assert.equal(await page(), '<main><nav>a<b>&lt;</b></nav></main>')
  assert.equal(runs, 1)
  await assert.rejects(Menu({ nome: 'a', children: [h('p', null)] }), /cannot receive elements: menu/)
  await assert.rejects(Menu({ nome: () => 1 }), /plain data.*argument\[0\]\.nome/)
  assert.throws(() => stable([new Map()]), /plain data/)
  assert.notEqual(stable(['1']), stable([1]))
  assert.notEqual(stable([undefined]), stable([null]))
  // Without regions, a deferred part is part of the HTML.
  const tree = () => h('p', null, h(Defer, { fallback: '…' }, async () => h('i', null, 'fim')))
  assert.equal(render(await settle(tree())), '<p><i>fim</i></p>')
  const regions = []
  assert.match(render(await settle(tree(), regions)), /^<p><div class="contents" data-tx-defer="0" aria-busy="true">…<\/div><\/p>$/)
  assert.equal(render(await settle(regions[0].view(), regions)), '<i>fim</i>')
}
// The memory has a limit, and the most recently read results stay.
{
  at(dataCache({ now, maxBytes: 8000 }))
  let runs = 0
  const get = cache(async (n) => (runs++, 'x'.repeat(900) + n), { key: 'grande' })
  for (let i = 0; i < 8; i++) await get(i)
  await get(0)
  await get(8)
  await get(9)
  runs = 0
  await get(0)
  await get(9)
  assert.equal(runs, 0)
  await get(1)
  assert.equal(runs, 1)
}
if (process.env.TESSURIX_REDIS_URL) {
  const { connectStore } = await import('./ssr/store.mjs')
  const { tagKey } = await import('./ssr/data.mjs')
  const clients = [0, 1].map(() => connectStore(process.env.TESSURIX_REDIS_URL))
  for (const client of clients) while (client.status !== 'ready') await sleep(10)
  const namespace = 'teste-' + Math.random()
  const stores = clients.map((redis) => dataCache({ redis, namespace, now, release: () => 'r1' }))
  let runs = 0
  const get = cache(async () => ({ n: ++runs, at: new Date(7) }), { key: 'dois', revalidate: 60, tags: ['t'] })
  const from = (i) => (at(stores[i]), get())
  assert.equal((await from(0)).n, 1)
  const other = await from(1)
  assert(other.n === 1 && other.at instanceof Date)
  // The first process invalidates. The second one sees it at once in a stored page, and in up to 1 s elsewhere.
  await clients[0].set(tagKey(namespace, 'tag', 't'), 'novo')
  stores[0].invalidate('t')
  assert.equal((await from(0)).n, 2)
  at(stores[1])
  assert.equal((await recordTags(new Set(), get)).n, 2)
  await clients[0].set(tagKey(namespace, 'tag', 't'), 'outro')
  assert.equal((await from(1)).n, 2)
  time += 1001
  assert.equal((await from(1)).n, 3)
  // One process refreshes an old result, and the other one receives it.
  time += 61000
  assert.deepEqual([(await from(0)).n, (await from(1)).n], [3, 3])
  await sleep(50)
  assert.deepEqual([(await from(0)).n, (await from(1)).n, runs], [4, 4, 4])
  // Without Redis every read executes, because nobody can tell what is still valid.
  clients.forEach((client) => client.disconnect())
  while (clients[0].status === 'ready') await sleep(5)
  assert.deepEqual([(await from(0)).n, (await from(0)).n], [5, 6])
}
console.log('OK · cache, tags, nesting, limits' + (process.env.TESSURIX_REDIS_URL ? ' and two processes on Redis' : ''))
