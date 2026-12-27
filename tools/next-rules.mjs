// Rules of migrate-next for what runs only on the server: "use cache", next/cache, next/server and next/headers.
import { readdirSync } from 'node:fs'
import { dirname } from 'node:path'
import { ts, walk } from './next-source.mjs'

const isFunction = (node) => ts.isFunctionDeclaration(node) || ts.isArrowFunction(node) || ts.isFunctionExpression(node) || ts.isMethodDeclaration(node)
const quote = (text) => "'" + text.replaceAll('\\', '\\\\').replaceAll("'", "\\'") + "'"
const has = (node, kind) => !!node.modifiers?.some((item) => item.kind === kind)
const exportedNode = (node) => has(node, ts.SyntaxKind.ExportKeyword)
const defaultNode = (node) => has(node, ts.SyntaxKind.DefaultKeyword)
const directiveOf = (statements) => {
  for (const node of statements) {
    if (!ts.isExpressionStatement(node) || !ts.isStringLiteral(node.expression)) return
    if (/^use cache(: [\w-]+)?$/.test(node.expression.text)) return { node, name: node.expression.text }
  }
}
/** Number written in the code, also as 60 * 60. */
export function numberOf(node) {
  if (!node) return
  if (ts.isParenthesizedExpression(node)) return numberOf(node.expression)
  if (ts.isNumericLiteral(node)) return Number(node.text.replaceAll('_', ''))
  if (ts.isIdentifier(node) && node.text === 'Infinity') return Infinity
  if (!ts.isBinaryExpression(node) || node.operatorToken.kind !== ts.SyntaxKind.AsteriskToken) return
  const [a, b] = [numberOf(node.left), numberOf(node.right)]
  return a === undefined || b === undefined ? undefined : a * b
}
const month = 2592000
/** { stale, revalidate, expire } of Next.js as { revalidate, stale } of Tessurix. The first one is the time in the browser. */
export function periodOf(object) {
  if (!object || !ts.isObjectLiteralExpression(object)) return
  const found = {}
  for (const prop of object.properties) {
    if (!ts.isPropertyAssignment(prop) || !/^(stale|revalidate|expire)$/.test(prop.name.getText())) return
    const value = numberOf(prop.initializer)
    if (value === undefined) return
    found[prop.name.getText()] = value
  }
  const revalidate = Math.min(Math.max(1, found.revalidate ?? 900), 31536000)
  return { revalidate, stale: Math.max(0, Math.min(found.expire ?? month, 31536000) - revalidate), browser: found.stale }
}
/** Local names of what the file imports from a module: new Map([['cacheLife', 'vida']]) by the name in the file. */
function importedFrom(file, spec) {
  const names = new Map()
  for (const item of file.imports) {
    const list = item.spec === spec && item.node.importClause?.namedBindings
    if (list && ts.isNamedImports(list)) for (const el of list.elements) names.set(el.name.text, (el.propertyName ?? el.name).text.replace(/^unstable_(?=cacheLife|cacheTag)/, ''))
  }
  return names
}
const callOf = (node, names, wanted) => ts.isCallExpression(node) && ts.isIdentifier(node.expression) && names.get(node.expression.text) === wanted
const bound = (name, into) => {
  if (ts.isIdentifier(name)) into.add(name.text)
  else for (const item of name.elements) if (!ts.isOmittedExpression(item)) bound(item.name, into)
}
/** Names that a function reads from the functions around it. They are part of what makes a result different. */
function captured(fn) {
  const outside = new Map()
  for (let up = fn.parent; up && !ts.isSourceFile(up); up = up.parent) {
    const add = (name, plain) => {
      const list = new Set()
      bound(name, list)
      for (const each of list) if (!outside.has(each)) outside.set(each, plain)
    }
    if (isFunction(up)) for (const param of up.parameters) add(param.name, true)
    if (ts.isBlock(up))
      for (const node of up.statements) {
        if (ts.isVariableStatement(node)) for (const item of node.declarationList.declarations) add(item.name, !(item.initializer && isFunction(item.initializer)))
        if (ts.isFunctionDeclaration(node) && node.name) add(node.name, false)
      }
  }
  const own = new Set()
  walk(fn, (node) => {
    if (ts.isParameter(node) || ts.isVariableDeclaration(node)) bound(node.name, own)
    if (ts.isFunctionDeclaration(node) && node.name) own.add(node.name.text)
  })
  const found = new Map()
  walk(fn, (node) => {
    if (!ts.isIdentifier(node) || own.has(node.text) || !outside.has(node.text)) return
    const up = node.parent
    if ((ts.isPropertyAccessExpression(up) && up.name === node) || (ts.isPropertyAssignment(up) && up.name === node) || ts.isJsxAttribute(up) || ts.isTypeReferenceNode(up) || ts.isPropertySignature(up)) return
    found.set(node.text, outside.get(node.text))
  })
  return found
}

/** "use cache", cacheLife(), cacheTag() and unstable_cache(). place: the name of the file inside the keys. */
export function cacheRules({ file, edit, runtime, report, place, kind }) {
  const names = importedFrom(file, 'next/cache')
  const whole = directiveOf(file.source.statements)
  if (whole) edit.remove(whole.node)
  const page = kind === 'page' || kind === 'layout'
  const done = new Set()

  function settings(fn, mode, name) {
    const inner = []
    // The functions inside have their own directive.
    const visit = (node) => {
      if (node !== fn && isFunction(node) && node.body && ts.isBlock(node.body) && directiveOf(node.body.statements)) return
      inner.push(node)
      ts.forEachChild(node, visit)
    }
    visit(fn)
    const lives = inner.filter((node) => callOf(node, names, 'cacheLife'))
    const direct = (node) => ts.isExpressionStatement(node.parent) && node.parent.parent === fn.body
    const own = mode === 'use cache: private'
    const parts = own ? [] : ['key: ' + quote(place + '#' + name)]
    const [first] = lives
    const time = first && periodOf(first.arguments[0])
    if (lives.length === 1 && direct(first) && (time || ts.isStringLiteral(first.arguments[0]))) {
      const profile = !time && first.arguments[0].text
      if (own) {
        const stale = time ? time.browser : profile === 'seconds' ? 30 : undefined
        if (stale !== undefined) parts.push('stale: ' + stale)
      } else parts.push(time ? `revalidate: ${time.revalidate}, stale: ${time.stale}` : 'life: ' + quote(profile))
      edit.remove(first.parent)
    } else {
      if (!own) parts.push("life: 'default'")
      for (const node of lives) {
        const given = periodOf(node.arguments[0])
        if (given) edit.replace(node.arguments[0], own ? `{ stale: ${given.browser ?? 300} }` : `{ revalidate: ${given.revalidate}, stale: ${given.stale} }`)
        else if (!ts.isStringLiteral(node.arguments[0])) report(node, 'conferir', 'cacheLife() recebe um nome ou { revalidate, stale } em segundos. stale é quanto o resultado antigo ainda vale depois de revalidate.')
      }
    }
    const tags = inner.filter((node) => callOf(node, names, 'cacheTag') && direct(node) && node.arguments.every((arg) => ts.isStringLiteralLike(arg)))
    for (const node of tags) edit.remove(node.parent)
    if (tags.length && !own) parts.push('tags: [' + [...new Set(tags.flatMap((node) => node.arguments.map((arg) => quote(arg.text))))].join(', ') + ']')
    runtime.add(own ? 'privateCache' : 'cache')
    return { call: own ? 'privateCache' : 'cache', options: parts.length ? ', { ' + parts.join(', ') + ' }' : '' }
  }
  /** The head of a declaration becomes the one of an arrow function. */
  function arrow(fn, before, after) {
    const open = file.text.indexOf('(', fn.typeParameters?.end ?? fn.name?.end ?? fn.getStart(file.source))
    const types = fn.typeParameters ? '<' + fn.typeParameters.map((item) => item.getText()).join(', ') + (file.tsx ? ',>' : '>') : ''
    edit.add(fn.getStart(file.source), open, before + 'async ' + types)
    edit.add(fn.body.getStart(), fn.body.getStart(), '=> ')
    edit.add(fn.end, fn.end, after)
  }
  const nameOf = (fn) => {
    if (fn.name) return fn.name.getText()
    const up = fn.parent
    if ((ts.isVariableDeclaration(up) || ts.isPropertyAssignment(up)) && up.name) return up.name.getText()
    return 'default'
  }
  /** What a page receives also has the visitor. Only the values that it reads go to the cache. */
  function received(fn) {
    const [first] = fn.parameters
    if (!first) return []
    const list = new Set()
    if (ts.isObjectBindingPattern(first.name)) for (const item of first.name.elements) {
      if (item.dotDotDotToken) return everything(fn)
      list.add((item.propertyName ?? item.name).getText())
    }
    else {
      let whole = false
      walk(fn.body, (node) => {
        if (!ts.isIdentifier(node) || node.text !== first.name.text) return
        const up = node.parent
        if (ts.isPropertyAccessExpression(up) && up.expression === node) list.add(up.name.text)
        else if (ts.isVariableDeclaration(up) && ts.isObjectBindingPattern(up.name)) for (const item of up.name.elements) list.add((item.propertyName ?? item.name).getText())
        else if (!(ts.isPropertyAccessExpression(up) && up.name === node)) whole = true
      })
      if (whole) return everything(fn)
    }
    return [...list]
  }
  /** Every property that the file receives, when it passes all of them on. */
  function everything(fn) {
    const own = nameOf(fn)
    if (own === 'generateStaticParams') return ['params']
    const type = fn.parameters[0].type?.getText() ?? ''
    const named = file.source.statements.find((node) => (ts.isTypeAliasDeclaration(node) || ts.isInterfaceDeclaration(node)) && node.name.text === type)?.getText()
    const known = named ?? (type.startsWith('{') ? type : undefined)
    const whole = !known || /&|\bextends\b|\w<["']/.test(known)
    const all = kind !== 'layout' ? ['params', 'searchParams'] : /^generate(Metadata|Viewport)$/.test(own) ? ['params'] : ['params', 'children', ...readdirSync(dirname(file.path)).filter((name) => name[0] === '@' && name !== '@children').map((name) => name.slice(1))]
    // The query makes the page wait for the visitor, so a type that does not have it leaves it out.
    return all.filter((name) => whole || new RegExp('\\b' + name + '\\b').test(known))
  }
  // export default Page and export { read, Page as default }: function -> the statement and its names.
  const byName = new Map()
  const foreign = []
  const local = new Map()
  for (const node of file.source.statements) {
    if (ts.isFunctionDeclaration(node) && node.name && node.body) local.set(node.name.text, node)
    if (ts.isVariableStatement(node)) for (const item of node.declarationList.declarations) if (item.initializer && isFunction(item.initializer)) local.set(item.name.getText(), item.initializer)
  }
  for (const node of file.source.statements) {
    const pairs = ts.isExportAssignment(node) && !isFunction(node.expression)
      ? [[node.expression.getText(), 'default']]
      : ts.isExportDeclaration(node) && !node.moduleSpecifier && !node.isTypeOnly && node.exportClause && ts.isNamedExports(node.exportClause)
        ? node.exportClause.elements.filter((el) => !el.isTypeOnly).map((el) => [(el.propertyName ?? el.name).text, el.name.text])
        : []
    for (const [from, to] of pairs) {
      const fn = local.get(from)
      if (!fn) foreign.push(node)
      else byName.set(fn, { node, names: [...(byName.get(fn)?.names ?? []), to] })
    }
  }
  const keyNames = new Map()
  function convert(fn, mode) {
    if (done.has(fn) || !fn.body) return
    done.add(fn)
    const own = ts.isBlock(fn.body) && directiveOf(fn.body.statements)
    if (own) edit.remove(own.node)
    const top = ts.isSourceFile(fn.parent) || (ts.isVariableDeclaration(fn.parent) && ts.isSourceFile(fn.parent.parent.parent.parent)) || ts.isExportAssignment(fn.parent)
    const plain = nameOf(fn)
    const count = (keyNames.get(plain) ?? 0) + 1
    keyNames.set(plain, count)
    const name = count > 1 ? plain + '-' + count : plain
    const isDefault = defaultNode(fn) || ts.isExportAssignment(fn.parent)
    const listed = byName.get(fn)
    const routed = top && ((page && (isDefault || listed?.names.includes('default') || /^generate(Metadata|Viewport)$/.test(plain))) || (kind && plain === 'generateStaticParams'))
    if (routed) {
      const given = received(fn)
      // What the levels above decided. The cache needs the value, and not its promise.
      const above = /^generate(Metadata|Viewport)$/.test(plain) ? fn.parameters[1] : undefined
      if (above) {
        let waits = true
        walk(fn.body, (node) => {
          if (ts.isPropertyAccessExpression(node) && node.expression.getText() === above.name.getText()) waits = false
        })
        if (!waits) return report(fn, 'cache', 'Com "use cache", leia ' + above.name.getText() + ' com await. Depois converta de novo, ou use cache() em uma função à parte.')
      }
      const { call, options } = settings(fn, mode, name)
      const label = plain === 'default' ? (kind === 'layout' ? 'Layout' : 'Page') : plain
      const inside = 'cached' + label[0].toUpperCase() + label.slice(1)
      // The list of exports stays, and a function may come after it.
      const head = isDefault ? 'export default function ' : listed ? 'function ' : 'export function '
      const some = given.map((key) => (key === 'searchParams' ? 'query' : key)).map((key) => key + ': props.' + key).join(', ')
      const outer = above
        ? `${head.replace('function', 'async function')}${label}(${given.length ? '' : '_'}props: Parameters<typeof ${inside}>[0], parent: Parameters<typeof ${inside}>[1]) {\n  return ${inside}({ ${some} } as Parameters<typeof ${inside}>[0], (await parent) as never)\n}`
        : given.length
        ? `${head}${label}(props: Parameters<typeof ${inside}>[0]) {\n  return ${inside}({ ${some} } as typeof props)\n}`
        : `${head}${label}() {\n  return ${inside}()\n}`
      if (ts.isFunctionDeclaration(fn)) return arrow(fn, `const ${inside} = ${call}(`, options + `)\n\n${outer}`)
      const statement = ts.isExportAssignment(fn.parent) ? fn.parent : fn.parent.parent.parent
      edit.add(statement.getStart(), fn.getStart(), `const ${inside} = ${call}(`)
      return edit.add(fn.end, statement.end, options + `)\n\n${outer}`)
    }
    if (ts.isFunctionDeclaration(fn) && top) {
      // A constant does not exist before its line, and export default reads it at once.
      if (listed && ts.isExportAssignment(listed.node) && listed.node.pos < fn.pos) return report(listed.node, 'cache', 'Passe este export para depois da função, porque cache() a transforma em constante.')
      const { call, options } = settings(fn, mode, name)
      const label = fn.name?.text ?? 'cached'
      return arrow(fn, `${exportedNode(fn) && !isDefault ? 'export ' : ''}const ${label} = ${call}(`, options + ')' + (isDefault ? `\n\nexport default ${label}` : ''))
    }
    const outside = captured(fn)
    if ((ts.isArrowFunction(fn) || ts.isFunctionExpression(fn)) && !outside.size) {
      const { call, options } = settings(fn, mode, name)
      edit.add(fn.getStart(), fn.getStart(), call + '(')
      return edit.add(fn.end, fn.end, options + ')')
    }
    // Inside another function: the list says what makes each result different.
    const list = new Set([...outside].filter(([, value]) => value).map(([key]) => key))
    for (const param of fn.parameters) bound(param.name, list)
    // Elements are not data. They go in an argument of their own, and are drawn again each time.
    const elements = list.delete('children')
    if (elements) runtime.add('type Child')
    const hidden = [...outside].filter(([, value]) => !value).map(([key]) => key)
    if (hidden.length) report(fn, 'conferir', 'A função guardada usa ' + hidden.join(', ') + ', de fora dela. Confira se o resultado depende de algo que não está na lista de argumentos.')
    const { call, options } = settings(fn, mode, name)
    edit.add(fn.body.getStart(), fn.body.getStart(), `{\n  return ${call}(async (_key: unknown[]${elements ? ', { children }: { children?: Child }' : ''}) => `)
    edit.add(fn.end, fn.end, options + `)([${[...list].join(', ')}]${elements ? ', { children }' : ''})\n}`)
  }

  walk(file.source, (node) => {
    if (isFunction(node) && node.body && ts.isBlock(node.body)) {
      const own = directiveOf(node.body.statements)
      if (own) convert(node, own.name)
    }
    if (callOf(node, names, 'unstable_cache')) stored(node)
  })
  if (whole)
    for (const node of file.source.statements) {
      if (ts.isFunctionDeclaration(node) && exportedNode(node)) convert(node, whole.name)
      else if (ts.isVariableStatement(node) && exportedNode(node)) {
        for (const item of node.declarationList.declarations) if (item.initializer && isFunction(item.initializer)) convert(item.initializer, whole.name)
      } else if (ts.isExportAssignment(node) && isFunction(node.expression)) convert(node.expression, whole.name)
    }
  if (whole) {
    for (const fn of byName.keys()) convert(fn, whole.name)
    for (const node of new Set(foreign)) report(node, 'cache', 'O arquivo tem "use cache" e exporta algo que não é uma função escrita nele. Envolva a função em cache(), com key e life.')
  }

  /** unstable_cache(run, ['key'], { revalidate, tags }) */
  function stored(node) {
    const [run, keys, options] = node.arguments
    let label = 'consulta'
    for (let up = node.parent; up && !ts.isSourceFile(up); up = up.parent)
      if ((ts.isVariableDeclaration(up) || ts.isFunctionDeclaration(up) || ts.isPropertyAssignment(up)) && up.name) {
        label = up.name.getText()
        break
      }
    const count = (keyNames.get(label) ?? 0) + 1
    keyNames.set(label, count)
    const key = place + '#' + label + (count > 1 ? '-' + count : '')
    const parts = []
    if (!keys || (ts.isArrayLiteralExpression(keys) && !keys.elements.length)) parts.push('key: ' + quote(key))
    else if (ts.isArrayLiteralExpression(keys) && keys.elements.every((item) => ts.isStringLiteral(item))) parts.push('key: ' + quote([key, ...keys.elements.map((item) => item.text)].join(':')))
    else parts.push(`key: [${quote(key)}, ${ts.isArrayLiteralExpression(keys) ? keys.elements.map((item) => item.getText()).join(', ') : '...' + keys.getText()}].join(':')`)
    if (options && !ts.isObjectLiteralExpression(options)) report(node, 'cache', 'Copie as opções de unstable_cache para cache(): revalidate, stale e tags.')
    else
      for (const prop of options?.properties ?? []) {
        const name = prop.name?.getText()
        if (name === 'revalidate' && ts.isPropertyAssignment(prop)) {
          if (prop.initializer.kind !== ts.SyntaxKind.FalseKeyword) parts.push('revalidate: ' + prop.initializer.getText(), 'stale: ' + month)
        } else parts.push(prop.getText())
      }
    runtime.add('cache')
    edit.replace(node.expression, 'cache')
    if (run) edit.add(run.end, node.arguments.end, ', { ' + parts.join(', ') + ' }')
  }
}
const waiting = new WeakMap() // the edits of a file -> its functions that already changed
/** The function of a component starts to wait for data. */
export function makeAsync(file, edit, fn) {
  if (!waiting.has(edit)) waiting.set(edit, new Set())
  if (waiting.get(edit).has(fn) || fn.modifiers?.some((item) => item.kind === ts.SyntaxKind.AsyncKeyword)) return
  waiting.get(edit).add(fn)
  const start = ts.isFunctionDeclaration(fn) || ts.isFunctionExpression(fn) ? fn.getChildren().find((item) => item.kind === ts.SyntaxKind.FunctionKeyword).getStart() : fn.getStart()
  edit.add(start, start, 'async ')
  // TypeScript finds the type of the promise.
  if (fn.type) edit.add(file.text.lastIndexOf(':', fn.type.getStart()), fn.type.end, '')
}

const fixed = (text) => ts.factory.createStringLiteral(text)
/** layout, objectFit and objectPosition of next/legacy/image, which next/image also accepts. Returns the CSS that takes their place. */
export function oldImage({ opening, legacy, edit, report }) {
  const look = []
  const old = new Map()
  for (const prop of opening.attributes.properties) if (ts.isJsxAttribute(prop)) old.set(prop.name.getText(), prop)
  const valueOf = (prop) => (prop.initializer && ts.isJsxExpression(prop.initializer) ? prop.initializer.expression : prop.initializer)
  const layout = old.get('layout')
  const how = layout ? valueOf(layout) : undefined
  const kind = layout ? (how && ts.isStringLiteralLike(how) ? how.text : undefined) : legacy && !old.has('fill') ? 'intrinsic' : 'fixed'
  if (!kind) report(layout, 'imagem', 'layout vem de uma variável. Use fill, ou width e height com style.')
  if (layout) kind === 'fill' ? edit.replace(layout, 'fill') : edit.remove(layout)
  if (kind === 'intrinsic') look.push(['maxWidth', fixed('100%')], ['height', fixed('auto')])
  if (kind === 'responsive') look.push(['width', fixed('100%')], ['height', fixed('auto')])
  for (const name of ['objectFit', 'objectPosition']) {
    const prop = old.get(name)
    if (!prop) continue
    const value = valueOf(prop)
    if (value) look.push([name, value])
    edit.remove(prop)
  }
  for (const name of ['lazyBoundary', 'lazyRoot']) if (old.has(name)) edit.remove(old.get(name))
  return look
}
/** The same in a component of React. */
export function oldImages({ file, edit, report, images }) {
  if (images.size) walk(file.source, (node) => {
    if (!ts.isJsxOpeningLikeElement(node) || !images.has(node.tagName.getText())) return
    const legacy = images.get(node.tagName.getText())
    const look = oldImage({ opening: node, legacy, edit, report })
    const props = node.attributes.properties.filter(ts.isJsxAttribute)
    const loaded = legacy && props.find((prop) => prop.name.getText() === 'onLoadingComplete')
    if (loaded?.initializer && ts.isJsxExpression(loaded.initializer)) {
      edit.replace(loaded.name, 'onLoad')
      edit.add(loaded.initializer.expression.getStart(), loaded.initializer.expression.getStart(), '(event) => (')
      edit.add(loaded.initializer.expression.end, loaded.initializer.expression.end, ')(event.currentTarget)')
    }
    if (!look.length) return
    const text = look.map(([name, value]) => name + ': ' + (value.pos < 0 ? `'${value.text}'` : value.getText())).join(', ')
    const style = props.find((prop) => prop.name.getText() === 'style')?.initializer?.expression
    if (!style) edit.add(node.tagName.end, node.tagName.end, ` style={{ ${text} }}`)
    else if (ts.isObjectLiteralExpression(style)) edit.add(style.getStart() + 1, style.getStart() + 1, ` ${text},`)
    else {
      edit.add(style.getStart(), style.getStart(), `{ ${text}, ...(`)
      edit.add(style.end, style.end, ') }')
    }
  })
}
/** use(promise) of a component of the server becomes await. use(params) of a page belongs to entryRules(). */
export function useRules({ file, edit, report, entries }) {
  const names = new Set()
  for (const { node, spec } of file.imports) {
    const named = spec === 'react' && node.importClause?.namedBindings
    if (named && ts.isNamedImports(named)) for (const el of named.elements) if ((el.propertyName ?? el.name).text === 'use') names.add(el.name.text)
  }
  walk(file.source, (node) => {
    if (!ts.isCallExpression(node) || !(names.has(node.expression.getText()) || node.expression.getText() === 'React.use') || !node.arguments[0]) return
    let fn = node.parent
    while (fn && !isFunction(fn)) fn = fn.parent
    if (!fn) return
    if (entries.includes(fn) && /^(\w+\.)?(params|searchParams)$/.test(node.arguments[0].getText())) return
    const name = fn.name?.getText() ?? (ts.isVariableDeclaration(fn.parent) ? fn.parent.name.getText() : '')
    if (/^use[A-Z]/.test(name)) return report(node, 'react', name + '() usa use(). Troque por await e chame ' + name + '() com await.')
    const bare = ts.isExpressionStatement(node.parent) || ts.isVariableDeclaration(node.parent)
    const [value] = node.arguments
    const single = ts.isIdentifier(value) || ts.isCallExpression(value) || ts.isPropertyAccessExpression(value)
    edit.add(node.getStart(), value.getStart(), (bare ? 'await ' : '(await ') + (single ? '' : '('))
    edit.add(value.end, node.end, (bare ? '' : ')') + (single ? '' : ')'))
    makeAsync(file, edit, fn)
  })
}

/** The functions of a page or layout that Next.js calls: the default one, generateMetadata and generateViewport. */
export function entriesOf(file) {
  const main = mainOf(file)
  const named = main && namedOf(file)
  return main ? [main, named.get('generateMetadata'), named.get('generateViewport')].filter(Boolean) : []
}
function namedOf(file) {
  const named = new Map()
  for (const node of file.source.statements) {
    if (ts.isFunctionDeclaration(node) && node.name) named.set(node.name.text, node)
    if (ts.isVariableStatement(node)) for (const item of node.declarationList.declarations) if (item.initializer && isFunction(item.initializer)) named.set(item.name.getText(), item.initializer)
  }
  return named
}
/** The function that a file exports as the default one. */
export function mainOf(file) {
  const named = namedOf(file)
  let main = file.source.statements.find((node) => ts.isFunctionDeclaration(node) && exportedNode(node) && defaultNode(node))
  for (const node of file.source.statements)
    if (ts.isExportAssignment(node)) main = ts.isIdentifier(node.expression) ? named.get(node.expression.text) : isFunction(node.expression) ? node.expression : undefined
    else if (ts.isExportDeclaration(node) && !node.moduleSpecifier && node.exportClause && ts.isNamedExports(node.exportClause)) {
      const el = node.exportClause.elements.find((item) => item.name.text === 'default')
      if (el) main = named.get((el.propertyName ?? el.name).text)
    }
  return main
}
/** query as the object that searchParams was, with the type that the page gave it. */
export function searchText(file, param, query = 'query') {
  let type = ''
  const look = (node, depth = 0) => {
    if (!node || depth > 3) return
    walk(node, (inner) => {
      if (ts.isPropertySignature(inner) && inner.name.getText() === 'searchParams' && inner.type)
        type ||= ts.isTypeReferenceNode(inner.type) && inner.type.typeName.getText() === 'Promise' ? (inner.type.typeArguments?.[0]?.getText() ?? '') : ts.isTypeReferenceNode(inner.type) ? `Awaited<${inner.type.getText()}>` : inner.type.getText()
      if (!ts.isTypeReferenceNode(inner) || !ts.isIdentifier(inner.typeName)) return
      const declared = file.source.statements.find((item) => (ts.isTypeAliasDeclaration(item) || ts.isInterfaceDeclaration(item)) && item.name.text === inner.typeName.text)
      if (declared && declared !== node) look(declared, depth + 1)
    })
  }
  look(param?.type)
  return `searchValues${type && !/^(any|unknown)$/.test(type) ? `<${type}>` : ''}(${query})`
}
/** props goes whole to somebody else, or only as a type that has the promises. */
function passesAll(fn) {
  const name = fn.parameters[0]?.name
  if (!name) return false
  if (!ts.isIdentifier(name)) return name.elements.some((item) => item.dotDotDotToken)
  let found = false
  walk(fn.body, (node) => {
    if (!ts.isIdentifier(node) || node.text !== name.text) return
    const up = node.parent
    if (ts.isPropertyAccessExpression(up) && (up.name === node || /^(params|searchParams)$/.test(up.name.text))) return
    if (((ts.isPropertyAssignment(up) || ts.isPropertySignature(up)) && up.name === node) || ts.isJsxAttribute(up)) return
    found = true
  })
  return found
}
/** params and searchParams are promises in Next.js. Here they are values: params and query. */
export function entryRules({ file, edit, runtime, entries, routeTypes, page }) {
  // The page gives all its props to a component: it continues with the names and the promises of Next.js.
  if (page && entries.some((fn) => passesAll(fn))) {
    runtime.add('pageProps')
    runtime.add('type ServerProps')
    const taken = new Set()
    walk(file.source, (node) => ts.isIdentifier(node) && taken.add(node.text))
    let name = 'page'
    while (taken.has(name)) name = '_' + name
    for (const fn of entries) {
      const [param] = fn.parameters
      if (!param) continue
      edit.replace(param, name + ': ServerProps')
      // PageProps<'/a/[id]'> of Next.js has its own rule.
      const line = `const ${param.name.getText()}${param.type ? ': ' + routeTypes(param.type) : ''} = pageProps(${name})`
      const open = fn.body.getStart() + 1
      if (ts.isBlock(fn.body)) edit.add(open, open, '\n  ' + line + (/^[ \t]*\r?\n/.test(file.source.text.slice(open)) ? '' : '\n '))
      else {
        edit.add(fn.body.getStart(), fn.body.getStart(), '{\n  ' + line + '\n  return ')
        edit.add(fn.body.end, fn.body.end, '\n}')
      }
    }
    return true
  }
  const member = (node) => {
    const name = node.name?.getText()
    if (!ts.isPropertySignature(node) || !node.type || !/^(params|searchParams)$/.test(name)) return
    if (name === 'searchParams') return 'query: URLSearchParams'
    return ts.isTypeReferenceNode(node.type) && node.type.typeName.getText() === 'Promise' ? `params${node.questionToken ? '?' : ''}: ${node.type.typeArguments[0].getText()}` : undefined
  }
  const typeEdits = (members) => {
    for (const node of members) {
      const text = member(node)
      // The separator belongs to the node.
      if (text) edit.replace(node, text + (/[;,]$/.exec(node.getText())?.[0] ?? ''))
    }
  }
  const declared = (name) => file.source.statements.find((node) => (ts.isTypeAliasDeclaration(node) || ts.isInterfaceDeclaration(node)) && node.name.text === name)
  const changed = new Set()
  for (const fn of entries) {
    const [param] = fn.parameters
    if (!param) continue
    walk(param.type ?? param, (node) => {
      if (ts.isTypeLiteralNode(node)) typeEdits(node.members)
      if (!ts.isTypeReferenceNode(node)) return
      const type = declared(node.typeName.getText())
      const members = type && (ts.isInterfaceDeclaration(type) ? type.members : ts.isTypeLiteralNode(type.type) && type.type.members)
      if (!members || !Array.from(members).some(member)) return
      // A component of the same file may use this type for the promises.
      let shared = false
      walk(file.source, (use) => {
        if (!ts.isTypeReferenceNode(use) || use.typeName.getText() !== type.name.text) return
        let up = use.parent
        while (up && !isFunction(up)) up = up.parent
        if (!entries.includes(up)) shared = true
      })
      if (shared && !type.typeParameters && !type.heritageClauses) edit.replace(node, '{ ' + members.map((item) => member(item) ?? item.getText().replace(/[;,]$/, '')).join('; ') + ' }')
      else if (!changed.has(type)) {
        changed.add(type)
        typeEdits(members)
      }
    })
    // Where the value is read, and where the promise goes on to somebody else.
    const read = (node, value, isQuery) => {
      const up = node.parent
      if (ts.isAwaitExpression(up)) return isQuery && edit.replace(up, value)
      if (ts.isCallExpression(up) && /^(React\.)?use$/.test(up.expression.getText())) return edit.replace(up, value)
      const promise = `Promise.resolve(${value})`
      if (ts.isShorthandPropertyAssignment(up)) return edit.replace(up, up.name.text + ': ' + promise)
      edit.replace(node, promise)
    }
    const uses = (name, run) => {
      const visit = (node) => {
        if (isFunction(node) && node.parameters.some((item) => { const own = new Set(); bound(item.name, own); return own.has(name) })) return
        if (ts.isIdentifier(node) && node.text === name) {
          const up = node.parent
          const label = (ts.isPropertyAccessExpression(up) && up.name === node) || ((ts.isPropertyAssignment(up) || ts.isVariableDeclaration(up) || ts.isBindingElement(up) || ts.isPropertySignature(up)) && up.name === node) || ts.isJsxAttribute(up)
          if (!label) run(node)
        }
        ts.forEachChild(node, visit)
      }
      visit(fn.body)
    }
    if (ts.isObjectBindingPattern(param.name)) {
      for (const item of param.name.elements) {
        const name = (item.propertyName ?? item.name).getText()
        if (!/^(params|searchParams)$/.test(name) || !ts.isIdentifier(item.name)) continue
        const isQuery = name === 'searchParams'
        // const query = … in the page keeps its name.
        let free = 'query'
        if (isQuery) {
          const taken = new Set()
          walk(fn.body, (node) => (ts.isVariableDeclaration(node) || ts.isParameter(node) || ts.isFunctionDeclaration(node)) && node.name && bound(node.name, taken))
          for (const other of param.name.elements) if (other !== item) bound(other.name, taken)
          while (taken.has(free)) free = free === 'query' ? 'searchQuery' : '_' + free
          edit.replace(item, free === 'query' ? free : 'query: ' + free)
        }
        uses(item.name.text, (node) => {
          if (isQuery) runtime.add('searchValues')
          read(node, isQuery ? searchText(file, param, free) : item.name.text, isQuery)
        })
      }
    } else {
      const props = param.name.text
      uses(props, (node) => {
        const up = node.parent
        if (ts.isPropertyAccessExpression(up) && up.expression === node) {
          const name = up.name.text
          if (name === 'params') read(up, up.getText(), false)
          if (name === 'searchParams') {
            runtime.add('searchValues')
            read(up, searchText(file, param, props + '.query'), true)
          }
        }
      })
    }
  }
}

const useServer = (node) => {
  const [first] = node.body && ts.isBlock(node.body) ? node.body.statements : []
  return first && ts.isExpressionStatement(first) && ts.isStringLiteral(first.expression) && first.expression.text === 'use server' ? first : undefined
}
const bare = (node) => (node && (ts.isParenthesizedExpression(node) || ts.isAsExpression(node) || ts.isNonNullExpression(node)) ? bare(node.expression) : node)
const formTag = /^(form|button|input|Form)$/
const actionAttr = (node) => ts.isJsxAttribute(node) && /^(action|formAction)$/.test(node.name.getText()) && formTag.test(node.parent.parent.tagName.getText())
const projectFiles = new WeakMap() // source -> file
export const knownFile = (file) => projectFiles.set(file.source, file)
/** Components of a file that give a property to a form: name -> property -> { type, uses }. */
function actionProps(file) {
  if (file.actionProps) return file.actionProps
  const found = (file.actionProps = new Map())
  if (file.client || file.actions) return found
  const read = (name, fn, first) => {
    const [param] = fn.parameters
    if (!param) return
    const props = new Map()
    const use = (key, node) => {
      const now = props.get(key) ?? { fine: true, uses: [] }
      props.set(key, now)
      let up = node.parent
      let inner = node
      while (ts.isParenthesizedExpression(up) || ts.isPrefixUnaryExpression(up) || (ts.isBinaryExpression(up) && up.operatorToken.kind === ts.SyntaxKind.AmpersandAmpersandToken && up.left === inner)) {
        inner = up
        up = up.parent
      }
      if (ts.isJsxExpression(node.parent) && actionAttr(node.parent.parent)) now.uses.push(node.parent)
      else if (inner === node || !(ts.isJsxExpression(up) || ts.isBinaryExpression(up) || ts.isConditionalExpression(up))) {
        if (!(ts.isConditionalExpression(up) && up.condition === inner)) now.fine = false
      }
    }
    const own = new Map()
    if (ts.isObjectBindingPattern(param.name)) for (const el of param.name.elements) if (ts.isIdentifier(el.name) && !el.dotDotDotToken) own.set(el.name.text, (el.propertyName ?? el.name).getText())
    walk(fn.body, (node) => {
      if (!ts.isIdentifier(node) || onlyName(node)) return
      if (own.has(node.text)) use(own.get(node.text), node)
      else if (ts.isIdentifier(param.name) && node.text === param.name.text && ts.isPropertyAccessExpression(node.parent) && node.parent.expression === node) use(node.parent.name.text, node.parent)
    })
    let members = []
    if (param.type && ts.isTypeLiteralNode(param.type)) members = param.type.members
    else if (param.type && ts.isTypeReferenceNode(param.type)) {
      const declared = file.source.statements.find((node) => (ts.isInterfaceDeclaration(node) || ts.isTypeAliasDeclaration(node)) && node.name.text === param.type.typeName.getText())
      members = declared ? (ts.isInterfaceDeclaration(declared) ? declared.members : ts.isTypeLiteralNode(declared.type) ? declared.type.members : []) : []
    }
    const list = new Map()
    for (const [key, { fine, uses }] of props) {
      const type = members.find((item) => item.name?.getText() === key)?.type
      if (fine && uses.length && (type || !param.type)) list.set(key, { type, uses })
    }
    if (!list.size) return
    if (name) found.set(name, list)
    if (first) found.set('default', list)
  }
  for (const node of file.source.statements) {
    if (ts.isFunctionDeclaration(node) && node.body) read(node.name?.text, node, node.modifiers?.some((item) => item.kind === ts.SyntaxKind.DefaultKeyword))
    if (ts.isVariableStatement(node)) for (const item of node.declarationList.declarations) if (ts.isIdentifier(item.name) && item.initializer && (ts.isArrowFunction(item.initializer) || ts.isFunctionExpression(item.initializer))) read(item.name.text, item.initializer)
    if (ts.isExportAssignment(node) && ts.isIdentifier(node.expression) && found.has(node.expression.text)) found.set('default', found.get(node.expression.text))
  }
  return found
}
/** A property that a component of the server gives to a form, as in <SaveBar deleteAction={apagar} />. */
function formProp(node) {
  if (!ts.isJsxAttribute(node)) return false
  const tag = node.parent.parent.tagName
  const file = projectFiles.get(node.getSourceFile())
  if (!file || !ts.isIdentifier(tag) || !/^[A-Z]/.test(tag.text)) return false
  let list = actionProps(file).get(tag.text)
  for (const item of file.imports) {
    const clause = item.file && item.node.importClause
    if (!clause) continue
    if (clause.name?.text === tag.text) list = actionProps(item.file).get('default')
    const names = clause.namedBindings
    if (names && ts.isNamedImports(names)) for (const el of names.elements) if (el.name.text === tag.text) list = actionProps(item.file).get((el.propertyName ?? el.name).text)
  }
  return !!list?.has(node.name.getText())
}
/** The place where an identifier with an action is used: { bind } or { value }, inside action={…} or in a const that goes there. */
function useOf(node) {
  const access = node.parent
  const call = access.parent
  const bind = ts.isPropertyAccessExpression(access) && access.expression === node && access.name.text === 'bind' && ts.isCallExpression(call) && call.expression === access ? call : undefined
  let up = (bind ?? node).parent
  while (ts.isParenthesizedExpression(up) || ts.isAsExpression(up) || ts.isConditionalExpression(up)) up = up.parent
  return { bind, up }
}
/** Names imported from "use server" files that the file only puts in forms. undefined: some use needs the browser or a call. */
export function onlyForms(file, names) {
  let fine = true
  const visit = (name) =>
    walk(file.source, (node) => {
      if (!ts.isIdentifier(node) || node.text !== name || ts.isImportSpecifier(node.parent) || ts.isImportClause(node.parent) || onlyName(node)) return
      if ((ts.isVariableDeclaration(node.parent) || isFunction(node.parent)) && node.parent.name === node) return
      const { up } = useOf(node)
      if (ts.isJsxExpression(up) && (actionAttr(up.parent) || formProp(up.parent))) return
      if (ts.isVariableDeclaration(up) && ts.isIdentifier(up.name) && up.name.text !== name) return visit(up.name.text)
      fine = false
    })
  names.forEach(visit)
  return fine
}
/** The name of a property, of an attribute or of a type, which only looks like the variable. */
const onlyName = (node) => {
  const up = node.parent
  return ((ts.isPropertyAccessExpression(up) || ts.isJsxAttribute(up) || ts.isPropertyAssignment(up) || ts.isPropertySignature(up) || ts.isMethodDeclaration(up)) && up.name === node) || ts.isTypeQueryNode(up) || (ts.isBindingElement(up) && up.propertyName === node)
}
/** Where the value of this expression goes: 'form', 'prop' of a component, the name of a const, or undefined. */
function goesTo(node) {
  let up = node.parent
  while (ts.isParenthesizedExpression(up) || ts.isAsExpression(up) || ts.isConditionalExpression(up) || ts.isBinaryExpression(up) || ts.isObjectLiteralExpression(up) || ts.isArrayLiteralExpression(up) || ((ts.isPropertyAssignment(up) || ts.isShorthandPropertyAssignment(up)) && up.name !== node) || (ts.isShorthandPropertyAssignment(up) && up.name === node)) up = up.parent
  if (ts.isJsxExpression(up) && ts.isJsxAttribute(up.parent)) return actionAttr(up.parent) || formProp(up.parent) ? 'form' : 'prop'
  if (ts.isVariableDeclaration(up) && ts.isIdentifier(up.name)) return up
}
/** Names with actions that the file only gives to forms and to other components. some: at least one goes to a component. */
export function onlyPassed(file, names) {
  let fine = true
  let some = false
  const visit = (name) =>
    walk(file.source, (node) => {
      if (!ts.isIdentifier(node) || node.text !== name || ts.isImportSpecifier(node.parent) || ts.isImportClause(node.parent) || onlyName(node)) return
      if ((ts.isVariableDeclaration(node.parent) || isFunction(node.parent)) && node.parent.name === node) return
      const place = goesTo(useOf(node).bind ?? node)
      if (place === 'prop') some = true
      else if (place && place !== 'form' && place.name.text !== name) visit(place.name.text)
      else if (place !== 'form') fine = false
    })
  names.forEach(visit)
  return { fine, some }
}
/** Type written in the code for a name of the functions around, or undefined. */
function typeOf(name, from) {
  const file = from.getSourceFile()
  const literal = (type) => {
    if (!type) return
    if (ts.isTypeReferenceNode(type) && type.typeName.getText() === 'Promise') return literal(type.typeArguments?.[0])
    if (ts.isTypeLiteralNode(type)) return type
    if (!ts.isTypeReferenceNode(type)) return
    const found = file.statements.find((node) => (ts.isTypeAliasDeclaration(node) || ts.isInterfaceDeclaration(node)) && node.name.text === type.typeName.getText())
    return found && (ts.isInterfaceDeclaration(found) ? found : literal(found.type))
  }
  const member = (type, key) => literal(type)?.members.find((item) => item.name?.getText() === key)?.type
  const valueType = (node) => {
    const value = ts.isAwaitExpression(bare(node)) ? bare(node).expression : bare(node)
    if (ts.isIdentifier(value)) return find(value.text)
    if (ts.isPropertyAccessExpression(value)) return member(valueType(value.expression), value.name.text)
  }
  const inside = (pattern, type) => {
    if (ts.isIdentifier(pattern)) return pattern.text === wanted ? type : undefined
    if (!ts.isObjectBindingPattern(pattern)) return
    for (const item of pattern.elements) {
      const found = inside(item.name, member(type, (item.propertyName ?? item.name).getText()))
      if (found) return found
    }
  }
  let wanted
  function find(text) {
    const before = wanted
    wanted = text
    try {
      for (let up = from.parent; up; up = up.parent) {
        if (isFunction(up)) for (const param of up.parameters) {
          const found = inside(param.name, param.type)
          if (found) return found
        }
        if (ts.isBlock(up)) for (const node of up.statements) if (ts.isVariableStatement(node)) for (const item of node.declarationList.declarations) {
          const names = new Set()
          bound(item.name, names)
          if (!names.has(text) || !item.initializer) continue
          const found = inside(item.name, item.type ?? valueType(item.initializer))
          if (found) return found
        }
      }
    } finally {
      wanted = before
    }
  }
  const type = find(name)
  if (!type) return
  const text = type.getText()
  // Only what has the same meaning outside the component.
  return /^(string|number|boolean|Date|bigint)(\[\])?( \| (string|number|boolean|null|undefined))*$/.test(text) ? text : undefined
}
/** The functions of the component that an action uses, in the order of the file, and the values that they read. undefined: something cannot go along. */
function helpersOf(fn, outside) {
  const list = new Set()
  const values = new Set()
  const add = (name, from) => {
    for (let up = from.parent; up; up = up.parent) {
      if (!ts.isBlock(up)) continue
      for (const node of up.statements) {
        const own = ts.isFunctionDeclaration(node) ? node.name?.text === name && node : ts.isVariableStatement(node) && node.declarationList.declarations.find((item) => item.name.getText() === name)?.initializer
        if (!own) continue
        if (ts.isVariableStatement(node) && node.declarationList.declarations.length > 1) return false
        if (list.has(node)) return true
        if (useServer(own)) return false
        list.add(node)
        return [...captured(own)].every(([inner, plain]) => (plain ? !!values.add(inner) : add(inner, own)))
      }
    }
    return false
  }
  for (const [name, plain] of outside) if (!plain && !add(name, fn)) return
  if (list.size && !ts.isBlock(fn.body)) return
  return { list: [...list].sort((a, b) => a.pos - b.pos), values }
}
const comment = '  // Este formulário é um endereço público. Decida quem pode enviar, pelo usuário e pelo contexto.\n'
/** Actions in forms of the server: the ones declared inside components and the ones of "use server" files. */
export function formRules({ file, edit, runtime, extra, report, place }) {
  if (file.actions) return
  const targets = new Map() // name in the file -> { form, values }
  const done = new Set()
  const top = new Set()
  walk(file.source, (node) => ts.isIdentifier(node) && top.add(node.text))
  const fresh = (name) => {
    let text = name
    for (let i = 2; top.has(text); i++) text = name + i
    top.add(text)
    return text
  }
  const declare = (name, run, client) => {
    const maker = client ? 'clientAction' : 'formAction'
    extra.push(`const ${name} = ${maker}(${run}, {\n  key: ${quote(place + '#' + name)},\n${client ? comment.replace('Este formulário', 'Esta ação') : comment}  authorize: () => false,\n})`)
    runtime.add(maker)
  }
  const wall = (node, client) => report(node, 'autorização', client ? 'A ação está bloqueada até você escrever authorize em clientAction().' : 'O formulário está bloqueado até você escrever authorize em formAction().')
  const isForm = (type) => /\bFormData\b/.test(type?.getText() ?? '')

  // Declared inside a component.
  const inline = []
  const moved = new Set()
  const movers = new Set()
  walk(file.source, (node) => {
    if (isFunction(node) && useServer(node)) inline.push(node)
  })
  for (const fn of inline) {
    const holder = ts.isVariableDeclaration(fn.parent) ? fn.parent : undefined
    const label = fn.name?.getText() ?? holder?.name.getText()
    const outside = captured(fn)
    // The functions of the component that it calls go inside it.
    const helpers = helpersOf(fn, outside)
    const functions = helpers ? [] : [...outside].filter(([, plain]) => !plain).map(([name]) => name)
    if (functions.length || (!label && !ts.isJsxExpression(fn.parent))) {
      report(fn, 'ação', functions.length ? 'A ação usa ' + functions.join(', ') + ', de dentro do componente. Mova essa função para fora e use formAction().' : 'Ação declarada dentro do componente. Use formAction() fora dele.')
      continue
    }
    // An island receives it in its props.
    const client = label ? !onlyForms(file, [label]) : goesTo(fn) === 'prop'
    if (label && client && !onlyPassed(file, [label]).some) {
      report(fn, 'ação', 'Ação declarada dentro do componente e enviada a outro. Mova-a para um arquivo "use server".')
      continue
    }
    edit.remove(useServer(fn))
    // post.id goes alone, without the rest of post.
    const values = new Map()
    walk(fn.body, (node) => {
      if (!ts.isIdentifier(node) || !outside.get(node.text)) return
      const up = node.parent
      if ((ts.isPropertyAccessExpression(up) && up.name === node) || (ts.isPropertyAssignment(up) && up.name === node) || ts.isJsxAttribute(up) || ts.isTypeReferenceNode(up) || ts.isPropertySignature(up)) return
      let whole = node
      while (ts.isPropertyAccessExpression(whole.parent) && whole.parent.expression === whole && !(ts.isCallExpression(whole.parent.parent) && whole.parent.parent.expression === whole.parent)) whole = whole.parent
      const text = whole.getText()
      const name = values.get(text)?.name ?? (whole === node ? node.text : fresh(text.replace(/\??\.(\w)/g, (_, letter) => letter.toUpperCase())))
      values.set(text, { name, type: whole === node ? typeOf(node.text, fn) : undefined })
      if (whole === node) return
      if (ts.isShorthandPropertyAssignment(up)) return
      edit.replace(whole, name)
    })
    for (const name of helpers.values) if (!values.has(name)) values.set(name, { name, type: typeOf(name, fn) })
    const inside = helpers.list.map((item) => '\n    ' + edit.result(item.getStart(), item.end)).join('')
    for (const item of helpers.list) {
      moved.add(item)
      movers.add(fn)
    }
    const loose = [...values].filter(([, { type }]) => !type).map(([text]) => text)
    if (loose.length) report(fn, 'conferir', 'Escreva o tipo de ' + loose.join(', ') + ' em formAction(). Ele vem do componente.')
    const params = [...values.values()].map(({ name, type }) => name + ': ' + (type ?? 'any'))
    params.push(...fn.parameters.map((param) => edit.result(param.getStart(), param.end)))
    if (!client && params.length && !isForm(fn.parameters.at(-1)?.type)) params.push((top.has('_form') ? fresh('_form') : '_form') + ': FormData')
    const name = fresh((label ?? 'enviar') + (client ? 'Action' : 'Form'))
    declare(name, `async (${params.join(', ')}) => ${edit.result(fn.body.getStart(), fn.body.end).replace(/^\{/, () => '{' + inside)}`, client)
    wall(fn, client)
    const given = [...values.keys()]
    if (label) targets.set(label, { form: name, given })
    else edit.replace(fn, name + (given.length ? `.with(${given.join(', ')})` : ''))
    done.add(fn)
    if (!label) done.add(fn.parent)
    if (label) edit.remove(holder ? holder.parent.parent : fn)
  }
  // Nothing else in the component calls it.
  for (const item of moved) {
    const name = (ts.isFunctionDeclaration(item) ? item : item.declarationList.declarations[0]).name.getText()
    let used = false
    const look = (node) => {
      if (node === item || movers.has(node) || moved.has(node)) return
      if (ts.isIdentifier(node) && node.text === name && !onlyName(node)) used = true
      ts.forEachChild(node, look)
    }
    look(file.source)
    if (!used) edit.remove(item)
  }

  // Imported from a "use server" file.
  for (const item of file.imports) {
    const list = item.file?.actions && item.node.importClause?.namedBindings
    if (!list || !ts.isNamedImports(list)) continue
    for (const el of list.elements) {
      const name = el.name.text
      if (el.isTypeOnly || item.file.exports.get((el.propertyName ?? el.name).text) !== 'value') continue
      const client = !onlyForms(file, [name])
      if (client) {
        if (!onlyPassed(file, [name]).some) continue
        const action = fresh(name + 'Action')
        declare(action, name, true)
        wall(el, true)
        targets.set(name, { form: action, given: [], client })
        continue
      }
      let params
      for (const node of item.file.source.statements) {
        if (ts.isFunctionDeclaration(node) && node.name?.text === (el.propertyName ?? el.name).text) params = node.parameters
        if (ts.isVariableStatement(node)) for (const one of node.declarationList.declarations) if (one.name.getText() === (el.propertyName ?? el.name).text && one.initializer && isFunction(one.initializer)) params = one.initializer.parameters
      }
      const form = fresh(name + 'Form')
      const plain = !params?.length || isForm(params.at(-1).type)
      const args = plain ? [] : params.map((param, i) => (ts.isIdentifier(param.name) ? param.name.text : 'valor' + i))
      declare(form, plain ? name : `(${args.map((arg, i) => `${arg}: Parameters<typeof ${name}>[${i}]`).join(', ')}, _form: FormData) => ${name}(${args.join(', ')})`)
      wall(el)
      targets.set(name, { form, given: [] })
    }
  }

  // Where they are used.
  const holders = new Set()
  walk(file.source, (node) => {
    if (!ts.isIdentifier(node) || !targets.has(node.text)) return
    if (ts.isImportSpecifier(node.parent) || (ts.isVariableDeclaration(node.parent) && node.parent.name === node) || (isFunction(node.parent) && node.parent.name === node)) return
    if (onlyName(node)) return
    const { form, given, client } = targets.get(node.text)
    const { bind, up } = useOf(node)
    if (client && ts.isCallExpression(node.parent) && node.parent.expression === node) return
    const args = [...given, ...(bind ? bind.arguments.slice(1).map((arg) => edit.result(arg.getStart(), arg.end)) : [])]
    edit.replace(bind ?? node, (ts.isShorthandPropertyAssignment(node.parent) ? node.text + ': ' : '') + form + (args.length ? `.with(${args.join(', ')})` : ''))
    if (ts.isJsxExpression(up)) done.add(up)
    else if (ts.isVariableDeclaration(up)) holders.add(up.name.text)
  })
  for (const name of holders)
    walk(file.source, (node) => {
      if (!ts.isIdentifier(node) || node.text !== name) return
      const { up } = useOf(node)
      if (ts.isJsxExpression(up)) done.add(up)
    })
  // A component that receives the action.
  const typed = new Set()
  for (const list of new Set(actionProps(file).values()))
    for (const { type, uses } of list.values()) {
      for (const item of uses) done.add(item)
      if (!type || typed.has(type)) continue
      typed.add(type)
      runtime.add('type FormAction')
      edit.replace(type, 'FormAction' + (/\bnull\b/.test(type.getText()) ? ' | null' : ''))
    }
  let tag
  walk(file.source, (node) => {
    if (!ts.isJsxAttribute(node) || !node.initializer) return
    if (!done.has(node.initializer)) {
      const value = ts.isJsxExpression(node.initializer) && node.initializer.expression
      if (actionAttr(node) && value && !ts.isStringLiteralLike(value) && !ts.isTemplateExpression(value))
        report(node, 'ação', 'O formulário recebe a ação de outro lugar. Declare-a com formAction() e use Form, ou mova o formulário para um arquivo "use client".')
      return
    }
    const opening = node.parent.parent
    if (opening.tagName.getText() === 'form' && node.name.getText() === 'action') {
      tag ??= top.has('Form') ? fresh('ActionForm') : 'Form'
      runtime.add(tag === 'Form' ? tag : 'Form as ' + tag)
      edit.replace(opening.tagName, tag)
      if (ts.isJsxOpeningElement(opening)) edit.replace(opening.parent.closingElement.tagName, tag)
      for (const prop of opening.attributes.properties) if (/^(method|encType)$/.test(prop.name?.getText())) edit.remove(prop)
    } else if (node.name.getText() === 'formAction' && actionAttr(node)) {
      let up = opening.parent
      while (up && !(ts.isJsxElement(up) && up.openingElement.tagName.getText() === 'form')) up = up.parent
      const own = up?.openingElement.attributes.properties.find((prop) => prop.name?.getText() === 'action')
      // Without an action in the form, the button says how to send.
      if (!own || !done.has(own.initializer)) edit.add(node.end, node.end, ' formmethod="post" formenctype="multipart/form-data"')
    }
  })
  return done
}

const cacheNames = {
  cacheLife: 'cacheLife', cacheTag: 'cacheTag', revalidatePath: 'revalidatePath', revalidateTag: 'revalidateTag', updateTag: 'updateTag', refresh: 'refresh',
  unstable_cacheLife: 'cacheLife', unstable_cacheTag: 'cacheTag', unstable_expirePath: 'revalidatePath', unstable_expireTag: 'revalidateTag',
  io: 'io', unstable_noStore: 'io', navigation: 'navigation', unstable_cache: undefined,
}
/** Lines of `import … from 'next/cache'`. */
export function cacheImports(values, runtime, report, node) {
  for (const el of values) {
    const from = (el.propertyName ?? el.name).text
    if (!Object.hasOwn(cacheNames, from)) {
      report(node, 'cache', from + ' de "next/cache" sem equivalente direto.')
      continue
    }
    const name = cacheNames[from]
    if (!name) continue
    const text = el.name.text === name || /^cache(Life|Tag)$/.test(name) ? name : name + ' as ' + el.name.text
    if (/^cache(Life|Tag)$/.test(name) && el.name.text !== name) report(node, 'cache', el.name.text + ' agora é ' + name + '. Troque o nome onde ele é usado.')
    runtime.add(text)
  }
  return []
}

/** The name where a value starts, such as api in api.create({}).POST. */
const rootOf = (node) => (ts.isIdentifier(node) ? node.text : node.expression ? rootOf(node.expression) : undefined)
/** What a file imports from packages, without the ones that are converted. */
const packageNames = (file) => {
  const names = new Set()
  for (const { file: own, spec, node } of file.imports) {
    const clause = !own && !/^([.@~]?\/|next(\/|-auth|$)|@auth\/|node:)/.test(spec) && node.importClause
    if (!clause || clause.isTypeOnly) continue
    if (clause.name) names.add(clause.name.text)
    const list = clause.namedBindings
    if (list && ts.isNamespaceImport(list)) names.add(list.name.text)
    else for (const el of list?.elements ?? []) names.add(el.name.text)
  }
  return names
}
const usesServer = new WeakMap()
/** Files that need more than the standard Request and Response. */
export function richServer(file, middleware = false) {
  // Another file may have asked before, without knowing that this one receives the request.
  if (usesServer.has(file) && (usesServer.get(file) || !middleware)) return usesServer.get(file)
  usesServer.set(file, false)
  const names = importedFrom(file, 'next/server')
  const uses = (name) => [...names.values()].includes(name)
  let rich = middleware
  if (uses('NextRequest') || uses('NextResponse'))
    walk(file.source, (node) => {
      if (ts.isPropertyAccessExpression(node) && (/^(nextUrl|cookies)$/.test(node.name.text) || (ts.isIdentifier(node.expression) && names.get(node.expression.text) === 'NextResponse' && /^(next|rewrite|redirect)$/.test(node.name.text)))) rich = true
    })
  // A package may read nextUrl or the cookies of the request that it receives.
  if (!rich && uses('NextRequest')) {
    const packaged = packageNames(file)
    const requests = new Set()
    walk(file.source, (node) => {
      if (ts.isParameter(node) && ts.isIdentifier(node.name) && node.type && names.get(node.type.getText()) === 'NextRequest') requests.add(node.name.text)
    })
    walk(file.source, (node) => {
      if (ts.isCallExpression(node) && packaged.has(rootOf(node)) && node.arguments.some((item) => ts.isIdentifier(item) && requests.has(item.text))) rich = true
    })
  }
  // The request that goes to such a file has to be the same kind.
  if (!rich && uses('NextRequest')) rich = file.imports.some((item) => item.file && !item.node.importClause?.isTypeOnly && richServer(item.file))
  usesServer.set(file, rich)
  return rich
}
const appNames = { NextRequest: 'AppRequest', NextResponse: 'AppResponse', NextFetchEvent: 'MiddlewareEvent' }
/** NextRequest, NextResponse and the functions that receive them. */
export function serverRules({ file, edit, heads, report, kind, rich, done = new Set(), needs = [] }) {
  const names = importedFrom(file, 'next/server')
  const used = new Map([...needs].map((name) => [name, true]))
  walk(file.source, (node) => {
    if (rich && ts.isPropertyAccessExpression(node) && node.name.text === 'nextUrl') edit.replace(node.name, 'address')
    if (rich && ts.isBindingElement(node) && (node.propertyName ?? node.name).getText() === 'nextUrl') edit.replace(node, 'address: ' + node.name.getText())
    if (ts.isPropertyAccessExpression(node) && ts.isPropertyAccessExpression(node.expression) && node.expression.name.text === 'nextUrl' && /^(locale|defaultLocale|domainLocale|basePath)$/.test(node.name.text))
      report(node, 'servidor', 'address não tem ' + node.name.text + '. O idioma está em locale, nas páginas, e basePath em _routes.server.ts.')
    if (!ts.isIdentifier(node) || ts.isImportSpecifier(node.parent) || (ts.isPropertyAccessExpression(node.parent) && node.parent.name === node)) return
    const name = names.get(node.text)
    if (rich && appNames[name]) {
      edit.replace(node, appNames[name])
      // Without a value of it, the import is only of a type.
      used.set(appNames[name], used.get(appNames[name]) || !ts.isTypeReferenceNode(node.parent))
    } else if (name === 'NextResponse') edit.replace(node, 'Response')
    else if (name === 'NextRequest') edit.replace(node, 'Request')
  })
  const open = (fn, before, after) => {
    const start = file.text.indexOf('(', fn.name.end)
    const wait = has(fn, ts.SyntaxKind.AsyncKeyword) ? 'async ' : ''
    edit.add(fn.getStart(file.source), start, before + wait)
    edit.add(fn.body.getStart(), fn.body.getStart(), '=> ')
    edit.add(fn.end, fn.end, after)
  }
  if (kind === 'middleware') {
    let found = false
    let written = false
    const refuse = (node) => report(node, 'middleware', 'Escreva a função em export default middleware((request) => …), de @tessurix/runtime/server.')
    // What a call or another file gives, such as clerkMiddleware(), also receives the request with its address and cookies.
    const wrap = (node) => {
      edit.add(node.getStart(), node.getStart(), 'middleware(')
      edit.add(node.end, node.end, ')')
    }
    for (const node of file.source.statements) {
      if (done.has(node)) {
        found = true
        continue
      }
      const before = found
      if (ts.isFunctionDeclaration(node) && exportedNode(node) && (defaultNode(node) || /^(middleware|proxy)$/.test(node.name?.text))) {
        found = true
        if (node.name) open(node, 'export default middleware(', ')')
        else {
          edit.add(node.getStart(), node.getStart(), '')
          refuse(node)
        }
      } else if (ts.isVariableStatement(node) && exportedNode(node)) {
        const [item] = node.declarationList.declarations
        if (/^(middleware|proxy)$/.test(item.name.getText()) && item.initializer) {
          found = true
          if (isFunction(item.initializer)) {
            edit.add(node.getStart(), item.initializer.getStart(), 'export default middleware(')
            edit.add(item.initializer.end, node.end, ')')
          } else {
            edit.add(node.getStart(), item.initializer.getStart(), 'export default middleware(')
            edit.add(item.initializer.end, node.end, ')')
          }
        } else if (item.name.getText() === 'config' && item.initializer) {
          const matcher = ts.isObjectLiteralExpression(item.initializer) && item.initializer.properties.find((prop) => prop.name?.getText() === 'matcher')
          if (matcher && ts.isPropertyAssignment(matcher)) {
            edit.add(node.getStart(), matcher.initializer.getStart(), 'export const matcher = ')
            edit.add(matcher.initializer.end, node.end, '')
          } else edit.remove(node)
        }
      } else if (ts.isExportAssignment(node)) {
        found = true
        wrap(node.expression)
      }
      if (found && !before) written = true
    }
    if (!found) report(file.source.statements[0], 'middleware', 'Exporte a função como padrão: export default middleware((request) => …), de @tessurix/runtime/server.')
    else if (written) used.set('middleware', true)
  }
  if (kind === 'route') {
    const packaged = packageNames(file)
    const methods = /^(GET|HEAD|POST|PUT|PATCH|DELETE|OPTIONS)$/
    for (const node of file.source.statements) {
      if (rich && ts.isFunctionDeclaration(node) && exportedNode(node) && methods.test(node.name?.text) && node.parameters.length) {
        open(node, `export const ${node.name.text} = handler(`, ')')
        used.set('handler', true)
      } else if (ts.isVariableStatement(node) && exportedNode(node))
        for (const item of node.declarationList.declarations)
          if (methods.test(item.name.getText()) && item.initializer && (isFunction(item.initializer) ? rich && item.initializer.parameters.length : packaged.has(rootOf(item.initializer)))) {
            edit.add(item.initializer.getStart(), item.initializer.getStart(), 'handler(')
            edit.add(item.initializer.end, item.initializer.end, ')')
            used.set('handler', true)
          }
    }
  }
  if (used.size) {
    const onlyType = (name) => !used.get(name)
    const list = [...used.keys()].sort((a, b) => Number(onlyType(a)) - Number(onlyType(b)) || a.localeCompare(b))
    heads.push(`import { ${list.map((name) => (onlyType(name) ? 'type ' : '') + name).join(', ')} } from '@tessurix/runtime/server'`)
  }
}

/** cookies() gives the text of each one here, and not { name, value }. */
export function cookieRules({ file, edit, heads, runtime, report }) {
  const names = importedFrom(file, 'next/headers')
  const jars = new Set()
  const bare = (node) => (node && (ts.isAwaitExpression(node) || ts.isParenthesizedExpression(node) || ts.isAsExpression(node)) ? bare(node.expression) : node)
  const isJar = (node) => {
    const value = bare(node)
    return !!value && (callOf(value, names, 'cookies') || (ts.isIdentifier(value) && jars.has(value.text)))
  }
  if (![...names.values()].includes('cookies')) return
  walk(file.source, (node) => {
    if (ts.isVariableDeclaration(node) && ts.isIdentifier(node.name) && isJar(node.initializer)) jars.add(node.name.text)
  })
  // A package that receives all of them, such as getIronSession(await cookies(), …), asks for { name, value }.
  let handed = false
  walk(file.source, (node) => {
    if ((ts.isCallExpression(node) || ts.isNewExpression(node)) && node.arguments?.some(isJar)) handed = true
    if (ts.isShorthandPropertyAssignment(node) && jars.has(node.name.text)) handed = true
    if ((ts.isReturnStatement(node) || ts.isPropertyAssignment(node)) && isJar(node.expression ?? node.initializer)) handed = true
    if (ts.isArrowFunction(node) && !ts.isBlock(node.body) && isJar(node.body)) handed = true
  })
  if (handed) {
    const own = [...names].filter(([, name]) => name === 'cookies').map(([name]) => name)
    walk(file.source, (node) => {
      if (ts.isIdentifier(node) && own.includes(node.text) && !ts.isImportSpecifier(node.parent) && !(ts.isPropertyAccessExpression(node.parent) && node.parent.name === node) && !(ts.isPropertyAssignment(node.parent) && node.parent.name === node)) edit.replace(node, 'cookieStore')
    })
    for (const name of own) for (const text of ['cookies', 'cookies as ' + name]) runtime.delete(text)
    return void heads.push("import { cookieStore } from '@tessurix/runtime/server'")
  }
  walk(file.source, (node) => {
    if (!ts.isCallExpression(node) || !ts.isPropertyAccessExpression(node.expression) || !isJar(node.expression.expression)) return
    const method = node.expression.name.text
    if (method === 'get') {
      const outer = ts.isNonNullExpression(node.parent) ? node.parent : node
      const read = outer.parent
      if (ts.isPropertyAccessExpression(read) && read.expression === outer && read.name.text === 'value') edit.add(node.end, read.end, outer === node ? '' : '!')
      else {
        edit.replace(node.expression.name, 'getAll')
        edit.add(node.end, node.end, '[0]')
      }
    }
    if (method === 'set' && !/httpOnly/.test(node.getText())) report(node, 'conferir', 'O cookie passa a ser httpOnly. Para o JavaScript da página ler, use httpOnly: false.')
  })
}
