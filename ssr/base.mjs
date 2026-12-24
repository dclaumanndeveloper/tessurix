// basePath of _routes.server.ts. The build and the server set it once, before the first page.
let base = ''
export function setBase(value = '') {
  if (value !== '' && !/^(\/[\w-][\w.-]*)+$/.test(value)) throw Error('basePath needs a path such as /loja, without a final slash')
  if (/^\/(_tessurix|_actions|_vercel|api|auth)(\/|$)/.test(value)) throw Error('basePath uses a reserved address: ' + value)
  base = value
}
export const basePath = () => base
/** /a becomes /loja/a. Other addresses do not change. */
export const withBase = (url) => (base && /^\/(?![\\/])/.test(url) ? base + url.replace(/^\/(?=[?#]|$)/, '') : url)
/** Address inside the app, or undefined outside of basePath. */
export function insideBase(url) {
  if (!base) return url
  if (!url.startsWith(base) || !/^([/?]|$)/.test(url.slice(base.length))) return
  const rest = url.slice(base.length)
  return rest.startsWith('/') ? rest : '/' + rest
}
/** The app works with addresses without the base, so what it answers receives the base here. */
export function prefixLocations(res) {
  const { writeHead } = res
  const names = ['location', 'x-tessurix-location']
  res.writeHead = function (status, ...rest) {
    for (const name of names) if (typeof res.getHeader(name) === 'string') res.setHeader(name, withBase(res.getHeader(name)))
    const last = rest.at(-1)
    if (last && typeof last === 'object' && !Array.isArray(last))
      rest[rest.length - 1] = Object.fromEntries(
        Object.entries(last).map(([name, value]) => [name, names.includes(name.toLowerCase()) ? withBase(value) : value]),
      )
    return writeHead.call(this, status, ...rest)
  }
}
