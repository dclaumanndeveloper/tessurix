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
    pending
  const fallback = () => ({ body: fresh?.body ?? initial, cache: 'BYPASS' })
  async function read(start) {
    const token = randomUUID()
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
        fresh = Object.freeze({ body, cache })
        deadline = start + Math.min(1000, localMs, remaining)
        return fresh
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
    if (pending) await pending
    await redis.eval(
      "redis.call('DEL',KEYS[2]);redis.call('HSET',KEYS[1],'body',ARGV[1],'created',0);return redis.call('EXPIRE',KEYS[1],ARGV[2])",
      2,
      key,
      lock,
      fresh?.body ?? initial,
      retention,
    )
    deadline = 0
  }
  return get
}
