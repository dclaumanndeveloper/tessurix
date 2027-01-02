import { fromSite, headersOf, siteOf } from './origins.mjs'
import { createHash } from 'node:crypto'
import { Readable } from 'node:stream'
import { pipeline } from 'node:stream/promises'
import { destination } from './patterns.mjs'
import { requests, revalidated } from './request.mjs'
const methods = ['GET', 'HEAD', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS']
export function cookies(req, res, secure) {
  const values = new Map()
  function read(header) {
    values.clear()
    for (const part of header.split(';')) {
      const i = part.indexOf('=')
      if (i < 1) continue
      const name = part.slice(0, i).trim()
      try {
        if (!values.has(name)) values.set(name, decodeURIComponent(part.slice(i + 1)))
      } catch {}
    }
  }
  read(req.headers.cookie ?? '')
  /** set('nome', 'valor', { … }) or set({ name, value, … }). */
  function set(name, value, options) {
    if (typeof name === 'object') ({ name, value, ...options } = name)
    const { maxAge, expires, domain, path = '/', httpOnly = true, partitioned = false, priority } = options ?? {}
    const safe = options?.secure ?? !!secure
    // true is Strict, as in the other libraries, and false leaves it out.
    const sameSite = { true: 'Strict', false: '', lax: 'Lax', strict: 'Strict', none: 'None' }[String(options?.sameSite ?? 'lax').toLowerCase()]
    const end = expires === undefined ? undefined : new Date(expires)
    if (
      !/^[!#$%&'*+.^`|~\w-]+$/.test(name) ||
      !/^\/[\x20-\x3a\x3c-\x7e]*$/.test(path) ||
      (domain !== undefined && !/^\.?[a-z\d]([a-z\d.-]*[a-z\d])?$/i.test(domain)) ||
      sameSite === undefined ||
      ((sameSite === 'None' || partitioned) && !safe) ||
      (priority !== undefined && !/^(low|medium|high)$/i.test(priority)) ||
      (maxAge !== undefined && !Number.isSafeInteger(maxAge)) ||
      (end && Number.isNaN(end.getTime()))
    )
      throw Error('Invalid cookie')
    res.appendHeader(
      'Set-Cookie',
      name +
        '=' +
        encodeURIComponent(value) +
        '; Path=' +
        path +
        (domain === undefined ? '' : '; Domain=' + domain) +
        (sameSite ? '; SameSite=' + sameSite : '') +
        (safe ? '; Secure' : '') +
        (httpOnly ? '; HttpOnly' : '') +
        (partitioned ? '; Partitioned' : '') +
        (priority === undefined ? '' : '; Priority=' + priority[0].toUpperCase() + priority.slice(1).toLowerCase()) +
        (end ? '; Expires=' + end.toUTCString() : '') +
        (maxAge === undefined ? '' : '; Max-Age=' + maxAge),
    )
    // A page rendered in the same request sees the new value.
    if (maxAge === undefined ? !end || end > new Date() : maxAge > 0) values.set(name, String(value))
    else values.delete(name)
  }
  const all = (name) => [...values].filter(([key]) => name === undefined || key === name).map(([name, value]) => ({ name, value }))
  return {
    // The middleware may send other cookies ahead.
    [Symbol.for('tessurix.cookies')]: read,
    get: (key) => values.get(key),
    getAll: all,
    has: (key) => values.has(key),
    set,
    delete: (key, options) => set({ ...options, ...(typeof key === 'object' ? key : { name: key }), value: '', expires: undefined, maxAge: 0 }),
    toString: () => all().map(({ name, value }) => name + '=' + encodeURIComponent(value)).join('; '),
  }
}
const redirecting =
  (origins) =>
  (path, status = 303) =>
    new Response(null, { status, headers: { location: destination(path, origins) } })
const visitors = (name) => () => {
  throw Error(name + ' does not work in a handler with prerender, revalidate or generateStaticParams, because its answer is the same for everyone')
}
/** The answer of GET that is stored for everyone, as text. */
export async function storedAnswer({ page, origins, site }, params, path) {
  const context = {
    params,
    user: null,
    locals: {},
    redirect: redirecting(origins),
    revalidatePath: visitors('revalidatePath()'),
    revalidateTag: visitors('revalidateTag()'),
  }
  Object.defineProperty(context, 'cookies', { get: visitors('cookies') })
  const response = await page.GET(new Request(new URL(path, site?.origin ?? 'http://localhost')), context)
  if (!(response instanceof Response)) throw Error('Route must return a Response')
  if (response.headers.has('set-cookie')) visitors('Set-Cookie')()
  // The last good answer stays.
  if (response.status >= 500) throw Error(path + ' answered ' + response.status)
  return JSON.stringify({ status: response.status, headers: [...response.headers], body: Buffer.from(await response.arrayBuffer()).toString('base64') })
}
const opened = new WeakMap()
async function sendStored(ctx, page, stored, router) {
  const { req, res } = ctx
  let answer = opened.get(page)?.get(ctx.path)
  if (answer?.text !== stored.body) {
    const { status, headers, body } = JSON.parse(stored.body)
    const bytes = Buffer.from(body, 'base64')
    // key: the same text is compressed once.
    answer = { text: stored.body, status, headers: new Headers(headers), bytes, hash: createHash('sha256').update(bytes).digest('hex') }
    const list = opened.get(page) ?? new Map()
    if (list.size >= 256) list.clear()
    opened.set(page, list.set(ctx.path, answer))
  }
  const { status, headers, bytes, hash } = answer
  copyHeaders(headers, res, router)
  res.setHeader('X-Tessurix-Cache', stored.cache)
  const type = headers.get('content-type') ?? ''
  if (status === 200 && !headers.has('etag') && router.config.generateEtags !== false) {
    // The compressed and the original bytes share a weak validator.
    res.setHeader('ETag', 'W/"' + hash + '"')
    const known = req.headers['if-none-match']?.split(/,\s*/).some((tag) => tag === '*' || tag.replace(/^W\//, '') === '"' + hash + '"')
    if (known) return res.writeHead(304).end()
  }
  if (req.method === 'HEAD' || !bytes.length) return res.writeHead(status).end()
  const data = ctx.zip ? await ctx.zip.body(req, res, type, bytes, hash) : bytes
  if (!res.headersSent && !res.destroyed) res.writeHead(status).end(data)
}
export async function endpoint(ctx, entry, origin, router) {
  const { req, res, send, user } = ctx
  const { page, params } = entry
  const list = methods.filter(
    (k) => typeof page[k] === 'function' || k === 'OPTIONS' || (k === 'HEAD' && page.GET),
  )
  const method = req.method
  const handler = list.includes(method) && (page[method] ?? (method === 'HEAD' ? page.GET : null))
  if (!handler) {
    res.setHeader('Allow', list.join(', '))
    res.writeHead(method === 'OPTIONS' ? 204 : 405).end()
    return
  }
  if (
    !['GET', 'HEAD', 'OPTIONS'].includes(method) &&
    // Set by createAuth(), for the address where a provider delivers a form.
    !handler[Symbol.for('tessurix.anyOrigin')]?.(ctx.path)
  ) {
    if (req.headers['sec-fetch-site'] === 'cross-site') return send('text/plain', 'Forbidden', 403)
    if (req.headers.origin && !fromSite(req, origin, router)) return send('text/plain', 'Forbidden', 403)
    if (!req.headers.origin && req.headers.referer) {
      let refOrigin
      try {
        refOrigin = new URL(req.headers.referer).origin
      } catch {
        return send('text/plain', 'Forbidden', 403)
      }
      if (!fromSite({ headers: { origin: refOrigin, host: req.headers.host } }, origin, router)) return send('text/plain', 'Forbidden', 403)
    }
  }
  if (entry.stored && !requests.get()?.draft?.isEnabled && (method === 'GET' || (method === 'HEAD' && !page.HEAD))) {
    ctx.trace.type = 'route'
    const stored = await entry.stored()
    if (stored) return sendStored(ctx, page, stored, router)
    if (page.dynamicParams === false) return send('text/plain', 'Not found', 404)
  }
  // nodeHandlers() writes the answer by itself.
  const raw = handler[Symbol.for('tessurix.node')]
  if (raw) {
    ctx.trace.type = 'route'
    const query = ctx.query ?? ''
    await raw(req, res, { params, query, address: ctx.path + (query ? '?' + query : '') })
    return revalidated()
  }
  const abort = new AbortController()
  res.once('close', () => {
    if (!res.writableFinished) abort.abort()
  })
  const init = { method, headers: headersOf(req), signal: abort.signal }
  if (!['GET', 'HEAD'].includes(method)) {
    init.body = Readable.toWeb(req)
    init.duplex = 'half'
  }
  const url = new URL(siteOf(req, origin))
  url.pathname = ctx.path
  url.search = ctx.query ?? ''
  const request = new Request(url, init)
  ctx.trace.type = 'route'
  const response = await handler(request, {
    requestId: ctx.requestId,
    params,
    user,
    locals: ctx.locals,
    cookies: ctx.cookies,
    revalidatePath: router.revalidatePath,
    revalidateTag: router.revalidateTag,
    redirect: redirecting(router.origins),
  })
  await revalidated()
  await writeResponse(response, req, res, router, ctx.zip, url.origin)
}
const hopByHop = new Set([
  'x-request-id',
  'connection',
  'transfer-encoding',
  'set-cookie',
  'content-length',
  'keep-alive',
  'upgrade',
])
/** from: the origin of the request. An address in it is a local path. */
export function copyHeaders(headers, res, router, from) {
  for (const [key, value] of headers) {
    if (hopByHop.has(key)) continue
    res.setHeader(key, key === 'location' ? destination(from && value.startsWith(from + '/') ? value.slice(from.length) : value, router.origins) : value)
  }
  for (const value of headers.getSetCookie()) res.appendHeader('Set-Cookie', value)
}
export async function writeResponse(response, req, res, router, zip, from) {
  if (!(response instanceof Response)) throw Error('Route must return a Response')
  copyHeaders(response.headers, res, router, from)
  if (req.method === 'HEAD' || !response.body) {
    await response.body?.cancel()
    res.writeHead(response.status).end()
    return
  }
  const type = response.headers.get('content-type') ?? ''
  // Most answers have one part that is already complete. They do not need a stream.
  const reader = response.body.getReader()
  const tick = () => new Promise((resolve) => setImmediate(resolve))
  const first = reader.read()
  first.catch(() => {})
  const start = await Promise.race([first, tick()])
  let second = first
  if (start && !start.done) {
    second = reader.read()
    second.catch(() => {})
  }
  if (start && (start.done || (await Promise.race([second, tick()]))?.done)) {
    const data = start.done ? undefined : await (zip?.body(req, res, type, start.value) ?? start.value)
    if (!res.headersSent && !res.destroyed) res.writeHead(response.status).end(data)
    return
  }
  // A reader that is waiting only stops when the source is cancelled.
  res.once('close', () => reader.cancel().catch(() => {}))
  async function* parts() {
    if (start) yield start.value
    for (let part = await second; !part.done; part = await reader.read()) yield part.value
  }
  const coder = zip?.stream(req, res, type)
  res.writeHead(response.status).flushHeaders()
  await pipeline([Readable.from(parts(), { objectMode: false }), ...(coder ? [coder] : []), res])
}
