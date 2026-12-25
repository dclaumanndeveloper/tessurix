import { existsSync, rmSync } from 'node:fs'
import { createHash } from 'node:crypto'
import { mkdir, mkdtemp, readdir, readFile, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { drawing } from './drawing.mjs'
import { fontInfo } from './fonts.mjs'
import { sfnt } from './sfnt.mjs'
import { escape } from './renderer.mjs'

const standard = [320, 640, 960, 1280, 1920]
const formats = new Set(['png', 'jpeg', 'webp', 'heif', 'gif'])

/** Validated `images` of _routes.server.ts. Each entry is an origin, with an optional path prefix. */
export function imageSettings({ remote = [], maxBytes = 10 * 1024 * 1024, maxAge = 86400, qualities = [75], formats = ['image/webp'], widths = standard, unoptimized = false, ...rest } = {}) {
  if (Object.keys(rest).length) throw Error('Unknown images option: ' + Object.keys(rest)[0])
  for (const [name, value] of Object.entries({ maxBytes, maxAge }))
    if (!Number.isSafeInteger(value) || value < 1) throw Error('Invalid images.' + name)
  if (typeof unoptimized !== 'boolean') throw Error('images.unoptimized must be true or false')
  if (!Array.isArray(remote)) throw Error('images.remote must be a list')
  const allow = remote.map((entry) => {
    const url = typeof entry === 'string' && URL.canParse(entry) ? new URL(entry) : null
    const local = ['localhost', '127.0.0.1'].includes(url?.hostname)
    if (
      !url ||
      !(url.protocol === 'https:' || (local && url.protocol === 'http:')) ||
      url.username ||
      url.password ||
      url.search ||
      url.hash
    )
      throw Error('Invalid images.remote entry: ' + entry)
    // The final slash keeps https://cdn.example from matching https://cdn.example.evil.
    return url.href.endsWith('/') ? url.href : url.href + '/'
  })
  if (!Array.isArray(qualities) || !qualities.length || qualities.some((q) => !Number.isSafeInteger(q) || q < 1 || q > 100))
    throw Error('Invalid images.qualities')
  if (!Array.isArray(formats) || !formats.length || formats.some((f) => !['image/avif', 'image/webp'].includes(f)))
    throw Error('images.formats accepts image/avif and image/webp')
  if (!Array.isArray(widths) || !widths.length || widths.length > 25 || widths.some((w) => !Number.isSafeInteger(w) || w < 16 || w > 3840))
    throw Error('images.widths needs 1 to 25 widths, from 16 to 3840')
  return { allow: unoptimized ? [] : allow, unoptimized, maxBytes, maxAge, qualities, formats, widths: [...new Set(widths)].sort((a, b) => a - b) }
}

const packaged = fileURLToPath(new URL('./inter.woff2', import.meta.url))
let place
/** A folder of this process, because the one of the app may be read only. */
const folder = () =>
  (place ??= mkdtemp(join(tmpdir(), 'tessurix-')).then(async (path) => {
    process.once('exit', () => rmSync(path, { recursive: true, force: true }))
    await mkdir(join(path, 'fonts'))
    return path
  }))
let library
async function sharp(...args) {
  library ??= (async () => {
    // Project fonts for generated images, and the one of the package for a system without any. Windows uses the installed fonts.
    if (process.platform !== 'win32' && !process.env.FONTCONFIG_FILE) {
      const own = await folder()
      const file = join(own, 'fonts.conf')
      await standards()
      const xml = (text) => text.replaceAll('&', '&amp;').replaceAll('<', '&lt;')
      await writeFile(
        file,
        '<?xml version="1.0"?><fontconfig><include ignore_missing="yes">/etc/fonts/fonts.conf</include>' +
          '<dir>' + xml(join(own, 'fonts')) + '</dir>' +
          '<cachedir>' +
          xml(join(own, 'cache')) +
          '</cachedir></fontconfig>',
      )
      process.env.FONTCONFIG_FILE = file
    }
    return (await import('sharp')).default
  })().catch((error) => {
    library = undefined
    throw Object.assign(Error('Install sharp to generate images', { cause: error }), { txStatus: 501 })
  })
  return (await library)(...args)
}

const known = new Map()
/** A font as a file, because the library that draws opens it by its address. */
async function fontFile(data) {
  const bytes = Buffer.isBuffer(data) ? data : data instanceof Uint8Array ? Buffer.from(data) : Buffer.from(new Uint8Array(data))
  const hash = createHash('sha256').update(bytes).digest('hex')
  if (!known.has(hash))
    known.set(
      hash,
      (async () => {
        const info = fontInfo(bytes)
        const file = join(await folder(), 'fonts', hash + '.ttf')
        await writeFile(file, sfnt(bytes))
        return { ...info, file }
      })().catch((error) => {
        known.delete(hash)
        throw error
      }),
    )
  return known.get(hash)
}
let standardFonts
/** The font of the package and the ones of public/fonts. */
const standards = () =>
  (standardFonts ??= (async () => {
    const names = existsSync('public/fonts') ? await readdir('public/fonts') : []
    const paths = [...names.filter((name) => /\.(ttf|otf|woff2?)$/i.test(name)).map((name) => join('public/fonts', name)), ...(existsSync(packaged) ? [packaged] : [])]
    const found = await Promise.all(paths.map(async (path) => fontFile(await readFile(path)).catch(() => undefined)))
    return found.filter(Boolean).map((face) => ({ ...face, name: face.family }))
  })())
const widths = new Map()
async function measured(text, { family, weight, italic, file }) {
  const key = [file, family, weight, italic, text].join('|')
  if (widths.has(key)) return widths.get(key)
  // The marks at the ends keep the spaces and the margins of the letters in the count.
  const [full, empty] = await Promise.all(
    ['|' + text + '|', '||'].map(async (part) => {
      const markup = '<span font_family="' + escape(family) + '" font_weight="' + weight + '"' + (italic ? ' font_style="italic"' : '') + '>' + escape(part) + '</span>'
      const image = await sharp({ text: { text: markup, font: 'sans 200', dpi: 72, rgba: true, ...(file ? { fontfile: file } : {}) } })
      return (await image.raw().toBuffer({ resolveWithObject: true })).info.width
    }),
  )
  if (widths.size > 20000) widths.clear()
  widths.set(key, (full - empty) / 200)
  return widths.get(key)
}
const most = 10 * 1024 * 1024
async function picture(address) {
  let data
  if (address.startsWith('data:')) data = Buffer.from(await (await fetch(address)).arrayBuffer())
  else if (/^https?:\/\//.test(address)) {
    const res = await fetch(address, { signal: AbortSignal.timeout(10000) })
    if (!res.ok) throw Error('HTTP ' + res.status + ' for the image ' + address)
    const parts = []
    let size = 0
    for await (const part of res.body) {
      size += part.length
      if (size > most) throw Error('Image larger than 10 MB: ' + address)
      parts.push(part)
    }
    data = Buffer.concat(parts)
  } else {
    // A file of public/, with the address that the page uses.
    const assets = JSON.parse(await readFile('.tessurix/assets.json', 'utf8'))
    const path = address.split(/[?#]/)[0]
    const own = Object.hasOwn(assets, path) ? assets[path] : undefined
    if (!own) throw Error('Image not found in public/: ' + address)
    data = await readFile('.tessurix/' + own.hash + '.asset')
  }
  const info = await (await sharp(data, { limitInputPixels: 40000000 })).metadata()
  const direct = { png: 'image/png', jpeg: 'image/jpeg', svg: 'image/svg+xml' }[info.format]
  const turned = info.orientation > 4
  // Without a viewBox, an SVG does not follow the size of the page.
  if (info.format === 'svg' && !/<svg[^>]*\sviewBox=/.test(data)) data = Buffer.from(data.toString().replace(/<svg(?=[\s>])/, '<svg viewBox="0 0 ' + info.width + ' ' + info.height + '"'))
  // The library that draws the SVG opens only these formats.
  const body = direct && !(info.orientation > 1) ? data : await (await sharp(data)).rotate().png().toBuffer()
  return {
    href: 'data:' + (body === data ? direct : 'image/png') + ';base64,' + body.toString('base64'),
    width: turned ? info.height : info.width,
    height: turned ? info.width : info.height,
  }
}
/** PNG of what openGraphImage or an icon returned: an ImageResponse, an <svg> as it is, or HTML arranged with CSS. */
export async function imageOf(value, { render, settle }, size) {
  const found = await value
  if (found instanceof Response) {
    if (!found.ok) throw Error('HTTP ' + found.status + ' instead of an image')
    return Buffer.from(await found.arrayBuffer())
  }
  const element = await settle(found)
  return element?.tag === 'svg' ? renderPng(render(element)) : drawPng(element, size, render)
}
/** PNG of an element with HTML and CSS. render writes the <svg> elements inside it. */
export async function drawPng(element, { width = 1200, height = 630, fonts = [], placed } = {}, render) {
  const size = { width, height }
  for (const value of Object.values(size)) if (!Number.isInteger(value) || value < 1 || value > 8192) throw Error('Invalid size of an image')
  const given = await Promise.all(fonts.map(async ({ name, data, weight, style }) => ({ ...(await fontFile(data)), name, asked: weight, slant: style === 'italic' })))
  const faces = [...given, ...(await standards())]
  const chosen = new Map()
  const face = ({ family, weight, italic }) => {
    const key = family + '|' + weight + '|' + italic
    if (!chosen.has(key)) {
      let found
      for (const name of family.split(',').map((part) => part.trim().replace(/^(['"])(.*)\1$/, '$2').toLowerCase())) {
        const same = faces.filter((item) => item.name?.toLowerCase() === name)
        const far = (item) => Math.abs((item.asked ?? item.weight) - weight) + ((item.slant ?? item.italic) === italic ? 0 : 1000)
        found = same.sort((a, b) => far(a) - far(b))[0]
        // sans-serif and the others come from the system. The font of the package is for a system without them.
        if (found || /^(serif|sans-serif|monospace|cursive|fantasy|system-ui)$/.test(name)) break
      }
      chosen.set(
        key,
        found
          ? { ...found, family: found.family + ', ' + family, weight: found.asked === undefined ? weight : found.weight, italic: found.asked === undefined ? italic : found.italic }
          : { family, weight, italic, ascent: 0.93, descent: 0.24 },
      )
    }
    return chosen.get(key)
  }
  const svg = await drawing(element, size, { face, metrics: face, measure: (text, font) => measured(text, face(font)), load: picture, render, placed })
  return renderPng(svg)
}
// ImageResponse is in the bundle of each page, and asks for the drawing here.
globalThis[Symbol.for('tessurix.image')] = drawPng

async function renderPng(svg) {
  const source = /^<svg[^>]*\sxmlns=/.test(svg)
    ? svg
    : svg.replace('<svg', '<svg xmlns="http://www.w3.org/2000/svg"')
  return (await sharp(Buffer.from(source), { limitInputPixels: 40000000 })).png().toBuffer()
}

/** Byte-limited cache, one job per key and few jobs at a time: decoding images is expensive. */
export function imageCache({ bytes = 64 * 1024 * 1024, parallel = 4, waiting = 64 } = {}) {
  const entries = new Map(),
    jobs = new Map(),
    line = []
  let used = 0,
    running = 0
  async function run(produce) {
    if (running >= parallel) {
      if (line.length >= waiting) throw Object.assign(Error('Too many image jobs'), { txStatus: 503 })
      await new Promise((go) => line.push(go))
    } else running++
    try {
      return await produce()
    } finally {
      // Hand the place over directly, so a new arrival cannot take it.
      const next = line.shift()
      if (next) next()
      else running--
    }
  }
  return function get(key, maxAge, produce) {
    const hit = entries.get(key)
    if (hit && hit.until > Date.now()) {
      entries.delete(key)
      entries.set(key, hit)
      return Promise.resolve(hit.value)
    }
    if (!jobs.has(key))
      jobs.set(
        key,
        run(produce)
          .then((value) => {
            if (entries.has(key)) used -= entries.get(key).value.body.length
            entries.delete(key)
            if (value.body.length <= bytes / 4) {
              entries.set(key, { value, until: Date.now() + maxAge * 1000 })
              used += value.body.length
              for (const [old, { value: { body } }] of entries) {
                if (used <= bytes) break
                entries.delete(old)
                used -= body.length
              }
            }
            return value
          })
          .finally(() => jobs.delete(key)),
      )
    return jobs.get(key)
  }
}

const refuse = (status, message) => Object.assign(Error(message), { txStatus: status })
async function download(url, maxBytes) {
  let response
  try {
    // A redirect could leave the allowed origins, so it is not followed.
    response = await fetch(url, {
      redirect: 'manual',
      headers: { accept: 'image/webp,image/avif,image/*;q=0.8' },
      signal: AbortSignal.timeout(10000),
    })
  } catch (error) {
    throw Object.assign(refuse(502, 'Image origin unavailable'), { cause: error })
  }
  const type = response.headers.get('content-type')?.split(';')[0].trim().toLowerCase() ?? ''
  const cancel = () => response.body?.cancel().catch(() => {})
  if (response.status !== 200) {
    await cancel()
    throw refuse(response.status === 404 ? 404 : 502, 'Image origin answered ' + response.status)
  }
  if (!/^image\/(png|jpe?g|webp|avif|gif)$/.test(type)) {
    await cancel()
    throw refuse(415, 'Unsupported remote image type: ' + type)
  }
  const chunks = []
  let size = 0
  try {
    for await (const chunk of response.body) {
      if ((size += chunk.length) > maxBytes) throw refuse(413, 'Remote image is larger than images.maxBytes')
      chunks.push(chunk)
    }
  } catch (error) {
    if (error.txStatus) throw error
    throw Object.assign(refuse(502, 'Image download failed'), { cause: error })
  }
  return { type, data: Buffer.concat(chunks) }
}
export function remoteImages(settings) {
  const cache = imageCache()
  const { maxAge } = settings
  return Object.assign(image, { maxAge })
  async function image(query, accept = '') {
    const params = new URLSearchParams(query)
    const width = Number(params.get('w'))
    const quality = Number(params.get('q') ?? settings.qualities[0])
    const avif = settings.formats.includes('image/avif') && accept.includes('image/avif')
    const source = params.get('url') ?? ''
    const url = URL.canParse(source) ? new URL(source) : null
    if (
      !url ||
      url.username ||
      url.password ||
      !settings.widths.includes(width) ||
      !settings.qualities.includes(quality) ||
      /(%2f|%5c)\.\.|\.\.(%2f|%5c)/i.test(url.pathname) ||
      !settings.allow.some((prefix) => url.href.startsWith(prefix))
    )
      throw refuse(400, 'Image is not allowed')
    url.hash = ''
    return cache([width, quality, avif, url.href].join(' '), settings.maxAge, async () => {
      const { type, data } = await download(url, settings.maxBytes)
      let image, info
      try {
        image = await sharp(data, { limitInputPixels: 40000000 })
        info = await image.metadata()
      } catch (error) {
        if (error.txStatus) throw error
        throw Object.assign(refuse(415, 'Invalid remote image'), { cause: error })
      }
      if (!formats.has(info.format)) throw refuse(415, 'Unsupported remote image type: ' + info.format)
      // Resizing would drop the animation.
      if (info.pages > 1 && info.format !== 'heif') return { type, body: data }
      const sized = image.rotate().resize({ width, withoutEnlargement: true })
      // AVIF looks the same with a lower number.
      const body = await (avif ? sized.avif({ quality: Math.max(1, quality - 20), effort: 3 }) : sized.webp({ quality })).toBuffer()
      return { type: avif ? 'image/avif' : 'image/webp', body }
    })
  }
}
