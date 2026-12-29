// The versions 2 to 4 of cookies-next: the same functions for the two sides, and no promise.
import { parse, serialize, type CookieSerializeOptions } from './cookie-classic.js'
import { getCookies as pageCookies } from './cookies-next-client.js'
import { decode, fromStore, isStore, stringify, type CookieValueTypes, type HttpContext, type NextCookies, type OptionsType, type TmpCookiesObj } from './cookies-next-common.js'
export type { CookieValueTypes } from './cookies-next-common.js'

const isBrowser = () => typeof window !== 'undefined'
/** Of the request, of the response and of cookies(), when they have one. */
function storesOf(options?: OptionsType): { req?: NextCookies; res?: NextCookies; own?: NextCookies } | undefined {
  const { req, res, cookies } = (options ?? {}) as Record<'req' | 'res', { cookies?: unknown } | undefined> & { cookies?: (() => unknown) | undefined }
  const own = cookies?.()
  const found = { ...(isStore(req?.cookies) && { req: req.cookies }), ...(isStore(res?.cookies) && { res: res.cookies }), ...(isStore(own) && { own }) }
  return Object.keys(found).length ? found : undefined
}

export function getCookies(options?: OptionsType): TmpCookiesObj {
  const stores = storesOf(options)
  const store = stores?.req ?? stores?.own
  if (store) return fromStore(store)
  if (isBrowser()) return pageCookies() ?? {}
  const req = options?.req as HttpContext['req']
  if (req?.cookies) return req.cookies
  return req?.headers.cookie ? parse(req.headers.cookie) : {}
}
export function getCookie(key: string, options?: OptionsType): CookieValueTypes {
  const value = getCookies(options)[key]
  return value === undefined ? undefined : decode(value)
}
export function setCookie(key: string, data: unknown, options?: OptionsType): void {
  const { req, res, cookies: _cookies, ...rest } = (options ?? {}) as HttpContext & { cookies?: unknown }
  const text = stringify(data)
  const stores = storesOf(options)
  if (stores) {
    for (const store of [stores.req, stores.res, stores.own]) store?.set({ name: key, value: text, ...rest })
    return
  }
  const line = serialize(key, text, { path: '/', ...(rest as CookieSerializeOptions) })
  if (isBrowser()) {
    // biome-ignore lint/suspicious/noDocumentCookie: the other way does not answer at once.
    document.cookie = line
    return
  }
  if (!req || !res) return
  const before = res.getHeader('Set-Cookie')
  res.setHeader('Set-Cookie', [...(Array.isArray(before) ? before : before ? [String(before)] : []), line])
  const change = (jar: Record<string, string | undefined>) => {
    if (data === '') delete jar[key]
    else jar[key] = text
    return jar
  }
  if (req.cookies) change(req.cookies)
  if (req.headers?.cookie) {
    req.headers.cookie = Object.entries(change(parse(req.headers.cookie)))
      .map(([name, value]) => `${name}=${value};`)
      .join('')
  }
}
export function deleteCookie(key: string, options?: OptionsType): void {
  setCookie(key, '', { ...options, maxAge: -1 })
}
export function hasCookie(key: string, options?: OptionsType): boolean {
  return !!key && Object.hasOwn(getCookies(options), key)
}
