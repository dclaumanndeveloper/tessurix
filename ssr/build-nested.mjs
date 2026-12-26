// A package with compiled code that only another package has, as libsql inside @prisma/adapter-libsql.
// It stays in node_modules, and the server finds it through the packages that lead to it.
import { existsSync } from 'node:fs'
import { readFile, realpath } from 'node:fs/promises'
import { createRequire } from 'node:module'
import { join, resolve, sep } from 'node:path'

const nameOf = (path) => path.split('/').slice(0, path[0] === '@' ? 2 : 1).join('/')
const folderOf = (name, from) =>
  createRequire(from).resolve.paths(name)?.map((base) => join(base, name)).find((path) => existsSync(join(path, 'package.json')))
const specs = new Map()
const read = (folder) => {
  if (!specs.has(folder)) specs.set(folder, readFile(join(folder, 'package.json'), 'utf8').then(JSON.parse))
  return specs.get(folder)
}
/** Names from the project to this folder, by the shortest way. */
async function wayTo(target) {
  const root = await read(process.cwd())
  const seen = new Set()
  let level = Object.keys({ ...root.dependencies, ...root.devDependencies }).map((name) => ({ way: [name], from: resolve('package.json') }))
  while (level.length) {
    const next = []
    for (const { way, from } of level) {
      const found = folderOf(way.at(-1), from)
      if (!found) continue
      const folder = await realpath(found)
      if (folder === target) return way
      if (seen.has(folder)) continue
      seen.add(folder)
      const spec = await read(folder)
      for (const name of Object.keys({ ...spec.dependencies, ...spec.optionalDependencies, ...spec.peerDependencies })) next.push({ way: [...way, name], from: join(folder, 'package.json') })
    }
    level = next
  }
}
/** compiled(spec, folder): whether the package cannot be bundled. */
export function nestedPackages({ compiled, externals }) {
  const known = new Map()
  const look = async (folder) => {
    const spec = await read(folder)
    return compiled(spec, folder) ? wayTo(folder) : undefined
  }
  return {
    /** The module that loads path, asked by a file of a package. undefined: it goes in the bundle. */
    async find(path, importer) {
      if (!importer.includes(sep + 'node_modules' + sep)) return
      const found = folderOf(nameOf(path), importer)
      if (!found) return
      const folder = await realpath(found)
      if (!known.has(folder)) known.set(folder, look(folder))
      const way = await known.get(folder)
      if (!way) return
      externals.add(way[0])
      return { path: JSON.stringify([way, path]), namespace: 'tx-nested' }
    },
    load(b) {
      b.onLoad({ filter: /.*/, namespace: 'tx-nested' }, ({ path }) => ({ contents: `module.exports=require('tessurix:nested').load(...${path})`, resolveDir: process.cwd() }))
      b.onResolve({ filter: /^tessurix:nested$/ }, () => ({ path: resolve('ssr/nested.mjs') }))
    },
  }
}
