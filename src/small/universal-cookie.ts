// The cookies of the browser or of a request, with a call at each change: the class of the universal-cookie package.
import { parseCookie, serialize } from './cookie.js'

// biome-ignore lint/suspicious/noExplicitAny: a cookie can have any JSON inside.
export type Cookie = any
export interface CookieGetOptions {
  /** To get the text, and not the JSON inside it. */
  doNotParse?: boolean | undefined
  doNotUpdate?: boolean | undefined
}
export interface CookieSetOptions {
  path?: string | undefined
  expires?: Date | undefined
  maxAge?: number | undefined
  domain?: string | undefined
  secure?: boolean | undefined
  httpOnly?: boolean | undefined
  sameSite?: boolean | 'none' | 'lax' | 'strict' | undefined
  partitioned?: boolean | undefined
}
export interface CookieChangeOptions {
  name: string
  // biome-ignore lint/suspicious/noExplicitAny: the same.
  value?: any
  options?: CookieSetOptions | undefined
}
export type CookieChangeListener = (options: CookieChangeOptions) => void

const hasPageCookies = (): boolean => {
  const { TEST_HAS_DOCUMENT_COOKIE: test } = globalThis as { TEST_HAS_DOCUMENT_COOKIE?: unknown }
  return typeof test === 'boolean' ? test : typeof document === 'object' && typeof document.cookie === 'string'
}
const read = (value: Cookie, options?: CookieGetOptions): Cookie => {
  if (options?.doNotParse) return value
  try {
    // Express writes "j:" before a JSON.
    return JSON.parse(value?.[0] === 'j' && value[1] === ':' ? value.slice(2) : value)
  } catch {
    return value
  }
}
const eventsOf = (): EventTarget | undefined => (typeof window === 'object' && 'cookieStore' in window ? (window.cookieStore as EventTarget) : undefined)

export default class Cookies {
  private cookies: Record<string, Cookie>
  private readonly defaultSetOptions: CookieSetOptions
  private readonly listeners: CookieChangeListener[] = []
  private readonly isPage: boolean = hasPageCookies()
  private timer: ReturnType<typeof setInterval> | undefined

  constructor(cookies?: string | object | null, defaultSetOptions: CookieSetOptions = {}) {
    const given = cookies || (typeof document === 'undefined' ? '' : document.cookie)
    this.cookies = typeof given === 'string' ? parseCookie(given) : typeof given === 'object' ? given : {}
    this.defaultSetOptions = defaultSetOptions
  }
  private tell(change: CookieChangeOptions): void {
    for (let i = 0; i < this.listeners.length; i++) this.listeners[i]?.(change)
  }
  /** Reads the ones of the page again. */
  update = (): void => {
    if (!this.isPage) return
    const before = this.cookies
    this.cookies = parseCookie(document.cookie)
    for (const name of new Set([...Object.keys(before), ...Object.keys(this.cookies)])) {
      if (before[name] !== this.cookies[name]) this.tell({ name, value: read(this.cookies[name]) })
    }
  }
  get(name: string, options?: CookieGetOptions): Cookie
  get<T>(name: string, options?: CookieGetOptions): T
  get(name: string, options?: CookieGetOptions): Cookie {
    if (!options?.doNotUpdate) this.update()
    return read(this.cookies[name], options)
  }
  getAll(options?: CookieGetOptions): Cookie
  getAll<T>(options?: CookieGetOptions): T
  getAll(options?: CookieGetOptions): Cookie {
    if (!options?.doNotUpdate) this.update()
    const all: Record<string, Cookie> = {}
    for (const name in this.cookies) all[name] = read(this.cookies[name], options)
    return all
  }
  set(name: string, value: Cookie, options?: CookieSetOptions): void {
    const all = options ? { ...this.defaultSetOptions, ...options } : this.defaultSetOptions
    const text = typeof value === 'string' ? value : JSON.stringify(value)
    this.cookies = { ...this.cookies, [name]: text }
    this.write(name, text, all)
    this.tell({ name, value, options: all })
  }
  remove(name: string, options?: CookieSetOptions): void {
    const all = { ...this.defaultSetOptions, ...options, expires: new Date(1970, 1, 1, 0, 0, 1), maxAge: 0 }
    const { [name]: _gone, ...rest } = this.cookies
    this.cookies = rest
    this.write(name, '', all)
    this.tell({ name, value: undefined, options: all })
  }
  private write(name: string, text: string, options: CookieSetOptions): void {
    // biome-ignore lint/suspicious/noDocumentCookie: the other way does not answer at once.
    if (this.isPage) document.cookie = serialize(name, text, options)
  }
  addChangeListener(callback: CookieChangeListener): void {
    this.listeners.push(callback)
    if (!this.isPage || this.listeners.length !== 1) return
    const events = eventsOf()
    if (events) events.addEventListener('change', this.update)
    else this.timer = setInterval(this.update, 300)
  }
  removeChangeListener(callback: CookieChangeListener): void {
    const at = this.listeners.indexOf(callback)
    if (at >= 0) this.listeners.splice(at, 1)
    if (!this.isPage || this.listeners.length) return
    eventsOf()?.removeEventListener('change', this.update)
    clearInterval(this.timer)
  }
  removeAllChangeListeners(): void {
    for (const callback of [...this.listeners]) this.removeChangeListener(callback)
  }
}
export { Cookies }
