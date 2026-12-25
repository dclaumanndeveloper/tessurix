// Addresses written as { pathname: '/blog/[slug]', query: { slug: 'a' } }.
type Value = string | number | boolean | null | undefined
export interface Address {
  protocol?: string | null | undefined
  host?: string | null | undefined
  hostname?: string | null | undefined
  port?: string | number | null | undefined
  pathname?: string | null | undefined
  query?: string | { [name: string]: Value | readonly Value[] } | null | undefined
  search?: string | null | undefined
  hash?: string | null | undefined
}
export type Url = string | Address
export type Query = Record<string, string | string[] | undefined>

const parameter = /^\[(\[?)(\.\.\.)?([^[\]]+)\]\]?$/
/** Parameters of an address in a page such as /blog/[slug]. */
export function match(page: string, path: string): Query | undefined {
  const found: Query = {}
  const parts = path.split('/').filter(Boolean)
  const names = page.split('/').filter(Boolean)
  for (const [i, name] of names.entries()) {
    const [, , many, key] = parameter.exec(name) ?? []
    if (key && many) {
      const rest = parts.slice(i).map(decode)
      if (rest.length) found[key] = rest
      return found
    }
    const part = parts[i]
    if (part === undefined) return
    if (key) found[key] = decode(part)
    else if (name !== part && name !== decode(part)) return
  }
  return parts.length === names.length ? found : undefined
}
const decode = (text: string) => {
  try {
    return decodeURIComponent(text)
  } catch {
    return text
  }
}
const items = (value: Value | readonly Value[]) => (Array.isArray(value) ? (value as readonly Value[]) : [value as Value]).filter((item) => item != null).map(String)
/** Text of an address. The parameters of the page leave the query and enter the path. here: for an address without pathname. */
export function addressOf(url: Url, here = ''): string {
  if (typeof url === 'string') {
    // Only the query: the path is the one of the browser.
    return url.startsWith('?') ? here.replace(/[?#].*$/s, '') + url : url
  }
  const { protocol, hostname, port, pathname, search, hash } = url
  const query = typeof url.query === 'string' ? Object.fromEntries(new URLSearchParams(url.query)) : { ...url.query }
  const path = (pathname ?? here.replace(/[?#].*$/s, ''))
    .split('/')
    .flatMap((part) => {
      const [, , many, key] = parameter.exec(part) ?? []
      if (!key) return [part]
      const values = items(query[key])
      delete query[key]
      return many ? values.map(encodeURIComponent) : [values[0] === undefined ? part : encodeURIComponent(values[0])]
    })
    .join('/')
  const text = new URLSearchParams()
  for (const [name, value] of Object.entries(query)) for (const item of items(value)) text.append(name, item)
  const host = url.host ?? (hostname ? hostname + (port ? ':' + port : '') : '')
  const start = host ? (protocol ? protocol.replace(/:?$/, ':') : '') + '//' + host : ''
  const tail = search ? search.replace(/^\??/, '?') : text.size ? '?' + text : ''
  return start + path + tail + (hash ? hash.replace(/^#?/, '#') : '')
}
