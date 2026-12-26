// The React Compiler, for the components of the project that are written for React. Its two packages are optional.
import { createRequire } from 'node:module'
import { readFile } from 'node:fs/promises'
import { resolve } from 'node:path'
import { pathToFileURL } from 'node:url'
import { missing } from './optional.mjs'

/** value: true, or the options of the compiler. Returns what replaces a file of dist/, or undefined. */
export async function reactCompiler(value) {
  if (value === undefined || value === false) return
  if (value !== true && (typeof value !== 'object' || !value || Array.isArray(value))) throw Error('tessurix.reactCompiler needs true, false or the options of the compiler')
  const local = createRequire(resolve('package.json'))
  const find = (name) => {
    try {
      return local.resolve(name)
    } catch {
      throw missing(name, 'tessurix.reactCompiler')
    }
  }
  const plugin = find('babel-plugin-react-compiler')
  const { transformAsync } = await import(pathToFileURL(find('@babel/core')).href)
  const major = JSON.parse(await readFile(local.resolve('react/package.json'), 'utf8')).version.split('.')[0]
  const done = new Map()
  /** given: the text of the file, when a loader changed it. */
  return (source, given) => {
    const key = JSON.stringify([source, given])
    if (!done.has(key)) done.set(key, compile(source, given))
    return done.get(key)
  }
  async function compile(source, given) {
    const text = given ?? (await readFile(source, 'utf8'))
    // The components of Tessurix have no renders to save.
    if (!/@jsxImportSource\s+(react|@emotion\/react)\b/.test(text) && !(/\.ts$/.test(source) && /from\s*['"]react['"]/.test(text))) return
    const loader = source.endsWith('x') ? 'tsx' : 'ts'
    const { code } = await transformAsync(text, {
      filename: source,
      babelrc: false,
      configFile: false,
      parserOpts: { plugins: ['typescript', ...(loader === 'tsx' ? ['jsx'] : [])] },
      plugins: [[plugin, { target: major, ...(value !== true && value) }]],
      sourceMaps: 'inline',
    })
    return { contents: code, loader }
  }
}
