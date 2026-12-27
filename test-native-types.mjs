// "tessurix": { "typescript": { "native": true } } checks the types with TypeScript 7, beside the one that the build uses.
import assert from 'node:assert/strict'
import { existsSync } from 'node:fs'
import { readFile, rm, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { setTimeout as sleep } from 'node:timers/promises'
import { installedApp } from './tools/installed-app.mjs'

const app = await installedApp('native-types', { '@types/node': '^24', '@typescript/native': 'npm:typescript@^7' })
const { put, build } = app
const spec = JSON.parse(await readFile(join(app.app, 'package.json'), 'utf8'))
const config = JSON.parse(await readFile(join(app.app, 'tsconfig.json'), 'utf8'))
const options = (typescript) => put('package.json', JSON.stringify({ ...spec, tessurix: { ...spec.tessurix, typescript } }))
const compiler = (more) => put('tsconfig.json', JSON.stringify({ ...config, compilerOptions: { ...config.compilerOptions, ...more } }))
const good = (result) => assert.equal(result.status, 0, result.stdout + result.stderr)
const wrong = (message) => {
  const result = build({}, '--no-cache')
  assert.notEqual(result.status, 0)
  assert.match(result.stdout + result.stderr, message)
  return result.stdout + result.stderr
}
const info = (name) => existsSync(join(app.app, 'node_modules/.cache/tessurix/server', name))
try {
  // The packages of @types and an import without types work as in 5.9, without a change in tsconfig.json.
  await put('src/lib/dados.server.ts', "import 'server-only'\nimport {basename} from 'node:path'\nexport const nome = () => basename('/a/b.txt') + Buffer.from('x').length")
  await put('src/pages/n.server.tsx', "import {h} from '@tessurix/runtime'\nimport {nome} from '../lib/dados.server.js'\nexport const prerender=true\nexport default ()=><main>{nome()}</main>")
  good(build())
  assert.deepEqual([info('types.tsbuildinfo'), info('types-native.tsbuildinfo')], [true, false], 'the default is still 5.9')
  await options({ native: true })
  good(build())
  assert(info('types-native.tsbuildinfo'))
  good(build())

  await put('src/lib/errado.ts', "export const errado: number = 'x'")
  const said = wrong(/src\/lib\/errado\.ts\(1,14\): error TS2322/)
  assert.doesNotMatch(said, /tessurix\.typescript/)
  await options({ native: true, ignoreBuildErrors: true })
  good(build())
  await options({ native: true })
  await put('src/lib/errado.ts', 'export const errado = 1')

  // What tsconfig.json says is kept.
  await compiler({ noUncheckedSideEffectImports: true })
  wrong(/TS2882.*server-only/)
  await compiler({ types: [] })
  wrong(/dados\.server\.ts.*(Buffer|node:path)/)

  // An option that TypeScript 7 no longer has. The help says how to go on.
  await compiler({ baseUrl: '.' })
  const old = wrong(/TS5102.*baseUrl/)
  assert.match(old, /tire "native" de "tessurix\.typescript"/)
  await options({})
  good(build())
  await compiler({})
  await options({ native: true })

  // TypeScript 7 in the place of the one that the build uses.
  const own = join(app.app, 'node_modules/typescript/package.json')
  const text = await readFile(own, 'utf8')
  await rm(own)
  await writeFile(own, JSON.stringify({ ...JSON.parse(text), version: '7.1.2' }))
  wrong(/Instale "typescript": "\^5\.9\.3"/)
  await rm(own)
  await writeFile(own, text)

  // The development checks with it too.
  await put('src/lib/errado.ts', "export const errado: number = 'x'")
  await app.serve('dev', async (_, log) => {
    for (let i = 0; i < 300 && !/errado\.ts\(1,14\): error TS2322/.test(log()); i++) await sleep(100)
    assert.match(log(), /errado\.ts\(1,14\): error TS2322/)
  })
  console.log('TypeScript 7 passed')
} finally {
  await app.remove()
}
