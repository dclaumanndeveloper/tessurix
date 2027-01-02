import { existsSync, rmSync } from 'node:fs'
import { createHash, randomUUID } from 'node:crypto'
import { lookup } from 'node:dns/promises'
import { mkdir, mkdtemp, readdir, readFile, rename, rm, stat, utimes, writeFile } from 'node:fs/promises'
import { request as httpRequest } from 'node:http'
import { request as httpsRequest } from 'node:https'
import { BlockList, isIP } from 'node:net'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { withBase } from './base.mjs'
import { canonicalPath } from './patterns.mjs'
import { drawing, emojis } from './drawing.mjs'
import { fontInfo } from './fonts.mjs'
import { sfnt } from './sfnt.mjs'
import { escape } from './renderer.mjs'

const standard = [320, 640, 960, 1280, 1920]
const formats = new Set(['png', 'jpeg', 'webp', 'heif', 'gif'])

const literal = (text) => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
// ** any number of parts, * only one.
const wild = (text, one) => text.split(/(\*\*|\*)/).map((part) => (part === '**' ? '.*' : part === '*' ? one : literal(part))).join('')
/**
 * An entry of images.remote or images.local: a prefix, or a pattern with * and **.
 * The parts are regular expressions, as Vercel reads them. whole is the one of the full address.
 */
export function imagePattern(entry, local) {
  const parts = typeof entry === 'string' ? /^(?:(https?):\/\/([a-z0-9.*-]+|\[[0-9a-f:]+\])(?::(\d+))?)?(\/[^?#\s\\]*)?(\?[^#\s]+)?$/i.exec(entry) : null
  const [, protocol, host, port, path = '/', search] = parts ?? []
  const labels = host?.split('.') ?? []
  if (
    !parts ||
    local !== !protocol ||
    /\*{3}|[^/]\*\*|\*\*./.test(path) ||
    path.split('/').includes('..') ||
    // * is a whole label. ** is one or more, only at the start.
    labels.some((label, i) => label.includes('*') && label !== '*' && !(label === '**' && i === 0)) ||
    (local && /^\/(_|\/|$)/.test(path))
  )
    throw Error('Invalid images.' + (local ? 'local' : 'remote') + ' entry: ' + entry)
  const exact = path.includes('*') || search !== undefined
  // The final slash keeps /fotos from matching /fotos-privadas.
  const folder = exact || path.endsWith('/') ? path : path + '/'
  const pathname = wild(folder, '[^/?]+').replaceAll('.*', '[^?]*') + (exact ? '' : '[^?]*')
  const hostname = host?.toLowerCase().split('.').map((label) => (label === '**' ? '(?:[^./:@?#]+\\.)*[^./:@?#]+' : label === '*' ? '[^./:@?#]+' : literal(label))).join('\\.')
  const plain = port && Number(port) !== (protocol?.toLowerCase() === 'https' ? 443 : 80) ? port : ''
  return {
    ...(protocol && { protocol: protocol.toLowerCase(), hostname: '^' + hostname + '$', port: plain }),
    pathname: '^' + pathname + '$',
    ...(search !== undefined && { search }),
    /** The project wrote this very host, so a private address is a choice. */
    named: !!host && !host.includes('*') && (host === 'localhost' || !!isIP(host.replace(/^\[|\]$/g, ''))),
    whole: '^' + (protocol ? protocol.toLowerCase() + '://' + hostname + (plain && ':' + plain) : '') + pathname + (search === undefined ? '(?:\\?.*)?' : literal(search)) + '$',
  }
}
/** Validated `images` of _routes.server.ts. */
export function imageSettings({ remote = [], local = [], maxBytes = 10 * 1024 * 1024, maxAge = 86400, maxRedirects = 3, maxDiskBytes = 512 * 1024 * 1024, allowSVG = false, allowLocalIP = false, qualities = [75], formats = ['image/webp'], widths = standard, unoptimized = false, sharp = {}, ...rest } = {}) {
  if (Object.keys(rest).length) throw Error('Unknown images option: ' + Object.keys(rest)[0])
  for (const [name, value] of Object.entries({ maxBytes, maxAge }))
    if (!Number.isSafeInteger(value) || value < 1) throw Error('Invalid images.' + name)
  for (const [name, value] of Object.entries({ maxRedirects, maxDiskBytes }))
    if (!Number.isSafeInteger(value) || value < 0) throw Error('Invalid images.' + name)
  for (const [name, value] of Object.entries({ unoptimized, allowSVG, allowLocalIP }))
    if (typeof value !== 'boolean') throw Error('images.' + name + ' must be true or false')
  for (const [name, value] of Object.entries({ remote, local })) if (!Array.isArray(value)) throw Error('images.' + name + ' must be a list')
  const allow = [...remote.map((entry) => imagePattern(entry, false)), ...local.map((entry) => imagePattern(entry, true))]
  if (!Array.isArray(qualities) || !qualities.length || qualities.some((q) => !Number.isSafeInteger(q) || q < 1 || q > 100))
    throw Error('Invalid images.qualities')
  if (!Array.isArray(formats) || !formats.length || formats.some((f) => !['image/avif', 'image/webp'].includes(f)))
    throw Error('images.formats accepts image/avif and image/webp')
  if (!Array.isArray(widths) || !widths.length || widths.length > 25 || widths.some((w) => !Number.isSafeInteger(w) || w < 16 || w > 3840))
    throw Error('images.widths needs 1 to 25 widths, from 16 to 3840')
  const { concurrency, cache, sequentialRead, maxPixels = 40000000, timeout = 7, ...others } = sharp
  if (Object.keys(others).length) throw Error('Unknown images.sharp option: ' + Object.keys(others)[0])
  for (const [name, value] of Object.entries({ concurrency, maxPixels, timeout }))
    if (value !== undefined && (!Number.isSafeInteger(value) || value < 1)) throw Error('Invalid images.sharp.' + name)
  for (const [name, value] of Object.entries({ cache, sequentialRead }))
    if (value !== undefined && typeof value !== 'boolean') throw Error('images.sharp.' + name + ' must be true or false')
  return { sharp: { concurrency, cache, sequentialRead, maxPixels, timeout }, allow: unoptimized ? [] : allow, unoptimized, maxBytes, maxAge, maxRedirects, maxDiskBytes, allowSVG, allowLocalIP, qualities, formats, widths: [...new Set(widths)].sort((a, b) => a - b) }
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
/** images.sharp: threads and memory of the whole process. */
let tuned
async function tune({ concurrency, cache }) {
  if (tuned || (concurrency === undefined && cache === undefined)) return
  tuned = true
  const { default: engine } = await import('sharp')
  if (concurrency) engine.concurrency(concurrency)
  if (cache !== undefined) engine.cache(cache)
}

const known = new Map()
/** A font as a file, because the library that draws opens it by its address. */
async function fontFile(data) {
  const bytes = Buffer.isBuffer(data) ? data : data instanceof Uint8Array ? Buffer.from(data) : Buffer.from(new Uint8Array(data))
  const hash = createHash('sha256').update(bytes).digest('hex')
  if (known.has(hash)) {
    const entry = known.get(hash)
    known.delete(hash)
    known.set(hash, entry)
    return entry
  }
  if (known.size >= 64) {
    const oldest = known.keys().next().value
    const evicted = known.get(oldest)
    known.delete(oldest)
    evicted?.then(({ file }) => rm(file, { force: true }).catch(() => {}), () => {})
  }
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
  if (widths.has(key)) {
    const value = widths.get(key)
    widths.delete(key)
    widths.set(key, value)
    return value
  }
  // The marks at the ends keep the spaces and the margins of the letters in the count.
  const [full, empty] = await Promise.all(
    ['|' + text + '|', '||'].map(async (part) => {
      const markup = '<span font_family="' + escape(family) + '" font_weight="' + weight + '"' + (italic ? ' font_style="italic"' : '') + '>' + escape(part) + '</span>'
      const image = await sharp({ text: { text: markup, font: 'sans 200', dpi: 72, rgba: true, ...(file ? { fontfile: file } : {}) } })
      return (await image.raw().toBuffer({ resolveWithObject: true })).info.width
    }),
  )
  if (widths.size >= 20000) widths.delete(widths.keys().next().value)
  widths.set(key, (full - empty) / 200)
  return widths.get(key)
}
const most = 10 * 1024 * 1024
async function picture(address, { allowSVG = false } = {}) {
  let data
  if (address.startsWith('data:')) {
    if (address.length > Math.ceil(most * 1.4)) throw Error('Image larger than 10 MB: data:')
    data = Buffer.from(await (await fetch(address)).arrayBuffer())
    if (data.length > most) throw Error('Image larger than 10 MB: data:')
  } else if (/^https?:\/\//.test(address)) {
    const { data: fetched } = await download(
      new URL(address),
      { maxBytes: most, maxRedirects: 3, allowLocalIP: false, allowSVG },
      { own: false, named: false },
    )
    data = fetched
  } else {
    // A file of public/, with the address that the page uses.
    const assets = JSON.parse(await readFile('.tessurix/assets.json', 'utf8'))
    const path = canonicalPath(address.split(/[?#]/)[0])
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
const cdn = 'https://cdn.jsdelivr.net/npm/'
const upper = (base) => (code) => cdn + base + code.toUpperCase().split('-').map((part) => part.padStart(4, '0')).join('-') + '.svg'
/** The same sets of next/og. A function gives the address of any other, such as one in public/. */
const emojiSets = {
  twemoji: (code) => cdn + '@twemoji/svg@15.0.0/' + code + '.svg',
  openmoji: upper('openmoji@17.0.0/color/svg/'),
  blobmoji: upper('@svgmoji/blob@2.0.0/svg/'),
  noto: upper('@svgmoji/noto@2.0.0/svg/'),
}
const emojiFiles = new Map()
/** The pictures of the emojis of an element. When one does not arrive, the font of the system draws it. */
async function emojiPictures(element, set) {
  if (set === false) return new Map()
  const source = typeof set === 'function' ? set : Object.hasOwn(emojiSets, set) ? emojiSets[set] : undefined
  if (!source) throw Error('emoji accepts ' + Object.keys(emojiSets).join(', ') + ', a function or false')
  const wanted = new Set()
  const read = (item) => {
    if (typeof item === 'string') for (const [i, part] of item.split(emojis).entries()) i % 2 && wanted.add(part)
    if (Array.isArray(item)) item.forEach(read)
    else if (item?.items && item.tag !== 'svg') read(item.items)
  }
  read(element)
  const found = new Map()
  await Promise.all([...wanted].map(async (text) => {
    // The files leave out the selector of a lone symbol. Only the first set does it in the keys, such as 1️⃣.
    const plain = text.includes('\u200d') || (set !== 'twemoji' && text.includes('\u20e3')) ? text : text.replaceAll('\ufe0f', '')
    const address = String(source([...plain].map((letter) => letter.codePointAt(0).toString(16)).join('-'), text))
    if (!emojiFiles.has(address)) {
      if (emojiFiles.size >= 500) emojiFiles.delete(emojiFiles.keys().next().value)
      const limit = new Promise((_, reject) => setTimeout(() => reject(Error('timeout')), 5000).unref())
      emojiFiles.set(address, Promise.race([picture(address, { allowSVG: true }), limit]).catch((error) => {
        console.warn('[tessurix] No picture for the emoji ' + text + ' in ' + address + ': ' + (error.cause?.message ?? error.message))
        // Another image tries again later.
        setTimeout(() => emojiFiles.delete(address), 60000).unref()
      }))
    }
    const file = await emojiFiles.get(address)
    if (file) found.set(text, { address, file })
  }))
  return found
}
/** PNG of an element with HTML and CSS. render writes the <svg> elements inside it. */
export async function drawPng(element, { width = 1200, height = 630, fonts = [], emoji = 'twemoji', debug = false, placed } = {}, render) {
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
  const drawn = await emojiPictures(element, emoji)
  const known = new Map([...drawn.values()].map(({ address, file }) => [address, file]))
  const svg = await drawing(element, size, {
    face,
    metrics: face,
    measure: (text, font) => measured(text, face(font)),
    load: (address) => known.get(address) ?? picture(address),
    emoji: drawn.size ? (text) => drawn.get(text)?.address : undefined,
    render,
    placed,
    debug,
  })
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

/**
 * Byte-limited cache, one job per key and few jobs at a time: decoding images is expensive.
 * stale: an old image is sent while the new one is made. disk: of imageDisk().
 */
export function imageCache({ bytes = 64 * 1024 * 1024, parallel = 4, waiting = 64, stale = false, disk } = {}) {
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
  function keep(key, value, until) {
    if (entries.has(key)) used -= entries.get(key).value.body.length
    entries.delete(key)
    if (value.body.length > bytes / 4) return
    entries.set(key, { value, until })
    used += value.body.length
    for (const [old, { value: { body } }] of entries) {
      if (used <= bytes) break
      entries.delete(old)
      used -= body.length
    }
  }
  /** One at a time for each key. */
  function make(key, maxAge, produce) {
    if (!jobs.has(key))
      jobs.set(
        key,
        run(produce)
          .then(async (value) => {
            const until = Date.now() + (value.age ?? maxAge) * 1000
            keep(key, value, until)
            await disk?.write(key, value, until)
            return value
          })
          .finally(() => jobs.delete(key)),
      )
    return jobs.get(key)
  }
  return async function get(key, maxAge, produce) {
    let hit = entries.get(key)
    if (!hit && disk && !jobs.has(key)) {
      hit = await disk.read(key)
      if (hit) keep(key, hit.value, hit.until)
    } else if (hit) {
      entries.delete(key)
      entries.set(key, hit)
    }
    if (hit && hit.until > Date.now()) return hit.value
    const job = make(key, maxAge, produce)
    if (!hit || !stale) return job
    // The old one goes now, and the new one is for the next visitor.
    job.catch(() => {})
    return hit.value
  }
}

const refuse = (status, message) => Object.assign(Error(message), { txStatus: status })
// Networks that a visitor cannot reach alone, so the server does not reach them for one.
const inner = new BlockList()
for (const [net, bits] of [['0.0.0.0', 8], ['10.0.0.0', 8], ['100.64.0.0', 10], ['127.0.0.0', 8], ['169.254.0.0', 16], ['172.16.0.0', 12], ['192.0.0.0', 24], ['192.168.0.0', 16], ['198.18.0.0', 15], ['224.0.0.0', 3]])
  inner.addSubnet(net, bits, 'ipv4')
for (const [net, bits] of [['::', 127], ['::ffff:0:0', 96], ['64:ff9b::', 96], ['64:ff9b:1::', 48], ['100::', 64], ['2002::', 16], ['fc00::', 7], ['fe80::', 10], ['fec0::', 10], ['ff00::', 8]]) inner.addSubnet(net, bits, 'ipv6')
const isPrivate = (address, family) => inner.check(address, family === 6 ? 'ipv6' : 'ipv4')
function pinnedGet(url, { allowPrivate, privateStatus, headers, timeoutMs }) {
  if (!/^https?:$/.test(url.protocol)) return Promise.reject(refuse(502, 'Image origin answered with another protocol'))
  const host = url.hostname.replace(/^\[|\]$/g, '')
  const literal = isIP(host)
  if (literal && !allowPrivate && isPrivate(host, literal)) return Promise.reject(refuse(privateStatus, 'Image in a private network'))
  const send = url.protocol === 'https:' ? httpsRequest : httpRequest
  return new Promise((resolve, reject) => {
    const req = send(
      url,
      {
        method: 'GET',
        agent: false,
        headers,
        signal: AbortSignal.timeout(timeoutMs),
        lookup(hostname, options, callback) {
          lookup(hostname, { all: true, verbatim: true }).then(
            (list) => {
              if (!list.length) return callback(refuse(502, 'Image origin unavailable'))
              if (!allowPrivate && list.some(({ address, family }) => isPrivate(address, family)))
                return callback(refuse(privateStatus, 'Image in a private network'))
              if (options?.all) return callback(null, list)
              callback(null, list[0].address, list[0].family)
            },
            () => callback(refuse(502, 'Image origin unavailable')),
          )
        },
      },
      (res) => {
        resolve({
          status: res.statusCode ?? 0,
          headers: {
            get(name) {
              const value = res.headers[name.toLowerCase()]
              return Array.isArray(value) ? value[0] : (value ?? null)
            },
          },
          body: res,
        })
      },
    )
    req.on('error', reject)
    req.end()
  })
}
/** own: an image of this site. named: a private address that the project wrote. */
async function download(url, { maxBytes, maxRedirects, allowLocalIP, allowSVG }, { own, named, allow }) {
  let response
  for (let left = own ? 0 : maxRedirects, first = true; ; left--, first = false) {
    try {
      response = await pinnedGet(url, {
        allowPrivate: own || allowLocalIP || (first && named),
        privateStatus: first ? 400 : 502,
        headers: { accept: 'image/webp,image/avif,image/*;q=0.8' },
        timeoutMs: 10000,
      })
    } catch (error) {
      if (error.txStatus) throw error
      throw Object.assign(refuse(502, 'Image origin unavailable'), { cause: error })
    }
    const to = [301, 302, 303, 307, 308].includes(response.status) && response.headers.get('location')
    if (!to || left < 1 || !URL.canParse(to, url)) break
    response.body.destroy()
    const nextUrl = new URL(to, url)
    if (!/^https?:$/.test(nextUrl.protocol)) throw refuse(502, 'Image origin answered with another protocol')
    if (allow && nextUrl.origin !== url.origin && !allow.some(({ test }) => test.test(nextUrl.href)))
      throw refuse(502, 'Image redirect target is not allowed')
    url = nextUrl
  }
  const type = response.headers.get('content-type')?.split(';')[0].trim().toLowerCase() ?? ''
  const cancel = () => response.body.destroy()
  if (response.status !== 200) {
    cancel()
    throw refuse(response.status === 404 ? 404 : 502, 'Image origin answered ' + response.status)
  }
  if (!/^image\/(png|jpe?g|webp|avif|gif)$/.test(type) && !(allowSVG && type === 'image/svg+xml')) {
    cancel()
    throw refuse(415, 'Unsupported remote image type: ' + type)
  }
  const chunks = []
  let size = 0
  try {
    for await (const chunk of response.body) {
      if ((size += chunk.length) > maxBytes) {
        cancel()
        throw refuse(413, 'Remote image is larger than images.maxBytes')
      }
      chunks.push(chunk)
    }
  } catch (error) {
    if (error.txStatus) throw error
    throw Object.assign(refuse(502, 'Image download failed'), { cause: error })
  }
  const control = response.headers.get('cache-control') ?? ''
  const age = Number((/(?:^|[,\s])s-maxage="?(\d+)/i.exec(control) ?? /(?:^|[,\s])max-age="?(\d+)/i.exec(control))?.[1] ?? 0)
  return { type, data: Buffer.concat(chunks), age: Math.min(age, 31536000) }
}
/** The resized images in a folder, so a server that starts again does not make them again. */
export function imageDisk(folder, limit) {
  if (!folder || !limit) return
  const own = /^[a-f0-9]{64}$/
  const at = (key) => join(folder, createHash('sha256').update(key).digest('hex'))
  let used, cleaning
  async function clean() {
    const files = []
    for (const name of await readdir(folder)) {
      const info = own.test(name) && (await stat(join(folder, name)).catch(() => undefined))
      if (info) files.push({ name, size: info.size, at: info.mtimeMs })
    }
    used = files.reduce((sum, { size }) => sum + size, 0)
    if (used <= limit) return
    // Down to 90%, so the next image does not clean it again.
    for (const { name, size } of files.sort((a, b) => a.at - b.at)) {
      if (used <= limit * 0.9) break
      await rm(join(folder, name), { force: true })
      used -= size
    }
  }
  return {
    async read(key) {
      try {
        const file = at(key)
        const bytes = await readFile(file)
        const end = bytes.indexOf(10)
        const { key: saved, type, age, until } = JSON.parse(bytes.subarray(0, end))
        if (saved !== key) return
        // The time of the file says which ones are still used.
        const now = new Date()
        utimes(file, now, now).catch(() => {})
        return { value: { type, age, body: bytes.subarray(end + 1) }, until }
      } catch {}
    },
    async write(key, { type, age, body }, until) {
      try {
        const bytes = Buffer.concat([Buffer.from(JSON.stringify({ key, type, age, until }) + '\n'), body])
        if (bytes.length > limit) return
        await mkdir(folder, { recursive: true })
        const file = at(key)
        const draft = file + '.' + randomUUID()
        await writeFile(draft, bytes)
        await rename(draft, file)
        if (used !== undefined) used += bytes.length
        if (used === undefined || used > limit) await (cleaning ??= clean().finally(() => (cleaning = undefined)))
      } catch {
        // A folder that only reads. The memory is enough.
      }
    },
  }
}
export function remoteImages(settings, folder) {
  const { maxPixels, timeout, sequentialRead, ...engine } = settings.sharp
  const cache = imageCache({ stale: true, disk: imageDisk(folder, settings.maxDiskBytes) })
  const allow = settings.allow.map(({ whole, named }) => ({ test: new RegExp(whole), named }))
  /** own: the address of this server, for the images of images.local. */
  return async function image(query, accept = '', own) {
    const params = new URLSearchParams(query)
    const width = Number(params.get('w'))
    const quality = Number(params.get('q') ?? settings.qualities[0])
    const avif = settings.formats.includes('image/avif') && accept.includes('image/avif')
    const source = params.get('url') ?? ''
    const local = /^\/(?![/\\])/.test(source) && !!own
    const url = local ? new URL(source, own) : URL.canParse(source) ? new URL(source) : null
    if (url) url.hash = ''
    const address = url && (local ? url.pathname + url.search : url.href)
    const found = address && allow.find(({ test }) => test.test(address))
    if (
      !found ||
      url.username ||
      url.password ||
      (local && url.origin !== new URL(own).origin) ||
      !settings.widths.includes(width) ||
      !settings.qualities.includes(quality) ||
      /(%2f|%5c)\.\.|\.\.(%2f|%5c)/i.test(url.pathname)
    )
      throw refuse(400, 'Image is not allowed')
    if (local) url.pathname = withBase(url.pathname)
    return cache([width, quality, avif, address].join(' '), settings.maxAge, async () => {
      const { type, data, age: given } = await download(url, settings, { own: local, named: found.named, allow })
      const age = Math.max(settings.maxAge, given)
      if (type === 'image/svg+xml') return { type, body: data, age }
      let image, info
      try {
        await tune(engine)
        image = (await sharp(data, { limitInputPixels: maxPixels, ...(sequentialRead !== undefined && { sequentialRead }) })).timeout({ seconds: timeout })
        info = await image.metadata()
      } catch (error) {
        if (error.txStatus) throw error
        throw Object.assign(refuse(415, 'Invalid remote image'), { cause: error })
      }
      if (!formats.has(info.format)) throw refuse(415, 'Unsupported remote image type: ' + info.format)
      // Resizing would drop the animation.
      if (info.pages > 1 && info.format !== 'heif') return { type, body: data, age }
      const sized = image.rotate().resize({ width, withoutEnlargement: true })
      // AVIF looks the same with a lower number.
      const body = await (avif ? sized.avif({ quality: Math.max(1, quality - 20), effort: 3 }) : sized.webp({ quality })).toBuffer()
      return { type: avif ? 'image/avif' : 'image/webp', body, age }
    })
  }
}
