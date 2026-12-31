// Fonts of site.fonts. The build downloads the ones of Google, so the browser never talks to another site.
import { createHash } from 'node:crypto'
import { mkdir, readFile, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { canonicalPath } from './patterns.mjs'
import { brotliDecompressSync, inflateSync } from 'node:zlib'
import { withAssets, withBase } from './base.mjs'

let ready = { css: '', preload: [] }
export const fonts = () => ready
export const combinedCss = (style) => ready.css && !process.env.TESSURIX_DEV ? style + '\n' + ready.css : ''
export async function loadFonts() {
  ready = JSON.parse(await readFile('.tessurix/fonts.json', 'utf8'))
}
const known = (
  'cmap head hhea hmtx maxp name OS/2 post cvt fpgm glyf loca prep CFF VORG EBDT EBLC gasp hdmx kern LTSH PCLT VDMX vhea vmtx BASE GDEF GPOS GSUB EBSC JSTF MATH ' +
  'CBDT CBLC COLR CPAL SVG sbix acnt avar bdat bloc bsln cvar fdsc feat fmtx fvar gvar hsty just lcar mort morx opbd prop trak Zapf Silf Glat Gloc Feat Sill'
)
  .split(' ')
  .map((tag) => tag.padEnd(4))
/** Tables of a WOFF2 file. */
function tables(data) {
  if (data.toString('latin1', 0, 4) !== 'wOF2' || data.toString('latin1', 4, 8) === 'ttcf') return
  let at = 48
  const number = () => {
    let value = 0
    for (let byte = 128; byte & 128; ) value = value * 128 + ((byte = data[at++]) & 127)
    return value
  }
  const list = []
  let start = 0
  for (let i = data.readUInt16BE(12); i > 0; i--) {
    const flags = data[at++]
    let tag = known[flags & 63]
    if ((flags & 63) === 63) tag = data.toString('latin1', at, (at += 4))
    const size = number()
    const version = flags >> 6
    const changed = tag === 'glyf' || tag === 'loca' ? version !== 3 : version !== 0
    const length = changed ? number() : size
    list.push({ tag, changed, start, end: (start += length) })
  }
  const body = brotliDecompressSync(data.subarray(at, at + data.readUInt32BE(20)))
  return Object.fromEntries(list.map(({ tag, changed, start, end }) => [tag, { changed, data: body.subarray(start, end) }]))
}
/** Tables of a TTF, OTF, WOFF or WOFF2 file. */
export function anyTables(data) {
  const kind = data.toString('latin1', 0, 4)
  if (kind === 'wOF2') return tables(data)
  const packed = kind === 'wOFF'
  if (!packed && kind !== 'OTTO' && kind !== 'true' && data.readUInt32BE(0) !== 0x10000) return
  const out = {}
  for (let i = 0; i < data.readUInt16BE(packed ? 12 : 4); i++) {
    const at = packed ? 44 + i * 20 : 12 + i * 16
    const start = data.readUInt32BE(at + (packed ? 4 : 8))
    const size = data.readUInt32BE(at + (packed ? 8 : 12))
    const body = data.subarray(start, start + size)
    out[data.toString('latin1', at, at + 4)] = { data: packed && size < data.readUInt32BE(at + 12) ? inflateSync(body) : body }
  }
  return out
}
/** Family name, weight and heights inside a font file. */
export function fontInfo(data) {
  const font = anyTables(data)
  if (!font?.name || !font.head || !font.hhea) throw Error('Unsupported font file')
  const names = font.name.data
  const texts = names.readUInt16BE(4)
  let family
  for (let i = 0; i < names.readUInt16BE(2); i++) {
    const at = 6 + i * 12
    if (names.readUInt16BE(at + 6) !== 1) continue
    const start = texts + names.readUInt16BE(at + 10)
    const bytes = Buffer.from(names.subarray(start, start + names.readUInt16BE(at + 8)))
    if (names.readUInt16BE(at) === 1) family ??= bytes.toString('latin1')
    else {
      family = bytes.swap16().toString('utf16le')
      if (names.readUInt16BE(at + 4) === 0x409) break
    }
  }
  const units = font.head.data.readUInt16BE(18)
  const system = font['OS/2']?.data
  return {
    family,
    weight: system?.readUInt16BE(4) || 400,
    italic: !!(system && system.readUInt16BE(62) & 1),
    ascent: font.hhea.data.readInt16BE(4) / units,
    descent: -font.hhea.data.readInt16BE(6) / units,
  }
}
/** Glyph of each character, from the formats 4 and 12 of cmap. */
function characters(cmap) {
  const found = {}
  for (let i = 0; i < cmap.readUInt16BE(2); i++) {
    const table = cmap.subarray(cmap.readUInt32BE(8 + i * 8))
    found[table.readUInt16BE(0)] ??= table
  }
  const four = found[4]
  const twelve = found[12]
  return (code) => {
    if (twelve)
      for (let i = 0, at = 16; i < twelve.readUInt32BE(12); i++, at += 12)
        if (code >= twelve.readUInt32BE(at) && code <= twelve.readUInt32BE(at + 4))
          return twelve.readUInt32BE(at + 8) + code - twelve.readUInt32BE(at)
    if (!four) return 0
    const size = four.readUInt16BE(6)
    for (let i = 0; i < size; i += 2) {
      if (code > four.readUInt16BE(14 + i)) continue
      const first = four.readUInt16BE(16 + size + i)
      if (code < first) return 0
      const delta = four.readUInt16BE(16 + size * 2 + i)
      const at = 16 + size * 3 + i
      const offset = four.readUInt16BE(at)
      if (!offset) return (code + delta) & 65535
      const glyph = four.readUInt16BE(at + offset + (code - first) * 2)
      return glyph && (glyph + delta) & 65535
    }
    return 0
  }
}
// How often each character appears in a text, and its width in the fonts that every system has, in 1/1000.
const letters = ' etaoinshrdlucmfwygpbvkxjqz'
const often = [180, 102, 75, 65, 62, 57, 57, 53, 50, 50, 35, 33, 23, 23, 20, 18, 19, 16, 16, 15, 12, 8, 6, 1.5, 1, 1, 0.7]
const systems = {
  Arial: [278, 556, 278, 556, 556, 222, 556, 500, 556, 333, 556, 222, 556, 500, 833, 278, 722, 500, 556, 556, 556, 500, 500, 500, 222, 556, 500],
  'Times New Roman': [250, 444, 278, 444, 500, 278, 500, 389, 500, 333, 500, 278, 500, 444, 778, 333, 722, 500, 500, 500, 500, 500, 500, 500, 278, 500, 444],
}
const average = (width) => {
  let sum = 0
  let total = 0
  for (const [i, weight] of often.entries()) {
    sum += width(i) * weight
    total += weight
  }
  return sum / total
}
/** A system font with the measures of this one, so the text does not move when the font arrives. */
export function fallback(family, data, system) {
  const font = tables(data)
  if (!font?.cmap || !font.hmtx || !font.hhea || !font.head) return ''
  const units = font.head.data.readUInt16BE(18)
  const metrics = font.hhea.data
  const count = metrics.readUInt16BE(34)
  const widths = font.hmtx
  const glyph = characters(font.cmap.data)
  const width = (index) => widths.data.readUInt16BE(widths.changed ? 1 + Math.min(index, count - 1) * 2 : Math.min(index, count - 1) * 4)
  const glyphs = [...letters].map((letter) => glyph(letter.charCodeAt(0)))
  if (glyphs.includes(0)) return ''
  // PANOSE says when the letters have serifs.
  const panose = font['OS/2']?.data.subarray(32, 42)
  const base = system ?? (panose?.[0] === 2 && panose[1] > 1 && panose[1] < 11 ? 'Times New Roman' : 'Arial')
  const ratio = average((i) => width(glyphs[i])) / units / (average((i) => systems[base][i]) / 1000)
  const part = (value) => ((Math.abs(value) / units / ratio) * 100).toFixed(2) + '%'
  return (
    '@font-face{font-family:"' + family + ' Fallback";src:local("' + base + '");ascent-override:' + part(metrics.readInt16BE(4)) +
    ';descent-override:' + part(metrics.readInt16BE(6)) + ';line-gap-override:' + part(metrics.readInt16BE(8)) +
    ';size-adjust:' + (ratio * 100).toFixed(2) + '%}'
  )
}
const google = () => process.env.TESSURIX_GOOGLE_FONTS || 'https://fonts.googleapis.com'
export function googleAddress({ family, weight = 400, style = 'normal', axes = {}, display }) {
  const weights = [weight].flat().map(String)
  const styles = [style].flat()
  if (
    !weights.length || !weights.every((w) => /^\d{1,4}(\.\.\d{1,4})?$/.test(w)) ||
    !styles.length || !styles.every((s) => s === 'normal' || s === 'italic') ||
    !Object.entries(axes).every(([tag, range]) => /^[A-Za-z]{4}$/.test(tag) && /^-?[\d.]+$/.test(String(range).replace('..', '')))
  )
    throw Error('Invalid Google font: ' + family)
  const italic = styles.includes('italic')
  // Google asks for the axes in order, with the lowercase names first.
  const lower = (tag) => (tag === tag.toLowerCase() ? '0' : '1') + tag
  const names = [...(italic ? ['ital'] : []), 'wght', ...Object.keys(axes)].sort((a, b) => (lower(a) < lower(b) ? -1 : 1))
  const rows = []
  for (const slant of italic ? [...new Set(styles)].sort((a) => (a === 'normal' ? -1 : 1)) : ['normal'])
    for (const w of [...new Set(weights)].sort((a, b) => Number.parseInt(a, 10) - Number.parseInt(b, 10)))
      rows.push(names.map((name) => (name === 'ital' ? Number(slant === 'italic') : name === 'wght' ? w : axes[name])).join(','))
  return google() + '/css2?family=' + family.replaceAll(' ', '+') + ':' + names.join(',') + '@' + rows.join(';') + '&display=' + display
}
async function download(url) {
  const folder = process.env.TESSURIX_FONT_CACHE
  const file = folder && join(folder, createHash('sha256').update(url).digest('hex'))
  const saved = file && (await readFile(file).catch(() => undefined))
  if (saved) return saved
  for (let i = 0; ; i++)
    try {
      // The format of the answer depends on the browser.
      const res = await fetch(url, {
        headers: { 'User-Agent': 'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0.0.0 Safari/537.36' },
        signal: AbortSignal.timeout(15000),
      })
      if (!res.ok) throw Object.assign(Error('HTTP ' + res.status), { final: res.status < 500 })
      const data = Buffer.from(await res.arrayBuffer())
      if (file) {
        await mkdir(folder, { recursive: true })
        await writeFile(file, data)
      }
      return data
    } catch (error) {
      if (error.final || i === 2) throw error
    }
}
const name = /^[\w -]+$/
/** Writes the CSS, the files and what each page loads first. */
export async function prepareFonts(list = []) {
  const assets = JSON.parse(await readFile('.tessurix/assets.json', 'utf8'))
  const css = []
  const preload = []
  const variables = []
  const adjusted = new Set()
  // One family with several files is one call.
  const each = list.flatMap((font) => (Array.isArray(font.src) ? font.src.map(({ path, ...own }, i) => ({ ...font, ...own, src: path, variable: i ? undefined : font.variable })) : [font]))
  for (const font of each) {
    const { family, variable, display = 'swap' } = font
    const others = Array.isArray(font.fallback) ? font.fallback : []
    const system = Array.isArray(font.fallback) ? others.find((item) => Object.hasOwn(systems, item)) : font.fallback === true ? undefined : font.fallback
    const extra = Object.entries(font.declarations ?? {})
    if (
      !name.test(family) ||
      !/^(auto|block|swap|fallback|optional)$/.test(display) ||
      !(variable === undefined || /^--[\w-]+$/.test(variable)) ||
      !others.every((item) => typeof item === 'string' && name.test(item)) ||
      !extra.every(([key, value]) => /^(ascent-override|descent-override|line-gap-override|size-adjust|unicode-range|font-stretch|font-feature-settings|font-variation-settings|font-variant)$/.test(key) && /^[\w\s%.,+?"'-]+$/.test(value)) ||
      !(system === undefined || system === false || Object.hasOwn(systems, system))
    )
      throw Error('Invalid font: ' + family)
    const adjust = (data) => {
      if (system === false || adjusted.has(family)) return
      const face = fallback(family, data, system)
      if (!face) return
      adjusted.add(family)
      css.push(face)
    }
    if (font.google) {
      const url = googleAddress({ ...font, display })
      try {
        const sheet = (await download(url)).toString()
        const faces = [...sheet.matchAll(/(?:\/\*\s*([^*]+?)\s*\*\/\s*)?@font-face\s*\{([^}]*)\}/g)]
        if (!faces.length) throw Error('no font in the answer')
        const files = new Map()
        for (const [, , body] of faces) {
          const source = /url\(['"]?([^'")]+)['"]?\)/.exec(body)?.[1]
          const origin = URL.canParse(source) && new URL(source).origin
          if (origin !== 'https://fonts.gstatic.com' && origin !== new URL(google()).origin) throw Error('unexpected address of a font file')
          files.set(source, undefined)
        }
        const queue = [...files.keys()]
        await Promise.all(
          Array.from({ length: 8 }, async () => {
            for (let source = queue.shift(); source; source = queue.shift()) files.set(source, await download(source))
          }),
        )
        const subsets = font.subsets ?? ['latin']
        for (const subset of subsets) if (!faces.some(([, item]) => item === subset)) throw Error('no subset ' + subset)
        for (const [, subset, body] of faces) {
          const source = /url\(['"]?([^'")]+)['"]?\)/.exec(body)[1]
          const data = files.get(source)
          const hash = createHash('sha256').update(data).digest('hex')
          const path = '/_tessurix/fonts/' + hash.slice(0, 24) + '.woff2'
          if (!assets[path]) await writeFile('.tessurix/' + hash + '.asset', data)
          assets[path] = { type: 'font/woff2', hash }
          const value = (key) => new RegExp('(?:^|[;\\s])' + key + ':\\s*([^;]+)').exec(body)?.[1].trim()
          const part = (key) => {
            const text = value(key)
            return text && /^[\w\s%.,+-]+$/.test(text) ? ';' + key + ':' + text.replace(/,\s+/g, ',') : ''
          }
          css.push(
            '@font-face{font-family:"' + family + '";src:url("' + withAssets(path) + '") format("woff2")' + part('font-weight') + part('font-style') +
              part('font-stretch') + ';font-display:' + display + part('unicode-range') + '}',
          )
          if (subsets.includes(subset)) {
            if (font.preload !== false && !preload.includes(path)) preload.push(path)
            adjust(data)
          }
        }
      } catch (error) {
        const text = 'Não foi possível baixar a fonte ' + family + ' de ' + url + ': ' + (error.cause?.message ?? error.message)
        if (!process.env.TESSURIX_DEV_ID) throw Error(text)
        console.warn('[tessurix] ' + text)
      }
    } else {
      const { weight = 400, style = 'normal' } = font
      // Inter[wght].woff2 has another name in the address.
      const src = typeof font.src === 'string' ? canonicalPath(font.src) : ''
      const range = String(weight).split(' ').map(Number)
      if (
        !/^\/[\w./%~!'()*-]+\.woff2?$/.test(src) ||
        !Object.hasOwn(assets, src) ||
        range.length > 2 ||
        !range.every((w) => Number.isInteger(w) && w > 0 && w <= 1000) ||
        !['normal', 'italic'].includes(style)
      )
        throw Error('Invalid local font')
      css.push(
        '@font-face{font-family:"' + family + '";src:url("' + withBase(src) + '");font-weight:' + weight + ';font-style:' + style + ';font-display:' + display + extra.map(([key, value]) => ';' + key + ':' + value).join('') + '}',
      )
      if (font.preload !== false) preload.push(src)
      if (style === 'normal') adjust(await readFile('.tessurix/' + assets[src].hash + '.asset'))
    }
    if (variable) variables.push([variable, family, others])
  }
  // The names that the browser knows go without quotes.
  const named = (item) => (/^(serif|sans-serif|monospace|cursive|fantasy|system-ui|ui-[a-z-]+|math|emoji)$/.test(item) ? item : '"' + item + '"')
  for (const [variable, family, others] of variables)
    css.push(':root{' + variable + ':"' + family + '"' + (adjusted.has(family) ? ',"' + family + ' Fallback"' : '') + others.map((item) => ',' + named(item)).join('') + '}')
  ready = { css: css.join('\n'), preload }
  await writeFile('.tessurix/fonts.json', JSON.stringify(ready))
  await writeFile('.tessurix/assets.json', JSON.stringify(assets))
}
