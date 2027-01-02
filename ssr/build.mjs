import { metadataImages } from './build-metadata.mjs'
import { browserLevel, indicator } from './logging.mjs'
import { buildAssets, buildAvif } from './assets.mjs'
import { bundler, within } from './build-cache.mjs'
import { buildShared, eachName, unusedNames } from './build-shared.mjs'
import { spawn } from 'node:child_process'
import { once } from 'node:events'
import { createRequire, isBuiltin } from 'node:module'
import { basename, dirname, join } from 'node:path'
import { createHash, randomBytes } from 'node:crypto'
import { existsSync, readFileSync } from 'node:fs'
import { cp, readFile, realpath } from 'node:fs/promises'
// The browser already uses the version of a package written as modules. The server uses the same one.
const mainFields = ['module', 'main']
const chunks = {}
const sourceMaps = {}
import { build, formatMessages, transform } from 'esbuild'
import { readdir, mkdir, writeFile, appendFile } from 'node:fs/promises'
import { isAbsolute, relative, resolve, sep } from 'node:path'
import { setActionKeys } from './form-actions.mjs'
import { installIntl } from './intl.mjs'
import { generateAnswers, generateStatic } from './routes.mjs'
import { metadataFile, metadataPath } from './metadata-files.mjs'
import { setManifest } from './seo.mjs'

import { parseSegments, isGroup, canonicalPath } from './patterns.mjs'
import { iconSize, imageList, unknownMetadata } from './seo.mjs'
import { siteOf, withoutLocale } from './i18n.mjs'
import { compileRules, pathMatcher } from './rules.mjs'
import { scriptHashes } from './inline.mjs'
import { markBrowser, markServer, withCode, writeServer } from './build-code.mjs'
import { buildWorker, workerOptions } from './build-worker.mjs'
import { besideFiles } from './build-beside.mjs'
import { nestedPackages } from './build-nested.mjs'
import { babelStep, browserTargets, configFiles, postcssSteps } from './build-config.mjs'
import { drawingFile, drawingModule, loaderRunner, sourceOf, stamp } from './build-loaders.mjs'
import { nextNames } from './next-names.mjs'
import { actionsPath, PackageActions } from './build-actions.mjs'
import { assetPrefix, basePath, setAssets, setBase, setCrossOrigin, setSlash, trailingSlash } from './base.mjs'
import { bySegments, intercepted, markPart, shape, slotPart } from './slots.mjs'
import { compileSass, globalSass } from './sass.mjs'
import { placeStyles, placeUrls, withBase } from './build-styles.mjs'
import { imageOf } from './images.mjs'
import { prepareFonts } from './fonts.mjs'
import { mdxComponents, mdxModule } from './mdx.mjs'
import { imageSettings } from './images.mjs'
import { compilerOptions, definitions } from './build-compiler.mjs'
import { reactCompiler } from './react-compiler.mjs'
import { setLives } from './data.mjs'
import { filesOf, publicVariables, checkEnvironment, cssModules, importedImages, importFinder, packagePicture, pictureFile } from './project.mjs'

// Signs the cookie of draftMode() and closes the values of formAction(). A new build ends the drafts that were open.
const secret = randomBytes(32).toString('hex')
setActionKeys(process.env.TESSURIX_ACTION_KEY, secret)
/** The types are checked at the same time. No page runs before they are right. */
const typed = process.env.TESSURIX_TYPES === 'wait' ? new Promise((done) => process.once('message', done)) : undefined
const compileOnly = process.env.TESSURIX_BUILD_MODE === 'compile'
/** Options of the build in the package.json of the project. */
const options = JSON.parse(await readFile('package.json', 'utf8')).tessurix ?? {}
if (options.hashSalt !== undefined && typeof options.hashSalt !== 'string') throw Error('tessurix.hashSalt needs a text')
const salt = (options.hashSalt ?? '') + (process.env.TESSURIX_HASH_SALT ?? '')
// Part of the content of each file, so every name and version changes with it.
const salted = salt ? '/*' + createHash('sha256').update(salt).digest('hex').slice(0, 16) + '*/' : ''
const footer = salted && { footer: { js: salted } }
const compiler = compilerOptions(options.compiler)
const memoized = await reactCompiler(options.reactCompiler)
const loaders = loaderRunner(options.loaders, { root: resolve(process.env.TESSURIX_ROOT ?? '.'), publish: (path) => neighbors.publish(path) })
const root = resolve(process.env.TESSURIX_ROOT ?? '.')
const postcss = await postcssSteps(root)
const babel = await babelStep(root)
const browsers = await browserTargets(root)
const tsconfig = options.typescript?.tsconfigPath && { tsconfig: options.typescript.tsconfigPath }
const islands = new Map()
const routes = []
const packageActions = new PackageActions()
const seen = new Map()
await mkdir('.tessurix', { recursive: true })
// Without TESSURIX_ROOT this is the project itself, and not a copy of it.
if (process.env.TESSURIX_ROOT) await placeStyles('src/style.css', postcss?.before)
// Reads only src/, so it runs while the pages are built.
const require = createRequire(import.meta.url)
const cli = require.resolve('@tailwindcss/cli/package.json')
const tailwind = spawn(
  process.execPath,
  [resolve(dirname(cli), require(cli).bin.tailwindcss), '-i', 'src/style.css', '-o', 'dist/style.css', '--minify'],
  { stdio: 'inherit', windowsHide: true },
)
const styled = once(tailwind, 'close')
styled.catch(() => {})
const analyzing = !!process.env.TESSURIX_ANALYZE
/** The lockfile of the project, or of the repository around it. */
const locks = []
for (let folder = root; ; folder = dirname(folder)) {
  locks.push(...['pnpm-lock.yaml', 'package-lock.json', 'yarn.lock', 'bun.lock', 'bun.lockb', 'pnpm-workspace.yaml'].map((name) => join(folder, name)))
  if (folder === dirname(folder)) break
}
const reuse = await bundler(process.env.TESSURIX_BUILD_CACHE, [...configFiles.map((path) => join(root, path)), ...locks], (await filesOf('src')).sort())
const bundle = (name, options, ...rest) => reuse(name, analyzing ? { ...options, metafile: true } : options, ...rest)
const analysis = analyzing ? new (await import('./build-analysis.mjs')).Analysis() : undefined
// Names that a person can read in the browser, with --no-mangling.
const compact = { target: browsers.target, ...(process.env.TESSURIX_NO_MANGLING ? { minifySyntax: true, minifyWhitespace: true } : { minify: true }) }
let site = {}
let settings = {}
const mdx = JSON.parse(await readFile('package.json', 'utf8')).tessurix?.mdx?.md === true ? /(?<!\.react)\.mdx?$/ : /(?<!\.react)\.mdx$/
let remote = 'undefined'
let transitions = false
let activity = false
let eager = false
let stale = 'null'
let maps = false
let browserLog = 'false'
let corner = JSON.stringify(indicator())
let strict = true
let vercel = {}
const functions = {}
const environment = await publicVariables()
const modules = await cssModules(postcss?.all, browsers.target)
const sheets = await Promise.all((await globalSass()).map(async (path) => placeUrls(await (postcss?.all ?? ((css) => css))(await compileSass(path), path), dirname(path))))
const sassNames = Object.entries(modules.names).filter(([path]) => /\.s[ac]ss$/.test(path))
const sassClasses = sassNames.length > 0 && JSON.stringify(JSON.stringify(sassNames))
const drawings = {}
let guarded = () => false
let protectedPaths = []
const isProtected = (path) =>
  [path, withoutLocale(site.i18n, path)].some((own) => protectedPaths.some((p) => canonicalPath(own) === p || canonicalPath(own).startsWith(p + '/')))
const closed = Object.assign((path) => isProtected(path) || guarded(path) || guarded(withoutLocale(site.i18n, path)), { protected: isProtected })
/** A text page is made in the build, unless it says otherwise or needs a request. */
const exportsName = (name) => new RegExp('\\bexport\\s+(?:(?:async\\s+)?(?:const|function)\\s+' + name + '\\b|\\{[^}]*\\b' + name + '\\b[^}]*\\})')
function pageModule(page, text, segments) {
  if (!text) return `import * as page from '${page}'`
  const fixed = !segments.some((s) => s.startsWith(':')) && !closed('/' + segments.join('/'))
  return `import * as source from '${page}'
       const own=(name)=>Reflect.get(source,name)
       const page={prerender:${fixed}&&!own('stream')&&!own('identity')&&!own('exists')&&!own('staticShell')&&!own('actions'),...source}`
}
/** maxDuration and preferredRegion of the function that answers on Vercel. */
function vercelOptions({ maxDuration, preferredRegion }) {
  if (maxDuration !== undefined && (!Number.isSafeInteger(maxDuration) || maxDuration < 1)) throw Error('maxDuration needs seconds')
  // Both names mean the region of the project.
  const regions = [undefined, 'auto', 'home'].includes(preferredRegion) ? undefined : [preferredRegion].flat()
  if (regions && (!regions.length || regions.some((name) => typeof name !== 'string' || !/^[a-z]{3}\d$/.test(name))))
    throw Error("preferredRegion needs regions such as 'gru1'")
  return { ...(maxDuration && { maxDuration }), ...(regions && { regions }) }
}
/** For how many seconds the browser reuses the pages that it already opened: [dynamic, static]. */
function staleTimes(value) {
  if (value === undefined) return null
  const { dynamic = 0, static: fixed = 300, ...rest } = value ?? {}
  if (Object.keys(rest).length || [dynamic, fixed].some((n) => !Number.isFinite(n) || n < 0))
    throw Error('staleTimes needs seconds, such as { dynamic: 0, static: 300 }')
  return [dynamic, fixed]
}
const files = (await filesOf('src/pages'))
  .filter((f) => !/\.test\.tsx?$/.test(f))
  .sort()
// The compiler only reads TypeScript. The bundles read the JSON and the JavaScript that a program wrote beside it.
for (const path of await filesOf('src'))
  if (/\.(json|[cm]?js)$/.test(path) && existsSync('dist') && !['.ts', '.tsx'].some((end) => existsSync(join('src', path.replace(/\.\w+$/, end))))) await cp(join('src', path), join('dist', path), { recursive: true })
files.sort((a, b) => Number(b.endsWith('.client.tsx')) - Number(a.endsWith('.client.tsx')))
// The configuration and the middleware decide how the pages are built.
const first = ['_intl.server.ts', '_middleware.server.ts', '_routes.server.ts']
files.sort((a, b) => first.indexOf(b) - first.indexOf(a))
const finder = importFinder(options.typescript?.tsconfigPath)
/** Files outside src/ that import.meta.glob found. */
const outside = new Set((existsSync('outside.json') ? JSON.parse(await readFile('outside.json', 'utf8')) : []).map((path) => resolve(path)))
const pictures = await importedImages(finder, [...outside])
// images.widths is known only after _routes.server.ts, which is built first.
let images = files.includes('_routes.server.ts') ? {} : await buildAssets()
/**
 * React comes from one file, loaded once and shared by every island.
 * Each island imports only the names it uses.
 */
const vendor = await reactVendor()
/** Remembers the contexts that the project creates, so they pass from one island to the ones inside its children. */
function withContexts(react) {
  return `if(!${react}.createContext[Symbol.for('tessurix.contexts')]){const plain=${react}.createContext,all=new Set();all.plain=plain;${react}.createContext=Object.assign((value)=>{const context=plain(value);if(all.size<1000)all.add(context);globalThis[Symbol.for('tessurix.context')]=true;return context},{[Symbol.for('tessurix.contexts')]:all})}`
}
/** Outside React Server Components, cache() of React keeps nothing. Here it keeps the result during one render. */
const withCache = (react) => `${react}.cache=run=>(...args)=>{const {once}=globalThis[Symbol.for('tessurix.rendering')]??{};return once?once(run,args):run(...args)};`
async function reactVendor() {
  const modules = ['react', 'react-dom', 'react-dom/client', 'react/jsx-runtime', ...(memoized ? ['react/compiler-runtime'] : [])]
  const local = createRequire(resolve('package.json'))
  let names
  try {
    names = modules.map((path) => Object.keys(local(path)))
  } catch (error) {
    if (error.code === 'MODULE_NOT_FOUND' || error.code === 'ERR_PACKAGE_PATH_NOT_EXPORTED') return
    throw error
  }
  // The build of React that the Profiler measures, with --profile.
  const imported = (path) => JSON.stringify(process.env.TESSURIX_PROFILE && path === 'react-dom/client' ? 'react-dom/profiling' : path)
  const lines = modules.flatMap((path, i) => [
    'import m' + i + ' from ' + imported(path),
    ...(path === 'react' ? [withContexts('m' + i)] : []),
    'export {m' + i + '}',
    ...names[i].map((name) => 'export const m' + i + '_' + name + '=m' + i + '.' + name),
  ])
  const dev = !!process.env.TESSURIX_DEV_ID
  const { outputFiles, metafile } = await bundle('vendor', {
    stdin: { contents: lines.join('\n'), resolveDir: '.' },
    bundle: true,
    format: 'esm',
    ...compact,
    write: false,
    outfile: '.tessurix/vendor.js',
    platform: 'browser',
    define: { 'process.env.NODE_ENV': JSON.stringify(dev ? 'development' : 'production') },
  })
  const text = outputFiles[0].text + salted
  const name = 'chunk-' + createHash('sha256').update(text).digest('hex').slice(0, 24).toUpperCase() + '.js'
  analysis?.browser(metafile, () => name, () => text)
  const shims = Object.fromEntries(modules.map((path, i) => [path, eachName(name, [['m' + i, 'default'], ...names[i].map((key) => ['m' + i + '_' + key, key])])]))
  return { name, text, shims }
}
/** Packages with compiled code, or that read their own files, cannot be bundled. The server loads them from node_modules. */
const externals = new Set()
const machine = new Set()
// These start another file of theirs, or change how Node loads modules.
const loose = new Set(['pino', 'pino-pretty', 'pino-roll', 'thread-stream', 'jsdom', 'puppeteer', 'puppeteer-core', 'playwright', 'playwright-core', '@sparticuz/chromium', '@sparticuz/chromium-min', 'import-in-the-middle', 'require-in-the-middle', 'typescript', 'ts-morph', 'newrelic', 'dd-trace', '@appsignal/nodejs', '@highlight-run/node', 'firebase-admin', 'google-gax', 'config', 'express', 'keyv', 'node-cron', 'ts-node', 'eslint', 'webpack', 'prettier'])
const natives = new Map()
const machineName = (name) => machine.has(name) && name
const packageOf = (path) => path.split('/').slice(0, path[0] === '@' ? 2 : 1).join('/')
function native(path) {
  const name = packageOf(path)
  if (!natives.has(name)) natives.set(name, inspect(name))
  return natives.get(name)
}
const packageFolder = (name) =>
  createRequire(resolve('package.json')).resolve.paths(name)
    ?.map((base) => resolve(base, name))
    .find((path) => existsSync(resolve(path, 'package.json')))
const machineCode = (spec, folder) => !!(spec.gypfile || spec.binary || spec.napi || spec.neon || ['.', 'src'].some((at) => existsSync(resolve(folder, at, 'binding.gyp'))))
const nested = nestedPackages({ externals, compiled: (spec, folder) => loose.has(spec.name) || (machineCode(spec, folder) && !!machine.add(spec.name)) })
/** The folder of a package that must run outside the bundle. */
async function inspect(name) {
  const own = JSON.parse(await readFile('package.json', 'utf8')).tessurix?.external ?? []
  const folder = packageFolder(name)
  if (!folder) return own.includes(name) && name
  const spec = JSON.parse(await readFile(resolve(folder, 'package.json'), 'utf8'))
  const code = own.includes(name) || machineCode(spec, folder)
  if (code) machine.add(name)
  // A package for React uses the React of the page.
  if (code || loose.has(name) || (!spec.peerDependencies?.react && (await holdsWasm(folder)))) return realpath(folder)
}
/** WebAssembly is read from beside the code of the package. */
async function holdsWasm(folder, depth = 0) {
  for (const item of await readdir(folder, { withFileTypes: true })) {
    if (item.isFile() && item.name.endsWith('.wasm')) return true
    if (item.isDirectory() && item.name !== 'node_modules' && depth < 3 && (await holdsWasm(resolve(folder, item.name), depth + 1))) return true
  }
  return false
}
/** __dirname and __filename of a package in CommonJS, which modules do not have. */
function ownPlace(text, path) {
  if (text.startsWith('#!') || !/\b__(dir|file)name\b/.test(text) || /\b(var|let|const)\s[^;=]*\b__(dir|file)name\b|\bimport\.meta\b/.test(text)) return ''
  const near = JSON.stringify(relative(process.cwd(), path).replaceAll('\\', '/'))
  return "var __filename=require('node:path').resolve(" + near + "),__dirname=require('node:path').dirname(__filename);"
}
// Packages in CommonJS still load the modules of Node.
const banner = {
  js: "import{createRequire as __txRequire}from'node:module';const require=__txRequire(import.meta.url);",
}
const ownFiles = new Set()
const neighbors = besideFiles({
  drawings,
  files: ownFiles,
  publish: (name, code) => (chunks[name] = code),
  async worker(path, { browser, esm }) {
    const { outputFiles } = await build({
      entryPoints: [path],
      bundle: true,
      define: defines(browser, false),
      ...tsconfig,
      format: esm ? 'esm' : 'iife',
      ...compact,
      write: false,
      outfile: '.tessurix/worker.js',
      platform: browser ? 'browser' : 'node',
      ...(browser ? footer : { banner, mainFields, target: undefined }),
      // It has no page around it, so it brings all that it uses.
      plugins: [adapter(browser && 'worker')],
    })
    return outputFiles[0].text
  },
})
/** How the TypeScript of the project becomes JavaScript, as in tools/build-vercel.mjs. */
const asCompiled = { jsxFactory: 'h', jsxFragment: 'Fragment', format: 'esm', target: 'es2022', sourcemap: 'inline' }
const drawn = (kind) => async ({ path }) => ({ contents: await drawingModule(path, kind), resolveDir: process.cwd() })
const reactNames = ['react', 'react/jsx-runtime', 'react/compiler-runtime', 'react-dom', 'react-dom/server', 'react-dom/static']
let oneReact
/**
 * React of the server, in one file for all the pages and modules. It is most of the code of a page, and it keeps nothing of one.
 * Each module of it starts when the page asks, as before. Returns the name of the file, and the modules by their path.
 */
const serverReact = () => (oneReact ??= buildReact())
async function buildReact() {
  const local = createRequire(resolve('package.json'))
  const found = new Map()
  for (const [i, name] of reactNames.entries())
    try {
      found.set(await realpath(local.resolve(name)), 'm' + i)
    } catch {}
  if (!found.size) return { found }
  const { outputFiles } = await bundle('server-react', {
    bundle: true,
    define: { 'process.env.NODE_ENV': defines(false, false)['process.env.NODE_ENV'] },
    format: 'esm',
    ...compact,
    write: false,
    sourcemap: 'inline',
    sourcesContent: false,
    banner,
    outfile: '.tessurix/shared.mjs',
    platform: 'node',
    stdin: { contents: [...found].map(([path, id]) => `export const ${id}=()=>require(${JSON.stringify('./' + relative(process.cwd(), path).split(sep).join('/'))})`).join('\n'), resolveDir: '.' },
  })
  const code = outputFiles[0].contents
  const name = 'shared-' + createHash('sha256').update(code).digest('hex').slice(0, 24) + '.mjs'
  await writeServer('.tessurix/' + name, code)
  return { name, found }
}
const zodNames = ['zod', 'zod/mini', 'zod/v4', 'zod/v4/core', 'zod/v4/mini', 'zod/v4-mini']
let oneZod
/**
 * zod of the server, in the same files for all the pages, as in Next.js. Every page that checks a form or an address would
 * have a whole copy, with all its languages. A page only loads the entries that it imports.
 * Returns the names of the files, and the one of each entry by its path.
 */
const serverZod = () => (oneZod ??= buildZod())
async function buildZod() {
  const paths = new Set()
  // Found as the pages find it, by esbuild.
  const find = async (b) => {
    for (const name of zodNames) {
      const { path, errors, external, namespace } = await b.resolve(name, { kind: 'import-statement', resolveDir: process.cwd() })
      if (path && !errors.length && !external && namespace === 'file') paths.add(await realpath(path))
    }
  }
  await build({ stdin: { contents: '' }, write: false, platform: 'node', format: 'esm', logLevel: 'silent', ...tsconfig, plugins: [{ name: 'zod', setup: (b) => b.onStart(() => find(b)) }] })
  const found = new Map()
  if (!paths.size) return { found, names: [] }
  // The names below have the size of the last ones, so the source maps stay right.
  const placeholder = (i) => 'shared-' + String(i).padStart(24, 'e')
  const list = [...paths]
  const { outputFiles, metafile } = await bundle('server-zod', {
    bundle: true,
    splitting: true,
    define: { 'process.env.NODE_ENV': defines(false, false)['process.env.NODE_ENV'] },
    format: 'esm',
    ...compact,
    write: false,
    metafile: true,
    sourcemap: 'inline',
    sourcesContent: false,
    outdir: '.tessurix',
    outExtension: { '.js': '.mjs' },
    chunkNames: 'shared-' + 'f'.repeat(16) + '[hash]',
    platform: 'node',
    entryPoints: list.map((path, i) => ({ in: './' + relative(process.cwd(), path).split(sep).join('/'), out: placeholder(i) })),
  })
  const all = createHash('sha256')
  for (const { text } of outputFiles) all.update(text)
  const whole = all.digest('hex')
  const last = new Map(outputFiles.map(({ path }) => [basename(path, '.mjs'), 'shared-' + createHash('sha256').update(whole + basename(path)).digest('hex').slice(0, 24)]))
  for (const { path, text } of outputFiles)
    await writeServer('.tessurix/' + last.get(basename(path, '.mjs')) + '.mjs', Buffer.from(text.replace(/shared-(?:f{16}[A-Z0-9]{8}|e+\d+)(?=\.mjs")/g, (name) => last.get(name) ?? name)))
  // What require() finds keeps its own copy: it is another file of the package.
  for (const [i, path] of list.entries()) if (Object.entries(metafile.inputs).some(([file, { format }]) => format === 'esm' && resolve(file) === path)) found.set(path, last.get(placeholder(i)) + '.mjs')
  return { found, names: [...last.values()].map((name) => name + '.mjs') }
}
const adapter = (client, owner, notes) => ({
  name: 'tsx-adapter',
  setup(b) {
    // The other rules know the compiled file by its whole address, whatever way TypeScript allows to write it.
    b.onResolve({ filter: /^[^/]/ }, ({ path, importer, kind, resolveDir, namespace, pluginData }) => {
      if (pluginData === 'tx-found' || kind === 'entry-point' || !(importer.startsWith(resolve('dist') + sep) || outside.has(importer))) return
      const found = finder(path, resolveDir)
      if (!found || found === resolve(resolveDir, path.replace(/\?.*$/, ''))) return
      const near = relative(resolveDir, found).split(sep).join('/')
      return b.resolve((near.startsWith('../') ? near : './' + near) + (/\?.*$/.exec(path)?.[0] ?? ''), { importer, kind, resolveDir, namespace, pluginData: 'tx-found' })
    })
    b.onLoad({ filter: /\.js$/ }, async (args) => {
      // The server draws the island by a module of its own.
      if (args.namespace === 'tx-client' || !args.path.startsWith(resolve('dist') + sep)) return
      const source = resolve('src', args.path.slice(resolve('dist').length + 1, -3))
      const typed = ['.tsx', '.ts'].map((end) => source + end).find((path) => existsSync(path))
      if (!typed && !existsSync(source + '.js')) throw Error('Missing source for ' + args.path)
      if (client) await checkEnvironment(args.path, definitions(compiler, false))
      const loaded = typed && (await loaders?.run(typed, args.suffix ?? '', client, notes))
      const given = loaded && String(loaded.contents)
      const changed = typed && babel && /^[jt]sx?$/.test(loaded?.loader ?? 'ts') ? await babel(typed, given ?? (await readFile(typed, 'utf8'))) : loaded
      const text = changed && String(changed.contents)
      const made = typed && ((await memoized?.(typed, text)) ?? (changed && { contents: (await transform(text, { loader: changed.loader, ...asCompiled })).code }))
      const contents = await neighbors.beside(made?.contents ?? (await readFile(args.path, 'utf8')), args.path, client, notes, installed(args.path))
      return contents === undefined ? made : { ...made, contents }
    })
    const installed = (importer) => async (path) => {
      const found = await b.resolve(path, { importer, kind: 'import-statement', resolveDir: dirname(importer) })
      return found.errors.length || found.external ? undefined : found.path
    }
    b.onLoad({ filter: /[\\/]node_modules[\\/].*\.[cm]?js$/ }, async ({ path, namespace }) => {
      if (namespace !== 'file') return
      const text = await readFile(path, 'utf8')
      const asks = client && packageActions.replace(path, text, notes)
      if (asks) return { contents: asks, resolveDir: process.cwd() }
      const contents = await neighbors.beside(text, path, client, notes, installed(path))
      const place = !client && ownPlace(text, path)
      return contents === undefined && !place ? undefined : { contents: (place || '') + (contents ?? text) }
    })
    b.onLoad({ filter: /\.mdx?$/ }, async (args) => {
      if (args.path.startsWith(resolve('dist') + sep) || outside.has(args.path)) return { contents: await mdxModule(args.path, async (file) => notes?.push([file, await stamp(file), 'loader']), pictures), resolveDir: dirname(args.path) }
    })
    b.onResolve({ filter: /^tessurix:(react-)?components$/ }, mdxComponents)
    b.onLoad({ filter: /.*/, namespace: 'tx-mdx' }, () => ({ contents: 'export const useMDXComponents=()=>({})' }))
    b.onLoad({ filter: /\.(css|s[ac]ss)$/ }, (args) => {
      if (!modules.names[args.path])
        throw Error('Import global styles in src/style.css, or rename the file to .module.css')
      // Another file that it imports may change its classes.
      notes?.push([within(args.path), named(args.path), 'style'])
      return { contents: 'export default ' + JSON.stringify(modules.names[args.path]) }
    })
    b.onResolve({ filter: drawingFile }, ({ path, importer, resolveDir }) => {
      const [file, kind] = path.split('?')
      const real = /^\.{1,2}\//.test(file) ? sourceOf(resolve(resolveDir, file)) : undefined
      if (!real) return { errors: [{ text: 'Drawing not found: ' + path + '. Write its address from ' + importer.slice(process.cwd().length + 1) }] }
      return { path: real, namespace: 'tx-draw-' + kind.toLowerCase().replace('&', '-') }
    })
    b.onLoad({ filter: /.*/, namespace: 'tx-draw-component' }, drawn('component'))
    b.onLoad({ filter: /.*/, namespace: 'tx-draw-react' }, drawn('react'))
    b.onLoad({ filter: /.*/, namespace: 'tx-draw-component-icon' }, drawn('component&icon'))
    b.onLoad({ filter: /.*/, namespace: 'tx-draw-react-icon' }, drawn('react&icon'))
    if (loaders) {
      b.onResolve({ filter: /^\.{1,2}\// }, (args) => {
        const [file, query] = args.path.split(/(?=\?)/)
        const path = resolve(args.resolveDir, file)
        const real = args.kind === 'entry-point' || existsSync(path) ? undefined : sourceOf(path)
        return real && loaders.covers(real, query) ? { path: real, suffix: query } : undefined
      })
      b.onLoad({ filter: /.*/, namespace: 'file' }, ({ path, suffix }) =>
        path.startsWith(resolve('dist') + sep) || path.startsWith(resolve('ssr') + sep) ? undefined : loaders.run(path, suffix, client, notes))
    }
    b.onResolve({ filter: pictureFile }, (args) => {
      if (!args.kind.includes('import') || !(args.importer.startsWith(resolve('dist') + sep) || outside.has(args.importer))) return
      const path = (/^[^./]/.test(args.path) && packagePicture(args.path)) || resolve(args.resolveDir, args.path)
      const real = path.startsWith(resolve('dist') + sep) ? resolve('src', path.slice(resolve('dist').length + 1)) : path
      if (!pictures.has(real)) return { errors: [{ text: 'Image not found: ' + args.path }] }
      return { path: real }
    })
    b.onLoad({ filter: pictureFile }, (args) => pictures.has(args.path) ? { contents: 'export default ' + JSON.stringify(pictures.get(args.path)) } : undefined)
    if (!client) {
      b.onResolve({ filter: /^react(-dom)?(\/[\w-]+)?$/ }, async ({ path, pluginData, ...args }) => {
        if (pluginData === 'react') return
        const found = await b.resolve(path, { importer: args.importer, kind: args.kind, resolveDir: args.resolveDir, namespace: args.namespace, pluginData: 'react' })
        if (found.errors.length || found.external || found.namespace !== 'file') return found
        // A worker has no page around it, so it brings its own.
        const one = notes && (await serverReact())
        const id = one?.found.get(await realpath(found.path))
        if (id) notes.push([one.name, one.name, 'react'])
        return id || /^react(\/jsx-runtime)?$/.test(path) ? { path: found.path, namespace: 'tx-react', pluginData: { path, id } } : found
      })
      // The contexts that a page creates are its own, so each one has its own object of React.
      b.onLoad({ filter: /.*/, namespace: 'tx-react' }, ({ path, pluginData: { path: asked, id } }) => ({
        contents: 'const React=' + (id ? "{...require('tessurix:react')." + id + '()}' : 'require(' + JSON.stringify(path) + ')') + ';' + (asked === 'react' ? withContexts('React') + withCache('React') + withCode('React', ['createElement']) : asked === 'react/jsx-runtime' ? withCode('React', ['jsx', 'jsxs']) : '') + 'module.exports=React',
        resolveDir: dirname(path),
      }))
      b.onResolve({ filter: /^zod(\/[\w/-]+)?$/ }, async ({ path, pluginData, kind, ...args }) => {
        if (pluginData === 'zod' || !notes || !/^(import-statement|dynamic-import)$/.test(kind)) return
        const found = await b.resolve(path, { importer: args.importer, kind, resolveDir: args.resolveDir, namespace: args.namespace, pluginData: 'zod' })
        if (found.errors.length || found.external || found.namespace !== 'file') return found
        const one = await serverZod()
        // Another version, as the one that a package brings, stays with the page.
        const name = one.found.get(await realpath(found.path))
        if (!name) return found
        notes.push([name, name, 'zod'])
        return { path: './' + name, external: true, sideEffects: false }
      })
      b.onResolve({ filter: /^tessurix:react$/ }, () => ({ path: 'react', namespace: 'tx-shared' }))
      b.onLoad({ filter: /.*/, namespace: 'tx-shared' }, async () => {
        const { name, found } = await serverReact()
        return { contents: 'export {' + [...found.values()].join(',') + "} from './" + name + "'", resolveDir: process.cwd() }
      })
      b.onResolve({ filter: /^\.\/shared-[0-9a-f]{24}\.mjs$/, namespace: 'tx-shared' }, ({ path }) => ({ path, external: true }))
      b.onResolve({ filter: /\.server\.js$/ }, async (args) => {
        const path = resolve(args.resolveDir, args.path)
        if (!args.importer.startsWith(resolve('dist') + sep) || !path.startsWith(resolve('dist') + sep)) return
        const name = await sharedModule(path, owner)
        notes?.push([within(path), name ?? null])
        return name && { path: './' + name, external: true }
      })
      b.onResolve({ filter: /\.client\.js$/ }, (args) => {
        if (args.namespace === 'tx-client') return
        const path = resolve(args.resolveDir, args.path)
        if (!islands.has(path)) throw Error('Client components must be in src/pages')
        notes?.push([within(path), islands.get(path), 'island'])
        return { path, namespace: 'tx-client' }
      })
      b.onLoad({ filter: /.*/, namespace: 'tx-client' }, (args) => ({
        resolveDir: process.cwd(),
        contents:
          'import View,* as Client from ' +
          JSON.stringify(args.path) +
          ";import {island} from './ssr/renderer.mjs';export default function Island(props){return island(View,'" +
          islands.get(args.path) +
          "',Reflect.get(Client,'hydrateOn'),props,Reflect.get(Client,'persist'))}",
      }))
    }
    nextNames(b, client)
    // These packages of React only mark where a module may run.
    b.onResolve({ filter: /^(server|client)-only$/ }, ({ path, importer }) => {
      if (client && path === 'server-only') throw Error('Server module in browser bundle: ' + importer.slice(process.cwd().length + 1) + " imports 'server-only'")
      return { path, namespace: 'tx-mark' }
    })
    b.onLoad({ filter: /.*/, namespace: 'tx-mark' }, () => ({ contents: '' }))
    if (client === true && vendor)
      b.onResolve({ filter: /^react(-dom)?(\/(client|jsx-runtime|compiler-runtime))?$/ }, ({ path }) =>
        vendor.shims[path] === undefined ? undefined : { path, namespace: 'tx-vendor' },
      )
    b.onLoad({ filter: /.*/, namespace: 'tx-vendor' }, ({ path }) => ({ contents: vendor.shims[path] }))
    unusedNames(b)
    // The local copy of the React package. Installed projects use the package itself.
    b.onResolve({ filter: /^@tessurix\/react(\/[\w-]+)?$/ }, ({ path }) => {
      const name = path.split('/')[2] ?? (client ? 'browser' : 'server')
      const file = resolve('dist/react', name + '.js')
      return existsSync(file) ? { path: file } : undefined
    })
    // The classes of an e-mail. The project does not need to have the package.
    b.onResolve({ filter: /^tailwindcss$/ }, ({ importer }) => (/[\\/]email-styles\.js$/.test(importer) ? { path: resolve(dirname(require.resolve('tailwindcss')), 'lib.mjs') } : undefined))
    if (!client) nested.load(b)
    const inner = async ({ path, importer }) => {
      const found = await nested.find(path, importer)
      if (found) {
        const [way] = JSON.parse(found.path)
        notes?.push([way[0], machineName(way.at(-1)), 'external'])
      }
      return found
    }
    if (!client)
      b.onResolve({ filter: /^(@[\w.-]+\/)?[\w.-]+(\/.*)?$/ }, async (args) => {
        if (args.pluginData === 'tx-own') return
        const folder = await native(args.path)
        if (!folder) return inner(args)
        // Inside another package, only the copy that the project itself finds.
        if (!args.importer.startsWith(resolve('dist') + sep)) {
          const found = await b.resolve(args.path, { importer: args.importer, kind: args.kind, resolveDir: args.resolveDir, namespace: args.namespace, pluginData: 'tx-own' })
          // Windows has a short and a long name for the same folder.
          if (!(await realpath(found.path).catch(() => '')).startsWith(folder + sep)) return inner(args)
        }
        externals.add(args.path)
        notes?.push([args.path, machineName(packageOf(args.path)), 'external'])
        return { path: args.path, external: true }
      })
    b.onResolve({ filter: /^@tessurix\/runtime\/jsx-runtime$/ }, ({ importer }) => {
      if (client) throw Error('@tessurix/runtime/jsx-runtime only works on the server: ' + importer.slice(process.cwd().length + 1))
      return { path: resolve('ssr/jsx-runtime.mjs') }
    })
    b.onResolve({ filter: /^@tessurix\/runtime\/mdx$/ }, ({ importer }) => {
      if (client) throw Error('@tessurix/runtime/mdx only works on the server: ' + importer.slice(process.cwd().length + 1))
      if (!packageFolder('@mdx-js/mdx')) throw Error('@tessurix/runtime/mdx precisa do pacote @mdx-js/mdx. Execute: pnpm add -D @mdx-js/mdx')
      return { path: resolve('ssr/mdx-remote.mjs') }
    })
    // Only the texts with values at their start need it.
    b.onResolve({ filter: /^yaml$/ }, ({ importer }) => (importer === resolve('ssr/mdx-remote.mjs') && !packageFolder('yaml') ? { path: 'yaml', namespace: 'tx-absent' } : undefined))
    b.onLoad({ filter: /.*/, namespace: 'tx-absent' }, () => ({ contents: "export const parse = () => { throw Error('parseFrontmatter precisa do pacote yaml. Execute: pnpm add -D yaml') }" }))
    b.onResolve({ filter: /^@tessurix\/runtime$/ }, () => ({
      path: resolve('ssr/renderer.mjs'),
    }))
    b.onResolve({ filter: /runtime\.js$/ }, (args) => {
      if (
        args.importer !== resolve('ssr/renderer.mjs') &&
        resolve(args.resolveDir, args.path) === resolve('dist/runtime.js')
      )
        return { path: resolve('ssr/renderer.mjs') }
    })
    // Without the type of package.json, the default of a CommonJS package is its exports.default, as its types say.
    b.onResolve({ filter: /\.js$/ }, (args) => {
      if (args.kind !== 'entry-point' && !/^\.\.?\//.test(args.path) && !isAbsolute(args.path)) return
      const path = resolve(args.resolveDir, args.path)
      const source = path.startsWith(resolve('dist') + sep) && resolve('src', path.slice(resolve('dist').length + 1, -3))
      // The barrel of the UI brings the data table. A page with only a button does not load the code of the tables.
      const isUnused = /[\\/]table-classic\.js$/.test(path) && /[\\/]ui-kit[\\/]data-table\.js$/.test(args.importer)
      return source && (existsSync(source + '.ts') || existsSync(source + '.tsx')) ? { path, ...(isUnused && { sideEffects: false }) } : undefined
    })
    b.onLoad({ filter: /[\\/]ui-kit[\\/].*\.js$/ }, async (args) => ({
      contents: (await readFile(args.path, 'utf8')).replace(
        /=\s*uiComponent\(/g,
        '= /* @__PURE__ */ uiComponent(',
      ),
    }))
    // A package may ask for others that are not installed, such as the drivers of knex. It fails only when that part runs.
    b.onResolve({ filter: /^(@[\w.-]+\/)?[\w.-]+(\/.*)?$/ }, ({ path, kind, importer, resolveDir }) => {
      if (!/^(require-call|dynamic-import)$/.test(kind) || !importer.includes(sep + 'node_modules' + sep) || isBuiltin(path) || path.startsWith('next/')) return
      const name = path.split('/').slice(0, path[0] === '@' ? 2 : 1).join('/')
      const known = createRequire(resolve(resolveDir, 'x.js')).resolve.paths(name + '/').some((base) => existsSync(resolve(base, name)))
      return known ? undefined : { path, namespace: 'tx-lost' }
    })
    b.onLoad({ filter: /.*/, namespace: 'tx-lost' }, ({ path }) => ({ contents: `const error=Error(${JSON.stringify("Cannot find module '" + path + "'")});error.code='MODULE_NOT_FOUND';throw error` }))
    if (client)
      b.onLoad({ filter: /\.server\.[cm]?js$/ }, () => {
        throw Error('Server module in browser bundle')
      })
  },
})
// src/image-loader.ts writes the address of every image of the site.
const loaderFile = ['ts', 'js'].map((end) => 'src/image-loader.' + end).find((file) => existsSync(file))
if (loaderFile)
  await writeFile('.tessurix/image-loader.mjs', `import loader from ${JSON.stringify('../' + loaderFile)}\nif (typeof loader !== 'function') throw Error('${loaderFile} needs a function as its default export')\nglobalThis[Symbol.for('tessurix.loader')] = loader\n`)
const inject = loaderFile && { inject: ['./.tessurix/image-loader.mjs'] }
/** import.meta.env, as in Vite and in Turbopack. The names of the project are in process.env. */
function viteNames(client, development) {
  const env = { DEV: development, PROD: !development, MODE: development ? 'development' : 'production', BASE_URL: basePath() + '/', SSR: !client }
  return { 'import.meta.env': JSON.stringify(env), ...Object.fromEntries(Object.entries(env).map(([name, value]) => ['import.meta.env.' + name, JSON.stringify(value)])) }
}
const defines = (client, track) => ({
  __TX_IMAGES__: JSON.stringify(JSON.stringify(images)),
  __TX_CAPTURE__: String(track),
  __TX_BROWSER__: String(client),
  __TX_REMOTE__: remote,
  __TX_BASE__: JSON.stringify(basePath()),
  __TX_SLASH__: String(trailingSlash()),
  __TX_I18N__: JSON.stringify(site.i18n?.shared ?? ''),
  __TX_ASSETS__: JSON.stringify(assetPrefix()),
  // The classes of a Sass file may come from another file, which the bundles do not read.
  ...(sassClasses && { __TX_SASS__: sassClasses }),
  'process.env.NODE_ENV': JSON.stringify(track || process.env.TESSURIX_DEV_ID ? 'development' : 'production'),
  ...viteNames(client, track || !!process.env.TESSURIX_DEV_ID),
  // Packages for Next.js ask where they run.
  'process.env.NEXT_RUNTIME': client ? '""' : '"nodejs"',
  'process.browser': String(client),
  ...environment,
  ...definitions(compiler, client),
  ...(client && {
    // Packages may read process.env. In the browser it only has NODE_ENV.
    'process.env': '{}',
    __TX_VENDOR__: JSON.stringify(vendor?.name ?? ''),
  }),
})
/**
 * Server modules imported by the project are built once and shared by every route,
 * so a database pool or a value kept in memory exists only once in the process.
 */
const shared = new Map()
// Which modules each one waits for. A module that waits for itself would never finish.
const waits = new Map()
const reaches = (from, to) => from === to || [...(waits.get(from) ?? [])].some((next) => reaches(next, to))
const serverOptions = (id, contents, notes) => ({
  bundle: true,
  define: defines(false, false),
  ...tsconfig,
  format: 'esm',
  ...compact,
  write: false,
  // Server bundles always map stacks to src/. Browser bundles only in development.
  sourcemap: 'inline',
  sourcesContent: false,
  banner,
  outfile: '.tessurix/' + id + '.mjs',
  platform: 'node',
  mainFields,
  stdin: { contents, resolveDir: '.' },
  ...inject,
  plugins: [adapter(false, undefined, notes)],
})
/**
 * A .server.tsx that draws components of the browser stays in the file of each page: the place of the page and the contexts of React
 * belong to one copy of the renderer and of the packages.
 */
const drawers = new Map()
function draws(path) {
  if (drawers.has(path)) return drawers.get(path)
  drawers.set(path, false)
  let code
  try {
    code = readFileSync(path, 'utf8')
  } catch {
    return false
  }
  const found = [...code.matchAll(/\b(?:from|import)\s*\(?\s*['"]([^'"]+)['"]/g)].some(([, spec]) =>
    {
      const file = finder(spec, dirname(path))
      return file ? file.endsWith('.client.js') || (file.endsWith('.js') && draws(file)) : /^@tessurix\/react(\/|$)/.test(spec)
    })
  drawers.set(path, found)
  return found
}
const drawer = (path) => existsSync(resolve('src', path.slice(resolve('dist').length + 1, -3) + '.tsx')) && draws(path)
const named = (path) => createHash('sha256').update(JSON.stringify(modules.names[path] ?? null)).digest('hex')
const unchanged = (owner) => async (notes) => {
  for (const [path, name, kind] of notes)
    if (kind === 'external') continue
    else if (kind === 'island' || kind === 'style') {
      if ((kind === 'island' ? islands.get(resolve(path)) : named(resolve(path))) !== name) return false
    } else if (kind === 'react') {
      if ((await serverReact()).name !== name) return false
    } else if (kind === 'zod') {
      if (![...(await serverZod()).found.values()].includes(name)) return false
    } else if (kind === 'loader' ? (await stamp(path)) !== name : kind === 'action' ? !(existsSync(path) && packageActions.keep(path, name)) : kind ? !(await neighbors.same([path, name, kind])) : !existsSync(path) || ((await sharedModule(resolve(path), owner)) ?? null) !== name) return false
  // The server finds these packages outside the bundle.
  for (const [path, compiled, kind] of notes)
    if (kind === 'external') {
      externals.add(path)
      if (compiled) machine.add(compiled)
    }
  return true
}
function sharedModule(path, owner) {
  if (drawer(path)) return
  if (owner) {
    // Modules that import each other stay in the same file.
    if (reaches(path, owner)) return
    waits.set(owner, (waits.get(owner) ?? new Set()).add(path))
  }
  if (!shared.has(path))
    shared.set(
      path,
      (async () => {
        const notes = []
        const options = {
          entryPoints: [path.slice(process.cwd().length + 1)],
          bundle: true,
          define: defines(false, false),
          ...tsconfig,
          format: 'esm',
          minify: true,
          write: false,
          sourcemap: 'inline',
          sourcesContent: false,
          outfile: '.tessurix/shared.mjs',
          banner,
          platform: 'node',
          mainFields,
          plugins: [adapter(false, path, notes)],
        }
        const { outputFiles, metafile } = await bundle('shared:' + options.entryPoints[0], options, notes, unchanged(path))
        const code = markServer(outputFiles)[0].contents
        const name = 'shared-' + createHash('sha256').update(code).digest('hex').slice(0, 24) + '.mjs'
        await writeServer('.tessurix/' + name, code)
        analysis?.server(name, metafile)
        return name
      })(),
    )
  return shared.get(path)
}
if (!files.includes('_routes.server.ts')) await prepareFonts()
/** Icons drawn by code and images as files, for the pages of the folder and the ones inside it. */
const { lists: icons, published } = await metadataImages(files)
Object.assign(drawings, published)
for (const path of files) {
  const [, name, number] = /^_(icon|apple-icon)(\d*)\.server\.tsx$/.exec(path.split('/').at(-1)) ?? []
  // With a parameter in the address, each page has its own icon.
  if (name && number && /[[]/.test(path)) throw Error(path + ': em uma pasta com parâmetro, junte os ícones em _' + name + '.server.tsx, com generateImageMetadata')
  if (!name || /[[]/.test(path)) continue
  const folder = path.split('/').slice(0, -1).join('/')
  const outfile = '.tessurix/icon-' + createHash('sha256').update(path).digest('hex').slice(0, 24) + '.mjs'
  const notes = []
  const { outputFiles } = await bundle('icon:' + path, {
    bundle: true,
    define: defines(false, false),
    ...tsconfig,
    format: 'esm',
    minify: true,
    write: false,
    sourcemap: 'inline',
    sourcesContent: false,
    banner,
    outfile,
    platform: 'node',
    stdin: {
      contents: `import * as page from './dist/pages/${path.replace(/tsx$/, 'js')}'\nexport {page}\nexport {render,settle} from './ssr/renderer.mjs'`,
      resolveDir: '.',
    },
    plugins: [adapter(false, undefined, notes)],
  }, notes, unchanged())
  await writeFile(outfile, outputFiles[0].contents)
  const { page, render, settle } = await import('../' + outfile)
  const list = []
  const rel = name === 'icon' ? 'icon' : 'apple-touch-icon'
  for (const { id, size = iconSize(rel) } of await imageList(page, { params: {} })) {
    const png = await imageOf(page.default({ id }), { render, settle }, size)
    const hash = createHash('sha256').update(png).digest('hex')
    await writeFile('.tessurix/' + hash + '.asset', png)
    const address = '/_tessurix/icon/' + hash.slice(0, 24) + '.png'
    drawings[address] = { type: 'image/png', hash }
    // The header of a PNG starts with its size.
    list.push({ path: address, sizes: png.readUInt32BE(16) + 'x' + png.readUInt32BE(20) })
  }
  icons[rel + ':' + folder] = [...(icons[rel + ':' + folder] ?? []), ...list]
}
/** Pages of the regions: folder of the region, name, file and address. */
const regionPages = []
/** Files that show another address inside the current page. */
const interceptors = []
const isInner = (part) => slotPart.test(part) || markPart.test(part)
/** Layout, error and loading files of the folders of a region. */
const regionLevels = {}
for (const path of files) {
  const parts = path.split('/')
  const at = parts.findIndex(isInner)
  if (at < 0 || path.endsWith('.client.tsx')) continue
  const leaf = parts.at(-1)
  if (!/\.(tsx|mdx?)$/.test(leaf)) continue
  const [, level] = /^_(layout|error|loading)\.server\.tsx$/.exec(leaf) ?? []
  if (level) {
    ;(regionLevels[parts.slice(0, -1).join('/')] ??= {})[level] = path
    continue
  }
  const names = [...parts.slice(0, -1), leaf.replace(/\.server\.tsx$/, '')]
  const mark = names.findIndex((part) => markPart.test(part))
  if (mark >= 0 && leaf.endsWith('.server.tsx') && !leaf.startsWith('_')) {
    if (names.at(-1) === 'index') names.pop()
    const { before, target } = intercepted(names)
    const [, name = 'children'] = slotPart.exec(parts[at]) ?? []
    // The parts below the layout of the region, or the whole address when the page itself changes.
    const below = [...names.slice(name === 'children' ? 0 : at + 1, mark), markPart.exec(names[mark])[2], ...names.slice(mark + 1)]
    interceptors.push({ from: parts.slice(0, at).join('/'), before: shape(parseSegments(before)), name, path, segments: parseSegments(target), tree: treeOf(below) })
    continue
  }
  if (!leaf.endsWith('.server.tsx') || (leaf.startsWith('_') && (leaf !== '_default.server.tsx' || parts.length !== at + 2)))
    throw Error(path + ': uma região aceita páginas .server.tsx, _layout, _error, _loading e, na raiz dela, _default')
  const folder = parts.slice(0, at)
  const tree = [...parts.slice(at + 1, -1), leaf.replace(/\.server\.tsx$/, '')]
  if (tree.at(-1) === 'index') tree.pop()
  const own = leaf === '_default.server.tsx' ? undefined : [...folder, ...tree].filter((part) => !isGroup(part))
  regionPages.push({ from: folder.join('/'), name: slotPart.exec(parts[at])[1], path, own, segments: own && parseSegments(own), tree: own && treeOf(tree) })
}
/** Parts of a file address with the groups. The parameters have the form of the segments. */
function treeOf(parts) {
  return parts.map((part) => (isGroup(part) ? part : parseSegments([part])[0]))
}
/** Code of the levels around a page of a region. */
function levelsOf(path, imports) {
  const parts = path.split('/')
  const list = []
  for (let i = parts.findIndex(isInner) + 1; i < parts.length; i++) {
    const level = regionLevels[parts.slice(0, i).join('/')]
    if (level) list.push('{' + Object.entries(level).map(([name, file]) => name + ':' + imports(file)).join(',') + '}')
  }
  return '[' + list + ']'
}
const inRegion = (path) => path.split('/').some(isInner)
const isPage = (path) => !inRegion(path) && !/(^|\/)route\.server\.tsx$/.test(path) && /\.(tsx|mdx?)$/.test(path) && !path.endsWith('.client.tsx') && (!/\.mdx?$/.test(path) || mdx.test(path)) && !path.split('/').at(-1).startsWith('_')
const addressOf = (path) => {
  const parts = path.replace(/(\.server)?\.(tsx|mdx?)$/, '').split('/').filter((part) => !isGroup(part))
  if (parts.at(-1) === 'index') parts.pop()
  return parseSegments(parts)
}
// An address that only a region has shows _default.server.tsx in the place of the page.
const sources = new Map(files.map((path) => [path, path]))
const answered = new Set(files.filter(isPage).map((path) => shape(addressOf(path))))
for (const { from, own, segments, path } of regionPages) {
  const fallback = (from ? from + '/' : '') + '_default.server.tsx'
  if (!own || answered.has(shape(segments)) || !files.includes(fallback)) continue
  answered.add(shape(segments))
  const inside = path.split('/').slice(from ? from.split('/').length + 1 : 1)
  sources.set((from ? from + '/' : '') + inside.join('/'), fallback)
}
const compiled = (file) => './dist/pages/' + file.replace(/tsx?$/, 'js')
/** The code of each browser file, by its name without the extension. */
const scripts = new Map()
let browser
const hooks = files.includes('_instrumentation.client.ts')
const worker = files.includes('_service-worker.ts')
// In development, a page is built when somebody asks for it. These are the ones already in use. The file of the service worker has the list of all.
const asked = process.env.TESSURIX_DEV_ID && process.env.TESSURIX_OPEN && !worker ? new Set(JSON.parse(process.env.TESSURIX_OPEN)) : undefined
// Some code writes a <style> in the page, so the file of every page has ssr/style-tags.mjs. With hooks, that file is built before the answer.
let tagged = hooks || !!asked
const writesStyle = (text) => /\bcreateElement\(\s*["'`]style|["'`]style["'`]\s*,\s*\{"data-tx-code"/.test(text)
// Runs in the browser before the page becomes interactive.
const browserHooks = {
  name: 'instrumentation',
  setup(b) {
    b.onResolve({ filter: /^tessurix:instrumentation$/ }, () => (hooks ? { path: resolve('dist/pages/_instrumentation.client.js') } : { path: 'none', namespace: 'tx-none' }))
    b.onResolve({ filter: /^tessurix:styles$/ }, () => (tagged ? { path: resolve('ssr/style-tags.mjs') } : { path: 'styles', namespace: 'tx-none' }))
    b.onLoad({ filter: /.*/, namespace: 'tx-none' }, ({ path }) => ({ contents: path === 'styles' ? 'export const follow=undefined' : 'export {}' }))
  },
}
/** What only the code of every page knows about the project. */
async function navigation() {
  // What reads actions and dates in the props of islands. Only pages that have them ask for this file.
  const rich = await build({
    define: defines(true, false),
    logOverride: { 'import-is-undefined': 'silent' },
    plugins: [adapter(true)],
    entryPoints: ['ssr/rich.mjs'],
    ...footer,
    bundle: true,
    format: 'esm',
    ...compact,
    write: false,
  })
  const richName = '/_tessurix/chunk-' + createHash('sha256').update(rich.outputFiles[0].contents).digest('hex').slice(0, 24).toUpperCase() + '.js'
  chunks[richName.slice('/_tessurix/'.length)] = rich.outputFiles[0].text
  return {
    define: {
      ...defines(true, false),
      __TX_DEV__: JSON.stringify(process.env.TESSURIX_DEV_ID || ''),
      __TX_TRANSITIONS__: String(transitions),
      __TX_ACTIVITY__: String(activity),
      __TX_RICH__: JSON.stringify(richName),
      __TX_EAGER__: String(eager),
      __TX_STALE__: stale,
      __TX_BROWSER_LOG__: browserLog,
      __TX_INDICATOR__: corner,
      __TX_STRICT__: String(strict),
      // Development does not keep files, so an edit always shows.
      __TX_WORKER__: String(worker && workerOptions(settings.serviceWorker).register && !process.env.TESSURIX_DEV_ID),
      __TX_CHOICE__: JSON.stringify(site.i18n?.detect && site.i18n.cookie ? [site.i18n.param, site.i18n.cookie] : []),
    },
  }
}
/** The islands and the pages that also run in the browser. Returns the name of the file of each one. */
const browserFiles = () => (browser ??= buildBrowser())
async function buildBrowser() {
  const track = !!process.env.TESSURIX_DEV_ID
  const entries = new Map()
  for (const [path, source] of sources) {
    const island = path.endsWith('.client.tsx')
    if (!island && (!path.endsWith('.tsx') || path.endsWith('.server.tsx') || !isPage(path))) continue
    const page = compiled(source)
    // What an island loads before it starts.
    const ahead = island && exportsName('prepare').test(await readFile(page, 'utf8'))
    entries.set(path, (island
      ? `import Component from '${page}'
       ${ahead ? `export {prepare} from '${page}'` : ''}
       import {hydrateIsland} from './ssr/renderer.mjs'
       export function start(root){return hydrateIsland(root,Component)}`
      : `import Page from '${page}'
       import {hydratePage,withoutBase} from './ssr/renderer.mjs'
       export function start(root,url){
         const params=JSON.parse(root.dataset.params)
         const dispose=hydratePage(root,()=>Page({locale:root.dataset.locale,path:withoutBase(url.pathname),params,query:url.searchParams,...JSON.parse(root.dataset.identity??"{}")}))
         performance.mark('ready')
         return dispose
       }`) + (track ? `\nexport {capture} from './ssr/renderer.mjs';export const source=${JSON.stringify(path)}` : ''))
  }
  const names = new Map()
  // The modules of the instrumentation, such as an analytics package, are the ones that the islands use.
  const main = hooks && (await navigation())
  if (main) entries.set('navigation', "import './ssr/navigation.mjs'")
  if (!entries.size) return names
  const built = await buildShared(entries, (name, { plugins, ...options }, extra) => {
    const notes = []
    const result = bundle(name, {
      splitting: true,
      outdir: 'assets',
      // The package already said it.
      logOverride: { 'ignored-bare-import': 'silent', 'import-is-undefined': 'silent' },
      chunkNames: 'chunk-[hash]',
      bundle: true,
      define: defines(true, track),
      ...tsconfig,
      format: 'esm',
      ...compact,
      write: false,
      sourcemap: track ? 'inline' : maps && 'external',
      sourcesContent: true,
      platform: 'browser',
      ...footer,
      ...inject,
      ...options,
      ...(name === 'client:navigation' && { ...main, sourcemap: false }),
      plugins: [...plugins, ...(main ? [browserHooks] : []), adapter(true, undefined, notes)],
    }, notes, unchanged(), extra + vendor?.name)
    return vendor ? result.then((done) => ({ ...done, outputFiles: markBrowser(done.outputFiles, vendor.name) })) : result
  })
  // The map has the name of its file, which is known only now.
  const link = ({ name, text, map }) => {
    if (map) sourceMaps[name + '.map'] = map
    return map ? text + '//# sourceMappingURL=' + name + '.map\n' : text
  }
  for (const [path, file] of built.entries) {
    if (path === 'navigation') {
      scripts.set(path, file.text)
      continue
    }
    const asset = file.name.slice(0, -3)
    names.set(path, asset)
    scripts.set(asset, link(file))
  }
  for (const file of built.chunks) chunks[file.name] = link(file)
  tagged ||= built.all.some(({ text }) => writesStyle(text))
  if (vendor && built.all.some(({ text }) => text.includes(vendor.name))) chunks[vendor.name] = vendor.text
  if (analysis)
    for (const { id, text, path, metafile, entry } of built.all) {
      const leaf = path.split(sep).at(-1)
      const [key] = Object.keys(metafile.outputs).filter((name) => name.split('/').at(-1) === leaf)
      analysis.browser({ outputs: { [key]: metafile.outputs[key] } }, () => (entry === 'navigation' ? 'navigation.js' : built.nameOf(id)), () => text, built.nameOf)
    }
  return names
}
/** Builds the files that the server loads for pages and handlers. list: { path, id, contents }. */
async function serverFiles(list) {
  const items = list.map(({ path, id, contents }) => {
    const { plugins, ...options } = serverOptions(id, contents)
    return { id, name: 'server:' + path, options: { ...options, ...(analyzing && { metafile: true }), logLevel: 'silent' }, check: unchanged() }
  })
  const tell = async (messages, kind) => messages?.length && console.error((await formatMessages(messages, { kind })).join('\n'))
  const warnings = []
  try {
    await reuse.together(items, (notes) => [adapter(false, undefined, notes)], async ({ id }, result) => {
      analysis?.server(id, result.metafile)
      const [file] = markServer(result.outputFiles)
      tagged ||= writesStyle(file.text)
      warnings.push(...(result.warnings ?? []))
      await writeServer('.tessurix/' + id + '.mjs', file.contents)
    })
  } catch (error) {
    await tell(error.errors, 'error')
    throw error
  }
  await tell(warnings, 'warning')
}
const waiting = []
/** What runs the code of the pages. */
const making = []
/** The pages that wait for the first visit, by their id. */
const closedPages = new Map()
setManifest(files.some((path) => metadataFile.exec(path.split('/').at(-1))?.[1] === 'manifest'))
for (const [path, source] of sources) {
  const leaf = path.split('/').at(-1)
  const island = path.endsWith('.client.tsx')
  const text = mdx.test(path)
  const config = path === '_routes.server.ts'
  const middleware = path === '_middleware.server.ts'
  const instrumentation = path === '_instrumentation.server.ts'
  const intl = path === '_intl.server.ts'
  // The page of the addresses that no route answers. It has none of the layouts.
  const missing = path === '_global-not-found.server.tsx'
  if (!missing && leaf === '_global-not-found.server.tsx') throw Error(path + ': use _global-not-found.server.tsx só na raiz de src/pages')
  const address = path.split('/').filter((part) => !isGroup(part))
  // Outside api/ only route.server.ts answers requests, so helpers such as db.server.ts stay private.
  const meta = !inRegion(path) && metadataFile.exec(leaf)?.[1]
  const api =
    !!meta || !config &&
    !middleware &&
    !instrumentation &&
    !intl &&
    ((path.endsWith('.server.ts') && address[0] === 'api') || /^route\.server\.tsx?$/.test(leaf))
  if (
    !(path.endsWith('.tsx') || text || config || api || middleware || instrumentation || intl) ||
    /^_(layout|loading|error|not-found|forbidden|unauthorized|template|default|(icon|apple-icon)\d*|opengraph-image|twitter-image|slot-[\w-]+)\.server\.tsx$/.test(leaf) ||
    (inRegion(path) && !island)
  )
    continue
  const serverOnly = config || api || middleware || instrumentation || intl || text || path.endsWith('.server.tsx')
  // A list that is known only when the code runs.
  const parts = meta
    ? metadataPath(path, exportsName('generateSitemaps').test(await readFile('./dist/pages/' + path.replace(/ts$/, 'js'), 'utf8')))
    : path.replace(/(\.server|\.client)?\.(tsx?|mdx?)$/, '').split('/')
  const layouts = [],
    special = {},
    slots = {}
  for (let i = 0; !api && !island && !config && !middleware && !instrumentation && !intl && !missing && i < parts.length; i++) {
    const folder = parts.slice(0, i)
    const file = (name) => [...folder, name + '.server.tsx'].join('/')
    for (const name of ['_layout', '_template']) if (files.includes(file(name))) layouts.push(file(name))
    for (const name of ['loading', 'error', 'not-found', 'forbidden', 'unauthorized'])
      if (files.includes(file('_' + name))) special[name] = file('_' + name)
    for (const candidate of files) {
      const key = /^_slot-([\w-]+)\.server\.tsx$/.exec(candidate.split('/').at(-1))?.[1]
      if (key && candidate === file('_slot-' + key)) slots[key] = { from: folder.join('/'), file: candidate }
    }
    for (const { from, name } of regionPages)
      if (from === folder.join('/')) {
        if (slots[name]?.file && slots[name].from === from) throw Error('Use _slot-' + name + '.server.tsx ou a pasta _slot-' + name + ', não os dois')
        slots[name] = { from }
      }
    for (const { from, name } of interceptors) if (name !== 'children' && from === folder.join('/')) slots[name] ??= { from }
  }
  const kind = island ? 'island' : api ? 'api' : config ? 'config' : middleware ? 'middleware' : instrumentation ? 'instrumentation' : intl ? 'intl' : missing ? 'missing' : 'page'
  if (kind === 'page' && parts.at(-1).includes('.') && !parts.at(-1).startsWith('['))
    throw Error('Invalid route ' + path + '. Use a folder with route.server.ts for names with a dot')
  if (missing || parts.at(-1) === 'index' || (api && parts.at(-1) === 'route')) parts.pop()
  const segments = island ? [] : parseSegments(parts.filter((part) => !isGroup(part)))
  const shows = kind !== 'page' ? [] : interceptors
    .filter(({ from, name, before }) =>
      (name === 'children' ? !from || path.startsWith(from + '/') : slots[name]?.from === from) &&
      (!before || (shape(segments) + '/').startsWith(before + '/')))
    .sort((a, b) => bySegments(a.segments, b.segments))
  for (const [name, slot] of Object.entries(slots)) {
    if (slot.file) continue
    const own = regionPages.filter((region) => region.from === slot.from && region.name === name)
    slot.fallback = own.find((region) => !region.own)?.path
    slot.pages = own.filter((region) => region.own).sort((a, b) => bySegments(a.segments, b.segments))
    // A region that only shows other addresses starts empty.
    if (!slot.fallback && slot.pages.length && !slot.pages.some((region) => shape(region.segments) === shape(segments)))
      throw Error('A região _slot-' + name + ' não tem página para /' + parts.join('/') + '. Crie ' + (slot.from ? slot.from + '/' : '') + '_slot-' + name + '/_default.server.tsx')
  }
  // A page and a handler cannot answer the same address. Client components have no address.
  const pattern = island ? path : (kind === 'api' ? 'page' : kind) + ':' + segments.map((s) => s.replace(/^:([?*]*)[\w-]+$/, ':$1')).join('/')
  if (seen.has(pattern))
    throw Error('Duplicate route ' + path + ' and ' + seen.get(pattern))
  seen.set(pattern, path)
  const id = routes.length
  const route = { kind, segments, id, serverOnly, layouts, file: path, ...(meta && { meta }) }
  const pictures = []
  if (kind === 'page') {
    route.tree = treeOf(parts)
    if (Object.keys(slots).length) route.slots = Object.fromEntries(Object.entries(slots).map(([name, { from }]) => [name, from]))
    const folders = path.split('/').slice(0, -1)
    for (const [kind, name] of Object.entries({ og: 'opengraph-image', twitter: 'twitter-image', icon: 'icon', 'apple-touch-icon': 'apple-icon' }))
      for (let i = folders.length; i >= 0; i--) {
        const list = icons[kind + ':' + folders.slice(0, i).join('/')]
        const file = [...folders.slice(0, i), '_' + name + '.server.tsx'].join('/')
        if (list && /^(og|twitter)$/.test(kind)) route.banners = { ...route.banners, [kind]: { list, near: i === folders.length } }
        else if (list) route.icons = { ...route.icons, [kind]: list }
        else if (files.includes(file)) pictures.push({ kind, file, near: i === folders.length })
        else continue
        break
      }
  }
  if (special['not-found']) route.missing = parseSegments(
      special['not-found']
        .split('/')
        .slice(0, -1)
        .filter((part) => !isGroup(part)),
    )
  routes.push(route)
  const page = compiled(source)
  const auxiliaries = {
    ...special,
    ...Object.fromEntries(Object.entries(slots).flatMap(([k, v]) => (v.file ? [['slot:' + k, v.file]] : []))),
  }
  const regions = Object.entries(slots).filter(([, slot]) => !slot.file)
  const regionFiles = new Map()
  const regionFile = (file) => {
    if (!regionFiles.has(file)) regionFiles.set(file, 'Region' + regionFiles.size)
    return regionFiles.get(file)
  }
  const regionViews = regions.map(
    ([name, slot]) =>
      `${JSON.stringify('slot:' + name)}:slotView(${JSON.stringify(slot.from)},[${slot.pages.map((region) => `[${JSON.stringify(region.segments)},${JSON.stringify(region.tree)},${regionFile(region.path)},${levelsOf(region.path, regionFile)}]`)}],${slot.fallback ? `[${regionFile(slot.fallback)},${levelsOf(slot.fallback, regionFile)}]` : 'undefined'},{errorBoundary,Defer})`,
  )
  const showing = shows.map((item, i) => `{name:${JSON.stringify(item.name)},segments:${JSON.stringify(item.segments)},tree:${JSON.stringify(item.tree)},page:Shown${i},View:nested(Shown${i}.default,${levelsOf(item.path, regionFile)},{errorBoundary,Defer})}`)
  if (!serverOnly) {
    route.asset = (await browserFiles()).get(path)
    if (island) islands.set(resolve(page), route.asset)
  }
  if (island) await writeFile('.tessurix/' + id + '.js', scripts.get(route.asset))
  else {
    if (!serverOnly) await writeFile('.tessurix/' + id + '.js', scripts.get(route.asset))
    const contents =
      `${pageModule(page, text, segments)}
       import {render,frame,hydrated,settle,loaded} from './ssr/renderer.mjs'
       ${layouts.map((layout, i) => 'import Layout' + i + ', * as Head' + i + " from '" + compiled(layout) + "'").join('\n')}
       ${Object.values(auxiliaries)
         .map((file, i) => 'import Aux' + i + " from '" + compiled(file) + "'")
         .join('\n')}
       ${regions.length || shows.length ? "import {nested,slotView} from './ssr/slots.mjs'\nimport {errorBoundary,Defer} from './ssr/renderer.mjs'" : ''}
       ${[...regionFiles].map(([file, name]) => `import ${name} from '${compiled(file)}'`).join('\n')}
       ${shows.map((item, i) => `import * as Shown${i} from '${compiled(item.path)}'`).join('\n')}
       export const intercepts=[${showing}]
       export const boundaries={${[
         ...Object.keys(auxiliaries).map((name, i) => JSON.stringify(name) + ':Aux' + i),
         ...regionViews,
       ].join(',')}}
       ${pictures.map(({ file }, i) => `import * as Picture${i} from '${compiled(file)}'`).join('\n')}
       export const pictures={${pictures.map(({ kind, near }, i) => `${JSON.stringify(kind)}:{file:Picture${i},near:${near}}`)}}
       export {page,render,frame,hydrated,settle}
       export const wrappers=[${layouts.map((_, i) => 'Layout' + i).join(',')}]
       export const heads=[${layouts.map((_, i) => 'Head' + i).join(',')}]
       await loaded()`
    if (config || middleware) await serverFiles([{ path, id, contents }])
    else if (asked && (kind === 'page' || kind === 'api') && !asked.has(path)) {
      route.pending = true
      closedPages.set(id, { route, file: { path, id, contents } })
    } else waiting.push({ path, id, contents })
  }
  if (config) {
    const { page } = await import('../.tessurix/' + route.id + '.mjs')
    site = siteOf(page) ?? {}
    settings = page
    if (![undefined, 'auto', false].includes(page.prerender)) throw Error("prerender in _routes.server.ts needs 'auto' or false")
    if (page.cacheComponents !== undefined && typeof page.cacheComponents !== 'boolean') throw Error('cacheComponents needs true or false')
    setBase(page.basePath)
    setSlash(page.trailingSlash)
    setAssets(page.assetPrefix)
    setCrossOrigin(page.crossOrigin)
    setLives(page.cacheLife)
    transitions = page.viewTransitions === true
    activity = page.cacheComponents === true
    if (page.partialPrefetching !== undefined && typeof page.partialPrefetching !== 'boolean') throw Error('partialPrefetching needs true or false')
    if (page.partialPrefetching && !activity) throw Error('partialPrefetching needs cacheComponents')
    eager = page.partialPrefetching === true
    stale = JSON.stringify(staleTimes(page.staleTimes))
    browserLog = JSON.stringify(browserLevel(page.logging))
    corner = JSON.stringify(indicator(page.devIndicators))
    for (const name of ['accounts', 'reactStrictMode', 'generateEtags', 'exposeTestingApi']) if (page[name] !== undefined && typeof page[name] !== 'boolean') throw Error(name + ' needs true or false')
    strict = page.reactStrictMode !== false
    scriptHashes(page.sri)
    vercel = vercelOptions(page)
    maps = page.browserSourceMaps === true && !process.env.TESSURIX_DEV_ID
    const { allow, maxAge, qualities, formats, widths, unoptimized, allowSVG } = imageSettings(page.images)
    images = await buildAssets(unoptimized ? false : page.images?.widths && widths, page.images?.qualities)
    // No file of public/ has this name.
    if (page.images?.qualities && !unoptimized) images[''] = qualities
    await prepareFonts(site.fonts)
    // Reports a wrong rule here instead of when the server starts.
    await compileRules(page)
    protectedPaths = page.protectedPaths ?? []
    const extra = unknownMetadata(site.metadata)
    if (extra) throw Error('Unknown metadata key: ' + extra)
    const path = process.env.TESSURIX_TARGET === 'vercel' ? '/_vercel/image' : '/_tessurix/image'
    if (formats.includes('image/avif')) await buildAvif(page.images?.qualities)
    if (allow.length || (page.images?.widths && !unoptimized)) remote = JSON.stringify(JSON.stringify({ allow: allow.map(({ whole }) => whole), widths, path, qualities, svg: allowSVG }))
    await writeFile('.tessurix/images.json', JSON.stringify({ allow, widths, maxAge, qualities, formats, allowSVG }))
  }
  if (intl) installIntl(() => import('../.tessurix/' + route.id + '.mjs'))
  if (middleware) guarded = pathMatcher((await import('../.tessurix/' + route.id + '.mjs')).page.matcher).covers
  const make = async () => {
    // The module runs in the build only when it has something to say.
    const levels = [source, ...(kind === 'page' ? [...layouts].reverse() : [])]
    if (!config && !middleware && !island && (await Promise.all(levels.map((file) => readFile(compiled(file), 'utf8')))).some((text) => /\b(maxDuration|preferredRegion)\b/.test(text))) {
      const { page, heads } = await import('../.tessurix/' + id + '.mjs')
      const nearest = (name) => [page, ...(kind === 'page' ? [...heads].reverse() : [])].find((item) => item[name] !== undefined)?.[name]
      const own = vercelOptions({ maxDuration: nearest('maxDuration'), preferredRegion: nearest('preferredRegion') })
      if (Object.keys(own).length) functions[id] = own
    }
    // Only these modules run in the build. The others may open a connection.
    const answers = api && (meta || /\b(prerender|revalidate|generateStaticParams)\b/.test(await readFile(compiled(source), 'utf8')))
    // --build-mode compile: nothing of the pages runs here. ssr/prerender.mjs makes them, or the first visit does.
    if (compileOnly) route.later = answers || kind === 'page' || undefined
    else if (answers) await generateAnswers(route, site, closed.protected, settings)
    if (kind === 'page' && !compileOnly) {
      await generateStatic(route, site, closed, settings)
      for (const hash of Object.values(route.og ?? {}).flatMap((images) => Object.values(images)))
        drawings['/_tessurix/og/' + hash + '.png'] = { type: 'image/png', hash }
    }
  }
  if (route.pending) closedPages.get(id).make = make
  else making.push(make)
}
await serverFiles(waiting)
await typed
let nextMake = 0
await Promise.all(
  Array.from({ length: Math.min(4, making.length) }, async () => {
    while (nextMake < making.length) await making[nextMake++]()
  }),
)
const exposed = packageActions.module([...scripts.values(), ...Object.values(chunks)].map(String))
if (exposed) {
  const id = routes.length
  await writeFile('.tessurix/package-actions.mjs', exposed)
  routes.push({ kind: 'api', segments: actionsPath.slice(1).split('/'), id, serverOnly: true, layouts: [], file: 'api/_tessurix.server.ts' })
  const notes = []
  const { outputFiles } = await bundle('package-actions', serverOptions(id, "import * as page from './.tessurix/package-actions.mjs'\nimport {render,frame,hydrated,settle,loaded} from './ssr/renderer.mjs'\nexport const intercepts=[],boundaries={},pictures={},wrappers=[],heads=[]\nexport {page,render,frame,hydrated,settle}\nawait loaded()", notes), notes, unchanged())
  await writeServer('.tessurix/' + id + '.mjs', markServer(outputFiles)[0].contents)
}
routes.sort((a, b) => bySegments(a.segments, b.segments) || a.id - b.id)
if (!hooks) {
  const client = await build({
    metafile: analyzing,
    ...(await navigation()),
    logOverride: { 'import-is-undefined': 'silent' },
    plugins: [browserHooks, adapter(true)],
    entryPoints: ['ssr/navigation.mjs'],
    ...footer,
    bundle: true,
    format: 'esm',
    ...compact,
    write: false,
  })
  scripts.set('navigation', client.outputFiles[0].contents)
  analysis?.browser(client.metafile, () => 'navigation.js', () => client.outputFiles[0].contents)
} else await browserFiles()
const assets = JSON.parse(await readFile('.tessurix/assets.json', 'utf8'))
await writeFile('.tessurix/assets.json', JSON.stringify({ ...assets, ...drawings }))
if (!files.includes('_routes.server.ts'))
  await writeFile('.tessurix/images.json', JSON.stringify({ ...imageSettings(), maxBytes: undefined, maxAge: undefined }))
await writeFile('.tessurix/shared.json', JSON.stringify([...new Set([...(await Promise.all(shared.values())), ...(oneReact ? [(await oneReact).name] : []), ...(oneZod ? (await oneZod).names : [])])].filter(Boolean).sort()))
// They are copied to the function, and have to be the ones of its system.
if (machine.size && process.env.TESSURIX_TARGET === 'vercel' && !(process.platform === 'linux' && process.arch === 'x64'))
  throw Error('Pacotes com código nativo precisam do build em Linux x64, como o da Vercel: ' + [...machine].join(', '))
await writeFile('.tessurix/vercel.json', JSON.stringify({ options: vercel, functions }))
await writeFile('.tessurix/externals.json', JSON.stringify([...externals].sort()))
await writeFile('.tessurix/files.json', JSON.stringify([...ownFiles]))
await writeFile('.tessurix/base.json', JSON.stringify([basePath(), assetPrefix(), trailingSlash()]))
await writeFile('.tessurix/chunks.json', JSON.stringify(chunks))
await writeFile('.tessurix/maps.json', JSON.stringify(sourceMaps))
await writeFile('.tessurix/draft', secret, { mode: 0o600 })
await writeFile('.tessurix/navigation.js', scripts.get('navigation'))
// Documents without client work still restore the theme and track connectivity.
// Keep the code in the build, never in the HTML supplied by the application.
let reading = ''
if (!hooks && !worker && !process.env.TESSURIX_DEV_ID) {
  const result = await build({
    stdin: { contents: "import './ssr/theme.mjs'; import './ssr/connection.mjs'; performance.mark('tessurix:boot')", resolveDir: process.cwd() },
    define: { __TX_BASE__: JSON.stringify(basePath()) },
    bundle: true,
    format: 'esm',
    ...compact,
    write: false,
  })
  reading = result.outputFiles[0].text
}
await writeFile('.tessurix/reading.js', reading)
await writeFile('.tessurix/routes.json', JSON.stringify(routes, null, 2))
if (compileOnly) await writeFile('.tessurix/compiled.json', JSON.stringify({ routes, assets: { ...assets, ...drawings } }))
if (analysis) await writeFile('.tessurix/analysis.json', JSON.stringify(analysis.report(routes, islands)))

if ((await styled)[0] !== 0) throw Error('Tailwind failed')
if (postcss) await writeFile('dist/style.css', await postcss.after(await readFile('dist/style.css', 'utf8'), resolve('src/style.css')))
for (const css of sheets) await appendFile('dist/style.css', '\n' + css)
if (modules.css) await appendFile('dist/style.css', '\n' + modules.css)
// The CSS of <style jsx>.
if (existsSync('.tessurix/scoped.json')) {
  const { css, early } = JSON.parse(await readFile('.tessurix/scoped.json', 'utf8'))
  const { code } = await transform(css, { loader: 'css', minifyWhitespace: true, minifySyntax: true })
  // @import only works before the rules.
  await writeFile('dist/style.css', early + (await readFile('dist/style.css', 'utf8')) + '\n' + code)
}
// Tailwind writes for its own browsers, which may be newer.
if (browsers.own) await writeFile('dist/style.css', (await transform(await readFile('dist/style.css', 'utf8'), { loader: 'css', target: browsers.target, minifyWhitespace: true, minifySyntax: true })).code)
if (salted) await appendFile('dist/style.css', salted)
if (basePath()) await writeFile('dist/style.css', withBase(await readFile('dist/style.css', 'utf8'), basePath()))
if (worker) {
  const code = await Promise.all(routes.filter(({ kind }) => kind !== 'island').map(({ id }) => readFile('.tessurix/' + id + '.mjs', 'utf8')))
  await buildWorker({
    ...workerOptions(settings.serviceWorker),
    entry: './dist/pages/_service-worker.js',
    options: { define: defines(true, false), ...tsconfig, ...compact, platform: 'browser', ...footer, plugins: [adapter(true)] },
    scripts: [...[...scripts].map(([name, text]) => [name + '.js', text]), ...Object.entries(chunks)],
    css: await readFile('dist/style.css'),
    code: code.join(''),
  })
} else if (settings.serviceWorker) throw Error('serviceWorker needs src/pages/_service-worker.ts')
// The standalone DOM demo shares one runtime with the bundled component library.
if ((await readdir('dist')).includes('ui.js'))
  await build({
    entryPoints: ['dist/ui.js'],
    bundle: true,
    allowOverwrite: true,
    outfile: 'dist/ui.js',
    format: 'esm',
    plugins: [
      {
        name: 'shared-runtime',
        setup(b) {
          b.onResolve({ filter: /runtime\.js$/ }, () => ({ path: './runtime.js', external: true }))
        },
      },
    ],
  })
if (!closedPages.size) await reuse.prune()
/** Builds the pages that somebody asked for. Returns what each one adds to the server that is running. */
export async function openPages(ids) {
  const list = ids.map((id) => closedPages.get(id))
  const before = [new Set(Object.keys(drawings)), new Set(Object.keys(chunks))]
  await serverFiles(list.map(({ file }) => file))
  for (const { route, make } of list) {
    delete route.pending
    try {
      await make()
    } catch (error) {
      route.pending = true
      throw error
    }
  }
  const added = (all, had) => Object.fromEntries(Object.entries(all).filter(([name]) => !had.has(name)))
  return { routes: list.map(({ route }) => route), assets: added(drawings, before[0]), chunks: added(chunks, before[1]) }
}
