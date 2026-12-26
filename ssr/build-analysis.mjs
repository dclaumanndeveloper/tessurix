// What each file sent to the browser has inside, for `tessurix analyze`.
import { gzipSync } from 'node:zlib'

/** The names as the person knows them: src/ and the packages, without the folders of the package manager. */
function readable(path) {
  const inside = path.replace(/^tx-\w+:/, '').split('node_modules/')
  if (inside.length > 1) return 'node_modules/' + inside.at(-1)
  return /^dist\//.test(path) ? path.replace(/^dist\//, 'src/') : /^ssr\//.test(path) ? 'tessurix/' + path.slice(4) : path === '<stdin>' ? 'tessurix/entrada' : path
}
export class Analysis {
  files = {}
  servers = {}
  browser(metafile, nameOf, contentOf, final = (name) => name) {
    for (const [path, output] of Object.entries(metafile.outputs)) {
      if (path.endsWith('.map')) continue
      const name = nameOf(path)
      const data = contentOf(path)
      const modules = {}
      for (const [input, { bytesInOutput }] of Object.entries(output.inputs))
        if (bytesInOutput) modules[readable(input)] = (modules[readable(input)] ?? 0) + bytesInOutput
      const reach = (dynamic) => [...new Set(output.imports.filter(({ kind }) => (kind === 'dynamic-import') === dynamic).map(({ path }) => final(path.split('/').at(-1))).filter((name) => /^chunk-/.test(name)))]
      this.files[name] = { bytes: Buffer.byteLength(data), gzip: gzipSync(data).length, modules, imports: reach(false), later: reach(true) }
    }
  }
  server(name, metafile) {
    this.servers[name] = {
      islands: Object.keys(metafile.inputs).filter((path) => path.startsWith('tx-client:')).map((path) => path.slice(10)),
      shared: Object.values(metafile.outputs).flatMap(({ imports }) => imports).map(({ path }) => path.split('/').at(-1)).filter((name) => /^shared-/.test(name)),
    }
  }
  /** The first files of each page, and the islands that it may show. */
  report(routes, islands) {
    const islandsOf = (name, seen = new Set()) => {
      const server = this.servers[name]
      if (!server || seen.has(name)) return []
      seen.add(name)
      return [...server.islands, ...server.shared.flatMap((next) => islandsOf(next, seen))]
    }
    const reached = (names, seen = new Set()) => {
      for (const name of names)
        if (!seen.has(name) && this.files[name]) {
          seen.add(name)
          reached(this.files[name].imports, seen)
        }
      return seen
    }
    const pages = routes
      .filter(({ kind }) => kind === 'page')
      .map((route) => {
        const own = [...new Set(islandsOf(route.id))].map((path) => islands.get(path) + '.js')
        const files = [...reached(['navigation.js', ...(route.asset ? [route.asset + '.js'] : []), ...own])]
        return { segments: route.segments, file: 'src/pages/' + route.file, files, gzip: files.reduce((sum, name) => sum + this.files[name].gzip, 0) }
      })
    for (const { kind, asset, file } of routes) if (asset && this.files[asset + '.js']) this.files[asset + '.js'].of = (kind === 'island' ? 'ilha ' : 'página ') + 'src/pages/' + file
    return { pages, files: this.files }
  }
}
