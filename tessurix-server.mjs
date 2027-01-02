import { withoutLocale } from './ssr/i18n.mjs'
import { siteOf } from './ssr/origins.mjs'
import { operations } from './ssr/operations.mjs'
import { endpoint, cookies } from './ssr/http.mjs'
import { canonicalPath, localPath, destination } from './ssr/patterns.mjs'
import { contentSecurityPolicy } from './ssr/csp.mjs'
import { pauses } from './ssr/instant.mjs'
import { inlineStyles, laterCode, scriptHashes } from './ssr/inline.mjs'
import { describe, errorPage } from './ssr/errors.mjs'
import { auth } from './ssr/auth.mjs'
import { connectStore } from './ssr/store.mjs'
import { createHash, randomBytes } from 'node:crypto'
import { loadRoutes } from './ssr/routes.mjs'
import { control } from './ssr/control.mjs'
import { pipeline, fileMiddleware } from './ssr/middleware.mjs'
import { dispatch } from './ssr/actions.mjs'
import { submit } from './ssr/forms.mjs'
import { compression } from './ssr/compress.mjs'
import { background, draft, requests } from './ssr/request.mjs'
import { forward } from './ssr/proxy.mjs'
import { assetPrefix, basePath, insideBase, prefixLocations, slashed, trailingSlash, versions } from './ssr/base.mjs'
import { once } from 'node:events'
import { pipeline as pipe } from 'node:stream/promises'
import { createServer } from 'node:http'
import { readFile } from 'node:fs/promises'
import { basename, extname } from 'node:path'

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
  compress = router?.config?.compress ?? (process.env.TESSURIX_COMPRESS ? process.env.TESSURIX_COMPRESS === '1' : !process.env.TESSURIX_DEV),
} = {}) {
  const store = redis ?? connectStore(process.env.TESSURIX_REDIS_URL)
  const config = router?.config ?? {}
  const tags = new Map()
  /** The same page is sent many times. */
  const tagOf = (body) => {
    let tag = tags.get(body)
    if (tag) {
      tags.delete(body)
      tags.set(body, tag)
    } else {
      if (tags.size >= 256) tags.delete(tags.keys().next().value)
      tags.set(body, (tag = '"' + createHash('sha256').update(body).digest('hex') + '"'))
    }
    return tag
  }
  const rules = router?.rules
  // {'/old': '/new'}. Lists and functions are patterns, in ssr/rules.mjs.
  const fixed = (value) =>
    typeof value === 'object' && !Object.values(value ?? {}).some((item) => typeof item === 'object')
      ? Object.entries(value ?? {})
      : []
  const rewrites = new Map(fixed(config.rewrites).map(([a, b]) => [localPath(a), localPath(b)]))
  const redirects = new Map(
    fixed(config.redirects).map(([a, b]) => [localPath(a), destination(b, router?.origins)]),
  )
  const styles = inlineStyles(router ? config.inlineCss : false, scriptHashes(config.sri, router?.scripts), router?.criticalCss, router?.reading)
  const zip = compression(compress, styles.sheet)
  const policy = contentSecurityPolicy(config.csp, router?.origins, styles.hashes, router && assetPrefix(), styles.scripts)
  const session = auth({
    ...identity,
    builtIn: config.accounts !== false,
    origin,
    redis: store,
    protectedPaths: [...protectedPaths, ...(config.protectedPaths ?? [])],
    plain: (path) => withoutLocale(config.site?.i18n, path),
  })
  const ops = operations({ ...config.monitoring, ...monitoring, store, router, requests: router?.logging })
  const chain = [
    session.guard,
    ...(router?.middleware ? [fileMiddleware(router, origin, session.guard)] : []),
    ...middleware,
  ]
  actions = { ...config.actions, ...actions, ...session.actions }
  if (config.accounts !== false) api = { ...api, '/api/me': (_, ctx) => ({ name: ctx.user }) }
  let builtins
  const later = background(router?.waitUntil)
  const test = process.env.TESSURIX_DEV || config.exposeTestingApi === true ? pauses() : undefined
  const baseHeaders = {
    'X-Content-Type-Options': 'nosniff',
    'Referrer-Policy': 'same-origin',
    'Content-Security-Policy': "default-src 'none'; frame-ancestors 'none'; base-uri 'none'",
    'X-Frame-Options': 'DENY',
  }
  const server = createServer((req, res) => {
    const [whole, search] = req.url.split(/\?(.*)/s)
    if (test && whole === '/_tessurix/instant') return test.answer(req, res, search)
    const outer = router?.outside
    if (outer) {
      const query = new URLSearchParams(search)
      for (const [key, value] of outer.headers(whole, req, query)) res.setHeader(key, value)
      const moved = outer.redirect(whole, req, query)
      if (moved) return res.writeHead(moved.status, { ...baseHeaders, Location: moved.location }).end()
      const external = outer.rewrite(whole, req, query, () => undefined)?.external
      if (external) return ops.traced(req, res, (req, res) => answer(req, res, external))
    }
    // The probes of the machine and the image service of Vercel do not know the base.
    if (basePath() && !/^\/(_tessurix\/(live|ready)|_vercel\/image)(\?|$)/.test(req.url)) {
      const url = insideBase(req.url)
      if (url === undefined) return res.writeHead(404, baseHeaders).end()
      req.url = url
    }
    if (basePath() || trailingSlash()) prefixLocations(res)
    let bare = false
    if (trailingSlash()) {
      // Inside, the addresses have no slash. One that came without it moves to the one with it.
      const [path, query] = req.url.split(/\?(.*)/s)
      const own = /^\/(?![/\\]).*[^/]\/$/.test(path) ? path.slice(0, -1) : path
      bare = !whole.endsWith('/') && slashed(own)
      if (own !== path && slashed(own)) req.url = own + (query === undefined ? '' : '?' + query)
    }
    return ops.traced(req, res, (req, res) => answer(req, res, undefined, bare))
  })
  /** outer: another server that a rule with basePath: false chose. bare: the address needs a slash at the end. */
  async function answer(req, res, outer, bare) {
    res.setHeader('X-Content-Type-Options', 'nosniff')
    // Pages read it from props.nonce. Without "'nonce'" in the configuration there is none.
    const nonce = policy.nonce ? randomBytes(16).toString('base64') : undefined
    const originalPolicy = policy.header(nonce)
    res.setHeader('Content-Security-Policy', originalPolicy)
    const document = (html, stored) => styles.document(req, res, html, stored, originalPolicy)
    res.setHeader('Referrer-Policy', 'same-origin')
    res.setHeader('Permissions-Policy', 'camera=(), microphone=(), geolocation=()')
    if (/(?:^|;\s*)frame-ancestors\s+'none'(?:\s*;|$)/i.test(originalPolicy)) res.setHeader('X-Frame-Options', 'DENY')
    if (origin?.startsWith('https:') || req.socket.encrypted || req.headers['x-forwarded-proto'] === 'https')
      res.setHeader('Strict-Transport-Security', 'max-age=31536000; includeSubDomains')
    res.setHeader('Cache-Control', 'no-store')

    let [original, query] = req.url.split(/\?(.*)/s)
    // The social image of a page passes the same checks as the page.
    // So does the part of a page that opens inside another one.
    const asked = original === '/_tessurix/region' && router && ['GET', 'HEAD'].includes(req.method) ? new URLSearchParams(query) : undefined
    const target =
      asked || (original === '/_tessurix/og.png' && router) ? (new URLSearchParams(query).get('path') ?? '') : undefined
    if (asked) query = asked.get('search') || undefined
    const { languages } = router ?? {}
    const secure = origin?.startsWith('https:')
    // i18n: the language of the address, and the route that it has inside.
    const place = languages && !outer && target === undefined ? languages.read(original, query, req, secure) : undefined
    const plain = place?.rest ?? original
    const full = place?.locale ? '/' + place.locale + (plain === '/' ? '' : plain) : original
    let path = target !== undefined ? (languages?.find(target, req) ?? target) : (rewrites.get(plain) ?? place?.path ?? original)
    let moved, external = outer
    const extra = new Set()
    if (rules && !outer && target === undefined) {
      const search = new URLSearchParams(query)
      for (const [key, value] of rules.headers(plain, req, search, full)) {
        res.setHeader(key, value)
        extra.add(key)
      }
      if (rules.redirects) moved = rules.redirect(plain, req, search, full)
      if (moved && languages && !moved.whole) moved.location = languages.shown(place.locale, moved.location)
      if (!moved && rules.rewrites) {
        const next = languages ? rules.rewrite(rewrites.get(plain) ?? plain, req, search, (path) => languages.known(place.locale, path), full) : rules.rewrite(path, req, search, router.known)
        external = next?.external
        if (next?.query !== undefined) {
          path = languages?.pathOf(place.locale, next.path) ?? next.path
          query = next.query
        }
      }
    }
    if (!moved && !external && place?.moved) {
      moved = place.moved
      if (place.cookie) res.appendHeader('Set-Cookie', place.cookie)
    }
    if (bare && !config.skipTrailingSlashRedirect && !moved && !external && router && target === undefined && ['GET', 'HEAD'].includes(req.method) && /^\/(?![/\\])/.test(original) && !original.includes('\\') && !router.api?.(original) && router.known(original))
      moved = { status: 308, location: original + (query ? '?' + query : '') }
    // One address per page. No route ends with a slash, so this never hides one.
    if (!moved && !external && router && target === undefined && ['GET', 'HEAD'].includes(req.method) && /^\/(?![/\\]).*[^/]\/$/.test(original)) {
      const location = original.slice(0, -1) + (query ? '?' + query : '')
      if (URL.canParse(location, 'http://local') && router.known(original.slice(0, -1))) {
        if (!config.skipTrailingSlashRedirect) moved = { status: 308, location }
        else if (path === original) path = original.slice(0, -1)
      }
    }
    const finish = async (type, body, status, key) => {
      const data = await zip.body(req, res, type, body, key)
      // The time limit may have answered during the compression.
      if (!res.headersSent && !res.destroyed) res.writeHead(status, { 'Content-Type': type }).end(data)
    }
    const send = (type, body, status = 200, key) => {
      type += '; charset=utf-8'
      if (zip.enabled(type)) return finish(type, body, status, key)
      res.writeHead(status, { 'Content-Type': type }).end(body)
    }
    const trace = ops.begin(req, res, target === undefined ? path : original)
    let jar
    const ctx = {
      path,
      trace,
      original: target ?? original,
      locale: place?.locale ?? (place && config.site.defaultLocale),
      get query() {
        return query
      },
      // A rewrite of the middleware may bring its own.
      set query(next) {
        query = next
      },
      req,
      res,
      send,
      zip,
      user: null,
      locals: {},
      requestId: res.getHeader('X-Request-Id'),
      get cookies() {
        return (jar ??= cookies(req, res, origin?.startsWith('https:')))
      },
    }
    const request = {
      req,
      // For @tessurix/runtime/node.
      res,
      signal: trace.signal,
      // For @tessurix/runtime/auth, which writes addresses and cookies.
      origin: siteOf(req, origin),
      get sent() {
        return res.headersSent
      },
      // For revalidatePath() and the other functions of the runtime.
      router,
      work: [],
      // For getLocale() outside of a page, such as in an action.
      locale: languages && (place?.locale ?? languages.of(req)),
      // The language of the address, or of the visitor when no address has one.
      said: place?.locale,
      fresh: () => router?.since?.(ctx.path),
      cookies: () => ctx.cookies,
      after: later.collector(res, trace.background),
      draft: draft(router?.draftSecret, {
        req,
        res,
        cookies: () => ctx.cookies,
        secure: origin?.startsWith('https:'),
      }),
    }
    return requests.run(request, () => reply())
    async function reply() {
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
      if (moved) {
        let unsafe = typeof moved.location !== 'string' || /^\/[/\\]|[\r\n]/.test(moved.location)
        if (!unsafe) {
          try {
            const decoded = decodeURIComponent(moved.location)
            unsafe = /^\/[/\\]|[\r\n]/.test(decoded)
          } catch {
            unsafe = true
          }
        }
        if (unsafe) return res.writeHead(400).end()
        return res.writeHead(moved.status, { Location: moved.location }).end()
      }
      if (target !== undefined) {
        try {
          localPath(target)
          if (asked) localPath(asked.get('from'))
        } catch {
          return res.writeHead(400).end()
        }
      }
      await pipeline(chain, ctx, async () => {
        const { path } = ctx
        if (process.env.TESSURIX_DEV && router && !external && !ctx.external && !redirects.has(original)) {
          const place = asked ? (languages?.find(asked.get('from'), req) ?? asked.get('from')) : path
          // A link that is only on the screen does not build its page.
          if (req.headers['x-tessurix-prefetch'] && router.closedFor(place).length) return res.writeHead(204, { 'Cache-Control': 'no-store' }).end()
          await router.open(place)
          const file = router.fileOf(place)
          if (file) process.send?.({ used: file })
        }
        const age = router?.cdn?.get(path)
        const share =
          age &&
          !ctx.user &&
          !req.headers.cookie &&
          !req.headers.authorization &&
          !res.hasHeader('Set-Cookie') &&
          !query &&
          (place ? path === place.path && !place.varies : path === original) &&
          !middleware.length &&
          !rules?.varies(plain) &&
          !Object.hasOwn(api, path) &&
          !router?.api?.(path) &&
          !router?.middleware?.matches(path)
        if (age) res.setHeader('Vary', 'Cookie, Authorization, Sec-Fetch-Dest' + (place?.varies ? ', Accept-Language' : ''))
        // What a link shows before the click: the shared part, or also the data of this visitor that the browser may keep.
        const early = ['shell', 'full', 'navigation'].includes(req.headers['x-tessurix-prefetch']) && req.method === 'GET' ? req.headers['x-tessurix-prefetch'] : undefined
        const nothing = () => res.writeHead(204, { 'Cache-Control': 'no-store' }).end()
        if (req.headers['x-tessurix-prefetch'] && !early && (!share || req.method !== 'GET')) return res.writeHead(204).end()
        if (early && (!router || external || ctx.external || redirects.has(original) || Object.hasOwn(api, path) || router.api?.(path) || router.assets?.get(path) || (config.accounts === false ? /^\/(_|style\.css$)/ : /^\/(_|(login|conta|style\.css)$)/).test(path)))
          return nothing()
        /** The browser already has this content. */
        const unchanged = (tag) =>
          req.headers['if-none-match']
            ?.split(/,\s*/)
            .some((v) => v === '*' || v.replace(/^W\//, '') === tag)
        function cached(type, body, seconds, hash, browser = 0) {
          if (res.hasHeader('Set-Cookie')) return finish(type, body, 200)
          const tag = '"' + (hash ?? createHash('sha256').update(body).digest('hex')) + '"'
          // The compressed and the original bytes share a weak validator.
          if (config.generateEtags !== false || !type.startsWith('text/html')) res.setHeader('ETag', (zip.enabled(type) ? 'W/' : '') + tag)
          if (!extra.has('cache-control')) res.setHeader('Cache-Control',
            // Without a time for shared caches, the address changes with the content.
            browser && !seconds
              ? 'public, max-age=' + browser + ', immutable'
              : 'public, max-age=' + browser + (browser ? '' : ', must-revalidate') + ', s-maxage=' + seconds +
                // expireTime: the CDN may send the old page while it asks for the new one.
                (seconds && router?.expire > seconds ? ', stale-while-revalidate=' + (router.expire - seconds) : ''),
          )
          if (res.hasHeader('ETag') && unchanged(tag)) return res.writeHead(304).end()
          return finish(type, body, 200, tag)
        }
        if (target !== undefined && !asked) {
          const search = new URLSearchParams(query)
          const body = await router.drawing(path, search.get('id') ?? undefined, search.get('kind') ?? undefined)
          return body ? cached('image/png', body, 0) : res.writeHead(404).end()
        }
        // Vercel answers /_vercel/image itself. Here it keeps the same build working outside Vercel.
        if (router?.image && ['/_tessurix/image', '/_vercel/image'].includes(path)) {
          const { type, body, age } = await router.image(query, req.headers.accept, 'http://127.0.0.1:' + req.socket.localPort)
          res.appendHeader('Vary', 'Accept')
          // Opened alone, an image from outside runs nothing with the address of this site.
          res.setHeader('Content-Security-Policy', "default-src 'none'; style-src 'unsafe-inline'; sandbox")
          if (type === 'image/svg+xml') res.setHeader('Content-Disposition', 'attachment; filename="image.svg"')
          return cached(type, body, age, undefined, age)
        }
        const outside = ctx.external ?? external
        if (outside) return forward(outside, req, res)
        if (redirects.has(original))
          return res.writeHead(307, { Location: redirects.get(original) }).end()
        if (path.startsWith('/_actions/')) {
          trace.type = 'action'
          return await dispatch(req, res, actions, path.slice(10), origin, router, ctx.locals)
        }
        const handler = router?.api?.(path)
        if (handler) return endpoint(ctx, handler, origin, router)
        const context = {
          reportFailure: trace.record,
          cookies: ctx.cookies,
          locals: ctx.locals,
          nonce,
          draft: request.draft.isEnabled,
          errorId: ctx.requestId,
          redirect(target, type) {
            throw Object.assign(Error('redirect'), { txRedirect: languages?.shown(place?.locale, target) ?? target, txReplace: type === 'replace' })
          },
          path: ctx.original,
          fresh: req.headers['x-tessurix-fresh'] === '1',
          have: req.headers['x-tessurix-have'],
          early,
          whole: router?.whole?.(req.headers['user-agent']),
          notFound() {
            throw Object.assign(Error('not found'), { txNotFound: true })
          },
        }
        if (asked) {
          // An address that a rule sends elsewhere opens as a whole page.
          const html =
            !(rules?.redirects && rules.redirect(withoutLocale(config.site?.i18n, path), req, new URLSearchParams(query), path)) &&
            (await router.region({ path, from: languages?.find(asked.get('from'), req) ?? asked.get('from'), name: asked.get('name'), query, user: ctx.user, ssoEnabled: session.ssoEnabled, context }))
          return html ? send('text/html', html) : res.writeHead(404).end()
        }
        const name = req.method === 'POST' && query ? new URLSearchParams(query).get('_action') : null
        const form = name ? router?.form?.(path, name) : undefined
        if (form) trace.type = 'action'
        const posted =
          form && (await submit(ctx, form, { origin, router, context, query, ssoEnabled: session.ssoEnabled }))
        if (form && !posted) return
        trace.type = 'render'
        if (!posted && !['GET', 'HEAD'].includes(req.method))
          return res.writeHead(405, { Allow: 'GET, HEAD' }).end()
        if (!posted && Object.hasOwn(api, path)) {
          const result = await api[path](new URLSearchParams(query), ctx)
          return send('application/json', JSON.stringify(result))
        }
        const builtin = path === '/login' || path === '/conta' || path.startsWith('/_tessurix/')
        const routes = router ?? (builtin ? await (builtins ??= loadRoutes(store)) : null)
        // A CDN keeps a file while its version is in the address. Browsers ask for scripts and fonts of another origin with CORS.
        const shared = router && assetPrefix() && (path.startsWith('/_tessurix/') || Object.hasOwn(versions, path))
        if (shared) res.setHeader('Access-Control-Allow-Origin', '*')
        const kept = shared && Object.hasOwn(versions, path) && query === 'v=' + versions[path] ? 31536000 : 0
        let asset = routes?.assets?.get(path) ?? (/[^\w./-]/.test(path) ? routes?.assets?.get(canonicalPath(path)) : undefined)
        const avif = asset?.type === 'image/webp' && path.startsWith('/_tessurix/img/') && routes.assets.get(path.slice(0, -4) + 'avif')
        if (avif) {
          res.appendHeader('Vary', 'Accept')
          if (req.headers.accept?.includes('image/avif')) asset = avif
        }
        const body =
          asset && (typeof asset.body === 'function' ? await asset.body() : (asset.body ?? (await readFile(asset.file))))
        if (asset && body !== undefined) {
          // The names of these fonts, icons and imported images have the hash of the file.
          return cached(asset.type, body, 0, asset.hash, /^\/(_tessurix\/(fonts|icon|file|img\/\w+\/_media)|_media)\//.test(path) ? 31536000 : kept)
        }
        if (routes?.scripts.has(path)) {
          if (kept || /^\/_tessurix\/(?:[a-f0-9]{24}|chunk-[A-Z0-9]+)\.js(\.map)?$/.test(path))
            res.setHeader('Cache-Control', 'public, max-age=31536000, immutable')
          return send(path.endsWith('.map') ? 'application/json' : types['.js'], routes.scripts.get(path), 200, routes.scripts.get(path))
        }
        // Before the pages: a catch-all route or a _not-found in the root also matches this address.
        const style =
          path === '/style.css' &&
          (await readFile('dist/style.css').catch((error) => {
            if (error.code !== 'ENOENT') throw error
          }))
        // The browser keeps the style sheet and only asks whether it changed.
        if (style) return cached('text/css; charset=utf-8', style, 0, undefined, kept)
        const route =
          posted ?? (await routes?.resolve(path, query, ctx.user, session.ssoEnabled, res, context))
        // The page may answer by itself, with nodeContext().
        if (res.destroyed || res.writableEnded) return
        if (route?.status === 200 && res.statusCode !== 200) route.status = res.statusCode
        if (early && (!route || route.redirect || route.status !== 200)) return nothing()
        // The page may choose another status, with nodeContext().
        if (route?.redirect) return res.writeHead([301, 302, 307, 308].includes(res.statusCode) ? res.statusCode : route.permanent ? 308 : 303, { Location: route.redirect }).end()
        if (route?.cache) res.setHeader('X-Tessurix-Cache', route.cache)
        const edition = route?.status === 200 ? (route.edition ?? router?.editionOf?.(route)) : undefined
        if (edition) res.setHeader('X-Tessurix-Edition', edition)
        // The browser already shows this version of the shared part, so only the rest goes.
        const same = !!edition && req.headers.accept === 'application/x-tessurix-stream' && req.headers['x-tessurix-shell'] === edition
        if (same) res.setHeader('X-Tessurix-Shell', 'same')
        if (same && !route.chunks) return send('application/x-tessurix-stream', 'null\n')
        // The static part goes, and the rest waits. A page that has none waits as a whole.
        const held = !early && route && !['SSG', 'HIT', 'STALE'].includes(route.cache) ? test?.wait(req) : undefined
        const partly = route?.cache === 'PARTIAL' && route.chunks
        if (held && !partly) await held
        if (route?.chunks) {
          const progressive = route.progressive && req.headers.accept === 'application/x-tessurix-stream'
          const type = progressive ? 'application/x-tessurix-stream' : 'text/html'
          res.appendHeader('Vary', 'Accept')
          const coder = zip.stream(req, res, type)
          // The policy depends on what the first part has, and goes before it.
          const chunks = route.chunks(progressive)[Symbol.asyncIterator]()
          const opening = !progressive && req.method !== 'HEAD' ? await chunks.next() : undefined
          if (opening && !opening.done) opening.value = document(opening.value)
          const allowed = opening && laterCode(res)
          res.writeHead(route.status, { 'Content-Type': type + '; charset=utf-8' })
          const out = coder ?? res
          const sent = coder && pipe(coder, res).catch((err) => {
            if (!res.destroyed) trace.record('stream', err)
          })
          const closed = new AbortController()
          const onClose = () => closed.abort()
          res.once('close', onClose)
          if (req.method !== 'HEAD') {
            let skip = same && progressive
            try {
              for (let next = opening ?? (await chunks.next()); !next.done; next = await chunks.next()) {
                const chunk = next.value
                if (res.destroyed) {
                  coder?.destroy()
                  return
                }
                if (skip) {
                  skip = false
                  await held
                  continue
                }
                const data = progressive ? JSON.stringify(chunk) + '\n' : next === opening ? chunk : allowed(chunk)
                if (!out.write(data)) {
                  try {
                    await once(out, 'drain', { signal: AbortSignal.any([closed.signal, AbortSignal.timeout(15000)]) })
                  } catch (error) {
                    if (res.destroyed || closed.signal.aborted) {
                      coder?.destroy()
                      return
                    }
                    throw error
                  }
                }
                if (partly) await held
              }
            } finally {
              res.off('close', onClose)
              await chunks.return?.()
              if (res.destroyed) coder?.destroy()
            }
            if (progressive) out.write('null\n')
          } else {
            res.off('close', onClose)
          }
          out.end()
          return sent
        }
        if (share && route?.status === 200 && ['SSG', 'HIT'].includes(route.cache)) {
          return cached('text/html; charset=utf-8', document(route.body, true), age)
        }
        // A stored page is the same text until it is refreshed.
        const stored = ['SSG', 'HIT', 'STALE'].includes(route?.cache)
        if (route) {
          const body = document(route.body, stored)
          // The browser keeps a page that is the same for everyone, and asks if it changed. After the login nothing stays in it.
          if (stored && route.status === 200 && config.generateEtags !== false && !ctx.user && !res.hasHeader('Set-Cookie') && res.getHeader('Cache-Control') === 'no-store') {
            const tag = tagOf(body)
            res.setHeader('Cache-Control', 'private, no-cache')
            res.setHeader('ETag', (zip.enabled('text/html') ? 'W/' : '') + tag)
            if (unchanged(tag)) return res.writeHead(304).end()
          }
          return send('text/html', body, route.status, stored ? tagOf(body) : undefined)
        }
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
        if (!demoAssets) {
          // Next.js also answers a missing address with a page. Images and handlers do not need one.
          const page = /^\/(api|_)|\.\w+$/.test(path) && !req.headers.accept?.includes('text/html') ? undefined : await routes?.lost?.(path, query, ctx.user, { ...context, ssoEnabled: session.ssoEnabled })
          return page ? send('text/html', document(page.body), 404) : res.writeHead(404).end()
        }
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
        const content = await readFile('dist' + file).catch((error) => {
          if (error.code !== 'ENOENT') throw error
        })
        if (!content) return res.writeHead(404).end()
        return send(types[extname(file)], content)
      })
    } catch (error) {
      // notFound(), redirect(), forbidden() and unauthorized() in a handler or in the middleware.
      if (!res.headersSent && !res.destroyed) {
        if (control(error)?.txRedirect)
          return res.writeHead(error.txPermanent ? 308 : req.method === 'GET' ? 307 : 303, { Location: destination(error.txRedirect, router?.origins) }).end()
        if (error?.txNotFound || error?.txDenied) return res.writeHead(error.txDenied ?? 404).end()
      }
      if (error?.txReport) trace.record('server', error)
      // Expected refusals, such as an image outside the allowed origins.
      if (error?.txStatus && !res.headersSent)
        return res.writeHead(error.txStatus, { 'Cache-Control': 'no-store' }).end()
      trace.record('server', error)
      if (res.headersSent || res.destroyed) return res.destroy()
      if (process.env.TESSURIX_DEV === '1')
        return send('text/html', error?.txBuild ? errorPage(error.message, error.txBuild, basename(process.cwd())) : errorPage('Erro ao responder ' + path, describe(error), basename(process.cwd())), 500)
      res.writeHead(500).end()
    }
    }
  }
  ops.attach(server, later)
  // Read by --export.
  server.publicFiles = () => [...(router?.assets?.keys() ?? []), ...(router?.scripts.keys() ?? [])]
  server.on('close', () => later.idle(15000).then(() => store?.disconnect()))
  return server
}
