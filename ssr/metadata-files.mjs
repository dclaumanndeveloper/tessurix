// _sitemap.server.ts, _robots.server.ts and _manifest.server.ts: handlers whose function returns data.
import { robotsLines, sitemapFiles, manifestText } from './seo.mjs'

export const metadataFile = /^_(sitemap|robots|manifest)\.server\.ts$/
const addresses = { sitemap: 'sitemap.xml', robots: 'robots.txt', manifest: 'manifest.webmanifest' }
/** Parts of the address of a file. many: it exports generateSitemaps(). */
export function metadataPath(path, many) {
  const folder = path.split('/').slice(0, -1)
  const kind = metadataFile.exec(path.split('/').at(-1))[1]
  if (kind !== 'sitemap' && folder.some((part) => !/^\([^.()]+\)$/.test(part))) throw Error(path + ': este arquivo só vale na raiz de src/pages')
  return many ? [...folder, 'sitemap', '[file]'] : [...folder, addresses[kind]]
}
const types = { sitemap: 'application/xml', robots: 'text/plain; charset=utf-8', manifest: 'application/manifest+json' }

/** The file as a handler. Its answer is made in the build, unless it exports prerender = false. */
export function metadataHandler(route) {
  const { meta, page, segments } = route
  const file = route.file
  if (typeof page.default !== 'function') throw Error(file + ' needs a default function')
  const list = async () => {
    const all = await page.generateSitemaps()
    if (!Array.isArray(all) || all.some((item) => !/^[\w-]{1,64}$/.test(String(item?.id)))) throw Error('generateSitemaps() must return a list of { id }, with letters, digits, "-" or "_"')
    return all.map(({ id }) => id)
  }
  const fixed = !segments.some((part) => part.startsWith(':') && part !== ':file')
  const handler = {
    ...page,
    default: undefined,
    prerender: page.prerender ?? (fixed || !!page.generateStaticParams),
    ...(page.generateSitemaps && fixed && { generateStaticParams: async () => (await list()).map((id) => ({ file: id + '.xml' })) }),
    async GET(_request, { params }) {
      const { file: name, ...rest } = params
      let id
      if (page.generateSitemaps) {
        id = /^(.+)\.xml$/.exec(name)?.[1]
        // The function receives the id as the list has it, such as a number.
        id = (await list()).find((item) => String(item) === id)
        if (id === undefined) return new Response('Not found', { status: 404 })
      }
      const value = await page.default({ params: rest, ...(id !== undefined && { id }) })
      return new Response(text(value, route.site ?? {}), { headers: { 'Content-Type': types[meta] } })
    },
  }
  function text(value, site) {
    if (meta === 'manifest') return manifestText(value)
    if (meta === 'robots') return robotsLines(site, value)
    if (!Array.isArray(value)) throw Error(file + ' must return a list of addresses')
    const { xml, parts } = sitemapFiles(site, value)
    if (parts.length) throw Error(file + ': a sitemap accepts 50000 addresses. Use generateSitemaps()')
    return xml
  }
  return handler
}
