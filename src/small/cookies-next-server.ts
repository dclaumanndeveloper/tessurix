// The cookies of a request: the functions of cookies-next/server.
import { parseCookie, serialize } from './cookie.js'
import { decode, fromStore, isClientSide, isStore, stringify, type CookieValueTypes, type HttpContext, type NextContext, type OptionsType, type TmpCookiesObj } from './cookies-next-common.js'
export type * from './cookies-next-common.js'

const check = (options?: OptionsType) => {
  if (isClientSide(options)) throw Error('You are trying to access cookies on the client side. Please, use the client-side import with `cookies-next/client` instead.')
}
const isNext = (options?: OptionsType): options is NextContext => isStore(options?.req?.cookies) || isStore((options as NextContext | undefined)?.res?.cookies) || typeof (options as NextContext | undefined)?.cookies === 'function'

export async function getCookies(options?: OptionsType): Promise<TmpCookiesObj> {
  check(options)
  if (isNext(options)) {
    const store = options.req?.cookies ?? options.res?.cookies ?? (await options.cookies?.())
    if (store) return fromStore(store)
  }
  const req = options?.req as HttpContext['req']
  if (req?.cookies) return req.cookies
  return req?.headers.cookie ? (parseCookie(req.headers.cookie) as TmpCookiesObj) : {}
}
export async function getCookie(key: string, options?: OptionsType): Promise<CookieValueTypes> {
  const value = (await getCookies(options))[key]
  return value === undefined ? undefined : decode(value)
}
export async function setCookie(key: string, data: unknown, options?: OptionsType): Promise<void> {
  check(options)
  const text = stringify(data)
  if (isNext(options)) {
    const { req, res, cookies, ...rest } = options
    const payload = { name: key, value: text, ...rest }
    req?.cookies.set(payload)
    res?.cookies.set(payload)
    if (cookies) (await cookies()).set(payload)
    return
  }
  const { req, res, ...rest } = (options ?? {}) as HttpContext
  const line = serialize(key, text, { path: '/', ...rest })
  if (!req || !res) return
  const before = res.getHeader('Set-Cookie')
  res.setHeader('Set-Cookie', [...(Array.isArray(before) ? before : before ? [String(before)] : []), line])
  // For the code that reads the same request after this.
  const change = (jar: Record<string, string | undefined>) => {
    if (data === '') delete jar[key]
    else jar[key] = text
    return jar
  }
  if (req.cookies) change(req.cookies)
  if (req.headers?.cookie) {
    req.headers.cookie = Object.entries(change(parseCookie(req.headers.cookie)))
      .map(([name, value]) => `${name}=${value};`)
      .join('')
  }
}
export function deleteCookie(key: string, options?: OptionsType): Promise<void> {
  return setCookie(key, '', { ...options, maxAge: -1 })
}
export async function hasCookie(key: string, options?: OptionsType): Promise<boolean> {
  check(options)
  return !!key && Object.hasOwn(await getCookies(options), key)
}
