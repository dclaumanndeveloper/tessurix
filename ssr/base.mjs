// basePath of _routes.server.ts. The build and the server set it once, before the first page.
let base = ''
export function setBase(value = '') {
  if (value !== '' && !/^(\/[\w-][\w.-]*)+$/.test(value)) throw Error('basePath needs a path such as /loja, without a final slash')
  if (/^\/(_tessurix|_actions|_vercel|api|auth)(\/|$)/.test(value)) throw Error('basePath uses a reserved address: ' + value)
  base = value
}
export const basePath = () => base
let slash = false
/** trailingSlash of _routes.server.ts: the addresses of pages end with a slash. */
export function setSlash(value = false) {
  if (typeof value !== 'boolean') throw Error('trailingSlash needs true or false')
  slash = value
}
export const trailingSlash = () => slash
/** Addresses that receive the slash. Files and what the server answers by itself do not. */
export const slashed = (path) => slash && !/^\/(_tessurix|_actions|_vercel|api|auth|\.well-known)(\/|$)|\.[^/]*$/.test(path)
let assets = ''
/** assetPrefix of _routes.server.ts: a CDN that asks this server for the files it does not have. */
export function setAssets(value = '') {
  if (value !== '') {
    const url = typeof value === 'string' && /^https?:\/\/[^\s"'<>\\;,?#]+$/.test(value) && URL.canParse(value) ? new URL(value) : undefined
    if (!url || url.username || url.password || value.endsWith('/')) throw Error('assetPrefix needs an address such as https://cdn.example.com, without a final slash')
  }
  // Development has no CDN.
  assets = process.env.TESSURIX_DEV || process.env.TESSURIX_DEV_ID ? '' : value
}
export const assetPrefix = () => assets
/** Address of a script, style or font of the build. version: for names that do not change with the content. */
export const withAssets = (path, version) => assets + withBase(path) + (assets && version ? '?v=' + version : '')
const credentials = Symbol.for('tessurix.crossorigin')
/** crossOrigin of _routes.server.ts, for every script of the pages. The pages have their own copy of the renderer. */
export function setCrossOrigin(value) {
  if (value !== undefined && value !== 'anonymous' && value !== 'use-credentials') throw Error("crossOrigin needs 'anonymous' or 'use-credentials'")
  globalThis[credentials] = value
}
export const crossOrigin = () => globalThis[credentials]
/** Versions of the files with a fixed name, filled by loadRoutes(). Pages made in the build do not know them yet. */
// Keep the directory of style.css for relative url() and @import.
export const combinedPath = '/_tessurix-style.css'
export const versions = { [combinedPath]: 'tx-combined', '/style.css': 'tx-style', '/_tessurix/fonts.css': 'tx-fonts', '/_tessurix/navigation.js': 'tx-navigation' }
const names = Object.fromEntries(Object.entries(versions).map(([path, name]) => [name, path]))
export const withVersion = (path) => withAssets(path, versions[path])
export function stylesheetLink(path) {
  const mark = path === combinedPath ? ' data-tx-combined' : path === '/_tessurix/fonts.css' ? ' data-tx-fonts' : ''
  return '<link' + mark + ' rel="stylesheet" href="' + withVersion(path) + '">'
}
export const fillVersions = (html) =>
  assets ? html.replaceAll(/\?v=(tx-(?:style|fonts|navigation|combined))(?=")/g, (_, name) => '?v=' + versions[names[name]]) : html
/** /a becomes /loja/a. Other addresses do not change. */
export const withBase = (url) => (base && /^\/(?![\\/])/.test(url) ? base + url.replace(/^\/(?=[?#]|$)/, '') : url)
/** The same for an address that opens a page, which may end with a slash. */
export function pageUrl(url) {
  if (url.startsWith('/../')) return url.slice(3)
  const full = withBase(url)
  if (!slash || !/^\/(?![\\/])/.test(url)) return full
  const [path, rest] = full.split(/(?=[?#])(.*)/s)
  return path.endsWith('/') || !slashed(url.split(/[?#]/)[0]) ? full : path + '/' + (rest ?? '')
}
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
    for (const name of names) if (typeof res.getHeader(name) === 'string') res.setHeader(name, pageUrl(res.getHeader(name)))
    const last = rest.at(-1)
    if (last && typeof last === 'object' && !Array.isArray(last))
      rest[rest.length - 1] = Object.fromEntries(
        Object.entries(last).map(([name, value]) => [name, names.includes(name.toLowerCase()) ? pageUrl(value) : value]),
      )
    return writeHead.call(this, status, ...rest)
  }
}
