import { createHash } from 'node:crypto'
import { constants, crc32, createBrotliCompress, createGzip, brotliCompress, deflateRawSync, gzip } from 'node:zlib'
import { promisify } from 'node:util'

const asyncBrotli = promisify(brotliCompress)
const asyncGzip = promisify(gzip)
const text = /^(text\/(?!event-stream)|application\/(json|xml|javascript|manifest\+json|ld\+json|x-tessurix-stream)|image\/svg\+xml)/
const minimum = 1024
const quality = (level) => ({ params: { [constants.BROTLI_PARAM_QUALITY]: level } })

function weigh(header = '') {
  const weights = new Map()
  for (const part of header.toLowerCase().split(',')) {
    const [name, ...params] = part.split(';').map((value) => value.trim())
    const q = params.find((param) => param.startsWith('q='))
    weights.set(name, q ? Number(q.slice(2)) || 0 : 1)
  }
  return (name) => weights.get(name) ?? weights.get('*') ?? 0
}
/** The encoding that the browser prefers, among the two that the server produces. */
export function accepted(header) {
  const weight = weigh(header)
  if (weight('br') && weight('br') >= weight('gzip')) return 'br'
  return weight('gzip') ? 'gzip' : undefined
}
/**
 * A gzip file made of parts, where the one that every page has is compressed only once, when the server starts.
 * Each part ends with a full flush, so it does not refer to the text of the others.
 */
function spliced(sheet) {
  const text = Buffer.from(sheet)
  const flushed = { finishFlush: constants.Z_FULL_FLUSH }
  const ready = deflateRawSync(text, { ...flushed, level: 9 })
  const start = Buffer.from([31, 139, 8, 0, 0, 0, 0, 0, 0, 3])
  return (html, at) => {
    const before = Buffer.from(html.slice(0, at))
    const after = Buffer.from(html.slice(at + sheet.length))
    const end = Buffer.alloc(8)
    end.writeUInt32LE(crc32(after, crc32(text, crc32(before))))
    end.writeUInt32LE(before.length + text.length + after.length, 4)
    return Buffer.concat([start, deflateRawSync(before, flushed), ready, deflateRawSync(after), end])
  }
}
/** sheet: the CSS that goes inside every page. */
export function compression(enabled, sheet) {
  if (enabled !== undefined && typeof enabled !== 'boolean') throw Error('compress must be true or false')
  // Vercel compresses at the edge.
  if (process.env.VERCEL === '1') enabled = false
  // Scripts, styles and stored pages do not change between requests, so each is compressed once.
  const saved = new Map()
  let bytes = 0
  const splice = enabled && sheet?.length >= minimum ? spliced(sheet) : undefined
  /** Only when the CSS is most of the page. In the others, Brotli makes a smaller file, outside the main thread. */
  function join(req, body) {
    if (!splice || typeof body !== 'string' || sheet.length < body.length / 2 || !weigh(req.headers['accept-encoding'])('gzip')) return
    const at = body.indexOf(sheet)
    if (at >= 0) return splice(body, at)
  }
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
      if (!name || body == null || req.method === 'HEAD') return body
      const cacheKey = key === undefined ? undefined : typeof key === 'string' && key.length > 128 ? createHash('sha256').update(key).digest('hex') : String(key)
      const entryKey = cacheKey === undefined ? undefined : name + ':' + cacheKey
      const hit = entryKey === undefined ? undefined : saved.get(entryKey)
      if (hit) {
        saved.delete(entryKey)
        saved.set(entryKey, hit)
      }
      const ready = hit?.data
      // A text never has fewer bytes than its length, and counting them reads all of it.
      if (!ready && body.length < minimum && Buffer.byteLength(body) < minimum) return body
      const joined = key === undefined ? join(req, body) : undefined
      const data =
        ready ??
        joined ??
        (await (name === 'br' ? asyncBrotli(body, quality(key === undefined ? 4 : 9)) : asyncGzip(body)))
      if (!res.headersSent) res.setHeader('Content-Encoding', joined ? 'gzip' : name)
      if (!ready && entryKey !== undefined && data.length < 4 * 1024 * 1024) {
        const cost = data.length + entryKey.length * 2
        saved.set(entryKey, { data, cost })
        bytes += cost
        for (const [oldKey, oldVal] of saved) {
          if (bytes <= 32 * 1024 * 1024) break
          saved.delete(oldKey)
          bytes -= oldVal.cost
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
