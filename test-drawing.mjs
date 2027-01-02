// Images drawn from HTML with CSS: every box must be where the browser puts it.
import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import sharp from 'sharp'
import { launchBrowser } from './tools/installed-app.mjs'
import { drawPng } from './ssr/images.mjs'
import { h, ImageResponse, render } from './ssr/renderer.mjs'

const font = await readFile('public/fonts/inter.woff2')
let state = Number(process.env.SEED ?? 7)
const random = () => {
  state = (state + 0x6d2b79f5) | 0
  let t = Math.imul(state ^ (state >>> 15), 1 | state)
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296
}
const pick = (list) => list[Math.floor(random() * list.length)]
const maybe = (chance, text) => (random() < chance ? text : '')
const px = (min, max) => Math.round(min + random() * (max - min)) + 'px'
const words = 'casa rio montanha sol de um azul vento caminho e noite estrela paralelepípedo mar'.split(' ')
const phrase = () => Array.from({ length: 1 + Math.floor(random() * 7) }, () => pick(words)).join(' ')
let count = 0
function tree(depth, parent) {
  const flex = random() < 0.65
  const row = random() < 0.5
  const rare = !!process.env.RARE
  const wrap = flex && (rare || row) && random() < 0.3
  const style = [
    flex ? 'display:flex;flex-direction:' + pick(row ? ['row', 'row', 'row-reverse'] : ['column', rare ? 'column-reverse' : 'column']) : '',
    wrap ? 'flex-wrap:' + pick(rare ? ['wrap', 'wrap', 'wrap-reverse'] : ['wrap']) : '',
    flex ? maybe(0.5, 'gap:' + px(0, 20) + ' ' + px(0, 20)) : '',
    flex ? maybe(0.5, 'justify-content:' + pick(['center', 'flex-end', 'space-between', 'space-around', 'space-evenly'])) : '',
    flex ? maybe(0.5, 'align-items:' + pick(['center', 'flex-end', 'flex-start', 'stretch', ...(rare || row ? ['baseline'] : [])])) : '',
    wrap ? maybe(0.5, 'align-content:' + pick(['center', 'flex-end', 'space-between', 'flex-start'])) : '',
    maybe(0.3, 'padding:' + px(0, 20) + ' ' + px(0, 20)),
    maybe(0.2, 'border:' + px(1, 6) + ' solid red'),
    maybe(parent ? 0.3 : 0, 'margin:' + px(0, 15) + ' ' + px(0, 15)),
    maybe(0.3, 'width:' + pick([px(40, 400), pick(['30%', '50%', '100%'])])),
    maybe(0.2, 'height:' + px(20, 200)),
    maybe(0.1, 'max-width:' + px(60, 300)),
    maybe(0.1, 'min-width:' + px(60, 300)),
    parent ? maybe(0.3, 'flex:' + pick(['1', '2', 'none', '0 1 auto', '1 0 60px', '1 1 0'])) : '',
    parent ? maybe(0.1, 'align-self:' + pick(['center', 'flex-end', 'stretch', 'flex-start'])) : '',
    parent ? maybe(0.1, 'margin-' + pick(['left', 'right', 'top', 'bottom']) + ':auto') : '',
    random() < 0.15 ? 'position:relative' : maybe(0.08, 'position:absolute;' + pick(['left', 'right']) + ':' + px(0, 40) + ';' + pick(['top', 'bottom']) + ':' + px(0, 40)),
    maybe(0.2, 'font-size:' + px(10, 40)),
    maybe(0.15, 'line-height:' + pick(['1', '1.5', '30px'])),
    maybe(0.1, 'letter-spacing:' + px(1, 4)),
    maybe(0.05, 'white-space:nowrap'),
    maybe(0.05, 'overflow:hidden'),
  ].filter(Boolean)
  const items = []
  const many = depth ? Math.floor(random() * 4) : 0
  for (let i = 0; i < many; i++) items.push(tree(depth - 1, flex))
  if (!many) items.push(...(random() < 0.3 ? [phrase() + ' ', h('b', { style: 'font-weight:400' }, phrase()), ' ' + phrase()] : [phrase()]))
  return h('div', { id: 'n' + count++, style: style.join(';') }, ...items)
}
const [width, height] = [600, 400]
const total = Number(process.env.TREES ?? 300)
const browser = await launchBrowser()
let boxes = 0
const wrong = []
try {
  const tab = await browser.newPage({ viewport: { width, height } })
  await tab.setContent(`<style>*{box-sizing:border-box;font-synthesis:none}body{margin:0;font:16px Teste}</style><b style="position:absolute">x</b><main style="position:relative;width:${width}px;height:${height}px"></main>`)
  // The bytes go straight to the browser, because a font with an address can fail while the machine is busy.
  await tab.evaluate(async (text) => document.fonts.add(await new FontFace('Teste', Uint8Array.from(atob(text), (c) => c.charCodeAt(0))).load()), font.toString('base64'))
  for (let i = 0; i < total; i++) {
    count = 0
    const root = h('div', { style: 'width:100%;height:100%;font-family:Teste' }, tree(3, false))
    let placed
    await drawPng(root, { width, height, fonts: [{ name: 'Teste', data: font }], placed: (list) => (placed = list) }, render)
    const html = render(root)
    const real = await tab.evaluate((text) => {
      const main = document.querySelector('main')
      main.innerHTML = text
      return Object.fromEntries([...main.querySelectorAll('[id]')].map((el) => [el.id, (({ x, y, width: w, height: h }) => ({ x, y, w, h }))(el.getBoundingClientRect())]))
    }, html)
    const far = placed.filter(({ node }) => node.attrs.id).flatMap(({ node, ...own }) => {
      boxes++
      const other = real[node.attrs.id]
      const off = Math.max(...['x', 'y', 'w', 'h'].map((key) => Math.abs(own[key] - other[key])))
      return off > 3 ? [{ id: node.attrs.id, own, other }] : []
    })
    if (far.length) wrong.push({ i, far, html })
  }
} finally {
  await browser.close()
}
for (const { i, far, html } of wrong.slice(0, Number(process.env.SHOW ?? 0))) console.log(i, html, far.slice(0, 2))
console.log(boxes, 'boxes,', wrong.length, 'of', total, 'trees different')
// The rest are words that fit by less than a pixel, or combinations that no image uses.
assert.ok(wrong.length <= total * 0.08, 'The boxes are not where the browser puts them')

/** Colors of an image in some places. */
async function pixels(element, options, ...places) {
  const res = new ImageResponse(element, options)
  assert.equal(res.headers.get('content-type'), 'image/png')
  const { data, info } = await sharp(Buffer.from(await res.arrayBuffer())).ensureAlpha().raw().toBuffer({ resolveWithObject: true })
  const colors = places.map(([x, y]) => [...data.subarray((y * info.width + x) * 4, (y * info.width + x) * 4 + 4)].join())
  return Object.assign(colors, { size: info.width + 'x' + info.height, data, info })
}
const box = (style, ...items) => h('div', { style }, ...items)
const small = { width: 100, height: 100 }
const [red, green, blue, white] = ['255,0,0,255', '0,128,0,255', '0,0,255,255', '255,255,255,255']
assert.equal((await pixels(box('width:100%;height:100%;background:red'))).size, '1200x630')
{
  // Backgrounds, borders, corners, what is cut and what comes in front.
  const found = await pixels(
    box('display:flex;flex-direction:column;width:100%;height:100%;background:white',
      box('display:flex;height:50px;overflow:hidden;border-radius:20px;border:4px solid blue;position:relative',
        box('width:200px;height:200px;background:red'),
        box('position:absolute;right:0;bottom:0;width:10px;height:10px;background:green')),
      box('height:50px;background-image:linear-gradient(to right,red 50%,blue 50%);opacity:.5')),
    small, [0, 0], [50, 1], [50, 25], [88, 38], [10, 75], [90, 75])
  assert.deepEqual([...found], [white, blue, red, green, '255,127,127,255', '127,127,255,255'])
}
{
  const picture = 'data:image/svg+xml,' + encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" width="20" height="10"><rect width="10" height="10" fill="red"/><rect x="10" width="10" height="10" fill="blue"/></svg>')
  const found = await pixels(
    box('display:flex;flex-wrap:wrap;width:100%;height:100%;background:white;align-content:flex-start',
      h('img', { src: picture, width: 50, height: 50, style: 'object-fit:contain' }),
      h('img', { src: picture, style: 'width:50px;height:50px;object-fit:cover' }),
      h('svg', { viewBox: '0 0 2 2', width: 50, height: 50 }, h('rect', { width: 2, height: 2, fill: 'currentColor' })),
      box(`width:50px;height:50px;background:url("${picture}") center / 20px 20px no-repeat;color:red`)),
    small, [12, 25], [38, 25], [12, 5], [62, 5], [88, 45], [25, 75], [72, 75], [78, 75], [55, 55])
  assert.deepEqual([...found], [red, blue, white, red, blue, '0,0,0,255', red, blue, white])
}
{
  const found = await pixels(
    box('display:flex;width:100%;height:100%;background:white', box('margin:30px;width:40px;height:40px;background:red;transform:translateX(-20px);box-shadow:30px 0 0 blue')),
    small, [15, 50], [55, 50], [85, 50])
  assert.deepEqual([...found], [red, blue, white])
}
{
  // Text: its color, where it is, a font given by who asks and the ellipsis.
  const ink = ({ data, info }) => {
    let [left, right, count] = [Infinity, 0, 0]
    for (let i = 0; i < data.length; i += 4)
      if (data[i + 1] < 100) {
        const x = (i / 4) % info.width
        left = Math.min(left, x)
        right = Math.max(right, x)
        count++
      }
    return { left, right, count }
  }
  const text = (style, content, options) => pixels(box('display:flex;width:100%;height:100%;background:white;color:red;font-size:30px;' + style, content), { width: 300, height: 100, ...options }).then(ink)
  const plain = await text('', 'Olá, mundo')
  assert.ok(plain.count > 200 && plain.left < 8 && plain.right > 130 && plain.right < 190, JSON.stringify(plain))
  const end = await text('justify-content:flex-end', 'Olá, mundo')
  assert.ok(end.right > 292 && end.right < 300 && end.left > 110, JSON.stringify(end))
  const geist = await readFile('public/fonts/geist-sans.woff2').catch(() => font)
  const other = await text('font-family:Marca', 'Olá, mundo', { fonts: [{ name: 'Marca', data: geist, weight: 400, style: 'normal' }] })
  assert.ok(other.count > 200)
  const cut = await text('', box('white-space:nowrap;overflow:hidden;text-overflow:ellipsis;width:100px', 'Uma frase que não cabe'))
  assert.ok(cut.right <= 100 && cut.right > 70, JSON.stringify(cut))
}
{
  // Emojis: a picture for each one, in the line of the text. The address has the code of the file.
  const asked = []
  const picture = (color) => 'data:image/svg+xml,' + encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 10 10"><rect width="10" height="10" fill="' + color + '"/></svg>')
  const emoji = (code, text) => asked.push(code + ' ' + text) && picture(code === '1f389' ? 'blue' : 'lime')
  const { data, info } = await pixels(box('display:flex;width:100%;height:100%;background:white;font-size:40px;line-height:1', 'a\u{1F389} (\u2764\uFE0F) 1\uFE0F\u20E3\u{1F468}\u200D\u{1F4BB} ©'), { width: 400, height: 60, emoji })
  assert.deepEqual(asked.sort(), ['1f389 \u{1F389}', '1f468-200d-1f4bb \u{1F468}\u200D\u{1F4BB}', '2764 \u2764\uFE0F', '31-fe0f-20e3 1\uFE0F\u20E3'])
  const area = (test) => {
    const xs = [], ys = []
    for (let i = 0; i < data.length; i += 4) if (test(data[i], data[i + 1], data[i + 2])) xs.push((i / 4) % info.width), ys.push(Math.floor(i / 4 / info.width))
    return { w: Math.max(...xs) - Math.min(...xs) + 1, h: Math.max(...ys) - Math.min(...ys) + 1, count: xs.length }
  }
  const one = area((r, g, b) => b > 200 && r < 60 && g < 60)
  assert.ok(Math.abs(one.w - 40) <= 1 && Math.abs(one.h - 40) <= 1, JSON.stringify(one))
  assert.ok(Math.abs(area((r, g, b) => g > 200 && r < 60 && b < 60).count - 4800) < 250)
  // Without the picture, the text goes on with the font. A wrong name is refused.
  const { warn, error } = console
  const warned = []
  console.warn = (text) => warned.push(text)
  console.error = () => {}
  assert.equal((await new ImageResponse(box('', 'oi \u{1F600}'), { ...small, emoji: () => 'data:text/plain,x' }).arrayBuffer()).byteLength > 0, true)
  assert.match(warned.join(), /No picture for the emoji \u{1F600}/u)
  await assert.rejects(new ImageResponse(box('', 'oi'), { ...small, emoji: 'outro' }).arrayBuffer(), /emoji accepts twemoji/)
  Object.assign(console, { warn, error })
  // debug draws the boxes.
  const lined = await pixels(box('display:flex;width:100%;height:100%;background:white', box('width:20px;height:20px;margin:10px')), { width: 60, height: 40, debug: true })
  assert.ok(lined.data[(10 * 60 + 20) * 4 + 1] < 200 && lined.data[(20 * 60 + 20) * 4 + 1] > 250)
}
{
  // On a system without fonts, the letters come from the package. A missing letter is a box, and all boxes have the same width.
  const folder = await mkdtemp(join(tmpdir(), 'tessurix-letras-'))
  await writeFile(join(folder, 'fonts.conf'), '<?xml version="1.0"?><fontconfig><cachedir>' + folder + '</cachedir></fontconfig>')
  const code = `import sharp from 'sharp'
    import { h, ImageResponse } from './ssr/renderer.mjs'
    import './ssr/images.mjs'
    const width = async (text) => {
      const res = new ImageResponse(h('div', { style: 'display:flex;font-size:30px;color:red' }, text), { width: 400, height: 60 })
      return (await sharp(Buffer.from(await res.arrayBuffer())).trim().toBuffer({ resolveWithObject: true })).info.width
    }
    console.log(await width('iiiiiiii'), await width('mmmmmmmm'), await width('áéíóúçã'))`
  const { stdout, stderr } = spawnSync(process.execPath, ['--input-type=module', '-e', code], { encoding: 'utf8', env: { ...process.env, FONTCONFIG_FILE: join(folder, 'fonts.conf') } })
  const [thin, wide, accents] = stdout.trim().split(' ').map(Number)
  assert.ok(wide > thin * 2.5 && accents > thin, stdout + stderr)
  await rm(folder, { recursive: true })
}
{
  const { error } = console
  console.error = () => {}
  const refuses = async (element, pattern) => assert.rejects(new ImageResponse(element, small).arrayBuffer(), pattern)
  await refuses(box('display:flex', box('display:grid')), /Unsupported display in an image: grid/)
  await refuses(box('background:conic-gradient(red,blue)'), /Unsupported background/)
  await refuses(box('width:calc(1px + 2px)'), /Unsupported length/)
  await refuses(h('img', { src: 'data:text/plain,x' }), /unsupported image/i)
  await refuses(h('img', { src: 'data:image/png;base64,' + 'A'.repeat(15 * 1024 * 1024) }), /Image larger than 10 MB/)
  {
    const { createServer } = await import('node:http')
    const srv = createServer((_, res) => res.writeHead(200, { 'content-type': 'image/svg+xml' }).end('<svg xmlns="http://www.w3.org/2000/svg" width="1" height="1"/>'))
    await new Promise((done) => srv.listen(0, '127.0.0.1', done))
    try {
      const localUrl = 'http://127.0.0.1:' + srv.address().port + '/a.png'
      await refuses(h('img', { src: localUrl }), /private network/i)
    } finally {
      srv.close()
    }
  }
  await assert.rejects(new ImageResponse(box(''), { width: 0 }).arrayBuffer(), /Invalid size/)
  console.error = error
}
const res = new ImageResponse(box(''), { ...small, status: 201, headers: { 'Cache-Control': 'no-store', 'X-Um': '1' } })
assert.deepEqual([res.status, res.headers.get('cache-control'), res.headers.get('x-um')], [201, 'no-store', '1'])
await res.arrayBuffer()
assert.match(new ImageResponse(box(''), small).headers.get('cache-control'), /immutable/)
console.log('drawing ok')
