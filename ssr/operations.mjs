import { randomUUID } from 'node:crypto'
import { describe } from './errors.mjs'
import { watching } from './logging.mjs'

export const version = '0.6.0-alpha.12'
const bounds = [5, 10, 25, 50, 100, 250, 500, 1000, 2500, 5000, 15000, Infinity]
export function operations({ router, store, logger, requests, timeoutMs = 30000, maxActive = 1024 }) {
  if (
    !Number.isSafeInteger(timeoutMs) ||
    timeoutMs < 1 ||
    timeoutMs > 2147483647 ||
    !Number.isSafeInteger(maxActive) ||
    maxActive < 1
  )
    throw Error('Invalid request limits')
  const watch = watching()
  let active = 0,
    draining = false,
    dropped = 0
  const buckets = new Map()
  const release = router?.release ?? 'local'
  const { onRequestError, tracing } = router?.instrumentation ?? {}
  if (tracing && typeof tracing.trace?.getTracer !== 'function')
    throw Error('tracing needs trace, context and propagation of @opentelemetry/api')
  const spans = new WeakMap()
  /** Runs the request inside a span that continues the trace of the caller. */
  function traced(req, res, answer) {
    const handle = watch ? (req, res) => watch.run(() => answer(req, res)) : answer
    if (!tracing || /^\/_tessurix\/(?:live|ready)$/.test(req.url)) return handle(req, res)
    const { trace, context, propagation } = tracing
    const parent = propagation?.extract(context.active(), req.headers) ?? context.active()
    // 1 is SpanKind.SERVER.
    return trace.getTracer('tessurix', version).startActiveSpan(req.method, { kind: 1 }, parent, (span) => {
      spans.set(res, span)
      return handle(req, res)
    })
  }
  function notify(error, request) {
    if (!onRequestError) return
    try {
      Promise.resolve(onRequestError(error, request)).catch(() => dropped++)
    } catch {
      dropped++
    }
  }
  const ready = () => !draining && (!store || store.status === 'ready')
  const write =
    logger === undefined
      ? (event) => {
          if (event.failure || process.env.TESSURIX_LOG === 'all') console.log(JSON.stringify(event))
        }
      : logger
  function begin(req, res, path) {
    const id = randomUUID(),
      started = performance.now()
    res.setHeader('X-Request-Id', id)
    const route = router?.label?.(path) ?? 'other'
    const trace = { type: 'render' }
    // A copy: the middleware may change the headers of the request.
    const about = () => ({ id, method: req.method, route, path: req.url, headers: { ...req.headers }, type: trace.type })
    let failure,
      logged,
      ended = false
    // The cause goes to stderr only. Events and metrics keep just the category.
    const record = (reason, error) => {
      // After a timeout or a closed connection, late errors only repeat that failure.
      const late = failure === 'timeout' || res.destroyed
      if (error !== undefined && error !== logged && !late) {
        logged = error
        notify(error, about())
        if (process.env.TESSURIX_ERRORS !== 'off') {
          spans.get(res)?.recordException(error instanceof Error ? error : String(error))
          watch?.error(id, route, describe(error))
          console.error('[tessurix] ' + id + ' ' + req.method + ' ' + route + '\n' + describe(error))
        }
      }
      failure ??= ['slot', 'stream', 'render', 'timeout', 'server', 'aborted', 'overload'].includes(
        reason,
      )
        ? reason
        : 'server'
    }
    const abort = new AbortController()
    const onClose = () => {
      if (!res.writableFinished) abort.abort(Error('Client closed'))
    }
    res.once('close', onClose)
    const timer = setTimeout(() => {
      if (res.writableFinished || res.destroyed) return
      abort.abort(Error('Request timeout'))
      record('timeout')
      if (res.headersSent) return res.destroy()
      res.setHeader('Cache-Control', 'no-store')
      res.writeHead(504).end()
    }, timeoutMs)
    timer.unref()
    active++
    function finish() {
      if (ended) return
      ended = true
      clearTimeout(timer)
      res.off('close', onClose)
      active--
      const status = res.writableFinished ? res.statusCode : 499
      if (status === 499) record('aborted')
      else if (status >= 500) record('server')
      const ms = performance.now() - started
      requests?.(req.method, req.url, status, ms)
      const cache = res.getHeader('X-Tessurix-Cache')
      const event = {
        event: 'http',
        version,
        release,
        id,
        route,
        method: ['GET', 'POST', 'HEAD', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'].includes(req.method)
          ? req.method
          : 'OTHER',
        status,
        ms: Math.round(ms * 100) / 100,
        failure,
        cache: ['HIT', 'SSG', 'STALE', 'BYPASS', 'MISS'].includes(cache) ? cache : undefined,
      }
      watch?.end(event, req.url)
      if (!buckets.has(route))
        buckets.set(route, {
          requests: 0,
          errors: 0,
          latency: bounds.map(() => 0),
          status: {},
          cache: {},
        })
      const span = spans.get(res)
      if (span) {
        span.updateName(event.method + ' ' + route)
        span.setAttributes({
          'http.request.method': event.method,
          'http.route': route,
          'http.response.status_code': status,
          'tessurix.request_id': id,
          ...(event.cache && { 'tessurix.cache': event.cache }),
        })
        // 2 is SpanStatusCode.ERROR.
        if (failure) span.setStatus({ code: 2, message: failure })
        span.end()
      }
      const b = buckets.get(route)
      b.requests++
      if (failure) b.errors++
      b.latency[bounds.findIndex((n) => ms <= n)]++
      b.status[status] = (b.status[status] ?? 0) + 1
      if (event.cache) b.cache[event.cache] = (b.cache[event.cache] ?? 0) + 1
      try {
        const promise = write?.(event)
        if (promise) Promise.resolve(promise).catch(() => dropped++)
      } catch {
        dropped++
      }
    }
    res.once('finish', finish)
    res.once('close', finish)
    /** A task of after() failed. The visitor already has the answer. */
    const background = (error) => {
      notify(error, about())
      if (process.env.TESSURIX_ERRORS !== 'off')
        console.error('[tessurix] ' + id + ' after() ' + route + '\n' + describe(error))
    }
    return Object.assign(trace, { record, background, signal: abort.signal, reject: draining || active > maxActive })
  }
  function snapshot() {
    const routes = Object.fromEntries(buckets)
    for (const [key, b] of buckets) {
      const quantile = (q) => {
        let left = Math.ceil(q * b.requests)
        const idx = b.latency.findIndex((n) => (left -= n) <= 0)
        return bounds[idx] === Infinity ? '>15000' : bounds[idx]
      }
      routes[key] = {
        ...structuredClone(b),
        p50: quantile(0.5),
        p95: quantile(0.95),
        p99: quantile(0.99),
      }
    }
    return {
      version,
      release,
      ready: ready(),
      draining,
      active,
      dropped,
      uptime: process.uptime(),
      rss: process.memoryUsage().rss,
      cpu: process.cpuUsage(),
      bounds: bounds.map((n) => (Number.isFinite(n) ? n : '+Inf')),
      routes,
    }
  }
  function attach(server, later) {
    server.metrics = snapshot
    let closing
    server.drain = (ms = 15000) => {
      if (!Number.isSafeInteger(ms) || ms < 1 || ms > 2147483647) throw Error('Invalid drain timeout')
      draining = true
      return (closing ??= new Promise((resolve, reject) => {
        const timer = setTimeout(() => server.closeAllConnections(), ms)
        server.close((err) => {
          clearTimeout(timer)
          // Inside a server of the project, this one never listens.
          if (err && err.code !== 'ERR_SERVER_NOT_RUNNING') reject(err)
          else resolve(later?.idle(ms))
        })
      }))
    }
  }
  return { begin, traced, attach, ready, snapshot }
}
