// Handlers written for the request and the answer of Node.js, such as the ones of Express.
import type { IncomingMessage, ServerResponse } from 'node:http'
import { Readable } from 'node:stream'
import { finished } from 'node:stream/promises'
import { draftMode, headers } from './runtime.js'

interface Router {
  revalidatePath(path: string): Promise<unknown>
}
export interface PreviewOptions {
  /** Seconds. Without it the preview ends with the browser. */
  maxAge?: number
  /** Only the addresses under it. */
  path?: string
}
interface Draft {
  isEnabled: boolean
  data?: unknown
  open(data: unknown, options?: PreviewOptions): void
  close(options?: { path?: string }): void
}
const current = () =>
  (Reflect.get(globalThis, Symbol.for('tessurix.request')) as { get(): { req: IncomingMessage; res: ServerResponse; router: Router; draft?: Draft } | undefined } | undefined)?.get()

export type Cookies = Partial<Record<string, string>>
export type QueryValues = Partial<Record<string, string | string[]>>
export interface NodeRequest extends IncomingMessage {
  cookies: Cookies
}
export interface ApiRequest extends NodeRequest {
  /** Parameters of the address and of the query. */
  query: QueryValues
  /** Already read, according to its Content-Type. */
  // biome-ignore lint/suspicious/noExplicitAny: it is what the visitor sent.
  body: any
  /** The visitor is in draft mode. */
  draftMode?: boolean
  preview?: boolean
  /** What setPreviewData() received. */
  // biome-ignore lint/suspicious/noExplicitAny: it is what the project gave.
  previewData?: any
}
type Send<T> = (body: T) => void
export interface ApiResponse<T = unknown> extends ServerResponse {
  send: Send<T>
  json: Send<T>
  status(code: number): ApiResponse<T>
  redirect(url: string): ApiResponse<T>
  redirect(status: number, url: string): ApiResponse<T>
  /** Draws a stored page again. */
  revalidate(path: string): Promise<void>
  setDraftMode(options: { enable: boolean }): ApiResponse<T>
  /** Turns the draft mode on, with data for getStaticProps() and getServerSideProps(): up to 2 KB, that the visitor cannot read. */
  setPreviewData(data: object | string, options?: PreviewOptions): ApiResponse<T>
  /** path: the same one of setPreviewData(). */
  clearPreviewData(options?: { path?: string }): ApiResponse<T>
}
export type ApiHandler<T = unknown> = (req: ApiRequest, res: ApiResponse<T>) => unknown
export interface ApiConfig {
  api?: {
    /** false leaves the body in the request, as a stream. sizeLimit: '1mb' when it is absent. */
    bodyParser?: boolean | { sizeLimit?: number | string }
    responseLimit?: boolean | number | string
    externalResolver?: boolean
  }
}

function bytes(size: number | string): number {
  if (typeof size === 'number') return size
  const [, number, unit = 'b'] = /^\s*(\d+(?:\.\d+)?)\s*([kmgt]?b)?\s*$/i.exec(size) ?? []
  if (number === undefined) throw Error('Invalid size: ' + size)
  return Math.floor(Number(number) * 1024 ** ['b', 'kb', 'mb', 'gb', 'tb'].indexOf(unit.toLowerCase()))
}
class HttpError extends Error {
  readonly status: number
  constructor(status: number, message: string) {
    super(message)
    this.status = status
  }
}
async function read(req: IncomingMessage, limit: number): Promise<Buffer> {
  if (Number(req.headers['content-length']) > limit) throw new HttpError(413, 'Body exceeded the limit')
  const parts: Buffer[] = []
  let size = 0
  for await (const part of req as AsyncIterable<Buffer>) {
    size += part.length
    if (size > limit) throw new HttpError(413, 'Body exceeded the limit')
    parts.push(part)
  }
  return Buffer.concat(parts)
}
function values(list: URLSearchParams): QueryValues {
  const found: QueryValues = {}
  for (const name of new Set(list.keys())) {
    const all = list.getAll(name)
    found[name] = all.length > 1 ? all : all[0]!
  }
  return found
}
async function bodyOf(req: IncomingMessage, limit: number): Promise<unknown> {
  const [type = '', ...rest] = (req.headers['content-type'] ?? 'text/plain').split(';').map((part) => part.trim().toLowerCase())
  const data = await read(req, limit)
  const charset = rest.find((part) => part.startsWith('charset='))?.slice(8).replaceAll('"', '')
  const text = () => (/^(iso-8859-1|latin1)$/.test(charset ?? '') ? data.toString('latin1') : data.toString('utf8'))
  if (type === 'application/json' || type === 'application/ld+json') {
    if (!data.length) return {}
    try {
      return JSON.parse(text())
    } catch {
      throw new HttpError(400, 'Invalid JSON')
    }
  }
  if (type === 'application/x-www-form-urlencoded') return values(new URLSearchParams(text()))
  return type === 'text/plain' ? text() : data
}
function cookiesOf(req: IncomingMessage): Cookies {
  const found: Cookies = {}
  for (const part of (req.headers.cookie ?? '').split(';')) {
    const at = part.indexOf('=')
    const name = part.slice(0, at).trim()
    if (at < 1 || Object.hasOwn(found, name)) continue
    const value = part.slice(at + 1).trim().replace(/^"(.*)"$/, '$1')
    try {
      found[name] = decodeURIComponent(value)
    } catch {
      found[name] = value
    }
  }
  return found
}
/** Adds a property that is read only when someone asks for it. */
function lazy(target: object, name: string, get: () => unknown) {
  Object.defineProperty(target, name, {
    configurable: true,
    enumerable: true,
    get() {
      const value = get()
      Object.defineProperty(target, name, { value, writable: true, configurable: true, enumerable: true })
      return value
    },
    set(value) {
      Object.defineProperty(target, name, { value, writable: true, configurable: true, enumerable: true })
    },
  })
}
/** The request of the page that is being drawn, and its answer, whose headers and status go with the page. */
export function nodeContext(): { req: NodeRequest; res: ServerResponse } {
  // A stored page has no request.
  headers()
  const { req, res } = current()!
  if (!('cookies' in req)) lazy(req, 'cookies', () => cookiesOf(req))
  return { req: req as NodeRequest, res }
}

/** What setPreviewData() received, or {} when only the draft mode is on. */
export const previewData = (): unknown => current()?.draft?.data ?? {}

const slot = Symbol.for('tessurix.node')
type Raw = (req: IncomingMessage, res: ServerResponse, context: { params: QueryValues; query: string | undefined; address: string }) => Promise<void>
type Handlers = Record<'GET' | 'HEAD' | 'POST' | 'PUT' | 'PATCH' | 'DELETE' | 'OPTIONS', (request: Request) => Response>
/** export const { GET, HEAD, POST, PUT, PATCH, DELETE, OPTIONS } = nodeHandlers((req, res) => res.status(200).json({ ok: true })) */
// biome-ignore lint/suspicious/noExplicitAny: each handler has the type of its answer.
export function nodeHandlers(run: ApiHandler<any>, { api = {} }: ApiConfig = {}): Handlers {
  const { bodyParser = true } = api
  const limit = bytes((typeof bodyParser === 'object' ? bodyParser.sizeLimit : undefined) ?? '1mb')
  const raw: Raw = async (source, target, { params, query, address }) => {
    const req = source as ApiRequest
    const res = target as ApiResponse
    const request = current()
    req.url = address
    lazy(req, 'cookies', () => cookiesOf(req))
    lazy(req, 'query', () => ({ ...values(new URLSearchParams(query)), ...params }))
    if (request?.draft?.isEnabled) {
      req.draftMode = req.preview = true
      req.previewData = request.draft.data
    }
    res.status = (code) => {
      res.statusCode = code
      return res
    }
    res.json = (body) => {
      if (!res.hasHeader('Content-Type')) res.setHeader('Content-Type', 'application/json; charset=utf-8')
      end(JSON.stringify(body) ?? '')
    }
    const end = (body: string | Buffer) => {
      res.setHeader('Content-Length', Buffer.byteLength(body))
      res.end(req.method === 'HEAD' ? undefined : body)
    }
    res.send = (body) => {
      if (body === null || body === undefined || res.statusCode === 204 || res.statusCode === 304) {
        for (const name of ['Content-Type', 'Content-Length', 'Transfer-Encoding']) if (res.statusCode === 204 || res.statusCode === 304) res.removeHeader(name)
        return void res.end()
      }
      if (body instanceof Readable) {
        if (!res.hasHeader('Content-Type')) res.setHeader('Content-Type', 'application/octet-stream')
        return void body.on('error', (error) => res.destroy(error)).pipe(res)
      }
      if (body instanceof Uint8Array) {
        if (!res.hasHeader('Content-Type')) res.setHeader('Content-Type', 'application/octet-stream')
        return end(Buffer.from(body.buffer, body.byteOffset, body.byteLength))
      }
      if (typeof body !== 'string') return res.json(body)
      if (!res.hasHeader('Content-Type')) res.setHeader('Content-Type', 'text/html; charset=utf-8')
      end(body)
    }
    res.redirect = (first: number | string, second?: string) => {
      const [status, url] = typeof first === 'number' ? [first, second] : [307, first]
      if (typeof url !== 'string' || !Number.isInteger(status)) throw Error('redirect() needs an address, or a status and an address')
      res.writeHead(status, { Location: encodeURI(url).replace(/%25([0-9A-F]{2})/gi, '%$1') }).end(url)
      return res
    }
    res.revalidate = async (path) => {
      if (typeof path !== 'string' || !path.startsWith('/')) throw Error('revalidate() needs a path that starts with /')
      await request?.router.revalidatePath(path)
    }
    res.setDraftMode = ({ enable }) => {
      if (enable) draftMode().enable()
      else draftMode().disable()
      return res
    }
    const drafts = () => {
      if (!request?.draft) throw Error('setPreviewData() needs the Tessurix server')
      return request.draft
    }
    res.setPreviewData = (data, options) => {
      drafts().open(data, options)
      return res
    }
    res.clearPreviewData = (options) => {
      drafts().close(options)
      return res
    }
    try {
      if (bodyParser !== false) req.body = await bodyOf(req, limit)
      await run(req, res)
    } catch (error) {
      if (!(error instanceof HttpError) || res.headersSent) throw error
      res.status(error.status).send(error.message)
    }
    // Someone else may end it later, such as a proxy.
    if (!res.writableFinished) await finished(res).catch(() => {})
  }
  const handler = Object.assign(
    (_: Request): Response => {
      throw Error('nodeHandlers() needs the Tessurix server')
    },
    { [slot]: raw },
  )
  return { GET: handler, HEAD: handler, POST: handler, PUT: handler, PATCH: handler, DELETE: handler, OPTIONS: handler }
}
