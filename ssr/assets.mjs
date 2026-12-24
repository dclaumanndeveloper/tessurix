import { readdir, readFile, writeFile, lstat } from 'node:fs/promises'
import { createHash } from 'node:crypto'
import { extname } from 'node:path'
const types = {
  png: 'image/png',
  jpg: 'image/jpeg',
  jpeg: 'image/jpeg',
  webp: 'image/webp',
  avif: 'image/avif',
  gif: 'image/gif',
  svg: 'image/svg+xml',
  js: 'text/javascript',
  css: 'text/css',
  xml: 'application/xml',
  csv: 'text/csv',
  vtt: 'text/vtt',
  mp3: 'audio/mpeg',
  ogg: 'audio/ogg',
  webm: 'video/webm',
  ttf: 'font/ttf',
  otf: 'font/otf',
  ico: 'image/x-icon',
  woff: 'font/woff',
  woff2: 'font/woff2',
  txt: 'text/plain',
  pdf: 'application/pdf',
  mp4: 'video/mp4',
  webmanifest: 'application/manifest+json',
  json: 'application/json',
}
export async function buildAssets() {
  const files = {}
  async function put(path, type, data) {
    const hash = createHash('sha256').update(data).digest('hex')
    files[path] = { type, hash }
    await writeFile('.tessurix/' + hash + '.asset', data)
  }
  async function scan(dir) {
    if ((await lstat('public' + dir)).isSymbolicLink()) throw Error('Public symlink')
    for (const entry of await readdir('public' + dir, { withFileTypes: true })) {
      const path = dir + '/' + entry.name
      if (entry.isSymbolicLink()) throw Error('Public symlink')
      if (!/^[\w-][\w.-]*$/.test(entry.name) || /^\/(?:_tessurix|api|_actions)(\/|$)/.test(path))
        continue
      if (entry.isDirectory()) {
        await scan(path)
        continue
      }
      const ext = extname(path).slice(1).toLowerCase()
      if (!entry.isFile() || !Object.hasOwn(types, ext)) continue
      const data = await readFile('public' + path)
      await put(path, types[ext], data)
      if (['png', 'jpeg', 'jpg', 'webp', 'avif'].includes(ext)) {
        const { default: sharp } = await import('sharp')
        const img = sharp(data, { limitInputPixels: 40000000 }).rotate()
        const { width, height, orientation, pages } = await img.metadata()
        if (pages > 1) continue
        const max = orientation >= 5 ? height : width
        const widths = [320, 640, 1280, 1920].filter((w) => w < max)
        widths.push(Math.min(max, 2560))
        for (const w of widths)
          await put(
            '/_tessurix/img/' + w + path + '.webp',
            'image/webp',
            await img.clone().resize(w).webp({ quality: 80 }).toBuffer(),
          )
        files[path].widths = widths
      }
    }
  }
  if (
    await lstat('public').catch((e) => {
      if (e.code !== 'ENOENT') throw e
    })
  )
    await scan('')
  await writeFile('.tessurix/assets.json', JSON.stringify(files))
  return Object.fromEntries(
    Object.entries(files)
      .filter(([, f]) => f.widths)
      .map(([path, f]) => [path, f.widths]),
  )
}
