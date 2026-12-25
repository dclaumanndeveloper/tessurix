// tessurix build --standalone: a folder with the server and only what it uses. It runs without node_modules.
import { build } from 'esbuild'
import { cp, lstat, mkdir, readFile, readdir, rm, stat, writeFile } from 'node:fs/promises'
import { join, resolve } from 'node:path'
import { drawsImages, serverFiles } from './files.mjs'
import { copyPackages } from './pack.mjs'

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
const pictures = await drawsImages(manifest)
const draws = allow.length > 0 || pictures

await rm(target, { recursive: true, force: true })
await mkdir(join(target, 'ssr'), { recursive: true })
await writeFile(join(target, '.tessurix-standalone'), '')
for (const path of files) await cp(path, join(target, path), { recursive: true })
for (const path of (await json('package.json')).tessurix?.files ?? []) await cp(path, join(target, path), { recursive: true })
if (await exists('public/fonts')) await cp('public/fonts', join(target, 'public/fonts'), { recursive: true })

if (pictures) for (const name of ['inter.woff2', 'inter-LICENSE.txt']) await cp(new URL('./' + name, import.meta.url), join(target, 'ssr', name))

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

await copyPackages(packages, root, target)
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
