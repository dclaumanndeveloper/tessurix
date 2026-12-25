// @tessurix/runtime/server and the functions that renew stored content, in an app installed from the packages.
import assert from 'node:assert/strict'
import { mkdir, writeFile } from 'node:fs/promises'
import { dirname, join } from 'node:path'
import { setTimeout as sleep } from 'node:timers/promises'
import { installedApp } from './tools/installed-app.mjs'
import { AppResponse, RequestCookies, ResponseCookies } from './dist/server.js'

// Cookies, without a server.
{
  const headers = new Headers({ cookie: 'a=1; b=x%20y; quebrado=%E0%A4; a=2' })
  const jar = new RequestCookies(headers)
  assert.deepEqual([jar.get('a'), jar.get('b')?.value, jar.get('quebrado')?.value, jar.get('z'), jar.size], [{ name: 'a', value: '1' }, 'x y', '%E0%A4', undefined, 3])
  jar.set('c', 'ç;').set({ name: 'a', value: '9' })
  assert.deepEqual([jar.delete(['b', 'z']), jar.delete('z')], [true, false])
  assert.equal(headers.get('cookie'), 'a=9; quebrado=%25E0%25A4; c=%C3%A7%3B')
  assert.deepEqual([...jar.clear()], [])
  assert.equal(headers.has('cookie'), false)
  const answer = new ResponseCookies(new Headers())
  const expires = new Date('2030-01-02T03:04:05Z')
  answer.set('s', 'á', { httpOnly: true, secure: true, sameSite: 'lax', maxAge: 60, path: '/x', domain: 'site.example', priority: 'high', partitioned: true, expires })
  assert.deepEqual(answer.get('s'), { name: 's', value: 'á', path: '/x', domain: 'site.example', maxAge: 60, expires, httpOnly: true, secure: true, sameSite: 'lax', partitioned: true, priority: 'high' })
  assert.equal(answer.set('s', '2').set({ name: 't', value: '3' }).getAll().length, 2)
  assert.equal(answer.delete('s').get('s').expires.getTime(), 0)
  assert.throws(() => answer.set('a b', '1'), /Invalid cookie/)
  assert.throws(() => answer.set('a', '1', { path: '/;x' }), /Invalid cookie/)
  assert.deepEqual([AppResponse.redirect('https://a.example/').status, AppResponse.redirect('https://a.example/', { status: 308 }).status], [307, 308])
  assert.throws(() => AppResponse.redirect('/', 200), /Invalid status/)
  const json = AppResponse.json({ a: 1 }, { status: 201, headers: { 'x-a': 'b' } })
  json.cookies.set('k', 'v')
  assert.deepEqual([json.status, json.headers.get('content-type'), json.headers.get('x-a'), json.headers.getSetCookie(), await json.json()], [201, 'application/json', 'b', ['k=v; Path=/'], { a: 1 }])
}

const { app, build, serve, remove } = await installedApp('servidor', { '@tessurix/react': '', ...(process.env.TESSURIX_REDIS_URL && { ioredis: '^5' }) })
const files = {
  'src/pages/_middleware.server.ts': `
import { AppResponse, middleware } from '@tessurix/runtime/server'
export const matcher = ['/m/:path*']
export default middleware(async (request, event) => {
  const { pathname, searchParams } = request.address
  if (pathname === '/m/ir') return AppResponse.redirect(new URL('/lido?de=ir', request.url))
  if (pathname === '/m/fora') return AppResponse.redirect('https://fora.example/')
  if (pathname === '/m/json') {
    const answer = AppResponse.json({ negado: true }, { status: 401 })
    answer.cookies.set('motivo', 'sem conta', { maxAge: 60 })
    return answer
  }
  if (pathname === '/m/troca') {
    const url = request.address.clone()
    url.pathname = '/lido'
    if (searchParams.has('nova')) url.search = '?de=nova'
    return AppResponse.rewrite(url, { headers: { 'x-troca': '1' } })
  }
  if (pathname === '/m/nada') return
  const headers = new Headers(request.headers)
  headers.set('x-conta', 'ana')
  headers.delete('x-remover')
  request.cookies.set('visto', 'antes')
  headers.set('cookie', request.cookies.toString())
  const answer = AppResponse.next({ request: { headers } })
  answer.cookies.set('sessao', 'nova', { httpOnly: true })
  answer.headers.set('x-resposta', 'sim')
  event.waitUntil(Promise.resolve().then(() => console.log('depois')))
  return answer
})
`,
  'src/pages/m/[...resto].server.tsx': `
import { h, headers, cookies } from '@tessurix/runtime'
export default function Page() {
  return <p>{[headers().get('x-conta'), headers().get('x-remover'), cookies().get('visto'), cookies().get('sessao'), cookies().get('velho')].map(String).join('|')}</p>
}`,
  'src/pages/lido.server.tsx': `
import { h, type ServerProps } from '@tessurix/runtime'
export default function Page({ query }: ServerProps) { return <p>lido:{query.toString()}</p> }`,
  'src/lib/dados.server.ts': `
import { cache, revalidateTag, updateTag } from '@tessurix/runtime'
const count: Record<string, number> = ((globalThis as { contas?: Record<string, number> }).contas ??= {})
export const conta = cache(async (nome: string) => (count[nome] = (count[nome] ?? Math.floor(Math.random() * 1e6)) + 1), { key: 'conta', tags: (nome) => ['conta:' + nome] })
export function esquecer(nome: string) { void revalidateTag('conta:' + nome) }
export const trocar = (nome: string) => updateTag('conta:' + nome)
`,
  'src/pages/blog/[slug].server.tsx': `
import { h, type ServerProps } from '@tessurix/runtime'
import { conta } from '../../lib/dados.server.js'
export const revalidate = 3600
export const generateStaticParams = () => [{ slug: 'um' }, { slug: 'dois' }]
export default async function Page({ params }: ServerProps<{ slug: string }>) { return <p>{params.slug}={await conta('blog')}/{await conta(params.slug)}</p> }`,
  'src/pages/fixa.server.tsx': `
import { h } from '@tessurix/runtime'
import { conta } from '../lib/dados.server.js'
export const prerender = true
export default async function Page() { return <p>fixa={await conta('fixa')}</p> }`,
  'src/pages/viva.server.tsx': `
import { h, connection } from '@tessurix/runtime'
import { conta } from '../lib/dados.server.js'
export default async function Page() { await connection(); return <p>viva={await conta('viva')}</p> }`,
  'src/pages/api/renovar.server.ts': `
import { revalidatePath, revalidateTag } from '@tessurix/runtime'
import { handler, AppResponse } from '@tessurix/runtime/server'
import { conta, esquecer, trocar } from '../../lib/dados.server.js'
export const POST = handler(async (request) => {
  const { searchParams: q } = request.address
  if (q.has('path')) revalidatePath(q.get('path')!, (q.get('type') ?? undefined) as 'page' | undefined)
  if (q.has('tag')) revalidateTag(q.get('tag')!, q.get('profile') ?? undefined)
  if (q.has('esquecer')) esquecer(q.get('esquecer')!)
  let agora
  if (q.has('trocar')) { await trocar(q.get('trocar')!); agora = await conta(q.get('trocar')!) }
  const answer = AppResponse.json({ agora, eu: request.cookies.get('eu')?.value })
  answer.cookies.set('ok', '1')
  return answer
})
export const GET = () => Response.redirect(new URL('/lido', 'http://' + 'x'), 302)`,
  'src/pages/api/acoes.server.ts': `
import { actionHandler, refresh, revalidatePath, updateTag } from '@tessurix/react/actions-server'
import { redirect, updateTag as direto } from '@tessurix/runtime'
import { conta } from '../../lib/dados.server.js'
const acoes = {
  nada: async () => 'nada',
  de_novo: async () => refresh(),
  trocar: async () => updateTag('conta:fixa'),
  // Without await, from the runtime.
  direto: async () => { void direto('conta:fixa') },
  caminho: async () => revalidatePath('/blog/[slug]', 'page'),
  sair: async () => { void direto('conta:fixa'); redirect('/fixa') },
  ler: () => conta('fixa'),
}
export const POST = actionHandler(acoes, { authorize: () => true })`,
  'src/pages/api/volta.server.ts': `export const GET = (request: Request) => Response.redirect(new URL('/lido?a=1', request.url), 302)`,
}
for (const [path, text] of Object.entries(files)) {
  await mkdir(dirname(join(app, path)), { recursive: true })
  await writeFile(join(app, path), text)
}
const result = build()
assert.equal(result.status, 0, result.stdout + result.stderr)
const plain = (html) => /<p>(.*?)<\/p>/s.exec(html.split("</head>")[1])?.[1].replaceAll(/<!--.*?-->/g, "")

async function both(base, log) {
  const text = async (path, headers) => plain(await (await fetch(base + path, { headers })).text())
  const renew = async (search) => {
    const answer = await fetch(base + '/api/renovar?' + search, { method: 'POST', headers: { cookie: 'eu=ana' } })
    assert.equal(answer.status, 200, search)
    assert.deepEqual(answer.headers.getSetCookie(), ['ok=1; Path=/'])
    // Other processes may trust their copy for one second.
    if (process.env.TESSURIX_REDIS_URL) await sleep(1050)
    return answer.json()
  }
  const until = async (path, expected) => {
    for (let i = 0; i < 40; i++) {
      if ((await text(path)) === expected) return
      await sleep(25)
    }
    assert.equal(await text(path), expected)
  }

  // Middleware.
  const seen = await fetch(base + '/m/pagina', { headers: { cookie: 'velho=1', 'x-remover': 'x' } })
  assert.equal(plain(await seen.text()), 'ana|null|antes|nova|1')
  assert.deepEqual([seen.headers.get('x-resposta'), seen.headers.getSetCookie()], ['sim', ['sessao=nova; Path=/; HttpOnly']])
  assert.equal(await text('/m/nada', { 'x-remover': 'x' }), 'null|x|undefined|undefined|undefined')
  const moved = await fetch(base + '/m/ir', { redirect: 'manual' })
  assert.deepEqual([moved.status, moved.headers.get('location')], [307, '/lido?de=ir'])
  assert.equal((await fetch(base + '/m/fora', { redirect: 'manual' })).status, 500, 'another site needs redirectOrigins')
  const denied = await fetch(base + '/m/json')
  assert.deepEqual([denied.status, await denied.json(), denied.headers.getSetCookie()], [401, { negado: true }, ['motivo=sem%20conta; Path=/; Max-Age=60']])
  const swapped = await fetch(base + '/m/troca?q=1')
  assert.deepEqual([swapped.headers.get('x-troca'), plain(await swapped.text())], ['1', 'lido:q=1'])
  assert.equal(await text('/m/troca?q=1&nova'), 'lido:de=nova')
  const local = await fetch(base + '/api/volta', { redirect: 'manual' })
  assert.deepEqual([local.status, local.headers.get('location')], [302, '/lido?a=1'])
  for (let i = 0; i < 20 && !log().includes('depois'); i++) await sleep(25)
  assert.match(log(), /depois/)

  // Each process counts from a number of its own, so the ones of the build never come back.
  const start = await text('/blog/um')
  const [, blog, own] = /um=(\d+)\/(\d+)/.exec(start).map(Number)
  assert.equal(await text('/blog/um'), start)
  assert.deepEqual(await renew('path=/blog/um'), { eu: 'ana' })
  const next = await text('/blog/um')
  assert.notEqual(next, start, 'the path is made again with new data')
  assert.equal(await text('/blog/um'), next)
  // The address that nobody opened yet has only the file of the build.
  await renew('path=' + encodeURIComponent('/blog/[slug]') + '&type=page')
  const two = await text('/blog/dois')
  const again = await text('/blog/um')
  assert.notEqual(again, next)
  assert.equal(await text('/blog/dois'), two)
  await renew('path=' + encodeURIComponent('/(site)/blog') + '&type=layout')
  assert.notEqual(await text('/blog/dois'), two)
  const fixed = await text('/fixa')
  const alive = await text('/viva')
  assert.equal(await text('/viva'), alive)
  await renew('path=/viva')
  const awake = await text('/viva')
  assert.notEqual(awake, alive, 'the data of a page that is made on each request')
  assert.equal(await text('/viva'), awake)
  assert.equal(await text('/fixa'), fixed, 'other pages stay')
  await renew('path=/&type=layout')
  const all = await text('/fixa')
  assert.notEqual(all, fixed)
  // Tags, from a function that the handler calls.
  await renew('esquecer=fixa')
  const forgot = await text('/fixa')
  assert.notEqual(forgot, all)
  const { agora } = await renew('trocar=fixa')
  assert.equal(await text('/fixa'), 'fixa=' + agora)
  await renew('tag=conta:fixa&profile=max')
  await text('/fixa')
  await until('/fixa', 'fixa=' + (agora + 1))
  assert(blog > 0 && own > 0)
  // Actions.
  const act = async (name) => {
    const body = new FormData()
    body.append('call', JSON.stringify({ name, args: [] }))
    const answer = await (await fetch(base + '/api/acoes', { method: 'POST', body, headers: { 'x-tessurix-action': '1' } })).json()
    if (process.env.TESSURIX_REDIS_URL) await sleep(1050)
    return answer
  }
  assert.deepEqual(await act('nada'), { value: 'nada', refresh: false })
  const before = await text('/fixa')
  assert.deepEqual(await act('de_novo'), { refresh: true })
  assert.equal(await text('/fixa'), before)
  let last = before
  for (const name of ['trocar', 'direto', 'sair']) {
    const answer = await act(name)
    assert.deepEqual(answer, name === 'sair' ? { redirect: '/fixa', replace: false } : { refresh: true }, name)
    const next = await text('/fixa')
    assert.notEqual(next, last, name)
    last = next
  }
  const article = await text('/blog/um')
  await act('caminho')
  assert.notEqual(await text('/blog/um'), article)
  assert.equal((await fetch(base + '/api/renovar?path=/x&type=outro', { method: 'POST' })).status, 500)
}
await serve('start', both)
// A tag renewed before the first visit.
await serve('start', async (base) => {
  await fetch(base + '/api/renovar?tag=conta:blog', { method: 'POST' })
  const first = plain(await (await fetch(base + '/blog/dois')).text())
  await fetch(base + '/api/renovar?tag=conta:blog', { method: 'POST' })
  assert.notEqual(plain(await (await fetch(base + '/blog/dois')).text()), first)
})
await remove()
console.log('OK server API: requests, answers, cookies, middleware, revalidatePath and tags')
