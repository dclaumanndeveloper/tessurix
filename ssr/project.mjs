import { build, transform } from 'esbuild'
import { createRequire } from 'node:module'
import { existsSync, statSync } from 'node:fs'
import { readdir, readFile } from 'node:fs/promises'
import { dirname, join, relative, resolve, sep } from 'node:path'
import ts from './build-typescript.mjs'
import { addressIn, publishFile } from './build-styles.mjs'
import { compileSass, sassFile } from './sass.mjs'

// Build-time checks and transformations of the project files.
/** The files of a folder. A folder may have the name of a file, as in llms.mdx/[...path]/route.server.ts. */
export const filesOf = async (folder) =>
  (await readdir(folder, { recursive: true, withFileTypes: true }))
    .filter((item) => !item.isDirectory())
    .map((item) => relative(folder, join(item.parentPath, item.name)).split(sep).join('/'))
const source = async (pattern) =>
  (await filesOf('src'))
    .filter((file) => pattern.test(file))
    .sort()

/** Only names with the PUBLIC_ prefix reach the browser, with the value they had in the build. */
export async function publicVariables() {
  const names = new Set()
  for (const file of await source(/(?<!\.d)\.(tsx?|mdx?)$/))
    for (const [, name] of (await readFile('src/' + file, 'utf8')).matchAll(/process\.env\.(PUBLIC_\w+)/g))
      names.add(name)
  const define = {}
  for (const name of names) {
    const value = process.env[name]
    if (value === undefined) console.warn('[tessurix] ' + name + ' não está definida neste build')
    define['process.env.' + name] = value === undefined ? 'undefined' : JSON.stringify(value)
  }
  // Packages for Next.js read NEXT_PUBLIC_NAME. The project may have it, or only PUBLIC_NAME.
  for (const [key, value] of Object.entries(process.env)) {
    const [, name] = /^(?:NEXT_)?PUBLIC_(\w+)$/.exec(key) ?? []
    if (name) define['process.env.NEXT_PUBLIC_' + name] = JSON.stringify(process.env['NEXT_PUBLIC_' + name] ?? value)
  }
  return define
}
/**
 * Private variables in browser code are refused. Packages see an empty environment.
 * A module of both sides may read one where only the server arrives: typeof window === 'undefined' ? process.env.NAME : undefined.
 * given: the names that tessurix.compiler defines.
 */
export async function checkEnvironment(path, given = {}) {
  const contents = await readFile(path, 'utf8')
  if (!contents.includes('process')) return
  const { code } = await transform(contents, {
    define: { 'process.env': '__TX_ENV__', window: '"janela"' },
    minifyWhitespace: true,
    minifySyntax: true,
  })
  for (const [, name] of code.matchAll(/\b__TX_ENV__\b(?:\??\.(\w+))?/g)) {
    if (name === 'NODE_ENV' || name === 'NEXT_RUNTIME' || name?.startsWith('PUBLIC_') || Object.hasOwn(given, 'process.env.' + name)) continue
    throw Error(
      name
        ? name + ' is not available in the browser. Read it in a .server file, or rename it to PUBLIC_' + name
        : 'Use process.env.PUBLIC_NAME directly in browser code',
    )
  }
}
const isFile = (path) => existsSync(path) && statSync(path).isFile()
/**
 * The file that an import of the project names: dist/ has the compiled one, with the same path as in src/. It knows the paths and the
 * baseUrl of tsconfig.json, and the imports without the extension. Returns nothing for a package.
 */
export function importFinder(config = 'tsconfig.json') {
  const [src, dist] = [resolve('src'), resolve('dist')]
  const { options } = ts.parseJsonConfigFileContent(ts.readConfigFile(config, ts.sys.readFile).config ?? {}, { ...ts.sys, readDirectory: () => [] }, process.cwd())
  const base = resolve(options.baseUrl ?? options.pathsBasePath ?? '.')
  const paths = Object.entries(options.paths ?? {}).map(([name, targets]) => [name.split('*'), targets])
  // The most exact name wins, as in TypeScript.
  paths.sort(([a], [b]) => a.length - b.length || b[0].length - a[0].length)
  const places = (spec) => {
    for (const [[before, after], targets] of paths) {
      if (after === undefined ? spec !== before : !(spec.length >= before.length + after.length && spec.startsWith(before) && spec.endsWith(after))) continue
      const part = after === undefined ? '' : spec.slice(before.length, spec.length - after.length)
      return targets.map((target) => resolve(base, target.replace('*', () => part)))
    }
    return options.baseUrl === undefined ? [] : [resolve(base, spec)]
  }
  // With moduleSuffixes: ['.web', ''], ./button names button.web.tsx when there is one.
  const suffixes = options.moduleSuffixes ?? ['']
  const find = (place) => {
    const path = place === src || place.startsWith(src + sep) ? dist + place.slice(src.length) : place
    const bare = path.replace(/\.[cm]?[jt]sx?$/, '')
    const tried = suffixes.flatMap((end) => (end ? [bare + end + '.js', join(path, 'index' + end + '.js')] : [...(bare === path ? [] : [bare + '.js']), path, path + '.js', join(path, 'index.js')]))
    return tried.find(isFile) ?? (path === place ? undefined : isFile(place) ? path : undefined)
  }
  return (spec, folder) => {
    if (/^\.{0,2}\/|^\.{1,2}$/.test(spec)) return spec[0] === '/' ? undefined : find(resolve(folder, spec.replace(/\?.*$/, '')))
    for (const place of places(spec.replace(/\?.*$/, ''))) {
      const found = find(place)
      if (found) return found
    }
  }
}
export const pictureFile = /\.(png|jpe?g|webp|avif|gif|svg|ico|bmp)$/i
/** 'leaflet/dist/images/marker-icon.png': a picture of a package. */
export function packagePicture(spec) {
  try {
    return createRequire(resolve('package.json')).resolve(spec.replace(/\?.*$/, ''))
  } catch {}
}
/**
 * Images that the code imports: path in the disk -> { src, width, height }.
 * One of src/ goes to public/_media with the hash of its content in the name. One of public/ keeps its address.
 */
export async function importedImages(finder, outside = []) {
  const found = new Map()
  const add = async (path) => {
    const data = await readFile(path)
    const shared = path.startsWith(resolve('public') + sep)
    const src = shared ? path.slice(resolve('public').length).split(sep).join('/') : await publishFile(path, data)
    const { default: sharp } = await import('sharp')
    // Some formats, such as .ico, have no size here.
    const { width, height, orientation } = await sharp(data).metadata().catch(() => ({}))
    const turned = orientation >= 5
    found.set(path, { src, ...(width && { width: turned ? height : width, height: turned ? width : height }) })
  }
  const inTexts = !!JSON.parse(await readFile('package.json', 'utf8')).tessurix?.mdx?.docs
  for (const file of [...(await source(/(?<!\.d)\.(tsx?|mdx?)$/)).map((name) => resolve('src', name)), ...outside.filter((name) => /\.(tsx?|mdx?)$/.test(name))]) {
    const text = await readFile(file, 'utf8')
    for (const [, spec] of text.matchAll(/(?:\bfrom\s*|\bimport\s*\(\s*|\bimport\s+)['"]([^'"\n]+)['"]/g)) {
      if (!pictureFile.test(spec)) continue
      const place = /^\.{1,2}\//.test(spec) ? resolve(dirname(file), spec) : (finder(spec) ?? packagePicture(spec))
      const path = place?.startsWith(resolve('dist') + sep) ? resolve('src', place.slice(resolve('dist').length + 1)) : place
      if (!path || found.has(path)) continue
      // An import inside a comment or a text does not stop the build. The real one fails in the bundle.
      if (!existsSync(path)) continue
      await add(path)
    }
    // ![Tela](./tela.png) in a text of the documentation, and in the ones that it includes.
    if (!inTexts || !/\.mdx?$/.test(file)) continue
    const texts = [resolve(process.env.TESSURIX_ROOT ?? '.', relative(resolve(), file))]
    for (const path of texts) {
      const own = path === texts[0] ? text : await readFile(path, 'utf8').catch(() => '')
      for (const [, name] of own.matchAll(/<include[^>]*>\s*([^<#\s]+\.mdx?)/g)) if (!texts.includes(resolve(dirname(path), name))) texts.push(resolve(dirname(path), name))
      for (const [, one, two] of own.matchAll(/!\[[^\]\n]*\]\(\s*(?:<([^>\n]+)>|([^)\s]+))/g)) {
        const place = pictureOf(one ?? two, path)
        if (place && !found.has(place) && existsSync(place)) await add(place)
      }
    }
  }
  return found
}
/** The file of a picture that a text names, or undefined when it is of another site. */
export function pictureOf(address, text) {
  const [name] = address.split(/[?#]/)
  if (!pictureFile.test(name) || /^([a-z][\w+.-]*:|\/\/)/i.test(name)) return
  let plain = name
  try {
    plain = decodeURI(name)
  } catch {}
  return plain.startsWith('/') ? join(resolve('public'), plain) : resolve(dirname(text), plain)
}
/** All modules in one pass, so names never collide and are the same on the server and in the browser. */
/** change(css, path): the plugins of PostCSS. */
export async function cssModules(change, target) {
  const files = await source(/\.module\.(css|s[ac]ss)$/)
  if (!files.length) return { names: {}, css: '' }
  const styled = (css, path) => change?.(css, path.startsWith(resolve('dist') + sep) ? resolve('src', relative(resolve('dist'), path)) : path) ?? css
  const { outputFiles } = await build({
    target,
    stdin: {
      contents:
        files.map((file, i) => 'import m' + i + ' from ' + JSON.stringify('./dist/' + file)).join('\n') +
        '\nexport default [' +
        files.map((_, i) => 'm' + i) +
        ']',
      resolveDir: process.cwd(),
    },
    bundle: true,
    format: 'esm',
    write: false,
    outdir: 'modules',
    plugins: [
      {
        name: 'sass',
        setup: (b) =>
          b.onLoad({ filter: sassFile }, async ({ path }) => ({
            contents: await styled(await compileSass(resolve('src', path.slice(resolve('dist').length + 1))), path),
            loader: 'local-css',
          })),
      },
      ...(change ? [{ name: 'postcss', setup: (b) => b.onLoad({ filter: /\.css$/ }, async ({ path }) => ({ contents: await styled(await readFile(path, 'utf8'), path), loader: /\.module\.css$/.test(path) ? 'local-css' : 'css' })) }] : []),
      {
        // An address that starts with / comes from public/, so it stays as written. The other files are beside the styles.
        name: 'public-urls',
        setup: (b) => b.onResolve({ filter: /.*/ }, async ({ kind, path, resolveDir }) => {
          if (kind !== 'url-token') return
          const folder = resolve('src', relative(resolve('dist'), resolveDir))
          return { path: (await addressIn(folder, path)) ?? path, external: true }
        }),
      },
    ],
    minifyWhitespace: true,
    minifySyntax: true,
  })
  const text = (type) => outputFiles.find((file) => file.path.endsWith(type))?.text ?? ''
  const { default: maps } = await import(
    'data:text/javascript;base64,' + Buffer.from(text('.js')).toString('base64')
  )
  return {
    names: Object.fromEntries(files.map((file, i) => [resolve('dist', file), maps[i]])),
    css: text('.css'),
  }
}
