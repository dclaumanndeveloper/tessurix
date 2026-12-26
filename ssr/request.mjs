// The request being answered, for after() and draftMode(), which any function of the server may call.
import { AsyncLocalStorage } from 'node:async_hooks'
import { createCipheriv, createDecipheriv, createHmac, hkdfSync, randomBytes, timingSafeEqual } from 'node:crypto'

const slot = Symbol.for('tessurix.request')
const storage = new AsyncLocalStorage()
globalThis[slot] ??= { get: () => storage.getStore(), run: (request, fn) => storage.run(request, fn) }
export const requests = globalThis[slot]

/** Runs what is stored for every visitor. The headers of whoever started it do not belong there. */
export function withoutVisitor(place, run) {
  const request = requests.get()
  return request ? requests.run({ after: request.after, draft: request.draft, fresh: request.fresh, place }, run) : run()
}
/** Waits for what revalidatePath(), revalidateTag() and updateTag() started in this request. true: the page has to be read again. */
export async function revalidated() {
  const request = requests.get()
  const changed = !!request?.work?.length || request?.refresh === true
  while (request?.work?.length) await Promise.all(request.work.splice(0))
  return changed
}
/** cacheComponents: this view needs a request, so it is not in the shared part. The mark stays even if a catch hides the error. */
export function postpone(name) {
  const request = requests.get()
  if (request?.region) request.region.dynamic ??= name
  throw Object.assign(Error(name + ' needs a request' + (request?.place === 'cache' ? ' and does not work inside cache()' : '')), { txDynamic: name })
}
/** The same, for what can wait forever instead of failing. */
export function forever(name, always = false) {
  const region = requests.get()?.region
  // A page tried in the build waits for its data. Only what asks for a new answer each time leaves it out.
  if (!region || (region.whole && !always)) return
  region.dynamic ??= name
  return new Promise(() => {})
}

/** privateCache(): this region has something else that changes on each request, so the browser does not keep it. */
export function changing() {
  const request = requests.get()
  if (request?.fill && request.place !== 'private') request.fill.live = true
}

/** Tasks that run when the answer ends. idle(ms) waits for the ones that already started. */
export function background(waitUntil) {
  const active = new Set()
  return {
    collector(res, report) {
      const tasks = []
      let ended = false
      const start = (task) => {
        const job = Promise.resolve()
          .then(task)
          .catch(report)
          .finally(() => active.delete(job))
        active.add(job)
        return job
      }
      const finish = () => {
        if (ended) return
        ended = true
        for (const run of tasks) run()
      }
      return (task) => {
        if (typeof task !== 'function') throw Error('after() needs a function')
        // The task still sees the request, wherever the end of the answer is noticed.
        const bound = AsyncLocalStorage.bind(task)
        if (ended) {
          const job = start(bound)
          return void waitUntil?.(job)
        }
        if (!tasks.length) {
          res.once('finish', finish)
          res.once('close', finish)
        }
        waitUntil?.(new Promise((done) => tasks.push(() => start(bound).then(done))))
        if (!waitUntil) tasks.push(() => start(bound))
      }
    },
    async idle(ms) {
      const limit = Date.now() + ms
      while (active.size && Date.now() < limit) {
        let timer
        await Promise.race([
          Promise.allSettled(active),
          new Promise((done) => {
            timer = setTimeout(done, limit - Date.now())
          }),
        ])
        clearTimeout(timer)
      }
    },
  }
}
/**
 * secret changes on each build, so old links stop working and nobody can guess the cookie.
 * open(data, { maxAge, path }) also keeps data, which only the server can read, as setPreviewData() of Next.js.
 */
export function draft(secret, { req, res, cookies, secure }) {
  const names = secure ? ['__Host-tessurixDraft', '__Secure-tessurixDraft'] : ['tessurixDraft']
  const given = secure ? '__Secure-tessurixPreview' : 'tessurixPreview'
  const token = () => createHmac('sha256', secret).update('draft').digest('hex')
  const key = () => Buffer.from(hkdfSync('sha256', secret, '', 'preview', 32))
  const sent = (name) => {
    const value = Buffer.from(cookies().get(name) ?? '')
    const expected = Buffer.from(token())
    return value.length === expected.length && timingSafeEqual(value, expected)
  }
  let enabled = !!secret && names.some((name) => req.headers.cookie?.includes(name + '=') && sent(name))
  let data
  function received() {
    const value = enabled && cookies().get(given)
    if (!value) return {}
    try {
      const bytes = Buffer.from(value, 'base64url')
      const open = createDecipheriv('aes-256-gcm', key(), bytes.subarray(0, 12), { authTagLength: 16 }).setAuthTag(bytes.subarray(12, 28))
      const { data, until } = JSON.parse(Buffer.concat([open.update(bytes.subarray(28)), open.final()]).toString())
      return until && until < Date.now() ? {} : data
    } catch {
      return {}
    }
  }
  const check = () => {
    if (!secret) throw Error('draftMode() needs the Tessurix build')
    if (res.headersSent) throw Error('draftMode() must change before the answer starts')
  }
  // An editor often shows the site inside its own page, in another domain.
  const options = { sameSite: secure ? 'None' : 'Lax' }
  /** A cookie __Host- is always of the whole site. */
  const nameOf = (path) => names[path && path !== '/' ? names.length - 1 : 0]
  const close = ({ path } = {}) => {
    check()
    cookies().delete(nameOf(path), { ...options, path })
    if (path || cookies().has(given)) cookies().delete(given, { ...options, path })
    enabled = false
    data = undefined
  }
  return {
    get isEnabled() {
      return enabled
    },
    get data() {
      return enabled ? (data ??= received()) : undefined
    },
    enable() {
      check()
      cookies().set(names[0], token(), options)
      enabled = true
    },
    disable: () => close(),
    open(value, { maxAge, path } = {}) {
      check()
      const text = JSON.stringify({ data: value, ...(maxAge !== undefined && { until: Date.now() + maxAge * 1000 }) })
      const start = randomBytes(12)
      const lock = createCipheriv('aes-256-gcm', key(), start, { authTagLength: 16 })
      const body = Buffer.concat([lock.update(text), lock.final()])
      const packed = Buffer.concat([start, lock.getAuthTag(), body]).toString('base64url')
      if (packed.length > 2048) throw Error('Preview data is limited to 2KB. Keep only the identifier of the draft in it')
      cookies().set(nameOf(path), token(), { ...options, maxAge, path })
      cookies().set(given, packed, { ...options, maxAge, path })
      enabled = true
      data = value
    },
    close,
  }
}
