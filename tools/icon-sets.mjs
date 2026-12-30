// pnpm icons:sets [heroicons|tabler|phosphor] [version]: the drawings and the names of these sets, from their packages on npm.
// The packages are only read as text. None of their code runs.
import { mkdtemp, readdir, readFile, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import ts from 'typescript'
import { unpack } from './npm-files.mjs'

const [only, asked = 'latest'] = process.argv.slice(2)
if (only && !/^(heroicons|tabler|phosphor)$/.test(only)) throw Error('Informe heroicons, tabler ou phosphor')
if (!/^(latest|\d+\.\d+\.\d+)$/.test(asked)) throw Error('Informe uma versão, como 2.2.0')
const temp = await mkdtemp(join(tmpdir(), 'tessurix-icons-'))

function walk(node, visit) {
  visit(node)
  ts.forEachChild(node, (child) => walk(child, visit))
}
const read = async (path) => ts.createSourceFile(path, await readFile(path, 'utf8'), ts.ScriptTarget.Latest, true, ts.ScriptKind.JS)
/** The value of a literal. Anything else is a new form that somebody has to look at. */
function valueOf(node) {
  if (ts.isStringLiteralLike(node)) return node.text
  if (ts.isNumericLiteral(node)) return Number(node.text)
  if (ts.isArrayLiteralExpression(node)) return node.elements.map(valueOf)
  if (ts.isObjectLiteralExpression(node)) return Object.fromEntries(node.properties.map((item) => [item.name.text, valueOf(item.initializer)]))
  throw Error('Valor inesperado: ' + node.getText().slice(0, 80))
}
/** The calls to createElement with the name of an element, in order. */
function elementsOf(source) {
  const found = []
  walk(source, (node) => {
    if (ts.isCallExpression(node) && ts.isPropertyAccessExpression(node.expression) && node.expression.name.text === 'createElement' && node.arguments[0] && ts.isStringLiteral(node.arguments[0])) found.push(node)
  })
  return found
}
function check(name, tag, attrs) {
  if (!/^(path|rect|circle|line|ellipse|polyline|polygon)$/.test(tag) || Object.entries(attrs).some(([key, value]) => !/^[a-z][a-zA-Z\d]*$/.test(key) || !/^(string|number)$/.test(typeof value) || /[<>"'&]/.test(value))) throw Error(name + ': o desenho tem uma parte desconhecida')
}
const same = (attrs, wanted) => Object.keys(attrs).length === Object.keys(wanted).length && Object.entries(wanted).every(([key, value]) => value === true ? key in attrs : attrs[key] === value)
const modules = async (folder, end) => (await readdir(folder)).filter((file) => file.endsWith(end) && !file.startsWith('index')).sort()

const makers = {
  /** A text is a path with the usual attributes of the set, and [d] one without them. */
  async heroicons() {
    const now = await unpack(temp, '@heroicons/react', asked)
    const before = await unpack(temp, '@heroicons/react', '1.0.6')
    const sets = {}
    for (const [set, folder] of [['16/solid', now], ['20/solid', now], ['24/solid', now], ['24/outline', now], ['solid', before], ['outline', before]].map(([set, { folder }]) => [set, join(folder, set, 'esm')])) {
      const line = set.endsWith('outline')
      const usual = line ? { strokeLinecap: 'round', strokeLinejoin: 'round', d: true } : { fillRule: 'evenodd', clipRule: 'evenodd', d: true }
      sets[set] = {}
      for (const file of await modules(folder, 'Icon.js')) {
        const name = file.slice(0, -3)
        const [svg, ...parts] = elementsOf(await read(join(folder, file)))
        const box = '0 0 ' + (set === 'solid' ? 20 : set === 'outline' ? 24 : set.slice(0, 2))
        const head = svg.arguments[1].getText()
        if (svg.arguments[0].text !== 'svg' || !head.includes(`viewBox: "${box} ${box.slice(4)}"`) || (line && !head.includes(`strokeWidth: ${set === 'outline' ? 2 : 1.5},`))) throw Error(set + ' ' + name + ': o ícone mudou de forma')
        sets[set][name] = parts.filter((part) => part.arguments[0].text !== 'title').map((part) => {
          const tag = part.arguments[0].text
          const attrs = valueOf(part.arguments[1])
          check(name, tag, attrs)
          return tag === 'path' && same(attrs, usual) ? attrs.d : tag === 'path' && same(attrs, { d: true }) ? [attrs.d] : [tag, attrs]
        })
      }
    }
    return { license: now, count: Object.values(sets).reduce((sum, set) => sum + Object.keys(set).length, 0), head: { version: now.version, classic: before.version }, groups: sets, names: Object.fromEntries(Object.entries(sets).map(([set, icons]) => [set, Object.keys(icons).join(' ')])) }
  },
  /** { name: [file, filled, parts, other names] } */
  async tabler() {
    const { version, folder } = await unpack(temp, '@tabler/icons-react', asked)
    const esm = join(folder, 'dist/esm')
    const others = new Map()
    walk(await read(join(esm, 'tabler-icons-react.mjs')), (node) => {
      if (!ts.isExportDeclaration(node) || !node.moduleSpecifier?.text.startsWith('./icons/Icon')) return
      const main = node.moduleSpecifier.text.slice(8, -4)
      others.set(main, node.exportClause.elements.map((item) => item.name.text).filter((name) => name !== main))
    })
    const icons = {}
    for (const file of await modules(join(esm, 'icons'), '.mjs')) {
      const name = file.slice(0, -4)
      const source = await read(join(esm, 'icons', file))
      // The old name of an icon has a file that only points to the new one.
      if (source.statements.every(ts.isExportDeclaration)) continue
      if (!others.has(name)) throw Error(name + ': o índice não tem este ícone')
      let made
      let node
      walk(source, (item) => {
        if (ts.isVariableDeclaration(item) && item.name.text === '__iconNode') node = valueOf(item.initializer)
        if (ts.isCallExpression(item) && item.expression.getText() === 'createReactComponent') made = item.arguments.slice(0, 3).map(valueOf)
      })
      const [type, kebab, pascal] = made
      if ('Icon' + pascal !== name || !/^(outline|filled)$/.test(type)) throw Error(name + ': o ícone mudou de forma')
      icons[name] = [kebab, type === 'filled' ? 1 : 0, node.map(([tag, { key: _, ...attrs }]) => {
        check(name, tag, attrs)
        return tag === 'path' && same(attrs, { d: true }) ? attrs.d : [tag, attrs]
      }), ...(others.get(name).length ? [others.get(name)] : [])]
    }
    if (others.size !== Object.keys(icons).length) throw Error('O índice do Tabler tem outra quantidade de ícones')
    return { license: { folder }, count: Object.keys(icons).length, head: { version }, groups: { icons }, names: Object.fromEntries(Object.entries(icons).map(([name, [, , , more = []]]) => [name, more.join(' ')])) }
  },
  /** { name: [bold, duotone, fill, light, regular, thin, other names] }. A text is one path, and in a list, [d] is the one of 0.2 of opacity. */
  async phosphor() {
    const { version, folder } = await unpack(temp, '@phosphor-icons/react', asked)
    const icons = {}
    for (const file of await modules(join(folder, 'dist/csr'), '.es.js')) {
      const name = file.slice(0, -6)
      const names = []
      walk(await read(join(folder, 'dist/csr', file)), (node) => {
        if (ts.isExportSpecifier(node)) names.push(node.name.text)
      })
      if (!names.includes(name) || !names.includes(name + 'Icon')) throw Error(name + ': os nomes mudaram de forma')
      const weights = {}
      walk(await read(join(folder, 'dist/defs', file)), (node) => {
        if (!ts.isArrayLiteralExpression(node) || node.elements.length !== 2 || !ts.isStringLiteral(node.elements[0])) return
        const paths = elementsOf(node.elements[1]).map((part) => {
          const attrs = valueOf(part.arguments[1])
          check(name, part.arguments[0].text, attrs)
          if (part.arguments[0].text !== 'path' || !(same(attrs, { d: true }) || same(attrs, { d: true, opacity: '0.2' }))) throw Error(name + ': o desenho mudou de forma')
          return attrs.opacity ? [attrs.d] : attrs.d
        })
        weights[node.elements[0].text] = paths.length === 1 && typeof paths[0] === 'string' ? paths[0] : paths
      })
      if (Object.keys(weights).join() !== 'bold,duotone,fill,light,regular,thin') throw Error(name + ': as espessuras mudaram: ' + Object.keys(weights))
      const more = names.filter((item) => item !== name && item !== name + 'Icon')
      icons[name] = [...Object.values(weights), ...(more.length ? [more] : [])]
    }
    return { license: { folder }, count: Object.keys(icons).length, head: { version }, groups: { icons }, names: Object.fromEntries(Object.entries(icons).map(([name, [, , , , , , more = []]]) => [name, more.join(' ')])) }
  },
}
try {
  for (const [set, make] of Object.entries(makers)) {
    if (only && set !== only) continue
    const { license, count, head, groups, names } = await make()
    const place = `src/icons/${set}.json`
    const before = JSON.parse(await readFile(place, 'utf8').catch(() => '{}'))
    // One icon per line, so that a review shows which ones changed.
    const lines = (icons) => `{\n${Object.entries(icons).map(([name, icon]) => JSON.stringify(name) + ':' + JSON.stringify(icon)).join(',\n')}\n}`
    await writeFile(place, `{${Object.entries(head).map(([name, value]) => `"${name}":"${value}"`).join()},${Object.entries(groups).map(([name, icons]) => JSON.stringify(name) + ':' + lines(icons)).join()}}\n`)
    await writeFile(`src/icons/LICENSE-${set}.txt`, await readFile(join(license.folder, 'LICENSE')))
    await writeFile(`tools/${set}-icon-names.json`, JSON.stringify(names, null, 1) + '\n')
    const gone = Object.entries(groups).flatMap(([name, icons]) => Object.keys(before[name] ?? {}).filter((icon) => !icons[icon]))
    console.log(`${set} ${before.version ?? '(nenhuma versão)'} → ${head.version}: ${count} ícones.`)
    if (gone.length) console.log('Nomes que deixaram de existir: ' + gone.join(', '))
  }
} finally {
  await rm(temp, { recursive: true, force: true })
}
