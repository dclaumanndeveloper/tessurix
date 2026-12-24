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
  function set(name, value, { maxAge, path = '/', sameSite = 'Lax', httpOnly = true } = {}) {
    if (
      !/^[\w-]+$/.test(name) ||
      !/^\/[\w/-]*$/.test(path) ||
      !['Lax', 'Strict', 'None'].includes(sameSite) ||
      (sameSite === 'None' && !secure) ||
      (maxAge !== undefined && !Number.isSafeInteger(maxAge))
    )
      throw Error('Invalid cookie')
    res.appendHeader(
      'Set-Cookie',
      name +
        '=' +
        encodeURIComponent(value) +
        '; Path=' +
        path +
        '; SameSite=' +
        sameSite +
        (secure ? '; Secure' : '') +
        (httpOnly ? '; HttpOnly' : '') +
        (maxAge === undefined ? '' : '; Max-Age=' + maxAge),
    )
    // A page rendered in the same request sees the new value.
    if (maxAge === undefined || maxAge > 0) values.set(name, String(value))
    else values.delete(name)
  }
  return {
    get: (key) => values.get(key),
    set,
    delete: (key, opts) => set(key, '', { ...opts, maxAge: 0 }),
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
  const expected = origin ?? 'http://127.0.0.1:' + req.socket.localPort
  if (
    !['GET', 'HEAD', 'OPTIONS'].includes(method) &&
    req.headers.origin &&
    req.headers.origin !== expected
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
  const url = new URL(expected)
  url.pathname = ctx.path
  url.search = req.url.split('?').slice(1).join('?')
  const request = new Request(url, init)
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
