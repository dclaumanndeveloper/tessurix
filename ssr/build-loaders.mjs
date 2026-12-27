// Files of the project that a program turns into a module: the rules of tessurix.loaders, with the loaders of webpack, and SVG as a component.
import { createHash } from 'node:crypto'
import fs, { existsSync } from 'node:fs'
import { readFile } from 'node:fs/promises'
import { createRequire } from 'node:module'
import { dirname, isAbsolute, join, matchesGlob, relative, resolve, sep } from 'node:path'
import { pathToFileURL } from 'node:url'

const digest = (data) => createHash('sha256').update(data).digest('hex')
const slashes = (path) => path.split(sep).join('/')
const inside = (path, folder) => path.startsWith(folder + sep)

/** The module that comes out of the loaders, by the name in "as" or the type in "type". */
const outputs = { js: 'js', mjs: 'js', cjs: 'js', jsx: 'jsx', ts: 'ts', mts: 'ts', tsx: 'tsx', json: 'json', txt: 'text' }
const types = { ecmascript: 'jsx', typescript: 'tsx', json: 'json', text: 'text', raw: 'text', bytes: 'binary', asset: 'asset' }
const wrong = (glob, text) => Error('tessurix.loaders["' + glob + '"] ' + text)

function outputOf(glob, { as, type }) {
  if (as !== undefined && type !== undefined) throw wrong(glob, 'takes as or type, not both')
  if (type !== undefined) {
    if (!Object.hasOwn(types, type)) throw wrong(glob, 'has an unknown type. Use ' + Object.keys(types).join(', '))
    return types[type]
  }
  if (as === undefined) return
  const end = typeof as === 'string' && /^\*\.(\w+)$/.exec(as)?.[1]
  if (!end || !Object.hasOwn(outputs, end)) throw wrong(glob, 'has an unknown "as". Use ' + Object.keys(outputs).map((name) => '*.' + name).join(', ') + '. Styles go in .css and .scss files')
  return outputs[end]
}
/** A name that is not a path matches in any folder, as in Turbopack. */
const globOf = (glob) => (glob.includes('/') ? glob.replace(/^\.?\//, '') : '**/' + glob)
/** "/text/i" is a regular expression, because the options are in a JSON. */
function expression(value) {
  const [, text, flags] = /^\/(.+)\/([a-z]*)$/s.exec(value) ?? []
  return text && new RegExp(text, flags.replace(/[gy]/g, ''))
}
const names = ['browser', 'node', 'edge-light', 'foreign', 'development', 'production']
/** Checks the condition once, and returns the function that answers for each file. */
function condition(glob, value) {
  if (value === undefined) return () => true
  if (typeof value === 'string') {
    if (!names.includes(value)) throw wrong(glob, 'has an unknown condition: ' + value + '. Use ' + names.join(', '))
    return (file) => file.names.has(value)
  }
  if (typeof value !== 'object' || !value || Array.isArray(value)) throw wrong(glob, 'has an invalid condition')
  const parts = Object.entries(value).map(([key, item]) => {
    if (key === 'all' || key === 'any') {
      if (!Array.isArray(item)) throw wrong(glob, 'needs a list in condition.' + key)
      const list = item.map((one) => condition(glob, one))
      return key === 'all' ? (file) => list.every((test) => test(file)) : (file) => list.some((test) => test(file))
    }
    if (key === 'not') {
      const test = condition(glob, item)
      return (file) => !test(file)
    }
    if (!['path', 'content', 'query'].includes(key) || typeof item !== 'string') throw wrong(glob, 'has an unknown condition: ' + key)
    const found = expression(item)
    if (key === 'path') return found ? (file) => found.test(file.path) : (file) => matchesGlob(file.path, globOf(item))
    if (key === 'query') return found ? (file) => found.test(file.query) : (file) => file.query === item
    const pattern = found ?? new RegExp(item)
    return (file) => pattern.test(file.text)
  })
  return (file) => parts.every((test) => test(file))
}
/** The rules of tessurix.loaders, checked. */
export function loaderRules(value) {
  if (value === undefined) return []
  if (typeof value !== 'object' || !value || Array.isArray(value)) throw Error('tessurix.loaders needs an object, such as { "*.yaml": ["yaml-loader"] }')
  return Object.entries(value).flatMap(([glob, given]) => {
    // A list of loaders, one rule, or a list of rules.
    const list = Array.isArray(given) ? (given.some((item) => item?.loaders || item?.type || item?.as) ? given : [{ loaders: given }]) : [given]
    return list.map((rule) => {
      // type and as alone say how to read the file.
      if (!rule?.loaders?.length && !(rule?.loaders === undefined && (rule?.type || rule?.as))) throw wrong(glob, 'needs a list of loaders, type or as')
      const loaders = [rule.loaders ?? []].flat().map((item) => (typeof item === 'string' ? { loader: item } : item))
      if (loaders.some((item) => typeof item?.loader !== 'string')) throw wrong(glob, 'needs the name of each loader')
      const output = outputOf(glob, rule)
      if (output === 'asset' && loaders.length) throw wrong(glob, 'takes no loaders with the type asset')
      const { query } = rule.condition ?? {}
      return { glob, match: globOf(glob), loaders, output, test: condition(glob, rule.condition), ...(typeof query === 'string' && !expression(query) && { query }) }
    })
  })
}

/** The loaders of webpack, with the part of their API that works in Turbopack. */
export function loaderRunner(value, { root, publish }) {
  const rules = loaderRules(value)
  if (!rules.length) return
  const local = createRequire(join(root, 'package.json'))
  const development = !!process.env.TESSURIX_DEV_ID
  const known = new Map()
  const open = (name, glob) => {
    if (!known.has(name))
      known.set(name, (async () => {
        let path
        try {
          path = local.resolve(name)
        } catch {
          throw wrong(glob, 'did not find ' + name + (/^\.|^\//.test(name) ? '' : '. Execute: pnpm add -D ' + name))
        }
        const loaded = await import(pathToFileURL(path).href)
        // CommonJS that was compiled from a module has its default inside.
        const module = typeof loaded.default === 'function' ? loaded : (loaded.default ?? loaded)
        const run = typeof module === 'function' ? module : module.default
        if (typeof run !== 'function') throw wrong(glob, 'found no loader in ' + name)
        return { path, run, pitch: module.pitch ?? run.pitch, raw: module.raw ?? run.raw }
      })())
    return known.get(name)
  }
  /** The path in the project of a file of the folder of the build. */
  const placeOf = (path) => {
    const own = resolve()
    if (!inside(path, own)) return path
    const place = join(root, relative(own, path))
    return existsSync(place) ? place : path
  }
  const done = new Map()
  /** path: the source file. Returns what esbuild loads, or undefined when no rule covers the file. */
  async function run(path, query, client, notes) {
    const from = resolve()
    const place = placeOf(path)
    const name = slashes(relative(inside(path, from) ? from : root, path))
    const list = rules.filter((rule) => matchesGlob(name, rule.match))
    if (!list.length) return
    const key = JSON.stringify([path, query, !!client])
    if (!done.has(key)) done.set(key, make())
    const result = await done.get(key)
    if (result) notes?.push(...result.uses)
    return result?.load
    async function make() {
      const data = await readFile(path)
      const file = {
        path: name,
        query,
        text: data.toString(),
        names: new Set([client ? 'browser' : 'node', development ? 'development' : 'production', ...(name.includes('node_modules/') ? ['foreign'] : [])]),
      }
      const rule = list.find((item) => item.test(file))
      if (!rule) return
      if (rule.output === 'asset') {
        // Without basePath, as the pictures: the elements add it.
        const address = await publish(path)
        return { uses: [[path, address, 'browser']], load: { contents: 'export default ' + JSON.stringify(address), loader: 'js' } }
      }
      const uses = new Set()
      const chain = await Promise.all(rule.loaders.map(async ({ loader, options }) => ({ ...(await open(loader, rule.glob)), options: options ?? {}, name: loader, data: {} })))
      for (const item of chain) if (/^\./.test(item.name)) uses.add(item.path)
      let source = data
      let map
      try {
        ;[source, map] = await through(chain, data, { place, query, client, uses })
      } catch (error) {
        throw Error('The loaders of tessurix.loaders["' + rule.glob + '"] failed in ' + name + ': ' + (error?.stack ?? error), { cause: error })
      }
      const own = /\.(\w+)$/.exec(path)?.[1]
      const loader = rule.output ?? outputs[own] ?? 'js'
      let contents = source
      if (map && ['js', 'jsx', 'ts', 'tsx'].includes(loader))
        contents = String(source).replace(/\n\/\/# sourceMappingURL=.*\s*$/, '') + '\n//# sourceMappingURL=data:application/json;base64,' + Buffer.from(typeof map === 'string' ? map : JSON.stringify(map)).toString('base64')
      const hashes = await Promise.all([...uses].filter((item) => item !== place).map(async (item) => [item, await stamp(item), 'loader']))
      // esbuild writes Uint8Array.fromBase64, which Node 24 and older browsers do not have.
      if (loader === 'binary') return { uses: hashes, load: { contents: `export default Uint8Array.from(atob('${Buffer.from(contents).toString('base64')}'),(letter)=>letter.charCodeAt(0))`, loader: 'js' } }
      return { uses: hashes, load: { contents, loader, resolveDir: dirname(path) } }
    }
  }
  async function through(chain, data, { place, query, client, uses }) {
    const request = (list) => [...list.map((item) => item.path), place + query].join('!')
    const context = (index) => {
      const item = chain[index]
      let wait
      let answer
      const settled = new Promise((done, fail) => {
        answer = (error, ...values) => (error ? fail(error) : done(values))
      })
      settled.catch(() => {})
      const find = (folder, name) => createRequire(join(folder, 'x.js')).resolve(name)
      const use = (path) => {
        uses.add(path)
      }
      const unsupported = (name) => () => {
        throw Error(item.name + ' calls ' + name + '(), which does not work here nor in Turbopack')
      }
      const self = {
        version: 2,
        mode: development ? 'development' : 'production',
        target: client ? 'web' : 'node',
        hot: false,
        sourceMap: true,
        rootContext: root,
        context: dirname(place),
        resourcePath: place,
        resourceQuery: query,
        resourceFragment: '',
        resource: place + query,
        loaderIndex: index,
        loaders: chain.map(({ path, options, data }) => ({ path, request: path, query: '', options, data })),
        request: request(chain),
        currentRequest: request(chain.slice(index)),
        remainingRequest: request(chain.slice(index + 1)),
        previousRequest: chain.slice(0, index).map((one) => one.path).join('!'),
        data: item.data,
        query: item.options,
        fs,
        environment: { arrowFunction: true, const: true, destructuring: true, forOf: true, module: true, dynamicImport: true, optionalChaining: true, templateLiteral: true, asyncFunction: true },
        utils: {
          absolutify: (folder, name) => (isAbsolute(name) ? name : resolve(folder, name)),
          contextify: (folder, name) => (isAbsolute(name) ? './' + slashes(relative(folder, name)) : name),
          createHash: (name) => createHash(!name || /^(md4|xxhash64)$/.test(name) ? 'sha256' : name),
        },
        getOptions: () => item.options,
        cacheable() {},
        addDependency: use,
        dependency: use,
        addBuildDependency: use,
        addMissingDependency: use,
        addContextDependency: use,
        clearDependencies() {},
        getDependencies: () => [...uses],
        emitWarning: (warning) => console.warn(item.name + ': ' + (warning?.message ?? warning)),
        emitError(error) {
          throw error instanceof Error ? error : Error(error)
        },
        getLogger: () => ({ ...console, log() {}, debug() {}, status() {} }),
        resolve(folder, name, callback) {
          try {
            callback(null, find(folder, name))
          } catch (error) {
            callback(error)
          }
        },
        getResolve: () => (folder, name, callback) => {
          const found = Promise.resolve().then(() => find(folder, name))
          if (!callback) return found
          found.then((path) => callback(null, path), callback)
        },
        async() {
          wait = true
          return answer
        },
        callback(...values) {
          wait = true
          answer(...values)
        },
        emitFile: unsupported('emitFile'),
        loadModule: unsupported('loadModule'),
        importModule: unsupported('importModule'),
      }
      return {
        self,
        async result(value) {
          if (wait) return settled
          const given = await value
          return given === undefined ? [] : [given]
        },
      }
    }
    const spaces = chain.map((_, index) => context(index))
    let values = [data]
    let last = chain.length - 1
    for (const [index, { pitch }] of chain.entries()) {
      if (typeof pitch !== 'function') continue
      const { self, result } = spaces[index]
      const given = await result(pitch.call(self, self.remainingRequest, self.previousRequest, self.data))
      if (given[0] === undefined) continue
      values = given
      last = index - 1
      break
    }
    for (let index = last; index >= 0; index--) {
      const { raw, run, name } = chain[index]
      const [source, ...rest] = values
      const input = raw ? Buffer.from(source) : typeof source === 'string' ? source : Buffer.from(source).toString().replace(/^\uFEFF/, '')
      const { self, result } = context(index)
      values = await result(run.call(self, input, ...rest))
      if (typeof values[0] !== 'string' && !(values[0] instanceof Uint8Array)) throw Error(name + ' returned no text')
    }
    return values
  }
  return { covers: (path, query = '') => rules.some((rule) => (rule.query === undefined || rule.query === query) && matchesGlob(slashes(relative(resolve(), path)), rule.match)), run }
}
/** What a file or a folder has now. */
export async function stamp(path) {
  try {
    return digest(await readFile(path))
  } catch (error) {
    if (error.code !== 'EISDIR') return null
    return digest(JSON.stringify(fs.readdirSync(path, { recursive: true }).map(String).sort().map((name) => [name, fs.statSync(join(path, name)).mtimeMs])))
  }
}

const entities = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'" }
const decode = (text) =>
  text.replace(/&(#x[\da-f]+|#\d+|\w+);/gi, (all, name) =>
    name[0] === '#' ? String.fromCodePoint(name[1] === 'x' || name[1] === 'X' ? parseInt(name.slice(2), 16) : Number(name.slice(1))) : (entities[name] ?? all))
/** The elements of an SVG, without what only the program that drew it reads. */
function parse(text) {
  const top = { items: [] }
  const open = [top]
  let hidden = 0
  const parts = /<!--[\s\S]*?-->|<\?[\s\S]*?\?>|<!\[CDATA\[([\s\S]*?)\]\]>|<!DOCTYPE(?:[^[>]|\[[\s\S]*?\])*>|<\/([\w:.-]+)\s*>|<([\w:.-]+)((?:\s+[\w:.-]+\s*=\s*(?:"[^"]*"|'[^']*'))*)\s*(\/?)>|[^<]+|</gi
  for (const [all, data, close, name, attributes = '', alone] of text.matchAll(parts)) {
    const parent = open.at(-1)
    if (close) {
      if (hidden) hidden--
      else if (open.pop().tag !== close) throw Error('</' + close + '> closes nothing')
    } else if (name) {
      if (hidden || name.includes(':') || name === 'metadata') {
        if (!alone) hidden++
        continue
      }
      if (name === 'script') throw Error('it has a <script>')
      const attrs = {}
      for (const [, key, , double, single] of attributes.matchAll(/([\w:.-]+)\s*=\s*("([^"]*)"|'([^']*)')/g)) {
        const own = key === 'xlink:href' ? 'href' : key
        if (/^on/i.test(own)) throw Error('it has the handler ' + own)
        if (own.includes(':') || own === 'xmlns' || own === 'version') continue
        attrs[own] ??= decode(double ?? single)
      }
      const node = { tag: name, attrs, items: [] }
      parent.items.push(node)
      if (!alone) open.push(node)
    } else if (all === '<') throw Error('it is not a valid XML')
    else if (!hidden && (data !== undefined || !/^<[!?]/.test(all))) parent.items.push(data ?? decode(all))
  }
  if (open.length > 1) throw Error('<' + open.at(-1).tag + '> is not closed')
  const svg = top.items.find((item) => item.tag === 'svg')
  if (!svg) throw Error('it has no <svg>')
  return svg
}
const everyNode = (node, run) => {
  run(node)
  for (const item of node.items) if (item.tag) everyNode(item, run)
}
/** The rules of a <style> go to the elements, since the policy of the page refuses styles that it does not know. */
function inlineStyles(svg) {
  let css = ''
  everyNode(svg, (node) => {
    node.items = node.items.filter((item) => {
      if (item.tag === 'style') css += item.items.join('') + '\n'
      return item.tag !== 'style'
    })
  })
  css = css.replace(/\/\*[\s\S]*?\*\//g, '')
  const rules = []
  const rest = css.replace(/([^{}]+)\{([^{}]*)\}/g, (_, selectors, body) => {
    for (const selector of selectors.split(',')) {
      const [, kind, name] = /^\s*([.#]?)([\w-]+)\s*$/.exec(selector) ?? []
      if (!name) throw Error('its <style> has the selector "' + selector.trim() + '"')
      rules.push({ kind, name, body: body.trim().replace(/;$/, '') })
    }
    return ''
  })
  if (rest.trim()) throw Error('its <style> has the rule "' + rest.trim().slice(0, 40) + '"')
  const weight = { '': 0, '.': 1, '#': 2 }
  rules.sort((a, b) => weight[a.kind] - weight[b.kind])
  const classes = new Set(rules.filter(({ kind }) => kind === '.').map(({ name }) => name))
  if (rules.length)
    everyNode(svg, (node) => {
      const own = (node.attrs.class ?? '').split(/\s+/).filter(Boolean)
      const found = rules.filter(({ kind, name }) => (kind === '.' ? own.includes(name) : kind === '#' ? node.attrs.id === name : node.tag === name)).map(({ body }) => body)
      if (found.length) node.attrs.style = [...found, node.attrs.style].filter(Boolean).join(';')
      const left = own.filter((name) => !classes.has(name)).join(' ')
      if (left) node.attrs.class = left
      else delete node.attrs.class
    })
}
/** Two drawings in one page may use the same id for different things. */
function ownIds(svg, prefix) {
  const ids = new Set()
  everyNode(svg, ({ attrs }) => attrs.id && ids.add(attrs.id))
  everyNode(svg, ({ attrs }) => {
    for (const [name, value] of Object.entries(attrs)) {
      if (name === 'id') attrs.id = prefix + value
      else if (name === 'href' && ids.has(value.slice(1)) && value[0] === '#') attrs.href = '#' + prefix + value.slice(1)
      else if (/^aria-(labelledby|describedby)$/.test(name)) attrs[name] = value.split(/\s+/).map((id) => (ids.has(id) ? prefix + id : id)).join(' ')
      else attrs[name] = value.replace(/url\(\s*(['"]?)#([^'")]+)\1\s*\)/g, (all, _, id) => (ids.has(id) ? 'url(#' + prefix + id + ')' : all))
        // The moments of an animation name the element that starts it.
        .replace(/([\w-]+)(?=\.(?:begin|end|click)\b)/g, (id) => (/^(begin|end)$/.test(name) && ids.has(id) ? prefix + id : id))
    }
  })
}
const camel = (name) => name.replace(/-([a-z])/g, (_, letter) => letter.toUpperCase())
function forReact(attrs) {
  return Object.fromEntries(Object.entries(attrs).map(([name, value]) => {
    if (name === 'class') return ['className', value]
    if (name === 'style')
      return ['style', Object.fromEntries(value.split(/;(?![^(]*\))/).filter((item) => item.includes(':')).map((item) => {
        const at = item.indexOf(':')
        const key = item.slice(0, at).trim()
        return [key.startsWith('--') ? key : camel(key.replace(/^-ms-/, 'ms-')), item.slice(at + 1).trim()]
      }))]
    return [/^(data|aria)-/.test(name) ? name : camel(name), value]
  }))
}
/** `import Logo from './logo.svg?component'`, or ?react for a component of React. ?icon has the size of the text around it. */
export const drawingFile = /\.svg\?(component|react)(&icon)?$/i
export async function drawingModule(path, kind) {
  const react = kind.startsWith('react')
  const text = await readFile(path, 'utf8')
  let svg
  try {
    svg = parse(text.replace(/^\uFEFF/, ''))
    inlineStyles(svg)
  } catch (error) {
    throw Error(slashes(relative(resolve(), path)) + ' cannot be a component: ' + error.message + '. Fix the file, or use <Image>')
  }
  ownIds(svg, 's' + digest(text).slice(0, 6) + '-')
  if (kind.endsWith('&icon')) Object.assign(svg.attrs, { width: '1em', height: '1em' })
  const props = (attrs) => (Object.keys(attrs).length ? JSON.stringify(react ? forReact(attrs) : attrs) : 'null')
  const words = new Set(['text', 'tspan', 'textPath', 'title', 'desc'])
  const items = (node) =>
    node.items.flatMap((item) => {
      if (item.tag) return 'h(' + [JSON.stringify(item.tag), props(item.attrs), ...items(item)].join(',') + ')'
      return words.has(node.tag) ? JSON.stringify(item) : []
    })
  const own = items(svg)
  return `import { ${react ? 'createElement as h' : 'h'} } from '${react ? 'react' : '@tessurix/runtime'}'
export default function Drawing({ title, ${react ? '' : 'className, '}...props }) {${react ? '' : '\n  if (className !== undefined) props.class = className'}
  return h('svg', { ...${props(svg.attrs)}, ...props }, title ? h('title', null, title) : null${own.map((item) => ', ' + item).join('')})
}
`
}
/** The real path of a file that a module of dist/ imports beside it. */
export function sourceOf(path) {
  const dist = resolve('dist')
  const real = inside(path, dist) ? resolve('src', path.slice(dist.length + 1)) : path
  return existsSync(real) ? real : undefined
}
