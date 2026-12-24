import { operations } from './ssr/operations.mjs'
import { endpoint, cookies } from './ssr/http.mjs'
import { localPath, destination } from './ssr/patterns.mjs'
import { contentSecurityPolicy } from './ssr/csp.mjs'
import { describe, errorPage } from './ssr/errors.mjs'
import { auth } from './ssr/auth.mjs'
import { connectStore } from './ssr/store.mjs'
import { createHash } from 'node:crypto'
import { loadRoutes } from './ssr/routes.mjs'
import { pipeline } from './ssr/middleware.mjs'
import { dispatch } from './ssr/actions.mjs'
import { once } from 'node:events'
import { createServer } from 'node:http'
import { readFile } from 'node:fs/promises'
import { extname } from 'node:path'

const types = { '.js': 'text/javascript', '.html': 'text/html', '.css': 'text/css' }
const tags = new Set(['main', 'section', 'h1', 'h2', 'p', 'ul', 'li', 'span', 'strong', 'b'])
const escapes = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }
function text(value) {
  return String(value).replace(/[&<>"']/g, (c) => escapes[c])
}
export function element(tag, ...children) {
  if (!tags.has(tag)) throw Error('Unsupported HTML tag')
  return { tag, children }
}
function render(node) {
  if (typeof node === 'string' || typeof node === 'number') return text(node)
  if (!tags.has(node.tag)) throw Error('Invalid element')
  return '<' + node.tag + '>' + node.children.map(render).join('') + '</' + node.tag + '>'
}

export function createApp({
  pages = {},
  api = {},
  router,
  actions = {},
  origin = process.env.TESSURIX_ORIGIN || undefined,
  middleware = [],
  identity = {},
  redis,
  demoAssets = false,
  protectedPaths = [],
  monitoring = {},
} = {}) {
  const store = redis ?? connectStore(process.env.TESSURIX_REDIS_URL)
  const config = router?.config ?? {}
  const rewrites = new Map(
    Object.entries(config.rewrites ?? {}).map(([a, b]) => [localPath(a), localPath(b)]),
  )
  const redirects = new Map(
    Object.entries(config.redirects ?? {}).map(([a, b]) => [localPath(a), destination(b, router?.origins)]),
  )
  const csp = contentSecurityPolicy(config.csp, router?.origins)
  const session = auth({
    ...identity,
    origin,
    redis: store,
    protectedPaths: [...protectedPaths, ...(config.protectedPaths ?? [])],
  })
  const ops = operations({ ...config.monitoring, ...monitoring, store, router })
  const chain = [session.guard, ...middleware]
  actions = { ...config.actions, ...actions, ...session.actions }
  api = { ...api, '/api/me': (_, ctx) => ({ name: ctx.user }) }
  let builtins
  const server = createServer(async (req, res) => {
    res.setHeader('X-Content-Type-Options', 'nosniff')
    res.setHeader('Content-Security-Policy', csp)
    res.setHeader('Referrer-Policy', 'same-origin')
    res.setHeader('Cache-Control', 'no-store')

    const [original, query] = req.url.split(/\?(.*)/s)
    const path = rewrites.get(original) ?? original
    const send = (type, body, status = 200) =>
      res.writeHead(status, { 'Content-Type': type + '; charset=utf-8' }).end(body)
    const trace = ops.begin(req, res, path)
    const ctx = { path, req, res, send, user: null, requestId: res.getHeader('X-Request-Id') }
    try {
      if (['GET', 'HEAD'].includes(req.method) && original === '/_tessurix/live')
        return send('text/plain', 'ok')
      if (['GET', 'HEAD'].includes(req.method) && original === '/_tessurix/ready')
        return ops.ready() ? send('text/plain', 'ok') : send('text/plain', 'unavailable', 503)
      if (trace.reject) {
        trace.record('overload')
        res.setHeader('Retry-After', '1')
        return res.writeHead(503).end()
      }
      await pipeline(chain, ctx, async () => {
        const age = router?.cdn?.get(path)
        const share =
          age &&
          !ctx.user &&
          !req.headers.cookie &&
          !req.headers.authorization &&
          !res.hasHeader('Set-Cookie') &&
          !query &&
          path === original &&
          !middleware.length &&
          !Object.hasOwn(api, path) &&
          !router?.api?.(path)
        if (age) res.setHeader('Vary', 'Cookie, Authorization')
        if (req.headers['x-tessurix-prefetch'] && (!share || req.method !== 'GET'))
          return res.writeHead(204).end()
        function cached(type, body, seconds, hash) {
          if (res.hasHeader('Set-Cookie')) return res.writeHead(200, { 'Content-Type': type }).end(body)
          const tag = '"' + (hash ?? createHash('sha256').update(body).digest('hex')) + '"'
          res.setHeader('ETag', tag)
          res.setHeader('Cache-Control', 'public, max-age=0, must-revalidate, s-maxage=' + seconds)
          if (
            req.headers['if-none-match']
              ?.split(/,\s*/)
              .some((v) => v === '*' || v.replace(/^W\//, '') === tag)
          )
            return res.writeHead(304).end()
          return res.writeHead(200, { 'Content-Type': type }).end(body)
        }
        if (redirects.has(original))
          return res.writeHead(307, { Location: redirects.get(original) }).end()
        if (path.startsWith('/_actions/'))
          return await dispatch(req, res, actions, path.slice(10), origin, router)
        const handler = router?.api?.(path)
        if (handler) return endpoint(ctx, handler, origin, router)
        if (!['GET', 'HEAD'].includes(req.method))
          return res.writeHead(405, { Allow: 'GET, HEAD' }).end()
        if (Object.hasOwn(api, path)) {
          const result = await api[path](new URLSearchParams(query), ctx)
          return send('application/json', JSON.stringify(result))
        }
        const builtin = path === '/login' || path === '/conta' || path.startsWith('/_tessurix/')
        const routes = router ?? (builtin ? await (builtins ??= loadRoutes(store)) : null)
        const asset = routes?.assets?.get(path)
        if (asset) return cached(asset.type, asset.body ?? (await readFile(asset.file)), 0, asset.hash)
        if (routes?.scripts.has(path)) {
          if (/^\/_tessurix\/(?:[a-f0-9]{24}|chunk-[A-Z0-9]+)\.js$/.test(path))
            res.setHeader('Cache-Control', 'public, max-age=31536000, immutable')
          return send(types['.js'], routes.scripts.get(path))
        }
        const route = await routes?.resolve(path, query, ctx.user, session.ssoEnabled, res, {
          reportFailure: trace.record,
          cookies: cookies(req, res, origin?.startsWith('https:')),
          redirect(target) {
            throw Object.assign(Error('redirect'), { txRedirect: target })
          },
          notFound() {
            throw Object.assign(Error('not found'), { txNotFound: true })
          },
        })
        if (res.destroyed) return
        if (route?.redirect) return res.writeHead(303, { Location: route.redirect }).end()
        if (route?.cache) res.setHeader('X-Tessurix-Cache', route.cache)
        if (route?.chunks) {
          const progressive = route.progressive && req.headers.accept === 'application/x-tessurix-stream'
          const type = progressive ? 'application/x-tessurix-stream' : 'text/html'
          res.appendHeader('Vary', 'Accept')
          res.writeHead(200, { 'Content-Type': type + '; charset=utf-8' })
          if (req.method === 'GET') {
            for await (const chunk of route.chunks(progressive)) {
              if (res.destroyed) return
              const data = progressive ? JSON.stringify(chunk) + '\n' : chunk
              if (!res.write(data)) await once(res, 'drain', { signal: AbortSignal.timeout(15000) })
            }
            if (progressive) res.write('null\n')
          }
          return res.end()
        }
        if (share && route?.status === 200 && ['SSG', 'HIT'].includes(route.cache)) {
          return cached('text/html; charset=utf-8', route.body, age)
        }
        if (route) return send('text/html', route.body, route.status)
        if (Object.hasOwn(pages, path)) {
          const { title, body } = await pages[path](new URLSearchParams(query))
          return send(
            'text/html',
            '<!doctype html><html lang="pt-BR"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>' +
              text(title) +
              '</title><link rel="stylesheet" href="/style.css"><body>' +
              render(body) +
              '</body></html>',
          )
        }
        if (!demoAssets && path !== '/style.css') return res.writeHead(404).end()
        const file = path === '/' ? '/index.html' : path
        if (
          ![
            '/runtime.js',
            '/style.css',
            '/index.html',
            '/main.js',
            '/ui.js',
            '/pages/index.js',
          ].includes(file)
        )
          return res.writeHead(404).end()
        if (!/^\/[\w-]+(\/[\w-]+)*\.(html|js|css)$/.test(file)) return res.writeHead(404).end()
        const body = await readFile('dist' + file).catch((error) => {
          if (error.code !== 'ENOENT') throw error
        })
        return body ? send(types[extname(file)], body) : res.writeHead(404).end()
      })
    } catch (error) {
      trace.record('server', error)
      if (res.headersSent || res.destroyed) return res.destroy()
      if (process.env.TESSURIX_DEV === '1')
        return send('text/html', errorPage('Erro ao responder ' + path, describe(error)), 500)
      res.writeHead(500).end()
    }
  })
  ops.attach(server)
  server.on('close', () => store?.disconnect())
  return server
}
