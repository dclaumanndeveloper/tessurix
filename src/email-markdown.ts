// The Markdown of an e-mail, with the style of each element in the element: titles, lists, tables, code, links and images.
import { decodeEntities } from './email-text.js'

export type Attributes = (element: string) => string
type Align = 'left' | 'right' | 'center' | undefined
const escape = (text: string) => text.replace(/[&<>"']/g, (mark) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[mark] ?? mark)
/** An entity of the text stays as it was written. */
const written = (text: string) => text.replace(/&(?!(#\d{1,7}|#[Xx][a-fA-F\d]{1,6}|\w+);)|[<>"']/g, (mark) => escape(mark))
const plain = (text: string) => text.replace(/\\([!-/:-@[-`{-~])/g, '$1')
const quoted = (text: string) => text.replaceAll('"', '&quot;')
const title = (text: string | undefined) => (text ? ' title="' + quoted(text) + '"' : '')
type Links = Map<string, { href: string; title: string | undefined }>
const labelOf = (text: string) => text.trim().replace(/\s+/g, ' ').toLowerCase()

/** Texts, links and marks of one line or of a paragraph. */
function inline(source: string, at: Attributes, links: Links, inLink = false): string {
  const inside = (text: string, link = inLink) => inline(text, at, links, link)
  let out = ''
  let rest = source
  let before = ''
  const eat = (size: number, html: string) => {
    before = rest[size - 1] ?? before
    rest = rest.slice(size)
    out += html
  }
  const anchor = (href: string, text: string, name?: string) => '<a href="' + quoted(href) + '" target="_blank"' + title(name) + at('link') + '>' + text + '</a>'
  while (rest) {
    let match = /^\\([!-/:-@[-`{-~])/.exec(rest)
    if (match) {
      eat(2, escape(match[1] as string))
      continue
    }
    match = /^(?: {2,}|\\)\n\s*/.exec(rest)
    if (match) {
      eat(match[0].length, '<br' + at('br') + ' />')
      continue
    }
    match = /^(`+)([^`]|[^`][\s\S]*?[^`])\1(?!`)/.exec(rest)
    if (match) {
      const text = (match[2] as string).replaceAll('\n', ' ')
      eat(match[0].length, '<code' + at('codeInline') + '>' + escape(/^ .*[^ ].* $/.test(text) ? text.slice(1, -1) : text) + '</code>')
      continue
    }
    match = /^`+/.exec(rest)
    if (match) {
      eat(match[0].length, match[0])
      continue
    }
    match = /^<([a-zA-Z][a-zA-Z\d+.-]{1,31}:[^\s<>]*|[\w.!#$%&'*+/=?^`{|}~-]+@[\w-]+(?:\.[\w-]+)+)>/.exec(rest)
    if (match) {
      const text = match[1] as string
      eat(match[0].length, anchor(/^[^:]+@/.test(text) ? 'mailto:' + text : text, escape(text)))
      continue
    }
    match = /^(?:<!--[\s\S]*?-->|<\/?[a-zA-Z][\w-]*(?:\s+[\w:-]+(?:\s*=\s*(?:"[^"]*"|'[^']*'|[^\s"'=<>`]+))?)*\s*\/?>)/.exec(rest)
    if (match) {
      eat(match[0].length, match[0])
      continue
    }
    const image = rest.startsWith('![')
    if (image || (rest[0] === '[' && !inLink)) {
      const found = linkAt(rest.slice(image ? 1 : 0), links)
      if (found) {
        const { text, href, name, size } = found
        const label = inside(text, true)
        eat(size + (image ? 1 : 0), image ? '<img src="' + quoted(href) + '" alt="' + quoted(decodeEntities(label.replace(/<img [^>]*alt="([^"]*)"[^>]*>|<[^>]*>/g, '$1'))) + '"' + title(name) + at('image') + '>' : anchor(href, label, name))
        continue
      }
    }
    match = /^(\*+|_+)(?=\S)/.exec(rest)
    if (match) {
      const found = emphasis(rest, match[1] as string, before)
      if (found) {
        const { size, text } = found
        eat(size + text.length + size, size === 2 ? '<strong' + at('bold') + '>' + inside(text) + '</strong>' : '<em' + at('italic') + '>' + inside(text) + '</em>')
        continue
      }
      eat(match[0].length, match[0])
      continue
    }
    match = /^(~~?)(?=[^\s~])((?:\\.|[^\\])*?(?:\\.|[^\s~\\]))\1(?=[^~]|$)/s.exec(rest)
    if (match) {
      eat(match[0].length, '<del' + at('strikethrough') + '>' + inside(match[2] as string) + '</del>')
      continue
    }
    match = !inLink && !/\w/.test(before) ? /^(?:(?:https?|ftp):\/\/|www\.)[^\s<]+|^[\w.+-]+@[\w-]+(?:\.[\w-]*[a-zA-Z\d])+(?![\w-])/.exec(rest) : null
    if (match) {
      let text = match[0]
      if (!text.includes('@') || /^(https?|ftp|www)/.test(text)) {
        for (let last = ''; last !== text; ) {
          last = text
          text = text.replace(/(?:[?!.,:;*_'"~]|&\w+;)+$/, '')
          if (text.endsWith(')') && text.split(')').length > text.split('(').length) text = text.slice(0, -1)
        }
        eat(text.length, anchor((text.startsWith('www.') ? 'http://' : '') + text, written(text)))
      } else eat(text.length, anchor('mailto:' + text, written(text)))
      continue
    }
    match = /^(?:[a-zA-Z\d]+|&(?:#\d{1,7}|#[Xx][a-fA-F\d]{1,6}|\w+);|\s*\n\s*| +|[\s\S])/.exec(rest) as RegExpExecArray
    const text = match[0]
    // A line that begins with spaces, and the ones at the end of the text.
    eat(text.length, text.includes('\n') ? '\n' : written(text))
  }
  return out
}
/** [text](address "title"), [text][name] and [name]. */
function linkAt(source: string, links: Links): { text: string; href: string; name: string | undefined; size: number } | undefined {
  let depth = 0
  let end = -1
  for (let i = 0; i < source.length && end < 0; i++) {
    if (source[i] === '\\') i++
    else if (source[i] === '`') {
      const [code] = /^(`+)[^`][\s\S]*?\1(?!`)/.exec(source.slice(i)) ?? []
      if (code) i += code.length - 1
    } else if (source[i] === '[') depth++
    else if (source[i] === ']' && !--depth) end = i
  }
  if (end < 0) return
  const text = source.slice(1, end)
  const after = source.slice(end + 1)
  const direct = /^\(\s*(?:<((?:\\.|[^\n<>\\])*)>|((?:\\.|\((?:\\.|[^\s()\\])*\)|[^\s()\\])*))(?:\s+("(?:\\.|[^"\\])*"|'(?:\\.|[^'\\])*'|\((?:\\.|[^()\\])*\)))?\s*\)/.exec(after)
  if (direct) return { text, href: plain(direct[1] ?? direct[2] ?? ''), name: direct[3] && plain(direct[3].slice(1, -1)), size: end + 1 + direct[0].length }
  const [all = '', label] = /^\[((?:\\.|[^[\]\\])*)\]/.exec(after) ?? []
  const found = links.get(labelOf(label || text))
  return found && { text, href: found.href, name: found.title, size: end + 1 + all.length }
}
/** Where *text* and **text** close. */
function emphasis(source: string, run: string, before: string): { size: 1 | 2; text: string } | undefined {
  const mark = run[0] as string
  const letter = /[\p{L}\p{N}]/u
  const next = source[run.length] ?? ' '
  if (mark === '_' && letter.test(before)) return
  // A sign after the marks only opens when there is no letter before them.
  if (/[\p{P}\p{S}]/u.test(next) && letter.test(before)) return
  let open = run.length
  for (let i = run.length; i < source.length; i++) {
    const [skip] = /^(?:\\[\s\S]|(`+)[^`][\s\S]*?\1(?!`)|<[^>\s][^>]*>|\[(?:\\.|[^[\]\\])*\]\((?:\\.|[^()\\])*\))/.exec(source.slice(i)) ?? []
    if (skip) {
      i += skip.length - 1
      continue
    }
    if (source[i] !== mark) continue
    let size = 1
    while (source[i + size] === mark) size++
    const left = source[i - 1] ?? ' '
    const right = source[i + size] ?? ' '
    const closes = !/\s/.test(left) && (mark === '*' ? !/[\p{P}\p{S}]/u.test(left) || !letter.test(right) : !letter.test(right))
    const opens = !/\s/.test(right) && (mark === '*' ? !/[\p{P}\p{S}]/u.test(right) || !letter.test(left) : !letter.test(left))
    if (closes && !(opens && (run.length + size) % 3 === 0 && (run.length % 3 || size % 3))) {
      if (size >= open) {
        const used = Math.min(run.length, size) % 2 ? 1 : 2
        const last = i + (size > run.length ? open : size)
        return { size: used, text: source.slice(used, last - used) }
      }
      open -= size
    } else if (opens) open += size
    i += size - 1
  }
  return
}

const bullet = /^( {0,3})([*+-]|\d{1,9}[.)])(?:( +)(?=\S)|([ \t]*)$|\t| {1,4})/
const rule = /^ {0,3}(?:(?:- *){3,}|(?:_ *){3,}|(?:\* *){3,})$/
const fence = /^( {0,3})(`{3,}(?=[^`]*$)|~{3,})(.*)$/
const heading = /^ {0,3}(#{1,6})(?:\s+(.*?))?(?:\s+#+)?\s*$/
const tableLine = /^ {0,3}\|?\s*:?-+:?\s*(?:\|\s*:?-+:?\s*)*\|?\s*$/
const html = /^ {0,3}<(?:(script|pre|style|textarea)[\s>]|!--|\?|![A-Z]|\/?(?:address|article|aside|base|basefont|blockquote|body|caption|center|col|colgroup|dd|details|dialog|dir|div|dl|dt|fieldset|figcaption|figure|footer|form|frame|frameset|h[1-6]|head|header|hr|html|iframe|legend|li|link|main|menu|menuitem|meta|nav|noframes|ol|optgroup|option|p|param|search|section|summary|table|tbody|td|tfoot|th|thead|title|tr|track|ul)(?:\s|\/?>|$))/i
const cellsOf = (line: string) => {
  const cells = line.trim().replace(/^\||(?<!\\)\|$/g, '').split(/(?<!\\)\|/)
  return cells.map((cell) => cell.trim().replaceAll('\\|', '|'))
}
const isTable = (head: string, line: string) => head.includes('|') && /[|:]/.test(line) && tableLine.test(line) && cellsOf(head).length === cellsOf(line).length

function blocks(lines: readonly string[], at: Attributes, links: Links, tight = false): string {
  const say = (text: string) => inline(text, at, links)
  const inner = (text: readonly string[], close = false) => blocks(text, at, links, close)
  const code = (text: string) => '<pre' + at('codeBlock') + '><code>' + escape(text.replace(/\n$/, '') + '\n') + '</code></pre>\n'
  /** Whether a line ends the paragraph before it. */
  const starts = (line: string) => fence.test(line) || heading.test(line) || rule.test(line) || /^ {0,3}>/.test(line) || html.test(line) || /^ {0,3}(?:[*+-]|1[.)]) +\S/.test(line)
  let out = ''
  for (let i = 0; i < lines.length; ) {
    const line = lines[i] as string
    if (!line.trim()) {
      i++
      continue
    }
    if (/^(?: {4}| {0,3}\t)/.test(line)) {
      const text: string[] = []
      for (; i < lines.length && (/^(?: {4}| {0,3}\t)/.test(lines[i] as string) || !(lines[i] as string).trim()); i++) text.push((lines[i] as string).replace(/^(?: {4}| {0,3}\t)/, ''))
      out += code(text.join('\n').replace(/^\n+|\n+$/g, ''))
      continue
    }
    const fenced = fence.exec(line)
    if (fenced) {
      const [, indent = '', mark = ''] = fenced
      const text: string[] = []
      for (i++; i < lines.length && !new RegExp('^ {0,3}' + mark[0] + '{' + mark.length + ',}\\s*$').test(lines[i] as string); i++) text.push((lines[i] as string).replace(new RegExp('^ {0,' + indent.length + '}'), ''))
      i++
      out += code(text.join('\n'))
      continue
    }
    const head = heading.exec(line)
    if (head) {
      const size = head[1]?.length
      out += '<h' + size + at('h' + size) + '>' + say(head[2]?.replace(/^#+$/, '') ?? '') + '</h' + size + '>'
      i++
      continue
    }
    if (rule.test(line)) {
      out += '<hr' + at('hr') + ' />\n'
      i++
      continue
    }
    if (/^ {0,3}>/.test(line)) {
      const text: string[] = []
      for (; i < lines.length; i++) {
        const next = lines[i] as string
        if (/^ {0,3}>/.test(next)) text.push(next.replace(/^ {0,3}> ?/, ''))
        // The rest of a paragraph does not need the mark.
        else if (next.trim() && !starts(next) && text.at(-1)?.trim() && !/^(?: {4}|\t)|^ {0,3}(```|~~~)/.test(text.at(-1) as string)) text.push(next)
        else break
      }
      out += '<blockquote' + at('blockQuote') + '>\n' + inner(text) + '</blockquote>\n'
      continue
    }
    if (html.test(line)) {
      const [, raw] = html.exec(line) as RegExpExecArray
      const comment = /^ {0,3}<!--/.test(line)
      const text: string[] = []
      for (; i < lines.length; i++) {
        const next = lines[i] as string
        if (!raw && !comment && !next.trim()) break
        text.push(next)
        if ((raw && new RegExp('</' + raw + '>', 'i').test(next)) || (comment && next.includes('-->'))) {
          i++
          break
        }
      }
      out += text.join('\n') + '\n'
      if (lines[i] !== undefined && !(lines[i] as string).trim()) out += '\n'
      continue
    }
    const first = bullet.exec(line)
    if (first) {
      const ordered = /\d/.test(first[2] as string)
      const sign = (first[2] as string).at(-1)
      const items: string[][] = []
      let blank = false
      let loose = false
      while (i < lines.length) {
        const found = bullet.exec(lines[i] as string)
        if (!found || (found[2] as string).at(-1) !== sign || /\d/.test(found[2] as string) !== ordered || rule.test(lines[i] as string)) break
        if (items.length && blank) loose = true
        const [all, indent = '', mark = '', space = ''] = found
        // A code that begins in the first line of the item keeps its spaces.
        const width = indent.length + mark.length + (space.length > 4 || !space ? 1 : space.length)
        const item = [(lines[i] as string).slice(Math.min(width, all.length))]
        i++
        blank = false
        /** Inside a code, and inside a list of this item: their empty lines do not space this one. */
        let code = fence.exec(item[0] as string)?.[2]
        let nested = bullet.test(item[0] as string)
        for (; i < lines.length; i++) {
          const next = lines[i] as string
          const deep = next.search(/\S/)
          if (deep < 0) {
            blank ||= !code
            item.push('')
          } else if (deep >= width) {
            const line = next.slice(width)
            const direct = !nested || deep < width + 2
            const mark = fence.exec(line)?.[2]
            if (!code && direct) {
              const list = bullet.test(line)
              if (blank && item.some((text) => text.trim()) && !(nested && list)) loose = true
              if (list || blank) nested = list
            }
            if (code && mark?.startsWith(code)) code = undefined
            else if (!code && direct) code = mark
            item.push(line)
            blank = false
          } else if (!blank && !code && !starts(next) && !bullet.test(next) && !/^\s*(?:```|~~~)|^#{1,6}\s|^ {4}/.test(item.at(-1) as string)) item.push(next.trimStart())
          else break
        }
        while (item.length > 1 && !item.at(-1)?.trim()) item.pop()
        items.push(item)
        if (blank && !bullet.test(lines[i] ?? '')) break
      }
      const type = ordered ? 'ol' : 'ul'
      const start = Number.parseInt(first[2] as string, 10)
      out += '<' + type + (ordered && start !== 1 ? ' start="' + start + '"' : '') + at(type) + '>\n'
      for (const item of items) {
        const [, box] = /^\[([ xX])\] +\S/.exec(item[0] ?? '') ?? []
        if (box) item[0] = (item[0] ?? '').slice(4)
        // The mail programs take the <input> out.
        const check = box ? (box === ' ' ? '☐ ' : '☑ ') : ''
        const text = inner(item, !loose)
        out += '<li' + at('li') + '>' + (loose && check ? text.replace(/^<p[^>]*>/, (tag) => tag + check) : check + text) + '</li>\n'
      }
      out += '</' + type + '>\n'
      continue
    }
    const second = lines[i + 1]
    if (second !== undefined && isTable(line, second)) {
      const aligns = cellsOf(second).map((cell): Align => (/^:.*:$/.test(cell) ? 'center' : cell.endsWith(':') ? 'right' : cell.startsWith(':') ? 'left' : undefined))
      const row = (text: string, tag: 'th' | 'td') => {
        const cells = cellsOf(text)
        return '<tr' + at('tr') + '>\n' + aligns.map((align, x) => '<' + tag + (align ? ' align="' + align + '"' : '') + at(tag) + '>' + say(cells[x] ?? '') + '</' + tag + '>\n').join('') + '</tr>\n'
      }
      let body = ''
      for (i += 2; i < lines.length && (lines[i] as string).trim() && !starts(lines[i] as string); i++) body += row(lines[i] as string, 'td')
      out += '<table role="presentation"' + at('table') + '>\n<thead' + at('thead') + '>\n' + row(line, 'th') + '</thead>\n<tbody' + at('tbody') + '>' + body + '</tbody></table>\n'
      continue
    }
    const text = [line]
    let under = ''
    for (i++; i < lines.length && (lines[i] as string).trim(); i++) {
      const next = lines[i] as string
      const mark = /^ {0,3}(=+|-+)\s*$/.exec(next)?.[1]
      if (mark) {
        under = mark[0] === '=' ? 'h1' : 'h2'
        i++
        break
      }
      if (starts(next) || isTable(next, lines[i + 1] ?? '')) break
      text.push(next)
    }
    const all = say(text.map((part) => part.trimStart()).join('\n').trimEnd())
    if (under) out += '<' + under + at(under) + '>' + all + '</' + under + '>'
    else out += tight ? (out && !out.endsWith('\n') ? '\n' : '') + all : '<p' + at('p') + '>' + all + '</p>\n'
  }
  return out
}

/** at: the attributes of each element, such as ' style="color:red"'. */
export function markdown(source: string, at: Attributes): string {
  const links: Links = new Map()
  const text = source
    .replace(/\r\n?/g, '\n')
    // [name]: address "title"
    .replace(/^ {0,3}\[((?:\\.|[^[\]\\])+)\]: *\n? *(?:<([^<>\n]*)>|(\S+))(?:(?: +\n? *| *\n *)("[^"]*"|'[^']*'|\([^()]*\)))? *(?:\n+|$)/gm, (_all, label: string, inside: string | undefined, bare: string | undefined, name: string | undefined) => {
      const key = labelOf(label)
      if (!links.has(key)) links.set(key, { href: plain(inside ?? bare ?? ''), title: name && plain(name.slice(1, -1)) })
      return ''
    })
  return blocks(text.split('\n').map((line) => line.replace(/^\t+/, (tabs) => '    '.repeat(tabs.length))), at, links)
}
