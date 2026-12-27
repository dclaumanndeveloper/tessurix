import { createHash } from 'node:crypto'
import { existsSync } from 'node:fs'
import { mkdir, readFile, rename, writeFile } from 'node:fs/promises'
import { join, resolve } from 'node:path'
import { build } from 'esbuild'

const digest = (data) => createHash('sha256').update(data).digest('hex')
/**
 * Bundles of the previous build in development, reused while every file they read is the same.
 * settings: the files of other tools that change the code. Without a folder it only calls esbuild, so production builds always start from the sources.
 */
export async function bundler(folder, settings = []) {
  if (!folder) return (_, options) => build(options)
  await mkdir(folder, { recursive: true })
  const files = new Map()
  const fileHash = (path) => {
    if (!files.has(path)) files.set(path, readFile(path).then(digest, () => null))
    return files.get(path)
  }
  // The build itself and the installed packages also decide the result.
  const base = await Promise.all(
    ['ssr/build.mjs', 'ssr/build-cache.mjs', 'ssr/build-shared.mjs', 'ssr/build-code.mjs', 'ssr/build-beside.mjs', 'ssr/build-actions.mjs', 'ssr/build-worker.mjs', 'ssr/build-nested.mjs', 'ssr/build-loaders.mjs', 'ssr/build-compiler.mjs', 'ssr/build-config.mjs', 'ssr/build-styles.mjs', 'ssr/build-scoped.mjs', 'ssr/next-names.mjs', 'ssr/project.mjs', 'package.json', '../../pnpm-lock.yaml', ...settings]
      .filter(existsSync)
      .map(fileHash),
  )
  /** extra: what else decides the result, such as the code of the entries. check(notes) confirms what a plugin decided outside the files, noted during the build. */
  return async (name, options, notes = [], check = () => true, extra = '') => {
    const { plugins, ...plain } = options
    const key = digest(JSON.stringify([base, plain, extra]))
    const store = join(folder, digest(name) + '.json')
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
      .filter((path) => path !== '<stdin>' && !(extra && /^tx-(entry|vendor|hold|mark|mdx|none):/.test(path)))
    const entry = {
      key,
      notes,
      ...(options.metafile && { metafile: result.metafile }),
      inputs: await Promise.all([...new Set(inputs)].map(async (path) => [path, await fileHash(path)])),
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
}
