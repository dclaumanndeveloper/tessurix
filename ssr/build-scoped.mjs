// <style jsx>: CSS that belongs to one component, written beside it. The browser receives only classes and one style sheet.
import { createHash } from 'node:crypto'
import { realpathSync } from 'node:fs'
import { isAbsolute, join, relative } from 'node:path'
import ts from './build-typescript.mjs'

const hash = (text) => createHash('sha256').update(text).digest('hex').slice(0, 10)
const mark = /__txjsx(\d+)__/g
const holder = (i) => '__txjsx' + i + '__'
const tagModule = /^(styled-jsx\/css|@tessurix\/runtime)$/
const plain = (node) => (node && (ts.isParenthesizedExpression(node) || ts.isAsExpression(node) || ts.isSatisfiesExpression(node) || ts.isNonNullExpression(node)) ? plain(node.expression) : node)

// ---- CSS
/** The place after a text in quotes, a comment or a pair of parentheses that starts here. */
function skip(css, at) {
  const sign = css[at]
  if (sign === '\\') return at + 2
  if (sign === '"' || sign === "'") {
    for (let i = at + 1; i < css.length; i++) {
      if (css[i] === '\\') i++
      else if (css[i] === sign) return i + 1
    }
    return css.length
  }
  if (sign === '(' || sign === '[') {
    const end = sign === '(' ? ')' : ']'
    let i = at + 1
    while (i < css.length && css[i] !== end) i = skip(css, i)
    return i + 1
  }
  return at + 1
}
/** The CSS as a list: { before, body } of a rule, { text } of a line, and { toggle } of a value that may be whole lines. */
function parse(css) {
  const text = css.replace(/("(?:[^"\\]|\\.)*"|'(?:[^'\\]|\\.)*')|\/\*.*?\*\//gs, (_, quoted) => quoted ?? ' ')
  let at = 0
  const list = (inside) => {
    const items = []
    let start = at
    const line = () => {
      const own = text.slice(start, at).trim()
      if (own) items.push({ text: own })
    }
    while (at < text.length) {
      if (!text.slice(start, at).trim()) {
        const found = /^__txjsx(\d+)__\s*(?=[;}]|$|[\w-]+\s*:|__txjsx|[.#&*:@[]|\w[^;{}]*\{)/.exec(text.slice(at))
        if (found) {
          items.push({ toggle: +found[1] })
          start = at += found[0].length
          continue
        }
      }
      const sign = text[at]
      if (sign === ';') {
        line()
        start = ++at
      } else if (sign === '}') {
        line()
        at++
        if (!inside) throw Error('Unexpected } in the CSS')
        return items
      } else if (sign === '{') {
        const before = text.slice(start, at).trim()
        at++
        items.push({ before, body: list(true) })
        start = at
      } else at = skip(text, at)
    }
    if (inside) throw Error('A } is missing in the CSS')
    line()
    return items
  }
  return list(false)
}
/** Splits by the commas that are outside of parentheses. */
function byComma(text) {
  const parts = []
  let start = 0
  for (let at = 0; at < text.length; ) {
    if (text[at] === ',') {
      parts.push(text.slice(start, at))
      start = ++at
    } else at = skip(text, at)
  }
  return [...parts, text.slice(start)].map((part) => part.trim()).filter(Boolean)
}
/** The parts of a selector between its spaces and signs: { sign, text }. Those of :global() come with global: true. */
function compounds(selector) {
  const parts = []
  let sign = ''
  let text = ''
  const end = () => {
    if (text) parts.push({ sign, text })
    text = ''
  }
  for (let at = 0; at < selector.length; ) {
    const found = /^(\s*[>+~]\s*|\s+)/.exec(selector.slice(at))
    if (found) {
      end()
      sign = (parts.length || found[0].trim()) && (found[0].trim() || ' ')
      at += found[0].length
    } else if (!text && selector.startsWith(':global(', at)) {
      const close = skip(selector, at + 7)
      const inner = selector.slice(at + 8, close - 1).trim()
      at = close
      const rest = /^[^\s>+~]*/.exec(selector.slice(at))[0]
      at += rest.length
      parts.push({ sign, text: inner + open(rest), global: true })
    } else {
      const next = skip(selector, at)
      text += selector.slice(at, next)
      at = next
    }
  }
  end()
  return parts
}
/** p:global(.on) is p.on */
const open = (text) => text.replace(/:global\(((?:[^()]|\([^()]*\))*)\)/g, '$1')
/** Before the first pseudo-class or pseudo-element. */
function withClass(text, added) {
  let at = 0
  while (at < text.length && text[at] !== ':') at = skip(text, at)
  return text.slice(0, at) + added + text.slice(at)
}
/** Only while something with this mark is in the page. The weight of the selector stays the same. */
const present = (name) => ':where(:root:has([data-tx-jsx~="' + name + '"]),:root:has([data-tx-jsx~="' + name + '"]) *)'

/** choices: what each value may be, as [{ when, css }], or undefined when only the browser knows. */
function scope(css, { name, global, choices, nested = false }) {
  const scoped = !global
  const vars = []
  const toggles = new Map()
  let marked = false
  const early = []
  const toggle = (when) => {
    if (!toggles.has(when)) toggles.set(when, name + '-' + toggles.size)
    return toggles.get(when)
  }
  const tree = parse(css)
  const frames = new Set()
  const collect = (items) => {
    for (const { before, body } of items) {
      const own = /^@(?:-\w+-)?keyframes\s+["']?([^\s"']+)/.exec(before ?? '')?.[1]
      if (own && scoped && !own.startsWith('-global-')) frames.add(own)
      if (body) collect(body)
    }
  }
  collect(tree)
  const selector = (text, inside, extra) =>
    byComma(text)
      .map((one) => {
        const parts = compounds(one)
        const own = scoped ? parts.filter((part) => !part.global && !/^&/.test(part.text) && !(part.text === ':root')) : []
        const last = own.at(-1)
        for (const part of own) part.text = withClass(open(part.text), '.' + name + (part === last ? extra.map((item) => ':where(.' + item + ')').join('') : ''))
        if (!own.length && !inside && parts.length) {
          marked = true
          parts[0].text = withClass(open(parts[0].text), present(name) + extra.map(present).join(''))
        } else if (!own.length && extra.length) parts[0].text = withClass(open(parts[0].text), extra.map(present).join(''))
        return parts.map((part) => part.sign + open(part.text)).join('')
      })
      .join(',')
  /** Whether a part of this component is above the selector, so the variables of the component reach it. */
  const reaches = (text) => scoped && byComma(text).every((one) => compounds(one).some((part) => !part.global && part.text !== ':root'))
  const fail = (text) => {
    throw Error('<style jsx' + (global ? ' global' : '') + '>: ' + text)
  }
  const rename = (line) => (frames.size && /^(-\w+-)?animation(-name)?\s*:/.test(line) ? line.replace(/[\w-]+/g, (word, at) => (at && frames.has(word) ? word + '-' + name : word)) : line)
  /** The lines of a rule, and what comes after it: the same rule while a condition is true. */
  const lines = (items, before, inside, extra) => {
    const parts = [[]]
    const put = (text, more) => {
      if (!more) parts.at(-1).push(text)
      else parts.push({ more, text }, [])
    }
    for (const item of items) {
      if (item.toggle !== undefined) {
        for (const { when, css } of choices(item.toggle) ?? fail('a value that takes the place of whole lines needs its options in the same expression, such as $' + '{on ? "color: red;" : ""}'))
          if (css.trim()) parts.push({ more: toggle(when), items: parse(css) }, [])
        continue
      }
      if (item.body) {
        parts.at(-1).push({ nested: item })
        continue
      }
      const line = rename(item.text)
      const ids = [...line.matchAll(mark)].map((found) => +found[1])
      if (!ids.length) {
        put(line + ';')
        continue
      }
      const split = /^([\w-]+)\s*:\s*(.*?)\s*(!important)?$/s.exec(line)
      if (!split || split[1].includes('__txjsx')) fail('a value cannot be the name of a property: ' + shown(line))
      const [, property, value, important = ''] = split
      if (reaches(before) || inside) {
        const known = vars.indexOf(value)
        const at = known < 0 ? vars.push(value) - 1 : known
        put(property + ':var(--' + name + '-' + at + ')' + important + ';')
        continue
      }
      const options = ids.length === 1 && choices(ids[0])
      if (!options) fail('the browser only knows this value later: ' + shown(line) + '. Write its options in the expression, such as $' + '{dark ? "black" : "white"}, or use a variable of CSS.')
      for (const { when, css } of options) put(property + ':' + value.replace(mark, () => css) + important + ';', toggle(when))
    }
    let result = ''
    for (const part of parts) {
      if (Array.isArray(part)) {
        const own = part.map((one) => (one.nested ? rule(one.nested, before, true, []) : one)).join('')
        if (own) result += head(before, inside, extra) + '{' + own + '}'
      } else result += part.items ? lines(part.items, before, inside, [...extra, part.more]) : head(before, inside, [...extra, part.more]) + '{' + part.text + '}'
    }
    return result
  }
  const head = (before, inside, extra) => (before === '&' && !extra.length ? '&' : selector(before, inside, extra))
  const rule = ({ before, body }, parent, inside, extra) => {
    if (before.includes('__txjsx')) fail('a value that changes cannot be in a selector or in a condition: ' + shown(before) + '. Use a constant, or a class.')
    const kind = /^@([\w-]+)/.exec(before)?.[1]
    if (!kind) return lines(body, before, inside, extra)
    if (/keyframes$/.test(kind)) {
      const title = before.replace(/(keyframes\s+["']?)([^\s"']+)/, (_, start, own) => start + (own.startsWith('-global-') ? own.slice(8) : frames.has(own) ? own + '-' + name : own))
      return title + '{' + body.map((step) => step.before + '{' + step.body.map(({ text }) => (text?.includes('__txjsx') ? fail('a value that changes cannot be in @keyframes: ' + shown(text) + '. Use a variable of CSS.') : text + ';')).join('') + '}').join('') + '}'
    }
    if (/^(media|supports|container|layer|scope|starting-style|document)$/.test(kind)) {
      const plainLines = parent && body.some((item) => item.text || item.toggle !== undefined)
      return before + '{' + (plainLines ? lines(body, '&', true, extra) : all(body, parent, inside, extra)) + '}'
    }
    return before + '{' + body.map((item) => (item.text ? item.text + ';' : rule(item, parent, inside, extra))).join('') + '}'
  }
  const all = (items, parent, inside, extra) =>
    items
      .map((item) => {
        if (item.toggle !== undefined)
          return (choices(item.toggle) ?? fail('a value that takes the place of whole rules needs its options in the same expression, such as $' + '{on ? "p { color: red }" : ""}'))
            .map(({ when, css }) => (css.trim() ? all(parse(css), parent, inside, [...extra, toggle(when)]) : ''))
            .join('')
        if (item.body) return rule(item, parent, inside, extra)
        if (/^@(import|charset|namespace)\b/.test(item.text)) {
          early.push(item.text + ';')
          return ''
        }
        if (item.text[0] === '@') return item.text + ';'
        return fail('a line without its rule: ' + shown(item.text))
      })
      .join('')
  const result = all(tree, undefined, nested, [])
  return { css: result, early, vars, toggles: [...toggles], marked }
}
const shown = (text) => text.replace(mark, '$' + '{…}').replace(/\s+/g, ' ').slice(0, 80)

// ---- the code
const attributeOf = (opening, name) => opening.attributes.properties.find((item) => ts.isJsxAttribute(item) && item.name.getText() === name)
const openingOf = (node) => (ts.isJsxElement(node) ? node.openingElement : node)
const isStyle = (node) => (ts.isJsxElement(node) || ts.isJsxSelfClosingElement(node)) && openingOf(node).tagName.getText() === 'style' && !!attributeOf(openingOf(node), 'jsx')
const isView = (node) => ts.isJsxElement(node) || ts.isJsxSelfClosingElement(node) || ts.isJsxFragment(node)
const parsed = (place, text) => ts.createSourceFile(place, text, ts.ScriptTarget.Latest, true, place.endsWith('x') ? ts.ScriptKind.TSX : ts.ScriptKind.TS)
const boundIn = (name) => (ts.isIdentifier(name) ? [name.text] : name.elements.flatMap((item) => (item.name ? boundIn(item.name) : [])))
/** A function or a block around this place has its own value with the name. */
function local(node, name) {
  for (let at = node.parent; at && !ts.isSourceFile(at); at = at.parent) {
    if (ts.isFunctionLike(at) && at.parameters.some((item) => boundIn(item.name).includes(name))) return true
    if (ts.isBlock(at)) for (const line of at.statements) {
      if (ts.isVariableStatement(line) && line.declarationList.declarations.some((item) => boundIn(item.name).includes(name))) return true
      if (ts.isFunctionDeclaration(line) && line.name?.text === name) return true
    }
  }
  return false
}
export const usesScoped = (text) => /<style\b[^>]*\bjsx\b|\bstyled-jsx\/css\b|\bcss(\.(global|resolve))?`/.test(text)

/**
 * The text with classes in the place of <style jsx>, and its CSS. Without one: undefined. The lines keep their places.
 * load(spec, place): { place, text } of a file that this one imports, or undefined for a package.
 */
export function scopedStyles(text, place, load = () => undefined) {
  if (!usesScoped(text)) return
  const source = parsed(place, text)
  const react = /@jsxImportSource\s+(?!@tessurix)\S/.test(text)
  const className = react ? 'className' : 'class'
  const later = !react && !/\.server\.tsx$/.test(place)
  const files = new Map([[place, source]])
  const edits = []
  const change = (start, end, value) => edits.push({ start, end, value, order: edits.length })
  const linesOf = (node) => '\n'.repeat(node.getText().split('\n').length - 1)
  const sheets = []
  const early = []
  const helpers = new Set()
  const problem = (node, error) => Error(place + ':' + (source.getLineAndCharacterOfPosition(node.getStart()).line + 1) + ' ' + error.message, { cause: error })

  /** The constant of a file with this name: { node, file }. */
  function constant(name, file, depth = 0) {
    if (depth > 20) return
    for (const line of file.statements) {
      if (ts.isVariableStatement(line) && line.declarationList.flags & ts.NodeFlags.Const)
        for (const item of line.declarationList.declarations) if (ts.isIdentifier(item.name) && item.name.text === name && item.initializer) return { node: plain(item.initializer), file }
      if (ts.isExportAssignment(line) && name === 'default') return value(line.expression, file, depth + 1)
      const spec = line.moduleSpecifier?.text
      if (ts.isExportDeclaration(line)) {
        const found = line.exportClause && ts.isNamedExports(line.exportClause) ? line.exportClause.elements.find((item) => item.name.text === name) : undefined
        if (found) return spec ? other(spec, (found.propertyName ?? found.name).text, file, depth + 1) : constant((found.propertyName ?? found.name).text, file, depth + 1)
        const all = spec && !line.exportClause && other(spec, name, file, depth + 1)
        if (all) return all
      }
      if (!ts.isImportDeclaration(line) || !line.importClause) continue
      const { name: main, namedBindings } = line.importClause
      if (main?.text === name) return other(spec, 'default', file, depth + 1)
      if (namedBindings && ts.isNamedImports(namedBindings)) {
        const found = namedBindings.elements.find((item) => item.name.text === name)
        if (found) return other(spec, (found.propertyName ?? found.name).text, file, depth + 1)
      }
    }
  }
  function other(spec, name, file, depth) {
    const found = load(spec, file.fileName)
    if (!found) return
    if (!files.has(found.place)) files.set(found.place, parsed(found.place, found.text))
    return constant(name, files.get(found.place), depth)
  }
  /** What an expression points to, when the code never changes it. */
  function value(expression, file, depth = 0) {
    const node = plain(expression)
    if (depth > 20) return
    if (ts.isIdentifier(node)) return local(node, node.text) ? undefined : constant(node.text, file, depth + 1)
    if (ts.isPropertyAccessExpression(node) || ts.isElementAccessExpression(node)) {
      const from = value(node.expression, file, depth + 1)
      const key = ts.isPropertyAccessExpression(node) ? node.name.text : textOf(node.argumentExpression, file, depth + 1)
      if (!from || key === undefined) return
      if (ts.isArrayLiteralExpression(from.node)) return from.node.elements[key] && value(from.node.elements[key], from.file, depth + 1)
      if (!ts.isObjectLiteralExpression(from.node)) return
      const item = from.node.properties.find((one) => one.name && (ts.isStringLiteralLike(one.name) || ts.isNumericLiteral(one.name) || ts.isIdentifier(one.name)) && one.name.text === String(key))
      if (item && ts.isPropertyAssignment(item)) return value(item.initializer, from.file, depth + 1)
      return item && ts.isShorthandPropertyAssignment(item) ? constant(item.name.text, from.file, depth + 1) : undefined
    }
    return { node, file }
  }
  /** The text or the number of an expression, when the build knows it. */
  function textOf(expression, file, depth = 0) {
    const found = value(expression, file, depth)
    if (!found) return
    const { node } = found
    if (ts.isStringLiteralLike(node)) return node.text
    if (ts.isNumericLiteral(node)) return Number(node.text)
    if (ts.isPrefixUnaryExpression(node) && node.operator === ts.SyntaxKind.MinusToken) {
      const own = textOf(node.operand, found.file, depth + 1)
      return typeof own === 'number' ? -own : undefined
    }
    if (ts.isTemplateExpression(node)) {
      let result = node.head.text
      for (const { expression: part, literal } of node.templateSpans) {
        const own = textOf(part, found.file, depth + 1)
        if (own === undefined) return
        result += own + literal.text
      }
      return result
    }
    if (ts.isBinaryExpression(node)) {
      const [a, b] = [textOf(node.left, found.file, depth + 1), textOf(node.right, found.file, depth + 1)]
      if (a === undefined || b === undefined) return
      const sign = node.operatorToken.kind
      if (sign === ts.SyntaxKind.PlusToken) return a + b
      if (typeof a !== 'number' || typeof b !== 'number') return
      return sign === ts.SyntaxKind.MinusToken ? a - b : sign === ts.SyntaxKind.AsteriskToken ? a * b : sign === ts.SyntaxKind.SlashToken ? a / b : undefined
    }
  }
  /** Each text that the expression may be, with its condition. */
  function options(expression, when = []) {
    const node = plain(expression)
    const known = textOf(node, source)
    const join = () => when.join(' && ') || 'true'
    if (known !== undefined) return [{ when: join(), css: String(known) }]
    if (ts.isConditionalExpression(node)) {
      const test = '(' + node.condition.getText() + ')'
      const [yes, no] = [options(node.whenTrue, [...when, test]), options(node.whenFalse, [...when, '!' + test])]
      return yes && no && [...yes, ...no]
    }
    if (ts.isBinaryExpression(node) && node.operatorToken.kind === ts.SyntaxKind.AmpersandAmpersandToken) return options(node.right, [...when, '(' + node.left.getText() + ')'])
    if (['null', 'undefined', 'false'].includes(node.getText())) return []
  }
  /** The CSS of a template, with a mark in the place of each value that changes. */
  function sheetOf(node, file) {
    const template = ts.isTaggedTemplateExpression(node) ? node.template : node
    if (ts.isStringLiteralLike(template)) return { css: template.text, values: [] }
    if (!ts.isTemplateExpression(template)) return
    const values = []
    let css = template.head.text
    for (const { expression, literal } of template.templateSpans) {
      const known = textOf(expression, file)
      css += (known ?? holder(values.push(expression) - 1)) + literal.text
    }
    if (values.length && file !== source) throw Error('the CSS of another file can only use constants')
    return { css, values }
  }
  const tagOf = (node) => {
    if (!ts.isTaggedTemplateExpression(node)) return
    const { tag } = node
    const name = ts.isIdentifier(tag) ? tag : ts.isPropertyAccessExpression(tag) && ts.isIdentifier(tag.expression) ? tag.expression : undefined
    const file = node.getSourceFile()
    const from = name && file.statements.find((line) => ts.isImportDeclaration(line) && tagModule.test(line.moduleSpecifier.text) && line.importClause && (line.importClause.name?.text === name.text || (line.importClause.namedBindings && ts.isNamedImports(line.importClause.namedBindings) && line.importClause.namedBindings.elements.some((item) => item.name.text === name.text && (item.propertyName ?? item.name).text === 'css'))))
    return from && (name === tag ? 'css' : tag.name.text)
  }
  /** Adds the CSS to the page. Returns how the code uses it. */
  function publish({ css, values }, global) {
    const name = 'jsx-' + hash((global ? 'global ' : '') + css + '\0' + values.map((item) => item.getText()).join('\0'))
    const result = scope(css, { name, global, choices: (i) => options(values[i]) })
    sheets.push(result.css)
    early.push(...result.early)
    const variable = (template) => '`' + template.split(mark).map((part, i) => (i % 2 ? '${' + values[part].getText() + '}' : part.replace(/[`\\$]/g, '\\$&'))).join('') + '`'
    return {
      name,
      vars: result.vars.map((template, i) => JSON.stringify('--' + name + '-' + i) + ': ' + variable(template)),
      toggles: result.toggles.map(([when, own]) => '(' + when + ' ? ' + JSON.stringify(' ' + own) + " : '')"),
      marked: result.marked || global,
    }
  }
  const expressionOf = (parts, toggles) => [JSON.stringify(parts.join(' ')), ...toggles].join(' + ')

  function component(root, styles) {
    const own = { css: '', values: [] }
    const used = []
    for (const style of styles) {
      try {
        const inner = ts.isJsxElement(style) ? style.children.filter((child) => !ts.isJsxText(child) || child.text.trim()) : []
        const expression = inner.length === 1 && ts.isJsxExpression(inner[0]) ? plain(inner[0].expression) : undefined
        if (!expression) throw Error('<style jsx> needs one text inside {``}')
        const found = ts.isIdentifier(expression) || ts.isPropertyAccessExpression(expression) ? value(expression, source) : { node: expression, file: source }
        const sheet = found && sheetOf(found.node, found.file)
        if (!sheet) throw Error('<style jsx> needs a text, or a constant made with css``')
        const flag = attributeOf(openingOf(style), 'global')
        const global = (!!flag && flag.initializer?.getText() !== '{false}') || tagOf(found.node) === 'global'
        // The styles of one component are one sheet, in the order of the code.
        if (global || found.node !== expression) used.push({ ...publish(sheet, global), global })
        else {
          own.css += '\n' + sheet.css.replace(mark, (_, i) => holder(+i + own.values.length))
          own.values.push(...sheet.values)
        }
      } catch (error) {
        throw problem(style, error)
      }
    }
    if (own.css) {
      try {
        used.push({ ...publish(own, false), global: false })
      } catch (error) {
        throw problem(styles[0], error)
      }
    }
    const mine = used.filter((item) => !item.global)
    const classes = mine.length ? expressionOf(mine.map((item) => item.name), mine.flatMap((item) => item.toggles)) : undefined
    const changing = mine.some((item) => item.toggles.length)
    const vars = mine.flatMap((item) => item.vars)
    const marks = used.filter((item) => item.marked)
    const markText = marks.length ? expressionOf(marks.map((item) => item.name), marks.flatMap((item) => item.toggles)) : undefined
    const live = (code) => {
      if (!later) return code
      helpers.add('computed')
      return '_txComputed(() => ' + code + ')'
    }
    const markValue = markText && '{' + (marks.some((item) => item.toggles.length) ? live(markText) : markText) + '}'
    let marked = !markText
    // The mark goes in the element that has the styles. Without one, it needs its own.
    const top = isView(root) && !ts.isJsxFragment(root) && !isStyle(root) && /^[a-z][^.]*$/.test(openingOf(root).tagName.getText()) ? openingOf(root) : undefined
    const first = styles.find((style) => marks.length && (style === root || !top))
    for (const style of styles) {
      let put = ''
      if (style === first) {
        put = react ? '<template data-tx-jsx=' + markValue + '></template>' : '<span hidden data-tx-jsx=' + markValue + '></span>'
        marked = true
      } else if (!ts.isJsxElement(style.parent) && !ts.isJsxFragment(style.parent)) put = 'null'
      change(style.getStart(), style.end, put + linesOf(style))
    }
    const element = (opening, outer) => {
      const name = opening.tagName.getText()
      const own = /^[a-z][^.]*$/.test(name) || (/^[A-Z]\w*$/.test(name) && local(opening, name))
      const added = []
      if (own && classes) {
        const style = outer && vars.length ? '{ ' + vars.join(', ') + ' }' : undefined
        const given = attributeOf(opening, 'className') ?? attributeOf(opening, 'class')
        const spreads = opening.attributes.properties.filter(ts.isJsxSpreadAttribute)
        const wrap = (node, start, end = ')') => {
          change(node.getStart(), node.getStart(), start)
          change(node.end, node.end, end)
        }
        const mineNow = changing ? live(classes) : classes
        if (!given) added.push(className + '={' + mineNow + '}')
        else if (given.initializer) {
          const inner = ts.isJsxExpression(given.initializer) ? given.initializer.expression : given.initializer
          if (inner && ts.isStringLiteralLike(inner) && !changing) change(given.initializer.getStart(), given.initializer.end, '{' + JSON.stringify(mine.map((item) => item.name).join(' ') + ' ' + inner.text) + '}' + linesOf(given.initializer))
          else if (inner) {
            helpers.add('class')
            wrap(inner, (inner === given.initializer ? '{' : '') + '_txClass(' + (changing && later ? '() => ' : '') + classes + ', ', ')' + (inner === given.initializer ? '}' : ''))
          }
        }
        if (style) {
          const known = attributeOf(opening, 'style')
          const inner = known?.initializer && (ts.isJsxExpression(known.initializer) ? known.initializer.expression : known.initializer)
          helpers.add('style')
          const start = '_txStyle(' + (later ? '() => (' + style + ')' : style)
          if (inner) wrap(inner, (inner === known.initializer ? '{' : '') + start + ', ', ')' + (inner === known.initializer ? '}' : ''))
          else added.push('style={' + start + ')}')
        }
        for (const { expression } of spreads) {
          helpers.add('props')
          helpers.add('class')
          if (style) helpers.add('style')
          wrap(expression, '_txProps(', ', ' + (changing && later ? '() => ' : '') + classes + (style ? ', ' + (later ? '() => (' + style + ')' : style) : '') + ')')
        }
      }
      if (opening === top && !marked) added.push('data-tx-jsx=' + markValue)
      if (added.length) change((opening.typeArguments?.end ?? opening.tagName.end - 1) + 1, (opening.typeArguments?.end ?? opening.tagName.end - 1) + 1, ' ' + added.join(' '))
      return own
    }
    const visit = (node, outer) => {
      if (isStyle(node)) {
        // A global one does not depend on the elements around it, so a condition may have it.
        if (!styles.includes(node) && attributeOf(openingOf(node), 'global')) return component(node, [node])
        if (!styles.includes(node)) throw problem(node, Error('<style jsx> must be directly inside the first element of the component'))
        return
      }
      if (ts.isJsxElement(node) || ts.isJsxSelfClosingElement(node)) {
        const opening = openingOf(node)
        const own = element(opening, outer)
        for (const item of opening.attributes.properties) visit(item, true)
        // Another component may draw its children in another place.
        if (ts.isJsxElement(node)) for (const child of node.children) visit(child, !own)
        return
      }
      ts.forEachChild(node, (child) => visit(child, outer))
    }
    visit(root, true)
  }
  const look = (node) => {
    if (isView(node)) {
      const styles = isStyle(node) ? [node] : ts.isJsxSelfClosingElement(node) ? [] : node.children.filter(isStyle)
      if (styles.length) return component(node, styles)
    }
    const kind = tagOf(node)
    if (kind) {
      if (kind !== 'resolve') return change(node.getStart(), node.end, '({})' + linesOf(node))
      try {
        const { name, vars, toggles, marked } = publish(sheetOf(node, source), false)
        if (vars.length || marked) throw Error('css.resolve`` only takes constants, and selectors of its own elements')
        return change(node.getStart(), node.end, '({ className: ' + expressionOf([name], toggles) + ', styles: null })' + linesOf(node))
      } catch (error) {
        throw problem(node, error)
      }
    }
    ts.forEachChild(node, look)
  }
  look(source)
  if (!edits.length) return
  for (const line of source.statements) if (ts.isImportDeclaration(line) && line.moduleSpecifier.text === 'styled-jsx/css') change(line.getStart(), line.end, linesOf(line))
  edits.sort((a, b) => a.start - b.start || a.end - b.end || a.order - b.order)
  let result = ''
  let at = 0
  for (const { start, end, value } of edits) {
    result += text.slice(at, start) + value
    at = end
  }
  result += text.slice(at)
  return { text: result + helperText(helpers, react, later, className), css: sheets.filter(Boolean), early }
}
/** Functions that join what the component already gives to its elements. */
function helperText(used, react, later, name) {
  if (!used.size) return ''
  const reactive = later && (used.has('class') || used.has('style') || used.has('computed'))
  const parts = []
  if (reactive) parts.push("import { computed as _txComputed, styleText as _txText } from '@tessurix/runtime'")
  // Each part may be a value, a function that reads signals, a signal or what bind() gave.
  if (reactive && (used.has('class') || used.has('style')))
    parts.push(
      'function _txJoin(parts: any[], join: (now: any[]) => string): any { ' +
        "const from = parts.map((part) => (typeof part === 'function' ? _txComputed(part) : part)); " +
        "const changes = (part: any) => typeof part?.subscribe === 'function'; " +
        'if (!from.some(changes)) return join(from); ' +
        'return { subscribe(render: (text: string) => void) { const now = [...from]; let ready = false; ' +
        'const stops = from.map((part, i) => changes(part) && part.subscribe((next: any) => { now[i] = next; if (ready) render(join(now)) })); ' +
        'ready = true; render(join(now)); return () => { for (const stop of stops) if (stop) stop() } } } }',
    )
  if (used.has('class'))
    parts.push(
      reactive
        ? "function _txClass(own: any, value: any): any { return _txJoin([own, value], ([own, value]) => own + (value ? ' ' + value : '')) }"
        : "function _txClass(own: any, value: any): any { return value ? own + ' ' + value : own }",
    )
  if (used.has('style'))
    parts.push(
      react
        ? 'function _txStyle(own: any, value?: any): any { return { ...own, ...value } }'
        : reactive
          ? "function _txStyle(own: any, value?: any): any { return _txJoin([own, value], (all) => all.map(_txText).filter(Boolean).join(';')) }"
          : "function _txStyle(own: any, value?: any): any { return typeof value === 'string' ? Object.entries(own).map((pair) => pair.join(':') + ';').join('') + value : { ...own, ...value } }",
    )
  if (used.has('props')) {
    const names = name === 'class' ? ['class', 'className'] : ['className']
    parts.push(
      'function _txProps(props: any, own: any, style?: any): any { const result = { ...props }; ' +
        names.map((key) => 'if (props?.' + key + ' != null) result.' + key + ' = _txClass(own, props.' + key + '); ').join('') +
        (used.has('style') ? 'if (style && props?.style != null) result.style = _txStyle(style, props.style); ' : '') +
        'return result }',
    )
  }
  return '\n' + parts.join('\n') + '\n'
}
/** The file that an import of the project names. paths: the aliases of tsconfig.json. */
export const loader = (options, root, read) => (spec, place) => {
  const { resolvedModule: found } = ts.resolveModuleName(spec, join(root, place), options, ts.sys)
  if (!found || found.isExternalLibraryImport || !/\.[jt]sx?$/.test(found.resolvedFileName)) return
  // On Windows TypeScript answers with "/", and one of the two may have the short name of a folder.
  const outside = (path) => path.startsWith('..') || isAbsolute(path)
  let own = relative(root, found.resolvedFileName)
  if (outside(own)) own = relative(realpathSync.native(root), realpathSync.native(found.resolvedFileName))
  if (outside(own)) return
  own = own.replaceAll('\\', '/')
  return { place: own, text: read(found.resolvedFileName) }
}
export { scope as scopeCss }
