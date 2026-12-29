// lucide-react and @radix-ui/react-icons become @tessurix/icons, which has the same drawings and names. A name that it does not have stays where it was.
import { readFileSync } from 'node:fs'
import { ts, walk } from './next-source.mjs'

const root = '@tessurix/icons'
const read = (file) => JSON.parse(readFileSync(new URL(file, import.meta.url), 'utf8'))
const names = read('icon-names.json')
const radix = '@radix-ui/react-icons'
const ofRadix = new Set([...read('radix-icon-names.json').split(' '), 'IconProps'])
export const iconPackages = ['lucide-react', radix]
/** house and home -> House */
const files = new Map(Object.entries(names).flatMap(([list, all]) => list.split(' ').map((file) => [file, all.split(' ')[0]])))
const all = new Set(Object.values(names).flatMap((list) => list.split(' ').flatMap((name) => [name, name + 'Icon', 'Lucide' + name])))
for (const name of 'Icon IconNode LucideIcon LucideIconData LucideIconNode LucideProps createLucideIcon icons'.split(' ')) all.add(name)
const ofReact = new Set('LucideProvider LucideProviderProps SVGAttributes useLucideContext'.split(' '))
const chosen = new Set('DynamicIcon IconName dynamicIconImports iconNames'.split(' '))
export const isIcons = (spec) => /^(lucide-react|@radix-ui\/react-icons)(\/|$)/.test(spec ?? '')
const packageOf = (spec) => (spec.startsWith(radix) ? radix : 'lucide-react')
const isWhole = (spec) => spec === radix || /^lucide-react(\/(icons|types))?$/.test(spec)
const rootOf = (spec, react) => root + (react ? '/react' : '') + (spec === radix ? '/radix' : '')
const fileOf = (spec) => files.get(/^lucide-react\/(?:dist\/esm\/)?icons\/([\w-]+)(?:\.m?js)?$/.exec(spec)?.[1])
/** Where a name is now, and what it is called there: [place, name]. react: the file is drawn by React. */
function placeOfIcon(spec, name, react) {
  const place = rootOf(spec, react)
  if (spec === radix) return ofRadix.has(name) ? [place, name] : undefined
  if (isWhole(spec)) return all.has(name) || (react && ofReact.has(name)) ? [place, name] : undefined
  if (name === 'default' && fileOf(spec)) return [place, fileOf(spec)]
  if (/^lucide-react\/dynamic(IconImports)?(\.m?js)?$/.test(spec) && (chosen.has(name) || (name === 'default' && /Imports/.test(spec)))) return [root + '/react/dynamic', name]
}
/** Whether a page of Tessurix draws it without React. */
export const isIcon = (spec, name) => /^@tessurix\/icons(\/radix)?$/.test(placeOfIcon(spec, name, false)?.[0])
/** The members that the file takes from import * as Icons. Icons[name] takes any of them. */
function membersOf(source, local) {
  const found = new Set()
  walk(source, (node) => {
    if (ts.isPropertyAccessExpression(node) && node.expression.getText() === local) found.add(node.name.text)
    else if (ts.isQualifiedName(node) && node.left.getText() === local) found.add(node.right.text)
  })
  return [...found]
}
export const hasIcons = (spec, source, local) => isWhole(spec) && membersOf(source, local).every((name) => isIcon(spec, name))

/** Changes the imports in the converted files. drawn: the files that Tessurix draws. Gives { used, left, gone }: left has the names that stay, by package, and gone the packages that nothing asks for. */
export function ownIcons(output, drawn) {
  const left = new Map(iconPackages.map((name) => [name, new Set()]))
  let used = false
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
            const lost = list && ts.isNamespaceImport(list) ? membersOf(source, list.name.text).filter((name) => !placeOfIcon(spec, name, react)) : []
            if (isWhole(spec) && !clause?.name && !lost.length) add(`'${rootOf(spec, react)}'`, node.moduleSpecifier)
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
        // import('lucide-react'), require('lucide-react') and typeof import('lucide-react').
        if (!ts.isStringLiteralLike(node) || !isIcons(node.text)) return
        const { parent } = node
        const call = ts.isCallExpression(parent) && parent.expression.kind === ts.SyntaxKind.ImportKeyword
        if (isWhole(node.text) && (call || (ts.isLiteralTypeNode(parent) && ts.isImportTypeNode(parent.parent)))) add(`'${rootOf(node.text, react)}'`)
        else if (call && fileOf(node.text)) add(`import('${rootOf('lucide-react', react)}').then((icons) => ({ default: icons.${fileOf(node.text)} }))`, parent)
        else if (call && placeOfIcon(node.text, 'DynamicIcon', react)) add(`'${root}/react/dynamic'`)
      })
      for (const [start, end, line] of changes.sort((a, b) => b[0] - a[0])) text = text.slice(0, start) + line + text.slice(end)
      return text
    }
    const next = path.endsWith('.mdx') ? text.replace(/^import\s.*['"](?:lucide-react|@radix-ui\/react-icons)(\/[^'"]*)?['"];?[ \t]*$/gm, change) : change(text)
    used ||= next !== text
    if (next !== text) output.set(path, next)
  }
  const kept = (name) => [...output].some(([path, text]) => typeof text === 'string' && /\.([cm]?[jt]sx?|mdx?)$/.test(path) && new RegExp(`['"\`]${name}[/'"\`]`).test(text))
  return { used, left, gone: iconPackages.filter((name) => !kept(name)) }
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
