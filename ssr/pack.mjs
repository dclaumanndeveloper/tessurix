// Copies packages to a folder that runs without node_modules.
import { cp, readFile, realpath, stat } from 'node:fs/promises'
import { dirname, join } from 'node:path'

const exists = (path) => stat(path).then(() => true, () => false)
async function find(name, from) {
  for (let folder = from; ; folder = dirname(folder)) {
    const path = join(folder, 'node_modules', name)
    if (await exists(join(path, 'package.json'))) return realpath(path)
    if (folder === dirname(folder)) return
  }
}
/** Copies the packages and what they depend on, with the versions that the project in root uses. */
export async function copyPackages(packages, root, target) {
  const copied = new Map()
  async function pack(name, from, into, optional) {
    const source = await find(name, from)
    if (!source) {
      if (optional) return
      throw Error('Pacote não encontrado: ' + name)
    }
    const spec = JSON.parse(await readFile(join(source, 'package.json'), 'utf8'))
    let folder = join(target, 'node_modules', name)
    if (copied.get(folder) === source) return
    // Another version of the same package stays inside the one that asked for it.
    if (copied.has(folder)) folder = join(into, 'node_modules', name)
    if (copied.get(folder) === source) return
    copied.set(folder, source)
    await cp(source, folder, { recursive: true, dereference: true, filter: (path) => !path.slice(source.length).includes('node_modules') })
    const optionals = spec.optionalDependencies ?? {}
    for (const next of Object.keys({ ...spec.dependencies, ...optionals })) await pack(next, source, folder, next in optionals)
  }
  for (const path of packages) {
    const name = path.split('/').slice(0, path[0] === '@' ? 2 : 1).join('/')
    let from = root
    // sharp comes with the server package, not with the project.
    if (!(await find(name, from))) from = await realpath(join(root, 'node_modules/@tessurix/server'))
    await pack(name, from, target, false)
  }
}
