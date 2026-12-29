// The cookies that the code of the browser reads and writes. The ones of the request are in cookies(), of the server.
export interface CookieAttributes {
  /** A date, or a number of days. Without it, the cookie ends with the browser. */
  expires?: number | Date | undefined
  path?: string | undefined
  domain?: string | undefined
  secure?: boolean | undefined
  sameSite?: 'strict' | 'Strict' | 'lax' | 'Lax' | 'none' | 'None' | undefined
  // biome-ignore lint/suspicious/noExplicitAny: any other attribute goes as it is.
  [name: string]: any
}
export type CookieWriteConverter<T> = (value: string | T, name: string) => string
export type CookieReadConverter<T> = (value: string, name: string) => string | T
export interface Converter<T> {
  write?: CookieWriteConverter<T> | undefined
  read?: CookieReadConverter<T> | undefined
}
export interface CookiesStatic<T = string> {
  readonly attributes: CookieAttributes
  readonly converter: Required<Converter<string>>
  set(name: string, value: string | T, options?: CookieAttributes): string | undefined
  get(name: string): string | T | undefined
  get(): Record<string, string>
  /** With the same path and domain that it was written with. */
  remove(name: string, options?: CookieAttributes): void
  withAttributes(attributes: CookieAttributes): CookiesStatic<T>
  withConverter<Other = string>(converter: Converter<Other>): CookiesStatic<Other>
}
export declare namespace Cookies {
  export type { CookieAttributes, CookieReadConverter, CookiesStatic, CookieWriteConverter, Converter }
}

interface Both {
  read: CookieReadConverter<string>
  write: CookieWriteConverter<string>
}
const plain: Both = {
  read: (value) => (value[0] === '"' ? value.slice(1, -1) : value).replace(/(%[\dA-F]{2})+/gi, decodeURIComponent),
  // These signs do not end the value, so they stay as they are.
  write: (value) => encodeURIComponent(value).replace(/%(2[346BF]|3[AC-F]|40|5[BDE]|60|7[BCD])/g, decodeURIComponent),
}
const nameOf = (name: string) =>
  encodeURIComponent(name)
    .replace(/%(2[346B]|5E|60|7C)/g, decodeURIComponent)
    .replace(/[()]/g, (sign) => (sign === '(' ? '%28' : '%29'))

function make(converter: Both, attributes: CookieAttributes): CookiesStatic {
  const own: CookiesStatic = {
    attributes: Object.freeze(attributes),
    converter: Object.freeze(converter),
    set(name, value, options) {
      if (typeof document === 'undefined') return
      const all: CookieAttributes = { ...attributes, ...options }
      if (typeof all.expires === 'number') all.expires = new Date(Date.now() + all.expires * 864e5)
      let text = `${nameOf(name)}=${converter.write(value, name)}`
      for (const [key, item] of Object.entries(all)) {
        if (!item) continue
        const given = item instanceof Date ? item.toUTCString() : item
        // After a ";" it would be another attribute.
        text += '; ' + key + (given === true ? '' : '=' + String(given).split(';')[0])
      }
      // biome-ignore lint/suspicious/noDocumentCookie: Safari and Firefox had no other way until recently, and this one answers at once.
      document.cookie = text
      return text
    },
    get: ((...asked: [string?]) => {
      const [name] = asked
      if (typeof document === 'undefined' || (asked.length && !name)) return
      const jar: Record<string, string> = {}
      for (const item of document.cookie ? document.cookie.split('; ') : []) {
        const [key = '', ...rest] = item.split('=')
        // One that another program wrote in its own way does not take the others along.
        try {
          const found = decodeURIComponent(key)
          if (!Object.hasOwn(jar, found)) Object.defineProperty(jar, found, { value: converter.read(rest.join('='), found), enumerable: true, configurable: true, writable: true })
          if (found === name) break
        } catch {}
      }
      return name === undefined ? jar : Object.hasOwn(jar, name) ? jar[name] : undefined
    }) as CookiesStatic['get'],
    remove(name, options) {
      own.set(name, '', { ...options, expires: -1 })
    },
    withAttributes: (more) => make(converter, { ...attributes, ...more }),
    withConverter: <Other>(more: Converter<Other>) => make({ ...converter, ...(more as unknown as Both) }, attributes) as unknown as CookiesStatic<Other>,
  }
  return own
}
export const Cookies: CookiesStatic = /* @__PURE__ */ make(plain, { path: '/' })
