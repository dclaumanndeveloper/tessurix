import { constants, createBrotliCompress, createGzip, brotliCompress, gzip } from 'node:zlib'
import { promisify } from 'node:util'

const asyncBrotli = promisify(brotliCompress)
const asyncGzip = promisify(gzip)
const text = /^(text\/(?!event-stream)|application\/(json|xml|javascript|manifest\+json|ld\+json|x-tessurix-stream)|image\/svg\+xml)/
const minimum = 1024
const quality = (level) => ({ params: { [constants.BROTLI_PARAM_QUALITY]: level } })

/** The encoding that the browser prefers, among the two that the server produces. */
export function accepted(header = '') {
  const weights = new Map()
  for (const part of header.toLowerCase().split(',')) {
    const [name, ...params] = part.split(';').map((value) => value.trim())
    const q = params.find((param) => param.startsWith('q='))
    weights.set(name, q ? Number(q.slice(2)) || 0 : 1)
  }
  const weight = (name) => weights.get(name) ?? weights.get('*') ?? 0
  if (weight('br') && weight('br') >= weight('gzip')) return 'br'
  return weight('gzip') ? 'gzip' : undefined
}
export function compression(enabled) {
  if (enabled !== undefined && typeof enabled !== 'boolean') throw Error('compress must be true or false')
  // Vercel compresses at the edge.
  if (process.env.VERCEL === '1') enabled = false
  // Scripts, styles and stored pages do not change between requests, so each is compressed once.
  const saved = { br: new Map(), gzip: new Map() }
  let bytes = 0
  function encoding(req, res, type) {
    if (!enabled || !text.test(type)) return
    if (!/\baccept-encoding\b/i.test(String(res.getHeader('Vary') ?? ''))) res.appendHeader('Vary', 'Accept-Encoding')
    if (res.hasHeader('Content-Encoding') || /no-transform/.test(String(res.getHeader('Cache-Control') ?? ''))) return
    return accepted(req.headers['accept-encoding'])
  }
  return {
    enabled: (type) => !!enabled && text.test(type),
    /** Returns the body to send and sets the headers. key: identifies a body that is sent many times. */
    async body(req, res, type, body, key) {
      const name = encoding(req, res, type)
      if (!name || body == null || Buffer.byteLength(body) < minimum || req.method === 'HEAD') return body
      const ready = key === undefined ? undefined : saved[name].get(key)
      const data =
        ready ??
        (await (name === 'br' ? asyncBrotli(body, quality(key === undefined ? 4 : 9)) : asyncGzip(body)))
      if (!res.headersSent) res.setHeader('Content-Encoding', name)
      if (!ready && key !== undefined && data.length < 4 * 1024 * 1024) {
        saved[name].set(key, data)
        bytes += data.length
        if (bytes > 32 * 1024 * 1024) {
          saved.br.clear()
          saved.gzip.clear()
          bytes = 0
        }
      }
      return data
    },
    /** A stream to write to, or undefined. Each part is flushed, so the browser receives it at once. */
    stream(req, res, type) {
      const name = req.method === 'HEAD' ? undefined : encoding(req, res, type)
      if (!name) return
      res.setHeader('Content-Encoding', name)
      return name === 'br'
        ? createBrotliCompress({ flush: constants.BROTLI_OPERATION_FLUSH, ...quality(4) })
        : createGzip({ flush: constants.Z_SYNC_FLUSH })
    },
  }
}
