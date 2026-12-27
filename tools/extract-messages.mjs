// useExtracted() and getExtracted(): the texts written in the components go to the files of messages, and the build uses their keys.
import { createHash } from 'node:crypto'
import { existsSync } from 'node:fs'
import { mkdir, readdir, readFile, writeFile } from 'node:fs/promises'
import { createRequire } from 'node:module'
import { join, relative, sep } from 'node:path'

/** The key of a text without an id. It is the one of next-intl, so its files keep working. */
export const keyOf = (text) => createHash('sha512').update(text).digest('base64').slice(0, 6)
const names = { useExtracted: 'useTranslations', getExtracted: 'getTranslations' }
const module = /^@tessurix\/(runtime|react)\/intl$/
let ts

const plain = (value) => !!value && typeof value === 'object' && !Array.isArray(value)
const setting = '"tessurix": { "extract": { "path": "src/messages", "sourceLocale": "pt-BR" } }'
function check(options) {
  const { path = 'src/messages', sourceLocale, locales, ...rest } = plain(options) ? options : {}
  const [other] = Object.keys(rest)
  if (other) throw Error('tessurix.extract não tem a opção ' + other)
  const language = (value) => typeof value === 'string' && /^[\w-]+$/.test(value)
  if (!language(sourceLocale)) throw Error('useExtracted() precisa do idioma dos textos do código, no package.json: ' + setting)
  if (typeof path !== 'string' || !/^src(\/[\w-][\w.-]*)+$/.test(path)) throw Error('tessurix.extract.path precisa ser uma pasta dentro de src')
  if (locales !== undefined && !(Array.isArray(locales) && locales.every(language))) throw Error('tessurix.extract.locales precisa ser uma lista de idiomas')
  return { path, sourceLocale, locales }
}

/** The closest declaration of a name around a node. */
function declarationOf(name, node) {
  const inside = (binding) => {
    if (ts.isIdentifier(binding)) return binding.text === name ? binding : undefined
    for (const el of binding.elements) {
      const found = !ts.isOmittedExpression(el) && inside(el.name)
      if (found) return found
    }
  }
  const among = (list) => {
    for (const item of list ?? []) {
      const found = inside(item.name)
      if (found) return found
    }
  }
  for (let at = node.parent; at; at = at.parent) {
    let found
    if (ts.isFunctionLike(at)) found = among(at.parameters) ?? (ts.isFunctionExpression(at) && at.name?.text === name ? at.name : undefined)
    else if (ts.isCatchClause(at) && at.variableDeclaration) found = inside(at.variableDeclaration.name)
    else if ((ts.isForStatement(at) || ts.isForOfStatement(at) || ts.isForInStatement(at)) && at.initializer && ts.isVariableDeclarationList(at.initializer)) found = among(at.initializer.declarations)
    for (const item of ts.isSourceFile(at) || ts.isBlock(at) || ts.isModuleBlock(at) || ts.isCaseOrDefaultClause(at) ? at.statements : []) {
      if (found) break
      if (ts.isVariableStatement(item)) found = among(item.declarationList.declarations)
      else if ((ts.isFunctionDeclaration(item) || ts.isClassDeclaration(item)) && item.name?.text === name) found = item.name
    }
    if (found) return found
  }
}
const unwrap = (node) => {
  while (node && (ts.isAwaitExpression(node) || ts.isParenthesizedExpression(node) || ts.isAsExpression(node) || ts.isSatisfiesExpression(node) || ts.isNonNullExpression(node))) node = node.expression
  return node
}
const fixed = (node) => {
  const value = node && unwrap(node)
  if (value && ts.isStringLiteralLike(value)) return value.text
  // Long texts are often written in parts.
  if (value && ts.isBinaryExpression(value) && value.operatorToken.kind === ts.SyntaxKind.PlusToken) {
    const [left, right] = [fixed(value.left), fixed(value.right)]
    return left === undefined || right === undefined ? undefined : left + right
  }
}

/** The texts of a file, and the code with their keys. undefined: it has none. */
export function extractFile(text, name) {
  if (!/\b(use|get)Extracted\b/.test(text)) return
  const source = ts.createSourceFile(name, text, ts.ScriptTarget.Latest, true, /x$/.test(name) ? ts.ScriptKind.TSX : ts.ScriptKind.TS)
  const fail = (node, reason) => {
    const { line, character } = source.getLineAndCharacterOfPosition(node.getStart())
    throw Error(name + ':' + (line + 1) + ':' + (character + 1) + ' ' + reason)
  }
  const edits = []
  /** Lines never move, so the places in the errors stay right. */
  const put = (node, code) => {
    const old = node.getText()
    edits.push([node.getStart(), node.end, code + '\n'.repeat(Math.max(0, old.split('\n').length - code.split('\n').length))])
  }
  const local = new Set()
  for (const item of source.statements) {
    if (!ts.isImportDeclaration(item) || !module.test(item.moduleSpecifier.text)) continue
    const list = item.importClause?.namedBindings
    for (const el of list && ts.isNamedImports(list) ? list.elements : []) {
      const to = names[(el.propertyName ?? el.name).text]
      if (!to) continue
      local.add(el.name.text)
      put(el, (el.isTypeOnly ? 'type ' : '') + to + ' as ' + el.name.text)
    }
  }
  if (!local.size) return
  const makers = (node) => {
    const call = unwrap(node)
    if (!call || !ts.isCallExpression(call) || !ts.isIdentifier(call.expression)) return
    // React: use(getExtracted()).
    if (call.expression.text === 'use' && call.arguments[0]) return makers(call.arguments[0])
    return local.has(call.expression.text) && declarationOf(call.expression.text, call) === undefined ? call : undefined
  }
  const namespaceOf = (call) => {
    const [first] = call.arguments
    if (!first) return
    const value = unwrap(first)
    if (ts.isObjectLiteralExpression(value)) {
      const prop = value.properties.find((item) => item.name?.getText() === 'namespace')
      if (!prop) return
      const found = ts.isPropertyAssignment(prop) ? fixed(prop.initializer) : undefined
      return found ?? fail(prop, 'O grupo precisa ser um texto escrito no código')
    }
    if (value.kind === ts.SyntaxKind.UndefinedKeyword || value.getText() === 'undefined') return
    return fixed(first) ?? fail(first, 'O grupo precisa ser um texto escrito no código')
  }
  /** Declaration of t -> its namespace. */
  const translators = new Map()
  const seen = new Set()
  const keep = (binding, value) => {
    const call = makers(value)
    if (call && ts.isIdentifier(binding)) {
      translators.set(binding, namespaceOf(call))
      seen.add(call)
    }
    // const [t, user] = await Promise.all([getExtracted(), read()])
    const all = unwrap(value)
    if (ts.isArrayBindingPattern(binding) && all && ts.isCallExpression(all) && all.expression.getText() === 'Promise.all' && all.arguments[0] && ts.isArrayLiteralExpression(all.arguments[0]))
      binding.elements.forEach((el, i) => {
        const item = all.arguments[0].elements[i]
        if (item && !ts.isOmittedExpression(el)) keep(el.name, item)
      })
  }
  const walk = (node, run) => {
    run(node)
    ts.forEachChild(node, (child) => walk(child, run))
  }
  walk(source, (node) => {
    if (ts.isVariableDeclaration(node) && node.initializer) keep(node.name, node.initializer)
  })
  const found = []
  walk(source, (node) => {
    if (ts.isCallExpression(node) && makers(node) === node && !seen.has(node)) fail(node, 'Guarde ' + node.expression.text + '() em uma constante: const t = ' + node.expression.text + '()')
    if (!ts.isIdentifier(node) || ts.isPropertyAccessExpression(node.parent) && node.parent.name === node || ts.isPropertyAssignment(node.parent) && node.parent.name === node || ts.isJsxAttribute(node.parent) || ts.isTypeQueryNode(node.parent)) return
    const place = declarationOf(node.text, node)
    if (!place || place === node || !translators.has(place)) return
    // A list of what a hook follows, such as useMemo(…, [t]).
    if (ts.isArrayLiteralExpression(node.parent)) return
    const { parent } = node
    const method = ts.isPropertyAccessExpression(parent) && ['rich', 'markup'].includes(parent.name.text) ? parent : undefined
    const used = method ?? node
    const call = used.parent
    if (!ts.isCallExpression(call) || call.expression !== used) fail(node, node.text + ' de useExtracted() só pode ser chamada no mesmo arquivo, para o build achar os textos')
    const [first, ...rest] = call.arguments
    if (!first) fail(call, 'Falta o texto')
    const given = unwrap(first)
    let [id, message, description] = []
    if (ts.isObjectLiteralExpression(given)) {
      const parts = {}
      for (const prop of given.properties) {
        const key = prop.name?.getText()
        if (!['id', 'message', 'description', 'values', 'formats'].includes(key) || !(ts.isPropertyAssignment(prop) || ts.isShorthandPropertyAssignment(prop))) fail(prop, 'Use id, message, description, values e formats')
        parts[key] = ts.isPropertyAssignment(prop) ? prop.initializer : prop.name
      }
      ;[id, message, description] = ['id', 'message', 'description'].map((key) => parts[key] && (fixed(parts[key]) ?? fail(parts[key], 'O texto precisa estar escrito no código. Passe o que muda como valor: t(\'Olá, {nome}\', { nome })')))
      const more = [parts.values, parts.formats]
      // The values may have messages of their own, so only what is around them changes.
      const start = first.getStart()
      const kept = more.filter(Boolean).toSorted((a, b) => a.pos - b.pos)
      if (kept.length === 2 && kept[0] !== parts.values) fail(first, 'Escreva values antes de formats')
      const key = JSON.stringify(id ?? keyOf(message ?? ''))
      const lines = (from, to) => '\n'.repeat(text.slice(from, to).split('\n').length - 1)
      let at = start
      let code = key
      if (parts.formats && !parts.values) code += ', undefined'
      for (const value of kept) {
        edits.push([at, value.getStart(), code + ', ' + lines(at, value.getStart())])
        at = value.end
        code = ''
      }
      edits.push([at, first.end, code + lines(at, first.end)])
    } else {
      message = fixed(first) ?? fail(first, 'O texto precisa estar escrito no código. Passe o que muda como valor: t(\'Olá, {nome}\', { nome })')
      put(first, JSON.stringify(keyOf(message)))
    }
    if (message === undefined) fail(first, 'Falta message')
    if (rest.length > 2) fail(call, 'Use t(texto, valores, formatos)')
    const own = id ?? keyOf(message)
    const namespace = translators.get(place)
    const { line } = source.getLineAndCharacterOfPosition(node.getStart())
    found.push({ path: (namespace ? namespace + '.' : '') + own, message, place: name + ':' + (line + 1), ...(description && { description }) })
  })
  let code = text
  for (const [start, end, next] of edits.sort((a, b) => b[0] - a[0] || b[1] - a[1])) code = code.slice(0, start) + next + code.slice(end)
  return { code, found }
}

const read = (tree, path) => path.split('.').reduce((at, name) => (plain(at) && Object.hasOwn(at, name) ? at[name] : undefined), tree)
function write(tree, path, value) {
  const parts = path.split('.')
  const last = parts.pop()
  let at = tree
  for (const name of parts) {
    if (Object.hasOwn(at, name) && !plain(at[name])) throw Error('Nos textos, "' + name + '" de "' + path + '" já é um texto, e não um grupo')
    if (!Object.hasOwn(at, name)) Object.defineProperty(at, name, { value: {}, enumerable: true, configurable: true, writable: true })
    at = at[name]
  }
  if (plain(at[last]) && Object.hasOwn(at, last)) throw Error('Nos textos, "' + path + '" já é um grupo, e não um texto')
  Object.defineProperty(at, last, { value, enumerable: true, configurable: true, writable: true })
}
function drop(tree, path) {
  const [name, ...rest] = path.split('.')
  if (!plain(tree) || !Object.hasOwn(tree, name)) return
  if (rest.length) drop(tree[name], rest.join('.'))
  if (!rest.length || (plain(tree[name]) && !Object.keys(tree[name]).length)) delete tree[name]
}
/** Texts that this file wrote before: the key is the one of the text. */
function* generated(tree, path = '') {
  for (const [name, value] of Object.entries(tree))
    if (plain(value)) yield* generated(value, path + name + '.')
    else if (typeof value === 'string' && value && keyOf(value) === name) yield path + name
}

/** root: the project, whose files of messages change. stage: the copy that the build uses. missing: what was not translated. write(): puts the keys in the code of the copy. */
export async function extractMessages(root, stage) {
  const { extract } = JSON.parse(await readFile(join(root, 'package.json'), 'utf8')).tessurix ?? {}
  const files = (await readdir(join(stage, 'src'), { recursive: true, withFileTypes: true }))
    .flatMap((item) => (item.isDirectory() ? [] : relative(join(stage, 'src'), join(item.parentPath, item.name))))
    .filter((path) => /\.tsx?$/.test(path) && !path.endsWith('.d.ts')).sort()
  const texts = new Map()
  const codes = []
  const rewrite = () => Promise.all(codes.map(([path, code]) => writeFile(path, code)))
  for (const file of files) {
    const path = join(stage, 'src', file)
    const text = await readFile(path, 'utf8')
    if (!/\b(use|get)Extracted\b/.test(text)) continue
    ts ??= createRequire(join(root, 'package.json'))('typescript')
    const result = extractFile(text, 'src/' + file.split(sep).join('/'))
    if (!result) continue
    codes.push([path, result.code])
    for (const item of result.found) {
      const other = texts.get(item.path)
      if (other && other.message !== item.message) throw Error(item.place + ' "' + item.path + '" já tem outro texto em ' + other.place)
      if (!other) texts.set(item.path, item)
    }
  }
  if (!texts.size && extract === undefined) return { missing: [], write: rewrite }
  const { path: folder, sourceLocale, locales } = check(extract)
  const home = join(root, folder)
  const languages = new Set([sourceLocale, ...(locales ?? (existsSync(home) ? (await readdir(home)).filter((name) => name.endsWith('.json')).map((name) => name.slice(0, -5)) : []))])
  const open = async (locale) => {
    const path = join(home, locale + '.json')
    if (!existsSync(path)) return { text: '', tree: {} }
    const text = await readFile(path, 'utf8')
    try {
      const tree = JSON.parse(text)
      if (plain(tree)) return { text, tree }
    } catch (error) {
      throw Error(relative(root, path) + ': ' + error.message)
    }
    throw Error(relative(root, path) + ' precisa ser um objeto')
  }
  const { tree: before } = await open(sourceLocale)
  const gone = [...generated(before)].filter((path) => !texts.has(path))
  const missing = []
  for (const locale of languages) {
    const { text, tree } = await open(locale)
    for (const path of gone) drop(tree, path)
    for (const [path, { message }] of texts) if (locale === sourceLocale || read(tree, path) === undefined) write(tree, path, locale === sourceLocale ? message : '')
    const next = JSON.stringify(tree, null, 2) + '\n'
    // Only the order and the spaces of the person: the file stays as it is.
    if (!text || JSON.stringify(JSON.parse(text)) !== JSON.stringify(tree)) {
      await mkdir(home, { recursive: true })
      await writeFile(join(home, locale + '.json'), next)
    }
    // A visitor sees the text of the code until the translation arrives.
    let count = 0
    for (const [path, { message }] of texts)
      if (read(tree, path) === '') {
        write(tree, path, message)
        count++
      }
    if (count && locale !== sourceLocale) missing.push({ locale, count })
    await mkdir(join(stage, folder), { recursive: true })
    await writeFile(join(stage, folder, locale + '.json'), JSON.stringify(tree, null, 2) + '\n')
  }
  return { missing, write: rewrite }
}
