// The cookies of a page, in the browser and in the server: the functions of the nookies package.
import { parse, serialize, type CookieParseOptions, type CookieSerializeOptions } from './cookie-classic.js'

type Request = { headers?: { cookie?: string | undefined } | undefined }
type Response = {
  getHeader?(name: string): number | string | string[] | undefined
  // biome-ignore lint/suspicious/noExplicitAny: each server gives back another thing.
  setHeader?(name: string, value: any): any
  finished?: boolean
}
const isBrowser = () => typeof window !== 'undefined'

export function parseCookies(ctx?: { req?: Request | undefined } | null, options?: CookieParseOptions): Record<string, string> {
  const header = ctx?.req?.headers?.cookie
  if (header) return parse(header, options)
  return isBrowser() ? parse(document.cookie, options) : {}
}

/** The names of the attributes that this module writes. The others of a header are not known here. */
const names: Record<string, string> = { 'max-age': 'maxAge', httponly: 'httpOnly', samesite: 'sameSite' }
function read(header: string): Record<string, unknown> {
  const [pair = '', ...rest] = header.split(';').filter((part) => part.trim())
  const at = pair.indexOf('=')
  const cookie: Record<string, unknown> = { name: at < 0 ? '' : pair.slice(0, at), value: pair.slice(at + 1) }
  for (const part of rest) {
    const [first = '', ...values] = part.split('=')
    const key = first.trimStart().toLowerCase()
    const value = values.join('=')
    if (!key || key in {} || key === 'name' || key === 'value') continue
    if (key === 'expires') cookie[key] = new Date(value)
    else if (key === 'max-age') {
      const seconds = Number.parseInt(value, 10)
      if (!Number.isNaN(seconds)) cookie.maxAge = seconds
    } else cookie[names[key] ?? key] = key === 'secure' || key === 'httponly' || key === 'partitioned' ? true : value
  }
  return cookie
}
/** The browser would write one over the other. */
function isSame(a: Record<string, unknown>, b: Record<string, unknown>): boolean {
  const low = (value: unknown) => (typeof value === 'string' ? value.toLowerCase() : value)
  const keys = (cookie: Record<string, unknown>) => Object.keys({ ...cookie, sameSite: 0 })
  return low(a.sameSite) === low(b.sameSite) && keys(a).length === keys(b).length && keys(a).every((key) => key === 'sameSite' || a[key] === b[key])
}

export function setCookie(ctx: { res?: Response | undefined } | null | undefined, name: string, value: string, options: CookieSerializeOptions = {}): object {
  const res = ctx?.res
  if (res?.getHeader && res.setHeader) {
    if (res.finished) {
      console.warn(`Not setting "${name}" cookie. Response has finished.`)
      console.warn('You should set cookie before res.send()')
      return {}
    }
    const before = res.getHeader('Set-Cookie') || []
    const { encode: _encode, ...rest } = options
    const next = { ...rest, name, value, sameSite: options.sameSite === true ? 'strict' : options.sameSite || 'lax' }
    const list: string[] = []
    for (const header of typeof before === 'string' ? [before] : typeof before === 'number' ? [] : before) {
      if (typeof header !== 'string' || !header.trim()) continue
      const cookie = read(header)
      if ((cookie.name as string) in {} || isSame(cookie, next)) continue
      // The value is already encoded.
      list.push(serialize(cookie.name as string, cookie.value as string, { encode: (text: string) => text, ...cookie }))
    }
    list.push(serialize(name, value, options))
    res.setHeader('Set-Cookie', list)
  }
  if (isBrowser()) {
    if (options?.httpOnly) throw Error('Can not set a httpOnly cookie in the browser.')
    // biome-ignore lint/suspicious/noDocumentCookie: the other way does not answer at once.
    document.cookie = serialize(name, value, options)
  }
  return {}
}
export function destroyCookie(ctx: { res?: Response | undefined } | null | undefined, name: string, options?: CookieSerializeOptions): object {
  return setCookie(ctx, name, '', { ...options, maxAge: -1 })
}
export default { set: setCookie, get: parseCookies, destroy: destroyCookie }
