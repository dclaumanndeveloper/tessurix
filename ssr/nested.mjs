// Loads a package of another package from node_modules. way: the names that lead to it, from the project.
import { existsSync, realpathSync } from 'node:fs'
import { createRequire } from 'node:module'
import { join } from 'node:path'

export function load(way, path) {
  let from = createRequire(import.meta.url)
  // The last one is the package itself, which its neighbor asks for by the name.
  for (const name of way.slice(0, -1)) {
    const folder = from.resolve.paths(name).map((base) => join(base, name)).find((place) => existsSync(join(place, 'package.json')))
    if (!folder) throw Error('Pacote não encontrado: ' + name)
    from = createRequire(join(realpathSync(folder), 'package.json'))
  }
  return from(path)
}
