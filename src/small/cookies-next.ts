// The functions of cookies-next, versions 5 and 6. With a request, a response or cookies(), they work in the server and give a promise.
import * as client from './cookies-next-client.js'
import * as server from './cookies-next-server.js'
import { isClientSide, type CookieValueTypes, type OptionsType, type TmpCookiesObj } from './cookies-next-common.js'
export type * from './cookies-next-common.js'

export const getCookies = (options?: OptionsType): TmpCookiesObj | undefined | Promise<TmpCookiesObj> => (isClientSide(options) ? client : server).getCookies(options)
export const getCookie = (key: string, options?: OptionsType): CookieValueTypes | Promise<CookieValueTypes> => (isClientSide(options) ? client : server).getCookie(key, options)
export const setCookie = (key: string, data: unknown, options?: OptionsType): void | Promise<void> => (isClientSide(options) ? client : server).setCookie(key, data, options)
export const deleteCookie = (key: string, options?: OptionsType): void | Promise<void> => (isClientSide(options) ? client : server).deleteCookie(key, options)
export const hasCookie = (key: string, options?: OptionsType): boolean | Promise<boolean> => (isClientSide(options) ? client : server).hasCookie(key, options)
