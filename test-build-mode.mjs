// tessurix build --build-mode: compiling runs no page, the pages come later, and the site already answers in between.
import assert from 'node:assert/strict'
import { existsSync } from 'node:fs'
import { readFile, rm, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { installedApp } from './tools/installed-app.mjs'

const { app, put, build, serve, remove } = await installedApp('duas-etapas', { '@types/node': '^24' })
const rt = (names) => `import { ${names} } from '@tessurix/runtime'\n`
// The database only answers after the first step.
const data = `import { existsSync, readFileSync } from 'node:fs'
const file = process.env.BANCO ?? ''
if (!existsSync(file)) throw Error('sem banco')
export const read = (): string => readFileSync(file, 'utf8')
`
const drawn = "<main id={String(performance.now())}>"
try {
  const file = join(app, 'banco.txt')
  await rm(join(app, 'src/pages/index.tsx'))
  await put('src/dados.server.ts', data)
  await put('src/pages/_routes.server.ts', "export const site = { origin: 'https://example.com', defaultLocale: 'pt-BR' }\nexport const prerender = 'auto'\nexport const accounts = false\n")
  await put('src/pages/index.server.tsx', rt('h') + `import { read } from '../dados.server.js'\nexport const prerender = true\nexport default () => ${drawn}{read()}</main>\n`)
  await put('src/pages/conta.server.tsx', rt('h, cookies') + "export default () => <main>{cookies().get('nome') ?? 'ninguém'}</main>\n")
  await put('src/pages/auto.server.tsx', rt('h') + `import { read } from '../dados.server.js'\nexport default () => <main>auto {read()}</main>\n`)
  await put('src/pages/hora.server.tsx', rt('h') + `import { read } from '../dados.server.js'\nexport const revalidate = 3600\nexport default () => ${drawn}{read()}</main>\n`)
  await put('src/pages/item/[id].server.tsx', rt('h, type ServerProps') + `import { read } from '../../dados.server.js'
export const dynamicParams = false
export const generateStaticParams = () => read().split(' ').map((id) => ({ id }))
export default ({ params }: ServerProps) => ${drawn}{params.id}</main>\n`)
  await put('src/pages/clique.tsx', rt('h') + 'export default () => <main>clique</main>\n')
  await put('src/pages/api/lista.server.ts', `import { read } from '../../dados.server.js'\nexport const prerender = true\nexport const GET = () => Response.json(read().split(' '))\n`)
  const env = { BANCO: file }

  assert.match(build(env, '--build-mode', 'generate').stderr, /--build-mode compile/)
  assert.match(build(env, '--build-mode', 'compile', '--export', 'fora').stderr, /--export com --build-mode generate/)
  assert.match(build(env, '--build-mode', 'outro').stderr, /compile e generate/)
  const first = build(env, '--build-mode', 'compile')
  assert.equal(first.status, 0, first.stdout + first.stderr)

  await writeFile(file, 'um dois')
  const visit = async (base, path) => {
    const answer = await fetch(base + path)
    return [answer.status, await answer.text()]
  }
  const main = ([status, html]) => [status, /<main[^>]*>(.*?)<\/main>/s.exec(html)?.[1].replaceAll('<!--sep-->', '')]
  const right = async (base) => {
    assert.deepEqual(main(await visit(base, '/')), [200, 'um dois'])
    assert.deepEqual(main(await visit(base, '/auto')), [200, 'auto um dois'])
    assert.deepEqual(main(await visit(base, '/conta')), [200, 'ninguém'])
    assert.deepEqual(main(await visit(base, '/clique')), [200, 'clique'])
    assert.deepEqual(main(await visit(base, '/item/um')), [200, 'um'])
    assert.equal((await visit(base, '/item/tres'))[0], 404)
    assert.deepEqual(await visit(base, '/api/lista'), [200, '["um","dois"]'])
    // One drawing for everyone.
    for (const path of ['/', '/hora', '/item/dois']) assert.deepEqual(await visit(base, path), await visit(base, path), path)
  }
  await serve('start', right, env)

  const second = build(env, '--experimental-build-mode', 'generate', '--standalone', 'pronto')
  assert.equal(second.status, 0, second.stdout + second.stderr)
  assert.match(second.stdout, /○ \/item\/\[id\] {2}\(2 endereços\)/)
  assert.match(second.stdout, /○ \/auto/)
  assert.match(second.stdout, /ƒ \/conta/)
  assert(existsSync(join(app, 'pronto/server.mjs')))
  // The pages are ready, so they keep what the database said.
  await writeFile(file, 'outro')
  await serve('start', async (base) => {
    await right(base)
    assert.deepEqual(main(await visit(base, '/hora')), [200, 'um dois'])
  }, env)

  // Again, from the same compiled code.
  const third = build(env, '--build-mode', 'generate')
  assert.equal(third.status, 0, third.stdout + third.stderr)
  await serve('start', async (base) => assert.deepEqual(main(await visit(base, '/item/outro')), [200, 'outro']), env)

  // A step that fails leaves the site as it was.
  const { id } = JSON.parse(await readFile(join(app, '.tessurix-releases/current.json'), 'utf8'))
  await rm(file)
  assert.notEqual(build(env, '--build-mode', 'generate').status, 0)
  assert.equal(JSON.parse(await readFile(join(app, '.tessurix-releases/current.json'), 'utf8')).id, id)

  // With cacheComponents, a part of the page is of each visitor.
  await writeFile(file, 'um dois')
  await rm(join(app, 'src/pages/hora.server.tsx'))
  await put('src/pages/_routes.server.ts', "export const site = { origin: 'https://example.com', defaultLocale: 'pt-BR' }\nexport const cacheComponents = true\nexport const accounts = false\n")
  await put('src/pages/item/[id].server.tsx', rt('cookies, Defer, h, type ServerProps') + `import { read } from '../../dados.server.js'
export const dynamicParams = false
export const generateStaticParams = () => read().split(' ').map((id) => ({ id }))
const Nome = () => <b>{cookies().get('nome') ?? 'ninguém'}</b>
export default ({ params }: ServerProps) => <main>{params.id} <Defer fallback={<i>espere</i>}>{() => <Nome/>}</Defer></main>\n`)
  const parts = build({}, '--build-mode', 'compile')
  assert.equal(parts.status, 0, parts.stdout + parts.stderr)
  const people = async (base) => {
    for (const name of ['ana', 'bia']) {
      const answer = await fetch(base + '/item/um', { headers: { cookie: 'nome=' + name } })
      assert.equal(answer.status, 200)
      assert.match(await answer.text(), new RegExp('<b>' + name + '</b>'))
    }
    assert.equal((await fetch(base + '/item/tres')).status, 404)
  }
  await serve('start', people, env)
  const whole = build(env, '--build-mode', 'generate')
  assert.equal(whole.status, 0, whole.stdout + whole.stderr)
  assert.match(whole.stdout, /◐ \/item/)
  await serve('start', people, env)
} finally {
  await remove()
}
console.log('OK build modes: compile, first visits, generate, again and a failure')
