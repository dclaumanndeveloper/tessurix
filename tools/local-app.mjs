import { mkdir, readFile, writeFile, lstat, copyFile, rename } from 'node:fs/promises'
import { execFileSync } from 'node:child_process'
import { basename, dirname, join, resolve } from 'node:path'
import { createHash, randomUUID } from 'node:crypto'
import { optional } from './publish-alpha.mjs'
const [name, flag] = process.argv.slice(2)
if (!name || name === '--help') {
  console.log('pnpm create:local nome-do-app [--update]')
  process.exit(0)
}
if (!/^[a-z0-9][a-z0-9-]*$/.test(name) || (flag && flag !== '--update'))
  throw Error('Projeto ou opção inválida')
const paths = JSON.parse(await readFile(new URL('../.tessurix/packs.json', import.meta.url), 'utf8'))
const root = resolve(name)
if (!flag)
  execFileSync(process.execPath, [join(dirname(paths['create-tessurix']), 'create.mjs'), name], {
    stdio: 'inherit',
  })
if ((await lstat(root)).isSymbolicLink()) throw Error('Projeto inválido')
const manifest = join(root, 'package.json')
const app = JSON.parse(await readFile(manifest, 'utf8'))
if (!app.private || !app.dependencies?.['@tessurix/runtime'])
  throw Error('Destino não é um projeto Tessurix local')
const folder = join(root, 'vendor')
await mkdir(folder, { recursive: true })
if ((await lstat(folder)).isSymbolicLink()) throw Error('Diretório inválido')
for (const [key, path] of Object.entries(paths)) {
  if (key === 'create-tessurix') continue
  // Only the projects that already use an optional package receive it.
  if (optional.includes(key) && !Object.hasOwn(app.dependencies, key)) continue
  if (!key.startsWith('@tessurix/') || !Object.hasOwn(app.dependencies, key))
    throw Error('Dependência incompatível ' + key)
  const id = createHash('sha256')
    .update(await readFile(path))
    .digest('hex')
    .slice(0, 12)
  const target = basename(path, '.tgz') + '-' + id + '.tgz'
  try {
    await copyFile(path, join(folder, target), 1)
  } catch (e) {
    if (e.code !== 'EEXIST' || !(await readFile(path)).equals(await readFile(join(folder, target))))
      throw e
  }
  app.dependencies[key] = 'file:vendor/' + target
}
const tmp = manifest + '.' + randomUUID()
await writeFile(tmp, JSON.stringify(app, null, 2) + '\n', { flag: 'wx' })
await rename(tmp, manifest)
execFileSync(
  process.execPath,
  [process.env.npm_execpath, 'install', '--prefer-offline', '--no-frozen-lockfile', '--ignore-scripts'],
  { cwd: root, stdio: 'inherit' },
)
console.log('cd ' + name + ' && pnpm dev')
