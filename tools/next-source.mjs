// Reads a Next.js project: files, imports and where each file runs.
import { knownFile, onlyForms, onlyPassed } from './next-rules.mjs'
import { readPages } from './next-pages.mjs'
import { requestFile } from './next-intl.mjs'
import { keepReact } from './next-react.mjs'
import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs'
import { dirname, extname, join, posix, relative, resolve, sep } from 'node:path'
import { globFiles, globRequest } from './bundler-syntax.mjs'
import { workerOf } from './next-extras.mjs'
import { docsOf } from './next-docs.mjs'
import { veliteOf } from './next-generate.mjs'
import { inside, prismaOf } from './next-prisma.mjs'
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
  // The same name may also have a value, as PrismaClient does.
  for (const node of source.statements) {
    if (ts.isVariableStatement(node)) for (const { name } of node.declarationList.declarations) types.delete(name.getText(source))
    if (ts.isFunctionDeclaration(node) && node.name) types.delete(node.name.text)
  }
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
/** places: folders that may have the packages of the project. */
export function readProject(root, places = []) {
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
  const prisma = prismaOf(base)
  const velite = veliteOf(base)
  const pkg = JSON.parse(readFileSync(join(base, 'package.json'), 'utf8'))
  const dependencies = { ...pkg.dependencies, ...pkg.devDependencies }
  const docs = docsOf(base, dependencies)
  const written = [...(prisma?.folders ?? []), ...(velite ? [velite.data] : []), ...(docs ? [docs.written] : [])]
  /** Code that a program writes, which may not be there. */
  const generated = (path) => written.some((folder) => path === folder || inside(folder, path))
  ;(function list(dir) {
    for (const entry of readdirSync(dir, { withFileTypes: true })) {
      if (entry.isSymbolicLink() || skipped.has(entry.name)) continue
      if (generated(join(dir, entry.name))) continue
      if (entry.isDirectory()) list(join(dir, entry.name))
      else if (entry.isFile()) all.push(join(dir, entry.name))
    }
  })(base)

  /** Path that an import names, with the aliases of tsconfig. */
  function locate(from, whole) {
    let target
    const name = whole.replace(/\?.*$/, '')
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
  // turbopack.resolveExtensions and resolve.extensions of webpack, such as ['.web.tsx', '.tsx'].
  const settings = ['ts', 'js', 'mjs'].map((ext) => join(base, 'next.config.' + ext)).find((path) => existsSync(path))
  const [, listed = ''] = /\b(?:resolveExtensions|extensions)\s*[:=]\s*\[([^\]]*)\]/.exec(settings ? readFileSync(settings, 'utf8') : '') ?? []
  const endings = [...listed.matchAll(/['"](\.[\w.-]+)['"]/g)].map(([, end]) => end)
  /** Path of the project file that an import names. undefined for packages. */
  function find(from, name) {
    const target = locate(from, name)
    if (!target || generated(target)) return
    const plain = target.replace(/\.(m?js|jsx)$/, '')
    for (const path of [target, ...endings.map((ext) => target + ext), ...['.tsx', '.ts', '.jsx', '.js', '.mjs'].map((ext) => target + ext), plain + '.ts', plain + '.tsx',
      ...['.tsx', '.ts', '.jsx', '.js'].map((ext) => join(target, 'index' + ext))])
      if (files.has(path) || (!relative(base, path).startsWith('..') && existsSync(path) && statSync(path).isFile())) return path
  }
  /** text: a part of the file, already separated. */
  function open(path, given, name = slash(relative(base, path))) {
    if (files.has(path)) return files.get(path)
    const read = given ?? readFileSync(path, 'utf8')
    const text = docs ? docs.rewrite(path, read) : read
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
      // import.meta.glob('./folder/*.mdx')
      globs: [],
      // new URL('./file', import.meta.url), such as a worker or a font.
      beside: [],
      server: false,
      browser: false,
    }
    files.set(path, file)
    knownFile(file)
    for (const node of source.statements) {
      if (!(ts.isImportDeclaration(node) || ts.isExportDeclaration(node)) || !node.moduleSpecifier) continue
      const spec = node.moduleSpecifier.text
      const target = find(path, spec)
      const code = target && /\.(m?[jt]s|[jt]sx)$/.test(target)
      const made = target ? undefined : locate(path, spec)
      file.imports.push({ node, spec, target, file: code ? open(target) : undefined, ...(made && generated(made) && { generated: made === velite?.data ? join(made, 'index.js') : made }) })
    }
    walk(source, (node) => {
      if (!ts.isCallExpression(node) || node.expression.kind !== ts.SyntaxKind.ImportKeyword || !node.arguments[0] || !ts.isStringLiteralLike(node.arguments[0])) return
      for (let above = node; above; above = above.parent) if (onlyEdge(above)) return
      const target = find(path, node.arguments[0].text)
      if (target && /\.(m?[jt]s|[jt]sx)$/.test(target)) file.later.push({ node, file: open(target) })
    })
    if (text.includes('import.meta.glob')) walk(source, (node) => {
      if (!ts.isCallExpression(node) || node.expression.getText() !== 'import.meta.glob') return
      try {
        const { patterns, settings } = globRequest(node)
        const matched = globFiles(base, slash(relative(base, path)), patterns, settings).files.map(([key, target]) => {
          const whole = join(base, target)
          return { key, target: whole, file: settings.query === undefined && /\.(m?[jt]s|[jt]sx)$/.test(target) && !target.includes('node_modules/') ? open(whole) : undefined }
        })
        file.globs.push({ node, patterns: [patterns].flat(), settings, matched })
      } catch (error) {
        file.globs.push({ node, error: error.message })
      }
    })
    walk(source, (node) => {
      const [first, base] = (ts.isNewExpression(node) && node.expression.getText() === 'URL' && node.arguments) || []
      if (!first || !ts.isStringLiteralLike(first) || base?.getText() !== 'import.meta.url') return
      const target = find(path, first.text)
      if (target) file.beside.push({ node: first, target, file: /\.(m?[jt]s|[jt]sx)$/.test(target) ? open(target) : undefined })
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
    const match = /^(.*\/)?(page|layout|loading|error|not-found|forbidden|unauthorized|route|template|default|global-error|global-not-found|icon(?=\d*\.)|apple-icon(?=\d*\.)|opengraph-image|twitter-image)(\d*)\.(tsx?|jsx?)$/.exec(inside)
    const parts = (match?.[1] ?? '').split('/').filter(Boolean)
    // The ones that are code. The others are copied.
    const meta = /^(?:(.*)\/)?(sitemap|robots|manifest)\.(tsx?|jsx?)$/.exec(inside)
    if (meta && !(meta[2] !== 'sitemap' && meta[1] && !/^\([^/]*\)$/.test(meta[1]))) routes.push({ kind: meta[2], parts: (meta[1] ?? '').split('/').filter(Boolean), file: open(path), meta: true })
    else if (match && !(match[3] && (!/icon$/.test(match[2]) || /\[/.test(inside))) && !parts.some((part) => part.startsWith('_'))) routes.push({ kind: match[2], number: match[3], parts, file: open(path) })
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
  reactFiles(files, routes, onlyTypes)
  const kept = keepReact({ files, routes, open, folders: [base, ...places], onlyTypes })
  const sheets = all.filter((path) => /\.s[ac]ss$/.test(path))
  // Texts in MDX. Only their imports are read.
  const texts = []
  const within = (folder, path) => !relative(folder, path).startsWith('..')
  const ofText = (path) => texts.find((item) => item.path === path)
  for (const path of all) {
    const inside = slash(relative(app, path))
    const page = /^(.*\/)?page\.mdx?$/.exec(inside)
    const drawn = pages && [...pages.pages, ...Object.values(pages.special)].find((item) => item.path === path)
    if ((!path.endsWith('.mdx') && !page && !drawn) || (velite && within(velite.root, path))) continue
    const read = readFileSync(path, 'utf8')
    const text = docs ? docs.rewriteText(path, read) : read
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
    texts.push({ path, name: slash(relative(base, path)), text, imports, place: drawn?.file.place, server: !drawn, browser: !!drawn, parts: page && !inside.startsWith('..') ? (page[1] ?? '').split('/').filter(Boolean) : undefined })
  }
  // The ones that import.meta.glob finds outside src/ stay there, because their paths are the names that the code reads.
  if (inside(join(base, 'src'), app))
    for (const file of files.values())
      for (const { settings, matched = [] } of file.globs)
        for (const { target } of settings?.query === undefined ? matched : []) {
          const text = ofText(target)
          if (text && !text.name.startsWith('src/')) text.outside = true
        }
  /** Texts that a file imports, also by a name that only the visit knows. */
  function textsOf(file) {
    const found = file.imports.filter((item) => ofText(item.target)).map((item) => item.target)
    for (const { settings, matched = [] } of file.globs) if (settings?.query === undefined) found.push(...matched.map((item) => item.target).filter(ofText))
    walk(file.source, (node) => {
      if (!ts.isCallExpression(node) || node.expression.kind !== ts.SyntaxKind.ImportKeyword || !node.arguments[0]) return
      const [from] = node.arguments
      if (ts.isStringLiteralLike(from)) found.push(...[find(file.path, from.text)].filter(ofText))
      else if (ts.isTemplateExpression(from) && /\.mdx$/.test(from.templateSpans.at(-1).literal.text)) {
        const folder = locate(file.path, from.head.text)
        if (folder) found.push(...texts.map((text) => text.path).filter((path) => !relative(folder, path).startsWith('..')))
      }
    })
    return found
  }
  const components = ['', 'src/'].flatMap((folder) => ['tsx', 'jsx', 'ts', 'js'].map((ext) => join(base, folder + 'mdx-components.' + ext))).find((path) => existsSync(path))
  const mark = (file, where) => {
    if (file[where] || file.actions) return
    file[where] = true
    for (const item of file.imports)
      if (item.file && !onlyTypes(item) && !(where === 'server' && item.file.client)) mark(item.file, where)
    for (const item of file.beside) if (item.file) mark(item.file, where)
    for (const item of file.later) if (!(where === 'server' && item.file.client)) mark(item.file, where)
    for (const { matched = [] } of file.globs) for (const item of matched) if (item.file && !(where === 'server' && item.file.client)) mark(item.file, where)
  }
  /** A file with a place of its own, in the root or in src. */
  const special = (names, where) => {
    const path = names.flatMap((name) => ['', 'src/'].flatMap((folder) => ['ts', 'js', 'mts', 'mjs', 'tsx', 'jsx'].map((ext) => join(base, folder + name + '.' + ext)))).find((path) => existsSync(path))
    const file = path && open(path)
    if (file) mark(file, where)
    return file
  }
  const middleware = special(['middleware', 'proxy'], 'server')
  const instrumentation = { server: special(['instrumentation'], 'server'), browser: special(['instrumentation-client'], 'browser') }
  // The route of Serwist only builds the worker.
  const worker = workerOf(base, routes)
  if (worker?.route) routes.splice(routes.findIndex(({ file }) => file === worker.route), 1)
  if (worker?.src) mark((worker.file = open(worker.src)), 'browser')
  if (request) mark(request, 'server')
  if (velite) mark(Object.assign(open(velite.path), { place: 'src/velite.config', program: true }), 'server')
  for (const { file } of routes) if (!file.client) mark(file, 'server')
  for (const file of servers) mark(file, 'server')
  if (components) open(components).elements = true
  for (const file of files.values()) if (file.client) mark(file, 'browser')
  // A text that a component of React shows is a component of React too.
  for (let size = -1; size !== texts.filter((text) => text.browser).length; ) {
    size = texts.filter((text) => text.browser).length
    for (const file of files.values()) if (file.browser) for (const path of textsOf(file)) ofText(path).browser = true
    for (const text of texts)
      if (text.browser)
        for (const { file, target } of text.imports) {
          if (file) mark(file, 'browser')
          else if (ofText(target)) ofText(target).browser = true
        }
  }
  // The other ones, also without an import, such as a list of articles.
  const asked = new Set([...files.values()].filter((file) => file.server).flatMap(textsOf))
  for (const text of texts) if (text.browser && !text.parts && !asked.has(text.path)) text.server = false
  for (const text of texts) text.asked = !!text.parts || text.browser || asked.has(text.path)
  for (const text of texts) if (text.asked) for (const { target } of text.imports) if (ofText(target)) ofText(target).asked = true
  for (const text of texts) if (text.server) for (const { target } of text.imports) if (ofText(target)) ofText(target).server = true
  for (const { imports, server } of texts) if (server) for (const { file } of imports) if (file && !file.client) mark(file, 'server')
  if (components) for (const where of ['server', 'browser']) if (where === 'server' ? !texts.some((text) => text.browser) || texts.some((text) => text.server) : texts.some((text) => text.browser)) mark(open(components), where)
  for (const file of files.values()) if (file.actions) for (const item of file.imports) if (item.file && !onlyTypes(item)) mark(item.file, 'server')
  // Files that no page uses are listed, not converted.
  const used = new Set(files.keys())
  if (pages?.document) used.add(pages.document.path)
  const unused = all
    .filter((path) => /\.(tsx?|jsx?)$/.test(path) && !path.endsWith('.d.ts') && !used.has(path))
    .map((path) => slash(relative(base, path)))
  /** Files with types only, which no import names. */
  const declarations = () => all.filter((path) => (path.endsWith('.d.ts') || /(^|\/)global\.ts$/.test(slash(path))) && !/^next-env/.test(slash(relative(base, path)))).map((path) => ({ name: slash(relative(base, path)), path, source: ts.createSourceFile(path, readFileSync(path, 'utf8'), ts.ScriptTarget.Latest, true) }))
  return { prisma, docs, velite: velite && { ...velite, files: all.filter((path) => within(velite.root, path)) }, kept, declarations, base, app, pages, mixed: !!own && !!pages, pkg, dependencies, files, routes, middleware, instrumentation, worker, other, texts, sheets, unused, find, locate }
}

/** if (process.env.NEXT_RUNTIME === 'edge') { … }, which never runs on Node. */
export const onlyEdge = (node) => ts.isIfStatement(node) && !node.elseStatement && /^process\.env\.NEXT_RUNTIME\s*={2,3}\s*['"]edge['"]$/.test(node.expression.getText())

const drawers = /^(@react-pdf\/.+|@react-email\/.+|react-email|jsx-email|react-dom\/server(\..+)?|ink)$/
/**
 * Files whose elements go to a package that draws with React, such as an e-mail or a PDF, and not to a page.
 * They stay as React, in the server too: the file that uses the package, its components and who passes them on.
 */
function reactFiles(files, routes, onlyTypes) {
  const tags = (file) => {
    const found = new Set()
    walk(file.source, (node) => { if (ts.isJsxOpeningLikeElement(node)) found.add(node.tagName.getText().split('.')[0]) })
    return found
  }
  const canBe = (file) => file.tsx && !file.client && !routes.some((route) => route.file === file && route.kind !== 'route')
  // What a page draws and no package receives stays in the page.
  const shown = (file) => file.imports.filter((item) => {
    const clause = item.node.importClause
    if (!item.file || !clause || onlyTypes(item)) return false
    const names = [clause.name?.text, ...(clause.namedBindings?.elements ?? [clause.namedBindings]).map((el) => el?.name.text)]
    return names.some((name) => tags(file).has(name))
  }).map((item) => item.file)
  const list = [...files.values()].filter(canBe)
  for (const file of list) file.react = tags(file).size > 0 && file.imports.some((item) => drawers.test(item.spec) && !onlyTypes(item))
  for (let size = -1; size !== list.filter((file) => file.react).length; ) {
    size = list.filter((file) => file.react).length
    for (const file of list) {
      // A route, an action or a module that gives the element to the package.
      if (!file.react && (file.actions || routes.some((route) => route.file === file) || !/\breturn\s*\(?\s*</.test(file.text)) && shown(file).some((other) => other.react)) file.react = true
      if (file.react) for (const other of shown(file)) if (canBe(other)) other.react = true
    }
  }
}

/** Path in the new project, before the suffix that tells where the file runs. */
export function placeOf(file) {
  if (file.place) return file.place
  const name = file.name.replace(/^src\//, '')
  return posix.join('src', name.slice(0, -extname(name).length))
}

const graphs = new Map()
/** The modules that a name of a package comes from, by the bundler of the project where the command runs. */
function graphOf(folder, spec) {
  const key = folder + ' ' + spec
  if (!graphs.has(key)) {
    let inputs
    const { buildSync } = createRequire(join(process.cwd(), 'package.json'))('esbuild')
    const cut = []
    const read = () =>
      buildSync({
        stdin: { contents: `export * from ${JSON.stringify(spec)}`, resolveDir: folder }, absWorkingDir: folder, bundle: true, write: false, metafile: true, logLevel: 'silent', format: 'esm', platform: 'browser',
        // The files that a component of the server receives in Next.js.
        conditions: ['react-server', 'module'],
        external: ['react', 'react-dom', 'react/*', 'react-dom/*', 'next', 'next/*', 'server-only', 'client-only', ...cut],
        loader: Object.fromEntries(['.css', '.png', '.svg', '.woff', '.woff2', '.ttf', '.gif', '.jpg'].map((end) => [end, 'empty'])),
      }).metafile.inputs
    while (!inputs) {
      try {
        inputs = read()
        // A file of the browser imports the other version of a package, so its imports were not followed.
        for (const path of cut) inputs[slash(relative(folder, path))] = { imports: [], format: 'esm' }
      } catch (error) {
        const more = new Set((error.errors ?? []).map(({ location }) => location && join(folder, location.file)).filter((path) => path && existsSync(path) && !cut.includes(path) && directive(parse(path).statements, 'use client')))
        // It is not installed there, or needs something that the browser does not have.
        if (!more.size) break
        cut.push(...more)
      }
    }
    graphs.set(key, inputs)
  }
  return graphs.get(key)
}
const parsed = new Map()
const parse = (path) => {
  if (!parsed.has(path)) parsed.set(path, ts.createSourceFile(path, readFileSync(path, 'utf8'), ts.ScriptTarget.Latest, true, ts.ScriptKind.JS))
  return parsed.get(path)
}
/** The const of a package that calls next/font/local, such as GeistSans of geist/font/sans: { path, source, node }. */
export function packageFont(folders, spec, name) {
  const look = (path, name, seen = new Set()) => {
    if (seen.has(path) || !/\.[cm]?js$/.test(path) || !existsSync(path)) return
    seen.add(path)
    const source = parse(path)
    const passed = []
    for (const node of source.statements) {
      if (ts.isVariableStatement(node)) {
        const found = node.declarationList.declarations.find((item) => item.name.getText() === name && item.initializer && ts.isCallExpression(item.initializer))
        if (found && /from\s*['"]next\/font\/local(\.js)?['"]/.test(source.text)) return { path, source, node: found }
      }
      if (!ts.isExportDeclaration(node) || !node.moduleSpecifier?.text.startsWith('.')) continue
      const item = node.exportClause && ts.isNamedExports(node.exportClause) ? node.exportClause.elements.find((el) => el.name.text === name) : undefined
      if (item || !node.exportClause) passed.push([node.moduleSpecifier.text, item ? (item.propertyName ?? item.name).text : name])
    }
    for (const [next, own] of passed) {
      const file = join(dirname(path), next)
      const found = look(existsSync(file) && /\.[cm]?js$/.test(file) ? file : file + '.js', own, seen)
      if (found) return found
    }
  }
  for (const folder of folders) {
    let path
    try {
      path = createRequire(join(folder, 'package.json')).resolve(spec)
    } catch {
      continue
    }
    const found = look(path, name)
    if (found) return found
  }
}
/**
 * What an export of a package is: { client, value }. client: a file with "use client" defines it or passes it on. value: what a const has.
 * member: Root, for <Tabs.Root>. undefined: the package is in none of the folders.
 */
function exportIn(folders, spec, name, member) {
  for (const folder of folders) {
    const inputs = graphOf(folder, spec)
    if (!inputs) continue
    const seen = new Set()
    const nextPath = (path, spec) => {
      const found = inputs[path].imports.find((item) => (item.original ?? item.path) === spec)
      return found?.external && spec.startsWith('.') ? slash(join(dirname(path), spec)) : found?.path
    }
    const from = (path, name, member) => {
      const key = path + '#' + name + '.' + member
      if (!path || !inputs[path] || seen.has(key)) return
      seen.add(key)
      const source = parse(join(folder, path))
      const { statements } = source
      const constant = (name) => statements.filter(ts.isVariableStatement).flatMap((node) => [...node.declarationList.declarations]).find((item) => item.name.getText() === name)?.initializer
      if (directive(statements, 'use client')) return { client: true, value: constant(name) }
      // Everything else is inside this file.
      if (inputs[path].format === 'cjs') return { client: false }
      const next = (node, name, member) => from(nextPath(path, node.moduleSpecifier.text), name, member)
      // The member is one of the names of the other file.
      const space = (node) => next(node, member ?? '*')
      let local = name
      for (const node of statements) {
        if (!ts.isExportDeclaration(node) || !node.exportClause) continue
        if (ts.isNamespaceExport(node.exportClause)) {
          if (node.exportClause.name.text === name) return space(node)
          continue
        }
        const item = node.exportClause.elements.find((el) => el.name.text === name)
        if (!item) continue
        local = (item.propertyName ?? item.name).text
        if (node.moduleSpecifier) return next(node, local, member) ?? { client: false }
      }
      const imported = (local, member) => {
        for (const node of statements) {
          if (!ts.isImportDeclaration(node) || !node.importClause) continue
          const { name: whole, namedBindings } = node.importClause
          if (whole?.text === local) return next(node, 'default', member) ?? { client: false }
          if (!namedBindings) continue
          if (ts.isNamespaceImport(namedBindings)) {
            if (namedBindings.name.text === local) return space(node) ?? { client: false }
            continue
          }
          const item = namedBindings.elements.find((el) => el.name.text === local)
          if (item) return next(node, (item.propertyName ?? item.name).text, member) ?? { client: false }
        }
      }
      const found = imported(local, member)
      if (found) return found
      const value = constant(local)
      // const Card = Object.assign(CardRoot, { Content: CardContent })
      if (value) {
        const list = ts.isCallExpression(value) && value.expression.getText() === 'Object.assign' ? value.arguments : [value]
        const part = member ? list.filter(ts.isObjectLiteralExpression).flatMap((item) => [...item.properties]).find((item) => item.name?.getText() === member) : undefined
        const target = part ? (ts.isPropertyAssignment(part) ? part.initializer : part.name) : list[0]
        return (target && ts.isIdentifier(target) && imported(target.text)) || { client: false, value }
      }
      if (exportsOf(source).has(name) || name === '*') return { client: false }
      for (const node of statements)
        if (ts.isExportDeclaration(node) && !node.exportClause) {
          const found = next(node, name, member)
          if (found !== undefined) return found
        }
    }
    return from(inputs['<stdin>'].imports[0]?.path, name, member) ?? { client: false }
  }
}
/** Whether a component of a package is marked with "use client". undefined: the package is in none of the folders. */
export const clientComponent = (folders, spec, name, member) => exportIn(folders, spec, name, member)?.client
/** The object of a const that a package exports, such as mantineHtmlProps. */
export function packageObject(folders, spec, name) {
  const value = exportIn(folders, spec, name)?.value
  return value && ts.isObjectLiteralExpression(value) ? value : undefined
}
