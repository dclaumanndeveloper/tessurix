// migrate-next: the rules of turbopack and of webpack in next.config, and the SVG files that they turn into components.
import { existsSync, readFileSync } from 'node:fs'
import { join, matchesGlob, relative } from 'node:path'
import { slash, ts, walk } from './next-source.mjs'

export const webpackNote = 'as regras simples com loaders foram para "tessurix.loaders", no package.json. O resto o build, que usa esbuild, não lê.'
const svgr = /^@svgr\/webpack$/
/** The value of a node made of literals. A regular expression becomes the text "/text/i". */
function read(node) {
  if (ts.isAsExpression(node) || ts.isSatisfiesExpression(node) || ts.isParenthesizedExpression(node)) return read(node.expression)
  if (ts.isStringLiteralLike(node)) return node.text
  if (ts.isNumericLiteral(node)) return Number(node.text)
  if (node.kind === ts.SyntaxKind.TrueKeyword || node.kind === ts.SyntaxKind.FalseKeyword) return node.kind === ts.SyntaxKind.TrueKeyword
  if (node.kind === ts.SyntaxKind.NullKeyword) return null
  if (node.kind === ts.SyntaxKind.RegularExpressionLiteral) return node.text
  if (ts.isCallExpression(node) && node.expression.getText() === 'require.resolve' && node.arguments[0]) return read(node.arguments[0])
  if (ts.isArrayLiteralExpression(node)) return node.elements.map(read)
  if (ts.isObjectLiteralExpression(node))
    return Object.fromEntries(node.properties.map((prop) => {
      if (!ts.isPropertyAssignment(prop) || ts.isComputedPropertyName(prop.name)) throw Error('value')
      return [prop.name.text, read(prop.initializer)]
    }))
  throw Error('value')
}
export const tried = (node) => {
  try {
    return read(node)
  } catch {
    return undefined
  }
}
const loadersOf = (use) => [use ?? []].flat().map((item) => (typeof item === 'string' ? { loader: item } : item))

/**
 * rules: what goes to tessurix.loaders. drawings: the rules of @svgr/webpack, which the build does by itself. files: loaders of the project.
 * seen: the options that need no other note.
 */
export function readLoaders(base) {
  const found = { rules: {}, drawings: [], files: [], notes: [], seen: new Set() }
  const name = ['ts', 'js', 'mjs'].map((ext) => 'next.config.' + ext).find((file) => existsSync(join(base, file)))
  if (!name) return found
  const note = (text) => found.notes.push({ file: name, text })
  const source = ts.createSourceFile(name, readFileSync(join(base, name), 'utf8'), ts.ScriptTarget.Latest, true)
  const add = (glob, rule, whole) => {
    const loaders = loadersOf(rule.loaders)
    if (loaders.some((item) => typeof item?.loader !== 'string')) return false
    const drawing = loaders.find((item) => svgr.test(item.loader))
    if (drawing) {
      const { icon, ...rest } = drawing.options ?? {}
      found.drawings.push({ glob: glob.replace(/^\.\//, ''), icon: icon === true })
      if (loaders.length > 1 || Object.keys(rest).length) note('@svgr/webpack: os desenhos viram componentes com ?component e ?react. As opções ' + (Object.keys(rest).join(', ') || 'dos outros loaders') + ' não têm equivalente.')
      return true
    }
    for (const { loader } of loaders) if (loader.startsWith('.') && !found.files.includes(loader)) found.files.push(loader)
    const kept = { ...(rule.condition !== undefined && { condition: rule.condition }), ...((loaders.length || !(rule.type || rule.as)) && { loaders: loaders.map((item) => (item.options ? item : item.loader)) }), ...(rule.as && { as: rule.as }), ...(rule.type && { type: rule.type }) }
    const own = Object.keys(kept).length === 1 && kept.loaders ? kept.loaders : kept
    found.rules[glob] = whole ? [...(found.rules[glob] ?? []), kept] : own
    return true
  }
  const turbopack = (rules) => {
    let whole = true
    for (const prop of rules.properties) {
      const glob = prop.name && ts.isStringLiteralLike(prop.name) ? prop.name.text : undefined
      const value = glob && ts.isPropertyAssignment(prop) ? tried(prop.initializer) : undefined
      const list = Array.isArray(value) ? (value.some((item) => item?.loaders) ? value : [{ loaders: value }]) : value ? [value] : []
      if (!list.length || !list.every((rule) => rule?.loaders && add(glob, rule, list.length > 1))) whole = false
    }
    return whole
  }
  const webpack = (config) => {
    let whole = true
    walk(config, (node) => {
      if (!ts.isObjectLiteralExpression(node)) return
      const prop = (key) => node.properties.find((item) => ts.isPropertyAssignment(item) && item.name.getText() === key)?.initializer
      const [test, use] = [prop('test'), prop('use') ?? prop('loader')]
      if (!test) return
      if (!use) {
        // The copy of the rule of the images, for the addresses that end with ?url, as the page of SVGR says.
        if (!/svg/.test(test.getText()) || !node.properties.some(ts.isSpreadAssignment)) whole = false
        return
      }
      const end = /^\/\\\.\(?([\w|?]+)\)?\$\/i?$/.exec(tried(test) ?? '')?.[1]
      const value = tried(use)
      const options = prop('use') ? undefined : prop('options') && tried(prop('options'))
      const list = value && loadersOf(value).map((item) => ({ ...item, ...(options && { options }) }))
      if (!end || !list) return void (whole = false)
      // ya?ml is yml and yaml.
      for (const one of end.split('|').flatMap((part) => (part.includes('?') ? [part.replace(/\w\?/, ''), part.replace('?', '')] : [part]))) if (!add('*.' + one, { loaders: list, as: '*.js' })) whole = false
      for (const key of ['include', 'enforce', 'oneOf']) if (prop(key)) whole = false
    })
    // What else the function does.
    const body = config.body && ts.isBlock(config.body) ? config.body.statements : []
    if (body.some((item) => !ts.isReturnStatement(item) && !/\.module\.rules\b|fileLoaderRule/.test(item.getText()))) whole = false
    return whole
  }
  walk(source, (node) => {
    if (ts.isPropertyAssignment(node) && node.name.getText() === 'rules' && ts.isObjectLiteralExpression(node.initializer)) {
      const above = node.parent.parent
      const key = ts.isPropertyAssignment(above) ? above.name.getText() : ''
      if (key !== 'turbopack' && key !== 'turbo') return
      const others = node.parent.properties.filter((item) => item !== node && !/^(root|resolveExtensions)$/.test(item.name?.getText()))
      if (turbopack(node.initializer) && !others.length) found.seen.add(key)
    } else if ((ts.isPropertyAssignment(node) || ts.isMethodDeclaration(node)) && node.name.getText() === 'webpack') {
      const run = ts.isMethodDeclaration(node) ? node : node.initializer
      const before = Object.keys(found.rules).length + found.drawings.length
      if (webpack(run) && Object.keys(found.rules).length + found.drawings.length > before) found.seen.add('webpack')
      // The other form, webpack: (config) => …, has its note with the other options.
      else if (ts.isMethodDeclaration(node)) note('webpack: ' + webpackNote)
    }
  })
  // The two compilers of Next.js usually have the same rule.
  for (const [glob, rule] of Object.entries(found.rules)) if (Array.isArray(rule) && rule.length === 1 && rule[0]?.loaders && !rule[0].condition && !rule[0].as) found.rules[glob] = rule[0].loaders
  return found
}
/** What the rules do with a file: { icon } for a component, or true when a loader reads it. */
export function loaderOf(found, base, path) {
  const own = slash(relative(base, path))
  const covers = (glob) => matchesGlob(own, glob.includes('/') ? glob : '**/' + glob)
  const drawing = found.drawings.find(({ glob }) => covers(glob))
  if (drawing) return { drawing: true, icon: drawing.icon }
  return Object.keys(found.rules).some(covers) ? { drawing: false } : undefined
}
/** The names that a file only exports from drawings: export { default as Logo } from './logo.svg'. */
export function drawnExports(file, isDrawing) {
  const names = new Map()
  for (const { node, target } of file.imports) {
    if (!ts.isExportDeclaration(node) || !target || !isDrawing(target) || !node.exportClause || !ts.isNamedExports(node.exportClause)) continue
    for (const el of node.exportClause.elements) names.set(el.name.text, target)
  }
  return names
}
