// The files of other tools that a project may have: postcss.config, babel.config and the browsers of browserslist.
import { existsSync, readFileSync } from 'node:fs'
import { readFile } from 'node:fs/promises'
import { createRequire } from 'node:module'
import { join, relative, resolve } from 'node:path'
import { pathToFileURL } from 'node:url'

const ends = ['.ts', '.mts', '.cts', '.js', '.mjs', '.cjs']
const postcssFiles = [...ends.map((end) => 'postcss.config' + end), ...ends.map((end) => '.postcssrc' + end), '.postcssrc', '.postcssrc.json']
const babelFiles = ['.babelrc', '.babelrc.json', ...ends.map((end) => '.babelrc' + end), 'babel.config.json', ...ends.map((end) => 'babel.config' + end)]
/** The build reads them again when one changes. */
export const configFiles = [...postcssFiles, ...babelFiles, '.browserslistrc']

const missing = (name, use) => Error(use + ' precisa do pacote ' + name + '. Execute pnpm add -D ' + name)
const loaded = async (path) => {
  if (/(rc|\.json)$/.test(path)) return JSON.parse(await readFile(path, 'utf8'))
  const made = await import(pathToFileURL(path))
  return made.default ?? made
}
/** The build runs in a copy of the project, and the plugins know the files by the real place. */
const realOf = (root, path) => join(root, relative(resolve(), resolve(path)))
const packageOf = (root) => JSON.parse(readFileSync(join(root, 'package.json'), 'utf8'))
const resolver = (root, use) => {
  const local = createRequire(join(root, 'package.json'))
  return (name) => {
    try {
      return local.resolve(name)
    } catch {
      throw missing(name, use)
    }
  }
}

/** Tailwind has its own place in the build, which also joins the files of @import. */
const isTailwind = (name) => name === 'tailwindcss' || name === '@tailwindcss/postcss'
const done = new Set(['postcss-import', 'tailwindcss/nesting', 'tailwindcss/nesting/index.js'])
/**
 * The plugins of PostCSS. before(css, path): the ones that come before Tailwind, for each file. after(css, path): the others, for the
 * result. all(css, path): every one, for a CSS Module.
 */
export async function postcssSteps(root) {
  const own = packageOf(root).postcss
  const name = postcssFiles.find((file) => existsSync(join(root, file)))
  if (!name && !own) return
  const use = name ?? 'postcss, no package.json,'
  let config = name ? await loaded(join(root, name)) : own
  if (typeof config === 'function') config = await config({ env: process.env.TESSURIX_DEV_ID ? 'development' : 'production', cwd: root, options: {}, file: {} })
  const { plugins = [], parser, syntax, stringifier } = config ?? {}
  const list = Array.isArray(plugins) ? plugins : Object.entries(plugins).filter(([, options]) => options !== false)
  const find = resolver(root, use)
  const open = async (item) => {
    const [plugin, options] = Array.isArray(item) ? item : [item]
    if (options === false || !plugin) return
    if (typeof plugin !== 'string') return { name: plugin.postcssPlugin ?? (typeof plugin === 'function' ? plugin().postcssPlugin : ''), run: typeof plugin === 'function' && options !== undefined ? plugin(options) : plugin }
    if (isTailwind(plugin) || done.has(plugin)) return { name: plugin }
    const made = await import(pathToFileURL(find(plugin)))
    return { name: plugin, run: (made.default?.default ?? made.default ?? made)(...(options === undefined || options === true ? [] : [options])) }
  }
  const found = (await Promise.all(list.map(open))).filter(Boolean)
  const at = found.findIndex((item) => isTailwind(item.name))
  const runs = (items) => items.filter((item) => item.run && !isTailwind(item.name) && !done.has(item.name)).map((item) => item.run)
  if (!runs(found).length && !parser && !syntax) return
  const { default: postcss } = await import(pathToFileURL(find('postcss')))
  const named = async (value) => (typeof value === 'string' ? ((made) => made.default ?? made)(await import(pathToFileURL(find(value)))) : value)
  const words = { ...(parser && { parser: await named(parser) }), ...(syntax && { syntax: await named(syntax) }), ...(stringifier && { stringifier: await named(stringifier) }) }
  const step = (items, first) => {
    const own = runs(items)
    if (!own.length && !(first && Object.keys(words).length)) return (css) => css
    const processor = postcss(own)
    return async (css, path) => {
      const result = await processor.process(css, { from: realOf(root, path), to: realOf(root, path), map: false, ...(first && words) })
      for (const warning of result.warnings()) console.warn(warning.toString())
      return result.css
    }
  }
  return { before: step(at < 0 ? found : found.slice(0, at), true), after: step(at < 0 ? [] : found.slice(at + 1)), all: step(found, true) }
}

/** The build already reads TypeScript and JSX, and writes for the browsers of the project. */
const known = /^(next\/babel|@babel\/preset-(env|react|typescript)|@babel\/(env|react|typescript))$/
/** The plugins of Babel, for the files of src/. Returns (path, text) => { contents, loader }, or undefined without a configuration. */
export async function babelStep(root) {
  const pkg = packageOf(root)
  const name = babelFiles.find((file) => existsSync(join(root, file)))
  if (!name && !pkg.babel) return
  const use = name ?? 'babel, no package.json,'
  const envName = process.env.BABEL_ENV || (process.env.TESSURIX_DEV_ID ? 'development' : (process.env.NODE_ENV || 'production'))
  let config = name ? await loaded(join(root, name)) : pkg.babel
  if (typeof config === 'function') {
    const cache = Object.assign(() => {}, { forever() {}, never() {}, using: (fn) => fn(), invalidate: (fn) => fn() })
    const env = (value) => (value === undefined ? envName : typeof value === 'function' ? value(envName) : [value].flat().includes(envName))
    config = await config({ version: '7.29.0', cache, env, caller: () => false, assertVersion() {} })
  }
  const rest = ({ presets = [], ...options }) => ({ ...options, presets: presets.filter((item) => !known.test([item].flat()[0])) })
  const { env = {}, ...first } = config ?? {}
  const parts = [first, env[envName]].filter(Boolean).map(rest)
  const some = (item) => item.presets?.length || item.plugins?.length || item.overrides?.length
  if (!parts.some(some)) return
  const { transformAsync } = await import(pathToFileURL(resolver(root, use)('@babel/core')))
  const options = { ...parts[0], presets: parts.flatMap((item) => item.presets), plugins: parts.flatMap((item) => item.plugins ?? []), ...(first.overrides && { overrides: first.overrides.map(rest) }) }
  const seen = new Map()
  async function run(path, text) {
    const loader = path.endsWith('x') ? 'tsx' : 'ts'
    const { code } = await transformAsync(text, {
      ...options,
      envName,
      cwd: root,
      root,
      filename: realOf(root, path),
      babelrc: false,
      configFile: false,
      parserOpts: { ...options.parserOpts, plugins: [...(options.parserOpts?.plugins ?? []), 'typescript', ...(loader === 'tsx' ? ['jsx'] : []), 'decorators'] },
      sourceMaps: 'inline',
    })
    return { contents: code, loader }
  }
  return (path, text) => {
    const key = path + '\0' + text
    if (!seen.has(key)) seen.set(key, run(path, text))
    return seen.get(key)
  }
}

/** What Next.js writes for, when the project does not choose. */
const usual = ['chrome111', 'edge111', 'firefox111', 'safari16.4']
const engines = { chrome: 'chrome', and_chr: 'chrome', edge: 'edge', firefox: 'firefox', ff: 'firefox', and_ff: 'firefox', safari: 'safari', ios_saf: 'ios', ios: 'ios', opera: 'opera', op_mob: 'opera' }
/** The code of every page waits for its modules with await, which older browsers do not have. */
const least = { chrome: 89, edge: 89, firefox: 89, safari: 15, ios: 15, opera: 75 }
/** The oldest browsers of the project, in the words of esbuild. own: whether the project wrote them. */
export async function browserTargets(root) {
  const file = join(root, '.browserslistrc')
  const { browserslist: given } = packageOf(root)
  if (given === undefined && !existsSync(file)) return { target: usual, own: false }
  const env = process.env.TESSURIX_DEV_ID ? 'development' : 'production'
  let queries = given && !Array.isArray(given) && typeof given === 'object' ? (given[env] ?? given.defaults) : given
  const text = given === undefined ? readFileSync(file, 'utf8').replace(/#.*/g, '') : ''
  if (given === undefined && !/^\s*\[/m.test(text)) queries = text.split(/[\n,]/).map((line) => line.trim()).filter(Boolean)
  const oldest = new Map()
  const add = (name, version) => {
    const engine = engines[name.toLowerCase()]
    const number = Number.parseFloat(version)
    // "TP" is the next Safari.
    if (engine && !Number.isNaN(number) && !(oldest.get(engine) <= number)) oldest.set(engine, number)
  }
  const plain = [queries ?? []].flat().map((query) => /^(\w+)\s*(?:>=\s*)?(\d[\d.]*)$/.exec(query))
  if (queries && plain.every((found) => found && engines[found[1].toLowerCase()])) for (const [, name, version] of plain) add(name, version)
  else {
    const made = await import(pathToFileURL(resolver(root, 'browserslist')('browserslist')))
    for (const item of (made.default ?? made)(queries ?? undefined, { path: root, env })) add(...item.split(' '))
  }
  const below = [...oldest].filter(([name, version]) => version < least[name])
  if (below.length) console.warn('[tessurix] browserslist pede ' + below.map((item) => item.join(' ')).join(', ') + '. As páginas funcionam a partir de ' + below.map(([name]) => name + ' ' + least[name]).join(', '))
  for (const [name] of below) oldest.set(name, least[name])
  return oldest.size ? { target: [...oldest].map(([name, version]) => name + version), own: true } : { target: usual, own: false }
}
