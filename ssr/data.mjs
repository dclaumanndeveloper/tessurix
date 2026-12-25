// Shared results of cache(): one store per process, optionally backed by Redis.
import { AsyncLocalStorage } from 'node:async_hooks'
import { createHash, randomUUID } from 'node:crypto'
import { deserialize, serialize } from 'node:v8'
import { requests, withoutVisitor } from './request.mjs'

const digest = (text) => createHash('sha256').update(text).digest('hex')
const slot = Symbol.for('tessurix.cache')
const month = 86400 * 30
/** Seconds until the refresh, and seconds in which the old result is still sent. */
const lives = {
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
const local = 1000
// The page or cached function that is reading, so it is refreshed together with what it read.
const reader = new AsyncLocalStorage()
export const tagKey = (namespace, type, value) =>
  'tessurix:invalid:' + digest(JSON.stringify([namespace, type, value]))

/** Runs a page that will be stored. tags receives the tags of the cached data it used. */
export function recordTags(tags, run) {
  return reader.run({ add: (found) => found.forEach((tag) => tags.add(tag)) }, run)
}

/** The same arguments always give the same text. Values without a stable form are refused. */
export function stable(value, path = 'argument') {
  if (value === null || typeof value === 'boolean' || typeof value === 'string') return JSON.stringify(value)
  if (value === undefined) return 'u'
  if (typeof value === 'number') return Object.is(value, -0) ? '0' : 'n' + value
  if (typeof value === 'bigint') return 'b' + value
  if (value instanceof Date) return 'd' + value.getTime()
  if (value instanceof URLSearchParams) return 'q' + JSON.stringify([...value])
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
function seconds(value, name) {
  if (value !== undefined && (!Number.isSafeInteger(value) || value < (name === 'stale' ? 0 : 1)))
    throw Error('Invalid ' + name + ' in cache()')
  return value === undefined ? Infinity : value * 1000
}

export function dataCache({
  redis,
  namespace = 'local',
  release = () => '',
  waitUntil,
  now = Date.now,
  maxBytes = 64 * 1024 * 1024,
} = {}) {
  const entries = new Map()
  const running = new Map()
  let bytes = 0
  // Order of the invalidations in this process. A result that started before one of its tags is old.
  let clock = 0,
    floor = 0
  const invalidated = new Map()

  function remove(id) {
    bytes -= entries.get(id)?.payload.length ?? 0
    entries.delete(id)
  }
  function keep(id, entry) {
    remove(id)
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
  const tokens = async (tags) =>
    tags.length ? await redis.mget(...tags.map((tag) => tagKey(namespace, 'tag', tag))) : []
  const matches = (entry, found) => entry.tags.every((_, i) => (entry.tokens[i] ?? null) === found[i])

  /** exact: a stored page is being built, so this process asks Redis again instead of trusting its copy. */
  async function lookup(id, exact, fresh) {
    let entry = entries.get(id)
    if (entry && !current(entry)) {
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
    if (entry && now() - entry.created >= fresh) entry = undefined
    if (entry && !exact && now() - entry.checked < local) return entry
    const start = now()
    if (entry && !matches(entry, await tokens(entry.tags))) {
      // This copy is old, but another process may already have stored a new one.
      remove(id)
      entry = undefined
    } else if (entry) {
      entry.checked = start
      return entry
    }
    const started = clock
    const saved = await redis.getBuffer('tessurix:data:' + id)
    if (!saved) return
    entry = { ...deserialize(saved), clock: started }
    if (!matches(entry, await tokens(entry.tags))) return
    entry.checked = start
    keep(id, entry)
    return entry
  }
  async function produce(id, { revalidate, stale, tags }, run) {
    const started = clock
    const found = new Set(tags)
    // Read the tokens first. An invalidation that happens meanwhile leaves this result old.
    const known = new Map()
    if (redis) (await tokens(tags)).forEach((token, i) => known.set(tags[i], token))
    const inner = []
    const parent = {
      add(names, entry) {
        names.forEach((tag) => found.add(tag))
        if (entry) inner.push(entry)
      },
    }
    const payload = serialize(await withoutVisitor('cache', () => reader.run(parent, run)))
    for (const entry of inner)
      entry.tags.forEach((tag, i) => known.has(tag) || known.set(tag, entry.tokens?.[i] ?? null))
    const list = [...found]
    const entry = {
      payload,
      created: now(),
      checked: now(),
      clock: started,
      tags: list,
      tokens: redis ? list.map((tag) => known.get(tag) ?? null) : undefined,
    }
    if (!current(entry)) return entry
    if (redis) {
      const life = revalidate + stale
      const { payload, created, tags, tokens } = entry
      if (payload.length <= maxBytes / 8)
        await redis
          .set(
            'tessurix:data:' + id,
            serialize({ payload, created, tags, tokens }),
            'PX',
            Math.min(life, month * 1000),
          )
          .catch(() => {})
    }
    keep(id, entry)
    return entry
  }
  // Concurrent readers wait for the same execution, unless a tag was invalidated after it started.
  function share(id, options, run) {
    const active = running.get(id)
    if (active && options.tags.every((tag) => (invalidated.get(tag) ?? 0) <= active.clock) && active.clock >= floor)
      return active.promise
    const job = { clock }
    job.promise = produce(id, options, run).finally(() => {
      if (running.get(id) === job) running.delete(id)
    })
    running.set(id, job)
    return job.promise
  }
  async function refresh(id, options, run) {
    if (redis) {
      const claimed = await redis.set('tessurix:data:' + id + ':lock', randomUUID(), 'PX', 15000, 'NX')
      if (!claimed) return
    }
    await share(id, options, run)
    if (redis) await redis.del('tessurix:data:' + id + ':lock')
  }
  const lifetime = (options) => {
    if (options.life === undefined) return options
    if (!own.has(options.life) && !Object.hasOwn(lives, options.life)) throw Error('Invalid life in cache(): ' + options.life)
    const [revalidate, stale] = own.get(options.life) ?? lives[options.life]
    return { revalidate, stale, ...options }
  }
  const cache = {
    async read(options, args, run) {
      // A draft is read again on each request and never reaches the other visitors.
      if (requests.get()?.draft.isEnabled) return deserialize(serialize(await run()))
      const { key, revalidate, stale } = lifetime(options)
      if (typeof key !== 'string' || !key || key.length > 256) throw Error('cache() needs a key')
      const tags = typeof options.tags === 'function' ? options.tags(...args) : (options.tags ?? [])
      if (!Array.isArray(tags) || tags.some((tag) => typeof tag !== 'string' || !tag || tag.length > 256))
        throw Error('Invalid tags in cache()')
      const settings = {
        revalidate: seconds(revalidate, 'revalidate'),
        stale: stale === undefined ? seconds(revalidate, 'revalidate') : seconds(stale, 'stale'),
        tags: [...new Set(tags)],
      }
      const id = digest(JSON.stringify([namespace, release(), process.versions.v8, key, stable(args)]))
      const parent = reader.getStore()
      let entry
      if (redis && redis.status !== 'ready') {
        // Without Redis nobody can tell whether a copy is still valid.
        entries.clear()
        bytes = 0
      } else entry = await lookup(id, !!parent, settings.revalidate).catch(() => undefined)
      const age = entry ? now() - entry.created : Infinity
      if (age >= settings.revalidate + settings.stale || (parent && age >= settings.revalidate)) entry = undefined
      if (entry && age >= settings.revalidate && !running.has(id)) {
        const job = refresh(id, settings, run).catch((error) =>
          console.error('cache("' + key + '") refresh failed; retaining the last value', error),
        )
        waitUntil?.(job)
      }
      if (!entry) entry = await (redis && redis.status !== 'ready' ? bypass(id, settings, run) : share(id, settings, run))
      parent?.add(entry.tags, entry)
      return deserialize(entry.payload)
    },
    invalidate(tag) {
      invalidated.set(tag, ++clock)
      // Keep the list bounded. Everything stored before this point counts as old.
      if (invalidated.size > 10000) {
        floor = clock
        invalidated.clear()
      }
    },
  }
  async function bypass(id, { tags }, run) {
    const found = new Set(tags)
    const active = running.get(id)
    if (active) return active.promise
    const job = { clock }
    job.promise = reader
      .run({ add: (names) => names.forEach((tag) => found.add(tag)) }, run)
      .then((value) => ({ payload: serialize(value), tags: [...found], tokens: [], clock: job.clock }))
      .finally(() => running.delete(id))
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
