// The cookies of the page: the functions of cookies-next/client. The hooks are in @tessurix/react.
import { serialize, type SerializeOptions } from './cookie.js'
import { decode, isClientSide, stringify, type CookieValueTypes, type OptionsType, type TmpCookiesObj } from './cookies-next-common.js'
export type * from './cookies-next-common.js'

const check = (options?: OptionsType) => {
  if (!isClientSide(options)) throw Error('You are trying to access cookies on the server side. Please, use the server-side import with `cookies-next/server` instead.')
}
const isServer = () => typeof window === 'undefined'

/** undefined in the server. */
export function getCookies(options?: OptionsType): TmpCookiesObj | undefined {
  check(options)
  if (isServer()) return
  const jar: TmpCookiesObj = {}
  for (const part of document.cookie ? document.cookie.split('; ') : []) {
    const [name = '', ...rest] = part.split('=')
    jar[name] = rest.join('=')
  }
  return jar
}
export function getCookie(key: string, options?: OptionsType): CookieValueTypes {
  const value = getCookies(options)?.[key]
  return value === undefined ? undefined : decode(value)
}
export function setCookie(key: string, data: unknown, options?: OptionsType): void {
  check(options)
  if (isServer()) return
  // biome-ignore lint/suspicious/noDocumentCookie: the other way does not answer at once.
  document.cookie = serialize(key, stringify(data), { path: '/', ...(options as SerializeOptions) })
}
export function deleteCookie(key: string, options?: OptionsType): void {
  setCookie(key, '', { ...options, maxAge: -1 })
}
export function hasCookie(key: string, options?: OptionsType): boolean {
  check(options)
  if (!key) return false
  const jar = getCookies(options)
  return !!jar && Object.hasOwn(jar, key)
}
/** Calls the function when the cookies are not the given ones any more. */
export function revalidateCookies(onChange: (newCookies: TmpCookiesObj | undefined) => void, previousCookies: TmpCookiesObj | undefined): void {
  const now = getCookies()
  if (now && Object.keys({ ...now, ...previousCookies }).some((key) => now[key] !== previousCookies?.[key])) onChange(now)
}
