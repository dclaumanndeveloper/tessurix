import { canonicalPath, pathname, localPath } from './patterns.mjs'
import { escape as e } from './renderer.mjs'
import { pageUrl, stylesheetLink, withAssets, withBase } from './base.mjs'
import { originOf, shownPath, splitLocale, withoutLocale } from './i18n.mjs'
import { fonts } from './fonts.mjs'
import { intlLocale, prepareIntl } from './intl.mjs'
import { headTags, known, robotsText, titleText } from './head.mjs'
function absolute(site, path) {
  const local = pageUrl(localPath(path))
  if (!site.origin) return local
  const url = new URL(site.origin)
  if (!['https:', 'http:'].includes(url.protocol) || url.origin !== site.origin)
    throw Error('Invalid site.origin')
  return url.origin + local
}
let manifestFile = false
/** src/pages has _manifest.server.ts, so every page links to it. */
export const setManifest = (value) => (manifestFile = value)
/** Name of the first metadata key that would be ignored. */
export function unknownMetadata(meta = {}) {
  for (const [group, keys] of Object.entries(known)) {
    const value = group ? meta?.[group] : meta
    if (!value || typeof value !== 'object' || Array.isArray(value) || value instanceof URL) continue
    const extra = Object.keys(value).find((key) => !keys.includes(key))
    if (extra) return (group ? group + '.' : '') + extra
  }
}
/** Images drawn for a page, by the page itself or by a file of its folder or of one above it. */
export function picturesOf({ page, pictures = {} }) {
  if (page.identity) return []
  const list = Object.entries(pictures).map(([kind, { file, near }]) => ({ kind, near, source: file, view: file.default }))
  return page.openGraphImage ? [{ kind: 'og', source: page, view: page.openGraphImage }, ...list.filter(({ kind }) => kind !== 'og')] : list
}
/** Name of a drawn image inside its page. */
export const pictureKey = (kind, id = '') => (kind === 'og' ? '' : kind + ':') + id
/** generateImageMetadata() of a page or icon. Without it there is one image, and it has no id. */
export async function imageList(page, props) {
  if (!page.generateImageMetadata) return [page.openGraphImage ? {} : { alt: page.alt, size: page.size }]
  const list = await page.generateImageMetadata(props)
  if (!Array.isArray(list) || !list.length) throw Error('generateImageMetadata must return a list of images')
  const ids = new Set()
  return list.map(({ id, alt, size, contentType = 'image/png' }) => {
    const name = String(id ?? '')
    if (!/^[\w.-]{1,64}$/.test(name) || ids.has(name)) throw Error('generateImageMetadata needs a different id for each image, with letters, digits, "-", "_" or "."')
    if (contentType !== 'image/png') throw Error('Images are drawn as image/png')
    ids.add(name)
    return { id: name, alt, size }
  })
}
/** Content of <meta name="viewport">. A field with undefined leaves out the default. */
export function viewportText(view = {}) {
  const text = (value) => (typeof value === 'boolean' ? (value ? 'yes' : 'no') : String(value))
  return Object.entries({ width: 'device-width', initialScale: 1, ...view })
    .filter(([, value]) => value != null)
    .map(([key, value]) => key.replace(/[A-Z]/g, (letter) => '-' + letter.toLowerCase()) + '=' + text(value))
    .join(',')
}
/** Size of an icon that does not say one. */
export const iconSize = (rel) => (rel === 'icon' ? { width: 32, height: 32 } : { width: 180, height: 180 })
const warned = new Set()
/** Local path, or a whole address such as an image in a CDN. */
function address(site, value, path = '/') {
  const text = String(value)
  if (/^[a-z][a-z\d+.-]*:/i.test(text)) return new URL(text).href
  // './' is the page itself, and './mais' is inside it.
  const { pathname: full, search, hash } = new URL(text, 'http://local' + (text.startsWith('.') ? path.replace(/\/?$/, '/') : path))
  const local = text.startsWith('.') ? full.replace(/(.)\/$/, '$1') : full
  if (text.startsWith('//') || /[\\\s]/.test(text)) throw Error('Invalid address in metadata: ' + text)
  return (site ? absolute(site, local) : withBase(local)) + search + hash
}
/** Second argument of generateMetadata. The images are always a list, to add one to them. */
async function above(list) {
  const { openGraph, ...rest } = joined(list)
  return { ...rest, openGraph: { ...openGraph, images: [openGraph?.images ?? openGraph?.image ?? []].flat() } }
}
const spread = (value) => (value && typeof value === 'object' ? value : {})
/** Metadata of each level, from the site to the page: _routes.server.ts, the layouts and the page. */
async function levels(route, props) {
  const { site = {}, page, heads = [] } = route
  const list = [site.metadata]
  for (const { metadata, generateMetadata, generateViewport } of [...heads, page]) {
    // What the levels above decided, such as the images of openGraph.
    const generated = await generateMetadata?.(props, above(list))
    const extra = unknownMetadata(generated)
    if (extra && !warned.has(extra)) {
      if (warned.size >= 500) warned.delete(warned.values().next().value)
      warned.add(extra)
      console.warn('[tessurix] Unknown metadata key: ' + extra)
    }
    list.push(join(join(metadata, generated), viewportOf(await generateViewport?.(props, above(list)))))
  }
  return list.map((level) => level ?? {})
}
// themeColor and colorScheme are not fields of <meta name="viewport">.
const viewportOf = (view) => {
  if (!view) return
  const { themeColor, colorScheme, ...viewport } = view
  return { themeColor, colorScheme, viewport }
}
const groups = ['openGraph', 'twitter', 'viewport']
// A level that sets one field keeps the others of the level above.
const join = (above = {}, own = {}) => ({
  ...above,
  ...Object.fromEntries(Object.entries(own ?? {}).filter(([, value]) => value !== undefined)),
  ...Object.fromEntries(groups.filter((key) => above?.[key] || own?.[key]).map((key) => [key, { ...spread(above?.[key]), ...spread(own?.[key]) }])),
})
const joined = (list) => list.reduce(join, {})
// One for each language of the site.
const spoken = new Map()
export function language(site = {}, params = {}) {
  // localeParam: the page accepts any language, such as src/pages/[lang]/ with its own list.
  const free = !site.i18n && site.localeParam && params[site.localeParam]
  if (typeof free === 'string') {
    try {
      return Intl.getCanonicalLocales(free)[0] ?? site.defaultLocale ?? 'pt-BR'
    } catch {
      return site.defaultLocale ?? 'pt-BR'
    }
  }
  const given = params[site.i18n?.param ?? 'locale']
  const locale = (site.locales ? given : undefined) ?? site.defaultLocale ?? 'pt-BR'
  if (given && site.locales && !site.locales.includes(locale)) return
  if (!spoken.has(locale)) spoken.set(locale, Intl.getCanonicalLocales(locale)[0])
  return spoken.get(locale)
}
export async function metadata(route, props) {
  const { site: whole = {}, page, segments } = route
  // Metadata of a handler or of a region may come before the page.
  await prepareIntl(route, props)
  const locale = (props.locale = intlLocale() ?? language(whole, props.params))
  if (!locale) throw Error('Unsupported locale')
  const param = whole.i18n?.param ?? 'locale'
  const site = whole.i18n ? { ...whole, origin: originOf(whole, props.params[param]) } : whole
  const all = await levels(route, props)
  const m = joined(all)
  const title = titleText([...all.slice(0, -1).map((level) => level.title), all.at(-1).title ?? page.title]) ?? 'Tessurix'
  const own = pathname(segments, props.params)
  const seen = shownPath(site.i18n, own)
  const url = (value) => address(site, value, seen)
  const main = m.canonical ?? m.alternates?.canonical ?? seen
  const canonical = url(main?.url ?? main)
  const og = m.openGraph ?? {}
  const twitter = m.twitter ?? {}
  // Images generated at build time have a fixed file. The others are drawn on request.
  const path = own
  const drawn = {}
  for (const { kind, source, near } of (route.open?.(path) ?? true) ? picturesOf(route) : [])
    drawn[kind] = Object.assign((await imageList(source, props)).map(({ id, alt, size }) => {
      const file = route.og?.[path]?.[pictureKey(kind, id)]
      const query = { path, ...(id === undefined ? {} : { id }), ...(kind === 'og' ? {} : { kind }) }
      const address = file ? '/_tessurix/og/' + file + '.png' : '/_tessurix/og.png'
      return { url: absolute(site, address) + (file ? '' : '?' + Object.entries(query).map(([key, value]) => key + '=' + encodeURIComponent(value)).join('&')), alt: alt ?? (kind === 'og' ? og.imageAlt : undefined), size }
    }), { near })
  for (const [kind, { list, near }] of Object.entries(route.banners ?? {}))
    drawn[kind] ??= Object.assign(list.map(({ path, width, height, type, alt }) => ({ url: absolute(site, path), type, alt, size: { width, height } })), { near })
  const flat = (list) => list.map(({ size, ...image }) => ({ ...image, ...size }))
  // The file of a folder wins over metadata, except over the one of a page further inside.
  const pick = (kind, name, set) => (drawn[kind] && (drawn[kind].near || (drawn[kind].near === false && !(all.at(-1)[name]?.images ?? all.at(-1)[name]?.image))) || !set.length ? flat(drawn[kind] ?? []) : set)
  const images = pick('og', 'openGraph', [og.images ?? (og.image ? { url: og.image, alt: og.imageAlt } : [])].flat())
  const banner = pick('twitter', 'twitter', [twitter.images ?? twitter.image ?? []].flat())
  const tags = []
  function meta(key, value, attr = 'name') {
    if (value != null)
      tags.push('<meta data-tx-head ' + attr + '="' + key + '" content="' + e(value) + '">')
  }
  meta('description', m.description)
  meta('keywords', Array.isArray(m.keywords) ? m.keywords.join(', ') : m.keywords)
  for (const theme of [m.themeColor ?? []].flat()) {
    const { color, media } = typeof theme === 'string' ? { color: theme } : theme
    tags.push('<meta data-tx-head name="theme-color"' + (media ? ' media="' + e(media) + '"' : '') + ' content="' + e(color) + '">')
  }
  meta('color-scheme', m.colorScheme)
  meta('robots', robotsText(m.robots) ?? (page.identity ? 'noindex' : 'index,follow'))
  tags.push(
    ...headTags(m, {
      url,
      title: titleText(all.map((level) => level.openGraph?.title)) ?? title,
      og: { ...og, url: og.url ? url(og.url) : canonical, locale: og.locale ?? locale.replaceAll('-', '_') },
      twitter: { ...twitter, ...(banner.length ? { image: undefined, images: banner } : {}), title: titleText(all.map((level) => level.twitter?.title)) },
      images,
      card: (m.twitter || m.openGraph || banner.length || images.length) && (twitter.card ?? (banner.length || images.length ? 'summary_large_image' : 'summary')),
    }),
  )
  const single = typeof m.icons === 'string' || m.icons instanceof URL || Array.isArray(m.icons) || m.icons?.url
  const icons = single ? { icon: m.icons } : (m.icons ?? {})
  for (const [rel, list] of [
    ['shortcut icon', icons.shortcut],
    ['icon', icons.icon],
    ['apple-touch-icon', icons.apple],
    ['', icons.other],
  ]) {
    // _icon and _apple-icon: drawn by code, or files.
    const own = route.icons?.[rel] ?? drawn[rel]?.map(({ url: href, size: { width, height } = iconSize(rel) }) => ({ href: href.slice(new URL(href).origin.length), sizes: width + 'x' + height }))
    for (const { path, href = withBase(path), sizes, type = 'image/png' } of own ?? [])
      tags.push('<link data-tx-head rel="' + rel + '" type="' + type + '" sizes="' + sizes + '" href="' + e(href) + '">')
    if (own) continue
    for (const item of [list ?? []].flat()) {
      const { url: href, rel: chosen, fetchPriority, ...rest } = typeof item === 'string' || item instanceof URL ? { url: item } : item
      const more = Object.entries({ ...rest, fetchpriority: fetchPriority }).filter(([, value]) => value != null)
      tags.push('<link data-tx-head rel="' + e(chosen ?? (rel || 'icon')) + '"' + more.map(([key, value]) => ' ' + e(key) + '="' + e(String(value)) + '"').join('') + ' href="' + e(address(null, href, path)) + '">')
    }
  }
  for (const data of [m.jsonLd ?? []].flat())
    tags.push(
      '<script data-tx-head type="application/ld+json">' +
        JSON.stringify(data).replaceAll('<', '\\u003c') +
        '</script>',
    )
  if (m.manifest) tags.push('<link data-tx-head rel="manifest" href="' + e(address(null, m.manifest, path)) + '">')
  else if (site.manifest || manifestFile) tags.push('<link data-tx-head rel="manifest" href="' + withBase('/manifest.webmanifest') + '">')
  tags.push('<link data-tx-head rel="canonical"' + (main?.title ? ' title="' + e(main.title) + '"' : '') + ' href="' + e(canonical) + '">')
  // With prefix: 'never', one address has every language.
  if (!m.alternates?.languages && site.i18n?.prefix !== 'never' && segments.includes(':' + param))
    for (const lang of site.locales ?? []) {
      const path = pathname(segments, { ...props.params, [param]: lang })
      if (!(route.entries ?? route.shells) || (route.entries ?? route.shells).some((x) => x.path === path))
        tags.push(
          '<link data-tx-head rel="alternate" hreflang="' +
            e(lang) +
            '" href="' +
            e(absolute({ ...site, origin: originOf(site, lang) }, shownPath(site.i18n, path))) +
            '">',
        )
    }
  return { title, locale, viewport: viewportText(m.viewport), dir: m.dir ?? direction(locale), html: tags.join(''), fonts: fontTags() }
}
const direction = (locale) => (/^(ar|he|fa|ur)(-|$)/.test(locale) ? 'rtl' : 'ltr')
/** The head of a page whose metadata arrives later. */
export const laterHead = ({ locale }) => ({ title: null, locale, dir: direction(locale), html: '', fonts: fontTags() })
function fontTags() {
  const tags = []
  const { css, preload } = fonts()
  for (const src of preload)
    tags.push('<link data-tx-head rel="preload" as="font" type="font/' + (src.endsWith('2') ? 'woff2' : 'woff') + '" crossorigin href="' + e(src.startsWith('/_tessurix/') ? withAssets(src) : withBase(src)) + '">')
  if (css) tags.push(stylesheetLink('/_tessurix/fonts.css'))
  return tags.join('')
}
function based(manifest) {
  const local = (item, names) =>
    Object.fromEntries(Object.entries(item).map(([key, value]) => [key, names.includes(key) && typeof value === 'string' ? withBase(value) : value]))
  const out = local(manifest, ['start_url', 'scope', 'id'])
  for (const list of ['icons', 'screenshots', 'shortcuts'])
    if (Array.isArray(out[list])) out[list] = out[list].map((item) => ({ ...local(item, ['src', 'url']), ...(item.icons ? { icons: item.icons.map((icon) => local(icon, ['src'])) } : {}) }))
  return out
}
export function manifestText(manifest) {
  if (!manifest || typeof manifest !== 'object' || !(manifest.name || manifest.short_name)) throw Error('The manifest needs name or short_name')
  return JSON.stringify(based(manifest))
}
export function resources(config, pages, files) {
  const site = config.site ?? {}
  const map = new Map()
  for (const [path, { hash, type }] of Object.entries(files)) {
    if (!/^[a-f0-9]{64}$/.test(hash)) throw Error('Invalid asset')
    map.set(path, { type, file: '.tessurix/' + hash + '.asset', hash })
  }
  const { css } = fonts()
  if (css) map.set('/_tessurix/fonts.css', { type: 'text/css', body: css })
  if (site.manifest) {
    const body = manifestText(site.manifest)
    for (const { src } of site.manifest.icons ?? [])
      if (typeof src === 'string' && src.startsWith('/') && !map.has(canonicalPath(src))) throw Error('Missing icon in public: ' + src)
    map.set('/manifest.webmanifest', { type: 'application/manifest+json', body })
  }
  const denied = [
    ...new Set(
      [
        ...(config.accounts === false ? [] : ['/login', '/conta']),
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
      /noindex/i.test(robotsText(joined([site.metadata, ...(r.heads ?? []).map((head) => head.metadata), r.page.metadata]).robots) ?? '')
    )
      continue
    for (const path of (r.entries ?? (r.segments.some((x) => x.startsWith(':')) ? r.shells : undefined))?.map((x) => x.path) ??
      (r.segments.some((x) => x.startsWith(':')) ? [] : [pathname(r.segments, {})]))
      if (!denied.some((p) => [path, withoutLocale(site.i18n, path)].some((own) => own === p || own.startsWith(p === '/' ? p : p + '/')))) paths.add(path)
  }
  // The files of public/ take the place of the generated ones.
  if (site.origin && (config.sitemap || !map.has('/sitemap.xml'))) {
    const { xml, parts } = sitemapFiles(site, paths)
    map.set('/sitemap.xml', { type: 'application/xml', body: xml })
    parts.forEach((body, i) => map.set('/sitemap/' + (i + 1) + '.xml', { type: 'application/xml', body }))
  }
  else if (config.sitemap && !site.origin) throw Error('sitemap requires site.origin')
  map.paths = paths
  if (site.robots || !map.has('/robots.txt')) map.set('/robots.txt', {
    type: 'text/plain',
    body: robotsFile(site, [...denied, ...(site.i18n && site.i18n.prefix !== 'never' ? site.i18n.locales : []).flatMap((locale) => denied.filter((path) => !/^\/(api|_actions|login|conta)$/.test(path)).map((path) => (site.i18n.prefixes?.[locale] ?? '/' + locale) + path))].map(withBase)),
  })
  return map
}
/** robots.txt. site.robots adds rules for each robot, and the private paths are in the rules of all of them. */
function robotsFile(site, denied) {
  const { rules = [], sitemap = site.origin ? '/sitemap.xml' : [], ...rest } = site.robots ?? {}
  const groups = [rules].flat()
  // A robot without rules of its own follows the ones of *.
  if (!groups.some(({ userAgent = '*' }) => [userAgent].flat().includes('*'))) groups.unshift({})
  return robotsLines(site, { ...rest, sitemap, rules: groups }, denied)
}
/** What _robots.server.ts returns, or site.robots with the paths that are always closed. */
export function robotsLines(site, robots, denied = []) {
  if (!robots || typeof robots !== 'object') throw Error('_robots.server.ts must return an object with rules')
  const { rules = [], sitemap = [], host, ...rest } = robots
  if (Object.keys(rest).length) throw Error('site.robots accepts rules, sitemap and host, not ' + Object.keys(rest)[0])
  const line = (name, value) => {
    if (!/^[\w-]+$/.test(name) || /[\r\n]/.test(String(value))) throw Error('Invalid line in site.robots: ' + name)
    return name + ': ' + value + '\n'
  }
  const lines = (name, value) => [value ?? []].flat().map((item) => line(name, item)).join('')
  const groups = [rules].flat().flatMap(({ userAgent = '*', ...rule }) => [userAgent].flat().map((agent) => ({ agent, ...rule })))
  return (
    groups
      .map(({ agent, allow, disallow, crawlDelay, other = {}, ...rest }) => {
        if (Object.keys(rest).length) throw Error('Unknown key in the rules of site.robots: ' + Object.keys(rest)[0])
        const closed = new Set([...[disallow ?? []].flat(), ...denied])
        return line('User-agent', agent) + lines('Allow', allow) + lines('Disallow', [...closed]) + lines('Crawl-delay', crawlDelay) + Object.entries(other).map(([name, value]) => lines(name, value)).join('')
      })
      .join('\n') +
    lines('Host', host) +
    lines('Sitemap', [sitemap].flat().map((path) => (/^https?:/i.test(path) ? path : absolute(site, path))))
  )
}
/** Elements of <video:video>, with the names of the format. The true ones are addresses. */
const videoTags = { title: 0, thumbnail_loc: 1, description: 0, content_loc: 1, player_loc: 1, duration: 0, expiration_date: 0, rating: 0, view_count: 0, publication_date: 0, family_friendly: 0, restriction: 0, platform: 0, requires_subscription: 0, uploader: 0, live: 0, tag: 0 }
function videoTag(site, video) {
  for (const name of ['title', 'thumbnail_loc', 'description']) if (!video[name]) throw Error('A video of the sitemap needs ' + name)
  const extra = Object.keys(video).find((name) => !Object.hasOwn(videoTags, name))
  if (extra) throw Error('Unknown key in a video of the sitemap: ' + extra)
  const write = (name, value) => {
    if (videoTags[name]) return '<video:' + name + '>' + e(outer(String(value)) ?? shownAt({ origin: site.origin }, String(value))) + '</video:' + name + '>'
    if (value instanceof Date) value = value.toISOString()
    if (typeof value === 'boolean') value = value ? 'yes' : 'no'
    const { content, ...attributes } = Object(value) === value ? value : { content: value }
    return '<video:' + name + Object.entries(attributes).map(([key, text]) => ' ' + key.replace(/[^\w]/g, '') + '="' + e(String(text)) + '"').join('') + '>' + e(String(content)) + '</video:' + name + '>'
  }
  return '<video:video>' + Object.keys(videoTags).flatMap((name) => [video[name] ?? []].flat().map((value) => write(name, value))).join('') + '</video:video>'
}
const frequencies = new Set(['always', 'hourly', 'daily', 'weekly', 'monthly', 'yearly', 'never'])
/** Address of a page in the domain of its language. */
const visible = (site, path) => (site.i18n ? absolute({ ...site, origin: originOf(site, splitLocale(site.i18n, path).locale) }, shownPath(site.i18n, path)) : absolute(site, path))
/** An address that is already whole, such as the ones of another site. */
const outer = (value) => (/^https?:\/\//i.test(value) ? new URL(value).href : undefined)
function shownAt(site, path) {
  if (!site.origin) throw Error('A sitemap needs whole addresses, or site.origin: ' + path)
  return visible(site, path)
}
/** Later entries replace earlier ones, so data can add a date to an automatic path. */
function addresses(site, ...lists) {
  const urls = new Map()
  for (const list of lists)
    for (const entry of list) {
      const item = typeof entry === 'string' ? { path: entry } : entry
      const { path, lastModified, changeFrequency, priority, images, videos } = item
      const alternates = item.alternates?.languages && typeof item.alternates.languages === 'object' ? item.alternates.languages : item.alternates
      const url = outer(item.url ?? path) ?? shownAt(site, item.url ?? path)
      let tags = '<loc>' + e(url) + '</loc>'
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
        tags += '<xhtml:link rel="alternate" hreflang="' + e(language) + '" href="' + e(outer(address) ?? shownAt(site, address)) + '"/>'
      for (const image of images ?? []) tags += '<image:image><image:loc>' + e(outer(image) ?? shownAt({ origin: site.origin }, image)) + '</image:loc></image:image>'
      for (const video of videos ?? []) tags += videoTag(site, video)
      urls.set(url, '<url>' + tags + '</url>')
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
      (body.includes('<video:video') ? ' xmlns:video="http://www.google.com/schemas/sitemap-video/1.1"' : '') +
      '>' +
      body +
      '</urlset>'
    )
  })
  if (files.length === 1) return { xml: files[0], parts: [] }
  const index = files.map((_, i) => '<sitemap><loc>' + e(absolute(site, '/sitemap/' + (i + 1) + '.xml')) + '</loc></sitemap>')
  return { xml: head + '<sitemapindex' + schema + '>' + index.join('') + '</sitemapindex>', parts: files }
}
