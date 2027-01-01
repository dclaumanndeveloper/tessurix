// i18n of _routes.server.ts: one address for each language, and the choice of the first one.
import { basePath, pageUrl } from './base.mjs'
import { matchLocale } from './locales.mjs'
import { translatePath } from '../dist/runtime.js'

const keys = ['locales', 'defaultLocale', 'prefix', 'prefixes', 'param', 'detect', 'cookie', 'domains', 'pathnames']
// The server answers them by itself.
const reserved = (path) => /^\/(_tessurix|_actions|_vercel|api|auth|\.well-known)(\/|$)/.test(path)
const isFile = (path) => /\.[^/]*$/.test(path)
/** i18n, checked. What the pages need is in shared, which the build writes in the bundles. */
export function readLocales(value) {
  if (value === undefined) return
  if (!value || typeof value !== 'object') throw Error('i18n needs locales and defaultLocale')
  const extra = Object.keys(value).find((key) => !keys.includes(key))
  if (extra) throw Error('Unknown key in i18n: ' + extra)
  const { locales, defaultLocale, prefix = 'as-needed', prefixes, param = 'locale', detect = true, cookie = 'locale', domains = [], pathnames } = value
  if (!Array.isArray(locales) || !locales.length || locales.some((locale) => typeof locale !== 'string' || !/^[\w-]+$/.test(locale))) throw Error('i18n.locales needs names such as pt-BR')
  if (new Set(locales.map((locale) => locale.toLowerCase())).size !== locales.length) throw Error('Duplicate name in i18n.locales')
  if (!locales.includes(defaultLocale)) throw Error('i18n.defaultLocale needs to be in locales')
  if (!['as-needed', 'always', 'never'].includes(prefix)) throw Error("i18n.prefix needs 'as-needed', 'always' or 'never'")
  if (!/^\w+$/.test(param)) throw Error('Invalid i18n.param')
  if (typeof detect !== 'boolean') throw Error('i18n.detect needs true or false')
  if (cookie !== false && !/^[\w-]+$/.test(cookie)) throw Error('i18n.cookie needs a name, or false')
  const homes = {}
  for (const { domain, defaultLocale: own, locales: more = [], http = false } of domains) {
    if (typeof domain !== 'string' || !/^[a-z\d.-]+(:\d+)?$/.test(domain)) throw Error('i18n.domains needs hosts such as example.com: ' + domain)
    const origin = (http ? 'http://' : 'https://') + domain
    for (const locale of [own, ...more]) {
      if (!locales.includes(locale)) throw Error(locale + ', of ' + domain + ', is not in i18n.locales')
      if (homes[locale]) throw Error(locale + ' is in two domains of i18n')
      homes[locale] = [origin, prefix === 'never' || (prefix === 'as-needed' && locale === own)]
    }
  }
  if (domains.length && locales.some((locale) => !homes[locale])) throw Error('Each language of i18n needs a domain: ' + locales.find((locale) => !homes[locale]))
  const shared = { locales, defaultLocale, prefix, prefixes: readPrefixes(prefixes, locales), param, detect, homes: domains.length ? homes : undefined, pathnames: readPathnames(pathnames, locales) }
  return { ...shared, cookie, shared: JSON.stringify(shared) }
}
/** { 'pt-BR': '/br' }. Only the ones that are not the name of the language. */
function readPrefixes(value, locales) {
  const own = Object.entries(value ?? {}).filter(([locale, path]) => path !== '/' + locale)
  const seen = new Set()
  for (const [locale, path] of own) {
    if (!locales.includes(locale)) throw Error(locale + ', of i18n.prefixes, is not in i18n.locales')
    if (typeof path !== 'string' || !/^(\/[\w-]+)+$/.test(path) || reserved(path)) throw Error('i18n.prefixes needs addresses such as /br: ' + path)
    // /en always means the language en.
    if (seen.has(path.toLowerCase()) || locales.some((other) => other.toLowerCase() === path.split('/')[1].toLowerCase())) throw Error(path + ', of i18n.prefixes, is the address of another language')
    seen.add(path.toLowerCase())
  }
  return own.length ? Object.fromEntries(own) : undefined
}
const namesIn = (path) => [...path.matchAll(/\[+(?:\.\.\.)?[\w-]+\]+/g)].map(([part]) => part).sort().join()
/** As a list, with the most specific addresses first. */
function readPathnames(value, locales) {
  if (value === undefined) return
  const list = Object.entries(value).map(([inner, outer]) => {
    const own = typeof outer === 'string' ? Object.fromEntries(locales.map((locale) => [locale, outer])) : outer
    for (const [locale, path] of [['', inner], ...Object.entries(own ?? {})]) {
      if (typeof path !== 'string' || !/^\/(?!\/)[^?#\s\\]*$/.test(path) || /.\/$/.test(path)) throw Error('i18n.pathnames needs addresses such as /about: ' + path)
      if (locale && !locales.includes(locale)) throw Error(locale + ', of i18n.pathnames, is not in i18n.locales')
      if (namesIn(path) !== namesIn(inner)) throw Error('i18n.pathnames needs the same parameters in ' + inner + ' and ' + path)
    }
    // What does not change is not sent to the browser, but it still answers before a pattern such as /[slug].
    return [inner, Object.fromEntries(Object.entries(own).filter(([, path]) => path !== inner))]
  })
  const rank = (part = '') => (part.startsWith('[[') ? 3 : part.startsWith('[...') ? 2 : part.startsWith('[') ? 1 : 0)
  return list.sort(([a], [b]) => {
    const [x, y] = [a.split('/'), b.split('/')]
    for (let i = 0; i < Math.max(x.length, y.length); i++) if (rank(x[i]) !== rank(y[i])) return rank(x[i]) - rank(y[i])
    return y.length - x.length
  })
}
const outside = (i18n, locale, rest) => translatePath(i18n.pathnames, rest, locale) ?? rest
let current
export const firstLocale = () => current?.defaultLocale
/** Address of a page as the visitor sees it: /en/about is /about when en is the default language. */
export const shown = (path) => shownPath(current, path)
/** site, with the languages of i18n. Also sets the ones of shown(). */
export function siteOf({ site, i18n }) {
  const own = (current = readLocales(i18n))
  return own ? { ...site, locales: own.locales, defaultLocale: own.defaultLocale, i18n: own } : site
}
/** The language in the address and the rest of it. */
export function splitLocale(i18n, path) {
  const low = i18n.prefixes && path.toLowerCase() + '/'
  const [named] = low ? Object.entries(i18n.prefixes).filter(([, start]) => low.startsWith(start.toLowerCase() + '/')).sort(([, a], [, b]) => b.length - a.length) : []
  if (named) return { locale: named[0], exact: path.startsWith(named[1]), rest: path.slice(named[1].length) || '/' }
  const [, first] = path.split('/', 2)
  const locale = first && i18n.locales.find((item) => item.toLowerCase() === first.toLowerCase())
  return locale ? { locale, exact: locale === first && !i18n.prefixes?.[locale], rest: path.slice(first.length + 1) || '/' } : { rest: path }
}
/** The route: the folder [locale] receives the name of the language. */
const join = (locale, rest) => '/' + locale + (rest === '/' ? '' : rest)
/** The address, which may have another prefix. */
const written = (i18n, locale, rest) => (i18n.prefixes?.[locale] ?? '/' + locale) + (rest === '/' ? '' : rest)
/** The address that visitors use for a page of [locale]. */
export function shownPath(i18n, path) {
  if (!i18n) return path
  const { locale, rest } = splitLocale(i18n, path)
  if (!locale) return path
  const own = outside(i18n, locale, rest)
  return isBare(i18n, locale) ? own : written(i18n, locale, own)
}
const isBare = (i18n, locale) => (i18n.homes ? i18n.homes[locale][1] : i18n.prefix === 'never' || (i18n.prefix === 'as-needed' && locale === i18n.defaultLocale))
/** Paths of the configuration, such as protectedPaths, are the same in every language. */
export const withoutLocale = (i18n, path) => (i18n ? splitLocale(i18n, path).rest : path)
/** Parameters of the pages made in the build. What does not name a language is made in all of them. */
export async function staticParams({ page, heads = [], segments, site }) {
  const makers = [...heads, page].filter((part) => part.generateStaticParams)
  const i18n = site?.i18n
  const languages = i18n && segments[0] === ':' + i18n.param
  const names = segments.filter((part) => part.startsWith(':')).map((part) => part.replace(/^:[?*]*/, ''))
  const needed = names.filter((name) => !segments.some((part) => part.startsWith(':?') && part.endsWith(name)))
  if (!makers.length && !languages) return
  // Each layout receives the parameters of the ones around it, and the page the ones of its layouts.
  let list = [{}]
  for (const part of makers) {
    const next = []
    for (const params of list) for (const own of (await part.generateStaticParams({ params })) ?? []) next.push({ ...params, ...own })
    list = next
  }
  if (languages) list = list.flatMap((params) => (params[i18n.param] === undefined ? i18n.locales.map((locale) => ({ ...params, [i18n.param]: locale })) : [params]))
  // The layouts do not know the other parameters.
  if (!page.generateStaticParams && list.some((params) => needed.some((name) => params[name] === undefined))) return
  if (makers.length < 2) return list
  return [...new Map(list.map((params) => [JSON.stringify(names.map((name) => params[name])), params])).values()]
}
/** Origin of the site in this language. */
export const originOf = (site, locale) => site.i18n?.homes?.[locale]?.[0] ?? site.origin

/** kindOf(path, inside): 'fixed', 'dynamic' or undefined, only for routes inside or outside of [locale]. */
export function localeRouter(i18n, kindOf) {
  if (!i18n) return
  const { homes, detect, cookie, defaultLocale } = i18n
  const always = i18n.prefix === 'always'
  const never = i18n.prefix === 'never'
  /** The route of an address without the language. */
  const pathOf = (locale, rest) => {
    const own = kindOf(rest, false)
    const path = join(locale, rest)
    return own === 'fixed' || reserved(rest) || ((own || isFile(rest)) && !kindOf(path, true)) ? rest : path
  }
  /** Domain of the list that the request asked for, and its first language. */
  function hostOf(req) {
    const found = homes && Object.entries(homes).filter(([, [origin]]) => new URL(origin).host === req.headers.host)
    if (!found?.length) return { first: defaultLocale }
    return { host: found[0][1][0], first: found[0][0] }
  }
  const stored = (req) => {
    const value = cookie && req.headers.cookie?.split(/;\s*/).find((item) => item.startsWith(cookie + '='))?.slice(cookie.length + 1)
    return i18n.locales.find((locale) => locale === value)
  }
  /** The language of a visitor whose address does not say it. */
  function chosen(req) {
    const { host, first } = hostOf(req)
    if (!never || !detect) return first
    const own = host ? i18n.locales.filter((locale) => homes[locale][0] === host) : i18n.locales
    const last = stored(req)
    return own.includes(last) ? last : matchLocale(req.headers['accept-language'], own, first)
  }
  const remember = (locale, secure) => cookie && cookie + '=' + locale + '; Path=' + (basePath() || '/') + '; Max-Age=31536000; SameSite=Lax' + (secure ? '; Secure' : '')
  /** The folder of an address of these languages. */
  const enter = (rest, locales) => {
    if (!i18n.pathnames) return rest
    for (const locale of locales) {
      const own = translatePath(i18n.pathnames, rest, locale, true)
      if (own !== undefined) return own
    }
    return rest
  }
  /** The route of an address, without a redirect. */
  function find(path, req) {
    const { locale, rest: seen } = splitLocale(i18n, path)
    // revalidatePath() receives the folder, and a preview the address.
    const rest = translatePath(i18n.pathnames, seen, locale ?? defaultLocale) === undefined ? enter(seen, [locale ?? defaultLocale]) : seen
    return locale ? join(locale, rest) : pathOf(req ? chosen(req) : defaultLocale, rest)
  }
  /** The routes that an address may open: one for each language when it does not say which. */
  const every = (path) => [...new Set(never && !splitLocale(i18n, path).locale ? i18n.locales.map((locale) => pathOf(locale, enter(path, [locale, ...i18n.locales]))) : [find(path)])]
  return {
    find,
    every,
    /** Language of the page that made the request, such as for an action. */
    of(req) {
      const from = URL.canParse(req.headers.referer ?? '') ? new URL(req.headers.referer) : undefined
      if (never) return chosen(req)
      const { host, first } = hostOf(req)
      if (from?.host === req.headers.host) return splitLocale(i18n, from.pathname.slice(basePath().length) || '/').locale ?? first
      // Without a page, such as after a sign-in in another site, the last choice of the visitor. A domain has its own language.
      return (host ? undefined : stored(req)) ?? first
    },
    pathOf,
    known: (locale, rest) => {
      const path = pathOf(locale ?? defaultLocale, rest)
      return kindOf(path, path !== rest)
    },
    /** What the server does with an address: { moved, cookie, rest }, or { path, locale, rest }. */
    read(path, search, req, secure) {
      const safeLocal = (value) => {
        if (!/^\/(?![/\\])/.test(value) || value.includes('\\')) return false
        try {
          const decoded = decodeURIComponent(value)
          return /^\/(?![/\\])/.test(decoded) && !decoded.includes('\\')
        } catch {
          return false
        }
      }
      const plain = ['GET', 'HEAD'].includes(req.method)
      const { locale: named, exact, rest: seen } = splitLocale(i18n, path)
      if (!safeLocal(seen)) return { path, rest: seen }
      const { host } = hostOf(req)
      const first = chosen(req)
      const rest = enter(seen, named ? [named] : [first, ...i18n.locales])
      const right = (locale) => outside(i18n, locale, rest) === seen
      const bare = (locale) => (host ? homes[locale][1] : never || (!always && locale === defaultLocale))
      const go = (locale, status = 307) => {
        const origin = host && homes[locale][0] !== host ? homes[locale][0] : ''
        const own = outside(i18n, locale, rest)
        // Without a prefix, another domain would not know the language that this address asked for.
        const local = (bare(locale) && !(never && origin) ? own : written(i18n, locale, own)) + (search ? '?' + search : '')
        if (!origin && !safeLocal(local)) return { path, rest }
        return { moved: { status, location: origin ? origin + pageUrl(local) : local }, locale, rest }
      }
      if (named) {
        if (plain && (bare(named) || (host && homes[named][0] !== host))) {
          // Who opens /en asked for this language, so the next visit to / keeps it. Preparing a link asks for nothing.
          const ahead = req.headers['x-tessurix-prefetch'] || /prefetch/.test(req.headers['sec-purpose'] ?? '')
          return { ...go(named), cookie: (never || rest === '/') && detect && !ahead ? remember(named, secure) : undefined }
        }
        // A page outside of [locale], which a link wrote with the language.
        if (plain && safeLocal(rest) && !reserved(rest) && !isFile(rest) && pathOf(named, rest) === rest) return { moved: { status: 307, location: rest + (search ? '?' + search : '') }, locale: named, rest }
        return plain && !(exact && right(named)) ? go(named, 308) : { path: join(named, rest), locale: named, rest }
      }
      if (pathOf(first, rest) === rest) return { path, rest }
      // Outside of the list, such as in a preview, the pages still have the links of their domains.
      const from = homes && !host && URL.canParse(req.headers.referer ?? '') ? new URL(req.headers.referer) : undefined
      const before = from?.host === req.headers.host ? splitLocale(i18n, from.pathname.slice(basePath().length) || '/').locale : undefined
      if (before && plain && !bare(before)) return go(before)
      // A click inside the site keeps the language of the page. Only an arrival chooses one.
      const arrives = detect && plain && req.headers['sec-fetch-site'] !== 'same-origin'
      const varies = detect && (rest === '/' || always || never)
      const locale = arrives && varies && !never ? (stored(req) ?? matchLocale(req.headers['accept-language'], i18n.locales, first)) : first
      if (plain && !(locale === first && bare(first) && right(first))) return go(locale)
      return { path: join(locale, rest), locale, rest, varies }
    },
    /** A local address written in a rule, in the language of the visitor. */
    shown(locale, address) {
      const [path] = address.split(/[?#]/, 1)
      if (!locale || !/^\/(?!\/)/.test(path)) return address
      const named = splitLocale(i18n, path)
      // Another language: its address at once. The start page keeps the prefix, which is the choice of the visitor.
      if (named.locale) {
        const kept = homes || named.rest === '/' || (never && named.locale !== locale)
        return (kept ? written(i18n, named.locale, named.rest) : shownPath(i18n, path)) + address.slice(path.length)
      }
      if (pathOf(locale, path) === path) return address
      return shownPath(i18n, join(locale, path)) + address.slice(path.length)
    },
  }
}
