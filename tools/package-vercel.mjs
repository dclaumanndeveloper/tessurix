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
  // Vercel resizes the images. The library goes along only when images are drawn on request.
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
  ...JSON.parse(await readFile('.tessurix/vercel.json', 'utf8')),
})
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
const { allow, widths, maxAge, qualities, formats } = JSON.parse(await readFile('.tessurix/images.json', 'utf8'))
const exact = (text) => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
const images = {
  sizes: widths,
  domains: [],
  qualities,
  formats,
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
    console.warn('Imagens desenhadas sob demanda precisam do build em Linux x64, como o da Vercel.' + (later.length ? ' Sem imagem neste pacote: ' + later.join(', ') : ''))
  }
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
    { handle: 'filesystem' },
    { src: '^/.*$', dest: '/tessurix' },
  ],
})
console.log('Tessurix · Vercel Build Output v3 · ' + manifest.length + ' routes')
