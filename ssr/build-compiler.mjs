// tessurix.compiler, in package.json: changes the code of the project makes before it is compiled, such as the ones of styled-components.
import { createHash } from 'node:crypto'
import { readFile, readdir, writeFile } from 'node:fs/promises'
import { basename, dirname, join, relative } from 'node:path'
import ts from './build-typescript.mjs'
import { scopedStyles } from './build-scoped.mjs'

const K = ts.SyntaxKind
const known = ['removeConsole', 'reactRemoveProperties', 'define', 'defineServer', 'styledComponents', 'emotion', 'relay']
const isObject = (value) => !!value && typeof value === 'object' && !Array.isArray(value)
const texts = (value) => Array.isArray(value) && value.every((item) => typeof item === 'string')

/** Checks tessurix.compiler, and says what is wrong in it. */
export function compilerOptions(value = {}) {
  if (!isObject(value)) throw Error('tessurix.compiler needs an object')
  for (const [name, item] of Object.entries(value)) {
    if (!known.includes(name)) throw Error('Unknown option in tessurix.compiler: ' + name)
    if (/^define/.test(name) ? !isObject(item) : name === 'relay' ? !isObject(item) || typeof item.src !== 'string' : typeof item !== 'boolean' && !isObject(item))
      throw Error('tessurix.compiler.' + name + ' needs ' + (/^define/.test(name) ? 'names with their values' : name === 'relay' ? '{ src, artifactDirectory }' : 'true, false or an object'))
  }
  if (isObject(value.removeConsole) && !texts(value.removeConsole.exclude ?? [])) throw Error("tessurix.compiler.removeConsole needs { exclude: ['error'] }")
  if (isObject(value.reactRemoveProperties) && !texts(value.reactRemoveProperties.properties ?? [])) throw Error("tessurix.compiler.reactRemoveProperties needs { properties: ['^data-test'] }")
  for (const name of [...Object.keys(value.define ?? {}), ...Object.keys(value.defineServer ?? {})])
    if (!/^[\p{ID_Start}$_][\p{ID_Continue}$]*(\.[\p{ID_Start}$_][\p{ID_Continue}$]*)*$/u.test(name)) throw Error('Invalid name in tessurix.compiler.define: ' + name)
  return value
}
/** The values of define, for one of the sides. { env: 'NAME', default } is the value of a variable during the build. */
export const definitions = ({ define, defineServer }, client) =>
  Object.fromEntries(
    Object.entries({ ...define, ...(!client && defineServer) }).map(([name, value]) => [name, JSON.stringify(isObject(value) && typeof value.env === 'string' ? process.env[value.env] || value.default : value) ?? 'undefined']),
  )

const hash = (text) => createHash('sha256').update(text).digest('hex').slice(0, 8)
const walk = (node, run) => {
  run(node)
  ts.forEachChild(node, (child) => walk(child, run))
}
/** The name of what receives this value. */
function nameOf(node) {
  for (let at = node.parent; at; at = at.parent) {
    if (ts.isVariableDeclaration(at) || ts.isPropertyAssignment(at) || ts.isPropertyDeclaration(at)) return ts.isIdentifier(at.name) || ts.isStringLiteral(at.name) ? at.name.text : undefined
    if (ts.isBinaryExpression(at)) return ts.isIdentifier(at.left) ? at.left.text : ts.isPropertyAccessExpression(at.left) ? at.left.name.text : undefined
    if (ts.isFunctionLike(at) || ts.isBlock(at) || ts.isJsxElement(at)) return
  }
}
/** The names that these packages have in the file: { local: imported }. */
function importsOf(source, from) {
  const found = new Map()
  for (const node of source.statements) {
    if (!ts.isImportDeclaration(node) || !from(node.moduleSpecifier.text) || !node.importClause || node.importClause.isTypeOnly) continue
    const { name, namedBindings } = node.importClause
    if (name) found.set(name.text, 'default')
    if (namedBindings && ts.isNamedImports(namedBindings)) for (const item of namedBindings.elements) if (!item.isTypeOnly) found.set(item.name.text, (item.propertyName ?? item.name).text)
  }
  return found
}
/** styled.div and styled(View): the part of the chain that names what is drawn. */
function baseOf(node, isStyled) {
  let at = node
  while (at) {
    if (ts.isPropertyAccessExpression(at) && ts.isIdentifier(at.expression) && isStyled(at.expression.text)) return at
    if (ts.isCallExpression(at) && ts.isIdentifier(at.expression) && isStyled(at.expression.text)) return at
    at = ts.isPropertyAccessExpression(at) || ts.isCallExpression(at) ? at.expression : ts.isTaggedTemplateExpression(at) ? at.tag : undefined
  }
}
/** The whole expression, with .attrs() and the CSS. */
const outermost = (node) => {
  let at = node
  while ((ts.isPropertyAccessExpression(at.parent) || ts.isCallExpression(at.parent)) && at.parent.expression === at || (ts.isTaggedTemplateExpression(at.parent) && at.parent.tag === at)) at = at.parent
  return at
}

/**
 * The text of a file with the changes, or undefined when it has none. The lines keep their places.
 * place: the path inside src/, which gives the names of the classes.
 */
export function compileText(text, place, options, { dev = false, metadata = false } = {}) {
  const { reactRemoveProperties, styledComponents, emotion, relay } = options
  const removeConsole = dev && options.removeConsole?.production ? undefined : options.removeConsole
  const wanted = [removeConsole && /\bconsole\b/, reactRemoveProperties && /<\w/, styledComponents && /styled|\bcss=/, emotion && /@emotion|importMap/, relay && /\bgraphql\s*`/, metadata && /@\w/]
  if (isObject(emotion) && emotion.importMap) wanted.push(/\bimport\b/)
  if (!wanted.filter(Boolean).some((test) => test.test(text))) return
  const source = ts.createSourceFile(place, text, ts.ScriptTarget.Latest, true, place.endsWith('x') ? ts.ScriptKind.TSX : ts.ScriptKind.TS)
  const edits = []
  const change = (start, end, value) => edits.push({ start, end, value, order: edits.length })
  const lines = (from, to) => '\n'.repeat(text.slice(from, to).split('\n').length - 1)
  const head = []
  const tail = []

  if (removeConsole) {
    const kept = removeConsole.exclude ?? []
    walk(source, (node) => {
      if (!ts.isCallExpression(node)) return
      const { expression } = node
      const name = ts.isPropertyAccessExpression(expression) ? expression.name.text : ts.isElementAccessExpression(expression) && ts.isStringLiteral(expression.argumentExpression) ? expression.argumentExpression.text : undefined
      if (name === undefined || expression.expression.kind !== K.Identifier || expression.expression.text !== 'console' || kept.includes(name)) return
      change(node.getStart(), node.end, 'void 0' + lines(node.getStart(), node.end))
    })
  }
  if (reactRemoveProperties) {
    const tests = (reactRemoveProperties.properties ?? ['^data-test']).map((item) => new RegExp(item))
    walk(source, (node) => {
      if (ts.isJsxAttribute(node) && tests.some((test) => test.test(node.name.getText()))) change(node.getStart(), node.end, lines(node.getStart(), node.end))
    })
  }
  if (styledComponents) styles(styledComponents === true ? {} : styledComponents)
  if (emotion) labels(emotion === true ? {} : emotion)
  if (relay) queries()
  if (!edits.length && !metadata) return

  // An edit inside another one is part of what the other removes.
  edits.sort((a, b) => a.start - b.start || b.end - a.end || a.order - b.order)
  let result = ''
  let at = 0
  for (const { start, end, value } of edits) {
    if (start < at) continue
    result += text.slice(at, start) + value
    at = end
  }
  result += text.slice(at)
  // Comments such as @jsxImportSource stay first.
  if (head.length) {
    const start = /^(?:\s|\/\/.*|\/\*[^*]*\*+(?:[^/*][^*]*\*+)*\/|(['"])use \w+\1;?)*/.exec(result)[0].length
    result = result.slice(0, start) + head.join(';') + ';' + result.slice(start)
  }
  if (tail.length) result += '\n' + tail.join('\n') + '\n'
  return metadata ? decorated(result, place) : result

  /** styled-components: the same class names in the server and in the browser, names for people in development, and the css property. */
  function styles({ displayName = dev, ssr = true, fileName = true, topLevelImportPaths = [], meaninglessFileNames = ['index'], namespace = '', pure = false, cssProp = true }) {
    const packages = ['styled-components', 'styled-components/native', 'styled-components/macro', ...topLevelImportPaths]
    const names = importsOf(source, (spec) => packages.includes(spec))
    const isStyled = (name) => names.get(name) === 'default' || names.get(name) === 'styled'
    let count = 0
    const file = () => {
      const own = basename(place).replace(/\.\w+$/, '')
      return meaninglessFileNames.includes(own) ? basename(dirname(place)) : own
    }
    const settings = (name) => {
      const own = [name && displayName && 'displayName: ' + JSON.stringify(fileName && file() !== name ? file() + '__' + name : name), ssr && 'componentId: ' + JSON.stringify((namespace ? namespace + '__' : '') + 'sc-' + hash(place) + '-' + count++)].filter(Boolean)
      return own.length ? '.withConfig({ ' + own.join(', ') + ' })' : ''
    }
    walk(source, (node) => {
      const base = (ts.isPropertyAccessExpression(node) || ts.isCallExpression(node)) && baseOf(node, isStyled) === node ? node : undefined
      if (base) {
        const whole = outermost(base)
        if (whole === base) return
        // One that the project wrote wins.
        const chosen = /\.withConfig\(\s*\{[^}]*\bcomponentId\b/.test(text.slice(base.end, whole.end))
        if (!chosen) change(base.end, base.end, settings(nameOf(whole)))
        if (pure) change(whole.getStart(), whole.getStart(), '/* @__PURE__ */ ')
      } else if (pure && ts.isTaggedTemplateExpression(node) && ts.isIdentifier(node.tag) && /^(css|keyframes|createGlobalStyle)$/.test(names.get(node.tag.text))) change(node.getStart(), node.getStart(), '/* @__PURE__ */ ')
    })
    if (!cssProp || !/@jsxImportSource\s+react\b/.test(text)) return
    let views = 0
    walk(source, (node) => {
      if (!ts.isJsxAttribute(node) || node.name.getText() !== 'css' || !node.initializer) return
      const opening = node.parent.parent
      const tag = opening.tagName.getText()
      const view = '_Styled' + tag.replace(/\W/g, '').replace(/^./, (letter) => letter.toUpperCase()) + ++views
      const value = ts.isJsxExpression(node.initializer) ? node.initializer.expression : node.initializer
      if (!value) return
      const target = /^[a-z][\w-]*$/.test(tag) ? JSON.stringify(tag) : tag
      const template = ts.isTaggedTemplateExpression(value) ? value.template : value
      const passed = []
      let css
      if (ts.isStringLiteral(template)) css = '`' + template.text.replace(/[`\\$]/g, '\\$&') + '`'
      else if (ts.isNoSubstitutionTemplateLiteral(template)) css = template.getText()
      else if (ts.isTemplateExpression(template)) {
        css = template.head.getText()
        for (const { expression, literal } of template.templateSpans) {
          css += '(p) => p.$_css' + passed.length + literal.getText()
          passed.push(expression.getText())
        }
      } else {
        css = '`$' + '{(p) => p.$_css0}`'
        passed.push(template.getText())
      }
      const props = passed.map((item, i) => '$_css' + i + '={' + item + '}').join(' ')
      change(node.getStart(), node.end, props + lines(node.getStart(), node.end).slice(props.split('\n').length - 1))
      change(opening.tagName.getStart(), opening.tagName.end, view)
      const closing = ts.isJsxOpeningElement(opening) && opening.parent.closingElement.tagName
      if (closing) change(closing.getStart(), closing.end, view)
      // Only the drawing uses it, so it may come after the components of the file.
      tail.push('const ' + view + ' = _styled(' + target + ')' + settings(tag) + css + ' as any')
    })
    if (views) head.push("import _styled from 'styled-components'")
  }
  /** Emotion: names for people in the classes, and the ones that let a component be part of the selector of another. */
  function labels({ autoLabel = 'dev-only', labelFormat = '[local]', importMap = {} }) {
    const own = { '@emotion/styled': { default: 'styled' }, '@emotion/styled/base': { default: 'styled' }, '@emotion/react': { css: 'css', keyframes: 'keyframes' }, '@emotion/css': { css: 'css', keyframes: 'keyframes', injectGlobal: 'global' } }
    const roles = new Map()
    for (const [spec, list] of Object.entries(own)) for (const [local, imported] of importsOf(source, (name) => name === spec)) if (list[imported]) roles.set(local, list[imported])
    for (const [spec, list] of Object.entries(importMap))
      for (const [local, imported] of importsOf(source, (name) => name === spec)) {
        const [from, name] = list[imported]?.canonicalImport ?? list[imported]?.styledBaseImport ?? []
        const role = own[from]?.[name]
        if (role) roles.set(local, role)
      }
    if (!roles.size) return
    const labelled = autoLabel === 'always' || (autoLabel === 'dev-only' && dev)
    const file = basename(place).replace(/\.\w+$/, '')
    const labelOf = (name) => labelled && name && labelFormat.replaceAll('[local]', name).replaceAll('[filename]', file).replaceAll('[dirname]', basename(dirname(place))).replace(/[^\w-]/g, '-')
    let count = 0
    walk(source, (node) => {
      const tag = ts.isTaggedTemplateExpression(node) ? node.tag : ts.isCallExpression(node) ? node.expression : undefined
      if (tag && ts.isIdentifier(tag) && roles.get(tag.text) === 'css') {
        const label = labelOf(nameOf(node))
        if (!label) return
        if (ts.isCallExpression(node)) change(node.end - 1, node.end - 1, (node.arguments.length && !node.arguments.hasTrailingComma ? ', ' : '') + JSON.stringify('label:' + label + ';'))
        else change(node.end - 1, node.end - 1, ';label:' + label + ';')
        return
      }
      const isStyled = (name) => roles.get(name) === 'styled'
      if (!(ts.isPropertyAccessExpression(node) || ts.isCallExpression(node)) || baseOf(node, isStyled) !== node) return
      const whole = outermost(node)
      if (whole === node) return
      const label = labelOf(nameOf(whole))
      const given = '{ target: ' + JSON.stringify('e' + hash(place) + count++) + (label ? ', label: ' + JSON.stringify(label) : '')
      if (ts.isPropertyAccessExpression(node)) change(node.getStart(), node.end, node.expression.text + '(' + JSON.stringify(node.name.text) + ', ' + given + ' })')
      else if (node.arguments[1]) change(node.arguments[1].getStart(), node.arguments[1].end, given + ', ...' + node.arguments[1].getText() + ' }')
      else if (node.arguments[0]) change(node.arguments[0].end, node.arguments[0].end, ', ' + given + ' }')
    })
  }
  /** Relay: each graphql`...` is the file that relay-compiler made for it. */
  function queries() {
    const names = importsOf(source, (spec) => /^(react-relay|relay-runtime)(\/|$)/.test(spec))
    walk(source, (node) => {
      if (!ts.isTaggedTemplateExpression(node) || !ts.isIdentifier(node.tag) || names.get(node.tag.text) !== 'graphql') return
      const name = /\b(?:query|mutation|subscription|fragment)\s+(\w+)/.exec(node.template.getText())?.[1]
      if (!name) throw Error(place + ': cada graphql`...` precisa de um nome, como query ' + basename(place).replace(/\W.*$/, '') + 'Query')
      const folder = relay.artifactDirectory === undefined ? join(dirname(place), '__generated__') : relay.artifactDirectory.replace(/^(\.\/)?(src\/)?/, '')
      const path = relative(dirname(place), folder).replaceAll('\\', '/')
      const local = '_relay_' + name
      if (!head.some((line) => line.includes(' ' + local + ' '))) head.push('import ' + local + " from '" + (path.startsWith('.') ? '' : './') + (path && path + '/') + name + ".graphql'")
      change(node.getStart(), node.end, local + lines(node.getStart(), node.end))
    })
  }
}
/** emitDecoratorMetadata: the types of what a decorator receives, which esbuild does not write. */
function decorated(text, place) {
  const { outputText } = ts.transpileModule(text, {
    fileName: place,
    compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.ESNext, jsx: ts.JsxEmit.Preserve, experimentalDecorators: true, emitDecoratorMetadata: true, useDefineForClassFields: false, verbatimModuleSyntax: false },
  })
  return outputText
}
/** Changes the copy of src/ that this build uses. */
export async function compileSources(value, folder, { dev, metadata, load }) {
  const options = compilerOptions(value)
  const scoped = new Map()
  await Promise.all(
    (await readdir(folder, { recursive: true, withFileTypes: true }))
      .flatMap((item) => (item.isDirectory() ? [] : relative(folder, join(item.parentPath, item.name))))
      .filter((path) => /\.tsx?$/.test(path) && !/\.d\.ts$|(^|[\\/])__generated__[\\/]/.test(path))
      .map(async (path) => {
        const file = join(folder, path)
        const text = await readFile(file, 'utf8')
        const place = path.replaceAll('\\', '/')
        // Other files are read as the project wrote them, so nothing is written before all of them are ready.
        const own = scopedStyles(text, place, load)
        if (own) scoped.set(place, own)
        const result = compileText(own?.text ?? text, place, options, { dev, metadata: metadata && /^\s*@\w/m.test(text) }) ?? own?.text
        return result !== undefined && [file, result]
      }),
  ).then((all) => Promise.all(all.filter(Boolean).map(([file, text]) => writeFile(file, text))))
  // The CSS of <style jsx>, in the order of the files. The same sheet goes once.
  const parts = [...scoped].sort(([a], [b]) => (a < b ? -1 : 1)).map(([, item]) => item)
  return { css: [...new Set(parts.flatMap((item) => item.css))].join('\n'), early: [...new Set(parts.flatMap((item) => item.early))].join('\n') }
}
