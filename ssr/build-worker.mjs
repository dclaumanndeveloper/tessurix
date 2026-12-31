// The service worker of the project, src/pages/_service-worker.ts. It answers in /sw.js and knows the files of this build.
import { createHash } from 'node:crypto'
import { readFile, stat, writeFile } from 'node:fs/promises'
import { build } from 'esbuild'
import { assetPrefix, combinedPath, pageUrl, withBase } from './base.mjs'
import { localPath } from './patterns.mjs'
import { combinedCss, fonts } from './fonts.mjs'

/** serviceWorker of _routes.server.ts: { register, precache }. */
export function workerOptions(given = {}) {
  const { register = true, precache = [], ...rest } = given ?? {}
  const [extra] = Object.keys(rest)
  if (extra) throw Error('serviceWorker does not have the option ' + extra)
  if (typeof register !== 'boolean') throw Error('serviceWorker.register needs true or false')
  if (!Array.isArray(precache) || !precache.every((path) => typeof path === 'string' && path.startsWith('/'))) throw Error("serviceWorker.precache needs a list of paths, such as ['/sem-rede']")
  return { register, precache }
}
const hashOf = (data) => createHash('sha256').update(data).digest('hex').slice(0, 24)
// A larger file only goes to the cache when a page asks for it.
const limit = 2 * 1024 * 1024
/** Files that every visitor may need: { url, revision }. The revision is null when the name changes with the content. */
async function manifest({ precache, scripts, assets, css, code }) {
  const list = []
  // Another origin answers these ones, with its own cache.
  if (!assetPrefix()) {
    for (const [name, text] of scripts) list.push({ url: '/_tessurix/' + name, revision: name === 'navigation.js' ? hashOf(text) : null })
    list.push({ url: '/style.css', revision: hashOf(css) })
    const combined = combinedCss(css)
    if (combined) list.push({ url: combinedPath, revision: hashOf(combined) })
    if (fonts().css) list.push({ url: '/_tessurix/fonts.css', revision: hashOf(fonts().css) })
  }
  for (const [url, { hash }] of Object.entries(assets))
    if (!/^\/(_tessurix\/(img|og)\/|robots\.txt$|sitemap)/.test(url) && (await stat('.tessurix/' + hash + '.asset')).size <= limit) list.push({ url, revision: hash.slice(0, 24) })
  const files = list.map(({ url, revision }) => ({ url: withBase(url), revision }))
  // A page changes with the code, with the files and with its data, which only the build knows.
  const revision = hashOf(JSON.stringify(files) + code)
  return [...files, ...precache.map((path) => ({ url: pageUrl(localPath(path)), revision }))]
}
/** options: the ones of the browser bundles. */
export async function buildWorker({ entry, options, ...rest }) {
  const assets = JSON.parse(await readFile('.tessurix/assets.json', 'utf8'))
  if (assets['/sw.js']) throw Error('Use src/pages/_service-worker.ts ou public/sw.js, não os dois')
  const list = JSON.stringify(await manifest({ assets, ...rest }))
  const { outputFiles } = await build({
    ...options,
    // The names that Serwist and Workbox give to the list.
    define: { ...options.define, 'self.__SW_MANIFEST': list, 'self.__WB_MANIFEST': list },
    entryPoints: [entry],
    bundle: true,
    format: 'iife',
    write: false,
  })
  const data = outputFiles[0].contents
  const hash = createHash('sha256').update(data).digest('hex')
  await writeFile('.tessurix/' + hash + '.asset', data)
  await writeFile('.tessurix/assets.json', JSON.stringify({ ...assets, '/sw.js': { type: 'text/javascript', hash } }))
}
