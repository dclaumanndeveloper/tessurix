// WOFF and WOFF2 fonts as the plain file that the library of images opens. https://www.w3.org/TR/WOFF2/
import { anyTables } from './fonts.mjs'

/** Reads one of the streams that a WOFF2 file has. */
function stream(data) {
  let at = 0
  const byte = () => data[at++]
  const word = () => (byte() << 8) | byte()
  return {
    byte,
    word,
    signed: () => (word() << 16) >> 16,
    take: (size) => data.subarray(at, (at += size)),
    /** A number that uses one byte when it is small. */
    short() {
      const code = byte()
      if (code === 253) return word()
      if (code === 255) return 253 + byte()
      return code === 254 ? 506 + byte() : code
    },
  }
}
const sign = (flag, value) => (flag & 1 ? value : -value)
/** Distance between two points of a letter. */
function step(flag, { byte }) {
  if (flag < 10) return [0, sign(flag, ((flag & 14) << 7) + byte())]
  if (flag < 20) return [sign(flag, (((flag - 10) & 14) << 7) + byte()), 0]
  const one = byte()
  if (flag < 84) return [sign(flag, 1 + ((flag - 20) & 48) + (one >> 4)), sign(flag >> 1, 1 + (((flag - 20) & 12) << 2) + (one & 15))]
  const two = byte()
  if (flag < 120) return [sign(flag, 1 + (Math.floor((flag - 84) / 12) << 8) + one), sign(flag >> 1, 1 + ((((flag - 84) % 12) >> 2) << 8) + two)]
  const three = byte()
  if (flag < 124) return [sign(flag, (one << 4) + (two >> 4)), sign(flag >> 1, ((two & 15) << 8) + three)]
  return [sign(flag, (one << 8) + two), sign(flag >> 1, (three << 8) + byte())]
}
const words = (...values) => {
  const out = Buffer.alloc(values.length * 2)
  values.forEach((value, i) => out.writeUInt16BE(value & 0xffff, i * 2))
  return out
}
/** The tables glyf and loca, and the left side of each letter, from the streams of the file. */
function letters(data) {
  const options = data.readUInt16BE(2)
  const count = data.readUInt16BE(4)
  let at = 36
  const [contours, points, flags, shapes, parts, limits, codes] = Array.from({ length: 7 }, (_, i) => {
    const size = data.readUInt32BE(8 + i * 4)
    return stream(data.subarray(at, (at += size)))
  })
  const overlaps = options & 1 ? data.subarray(at) : undefined
  const boxed = limits.take(((count + 31) >> 5) * 4)
  const has = (map, i) => map && map[i >> 3] & (128 >> (i & 7))
  const glyphs = []
  const places = Buffer.alloc((count + 1) * 4)
  const lefts = []
  let size = 0
  for (let i = 0; i < count; i++) {
    const kind = contours.signed()
    const box = has(boxed, i) ? limits.take(8) : undefined
    const pieces = []
    if (kind < 0) {
      if (!box) throw Error('Unsupported font file')
      pieces.push(words(kind), box)
      let instructions = false
      for (let more = 32; more & 32; ) {
        const head = parts.take(4)
        more = head.readUInt16BE(0)
        pieces.push(head, parts.take((more & 1 ? 4 : 2) + (more & 8 ? 2 : more & 64 ? 4 : more & 128 ? 8 : 0)))
        if (more & 256) instructions = true
      }
      if (instructions) {
        const length = shapes.short()
        pieces.push(words(length), codes.take(length))
      }
    } else if (kind > 0) {
      const ends = []
      let total = 0
      for (let c = 0; c < kind; c++) ends.push((total += points.short()) - 1)
      const marks = Buffer.alloc(total)
      const across = []
      const down = []
      let [x, y] = [0, 0]
      let [left, bottom, right, top] = [Infinity, Infinity, -Infinity, -Infinity]
      for (let p = 0; p < total; p++) {
        const flag = flags.byte()
        const [dx, dy] = step(flag & 127, shapes)
        x += dx
        y += dy
        left = Math.min(left, x)
        right = Math.max(right, x)
        bottom = Math.min(bottom, y)
        top = Math.max(top, y)
        let mark = flag & 128 ? 0 : 1
        for (const [value, list, small, same] of [[dx, across, 2, 16], [dy, down, 4, 32]])
          if (value === 0) mark |= same
          else if (Math.abs(value) < 256) {
            mark |= small | (value > 0 ? same : 0)
            list.push(Math.abs(value))
          } else list.push((value >> 8) & 255, value & 255)
        marks[p] = mark
      }
      if (total && has(overlaps, i)) marks[0] |= 64
      const length = shapes.short()
      pieces.push(words(kind), box ?? words(left, bottom, right, top), words(...ends, length), codes.take(length), marks, Buffer.from(across), Buffer.from(down))
    }
    const glyph = Buffer.concat(pieces)
    lefts.push(glyph.length ? glyph.readInt16BE(2) : 0)
    glyphs.push(glyph, Buffer.alloc(-glyph.length & 3))
    size += (glyph.length + 3) & ~3
    places.writeUInt32BE(size, (i + 1) * 4)
  }
  return { glyf: Buffer.concat(glyphs), loca: places, lefts }
}
/** The table hmtx with the left sides that the file leaves out. */
function sides(data, count, lefts) {
  const flags = data[0]
  const read = stream(data.subarray(1))
  const widths = Array.from({ length: count }, read.word)
  const own = lefts.map((left, i) => (flags & (i < count ? 1 : 2) ? left : read.signed()))
  return words(...own.flatMap((left, i) => (i < count ? [widths[i], left] : [left])))
}
/** A TTF or OTF file from any font file. */
export function sfnt(data) {
  const kind = data.toString('latin1', 0, 4)
  if (kind !== 'wOF2' && kind !== 'wOFF') return data
  const font = anyTables(data)
  if (!font?.head) throw Error('Unsupported font file')
  const tables = Object.fromEntries(Object.entries(font).map(([tag, table]) => [tag, table.data]))
  if (font.glyf?.changed) {
    const { lefts, ...made } = letters(tables.glyf)
    Object.assign(tables, made)
    tables.head = Buffer.from(tables.head)
    tables.head.writeUInt16BE(1, 50)
    if (font.hmtx?.changed) tables.hmtx = sides(tables.hmtx, tables.hhea.readUInt16BE(34), lefts)
  }
  const tags = Object.keys(tables).sort()
  const power = 31 - Math.clz32(tags.length)
  const head = Buffer.alloc(12 + tags.length * 16)
  data.copy(head, 0, 4, 8)
  head.writeUInt16BE(tags.length, 4)
  head.writeUInt16BE(16 << power, 6)
  head.writeUInt16BE(power, 8)
  head.writeUInt16BE(tags.length * 16 - (16 << power), 10)
  const parts = [head]
  let at = head.length
  tags.forEach((tag, i) => {
    const table = tables[tag]
    const full = Buffer.concat([table, Buffer.alloc(-table.length & 3)])
    let sum = 0
    for (let j = 0; j < full.length; j += 4) sum = (sum + full.readUInt32BE(j)) >>> 0
    const entry = 12 + i * 16
    head.write(tag, entry, 'latin1')
    head.writeUInt32BE(sum, entry + 4)
    head.writeUInt32BE(at, entry + 8)
    head.writeUInt32BE(table.length, entry + 12)
    parts.push(full)
    at += full.length
  })
  return Buffer.concat(parts)
}
