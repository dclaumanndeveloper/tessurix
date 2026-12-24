import { pathname, localPath } from './patterns.mjs'
import { escape as e } from './renderer.mjs'
import { withBase } from './base.mjs'
function absolute(site, path) {
  const local = withBase(localPath(path))
  if (!site.origin) return local
  const url = new URL(site.origin)
  if (!['https:', 'http:'].includes(url.protocol) || url.origin !== site.origin)
    throw Error('Invalid site.origin')
  return url.origin + local
}
const known = {
  '': 'title description keywords canonical robots dir themeColor openGraph twitter icons jsonLd other',
  openGraph: 'title description type siteName image imageAlt',
  twitter: 'card site creator title description image',
  icons: 'icon apple',
}
/** Name of the first metadata key that would be ignored. */
export function unknownMetadata(meta = {}) {
  for (const [group, keys] of Object.entries(known)) {
    const value = group ? meta?.[group] : meta
    if (!value || typeof value !== 'object') continue
    const extra = Object.keys(value).find((key) => !keys.split(' ').includes(key))
    if (extra) return (group ? group + '.' : '') + extra
  }
}
const warned = new Set()
/** Local path, or an https URL such as an image in a CDN. */
const address = (site, value) =>
  /^https:\/\//.test(value) ? new URL(value).href : site ? absolute(site, value) : withBase(localPath(value))
export function language(site = {}, params = {}) {
  const locale = (site.locales ? params.locale : undefined) ?? site.defaultLocale ?? 'pt-BR'
  if (params.locale && site.locales && !site.locales.includes(locale)) return
  return Intl.getCanonicalLocales(locale)[0]
}
export async function metadata(route, props) {
  const { site = {}, page, segments } = route
  const locale = (props.locale = language(site, props.params))
  if (!locale) throw Error('Unsupported locale')
  const generated = await page.generateMetadata?.(props)
  const extra = unknownMetadata(generated)
  if (extra && !warned.has(extra)) {
    warned.add(extra)
    console.warn('[tessurix] Unknown metadata key: ' + extra)
  }
  const m = { ...site.metadata, ...page.metadata, ...generated }
  const title = m.title ?? page.title ?? 'Tessurix'
  const canonical = absolute(site, m.canonical ?? pathname(segments, props.params))
  // A page that sets one field keeps the others of the site.
  const merged = (key) => ({ ...site.metadata?.[key], ...page.metadata?.[key], ...generated?.[key] })
  const og = merged('openGraph')
  const twitter = merged('twitter')
  // Images generated at build time have a fixed file. The others are drawn on request.
  const path = pathname(segments, props.params)
  const drawn = page.openGraphImage && !page.identity && (route.open?.(path) ?? true)
    ? absolute(site, route.og?.[path] ? '/_tessurix/og/' + route.og[path] + '.png' : '/_tessurix/og.png') +
      (route.og?.[path] ? '' : '?path=' + encodeURIComponent(path))
    : undefined
  const image = og.image ? address(site, og.image) : drawn
  const tags = []
  function meta(key, value, attr = 'name') {
    if (value != null)
      tags.push('<meta data-tx-head ' + attr + '="' + key + '" content="' + e(value) + '">')
  }
  meta('description', m.description)
  meta('keywords', Array.isArray(m.keywords) ? m.keywords.join(', ') : m.keywords)
  meta('theme-color', m.themeColor)
  meta('robots', m.robots ?? (page.identity ? 'noindex' : 'index,follow'))
  for (const [key, value] of Object.entries({
    title: og.title ?? title,
    description: og.description ?? m.description,
    type: og.type ?? 'website',
    url: canonical,
    locale: locale.replaceAll('-', '_'),
    site_name: og.siteName,
    image,
    'image:alt': image && og.imageAlt,
  }))
    meta('og:' + key, value, 'property')
  if (m.twitter || image)
    for (const [key, value] of Object.entries({
      card: twitter.card ?? (twitter.image || image ? 'summary_large_image' : 'summary'),
      site: twitter.site,
      creator: twitter.creator,
      title: twitter.title,
      description: twitter.description,
      image: twitter.image && address(site, twitter.image),
    }))
      meta('twitter:' + key, value)
  for (const [key, value] of Object.entries(m.other ?? {})) meta(e(key), value)
  const icons = typeof m.icons === 'string' ? { icon: m.icons } : (m.icons ?? {})
  for (const [rel, href] of [
    ['icon', icons.icon],
    ['apple-touch-icon', icons.apple],
  ])
    if (href) tags.push('<link data-tx-head rel="' + rel + '" href="' + e(address(null, href)) + '">')
  for (const data of [m.jsonLd ?? []].flat())
    tags.push(
      '<script data-tx-head type="application/ld+json">' +
        JSON.stringify(data).replaceAll('<', '\\u003c') +
        '</script>',
    )
  if (site.manifest) tags.push('<link data-tx-head rel="manifest" href="' + withBase('/manifest.webmanifest') + '">')
  tags.push('<link data-tx-head rel="canonical" href="' + e(canonical) + '">')
  if (segments.includes(':locale'))
    for (const lang of site.locales ?? []) {
      const path = pathname(segments, { ...props.params, locale: lang })
      if (!route.entries || route.entries.some((x) => x.path === path))
        tags.push(
          '<link data-tx-head rel="alternate" hreflang="' +
            e(lang) +
            '" href="' +
            e(absolute(site, path)) +
            '">',
        )
    }
  for (const font of site.fonts ?? [])
    if (font.preload !== false)
      tags.push(
        '<link data-tx-head rel="preload" as="font" crossorigin href="' + e(withBase(localPath(font.src))) + '">',
      )
  if (site.fonts?.length) tags.push('<link data-tx-head rel="stylesheet" href="' + withBase('/_tessurix/fonts.css') + '">')
  return {
    title,
    locale,
    dir: m.dir ?? (/^(ar|he|fa|ur)(-|$)/.test(locale) ? 'rtl' : 'ltr'),
    html: tags.join(''),
  }
}
function based(manifest) {
  const local = (item, names) =>
    Object.fromEntries(Object.entries(item).map(([key, value]) => [key, names.includes(key) && typeof value === 'string' ? withBase(value) : value]))
  const out = local(manifest, ['start_url', 'scope', 'id'])
  for (const list of ['icons', 'screenshots', 'shortcuts'])
    if (Array.isArray(out[list])) out[list] = out[list].map((item) => ({ ...local(item, ['src', 'url']), ...(item.icons ? { icons: item.icons.map((icon) => local(icon, ['src'])) } : {}) }))
  return out
}
export function resources(config, pages, files) {
  const site = config.site ?? {}
  const map = new Map()
  for (const [path, { hash, type }] of Object.entries(files)) {
    if (!/^[a-f0-9]{64}$/.test(hash)) throw Error('Invalid asset')
    map.set(path, { type, file: '.tessurix/' + hash + '.asset', hash })
  }
  const css = (site.fonts ?? [])
    .map(({ family, src, weight = 400, style = 'normal' }) => {
      if (
        !/^[\w -]+$/.test(family) ||
        !/^\/[\w./-]+\.woff2?$/.test(src) ||
        !map.has(src) ||
        !/^([1-9]\d{0,2}|1000)$/.test(weight) ||
        !['normal', 'italic'].includes(style)
      )
        throw Error('Invalid local font')
      return (
        '@font-face{font-family:"' +
        family +
        '";src:url("' +
        withBase(src) +
        '");font-weight:' +
        weight +
        ';font-style:' +
        style +
        ';font-display:swap}'
      )
    })
    .join('\n')
  if (css) map.set('/_tessurix/fonts.css', { type: 'text/css', body: css })
  if (site.manifest) {
    if (typeof site.manifest !== 'object' || !(site.manifest.name || site.manifest.short_name))
      throw Error('site.manifest needs name or short_name')
    for (const { src } of site.manifest.icons ?? [])
      if (typeof src === 'string' && src.startsWith('/') && !map.has(src)) throw Error('Missing icon in public: ' + src)
    map.set('/manifest.webmanifest', { type: 'application/manifest+json', body: JSON.stringify(based(site.manifest)) })
  }
  const denied = [
    ...new Set(
      [
        '/login',
        '/conta',
        '/api',
        '/_actions',
        ...(config.protectedPaths ?? []),
        ...(site.disallow ?? []),
      ].map(localPath),
    ),
  ]
  const paths = new Set()
  for (const r of pages) {
    if (
      r.page.identity ||
      r.page.sitemap === false ||
      (r.page.generateMetadata && r.page.sitemap !== true) ||
      /noindex/i.test(r.page.metadata?.robots ?? site.metadata?.robots ?? '')
    )
      continue
    for (const path of r.entries?.map((x) => x.path) ??
      (r.segments.some((x) => x.startsWith(':')) ? [] : [pathname(r.segments, {})]))
      if (!denied.some((p) => path === p || path.startsWith(p === '/' ? p : p + '/'))) paths.add(path)
  }
  if (site.origin) {
    const { xml, parts } = sitemapFiles(site, paths)
    map.set('/sitemap.xml', { type: 'application/xml', body: xml })
    parts.forEach((body, i) => map.set('/sitemap/' + (i + 1) + '.xml', { type: 'application/xml', body }))
  }
  else if (config.sitemap) throw Error('sitemap requires site.origin')
  map.paths = paths
  map.set('/robots.txt', {
    type: 'text/plain',
    body:
      'User-agent: *\n' +
      denied.map((p) => 'Disallow: ' + withBase(p) + '\n').join('') +
      (site.origin ? 'Sitemap: ' + absolute(site, '/sitemap.xml') + '\n' : ''),
  })
  return map
}
const frequencies = new Set(['always', 'hourly', 'daily', 'weekly', 'monthly', 'yearly', 'never'])
/** Later entries replace earlier ones, so data can add a date to an automatic path. */
function addresses(site, ...lists) {
  const urls = new Map()
  for (const list of lists)
    for (const entry of list) {
      const item = typeof entry === 'string' ? { path: entry } : entry
      const { path, lastModified, changeFrequency, priority, images, alternates } = item
      let tags = '<loc>' + e(absolute(site, path)) + '</loc>'
      if (lastModified != null) tags += '<lastmod>' + new Date(lastModified).toISOString() + '</lastmod>'
      if (changeFrequency != null) {
        if (!frequencies.has(changeFrequency)) throw Error('Invalid changeFrequency: ' + changeFrequency)
        tags += '<changefreq>' + changeFrequency + '</changefreq>'
      }
      if (priority != null) {
        if (!(priority >= 0 && priority <= 1)) throw Error('Invalid sitemap priority')
        tags += '<priority>' + priority + '</priority>'
      }
      for (const [language, address] of Object.entries(alternates ?? {}))
        tags += '<xhtml:link rel="alternate" hreflang="' + e(language) + '" href="' + e(absolute(site, address)) + '"/>'
      for (const image of images ?? []) tags += '<image:image><image:loc>' + e(absolute(site, image)) + '</image:loc></image:image>'
      urls.set(path, '<url>' + tags + '</url>')
    }
  return [...urls.values()]
}
const head = '<?xml version="1.0" encoding="UTF-8"?>'
const schema = ' xmlns="http://www.sitemaps.org/schemas/sitemap/0.9"'
/** A file accepts 50000 addresses and 50 MB. Above that, /sitemap.xml lists /sitemap/1.xml and so on. */
export function sitemapFiles(site, ...lists) {
  const groups = [[]]
  let size = 0
  for (const url of addresses(site, ...lists)) {
    const bytes = Buffer.byteLength(url)
    if (groups.at(-1).length === 50000 || size + bytes > 49_000_000) {
      groups.push([])
      size = 0
    }
    groups.at(-1).push(url)
    size += bytes
  }
  const files = groups.map((urls) => {
    const body = urls.join('')
    return (
      head +
      '<urlset' +
      schema +
      (body.includes('<xhtml:link') ? ' xmlns:xhtml="http://www.w3.org/1999/xhtml"' : '') +
      (body.includes('<image:image') ? ' xmlns:image="http://www.google.com/schemas/sitemap-image/1.1"' : '') +
      '>' +
      body +
      '</urlset>'
    )
  })
  if (files.length === 1) return { xml: files[0], parts: [] }
  const index = files.map((_, i) => '<sitemap><loc>' + e(absolute(site, '/sitemap/' + (i + 1) + '.xml')) + '</loc></sitemap>')
  return { xml: head + '<sitemapindex' + schema + '>' + index.join('') + '</sitemapindex>', parts: files }
}
