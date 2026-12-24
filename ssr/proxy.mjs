// Rewrites to another server, such as an application that is being replaced part by part.
import http from 'node:http'
import https from 'node:https'
import { pipeline } from 'node:stream/promises'

// The connections stay open, so each visit does not start a new one.
const options = { keepAlive: true, maxFreeSockets: 64, scheduling: 'lifo', timeout: 60000 }
const clients = {
  'http:': { request: http.request, agent: new http.Agent(options) },
  'https:': { request: https.request, agent: new https.Agent(options) },
}
const dropped = new Set(
  'connection keep-alive transfer-encoding upgrade te trailer proxy-authorization proxy-authenticate proxy-connection host expect'.split(' '),
)
/** Without the headers of the connection itself. */
function pass(headers) {
  const named = headers.connection?.toLowerCase().split(/\s*,\s*/) ?? []
  const kept = {}
  for (const key in headers) if (!dropped.has(key) && !named.includes(key)) kept[key] = headers[key]
  return kept
}
/** The session of this application stays here. */
const visible = (header) =>
  header
    .split(';')
    .filter((part) => !/^\s*(?:__Host-)?tessurix\w*=/.test(part))
    .join(';')
    .trim()

function send(url, req, res, headers) {
  return new Promise((resolve, reject) => {
    const { request, agent } = clients[url.protocol]
    const out = request(url, { method: req.method, headers, agent })
    const stop = () => {
      if (!res.writableFinished) out.destroy()
    }
    res.once('close', stop)
    out.once('response', resolve)
    out.once('error', (error) => {
      res.off('close', stop)
      // The other server closed a connection that was waiting. Nothing was answered yet.
      if (out.reusedSocket && error.code === 'ECONNRESET' && ['GET', 'HEAD'].includes(req.method) && !res.destroyed)
        send(url, req, res, headers).then(resolve, reject)
      else reject(error)
    })
    out.on('timeout', () => out.destroy(Error('Timeout')))
    // A body needs its length or its chunks, so a request without them has none.
    if (req.headers['content-length'] || req.headers['transfer-encoding']) req.pipe(out)
    else out.end()
  })
}
export async function forward(url, req, res) {
  const headers = pass(req.headers)
  if (headers.cookie !== undefined) {
    headers.cookie = visible(headers.cookie)
    if (!headers.cookie) delete headers.cookie
  }
  if (req.headers.host) headers['x-forwarded-host'] = req.headers.host
  let answer
  try {
    answer = await send(url, req, res, headers)
  } catch (error) {
    if (res.destroyed) return
    throw Object.assign(Error('No answer from ' + url.origin, { cause: error }), { txStatus: 502, txReport: true })
  }
  // The other server decides its own policy.
  for (const name of ['Content-Security-Policy', 'Referrer-Policy', 'Cache-Control']) res.removeHeader(name)
  const received = pass(answer.headers)
  delete received['x-request-id']
  res.writeHead(answer.statusCode, received)
  await pipeline(answer, res)
}
