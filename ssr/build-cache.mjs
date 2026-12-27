import { createHash } from 'node:crypto'
import { existsSync } from 'node:fs'
import { mkdir, readdir, readFile, realpath, rename, rm, writeFile } from 'node:fs/promises'
import { dirname, join, relative, resolve, sep } from 'node:path'
import { build } from 'esbuild'

/** Writes . in place of the folder, with any bars, as in a path inside a JSON. Windows has a short and a long name for the same folder. */
export function without(folders, flags = process.platform === 'win32' ? 'gi' : 'g') {
  const forms = [...new Set(folders)].sort((a, b) => b.length - a.length).map((folder) => folder.split(/[\\/]+/).map((name) => name.replace(/[^\w]/g, '\\$&')).join('(?:\\\\+|/)'))
  const found = new RegExp('(?:' + forms.join('|') + ')(?![\\w-])', flags)
  return (text) => text.replace(found, '.')
}
const folders = [process.cwd(), await realpath(process.cwd())]
const here = without(folders)
/** The path from the folder of the build, with /. */
export function within(path) {
  const full = resolve(path)
  const own = folders.find((folder) => full.startsWith(folder + sep))
  return (own ? full.slice(own.length + 1) : relative(folders[0], full)).replaceAll(sep, '/')
}
const digest = (data) => createHash('sha256').update(data).digest('hex')
/**
 * Bundles of the previous build, reused while every file they read is the same.
 * settings: the files of other tools that change the code. Without a folder it only calls esbuild.
 * names: the files of src/. A new one may take the place of another in an import.
 */
export async function bundler(folder, settings = [], names = []) {
  if (!folder) return Object.assign((_, options) => build(options), { prune() {} })
  await mkdir(folder, { recursive: true })
  const files = new Map()
  /** A path that ends with / is the list of a folder. */
  const fileHash = (path) => {
    if (!files.has(path)) files.set(path, (path.endsWith('/') ? readdir(path).then((list) => digest(list.sort().join('\n'))) : readFile(path).then(digest)).catch(() => null))
    return files.get(path)
  }
  // The build itself and the installed packages also decide the result.
  const base = await Promise.all(
    ['ssr/build.mjs', 'ssr/build-cache.mjs', 'ssr/build-shared.mjs', 'ssr/build-code.mjs', 'ssr/build-beside.mjs', 'ssr/build-actions.mjs', 'ssr/build-worker.mjs', 'ssr/build-nested.mjs', 'ssr/build-loaders.mjs', 'ssr/build-compiler.mjs', 'ssr/build-config.mjs', 'ssr/build-styles.mjs', 'ssr/build-scoped.mjs', 'ssr/next-names.mjs', 'ssr/project.mjs', 'package.json', ...settings]
      .filter(existsSync)
      .map(fileHash),
  )
  // Each build has its own folder, and the paths inside it are the same.
  base.push(digest(JSON.stringify([process.version, process.platform, process.arch, names])))
  const used = new Set()
  /** extra: what else decides the result, such as the code of the entries. check(notes) confirms what a plugin decided outside the files, noted during the build. */
  const reuse = async (name, options, notes = [], check = () => true, extra = '') => {
    const { plugins, ...plain } = options
    const key = digest(JSON.stringify([base, plain, extra], (_, value) => (typeof value === 'string' ? here(value) : value)))
    const file = digest(name) + '.json'
    const store = join(folder, file)
    used.add(file)
    const saved = await readFile(store, 'utf8').then(JSON.parse, () => undefined)
    if (saved?.key === key) {
      const same = await Promise.all(saved.inputs.map(async ([path, hash]) => (await fileHash(path)) === hash))
      if (same.every(Boolean) && (await check(saved.notes)))
        return {
          outputFiles: saved.outputs.map(([path, data]) => {
            const contents = Buffer.from(data, 'base64')
            return { path: resolve(path), contents, text: contents.toString() }
          }),
          ...(saved.metafile && { metafile: saved.metafile }),
        }
    }
    const result = await build({ ...options, metafile: true })
    const inputs = Object.keys(result.metafile.inputs)
      .map((path) => path.replace(/^tx-(client|react|whole|draw-[a-z-]+):/, '').replace(/\?.*$/, ''))
      // The options have the values of define. The code of the others is always the same, or follows the installed packages.
      .filter((path) => path !== '<stdin>' && !/^(<define:|tx-(mark|lost|absent|nested):)/.test(path) && !(extra && /^tx-(entry|vendor|hold|mdx|none):/.test(path)))
    const entry = {
      key,
      notes,
      ...(options.metafile && { metafile: result.metafile }),
      inputs: await Promise.all([...new Set(inputs.map(within).flatMap(around))].map(async (path) => [path, await fileHash(path)])),
      outputs: result.outputFiles.map((file) => [
        file.path.slice(process.cwd().length + 1),
        Buffer.from(file.contents).toString('base64'),
      ]),
    }
    // A file outside the disk cannot be checked, so its bundle is always built.
    if (entry.inputs.every(([, hash]) => hash)) {
      await writeFile(store + '.tmp', JSON.stringify(entry))
      await rename(store + '.tmp', store)
    }
    return result
  }
  /** Erases the bundles that this build did not ask for, such as the ones of a page that no longer exists. */
  return Object.assign(reuse, {
    prune: async () => Promise.all((await readdir(folder)).filter((file) => file.endsWith('.json') && !used.has(file)).map((file) => rm(join(folder, file), { force: true }))),
  })
}
/** A package of the same repository changes without the lockfile, so its folders and its package.json count too. */
function around(path) {
  if (!path.startsWith('../') || path.includes('node_modules/')) return [path]
  const folder = dirname(path)
  let own = folder
  while (!existsSync(join(own, 'package.json')) && resolve(own) !== resolve(own, '..')) own = join(own, '..')
  const spec = join(own, 'package.json')
  return [path, folder + '/', dirname(folder) + '/', ...(existsSync(spec) ? [spec] : [])]
}
