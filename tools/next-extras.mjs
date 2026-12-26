// Packages of Next.js projects whose work Tessurix does by itself: the service worker, the map of the site and the client of Apollo for each request.
import { existsSync, readFileSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { ts, walk } from './next-source.mjs'

const sourceOf = (path) => ts.createSourceFile(path, readFileSync(path, 'utf8'), ts.ScriptTarget.Latest, true, /\.[jt]sx$/.test(path) ? ts.ScriptKind.TSX : ts.ScriptKind.TS)
const valueOf = (object, name) => object.properties.find((prop) => prop.name?.getText().replace(/['"]/g, '') === name)?.initializer
/** The first object that has this property, with the texts of its lists. */
function objectWith(source, test) {
  let found
  walk(source, (node) => {
    if (!found && ts.isObjectLiteralExpression(node) && test(node)) found = node
  })
  return found
}
const quote = (text) => "'" + text.replaceAll('\\', '\\\\').replaceAll("'", "\\'") + "'"

/** The worker of Serwist or of next-pwa: { src, register, precache, route }. src is undefined when the package writes the worker. */
export function workerOf(base, routes) {
  const config = ['ts', 'mts', 'js', 'mjs', 'cjs'].map((ext) => join(base, 'next.config.' + ext)).find((path) => existsSync(path))
  const text = config ? readFileSync(config, 'utf8') : ''
  const route = routes.find(({ kind, file }) => kind === 'route' && /\bcreateSerwistRoute\(/.test(file.text))
  const pwa = /['"](@ducanh2912\/)?next-pwa['"]/.test(text)
  const source = route ? route.file.source : /@serwist\/next/.test(text) || pwa ? sourceOf(config) : undefined
  if (!source) return
  const options = objectWith(source, (node) => valueOf(node, 'swSrc') ?? (pwa && valueOf(node, 'dest')))
  if (!options && !pwa) return
  const from = options && valueOf(options, 'swSrc')
  const src = from && ts.isStringLiteralLike(from) ? [resolve(base, from.text)].find((path) => existsSync(path)) : undefined
  const list = options && valueOf(options, 'additionalPrecacheEntries')
  const precache = []
  if (list) walk(list, (node) => {
    const item = ts.isPropertyAssignment(node) && node.name.getText() === 'url' ? node.initializer : ts.isArrayLiteralExpression(node.parent) ? node : undefined
    if (item && ts.isStringLiteralLike(item) && item.text.startsWith('/')) precache.push(item.text)
  })
  const fallback = options && objectWith(options, (node) => valueOf(node, 'document'))
  const page = fallback && valueOf(fallback, 'document')
  const offline = page && ts.isStringLiteralLike(page) ? page.text : undefined
  if (offline) precache.push(offline)
  // The provider of Serwist registers the worker.
  const register = !route && !/\bregister:\s*false\b/.test(options?.getText() ?? '')
  return { src, register, precache: [...new Set(precache)], offline, route: route?.file, pwa: pwa && !src }
}
/** What next-pwa would write: the pages from the network, the files from the cache. */
export const ownWorker = (offline) => `/// <reference lib="webworker" />
declare const self: ServiceWorkerGlobalScope & { __SW_MANIFEST: { url: string; revision: string | null }[] }

// Os arquivos deste build e as páginas de serviceWorker.precache, em _routes.server.ts.
const files = self.__SW_MANIFEST
const name = 'site-' + files.reduce((sum, { url, revision }) => [...(url + revision)].reduce((n, letter) => (n * 31 + letter.charCodeAt(0)) >>> 0, sum), 7)

self.addEventListener('install', (event) => {
  event.waitUntil(caches.open(name).then((cache) => cache.addAll(files.map(({ url }) => url))).then(() => self.skipWaiting()))
})
self.addEventListener('activate', (event) => {
  event.waitUntil(caches.keys().then((keys) => Promise.all(keys.filter((key) => key !== name).map((key) => caches.delete(key)))).then(() => self.clients.claim()))
})
self.addEventListener('fetch', (event) => {
  const { request } = event
  if (request.method !== 'GET' || new URL(request.url).origin !== location.origin) return
  if (request.mode === 'navigate') event.respondWith(fetch(request).catch(async () => ${offline ? `(await caches.match(${quote(offline)})) ?? ` : ''}Response.error()))
  else event.respondWith(caches.match(request).then((saved) => saved ?? fetch(request)))
})
export {}
`
/** serviceWorker of _routes.server.ts. */
export function workerText({ register, precache }) {
  const parts = [...(register ? [] : ['register: false']), ...(precache.length ? [`precache: [${precache.map(quote).join(', ')}]`] : [])]
  return parts.length ? `export const serviceWorker = { ${parts.join(', ')} }\n` : ''
}

/** next-sitemap.config: the address of the site and the pages that stay out of the map. */
export function sitemapOf(base) {
  const path = ['js', 'cjs', 'mjs', 'ts'].map((ext) => join(base, 'next-sitemap.config.' + ext)).find((file) => existsSync(file))
  if (!path) return
  const options = objectWith(sourceOf(path), (node) => valueOf(node, 'siteUrl'))
  if (!options) return
  const exclude = valueOf(options, 'exclude')
  const paths = exclude && ts.isArrayLiteralExpression(exclude) ? exclude.elements.filter((item) => ts.isStringLiteralLike(item)).map((item) => item.text) : []
  const known = ['siteUrl', 'generateRobotsTxt', 'exclude', 'generateIndexSitemap', 'sitemapSize', 'outDir', 'sourceDir', 'autoLastmod', 'output']
  return {
    name: path.slice(base.length + 1).replaceAll('\\', '/'),
    origin: valueOf(options, 'siteUrl').getText(),
    others: options.properties.map((prop) => prop.name?.getText()).filter((name) => !known.includes(name)),
    /** An address of the site, with * for any text. */
    excluded: (address) => paths.some((text) => new RegExp('^' + text.split('*').map((part) => part.replace(/[.+?^${}()|[\]\\]/g, '\\$&')).join('.*') + '$').test(address)),
  }
}

const integration = /^@apollo\/(client-integration-nextjs|experimental-nextjs-app-support(\/(rsc|ssr))?)$/
/** The client of the server is the common one of Apollo, made once for each request. */
export function apolloImports({ item, server }) {
  if (!server || !integration.test(item.spec)) return
  const list = item.node.importClause?.namedBindings
  if (!list || !ts.isNamedImports(list) || !list.elements.some((el) => el.name.text === 'registerApolloClient')) return
  const rest = list.elements.filter((el) => el.name.text !== 'registerApolloClient').map((el) => el.getText())
  return rest.length ? [`import { ${rest.join(', ')} } from '@apollo/client'`] : []
}
export function apolloRules({ file, edit, runtime, report }) {
  walk(file.source, (node) => {
    if (ts.isJsxElement(node) && node.openingElement.tagName.getText() === 'PreloadQuery' && node.children.some((child) => ts.isJsxExpression(child) && child.expression && (ts.isArrowFunction(child.expression) || ts.isFunctionExpression(child.expression))))
      report(node, 'dados', 'A função dentro de PreloadQuery não recebe queryRef. Use useSuspenseQuery() no componente, no lugar de useReadQuery().')
    if (!ts.isVariableStatement(node)) return
    const [made] = node.declarationList.declarations
    const call = made.initializer
    if (!call || !ts.isCallExpression(call) || call.expression.getText() !== 'registerApolloClient' || !call.arguments[0] || !ts.isObjectBindingPattern(made.name)) return
    const names = Object.fromEntries(made.name.elements.map((el) => [(el.propertyName ?? el.name).getText(), el.name.getText()]))
    const [make] = call.arguments
    const out = ts.getModifiers(node)?.length ? 'export ' : ''
    const client = names.getClient ?? 'getClient'
    runtime.add('remember')
    edit.add(node.getStart(), make.getStart(), (names.getClient ? out : '') + `const ${client} = remember(`)
    let after = ')'
    if (names.query) after += `\ntype Query = Awaited<ReturnType<typeof ${client}>>['query']\n${out}const ${names.query} = (async (options: Parameters<Query>[0]) => (await ${client}()).query(options)) as Query`
    if (names.PreloadQuery) {
      runtime.add('type Child')
      runtime.add('Fragment')
      after += `\n/** A consulta roda quando a região é desenhada. O resultado vai com o HTML. */\n${out}const ${names.PreloadQuery} = ({ children }: { query: unknown; variables?: unknown; children?: Child }) => Fragment({ children })`
    }
    edit.add(make.end, node.end, after)
  })
}
/** The provider of Serwist looks for the worker in the address of its route. */
export function workerRules({ file, edit, worker }) {
  if (!worker?.route) return
  walk(file.source, (node) => {
    if (ts.isJsxAttribute(node) && node.name.getText() === 'swUrl' && node.initializer) edit.replace(node.initializer, '"/sw.js"')
  })
}
/** A file without import or export shares its names with the whole project. */
export const asModule = (text) => (/^\s*(import|export)\b/m.test(text) ? text : text.trimEnd() + '\nexport {}\n')
