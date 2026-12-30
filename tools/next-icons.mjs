// The packages of icons become @tessurix/icons, which has the same drawings and names. A name that it does not have stays where it was.
import { readFileSync } from 'node:fs'
import { ts, walk } from './next-source.mjs'

const root = '@tessurix/icons'
const read = (file) => JSON.parse(readFileSync(new URL(file, import.meta.url), 'utf8'))
const split = (text) => new Set(text.split(' '))
const at = (place) => (react) => root + (react ? '/react' : '') + place

const names = read('icon-names.json')
/** house and home -> House */
const files = new Map(Object.entries(names).flatMap(([list, all]) => list.split(' ').map((file) => [file, all.split(' ')[0]])))
const ofLucide = new Set(Object.values(names).flatMap((list) => list.split(' ').flatMap((name) => [name, name + 'Icon', 'Lucide' + name])))
for (const name of 'Icon IconNode LucideIcon LucideIconData LucideIconNode LucideProps createLucideIcon icons'.split(' ')) ofLucide.add(name)
const ofReact = split('LucideProvider LucideProviderProps SVGAttributes useLucideContext')
const chosen = split('DynamicIcon IconName dynamicIconImports iconNames')
const ofRadix = split(read('radix-icon-names.json') + ' IconProps')
const ofHeroicons = new Map(Object.entries(read('heroicons-icon-names.json')).map(([set, list]) => [set, split(list)]))
/** Every name of a set, with the one that the package uses for it. */
const mainOf = (list, end = '') => new Map(Object.entries(list).flatMap(([main, more]) => [main, ...(end ? [main + end] : []), ...more.split(' ').filter(Boolean)].map((name) => [name, main])))
const ofTabler = mainOf(read('tabler-icon-names.json'))
const moreOfTabler = new Map([...'Icon IconNode IconProps TablerIcon createReactComponent icons iconsList'.split(' ').map((name) => [name, name]), ['TablerIconsProps', 'IconProps'], ['TablerIconProps', 'IconProps']])
const ofPhosphor = mainOf(read('phosphor-icon-names.json'), 'Icon')
for (const name of ['Icon', 'IconProps', 'IconWeight']) ofPhosphor.set(name, name)

/** @tabler/icons 1 has the components, and the versions after it only the drawings, in other addresses. */
function tabler(path) {
  const { 1: list, 2: file } = /^(?:dist\/esm\/)?(?:(icons-list|dynamic-imports)|icons\/(Icon\w+))(?:\.m?js)?$/.exec(path) ?? []
  if (list) return { whole: at('/tabler/' + list), find: (name, react) => (name === 'default' ? [at('/tabler/' + list)(react), name] : undefined) }
  if (file) return { one: ofTabler.get(file), place: at('/tabler') }
  if (!path) return { whole: at('/tabler'), find: (name, react) => (ofTabler.has(name) || moreOfTabler.has(name) ? [at('/tabler')(react), moreOfTabler.get(name) ?? name] : undefined) }
}
function phosphor(path) {
  const { 1: folder, 2: file } = /^(?:dist\/)?(?:(ssr|csr|icons|lib)(?:\/|$))?(?:(\w+?)(?:\.(?:es|esm))?(?:\.m?js)?)?$/.exec(path) ?? []
  if (path && !folder && !file) return
  const whole = (react) => at('/phosphor' + (react && folder === 'ssr' ? '/ssr' : ''))(react)
  return {
    whole,
    find(name, react) {
      if (name === 'SSRBase') return react ? [at('/phosphor/ssr')(react), name] : undefined
      if (react && /^(IconContext|IconBase|SSR)$/.test(name)) return [at('/phosphor')(react), name]
      // The names of version 1 that changed are here with Icon in the end: Activity -> ActivityIcon.
      const now = [name, name + 'Icon'].find((name) => ofPhosphor.has(name))
      return now && [whole(react), now]
    },
  }
}
/**
 * What there is in each address of a package. whole(react): the address that has the same names. find(name, react): where a name is now, and what it is called there.
 * one: the address has only this icon, in default, and it is in place(react).
 */
const packages = {
  'lucide-react'(path) {
    const file = files.get(/^(?:dist\/esm\/)?icons\/([\w-]+)(?:\.m?js)?$/.exec(path)?.[1])
    if (file) return { one: file, place: at('') }
    if (/^(|icons|types)$/.test(path)) return { whole: at(''), find: (name, react) => (ofLucide.has(name) || (react && ofReact.has(name)) ? [at('')(react), name] : undefined) }
    // Only React has these.
    const place = at('/react/dynamic')
    if (/^dynamic(IconImports)?(\.m?js)?$/.test(path)) return { loads: () => place(false), find: (name) => (chosen.has(name) || (name === 'default' && /Imports/.test(path)) ? [place(false), name] : undefined) }
  },
  '@radix-ui/react-icons': (path) => (path ? undefined : { whole: at('/radix'), find: (name, react) => (ofRadix.has(name) ? [at('/radix')(react), name] : undefined) }),
  '@heroicons/react'(path) {
    const { 1: set, 2: file = 'index' } = /^(\d\d\/solid|24\/outline|solid|outline)(?:\/(?:esm\/)?(\w+)(?:\.js)?)?$/.exec(path) ?? []
    const list = ofHeroicons.get(set)
    const place = at('/heroicons/' + set)
    if (file !== 'index') return list?.has(file) ? { one: file, place } : undefined
    return list && { whole: place, find: (name, react) => (list.has(name) ? [place(react), name] : undefined) }
  },
  '@tabler/icons-react': tabler,
  '@tabler/icons': (path) => (path ? undefined : tabler('')),
  '@phosphor-icons/react': phosphor,
  'phosphor-react'(path) {
    const file = /^dist\/icons\/(\w+)(?:\.esm)?(?:\.js)?$/.exec(path)?.[1]
    if (!file) return path ? undefined : phosphor('')
    return { one: phosphor('').find(file, false)?.[1], place: at('/phosphor') }
  },
}
export const iconPackages = Object.keys(packages)
const packageOf = (spec) => iconPackages.find((name) => spec === name || spec?.startsWith(name + '/'))
const known = new Map()
function openIcons(spec) {
  const name = packageOf(spec)
  if (!known.has(spec)) known.set(spec, name && (packages[name](spec.slice(name.length + 1)) ?? {}))
  return known.get(spec)
}
/** Not the drawings in files, such as @tabler/icons/outline/home.svg. */
export const isIcons = (spec) => !!packageOf(spec) && !/^@tabler\/icons\//.test(spec) && !/\.(svg|json|css|png)$/.test(spec)
/** Where a name is now, and what it is called there: [place, name]. react: the file is drawn by React. */
function placeOfIcon(spec, name, react) {
  const { one, place, find } = openIcons(spec) ?? {}
  return one ? (name === 'default' ? [place(react), one] : undefined) : find?.(name, react)
}
/** Whether a page of Tessurix draws it without React. */
export const isIcon = (spec, name) => {
  const [place] = placeOfIcon(spec, name, false) ?? []
  return !!place && !place.startsWith(root + '/react')
}
/** What the report says of a package whose drawings changed: [package, its old versions, text]. */
const redrawn = [
  ['lucide-react', /^\D*0\./, 'Os ícones de @tessurix/icons são os do lucide 1. Alguns foram redesenhados desde a versão 0 que o projeto usa.'],
  ['@tabler/icons-react', /^\D*[12]\./, 'Os ícones de @tessurix/icons/tabler são os do Tabler 3. Alguns foram redesenhados, e as classes agora são tabler-icon e tabler-icon-nome: confira o CSS que usa icon-tabler.'],
  ['@tabler/icons', /^\D*1\./, 'Os ícones de @tessurix/icons/tabler são os do Tabler 3. Alguns foram redesenhados, e as classes agora são tabler-icon e tabler-icon-nome: confira o CSS que usa icon-tabler.'],
  ['phosphor-react', /./, 'Os ícones de @tessurix/icons/phosphor são os do Phosphor 2. Alguns foram redesenhados desde a versão 1 que o projeto usa.'],
]
/** The members that the file takes from import * as Icons. Icons[name] takes any of them. */
function membersOf(source, local) {
  const found = new Set()
  walk(source, (node) => {
    if (ts.isPropertyAccessExpression(node) && node.expression.getText() === local) found.add(node.name.text)
    else if (ts.isQualifiedName(node) && node.left.getText() === local) found.add(node.right.text)
  })
  return [...found]
}
const keepsName = (spec, name, react) => placeOfIcon(spec, name, react)?.[1] === name
export const hasIcons = (spec, source, local) => !!openIcons(spec)?.whole && membersOf(source, local).every((name) => isIcon(spec, name) && keepsName(spec, name, false))

/** Changes the imports in the converted files. drawn: the files that Tessurix draws. Gives { used, left, gone, notes }: left has the names that stay, by package, and gone the packages that nothing asks for. */
export function ownIcons(output, drawn, versions = {}) {
  const left = new Map(iconPackages.map((name) => [name, new Set()]))
  const taken = new Set()
  for (const [path, text] of output) {
    if (typeof text !== 'string' || !/\.(tsx?|mdx)$/.test(path) || !iconPackages.some((name) => text.includes(name))) continue
    const react = !drawn.has(path)
    const change = (text) => {
      const source = ts.createSourceFile(path, text, ts.ScriptTarget.Latest, true, ts.ScriptKind[path.endsWith('.ts') ? 'TS' : 'TSX'])
      const changes = []
      walk(source, (node) => {
        const add = (line, at = node) => changes.push([at.getStart(), at.end, line])
        const spec = (ts.isImportDeclaration(node) || ts.isExportDeclaration(node)) && node.moduleSpecifier?.text
        if (spec && isIcons(spec)) {
          const clause = node.importClause
          const list = ts.isImportDeclaration(node) ? clause?.namedBindings : node.exportClause
          const verb = (ts.isImportDeclaration(node) ? 'import ' : 'export ') + (clause?.isTypeOnly || node.isTypeOnly ? 'type ' : '')
          if (ts.isImportDeclaration(node) ? list && ts.isNamespaceImport(list) : !list || ts.isNamespaceExport(list)) {
            const lost = list && ts.isNamespaceImport(list) ? membersOf(source, list.name.text).filter((name) => !keepsName(spec, name, react)) : []
            if (openIcons(spec).whole && !clause?.name && !lost.length) add(`'${openIcons(spec).whole(react)}'`, node.moduleSpecifier)
            else for (const name of lost) left.get(packageOf(spec)).add(name)
            return
          }
          const items = [...(clause?.name ? [{ name: 'default', local: clause.name.text }] : []), ...(list?.elements ?? []).map((el) => ({ name: (el.propertyName ?? el.name).text, local: el.name.text, type: el.isTypeOnly }))]
          const places = new Map()
          const rest = []
          for (const item of items) {
            const [to, name] = placeOfIcon(spec, item.name, react) ?? []
            if (to) places.set(to, [...(places.get(to) ?? []), (item.type ? 'type ' : '') + (name === item.local ? name : name + ' as ' + item.local)])
            else rest.push(item)
          }
          for (const { name } of rest) left.get(packageOf(spec)).add(name === 'default' ? spec : name)
          if (!places.size) return
          const lines = [...places].map(([to, names]) => `${verb}{ ${names.join(', ')} } from '${to}'`)
          if (rest.length) lines.push(`${verb}{ ${rest.map(({ name, local, type }) => (type ? 'type ' : '') + (name === local ? name : name + ' as ' + local)).join(', ')} } from '${spec}'`)
          add(lines.join('\n'))
          return
        }
        // import('lucide-react') and typeof import('lucide-react').
        if (!ts.isStringLiteralLike(node) || !isIcons(node.text)) return
        const { parent } = node
        const call = ts.isCallExpression(parent) && parent.expression.kind === ts.SyntaxKind.ImportKeyword
        const { whole, loads = whole, one, place } = openIcons(node.text)
        if (whole && ts.isLiteralTypeNode(parent) && ts.isImportTypeNode(parent.parent)) add(`'${whole(react)}'`)
        else if (call && loads) add(`'${loads(react)}'`)
        else if (call && one) add(`import('${place(react)}').then((icons) => ({ default: icons.${one} }))`, parent)
      })
      for (const [start, end] of changes) for (const name of iconPackages) if (new RegExp(`['"\`]${name}[/'"\`]`).test(text.slice(start, end))) taken.add(name)
      for (const [start, end, line] of changes.sort((a, b) => b[0] - a[0])) text = text.slice(0, start) + line + text.slice(end)
      return text
    }
    const next = path.endsWith('.mdx') ? text.replace(/^import\s.*['"]([^'"]+)['"];?[ \t]*$/gm, (line, spec) => (isIcons(spec) ? change(line) : line)) : change(text)
    if (next !== text) output.set(path, next)
  }
  const kept = (name) => [...output].some(([path, text]) => typeof text === 'string' && /\.([cm]?[jt]sx?|mdx?)$/.test(path) && new RegExp(`['"\`]${name}[/'"\`]`).test(text))
  return {
    used: taken.size > 0,
    left,
    // Somebody may use the files of @tabler/icons in the CSS.
    gone: iconPackages.filter((name) => !kept(name) && (name !== '@tabler/icons' || taken.has(name))),
    notes: redrawn.filter(([name, old]) => taken.has(name) && old.test(versions[name] ?? '')).map(([, , text]) => text),
  }
}

/**
 * Modules without JSX that hold icons, such as the items of a menu. A page of Tessurix and a component of React need different ones.
 * sidesOf(file): where the other files run. Gives the sides of each module.
 */
export function iconModules(files, sidesOf) {
  const canPass = (file) => !file.tsx && !file.actions && !file.program && !file.request
  const list = new Set([...files.values()].filter((file) => canPass(file) && file.imports.some((item) => isIcons(item.spec))))
  for (let size = -1; size !== list.size; ) {
    size = list.size
    for (const file of files.values()) if (canPass(file) && file.imports.some((item) => list.has(item.file))) list.add(file)
  }
  const sides = new Map([...list].map((file) => [file, new Set()]))
  const reach = (file, side) => {
    if (sides.get(file).has(side)) return
    sides.get(file).add(side)
    for (const { file: other } of file.imports) if (list.has(other)) reach(other, side)
  }
  for (const file of files.values()) {
    if (list.has(file)) continue
    const others = [...file.imports, ...file.later].map((item) => item.file).filter((other) => list.has(other))
    if (others.length) for (const side of sidesOf(file)) for (const other of others) reach(other, side)
  }
  return sides
}
