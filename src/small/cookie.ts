// The text of the headers Cookie and Set-Cookie: the names of the cookie package, versions 1 and 2.

export interface ParseOptions {
  decode?: (str: string) => string | undefined
}
export type Cookies = Record<string, string | undefined>
export interface StringifyOptions {
  encode?: (str: string) => string
}
export interface SetCookie {
  name: string
  value: string | undefined
  /** In seconds. */
  maxAge?: number | undefined
  expires?: Date | undefined
  domain?: string | undefined
  path?: string | undefined
  httpOnly?: boolean | undefined
  secure?: boolean | undefined
  partitioned?: boolean | undefined
  priority?: 'low' | 'medium' | 'high' | undefined
  sameSite?: boolean | 'lax' | 'strict' | 'none' | undefined
}
export type SerializeOptions = StringifyOptions & Omit<SetCookie, 'name' | 'value'>

const nameRule = /^[!-:<>-~]+$/
const valueRule = /^[!-:<-~]*$/
const pathRule = /^[ -:=-~]*$/
const label = '[a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?'
const domainRule = /* @__PURE__ */ new RegExp(`^\\.?${label}(\\.${label})*$`, 'i')
/** These signs end the value or are lost, and "%" would be read as a code. */
const unsafe = /[\0- \x7f-\uffff",;\\%]/

const decodeText = (text: string): string => {
  if (!text.includes('%')) return text
  try {
    return decodeURIComponent(text)
  } catch {
    return text
  }
}
const encodeUnsafe = (text: string): string => (unsafe.test(text) ? encodeURIComponent(text) : text)
const trim = (text: string) => text.replace(/^[ \t]+|[ \t]+$/g, '')
/** The name and the value of each part between ";". The value is undefined without a "=". */
function* parts(text: string): Generator<[string, string | undefined]> {
  for (const part of text.split(';')) {
    const at = part.indexOf('=')
    yield at < 0 ? [trim(part), undefined] : [trim(part.slice(0, at)), trim(part.slice(at + 1))]
  }
}
const check = (isRight: boolean, what: string, value: unknown) => {
  if (!isRight) throw TypeError(`cookie ${what} is invalid: ${value}`)
}

/** Reads the header Cookie. The first one of each name counts. */
export function parseCookie(str: string, options?: ParseOptions): Cookies {
  const jar: Cookies = Object.create(null)
  const decode = options?.decode ?? decodeText
  for (const [name, value] of parts(str)) if (value !== undefined && jar[name] === undefined) jar[name] = decode(value)
  return jar
}
/** Makes the header Cookie. */
export function stringifyCookie(cookie: Cookies, options?: StringifyOptions): string {
  const encode = options?.encode ?? encodeUnsafe
  const list: string[] = []
  for (const [name, value] of Object.entries(cookie)) {
    if (value === undefined) continue
    check(nameRule.test(name), 'name', name)
    const text = encode(value)
    check(valueRule.test(text), 'value', value)
    list.push(name + '=' + text)
  }
  return list.join('; ')
}

const levels: Record<string, string> = { low: 'Low', medium: 'Medium', high: 'High' }
const sites: Record<string, string> = { true: 'Strict', strict: 'Strict', lax: 'Lax', none: 'None' }
const oneOf = (table: Record<string, string>, value: unknown) => {
  const key = String(value).toLowerCase()
  return Object.hasOwn(table, key) ? table[key] : undefined
}
function write(cookie: SetCookie, encode: (text: string) => string): string {
  const { name, value, maxAge, domain, path, expires, priority, sameSite } = cookie
  check(nameRule.test(name), 'name', name)
  const text = value == null ? '' : encode(value)
  check(valueRule.test(text), 'value', value)
  let line = name + '=' + text
  if (maxAge !== undefined) {
    check(Number.isSafeInteger(maxAge), 'maxAge', maxAge)
    line += '; Max-Age=' + maxAge
  }
  if (domain) {
    check(domainRule.test(domain), 'domain', domain)
    line += '; Domain=' + domain
  }
  if (path) {
    check(pathRule.test(path), 'path', path)
    line += '; Path=' + path
  }
  if (expires) {
    const year = expires.getUTCFullYear?.()
    check(year >= 1601 && year <= 9999, 'expires', expires)
    line += '; Expires=' + expires.toUTCString()
  }
  if (cookie.httpOnly) line += '; HttpOnly'
  if (cookie.secure) line += '; Secure'
  if (cookie.partitioned) line += '; Partitioned'
  if (priority) {
    const level = oneOf(levels, priority)
    check(!!level, 'priority', priority)
    line += '; Priority=' + level
  }
  if (sameSite) {
    const site = oneOf(sites, sameSite)
    check(!!site, 'sameSite', sameSite)
    line += '; SameSite=' + site
  }
  return line
}
/** Makes a header Set-Cookie. */
export function stringifySetCookie(cookie: SetCookie, options?: StringifyOptions): string
export function stringifySetCookie(name: string, value: string, options?: SerializeOptions): string
export function stringifySetCookie(cookie: SetCookie | string, second?: StringifyOptions | string, options?: SerializeOptions): string {
  return typeof cookie === 'object' ? write(cookie, (second as StringifyOptions | undefined)?.encode ?? encodeUnsafe) : serialize(cookie, second as string, options)
}
export function serialize(cookie: SetCookie, options?: StringifyOptions): string
export function serialize(name: string, value: string, options?: SerializeOptions): string
export function serialize(cookie: SetCookie | string, second?: StringifyOptions | string, options?: SerializeOptions): string {
  if (typeof cookie === 'object') return write(cookie, (second as StringifyOptions | undefined)?.encode ?? encodeURIComponent)
  return write({ ...options, name: cookie, value: String(second) }, options?.encode ?? encodeURIComponent)
}

/** Reads one header Set-Cookie. */
export function parseSetCookie(str: string, options?: ParseOptions): SetCookie {
  const decode = options?.decode ?? decodeText
  const [[first, given] = ['', ''], ...rest] = parts(str)
  const cookie: SetCookie = given === undefined ? { name: '', value: decode(first) } : { name: first, value: decode(given) }
  for (const [attribute, value] of rest) {
    const key = attribute.toLowerCase()
    const low = value?.toLowerCase() ?? ''
    if (key === 'httponly') cookie.httpOnly = true
    else if (key === 'secure' || key === 'partitioned') cookie[key] = true
    else if (key === 'domain' || key === 'path') cookie[key] = value
    else if (key === 'max-age' && /^-?\d+$/.test(low)) cookie.maxAge = Number(low)
    else if (key === 'expires' && value) {
      const date = new Date(value)
      if (Number.isFinite(date.valueOf())) cookie.expires = date
    } else if (key === 'priority' && Object.hasOwn(levels, low)) cookie.priority = low as 'low'
    else if (key === 'samesite' && low !== 'true' && Object.hasOwn(sites, low)) cookie.sameSite = low as 'lax'
  }
  return cookie
}
export { parseCookie as parse }
export default { parse: parseCookie, serialize, parseCookie, stringifyCookie, stringifySetCookie, parseSetCookie }
