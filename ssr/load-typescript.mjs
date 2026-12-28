import { createHash } from 'node:crypto'
import { mkdirSync, readdirSync, readFileSync, renameSync, rmSync, writeFileSync } from 'node:fs'
import { createRequire, Module } from 'node:module'
import { dirname, join } from 'node:path'
import { Script } from 'node:vm'

const digest = (data) => createHash('sha256').update(data).digest()
/**
 * The TypeScript that a file finds. Node takes long to compile it, so the compiled code is kept in the folder, for the next
 * process too. The cache of Node itself would also keep the pages of each build, which never come back.
 * Whoever requires it later, in this process, receives the same one.
 */
export function loadTypescript(from, folder) {
  const require = createRequire(from)
  const file = require.resolve('typescript')
  if (!folder || require.cache[file]) return require(file)
  const source = readFileSync(file)
  // V8 itself refuses the code of another version or of other flags, but it trusts the bytes.
  const name = 'typescript-' + digest(source).toString('hex').slice(0, 16) + '-' + process.version + '-' + process.arch + '.bin'
  const cachedData = read(join(folder, name))
  const script = new Script('(function (exports, require, module, __filename, __dirname) {' + source + '\n})', { filename: file, cachedData })
  const module = new Module(file)
  module.filename = file
  module.paths = Module._nodeModulePaths(dirname(file))
  script.runInThisContext().call(module.exports, module.exports, createRequire(file), module, file, dirname(file))
  module.loaded = true
  require.cache[file] = module
  if (!cachedData || script.cachedDataRejected) write(folder, name, script.createCachedData())
  return module.exports
}
function read(path) {
  try {
    const data = readFileSync(path)
    const code = data.subarray(32)
    return digest(code).equals(data.subarray(0, 32)) ? code : undefined
  } catch {}
}
/** Without it the next build is only slower. */
function write(folder, name, code) {
  const path = join(folder, name)
  try {
    mkdirSync(folder, { recursive: true })
    for (const old of readdirSync(folder)) if (/^typescript-.*\.bin/.test(old) && old !== name) rmSync(join(folder, old), { force: true })
    writeFileSync(path + '.' + process.pid, Buffer.concat([digest(code), code]))
    renameSync(path + '.' + process.pid, path)
  } catch {}
}
