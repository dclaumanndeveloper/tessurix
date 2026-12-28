// Modules with state that two browser files import run once, as in Next.js: a store or a context of the project is the same in all of them.
// Each file is still built alone, so it only has the code that it uses. The modules without state stay inside it.
import { createHash } from 'node:crypto'
import { readFile } from 'node:fs/promises'
import { join, resolve, sep } from 'node:path'
import ts from './build-typescript.mjs'

const runtime = 'ssr/renderer.mjs'
const digest = (text) => createHash('sha256').update(text).digest('hex')
const slashes = (path) => path.split(sep).join('/')
const isScript = (path) => /^(?!tx-).*\.[cm]?js$/.test(path) && !/^(ssr|dist\/runtime\.js|dist\/ui-kit)(\/|$)/.test(path)

/** What the text of a module says about itself. state: it has values that change, or that need to be the same everywhere. */
function read(path, text) {
  const file = ts.createSourceFile(path, text, ts.ScriptTarget.Latest)
  const literal = (node) =>
    !node || ts.isArrowFunction(node) || ts.isFunctionExpression(node) || ts.isIdentifier(node) || ts.isStringLiteralLike(node) || ts.isNumericLiteral(node) ||
    [ts.SyntaxKind.TrueKeyword, ts.SyntaxKind.FalseKeyword, ts.SyntaxKind.NullKeyword].includes(node.kind) ||
    (ts.isPrefixUnaryExpression(node) && literal(node.operand))
  const plain = (node) =>
    ts.isImportDeclaration(node) || ts.isExportDeclaration(node) || ts.isFunctionDeclaration(node) || ts.isEmptyStatement(node) ||
    (ts.isExportAssignment(node) && literal(node.expression)) ||
    (ts.isExpressionStatement(node) && ts.isStringLiteralLike(node.expression)) ||
    (ts.isVariableStatement(node) && !!(node.declarationList.flags & ts.NodeFlags.Const) && node.declarationList.declarations.every(({ initializer }) => literal(initializer)))
  return {
    state: !file.statements.every(plain),
    stars: file.statements.filter((node) => ts.isExportDeclaration(node) && !node.exportClause && node.moduleSpecifier).map((node) => node.moduleSpecifier.text),
  }
}

/**
 * entries: the code of each browser file, by its name. bundle(name, options, extra) calls esbuild with the options of the project.
 * Returns the files of each entry, and the shared ones.
 */
export async function buildShared(entries, bundle) {
  const names = [...entries.keys()]
  const plan = names.length > 1 ? await planOf(entries, bundle) : { groups: [], used: names.map(() => new Set()) }
  const { groups, used } = plan
  const asked = new Map(groups.map((group) => [group.id, new Set()]))
  /** The names of each group that this text imports. */
  const note = (text) => {
    for (const [, list, id] of text.matchAll(/\b(?:import|export)\s*\{([^{}]*)\}\s*from\s*["']\.\/chunk-([0-9A-F]{24})\.js["']/g))
      for (const item of list.split(',')) asked.get(id)?.add(item.trim().split(/\s+as\s+/)[0])
  }
  const build = async (name, contents, shims) => {
    const known = JSON.stringify([contents, [...shims].map(([path, { contents }]) => [path, contents])])
    const result = await bundle('client:' + name, { stdin: { contents, resolveDir: '.' }, plugins: [sharing(shims)] }, known)
    for (const file of result.outputFiles) note(file.text)
    return result
  }
  const results = await Promise.all(names.map((name, i) => build(name, entries.get(name), plan.shims?.(used[i]) ?? new Map())))
  const shared = []
  // A group only imports the ones that more files reach.
  for (const group of groups) {
    const lines = group.members.flatMap(({ path, key, esm, aside }) => {
      const from = JSON.stringify(resolve(path))
      const wanted = [...asked.get(group.id)].filter((name) => name.startsWith(key + '_'))
      if (!esm) return aside && !wanted.length ? [] : [`import {m as ${key}_m} from ${JSON.stringify('tx-whole:' + resolve(path))}`, `export {${key}_m}`]
      return [
        ...(aside ? [] : [`import ${from}`]),
        ...(wanted.length ? [`export {${wanted.sort().map((name) => JSON.stringify(name.slice(key.length + 1)) + ' as ' + name)}} from ${from}`] : []),
      ]
    })
    const own = new Set(group.members.map(({ path }) => path))
    shared.push({ id: group.id, result: await build('shared:' + group.id, lines.join('\n'), plan.shims(new Set([...plan.members].filter((path) => !own.has(path))))) })
  }
  return finish(names, results, shared)
}

/** Which modules leave the files, and which ones go together: the ones that the same files reach. */
async function planOf(entries, bundle) {
  const names = [...entries.keys()]
  const code = names.map((_, i) => `import(${JSON.stringify('tx-entry:' + i)})`).join('\n')
  const virtual = {
    name: 'entries',
    setup(b) {
      b.onResolve({ filter: /^tx-entry:/ }, ({ path }) => ({ path: path.slice(9), namespace: 'tx-entry' }))
      b.onLoad({ filter: /.*/, namespace: 'tx-entry' }, ({ path }) => ({ contents: entries.get(names[path]), resolveDir: '.' }))
    },
  }
  const light = { metafile: true, sourcemap: false, minify: false }
  const { metafile } = await bundle('client-plan', { ...light, stdin: { contents: code, resolveDir: '.' }, plugins: [virtual] }, JSON.stringify([...entries]))
  const { inputs } = metafile
  const next = (path, lazy) => (inputs[path]?.imports ?? []).filter((item) => !item.external && inputs[item.path] && (item.kind === 'dynamic-import') === lazy).map((item) => item.path)
  /** What starts to load together: each file, and each import() inside it. */
  const roots = new Map(names.map((_, i) => ['tx-entry:' + i, new Set([i])]))
  const reach = (root) => {
    const seen = new Set([root])
    for (const path of seen) for (const item of next(path, false)) seen.add(item)
    return seen
  }
  const reached = new Map()
  for (const list = [...roots.keys()]; list.length; ) {
    const root = list.pop()
    if (!reached.has(root)) reached.set(root, reach(root))
    for (const path of reached.get(root))
      for (const lazy of next(path, true)) {
        const known = roots.get(lazy) ?? new Set()
        const size = known.size
        for (const i of roots.get(root)) known.add(i)
        roots.set(lazy, known)
        if (known.size > size) list.push(lazy)
      }
  }
  /** Module -> the roots that reach it. */
  const owners = new Map()
  for (const [root, paths] of reached) for (const path of paths) owners.set(path, [...(owners.get(path) ?? []), root])
  const filesOf = (path) => new Set(owners.get(path).flatMap((root) => [...roots.get(root)]))
  const several = [...owners.keys()].filter((path) => isScript(path) && filesOf(path).size > 1)
  const facts = new Map(await Promise.all(several.map(async (path) => [path, read(path, await readFile(path, 'utf8'))])))
  const target = (path, name) => inputs[path].imports.find(({ original }) => original === name)?.path
  // The names of a module in CommonJS are not known here.
  const open = (path, seen = new Set()) =>
    !seen.has(path) && !!seen.add(path) && (inputs[path]?.format === 'cjs' || (facts.get(path)?.stars ?? []).some((name) => open(target(path, name), seen)))
  const esm = (path) => inputs[path].format === 'esm'
  const members = new Set(several.filter((path) => facts.get(path).state && !(esm(path) && open(path))))
  // require() inside a package needs the same module as the import of another one.
  for (let size = -1; size !== members.size; ) {
    size = members.size
    for (const path of several) if (!esm(path) && inputs[path].imports.some((item) => members.has(item.path))) members.add(path)
  }
  if (!members.size) return { groups: [], used: names.map(() => new Set()) }
  // The runtime has to be the same in the files that use it through one of these modules.
  const passes = [...members].filter((path) => reach(path).has(runtime))
  const withRuntime = new Set(passes.flatMap((path) => owners.get(path)))
  const used = names.map((_, i) => new Set([...members, ...([...roots].some(([root, files]) => files.has(i) && withRuntime.has(root)) ? [runtime] : [])]))
  if (passes.length) {
    owners.set(runtime, [...withRuntime])
    members.add(runtime)
  }
  const list = [...members].sort()
  const exported = {
    name: 'members',
    setup(b) {
      b.onResolve({ filter: /^tx-member:/ }, ({ path }) => ({ path: resolve(list[path.slice(10)]) }))
    },
  }
  const { metafile: shapes } = await bundle('client-names', { ...light, stdin: undefined, entryPoints: list.map((_, i) => ({ in: 'tx-member:' + i, out: 'member' + i })), plugins: [exported] }, JSON.stringify(list))
  const known = new Map()
  for (const [path, output] of Object.entries(shapes.outputs)) {
    const [, i] = /(?:^|\/)member(\d+)\.js$/.exec(path) ?? []
    if (i !== undefined) known.set(list[i], output.exports)
  }
  const byRoots = new Map()
  const info = new Map()
  for (const [i, path] of list.entries()) {
    const key = JSON.stringify([...new Set(owners.get(path))].sort())
    const member = { path, key: 'm' + i, esm: esm(path) || inputs[path].format === undefined, names: known.get(path), aside: await sideless(path) }
    info.set(path, member)
    byRoots.set(key, [...(byRoots.get(key) ?? []), member])
  }
  const groups = [...byRoots].map(([key, members]) => ({ size: JSON.parse(key).length, members, id: digest(members.map(({ path }) => path).join('\n')).slice(0, 24).toUpperCase() }))
  // Every module that a group imports is reached by the same files, or by more.
  groups.sort((a, b) => a.size - b.size || (a.id < b.id ? -1 : 1))
  for (const { id, members } of groups)
    for (const member of members) {
      const from = JSON.stringify('./chunk-' + id + '.js')
      const { key, names } = member
      member.shim = member.esm
        ? { contents: (member.aside && names.length ? '' : `import ${from}\n`) + eachName('chunk-' + id + '.js', names.map((name) => [key + '_' + name, name])) }
        : { contents: `module.exports=require(${JSON.stringify('tx-hold:' + key)}).m`, hold: `export {${key}_m as m} from ${from}` }
    }
  return { groups, members, used, shims: (paths) => new Map([...paths].map((path) => [resolve(path), info.get(path).shim])) }
}
const packages = new Map()
/** The package says that its modules do nothing when nobody uses what they export. */
async function sideless(path) {
  const at = path.lastIndexOf('node_modules/')
  if (at < 0) return path === runtime
  const name = path.slice(at + 13).split('/').slice(0, path[at + 13] === '@' ? 2 : 1).join('/')
  const folder = path.slice(0, at + 13) + name
  if (!packages.has(folder)) packages.set(folder, readFile(join(folder, 'package.json'), 'utf8').then((text) => JSON.parse(text).sideEffects === false, () => false))
  return packages.get(folder)
}

/**
 * The names of another file, each one in its own line. esbuild keeps an import from outside as it is written, so with all the names
 * in one line, every file would ask for all of them. names: [name there, name here].
 */
export const eachName = (file, names) => names.map(([from, to]) => `export {${from} as ${JSON.stringify(to)}} from ${JSON.stringify('tx-name:./' + file)}`).join('\n')
/** A line of eachName() that nobody uses leaves the file. */
export const unusedNames = (b) => b.onResolve({ filter: /^tx-name:/ }, ({ path }) => ({ path: path.slice(8), external: true, sideEffects: false }))
/** Each shared module becomes the names that come from its group. */
function sharing(shims) {
  const holds = new Map([...shims.values()].filter(({ hold }) => hold).map(({ contents, hold }) => [/tx-hold:\w+/.exec(contents)[0], hold]))
  return {
    name: 'shared',
    setup(b) {
      b.onResolve({ filter: /^\.\/chunk-[0-9A-F]{24}\.js$/ }, ({ path }) => ({ path, external: true }))
      unusedNames(b)
      b.onResolve({ filter: /^tx-whole:/ }, ({ path }) => ({ path: path.slice(9), namespace: 'tx-whole' }))
      b.onLoad({ filter: /.*/, namespace: 'tx-whole' }, ({ path }) => ({ contents: `export const m=require(${JSON.stringify(path)})`, resolveDir: '.' }))
      if (!shims.size) return
      b.onResolve({ filter: /^tx-hold:/ }, ({ path }) => ({ path, namespace: 'tx-hold' }))
      b.onLoad({ filter: /.*/, namespace: 'tx-hold' }, ({ path }) => ({ contents: holds.get(path), resolveDir: '.' }))
      b.onLoad({ filter: /\.[cm]?js$/ }, ({ path, namespace }) => {
        const shim = namespace === 'file' ? shims.get(path) : undefined
        return shim && { contents: shim.contents, resolveDir: '.', loader: 'js' }
      })
    },
  }
}

/** The name of each file follows its code and the code of all it imports, so the browser never mixes two builds. */
function finish(names, results, shared) {
  const files = new Map()
  const all = []
  const isEntry = (file) => /(^|[\\/])stdin\.js$/.test(file.path)
  for (const [i, { outputFiles, metafile }] of [...results, ...shared.map(({ result }) => result)].entries()) {
    const map = (file) => outputFiles.find(({ path }) => path === file.path + '.map')?.text
    for (const file of outputFiles) {
      if (file.path.endsWith('.map')) continue
      const entry = isEntry(file)
      const id = entry ? (i < names.length ? 'entry' + i : 'chunk-' + shared[i - names.length].id + '.js') : slashes(file.path).split('/').at(-1)
      const item = { id, text: file.text, contents: file.contents, map: map(file), metafile, path: file.path, entry: entry && i < names.length ? names[i] : undefined }
      all.push(item)
      // The same code in two files has the same name.
      if (!files.has(id)) files.set(id, item)
    }
  }
  const link = /\.\/(chunk-[0-9A-Z]+\.js)/g
  for (const item of files.values()) {
    item.links = new Set([...item.text.matchAll(link)].map(([, id]) => id).filter((id) => files.has(id)))
    item.now = new Set([...item.text.matchAll(/\b(?:from|import)\s*["']\.\/(chunk-[0-9A-Z]+\.js)["']/g)].map(([, id]) => id))
    item.own = digest(item.contents)
  }
  for (const item of files.values()) {
    const seen = new Set([item.id])
    for (const id of seen) for (const other of files.get(id).links) seen.add(other)
    const around = [...seen].filter((id) => id !== item.id).map((id) => files.get(id))
    // Without shared modules, the name is the one of the code.
    const mixed = around.some(({ id }) => /^chunk-[0-9A-F]{24}\.js$/.test(id)) || shared.some(({ id }) => item.id === 'chunk-' + id + '.js')
    const sum = mixed ? digest([item.own, ...around.map(({ own }) => own).sort()].join()) : item.own
    item.name = mixed ? 'chunk-' + sum.slice(0, item.id.length - 9).toUpperCase() + '.js' : item.id
  }
  // The browser asks at once for all that a file needs, instead of finding each one inside another.
  for (const item of files.values()) {
    if (item.entry === undefined || /sourceMappingURL=data:/.test(item.text)) continue
    const needs = new Set(item.now)
    for (const id of needs) for (const other of files.get(id)?.now ?? []) needs.add(other)
    for (const id of needs) if (!item.now.has(id)) item.text += 'import"./' + id + '";\n'
  }
  for (const item of files.values()) if (item.links.size) item.text = item.text.replace(link, (whole, id) => (files.has(id) ? './' + files.get(id).name : whole))
  // Nobody imports these, so the name is the one of the final code.
  for (const item of files.values()) if (item.entry !== undefined) item.name = digest(item.text).slice(0, 24) + '.js'
  return {
    entries: new Map([...files.values()].filter(({ entry }) => entry !== undefined).map((item) => [item.entry, item])),
    chunks: [...files.values()].filter(({ entry }) => entry === undefined),
    all,
    nameOf: (id) => files.get(id)?.name ?? id,
  }
}
