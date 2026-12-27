// What the code asks of the build in the words of Turbopack and of Vite: import.meta.glob, the comments of import() and
// "with { turbopackLoader }". Each one becomes an ordinary import, so the rest of the build has no rule for them.
import { existsSync, readdirSync, statSync } from 'node:fs'
import { copyFile, mkdir, readdir, readFile, writeFile } from 'node:fs/promises'
import { createRequire } from 'node:module'
import { dirname, join, posix, relative, resolve, sep } from 'node:path'

/** The TypeScript of the project, so the CLI installs no package. A command may only go to its folder after this file starts. */
let ts
const start = () => {
  ts ??= createRequire(join(process.cwd(), 'package.json'))('typescript')
}

const slash = (path) => path.split(sep).join('/')
const asks = /\bimport\.meta\.glob|\b(turbopack|webpack)(Ignore|Optional)\b|\bwith\s*\{/
const text = JSON.stringify

/** The value of literals, or an error for what is only known when the code runs. */
function literal(node) {
  if (ts.isAsExpression(node) || ts.isSatisfiesExpression(node) || ts.isParenthesizedExpression(node)) return literal(node.expression)
  if (ts.isStringLiteralLike(node)) return node.text
  if (node.kind === ts.SyntaxKind.TrueKeyword) return true
  if (node.kind === ts.SyntaxKind.FalseKeyword) return false
  if (ts.isIdentifier(node) && node.text === 'undefined') return undefined
  if (ts.isArrayLiteralExpression(node)) return node.elements.map(literal)
  if (ts.isObjectLiteralExpression(node) && node.properties.every((item) => ts.isPropertyAssignment(item) && !ts.isComputedPropertyName(item.name)))
    return Object.fromEntries(node.properties.map((item) => [item.name.text, literal(item.initializer)]))
  throw Error('takes only fixed texts, because it is read in the build')
}

const safe = (letter) => letter.replace(/[\\^$.*+?()[\]{}|]/g, '\\$&')
/** *, **, ?, [abc] and {a,b}. */
export function globExpression(glob, { caseSensitive = true } = {}) {
  let out = ''
  let deep = 0
  for (let at = 0; at < glob.length; at++) {
    const letter = glob[at]
    if (letter === '*' && glob[at + 1] === '*') {
      const whole = (!at || glob[at - 1] === '/') && (glob[at + 2] === '/' || at + 2 === glob.length)
      out += whole && glob[at + 2] === '/' ? '(?:[^/]+/)*' : '.*'
      at += whole && glob[at + 2] === '/' ? 2 : 1
    } else if (letter === '*') out += '[^/]*'
    else if (letter === '?') out += '[^/]'
    else if (letter === '[' && glob.indexOf(']', at + 2) > 0) {
      const end = glob.indexOf(']', at + 2)
      out += '[' + glob.slice(at + 1, end).replace(/^!/, '^').replace(/[\\[]/g, '\\$&') + ']'
      at = end
    } else if (letter === '{') {
      deep++
      out += '(?:'
    } else if (letter === '}' && deep) {
      deep--
      out += ')'
    } else out += letter === ',' && deep ? '|' : safe(letter)
  }
  return new RegExp('^' + out + '$', caseSensitive ? '' : 'i')
}
const skipped = new Set(['.git', '.tessurix', '.next', '.vercel', 'node_modules'])
/** Every file below a folder of the project, as paths from its root. */
function filesBelow(root, folder, packages) {
  const found = []
  const visit = (path) => {
    if (!existsSync(join(root, path))) return
    for (const item of readdirSync(join(root, path), { withFileTypes: true })) {
      const name = path ? path + '/' + item.name : item.name
      if (item.isDirectory()) {
        if (!skipped.has(item.name) || (packages && item.name === 'node_modules')) visit(name)
      } else found.push(name)
    }
  }
  visit(folder)
  return found
}

/** from: the file that asks, from the root of the project. Returns [key, path from the root], and the folders to watch. */
export function globFiles(root, from, patterns, { base, caseSensitive, globRoot = '' } = {}) {
  const top = globRoot && globRoot + '/'
  const near = base === undefined ? posix.dirname(from) : base.startsWith('/') ? top + base.slice(1) : posix.join(posix.dirname(from), base)
  const folders = new Set()
  const rules = [patterns].flat().map((given) => {
    const not = given.startsWith('!')
    const pattern = not ? given.slice(1) : given
    if (!not && base === undefined && !/^(\/|\.\.?\/)/.test(pattern)) throw Error('needs patterns that start with ./, ../ or /, and not ' + text(given))
    const fixed = pattern.startsWith('/')
    // A pattern to leave files out, such as !**/*.test.js, looks in every folder.
    const place = fixed ? top + pattern.slice(1) : not && pattern.startsWith('**') ? pattern : posix.join(near, pattern)
    if (place.startsWith('../')) throw Error('does not read files outside the project: ' + given)
    if (!not) {
      const [start] = /^[^*?[{]*/.exec(place)
      folders.add(start.slice(0, Math.max(0, start.lastIndexOf('/'))))
    }
    return { not, fixed, match: globExpression(place, { caseSensitive }), packages: place.includes('node_modules') }
  })
  const seen = new Set()
  const found = new Map()
  const packages = rules.some((rule) => !rule.not && rule.packages)
  for (const folder of folders)
    for (const path of filesBelow(root, folder === '.' ? '' : folder, packages)) {
      if (seen.has(path) || path === from || /\.d\.[cm]?ts$/.test(path)) continue
      seen.add(path)
      const rule = rules.find((item) => !item.not && item.match.test(path))
      if (!rule || rules.some((item) => item.not && item.match.test(path))) continue
      const key = posix.relative(near, path)
      found.set(rule.fixed ? '/' + path.slice(top.length) : key.startsWith('../') ? key : './' + key, path)
    }
  const order = (a, b) => Buffer.compare(Buffer.from(a), Buffer.from(b))
  return { files: [...found].sort(([a], [b]) => order(a, b)), folders: [...folders].map((path) => (path === '.' ? '' : path)) }
}
function queryOf(query) {
  if (query === undefined) return ''
  if (typeof query === 'object') return '?' + new URLSearchParams(Object.entries(query).map(([key, value]) => [key, String(value)]))
  return query && !query.startsWith('?') ? '?' + query : query
}

/** The arguments of import.meta.glob. */
export function globRequest(node) {
  start()
  const [patterns, given] = node.arguments
  const settings = given ? literal(given) : {}
  if (settings.as !== undefined) throw Error('has no option "as". Use query')
  return { patterns: literal(patterns), settings }
}
/** One file. path: from the root of the project. globRoot: the folder that / names in import.meta.glob. */
export function bundlerSyntax(code, path, { root, options = {}, globRoot }) {
  start()
  if (!asks.test(code)) return
  const source = ts.createSourceFile(path, code, ts.ScriptTarget.Latest, true, /x$/.test(path) ? ts.ScriptKind.TSX : /\.[cm]?js$/.test(path) ? ts.ScriptKind.JSX : ts.ScriptKind.TS)
  const edits = []
  const imports = []
  const result = { files: new Set(), folders: new Set(), rules: [], types: new Set() }
  const folder = posix.dirname(path)
  const fail = (node, message) => {
    const { line, character } = source.getLineAndCharacterOfPosition(node.getStart())
    throw Error(`${path}:${line + 1}:${character + 1} ${message}`)
  }
  const replace = (node, next) => {
    // The lines stay, so an error has the right place.
    const lines = node.getText().split('\n').length - 1
    edits.push([node.getStart(), node.end, next + '\n'.repeat(Math.max(0, lines - (next.split('\n').length - 1)))])
  }
  const nearby = (target) => {
    if (target.startsWith('node_modules/') || target.includes('/node_modules/')) return slash(join(root, target))
    const name = posix.relative(folder, target)
    return name.startsWith('../') ? name : './' + name
  }
  /** The rule of one import, found by its query. */
  const ruled = (rule) => {
    const query = '?tx-' + result.rules.length + '-' + path.replace(/\W+/g, '-')
    result.rules.push({ ...rule, condition: { query } })
    return query
  }
  function glob(node) {
    try {
      const { patterns, settings } = globRequest(node)
      const found = globFiles(root, path, patterns, { ...settings, globRoot })
      for (const name of found.folders) if (name !== 'src' && !name.startsWith('src/')) result.folders.add(name)
      const query = queryOf(settings.query)
      if (query === '?raw') result.raw = true
      const { eager, import: name } = settings
      const lines = found.files.map(([key, target], index) => {
        if (target !== 'src' && !target.startsWith('src/') && !target.includes('node_modules/')) result.files.add(target)
        const spec = text(nearby(target) + query)
        if (!eager) return `${text(key)}:()=>import(${spec})${name && name !== '*' ? `.then((all)=>all[${text(name)}])` : ''}`
        const local = `__glob${node.getStart()}_${index}`
        imports.push(name && name !== '*' ? `import {${name === 'default' || /^[\w$]+$/.test(name) ? name : text(name)} as ${local}} from ${spec}` : `import * as ${local} from ${spec}`)
        return `${text(key)}:${local}`
      })
      replace(node, `({${lines.join(',')}})`)
    } catch (error) {
      fail(node, 'import.meta.glob ' + error.message)
    }
  }
  const comment = (node) => {
    const start = node.getFullStart()
    return (ts.getLeadingCommentRanges(code, start) ?? ts.getTrailingCommentRanges(code, start) ?? []).map(({ pos, end }) => code.slice(pos, end)).join(' ')
  }
  const missing = (spec) => {
    if (/^\.{0,2}\//.test(spec) && existsSync(resolve(root, folder, spec.replace(/\?.*$/, '')))) return false
    if (ts.resolveModuleName(spec, join(root, path), options, ts.sys).resolvedModule) return false
    try {
      createRequire(join(root, path)).resolve(spec)
      return false
    } catch {
      return true
    }
  }
  const lost = (spec) => `Object.assign(Error(${text("Cannot find module '" + spec + "'")}),{code:'MODULE_NOT_FOUND'})`
  /** import(), require(), require.resolve(), new Worker() and new URL() with a comment before the first argument. */
  function commented(node) {
    const [first] = node.arguments ?? []
    if (!first) return
    const called = node.expression.getText()
    const dynamic = node.expression.kind === ts.SyntaxKind.ImportKeyword
    const asked = /^require(\.resolve)?$/.test(called)
    const made = ts.isNewExpression(node) && /(^|\.)(URL|(Shared)?Worker)$/.test(called)
    if (!dynamic && !asked && !made) return
    const said = comment(first)
    if (/\b(turbopack|webpack)Ignore\s*:\s*true\b/.test(said)) {
      // The bundler knows this comment, and leaves an indirect call alone.
      if (dynamic) edits.push([first.getFullStart(), first.getStart(), '/* webpackIgnore: true */ '])
      else if (asked) edits.push([node.expression.getStart(), node.expression.end, `(0,${called})`])
      else edits.push([first.getStart(), first.getStart(), '(0,'], [first.end, first.end, ')'])
      return
    }
    if (!/\bturbopackOptional\s*:\s*true\b/.test(said) || made || !ts.isStringLiteralLike(first) || !missing(first.text)) return
    replace(node, dynamic ? `Promise.reject(${lost(first.text)})` : `(()=>{throw ${lost(first.text)}})()`)
  }
  function attributes(node) {
    const spec = node.moduleSpecifier
    const values = Object.fromEntries(node.attributes.elements.map((item) => [item.name.text, literal(item.value)]))
    const { turbopackLoader: loader, turbopackLoaderOptions: given, turbopackAs: as, turbopackModuleType: module, type } = values
    let rule
    if (loader) {
      let options
      try {
        options = given === undefined ? undefined : JSON.parse(given)
      } catch {
        fail(node.attributes, 'turbopackLoaderOptions needs a JSON')
      }
      rule = { loaders: [options ? { loader, options } : loader], ...(as && { as }), ...(module && { type: module }) }
    } else if (as || module) rule = { ...(as && { as }), ...(module && { type: module }) }
    else if (type === 'text' || type === 'bytes') rule = { type }
    if (!rule) return
    const end = /\.(\w+)$/.exec(spec.text)?.[1]
    if (end && !/^[cm]?[jt]sx?$/.test(end)) result.types.add(end)
    edits.push([spec.getStart(), node.attributes.end, text(spec.text + ruled(rule))])
  }
  ;(function visit(node) {
    if (ts.isCallExpression(node) && node.expression.getText() === 'import.meta.glob') return glob(node)
    if (ts.isCallExpression(node) || ts.isNewExpression(node)) commented(node)
    if ((ts.isImportDeclaration(node) || ts.isExportDeclaration(node)) && node.attributes) attributes(node)
    ts.forEachChild(node, visit)
  })(source)
  if (!edits.length) return
  let next = code
  for (const [start, end, piece] of edits.sort((a, b) => b[0] - a[0] || b[1] - a[1])) next = next.slice(0, start) + piece + next.slice(end)
  // An import is read first wherever it is, and at the end it does not move the lines.
  if (imports.length) next += '\n;' + imports.join(';')
  return { ...result, text: next }
}

/** What a script or a page outside src/ imports from the project. */
async function besides(root, path) {
  if (!/\.([cm]?[jt]sx?|mdx?)$/.test(path)) return []
  const found = []
  for (const [, spec] of (await readFile(join(root, path), 'utf8')).matchAll(/(?:\bfrom\s*|\bimport\s*\(?\s*)['"](\.\.?\/[^'"\n?]+)/g)) {
    const near = posix.join(posix.dirname(path), spec)
    const name = [near, ...['.ts', '.tsx', '.js', '.jsx', '/index.ts', '/index.tsx', '/index.js'].map((end) => near + end), near.replace(/\.js$/, '.ts'), near.replace(/\.js$/, '.tsx')].find((item) => existsSync(join(root, item)) && statSync(join(root, item)).isFile())
    if (name && !name.startsWith('../') && !name.startsWith('src/')) found.push(name)
  }
  return found
}
/**
 * The whole project. stage: the copy that the build compiles. types: endings of files that an import turns into a module.
 * write() changes the copy, after the types were checked, and gives the files outside src/ that the build reads.
 */
export async function bundlerPlan(root, stage, config = 'tsconfig.json') {
  start()
  const { options } = ts.parseJsonConfigFileContent(ts.readConfigFile(join(root, config), ts.sys.readFile).config ?? {}, { ...ts.sys, readDirectory: () => [] }, root)
  const { globRoot } = JSON.parse(await readFile(join(root, 'package.json'), 'utf8')).tessurix ?? {}
  if (globRoot !== undefined && !/^\w[\w.-]*(\/[\w-][\w.-]*)*$/.test(globRoot)) throw Error('tessurix.globRoot takes a folder of the project, such as "src"')
  const found = []
  const read = async (name) => bundlerSyntax(await readFile(join(stage, 'src', name), 'utf8'), 'src/' + name, { root, options, globRoot })
  const from = join(stage, 'src')
  const names = (await readdir(from, { recursive: true, withFileTypes: true })).flatMap((item) => (item.isDirectory() ? [] : slash(relative(from, join(item.parentPath, item.name)))))
  for (const name of names.sort()) {
    if (!/(?<!\.d)\.([cm]?[jt]s|[jt]sx)$/.test(name) || !existsSync(join(root, 'src', name))) continue
    const made = await read(name)
    if (made) found.push([name, made])
  }
  const all = (key) => [...new Set(found.flatMap(([, made]) => [...made[key]]))].sort()
  return {
    types: all('types'),
    folders: all('folders'),
    async write() {
      // Another step may have changed the file since then.
      for (const [name] of found) await writeFile(join(stage, 'src', name), (await read(name)).text)
      const files = new Set(all('files'))
      for (const path of files) {
        for (const near of await besides(root, path)) files.add(near)
        const target = join(stage, path)
        if (existsSync(target)) continue
        await mkdir(dirname(target), { recursive: true })
        await copyFile(join(root, path), target)
      }
      const rules = found.flatMap(([, made]) => made.rules)
      const raw = found.some(([, made]) => made.raw)
      if (rules.length || raw) {
        const file = join(stage, 'package.json')
        const pkg = JSON.parse(await readFile(file, 'utf8'))
        const given = pkg.tessurix?.loaders ?? {}
        const whole = Array.isArray(given['*']) && !given['*'].some((item) => item?.loaders || item?.type || item?.as) ? [{ loaders: given['*'] }] : [given['*'] ?? []].flat()
        const { '*': _, ...rest } = given
        // The rule of one import comes before the ones of the project, and ?raw after them.
        pkg.tessurix = { ...pkg.tessurix, loaders: { ...(rules.length && { '*': [...rules, ...whole] }), ...rest, ...(!rules.length && whole.length && { '*': whole }), ...(raw && { '**': { type: 'text', condition: { query: '?raw' } } }) } }
        await writeFile(file, JSON.stringify(pkg))
      }
      return [...files]
    },
  }
}
