// .scss and .sass files. The compiler is installed only by the projects that use them.
import { existsSync } from 'node:fs'
import { readFile } from 'node:fs/promises'
import { createRequire } from 'node:module'
import { relative, resolve } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'

export const sassFile = /\.s[ac]ss$/
const settings = async () => JSON.parse(await readFile('package.json', 'utf8')).tessurix?.sass ?? {}
/** The global sheets: "files" in tessurix.sass, or src/style.scss. */
export async function globalSass() {
  const { files } = await settings()
  if (!files) return ['src/style.scss', 'src/style.sass'].filter((path) => existsSync(path))
  for (const path of files)
    if (!/^src\/[^\\]+\.s[ac]ss$/.test(path) || path.split('/').includes('..') || !existsSync(path)) throw Error('Arquivo inválido em tessurix.sass.files: ' + path)
  return files
}
let compiler
async function start() {
  const { implementation = 'sass', additionalData = '', loadPaths = [], files: _, ...options } = await settings()
  if (!['sass', 'sass-embedded'].includes(implementation)) throw Error('tessurix.sass.implementation aceita sass ou sass-embedded')
  let sass
  try {
    sass = await import(implementation)
  } catch (error) {
    if (error.code !== 'ERR_MODULE_NOT_FOUND') throw error
    throw Error('Arquivos .scss e .sass precisam do pacote ' + implementation + '. Execute: pnpm add -D ' + implementation)
  }
  // The build runs in a copy of the project.
  const root = process.env.TESSURIX_ROOT ?? '.'
  // Packages are found from the project, as in the imports of JavaScript.
  const paths = [...loadPaths.map((path) => resolve(root, path)), ...createRequire(resolve('package.json')).resolve.paths('sass')]
  return (text, path) =>
    sass.compileString(additionalData ? additionalData + '\n' + text : text, {
      ...options,
      loadPaths: paths,
      url: pathToFileURL(path),
      syntax: path.endsWith('.sass') ? 'indented' : 'scss',
    }).css
}
/** path: address of the file in src/. */
export async function compileSass(path) {
  compiler ??= start()
  const compile = await compiler
  const text = await readFile(path, 'utf8')
  try {
    return compile(text, path)
  } catch (error) {
    if (!error.sassMessage) throw error
    const { url, start } = error.span ?? {}
    const file = url?.href?.startsWith('file:') ? relative(process.cwd(), fileURLToPath(url.href)).replaceAll('\\', '/') : path
    throw Error(file + (start ? ':' + (start.line + 1) + ':' + (start.column + 1) : '') + ' ' + error.sassMessage, { cause: error })
  }
}
