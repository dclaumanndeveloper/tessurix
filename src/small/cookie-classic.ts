// The version 0 of the cookie package. It takes the quotes off, and accepts a maxAge that is not whole.

export interface CookieParseOptions {
  decode?(value: string): string
}
export interface CookieSerializeOptions {
  domain?: string | undefined
  encode?(value: string): string
  expires?: Date | undefined
  httpOnly?: boolean | undefined
  /** In seconds. */
  maxAge?: number | undefined
  partitioned?: boolean | undefined
  path?: string | undefined
  priority?: 'low' | 'medium' | 'high' | undefined
  sameSite?: true | false | 'lax' | 'strict' | 'none' | undefined
  secure?: boolean | undefined
}

const nameRule = /^[!#$%&'*+\-.^_`|~0-9A-Za-z]+$/
const valueRule = /^("?)[!#-+\--:<-[\]-~]*\1$/
const pathRule = /^[ -:=-~]*$/
const label = '[a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?'
const domainRule = /* @__PURE__ */ new RegExp(`^\\.?${label}(\\.${label})*$`, 'i')
const check = (isRight: boolean, what: string) => {
  if (!isRight) throw TypeError(what + ' is invalid')
}

/** Reads the header Cookie. The first one of each name counts. */
export function parse(str: string, options?: CookieParseOptions): Record<string, string> {
  if (typeof str !== 'string') throw TypeError('argument str must be a string')
  const jar: Record<string, string> = {}
  const decode = options?.decode || ((text: string) => (text.includes('%') ? decodeURIComponent(text) : text))
  for (const part of str.split(';')) {
    const at = part.indexOf('=')
    if (at < 0) continue
    const name = part.slice(0, at).replace(/^[ \t]+|[ \t]+$/g, '')
    if (Object.hasOwn(jar, name)) continue
    let value = part.slice(at + 1).replace(/^[ \t]+|[ \t]+$/g, '')
    if (value[0] === '"' && value.at(-1) === '"') value = value.slice(1, -1)
    try {
      value = decode(value)
    } catch {}
    // Also for "__proto__".
    Object.defineProperty(jar, name, { value, enumerable: true, configurable: true, writable: true })
  }
  return jar
}

const levels: Record<string, string> = { low: 'Low', medium: 'Medium', high: 'High' }
const sites: Record<string, string> = { true: 'Strict', strict: 'Strict', lax: 'Lax', none: 'None' }
/** Makes a header Set-Cookie. */
export function serialize(name: string, value: string, options: CookieSerializeOptions = {}): string {
  const { encode = encodeURIComponent, maxAge, domain, path, expires, priority, sameSite } = options ?? {}
  check(typeof encode === 'function', 'option encode')
  check(nameRule.test(name), 'argument name')
  const text = encode(value)
  check(valueRule.test(text), 'argument val')
  let line = name + '=' + text
  if (maxAge != null) {
    const whole = Math.floor(maxAge)
    check(Number.isFinite(whole), 'option maxAge')
    line += '; Max-Age=' + whole
  }
  if (domain) {
    check(domainRule.test(domain), 'option domain')
    line += '; Domain=' + domain
  }
  if (path) {
    check(pathRule.test(path), 'option path')
    line += '; Path=' + path
  }
  if (expires) {
    check(expires instanceof Date && !Number.isNaN(expires.valueOf()), 'option expires')
    line += '; Expires=' + expires.toUTCString()
  }
  if (options.httpOnly) line += '; HttpOnly'
  if (options.secure) line += '; Secure'
  if (options.partitioned) line += '; Partitioned'
  if (priority) {
    const level = String(priority).toLowerCase()
    check(Object.hasOwn(levels, level), 'option priority')
    line += '; Priority=' + levels[level]
  }
  if (sameSite) {
    const site = String(sameSite).toLowerCase()
    check(Object.hasOwn(sites, site), 'option sameSite')
    line += '; SameSite=' + sites[site]
  }
  return line
}
export default { parse, serialize }
