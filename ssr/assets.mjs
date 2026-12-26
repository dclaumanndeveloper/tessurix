import { readdir, readFile, writeFile, lstat } from 'node:fs/promises'
import { createHash } from 'node:crypto'
import { extname } from 'node:path'
import { canonicalPath } from './patterns.mjs'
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
  mjs: 'text/javascript',
  wasm: 'application/wasm',
  html: 'text/html',
  htm: 'text/html',
  md: 'text/markdown',
  yaml: 'text/yaml',
  yml: 'text/yaml',
  rss: 'application/rss+xml',
  atom: 'application/atom+xml',
  ics: 'text/calendar',
  vcf: 'text/vcard',
  bmp: 'image/bmp',
  m4a: 'audio/mp4',
  wav: 'audio/wav',
  aac: 'audio/aac',
  flac: 'audio/flac',
  mov: 'video/quicktime',
  ogv: 'video/ogg',
  glb: 'model/gltf-binary',
  gltf: 'model/gltf+json',
  zip: 'application/zip',
  gz: 'application/gzip',
}
// Files that a system asks for by a name without an extension.
const typeOf = (path) => types[extname(path).slice(1).toLowerCase()] ?? (/\/apple-app-site-association$/.test(path) ? 'application/json' : 'application/octet-stream')
export { typeOf }
/** chosen: images.widths of _routes.server.ts, in order. false sends the files as they are. qualities: the ones of the project, each with its own files. */
export async function buildAssets(chosen = [320, 640, 1280, 1920, 2560], qualities = []) {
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
      const address = canonicalPath(path.replaceAll('%', '%25'))
      if (entry.isSymbolicLink()) throw Error('Public symlink')
      // Hidden files stay out, such as .DS_Store. The systems of others ask for the ones of /.well-known.
      if ((entry.name.startsWith('.') && path !== '/.well-known') || /[\\\p{Cc}]/u.test(entry.name) || /^\/(?:_tessurix|api|_actions)(\/|$)/.test(path))
        continue
      if (entry.isDirectory()) {
        await scan(path)
        continue
      }
      const ext = extname(path).slice(1).toLowerCase()
      if (!entry.isFile()) continue
      const data = await readFile('public' + path)
      await put(address, typeOf(path), data)
      if (chosen && ['png', 'jpeg', 'jpg', 'webp', 'avif'].includes(ext)) {
        const { default: sharp } = await import('sharp')
        const img = sharp(data, { limitInputPixels: 40000000 }).rotate()
        const { width, height, orientation, pages } = await img.metadata()
        if (pages > 1) continue
        const max = orientation >= 5 ? height : width
        const widths = chosen.slice(0, -1).filter((w) => w < max)
        widths.push(Math.min(max, chosen.at(-1)))
        for (const w of widths) {
          const sized = img.clone().resize(w)
          await put('/_tessurix/img/' + w + address + '.webp', 'image/webp', await sized.clone().webp({ quality: 80 }).toBuffer())
          for (const quality of qualities)
            await put('/_tessurix/img/' + w + 'q' + quality + address + '.webp', 'image/webp', await sized.clone().webp({ quality }).toBuffer())
        }
        // Shown behind the image while it arrives.
        await put('/_tessurix/img/blur' + address + '.webp', 'image/webp', await img.clone().resize(16).webp({ quality: 40 }).toBuffer())
        files[address].widths = widths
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
/** The same sizes in AVIF. The address does not change: the server chooses by what the browser accepts. */
export async function buildAvif(qualities = []) {
  const files = JSON.parse(await readFile('.tessurix/assets.json', 'utf8'))
  const { default: sharp } = await import('sharp')
  for (const [path, { hash, widths }] of Object.entries(files)) {
    if (!widths) continue
    const image = sharp(await readFile('.tessurix/' + hash + '.asset'), { limitInputPixels: 40000000 }).rotate()
    for (const [w, suffix, quality] of widths.flatMap((w) => [[w, '', 80], ...qualities.map((q) => [w, 'q' + q, q])])) {
      // AVIF looks the same with a lower number.
      const data = await image.clone().resize(w).avif({ quality: Math.max(1, quality - 20), effort: 3 }).toBuffer()
      const own = createHash('sha256').update(data).digest('hex')
      const name = '/_tessurix/img/' + w + suffix + path
      // Some small images are smaller in WebP.
      const webp = await readFile('.tessurix/' + files[name + '.webp'].hash + '.asset')
      if (data.length >= webp.length) continue
      files[name + '.avif'] = { type: 'image/avif', hash: own }
      await writeFile('.tessurix/' + own + '.asset', data)
    }
  }
  await writeFile('.tessurix/assets.json', JSON.stringify(files))
}
