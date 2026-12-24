// tessurix build --standalone: a folder with the server and only what it uses. It runs without node_modules.
import { build } from 'esbuild'
import { cp, lstat, mkdir, readFile, readdir, realpath, rm, stat, writeFile } from 'node:fs/promises'
import { dirname, join, resolve } from 'node:path'
import { serverFiles } from './files.mjs'

const target = resolve(process.argv[2])
const root = resolve(process.argv[3])
const exists = (path) => stat(path).then(() => true, () => false)
if ((await exists(target)) && !(await exists(join(target, '.tessurix-standalone'))))
  throw Error('A pasta ' + target + ' já existe e não foi criada por --standalone. Escolha outra ou apague-a.')
const json = async (path) => JSON.parse(await readFile(path, 'utf8'))
const { manifest, files } = await serverFiles()
const { allow } = await json('.tessurix/images.json')
const packages = new Set(await json('.tessurix/externals.json'))
// Only images made on request need it. The others were made by the build.
const draws = allow.length > 0 || manifest.some((route) => route.drawsLater)

await rm(target, { recursive: true, force: true })
await mkdir(join(target, 'ssr'), { recursive: true })
await writeFile(join(target, '.tessurix-standalone'), '')
for (const path of files) await cp(path, join(target, path), { recursive: true })
for (const path of (await json('package.json')).tessurix?.files ?? []) await cp(path, join(target, path), { recursive: true })
if (await exists('public/fonts')) await cp('public/fonts', join(target, 'public/fonts'), { recursive: true })

const { metafile } = await build({
  entryPoints: ['server.mjs'],
  platform: 'node',
  format: 'esm',
  target: 'node22',
  bundle: true,
  minify: true,
  metafile: true,
  legalComments: 'none',
  external: ['sharp'],
  plugins: [
    {
      name: 'native',
      setup(b) {
        b.onResolve({ filter: /^(@[\w.-]+\/)?[\w.-]+(\/.*)?$/ }, ({ path }) => (packages.has(path) ? { path, external: true } : undefined))
      },
    },
  ],
  outfile: join(target, 'ssr/server.mjs'),
  banner: { js: "import {createRequire as makeRequire} from 'node:module';const require=makeRequire(import.meta.url);" },
})
if (draws && Object.values(metafile.outputs).some(({ imports }) => imports.some(({ path }) => path === 'sharp'))) packages.add('sharp')

/** Copies a package and what it depends on, with the versions that the project uses. */
const copied = new Map()
async function find(name, from) {
  for (let folder = from; ; folder = dirname(folder)) {
    const path = join(folder, 'node_modules', name)
    if (await exists(join(path, 'package.json'))) return realpath(path)
    if (folder === dirname(folder)) return
  }
}
async function pack(name, from, into, optional) {
  const source = await find(name, from)
  if (!source) {
    if (optional) return
    throw Error('Pacote não encontrado: ' + name)
  }
  const spec = await json(join(source, 'package.json'))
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
await writeFile(join(target, 'package.json'), JSON.stringify({ private: true, type: 'module' }) + '\n')
await writeFile(
  join(target, 'server.mjs'),
  `process.chdir(import.meta.dirname)
const { server, bindShutdown } = await import('./ssr/server.mjs')
bindShutdown()
server.listen(Number(process.env.PORT ?? 4173), process.env.HOST || '127.0.0.1', () => console.log('Tessurix', server.address().port))
`,
)
async function size(path) {
  const info = await lstat(path)
  if (!info.isDirectory()) return info.size
  let total = 0
  for (const name of await readdir(path)) total += await size(join(path, name))
  return total
}
console.log('Servidor em ' + target + ', ' + ((await size(target)) / 1048576).toFixed(1).replace('.', ',') + ' MB. Execute node server.mjs nessa pasta.')
