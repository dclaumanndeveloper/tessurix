import { pathname, localPath } from './patterns.mjs'
import { escape as e } from './renderer.mjs'
function absolute(site, path) {
  const local = localPath(path)
  if (!site.origin) return local
  const url = new URL(site.origin)
  if (!['https:', 'http:'].includes(url.protocol) || url.origin !== site.origin)
    throw Error('Invalid site.origin')
  return url.origin + local
}
export function language(site = {}, params = {}) {
  const locale = (site.locales ? params.locale : undefined) ?? site.defaultLocale ?? 'pt-BR'
  if (params.locale && site.locales && !site.locales.includes(locale)) return
  return Intl.getCanonicalLocales(locale)[0]
}
export async function metadata(route, props) {
  const { site = {}, page, segments } = route
  const locale = (props.locale = language(site, props.params))
  if (!locale) throw Error('Unsupported locale')
  const m = { ...site.metadata, ...page.metadata, ...(await page.generateMetadata?.(props)) }
  const title = m.title ?? page.title ?? 'Tessurix'
  const canonical = absolute(site, m.canonical ?? pathname(segments, props.params))
  const og = m.openGraph ?? {}
  const tags = []
  function meta(key, value, attr = 'name') {
    if (value != null)
      tags.push('<meta data-tx-head ' + attr + '="' + key + '" content="' + e(value) + '">')
  }
  meta('description', m.description)
  meta('robots', m.robots ?? (page.identity ? 'noindex' : 'index,follow'))
  for (const [key, value] of Object.entries({
    title: og.title ?? title,
    description: og.description ?? m.description,
    type: og.type ?? 'website',
    url: canonical,
    locale: locale.replaceAll('-', '_'),
    image: og.image && absolute(site, og.image),
  }))
    meta('og:' + key, value, 'property')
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
        '<link data-tx-head rel="preload" as="font" crossorigin href="' + e(localPath(font.src)) + '">',
      )
  if (site.fonts?.length) tags.push('<link data-tx-head rel="stylesheet" href="/_tessurix/fonts.css">')
  return {
    title,
    locale,
    dir: m.dir ?? (/^(ar|he|fa|ur)(-|$)/.test(locale) ? 'rtl' : 'ltr'),
    html: tags.join(''),
  }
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
        src +
        '");font-weight:' +
        weight +
        ';font-style:' +
        style +
        ';font-display:swap}'
      )
    })
    .join('\n')
  if (css) map.set('/_tessurix/fonts.css', { type: 'text/css', body: css })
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
  if (site.origin)
    map.set('/sitemap.xml', {
      type: 'application/xml',
      body:
        '<?xml version="1.0" encoding="UTF-8"?><urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">' +
        Array.from(paths, (p) => '<url><loc>' + e(absolute(site, p)) + '</loc></url>').join('') +
        '</urlset>',
    })
  map.set('/robots.txt', {
    type: 'text/plain',
    body:
      'User-agent: *\n' +
      denied.map((p) => 'Disallow: ' + p + '\n').join('') +
      (site.origin ? 'Sitemap: ' + absolute(site, '/sitemap.xml') + '\n' : ''),
  })
  return map
}
