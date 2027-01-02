import { randomUUID, createHash } from 'node:crypto'
import { absent, missing } from './optional.mjs'
const redis = await import('ioredis').catch(absent)

export function connectStore(url) {
  if (!url) return
  if (!redis) throw missing('ioredis', 'TESSURIX_REDIS_URL')
  const client = new redis.default(url, {
    enableOfflineQueue: false,
    maxRetriesPerRequest: 1,
    connectTimeout: 1500,
    commandTimeout: 1500,
    lazyConnect: true,
  })
  client.on('error', () => {})
  client.connect().catch(() => {})
  return client
}

// One lease per route and build. A late writer cannot overwrite a newer generation.
const readOrClaim = `
local t=redis.call('TIME')
local now=t[1]*1000+math.floor(t[2]/1000)
if redis.call('EXISTS',KEYS[1])==0 then
  redis.call('HSET',KEYS[1],'body',ARGV[1],'created',ARGV[2])
  redis.call('EXPIRE',KEYS[1],ARGV[5])
end
local data=redis.call('HMGET',KEYS[1],'body','created')
local remaining=tonumber(ARGV[3]) - math.max(0,now-tonumber(data[2]))
if remaining>0 then return {data[1],'HIT',0,remaining} end
local claimed=redis.call('SET',KEYS[2],ARGV[4],'PX',15000,'NX')
return {data[1],'STALE',claimed and 1 or 0}`
const publish = `
if redis.call('GET',KEYS[2])~=ARGV[1] then return 0 end
local t=redis.call('TIME')
redis.call('HSET',KEYS[1],'body',ARGV[2],'created',t[1]*1000+math.floor(t[2]/1000))
redis.call('EXPIRE',KEYS[1],ARGV[3])
redis.call('DEL',KEYS[2])
return 1`

const expire =
  "redis.call('DEL',KEYS[2]);if redis.call('EXISTS',KEYS[1])==1 then redis.call('HSET',KEYS[1],'created',0) else redis.call('HSET',KEYS[1],'body',ARGV[1],'created',0) end;return redis.call('EXPIRE',KEYS[1],ARGV[2])"
export const unlock = "if redis.call('GET',KEYS[1])==ARGV[1] then return redis.call('DEL',KEYS[1]) else return 0 end"

const joined = async (stream) => {
  const parts = []
  for await (const part of stream) parts.push(part)
  return Buffer.concat(parts)
}
/**
 * The cache handlers of a Next.js project: the class of cacheHandler, which here keeps every value as the answer of a fetch, and the
 * object of cacheHandlers. Tessurix checks the ages and the tags, so they only store.
 */
function fromNext(handler) {
  if (typeof handler === 'function') {
    const Handler = handler
    const own = new Handler({ dev: false, maxMemoryCacheSize: 0, revalidatedTags: [], _requestHeaders: {} })
    return {
      async get(key) {
        // What it remembers during a request would hide the other processes.
        own.resetRequestCache?.()
        const found = await own.get(key, { kind: 'FETCH', tags: [], softTags: [] })
        const body = (found?.value ?? found)?.data?.body
        return typeof body === 'string' ? Buffer.from(body, 'base64') : undefined
      },
      set: (key, value, { ttl }) =>
        own.set(
          key,
          { kind: 'FETCH', data: { headers: {}, body: Buffer.from(value).toString('base64'), status: 200, url: '' }, revalidate: ttl, tags: [] },
          { fetchCache: true, cacheControl: { revalidate: ttl, expire: ttl }, revalidate: ttl, tags: [] },
        ),
    }
  }
  if (typeof handler?.updateTags !== 'function' && typeof handler?.getExpiration !== 'function') return handler
  return {
    async get(key) {
      const found = await handler.get(key, [])
      return found && joined(found.value)
    },
    set: (key, value, { ttl }) =>
      handler.set(key, Promise.resolve({ value: new Blob([value]).stream(), tags: [], stale: ttl, timestamp: Date.now(), expire: ttl, revalidate: ttl })),
  }
}

/**
 * cacheHandler of _routes.server.ts: get and set over any storage, with the commands of Redis that the caches use.
 * Without an atomic command, two processes may sometimes refresh the same content. The result is still right.
 */
export function handlerStore(given) {
  const handler = fromNext(given)
  if (typeof handler?.get !== 'function' || typeof handler.set !== 'function') throw Error('cacheHandler needs get(key) and set(key, value, { ttl })')
  const limit = async (run) => {
    let timer
    try {
      return await Promise.race([
        run(),
        new Promise((_, fail) => {
          timer = setTimeout(() => fail(Error('cacheHandler did not answer')), 1500)
        }),
      ])
    } finally {
      clearTimeout(timer)
    }
  }
  const getBuffer = async (key) => {
    const value = await limit(() => handler.get(key))
    return value?.length ? Buffer.from(value) : null
  }
  const get = async (key) => (await getBuffer(key))?.toString() ?? null
  const write = (key, value, seconds) =>
    limit(() => handler.set(key, typeof value === 'string' ? Buffer.from(value) : value, { ttl: Math.max(1, Math.ceil(seconds)) }))
  const mget = (...keys) => Promise.all(keys.map(get))
  const queues = new Map()
  const serial = (key, run) => {
    const prev = queues.get(key) ?? Promise.resolve()
    const next = prev.then(run, run)
    queues.set(key, next)
    next.finally(() => {
      if (queues.get(key) === next) queues.delete(key)
    })
    return next
  }
  // The storage may keep a lock for longer than asked, so it says when it ends.
  const claim = (key, token, ms) =>
    serial(key, async () => {
      const [, until] = (await get(key))?.split(' ') ?? []
      if (Number(until) > Date.now()) return null
      await write(key, token + ' ' + (Date.now() + ms), ms / 1000)
      return 'OK'
    })
  const free = (key) => write(key, '- 0', 1)
  const members = async (key) => JSON.parse((await get(key)) ?? '[]')
  const page = async (key) => JSON.parse((await get(key)) ?? 'null')
  const chain = (commands) => {
    const jobs = []
    const self = {
      exec: async () => {
        const results = []
        for (const job of jobs) results.push([null, await job()])
        return results
      },
    }
    for (const [name, run] of Object.entries(commands))
      self[name] = (...args) => {
        jobs.push(() => run(...args))
        return self
      }
    return self
  }
  return {
    status: 'ready',
    get,
    getBuffer,
    mget,
    set: (key, value, unit, time, only) => {
      const seconds = unit === 'PX' ? time / 1000 : time
      return only ? claim(key, value, seconds * 1000) : write(key, value, seconds)
    },
    del: free,
    pipeline: () => chain({ mget, smembers: members }),
    multi: () =>
      chain({
        sadd: (key, ...values) => serial(key, async () => write(key, JSON.stringify([...new Set([...(await members(key)), ...values])]), 86400 * 30)),
        expire: () => 1,
      }),
    async eval(script, _numKeys, key, ...rest) {
      if (script === unlock) {
        const [token] = rest
        return serial(key, async () => {
          if ((await get(key))?.split(' ')[0] !== token) return 0
          await free(key)
          return 1
        })
      }
      const [lock, ...args] = rest
      if (script === expire) {
        await free(lock)
        const existing = await page(key)
        return write(key, JSON.stringify([existing ? existing[0] : args[0], 0]), args[1])
      }
      if (script === publish) {
        const [token, body, seconds] = args
        if ((await get(lock))?.split(' ')[0] !== token) return 0
        await write(key, JSON.stringify([body, Date.now()]), seconds)
        await free(lock)
        return 1
      }
      const [initial, created, life, token, seconds] = args
      let saved = await page(key)
      if (!saved) await write(key, JSON.stringify((saved = [initial, created])), seconds)
      const left = life - Math.max(0, Date.now() - saved[1])
      return left > 0 ? [saved[0], 'HIT', 0, left] : [saved[0], 'STALE', (await claim(lock, token, 15000)) ? 1 : 0]
    },
  }
}

export function sharedPage(
  redis,
  identity,
  initial,
  created,
  seconds,
  produce,
  { waitUntil, localMs = 1000, clock = () => performance.now() } = {},
) {
  const hash = createHash('sha256').update(identity).digest('hex')
  const key = 'tessurix:page:{' + hash + '}'
  const lock = key + ':lock'
  const retention = Math.max(86400, seconds * 3)
  // Only public ISR documents enter this bounded, per-route cache.
  // Start the clock before I/O so the round trip never extends the Redis TTL.
  let fresh,
    deadline = 0,
    version = 0,
    pending
  const fallback = () => ({ body: fresh?.body ?? initial, cache: 'BYPASS' })
  async function read(start) {
    const token = randomUUID()
    const gen = version
    try {
      const [body, cache, claimed, remaining] = await redis.eval(
        readOrClaim,
        2,
        key,
        lock,
        initial,
        Math.floor(created),
        seconds * 1000,
        token,
        retention,
      )
      if (cache === 'HIT') {
        const entry = Object.freeze({ body, cache })
        if (gen === version) {
          fresh = entry
          deadline = start + Math.min(1000, localMs, remaining)
        }
        return entry
      }
      if (claimed) {
        const refresh = Promise.resolve()
          .then(produce)
          .then((next) => redis.eval(publish, 2, key, lock, token, next, retention))
          .catch(() => console.error('ISR refresh failed; retaining last public version'))
        waitUntil?.(refresh)
      }
      return { body, cache }
    } catch {
      // A disconnected cache must never expose session-specific content.
      return fallback()
    }
  }
  const get = () => {
    if (redis.status !== 'ready') {
      deadline = 0
      return fallback()
    }
    const start = clock()
    if (fresh && start < deadline) return fresh
    // Share only the in-flight read. A STALE reply must not extend freshness.
    pending ??= read(start).finally(() => {
      pending = undefined
    })
    return pending
  }

  get.invalidate = async () => {
    version++
    fresh = undefined
    deadline = 0
    if (pending) await pending
    await redis.eval(
      expire,
      2,
      key,
      lock,
      initial,
      retention,
    )
    version++
    fresh = undefined
    deadline = 0
  }
  return get
}
