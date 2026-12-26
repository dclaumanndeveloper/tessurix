// The Pages Router of Next.js: reads pages/ and separates what draws each page from what brings its data.
import { existsSync, readFileSync, statSync } from 'node:fs'
import { dirname, extname, join, posix, relative, sep } from 'node:path'
import { numberOf } from './next-rules.mjs'
import { ts, walk } from './next-source.mjs'

const slash = (path) => path.split(sep).join('/')
const quote = (text) => "'" + text.replaceAll('\\', '\\\\').replaceAll("'", "\\'") + "'"
const dataNames = new Set(['getStaticProps', 'getStaticPaths', 'getServerSideProps'])
const has = (node, kind) => !!node.modifiers?.some((item) => item.kind === kind)
const blank = (text) => text.replace(/[^\n]+/g, '')
const parse = (path, text) => ts.createSourceFile(path, text, ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX)
const unwrap = (node) => (node && (ts.isAsExpression(node) || ts.isSatisfiesExpression(node) || ts.isParenthesizedExpression(node)) ? unwrap(node.expression) : node)

const configOf = (base) => ['ts', 'js', 'mjs', 'cjs'].map((ext) => join(base, 'next.config.' + ext)).find((path) => existsSync(path))
/** i18n of next.config, when its values are written there. */
function readLanguages(base) {
  const path = configOf(base)
  if (!path) return
  const source = parse(path, readFileSync(path, 'utf8'))
  let found
  // i18n of another file, such as next-i18next.config.js.
  const fileOf = (from, spec) => (spec.startsWith('.') ? ['', '.js', '.ts', '.mjs', '.cjs'].map((ext) => join(dirname(from), spec + ext)).find((file) => existsSync(file) && statSync(file).isFile()) : undefined)
  const memberOf = (object, name) => {
    const prop = object && ts.isObjectLiteralExpression(object) ? object.properties.find((item) => item.name?.getText() === name) : undefined
    return prop && (ts.isShorthandPropertyAssignment(prop) ? prop.name : prop.initializer)
  }
  /** The value of an expression: [node, path of its file]. name: only this field of it. */
  const follow = (node, from, name, depth = 0) => {
    const value = unwrap(node)
    if (!value || depth > 8) return
    if (ts.isPropertyAccessExpression(value)) {
      const [object, place] = follow(value.expression, from, undefined, depth + 1) ?? []
      const inner = memberOf(object, value.name.text)
      return inner && follow(inner, place, name, depth + 1)
    }
    if (ts.isCallExpression(value) && value.expression.getText() === 'require' && ts.isStringLiteralLike(value.arguments[0])) return module(fileOf(from, value.arguments[0].text), 'default', name, depth)
    if (!ts.isIdentifier(value)) {
      const inner = name ? memberOf(value, name) : value
      return inner && (name ? follow(inner, from, undefined, depth + 1) : [inner, from])
    }
    for (const line of value.getSourceFile().statements) {
      if (ts.isImportDeclaration(line) && line.importClause) {
        const { name: whole, namedBindings } = line.importClause
        const el = namedBindings && ts.isNamedImports(namedBindings) ? namedBindings.elements.find((item) => item.name.text === value.text) : undefined
        if (whole?.text === value.text || el) return module(fileOf(from, line.moduleSpecifier.text), el ? (el.propertyName ?? el.name).text : 'default', name, depth)
      }
      if (!ts.isVariableStatement(line)) continue
      for (const item of line.declarationList.declarations) {
        if (ts.isIdentifier(item.name) && item.name.text === value.text) return follow(item.initializer, from, name, depth + 1)
        const el = ts.isObjectBindingPattern(item.name) ? item.name.elements.find((part) => part.name.getText() === value.text) : undefined
        if (!el) continue
        const [inner, place] = follow(item.initializer, from, (el.propertyName ?? el.name).getText(), depth + 1) ?? []
        return inner && follow(inner, place, name, depth + 1)
      }
    }
  }
  const module = (file, wanted, name, depth) => {
    if (!file) return
    for (const line of parse(file, readFileSync(file, 'utf8')).statements) {
      const value = wanted !== 'default' ? undefined : ts.isExportAssignment(line) ? line.expression : ts.isExpressionStatement(line) && ts.isBinaryExpression(line.expression) && line.expression.left.getText() === 'module.exports' ? line.expression.right : undefined
      if (value) return follow(value, file, name, depth + 1)
      const own = ts.isVariableStatement(line) && has(line, ts.SyntaxKind.ExportKeyword) ? line.declarationList.declarations.find((item) => item.name.getText() === wanted) : undefined
      if (own) return follow(own.initializer, file, name, depth + 1)
    }
  }
  walk(source, (node) => {
    if (found || !(ts.isPropertyAssignment(node) || ts.isShorthandPropertyAssignment(node)) || node.name.getText() !== 'i18n') return
    const [value, place] = follow(ts.isPropertyAssignment(node) ? node.initializer : node.name, path) ?? []
    const get = (name) => follow(memberOf(value, name), place)?.[0]
    const locales = get('locales')
    const first = get('defaultLocale')
    const plain = (item) => {
      let fixed = true
      walk(item, (inner) => { if (ts.isIdentifier(inner) && !(ts.isPropertyAssignment(inner.parent) && inner.parent.name === inner)) fixed = false })
      return fixed
    }
    if (!locales || !ts.isArrayLiteralExpression(locales) || !locales.elements.every(ts.isStringLiteralLike) || !first || !ts.isStringLiteralLike(first)) return void (found = { unknown: true })
    const domains = get('domains')
    const list = locales.elements.map((item) => item.text)
    found = {
      first: first.text,
      unknown: !!domains && !plain(domains),
      text: `export const i18n = {\n  locales: [${list.map(quote).join(', ')}],\n  defaultLocale: ${quote(first.text)},\n  cookie: 'NEXT_LOCALE',\n${get('localeDetection')?.kind === ts.SyntaxKind.FalseKeyword ? '  detect: false,\n' : ''}${domains && plain(domains) ? '  domains: ' + domains.getText() + ',\n' : ''}}\n`,
    }
  })
  return found
}

/** Names that a statement uses, without the names of properties. */
function usesOf(node) {
  const names = new Set()
  walk(node, (item) => {
    if (!ts.isIdentifier(item)) return
    const up = item.parent
    if ((ts.isPropertyAccessExpression(up) && up.name === item) || (ts.isPropertyAssignment(up) && up.name === item) || (ts.isJsxAttribute(up) && up.name === item) || (ts.isPropertySignature(up) && up.name === item)) return
    names.add(item.text)
  })
  return names
}
function declaredBy(node) {
  if (ts.isVariableStatement(node)) {
    const names = []
    for (const item of node.declarationList.declarations)
      walk(item.name, (inner) => { if (ts.isIdentifier(inner) && !(ts.isBindingElement(inner.parent) && inner.parent.propertyName === inner)) names.push(inner.text) })
    return names
  }
  return node.name && ts.isIdentifier(node.name) ? [node.name.text] : []
}
const bindings = (node) => {
  const clause = node.importClause
  const named = clause?.namedBindings
  return [clause?.name, ...(named ? (ts.isNamespaceImport(named) ? [named.name] : named.elements.map((el) => el.name)) : [])].filter(Boolean).map((name) => name.text)
}
/** An import with only some of its names, in the same number of lines. */
function shorten(node, keep) {
  const { importClause: clause, moduleSpecifier } = node
  const named = clause.namedBindings
  const first = clause.name && keep(clause.name.text) ? clause.name.text : ''
  const rest = !named ? '' : ts.isNamespaceImport(named) ? (keep(named.name.text) ? named.getText() : '') : named.elements.filter((el) => keep(el.name.text)).map((el) => el.getText()).join(', ')
  if (!first && !rest) return blank(node.getText())
  const list = rest && !ts.isNamespaceImport(named) ? '{ ' + rest + ' }' : rest
  return `import ${clause.isTypeOnly ? 'type ' : ''}${[first, list].filter(Boolean).join(', ')} from ${moduleSpecifier.getText()}` + blank(node.getText())
}
const cut = (text, changes) => {
  for (const [start, end, next] of changes.toSorted((a, b) => b[0] - a[0])) text = text.slice(0, start) + next + text.slice(end)
  return text
}

/** The text that draws the page and the text that brings its data. The lines stay at the same numbers. */
function separate(path, text) {
  const source = parse(path, text)
  const { statements } = source
  const names = new Set()
  const data = new Set()
  const foreign = []
  let config
  for (const node of statements) {
    if (ts.isExportDeclaration(node) && node.exportClause && ts.isNamedExports(node.exportClause)) {
      const own = node.exportClause.elements.filter((el) => dataNames.has(el.name.text))
      if (own.length) foreign.push([node, own])
      continue
    }
    if (ts.isImportDeclaration(node) || !has(node, ts.SyntaxKind.ExportKeyword)) continue
    const declared = declaredBy(node)
    if (declared.some((name) => dataNames.has(name))) {
      data.add(node)
      declared.forEach((name) => names.add(name))
    } else if (declared.includes('config')) config = node
  }
  // export { getStaticProps }, with the function in the same file.
  for (const [node, own] of foreign)
    if (!node.moduleSpecifier)
      for (const el of own) {
        const target = statements.find((item) => declaredBy(item).includes((el.propertyName ?? el.name).text))
        if (target && !el.propertyName) {
          data.add(target)
          names.add(el.name.text)
        }
      }
  const others = statements.filter((node) => !data.has(node) && node !== config)
  const owner = new Map()
  for (const node of others) if (!ts.isImportDeclaration(node)) for (const name of declaredBy(node)) owner.set(name, node)
  const reach = (roots) => {
    const seen = new Set()
    const list = [...roots]
    const kept = new Set()
    for (let node = list.pop(); node; node = list.pop()) {
      if (kept.has(node)) continue
      kept.add(node)
      for (const name of usesOf(node)) {
        seen.add(name)
        if (owner.has(name)) list.push(owner.get(name))
      }
    }
    return { seen, kept }
  }
  const isRoot = (node) => ts.isExportAssignment(node) || ts.isExportDeclaration(node) || has(node, ts.SyntaxKind.ExportKeyword)
  const effects = others.filter((node) => !ts.isImportDeclaration(node) && !isRoot(node) && !declaredBy(node).length)
  const forData = reach(data)
  const plain = reach(others.filter(isRoot))
  // Statements without a name follow what they change.
  const drawn = reach([...others.filter(isRoot), ...effects.filter((node) => ![...usesOf(node)].some((name) => forData.seen.has(name) && !plain.seen.has(name) && owner.has(name)))])
  const shared = effects.filter((node) => {
    const uses = [...usesOf(node)]
    return uses.some((name) => forData.seen.has(name)) && !uses.some((name) => owner.has(name) && !forData.kept.has(owner.get(name)))
  })
  const change = (run) => cut(text, statements.map((node) => [node, run(node)]).filter(([, next]) => next !== undefined).map(([node, next]) => [node.getStart(), node.end, next]))
  const gone = (node) => blank(node.getText())
  const without = (node, keep) => {
    const list = node.exportClause.elements.filter(keep)
    if (list.length === node.exportClause.elements.length) return
    return list.length ? `export { ${list.map((el) => el.getText()).join(', ')} }${node.moduleSpecifier ? ' from ' + node.moduleSpecifier.getText() : ''}` + gone(node) : gone(node)
  }
  const view = change((node) => {
    if (data.has(node) || node === config) return gone(node)
    if (ts.isImportDeclaration(node)) {
      // What nobody uses stays, as it was written.
      if (!node.importClause) return
      const keep = (name) => drawn.seen.has(name) || !forData.seen.has(name)
      return bindings(node).every(keep) ? undefined : shorten(node, keep)
    }
    if (ts.isExportDeclaration(node) && node.exportClause && ts.isNamedExports(node.exportClause)) return without(node, (el) => !dataNames.has(el.name.text))
    return drawn.kept.has(node) || !(forData.kept.has(node) || shared.includes(node)) ? undefined : gone(node)
  })
  const bring =
    data.size || foreign.some(([node]) => node.moduleSpecifier)
      ? change((node) => {
          if (data.has(node)) return
          if (ts.isImportDeclaration(node)) return node.importClause && bindings(node).every((name) => forData.seen.has(name)) ? undefined : node.importClause ? shorten(node, (name) => forData.seen.has(name)) : gone(node)
          if (ts.isExportDeclaration(node) && node.exportClause && ts.isNamedExports(node.exportClause)) return without(node, (el) => dataNames.has(el.name.text))
          if (shared.includes(node)) return
          if (!forData.kept.has(node)) return gone(node)
          return has(node, ts.SyntaxKind.ExportKeyword) ? node.getText().replace(/^export\s+(default\s+)?/, '') : undefined
        })
      : undefined
  for (const [node, own] of foreign) if (node.moduleSpecifier) own.forEach((el) => names.add(el.name.text))
  return { view, bring, names, ...timesOf(source), initial: /\bgetInitialProps\b/.test(view), config: config && settingsOf(config) }
}
function settingsOf(node) {
  const value = unwrap(node.declarationList?.declarations[0]?.initializer)
  const found = {}
  if (value && ts.isObjectLiteralExpression(value)) for (const prop of value.properties) if (ts.isPropertyAssignment(prop)) found[prop.name.getText()] = ts.isStringLiteralLike(prop.initializer) ? prop.initializer.text : prop.initializer.getText()
  return found
}
/** revalidate of getStaticProps() and fallback of getStaticPaths(), when they are written as values. */
function timesOf(source) {
  const times = []
  let fallback
  let unknown = false
  const inside = (node) => {
    for (let up = node.parent; up; up = up.parent) {
      if (ts.isVariableDeclaration(up) && dataNames.has(up.name.getText())) return up.name.getText()
      if (ts.isFunctionDeclaration(up) && dataNames.has(up.name?.text)) return up.name.text
    }
  }
  const fixed = new Map()
  for (const node of source.statements) if (ts.isVariableStatement(node)) for (const item of node.declarationList.declarations) if (item.initializer && numberOf(item.initializer) !== undefined) fixed.set(item.name.getText(), numberOf(item.initializer))
  walk(source, (node) => {
    const short = ts.isShorthandPropertyAssignment(node)
    if (!(ts.isPropertyAssignment(node) || short)) return
    const name = node.name.getText()
    if (name === 'revalidate' && inside(node) === 'getStaticProps') {
      const value = short ? node.name : node.initializer
      if (value.kind === ts.SyntaxKind.FalseKeyword) return
      const time = value.kind === ts.SyntaxKind.TrueKeyword ? 1 : (numberOf(value) ?? fixed.get(value.getText()))
      if (time === undefined) unknown = true
      else times.push(time)
    }
    if (name === 'fallback' && !short && inside(node) === 'getStaticPaths') fallback = node.initializer.getText().replaceAll('"', "'")
  })
  return { times, unknown, fallback }
}

/** An API route in the form of the App Router, which the rest of the conversion knows. */
function apiText(path, text) {
  const source = parse(path, text)
  const changes = []
  const free = /\bhandler\b/.test(text) ? 'apiHandler' : 'handler'
  let name
  let config
  let auth = false
  for (const node of source.statements) {
    if (ts.isExportAssignment(node)) {
      const value = unwrap(node.expression)
      auth = ts.isCallExpression(value) && /^NextAuth$/.test(value.expression.getText())
      if (ts.isIdentifier(value)) {
        name = value.text
        changes.push([node.getStart(), node.end, blank(node.getText())])
      } else {
        name = free
        changes.push([node.getStart(), node.expression.getStart(), 'const ' + name + ' = '])
      }
    } else if (ts.isFunctionDeclaration(node) && has(node, ts.SyntaxKind.DefaultKeyword)) {
      name = node.name?.text ?? free
      const start = node.modifiers.find((item) => item.kind === ts.SyntaxKind.DefaultKeyword)
      changes.push([node.modifiers[0].getStart(), start.end + 1, ''])
      if (!node.name) changes.push([node.parameters.pos - 1, node.parameters.pos - 1, ' ' + name])
    } else if (ts.isExportDeclaration(node) && node.exportClause && ts.isNamedExports(node.exportClause)) {
      const own = node.exportClause.elements.find((el) => el.name.text === 'default')
      if (!own) continue
      name = node.moduleSpecifier ? free : own.propertyName.text
      const from = own.propertyName?.text ?? 'default'
      changes.push([node.getStart(), node.end, node.moduleSpecifier ? `import { ${from} as ${name} } from ${node.moduleSpecifier.getText()}` : blank(node.getText())])
    } else if (has(node, ts.SyntaxKind.ExportKeyword) && declaredBy(node).includes('config')) {
      config = settingsOf(node)
      const edge = /edge/.test(config.runtime ?? '')
      changes.push(edge || !config.api ? [node.getStart(), node.end, blank(node.getText())] : [node.getStart(), node.getStart() + 'export '.length, ''])
    }
  }
  if (!name) return
  const edge = /edge/.test(config?.runtime ?? '')
  const end = auth
    ? `\nexport { ${name} as GET, ${name} as POST }\n`
    : edge
      ? `\nconst answer = withRequest(${name})\nexport { ${['GET', 'POST', 'PUT', 'PATCH', 'DELETE'].map((method) => 'answer as ' + method).join(', ')} }\n`
      : `\nexport const { GET, HEAD, POST, PUT, PATCH, DELETE, OPTIONS } = nodeHandlers(${name}${config?.api ? ', config' : ''})\n`
  return { text: cut(text, changes) + (config?.maxDuration ? '\nexport const maxDuration = ' + config.maxDuration : '') + end, node: !auth && !edge, edge }
}

/** The common parts that _document writes around every page. */
function documentOf(path, text) {
  const source = parse(path, text)
  const found = { head: [], around: [], review: [], scripts: [] }
  const line = (node) => source.getLineAndCharacterOfPosition(node.getStart()).line + 1
  const fixed = (node) => {
    let plain = true
    walk(node, (inner) => { if (ts.isJsxExpression(inner) && inner.expression && !ts.isStringLiteralLike(inner.expression) && ![ts.SyntaxKind.TrueKeyword, ts.SyntaxKind.FalseKeyword].includes(inner.expression.kind) && !ts.isNumericLiteral(inner.expression)) plain = false })
    return plain
  }
  const attr = (opening, name) => {
    const init = opening.attributes.properties.find((prop) => prop.name?.getText() === name)?.initializer
    const value = init && ts.isJsxExpression(init) ? init.expression : init
    return value && ts.isStringLiteralLike(value) ? value.text : undefined
  }
  const tags = (node) => node.children.filter((child) => ts.isJsxElement(child) || ts.isJsxSelfClosingElement(child) || (ts.isJsxExpression(child) && child.expression))
  walk(source, (node) => {
    if (ts.isIdentifier(node) && node.text === 'getInitialProps') found.review.push([line(node), 'estilo', 'getInitialProps de _document não é convertido. Para o CSS de uma biblioteca, use useServerInsertedHTML() de @tessurix/react/navigation.'])
    if (!ts.isJsxElement(node)) return
    const { openingElement: opening } = node
    const tag = opening.tagName.getText()
    if (/^(Html|html)$/.test(tag)) found.lang = attr(opening, 'lang')
    if (tag === 'Head')
      for (const child of tags(node)) {
        const own = ts.isJsxElement(child) ? child.openingElement : child
        const name = ts.isJsxExpression(child) ? '' : own.tagName.getText()
        const code = /^(script|Script|style)$/.test(name) && !attr(own, 'src')
        if (!fixed(child) || !name) found.review.push([line(child), 'metadados', 'Este trecho do <head> de _document não tem um valor fixo. Mova-o para o Head em src/views/_document.tsx.'])
        else if (code && name !== 'style') found.review.push([line(child), 'script', 'Script embutido de _document é bloqueado pela CSP em páginas estáticas. Mova o conteúdo para public/ e use Script com src.'])
        else {
          const address = attr(own, 'src') ?? (attr(own, 'rel') === 'stylesheet' ? attr(own, 'href') : undefined)
          if (address) found.scripts.push([name, address])
          found.head.push(child.getText())
        }
      }
    if (tag === 'body') {
      const look = opening.attributes.properties.find((prop) => prop.name?.getText() === 'className')?.initializer
      if (look && ts.isStringLiteral(look)) found.look = look.text
      else if (look) found.review.push([line(opening), 'layout', 'A classe de <body> não tem um valor fixo. Escreva-a em src/pages/_layout.server.tsx.'])
      let after = false
      for (const child of tags(node)) {
        const own = ts.isJsxElement(child) ? child.openingElement : child
        const name = ts.isJsxExpression(child) ? '' : own.tagName.getText()
        if (name === 'Main') after = true
        else if (name === 'NextScript') continue
        else if (/^[a-z]/.test(name) && name !== 'script' && fixed(child)) found.around.push([after, child.getText().replace(/\bclassName=/g, 'class=').replace(/\bhtmlFor=/g, 'for=')])
        else found.review.push([line(child), 'layout', `<${name || '{…}'}> no <body> de _document não foi convertido. Escreva-o em src/pages/_layout.server.tsx.`])
      }
    }
  })
  return found
}

/** Everything of pages/. open(key, text, name): reads a text as a file of the project. */
export function readPages(base, all, open) {
  const root = ['pages', 'src/pages'].map((path) => join(base, path)).find((path) => existsSync(path) && statSync(path).isDirectory())
  if (!root) return
  const config = configOf(base)
  const chosen = /\bpageExtensions\s*:\s*\[([^\]]*)\]/.exec(config ? readFileSync(config, 'utf8') : '')?.[1]
  const endings = (chosen ? [...chosen.matchAll(/['"]([^'"]+)['"]/g)].map(([, text]) => text) : ['tsx', 'ts', 'jsx', 'js']).toSorted((a, b) => b.length - a.length)
  const views = existsSync(join(base, 'views')) || existsSync(join(base, 'src/views')) ? 'src/next-pages' : 'src/views'
  const result = { root, views, pages: [], api: [], review: [], special: {}, languages: readLanguages(base) }
  if (result.languages?.unknown) result.review.push([slash(relative(base, config)), 0, 'configuração', 'i18n usa valores que não estão escritos no arquivo. Exporte i18n em _routes.server.ts e mova as páginas para src/pages/[locale]/.'])
  if (result.languages && !result.languages.text) result.languages = undefined
  for (const path of all) {
    const inside = slash(relative(root, path))
    if (inside.startsWith('..')) continue
    const name = slash(relative(base, path))
    const ending = endings.find((item) => inside.endsWith('.' + item))
    if (!ending) continue
    if (!/\.?(tsx?|jsx?)$/.test(ending)) {
      if (!/\.?mdx?$/.test(ending)) continue
      const route = inside.slice(0, -ending.length - 1)
      const parts = route.split('/')
      if (parts.at(-1) === 'index') parts.pop()
      if (/^export\s.*\bget(StaticProps|StaticPaths|ServerSideProps)\b/m.test(readFileSync(path, 'utf8'))) result.review.push([name, 0, 'rota', 'Um texto não busca dados. Mova a função para um módulo .server.ts e passe-a para servePage() no arquivo da página.'])
      const page = { route, address: '/' + parts.join('/'), parts, name, path, names: new Set(), times: [], file: { place: posix.join(views, route), ending: extname(path) } }
      if (['_error', '404', '500'].includes(route)) result.special[route] = page
      else result.pages.push(page)
      continue
    }
    const route = inside.slice(0, -ending.length - 1)
    const text = readFileSync(path, 'utf8')
    const parts = route.split('/')
    if (parts.at(-1) === 'index') parts.pop()
    if (route.startsWith('api/')) {
      const made = apiText(path, text)
      if (made) result.api.push({ parts, node: made.node, edge: made.edge, file: open(path, made.text, name) })
      else result.review.push([name, 0, 'rota', 'Rota de API sem exportação padrão.'])
    } else if (route === '_document') result.document = { name, path, ...documentOf(path, text) }
    else {
      const made = separate(path, text)
      const file = open(path, made.view, name)
      // It is drawn on the server and in the browser, as a component of React.
      file.client = true
      file.place = posix.join(views, route)
      const page = { ...made, route, address: '/' + parts.join('/'), parts, name, file }
      if (made.bring !== undefined) page.data = open(path + '#data', made.bring, name)
      if (['_app', '_error', '404', '500'].includes(route)) result.special[route] = page
      else result.pages.push(page)
    }
  }
  return result
}

const servers = { NextPage: 'PageComponent', NextPageContext: 'InitialContext', GetServerSidePropsContext: 'ServerSideContext', GetServerSidePropsResult: 'PropsResult', GetStaticPropsContext: 'StaticContext', GetStaticPropsResult: 'StaticResult', GetStaticPathsContext: 'StaticPathsContext', GetStaticPathsResult: 'StaticPaths', GetServerSideProps: 'GetServerSideProps', GetStaticProps: 'GetStaticProps', GetStaticPaths: 'GetStaticPaths', InferGetServerSidePropsType: 'InferGetServerSidePropsType', InferGetStaticPropsType: 'InferGetStaticPropsType', Redirect: 'Destination' }
const nodes = { NextApiRequest: 'ApiRequest', NextApiResponse: 'ApiResponse', NextApiHandler: 'ApiHandler', PageConfig: 'ApiConfig' }
const alias = (from, to) => (from === to ? to : from + ' as ' + to)
/** Lines for the addresses of the Pages Router. undefined: another address. rest: the names of "next" that are not from it. */
export function pagesImports(spec, clause, named) {
  const own = (el) => (el.propertyName ?? el.name).text
  const types = (from, table) => {
    const list = named.filter((el) => table[own(el)]).map((el) => alias(table[own(el)], el.name.text))
    return list.length ? [`import type { ${list.join(', ')} } from '${from}'`] : []
  }
  if (spec === 'next') return { lines: [...types('@tessurix/react/pages-server', servers), ...types('@tessurix/runtime/node', nodes)], rest: named.filter((el) => !servers[own(el)] && !nodes[own(el)]) }
  const name = clause?.name?.text
  if (spec === 'next/head') return { lines: name ? [`import { ${alias('Head', name)} } from '@tessurix/react/head'`] : [] }
  if (spec === 'next/error' && name) return { lines: [`import { ${alias('StatusPage', name)} } from '@tessurix/react/error'`] }
  if (spec === 'next/router') {
    const list = [...(name ? [alias('Router', name)] : []), ...named.map((el) => (/^(NextRouter|SingletonRouter)$/.test(own(el)) ? 'type ' + alias('PagesRouter', el.name.text) : el.getText()))]
    return { lines: list.length ? [`import { ${list.join(', ')} } from '@tessurix/react/router'`] : [] }
  }
  if (spec === 'next/app')
    return { lines: [...(name ? [`import { ${alias('App', name)} } from '@tessurix/react/pages'`] : []), ...types('@tessurix/react/pages', { AppProps: 'AppProps' }), ...types('@tessurix/react/pages-server', { AppContext: 'AppContext', AppInitialProps: 'AppInitialProps', AppType: 'AppType' })] }
}
