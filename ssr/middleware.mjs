import { localPath, destination, canonicalPath } from './patterns.mjs'
import { copyHeaders, writeResponse } from './http.mjs'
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
/** Runs src/pages/_middleware.server.ts for the paths selected by its matcher. */
export function fileMiddleware(router, origin, guard) {
  return async function middleware(ctx, next) {
    const { req, res, locals } = ctx
    if (!router?.middleware?.matches(ctx.path) && !router?.middleware?.matches(ctx.original)) return next()
    const url = new URL(origin ?? 'http://127.0.0.1:' + req.socket.localPort)
    url.pathname = ctx.original
    url.search = req.url.split('?').slice(1).join('?')
    const headers = new Headers()
    let target
    const response = await router.middleware.run(new Request(url, { method: req.method, headers: req.headers }), {
      path: canonicalPath(ctx.original),
      requestId: ctx.requestId,
      cookies: ctx.cookies,
      headers,
      locals,
      redirect: (path, status = 303) =>
        new Response(null, { status, headers: { location: destination(path, router.origins) } }),
      rewrite(path) {
        target = localPath(path)
      },
    })
    copyHeaders(headers, res, router)
    if (response !== undefined) return writeResponse(response, req, res, router, ctx.zip)
    if (!target) return next()
    ctx.path = target
    // The new address may be a protected path.
    return guard(ctx, next)
  }
}
