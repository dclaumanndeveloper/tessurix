import { localPath, destination, canonicalPath } from './patterns.mjs'
import { copyHeaders, writeResponse } from './http.mjs'
import { headersOf, siteOf } from './origins.mjs'
import { requests } from './request.mjs'
export async function pipeline(stack,ctx,endpoint){
  let last=-1
  async function run(index){
    if(index<=last) throw Error('next() called twice')
    last=index
    if(index===stack.length) return endpoint()
    return stack[index](ctx,()=>run(index+1))
  }
  await run(0)
  if(!ctx.res.writableEnded && !ctx.res.destroyed) throw Error('Middleware returned without a response')
}
// They describe the connection and the body, or were already read.
const fixed = new Set(['host', 'cookie', 'connection', 'content-length', 'transfer-encoding', 'expect', 'upgrade', 'origin'])
/** Runs src/pages/_middleware.server.ts for the paths selected by its matcher. */
export function fileMiddleware(router, origin, guard) {
  return async function middleware(ctx, next) {
    const { req, res, locals } = ctx
    const search = new URLSearchParams(req.url.split('?').slice(1).join('?'))
    if (![ctx.path, ctx.original].some((path) => router?.middleware?.matches(path, req, search))) return next()
    ctx.trace.type = 'middleware'
    const url = new URL(siteOf(req, origin))
    url.pathname = ctx.original
    url.search = req.url.split('?').slice(1).join('?')
    const headers = new Headers()
    let target
    const request = new Request(url, { method: req.method, headers: headersOf(req) })
    const before = new Headers(request.headers)
    const response = await router.middleware.run(request, {
      path: canonicalPath(ctx.original),
      locale: ctx.locale,
      requestId: ctx.requestId,
      cookies: ctx.cookies,
      headers,
      locals,
      redirect: (path, status = 303) =>
        new Response(null, { status, headers: { location: destination(path, router.origins) } }),
      rewrite(path) {
        // Another server needs to be in redirectOrigins, so an address of the visitor never chooses it.
        const outside = /^https?:/i.test(path) ? new URL(destination(path, router.origins)) : undefined
        const [local, search] = path.split(/\?(.*)/s)
        target = outside ? undefined : localPath(local)
        // Without a query, the one of the visitor stays.
        if (!outside && search !== undefined) ctx.query = search
        ctx.external = outside
      },
    })
    ctx.trace.type = 'render'
    copyHeaders(headers, res, router)
    if (response !== undefined) return writeResponse(response, req, res, router, ctx.zip, url.origin)
    // What it changed in request.headers is what the page, the handler or the other server reads.
    for (const [name, value] of request.headers) if (before.get(name) !== value && !fixed.has(name)) req.headers[name] = value
    for (const [name] of before) if (!request.headers.has(name) && !fixed.has(name)) delete req.headers[name]
    // headers() may have run in the middleware, before the change.
    const held = requests.get()
    if (held) held.headers = undefined
    if (!target || ctx.external) return next()
    ctx.path = router.languages?.find(target, req) ?? target
    // The new address may be a protected path.
    return guard(ctx, next)
  }
}
