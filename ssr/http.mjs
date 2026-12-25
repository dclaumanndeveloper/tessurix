import { fromSite } from './origins.mjs'
import { Readable } from 'node:stream'
import { pipeline } from 'node:stream/promises'
import { destination } from './patterns.mjs'
const methods = ['GET', 'HEAD', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS']
export function cookies(req, res, secure) {
  const values = new Map()
  for (const part of (req.headers.cookie ?? '').split(';')) {
    const i = part.indexOf('=')
    if (i < 1) continue
    const name = part.slice(0, i).trim()
    try {
      if (!values.has(name)) values.set(name, decodeURIComponent(part.slice(i + 1)))
    } catch {}
  }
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
    get: (key) => values.get(key),
    getAll: all,
    has: (key) => values.has(key),
    set,
    delete: (key, options) => set({ ...options, ...(typeof key === 'object' ? key : { name: key }), value: '', expires: undefined, maxAge: 0 }),
    toString: () => all().map(({ name, value }) => name + '=' + encodeURIComponent(value)).join('; '),
  }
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
    req.headers.origin &&
    !fromSite(req, origin, router)
  )
    return send('text/plain', 'Forbidden', 403)
  const abort = new AbortController()
  res.once('close', () => {
    if (!res.writableFinished) abort.abort()
  })
  const init = { method, headers: req.headers, signal: abort.signal }
  if (!['GET', 'HEAD'].includes(method)) {
    init.body = Readable.toWeb(req)
    init.duplex = 'half'
  }
  const url = new URL(origin ?? 'http://127.0.0.1:' + req.socket.localPort)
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
    redirect: (path, status = 303) =>
      new Response(null, { status, headers: { location: destination(path, router.origins) } }),
  })
  await writeResponse(response, req, res, router, ctx.zip)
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
export function copyHeaders(headers, res, router) {
  for (const [key, value] of headers) {
    if (hopByHop.has(key)) continue
    res.setHeader(key, key === 'location' ? destination(value, router.origins) : value)
  }
  for (const value of headers.getSetCookie()) res.appendHeader('Set-Cookie', value)
}
export async function writeResponse(response, req, res, router, zip) {
  if (!(response instanceof Response)) throw Error('Route must return a Response')
  copyHeaders(response.headers, res, router)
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
