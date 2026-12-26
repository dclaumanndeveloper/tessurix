// migrate-next: compiler and env of next.config, the decorators of tsconfig.json and the files of Relay.
import { existsSync, readFileSync, readdirSync } from 'node:fs'
import { join, posix } from 'node:path'
import { ts } from './next-source.mjs'
import { tried } from './next-loaders.mjs'

const plain = (node) => (ts.isAsExpression(node) || ts.isSatisfiesExpression(node) || ts.isParenthesizedExpression(node) || ts.isNonNullExpression(node) ? plain(node.expression) : node)
/** A text, or a variable read during the build: process.env.NAME || 'text'. */
function valueOf(node) {
  const at = plain(node)
  const name = /^process\.env(?:\.(\w+)|\[['"](\w+)['"]\])$/.exec(at.getText())
  if (name) return { env: name[1] ?? name[2] }
  if (ts.isTemplateExpression(at) && at.templateSpans.length === 1 && !at.head.text && !at.templateSpans[0].literal.text) return valueOf(at.templateSpans[0].expression)
  if (ts.isBinaryExpression(at) && [ts.SyntaxKind.BarBarToken, ts.SyntaxKind.QuestionQuestionToken].includes(at.operatorToken.kind)) {
    const [from, other] = [valueOf(at.left), tried(at.right)]
    return from?.env && from.default === undefined && other !== undefined ? { ...from, default: other } : undefined
  }
  const value = tried(at)
  return typeof value === 'object' ? undefined : value
}
/** The names with the values that could be read. say(name) reports the others. */
function valuesOf(node, prefix, say) {
  const result = {}
  if (!ts.isObjectLiteralExpression(node)) return void say()
  for (const prop of node.properties) {
    const value = ts.isPropertyAssignment(prop) ? valueOf(prop.initializer) : undefined
    const name = prop.name && (ts.isStringLiteralLike(prop.name) ? prop.name.text : prop.name.getText())
    if (value === undefined) say(name ?? prop.getText())
    else result[prefix + name] = value
  }
  return result
}
const hooks = { runAfterProductionCompile: 'rode o código depois do build, com um script "postbuild" no package.json.', styledJsx: 'styled-jsx já funciona, sem opções.' }
/** Reads compiler and env into options.compiler. Returns whether the option was one of them. */
export function compilerRule(name, node, options, say) {
  const add = (values) => Object.keys(values).length && (options.compiler = { ...options.compiler, ...values })
  if (name === 'env') {
    const found = valuesOf(node, 'process.env.', (item) => say('env' + (item ? '.' + item : '') + ': escreva o valor em "tessurix.compiler.define", no package.json, com o nome process.env.' + (item ?? 'NOME') + '.'))
    if (found && Object.keys(found).length) add({ define: { ...options.compiler?.define, ...found } })
    return true
  }
  if (name !== 'compiler') return false
  if (!ts.isObjectLiteralExpression(plain(node))) {
    say('compiler: escreva as opções em "tessurix.compiler", no package.json.')
    return true
  }
  for (const prop of plain(node).properties) {
    const key = prop.name?.getText()
    if (hooks[key]) say('compiler.' + key + ': ' + hooks[key])
    else if (/^define(Server)?$/.test(key) && ts.isPropertyAssignment(prop)) {
      const found = valuesOf(plain(prop.initializer), '', (item) => say('compiler.' + key + (item ? '.' + item : '') + ': escreva o valor em "tessurix.compiler.' + key + '", no package.json.'))
      if (found && Object.keys(found).length) add({ [key]: { ...options.compiler?.[key], ...found } })
    } else {
      const known = ['removeConsole', 'reactRemoveProperties', 'styledComponents', 'emotion', 'relay'].includes(key)
      // removeConsole: process.env.NODE_ENV === 'production'
      const production = ts.isPropertyAssignment(prop) && /^process\.env\.NODE_ENV\s*={2,3}\s*['"]production['"](?:\s*\?\s*.+?\s*:\s*(?:false|undefined))?$/.exec(plain(prop.initializer).getText().replaceAll('\n', ' '))
      const value = !ts.isPropertyAssignment(prop) ? undefined : production && ts.isConditionalExpression(plain(prop.initializer)) ? tried(plain(prop.initializer).whenTrue) : production ? true : tried(plain(prop.initializer))
      if (value === undefined || !known) say('compiler.' + (key ?? prop.getText()) + ': ' + (known ? 'escreva o valor em "tessurix.compiler", no package.json.' : 'sem equivalente direto.'))
      else if (value !== false) {
        if (key === 'relay' && value.artifactDirectory) value.artifactDirectory = posix.join('src', value.artifactDirectory.replace(/^(\.\/)?(src\/)?/, ''))
        add({ [key]: production && key === 'removeConsole' ? { ...(value === true ? {} : value), production: true } : value })
      }
    }
  }
  return true
}
const ownOptions = (base) => {
  const file = ['tsconfig.json', 'jsconfig.json'].map((name) => join(base, name)).find((path) => existsSync(path))
  return file ? (ts.readConfigFile(file, (path) => readFileSync(path, 'utf8')).config?.compilerOptions ?? {}) : {}
}
/** The package that draws the JSX of the React files, when it is not React. */
export function jsxSource(base) {
  const { jsxImportSource } = ownOptions(base)
  if (jsxImportSource) return jsxImportSource === 'react' ? undefined : jsxImportSource
  const config = ['ts', 'js', 'mjs'].map((ext) => join(base, 'next.config.' + ext)).find((path) => existsSync(path))
  return config && /\bemotion:\s*(true|\{)/.test(readFileSync(config, 'utf8')) ? '@emotion/react' : undefined
}
/** The options of tsconfig.json that change what the code does. */
export function typeOptions(base) {
  const own = ownOptions(base)
  return Object.fromEntries(['experimentalDecorators', 'emitDecoratorMetadata', 'useDefineForClassFields', 'strictPropertyInitialization'].filter((name) => own[name] !== undefined).map((name) => [name, own[name]]))
}
/** What relay-compiler wrote, which no file of the project imports by its name. */
export function relayFiles(base, relay) {
  if (!relay?.artifactDirectory) return []
  const place = relay.artifactDirectory
  const folder = [place, place.replace(/^src\//, '')].map((path) => join(base, path)).find((path) => existsSync(path))
  return folder ? readdirSync(folder).filter((name) => /\.graphql\.(ts|js)$/.test(name)).map((name) => [place + '/' + name, join(folder, name)]) : []
}
/**
 * The declarations of a .d.ts file that still make sense: the theme of styled-components, the types of Window, of other packages and of the variables.
 * Tessurix declares its own drawings and styles, and next-intl and next-auth have their own conversion.
 * place(spec): the address of a file of the project, or undefined.
 */
export function projectTypes({ source }, place) {
  const own = /^(next|next-intl|use-intl|next-auth|@auth|@clerk)(\/|$)|^\*?.*\.(css|s[ac]ss|less|svg|png|jpe?g|webp|avif|gif|ico|bmp|mdx?)(\?.*)?$/
  const kept = []
  let useful = false
  for (const node of source.statements) {
    if (ts.isImportDeclaration(node)) {
      const spec = node.moduleSpecifier.text
      if (own.test(spec)) continue
      const to = place(spec)
      if (to === undefined) return
      kept.push(source.text.slice(node.getStart(), node.moduleSpecifier.getStart()) + "'" + to + "'")
      continue
    }
    if (ts.isExportDeclaration(node) && !node.moduleSpecifier) {
      kept.push(node.getText())
      continue
    }
    if (ts.isModuleDeclaration(node) && (ts.isStringLiteral(node.name) ? own.test(node.name.text) : /\bIntlMessages\b/.test(node.getText()))) continue
    if (/\bIntlMessages\b/.test(node.getText())) continue
    useful = true
    kept.push(node.getText().replaceAll('NEXT_PUBLIC_', 'PUBLIC_'))
  }
  return useful ? kept.join('\n') + '\n' : undefined
}
