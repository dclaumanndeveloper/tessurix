// Draws HTML with CSS as SVG: flexbox and blocks, text in lines, backgrounds, borders and shadows.
import { declarations, inherited, inlines, length, presets, split } from './css.mjs'
import { escape, styleText } from './renderer.mjs'

const graphemes = new Intl.Segmenter(undefined, { granularity: 'grapheme' })
const letters = (text) => [...graphemes.segment(text)].map(({ segment }) => segment)
const wide = '\\p{Script=Han}\\p{Script=Hiragana}\\p{Script=Katakana}'
// A line may end after a hyphen and between these letters, but never before the marks that close a phrase.
const turns = new RegExp(`(?<=[${wide}、。，．！？」』）])(?![、。，．！？」』）ーっッ])|(?<![「『（])(?=[${wide}])(?![、。，．！？」』）ーっッ])|(?<=\\p{L}[-–—])(?=\\p{L})`, 'u')
/** The ones that are drawn as pictures. The signs that are also letters, such as ©, stay with the font. */
export const emojis = /(\p{RGI_Emoji})/v
const names = { normal: 400, bold: 700, lighter: 300, bolder: 700 }
const warned = new Set()
const round = (value) => Math.round(value * 100) / 100
const root = {
  color: 'black',
  'font-family': 'Inter, sans-serif',
  'font-size': 16,
  'font-weight': 400,
  'font-style': 'normal',
  'line-height': 'normal',
  'letter-spacing': 0,
  'text-align': 'left',
  'text-transform': 'none',
  'text-shadow': 'none',
  'text-wrap': 'wrap',
  'white-space': 'normal',
  'word-break': 'normal',
  'overflow-wrap': 'normal',
  'text-decoration': '',
}
const edge = ['top', 'right', 'bottom', 'left']
const corner = ['top-left', 'top-right', 'bottom-right', 'bottom-left']

/**
 * tools.measure(text, font) gives the width for a font of 1px, and tools.metrics(font) { ascent, descent }.
 * tools.load(address) gives { href, width, height } of an image, and tools.emoji(text) the address of the picture of an emoji.
 */
export async function drawing(element, { width, height }, tools) {
  const view = { vw: width, vh: height }
  const boxes = []
  const sizes = new Map()
  const pictures = new Map()

  function styleOf(node, above) {
    const own = declarations((presets[node.tag] ?? '') + ';' + styleText(node.attrs.style))
    for (const name of own.unknown)
      if (!warned.has(name)) {
        warned.add(name)
        console.warn('[tessurix] CSS that images do not support: ' + name)
      }
    const style = own.style
    const em = length(style['font-size'], { em: above['font-size'], base: above['font-size'], ...view }) ?? above['font-size']
    const out = { ...Object.fromEntries(inherited.map((name) => [name, above[name]])), ...style, 'font-size': em }
    const weight = out['font-weight']
    out['font-weight'] = names[weight] ?? Number(weight)
    if (style['letter-spacing'] !== undefined) out['letter-spacing'] = length(style['letter-spacing'], { em, ...view }) ?? 0
    const line = style['line-height']
    // A number is a proportion, and goes to the children as one. The others become pixels.
    if (line !== undefined && line !== 'normal' && !/^[\d.]+$/.test(line)) out['line-height'] = length(line, { em, base: em, ...view }) + 'px'
    if (out.color === 'currentcolor' || out.color === 'currentColor') out.color = above.color
    const marks = split((style['text-decoration'] ?? '').replace('none', ''), ' ').filter((mark) => /^(underline|overline|line-through)$/.test(mark))
    out['text-decoration'] = style['text-decoration'] === 'none' ? '' : [...new Set([...split(above['text-decoration'], ' '), ...marks])].join(' ')
    return out
  }
  const fontOf = (style) => ({ family: style['font-family'], weight: style['font-weight'], italic: style['font-style'] !== 'normal' })
  const keyOf = ({ family, weight, italic }) => family + '|' + weight + '|' + italic
  function want(text, font) {
    const key = keyOf(font) + '|' + text
    if (!sizes.has(key)) sizes.set(key, tools.measure(text, font))
  }
  const widthOf = (text, style) => sizes.get(keyOf(fontOf(style)) + '|' + text) * style['font-size'] + letters(text).length * style['letter-spacing']
  function picture(address) {
    if (!pictures.has(address)) pictures.set(address, tools.load(address))
  }

  // ------------------------------------------------------------ tree
  function flat(items) {
    return items.flatMap((item) => (item?.fragment ? flat(item.items) : Array.isArray(item) ? flat(item) : [item]))
  }
  const isText = (item) => typeof item === 'string' || typeof item === 'number' || typeof item === 'bigint'
  const displayOf = (node, style) => style.display ?? (inlines.has(node.tag) || node.tag === 'img' || node.tag === 'svg' ? 'inline' : 'block')
  function build(node, above) {
    if (!node?.tag) throw Error('An image accepts only elements and text')
    const style = styleOf(node, above)
    const box = { node, style, kind: 'box', kids: [], cache: new Map() }
    boxes.push(box)
    const { attrs } = node
    if (node.tag === 'img' || node.tag === 'svg') {
      box.kind = node.tag
      for (const name of ['width', 'height']) if (attrs[name] != null && !style[name]) style[name] = String(attrs[name])
      if (node.tag === 'img') picture(String(attrs.src))
      return box
    }
    for (const layer of split(style['background-image'] ?? '')) if (layer.startsWith('url(')) picture(address(layer))
    const flex = /flex/.test(displayOf(node, style))
    box.flex = flex
    let line
    const add = (token) => {
      if (!line) box.kids.push((line = { kind: 'text', style: { ...style, 'background-image': undefined }, tokens: [], cache: new Map(), kids: [], clamp: style['line-clamp'], dots: style['text-overflow'] === 'ellipsis' && style.overflow === 'hidden' }))
      line.tokens.push(token)
    }
    const write = (text, own) => {
      for (const [i, part] of (tools.emoji ? text.split(emojis) : [text]).entries()) {
        const src = i % 2 ? tools.emoji(part) : undefined
        if (src) add({ box: build({ tag: 'img', attrs: { src, style: 'width:1em;height:1em' }, items: [] }, own), style: own, emoji: true })
        else if (part) add({ text: part, style: own })
      }
    }
    const inline = (item, own) => {
      if (isText(item)) return write(String(item), own)
      if (item?.tag === 'br') return add({ end: true, style: own })
      const next = styleOf(item, own)
      const display = displayOf(item, next)
      if (display === 'none') return
      if (display !== 'inline' || item.tag === 'img' || item.tag === 'svg') return add({ box: build(item, own), style: own })
      for (const child of flat(item.items)) inline(child, next)
    }
    for (const item of flat(node.items)) {
      if (isText(item)) {
        if (flex && !String(item).trim()) continue
        write(String(item), style)
        continue
      }
      if (!item?.tag) throw Error('An image accepts only elements and text')
      const display = displayOf(item, styleOf(item, style))
      if (display === 'none') continue
      if (!/^(block|flex|inline|inline-block|inline-flex)$/.test(display)) throw Error('Unsupported display in an image: ' + display)
      const out = declarations(styleText(item.attrs.style)).style.position === 'absolute'
      if (!flex && !out && display.startsWith('inline')) {
        inline(item, style)
        continue
      }
      // A line of text goes on after an element that is out of the flow.
      if (!out) line = undefined
      if (item.tag === 'br') continue
      // As an item of flexbox, an inline element is a block.
      const child = build(item, style)
      child.block = !flex
      box.kids.push(child)
      if (!out) line = undefined
    }
    return box
  }
  /** Words, spaces and line ends of a paragraph. Words in one group stay in the same line. */
  function tokens(box) {
    const groups = []
    const keep = /^pre/.test(box.style['white-space'])
    let space
    let glued = false
    let emoji = false
    const push = (token) => {
      if (glued && !space) groups.at(-1).parts.push(token)
      else groups.push({ space, parts: [token] })
      space = undefined
      glued = true
    }
    for (const { text, end, box: atom, style, emoji: drawn } of box.tokens) {
      if (end) {
        groups.push({ end: true, parts: [], style })
        space = undefined
        glued = false
        continue
      }
      if (atom) {
        // An emoji stays with the mark that opens before it, and with the one that closes after it.
        glued = !!drawn && glued && /[\p{Ps}\p{Pi}¿¡]$/u.test(groups.at(-1)?.parts.at(-1)?.text ?? '')
        push({ atom, style, emoji: drawn })
        glued = emoji = !!drawn
        continue
      }
      const cased = { uppercase: () => text.toUpperCase(), lowercase: () => text.toLowerCase(), capitalize: () => text.replaceAll(/(?<![\p{L}\p{N}'’])\p{L}/gu, (letter) => letter.toUpperCase()) }[style['text-transform']]?.() ?? text
      for (const part of cased.split(keep ? /(\n|[ \t]+)/ : /([ \t\r\n\f]+)/)) {
        if (!part) continue
        if (keep && part === '\n') {
          groups.push({ end: true, parts: [], style })
          space = undefined
          glued = false
        } else if (/^[ \t\r\n\f]+$/.test(part)) {
          if (keep) space = { count: (space?.count ?? 0) + part.replaceAll('\t', '        ').length, style }
          else if (groups.length && !groups.at(-1).end) space ??= { count: 1, style }
          want(' ', fontOf(style))
        } else {
          const pieces = style['word-break'] === 'break-all' ? letters(part) : style['word-break'] === 'keep-all' ? [part] : part.split(turns)
          for (const [i, piece] of pieces.entries()) {
            if (i || (emoji && !/^[\p{Pe}\p{Pf}!?.,;:…]/u.test(piece))) glued = false
            emoji = false
            want(piece, fontOf(style))
            push({ text: piece, style })
          }
        }
      }
      want('…', fontOf(style))
    }
    box.groups = groups
  }

  // ------------------------------------------------------------ text
  const heights = (style) => {
    const size = style['font-size']
    const font = tools.metrics(fontOf(style))
    // Whole pixels, as in the browsers.
    const ascent = Math.round(font.ascent * size)
    const natural = ascent + Math.round(font.descent * size)
    const line = style['line-height']
    const full = line === 'normal' ? natural : String(line).endsWith('px') ? Number.parseFloat(line) : Number(line) * size
    const above = ascent + (full - natural) / 2
    return { above, below: full - above }
  }
  /** An emoji goes a little below the line of the letters. */
  const lowered = ({ emoji, style }) => (emoji ? style['font-size'] / 10 : 0)
  const tokenWidth = (token) => (token.atom ? outer(token.atom).w : widthOf(token.text, token.style))
  const spaceWidth = (space) => (space ? widthOf(' ', space.style) * space.count : 0)
  function lines(box, limit) {
    const out = []
    let line = { parts: [], w: 0 }
    const finish = () => {
      out.push(line)
      line = { parts: [], w: 0 }
    }
    const wraps = !/^(nowrap|pre)$/.test(box.style['white-space']) && box.style['text-wrap'] !== 'nowrap'
    const breaks = /^(break-word|anywhere)$/.test(box.style['overflow-wrap']) || box.style['word-break'] === 'break-word'
    for (const { space, parts, end } of box.groups) {
      if (end) {
        finish()
        continue
      }
      let whole = parts.map((token) => ({ ...token, w: tokenWidth(token) }))
      const w = whole.reduce((sum, token) => sum + token.w, 0)
      let gap = spaceWidth(space)
      if (wraps && line.parts.length && line.w + gap + w > limit + 0.05) {
        finish()
        gap = 0
      }
      if (wraps && breaks && w > limit && whole.length === 1 && whole[0].text) {
        const [token] = whole
        const all = letters(token.text)
        const each = token.w / all.length
        const count = Math.max(1, Math.floor(limit / each))
        while (all.length > count) {
          line.parts.push({ ...token, text: all.splice(0, count).join(''), w: each * count })
          line.w = each * count
          finish()
        }
        whole = [{ ...token, text: all.join(''), w: each * all.length }]
      }
      if (gap && (line.parts.length || /^pre/.test(box.style['white-space']))) {
        line.parts.push({ text: ' '.repeat(space.count), style: space.style, w: gap, space: true })
        line.w += gap
      }
      for (const token of whole) {
        line.parts.push(token)
        line.w += token.w
      }
    }
    if (line.parts.length || !out.length) finish()
    const most = Number(box.clamp) || Infinity
    const cut = out.length > most
    out.length = Math.min(out.length, most)
    for (const [i, item] of out.entries()) if ((cut && i === out.length - 1) || (box.dots && item.w > limit + 0.05)) shorten(item, limit)
    return out
  }
  function shorten(line, limit) {
    const style = line.parts.at(-1)?.style
    if (!style) return
    const dots = widthOf('…', style)
    while (line.parts.length && line.w + dots > limit) {
      const last = line.parts.pop()
      line.w -= last.w
      if (last.atom || last.space) continue
      const all = letters(last.text)
      const each = last.w / all.length
      const count = Math.floor((limit - dots - line.w) / each)
      if (count > 0) {
        line.parts.push({ ...last, text: all.slice(0, count).join(''), w: each * count })
        line.w += each * count
        break
      }
    }
    while (line.parts.at(-1)?.space) line.w -= line.parts.pop().w
    line.parts.push({ text: '…', style, w: dots })
    line.w += dots
  }
  function paragraph(box, limit) {
    const key = round(limit)
    if (box.cache.has(key)) return box.cache.get(key)
    let list = lines(box, limit)
    if (box.style['text-wrap'] === 'balance' && list.length > 1 && list.length < 11) {
      let low = Math.max(...list.map((line) => line.w)) / 2
      let high = Math.min(limit, Math.max(...list.map((line) => line.w)))
      const count = list.length
      while (high - low > 1) {
        const middle = (low + high) / 2
        if (lines(box, middle).length > count) low = middle
        else high = middle
      }
      list = lines(box, high)
    }
    let h = 0
    const base = heights(box.style)
    for (const line of list) {
      let { above, below } = base
      for (const token of line.parts) {
        const own = token.atom ? { above: outer(token.atom).h - lowered(token), below: lowered(token) } : heights(token.style)
        above = Math.max(above, own.above)
        below = Math.max(below, own.below)
      }
      Object.assign(line, { y: h, base: h + above, h: above + below })
      h += above + below
    }
    const result = { lines: list, w: Math.max(0, ...list.map((line) => line.w)), h }
    box.cache.set(key, result)
    return result
  }

  // ------------------------------------------------------------ sizes
  const len = (box, name, base) => length(box.style[name], { em: box.style['font-size'], base, ...view })
  const sum = (box, kind, a, b, base) => (len(box, kind + '-' + a, base) ?? 0) + (len(box, kind + '-' + b, base) ?? 0)
  const lineOf = (box, side) => (/^(none|hidden)$/.test(box.style['border-' + side + '-style'] ?? 'none') ? 0 : (len(box, 'border-' + side + '-width') ?? 3))
  const inner = (box, pw) =>
    box.kind === 'text'
      ? { x: 0, y: 0, l: 0, t: 0 }
      : { x: sum(box, 'padding', 'left', 'right', pw) + lineOf(box, 'left') + lineOf(box, 'right'), y: sum(box, 'padding', 'top', 'bottom', pw) + lineOf(box, 'top') + lineOf(box, 'bottom'), l: (len(box, 'padding-left', pw) ?? 0) + lineOf(box, 'left'), t: (len(box, 'padding-top', pw) ?? 0) + lineOf(box, 'top') }
  const own = (box, name, base) => (box.kind === 'text' ? undefined : len(box, name, base))
  // The borders and the padding always fit.
  const between = (box, value, name, base) => Math.max(Math.min(value, own(box, 'max-' + name, base) ?? Infinity), own(box, 'min-' + name, base) ?? 0, inner(box)[name === 'width' ? 'x' : 'y'])
  /** Size with margins of an element inside a line of text. */
  function outer(box) {
    const { w, h } = size(box, { aw: Infinity })
    return { w: w + sum(box, 'margin', 'left', 'right'), h: h + sum(box, 'margin', 'top', 'bottom') }
  }
  /** w and h fix the size. aw is the room for the content, and pw and ph what a percentage refers to. */
  function size(box, { w, h, aw = Infinity, pw, ph, bare }, place = false) {
    if (box.kind === 'text') {
      if (w === undefined) aw = Math.max(aw, least(box))
      const text = paragraph(box, w ?? aw)
      return { w: w ?? Math.min(paragraph(box, Infinity).w, aw), h: h ?? text.h }
    }
    const key = [w, h, aw, pw, ph, bare].join()
    if (!place && box.cache.has(key)) return box.cache.get(key)
    if (w === undefined && aw < Infinity) aw = Math.max(aw, least(box))
    let fw = w ?? (bare === 'width' ? undefined : own(box, 'width', pw))
    let fh = h ?? (bare === 'height' ? undefined : own(box, 'height', ph))
    if (w === undefined && fw !== undefined) fw = between(box, fw, 'width', pw)
    if (h === undefined && fh !== undefined) fh = between(box, fh, 'height', ph)
    const ratio = proportion(box)
    if (ratio && fw === undefined && fh !== undefined) fw = between(box, fh * ratio, 'width', pw)
    if (ratio && fh === undefined && fw !== undefined) fh = between(box, fw / ratio, 'height', ph)
    let result
    if (box.kind !== 'box') {
      const natural = box.natural
      const nw = fw ?? between(box, Math.min(natural.width, Number.isFinite(aw) ? aw : natural.width), 'width', pw)
      result = { w: nw, h: fh ?? (ratio ? nw / ratio : natural.height) }
    } else {
      const pad = inner(box, pw)
      const content = (cw, ch) => {
        const found = flow(box, cw === undefined ? undefined : Math.max(0, cw - pad.x), ch === undefined ? undefined : Math.max(0, ch - pad.y), Math.max(0, aw - pad.x), pad)
        return { w: cw ?? found.w + pad.x, h: ch ?? found.h + pad.y }
      }
      result = content(fw, fh)
      // Percentages of the children refer to the width just found.
      if (fw === undefined) result = content(between(box, result.w, 'width', pw), fh)
      // A limit changes the room of the content, so it is arranged again.
      const cw = between(box, result.w, 'width', pw)
      const ch = between(box, result.h, 'height', ph)
      if ((fw === undefined && cw !== result.w) || (fh === undefined && ch !== result.h)) {
        const again = content(fw ?? (cw !== result.w ? cw : undefined), fh)
        const last = between(box, again.h, 'height', ph)
        result = fh === undefined && last !== again.h ? content(again.w, last) : again
      }
    }
    box.cache.set(key, result)
    return result
  }
  function proportion(box) {
    const text = box.style['aspect-ratio']
    if (text && text !== 'auto') {
      const [a, b = 1] = text.replace('auto', '').split('/').map(Number)
      return a / b
    }
    return box.natural?.width && box.natural.height ? box.natural.width / box.natural.height : undefined
  }
  /** The narrowest that a box can be, or its content when it has a width. */
  function least(box, content) {
    const key = content ? 'leastContent' : 'least'
    if (box[key] !== undefined) return box[key]
    let value
    if (box.kind === 'text')
      value = /^(nowrap|pre)$/.test(box.style['white-space'])
        ? paragraph(box, Infinity).w
        : Math.max(0, ...box.groups.map(({ parts }) => parts.reduce((all, token) => all + tokenWidth(token), 0)))
    else {
      const fixed = content ? undefined : own(box, 'width')
      if (fixed !== undefined) value = fixed
      else if (box.kind !== 'box') value = size(box, {}).w
      else {
        const each = box.kids.filter((kid) => !out(kid)).map((kid) => least(kid) + (kid.kind === 'text' ? 0 : sum(kid, 'margin', 'left', 'right')))
        const along = box.flex && !/column/.test(box.style['flex-direction'] ?? 'row') && (box.style['flex-wrap'] ?? 'nowrap') === 'nowrap'
        value = (along ? each.reduce((all, item) => all + item, 0) + (len(box, 'column-gap') ?? 0) * Math.max(0, each.length - 1) : Math.max(0, ...each)) + inner(box).x
      }
      value = between(box, value, 'width')
    }
    box[key] = value
    return value
  }
  const out = (box) => box.kind !== 'text' && box.style.position === 'absolute'
  const first = (box) => {
    if (box.kind === 'text') return box.w === undefined ? 0 : paragraph(box, box.w).lines[0].base
    const kid = box.kids.find((item) => !out(item))
    if (!kid || box.kind !== 'box') return box.h
    size(box, { w: box.w, h: box.h }, true)
    return kid.y + first(kid)
  }

  // ------------------------------------------------------------ flexbox
  /** Places the children and gives the size of the content. A block is a column whose items keep their height. */
  function flow(box, cw, ch, aw, pad) {
    const { style } = box
    const direction = box.flex ? (style['flex-direction'] ?? 'row') : 'column'
    const row = direction.startsWith('row')
    const wrap = box.flex ? (style['flex-wrap'] ?? 'nowrap') : 'nowrap'
    const [mainName, crossName] = row ? ['width', 'height'] : ['height', 'width']
    const [low, high, top, bottom] = row ? ['left', 'right', 'top', 'bottom'] : ['top', 'bottom', 'left', 'right']
    const [start, end] = direction.endsWith('reverse') ? [high, low] : [low, high]
    const main = row ? cw : ch
    const cross = row ? ch : cw
    const gap = box.flex ? (len(box, row ? 'column-gap' : 'row-gap', main) ?? 0) : 0
    const apart = box.flex ? (len(box, row ? 'row-gap' : 'column-gap', cross) ?? 0) : 0
    const base = { pw: cw, ph: ch }
    const items = box.kids.filter((kid) => !out(kid)).map((kid) => {
      const text = kid.kind === 'text'
      const margin = Object.fromEntries(edge.map((side) => [side, text ? 0 : (len(kid, 'margin-' + side, cw) ?? 0)]))
      const auto = Object.fromEntries(edge.map((side) => [side, !text && kid.style['margin-' + side] === 'auto']))
      let align = (text ? undefined : kid.style['align-self']) ?? 'auto'
      if (align === 'auto') align = (box.flex && style['align-items']) || 'stretch'
      if (align === 'normal') align = 'stretch'
      return { kid, margin, auto, align, stretch: align === 'stretch' && own(kid, crossName, cross) === undefined && !auto[top] && !auto[bottom] && kid.kind !== 'img' && kid.kind !== 'svg', grow: box.flex && !text ? Number(kid.style['flex-grow'] ?? 0) : 0, shrink: !box.flex ? 0 : text ? 1 : Number(kid.style['flex-shrink'] ?? 1), order: text ? 0 : Number(kid.style.order ?? 0) }
    })
    items.sort((a, b) => a.order - b.order)
    // The margins of two blocks share the same space.
    if (!box.flex) for (const [i, item] of items.entries()) if (i) item.margin.top = Math.max(0, item.margin.top - items[i - 1].margin.bottom)
    const sideways = (item) => item.margin[top] + item.margin[bottom]
    const along = (item) => item.margin[start] + item.margin[end]
    for (const item of items) {
      const { kid } = item
      const chosen = kid.kind === 'text' || !box.flex ? undefined : kid.style['flex-basis']
      let basis = chosen && chosen !== 'auto' && chosen !== 'content' ? len(kid, 'flex-basis', main) : undefined
      if (basis === undefined && chosen !== 'content' && !chosen?.endsWith('%')) basis = own(kid, mainName, main)
      const wide = row ? {} : item.stretch && cross !== undefined && wrap === 'nowrap' ? { w: between(kid, Math.max(0, cross - sideways(item)), 'width', cw) } : { aw: Math.max(0, (cw ?? aw) - sideways(item)) }
      const natural = () => size(kid, { ...base, ...wide, bare: mainName })[mainName[0]]
      if (row && main === undefined) item.full = between(kid, own(kid, 'width') ?? natural(), 'width', cw)
      item.basis = basis ?? (row && kid.kind !== 'text' && proportion(kid) && item.stretch && cross !== undefined ? size(kid, { ...base, h: cross - sideways(item) }).w : natural())
      const limit = own(kid, 'min-' + mainName, main)
      const hidden = kid.kind !== 'text' && (kid.style.overflow ?? 'visible') !== 'visible'
      item.min = Math.max(row ? inner(kid, cw).x : inner(kid, cw).y, limit ?? (hidden || !box.flex ? 0 : Math.min(row ? least(kid, true) : natural(), own(kid, mainName, main) ?? Infinity)))
      item.max = own(kid, 'max-' + mainName, main) ?? Infinity
      item.main = Math.max(item.min, Math.min(item.max, item.basis))
    }
    const rows = [[]]
    const limit = main ?? (row ? aw : Infinity)
    let used = 0
    for (const item of items) {
      const need = item.main + along(item)
      if (wrap !== 'nowrap' && rows.at(-1).length && used + gap + need > limit + 0.05) {
        rows.push([])
        used = 0
      }
      used += (rows.at(-1).length ? gap : 0) + need
      rows.at(-1).push(item)
    }
    const total = (list, key) => list.reduce((all, item) => all + item[key] + along(item), 0) + gap * Math.max(0, list.length - 1)
    // The width that fits the content does not depend on flex-basis.
    const length_ = main ?? (row ? Math.min(total(items, 'full'), aw) : Math.max(0, ...rows.map((list) => total(list, 'main'))))
    for (const list of rows) {
      const grows = total(list, 'main') < length_
      const open = new Set(list.filter((item) => (grows ? item.grow > 0 && item.basis <= item.main : item.shrink > 0 && item.basis >= item.main)))
      while (open.size && (main !== undefined || row)) {
        const room = length_ - list.reduce((all, item) => all + (open.has(item) ? item.basis : item.main) + along(item), 0) - gap * (list.length - 1)
        const weight = (item) => (grows ? item.grow : item.shrink * Math.max(0, item.basis - inner(item.kid, cw)[row ? 'x' : 'y']))
        const all = [...open].reduce((value, item) => value + weight(item), 0)
        if (!all) break
        const share = grows && all < 1 ? room : room / all
        let off = 0
        for (const item of open) {
          item.wish = item.basis + share * weight(item)
          item.main = Math.max(item.min, Math.min(item.max, item.wish))
          off += item.main - item.wish
        }
        const done = [...open].filter((item) => (off === 0 ? true : off > 0 ? item.main > item.wish : item.main < item.wish))
        for (const item of done) open.delete(item)
      }
    }
    for (const list of rows) {
      for (const item of list) {
        const { kid } = item
        const known = row
          ? { w: item.main }
          : { h: item.main, ...(item.stretch && cross !== undefined && wrap === 'nowrap' ? { w: between(kid, Math.max(0, cross - sideways(item)), 'width', cw) } : { aw: Math.max(0, (cw ?? aw) - sideways(item)) }) }
        const found = size(kid, { ...base, ...known })
        item.cross = found[crossName[0]]
        if (item.align === 'baseline' && row) {
          Object.assign(kid, { w: item.main, h: item.cross })
          item.base = item.margin.top + first(kid)
        } else if (item.align === 'baseline') item.base = item.margin.left
      }
      const line = Math.max(0, ...list.map((item) => item.base ?? 0))
      for (const item of list) item.down = item.base === undefined ? 0 : line - item.base
      list.cross = Math.max(0, ...list.map((item) => item.cross + sideways(item) + item.down))
    }
    const thick = rows.reduce((all, list) => all + list.cross, 0) + apart * (rows.length - 1)
    if (rows.length === 1 && wrap === 'nowrap' && cross !== undefined) rows[0].cross = cross
    let spare = cross === undefined ? 0 : cross - rows.reduce((all, list) => all + list.cross, 0) - apart * (rows.length - 1)
    let content = style['align-content'] ?? 'normal'
    if (/^(normal|stretch)$/.test(content)) {
      if (spare > 0) for (const list of rows) list.cross += spare / rows.length
      spare = Math.min(0, spare)
      content = 'start'
    }
    let [at, step] = spread(content, spare, rows.length)
    const size_ = cross ?? thick
    for (const list of rows) {
      const autos = list.reduce((all, { auto }) => all + auto[start] + auto[end], 0)
      const room = length_ - total(list, 'main')
      const each = autos && room > 0 ? room / autos : 0
      const [begin, more] = spread(box.flex ? (style['justify-content'] ?? 'start') : 'start', autos && room > 0 ? 0 : room, list.length, direction.endsWith('reverse'))
      let x = begin
      for (const item of list) {
        const { kid, margin, auto } = item
        if (item.stretch && kid.kind !== 'text') item.cross = between(kid, Math.max(0, list.cross - sideways(item)), crossName, cross)
        const free = list.cross - item.cross - sideways(item)
        const sides = auto[top] + auto[bottom]
        const shift = sides ? (auto[top] && free > 0 ? free / sides : 0) : /^(flex-)?end$/.test(item.align) ? free : item.align === 'center' ? free / 2 : item.down
        x += margin[start] + (auto[start] ? each : 0)
        // Text fills the line, so that text-align has room.
        if (!row && kid.kind === 'text' && item.stretch) item.cross = list.cross
        const place = [direction.endsWith('reverse') ? length_ - x - item.main : x, at + margin[top] + shift]
        if (wrap === 'wrap-reverse') place[1] = size_ - place[1] - item.cross
        const [left, down] = row ? place : [place[1], place[0]]
        Object.assign(kid, { x: pad.l + left, y: pad.t + down, w: row ? item.main : item.cross, h: row ? item.cross : item.main, pw: cw, ph: ch })
        x += item.main + margin[end] + (auto[end] ? each : 0) + gap + more
      }
      at += list.cross + apart + step
    }
    return row ? { w: length_, h: size_ } : { w: size_, h: length_ }
  }
  /** Where the first item starts, and the space added after each one. */
  function spread(name, room, count, reverse) {
    if (name === 'center') return [room / 2, 0]
    if (/^((flex-)?end|right)$/.test(name)) return [room, 0]
    // Without room, these two begin at the left or at the top, even when the order is the opposite one.
    if (room <= 0) return [reverse && /^space-(around|evenly)$/.test(name) ? room : 0, 0]
    if (name === 'space-between') return [0, count > 1 ? room / (count - 1) : 0]
    if (name === 'space-around') return [room / count / 2, room / count]
    if (name === 'space-evenly') return [room / (count + 1), room / (count + 1)]
    return [0, 0]
  }
  /** Fixes the size of a box and arranges its children. frame is the box that position: absolute refers to. */
  function settle(box, x, y, frame) {
    box.ax = x
    box.ay = y
    if (box.kind === 'text') {
      for (const line of paragraph(box, Math.max(box.w, 0)).lines) {
        const room = box.w - line.w
        let left = { right: room, end: room, center: room / 2 }[box.style['text-align']] ?? 0
        for (const token of line.parts) {
          token.x = left
          left += token.w
          if (!token.atom) continue
          const { atom } = token
          const { w, h } = size(atom, { aw: Infinity })
          const full = outer(atom)
          Object.assign(atom, { w, h, x: token.x + (len(atom, 'margin-left') ?? 0), y: line.base - full.h + lowered(token) + (len(atom, 'margin-top') ?? 0) })
          settle(atom, x + atom.x, y + atom.y, frame)
        }
      }
      return
    }
    if (box.kind !== 'box') return
    const { w, h, pw, ph } = box
    size(box, { w, h, pw, ph }, true)
    const here = /^(relative|absolute)$/.test(box.style.position ?? '') || box.style.transform ? { x: x + lineOf(box, 'left'), y: y + lineOf(box, 'top'), w: w - lineOf(box, 'left') - lineOf(box, 'right'), h: h - lineOf(box, 'top') - lineOf(box, 'bottom') } : frame
    for (const kid of box.kids) {
      if (out(kid)) {
        const [t, r, b, l] = edge.map((side, i) => len(kid, side, i % 2 ? here.w : here.h))
        const [mt, mr, mb, ml] = edge.map((side) => len(kid, 'margin-' + side, here.w) ?? 0)
        const base = { pw: here.w, ph: here.h }
        const fixed = {
          ...(l !== undefined && r !== undefined && own(kid, 'width', here.w) === undefined && kid.kind === 'box' ? { w: Math.max(0, here.w - l - r - ml - mr) } : {}),
          ...(t !== undefined && b !== undefined && own(kid, 'height', here.h) === undefined && kid.kind === 'box' ? { h: Math.max(0, here.h - t - b - mt - mb) } : {}),
        }
        const found = size(kid, { ...base, ...fixed, aw: Math.max(0, here.w - (l ?? 0) - (r ?? 0) - ml - mr) })
        Object.assign(kid, found, base)
        // Without an address of its own, it stays where the parent would put it.
        const pad = inner(box, pw)
        const row = box.flex && !/column/.test(box.style['flex-direction'] ?? 'row')
        const rest = (name, room) => (box.flex ? spread(box.style[name] ?? 'start', room, 1)[0] : 0)
        const still = { x: pad.l + rest(row ? 'justify-content' : 'align-items', w - pad.x - kid.w), y: pad.t + rest(row ? 'align-items' : 'justify-content', h - pad.y - kid.h) }
        const middle = (a, z, room, one, two) => (a !== undefined && z !== undefined && kid.style['margin-' + one] === 'auto' && kid.style['margin-' + two] === 'auto' ? (room - a - z) / 2 : 0)
        const ax = l !== undefined ? here.x + l + ml + middle(l, r, here.w - kid.w, 'left', 'right') : r !== undefined ? here.x + here.w - r - mr - kid.w : x + still.x + ml
        const ay = t !== undefined ? here.y + t + mt + middle(t, b, here.h - kid.h, 'top', 'bottom') : b !== undefined ? here.y + here.h - b - mb - kid.h : y + still.y + mt
        Object.assign(kid, { x: ax - x, y: ay - y })
      } else if (kid.kind !== 'text' && kid.style.position === 'relative') {
        kid.x += len(kid, 'left', w) ?? -(len(kid, 'right', w) ?? 0)
        kid.y += len(kid, 'top', h) ?? -(len(kid, 'bottom', h) ?? 0)
      }
      settle(kid, x + kid.x, y + kid.y, here)
    }
  }

  // ------------------------------------------------------------ drawing
  const defs = []
  let count = 0
  const define = (tag, attrs, inside) => {
    const id = 'tx' + ++count
    defs.push('<' + tag + ' id="' + id + '"' + attrs + '>' + inside + '</' + tag + '>')
    return 'url(#' + id + ')'
  }
  const attr = (list) => Object.entries(list).map(([name, value]) => (value === undefined ? '' : ' ' + name + '="' + escape(typeof value === 'number' ? round(value) : value) + '"')).join('')
  function shape(x, y, w, h, radius) {
    if (!radius.some((r) => r > 0)) return 'M' + [x, y].map(round) + 'h' + round(w) + 'v' + round(h) + 'h' + round(-w) + 'z'
    const [a, b, c, d] = radius.map((r) => Math.max(0, r))
    const arc = (r, dx, dy) => 'a' + [r, r, 0, 0, 1, dx, dy].map(round).join(' ')
    return 'M' + round(x + a) + ' ' + round(y) + 'H' + round(x + w - b) + arc(b, b, b) + 'V' + round(y + h - c) + arc(c, -c, c) + 'H' + round(x + d) + arc(d, -d, -d) + 'V' + round(y + a) + arc(a, a, -a) + 'z'
  }
  function radii(box) {
    const list = corner.map((name) => len(box, 'border-' + name + '-radius', Math.min(box.w, box.h)) ?? 0)
    const [a, b, c, d] = list
    const factor = Math.min(1, box.w / (a + b || 1), box.w / (c + d || 1), box.h / (a + d || 1), box.h / (b + c || 1))
    return list.map((r) => r * factor)
  }
  const blur = (deviation) => define('filter', ' x="-100%" y="-100%" width="300%" height="300%"', '<feGaussianBlur stdDeviation="' + round(deviation) + '"/>')
  function shadows(text, box) {
    return split(text === 'none' ? '' : (text ?? '')).map((item) => {
      const parts = split(item, ' ')
      const sizes_ = parts.filter((part) => /^[+-]?[\d.]/.test(part)).map((part) => length(part, { em: box.style['font-size'], ...view }))
      const color = parts.find((part) => part !== 'inset' && !/^[+-]?[\d.]/.test(part)) ?? box.style.color
      return { x: sizes_[0] ?? 0, y: sizes_[1] ?? 0, blur: sizes_[2] ?? 0, spread: sizes_[3] ?? 0, color, inset: parts.includes('inset') }
    })
  }
  function stops(list, reach, box) {
    const all = []
    for (const item of list) {
      const parts = split(item, ' ')
      const places = parts.filter((part) => /^[+-]?[\d.]/.test(part))
      const color = parts.find((part) => !places.includes(part))
      if (!color) throw Error('Unsupported gradient in an image: ' + item)
      for (const place of places.length ? places : [undefined]) all.push({ color, at: place === undefined ? undefined : length(place, { base: reach, em: box.style['font-size'], ...view }) / (reach || 1) })
    }
    if (all.length < 2) throw Error('A gradient needs two colors')
    all[0].at ??= 0
    all.at(-1).at ??= 1
    for (let i = 1, last = all[0].at; i < all.length; i++) {
      if (all[i].at === undefined) {
        const next = all.findIndex((stop, j) => j > i && stop.at !== undefined)
        const from = all[i - 1].at
        const count_ = next - i + 1
        for (let j = i; j < next; j++) all[j].at = from + ((all[next].at - from) * (j - i + 1)) / count_
      }
      last = all[i].at = Math.max(last, all[i].at)
    }
    // Transparent takes the color of its neighbor, so that the passage does not turn gray.
    return all.flatMap((stop, i) => (stop.color === 'transparent' ? [all[i - 1], all[i + 1]].filter(Boolean).map((other) => ({ at: stop.at, color: other.color, clear: true })) : [stop]))
  }
  const paintStops = (list, scale = 1) => list.map(({ at, color, clear }) => '<stop offset="' + round((at / scale) * 100) + '%" stop-color="' + escape(color) + '"' + (clear ? ' stop-opacity="0"' : '') + '/>').join('')
  const names_ = { left: '0%', center: '50%', right: '100%', top: '0%', bottom: '100%' }
  function position(text, w, h) {
    let [a, b] = split(text || '50% 50%', ' ')
    if (/^(top|bottom)$/.test(a) || /^(left|right)$/.test(b)) [a, b] = [b ?? 'center', a]
    return [names_[a] ?? a, names_[b ?? 'center'] ?? b].map((value, i) => ({ value, base: i ? h : w }))
  }
  function gradient(text, x, y, w, h, box) {
    const [, repeat, kind, inside] = /^(repeating-)?(linear|radial)-gradient\((.*)\)$/s.exec(text) ?? []
    if (!kind) throw Error('Unsupported background in an image: ' + text)
    const list = split(inside)
    const units_ = ' gradientUnits="userSpaceOnUse"' + (repeat ? ' spreadMethod="repeat"' : '')
    if (kind === 'linear') {
      let dx = 0
      let dy = 1
      const turn = /^([+-]?[\d.]+)(deg|rad|turn|grad)$/.exec(list[0])
      if (turn) {
        const angle = Number(turn[1]) * { deg: Math.PI / 180, rad: 1, turn: Math.PI * 2, grad: Math.PI / 200 }[turn[2]]
        ;[dx, dy] = [Math.sin(angle), -Math.cos(angle)]
      } else if (list[0].startsWith('to ')) {
        const sx = /right/.test(list[0]) ? 1 : /left/.test(list[0]) ? -1 : 0
        const sy = /bottom/.test(list[0]) ? 1 : /top/.test(list[0]) ? -1 : 0
        ;[dx, dy] = sx && sy ? [sx * h, sy * w] : [sx, sy]
        const size_ = Math.hypot(dx, dy) || 1
        dx /= size_
        dy /= size_
      }
      if (turn || list[0].startsWith('to ')) list.shift()
      const reach = Math.abs(w * dx) + Math.abs(h * dy)
      const all = stops(list, reach, box)
      const scale = repeat ? all.at(-1).at || 1 : 1
      const [cx, cy] = [x + w / 2 - (dx * reach) / 2, y + h / 2 - (dy * reach) / 2]
      return define('linearGradient', units_ + attr({ x1: cx, y1: cy, x2: cx + dx * reach * scale, y2: cy + dy * reach * scale }), paintStops(all, scale))
    }
    let head = ''
    if (/^(circle|ellipse|closest|farthest|at )|^[\d.]+\w* ?([\d.]+\w* )?(at .*)?$/.test(list[0])) head = list.shift()
    const [form, spot] = head.split(/(?:^|\s)at\s/)
    const [px, py] = position(spot, w, h).map(({ value, base }) => length(value, { base, em: box.style['font-size'], ...view }))
    const near = /closest/.test(form)
    const pick = near ? Math.min : Math.max
    const side = [pick(Math.abs(px), Math.abs(w - px)), pick(Math.abs(py), Math.abs(h - py))]
    const given = split(form, ' ').filter((part) => /^[\d.]/.test(part))
    let [rx, ry] = side
    if (given.length) [rx, ry] = [0, 1].map((i) => length(given[i] ?? given[0], { base: i ? h : w, em: box.style['font-size'], ...view }))
    else if (/circle/.test(form)) rx = ry = /side/.test(form) ? pick(...side) : Math.hypot(...side)
    else if (!/side/.test(form)) [rx, ry] = [rx * Math.SQRT2, ry * Math.SQRT2]
    const all = stops(list, rx, box)
    const scale = repeat ? all.at(-1).at || 1 : 1
    return define('radialGradient', units_ + ' cx="0" cy="0" r="' + round(Math.max(rx, 0.01) * scale) + '" gradientTransform="translate(' + round(x + px) + ' ' + round(y + py) + ') scale(1 ' + (rx ? ry / rx : 1) + ')"', paintStops(all, scale))
  }
  const address = (text) => /^url\(\s*['"]?(.*?)['"]?\s*\)$/s.exec(text)?.[1]
  /** Paint of each layer, from the back to the front. */
  function layers(box, x, y) {
    const { style, w, h } = box
    const pieces = split(style['background-image'] === 'none' ? '' : (style['background-image'] ?? ''))
    const pick = (name, i, other) => {
      const list = split(style['background-' + name] ?? '')
      return list.length ? list[i % list.length] : other
    }
    return pieces
      .map((image, i) => {
        const natural = image.startsWith('url(') ? pictures.get(address(image)) : undefined
        const wish = split(pick('size', i, 'auto'), ' ')
        let tw = w
        let th = h
        if (natural) [tw, th] = [natural.width, natural.height]
        if (/^(cover|contain)$/.test(wish[0])) {
          const factor = Math[wish[0] === 'cover' ? 'max' : 'min'](w / tw, h / th)
          ;[tw, th] = [tw * factor, th * factor]
        } else {
          const a = length(wish[0], { base: w, em: style['font-size'], ...view })
          const b = length(wish[1] ?? 'auto', { base: h, em: style['font-size'], ...view })
          const ratio = natural ? natural.width / natural.height : undefined
          ;[tw, th] = [a ?? (b !== undefined && ratio ? b * ratio : tw), b ?? (a !== undefined && ratio ? a / ratio : th)]
        }
        const [left, top] = position(pick('position', i, '0% 0%'), w - tw, h - th).map(({ value, base }) => length(value, { base, em: style['font-size'], ...view }))
        const [ox, oy] = [x + left, y + top]
        const repeat = pick('repeat', i, 'repeat')
        if (!natural && tw === w && th === h && !left && !top) return { fill: gradient(image, x, y, w, h, box) }
        // What does not repeat, or already covers the box, is drawn in a piece of the size of the box.
        const single = [/no-repeat|repeat-y/.test(repeat) || (left <= 0 && left + tw >= w), /no-repeat|repeat-x/.test(repeat) || (top <= 0 && top + th >= h)]
        const cell = { x: single[0] ? x : ox, y: single[1] ? y : oy, width: single[0] ? w : tw, height: single[1] ? h : th }
        const tile = natural ? '<image' + attr({ x: ox - cell.x, y: oy - cell.y, width: tw, height: th, preserveAspectRatio: 'none', href: natural.href }) + '/>' : '<rect' + attr({ x: ox - cell.x, y: oy - cell.y, width: tw, height: th, fill: gradient(image, ox - cell.x, oy - cell.y, tw, th, box) }) + '/>'
        return { fill: define('pattern', ' patternUnits="userSpaceOnUse"' + attr(cell), tile) }
      })
      .reverse()
  }
  function borders(box, x, y, radius) {
    const widths = edge.map((side) => lineOf(box, side))
    if (!widths.some(Boolean)) return ''
    const colors = edge.map((side) => (box.style['border-' + side + '-color'] ?? 'currentcolor').replace(/^currentcolor$/i, box.style.color))
    const styles = edge.map((side) => box.style['border-' + side + '-style'])
    const same = (list) => list.every((item) => item === list[0])
    const { w, h } = box
    if (same(widths) && same(colors) && same(styles)) {
      const b = widths[0]
      const dash = { dashed: [b * 3, b * 3], dotted: [0.01, b * 2] }[styles[0]]
      return '<path' + attr({ d: shape(x + b / 2, y + b / 2, w - b, h - b, radius.map((r) => r - b / 2)), fill: 'none', stroke: colors[0], 'stroke-width': b, 'stroke-dasharray': dash?.map(round).join(' '), 'stroke-linecap': styles[0] === 'dotted' ? 'round' : undefined }) + '/>'
    }
    const [t, r, b, l] = widths
    const inside = shape(x + l, y + t, w - l - r, h - t - b, [radius[0] - Math.max(t, l), radius[1] - Math.max(t, r), radius[2] - Math.max(b, r), radius[3] - Math.max(b, l)])
    const clip = define('clipPath', '', '<path clip-rule="evenodd" d="' + shape(x, y, w, h, radius) + inside + '"/>')
    // Each side ends in the diagonal of the corner, and goes to the middle when the corners are round.
    const deep = Math.max(...radius)
    const cut = (first_, second) => (deep ? [Math.max(first_, (deep * first_) / (Math.max(first_, second) || 1)), Math.max(second, (deep * second) / (Math.max(first_, second) || 1))] : [first_, second])
    const [tl, tr, br, bl] = [cut(l, t), cut(r, t), cut(r, b), cut(l, b)]
    const points = [
      [[x, y], [x + w, y], [x + w - tr[0], y + tr[1]], [x + tl[0], y + tl[1]]],
      [[x + w, y], [x + w, y + h], [x + w - br[0], y + h - br[1]], [x + w - tr[0], y + tr[1]]],
      [[x + w, y + h], [x, y + h], [x + bl[0], y + h - bl[1]], [x + w - br[0], y + h - br[1]]],
      [[x, y + h], [x, y], [x + tl[0], y + tl[1]], [x + bl[0], y + h - bl[1]]],
    ]
    return '<g clip-path="' + clip + '">' + points.map((list, i) => (widths[i] ? '<polygon' + attr({ points: list.map((point) => point.map(round).join()).join(' '), fill: colors[i] }) + '/>' : '')).join('') + '</g>'
  }
  function transformation(box, x, y) {
    const text = box.style.transform
    if (!text || text === 'none') return
    const [ox, oy] = position(box.style['transform-origin'], box.w, box.h).map(({ value, base }) => length(value, { base, ...view }))
    const list = [...text.matchAll(/([a-zA-Z]+)\(([^)]*)\)/g)].map(([, name, inside]) => {
      const values = inside.split(/\s*,\s*|\s+/).filter(Boolean)
      const size_ = (value, base) => length(value ?? '0', { base, em: box.style['font-size'], ...view })
      const angle = (value) => {
        const [, amount, unit] = /^([+-]?[\d.]+)(deg|rad|turn|grad)?$/.exec(value) ?? []
        return Number(amount) * ({ rad: 180 / Math.PI, turn: 360, grad: 0.9 }[unit] ?? 1)
      }
      if (name === 'translate') return 'translate(' + size_(values[0], box.w) + ' ' + size_(values[1], box.h) + ')'
      if (name === 'translateX') return 'translate(' + size_(values[0], box.w) + ' 0)'
      if (name === 'translateY') return 'translate(0 ' + size_(values[0], box.h) + ')'
      if (name === 'scale') return 'scale(' + values.join(' ') + ')'
      if (name === 'scaleX') return 'scale(' + values[0] + ' 1)'
      if (name === 'scaleY') return 'scale(1 ' + values[0] + ')'
      if (/^rotateZ?$/.test(name)) return 'rotate(' + angle(values[0]) + ')'
      if (name === 'skewX' || name === 'skewY') return name + '(' + angle(values[0]) + ')'
      if (name === 'skew') return 'skewX(' + angle(values[0]) + ') skewY(' + angle(values[1] ?? '0') + ')'
      if (name === 'matrix') return 'matrix(' + values.join(' ') + ')'
      throw Error('Unsupported transform in an image: ' + name)
    })
    return ['translate(' + round(x + ox) + ' ' + round(y + oy) + ')', ...list, 'translate(' + round(-x - ox) + ' ' + round(-y - oy) + ')'].join(' ')
  }
  function words(box, x, y, fill) {
    let html = ''
    for (const line of paragraph(box, Math.max(box.w, 0)).lines) {
      const runs = []
      for (const token of line.parts) {
        const last = runs.at(-1)
        if (token.atom) runs.push({ atom: token.atom })
        else if (last && last.style === token.style) last.text += token.text
        else runs.push({ x: token.x, text: token.text, style: token.style })
      }
      for (const { atom, x: left, text, style } of runs) {
        if (atom) {
          html += paint(atom, x + atom.x, y + atom.y, fill)
          continue
        }
        if (!text.trim() && !style['text-decoration']) continue
        const { family, weight, italic } = tools.face(fontOf(style))
        const write = (more) =>
          '<text xml:space="preserve"' +
          attr({ x: x + left, y: y + line.base, 'font-family': family, 'font-size': style['font-size'], 'font-weight': weight, 'font-style': italic ? 'italic' : undefined, 'letter-spacing': style['letter-spacing'] || undefined, 'text-decoration': style['text-decoration'] || undefined, ...more }) +
          '>' + escape(text) + '</text>'
        for (const shadow of shadows(style['text-shadow'], { style }).reverse())
          html += '<g' + attr({ transform: 'translate(' + shadow.x + ' ' + shadow.y + ')', filter: shadow.blur ? blur(shadow.blur / 2) : undefined }) + '>' + write({ fill: shadow.color }) + '</g>'
        html += write({ fill: fill ?? style.color })
      }
    }
    return html
  }
  function paint(box, x, y, fill) {
    if (box.kind === 'text') return words(box, x, y, fill)
    const { style, w, h, node } = box
    const radius = radii(box)
    const d = shape(x, y, w, h, radius)
    let html = ''
    const all = shadows(style['box-shadow'], box)
    const beyond = shape(x - 1e4, y - 1e4, w + 2e4, h + 2e4, [0, 0, 0, 0])
    for (const { x: dx, y: dy, blur: soft, spread: more, color } of all.filter(({ inset }) => !inset).reverse()) {
      const clip = define('clipPath', '', '<path clip-rule="evenodd" d="' + beyond + d + '"/>')
      html += '<g clip-path="' + clip + '"><path' + attr({ d: shape(x + dx - more, y + dy - more, w + 2 * more, h + 2 * more, radius.map((r) => (r ? r + more : 0))), fill: color, filter: soft ? blur(soft / 2) : undefined }) + '/></g>'
    }
    const texts = style['background-clip'] === 'text'
    const paints = layers(box, x, y)
    if (texts) fill = paints.at(-1)?.fill ?? style['background-color'] ?? fill
    else {
      const color = style['background-color']
      if (color && color !== 'transparent') html += '<path' + attr({ d, fill: color.replace(/^currentcolor$/i, style.color) }) + '/>'
      for (const layer of paints) html += '<path' + attr({ d, fill: layer.fill }) + '/>'
    }
    for (const { x: dx, y: dy, blur: soft, spread: more, color } of all.filter(({ inset }) => inset).reverse())
      html += '<g clip-path="' + define('clipPath', '', '<path d="' + d + '"/>') + '"><path fill-rule="evenodd"' + attr({ d: beyond + shape(x + dx + more, y + dy + more, w - 2 * more, h - 2 * more, radius.map((r) => r - more)), fill: color, filter: soft ? blur(soft / 2) : undefined }) + '/></g>'
    const pad = inner(box, box.pw)
    const [cx, cy, cw, ch] = [x + pad.l, y + pad.t, Math.max(0, w - pad.x), Math.max(0, h - pad.y)]
    let inside = ''
    if (box.kind === 'img') {
      const fit = { cover: 'xMidYMid slice', contain: 'xMidYMid meet', 'scale-down': 'xMidYMid meet' }[style['object-fit']] ?? 'none'
      inside = '<image' + attr({ x: cx, y: cy, width: cw, height: ch, preserveAspectRatio: fit, href: box.natural.href }) + '/>'
    } else if (box.kind === 'svg') inside = tools.render({ ...node, attrs: { ...node.attrs, class: undefined, style: undefined, x: round(cx), y: round(cy), width: round(cw), height: round(ch), color: node.attrs.color ?? style.color, viewBox: node.attrs.viewBox ?? '0 0 ' + box.natural.width + ' ' + box.natural.height } })
    else {
      const depth = (kid) => (kid.kind === 'text' || !kid.style.position || kid.style.position === 'static' ? 0 : Number(kid.style['z-index'] ?? 0) + 0.5)
      for (const kid of box.kids.toSorted((a, b) => depth(a) - depth(b))) inside += paint(kid, x + kid.x, y + kid.y, fill)
    }
    if (inside && (box.kind === 'img' ? radius.some(Boolean) || style['object-fit'] === 'cover' : (style.overflow ?? 'visible') !== 'visible'))
      inside = '<g clip-path="' + define('clipPath', '', '<path d="' + (box.kind === 'img' ? shape(cx, cy, cw, ch, radius) : d) + '"/>') + '">' + inside + '</g>'
    html += borders(box, x, y, radius) + inside
    const soft = /^blur\((.*)\)$/.exec(style.filter ?? '')
    if (style.filter && style.filter !== 'none' && !soft) throw Error('Unsupported filter in an image: ' + style.filter)
    const wrap = attr({ opacity: style.opacity === undefined || style.opacity === '1' ? undefined : String(style.opacity).endsWith('%') ? Number.parseFloat(style.opacity) / 100 : style.opacity, transform: transformation(box, x, y), filter: soft ? blur(length(soft[1])) : undefined })
    return wrap ? '<g' + wrap + '>' + html + '</g>' : html
  }

  const main = build({ tag: 'div', attrs: { style: 'width:100%;height:100%;position:relative' }, items: [element] }, root)
  for (const box of boxes) for (const kid of box.kids) if (kid.kind === 'text') tokens(kid)
  await Promise.all([
    ...[...sizes].map(async ([key, value]) => sizes.set(key, await value)),
    ...[...pictures].map(async ([key, value]) => pictures.set(key, await value)),
  ])
  for (const box of boxes) {
    if (box.kind === 'img') box.natural = pictures.get(String(box.node.attrs.src))
    if (box.kind === 'svg') {
      const [, , w, h] = String(box.node.attrs.viewBox ?? '').split(/[\s,]+/).map(Number)
      box.natural = { width: w || length(box.style.width) || 300, height: h || length(box.style.height) || 150 }
    }
  }
  Object.assign(main, { w: width, h: height, pw: width, ph: height, x: 0, y: 0 })
  settle(main, 0, 0, { x: 0, y: 0, w: width, h: height })
  tools.placed?.(boxes.slice(1).map(({ node, ax, ay, w, h }) => ({ node, x: ax, y: ay, w, h })))
  let body = paint(main, 0, 0)
  if (tools.debug) for (const { ax, ay, w, h } of boxes.slice(1)) body += '<rect fill="none" stroke="red"' + attr({ x: round(ax), y: round(ay), width: round(w), height: round(h) }) + '/>'
  return '<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink"' + attr({ width, height, viewBox: '0 0 ' + width + ' ' + height }) + '>' + (defs.length ? '<defs>' + defs.join('') + '</defs>' : '') + body + '</svg>'
}
