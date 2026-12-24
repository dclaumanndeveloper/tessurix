import { buildAssets } from './assets.mjs'
import { createHash } from 'node:crypto'
import { existsSync } from 'node:fs'
import { readFile } from 'node:fs/promises'
const chunks = {}
import { build } from 'esbuild'
import { readdir, mkdir, writeFile } from 'node:fs/promises'
import { resolve, sep } from 'node:path'
import { generateStatic } from './routes.mjs'

import { parseSegments, rank } from './patterns.mjs'
const islands = new Map()
const routes = []
const seen = new Set()
await mkdir('.tessurix', { recursive: true })
const images = await buildAssets()
let site = {}
const files = (await readdir('src/pages', { recursive: true })).map((f) => f.split(sep).join('/')).sort()
files.sort((a, b) => Number(b.endsWith('.client.tsx')) - Number(a.endsWith('.client.tsx')))
files.sort((a, b) => Number(b === '_routes.server.ts') - Number(a === '_routes.server.ts'))
for (const path of files) {
  const leaf = path.split('/').at(-1)
  const island = path.endsWith('.client.tsx')
  const config = path === '_routes.server.ts'
  const api = path.startsWith('api/') && path.endsWith('.server.ts')
  if (
    !(path.endsWith('.tsx') || config || api) ||
    /^_(layout|loading|error|not-found|slot-[\w-]+)\.server\.tsx$/.test(leaf)
  )
    continue
  const serverOnly = config || api || path.endsWith('.server.tsx')
  const parts = path.replace(/(\.server|\.client)?\.tsx?$/, '').split('/')
  const layouts = [],
    special = {},
    slots = {}
  for (let i = 0; !api && !island && !config && i < parts.length; i++) {
    const folder = parts.slice(0, i)
    const file = (name) => [...folder, name + '.server.tsx'].join('/')
    if (files.includes(file('_layout'))) layouts.push(file('_layout'))
    for (const name of ['loading', 'error', 'not-found'])
      if (files.includes(file('_' + name))) special[name] = file('_' + name)
    for (const candidate of files) {
      const key = /^_slot-([\w-]+)\.server\.tsx$/.exec(candidate.split('/').at(-1))?.[1]
      if (key && candidate === file('_slot-' + key)) slots[key] = candidate
    }
  }
  const kind = island ? 'island' : api ? 'api' : config ? 'config' : 'page'
  if (parts.at(-1) === 'index' || (api && parts.at(-1) === 'route')) parts.pop()
  const segments = parseSegments(parts)
  const pattern = kind + ':' + segments.map((s) => s.replace(/^:([?*]*)\w+$/, ':$1')).join('/')
  if (seen.has(pattern)) throw Error('Duplicate route ' + path)
  seen.add(pattern)
  const id = routes.length
  const route = { kind, segments, id, serverOnly, layouts }
  if (special['not-found']) route.missing = parseSegments(special['not-found'].split('/').slice(0, -1))
  routes.push(route)
  const compiled = (file) => './dist/pages/' + file.replace(/tsx?$/, 'js')
  const page = compiled(path)
  const auxiliaries = {
    ...special,
    ...Object.fromEntries(Object.entries(slots).map(([k, v]) => ['slot:' + k, v])),
  }
  for (const client of island ? [true] : serverOnly ? [false] : [true, false]) {
    const contents = island
      ? `import Component from '${page}'
       import {hydrateIsland} from './ssr/renderer.mjs'
       export function start(root){return hydrateIsland(root,Component)}`
      : client
        ? `import Page from '${page}'
       import {hydrate} from './ssr/renderer.mjs'
       export function start(root,url){
         const params=JSON.parse(root.dataset.params)
         const dispose=hydrate(root.firstElementChild,Page({locale:root.dataset.locale,params,query:url.searchParams,...JSON.parse(root.dataset.identity??"{}")}))
         performance.mark('ready')
         return dispose
       }`
        : `import * as page from '${page}'
       import {render,frame,hydrated} from './ssr/renderer.mjs'
       ${layouts.map((layout, i) => 'import Layout' + i + " from '" + compiled(layout) + "'").join('\n')}
       ${Object.values(auxiliaries)
         .map((file, i) => 'import Aux' + i + " from '" + compiled(file) + "'")
         .join('\n')}
       export const boundaries={${Object.keys(auxiliaries)
         .map((name, i) => JSON.stringify(name) + ':Aux' + i)
         .join(',')}}
       export {page,render,frame,hydrated}
       export const wrappers=[${layouts.map((_, i) => 'Layout' + i).join(',')}]`
    const track = client && !!process.env.TESSURIX_DEV_ID
    const hot = track
      ? `\nexport {capture} from './ssr/renderer.mjs';export const source=${JSON.stringify(path)}`
      : ''
    const result = await build({
      ...(client ? { splitting: true, outdir: 'assets', chunkNames: 'chunk-[hash]' } : {}),
      bundle: true,
      define: { __TX_IMAGES__: JSON.stringify(JSON.stringify(images)), __TX_CAPTURE__: String(track), __TX_BROWSER__: String(client) },
      format: 'esm',
      minify: true,
      write: false,
      // Server bundles always map stacks to src/. Browser bundles only in development.
      ...(client
        ? { sourcemap: track && 'inline' }
        : { sourcemap: 'inline', sourcesContent: false, outfile: '.tessurix/' + id + '.mjs' }),
      platform: client ? 'browser' : 'node',
      stdin: { contents: contents + hot, resolveDir: process.cwd() },
      plugins: [
        {
          name: 'tsx-adapter',
          setup(b) {
            b.onLoad({ filter: /\.js$/ }, (args) => {
              if (!args.path.startsWith(resolve('dist') + sep)) return
              const source = resolve('src', args.path.slice(resolve('dist').length + 1, -3))
              if (!existsSync(source + '.ts') && !existsSync(source + '.tsx'))
                throw Error('Missing source for ' + args.path)
            })
            if (!client) {
              b.onResolve({ filter: /\.client\.js$/ }, (args) => {
                if (args.namespace === 'tx-client') return
                const path = resolve(args.resolveDir, args.path)
                if (!islands.has(path)) throw Error('Client components must be in src/pages')
                return { path, namespace: 'tx-client' }
              })
              b.onLoad({ filter: /.*/, namespace: 'tx-client' }, (args) => ({
                resolveDir: process.cwd(),
                contents:
                  'import View,* as Client from ' +
                  JSON.stringify(args.path) +
                  ";import {island} from './ssr/renderer.mjs';export default function Island(props){return island(View,'" +
                  islands.get(args.path) +
                  "',Reflect.get(Client,'hydrateOn'),props)}",
              }))
            }
            b.onResolve({ filter: /^@tessurix\/runtime$/ }, () => ({
              path: resolve('ssr/renderer.mjs'),
            }))
            b.onResolve({ filter: /runtime\.js$/ }, (args) => {
              if (
                args.importer !== resolve('ssr/renderer.mjs') &&
                resolve(args.resolveDir, args.path) === resolve('dist/runtime.js')
              )
                return { path: resolve('ssr/renderer.mjs') }
            })
            b.onLoad({ filter: /[\\/]ui-kit[\\/].*\.js$/ }, async (args) => ({
              contents: (await readFile(args.path, 'utf8')).replace(
                /=\s*uiComponent\(/g,
                '= /* @__PURE__ */ uiComponent(',
              ),
            }))
            if (client)
              b.onLoad({ filter: /\.server\.[cm]?js$/ }, () => {
                throw Error('Server module in browser bundle')
              })
          },
        },
      ],
    })
    if (client) {
      route.asset = createHash('sha256')
        .update(result.outputFiles[0].contents)
        .digest('hex')
        .slice(0, 24)
      if (island) islands.set(resolve(page), route.asset)
      for (const file of result.outputFiles.slice(1)) chunks[file.path.split(sep).at(-1)] = file.text
    }
    await writeFile('.tessurix/' + id + (client ? '.js' : '.mjs'), result.outputFiles[0].contents)
  }
  if (config) site = (await import('../.tessurix/' + route.id + '.mjs')).page.site ?? {}
  if (kind === 'page') await generateStatic(route, site)
}
routes.sort((a, b) => {
  for (let i = 0; i < Math.max(a.segments.length, b.segments.length); i++) {
    const order = rank(a.segments[i]) - rank(b.segments[i])
    if (order) return order
  }
  return a.id - b.id
})
const client = await build({
  define: { __TX_DEV__: JSON.stringify(process.env.TESSURIX_DEV_ID || '') },
  entryPoints: ['ssr/navigation.mjs'],
  bundle: true,
  format: 'esm',
  minify: true,
  write: false,
})
await writeFile('.tessurix/chunks.json', JSON.stringify(chunks))
await writeFile('.tessurix/navigation.js', client.outputFiles[0].contents)
await writeFile('.tessurix/routes.json', JSON.stringify(routes, null, 2))

import { execFileSync } from 'node:child_process'
import { createRequire } from 'node:module'
import { dirname } from 'node:path'
const require = createRequire(import.meta.url)
const cli = require.resolve('@tailwindcss/cli/package.json')
execFileSync(
  process.execPath,
  [
    resolve(dirname(cli), require(cli).bin.tailwindcss),
    '-i',
    'src/style.css',
    '-o',
    'dist/style.css',
    '--minify',
  ],
  { stdio: 'inherit' },
)
// The standalone DOM demo shares one runtime with the bundled component library.
if ((await readdir('dist')).includes('ui.js'))
  await build({
    entryPoints: ['dist/ui.js'],
    bundle: true,
    allowOverwrite: true,
    outfile: 'dist/ui.js',
    format: 'esm',
    plugins: [
      {
        name: 'shared-runtime',
        setup(b) {
          b.onResolve({ filter: /runtime\.js$/ }, () => ({ path: './runtime.js', external: true }))
        },
      },
    ],
  })
