// Images of src/pages that are metadata: _icon.png, _apple-icon.png, _opengraph-image.jpg with _opengraph-image.alt.txt.
import { createHash } from 'node:crypto'
import { readFile, stat, writeFile } from 'node:fs/promises'

const kinds = {
  icon: ['icon', ['ico', 'jpg', 'jpeg', 'png', 'svg']],
  'apple-icon': ['apple-touch-icon', ['jpg', 'jpeg', 'png']],
  'opengraph-image': ['og', ['jpg', 'jpeg', 'png', 'gif'], 8],
  'twitter-image': ['twitter', ['jpg', 'jpeg', 'png', 'gif'], 5],
}
const types = { ico: 'image/x-icon', jpg: 'image/jpeg', jpeg: 'image/jpeg', png: 'image/png', gif: 'image/gif', svg: 'image/svg+xml' }

/** Width and height that the first bytes of a file declare. An SVG fits any size. */
export function sizeOf(data, type) {
  if (type === 'image/svg+xml') return
  if (type === 'image/png' && data.length > 24 && data.toString('latin1', 1, 4) === 'PNG') return { width: data.readUInt32BE(16), height: data.readUInt32BE(20) }
  if (type === 'image/gif' && data.length > 10 && data.toString('latin1', 0, 3) === 'GIF') return { width: data.readUInt16LE(6), height: data.readUInt16LE(8) }
  if (type === 'image/x-icon' && data.length > 22 && data.readUInt32LE(0) === 0x10000) {
    // Zero is 256. The largest image of the file counts.
    const sides = Array.from({ length: data.readUInt16LE(4) }, (_, i) => 6 + i * 16).filter((at) => at + 2 <= data.length).map((at) => ({ width: data[at] || 256, height: data[at + 1] || 256 }))
    return sides.sort((a, b) => b.width - a.width)[0]
  }
  if (type === 'image/jpeg' && data.length > 4 && data.readUInt16BE(0) === 0xffd8)
    for (let at = 2; at + 9 < data.length && data[at] === 0xff; ) {
      const mark = data[at + 1]
      // The frame, except the tables that share its numbers.
      if (mark >= 0xc0 && mark <= 0xcf && ![0xc4, 0xc8, 0xcc].includes(mark)) return { width: data.readUInt16BE(at + 7), height: data.readUInt16BE(at + 5) }
      at += 2 + data.readUInt16BE(at + 2)
    }
  throw Error('not a valid ' + type.slice(6))
}

/** Lists by kind and folder, such as 'og:blog', and the public files that they need. */
export async function metadataImages(files) {
  const lists = {}
  const published = {}
  for (const path of files) {
    const [, name, , extension] = /^_(icon|apple-icon|opengraph-image|twitter-image)(\d*)\.(\w+)$/.exec(path.split('/').at(-1)) ?? []
    const [kind, accepted, limit] = kinds[name] ?? []
    if (!kind || !types[extension]) continue
    const file = 'src/pages/' + path
    if (!accepted.includes(extension)) throw Error(path + ': use ' + accepted.join(', '))
    if (limit && (await stat(file)).size > limit * 1024 * 1024) throw Error(path + ': o limite é ' + limit + ' MB')
    const type = types[extension]
    const data = await readFile(file)
    let size
    try {
      size = sizeOf(data, type)
    } catch (error) {
      throw Error(path + ': ' + error.message)
    }
    const hash = createHash('sha256').update(data).digest('hex')
    const address = '/_tessurix/icon/' + hash.slice(0, 24) + '.' + extension
    await writeFile('.tessurix/' + hash + '.asset', data)
    published[address] = { type, hash }
    const text = path.replace(/\.\w+$/, '.alt.txt')
    const alt = limit && files.includes(text) ? (await readFile('src/pages/' + text, 'utf8')).trim() : undefined
    const key = kind + ':' + path.split('/').slice(0, -1).join('/')
    ;(lists[key] ??= []).push({ path: address, type, ...(limit ? { ...size, alt } : { sizes: size ? size.width + 'x' + size.height : 'any' }) })
  }
  return { lists, published }
}
