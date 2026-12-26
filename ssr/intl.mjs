// src/pages/_intl.server.ts: the texts of each page, read before it is drawn, so the components do not wait.
import { memoryOf, oneRender } from './fetch.mjs'
import { firstLocale } from './i18n.mjs'
import { requests } from './request.mjs'

const slot = Symbol.for('tessurix.intl')
let source
/** read: gives the module. It runs only when a page or a function needs a text. */
export function installIntl(read) {
  source = read
  globalThis[slot] = read && { now: () => memoryOf()?.intl.page, load }
}
/** Languages of the handlers and actions, one for each request. */
const answers = new WeakMap()
const placeOf = () => {
  const memory = memoryOf()
  if (memory) return memory.intl.all
  const request = requests.get()
  if (!request) return new Map()
  if (!answers.has(request)) answers.set(request, new Map())
  return answers.get(request)
}
async function read(locale) {
  const { page } = await source()
  if (typeof page.default !== 'function') throw Error('_intl.server.ts needs export default defineIntl(…)')
  const config = await page.default({ locale, requestLocale: Promise.resolve(locale) })
  if (typeof config?.locale !== 'string') throw Error('_intl.server.ts needs to return locale')
  // An invalid name fails here, and not in the middle of a text.
  Intl.getCanonicalLocales(config.locale)
  return config
}
function load(asked) {
  const memory = memoryOf()
  if (asked === undefined && !memory && requests.get()?.place === 'cache') throw Error('cache() is the same in every language: pass the locale as an argument, and then getTranslations({ locale })')
  if (asked === undefined && memory?.intl.page) return Promise.resolve(memory.intl.page)
  const locale = asked ?? memory?.intl.locale ?? (requests.get()?.locale || firstLocale())
  const all = placeOf()
  if (!all.has(locale)) all.set(locale, read(locale))
  return all.get(locale)
}
/** The language that the address says, as it is written in i18n. */
function localeIn({ site }, { params = {} }) {
  if (site?.i18n) return params[site.i18n.param] ?? site.defaultLocale
  const free = site?.localeParam && params[site.localeParam]
  return typeof free === 'string' ? free : undefined
}
/** Reads the texts of a page. Without a language in the address, the one of the file is also the one of the document. */
export async function prepareIntl(route, props) {
  const intl = source && memoryOf()?.intl
  if (!intl) return
  const locale = localeIn(route, props)
  if (!intl.page || intl.locale !== locale) {
    intl.locale = locale
    if (!intl.all.has(locale)) intl.all.set(locale, read(locale))
    intl.page = await intl.all.get(locale)
  }
  if (locale === undefined) props.locale = intl.page.locale
}
/** The texts of a page that is drawn more than once, for oneRender(). */
export const textsOf = async (route, props) => {
  const intl = { all: new Map() }
  await oneRender(() => prepareIntl(route, props), intl)
  return intl
}
/** Language of the document when the address has none. */
export const intlLocale = () => {
  const intl = source && memoryOf()?.intl
  return intl && intl.locale === undefined ? intl.page?.locale : undefined
}
