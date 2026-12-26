// new URL('./file', import.meta.url): the bundle is in another folder, so the file goes along with it. new Worker(new URL('./worker.ts', import.meta.url)) builds the worker.
import { createHash } from 'node:crypto'
import { existsSync, statSync } from 'node:fs'
import { readFile, writeFile } from 'node:fs/promises'
import { basename, dirname, extname, resolve, sep } from 'node:path'
import { typeOf } from './assets.mjs'

const digest = (data) => createHash('sha256').update(data).digest('hex')
const address = /(\bnew\s+(?:\w+\.)?(?:Shared)?Worker\(\s*)?\bnew\s+URL\(\s*(["'`])([^"'`$\n]+)\2\s*,\s*import\.meta\.url\s*,?\s*\)/g
const script = /\.[cm]?[jt]sx?$/
const isFile = (path) => existsSync(path) && statSync(path).isFile()

/**
 * worker(path, { browser, esm }): the code of a worker in one file. publish(name, code): a script that the browser may ask for.
 * drawings: addresses of files, as in assets.json. files: receives the names in .tessurix that the server reads.
 */
export function besideFiles({ worker, publish, drawings, files }) {
  const made = new Map()
  const once = (kind, path, make) => {
    const key = kind + ':' + path
    if (!made.has(key)) made.set(key, make())
    return made.get(key)
  }
  const makers = {
    // The server reads it from the folder of the bundle.
    server: async (path) => {
      const data = await readFile(path)
      const name = 'file-' + digest(data).slice(0, 24) + extname(path)
      await writeFile('.tessurix/' + name, data)
      files.add(name)
      return name
    },
    browser: async (path) => {
      const data = await readFile(path)
      const hash = digest(data)
      await writeFile('.tessurix/' + hash + '.asset', data)
      const name = '/_tessurix/file/' + hash.slice(0, 24) + '/' + basename(path).replace(/[^\w.-]/g, '-')
      drawings[name] = { type: typeOf(path), hash }
      return name
    },
    thread: async (path) => {
      const code = await worker(path, { browser: false, esm: true })
      const name = 'file-' + digest(code).slice(0, 24) + '.mjs'
      await writeFile('.tessurix/' + name, code)
      files.add(name)
      return name
    },
    ...Object.fromEntries(
      ['module', 'classic'].map((kind) => [kind, async (path) => {
        const code = await worker(path, { browser: true, esm: kind === 'module' })
        const name = 'chunk-' + digest(code).slice(0, 24).toUpperCase() + '.js'
        publish(name, code)
        return '/_tessurix/' + name
      }]),
    ),
  }
  /** What a previous build noted: [path, name, kind]. */
  const same = async ([path, name, kind]) => isFile(path) && (await once(kind, path, () => makers[kind](path))) === name

  function find(from, name) {
    const dist = resolve('dist') + sep
    const near = resolve(dirname(from), name)
    if (!from.startsWith(dist)) return isFile(near) ? near : undefined
    const compiled = near.replace(/\.[cm]?tsx?$/, '.js')
    for (const path of [compiled, near + '.js']) if (script.test(path) && isFile(path)) return path
    const source = resolve('src', near.slice(dist.length))
    if (near.startsWith(dist) && isFile(source)) return source
  }
  /** The text of a module with the addresses of its files. resolvePackage(name): the path of pdfjs-dist/build/pdf.worker.min.mjs. */
  async function beside(text, path, client, notes, resolvePackage) {
    if (!text.includes('import.meta.url')) return
    let changed = false
    const own = path.startsWith(resolve('dist') + sep)
    const parts = []
    let at = 0
    for (const match of text.matchAll(address)) {
      const [all, wrapped = '', , name] = match
      if (/^[a-z][\w+.-]*:/i.test(name)) continue
      const target = find(path, name) ?? (/^[@\w]/.test(name) ? await resolvePackage(name) : undefined)
      if (!target) continue
      const isScript = script.test(target)
      const rest = text.slice(match.index + all.length, match.index + all.length + 300)
      let kind = client ? 'browser' : 'server'
      if (isScript && client && (wrapped || own) && !(own && !wrapped && /[\\/]node_modules[\\/]/.test(target))) kind = wrapped && !/^\s*,\s*\{[^}]*\btype:\s*["']module["']/.test(rest) ? 'classic' : 'module'
      if (isScript && !client) {
        // The worker of a browser is not used while the page is drawn.
        if (!wrapped || !/["'](node:)?worker_threads["']/.test(text)) continue
        kind = 'thread'
      }
      const result = await once(kind, target, () => makers[kind](target))
      notes?.push([target, result, kind])
      parts.push(text.slice(at, match.index), wrapped, client ? `new URL(__TX_BASE__+${JSON.stringify(result)},location.href)` : `new URL(${JSON.stringify('./' + result)},import.meta.url)`)
      at = match.index + all.length
      changed = true
    }
    let next = changed ? parts.join('') + text.slice(at) : text
    if (!client && !own) next = ownRequire(next)
    return next === text ? undefined : next
  }
  return { beside, same, publish: (path) => once('browser', path, () => makers.browser(path)) }
}
/** const require = createRequire(import.meta.url) in a package: the files of the package go in the bundle, as with an import. */
function ownRequire(text) {
  const [, name] = /\b(?:const|let|var)\s+([\w$]+)\s*=\s*(?:[\w$]+\.)?createRequire\(\s*import\.meta\.url[^)]*\)/.exec(text) ?? []
  if (!name) return text
  const called = new RegExp('(?<![\\w$.])' + name.replaceAll('$', '\\$') + '(?![\\w$])(?=(\\s*\\(\\s*["\'`]\\.\\.?/)?)', 'g')
  if (![...text.matchAll(called)].some(([, own]) => own)) return text
  return text.replace(called, (_, own) => (own ? 'require' : '__txNode'))
}
