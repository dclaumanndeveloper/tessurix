import { build } from 'esbuild'
import { mkdir, copyFile, writeFile, readFile, readdir } from 'node:fs/promises'
import { dirname, resolve, basename } from 'node:path'
import { mkdtemp, realpath, rename } from 'node:fs/promises'

const project=process.argv[2]==='--project'
const root=project?process.argv[3]:'.vercel/output'
const fn = root + '/functions/tessurix.func'
for (const dir of [root,root+'/functions',fn,fn+'/ssr',root+'/static',root+'/static/_tessurix']){
 await mkdir(dir,{recursive:true})
 if(await realpath(dir)!==resolve(dir))throw Error('Unexpected output directory link')
}
const manifest = JSON.parse(await readFile('.tessurix/routes.json', 'utf8'))
const assets = JSON.parse(await readFile('.tessurix/assets.json', 'utf8'))
const files = [
  '.tessurix/assets.json',
  ...new Set(
    Object.values(assets).map(({ hash }) => {
      if (!/^[a-f0-9]{64}$/.test(hash)) throw Error('Invalid asset')
      return '.tessurix/' + hash + '.asset'
    }),
  ),
  '.tessurix/chunks.json',
  '.tessurix/draft',
  ...JSON.parse(await readFile('.tessurix/shared.json', 'utf8')).map((name) => {
    if (!/^shared-[a-f0-9]{24}\.mjs$/.test(name)) throw Error('Invalid shared module')
    return '.tessurix/' + name
  }),
  '.tessurix/routes.json',
  '.tessurix/navigation.js',
  ...(project?['runtime.js','style.css']:['runtime.js', 'style.css', 'index.html', 'main.js', 'ui.js', 'pages/index.js']).map(
    (f) => 'dist/' + f,
  ),
]
for (const r of manifest) {
  if (!Number.isSafeInteger(r.id)) throw Error('Bad route ID')
  const base = '.tessurix/' + r.id
  if (r.kind !== 'island') files.push(base + '.mjs')
  if (!r.serverOnly) files.push(base + '.js')
  if (r.static) files.push(base + '.html')
  for (const item of r.entries ?? []) {
    if (!/^\d+-\d+\.html$/.test(item.file)) throw Error('Invalid static path')
    files.push('.tessurix/' + item.file)
  }
}
await mkdir(fn + '/ssr', { recursive: true })
const obsolete = []
const allowed = new Set([...files, 'ssr/handler.mjs', '.vc-config.json'])
for (const entry of await readdir(fn, { recursive: true, withFileTypes: true })) {
  if (entry.isSymbolicLink()) throw Error('Unexpected symlink in function output')
  if (!entry.isDirectory()) {
    const { relative, join } = await import('node:path')
    const path = relative(fn, join(entry.parentPath, entry.name)).replaceAll('\\', '/')
    if (
      !allowed.has(path) &&
      (/^\.tessurix\/[a-f0-9]{64}\.asset$/.test(path) ||
        /^\.tessurix\/(?:shared-[a-f0-9]{24}|\d+(?:-\d+)?)\.(m?js|html)$/.test(path))
    ) {
      const old = resolve(fn, path)
      if ((await realpath(old)) !== old) throw Error('Unexpected link in route output')
      obsolete.push(old)
      continue
    }
    if (!allowed.has(path))
      throw Error('Unexpected file in function output. Start with a clean .vercel/output')
  }
}
if (obsolete.length) {
  const archive = await mkdtemp(resolve('.tessurix/previous-vercel-'))
  for (const old of obsolete) await rename(old, resolve(archive, basename(old)))
}
for (const path of files) {
  await mkdir(dirname(fn + '/' + path), { recursive: true })
  await copyFile(path, fn + '/' + path)
}
await build({
  entryPoints: ['ssr/vercel.mjs'],
  platform: 'node',
  format: 'esm',
  target: 'node24',
  bundle: true,
  // Vercel resizes the images. The social images were drawn in the build.
  external: ['sharp'],
  outfile: fn + '/ssr/handler.mjs',
  banner: {
    js: "import {createRequire as makeRequire} from 'node:module';const require=makeRequire(import.meta.url);",
  },
})
const json = (file, data) => writeFile(file, JSON.stringify(data, null, 2))
await json(fn + '/.vc-config.json', {
  runtime: 'nodejs24.x',
  handler: 'ssr/handler.mjs',
  launcherType: 'Nodejs',
  shouldAddHelpers: false,
  supportsResponseStreaming: true,
})
const staticDir = root + '/static/_tessurix'
await mkdir(staticDir, { recursive: true })
if ((await realpath(staticDir)) !== resolve(staticDir)) throw Error('Unexpected static directory link')
const outputs = new Map()
for (const r of manifest)
  if (!r.serverOnly) {
    if (!/^[a-f0-9]{24}$/.test(r.asset)) throw Error('Invalid client module')
    outputs.set(r.asset + '.js', await readFile('.tessurix/' + r.id + '.js'))
  }
for (const [name, body] of Object.entries(JSON.parse(await readFile('.tessurix/chunks.json', 'utf8')))) {
  if (!/^chunk-[A-Z0-9]+\.js$/.test(name)) throw Error('Invalid chunk')
  outputs.set(name, Buffer.from(body))
}
for (const entry of await readdir(staticDir, { withFileTypes: true })) {
  if (!entry.isFile() || !/^([a-f0-9]{24}|chunk-[A-Z0-9]+)\.js$/.test(entry.name))
    throw Error('Unexpected static asset')
  if (!outputs.has(entry.name)) {
    const archive = await mkdtemp(resolve('.tessurix/old-static-'))
    await rename(staticDir + '/' + entry.name, resolve(archive, entry.name))
  }
}
for (const [name, bytes] of outputs) await writeFile(staticDir + '/' + name, bytes)
const { allow, widths, maxAge } = JSON.parse(await readFile('.tessurix/images.json', 'utf8'))
const exact = (text) => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
const images = {
  sizes: widths,
  domains: [],
  qualities: [75],
  formats: ['image/webp'],
  minimumCacheTTL: maxAge,
  remotePatterns: allow.map((prefix) => {
    const url = new URL(prefix)
    return {
      protocol: url.protocol.slice(0, -1),
      hostname: '^' + exact(url.hostname) + '$',
      port: url.port,
      pathname: '^' + exact(url.pathname) + '.*$',
    }
  }),
}
const later = manifest.filter((r) => r.drawsLater)
if (later.length)
  console.warn(
    'openGraphImage só funciona na Vercel em páginas geradas no build. Sem imagem: ' +
      later.map((r) => '/' + r.segments.join('/')).join(', '),
  )
await json(root + '/config.json', {
  version: 3,
  ...(allow.length ? { images } : {}),
  routes: [
    {
      src: '^/_tessurix/([a-f0-9]{24}|chunk-[A-Z0-9]+)\\.js$',
      headers: { 'Cache-Control': 'public, max-age=31536000, immutable' },
      continue: true,
    },
    { handle: 'filesystem' },
    { src: '^/.*$', dest: '/tessurix' },
  ],
})
console.log('Tessurix · Vercel Build Output v3 · ' + manifest.length + ' routes')
