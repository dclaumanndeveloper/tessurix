// The text version of an e-mail: HTML becomes text with the lines, lists, links and tables that a person would write.
/** An element of the HTML, for the formatters of the project. */
export interface HtmlElement {
  type: 'tag'
  name: string
  attribs: Record<string, string>
  children: HtmlNode[]
  parent: HtmlElement | null
}
export interface HtmlText {
  type: 'text'
  data: string
  parent: HtmlElement | null
}
export type HtmlNode = HtmlElement | HtmlText
export interface FormatOptions {
  leadingLineBreaks?: number
  trailingLineBreaks?: number
  /** Comes before the address of links and images: https://exemplo.com */
  baseUrl?: string | null
  linkBrackets?: [string, string] | false
  pathRewrite?: (path: string, metadata: unknown, element: HtmlElement) => string
  hideLinkHrefIfSameAsText?: boolean
  ignoreHref?: boolean
  noAnchorUrl?: boolean
  itemPrefix?: string
  uppercase?: boolean
  length?: number | undefined
  trimEmptyLines?: boolean
  uppercaseHeaderCells?: boolean
  maxColumnWidth?: number
  colSpacing?: number
  rowSpacing?: number
  string?: string
  prefix?: string
  suffix?: string
  [name: string]: unknown
}
export interface SelectorDefinition {
  /** Tag, .class, #id and [attribute="value"], together or one inside another. */
  selector: string
  format?: string
  options?: FormatOptions
}
export type Walk = (nodes: readonly HtmlNode[], builder: TextBuilder) => void
export type Formatter = (element: HtmlElement, walk: Walk, builder: TextBuilder, options: FormatOptions) => void
export interface PlainTextOptions {
  /** Longest line. By default the lines are not broken. */
  wordwrap?: number | false | null
  selectors?: SelectorDefinition[]
  formatters?: Record<string, Formatter>
  baseElements?: { selectors?: string[]; orderBy?: 'selectors' | 'occurrence'; returnDomByDefault?: boolean }
  encodeCharacters?: Record<string, string | false> | ((text: string) => string)
  longWordSplit?: { forceWrapOnLimit?: boolean; wrapCharacters?: string[] }
  preserveNewlines?: boolean
  whitespaceCharacters?: string
}

const letters =
  'nbsp iexcl cent pound curren yen brvbar sect uml copy ordf laquo not shy reg macr deg plusmn sup2 sup3 acute micro para middot cedil sup1 ordm raquo frac14 frac12 frac34 iquest Agrave Aacute Acirc Atilde Auml Aring AElig Ccedil Egrave Eacute Ecirc Euml Igrave Iacute Icirc Iuml ETH Ntilde Ograve Oacute Ocirc Otilde Ouml times Oslash Ugrave Uacute Ucirc Uuml Yacute THORN szlig agrave aacute acirc atilde auml aring aelig ccedil egrave eacute ecirc euml igrave iacute icirc iuml eth ntilde ograve oacute ocirc otilde ouml divide oslash ugrave uacute ucirc uuml yacute thorn yuml'
const names: Record<string, string> = {
  amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", hellip: '…', mdash: '—', ndash: '–', lsquo: '‘', rsquo: '’', sbquo: '‚', ldquo: '“', rdquo: '”', bdquo: '„',
  bull: '•', euro: '€', trade: '™', larr: '←', uarr: '↑', rarr: '→', darr: '↓', harr: '↔', ensp: '\u2002', emsp: '\u2003', thinsp: '\u2009', zwnj: '\u200c', zwj: '\u200d',
  lsaquo: '‹', rsaquo: '›', permil: '‰', minus: '−', ne: '≠', le: '≤', ge: '≥', infin: '∞', asymp: '≈', check: '✓', hearts: '♥', star: '☆', starf: '★', dagger: '†', prime: '′', Prime: '″',
}
letters.split(' ').forEach((name, i) => {
  names[name] = String.fromCharCode(160 + i)
})
/** &amp; &#39; &#x27; and the names that texts use. */
export function decodeEntities(text: string): string {
  if (!text.includes('&')) return text
  return text.replace(/&(?:#(\d+)|#[xX]([\da-fA-F]+)|(\w+));?/g, (all, decimal: string | undefined, hex: string | undefined, name: string | undefined) => {
    if (name) return names[name] ?? all
    const code = decimal ? Number(decimal) : Number.parseInt(hex ?? '', 16)
    return code > 0 && code <= 0x10ffff ? String.fromCodePoint(code) : '\ufffd'
  })
}

const voids = new Set('area base br col embed hr img input link meta param source track wbr'.split(' '))
/** What a new element closes, as in <li>one<li>two. */
const closes: Record<string, RegExp> = { li: /^li$/, td: /^t[dh]$/, th: /^t[dh]$/, tr: /^t[drh]$/, option: /^option$/, dt: /^d[td]$/, dd: /^d[td]$/ }
const block = /^(address|article|aside|blockquote|div|dl|fieldset|footer|form|h[1-6]|header|hr|main|nav|ol|p|pre|section|table|ul)$/
/** The elements of an HTML. Comments, and what has no text, stay out. */
export function parseHtml(html: string): HtmlNode[] {
  const root: HtmlElement = { type: 'tag', name: '', attribs: {}, children: [], parent: null }
  let at = root
  const text = (data: string) => {
    if (data) at.children.push({ type: 'text', data: decodeEntities(data), parent: at === root ? null : at })
  }
  const pattern = /<!--[\s\S]*?(?:-->|$)|<[!?][^>]*>|<\/([a-zA-Z][^\s/>]*)[^>]*>|<([a-zA-Z][^\s/>]*)((?:[^>"']|"[^"]*"|'[^']*')*)>/g
  let end = 0
  for (let match = pattern.exec(html); match; match = pattern.exec(html)) {
    text(html.slice(end, match.index))
    end = pattern.lastIndex
    const closing = match[1]?.toLowerCase()
    if (closing) {
      let found: HtmlElement | null = at
      while (found && found.name !== closing) found = found.parent
      if (found) at = found.parent ?? root
      continue
    }
    const name = match[2]?.toLowerCase()
    if (!name) continue
    if (closes[name]?.test(at.name) || (at.name === 'p' && block.test(name))) at = at.parent ?? root
    const attribs: Record<string, string> = {}
    for (const [, key = '', double, single, bare] of (match[3] ?? '').matchAll(/([^\s=/"'>]+)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'>]+)))?/g)) attribs[key.toLowerCase()] ??= decodeEntities(double ?? single ?? bare ?? '')
    const element: HtmlElement = { type: 'tag', name, attribs, children: [], parent: at }
    at.children.push(element)
    if (/^(script|style|textarea|title)$/.test(name)) {
      const close = new RegExp('</' + name + '\\s*>', 'gi')
      close.lastIndex = end
      const last = close.exec(html)
      const inside = html.slice(end, last?.index ?? html.length)
      // What is inside of a script or a style is not a text.
      if (/^t/.test(name) && inside) element.children.push({ type: 'text', data: decodeEntities(inside), parent: element })
      end = pattern.lastIndex = last ? close.lastIndex : html.length
    } else if (!voids.has(name)) at = element
  }
  text(html.slice(end))
  for (const node of root.children) node.parent = null
  return root.children
}

type Test = (element: HtmlElement) => boolean
/** Whether an element is the one of the selector, and which one wins when two are. */
function selectorOf(selector: string): { test: Test; weight: number } {
  let weight = 0
  const one = (part: string): Test => {
    const tests: Test[] = []
    const rest = part.replace(/\[\s*([\w-]+)\s*(?:([~^$*|]?)=\s*(?:"([^"]*)"|'([^']*)'|([^\]\s]+))\s*)?\]|([.#]?)([\w-]+)|\*/g, (all, name?: string, kind?: string, double?: string, single?: string, bare?: string, mark?: string, word?: string) => {
      const value = double ?? single ?? bare
      if (name) {
        weight += 100
        tests.push(({ attribs }) => {
          const has = attribs[name.toLowerCase()]
          if (has === undefined || value === undefined) return has !== undefined
          if (kind === '^') return has.startsWith(value)
          if (kind === '$') return has.endsWith(value)
          if (kind === '*') return has.includes(value)
          if (kind === '~') return has.split(/\s+/).includes(value)
          return has === value || (kind === '|' && has.startsWith(value + '-'))
        })
      } else if (word) {
        weight += mark === '#' ? 10_000 : mark ? 100 : 1
        tests.push(mark === '#' ? ({ attribs }) => attribs.id === word : mark ? ({ attribs }) => (attribs.class ?? '').split(/\s+/).includes(word) : (element) => element.name === word.toLowerCase())
      }
      return all && ''
    })
    if (rest.trim()) throw Error('This selector is not supported in the text of an e-mail: ' + selector)
    return (element) => tests.every((test) => test(element))
  }
  const parts = selector.trim().replace(/\s*>\s*/g, ' > ').split(/\s+(?![^[]*\])/)
  let test = one(parts.pop() ?? '*')
  // From the inside to the outside: the last part is the element itself.
  let chain: { test: Test; child: boolean }[] = []
  while (parts.length) {
    const child = parts.at(-1) === '>'
    if (child) parts.pop()
    chain = [...chain, { test: one(parts.pop() ?? '*'), child }]
  }
  if (chain.length) {
    const last = test
    const around = (element: HtmlElement, i: number): boolean => {
      const step = chain[i]
      if (!step) return true
      for (let at = element.parent; at; at = at.parent) {
        if (step.test(at) && around(at, i + 1)) return true
        if (step.child) return false
      }
      return false
    }
    test = (element) => last(element) && around(element, 0)
  }
  return { test, weight }
}

interface Settings {
  wordwrap: number | false | null
  whitespace: string
  preserveNewlines: boolean
  split: { forceWrapOnLimit?: boolean; wrapCharacters?: string[] }
  encode: ((text: string) => string) | undefined
}
/** The words of the lines that are still open. */
class Lines {
  lines: string[][] = []
  words: string[] = []
  free: number
  space = false
  soft = false
  readonly width: number
  readonly settings: Settings
  constructor(settings: Settings, width = settings.wordwrap || Number.MAX_VALUE) {
    this.settings = settings
    this.width = this.free = width
  }
  push(word: string, whole: boolean): void {
    if (this.free <= 0 && !whole) this.next()
    const cost = word.length + (this.words.length ? 1 : 0)
    if (whole || cost <= this.free) {
      this.words.push(word)
      this.free -= cost
      return
    }
    if (this.words.length) this.next()
    this.split(word).forEach((part, i) => {
      if (i) this.next()
      this.words.push(part)
      this.free -= part.length
    })
  }
  join(word: string, whole: boolean): void {
    if (this.soft && word.length > this.free) {
      this.push(word, whole)
      this.soft = false
      return
    }
    const last = this.words.pop()
    if (last !== undefined) this.free += last.length + (this.words.length ? 1 : 0)
    this.push((last ?? '') + word, whole)
  }
  next(count = 1): void {
    this.lines.push(this.words)
    for (let i = 1; i < count; i++) this.lines.push([])
    this.words = []
    this.free = this.width
  }
  get empty(): boolean {
    return !this.lines.length && !this.words.length
  }
  clear(): void {
    this.lines = []
    this.words = []
    this.free = this.width
  }
  toString(): string {
    return [...this.lines, this.words].map((words) => words.join(' ')).join('\n')
  }
  private split(word: string): string[] {
    const { wrapCharacters = [], forceWrapOnLimit } = this.settings.split
    const parts: string[] = []
    let rest = word
    let mark = 0
    while (rest.length > this.width) {
      const at = rest.slice(0, this.width).lastIndexOf(wrapCharacters[mark] ?? '\n') + 1
      // The next character is only tried when the one before is over.
      if (!at && ++mark < wrapCharacters.length) continue
      const cut = at || (forceWrapOnLimit ? this.width : 0)
      if (!cut) break
      parts.push(rest.slice(0, cut))
      rest = rest.slice(cut)
    }
    return [...parts, rest]
  }
}
interface Block {
  next: Block | undefined
  open: Lines
  /** The text of the blocks that are already closed. */
  done: string
  lead: number
  stash: number
  pre: boolean
  whole: boolean
  list?: { rows: number; longest: number; right: boolean }
  prefix?: string
  rows?: Cell[][]
}
interface Cell {
  colspan: number
  rowspan: number
  text: string
}
interface Breaks {
  leadingLineBreaks?: number | undefined
  trailingLineBreaks?: number | undefined
}
const trimmed = (text: string) => text.replace(/^\n+|\n+$/g, '')
/** Puts the text together. The formatters of the project use it. */
export class TextBuilder {
  readonly options: PlainTextOptions
  readonly metadata: unknown = undefined
  private readonly settings: Settings
  private at: Block
  private transforms: ((text: string) => string)[] = []
  private readonly blank: RegExp
  constructor(settings: Settings, options: PlainTextOptions) {
    this.settings = settings
    this.options = options
    this.blank = new RegExp('[' + [...settings.whitespace].map((mark) => '\\u' + mark.charCodeAt(0).toString(16).padStart(4, '0')).join('') + ']')
    this.at = this.block(undefined, 1)
  }
  private block(next: Block | undefined, lead: number, width?: number): Block {
    return { next, open: new Lines(this.settings, width), done: '', lead, stash: 0, pre: next?.pre ?? false, whole: next?.whole ?? false }
  }
  private static textOf({ open, done }: Block): string {
    return open.empty ? done : done + open
  }
  private add(text: string, lead: number, trail: number): void {
    const { at } = this
    const before = TextBuilder.textOf(at)
    const breaks = Math.max(at.stash, lead)
    at.open.clear()
    if (before) at.done = before + '\n'.repeat(breaks) + text
    else {
      at.done = text
      at.lead = breaks
    }
    at.stash = trail
  }
  private close(): Block {
    const { at } = this
    if (at.next) this.at = at.next
    return at
  }
  pushWordTransform(transform: (text: string) => string): void {
    this.transforms.push(transform)
  }
  popWordTransform(): ((text: string) => string) | undefined {
    return this.transforms.pop()
  }
  startNoWrap(): void {
    this.at.whole = true
  }
  stopNoWrap(): void {
    this.at.whole = false
  }
  addLineBreak(): void {
    if (this.at.pre) this.at.done += '\n'
    else this.at.open.next()
  }
  addWordBreakOpportunity(): void {
    this.at.open.soft = true
  }
  addInline(text: string, { noWordTransform = false }: { noWordTransform?: boolean } = {}): void {
    const { at } = this
    if (at.pre) {
      at.done += text
      return
    }
    const { preserveNewlines, encode } = this.settings
    const wordsOf = (part: string) => part.split(this.blank).filter(Boolean)
    const parts = preserveNewlines ? text.split(/(\n)/).flatMap((part) => (part === '\n' ? [part] : wordsOf(part))) : wordsOf(text)
    if (parts.length && parts.every((part) => part === '\n')) {
      at.open.next(parts.length)
      return
    }
    if (!text || (at.stash && !parts.length)) return
    if (at.stash) at.open.next(at.stash)
    at.stash = 0
    const apply = (word: string) => {
      const changed = noWordTransform ? word : this.transforms.reduceRight((value, transform) => transform(value), word)
      return encode && !noWordTransform ? encode(changed) : changed
    }
    const { open } = at
    const spaced = open.space || this.blank.test(text[0] ?? '')
    parts.forEach((part, i) => {
      if (part === '\n') open.next()
      else if (i || spaced) open.push(apply(part), at.whole)
      else open.join(apply(part), at.whole)
    })
    open.space = (open.space && !parts.length) || this.blank.test(text.at(-1) ?? '')
  }
  /** As it is, with its spaces. */
  addLiteral(text: string): void {
    const { at } = this
    if (!text) return
    if (at.pre) {
      at.done += text
      return
    }
    if (at.stash) at.open.next(at.stash)
    at.stash = 0
    text.split(/(\n)/).forEach((part, i) => {
      if (part === '\n') at.open.next()
      else if (part && (i || at.open.space)) at.open.push(part, at.whole)
      else if (part) at.open.join(part, at.whole)
    })
    at.open.space = false
  }
  openBlock({ leadingLineBreaks = 1, reservedLineLength = 0, isPre = false }: Breaks & { reservedLineLength?: number; isPre?: boolean } = {}): void {
    this.at = this.block(this.at, leadingLineBreaks, Math.max(20, this.at.open.width - reservedLineLength))
    if (isPre) this.at.pre = true
  }
  closeBlock({ trailingLineBreaks = 1, blockTransform }: Breaks & { blockTransform?: (text: string) => string } = {}): void {
    const block = this.close()
    const text = TextBuilder.textOf(block)
    this.add(blockTransform ? blockTransform(text) : text, block.lead, Math.max(block.stash, trailingLineBreaks))
  }
  openList({ maxPrefixLength = 0, prefixAlign = 'left', interRowLineBreaks = 1, leadingLineBreaks = 2 }: Breaks & { maxPrefixLength?: number; prefixAlign?: 'left' | 'right'; interRowLineBreaks?: number } = {}): void {
    this.at = this.block(this.at, leadingLineBreaks, this.at.open.width)
    this.at.list = { rows: interRowLineBreaks, longest: maxPrefixLength, right: prefixAlign === 'right' }
  }
  openListItem({ prefix = '' }: { prefix?: string } = {}): void {
    const { list, open } = this.at
    if (!list) throw Error('openListItem() only works inside openList()')
    this.at = this.block(this.at, list.rows, Math.max(20, open.width - Math.max(prefix.length, list.longest)))
    this.at.prefix = prefix
  }
  closeListItem(): void {
    const item = this.close()
    const { list } = this.at
    const { prefix = '' } = item
    if (!list) throw Error('closeListItem() only works inside openList()')
    const size = Math.max(prefix.length, list.longest)
    this.add((list.right ? prefix.padStart(size) : prefix.padEnd(size)) + TextBuilder.textOf(item).replaceAll('\n', '\n' + ' '.repeat(size)), item.lead, Math.max(item.stash, list.rows))
  }
  closeList({ trailingLineBreaks = 2 }: Breaks = {}): void {
    const list = this.close()
    const text = TextBuilder.textOf(list)
    if (text) this.add(text, list.lead, trailingLineBreaks)
  }
  openTable(): void {
    this.at = this.block(this.at, 0)
    this.at.rows = []
  }
  openTableRow(): void {
    this.at.rows?.push([])
  }
  openTableCell({ maxColumnWidth }: { maxColumnWidth?: number | undefined } = {}): void {
    this.at = this.block(this.at, 1, maxColumnWidth)
  }
  closeTableCell({ colspan = 1, rowspan = 1 }: { colspan?: number; rowspan?: number } = {}): void {
    const cell = this.close()
    this.at.rows?.at(-1)?.push({ colspan, rowspan, text: trimmed(TextBuilder.textOf(cell)) })
  }
  closeTableRow(): void {}
  closeTable({ tableToString, leadingLineBreaks = 2, trailingLineBreaks = 2 }: Breaks & { tableToString: (rows: Cell[][]) => string }): void {
    const text = tableToString(this.close().rows ?? [])
    if (text) this.add(text, leadingLineBreaks, trailingLineBreaks)
  }
  toString(): string {
    return TextBuilder.textOf(this.at)
  }
}

/** The cells in columns, each one with the width of its longest line. */
function columns(rows: Cell[][], rowSpacing: number, colSpacing: number): string {
  const grid: (Cell | undefined)[][] = rows.map(() => [])
  const top = [0]
  const left = [0]
  const offset = (list: number[], i: number): number => {
    for (let at = 1; at <= i; at++) list[at] ??= (list[at - 1] ?? 0) + 1
    return list[i] ?? 0
  }
  rows.forEach((cells, y) => {
    let x = 0
    for (const cell of cells) {
      while (grid[y]?.[x]) x++
      for (let i = 0; i < cell.rowspan; i++) {
        grid[y + i] ??= []
        for (let j = 0; j < cell.colspan; j++) (grid[y + i] as (Cell | undefined)[])[x + j] = cell
      }
      x += cell.colspan
      top[y + cell.rowspan] = Math.max(offset(top, y + cell.rowspan), offset(top, y) + cell.text.split('\n').length + rowSpacing)
    }
  })
  const lines: string[] = []
  const seen = new Set<Cell>()
  const width = Math.max(0, ...grid.slice(0, rows.length).map((row) => row.length))
  for (let x = 0; x < width; x++)
    for (let y = 0; y < rows.length; y++) {
      const cell = grid[y]?.[x]
      const start = offset(top, y)
      if (!cell) lines[start] ??= ''
      if (!cell || seen.has(cell)) continue
      seen.add(cell)
      const texts = cell.text.split('\n')
      texts.forEach((line, i) => {
        lines[start + i] = (lines[start + i] ?? '').padEnd(offset(left, x)) + line
      })
      left[x + cell.colspan] = Math.max(offset(left, x + cell.colspan), offset(left, x) + Math.max(...texts.map((line) => line.length)) + colSpacing)
    }
  return Array.from(lines, (line) => line ?? '').join('\n')
}

const bracketed = (text: string, marks: FormatOptions['linkBrackets']) => (marks === false ? text : (marks?.[0] ?? '[') + text + (marks?.[1] ?? ']'))
function pathOf(path: string, { pathRewrite, baseUrl }: FormatOptions, builder: TextBuilder, element: HtmlElement): string {
  const next = pathRewrite ? pathRewrite(path, builder.metadata, element) : path
  return next[0] === '/' && baseUrl ? baseUrl.replace(/\/+$/, '') + next : next
}
const roman = (value: number) => {
  const marks: [number, string][] = [[1000, 'M'], [900, 'CM'], [500, 'D'], [400, 'CD'], [100, 'C'], [90, 'XC'], [50, 'L'], [40, 'XL'], [10, 'X'], [9, 'IX'], [5, 'V'], [4, 'IV'], [1, 'I']]
  let rest = value
  let text = ''
  for (const [size, mark] of marks) for (; rest >= size; rest -= size) text += mark
  return text
}
function letter(value: number): string {
  return value > 0 ? letter(Math.floor((value - 1) / 26)) + String.fromCharCode(97 + ((value - 1) % 26)) : ''
}
const inBlock =
  (inside: (builder: TextBuilder, element: HtmlElement, walk: Walk, options: FormatOptions) => void): Formatter =>
  (element, walk, builder, options) => {
    builder.openBlock({ leadingLineBreaks: options.leadingLineBreaks || 2 })
    inside(builder, element, walk, options)
    builder.closeBlock({ trailingLineBreaks: options.trailingLineBreaks || 2 })
  }
const block2 = inBlock((builder, element, walk) => walk(element.children, builder))
const list =
  (prefixes: (element: HtmlElement, options: FormatOptions) => () => string): Formatter =>
  (element, walk, builder, options) => {
    const inner = element.parent?.name === 'li'
    const next = prefixes(element, options)
    const items = element.children
      .filter((child) => child.type !== 'text' || child.data.trim())
      .map((node) => ({ node, prefix: node.type === 'text' || node.name !== 'li' ? '' : inner ? next().trimStart() : next() }))
    if (!items.length) return
    builder.openList({ leadingLineBreaks: inner ? 1 : options.leadingLineBreaks || 2, maxPrefixLength: Math.max(...items.map(({ prefix }) => prefix.length)) })
    for (const { node, prefix } of items) {
      builder.openListItem({ prefix })
      walk([node], builder)
      builder.closeListItem()
    }
    builder.closeList({ trailingLineBreaks: inner ? 1 : options.trailingLineBreaks || 2 })
  }
const upper = (text: string) => text.toUpperCase()
const formats: Record<string, Formatter> = {
  skip: () => {},
  inline: (element, walk, builder) => walk(element.children, builder),
  inlineString: (_element, _walk, builder, { string = '' }) => builder.addLiteral(string),
  blockString: inBlock((builder, _element, _walk, { string = '' }) => builder.addLiteral(string)),
  inlineSurround: (element, walk, builder, { prefix = '', suffix = '' }) => {
    builder.addLiteral(prefix)
    walk(element.children, builder)
    builder.addLiteral(suffix)
  },
  block: block2,
  paragraph: block2,
  table: block2,
  lineBreak: (_element, _walk, builder) => builder.addLineBreak(),
  wbr: (_element, _walk, builder) => builder.addWordBreakOpportunity(),
  horizontalLine: inBlock((builder, _element, _walk, { length }) => builder.addInline('-'.repeat(length || builder.options.wordwrap || 40))),
  heading: inBlock((builder, element, walk, { uppercase }) => {
    if (uppercase !== false) builder.pushWordTransform(upper)
    walk(element.children, builder)
    if (uppercase !== false) builder.popWordTransform()
  }),
  pre: (element, walk, builder, options) => {
    builder.openBlock({ isPre: true, leadingLineBreaks: options.leadingLineBreaks || 2 })
    walk(element.children, builder)
    builder.closeBlock({ trailingLineBreaks: options.trailingLineBreaks || 2 })
  },
  blockquote: (element, walk, builder, { leadingLineBreaks, trailingLineBreaks, trimEmptyLines }) => {
    builder.openBlock({ leadingLineBreaks: leadingLineBreaks || 2, reservedLineLength: 2 })
    walk(element.children, builder)
    builder.closeBlock({ trailingLineBreaks: trailingLineBreaks || 2, blockTransform: (text) => '> ' + (trimEmptyLines === false ? text : trimmed(text)).replaceAll('\n', '\n> ') })
  },
  image: (element, _walk, builder, options) => {
    const { alt = '', src } = element.attribs
    builder.addInline([alt, src && bracketed(pathOf(src, options, builder, element), options.linkBrackets)].filter(Boolean).join(' '), { noWordTransform: true })
  },
  anchor: (element, walk, builder, options) => {
    const path = element.attribs.href?.replace(/^mailto:/, '')
    if (!path || options.ignoreHref || (options.noAnchorUrl && path[0] === '#')) return walk(element.children, builder)
    const href = pathOf(path, options, builder, element)
    let text = ''
    builder.pushWordTransform((word) => {
      text += word
      return word
    })
    walk(element.children, builder)
    builder.popWordTransform()
    if (!options.hideLinkHrefIfSameAsText || href !== text) builder.addInline(text ? ' ' + bracketed(href, options.linkBrackets) : href, { noWordTransform: true })
  },
  unorderedList: list((_element, { itemPrefix = ' * ' }) => () => itemPrefix),
  orderedList: list(({ attribs }) => {
    let at = Number(attribs.start || '1')
    const { type } = attribs
    const mark = (i: number) => (type === 'a' ? letter(i) : type === 'A' ? upper(letter(i)) : type === 'i' ? roman(i).toLowerCase() : type === 'I' ? roman(i) : String(i))
    return () => ' ' + mark(at++) + '. '
  }),
  dataTable: (element, walk, builder, options) => {
    const visit = (node: HtmlNode): void => {
      if (node.type === 'text') return
      if (/^(thead|tbody|tfoot|center)$/.test(node.name)) node.children.forEach(visit)
      if (node.name !== 'tr') return
      builder.openTableRow()
      for (const cell of node.children) {
        if (cell.type === 'text' || !/^t[dh]$/.test(cell.name)) continue
        const header = cell.name === 'th' && options.uppercaseHeaderCells !== false
        if (header) builder.pushWordTransform(upper)
        builder.openTableCell({ maxColumnWidth: options.maxColumnWidth })
        walk(cell.children, builder)
        builder.closeTableCell({ colspan: Number(cell.attribs.colspan) || 1, rowspan: Number(cell.attribs.rowspan) || 1 })
        if (header) builder.popWordTransform()
      }
      builder.closeTableRow()
    }
    builder.openTable()
    element.children.forEach(visit)
    builder.closeTable({ tableToString: (rows) => columns(rows, options.rowSpacing ?? 0, options.colSpacing ?? 3), leadingLineBreaks: options.leadingLineBreaks, trailingLineBreaks: options.trailingLineBreaks })
  },
}
const breaks = (leadingLineBreaks: number, trailingLineBreaks: number) => ({ leadingLineBreaks, trailingLineBreaks })
const elements: SelectorDefinition[] = [
  { selector: '*', format: 'inline' },
  { selector: 'a', format: 'anchor', options: { noAnchorUrl: true } },
  ...['article', 'aside', 'div', 'footer', 'form', 'header', 'main', 'nav', 'section'].map((selector) => ({ selector, format: 'block', options: breaks(1, 1) })),
  { selector: 'blockquote', format: 'blockquote', options: breaks(2, 2) },
  { selector: 'br', format: 'lineBreak' },
  ...['h1', 'h2', 'h3'].map((selector) => ({ selector, format: 'heading', options: breaks(3, 2) })),
  ...['h4', 'h5', 'h6'].map((selector) => ({ selector, format: 'heading', options: breaks(2, 2) })),
  { selector: 'hr', format: 'horizontalLine', options: breaks(2, 2) },
  { selector: 'img', format: 'image' },
  { selector: 'ol', format: 'orderedList', options: breaks(2, 2) },
  { selector: 'p', format: 'paragraph', options: breaks(2, 2) },
  { selector: 'pre', format: 'pre', options: breaks(2, 2) },
  { selector: 'table', format: 'table', options: { ...breaks(2, 2), maxColumnWidth: 60 } },
  { selector: 'ul', format: 'unorderedList', options: breaks(2, 2) },
  { selector: 'wbr', format: 'wbr' },
]
/** What an e-mail does not say in its text, and how it says the rest. */
export const plainTextSelectors: SelectorDefinition[] = [
  { selector: 'img', format: 'skip' },
  { selector: 'title', format: 'skip' },
  { selector: '[data-skip-in-text=true]', format: 'skip' },
  { selector: 'a', options: { linkBrackets: false, hideLinkHrefIfSameAsText: true } },
  { selector: '[data-text-format="dataTable"]', format: 'dataTable' },
  ...['td', 'th'].map((selector) => ({ selector, format: 'block', options: breaks(1, 1) })),
]

/** The text of an HTML. */
export function toPlainText(html: string, options: PlainTextOptions = {}): string {
  const { selectors = [], formatters, baseElements, encodeCharacters, longWordSplit = {}, preserveNewlines = false, whitespaceCharacters = ' \t\r\n\f\u200b', wordwrap = false } = options
  const rules = new Map<string, SelectorDefinition>()
  for (const rule of [...elements, ...plainTextSelectors, ...selectors]) {
    const before = rules.get(rule.selector)
    // The order is the one of the last time that it was said.
    rules.delete(rule.selector)
    rules.set(rule.selector, { ...before, ...rule, options: { ...before?.options, ...rule.options } })
  }
  const list = [...rules.values()].map((rule, i) => ({ ...rule, ...selectorOf(rule.selector), i })).sort((a, b) => b.weight - a.weight || b.i - a.i)
  const all: Record<string, Formatter> = { ...formats, ...formatters }
  for (const { selector, format } of list) if (!format || !all[format]) throw Error('The text of an e-mail does not know the format of "' + selector + '": ' + format)
  const table = typeof encodeCharacters === 'object' ? Object.entries(encodeCharacters).filter(([, to]) => to !== false) : []
  const encode = typeof encodeCharacters === 'function' ? encodeCharacters : table.length ? (text: string) => [...text].map((mark) => table.find(([from]) => from === mark)?.[1] ?? mark).join('') : undefined
  const builder = new TextBuilder({ wordwrap, whitespace: preserveNewlines ? whitespaceCharacters.replace('\n', '') : whitespaceCharacters, preserveNewlines, split: longWordSplit, encode }, options)
  const walk: Walk = (nodes, to) => {
    for (const node of nodes) {
      if (node.type === 'text') to.addInline(node.data)
      else {
        const rule = list.find(({ test }) => test(node))
        all[rule?.format ?? 'inline']?.(node, walk, to, rule?.options ?? {})
      }
    }
  }
  const tree = parseHtml(html)
  const { selectors: places = ['body'], returnDomByDefault = true, orderBy = 'selectors' } = baseElements ?? {}
  const bases = places.map((place) => selectorOf(place).test)
  const found: { node: HtmlElement; at: number }[] = []
  ;(function look(nodes: readonly HtmlNode[]) {
    for (const node of nodes) {
      if (node.type === 'text') continue
      const at = bases.findIndex((test) => test(node))
      if (at >= 0) found.push({ node, at })
      else look(node.children)
    }
  })(tree)
  if (orderBy === 'selectors') found.sort((a, b) => a.at - b.at)
  walk(found.length || !returnDomByDefault ? found.map(({ node }) => node) : tree, builder)
  return builder.toString()
}
