// The pages share one zod in the server, and the next start finds the code already compiled.
import assert from 'node:assert/strict'
import { existsSync } from 'node:fs'
import { chmod, readdir, readFile, rm, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { installedApp } from './tools/installed-app.mjs'

const { app, put, build, serve, remove } = await installedApp('one-zod', { zod: '4.1.12' })
const releases = join(app, '.tessurix-releases')
const current = async () => join(releases, JSON.parse(await readFile(join(releases, 'current.json'), 'utf8')).id, '.tessurix')
const good = (result) => assert.equal(result.status, 0, result.stdout + result.stderr)
try {
  await put('src/lib/esquemas.ts', "import * as z from 'zod'\nexport const Pessoa = z.object({ nome: z.string().min(3, 'Nome curto'), idade: z.coerce.number().int() })")
  const page = (from, extra) => `import { h } from '@tessurix/runtime'
import { ${from === 'zod/mini' ? 'string, minLength' : 'z'} } from '${from}'
import { Pessoa } from '../lib/esquemas.js'
const erro = Pessoa.safeParse({ nome: 'A', idade: '7' })
const certo = Pessoa.parse({ nome: 'Ana', idade: '7' })
export default () => <main>{erro.success ? '' : erro.error.issues[0]!.message}|{certo.idade}|{${extra}}</main>`
  await put('src/pages/um.server.tsx', page('zod', "z.email().safeParse('x').error!.issues[0]!.message"))
  await put('src/pages/dois.server.tsx', page('zod/v4', "String(z.instanceof(Date).safeParse(new Date(0)).success)"))
  await put('src/pages/tres.server.tsx', page('zod/mini', "String(string().check(minLength(2)).safeParse('a').success)"))
  await put('src/pages/api/oi.server.ts', "import { z } from 'zod'\nexport async function POST(request: Request) {\n  const lido = z.object({ n: z.number() }).safeParse(await request.json())\n  return Response.json({ ok: lido.success, erro: lido.error instanceof z.ZodError })\n}")
  good(build())

  const files = async () => {
    const dir = await current()
    const list = (await readdir(dir)).filter((name) => name.endsWith('.mjs'))
    return Object.fromEntries(await Promise.all(list.map(async (name) => [name, await readFile(join(dir, name), 'utf8')])))
  }
  // The text of the English messages is in one file, and no name of the build is left without its final one.
  const holds = (code) => code.includes('Invalid input: expected ')
  const first = await files()
  const [whole, ...others] = Object.keys(first).filter((name) => holds(first[name]))
  assert.deepEqual(others, [], 'more than one file has zod')
  assert.match(whole, /^shared-[0-9a-f]{24}\.mjs$/)
  const listed = JSON.parse(await readFile(join(await current(), 'shared.json'), 'utf8'))
  for (const [name, code] of Object.entries(first)) {
    if (name.startsWith('shared-')) assert.ok(listed.includes(name), name + ' is not in the list')
    for (const [, asked] of code.matchAll(/["']\.\/(shared-[\w-]+\.mjs)["']/g)) assert.ok(first[asked], name + ' asks for ' + asked)
  }

  const check = async (url) => {
    const text = async (path) => /<main[^>]*>([\s\S]*?)<\/main>/.exec(await (await fetch(url + path)).text())[1].replaceAll(/<!--.*?-->/g, '')
    assert.deepEqual(await Promise.all(['/um', '/dois', '/tres'].map(text)), ['Nome curto|7|Invalid email address', 'Nome curto|7|true', 'Nome curto|7|false'])
    const post = async (body) => (await fetch(url + '/api/oi', { method: 'POST', headers: { 'content-type': 'application/json', origin: url }, body })).json()
    assert.deepEqual(await post('{"n":1}'), { ok: true, erro: false })
    assert.deepEqual(await post('{"n":"1"}'), { ok: false, erro: true })
  }
  // The build leaves the code compiled, and the server also starts without it or without permission to keep it.
  const compiled = join(await current(), 'compiled')
  assert.ok((await readdir(compiled, { recursive: true })).length > 5)
  await serve('start', check)
  await rm(compiled, { recursive: true })
  await writeFile(compiled, '')
  await chmod(compiled, 0o444)
  await serve('start', check)
  await rm(compiled, { force: true })
  await serve('start', check)

  // Everything from the cache, and then only one page.
  good(build())
  assert.deepEqual(await files(), first)
  await put('src/pages/quatro.server.tsx', page('zod', "'novo'"))
  good(build())
  assert.equal(Object.values(await files()).filter(holds).length, 1)
  await serve('start', check)

  good(build({}, '--standalone', 'pronto'))
  assert.ok(existsSync(join(app, 'pronto/.tessurix', whole)))
  good(build({}, '--vercel'))
  const output = join(app, '.vercel/output/functions/tessurix.func/.tessurix')
  assert.ok(existsSync(join(output, whole)))
  assert.ok(!existsSync(join(output, 'compiled')))
  await serve('dev', check, {})
  console.log('One zod passed')
} finally {
  await remove()
}
