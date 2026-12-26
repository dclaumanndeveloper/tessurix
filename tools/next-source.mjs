// Reads a Next.js project: files, imports and where each file runs.
import { onlyForms, onlyPassed } from './next-rules.mjs'
import { readPages } from './next-pages.mjs'
import { requestFile } from './next-intl.mjs'
import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs'
import { dirname, extname, join, posix, relative, resolve, sep } from 'node:path'
import { createRequire } from 'node:module'

/** The TypeScript of the project where the command runs, so the CLI installs no package. */
export const ts = createRequire(join(process.cwd(), 'package.json'))('typescript')

export const slash = (path) => path.split(sep).join('/')
export const walk = (node, visit) => {
  visit(node)
  ts.forEachChild(node, (child) => walk(child, visit))
}
const directive = (statements, text) =>
  statements.some((s, i) => i < 3 && ts.isExpressionStatement(s) && ts.isStringLiteral(s.expression) && s.expression.text === text)
const exported = (node) => !!ts.getModifiers?.(node)?.some((m) => m.kind === ts.SyntaxKind.ExportKeyword)
const byDefault = (node) => !!ts.getModifiers?.(node)?.some((m) => m.kind === ts.SyntaxKind.DefaultKeyword)

/** Kind of each export: 'type' or 'value'. */
function exportsOf(source) {
  const found = new Map()
  const types = new Set()
  for (const node of source.statements)
    if (ts.isInterfaceDeclaration(node) || ts.isTypeAliasDeclaration(node)) types.add(node.name.text)
  for (const node of source.statements) {
    if (ts.isExportAssignment(node)) found.set('default', 'value')
    else if (ts.isExportDeclaration(node) && node.exportClause && ts.isNamedExports(node.exportClause))
      for (const item of node.exportClause.elements)
        found.set(item.name.text, node.isTypeOnly || item.isTypeOnly || types.has((item.propertyName ?? item.name).text) ? 'type' : 'value')
    else if (!exported(node)) continue
    else if (ts.isVariableStatement(node))
      for (const { name } of node.declarationList.declarations) {
        if (ts.isIdentifier(name)) found.set(name.text, 'value')
        else for (const item of name.elements) if (item.name && ts.isIdentifier(item.name)) found.set(item.name.text, 'value')
      }
    else if (node.name) found.set(byDefault(node) ? 'default' : node.name.text, types.has(node.name.text) ? 'type' : 'value')
    else found.set('default', 'value')
  }
  return found
}

const skipped = new Set(['node_modules', '.next', '.git', 'dist', 'out', '.vercel', 'public'])
export function readProject(root) {
  const base = resolve(root)
  const folders = (names) => names.map((path) => join(base, path)).find((path) => existsSync(path) && statSync(path).isDirectory())
  const own = folders(['app', 'src/app'])
  if (!own && !folders(['pages', 'src/pages'])) throw Error('Expected app/, src/app/, pages/ or src/pages/')
  const app = own ?? join(base, 'app')
  const configFile = ['tsconfig.json', 'jsconfig.json'].map((name) => join(base, name)).find((path) => existsSync(path))
  const options = configFile ? (ts.readConfigFile(configFile, (path) => readFileSync(path, 'utf8')).config?.compilerOptions ?? {}) : {}
  const folder = resolve(base, options.baseUrl ?? '.')
  const aliases = Object.entries(options.paths ?? {}).map(([from, to]) => [from, to[0]])
  const files = new Map()
  const all = []
  ;(function list(dir) {
    for (const entry of readdirSync(dir, { withFileTypes: true })) {
      if (entry.isSymbolicLink() || skipped.has(entry.name)) continue
      if (entry.isDirectory()) list(join(dir, entry.name))
      else if (entry.isFile()) all.push(join(dir, entry.name))
    }
  })(base)

  /** Path that an import names, with the aliases of tsconfig. */
  function locate(from, name) {
    let target
    if (/^\.\.?(\/|$)/.test(name)) target = resolve(dirname(from), name)
    else
      for (const [pattern, to] of aliases) {
        const [before, after = ''] = pattern.split('*')
        if (pattern.includes('*') ? name.startsWith(before) && name.endsWith(after) : name === pattern) {
          target = resolve(folder, to.replace('*', () => name.slice(before.length, name.length - after.length)))
          break
        }
      }
    return target
  }
  /** Path of the project file that an import names. undefined for packages. */
  function find(from, name) {
    const target = locate(from, name)
    if (!target) return
    const plain = target.replace(/\.(m?js|jsx)$/, '')
    for (const path of [target, ...['.tsx', '.ts', '.jsx', '.js', '.mjs'].map((ext) => target + ext), plain + '.ts', plain + '.tsx',
      ...['.tsx', '.ts', '.jsx', '.js'].map((ext) => join(target, 'index' + ext))])
      if (!relative(base, path).startsWith('..') && existsSync(path) && statSync(path).isFile()) return path
  }
  /** text: a part of the file, already separated. */
  function open(path, text = readFileSync(path, 'utf8'), name = slash(relative(base, path))) {
    if (files.has(path)) return files.get(path)
    const source = ts.createSourceFile(path, text, ts.ScriptTarget.Latest, true, /\.(tsx?|mts)$/.test(name) && !name.endsWith('x') ? ts.ScriptKind.TS : ts.ScriptKind.TSX)
    let jsx = /\.(tsx|jsx)$/.test(name)
    // JavaScript may have JSX in any file.
    if (!jsx && name.endsWith('.js')) walk(source, (node) => { if (ts.isJsxOpeningLikeElement(node) || ts.isJsxFragment(node)) jsx = true })
    const file = {
      path,
      name,
      text,
      source,
      tsx: jsx,
      client: directive(source.statements, 'use client'),
      actions: directive(source.statements, 'use server'),
      exports: exportsOf(source),
      imports: [],
      // import('./file'), usually inside dynamic().
      later: [],
      server: false,
      browser: false,
    }
    files.set(path, file)
    for (const node of source.statements) {
      if (!(ts.isImportDeclaration(node) || ts.isExportDeclaration(node)) || !node.moduleSpecifier) continue
      const spec = node.moduleSpecifier.text
      const target = find(path, spec)
      const code = target && /\.(m?[jt]s|[jt]sx)$/.test(target)
      file.imports.push({ node, spec, target, file: code ? open(target) : undefined })
    }
    walk(source, (node) => {
      if (!ts.isCallExpression(node) || node.expression.kind !== ts.SyntaxKind.ImportKeyword || !node.arguments[0] || !ts.isStringLiteralLike(node.arguments[0])) return
      const target = find(path, node.arguments[0].text)
      if (target && /\.(m?[jt]s|[jt]sx)$/.test(target)) file.later.push({ node, file: open(target) })
    })
    return file
  }
  const onlyTypes = ({ node, file }) => {
    if (ts.isExportDeclaration(node)) return node.isTypeOnly
    const clause = node.importClause
    if (!clause) return false
    if (clause.isTypeOnly) return true
    if (clause.name || !clause.namedBindings || !ts.isNamedImports(clause.namedBindings)) return false
    return clause.namedBindings.elements.every((item) => item.isTypeOnly || file?.exports.get((item.propertyName ?? item.name).text) === 'type')
  }

  const routes = []
  const other = []
  for (const path of all) {
    const inside = slash(relative(app, path))
    if (inside.startsWith('..')) continue
    const match = /^(.*\/)?(page|layout|loading|error|not-found|route|template|default|global-error|icon|apple-icon|opengraph-image|twitter-image)\.(tsx?|jsx?)$/.exec(inside)
    const parts = (match?.[1] ?? '').split('/').filter(Boolean)
    if (match && !parts.some((part) => part.startsWith('_'))) routes.push({ kind: match[2], parts, file: open(path) })
    else if (/^(favicon\.ico|(icon|apple-icon|opengraph-image|twitter-image)[\w-]*(\.alt)?\.\w+|robots\.\w+|sitemap\.\w+|manifest\.\w+)$/.test(inside.split('/').at(-1)))
      other.push({ path, name: slash(relative(base, path)), inside })
  }
  const pages = readPages(base, all, open)
  // next-intl: the texts of each request, which no file imports.
  const texted = requestFile(base)
  const request = texted && open(texted)
  if (request) Object.assign(request, { place: 'src/pages/_intl', request: true })
  const servers = pages ? [...pages.api.map(({ file }) => file), ...[...pages.pages, ...Object.values(pages.special)].flatMap(({ data }) => data ?? [])] : []
  for (const route of pages?.api ?? []) routes.push({ kind: 'route', ...route, pages: true })
  // A component that sends an action, and awaits nothing, works the same as a client component.
  for (const file of files.values()) {
    if (!file.tsx || file.client || routes.some((route) => route.file === file)) continue
    const sends = file.imports.some((item) => item.file?.actions && !onlyTypes(item))
    let waits = false
    walk(file.source, (node) => {
      if (ts.isAwaitExpression(node) || (ts.isExpressionStatement(node) && ts.isStringLiteral(node.expression) && node.expression.text === 'use server')) waits = true
    })
    // Forms work on the server, also without JavaScript.
    const names = file.imports.flatMap((item) => (item.file?.actions && !onlyTypes(item) ? (item.node.importClause?.namedBindings?.elements ?? []).map((el) => el.name.text) : []))
    if (sends && !waits && !(names.length && (onlyForms(file, names) || onlyPassed(file, names).fine))) file.client = file.promoted = true
  }
  const sheets = all.filter((path) => /\.s[ac]ss$/.test(path))
  // Texts in MDX. Only their imports are read.
  const texts = []
  for (const path of all) {
    const inside = slash(relative(app, path))
    const page = /^(.*\/)?page\.mdx?$/.exec(inside)
    if (!path.endsWith('.mdx') && !page) continue
    const text = readFileSync(path, 'utf8')
    const imports = []
    let fence = false
    let at = 0
    for (const line of text.split('\n')) {
      if (/^\s*(```|~~~)/.test(line)) fence = !fence
      const found = !fence && /^import\s.*['"]([^'"]+)['"];?\s*$/.exec(line)
      if (found) {
        const target = find(path, found[1])
        const code = target && /\.(m?[jt]s|[jt]sx)$/.test(target)
        imports.push({ start: at, end: at + line.trimEnd().length, line: line.trimEnd(), spec: found[1], target, file: code ? open(target) : undefined })
      }
      at += line.length + 1
    }
    texts.push({ path, name: slash(relative(base, path)), text, imports, parts: page && !inside.startsWith('..') ? (page[1] ?? '').split('/').filter(Boolean) : undefined })
  }
  const components = ['', 'src/'].flatMap((folder) => ['tsx', 'jsx', 'ts', 'js'].map((ext) => join(base, folder + 'mdx-components.' + ext))).find((path) => existsSync(path))
  const mark = (file, where) => {
    if (file[where] || file.actions) return
    file[where] = true
    for (const item of file.imports)
      if (item.file && !onlyTypes(item) && !(where === 'server' && item.file.client)) mark(item.file, where)
    for (const item of file.later) if (!(where === 'server' && item.file.client)) mark(item.file, where)
  }
  const first = ['middleware', 'proxy'].flatMap((name) => ['', 'src/'].flatMap((folder) => ['ts', 'js', 'mts', 'mjs'].map((ext) => join(base, folder + name + '.' + ext)))).find((path) => existsSync(path))
  const middleware = first && open(first)
  if (middleware) mark(middleware, 'server')
  if (request) mark(request, 'server')
  for (const { file } of routes) if (!file.client) mark(file, 'server')
  for (const file of servers) mark(file, 'server')
  if (components) mark(open(components), 'server')
  for (const { imports } of texts) for (const { file } of imports) if (file && !file.client) mark(file, 'server')
  for (const file of files.values()) if (file.client) mark(file, 'browser')
  for (const file of files.values()) if (file.actions) for (const item of file.imports) if (item.file && !onlyTypes(item)) mark(item.file, 'server')
  // Files that no page uses are listed, not converted.
  const used = new Set(files.keys())
  if (pages?.document) used.add(pages.document.path)
  const unused = all
    .filter((path) => /\.(tsx?|jsx?)$/.test(path) && !path.endsWith('.d.ts') && !used.has(path))
    .map((path) => slash(relative(base, path)))
  const pkg = JSON.parse(readFileSync(join(base, 'package.json'), 'utf8'))
  const dependencies = { ...pkg.dependencies, ...pkg.devDependencies }
  /** Files with types only, which no import names. */
  const declarations = () => all.filter((path) => (path.endsWith('.d.ts') || /(^|\/)global\.ts$/.test(slash(path))) && !/^next-env/.test(slash(relative(base, path)))).map((path) => ({ name: slash(relative(base, path)), path, source: ts.createSourceFile(path, readFileSync(path, 'utf8'), ts.ScriptTarget.Latest, true) }))
  return { declarations, base, app, pages, mixed: !!own && !!pages, pkg, dependencies, files, routes, middleware, other, texts, sheets, unused, find, locate }
}

/** Path in the new project, before the suffix that tells where the file runs. */
export function placeOf(file) {
  if (file.place) return file.place
  const name = file.name.replace(/^src\//, '')
  return posix.join('src', name.slice(0, -extname(name).length))
}
