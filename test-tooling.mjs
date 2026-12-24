// tessurix test and _instrumentation.server.ts in an installed app.
import assert from 'node:assert/strict'
import { readdir, readFile, rm } from 'node:fs/promises'
import { join } from 'node:path'
import { spawnSync } from 'node:child_process'
import { installedApp } from './tools/installed-app.mjs'

const { app, cli, put, build, serve, remove } = await installedApp('ferramentas', {
  // For AsyncLocalStorage, in the simulator. The tests of the app do not need it.
  '@types/node': JSON.parse(await readFile('package.json', 'utf8')).devDependencies['@types/node'],
})
const run = (...args) => {
  const env = { ...process.env }
  // Set by node --test, and it changes how a nested runner reports.
  delete env.NODE_TEST_CONTEXT
  const result = spawnSync(process.execPath, [cli, 'test', ...args], { cwd: app, env, encoding: 'utf8', windowsHide: true })
  return { status: result.status, text: result.stdout + result.stderr }
}
assert.equal(run().status, 0, 'a project without tests passes')

await put('src/preco.ts', `export const preco = (n: number) => 'R$ ' + n.toFixed(2).replace('.', ',')\n`)
await put('src/preco.test.ts', `import { assert, test } from '@tessurix/runtime/testing'
import { preco } from './preco.js'
test('preço', () => assert.equal(preco(2.5), 'R$ 2,50'))
test('ambiente', () => assert.equal(process.env.SEGREDO, 'do arquivo'))
`)
await put('.env', 'SEGREDO=do arquivo\n')
await put('src/cartao.module.css', '.caixa { padding: 1px }')
await put('src/cartao.tsx', `import { h, Fragment, signal } from '@tessurix/runtime'
import { Button } from '@tessurix/ui/button'
import estilos from './cartao.module.css'
export function Cartao({ nome }: { nome: string }) {
  const n = signal(3)
  return <><p class={estilos.caixa}>Olá, {nome}</p><Button onClick={() => n.set(0)}>{n.bind(String)}</Button></>
}
export async function Lento() {
  await Promise.resolve()
  return <b>pronto</b>
}
`)
await put('src/pages/cartao.test.tsx', `import { h } from '@tessurix/runtime'
import { assert, renderToString, test } from '@tessurix/runtime/testing'
import { Cartao, Lento } from '../cartao.js'
import Home from './index.js'
test('componente', async () => {
  const html = await renderToString(<Cartao nome="<Ana>" />)
  assert.match(html, /Olá, &lt;Ana&gt;/)
  assert.match(html, /<button[^>]*>3<\\/button>/)
})
test('assíncrono e página', async () => {
  assert.equal(await renderToString(<Lento />), '<b>pronto</b>')
  assert.match(await renderToString(<Home />), /Meu projeto/)
})
`)
const good = run()
assert.equal(good.status, 0, good.text)
assert.match(good.text, /pass 4/)
const one = run('preco')
assert.match(one.text, /pass 2/)
assert.equal(run('nao-existe').status, 1)
await put('src/preco.test.ts', `import { assert, test } from '@tessurix/runtime/testing'
import { preco } from './preco.js'
test('errado', () => {
  assert.equal(preco(1), 'x')
})
`)
const bad = run('preco')
assert.equal(bad.status, 1)
assert.match(bad.text, /preco\.test\.ts:4/, 'the stack names the source file')
assert.deepEqual((await readdir(join(app, '.tessurix-releases'))).filter((name) => name.startsWith('test-')), [])
await rm(join(app, 'src/preco.test.ts'))

// The part of @opentelemetry/api that the server uses, with the behaviour of its SDK.
await put('src/otel.server.ts', `import { AsyncLocalStorage } from 'node:async_hooks'
type Context = { trace?: string; id?: string }
const active = new AsyncLocalStorage<Context>()
export const prontos: Record<string, unknown>[] = []
let n = 0
function criar(nome: string, tipo: number, pai: Context) {
  const dados = { nome, tipo, trace: pai.trace ?? 'novo' + ++n, id: 'span' + ++n, pai: pai.id, status: {}, atributos: {}, eventos: 0 }
  return {
    dados,
    updateName(nome: string) { dados.nome = nome },
    setAttributes(atributos: object) { Object.assign(dados.atributos, atributos) },
    setStatus(status: object) { dados.status = status },
    recordException(_: Error | string) { dados.eventos++ },
    end() { prontos.push(dados) },
  }
}
type Span = ReturnType<typeof criar>
export const context = { active: () => active.getStore() ?? {} }
export const propagation = {
  extract(pai: Context, headers: Record<string, string>) {
    const [, trace, id] = headers.traceparent?.split('-') ?? []
    return trace && id ? { trace, id } : pai
  },
}
export const trace = {
  getTracer: (_: string, versao?: string) => ({
    startSpan: (nome: string) => criar(nome, 0, context.active()),
    startActiveSpan<T>(nome: string, { kind }: { kind: number }, pai: Context, run: (span: Span) => T): T {
      const span = criar(nome, kind, pai)
      return active.run({ trace: span.dados.trace, id: span.dados.id }, () => run(span))
    },
  }),
}
`)
await put('src/pages/_instrumentation.server.ts', `import { context, propagation, trace } from '../otel.server.js'
import type { RequestErrorHandler } from '@tessurix/runtime'
import { erros, estado } from '../registro.server.js'

export const tracing = { trace, context, propagation }
export async function register() {
  await Promise.resolve()
  estado.registrado = true
}
export const onRequestError: RequestErrorHandler = (error, { id, method, route }) => {
  erros.push({ id, method, route, mensagem: String(error) })
  throw Error('o coletor falhou')
}
`)
await put('src/registro.server.ts', `export const estado = { registrado: false }
export const erros: object[] = []
`)
await put('src/pages/api/registro.server.ts', `import { prontos } from '../../otel.server.js'
import { erros } from '../../registro.server.js'
export const GET = () => Response.json({ erros, spans: prontos })
`)
await put('src/pages/item/[id].server.tsx', `import { h } from '@tessurix/runtime'
import { trace } from '../../otel.server.js'
import { estado } from '../../registro.server.js'
const registrado = estado.registrado
export default async function Item({ params }: { params: { id: string } }) {
  if (!registrado) throw Error('register não rodou antes das páginas')
  await Promise.resolve()
  trace.getTracer('app').startSpan('consulta').end()
  if (params.id === '0') throw Error('banco fora')
  return <h1>Item {params.id}</h1>
}
`)
const result = build()
assert.equal(result.status, 0, result.stdout + result.stderr)
await serve('start', async (base) => {
  const traceId = 'a'.repeat(32)
  const parent = 'b'.repeat(16)
  assert.equal((await fetch(base + '/item/7', { headers: { traceparent: '00-' + traceId + '-' + parent + '-01' } })).status, 200)
  const failed = await fetch(base + '/item/0')
  assert.equal(failed.status, 500)
  assert.doesNotMatch(await failed.text(), /banco fora/)
  await fetch(base + '/_tessurix/live')
  assert.equal((await fetch(base + '/cartao.test')).status, 404, 'tests are not pages')
  const { spans, erros } = await (await fetch(base + '/api/registro')).json()
  const [first, second] = spans.filter((s) => s.nome === 'GET /item/:id')
  assert.equal(first.trace, traceId)
  assert.equal(first.pai, parent)
  assert.equal(first.tipo, 1)
  assert.equal(first.atributos['http.response.status_code'], 200)
  assert.equal(spans.find((s) => s.nome === 'consulta').pai, first.id, 'spans of the app are children')
  assert.equal(second.status.code, 2)
  assert.equal(second.eventos, 1)
  assert.equal(second.atributos['tessurix.request_id'], failed.headers.get('x-request-id'))
  assert(!spans.some((s) => s.nome.includes('live')))
  assert.deepEqual(erros, [{ id: failed.headers.get('x-request-id'), method: 'GET', route: '/item/:id', mensagem: 'Error: banco fora' }])
})
// Redis and OpenID Connect are installed only by the projects that use them.
const installed = await readdir(join(app, 'node_modules/.pnpm'))
for (const name of ['ioredis', 'openid-client', 'otpauth', '@vercel+functions', 'zod'])
  assert(!installed.some((folder) => folder.startsWith(name + '@')), name)
for (const [env, name] of [
  [{ TESSURIX_REDIS_URL: 'redis://127.0.0.1:1' }, /pnpm add ioredis/],
  [{ TESSURIX_ORIGIN: 'https://a.example', TESSURIX_SSO: '{"issuer":"https://b.example"}' }, /pnpm add openid-client/],
])
  await assert.rejects(serve('start', async () => {}, env), name)
await remove()
console.log('OK tooling: tessurix test, OpenTelemetry and onRequestError in an installed app')
