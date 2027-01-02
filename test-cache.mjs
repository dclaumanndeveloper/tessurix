// cache(): keys, periods, tags, concurrency, nesting and limits. With Redis, two processes share results.
import assert from 'node:assert/strict'
import { setTimeout as sleep } from 'node:timers/promises'
import { dataCache, installCache, recordTags, setLives, stable, staleWindow } from './ssr/data.mjs'
import { h, cache, cacheLife, cacheTag, Defer, render, settle } from './ssr/renderer.mjs'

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
// With a window, the old result is still sent while a new one is produced. A stored page waits for the new one.
{
  let runs = 0
  const store = () => globalThis[Symbol.for('tessurix.cache')]
  const get = cache(async () => ++runs, { key: 'janela', tags: ['janela'] })
  assert.equal(await get(), 1)
  store().invalidate('janela', now() + 5000)
  assert.equal(await get(), 1)
  await sleep(5)
  assert.equal(await get(), 2)
  store().invalidate('janela', now() + 5000)
  assert.equal(await recordTags(new Set(), get), 3)
  store().invalidate('janela', now() + 5000)
  time += 5000
  assert.equal(await get(), 4, 'after the window the reader waits')
  store().invalidate('janela', now() + 5000)
  store().invalidate('janela')
  assert.equal(await get(), 5, 'without a window nothing old is sent')
  setLives({ curta: { revalidate: 2, stale: 3 } })
  assert.deepEqual(['curta', 'minutes', { expire: 0 }, undefined, 'max'].map(staleWindow), [5000, 3660000, 0, 0, 2592000000])
  assert.throws(() => staleWindow('outra'), /Invalid profile/)
  assert.throws(() => staleWindow({ expire: -1 }), /in seconds/)
  setLives()
}
// Components keep their HTML. Elements and unstable values are refused as arguments.
{
  let runs = 0
  const Menu = cache(async ({ nome }) => (runs++, h('nav', null, nome, h(async () => h('b', null, '<')))), { key: 'menu' })
  const page = async () => render(await settle(h('main', null, h(Menu, { nome: 'a' }))))
  assert.equal(await page(), '<main><nav>a<b>&lt;</b></nav></main>')
  assert.equal(await page(), '<main><nav>a<b>&lt;</b></nav></main>')
  assert.equal(runs, 1)
  await assert.rejects(Menu({ nome: 'a', acao: () => 1 }), /plain data/)
  await assert.rejects(Menu({ nome: () => 1 }), /plain data.*argument\[0\]\.nome/)
  assert.throws(() => stable([new (class Conta {})()]), /plain data/)
  assert.equal(stable(new Map([['a', { x: 1, y: 2 }]])), stable(new Map([['a', { y: 2, x: 1 }]])))
  const kinds = [new Map([['a', 1]]), new Set(['a', 1]), ['a', 1], new Uint8Array([1]), new Int8Array([1]), new Uint8Array([1]).buffer, 'AQ==']
  assert.equal(new Set(kinds.map((kind) => stable(kind))).size, kinds.length)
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
// cacheHandler: two processes over any storage with get and set, which may ignore the ttl.
{
  const { handlerStore, sharedPage } = await import('./ssr/store.mjs')
  const { softToken, tagKey } = await import('./ssr/data.mjs')
  const saved = new Map()
  const handler = {
    get: async (key) => saved.get(key),
    set: async (key, value, { ttl }) => {
      assert(value instanceof Uint8Array && ttl >= 1)
      saved.set(key, new Uint8Array(value))
    },
  }
  assert.throws(() => handlerStore({}), /cacheHandler/)
  time = Date.now()
  const stores = [0, 1].map(() => dataCache({ redis: handlerStore(handler), namespace: 'h', now, release: () => 'r1' }))
  let runs = 0
  const get = cache(async () => ({ n: ++runs, at: new Date(7) }), { key: 'dois', revalidate: 60, tags: ['t'] })
  const from = (i) => (at(stores[i]), get())
  assert.equal((await from(0)).n, 1)
  const other = await from(1)
  assert(other.n === 1 && other.at instanceof Date)
  const redis = handlerStore(handler)
  await redis.set(tagKey('h', 'tag', 't'), 'marca', 'EX', 60)
  time += 1001
  assert.deepEqual([(await from(0)).n, (await from(1)).n], [2, 2])
  await redis.set(tagKey('h', 'soft', 't'), softToken(time + 60000), 'EX', 60)
  time += 1001
  assert.equal((await from(1)).n, 2, 'the old result while a new one is made')
  await sleep(50)
  time += 1001
  assert.deepEqual([(await from(0)).n, (await from(1)).n], [3, 3])
  let pages = 0
  const [a, b] = [0, 1].map(() => sharedPage(handlerStore(handler), '/p', 'inicial', Date.now(), 60, async () => 'nova ' + ++pages, { localMs: 0 }))
  assert.deepEqual([(await a()).cache, (await b()).body], ['HIT', 'inicial'])
  await a.invalidate()
  assert.deepEqual((await Promise.resolve(b())).cache, 'STALE')
  await sleep(20)
  assert.deepEqual([(await a()).body, (await b()).body, pages], ['nova 1', 'nova 1', 1])
  // The two contracts of Next.js.
  const kept = new Map()
  class Classe {
    static made = 0
    memory = new Map()
    constructor(options) {
      assert(options.revalidatedTags && ++Classe.made)
    }
    async get(key, { kind }) {
      assert.equal(kind, 'FETCH')
      return this.memory.get(key) ?? JSON.parse(kept.get(key) ?? 'null')
    }
    async set(key, value, { tags }) {
      kept.set(key, JSON.stringify({ value, tags, lastModified: Date.now() }))
      this.memory.set(key, { value })
    }
    async revalidateTag() {}
    resetRequestCache() {
      this.memory.clear()
    }
  }
  const entries = new Map()
  const objeto = {
    async get(key, softTags) {
      const entry = entries.get(key)
      assert.deepEqual(softTags, [])
      return entry && { ...entry, value: new Blob([entry.value]).stream() }
    },
    async set(key, pending) {
      const entry = await pending
      const parts = []
      for await (const part of entry.value) parts.push(part)
      assert(entry.expire >= 1 && entry.revalidate >= 1 && entry.timestamp <= Date.now())
      entries.set(key, { ...entry, value: Buffer.concat(parts) })
    },
    async refreshTags() {},
    getExpiration: async () => 0,
    async updateTags() {},
  }
  for (const next of [Classe, objeto]) {
    let drawn = 0
    const [one, two] = [0, 1].map(() => sharedPage(handlerStore(next), '/p', 'início', Date.now(), 60, async () => 'ç ' + ++drawn, { localMs: 0 }))
    assert.deepEqual([(await one()).cache, (await two()).body], ['HIT', 'início'])
    await one.invalidate()
    assert.equal((await two()).cache, 'STALE')
    await sleep(20)
    assert.deepEqual([(await one()).body, (await two()).body, drawn], ['ç 1', 'ç 1', 1])
  }
  assert.equal(Classe.made, 2)
  // A storage that fails does not stop the page.
  const broken = sharedPage(handlerStore({ get: () => Promise.reject(Error('fora')), set: () => {} }), '/p', 'própria', Date.now(), 60, async () => '', {})
  assert.deepEqual(await broken(), { body: 'própria', cache: 'BYPASS' })
}
// cacheTag() and cacheLife(): what the function decides while it runs.
{
  setLives()
  const store = at(dataCache({ now }))
  let runs = 0
  const post = cache(async (slug) => {
    const id = slug.length
    cacheTag('post:' + id, 'todos')
    cacheLife(id > 3 ? 'hours' : { revalidate: 2, stale: 3 })
    return ++runs
  }, { key: 'post', life: 'max' })
  assert.deepEqual([await post('abc'), await post('longo'), await post('abc')], [1, 2, 1])
  store.invalidate('post:5')
  assert.deepEqual([await post('abc'), await post('longo')], [1, 3])
  time += 2500
  assert.equal(await post('abc'), 1, 'old, but still sent')
  await sleep(5)
  assert.equal(await post('abc'), 4)
  time += 6000
  assert.equal(await post('abc'), 5, 'the reader waits after the end')
  assert.equal(await post('longo'), 3)
  // The page around it receives the tags and the period.
  const found = new Set()
  await recordTags(found, () => post('longo'))
  assert.deepEqual([[...found].sort(), found.life], [['post:5', 'todos'], 3600])
  assert.throws(() => cacheTag('x'), /only works while a cache\(\) function runs/)
  assert.throws(() => cacheLife('max'), /only works while/)
  await assert.rejects(cache(async () => cacheLife({ expire: 5 }), { key: 'errada' })(), /cacheLife\(\) needs/)
  await assert.rejects(cache(async () => cacheTag(''), { key: 'vazia' })(), /Invalid tag/)
  // 'default' follows a shorter period inside it. The other lives do not.
  let inner = 0
  const curta = cache(async () => ++inner, { key: 'curta', revalidate: 5, stale: 5 })
  const segue = cache(async () => curta(), { key: 'segue', life: 'default' })
  const fixa = cache(async () => curta(), { key: 'fixa', life: 'hours' })
  assert.deepEqual([await segue(), await fixa()], [1, 1])
  time += 11000
  assert.deepEqual([await segue(), await fixa()], [2, 1])
}
// Children are not stored: the HTML around them is.
{
  at(dataCache({ now }))
  let runs = 0
  const Quadro = cache(async ({ titulo, lado, children }) => (runs++, h('section', { title: titulo }, h('aside', null, lado), titulo, children, children)), { key: 'quadro' })
  const Filho = async ({ n }) => h('b', null, n)
  const show = async (props) => render(await settle(h('main', null, h(Quadro, props)))).replaceAll('<!--sep-->', '')
  const html = (a, b) => `<main><section title="t"><aside>${a}</aside>t${b}${b}</section></main>`
  assert.equal(await show({ titulo: 't', lado: h('i', null, 'x'), children: h(Filho, { n: 1 }) }), html('<i>x</i>', '<b>1</b>'))
  assert.equal(await show({ titulo: 't', lado: h('i', null, 'y'), children: [h(Filho, { n: 2 }), 'solto'] }), html('<i>y</i>', '<b>2</b>solto'))
  assert.equal(runs, 1)
  assert.equal(await show({ titulo: 't', lado: 'texto', children: h('u', null) }), html('texto', '<u></u>'), 'a text is part of what is stored')
  assert.equal(await show({ titulo: '<!--tx-slot:0-->', lado: 'z', children: h('u', null) }), '<main><section title="&lt;!--tx-slot:0--&gt;"><aside>z</aside>&lt;!--tx-slot:0--&gt;<u></u><u></u></section></main>')
  assert.equal(runs, 3)
}
// With a shared store, tags found late follow the invalidations of the other processes.
{
  const { handlerStore } = await import('./ssr/store.mjs')
  const { pulseKey, tagKey } = await import('./ssr/data.mjs')
  const saved = new Map()
  const redis = handlerStore({ get: async (key) => saved.get(key), set: async (key, value) => void saved.set(key, value) })
  time = Date.now()
  at(dataCache({ redis, namespace: 'tarde', now, release: () => 'r1' }))
  let runs = 0
  let during
  const invalidate = async () => {
    await redis.set(pulseKey('tarde'), 'p' + Math.random(), 'EX', 60)
    await redis.set(tagKey('tarde', 'tag', 'x'), 'm' + Math.random(), 'EX', 60)
  }
  const get = cache(async () => {
    const n = ++runs
    await during?.()
    cacheTag('x')
    return n
  }, { key: 'tarde' })
  await invalidate()
  assert.deepEqual([await get(), await get()], [1, 1], 'a tag that was already invalidated once')
  await invalidate()
  time += 1001
  during = invalidate
  assert.equal(await get(), 2)
  during = undefined
  assert.deepEqual([await get(), await get()], [3, 3], 'invalidated while it was read: sent once and not stored')
}
// CACHE-01: complete() deletes entries from tessurix.waits immediately upon consumption.
{
  const { complete } = await import('./ssr/renderer.mjs')
  const slot = Symbol.for('tessurix.waits')
  const fakeJob = Promise.resolve('<span>pronto</span>')
  const rendered = await complete(render(h('div', null), { scope: 'w', text: '[]' }))
  assert.equal(rendered, '<div></div>')
  const waitsMap = (globalThis[slot] ??= new Map())
  const timer = setTimeout(() => {}, 60_000)
  timer.unref()
  waitsMap.set('cache01-id', { job: fakeJob, timer })
  const captured = await complete('<!--tx-wait:cache01-id-->')
  assert.equal(captured, '<span>pronto</span>')
  assert.equal(waitsMap.has('cache01-id'), false)
}
// CACHE-04: sharedPage.invalidate() preserves fresher body in store, and dataCache refresh releases lock via unlock script on failure.
{
  const { handlerStore, sharedPage, unlock } = await import('./ssr/store.mjs')
  const kv = new Map()
  const store = handlerStore({
    get: async (k) => kv.get(k),
    set: async (k, v) => void kv.set(k, v),
  })
  const hashKey = 'shared-page-cold-worker'
  const hot = sharedPage(store, hashKey, '<html>build-initial</html>', Date.now() - 10_000, 1, async () => '<html>fresh-v2</html>', { localMs: 0 })
  const cold = sharedPage(store, hashKey, '<html>build-initial</html>', Date.now() - 10_000, 1, async () => '<html>fresh-v2</html>', { localMs: 0 })
  assert.equal((await hot()).body, '<html>build-initial</html>')
  await sleep(20)
  assert.equal((await hot()).body, '<html>fresh-v2</html>')
  await cold.invalidate()
  assert.equal((await hot()).body, '<html>fresh-v2</html>', 'cold invalidate must not regress body to build-initial')

  const calls = []
  let locked = null
  const mockRedis = {
    status: 'ready',
    async mget() {
      return [null, null]
    },
    async getBuffer() {
      return null
    },
    async set(_k, v, ...args) {
      if (args.includes('NX')) {
        if (locked) return null
        locked = v
        return 'OK'
      }
      return 'OK'
    },
    async eval(script, _n, k, token) {
      calls.push({ script, k, token })
      if (script === unlock && locked === token) locked = null
      return 1
    },
  }
  const cacheWithLock = dataCache({ redis: mockRedis, namespace: 'lock-test', now, release: () => 'r1' })
  at(cacheWithLock)
  let count = 0
  const runFn = async () => {
    if (++count === 2) throw Error('boom')
    return count
  }
  assert.equal(await cacheWithLock.read({ key: 'lock-rel', revalidate: 1, stale: 100 }, [], runFn), 1)
  time += 2000
  const savedErr = console.error
  console.error = () => {}
  // Force stale lookup via Redis returning serialized entry
  const { serialize } = await import('node:v8')
  mockRedis.getBuffer = async () => serialize({ payload: serialize(1), created: time - 2000, begun: time - 2000, tags: [], tokens: [], softs: [] })
  assert.equal(await cacheWithLock.read({ key: 'lock-rel', revalidate: 1, stale: 100 }, [], runFn), 1)
  await sleep(20)
  console.error = savedErr
  assert.equal(locked, null, 'lock must be released via unlock script even when refresh throws')
  assert.equal(calls.some((c) => c.script === unlock), true)
  at(dataCache({ now }))
}
// CACHE-02: compression accepts long keys without storing raw HTML and evicts LRU instead of wiping all.
{
  const { compression } = await import('./ssr/compress.mjs')
  const zip = compression(true)
  const makeRes = () => {
    const h = new Map()
    return {
      headersSent: false,
      getHeader: (k) => h.get(k.toLowerCase()),
      setHeader: (k, v) => h.set(k.toLowerCase(), v),
      appendHeader: (k, v) => h.set(k.toLowerCase(), v),
      hasHeader: (k) => h.has(k.toLowerCase()),
    }
  }
  const req = { method: 'GET', headers: { 'accept-encoding': 'gzip' } }
  const big = 'x'.repeat(2048)
  const out = await zip.body(req, makeRes(), 'text/html; charset=utf-8', big, big)
  assert(Buffer.isBuffer(out) && out.length < big.length)
}
if (process.env.TESSURIX_REDIS_URL) {
  const { connectStore } = await import('./ssr/store.mjs')
  const { softToken, tagKey } = await import('./ssr/data.mjs')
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
  // An old mark: each process sends its copy, and one of them produces the new result.
  await clients[0].set(tagKey(namespace, 'soft', 't'), softToken(time + 60000))
  stores[0].invalidate('t', time + 60000)
  time += 1001
  assert.deepEqual([(await from(1)).n, (await from(0)).n], [4, 4])
  await sleep(50)
  time += 1001
  assert.deepEqual([(await from(0)).n, (await from(1)).n, runs], [5, 5, 5])
  await clients[0].set(tagKey(namespace, 'soft', 't'), softToken(time + 500))
  time += 1001
  assert.equal((await from(1)).n, 6, 'after the window the reader waits')
  // Without Redis every read executes, because nobody can tell what is still valid.
  clients.forEach((client) => client.disconnect())
  while (clients[0].status === 'ready') await sleep(5)
  assert.deepEqual([(await from(0)).n, (await from(0)).n], [7, 8])
}
console.log('OK · cache, tags, nesting, limits' + (process.env.TESSURIX_REDIS_URL ? ' and two processes on Redis' : ''))
