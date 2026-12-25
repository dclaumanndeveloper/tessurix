import { existsSync } from 'node:fs'
import { writeFile, mkdir } from 'node:fs/promises'
import { resolve } from 'node:path'

const standard = [320, 640, 960, 1280, 1920]
const formats = new Set(['png', 'jpeg', 'webp', 'heif', 'gif'])

/** Validated `images` of _routes.server.ts. Each entry is an origin, with an optional path prefix. */
export function imageSettings({ remote = [], maxBytes = 10 * 1024 * 1024, maxAge = 86400, qualities = [75], formats = ['image/webp'], widths = standard, ...rest } = {}) {
  if (Object.keys(rest).length) throw Error('Unknown images option: ' + Object.keys(rest)[0])
  for (const [name, value] of Object.entries({ maxBytes, maxAge }))
    if (!Number.isSafeInteger(value) || value < 1) throw Error('Invalid images.' + name)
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
  return { allow, maxBytes, maxAge, qualities, formats, widths: [...new Set(widths)].sort((a, b) => a - b) }
}

let library
async function sharp(...args) {
  library ??= (async () => {
    // Project fonts for generated images. Windows uses the installed fonts.
    if (process.platform !== 'win32' && !process.env.FONTCONFIG_FILE && existsSync('public/fonts')) {
      const file = resolve('.tessurix/fonts.conf')
      await mkdir('.tessurix/font-cache', { recursive: true })
      const xml = (text) => text.replaceAll('&', '&amp;').replaceAll('<', '&lt;')
      await writeFile(
        file,
        '<?xml version="1.0"?><fontconfig><include ignore_missing="yes">/etc/fonts/fonts.conf</include><dir>' +
          xml(resolve('public/fonts')) +
          '</dir><cachedir>' +
          xml(resolve('.tessurix/font-cache')) +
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

export async function renderPng(svg) {
  if (!/^<svg[\s>]/.test(svg)) throw Error('openGraphImage must return an <svg> element')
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
