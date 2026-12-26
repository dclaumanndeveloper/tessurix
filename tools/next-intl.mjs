// next-intl and use-intl in migrate-next: the texts, the languages of the addresses and the navigation.
import { existsSync, readFileSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { ts, walk } from './next-source.mjs'

export const isIntl = (spec) => /^(next|use)-intl(\/|$)/.test(spec)
const renamed = {
  NextIntlClientProvider: 'IntlProvider', getRequestConfig: 'defineIntl', AppConfig: 'AppIntl', _Translator: 'Translator',
  DateTimeFormatOptions: 'DateTimeOptions', NumberFormatOptions: 'NumberOptions', RelativeTimeFormatOptions: 'RelativeOptions',
  GetRequestConfigParams: 'IntlRequest', RequestConfig: 'IntlConfig',
}
const common = 'AppIntl DateTimeOptions Formats IntlConfig IntlError IntlErrorCode IntlProvider Locale Messages NumberOptions RelativeOptions Translator createFormatter createTranslator hasLocale useExtracted useFormatter useLocale useMessages useNow useTimeZone useTranslations'.split(' ')
const onServer = new Set([...common, ...'IntlRequest defineIntl getExtracted getFormatter getLocale getMessages getNow getTimeZone getTranslations'.split(' ')])
const onBrowser = new Set(common)
/** Types with no name of their own here. */
const plain = { AbstractIntlMessages: 'Record<string, unknown>', Timezone: 'string', TranslationValues: 'Record<string, string | number | Date>' }
const maker = /^create(Localized|SharedPathnames|LocalizedPathnames)?Navigation$/

const unwrap = (node) => {
  while (node && (ts.isAsExpression(node) || ts.isSatisfiesExpression(node) || ts.isParenthesizedExpression(node))) node = node.expression
  return node
}
const elementsOf = (node) => {
  const list = node.importClause?.namedBindings
  return list && ts.isNamedImports(list) ? [...list.elements] : []
}
const original = (el) => (el.propertyName ?? el.name).text
/** Local name -> original name of what came from these modules. */
function namesOf(file, pattern) {
  const names = new Map()
  for (const { node, spec } of file.imports) {
    if (!ts.isImportDeclaration(node) || !pattern.test(spec)) continue
    if (node.importClause?.name) names.set(node.importClause.name.text, 'default')
    for (const el of elementsOf(node)) names.set(el.name.text, original(el))
  }
  return names
}
const callOf = (node, names, wanted) => {
  const call = unwrap(node)
  return call && ts.isCallExpression(call) && ts.isIdentifier(call.expression) && names.has(call.expression.text) && wanted.test(names.get(call.expression.text)) ? call : undefined
}
const literalObject = (node) => {
  const value = unwrap(node)
  return value && ts.isObjectLiteralExpression(value) ? value : undefined
}
const propOf = (object, name) => object?.properties.find((prop) => prop.name?.getText() === name)
const valueOf = (prop) => (prop && ts.isPropertyAssignment(prop) ? unwrap(prop.initializer) : prop && ts.isShorthandPropertyAssignment(prop) ? prop.name : undefined)

/** Where useExtracted() writes: the options that createNextIntlPlugin() has in next.config. */
export function extraction(base) {
  const path = ['ts', 'mts', 'js', 'mjs'].map((ext) => join(base, 'next.config.' + ext)).find((file) => existsSync(file))
  if (!path) return
  const text = readFileSync(path, 'utf8')
  if (!/next-intl\/plugin/.test(text)) return
  let found
  walk(ts.createSourceFile(path, text, ts.ScriptTarget.Latest, true), (node) => {
    const messages = ts.isPropertyAssignment(node) && node.name.getText() === 'messages' ? literalObject(node.initializer) : undefined
    if (!messages || found) return
    const written = (object, name) => {
      const value = valueOf(propOf(object, name))
      if (value && ts.isArrayLiteralExpression(value)) return value.elements.every(ts.isStringLiteralLike) ? value.elements.map((el) => el.text) : undefined
      return value && ts.isStringLiteralLike(value) ? value.text : undefined
    }
    const old = literalObject(valueOf(propOf(node.parent, 'extract')))
    const locales = written(messages, 'locales')
    found = {
      extract: !!propOf(node.parent, 'extract') && valueOf(propOf(node.parent, 'extract'))?.kind !== ts.SyntaxKind.FalseKeyword,
      path: written(old, 'path') ?? [written(messages, 'path')].flat()[0],
      sourceLocale: written(messages, 'sourceLocale') ?? written(old, 'sourceLocale'),
      ...(Array.isArray(locales) && { locales }),
      outside: [written(node.parent, 'srcPath') ?? []].flat().some((from) => /^\.\.|node_modules/.test(from)),
      format: written(messages, 'format') ?? (propOf(messages, 'format') ? 'own' : 'json'),
    }
  })
  return found
}
/** A file .po as the object of a file .json. source: it is the language of the code, whose texts may be only in msgid. */
export function fromPo(text, source) {
  const tree = {}
  // The first layout of next-intl: the key in msgid and the namespace in msgctxt.
  const old = /X-Crowdin-SourceKey: msgstr/.test(text)
  for (const block of text.replace(/\r/g, '').split(/\n\s*\n/)) {
    const entry = {}
    let field
    for (const line of block.split('\n')) {
      const [, name, value] = /^(msgctxt|msgid|msgstr)?\s*(".*")\s*$/.exec(line) ?? []
      if (value === undefined) continue
      field = name ?? field
      if (field) entry[field] = (entry[field] ?? '') + JSON.parse(value)
    }
    const key = old ? entry.msgid && (entry.msgctxt ? entry.msgctxt + '.' : '') + entry.msgid : (entry.msgctxt ?? entry.msgid)
    if (!key) continue
    const parts = key.split('.')
    const last = parts.pop()
    let at = tree
    for (const part of parts) at = Object.hasOwn(at, part) && typeof at[part] === 'object' ? at[part] : (at[part] = {})
    at[last] = entry.msgstr || (source && !old ? entry.msgid : '') || ''
  }
  return tree
}

/** Path of the module with getRequestConfig(), which no page imports. */
export function requestFile(base) {
  let asked
  for (const ext of ['ts', 'mts', 'js', 'mjs']) {
    const path = join(base, 'next.config.' + ext)
    if (!existsSync(path)) continue
    const text = readFileSync(path, 'utf8')
    const name = /import\s+(\w+)\s+from\s+['"]next-intl\/plugin['"]|(\w+)\s*=\s*require\(['"]next-intl\/plugin['"]\)/.exec(text)
    if (name) asked = new RegExp('\\b' + (name[1] ?? name[2]) + '\\(\\s*(?:\\{[^}]*?requestConfig:\\s*)?[\'"]([^\'"]+)').exec(text)?.[1] ?? asked
  }
  const paths = asked ? [resolve(base, asked)] : ['i18n/request', 'src/i18n/request', 'i18n', 'src/i18n'].flatMap((path) => ['.ts', '.tsx', '.js', '.jsx'].map((ext) => join(base, path + ext)))
  return paths.find((path) => existsSync(path) && /next-intl/.test(readFileSync(path, 'utf8')))
}

/** Where the project declares its languages and its navigation. */
export function readIntl(project) {
  const intl = { navigation: new Map(), routing: undefined, folder: undefined, dropped: new Set(), used: false }
  let inline
  for (const file of project.files.values()) {
    if (!file.imports.some(({ spec }) => isIntl(spec))) continue
    intl.used = true
    const names = namesOf(file, /^next-intl\/(navigation|routing|middleware)$/)
    for (const statement of file.source.statements) {
      if (ts.isExportAssignment(statement)) {
        const call = callOf(statement.expression, names, /^default$/)
        if (call && literalObject(call.arguments[0])) inline = { file, object: literalObject(call.arguments[0]) }
      }
      if (!ts.isVariableStatement(statement)) continue
      for (const item of statement.declarationList.declarations) {
        const routing = callOf(item.initializer, names, /^defineRouting$/)
        if (routing && ts.isIdentifier(item.name)) intl.routing = { file, name: item.name.text, call: routing, object: literalObject(routing.arguments[0]), exported: file.exports.has(item.name.text) }
        const guard = callOf(item.initializer, names, /^default$/)
        if (guard && literalObject(guard.arguments[0])) inline = { file, object: literalObject(guard.arguments[0]) }
        const navigation = callOf(item.initializer, names, maker)
        if (!navigation) continue
        const given = new Map()
        if (ts.isObjectBindingPattern(item.name)) for (const el of item.name.elements) if (ts.isIdentifier(el.name)) given.set(el.name.text, (el.propertyName ?? el.name).getText())
        intl.navigation.set(file, { names: given, statement, item })
        inline ??= literalObject(navigation.arguments[0]) && { file, object: literalObject(navigation.arguments[0]) }
      }
    }
  }
  intl.routing ??= inline
  const first = project.routes.map(({ parts }) => /^\[(\w+)\]$/.exec(parts.find((part) => !/^\(.*\)$/.test(part)) ?? '')?.[1]).find(Boolean)
  intl.folder = first
  // Files that only made the navigation leave.
  for (const [file, { statement }] of intl.navigation)
    if (file.source.statements.every((node) => node === statement || ts.isImportDeclaration(node))) intl.dropped.add(file)
  const { middleware } = project
  if (middleware) {
    const names = namesOf(middleware, /^next-intl\/middleware$/)
    const only = middleware.source.statements.every(
      (node) => ts.isImportDeclaration(node) || (ts.isExportAssignment(node) && callOf(node.expression, names, /^default$/)) || (ts.isVariableStatement(node) && node.declarationList.declarations[0].name.getText() === 'config'),
    )
    if (names.size && only) intl.dropped.add(middleware)
  }
  return intl
}

/** The options of defineRouting() as the ones of i18n. undefined: there is no equal behaviour. */
export function routingText({ file, object }, folder, report) {
  if (!object) return void report(file, undefined, 'idioma', 'Escreva i18n em _routes.server.ts com locales e defaultLocale.')
  const lines = []
  const add = (name, prop) => lines.push(ts.isShorthandPropertyAssignment(prop) && prop.name.text === name ? name : name + ': ' + (ts.isShorthandPropertyAssignment(prop) ? prop.name.text : prop.initializer.getText()))
  for (const prop of object.properties) {
    const name = prop.name?.getText()
    if (!ts.isPropertyAssignment(prop) && !ts.isShorthandPropertyAssignment(prop)) {
      lines.push(prop.getText())
      report(file, prop, 'idioma', 'Confira se estas opções têm os nomes de i18n: prefix, detect, cookie, domains e pathnames.')
    } else if (['locales', 'defaultLocale', 'domains', 'pathnames'].includes(name)) add(name, prop)
    else if (name === 'localeDetection') add('detect', prop)
    else if (name === 'localePrefix' || name === 'localeCookie') continue
    else if (name !== 'alternateLinks') report(file, prop, 'idioma', name + ' de defineRouting() sem equivalente.')
  }
  const prefix = valueOf(propOf(object, 'localePrefix'))
  const mode = prefix && ts.isObjectLiteralExpression(prefix) ? valueOf(propOf(prefix, 'mode')) : prefix
  const others = prefix && ts.isObjectLiteralExpression(prefix) ? propOf(prefix, 'prefixes') : undefined
  if (others) add('prefixes', others)
  if (!folder && mode && ts.isStringLiteralLike(mode) && mode.text === 'never') report(file, prefix, 'idioma', "localePrefix: 'never' sem a pasta [locale]: confira em _intl.server.ts se o idioma vem do cookie.")
  lines.push('prefix: ' + (mode ? mode.getText() : "'always'"))
  const cookie = valueOf(propOf(object, 'localeCookie'))
  if (cookie?.kind === ts.SyntaxKind.FalseKeyword) lines.push('cookie: false')
  else {
    const name = cookie && ts.isObjectLiteralExpression(cookie) ? valueOf(propOf(cookie, 'name')) : undefined
    lines.push('cookie: ' + (name ? name.getText() : "'NEXT_LOCALE'"))
    if (cookie && ts.isObjectLiteralExpression(cookie) && cookie.properties.some((prop) => prop.name?.getText() !== 'name')) report(file, cookie, 'conferir', 'O cookie do idioma dura um ano, com Path do site e SameSite=Lax.')
  }
  if (folder && folder !== 'locale') lines.push("param: '" + folder + "'")
  return { text: '{\n' + lines.map((line) => '  ' + line + ',\n').join('') + '}', possible: !!folder }
}

/** Lines of an import of next-intl, or of the module of the navigation. undefined: it is another module. */
export function intlImports({ item: { node, spec, file: other }, server, views, local, intl, report }) {
  const place = server ? '@tessurix/runtime/intl' : '@tessurix/react/intl'
  const as = (el, name) => (name === el.name.text || (renamed[original(el)] && !el.propertyName) ? name : name + ' as ' + el.name.text)
  const typed = (el) => node.importClause.isTypeOnly || el.isTypeOnly
  const line = (values, types, path = place) => [...(values.length ? [`import { ${values.join(', ')} } from '${path}'`] : []), ...(types.length ? [`import type { ${types.join(', ')} } from '${path}'`] : [])]
  const navigation = other && intl.navigation.get(other)
  if (navigation) {
    const own = []
    const hooks = []
    const rest = []
    for (const el of elementsOf(node)) {
      const name = navigation.names.get(original(el))
      if (!name) rest.push(el)
      else if (!server && /edirect$/.test(name)) report(node, 'navegação', name + '() só existe no servidor. No navegador use useRouter().')
      else if (server && /^use/.test(name)) hooks.push(as(el, name))
      else {
        own.push(as(el, name))
        if (views && name === 'Link') local.link = local.place = el.name.text
      }
    }
    return { lines: [...line(own, []), ...line(hooks, [], '@tessurix/react/intl')], rest }
  }
  if (!isIntl(spec)) return
  if (/^next-intl\/(navigation|routing|middleware|plugin|config)$/.test(spec)) {
    const known = server || spec !== 'next-intl/middleware'
    if (!known) report(node, 'idioma', spec + ' só existe no servidor.')
    return { lines: [] }
  }
  const values = []
  const types = []
  const more = []
  const allowed = server ? onServer : onBrowser
  for (const el of elementsOf(node)) {
    const name = renamed[original(el)] ?? original(el)
    if (/^(unstable_)?setRequestLocale$/.test(name)) continue
    if (plain[name]) more.push(`type ${el.name.text} = ${plain[name]}`)
    else if (!allowed.has(name)) report(node, 'idioma', original(el) + ' de ' + spec + ' sem equivalente direto.')
    else (typed(el) || /^(AppIntl|\w+Options|Formats|IntlConfig|IntlRequest|Locale|Messages|Translator)$/.test(name) ? types : values).push(as(el, name))
  }
  if (node.importClause?.name) report(node, 'idioma', spec + ' não tem um valor padrão.')
  return { lines: [...line(values, types), ...more] }
}

/** Names, calls and comments inside a file. next: what NextResponse.next() became. */
export function intlRules({ file, edit, heads, runtime, intl, needs, report }) {
  const names = namesOf(file, /^(next|use)-intl(\/(server|core|react))?$/)
  const guard = namesOf(file, /^next-intl\/middleware$/)
  const own = intl.routing?.call && intl.routing.file === file ? intl.routing : undefined
  if (own) {
    const result = routingText(own, intl.folder, (_, node, kind, text) => report(node ?? own.call, kind, text))
    if (result) {
      edit.replace(own.call, result.text + ' as const satisfies I18n')
      runtime.add('type I18n')
    }
  }
  const navigation = intl.navigation.get(file)
  if (navigation) {
    const list = navigation.statement.declarationList.declarations
    if (list.length === 1) edit.remove(navigation.statement)
    else report(navigation.item, 'navegação', 'Importe Link, redirect e useRouter de @tessurix/react/intl ou @tessurix/runtime/intl.')
    // What the same file uses.
    const used = new Set()
    walk(file.source, (node) => {
      if (ts.isIdentifier(node) && navigation.names.has(node.text) && !ts.isBindingElement(node.parent)) used.add(node.text)
    })
    if (used.size) heads.push(`import { ${[...used].map((name) => (navigation.names.get(name) === name ? name : navigation.names.get(name) + ' as ' + name)).join(', ')} } from '@tessurix/react/intl'`)
  }
  const handlers = new Set()
  if (guard.size)
    for (const statement of file.source.statements) {
      if (!ts.isVariableStatement(statement) || statement.declarationList.declarations.length !== 1) continue
      const [item] = statement.declarationList.declarations
      if (ts.isIdentifier(item.name) && callOf(item.initializer, guard, /^default$/)) {
        handlers.add(item.name.text)
        edit.remove(statement)
      }
    }
  const routers = new Set()
  walk(file.source, (node) => {
    if (ts.isVariableDeclaration(node) && ts.isIdentifier(node.name) && node.initializer && /^useRouter\(\)$/.test(node.initializer.getText())) routers.add(node.name.text)
    // The languages come from i18n before the middleware runs, so here the request only goes on.
    if (guard.size && ts.isCallExpression(node) && ((ts.isIdentifier(node.expression) && handlers.has(node.expression.text)) || callOf(node.expression, guard, /^default$/))) {
      edit.replace(node, 'AppResponse.next()')
      needs.add('AppResponse')
      report(node, 'conferir', 'i18n escolhe o idioma antes do middleware. Confira o que a função faz com a resposta.')
      return
    }
    if (ts.isExpressionStatement(node) && ts.isCallExpression(node.expression) && ts.isIdentifier(node.expression.expression) && /setRequestLocale$/.test(names.get(node.expression.expression.text) ?? '')) return edit.remove(node)
    if (ts.isIdentifier(node) && names.get(node.text) === node.text && renamed[node.text] && !ts.isImportSpecifier(node.parent) && !(ts.isPropertyAccessExpression(node.parent) && node.parent.name === node)) edit.replace(node, renamed[node.text])
    // The addresses of the router accept any params, so nothing is wrong there any more.
    if (ts.isCallExpression(node) && ts.isPropertyAccessExpression(node.expression) && routers.has(node.expression.expression.getText()) && usesNavigation(file, intl)) {
      const [first] = node.arguments
      if (!first) return
      for (const { pos, end } of ts.getLeadingCommentRanges(file.text, first.pos) ?? []) if (/@ts-expect-error|^\/\//.test(file.text.slice(pos, end)) && /@ts-expect-error/.test(file.text.slice(first.pos, first.getStart()))) edit.add(pos, end + (/^\s*/.exec(file.text.slice(end))[0].length), '')
    }
  })
}
const usesNavigation = (file, intl) => file.imports.some((item) => item.file && intl.navigation.has(item.file))

/** src/intl-types.d.ts: the types that the project gave to next-intl. link(file): address of a file of the project. */
export function intlTypes(sources, { place, report }) {
  const imports = new Set()
  const members = new Map()
  for (const { source, name, path } of sources) {
    if (/\.d\.json\.ts$/.test(name)) continue
    const add = (key, node) => {
      members.set(key, node.getText(source))
      walk(node, (part) => {
        if (!ts.isIdentifier(part)) return
        for (const item of source.statements) {
          if (!ts.isImportDeclaration(item) || !item.importClause) continue
          const own = [item.importClause.name?.text, ...elementsOf(item).map((el) => el.name.text)]
          if (!own.includes(part.text)) continue
          const to = place(path, item.moduleSpecifier.text)
          if (!to) report(name, source, item, 'Importe ' + part.text + ' em src/intl-types.d.ts.')
          else imports.add(`import type ${item.importClause.getText(source).replace(/^type\s+/, '')} from '${to}'`)
        }
      })
    }
    walk(source, (node) => {
      if (!ts.isInterfaceDeclaration(node)) return
      if (node.name.text === 'AppConfig' && ts.isModuleBlock(node.parent) && ts.isStringLiteral(node.parent.parent.name) && isIntl(node.parent.parent.name.text)) for (const member of node.members) if (member.type) add(member.name.getText(source), member.type)
      // Until version 3.
      const old = { IntlMessages: 'Messages', IntlFormats: 'Formats' }[node.name.text]
      const base = old && node.heritageClauses?.[0]?.types[0]
      if (base) add(old, base)
    })
  }
  if (!members.size) return
  return `${[...imports].join('\n')}${imports.size ? '\n' : ''}import type {} from '@tessurix/runtime/intl'\n\ndeclare module '@tessurix/runtime/intl' {\n  interface AppIntl {\n${[...members].map(([name, type]) => `    ${name}: ${type}\n`).join('')}  }\n}\n`
}
