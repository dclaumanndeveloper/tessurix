// Requests and answers with cookies and a parsed address, for handlers and for the middleware.
/// <reference path="./next.d.ts" />
import { after, cookies, type CookieOptions, type MiddlewareContext, type RequestErrorHandler, type ServerCookies } from './runtime.js'

declare const __TX_SLASH__: boolean
/** URL of the request, with a copy that may be changed: const url = request.address.clone(). */
export class Address extends URL {
  /** As the pages are written: without the final slash, or with it in trailingSlash. */
  override get href(): string {
    const text = super.href
    if ((typeof __TX_SLASH__ !== 'undefined' && __TX_SLASH__) || this.pathname === '/') return text
    const at = text.search(/[?#]|$/)
    return text.slice(0, at).replace(/\/+$/, '') + text.slice(at)
  }
  override set href(value: string) {
    super.href = value
  }
  override toString(): string {
    return this.href
  }
  override toJSON(): string {
    return this.href
  }
  clone(): Address {
    return new Address(this)
  }
}
export interface Cookie extends CookieOptions {
  name: string
  value: string
}
export interface CookieStore {
  readonly size: number
  get(name: string | { name: string }): { name: string; value: string } | undefined
  getAll(name?: string | { name: string }): { name: string; value: string }[]
  has(name: string): boolean
  /** Without httpOnly: true, the JavaScript of the page can read the cookie. */
  set(name: string, value: string, options?: CookieOptions): this
  set(cookie: CookieOptions & { name: string; value: string }): this
  delete(name: string | (Pick<CookieOptions, 'path' | 'domain' | 'secure' | 'sameSite' | 'partitioned'> & { name: string })): this
  toString(): string
  [Symbol.iterator](): Generator<[string, { name: string; value: string }]>
}
/** cookies() with { name, value }, the form that packages such as iron-session ask for: getIronSession(cookieStore(), options). */
export function cookieStore(): CookieStore {
  const jar = cookies()
  const named = (name: string | { name: string }) => (typeof name === 'string' ? name : name.name)
  return {
    get: (name) => jar.getAll(named(name))[0],
    getAll: (name) => (name === undefined ? jar.getAll() : jar.getAll(named(name))),
    has: (name) => jar.has(name),
    set(name: string | (CookieOptions & { name: string; value: string }), value?: string, options?: CookieOptions) {
      jar.set({ httpOnly: false, ...(typeof name === 'string' ? { ...options, name, value: value ?? '' } : name) })
      return this
    },
    delete(name) {
      jar.delete(typeof name === 'string' ? { name } : name)
      return this
    },
    get size() {
      return jar.getAll().length
    },
    toString: () => jar.toString(),
    *[Symbol.iterator]() {
      for (const cookie of jar.getAll()) yield [cookie.name, cookie]
    },
  }
}
const decode = (text: string) => {
  try {
    return decodeURIComponent(text)
  } catch {
    return text
  }
}
/** Cookies of a request. Changes stay in its headers, which AppResponse.next({ request }) sends ahead. */
export class RequestCookies {
  readonly #headers: Headers
  constructor(headers: Headers) {
    this.#headers = headers
  }
  #all(): Map<string, string> {
    const all = new Map<string, string>()
    for (const part of (this.#headers.get('cookie') ?? '').split(';')) {
      const at = part.indexOf('=')
      const name = part.slice(0, at).trim()
      if (at > 0 && !all.has(name)) all.set(name, decode(part.slice(at + 1).trim()))
    }
    return all
  }
  #write(all: Map<string, string>): void {
    if (all.size) this.#headers.set('cookie', [...all].map(([name, value]) => name + '=' + encodeURIComponent(value)).join('; '))
    else this.#headers.delete('cookie')
  }
  get size(): number {
    return this.#all().size
  }
  get(name: string): Cookie | undefined {
    const value = this.#all().get(name)
    return value === undefined ? undefined : { name, value }
  }
  getAll(name?: string): Cookie[] {
    return [...this].map(([, cookie]) => cookie).filter((cookie) => name === undefined || cookie.name === name)
  }
  has(name: string): boolean {
    return this.#all().has(name)
  }
  set(name: string, value: string): this
  set(cookie: { name: string; value: string }): this
  set(given: string | { name: string; value: string }, value = ''): this {
    const cookie = typeof given === 'string' ? { name: given, value } : given
    this.#write(this.#all().set(cookie.name, cookie.value))
    return this
  }
  delete(names: string | string[]): boolean {
    const all = this.#all()
    const found = [names].flat().map((name) => all.delete(name))
    this.#write(all)
    return found.some(Boolean)
  }
  clear(): this {
    this.#headers.delete('cookie')
    return this
  }
  *[Symbol.iterator](): Generator<[string, Cookie]> {
    for (const [name, value] of this.#all()) yield [name, { name, value }]
  }
  toString(): string {
    return this.#headers.get('cookie') ?? ''
  }
}
function write({ name, value, path = '/', domain, maxAge, expires, httpOnly, secure, sameSite, partitioned, priority }: Cookie): string {
  if (!/^[!#$%&'*+.^`|~\w-]+$/.test(name) || /[;\r\n]/.test(path + (domain ?? ''))) throw Error('Invalid cookie')
  const same = sameSite === true ? 'strict' : sameSite
  return [
    name + '=' + encodeURIComponent(value),
    'Path=' + path,
    domain && 'Domain=' + domain,
    maxAge !== undefined && 'Max-Age=' + Math.trunc(maxAge),
    expires !== undefined && 'Expires=' + new Date(expires).toUTCString(),
    httpOnly && 'HttpOnly',
    secure && 'Secure',
    same && 'SameSite=' + same,
    partitioned && 'Partitioned',
    priority && 'Priority=' + priority,
  ]
    .filter(Boolean)
    .join('; ')
}
function parse(line: string): Cookie {
  const [first = '', ...rest] = line.split(';')
  const at = first.indexOf('=')
  const cookie: Cookie = { name: first.slice(0, at).trim(), value: decode(first.slice(at + 1).trim()) }
  for (const part of rest) {
    const [name = '', ...value] = part.trim().split('=')
    const text = value.join('=')
    const key = name.toLowerCase()
    if (key === 'path') cookie.path = text
    else if (key === 'domain') cookie.domain = text
    else if (key === 'max-age') cookie.maxAge = Number(text)
    else if (key === 'expires') cookie.expires = new Date(text)
    else if (key === 'httponly') cookie.httpOnly = true
    else if (key === 'secure') cookie.secure = true
    else if (key === 'samesite') cookie.sameSite = text.toLowerCase() as 'lax'
    else if (key === 'partitioned') cookie.partitioned = true
    else if (key === 'priority') cookie.priority = text.toLowerCase() as 'low'
  }
  return cookie
}
/** Cookies that an answer sends. They are the Set-Cookie headers of it. */
export class ResponseCookies {
  readonly #headers: Headers
  constructor(headers: Headers) {
    this.#headers = headers
  }
  get(name: string): Cookie | undefined {
    return this.getAll(name)[0]
  }
  getAll(name?: string): Cookie[] {
    return this.#headers
      .getSetCookie()
      .map(parse)
      .filter((cookie) => name === undefined || cookie.name === name)
  }
  has(name: string): boolean {
    return this.get(name) !== undefined
  }
  set(name: string, value: string, options?: CookieOptions): this
  set(cookie: Cookie): this
  set(given: string | Cookie, value = '', options?: CookieOptions): this {
    const cookie = typeof given === 'string' ? { ...options, name: given, value } : given
    const others = this.#headers.getSetCookie().filter((line) => parse(line).name !== cookie.name)
    const line = write(cookie)
    this.#headers.delete('set-cookie')
    for (const each of [...others, line]) this.#headers.append('set-cookie', each)
    return this
  }
  delete(given: string | Pick<Cookie, 'name' | 'path' | 'domain'>): this {
    const cookie = typeof given === 'string' ? { name: given } : given
    return this.set({ ...cookie, value: '', expires: new Date(0) })
  }
  toString(): string {
    return this.#headers.getSetCookie().join('; ')
  }
}
/** The request with its address already parsed and its cookies. */
export class AppRequest extends Request {
  readonly address: Address
  readonly cookies: RequestCookies
  constructor(input: Request | string | URL, init?: RequestInit) {
    super(input, init)
    this.address = new Address(this.url)
    this.cookies = new RequestCookies(this.headers)
  }
}
export interface AheadInit extends ResponseInit {
  /** What the page or the handler receives. Without a header in the list, it does not receive that header. */
  request?: { headers: Headers }
}
// Packages for Next.js, such as Clerk, read and change these headers of an answer that goes on to the page.
const goesOn = 'x-middleware-next'
const rewrites = 'x-middleware-rewrite'
const received = 'x-middleware-override-headers'
const receives = 'x-middleware-request-'
// Pages and server modules have separate copies of this file.
const step: unique symbol = Symbol.for('tessurix.step') as never
/** An answer with cookies: response.cookies.set(). In the middleware, next() and rewrite() go on to the page. */
export class AppResponse extends Response {
  readonly cookies: ResponseCookies;
  [step]?: true
  constructor(body?: BodyInit | null, init?: ResponseInit) {
    super(body, init)
    this.cookies = new ResponseCookies(this.headers)
  }
  static override json(data: unknown, init?: ResponseInit): AppResponse {
    const { body, status, statusText, headers } = Response.json(data, init)
    return new AppResponse(body, { status, statusText, headers })
  }
  static override redirect(url: string | URL, init: number | ResponseInit = 307): AppResponse {
    const { status = 307, ...rest } = typeof init === 'number' ? { status: init } : init
    if (![301, 302, 303, 307, 308].includes(status)) throw RangeError('Invalid status for a redirect: ' + status)
    const headers = new Headers('headers' in rest ? rest.headers : undefined)
    headers.set('location', String(url))
    return new AppResponse(null, { ...rest, status, headers })
  }
  /** Goes on to the page or handler. headers and cookies are added to its answer. */
  static next({ request, ...init }: AheadInit = {}): AppResponse {
    const response = new AppResponse(null, init)
    response[step] = true
    response.headers.set(goesOn, '1')
    if (request) {
      response.headers.set(received, [...request.headers.keys()].join(','))
      for (const [name, value] of request.headers) response.headers.set(receives + name, value)
    }
    return response
  }
  /** Answers with another page, keeping the address that the visitor sees. */
  static rewrite(url: string | URL, init?: AheadInit): AppResponse {
    const response = AppResponse.next(init)
    response.headers.delete(goesOn)
    // A header has only ASCII.
    response.headers.set(rewrites, String(url).replace(/[^ -~]+/g, encodeURIComponent))
    return response
  }
}
/** export const GET = handler(async (request, { params }) => …): the request arrives as AppRequest. */
export function handler<C>(run: (request: AppRequest, context: C) => Response | Promise<Response>): (request: Request, context: C) => Response | Promise<Response> {
  return (request, context) => run(new AppRequest(request), context)
}
export interface MiddlewareEvent {
  /** The answer does not wait for it, and the process does. */
  waitUntil(job: Promise<unknown>): void
}
export type Answer = Response | undefined | null | void
/** onRequestError of _instrumentation.server.ts, for a function written with the three values of Next.js. */
export function requestErrors(
  send: (
    error: unknown,
    request: { path: string; method: string; headers: Record<string, string | string[] | undefined> },
    context: {
      routerKind: 'App Router'
      /** Such as /pedidos/[id]. */
      routePath: string
      routeType: 'render' | 'route' | 'action' | 'proxy'
      renderSource: 'server-rendering'
      revalidateReason: 'stale' | undefined
    },
  ) => unknown,
): RequestErrorHandler {
  return async (error, { path, method, headers, route, type, revalidate }) => {
    const routePath = route.replace(/:([?*]*)([\w-]+)/g, (_, mark: string, name: string) => (mark.includes('*') ? (mark.includes('?') ? `[[...${name}]]` : `[...${name}]`) : `[${name}]`))
    await send(error, { path, method, headers }, { routerKind: 'App Router', routePath, routeType: type === 'middleware' ? 'proxy' : type, renderSource: 'server-rendering', revalidateReason: revalidate })
  }
}
/** export default middleware((request) => AppResponse.next()) in _middleware.server.ts. */
export function middleware(run: (request: AppRequest, event: MiddlewareEvent, context: MiddlewareContext) => Answer | Promise<Answer>) {
  return async (request: Request, context: MiddlewareContext): Promise<Response | undefined> => {
    const event: MiddlewareEvent = { waitUntil: (job) => after(async () => void (await job)) }
    const response = await run(new AppRequest(request), event, context)
    if (!response) return
    if (!(response as AppResponse)[step]) return response
    const { headers } = response
    for (const [name, value] of headers) if (name !== 'set-cookie' && !name.startsWith('x-middleware-')) context.headers.set(name, value)
    const list = headers.get(received)
    if (list !== null) {
      const names = new Set(list.split(',').map((name) => name.trim().toLowerCase()))
      for (const name of [...request.headers.keys()]) if (!names.has(name)) request.headers.delete(name)
      for (const name of names) if (name) request.headers.set(name, headers.get(receives + name) ?? '')
      const jar = context.cookies as ServerCookies & { [key: symbol]: (header: string) => void }
      jar[Symbol.for('tessurix.cookies')]?.(request.headers.get('cookie') ?? '')
    }
    // The page of this same request already sees them.
    for (const { name, value, ...options } of new ResponseCookies(response.headers).getAll())
      context.cookies.set(name, value, { httpOnly: false, secure: false, sameSite: false, ...options })
    const other = headers.get(rewrites)
    if (other === null) return
    const url = new URL(other, request.url)
    if (url.href === new URL(request.url).href) return
    context.rewrite(url.origin === new URL(request.url).origin ? url.pathname + url.search : url.href)
    return
  }
}
