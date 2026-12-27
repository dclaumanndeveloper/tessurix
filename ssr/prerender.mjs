// tessurix build --build-mode generate: makes the pages of a build that only compiled. The code of the project is not compiled again.
import { readFile, writeFile } from 'node:fs/promises'
import { setAssets, setBase, setCrossOrigin, setSlash } from './base.mjs'
import { setLives } from './data.mjs'
import { loadFonts } from './fonts.mjs'
import { setActionKeys } from './form-actions.mjs'
import { siteOf, withoutLocale } from './i18n.mjs'
import { installIntl } from './intl.mjs'
import { canonicalPath } from './patterns.mjs'
import { generateAnswers, generateStatic } from './routes.mjs'
import { pathMatcher } from './rules.mjs'

const json = async (name) => JSON.parse(await readFile('.tessurix/' + name, 'utf8'))
const module = async (kind) => {
  const route = routes.find((item) => item.kind === kind)
  return route && (await import('../.tessurix/' + route.id + '.mjs')).page
}
const { routes, assets } = await json('compiled.json')
const config = (await module('config')) ?? {}
const site = siteOf(config) ?? {}
setBase(config.basePath)
setSlash(config.trailingSlash)
setAssets(config.assetPrefix)
setCrossOrigin(config.crossOrigin)
setLives(config.cacheLife)
setActionKeys(process.env.TESSURIX_ACTION_KEY, await readFile('.tessurix/draft', 'utf8'))
await loadFonts()
if (routes.some(({ kind }) => kind === 'intl')) installIntl(() => module('intl').then((page) => ({ page })))
const matcher = (await module('middleware'))?.matcher
const guarded = routes.some(({ kind }) => kind === 'middleware') ? pathMatcher(matcher).covers : () => false
const isProtected = (path) =>
  [path, withoutLocale(site.i18n, path)].some((own) => (config.protectedPaths ?? []).some((p) => canonicalPath(own) === p || canonicalPath(own).startsWith(p + '/')))
const closed = Object.assign((path) => isProtected(path) || guarded(path) || guarded(withoutLocale(site.i18n, path)), { protected: isProtected })
for (const route of routes) {
  if (!route.later) continue
  delete route.later
  if (route.kind === 'api') await generateAnswers(route, site, closed.protected, config)
  else {
    await generateStatic(route, site, closed, config)
    for (const hash of Object.values(route.og ?? {}).flatMap((images) => Object.values(images))) assets['/_tessurix/og/' + hash + '.png'] = { type: 'image/png', hash }
  }
}
await writeFile('.tessurix/assets.json', JSON.stringify(assets))
await writeFile('.tessurix/routes.json', JSON.stringify(routes, null, 2))
// A page may leave a connection open, such as the one of a database.
setTimeout(() => process.exit(), 2000).unref()
