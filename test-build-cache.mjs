// The second build reuses what did not change, and it has to be the same as one made from the start.
import assert from 'node:assert/strict'
import { existsSync } from 'node:fs'
import { mkdir, readdir, readFile, rm, stat, writeFile } from 'node:fs/promises'
import { dirname, join } from 'node:path'
import { installedApp } from './tools/installed-app.mjs'

const app = await installedApp('build-cache', { sass: '^1.90.0', '@types/node': '^24' })
const { put, build } = app
const cache = join(app.app, 'node_modules/.cache/tessurix/server')
const root = join(app.app, '.tessurix-releases')
const release = async () => join(root, JSON.parse(await readFile(join(root, 'current.json'), 'utf8')).id)
/** All the files of a build, without the name of its folder. draft is a random key. */
async function files(folder) {
  const all = {}
  for (const part of ['dist', '.tessurix'])
    for (const item of await readdir(join(folder, part), { recursive: true, withFileTypes: true })) {
      if (!item.isFile() || item.name === 'draft') continue
      const path = join(item.parentPath, item.name)
      // What Node keeps of the compiled code is a cache too, and its bytes change in each process.
      if (path.startsWith(join(folder, '.tessurix/compiled'))) continue
      all[path.slice(folder.length).replaceAll('\\', '/')] = (await readFile(path, 'latin1')).replace(/release-[a-zA-Z0-9]{6}/g, 'release')
    }
  return all
}
const good = (result) => assert.equal(result.status, 0, result.stdout + result.stderr)
/** Builds with what was kept and from the start, and compares the two. */
async function same(what, env) {
  good(build(env))
  const kept = await files(await release())
  good(build(env, '--no-cache'))
  const fresh = await files(await release())
  assert.deepEqual(Object.keys(kept).sort(), Object.keys(fresh).sort(), what)
  for (const [path, text] of Object.entries(fresh)) assert.ok(kept[path] === text, what + ': ' + path)
  console.log('ok', what)
}
/** What decides if each bundle is used again. */
const reasons = async () => Object.fromEntries(await Promise.all((await readdir(cache)).filter((name) => name.endsWith('.json')).map(async (name) => {
  const { key, inputs, notes } = JSON.parse(await readFile(join(cache, name), 'utf8'))
  return [name, { key, inputs, notes }]
})))
const times = async () => Object.fromEntries(await Promise.all((await readdir(cache)).filter((name) => name.endsWith('.json')).map(async (name) => [name, (await stat(join(cache, name))).mtimeMs])))
const island = (name, text) => `import {h,signal} from '@tessurix/runtime'
import {soma} from '../lib/conta.js'
const valor=signal(1)
export default function ${name}(){return <button onClick={()=>valor.set(soma(valor.get()))}>${text} {valor}</button>}`
try {
  await put('src/lib/conta.ts', 'export const soma = (n: number) => n + 1')
  await put('src/lib/estado.ts', 'export const visitas = new Map<string, number>()\nvisitas.set("inicio", 1)')
  await put('src/lib/banco.server.ts', "import {titulo} from './textos'\nexport const ler = () => titulo")
  await put('src/lib/textos/index.ts', "export const titulo = 'pasta'")
  await put('src/estilo/_base.scss', '.caixa{color:red}')
  await put('src/estilo/cartao.module.scss', "@use './base';\n.cartao{color:blue}")
  await put('src/pages/um.client.tsx', island('Um', 'um'))
  await put('src/pages/a.server.tsx', `import {h} from '@tessurix/runtime'
import Um from './um.client.js'
import {ler} from '../lib/banco.server.js'
import nomes from '../estilo/cartao.module.scss'
export const prerender=true
export default ()=><main class={Object.values(nomes).join(' ')}><h1>{ler()}</h1><p>{process.env.PUBLIC_AVISO}</p><Um/></main>`)
  await put('src/pages/b.server.tsx', "import {h} from '@tessurix/runtime'\nexport const prerender=true\nexport default ()=><main>b</main>")
  // This package stays in node_modules, and the list of them has to be complete.
  await put('src/pages/api/foto.server.ts', "import sharp from 'sharp'\nexport const GET = async () => new Response(String(sharp.versions.vips))")
  // A package with compiled code that only another package has.
  const inside = async (path, text) => {
    const file = join(app.app, 'node_modules/fora', path)
    await mkdir(dirname(file), { recursive: true })
    await writeFile(file, text)
  }
  await inside('package.json', '{"name":"fora","version":"1.0.0","main":"index.js","types":"index.d.ts","dependencies":{"nativo":"1.0.0"}}')
  await inside('index.d.ts', 'export const nome: string')
  await inside('index.js', "exports.nome=require('nativo').nome")
  await inside('node_modules/nativo/package.json', '{"name":"nativo","version":"1.0.0","main":"index.js","gypfile":true}')
  await inside('node_modules/nativo/index.js', "exports.nome='nativo'")
  await inside('node_modules/nativo/binding.gyp', '{}')
  const spec = JSON.parse(await readFile(join(app.app, 'package.json'), 'utf8'))
  await put('package.json', JSON.stringify({ ...spec, dependencies: { ...spec.dependencies, fora: '1.0.0' } }))
  await put('src/pages/api/fora.server.ts', "import {nome} from 'fora'\nexport const GET = async () => new Response(nome)")
  await same('primeiro build', { PUBLIC_AVISO: 'um' })

  good(build({ PUBLIC_AVISO: 'um' }))
  const before = await times()
  const why = await reasons()
  assert.ok(Object.keys(before).length > 5, 'nada foi guardado')
  good(build({ PUBLIC_AVISO: 'um' }))
  assert.deepEqual(await reasons(), why, 'um build sem mudanças refez pacotes')
  assert.deepEqual(await times(), before, 'um build sem mudanças refez pacotes')
  assert.ok(existsSync(join(cache, 'types.tsbuildinfo')))
  // The compiled TypeScript is kept too, and a file that broke is made again.
  const kept = async () => (await readdir(cache)).filter((name) => name.startsWith('typescript-'))
  const [compiled, ...others] = await kept()
  assert.match(compiled, /^typescript-[0-9a-f]{16}-v.*\.bin$/)
  assert.deepEqual(others, [])
  const right = await readFile(join(cache, compiled))
  const { mtimeMs } = await stat(join(cache, compiled))
  good(build({ PUBLIC_AVISO: 'um' }))
  assert.equal((await stat(join(cache, compiled))).mtimeMs, mtimeMs, 'um build sem mudanças compilou o TypeScript de novo')
  const wrongBytes = Buffer.from(right)
  wrongBytes.fill(7, 5000, 9000)
  for (const bytes of [wrongBytes, right.subarray(0, 1000), Buffer.alloc(0)]) {
    await writeFile(join(cache, compiled), bytes)
    await writeFile(join(cache, 'typescript-0000000000000000-v1.0.0-x64.bin'), 'antigo')
    good(build({ PUBLIC_AVISO: 'um' }))
    assert.deepEqual(await kept(), [compiled])
    assert.ok((await stat(join(cache, compiled))).size > 1_000_000)
    assert.notDeepEqual(await readFile(join(cache, compiled)), bytes)
  }

  await put('src/pages/b.server.tsx', "import {h} from '@tessurix/runtime'\nexport const prerender=true\nexport default ()=><main>outra</main>")
  good(build({ PUBLIC_AVISO: 'um' }))
  const next = await times()
  assert.equal(Object.keys(next).filter((name) => next[name] !== before[name]).length, 1, 'uma página mudou e outros pacotes foram refeitos')
  assert.deepEqual(JSON.parse((await files(await release()))['/.tessurix/externals.json']).sort(), ['fora', 'sharp'])
  await same('uma página', { PUBLIC_AVISO: 'um' })
  await same('uma variável pública', { PUBLIC_AVISO: 'dois' })
  await put('src/lib/conta.ts', 'export const soma = (n: number) => n + 2')
  await same('um módulo da ilha')
  await put('src/estilo/_base.scss', '.caixa{color:red}.nova{color:green}')
  await same('um arquivo que o Sass importa')
  await put('src/lib/textos.ts', "export const titulo = 'arquivo'")
  await same('um arquivo no lugar de uma pasta')
  assert.ok(Object.values(await files(await release())).some((text) => text.includes('<h1>arquivo</h1>')))
  // The two islands share a module with a state now, so the file of the first one changes too.
  await put('src/pages/um.client.tsx', island('Um', 'um').replace('const valor', "import {visitas} from '../lib/estado.js'\nvisitas.set('um',1)\nconst valor"))
  await same('um estado em uma ilha')
  await put('src/pages/dois.client.tsx', island('Dois', 'dois').replace('const valor', "import {visitas} from '../lib/estado.js'\nvisitas.set('dois',1)\nconst valor"))
  await put('src/pages/b.server.tsx', "import {h} from '@tessurix/runtime'\nimport Dois from './dois.client.js'\nexport default ()=><main><Dois/></main>")
  await same('outra ilha com o mesmo estado')
  const many = Object.keys(await times()).length
  await rm(join(app.app, 'src/pages/b.server.tsx'))
  await rm(join(app.app, 'src/pages/dois.client.tsx'))
  await same('uma página a menos')
  assert.ok(Object.keys(await times()).length < many, 'o pacote da página apagada continua guardado')
  // Only Linux x64 has the compiled code that Vercel runs. The second build has to know it from what was kept.
  if (process.platform !== 'linux' || process.arch !== 'x64') {
    for (const time of ['primeiro', 'segundo']) {
      const refused = build({}, '--vercel')
      assert.notEqual(refused.status, 0, time)
      assert.match(refused.stderr, /Linux x64, como o da Vercel: (sharp, nativo|nativo, sharp)/, time)
    }
    for (const name of ['foto', 'fora']) await rm(join(app.app, 'src/pages/api/' + name + '.server.ts'))
  }
  const vercel = build({}, '--vercel')
  good(vercel)
  assert.ok(existsSync(join(app.app, 'node_modules/.cache/tessurix/vercel')))
  good(build({ VERCEL: '1' }, '--vercel'))
  assert.ok(existsSync(join(app.app, '.vercel/cache/tessurix/vercel')))

  // The build waits for after(), and not for what a page left open.
  await put('src/pages/c.server.tsx', `import {after,h} from '@tessurix/runtime'
import {appendFile} from 'node:fs/promises'
import {createServer} from 'node:net'
export const prerender=true
export default async ()=>{
  createServer().listen(0)
  await appendFile(process.env.MARCA!,'pagina ')
  after(async()=>{await new Promise((ok)=>setTimeout(ok,600));await appendFile(process.env.MARCA!,'depois ')})
  return <main>c</main>
}`)
  const mark = join(app.root, 'marca.txt')
  good(build({ MARCA: mark }))
  assert.match(await readFile(mark, 'utf8'), /pagina .*depois /)

  // An error in the types stops the build, before any page runs. The current build stays.
  await rm(mark)
  const now = await release()
  await put('src/lib/conta.ts', "export const soma = (n: number): number => n + 'x'")
  const wrong = build({ MARCA: mark })
  assert.notEqual(wrong.status, 0)
  assert.match(wrong.stdout + wrong.stderr, /src\/lib\/conta\.ts\(1,\d+\): error TS2322/)
  assert.ok(!existsSync(mark), 'uma página rodou com um erro de tipo')
  assert.equal(await release(), now)
  assert.notEqual(build({ MARCA: mark }).status, 0, 'o erro de tipo sumiu no segundo build')
  await put('src/lib/conta.ts', 'export const soma = (n: number) => n + 1')

  // Two pages with an error: both are told, one time each.
  for (const name of ['x', 'y']) await put('src/pages/' + name + '.server.tsx', `import {h} from '@tessurix/runtime'\n// @ts-ignore\nimport {nada} from '../lib/falta-${name}.js'\nexport default ()=><main>{nada}</main>`)
  const broken = build({ MARCA: mark })
  assert.notEqual(broken.status, 0)
  for (const name of ['x', 'y']) assert.equal(broken.stderr.split('\n').filter((line) => /^\S+ \[ERROR\]/.test(line) && line.includes('falta-' + name)).length, 1, broken.stderr)
  for (const name of ['x', 'y']) await rm(join(app.app, 'src/pages/' + name + '.server.tsx'))
  good(build({ MARCA: mark }))
  assert.deepEqual((await readdir(root)).filter((name) => name.startsWith('types')), [])
  console.log('Build cache passed')
} finally {
  await app.remove()
}
