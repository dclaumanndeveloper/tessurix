import type { SerializeOptions } from './cookie.js'

export type TmpCookiesObj = { [key: string]: string } | Partial<{ [key: string]: string }>
export type CookieValueTypes = string | undefined
/** What cookies() gives, and the cookies of a request or of a response. */
export interface NextCookies {
  getAll(): { name: string; value: string }[]
  // biome-ignore lint/suspicious/noExplicitAny: each one accepts its own options.
  set(...options: any[]): unknown
}
export type CookiesFn = () => NextCookies | Promise<NextCookies>
/** The request and the response of Node. */
export interface HttpContext extends SerializeOptions {
  req?: { headers: { cookie?: string | undefined }; cookies?: TmpCookiesObj | undefined } | undefined
  // biome-ignore lint/suspicious/noExplicitAny: each server gives back another thing.
  res?: { getHeader(name: string): number | string | string[] | undefined; setHeader(name: string, value: any): any } | undefined
}
export type NextContext = { req?: { cookies: NextCookies } | undefined; res?: { cookies: NextCookies } | undefined; cookies?: CookiesFn | undefined }
export type OptionsType = HttpContext | (NextContext & SerializeOptions)

export const stringify = (value: unknown): string => {
  if (typeof value === 'string') return value
  try {
    return JSON.stringify(value)
  } catch {
    return value as string
  }
}
export const decode = (text: string): string => (text ? text.replace(/(%[0-9A-Z]{2})+/g, decodeURIComponent) : text)
export const isClientSide = (options?: OptionsType): boolean => !options?.req && !options?.res && !(options as NextContext | undefined)?.cookies

export const isStore = (value: unknown): value is NextCookies => {
  const store = value as NextCookies | undefined
  return !!store && typeof store === 'object' && typeof store.getAll === 'function' && typeof store.set === 'function'
}
export const fromStore = (store: NextCookies): TmpCookiesObj => Object.fromEntries(store.getAll().map(({ name, value }) => [name, value]))
