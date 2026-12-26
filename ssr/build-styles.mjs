// Files that url() names in the styles of the project and of its packages, such as the fonts of KaTeX.
import { createHash } from 'node:crypto'
import { existsSync, statSync } from 'node:fs'
import { mkdir, readFile, writeFile } from 'node:fs/promises'
import { createRequire } from 'node:module'
import { basename, dirname, extname, join, relative, resolve, sep } from 'node:path'

const near = (from, to) => {
  const path = relative(from, to).split(sep).join('/')
  return path.startsWith('.') ? path : './' + path
}
/** Copies a file to public/_media, with the hash of its content in the name. Returns its address. */
export async function publishFile(path, data) {
  const content = data ?? (await readFile(path))
  const end = extname(path)
  const hash = createHash('sha256').update(content).digest('hex').slice(0, 12)
  const src = '/_media/' + (basename(path, end).replace(/[^\w-]+/g, '-').replace(/^-+/, '') || 'imagem') + '.' + hash + end.toLowerCase()
  await mkdir('public/_media', { recursive: true })
  await writeFile('public' + src, content)
  return src
}
/** The address of a file that the styles in this folder name, or undefined for one that the browser finds by itself. */
export async function addressIn(folder, text) {
  if (/^([a-z][\w+.-]*:|[/#]|$)/i.test(text)) return
  const [, name, rest] = /^([^?#]*)(.*)$/s.exec(text)
  const path = resolve(folder, decodeURI(name))
  if (!existsSync(path) || !statSync(path).isFile()) return
  return (await publishFile(path)) + rest
}
/** The same styles, with the addresses that the site answers. */
export async function placeUrls(css, folder) {
  const parts = []
  let at = 0
  for (const found of css.matchAll(/\/\*.*?\*\/|\burl\(\s*(?:"([^"\n]*)"|'([^'\n]*)'|([^\s"')]+))\s*\)/gs)) {
    const text = found[1] ?? found[2] ?? found[3]
    const address = text === undefined ? undefined : await addressIn(folder, text)
    if (!address) continue
    parts.push(css.slice(at, found.index), 'url("' + address + '")')
    at = found.index + found[0].length
  }
  return parts.join('') + css.slice(at)
}
/** With basePath, the files of the site are inside it. */
export const withBase = (css, base) => (base ? css.replace(/url\((["']?)\/_media\//g, (_, quote) => 'url(' + quote + base + '/_media/') : css)

function choose(value) {
  if (typeof value === 'string') return value
  if (!value || typeof value !== 'object') return
  for (const name of Array.isArray(value) ? Object.keys(value) : ['style', 'import', 'default', 'require', 'browser', 'node']) {
    const found = choose(value[name])
    if (found) return found
  }
}
/** The file of @import, as Tailwind finds it. */
async function sheet(spec, folder) {
  const fits = (path) => [path, path + '.css'].find((item) => existsSync(item) && statSync(item).isFile())
  if (/^([a-z]+:|\/)/i.test(spec) || /^tailwindcss(\/|$)/.test(spec)) return
  const beside = fits(resolve(folder, spec))
  if (spec[0] === '.' || beside) return beside
  const [, name, rest] = /^((?:@[^/]+\/)?[^/]+)(?:\/(.+))?$/.exec(spec) ?? []
  const place = name && createRequire(resolve(folder, 'x.js')).resolve.paths(name)?.map((base) => join(base, name)).find((path) => existsSync(join(path, 'package.json')))
  if (!place) return
  const { exports, style, main } = JSON.parse(await readFile(join(place, 'package.json'), 'utf8'))
  let found
  if (exports && typeof exports === 'object') {
    const key = rest ? './' + rest : '.'
    found = choose(exports[key])
    for (const [pattern, value] of Object.entries(exports)) {
      const [before, after] = pattern.split('*')
      if (found || after === undefined || !key.startsWith(before) || !key.endsWith(after)) continue
      found = choose(value)?.replaceAll('*', key.slice(before.length, key.length - after.length))
    }
  }
  found ??= rest ?? style ?? main
  return found && fits(join(place, found))
}
/**
 * src/style.css and what it imports, before Tailwind joins them in one file and the places are lost.
 * change(css, path): the plugins of PostCSS. A sheet of a package gets a copy in .tessurix/. Only a copy of the project is changed.
 */
export async function placeStyles(entry, change = (css) => css) {
  const [root, src] = [resolve('.tessurix/styles'), resolve('src') + sep]
  const known = new Map()
  let count = 0
  const place = async (file) => {
    if (known.has(file)) return known.get(file)
    known.set(file, file)
    const text = await readFile(file, 'utf8')
    const folder = dirname(file)
    let css = await placeUrls(await change(text, file), folder)
    const parts = []
    let at = 0
    for (const found of css.matchAll(/\/\*.*?\*\/|@import\s+(?:url\(\s*)?(["'])([^"'\n]+)\1/gs)) {
      const target = found[2] && (await sheet(found[2], folder))
      const next = target?.endsWith('.css') ? await place(target) : target
      if (!next || next === target) continue
      parts.push([found.index, found.index + found[0].length, found[0], found[2], next])
    }
    if (css === text && !parts.length) return file
    const own = file.startsWith(src)
    const copy = own ? file : join(root, ++count + '-' + basename(file))
    const home = dirname(copy)
    let result = ''
    for (const [start, end, whole, spec, next] of parts) {
      result += css.slice(at, start) + whole.replace(spec, () => near(home, next))
      at = end
    }
    css = result + css.slice(at)
    // The other files that this copy names stay where they were.
    if (!own) css = css.replace(/(@(?:import|source|plugin|config|reference)\s+(?:not\s+)?["'])(\.{1,2}\/[^"'\n]+)/g, (whole, before, spec) => (existsSync(resolve(home, spec)) && parts.some((part) => near(home, part[4]) === spec) ? whole : before + near(home, resolve(folder, spec))))
    await mkdir(home, { recursive: true })
    await writeFile(copy, css)
    known.set(file, copy)
    return copy
  }
  if (existsSync(entry)) await place(resolve(entry))
}
