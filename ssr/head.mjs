// The tags of metadata that only copy a value, written from tables.
import { escape as e } from './renderer.mjs'

const attributes = { crossOrigin: 'crossorigin', hrefLang: 'hreflang', referrerPolicy: 'referrerpolicy', fetchPriority: 'fetchpriority', imageSrcSet: 'imagesrcset', imageSizes: 'imagesizes' }
const list = (value) => [value ?? []].flat()
const words = (text) => text.split(' ')
export const known = {
  '': words(
    'title description keywords canonical robots dir themeColor colorScheme viewport openGraph twitter icons jsonLd links other applicationName authors generator referrer creator publisher ' +
      'alternates manifest facebook pinterest verification appleWebApp formatDetection itunes abstract appLinks archives assets bookmarks pagination category classification',
  ),
  title: words('default template absolute'),
  openGraph: words(
    'title description type siteName image imageAlt images videos audio url locale alternateLocale determiner countryName ttl emails phoneNumbers faxNumbers publishedTime modifiedTime ' +
      'expirationTime authors section tags isbn releaseDate firstName lastName username gender duration albums musicians songs creators actors directors writers series',
  ),
  twitter: words('card site siteId creator creatorId title description image images players app'),
  viewport: words('width height initialScale minimumScale maximumScale userScalable viewportFit interactiveWidget'),
  alternates: words('canonical languages media types'),
  icons: words('icon shortcut apple other url type sizes color rel media fetchPriority'),
  verification: words('google yahoo yandex me other'),
  appleWebApp: words('capable title startupImage statusBarStyle'),
  formatDetection: words('telephone date address email url'),
  facebook: words('appId admins'),
  pinterest: words('richPin'),
  itunes: words('appId appArgument'),
  appLinks: words('ios iphone ipad android windows_phone windows windows_universal web'),
  pagination: words('previous next'),
}
/** Fields of each kind of og:type: the part before the dot, then [field, name of the tag]. */
const kinds = {
  article: 'publishedTime:published_time modifiedTime:modified_time expirationTime:expiration_time authors:author section:section tags:tag',
  book: 'isbn:isbn releaseDate:release_date authors:author tags:tag',
  profile: 'firstName:first_name lastName:last_name username:username gender:gender',
  music: 'duration:duration albums:album musicians:musician songs:song creators:creator releaseDate:release_date',
  video: 'actors:actor directors:director writers:writer duration:duration releaseDate:release_date tags:tag series:series',
}
const pairs = (text) => words(text).map((item) => item.split(':'))
const robotRules = words('noarchive nosnippet noimageindex nocache notranslate indexifembedded nositelinkssearchbox unavailable_after max-video-preview max-image-preview max-snippet')
export function robotsText(robots) {
  if (robots == null || typeof robots === 'string') return robots
  const yes = (key) => (robots[key] === undefined ? [] : [(robots[key] ? '' : 'no') + key])
  const rules = robotRules.filter((key) => robots[key] !== undefined && robots[key] !== false)
  return [...yes('index'), ...yes('follow'), ...rules.map((key) => (robots[key] === true ? key : key + ':' + robots[key]))].join(',') || undefined
}
/** The template of a title is for what is inside its folder. It takes one title for each level, from outside to inside. */
export function titleText(levels) {
  let text
  let template
  for (const title of levels) {
    if (title == null) continue
    const own = typeof title === 'object' ? title : { default: title }
    text = own.absolute ?? (own.default == null ? text : template ? template.replaceAll('%s', () => own.default) : own.default)
    template = own.template
  }
  return text
}
const validAttr = (key) => /^[a-z][a-z0-9-]*$/i.test(key) && !/^on/i.test(key)
export function headTags(m, { url, title, og, twitter, images, card }) {
  const tags = []
  const text = (value) => (value instanceof Date ? value.toISOString() : String(value))
  const meta = (key, value, attr = 'name') => {
    for (const item of list(value)) if (item !== '') tags.push('<meta data-tx-head ' + attr + '="' + e(key) + '" content="' + e(text(item)) + '">')
  }
  const property = (key, value) => meta(key, value, 'property')
  const link = (rel, href, more = {}) => {
    const extra = Object.entries(more).map(([key, value]) => (value == null || !validAttr(key) ? '' : ' ' + key + '="' + e(String(value)) + '"'))
    tags.push('<link data-tx-head rel="' + e(rel) + '"' + extra.join('') + ' href="' + e(url(href)) + '">')
  }
  /** An address of the site may be local. Any other text stays as it is. */
  const place = (value) => (value instanceof URL || (typeof value === 'string' && value.startsWith('/')) ? url(value) : value)

  meta('application-name', m.applicationName)
  for (const { name, url: href } of list(m.authors)) {
    if (href) link('author', href)
    meta('author', name)
  }
  for (const key of ['generator', 'referrer', 'creator', 'publisher', 'abstract', 'category', 'classification']) meta(key, m[key])
  if (m.robots && typeof m.robots === 'object') meta('googlebot', robotsText(m.robots.googleBot))
  for (const { rel, href, ...more } of list(m.links)) link(rel, href, Object.fromEntries(Object.entries(more).filter(([, value]) => value !== false).map(([key, value]) => [attributes[key] ?? key, value === true ? '' : value])))
  for (const rel of ['archives', 'assets', 'bookmarks']) for (const href of list(m[rel])) link(rel, href)
  if (m.pagination?.previous) link('prev', m.pagination.previous)
  if (m.pagination?.next) link('next', m.pagination.next)
  for (const [group, name] of [['languages', 'hreflang'], ['media', 'media'], ['types', 'type']])
    for (const [key, value] of Object.entries(m.alternates?.[group] ?? {}))
      for (const item of list(value)) {
        const { url: href, title: label } = typeof item === 'string' || item instanceof URL ? { url: item } : item
        link('alternate', href, { [name]: key, title: label })
      }
  if (m.itunes) meta('apple-itunes-app', 'app-id=' + m.itunes.appId + (m.itunes.appArgument ? ', app-argument=' + url(m.itunes.appArgument) : ''))
  property('fb:app_id', m.facebook?.appId)
  property('fb:admins', m.facebook?.admins)
  property('pinterest-rich-pin', m.pinterest?.richPin)
  meta('format-detection', known.formatDetection.filter((key) => m.formatDetection?.[key] === false).map((key) => key + '=no').join(', '))
  const { other: codes, ...sites } = m.verification ?? {}
  const names = { google: 'google-site-verification', yahoo: 'y_key', yandex: 'yandex-verification', me: 'me' }
  for (const [key, value] of Object.entries(sites)) meta(names[key] ?? key, value)
  for (const [key, value] of Object.entries(codes ?? {})) meta(key, value)
  if (m.appleWebApp) {
    const { capable = true, title: label, startupImage, statusBarStyle = m.appleWebApp === true ? undefined : 'default' } = m.appleWebApp
    if (capable) meta('mobile-web-app-capable', 'yes')
    meta('apple-mobile-web-app-title', label)
    for (const image of list(startupImage)) link('apple-touch-startup-image', image.url ?? image, { media: image.media })
    meta('apple-mobile-web-app-status-bar-style', statusBarStyle)
  }

  /** An address with details, which come after it. */
  const media = (key, value, write, { url: href, secureUrl, ...rest } = typeof value === 'string' || value instanceof URL ? { url: value } : value) => {
    if (href) write(key, url(href))
    if (secureUrl) write(key + ':secure_url', url(secureUrl))
    for (const [name, item] of Object.entries(rest)) write(key + ':' + name, item)
  }
  for (const [key, value] of [
    ['determiner', og.determiner],
    ['title', title],
    ['description', og.description ?? m.description],
    ['type', og.type ?? 'website'],
    ['url', og.url],
    ['locale', og.locale],
    ['locale:alternate', og.alternateLocale],
    ['site_name', og.siteName],
    ['country_name', og.countryName],
    ['ttl', og.ttl],
    ['email', og.emails],
    ['phone_number', og.phoneNumbers],
    ['fax_number', og.faxNumbers],
  ])
    property('og:' + key, value)
  for (const image of images) media('og:image', image, property)
  for (const video of list(og.videos)) media('og:video', video, property)
  for (const audio of list(og.audio)) media('og:audio', audio, property)
  const kind = String(og.type ?? '').split('.')[0]
  for (const [field, name] of Object.hasOwn(kinds, kind) ? pairs(kinds[kind]) : [])
    for (const item of list(og[field]))
      if (item && typeof item === 'object' && 'url' in item) media(kind + ':' + name, item, property)
      else property(kind + ':' + name, place(item))

  if (card) {
    meta('twitter:card', card)
    for (const [key, value] of Object.entries({ site: twitter.site, 'site:id': twitter.siteId, creator: twitter.creator, 'creator:id': twitter.creatorId, title: twitter.title, description: twitter.description }))
      meta('twitter:' + key, value)
    for (const image of list(twitter.images ?? twitter.image)) media('twitter:image', image, meta)
    for (const { playerUrl, streamUrl, width, height } of list(twitter.players)) {
      meta('twitter:player', url(playerUrl))
      if (streamUrl) meta('twitter:player:stream', url(streamUrl))
      meta('twitter:player:width', width)
      meta('twitter:player:height', height)
    }
    for (const system of twitter.app ? ['iphone', 'ipad', 'googleplay'] : []) {
      if (twitter.app.id?.[system] == null) continue
      meta('twitter:app:name:' + system, twitter.app.name)
      meta('twitter:app:id:' + system, twitter.app.id[system])
      meta('twitter:app:url:' + system, twitter.app.url?.[system])
    }
  }
  for (const [system, value] of Object.entries(m.appLinks ?? {}))
    for (const item of list(value)) for (const [key, own] of Object.entries(item)) property('al:' + system + ':' + key, own)
  for (const [key, value] of Object.entries(m.other ?? {})) meta(key, value)
  return tags
}
