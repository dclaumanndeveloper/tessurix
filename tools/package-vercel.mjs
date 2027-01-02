import { build } from 'esbuild'
import { cp, mkdir, copyFile, writeFile, readFile, readdir } from 'node:fs/promises'
import { existsSync } from 'node:fs'
import { dirname, resolve, basename } from 'node:path'
import { mkdtemp, realpath, rename } from 'node:fs/promises'
import { drawsImages, serverFiles, vercelDraws } from '../ssr/files.mjs'
import { copyPackages } from '../ssr/pack.mjs'

const project=process.argv[2]==='--project'
const root=project?process.argv[3]:'.vercel/output'
const fn = root + '/functions/tessurix.func'
for (const dir of [root,root+'/functions',fn,fn+'/ssr',root+'/static']){
 await mkdir(dir,{recursive:true})
 if(await realpath(dir)!==resolve(dir))throw Error('Unexpected output directory link')
}
const { manifest, files } = await serverFiles(project)
// Vercel serves the static files with the whole address.
const [base, assets] = JSON.parse(await readFile('.tessurix/base.json', 'utf8'))
await mkdir(fn + '/ssr', { recursive: true })
const obsolete = []
// What the last package had for drawing images. It is copied again when it is still needed.
const extra = ['node_modules', 'public', 'ssr/inter.woff2', 'ssr/inter-LICENSE.txt'].filter((path) => existsSync(fn + '/' + path))
if (extra.length) {
  const archive = await mkdtemp(resolve('.tessurix/previous-vercel-'))
  for (const old of extra) await rename(fn + '/' + old, resolve(archive, basename(old)))
}
const allowed = new Set([...files, 'ssr/handler.mjs', '.vc-config.json'])
for (const entry of await readdir(fn, { recursive: true, withFileTypes: true })) {
  if (entry.isSymbolicLink()) throw Error('Unexpected symlink in function output')
  if (!entry.isDirectory()) {
    const { relative, join } = await import('node:path')
    const path = relative(fn, join(entry.parentPath, entry.name)).replaceAll('\\', '/')
    if (
      !allowed.has(path) &&
      (/^\.tessurix\/([a-f0-9]{64}\.asset|file-[a-f0-9]{24}(\.\w+)?)$/.test(path) ||
        /^\.tessurix\/(?:shared-[a-f0-9]{24}|\d+(?:-\d+)?)\.(m?js|mjs\.map|html)$/.test(path))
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
  // Vercel resizes the images. The library goes along only when images are drawn on request.
  external: ['sharp'],
  outfile: fn + '/ssr/handler.mjs',
  banner: {
    js: "import {createRequire as makeRequire} from 'node:module';const require=makeRequire(import.meta.url);",
  },
})
const json = (file, data) => writeFile(file, JSON.stringify(data, null, 2))
const { options, functions } = JSON.parse(await readFile('.tessurix/vercel.json', 'utf8'))
const settings = {
  runtime: 'nodejs24.x',
  handler: 'ssr/handler.mjs',
  launcherType: 'Nodejs',
  shouldAddHelpers: false,
  supportsResponseStreaming: true,
  ...options,
}
await json(fn + '/.vc-config.json', settings)
const staticDir = root + '/static' + base + '/_tessurix'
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
const { allow, widths, maxAge, qualities, formats, allowSVG } = JSON.parse(await readFile('.tessurix/images.json', 'utf8'))
const exact = (text) => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
const images = {
  sizes: widths,
  domains: [],
  qualities,
  formats,
  minimumCacheTTL: maxAge,
  remotePatterns: allow.filter(({ protocol }) => protocol).map(({ protocol, hostname, port, pathname, search }) => ({ protocol, hostname, port, pathname, ...(search !== undefined && { search }) })),
  ...(allow.some(({ protocol }) => !protocol) && { localPatterns: allow.filter(({ protocol }) => !protocol).map(({ pathname, search }) => ({ pathname, ...(search !== undefined && { search }) })) }),
  dangerouslyAllowSVG: allowSVG,
  contentDispositionType: 'attachment',
  contentSecurityPolicy: "default-src 'none'; style-src 'unsafe-inline'; sandbox",
}
const packages = new Set(JSON.parse(await readFile('.tessurix/externals.json', 'utf8')))
const draws = await drawsImages(manifest)
if (draws && vercelDraws) packages.add('sharp')
await copyPackages(packages, process.cwd(), fn)
if (draws) {
  if (vercelDraws) {
    for (const name of ['inter.woff2', 'inter-LICENSE.txt']) await copyFile(new URL('../ssr/' + name, import.meta.url), fn + '/ssr/' + name)
    if (existsSync('public/fonts')) await cp('public/fonts', fn + '/public/fonts', { recursive: true })
  } else {
    const later = manifest.filter((r) => r.drawsLater).map((r) => '/' + r.segments.join('/'))
    const message = 'Imagens desenhadas sob demanda precisam do build em Linux x64 (ou passe --allow-missing-sharp para empacotar sem sharp).' + (later.length ? ' Sem imagem neste pacote: ' + later.join(', ') : '')
    if (!process.argv.includes('--allow-missing-sharp') && process.env.TESSURIX_ALLOW_MISSING_SHARP !== '1') throw Error(message)
    console.warn(message)
  }
}
// Each different maxDuration or region is another function, with the same files.
for (const { name } of (await readdir(root + '/functions', { withFileTypes: true })).filter((entry) => /^tessurix-\d+\.func$/.test(entry.name))) {
  const archive = await mkdtemp(resolve('.tessurix/previous-vercel-'))
  await rename(root + '/functions/' + name, resolve(archive, name))
}
const names = new Map([[JSON.stringify(settings), 'tessurix']])
const rules = []
let last = 0
for (const { id, kind, segments } of manifest) {
  if (kind !== 'page' && kind !== 'api') continue
  const own = { ...settings, ...functions[id] }
  const key = JSON.stringify(own)
  if (!names.has(key)) {
    names.set(key, 'tessurix-' + names.size)
    const folder = root + '/functions/' + names.get(key) + '.func'
    await cp(fn, folder, { recursive: true })
    await json(folder + '/.vc-config.json', own)
  }
  const parts = segments.map((part) => {
    const [, mode] = /^:([?*]*)/.exec(part) ?? []
    if (mode === undefined) return '/' + exact(part)
    const one = mode.includes('*') ? '/.+' : '/[^/]+'
    return mode.includes('?') ? '(?:' + one + ')?' : one
  })
  rules.push({ src: '^' + exact(base) + parts.join('') + '/?$', dest: '/' + names.get(key) })
  // Manifest order is the order of the server: an address stays with the most specific route.
  if (names.get(key) !== 'tessurix') last = rules.length
}
await json(root + '/config.json', {
  version: 3,
  ...(allow.length ? { images } : {}),
  routes: [
    {
      src: '^' + base.replaceAll('.', '\\.') + '/_tessurix/([a-f0-9]{24}|chunk-[A-Z0-9]+)\\.js$',
      headers: { 'Cache-Control': 'public, max-age=31536000, immutable', ...(assets ? { 'Access-Control-Allow-Origin': '*' } : {}) },
      continue: true,
    },
    // Images that the code imports have the hash of the file in the name.
    ...(existsSync('public/_media') ? [{ src: '^' + base.replaceAll('.', '\\.') + '/(_tessurix/img/\\w+/)?_media/.+$', headers: { 'Cache-Control': 'public, max-age=31536000, immutable' }, continue: true }] : []),
    { handle: 'filesystem' },
    ...rules.slice(0, last),
    { src: '^/.*$', dest: '/tessurix' },
  ],
})
console.log('Tessurix · Vercel Build Output v3 · ' + manifest.length + ' routes')
