// tessurix build --adapter: what onBuildComplete() of an adapter for Next.js reads, over the folder of --standalone.
// One function answers every address, so redirects, rewrites and the middleware run inside it, and not in the platform.
import { createHash } from 'node:crypto'
import { existsSync } from 'node:fs'
import { mkdir, readFile, readdir, writeFile } from 'node:fs/promises'
import { join, relative } from 'node:path'

/** Version of Next.js that has this contract. */
const nextVersion = '16.5.3'
const everything = '/[...tessurix]'
/** The function: handler(req, res, { waitUntil }), of Node.js. */
const entry = `// Made by tessurix build --adapter.
import { AsyncLocalStorage } from 'node:async_hooks'
import { finished } from 'node:stream/promises'
process.chdir(import.meta.dirname)
const calls = new AsyncLocalStorage()
globalThis[Symbol.for('tessurix.waitUntil')] = (job) => calls.getStore()?.waitUntil?.(job)
const { server } = await import('./ssr/server.mjs')
const [answer] = server.listeners('request')
export async function handler(req, res, context) {
  await calls.run(context, async () => {
    answer(req, res)
    if (!res.writableFinished) await finished(res).catch(() => {})
  })
}
export default handler
`
const exact = (text) => text.replace(/[.*+?^$()|[\]\\{}/]/g, '\\$&')
function matcher(base, segments) {
  const parts = segments.map((part) => {
    const [mark, mode] = /^:([?*]*)/.exec(part) ?? []
    if (mark === undefined) return '/' + exact(part)
    const one = '/(?<nxtP' + part.slice(mark.length).replace(/\W/g, '') + '>' + (mode.includes('*') ? '.+?' : '[^/]+?') + ')'
    return mode.includes('?') ? '(?:' + one + ')?' : one
  })
  return '^' + exact(base) + parts.join('') + '(?:/)?$'
}
async function filesOf(folder) {
  const found = []
  for (const item of await readdir(folder, { withFileTypes: true, recursive: true })) if (!item.isDirectory()) found.push(join(item.parentPath, item.name))
  return found
}
/** built: the folder of the build. output: the folder of --standalone. pattern: writes the address of a route as in the files. */
export async function nextOutputs({ adapter, built, output, root, id, pattern }) {
  const json = async (name) => JSON.parse(await readFile(join(built, '.tessurix', name + '.json'), 'utf8'))
  const [basePath, assetPrefix, trailingSlash] = await json('base')
  const routes = await json('routes')
  const { functions, options } = await json('vercel')
  const filePath = join(output, 'handler.mjs')
  await writeFile(filePath, entry)
  const assets = {}
  const assetsHashes = {}
  for (const path of await filesOf(output)) {
    const name = relative(root, path).replaceAll('\\', '/')
    assets[name] = path
    assetsHashes[name] = createHash('sha256').update(await readFile(path)).digest('hex')
  }
  const staticFiles = []
  const file = (pathname, filePath, immutableHash) => staticFiles.push({ id: pathname, type: 'STATIC_FILE', pathname: basePath + pathname, filePath, immutableHash })
  const folder = join(output, '.tessurix/static')
  await mkdir(folder, { recursive: true })
  for (const [name, text] of Object.entries(await json('chunks'))) {
    await writeFile(join(folder, name), text)
    file('/_tessurix/' + name, join(folder, name), name.replace(/\.js$/, ''))
  }
  for (const route of routes) if (!route.serverOnly) file('/_tessurix/' + route.asset + '.js', join(output, '.tessurix', route.id + '.js'), route.asset)
  for (const [pathname, { hash }] of Object.entries(await json('assets'))) {
    const path = join(output, '.tessurix', hash + '.asset')
    if (existsSync(path)) file(pathname, path, /^\/(_tessurix\/img\/\w+\/)?_media\//.test(pathname) ? hash : undefined)
  }
  const shown = routes.filter(({ kind }) => kind === 'page' || kind === 'api')
  const outputOf = (type, pathname, own = {}) => {
    const { maxDuration, regions } = { ...options, ...own }
    return {
      id: pathname,
      type,
      pathname: basePath + pathname,
      sourcePage: pathname,
      filePath,
      runtime: 'nodejs',
      assets,
      assetsHashes,
      config: { ...(maxDuration !== undefined && { maxDuration }), ...(regions && { preferredRegion: regions }) },
    }
  }
  const projectDir = root
  let config = { basePath, assetPrefix, trailingSlash, distDir: relative(root, output), output: 'standalone', images: { unoptimized: false }, env: {}, experimental: {} }
  config = (await adapter.modifyConfig?.(config, { phase: 'phase-production-build', nextVersion, projectDir })) ?? config
  return {
    projectDir,
    repoRoot: root,
    distDir: output,
    buildId: id,
    nextVersion,
    config,
    outputs: {
      pages: [],
      pagesApi: [],
      appPages: shown.filter(({ kind }) => kind === 'page').map((route) => outputOf('APP_PAGE', pattern(route.segments), functions[route.id])),
      // Whatever has no route of its own, such as a redirect or the page for an unknown address.
      appRoutes: [...shown.filter(({ kind }) => kind === 'api').map((route) => outputOf('APP_ROUTE', pattern(route.segments), functions[route.id])), outputOf('APP_ROUTE', everything)],
      // The function keeps the stored pages, whose headers change on each visit.
      prerenders: [],
      staticFiles,
    },
    routing: {
      beforeMiddleware: [],
      middlewareMatchers: [],
      beforeFiles: [],
      afterFiles: [],
      // In the order of the server: the most specific one comes first.
      dynamicRoutes: shown
        .filter(({ segments }) => segments.some((part) => part[0] === ':'))
        .map(({ segments }) => ({ source: basePath + pattern(segments), sourceRegex: matcher(basePath, segments), destination: basePath + pattern(segments) })),
      onMatch: [{ sourceRegex: '^' + exact(basePath) + '/_tessurix/(?:[a-f0-9]{24}|chunk-[A-Z0-9]+)\\.js$', headers: { 'cache-control': 'public, max-age=31536000, immutable' } }],
      fallback: [{ source: '/:path*', sourceRegex: '^/.*$', destination: basePath + everything }],
      shouldNormalizeNextData: false,
      rsc: { header: 'rsc', contentTypeHeader: 'text/x-component', varyHeader: 'rsc', didPostponeHeader: 'x-nextjs-postponed', prefetchHeader: 'next-router-prefetch', suffix: '.rsc', prefetchSuffix: '.prefetch.rsc' },
    },
  }
}
