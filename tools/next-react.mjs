// Rules of migrate-next for what only React draws in a server component: compound components such as <Dialog>, asChild, forwardRef and tags in a variable.
// They change the text of the Next.js files before the conversion: a part of a page becomes a component of React in its own file.
import { dirname, extname, basename, join } from 'node:path'
import { clientComponent, ts, walk } from './next-source.mjs'

const isFunction = (node) => ts.isFunctionDeclaration(node) || ts.isArrowFunction(node) || ts.isFunctionExpression(node) || ts.isMethodDeclaration(node)
const isElement = (node) => ts.isJsxElement(node) || ts.isJsxSelfClosingElement(node)
const openingOf = (node) => (ts.isJsxElement(node) ? node.openingElement : node)
const plain = (node) => (ts.isAsExpression(node) || ts.isSatisfiesExpression(node) || ts.isParenthesizedExpression(node) ? plain(node.expression) : node)
const hasJsx = (node) => some(node, (item) => isElement(item) || ts.isJsxFragment(item))
function some(node, test) {
  let found = false
  walk(node, (item) => {
    if (!found && test(item)) found = true
  })
  return found
}
/** Identifiers that read a value or a type, and not the name of a property. */
function namesIn(node) {
  const found = []
  walk(node, (item) => {
    if (!ts.isIdentifier(item)) return
    const up = item.parent
    if ((ts.isPropertyAccessExpression(up) || ts.isPropertyAssignment(up) || ts.isPropertySignature(up) || ts.isMethodDeclaration(up)) && up.name === item) return
    if (ts.isJsxAttribute(up) || (ts.isBindingElement(up) && up.propertyName === item) || (ts.isQualifiedName(up) && up.right === item)) return
    if ((ts.isJsxOpeningLikeElement(up) || ts.isJsxClosingElement(up)) && up.tagName === item && /^[a-z]/.test(item.text)) return
    found.push(item)
  })
  return found
}
/** Names that a declaration gives. */
const boundIn = (name) => (ts.isIdentifier(name) ? [name.text] : name.elements.flatMap((item) => (item.name ? boundIn(item.name) : [])))
/** Text of a type, also of one that the file declares. */
function typeText(file, type) {
  const own = file.source.statements.find((node) => (ts.isInterfaceDeclaration(node) || ts.isTypeAliasDeclaration(node)) && node.name.text === type.getText())
  return (own ?? type).getText()
}
const modifiers = (node, kind) => !!node.modifiers?.some((item) => item.kind === kind)
const plainCall = /^(cn|clsx|cx|twMerge|cva|\w+Variants)$/
const serverSpec = /^(server-only|next\/(headers|server|cache)|next-intl\/server|node:.+|fs|path|crypto|child_process)(\/.+)?$/
const browserSpec = /^(next\/(script|form|dynamic)|next-auth\/react)$/
const reactValues = /^(forwardRef|cloneElement|Children|isValidElement|createElement|useId|memo)$/

/**
 * files, open: of readProject(). folders: where the packages may be. onlyTypes(item): the import has only types.
 * Returns what could not be done, for the report.
 */
export function keepReact({ files, routes, open, folders, onlyTypes }) {
  const notes = []
  const isRoute = (file) => routes.some((route) => route.file === file)
  const reached = new Set()
  const reach = (file) => {
    if (!file || file.client || file.actions || reached.has(file)) return
    reached.add(file)
    for (const item of file.imports) if (!onlyTypes(item)) reach(item.file)
  }
  for (const { file } of routes) reach(file)
  const views = () => [...reached].filter((file) => file.tsx && !file.client && !file.elements && !file.react)

  /** Name in the file -> where it comes from. */
  const importsOf = (file) => {
    const found = new Map()
    for (const item of file.imports) {
      const clause = item.node.importClause
      if (!clause) continue
      const add = (name, original, type) => found.set(name, { item, original, type: type || !!clause.isTypeOnly })
      if (clause.name) add(clause.name.text, 'default')
      const names = clause.namedBindings
      if (names && ts.isNamespaceImport(names)) add(names.name.text, '*')
      else for (const el of names?.elements ?? []) add(el.name.text, (el.propertyName ?? el.name).text, el.isTypeOnly)
    }
    return found
  }
  const isPackage = ({ item }) => !item.file && !item.target && !item.spec.startsWith('.') && !/^(react|next)(\/|$)/.test(item.spec)
  const serverFiles = new Map()
  /** The file, or one that it imports, needs the server. */
  function onServer(file) {
    if (!serverFiles.has(file)) {
      serverFiles.set(file, false)
      const waits = some(file.source, (node) => ts.isAwaitExpression(node) || (isFunction(node) && modifiers(node, ts.SyntaxKind.AsyncKeyword) && hasJsx(node)))
      serverFiles.set(file, !file.client && !file.actions && (waits || file.imports.some((item) => !onlyTypes(item) && (serverSpec.test(item.spec) || (item.file && onServer(item.file))))))
    }
    return serverFiles.get(file)
  }
  const inBrowser = (found, tag) => {
    if (!found) return false
    const { item, original } = found
    if (item.file) return item.file.client ? !item.file.still : holdsBrowser(item.file)
    if (browserSpec.test(item.spec)) return true
    return isPackage(found) && !!(original === '*' ? clientComponent(folders, item.spec, tag.split('.')[1] ?? '*') : clientComponent(folders, item.spec, original, tag.split('.')[1]))
  }
  const holding = new Map()
  /** A component inside it runs in the browser. */
  function holdsBrowser(file) {
    if (!holding.has(file)) {
      holding.set(file, false)
      const names = importsOf(file)
      holding.set(file, some(file.source, (node) => ts.isJsxOpeningLikeElement(node) && inBrowser(names.get(node.tagName.getText().split('.')[0]), node.tagName.getText())))
    }
    return holding.get(file)
  }

  // ---- components that only React draws the same way
  for (const file of views()) {
    if (isRoute(file) || onServer(file)) continue
    const names = importsOf(file)
    const isReact = (name) => names.get(name)?.item.spec === 'react'
    const needs = some(file.source, (node) => {
      // <div {...props} /> with the names of React in props, such as className. The ones that take className out convert by themselves.
      if (ts.isParameter(node) && node.type && /\b(ComponentProps\w*|\w*HTMLAttributes|HTMLProps)\b/.test(typeText(file, node.type))) {
        const bound = ts.isObjectBindingPattern(node.name) ? node.name.elements : []
        const rest = ts.isIdentifier(node.name) ? node.name.text : bound.find((item) => item.dotDotDotToken)?.name.getText()
        if (rest && !bound.some((item) => (item.propertyName ?? item.name).getText() === 'className') && some(node.parent, (item) => ts.isJsxSpreadAttribute(item) && item.expression.getText() === rest && /^[a-z]/.test(item.parent.parent.tagName.getText()))) return true
      }
      if (ts.isIdentifier(node) && isReact(node.text) && !ts.isImportSpecifier(node.parent)) {
        const { original } = names.get(node.text)
        const member = ts.isPropertyAccessExpression(node.parent) && node.parent.expression === node ? node.parent.name.text : undefined
        return reactValues.test(original === '*' || original === 'default' ? member : original)
      }
      // const Comp = asChild ? Slot : 'button', and { as: Comp = 'div' }
      if (!(ts.isVariableDeclaration(node) || ts.isBindingElement(node)) || !ts.isIdentifier(node.name) || !/^[A-Z]/.test(node.name.text) || !node.initializer) return false
      const name = node.name.text
      return some(node.initializer, ts.isStringLiteralLike) && some(file.source, (item) => ts.isJsxOpeningLikeElement(item) && item.tagName.getText() === name)
    })
    if (!needs) continue
    file.client = true
    if (!holdsBrowser(file)) file.still = true
  }

  // ---- parts of the other ones
  for (const file of views()) while (take(file));
  return notes

  function take(file) {
    const { source, text } = file
    const names = importsOf(file)
    const topLevel = new Map()
    for (const node of source.statements) {
      if (ts.isVariableStatement(node)) for (const item of node.declarationList.declarations) for (const name of boundIn(item.name)) topLevel.set(name, node)
      else if ((ts.isFunctionDeclaration(node) || ts.isInterfaceDeclaration(node) || ts.isTypeAliasDeclaration(node)) && node.name) topLevel.set(node.name.text, node)
    }
    const sourceOf = (tag) => names.get(tag.split('.')[0])
    const isReact = (tag) => {
      const found = sourceOf(tag)
      return !!found && (found.item.file?.client || isPackage(found))
    }
    const attributes = (node) => openingOf(node).attributes.properties.filter(ts.isJsxAttribute)
    const childrenOf = (node) => (ts.isJsxElement(node) ? node.children.filter((child) => !ts.isJsxText(child) || child.text.trim()) : [])
    const isTag = (node) => ts.isJsxOpeningLikeElement(node.parent) || ts.isJsxClosingElement(node.parent)
    const fromBrowser = (found) => !!found && !found.type && (found.item.file ? !!found.item.file.client : /^next\/(link|image|form)$/.test(found.item.spec))
    /** React has to see these elements, and not their HTML. */
    const needed = (node) => {
      const tag = openingOf(node).tagName.getText()
      if (!isReact(tag)) return false
      for (const prop of attributes(node)) {
        const name = prop.name.getText()
        const value = prop.initializer && ts.isJsxExpression(prop.initializer) ? prop.initializer.expression : undefined
        if (name === 'asChild' && value?.kind !== ts.SyntaxKind.FalseKeyword && childrenOf(node).some(isElement)) return true
        if (name === 'render' && value && hasJsx(value)) return true
        if (value && !isElement(value) && some(value, (item) => isFunction(item) && hasJsx(item))) return true
        // <Trans components={{ b: <strong /> }} />
        if (value && ts.isObjectLiteralExpression(value) && value.properties.some((item) => ts.isPropertyAssignment(item) && hasJsx(item.initializer))) return true
        // theme={theme} of a "use client" file, and component={Link}: the browser has them, and no text of the page could take them.
        if (value && namesIn(value).some((item) => !isTag(item) && fromBrowser(names.get(item.text)))) return true
        if (value && drawers(value, tag)) return true
      }
      // <SignInButton><button /></SignInButton> gives onClick to the element inside it.
      if (sourceOf(tag).item.spec === '@clerk/nextjs' && /Button$/.test(sourceOf(tag).original) && childrenOf(node).some(isElement)) return true
      // <Trans>Read the <b>text</b></Trans> takes the text of its elements.
      if (/^(next-i18next|react-i18next)(\/|$)/.test(sourceOf(tag).item.spec) && sourceOf(tag).original === 'Trans' && childrenOf(node).length) return true
      // <Alert.Root> of import { Alert }.
      if (tag.includes('.') && sourceOf(tag).original !== '*') return true
      // <Dialog><DialogTrigger /></Dialog>
      const own = sourceOf(tag)
      const place = own.item.target ?? own.item.spec
      return inBrowser(own, tag) && childrenOf(node).some((child) => some(child, (item) => {
        if (!ts.isJsxOpeningLikeElement(item)) return false
        const inside = item.tagName.getText()
        const other = sourceOf(inside)
        return !!other && (other.item.target ?? other.item.spec) === place && inBrowser(other, inside)
      }))
    }
    /** components={components}: an object of this file, or of another one, with functions that draw. */
    const drawers = (value, tag) => {
      if (!ts.isIdentifier(value) || /^next-mdx-remote(\/|$)/.test(sourceOf(tag).item.spec)) return false
      const found = names.get(value.text)
      const list = found ? (found.item.file && !found.type && !found.item.file.client ? found.item.file.source.statements : []) : [topLevel.get(value.text)]
      const name = found && found.original !== 'default' ? found.original : value.text
      return list.some((node) => node && ts.isVariableStatement(node) && node.declarationList.declarations.some((item) => item.name.getText() === name && item.initializer && ts.isObjectLiteralExpression(plain(item.initializer)) && some(item.initializer, (part) => isFunction(part) && hasJsx(part))))
    }
    const made = []
    const failed = []
    const lineOf = (node) => {
      const row = source.getLineAndCharacterOfPosition(node.getStart(source)).line
      return (file.places?.[row] ?? row) + 1
    }
    /** A component that waits for data, or reads something of the server. The part receives it already drawn. */
    const asked = new Set()
    const fromServer = (name) => {
      const found = names.get(name)
      if (found) return !found.type && (serverSpec.test(found.item.spec) || (!!found.item.file && onServer(found.item.file)))
      const node = topLevel.get(name)
      if (!node || asked.has(name) || ts.isInterfaceDeclaration(node) || ts.isTypeAliasDeclaration(node)) return false
      asked.add(name)
      const result = some(node, (item) => ts.isAwaitExpression(item) || (isFunction(item) && modifiers(item, ts.SyntaxKind.AsyncKeyword))) || namesIn(node).some((item) => item.text !== name && fromServer(item.text))
      asked.delete(name)
      return result
    }
    const visit = (node) => {
      if (isElement(node) && needed(node)) {
        const part = partOf(node)
        if (part) return void made.push(part)
        if (attributes(node).some((prop) => prop.name.getText() === 'asChild')) {
          failed.push({ file: file.name, line: lineOf(node), kind: 'componente', text: `<${openingOf(node).tagName.getText()} asChild> precisa receber o elemento do React. Mova esta parte para um componente do cliente.` })
        }
      }
      ts.forEachChild(node, visit)
    }
    visit(source)
    if (!made.length) return void notes.push(...failed)
    write()
    // What stayed in the file may have other parts, such as the content that a dialog receives from the server.
    return true

    /** The names of the function around the element, from the closest one. */
    function localsOf(node) {
      const found = new Map()
      const add = (name, from) => found.has(name) || found.set(name, from)
      for (let at = node.parent; at && at !== source; at = at.parent) {
        if (isFunction(at)) for (const param of at.parameters) for (const name of boundIn(param.name)) add(name, param)
        if (ts.isBlock(at)) for (const line of at.statements) {
          if (ts.isVariableStatement(line)) for (const item of line.declarationList.declarations) for (const name of boundIn(item.name)) add(name, item)
          else if (ts.isFunctionDeclaration(line) && line.name) add(line.name.text, line)
        }
        if ((ts.isForOfStatement(at) || ts.isForStatement(at)) && at.initializer && ts.isVariableDeclarationList(at.initializer)) for (const item of at.initializer.declarations) for (const name of boundIn(item.name)) add(name, item)
      }
      return found
    }
    /** The fields of each item that a callback reads. null: it shows the item itself, such as a text. undefined: it may read others. */
    function fieldsOf(callback) {
      if (!callback || !isFunction(callback) || !callback.parameters[0] || callback.parameters[2]) return
      const { name } = callback.parameters[0]
      if (ts.isObjectBindingPattern(name)) return name.elements.every((item) => !item.dotDotDotToken) ? [...new Set(name.elements.map((item) => (item.propertyName ?? item.name).getText()))] : undefined
      if (!ts.isIdentifier(name)) return
      const fields = new Set()
      let fine = true
      let shown = false
      for (const item of namesIn(callback.body)) {
        if (item.text !== name.text) continue
        if (ts.isPropertyAccessExpression(item.parent) && item.parent.expression === item && !item.parent.questionDotToken) fields.add(item.parent.name.text)
        else if (ts.isJsxExpression(item.parent)) shown = true
        else fine = false
      }
      // The value itself, such as a text, has methods and not fields.
      if (some(callback.body, (item) => ts.isCallExpression(item) && ts.isPropertyAccessExpression(item.expression) && item.expression.expression.getText() === name.text)) fine = false
      return !fine ? undefined : shown ? null : fields.size ? [...fields] : undefined
    }
    function partOf(root) {
      const locals = localsOf(root)
      const own = new Set()
      walk(root, (node) => {
        if (isFunction(node)) for (const param of node.parameters) for (const name of boundIn(param.name)) own.add(name)
        if (ts.isVariableDeclaration(node)) for (const name of boundIn(node.name)) own.add(name)
      })
      const outside = (node) => namesIn(node).filter((item) => !own.has(item.text))
      const props = new Map() // name -> { value, type }
      const swaps = []
      const used = new Set()
      const lines = new Set()
      const whole = new Set()
      let kept
      let fine = true
      const typeAt = (node) => {
        const up = node.parent
        if (ts.isJsxExpression(up) && !ts.isJsxAttribute(up.parent)) return 'ReactNode'
        if (!ts.isJsxExpression(up)) return 'any'
        const tag = up.parent.parent.parent.tagName.getText()
        const attribute = up.parent.name.getText()
        if (attribute === 'key') return 'Key'
        return /^[a-z][^.]*$/.test(tag) ? `ComponentProps<'${tag}'>['${attribute}']` : `ComponentProps<typeof ${tag}>['${attribute}']`
      }
      const prop = (wanted, value, type) => {
        let name = wanted.replace(/-(\w)/g, (_, letter) => letter.toUpperCase()).replace(/^(key|ref|children|class|style)$/, (word) => word + 'Value')
        const base = name
        // The same element in two places is drawn twice.
        for (let n = 2; (props.has(name) && (props.get(name).value !== value || value.includes('<'))) || own.has(name) || names.has(name) || topLevel.has(name) || (locals.has(name) && name !== value); n++) name = base + n
        const known = props.get(name)
        props.set(name, { value, type: known && known.type !== type ? 'any' : type })
        return name
      }
      /** The server reads the value before it draws, so the conditions around it go along: user && <p>{user.name}</p>. */
      const guarded = (node, value) => {
        const tests = []
        for (let at = node; at !== root; at = at.parent) {
          const up = at.parent
          const test = ts.isConditionalExpression(up) && at !== up.condition ? up.condition : ts.isBinaryExpression(up) && up.operatorToken.kind === ts.SyntaxKind.AmpersandAmpersandToken && at === up.right ? up.left : undefined
          if (test && !hasJsx(test) && !namesIn(test).some((item) => own.has(item.text))) tests.unshift(at === up.whenFalse ? `!(${test.getText(source)})` : ts.isBinaryExpression(test) || ts.isConditionalExpression(test) ? `(${test.getText(source)})` : test.getText(source))
        }
        return tests.length ? `${tests.join(' && ')} ? ${value} : undefined` : value
      }
      /** The expression becomes a property of the part. */
      const give = (node, wanted, value, type) => {
        let text = guarded(node, value)
        // The part reads a list only where there is one.
        if (text !== value && type === 'any[]') text = `(${text}) as any[]`
        swaps.push([node, prop(wanted, text, text === value || /^(ReactNode|any\[\].*)$/.test(type) ? type : 'any')])
      }
      /** What a name outside of the element needs in the new file. */
      const bring = (item, depth = 0) => {
        const name = item.text
        const found = names.get(name)
        if (found) {
          used.add(name)
          if (!found.type && found.item.file && !found.item.file.client && !found.item.file.actions && onServer(found.item.file)) fine = false
          if (!found.type && serverSpec.test(found.item.spec)) fine = false
          return
        }
        const node = topLevel.get(name)
        if (!node || lines.has(node)) return
        const constant = ts.isVariableStatement(node) ? node.declarationList.flags & ts.NodeFlags.Const : !modifiers(node, ts.SyntaxKind.AsyncKeyword)
        if (!constant || depth > 20 || modifiers(node, ts.SyntaxKind.DefaultKeyword) || some(node, ts.isAwaitExpression)) return void (fine = false)
        lines.add(node)
        const inside = new Set()
        walk(node, (item) => {
          if (isFunction(item)) for (const param of item.parameters) for (const name of boundIn(param.name)) inside.add(name)
          if (ts.isVariableDeclaration(item)) for (const name of boundIn(item.name)) inside.add(name)
        })
        for (const item of namesIn(node)) if (!inside.has(item.text)) bring(item, depth + 1)
      }
      const calls = (node) => some(node, (item) => ts.isAwaitExpression(item) || ts.isNewExpression(item) || (ts.isCallExpression(item) && !plainCall.test(item.expression.getText())))
      const read = (node) => {
        if (!fine) return
        if (ts.isAwaitExpression(node) || (isFunction(node) && modifiers(node, ts.SyntaxKind.AsyncKeyword))) return void (fine = false)
        if (isElement(node) && node !== root && !namesIn(node).some((item) => own.has(item.text))) {
          const tag = openingOf(node).tagName.getText()
          if (/^[A-Z]\w*$/.test(tag) && fromServer(tag)) return give(node, tag[0].toLowerCase() + tag.slice(1), node.getText(source), 'ReactNode')
        }
        if (ts.isJsxExpression(node) && node.expression) {
          const { expression } = node
          const attribute = ts.isJsxAttribute(node.parent)
          if (!attribute && ts.isIdentifier(expression) && expression.text === 'children' && locals.has('children') && !own.has('children')) {
            if (kept) fine = false
            kept = 'children'
            return
          }
          // {props.children}
          if (!attribute && /^\w+\.children$/.test(expression.getText()) && locals.has(expression.expression.getText()) && !own.has(expression.expression.getText())) {
            if (kept) fine = false
            kept = expression.getText()
            swaps.push([expression, 'children'])
            return
          }
          const simple = !hasJsx(expression) && !some(expression, isFunction) && !namesIn(expression).some((item) => own.has(item.text))
          const local = outside(expression).some((item) => locals.has(item.text))
          // The server has the result, so its code does not go to the browser.
          if (simple && (calls(expression) || (local && !ts.isIdentifier(expression)))) {
            if (outside(expression).some((item) => topLevel.has(item.text) && hasJsx(topLevel.get(item.text)))) return void (fine = false)
            return give(expression, attribute ? node.parent.name.getText() : 'text', expression.getText(source), typeAt(expression))
          }
          if (simple && local) {
            const from = locals.get(expression.text)
            // Elements of the layout, such as the ones of @modal.
            if ((from.initializer && hasJsx(from.initializer)) || (ts.isParameter(from) && !attribute && isRoute(file) && routes.some((route) => route.file === file && route.kind === 'layout'))) return void (fine = false)
            prop(expression.text, expression.text, typeAt(expression))
            return
          }
        }
        // Only the fields that the part reads leave the server.
        if (ts.isPropertyAccessExpression(node) && !hasJsx(node) && !some(node, ts.isCallExpression) && !(ts.isCallExpression(node.parent) && node.parent.expression === node)) {
          const first = /^\w+/.exec(node.getText())?.[0]
          if (first && locals.has(first) && !own.has(first)) return give(node, node.name.text, node.getText(source), 'any')
        }
        if (ts.isCallExpression(node) && ts.isPropertyAccessExpression(node.expression) && node.expression.name.text === 'map') {
          const list = node.expression.expression
          const first = /^\w+/.exec(list.getText())?.[0]
          if (first && locals.has(first) && !own.has(first) && !some(list, (item) => ts.isCallExpression(item) || isFunction(item))) {
            const fields = fieldsOf(node.arguments[0])
            if (fields === undefined) whole.add(list.getText(source))
            give(list, ts.isPropertyAccessExpression(list) ? list.name.text : list.text, list.getText(source) + (fields ? `${node.expression.questionDotToken ? '?.' : '.'}map(({ ${fields.join(', ')} }) => ({ ${fields.join(', ')} }))` : ''), node.expression.questionDotToken ? 'any[] | undefined' : 'any[]')
            return node.arguments.forEach(read)
          }
        }
        if (ts.isIdentifier(node)) {
          if (!outside(node.parent).includes(node)) return
          if (!locals.has(node.text)) return bring(node)
          const up = node.parent
          if ((ts.isCallExpression(up) && up.expression === node) || ts.isJsxOpeningLikeElement(up) || ts.isTypeNode(up) || node.text === 'children') return void (fine = false)
          // item && <p>…</p> and item ? … : …: only whether there is one.
          if ((ts.isConditionalExpression(up) && up.condition === node) || (ts.isBinaryExpression(up) && up.operatorToken.kind === ts.SyntaxKind.AmpersandAmpersandToken && up.left === node)) return give(node, node.text, node.text + ' && true', 'any')
          whole.add(node.text)
          return void prop(node.text, node.text, 'any')
        }
        ts.forEachChild(node, read)
      }
      read(root)
      if (!fine) return
      const browser = some(root, (node) => ts.isJsxOpeningLikeElement(node) && inBrowser(sourceOf(node.tagName.getText()), node.tagName.getText())) || [...lines].some((line) => some(line, (node) => ts.isJsxOpeningLikeElement(node) && inBrowser(sourceOf(node.tagName.getText()), node.tagName.getText())))
      // A function cannot go to the browser.
      if (browser && [...props.values()].some(({ value }) => locals.get(value) && isFunction(locals.get(value).initializer ?? locals.get(value)))) return
      if (browser && whole.size)
        notes.push({ file: file.name, line: lineOf(root), kind: 'segurança', text: `Esta parte virou um componente do navegador, que recebe ${[...whole].join(', ')} por inteiro. Passe só os campos que ela mostra.` })
      return { root, props, swaps, used, lines, kept, browser }
    }
    function write() {
      const folder = dirname(file.path)
      const stem = basename(file.path, extname(file.path))
      const main = source.statements.find((node) => ts.isFunctionDeclaration(node) && modifiers(node, ts.SyntaxKind.DefaultKeyword))?.name?.text ?? stem.replace(/(^|[^A-Za-z\d]+)([A-Za-z\d])/g, (_, __, letter) => letter.toUpperCase()).replace(/[^\w]/g, '')
      const edits = []
      const added = []
      const taken = new Set([...names.keys(), ...topLevel.keys()])
      for (const { root, props, swaps, used, lines, kept, browser } of made) {
        const tag = openingOf(root).tagName.getText().replace(/\W/g, '')
        const base = main.replace(/^[a-z]/, (letter) => letter.toUpperCase()) + tag[0].toUpperCase() + tag.slice(1)
        let name = base
        const kebab = () => name.replace(/([a-z\d])([A-Z])/g, '$1-$2').toLowerCase()
        for (let n = 2; taken.has(name) || files.has(join(folder, kebab() + '.tsx')); n++) name = base + n
        taken.add(name)
        let inner = ''
        let at = root.getStart(source)
        for (const [node, prop] of swaps.sort((a, b) => a[0].pos - b[0].pos)) {
          inner += text.slice(at, node.getStart(source)) + (isElement(node) && (ts.isJsxElement(node.parent) || ts.isJsxFragment(node.parent)) ? `{${prop}}` : prop)
          at = node.end
        }
        inner += text.slice(at, root.end)
        const line = text.lastIndexOf('\n', root.getStart(source) - 1) + 1
        const indent = /^[ \t]*/.exec(text.slice(line))[0]
        inner = inner.replaceAll('\n' + indent, '\n    ')
        const list = [...props]
        const types = list.map(([key, { type }]) => `${key}: ${type}`)
        if (kept) types.push('children?: ReactNode')
        const keys = [...list.map(([key]) => key), ...(kept ? ['children'] : [])]
        const wanted = ['ComponentProps', 'Key', 'ReactNode'].filter((type) => types.some((item) => new RegExp('\\b' + type + '\\b').test(item)) && names.get(type)?.item.spec !== 'react')
        for (const { type } of props.values()) {
          const part = /typeof (\w+)/.exec(type)?.[1]
          if (part) used.add(part)
        }
        const start = lineOf(root) - 1
        const head = [
          ...(browser ? ["'use client'", ''] : []),
          ...importText([...used]),
          ...(wanted.length ? [`import type { ${wanted.join(', ')} } from 'react'`] : []),
          '',
          ...[...lines].sort((a, b) => a.pos - b.pos).flatMap((node) => [node.getText(source).replace(/^export\s+/, ''), '']),
          `export function ${name}(${keys.length ? `{ ${keys.join(', ')} }: { ${types.join('; ')} }` : ''}) {`,
          '  return (',
        ]
        const code = [...head, '    ' + inner, '  )', '}', ''].join('\n')
        const path = join(folder, kebab() + '.tsx')
        const child = open(path, code)
        child.from = { name: file.name, line: start - head.join('\n').split('\n').length }
        child.client = true
        if (!browser) child.still = true
        const values = list.map(([key, { value }]) => ` ${key}={${value}}`).join('')
        edits.push([root.getStart(source), root.end, kept ? `<${name}${values}>{${kept}}</${name}>` : `<${name}${values} />`])
        added.push(`import { ${name} } from './${kebab()}'`)
      }
      const first = source.statements.find(ts.isImportDeclaration)?.getStart(source) ?? 0
      edits.push([first, first, added.join('\n') + '\n'])
      const kinds = new Set(made.flatMap(({ used }) => [...used]))
      const moved = new Set(made.flatMap(({ lines }) => [...lines]))
      edits.push(...unused(edits, kinds, moved))
      edits.sort((a, b) => a[0] - b[0] || a[1] - b[1])
      const places = []
      let next = ''
      let at = 0
      const copy = (from, to, own) => {
        const part = own ?? text.slice(from, to)
        const first = source.getLineAndCharacterOfPosition(from).line
        for (const [i] of [...part.matchAll(/\n/g)].entries()) places.push(first + (own === undefined ? i + 1 : 0))
        next += part
      }
      places.push(0)
      for (const [from, to, own] of edits) {
        if (from < at) continue
        copy(at, from)
        copy(from, to, own)
        // The rest of the line is in the place where the part ended.
        at = to
      }
      copy(at, text.length)
      files.delete(file.path)
      const { name, promoted } = file
      Object.assign(file, open(file.path, next, name), { promoted, places: places.map((row) => file.places?.[row] ?? row) })
      files.set(file.path, file)
    }
    /** Imports of the new file, with the names that it uses. */
    function importText(used) {
      return file.imports.flatMap(({ node, spec }) => {
        const clause = node.importClause
        if (!clause) return []
        const first = clause.name && used.includes(clause.name.text) ? clause.name.text : undefined
        const bindings = clause.namedBindings
        const whole = bindings && ts.isNamespaceImport(bindings) && used.includes(bindings.name.text) ? '* as ' + bindings.name.text : undefined
        const some = bindings && ts.isNamedImports(bindings) ? bindings.elements.filter((el) => used.includes(el.name.text)).map((el) => el.getText(source)) : []
        const parts = [first, whole, some.length ? `{ ${some.join(', ')} }` : undefined].filter(Boolean)
        return parts.length ? [`import ${clause.isTypeOnly ? 'type ' : ''}${parts.join(', ')} from '${spec}'`] : []
      })
    }
    /** What only the parts that left were using. */
    function unused(done, kinds, moved) {
      const gone = (node) => done.some(([from, to]) => node.getStart(source) >= from && node.end <= to)
      const added = done.flatMap(([, , own]) => (own.startsWith('<') ? namesIn(ts.createSourceFile('a.tsx', own, ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX)).map((item) => item.text) : []))
      const dropped = new Set()
      const cut = new Set()
      const refers = (name, declaration) =>
        added.includes(name) || namesIn(source).some((item) => item.text === name && !gone(item) && !(declaration.pos <= item.pos && item.end <= declaration.end) && ![...cut].some((node) => node.pos <= item.pos && item.end <= node.end) && !some2(item))
      const some2 = (item) => {
        for (let up = item.parent; up; up = up.parent) if (ts.isImportDeclaration(up)) return true
        return false
      }
      for (let size = -1; size !== cut.size; ) {
        size = cut.size
        for (const node of moved) {
          const given = ts.isVariableStatement(node) ? node.declarationList.declarations.flatMap((item) => boundIn(item.name)) : [node.name.text]
          if (!modifiers(node, ts.SyntaxKind.ExportKeyword) && !given.some((name) => refers(name, node))) cut.add(node)
        }
      }
      const result = [...cut].map((node) => [node.getStart(source), node.end, ''])
      for (const node of cut) for (const item of namesIn(node)) if (names.has(item.text)) kinds.add(item.text)
      for (const name of kinds) if (names.has(name) && !refers(name, names.get(name).item.node)) dropped.add(name)
      for (const { node, spec } of file.imports) {
        const clause = node.importClause
        if (!clause) continue
        const bindings = clause.namedBindings
        const all = [clause.name?.text, ...(bindings ? (ts.isNamespaceImport(bindings) ? [bindings.name.text] : bindings.elements.map((el) => el.name.text)) : [])].filter(Boolean)
        if (!all.some((name) => dropped.has(name))) continue
        const [line = ''] = importText(all.filter((name) => !dropped.has(name))).filter((line) => line.endsWith(` from '${spec}'`) )
        let end = node.end
        if (!line) while (/[ \t;\r]/.test(text[end] ?? '')) end++
        if (!line && text[end] === '\n') end++
        result.push([node.getStart(source), Math.min(end, Math.max(node.end, end)), line])
      }
      return result
    }
  }
}
