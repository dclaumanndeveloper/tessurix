// Shared results of cache(): one store per process, optionally backed by Redis.
import { AsyncLocalStorage } from 'node:async_hooks'
import { createHash, randomUUID } from 'node:crypto'
import { deserialize, serialize } from 'node:v8'
import { alone } from './fetch.mjs'
import { forever, requests, withoutVisitor } from './request.mjs'
import { unlock } from './store.mjs'

const digest = (text) => createHash('sha256').update(text).digest('hex')
const slot = Symbol.for('tessurix.cache')
const month = 86400 * 30
/** Seconds until the refresh, and seconds in which the old result is still sent. */
const lives = {
  default: [900, month],
  seconds: [1, 60],
  minutes: [60, 3600],
  hours: [3600, 86400],
  days: [86400, 86400 * 7],
  weeks: [86400 * 7, month],
  max: [month, month],
}
const own = new Map()
/** Checked `cacheLife` of _routes.server.ts: the names of the project, which may replace the ready ones. */
export function setLives(profiles = {}) {
  own.clear()
  for (const [name, { revalidate, stale = revalidate, ...rest }] of Object.entries(profiles)) {
    if (Object.keys(rest).length) throw Error('Unknown option in cacheLife.' + name + ': ' + Object.keys(rest)[0])
    if (!Number.isSafeInteger(revalidate) || revalidate < 1 || !Number.isSafeInteger(stale) || stale < 0)
      throw Error('cacheLife.' + name + ' needs revalidate and stale in seconds')
    own.set(name, [revalidate, stale])
  }
}
/** Milliseconds in which old content may still be sent after revalidateTag(tag, profile). */
export function staleWindow(profile) {
  if (profile === undefined) return 0
  let expire = profile?.expire
  if (typeof profile === 'string') {
    if (!own.has(profile) && !Object.hasOwn(lives, profile)) throw Error('Invalid profile in revalidateTag(): ' + profile)
    const [revalidate, stale] = own.get(profile) ?? lives[profile]
    expire = revalidate + stale
  }
  if (!Number.isSafeInteger(expire) || expire < 0) throw Error('revalidateTag() needs a profile or { expire } in seconds')
  return Math.min(expire, month) * 1000
}
/** Mark of a tag that is old but may still be sent, and when that ends. */
export const softToken = (until) => randomUUID() + ':' + until
export const softEnd = (token) => Number(token.split(':')[1])
const local = 1000
// The page or cached function that is reading, so it is refreshed together with what it read.
const reader = new AsyncLocalStorage()
/** Milliseconds until the refresh and in which the old result is still sent, from a name or from { revalidate, stale }. */
function period(life, where) {
  if (typeof life === 'string') {
    if (!own.has(life) && !Object.hasOwn(lives, life)) throw Error('Invalid life in ' + where + ': ' + life)
    const [revalidate, stale] = own.get(life) ?? lives[life]
    return { revalidate: revalidate * 1000, stale: stale * 1000 }
  }
  const { revalidate, stale = revalidate, ...rest } = life ?? {}
  if (Object.keys(rest).length || revalidate === undefined) throw Error(where + ' needs a name, or { revalidate, stale } in seconds')
  return { revalidate: seconds(revalidate, 'revalidate', where), stale: seconds(stale, 'stale', where) }
}
function inside(name) {
  const place = requests.get()?.place
  if (place === 'private') return
  const around = reader.getStore()
  if (!around?.cached) throw Error(name + ' only works while a cache() function runs')
  return around
}
/** cacheTag(): tags that depend on the data that was read. */
function addTags(names) {
  const around = inside('cacheTag()')
  for (const name of names) if (typeof name !== 'string' || !name || name.length > 256) throw Error('Invalid tag in cacheTag()')
  around?.add(names)
}
/** cacheLife(): a period that depends on the data that was read. In privateCache(), stale is the time in the browser. */
function setLife(life) {
  const around = inside('cacheLife()')
  if (around) {
    around.life = period(life, 'cacheLife()')
    return
  }
  const fill = requests.get().fill
  const time = typeof life === 'string' ? (life === 'seconds' ? 30 : 300) : life?.stale
  if (!Number.isSafeInteger(time) || time < 0) throw Error('cacheLife() inside privateCache() needs { stale } in seconds')
  fill.stale = Math.min(fill.stale, time)
}
export const tagKey = (namespace, type, value) =>
  'tessurix:invalid:' + digest(JSON.stringify([namespace, type, value]))
/** Changes before each invalidation. It tells whether one happened while a function was still finding its tags. */
export const pulseKey = (namespace) => tagKey(namespace, 'pulse', '')

/**
 * Runs a page that will be stored. tags receives the tags of the cached data it used, and in life its shortest interval.
 * since() is when revalidatePath() last named the page: it does not use data that was read before.
 */
export function recordTags(tags, run, since = reader.getStore()?.since) {
  const add = (found, _, life = Infinity) => {
    found.forEach((tag) => tags.add(tag))
    if (life < (tags.life ?? Infinity)) tags.life = life
  }
  return reader.run({ add, since }, run)
}

/** The same arguments always give the same text. Values without a stable form are refused. */
export function stable(value, path = 'argument') {
  if (value === null || typeof value === 'boolean' || typeof value === 'string') return JSON.stringify(value)
  if (value === undefined) return 'u'
  if (typeof value === 'number') return Object.is(value, -0) ? '0' : 'n' + value
  if (typeof value === 'bigint') return 'b' + value
  if (value instanceof Date) return 'd' + value.getTime()
  if (value instanceof URLSearchParams) return 'q' + JSON.stringify([...value])
  if (value instanceof Map) return 'm' + stable([...value].flat(), path)
  if (value instanceof Set) return 's' + stable([...value], path)
  if (value instanceof ArrayBuffer) return 'ab' + Buffer.from(value).toString('base64')
  if (ArrayBuffer.isView(value) && !(value instanceof DataView))
    return 'v' + value.constructor.name + Buffer.from(value.buffer, value.byteOffset, value.byteLength).toString('base64')
  if (Array.isArray(value)) return '[' + value.map((item, i) => stable(item, path + '[' + i + ']')).join() + ']'
  const proto = typeof value === 'object' && Object.getPrototypeOf(value)
  if ((proto === Object.prototype || proto === null) && !Object.getOwnPropertySymbols(value).length)
    return (
      '{' +
      Object.keys(value)
        .sort()
        .filter((key) => value[key] !== undefined)
        .map((key) => JSON.stringify(key) + ':' + stable(value[key], path + '.' + key))
        .join() +
      '}'
    )
  throw Error('cache() only accepts plain data. Check ' + path)
}
function seconds(value, name, where = 'cache()') {
  if (value !== undefined && (!Number.isSafeInteger(value) || value < (name === 'stale' ? 0 : 1)))
    throw Error('Invalid ' + name + ' in ' + where)
  return value === undefined ? Infinity : value * 1000
}

// What each request already read with privateCache().
const visits = new WeakMap()
export function dataCache({
  redis,
  namespace = 'local',
  release = () => '',
  waitUntil,
  now = Date.now,
  maxBytes = 64 * 1024 * 1024,
  failed = (key, error) => console.error('cache("' + key + '") refresh failed; retaining the last value', error),
} = {}) {
  const entries = new Map()
  const running = new Map()
  let bytes = 0
  // Order of the invalidations in this process. A result that started before one of its tags is old.
  let clock = 0,
    floor = 0
  const invalidated = new Map()
  const softened = new Map()

  function remove(id) {
    bytes -= entries.get(id)?.payload.length ?? 0
    entries.delete(id)
  }
  function keep(id, entry) {
    remove(id)
    if (!maxBytes) return
    if (entry.payload.length > maxBytes / 8)
      return console.warn('[tessurix] A cache() result is too large to keep: ' + entry.payload.length + ' bytes')
    entries.set(id, entry)
    bytes += entry.payload.length
    for (const old of entries.keys()) {
      if (bytes <= maxBytes) break
      remove(old)
    }
  }
  const current = (entry) =>
    entry.clock >= floor && entry.tags.every((tag) => (invalidated.get(tag) ?? 0) <= entry.clock)
  /** The marks of each tag: the ones that discard the result, then the ones that only make it old. */
  const tokens = async (tags) => {
    if (!tags.length) return [[], []]
    const found = await redis.mget(...['tag', 'soft'].flatMap((type) => tags.map((tag) => tagKey(namespace, type, tag))))
    return [found.slice(0, tags.length), found.slice(tags.length)]
  }
  const matches = (entry, [found]) => entry.tags.every((_, i) => (entry.tokens[i] ?? null) === found[i])
  /** When an entry with an old mark can no longer be sent. */
  const ending = (entry, [, found]) =>
    Math.min(...found.map((token, i) => (token && token !== entry.softs[i] ? softEnd(token) : Infinity)))
  const until = (entry) =>
    Math.min(
      entry.until ?? Infinity,
      ...entry.tags.map((tag) => (softened.get(tag)?.clock > entry.clock ? softened.get(tag).until : Infinity)),
    )

  /** exact: a stored page is being built, so this process asks Redis again instead of trusting its copy. */
  async function lookup(id, exact, fresh, since) {
    let entry = entries.get(id)
    if (entry && (!current(entry) || entry.begun <= since)) {
      remove(id)
      entry = undefined
    }
    if (entry) {
      // The oldest reads leave first.
      entries.delete(id)
      entries.set(id, entry)
    }
    if (!redis) return entry
    // Another process may have refreshed it.
    if (entry && now() - entry.created >= (entry.life?.revalidate ?? fresh)) entry = undefined
    if (entry && !exact && now() - entry.checked < local) return entry
    const start = now()
    if (entry) {
      const found = await tokens(entry.tags)
      // This copy is old, but another process may already have stored a new one.
      if (!matches(entry, found)) remove(id)
      else if (ending(entry, found) === Infinity) {
        entry.checked = start
        return entry
      }
    }
    const started = clock
    const saved = await redis.getBuffer('tessurix:data:' + id)
    if (!saved) return
    entry = { ...deserialize(saved), clock: started }
    const found = await tokens(entry.tags)
    if (!matches(entry, found) || entry.begun <= since) return
    entry.until = ending(entry, found)
    entry.checked = start
    keep(id, entry)
    return entry
  }
  async function produce(id, { revalidate, stale, tags, inherits }, run, since) {
    const started = clock
    const begun = now()
    const found = new Set(tags)
    // Read the tokens first. An invalidation that happens meanwhile leaves this result old.
    const known = new Map()
    let pulse
    if (redis) {
      const [[hard, soft], [first]] = await Promise.all([tokens(tags), redis.mget(pulseKey(namespace))])
      pulse = first
      tags.forEach((tag, i) => known.set(tag, [hard[i], soft[i]]))
    }
    const inner = []
    const parent = {
      cached: true,
      life: undefined,
      since: () => since,
      add(names, entry, _, period) {
        names.forEach((tag) => found.add(tag))
        if (entry) inner.push(entry)
        if (period) nested = { revalidate: Math.min(nested.revalidate, period.revalidate), stale: Math.min(nested.stale, period.stale) }
      },
    }
    let nested = { revalidate, stale }
    const payload = serialize(await withoutVisitor('cache', () => alone(() => reader.run(parent, run))))
    for (const entry of inner)
      entry.tags.forEach((tag, i) => known.has(tag) || known.set(tag, [entry.tokens?.[i], entry.softs?.[i]]))
    const list = [...found]
    // Tags that only appeared while the function ran.
    const late = redis ? list.filter((tag) => !known.has(tag)) : []
    let unsure = false
    if (late.length) {
      const [[hard, soft], [last]] = await Promise.all([tokens(late), redis.mget(pulseKey(namespace))])
      late.forEach((tag, i) => known.set(tag, [hard[i], soft[i]]))
      unsure = last !== pulse
    }
    const life = parent.life ?? (inherits ? nested : undefined)
    const entry = {
      life,
      payload,
      created: now(),
      begun,
      checked: now(),
      clock: started,
      tags: list,
      tokens: redis ? list.map((tag) => known.get(tag)?.[0] ?? null) : undefined,
      softs: redis ? list.map((tag) => known.get(tag)?.[1] ?? null) : undefined,
    }
    if (unsure || !current(entry)) return entry
    if (redis) {
      const end = life ? life.revalidate + life.stale : revalidate + stale
      const { payload, created, begun, tags, tokens, softs } = entry
      if (payload.length <= maxBytes / 8)
        await redis
          .set(
            'tessurix:data:' + id,
            serialize({ payload, created, begun, tags, tokens, softs, life }),
            'PX',
            Math.min(end, month * 1000),
          )
          .catch(() => {})
    }
    keep(id, entry)
    return entry
  }
  // Concurrent readers wait for the same execution, unless a tag was invalidated after it started.
  function share(id, options, run, since = 0) {
    const active = running.get(id)
    if (active && options.tags.every((tag) => (invalidated.get(tag) ?? 0) <= active.clock) && active.clock >= floor && active.begun > since)
      return active.promise
    const job = { clock, begun: now() }
    job.promise = produce(id, options, run, since).finally(() => {
      if (running.get(id) === job) running.delete(id)
    })
    running.set(id, job)
    return job.promise
  }
  async function refresh(id, options, run) {
    if (redis) {
      const lockKey = 'tessurix:data:' + id + ':lock'
      const token = randomUUID()
      const claimed = await redis.set(lockKey, token, 'PX', 15000, 'NX')
      if (!claimed) return
      try {
        // Another process may have finished between the read and the lock.
        const saved = await lookup(id, true, options.revalidate).catch(() => undefined)
        if (!saved || now() - saved.created >= (saved.life ?? options).revalidate || until(saved) < Infinity) await share(id, options, run)
      } finally {
        await redis.eval(unlock, 1, lockKey, token).catch(() => {})
      }
    } else await share(id, options, run)
  }
  const lifetime = ({ life, revalidate, stale }) => {
    const given = { revalidate: seconds(revalidate, 'revalidate'), stale: seconds(stale ?? revalidate, 'stale') }
    if (life === undefined) return given
    const named = period(life, 'cache()')
    return { revalidate: revalidate === undefined ? named.revalidate : given.revalidate, stale: stale === undefined ? named.stale : given.stale }
  }
  async function obtain(id, key, settings, run, parent, since) {
    let entry
    if (redis && redis.status !== 'ready') {
      // Without Redis nobody can tell whether a copy is still valid.
      entries.clear()
      bytes = 0
    } else entry = await lookup(id, !!parent, settings.revalidate, since).catch(() => undefined)
    const age = entry ? now() - entry.created : Infinity
    const end = entry ? until(entry) : Infinity
    const life = entry?.life ?? settings
    const old = age >= life.revalidate || end < Infinity
    if (age >= life.revalidate + life.stale || now() >= end || (parent && old)) entry = undefined
    if (entry && old && !running.has(id)) {
      const job = refresh(id, settings, run).catch((error) =>
        failed(key, error),
      )
      waitUntil?.(job)
    }
    if (!entry) entry = await (redis && redis.status !== 'ready' ? bypass(id, settings, run) : share(id, settings, run, since))
    return entry
  }
  const cache = {
    /** Tags of something that is not stored, for the page or function around it. */
    note: (tags) => reader.getStore()?.add(tags),
    tag: addTags,
    life: setLife,
    async read(options, args, run) {
      // A draft is read again on each request and never reaches the other visitors.
      if (requests.get()?.draft?.isEnabled) {
        const around = reader.getStore()
        return deserialize(serialize(await reader.run({ cached: true, add: (...found) => around?.add(...found) }, run)))
      }
      const { key } = options
      if (typeof key !== 'string' || !key || key.length > 256) throw Error('cache() needs a key')
      const tags = typeof options.tags === 'function' ? options.tags(...args) : (options.tags ?? [])
      if (!Array.isArray(tags) || tags.some((tag) => typeof tag !== 'string' || !tag || tag.length > 256))
        throw Error('Invalid tags in cache()')
      const settings = {
        ...lifetime(options),
        tags: [...new Set(tags)],
        inherits: options.life === 'default' && options.revalidate === undefined && options.stale === undefined,
      }
      const id = digest(JSON.stringify([namespace, release(), process.versions.v8, key, stable(args)]))
      const parent = reader.getStore()
      const { shell, region, stored } = requests.get() ?? {}
      // Data that lives for less than five minutes would leave the shared part always old.
      const short = ({ revalidate, stale }) => shell && revalidate + stale < 300000
      if (short(settings)) return forever('cache() de vida curta')
      // cacheComponents: the regions of a page see the data of its shared part, which another process may have made.
      const name = (shell || stored) && digest(JSON.stringify([key, stable(args)]))
      const same = stored?.[name]
      if (same) return deserialize(Buffer.from(same, 'base64'))
      let entry = shell?.ready.get(name)
      if (!entry) {
        let since = (parent?.since ?? requests.get()?.fresh)?.()
        if (since instanceof Promise) since = await since
        const job = obtain(id, key, settings, run, parent, since)
        shell?.pending.add(job)
        try {
          entry = await job
          if (!short(entry.life ?? settings)) shell?.ready.set(name, entry)
        } finally {
          shell?.pending.delete(job)
        }
      }
      const life = entry.life ?? settings
      if (short(life)) return forever('cache() de vida curta')
      region?.used.set(name, entry.payload)
      parent?.add(entry.tags, entry, life.revalidate / 1000, life)
      return deserialize(entry.payload)
    },
    /** Data of one visitor: it is shared only inside the request, and the browser may keep the region. */
    async mine(run, options, args) {
      const request = requests.get()
      const seconds = options?.stale ?? 300
      if (seconds !== Infinity && (!Number.isSafeInteger(seconds) || seconds < 0)) throw Error('Invalid stale in privateCache()')
      const visit = visits.get(request.req) ?? new Map()
      visits.set(request.req, visit)
      const found = visit.get(run) ?? new Map()
      visit.set(run, found)
      const id = stable(args)
      let entry = found.get(id)
      if (!entry) {
        entry = { fill: { stale: seconds } }
        entry.job = requests.run(Object.assign(Object.create(request), { place: 'private', fill: entry.fill }), async () => run(...args))
        found.set(id, entry)
      }
      const value = await entry.job
      if (request.fill) request.fill.stale = Math.min(request.fill.stale, entry.fill.stale)
      return value
    },
    /** until: the old result may be sent until then, while a new one is produced. */
    invalidate(tag, until) {
      if (until) softened.set(tag, { clock: ++clock, until })
      else invalidated.set(tag, ++clock)
      // Keep the list bounded. Everything stored before this point counts as old.
      if (invalidated.size + softened.size > 10000) {
        floor = clock
        invalidated.clear()
        softened.clear()
      }
    },
  }
  async function bypass(id, { tags }, run) {
    const found = new Set(tags)
    const around = { cached: true, life: undefined, add: (names) => names.forEach((tag) => found.add(tag)) }
    const active = running.get(id)
    if (active) return active.promise
    const job = { clock }
    job.promise = reader
      .run(around, run)
      .then((value) => ({ payload: serialize(value), life: around.life, tags: [...found], tokens: [], clock: job.clock }))
      .finally(() => {
        if (running.get(id) === job) running.delete(id)
      })
    running.set(id, job)
    return job.promise
  }
  return cache
}
/** The page bundles have their own copy of the runtime and find the store of the process here. */
export function installCache(cache) {
  globalThis[slot] = cache
  return cache
}
