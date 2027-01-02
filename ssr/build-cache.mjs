import { AsyncLocalStorage } from 'node:async_hooks'
import { createHash, randomUUID } from 'node:crypto'
import { existsSync } from 'node:fs'
import { mkdir, readdir, readFile, realpath, rename, rm, writeFile } from 'node:fs/promises'
import { basename, dirname, join, relative, resolve, sep } from 'node:path'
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
/** The names of the files in a metafile and in the plugins, written in the same way. */
const fileOf = (namespace, path) => (namespace === 'file' || !namespace ? within(path.replace(/\?.*$/, '')) : namespace + ':' + path.replaceAll('\\', '/').replace(/\?.*$/, ''))
const fileOfInput = (name) => {
  const [, namespace, path] = /^([a-z][\w-]+):(.*)$/s.exec(name) ?? []
  return fileOf(namespace, path ?? name)
}
/**
 * Builds many entries at once, so esbuild reads each file only one time. The files that it writes are the same as the ones of a build for each entry.
 * items: { options }, with the code of the entry in stdin. plugins(notes) makes the ones that all share.
 * Returns the result and the notes of each entry, as if it was alone.
 */
async function buildTogether(items, plugins) {
  const running = new AsyncLocalStorage()
  const notes = []
  // What a plugin notes belongs to the file that it was working on.
  const own = plugins({ push: (...list) => notes.push(...list.map((note) => [running.getStore(), note])) }).map(({ name, setup }) => ({
    name,
    setup: (b) =>
      setup({
        ...b,
        onResolve: (options, run) => b.onResolve(options, (args) => running.run(fileOf(args.namespace, args.importer), run, args)),
        onLoad: (options, run) => b.onLoad(options, (args) => running.run(fileOf(args.namespace, args.path), run, args)),
      }),
  }))
  const { stdin, outfile, ...options } = items[0].options
  // The source maps have this name, so it cannot depend on which other entries are in the same build.
  const entryOf = ({ options }) => basename(options.outfile, '.mjs')
  const contents = new Map(items.map((item) => [entryOf(item), item.options.stdin.contents]))
  const entries = {
    name: 'tessurix-pages',
    setup(b) {
      b.onResolve({ filter: /^tx-page:/ }, ({ path }) => ({ path: path.slice(8), namespace: 'tx-page' }))
      b.onLoad({ filter: /.*/, namespace: 'tx-page' }, ({ path }) => ({ contents: contents.get(path), resolveDir: resolve(stdin.resolveDir) }))
    },
  }
  const result = await build({
    ...options,
    metafile: true,
    entryPoints: items.map((item) => ({ in: 'tx-page:' + entryOf(item), out: entryOf(item) })),
    outdir: dirname(outfile),
    outExtension: { '.js': '.mjs' },
    plugins: [entries, ...own],
  })
  const { inputs, outputs } = result.metafile
  const reach = (name, seen = new Set()) => {
    const next = [name]
    for (const path of next)
      if (!seen.has(path) && inputs[path]) {
        seen.add(path)
        next.push(...inputs[path].imports.map((item) => item.path))
      }
    return seen
  }
  const reached = items.map((item) => reach('tx-page:' + entryOf(item)))
  // No entry imports these by name, as the files of inject.
  const loose = Object.keys(inputs).filter((path) => !reached.some((files) => files.has(path)))
  const files = reached.map((list) => new Set([...list].map(fileOfInput)))
  const known = new Set(files.flatMap((list) => [...list]))
  const told = new Set()
  return items.map(({ options }, i) => {
    const output = result.outputFiles.find((file) => basename(file.path) === basename(options.outfile))
    const name = Object.keys(outputs).find((path) => basename(path) === basename(options.outfile))
    const warnings = result.warnings.filter((item) => !told.has(item) && (i === items.length - 1 || (item.location && files[i].has(fileOfInput(item.location.file)))))
    for (const item of warnings) told.add(item)
    return {
      result: {
        outputFiles: [output],
        metafile: { inputs: Object.fromEntries([...reached[i], ...loose].map((path) => [path, inputs[path]])), outputs: { [name]: outputs[name] } },
        warnings,
      },
      notes: notes.filter(([file]) => files[i].has(file) || !known.has(file)).map(([, note]) => note),
    }
  })
}
/** A project with many pages is built in parts, because all the files of a part are in the memory at once. */
async function inParts(items, plugins, done) {
  for (let i = 0; i < items.length; i += 50) {
    const part = items.slice(i, i + 50)
    const built = await buildTogether(part, plugins)
    await Promise.all(part.map((item, j) => done(item, built[j])))
  }
}
/**
 * Bundles of the previous build, reused while every file they read is the same.
 * settings: the files of other tools that change the code. Without a folder it only calls esbuild.
 * names: the files of src/. A new one may take the place of another in an import.
 */
export async function bundler(folder, settings = [], names = []) {
  if (!folder)
    return Object.assign((_, options) => build(options), {
      together: (items, plugins, done) => inParts(items, plugins, (item, { result }) => done(item, result)),
      prune() {},
    })
  await mkdir(folder, { recursive: true })
  const files = new Map()
  /** A path that ends with / is the list of a folder. */
  const fileHash = (path) => {
    if (!files.has(path)) files.set(path, (path.endsWith('/') ? readdir(path).then((list) => digest(list.sort().join('\n'))) : readFile(path).then(digest)).catch(() => null))
    return files.get(path)
  }
  // The build itself and the installed packages also decide the result.
  const base = await Promise.all(
    ['ssr/build.mjs', 'ssr/build-cache.mjs', 'ssr/build-shared.mjs', 'ssr/build-code.mjs', 'ssr/build-beside.mjs', 'ssr/build-actions.mjs', 'ssr/build-worker.mjs', 'ssr/build-nested.mjs', 'ssr/build-loaders.mjs', 'ssr/build-compiler.mjs', 'ssr/build-config.mjs', 'ssr/build-styles.mjs', 'ssr/build-scoped.mjs', 'ssr/build-typescript.mjs', 'ssr/load-typescript.mjs', 'ssr/next-names.mjs', 'ssr/project.mjs', 'package.json', ...settings]
      .filter(existsSync)
      .map(fileHash),
  )
  // Each build has its own folder, and the paths inside it are the same.
  base.push(digest(JSON.stringify([process.version, process.platform, process.arch, names])))
  const used = new Set()
  /** extra: what else decides the result, such as the code of the entries. check(notes) confirms what a plugin decided outside the files, noted during the build. */
  const reuse = async (name, options, notes = [], check = () => true, extra = '') => {
    const place = placeOf(name, options, extra)
    return (await kept(place, check)) ?? keep(place, options, await build({ ...options, metafile: true }), notes, extra)
  }
  const placeOf = (name, options, extra = '') => {
    const { plugins, ...plain } = options
    const key = digest(JSON.stringify([base, plain, extra], (_, value) => (typeof value === 'string' ? here(value) : value)))
    const file = digest(name) + '.json'
    const store = join(folder, file)
    used.add(file)
    return { key, store }
  }
  const kept = async ({ key, store }, check) => {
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
  }
  const keep = async ({ key, store }, options, result, notes, extra = '') => {
    const inputs = Object.keys(result.metafile.inputs)
      .map((path) => path.replace(/^tx-(client|react|whole|draw-[a-z-]+):/, '').replace(/\?.*$/, ''))
      // The options have the values of define. The code of the others is always the same, or follows the installed packages.
      .filter((path) => path !== '<stdin>' && !/^(<define:|tx-(page|mark|lost|absent|nested|shared):)/.test(path) && !(extra && /^tx-(entry|vendor|hold|mdx|none):/.test(path)))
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
      const tmp = store + '.' + process.pid + '.' + randomUUID() + '.tmp'
      try {
        await writeFile(tmp, JSON.stringify(entry))
        await rename(tmp, store)
      } catch (error) {
        await rm(tmp, { force: true }).catch(() => {})
        throw error
      }
    }
    return result
  }
  /** Erases the bundles that this build did not ask for, such as the ones of a page that no longer exists. */
  return Object.assign(reuse, {
    /** items: { name, options, check }. done(item, result) receives each one, and plugins(notes) makes the ones that all share. */
    async together(items, plugins, done) {
      const places = new Map(items.map((item) => [item, placeOf(item.name, item.options)]))
      const missing = []
      await Promise.all(items.map(async (item) => {
        const result = await kept(places.get(item), item.check)
        if (result) await done(item, result)
        else missing.push(item)
      }))
      missing.sort((a, b) => items.indexOf(a) - items.indexOf(b))
      await inParts(missing, plugins, async (item, { result, notes }) => done(item, await keep(places.get(item), item.options, result, notes)))
    },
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
