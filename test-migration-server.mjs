// tessurix migrate-next --write: "use cache", next/cache, middleware, next/server and next/headers.
import assert from 'node:assert/strict'
import { mkdir, readFile, rm, writeFile } from 'node:fs/promises'
import { dirname, join } from 'node:path'
import { spawnSync } from 'node:child_process'
import { installedApp, launchBrowser } from './tools/installed-app.mjs'

const { app, root, cli, build, serve } = await installedApp('migracao-servidor', { '@tessurix/react': '', react: '^19', 'react-dom': '^19', '@types/react': '^19', '@types/react-dom': '^19' })
const files = {
  'package.json': JSON.stringify({ dependencies: { next: 'latest', react: '^19' } }),
  'tsconfig.json': '{ "compilerOptions": { "paths": { "@/*": ["./*"] } } }',
  'next.config.ts': `export default { cacheComponents: true, cacheLife: { blog: { stale: 60, revalidate: 60 * 15, expire: 86400 }, curta: { expire: 3600 } } }`,
  'proxy.ts': `import { NextResponse } from 'next/server'
import type { NextFetchEvent, NextRequest } from 'next/server'
import { anotar } from './lib/registro'

export async function proxy(request: NextRequest, event: NextFetchEvent) {
  const { pathname } = request.nextUrl
  event.waitUntil(anotar(pathname))
  if (pathname.startsWith('/painel') && !request.cookies.get('sessao')?.value) {
    const url = request.nextUrl.clone()
    url.pathname = '/entrar'
    url.searchParams.set('de', pathname)
    return NextResponse.redirect(url)
  }
  if (pathname === '/velha') return NextResponse.rewrite(new URL('/entrar?de=velha', request.url))
  const headers = new Headers(request.headers)
  headers.set('x-caminho', pathname)
  const response = NextResponse.next({ request: { headers } })
  response.cookies.set('visita', '1', { path: '/', maxAge: 60 })
  return response
}

export const config = {
  matcher: ['/((?!api|_next).*)'],
}
`,
  'lib/registro.ts': `export const vistos: string[] = ((globalThis as { vistos?: string[] }).vistos ??= [])
export async function anotar(path: string) { vistos.push(path) }`,
  'lib/dados.ts': `import { cacheLife, cacheTag, unstable_cache } from 'next/cache'
const vezes: Record<string, number> = ((globalThis as { vezes?: Record<string, number> }).vezes ??= {})
const contar = (nome: string) => (vezes[nome] = (vezes[nome] ?? Math.floor(Math.random() * 1e6)) + 1)
export async function produto(id: string): Promise<{ id: string; vez: number }> {
  'use cache'
  cacheLife('blog')
  cacheTag('produtos', \`produto-\${id}\`)
  return { id, vez: contar('produto' + id) }
}
export const total = async () => {
  'use cache: remote'
  cacheTag('produtos')
  cacheLife({ stale: 30, revalidate: 60, expire: 3600 })
  return contar('total')
}
export async function primeiro<T extends string>(lista: T[]): Promise<T | undefined> {
  'use cache'
  return lista[0]
}
export const antiga = unstable_cache(async (id: string) => contar('antiga' + id), ['antiga'], { revalidate: 3600, tags: ['antiga'] })
export const doUsuario = (id: string) => unstable_cache(async () => id + contar('usuario' + id), ['usuario', id], { tags: ['usuario-' + id], revalidate: false })()
`,
  'lib/arquivo.ts': `'use cache'
import { cacheLife } from 'next/cache'
export async function soma(a: number, b: number) {
  cacheLife('days')
  return a + b
}
const dobro = async (a: number) => a * 2
export { dobro, triplo as tres }
async function triplo(a: number) { return a * 3 }
`,
  'app/layout.tsx': `export default function Layout({ children }: { children: React.ReactNode }) { return <html lang="pt-BR"><body>{children}</body></html> }`,
  'app/page.tsx': `import { Suspense } from 'react'
import { cookies, headers } from 'next/headers'
import { antiga, doUsuario, primeiro, produto, total } from '@/lib/dados'
import { dobro, soma, tres } from '@/lib/arquivo'
async function Moldura({ children, titulo }: { children: React.ReactNode; titulo: string }) {
  'use cache'
  return <section title={titulo}>{children}</section>
}
async function Quem() {
  const jar = await cookies()
  const visita = jar.get('visita')?.value
  const objeto = (await cookies()).get('visita')
  return <b>{visita}|{objeto?.name}={objeto?.value}|{(await headers()).get('x-caminho')}|{String(jar.has('nada'))}</b>
}
export default async function Page() {
  const fator = 3
  async function vezes(numero: number) {
    'use cache'
    return numero * fator
  }
  const { vez } = await produto('1')
  return (
    <main>
      <p>{vez}/{await total()}/{await antiga('a')}/{await doUsuario('u')}</p>
      <i>{await soma(1, 2)} {await dobro(4)} {await tres(2)} {await vezes(5)} {await primeiro(['z', 'y'])}</i>
      <Moldura titulo="caixa"><Suspense fallback={null}><Quem /></Suspense></Moldura>
    </main>
  )
}
`,
  'app/post/[slug]/page.tsx': `import type { Metadata } from 'next'
import { cacheTag } from 'next/cache'
import { produto } from '@/lib/dados'
type Props = { params: Promise<{ slug: string }> }
export const generateStaticParams = () => [{ slug: 'um' }]
export async function generateMetadata({ params }: Props): Promise<Metadata> {
  'use cache'
  return { title: 'Post ' + (await params).slug }
}
export default async function Page({ params }: Props) {
  'use cache'
  const { slug } = await params
  cacheTag('post-' + slug)
  return <p>{slug}:{(await produto(slug)).vez}</p>
}
`,
  'lib/acoes.ts': `'use server'
import { revalidatePath, updateTag } from 'next/cache'
import { redirect } from 'next/navigation'
import { vistos } from './registro'
export async function limpar(_form: FormData) { vistos.length = 0; updateTag('nada'); revalidatePath('/mural') }
export async function remover(texto: string) { vistos.splice(vistos.indexOf(texto), 1); revalidatePath('/mural'); if (texto === 'ir') redirect('/entrar') }`,
  'components/remover.tsx': `import { remover } from '@/lib/acoes'
export function Remover({ texto }: { texto: string }) {
  const agora = remover.bind(null, texto)
  return <form action={agora}><button type="submit">remover {texto}</button></form>
}`,
  'app/mural/[sala]/page.tsx': `import { revalidatePath } from 'next/cache'
import { cookies } from 'next/headers'
import { connection } from 'next/server'
import { limpar } from '@/lib/acoes'
import { vistos } from '@/lib/registro'
import { Remover } from '@/components/remover'
export default async function Page({ params }: { params: Promise<{ sala: string }> }) {
  await connection()
  const { sala } = await params
  const dono = { id: 7, nome: 'ana', senha: 'segredo' }
  async function criar(form: FormData) {
    'use server'
    const quem = (await cookies()).get('quem')?.value
    vistos.push([sala, dono.id, dono.nome.toUpperCase(), quem, form.get('texto')].join('-'))
    revalidatePath('/mural/[sala]', 'page')
  }
  return <main><h1>{sala}</h1><ul>{vistos.map((texto) => <li key={texto}>{texto}<Remover texto={texto} /></li>)}</ul>
    <form action={criar} className="nova"><input name="texto" /><button>criar</button><button formAction={limpar}>limpar</button></form>
    <form action={async () => { 'use server'; vistos.push('direto') }}><button>direto</button></form></main>
}`,
  'components/botoes.tsx': `'use client'
import { useState } from 'react'
type Props = { quando: Date; tirar: () => Promise<void>; marcar: (nota: string) => Promise<string>; acoes: { remover: (texto: string) => Promise<void> }; direto: (form: FormData) => Promise<void> }
export function Botoes({ quando, tirar, marcar, acoes, direto }: Props) {
  const [nota, setNota] = useState('')
  return <div><button id="tirar" onClick={() => tirar()}>tirar</button><button id="marcar" onClick={async () => setNota(await marcar('n1'))}>marcar</button>
    <button id="outro" onClick={() => acoes.remover('sulz')}>outro</button><form action={direto}><input name="v" defaultValue="z" /><button id="direto">direto</button></form><output>{quando.getUTCFullYear()}{nota}</output></div>
}`,
  'components/ultimo.tsx': `'use client'
import { use } from 'react'
export function Ultimo({ dado }: { dado: Promise<{ texto: string }> }) { return <em id="ultimo">{use(dado).texto}</em> }`,
  'components/ficha.tsx': `import { Contador } from './contador'
export async function Ficha({ nome }: { nome: string }) { return <section className="ficha"><b>{nome}</b><Contador /></section> }`,
  'components/contador.tsx': `'use client'
import { useState } from 'react'
export function Contador() { const [n, setN] = useState(0); return <button className="contador" onClick={() => setN(n + 1)}>{n}</button> }`,
  'lib/fichas.tsx': `'use server'
import { Ficha } from '@/components/ficha'
export async function buscar(nome: string) { return <Ficha nome={nome} /> }
export async function conversar(antes: { id: number; ui: React.ReactNode }[], form: FormData) { return [...antes, { id: antes.length, ui: <Ficha nome={String(form.get('fala'))} /> }] }`,
  'components/fichas.tsx': `'use client'
import { useActionState, useState } from 'react'
import { buscar, conversar } from '@/lib/fichas'
export function Fichas({ mostrar }: { mostrar: (nome: string) => Promise<React.ReactNode> }) {
  const [ficha, setFicha] = useState<React.ReactNode>(null)
  const [falas, enviar] = useActionState(conversar, [])
  return <div><button id="buscar" onClick={async () => setFicha(await buscar('longe'))}>buscar</button><button id="mostrar" onClick={async () => setFicha(await mostrar('perto'))}>mostrar</button><div id="ficha">{ficha}</div>
    <form action={enviar}><input name="fala" defaultValue="oi" /><button id="conversar">conversar</button></form><ul id="falas">{falas.map((fala) => <li key={fala.id}>{fala.ui}</li>)}</ul></div>
}`,
  'components/caixa.tsx': `import { remover } from '@/lib/acoes'
import { Botoes } from './botoes'
export function Caixa({ marcar, direto }: { marcar: (nota: string) => Promise<string>; direto: (form: FormData) => Promise<void> }) {
  const tirar = remover.bind(null, 'a')
  return <Botoes quando={new Date(0)} tirar={tirar} acoes={{ remover }} marcar={marcar} direto={direto} />
}`,
  'app/quadro/[sala]/page.tsx': `import { revalidatePath } from 'next/cache'
import { connection } from 'next/server'
import { vistos } from '@/lib/registro'
import { Suspense } from 'react'
import { Caixa } from '@/components/caixa'
import { Ultimo } from '@/components/ultimo'
import { Ficha } from '@/components/ficha'
import { Fichas } from '@/components/fichas'
const ultimo = async () => ({ texto: 'fim' + vistos.length * 0 })
export default async function Page({ params }: { params: Promise<{ sala: string }> }) {
  await connection()
  const { sala } = await params
  async function marcar(nota: string) {
    'use server'
    vistos.push(sala + nota)
    revalidatePath('/quadro/[sala]', 'page')
    return '-' + nota
  }
  return <main><p id="vistos">{vistos.filter((texto) => !texto.startsWith('/')).join(',')}</p><Caixa marcar={marcar} direto={async (form: FormData) => { 'use server'; vistos.push(sala + form.get('v')); revalidatePath('/quadro/[sala]', 'page') }} /><Suspense fallback={<i>...</i>}><Ultimo dado={ultimo()} /></Suspense><Fichas mostrar={async (nome: string) => { 'use server'; return <Ficha nome={sala + nome} /> }} /></main>
}`,
  'app/painel/page.tsx': `export default function Page() { return <p>painel</p> }`,
  'app/entrar/page.tsx': `import { Suspense } from 'react'
async function De({ searchParams }: { searchParams: Promise<{ de?: string }> }) { return <p>de {(await searchParams).de}</p> }
export default function Page({ searchParams }: { searchParams: Promise<{ de?: string }> }) { return <Suspense fallback={null}><De searchParams={searchParams} /></Suspense> }`,
  'app/busca/page.tsx': `export default async function Page({ searchParams }: { searchParams: Promise<{ q?: string }> }) {
  'use cache'
  const { q } = await searchParams
  return <p>{JSON.stringify(q)}:{Math.random()}</p>
}
export async function generateMetadata({ searchParams }: { searchParams: Promise<{ q?: string | string[] }> }) {
  return { title: 'Busca ' + [(await searchParams).q].flat().join('+') }
}`,
  'app/guia/layout.tsx': `import type { Metadata } from 'next'
export const metadata: Metadata = { title: 'Guia', openGraph: { siteName: 'Guias' } }
export default async function Layout({ children, ...resto }: { children: React.ReactNode; lado: React.ReactNode }) {
  'use cache'
  return <section><aside>{resto.lado}</aside>{children}</section>
}`,
  'app/nota/layout.tsx': `import { cookies } from 'next/headers'
async function Conta() { return <u>{(await cookies()).get('eu')?.value}</u> }
export default async function Layout({ children }: { children: React.ReactNode }) {
  const nome = 'nota'
  async function Caixa() {
    'use cache'
    return <section title={nome}><s>{Math.random()}</s>{children}</section>
  }
  async function Outra({ children }: { children: React.ReactNode }) {
    'use cache'
    return <div>{children}</div>
  }
  return <Outra><Caixa /><Conta /></Outra>
}`,
  'app/nota/[id]/page.tsx': `'use cache'
export { Nota as default, generateMetadata }
async function Nota({ params }: { params: Promise<{ id: string }> }) { return <p>nota {(await params).id} {Math.random()}</p> }
async function generateMetadata({ params }: { params: Promise<{ id: string }> }) { return { title: 'Nota ' + (await params).id } }
`,
  'app/guia/@lado/[nome]/page.tsx': `export default function Lado() { return <em>ao lado</em> }`,
  'app/guia/[nome]/page.tsx': `import type { Metadata, ResolvingMetadata } from 'next'
type Props = { params: Promise<{ nome: string }> }
export async function generateMetadata({ params }: Props, parent: ResolvingMetadata): Promise<Metadata> {
  'use cache'
  const { openGraph } = await parent
  return { title: (await params).nome + ' em ' + openGraph?.siteName }
}
export const generateStaticParams = async () => [{ nome: 'sul' }]
async function Nome(props: { params: Promise<{ nome: string }> | { nome: string } }) { return <b>{(await props.params).nome}</b> }
export default async function Page(props: Props) {
  'use cache'
  return <p><Nome {...props} />{Math.random()}</p>
}`,
  'app/fotos/page.tsx': `import { use } from 'react'
import Image from 'next/legacy/image'
import Nova from 'next/image'
import { Foto } from '@/components/foto'
type Busca = Promise<{ de?: string }>
const autor = async (nome: string) => ({ nome })
function Autor({ nome }: { nome: string }): React.ReactNode {
  const { nome: certo } = use(autor(nome))
  return <b>{certo} {use(autor('eva')).nome}</b>
}
export default function Page({ searchParams }: { searchParams: Busca }) {
  const { de } = use(searchParams)
  return <main><p>{de?.toUpperCase()}</p><Autor nome="ana" />
    <Image id="a" src="/a.png" alt="a" width={10} height={20} />
    <Image id="b" src="/b.png" alt="b" layout="fill" objectFit="cover" objectPosition="top" />
    <Image id="c" src="/c.png" alt="c" width={10} height={20} layout="responsive" style={{ color: 'red' }} />
    <Nova id="d" src="/d.png" alt="d" width={10} height={20} />
    <Foto estilo={{ color: 'blue' }} /></main>
}`,
  'components/foto.tsx': `'use client'
import Image from 'next/legacy/image'
import { useState, type CSSProperties } from 'react'
export function Foto({ estilo }: { estilo: CSSProperties }) {
  const [largura, setLargura] = useState(0)
  return <div title={String(largura)}><Image id="e" src="/e.png" alt="e" layout="fill" objectFit="contain" lazyBoundary="10px" onLoadingComplete={({ naturalWidth }) => setLargura(naturalWidth)} />
    <Image id="f" src="/f.png" alt="f" width={10} height={20} style={estilo} /></div>
}`,
  'app/api/renovar/route.ts': `import { revalidatePath, revalidateTag, unstable_expireTag as expirar } from 'next/cache'
import { NextResponse, type NextRequest } from 'next/server'
import { vistos } from '@/lib/registro'
export async function POST(request: NextRequest) {
  const tag = request.nextUrl.searchParams.get('tag')
  const path = request.nextUrl.searchParams.get('path')
  if (tag === 'produtos') revalidateTag(tag, { expire: 0 })
  else if (tag) expirar(tag)
  if (path) revalidatePath(path, 'page')
  const response = NextResponse.json({ ok: true, eu: request.cookies.get('eu')?.value, vistos })
  response.cookies.set({ name: 'feito', value: 'sim', httpOnly: true })
  return response
}
export const GET = async (request: NextRequest, { params }: { params: Promise<object> }) => new NextResponse('ola ' + request.nextUrl.pathname + Object.keys(await params).length, { status: 201 })
`,
  'app/api/simples/route.ts': `import { NextRequest, NextResponse } from 'next/server'
export async function GET(request: NextRequest) { return NextResponse.json({ url: new URL(request.url).pathname }) }`,
}
const next = join(root, 'antigo')
for (const [path, text] of Object.entries(files)) {
  await mkdir(dirname(join(next, path)), { recursive: true })
  await writeFile(join(next, path), text)
}
const done = spawnSync(process.execPath, [cli, 'migrate-next', next, '--write', '.'], { cwd: app, encoding: 'utf8' })
assert.equal(done.status, 0, done.stderr)
const read = (path) => readFile(join(app, path), 'utf8')
if (process.env.VER) for (const path of ['MIGRACAO-NEXT.md', 'src/pages/_middleware.server.ts', 'src/lib/dados.server.ts', 'src/lib/arquivo.ts', 'src/pages/index.server.tsx', 'src/pages/post/[slug]/index.server.tsx', 'src/pages/api/renovar/route.server.ts', 'src/pages/api/simples/route.server.ts', 'src/pages/_routes.server.ts', 'src/pages/mural/[sala]/index.server.tsx', 'src/lib/fichas.server.tsx', 'src/components/fichas.tsx', 'src/components/remover.tsx', 'src/pages/quadro/[sala]/index.server.tsx', 'src/components/caixa.tsx', 'src/lib/acoes.server.ts', 'src/pages/guia/_layout.server.tsx', 'src/pages/guia/[nome]/index.server.tsx', 'src/pages/nota/_layout.server.tsx', 'src/pages/nota/[id]/index.server.tsx'])
  console.log('=====', path + '\n' + (await read(path).catch((error) => error.message)))

const report = await read('MIGRACAO-NEXT.md')
assert.doesNotMatch(report, /app\/(busca|fotos)\/page\.tsx|guia\/layout|app\/nota|\*\*cache\*\*|foto\.tsx|Com "use cache"/)
assert.doesNotMatch(report, /proxy\.ts/)
const middleware = await read('src/pages/_middleware.server.ts')
for (const text of ["import { AppResponse, middleware, type AppRequest, type MiddlewareEvent } from '@tessurix/runtime/server'", 'export default middleware(async (request: AppRequest, event: MiddlewareEvent) => {', 'request.address.clone()', "export const matcher = ['/((?!api|_next).*)']"]) assert(middleware.includes(text), text + '\n' + middleware)
const data = await read('src/lib/dados.server.ts')
for (const text of ["export const produto = cache(async (id: string)", "key: 'lib/dados#produto', life: 'blog' }", "cacheTag('produtos', `produto-", "{ key: 'lib/dados#total', revalidate: 60, stale: 3540, tags: ['produtos'] }", 'async <T extends string>(', "{ key: 'lib/dados#antiga:antiga', revalidate: 3600, stale: 2592000, tags: ['antiga'] }"]) assert(data.includes(text), text + '\n' + data)
assert((await read('src/pages/_routes.server.ts')).includes('export const cacheLife = { blog: { revalidate: 900, stale: 85500 }, curta: { revalidate: 900, stale: 2700 } }'))
assert.doesNotMatch(await read('src/pages/api/simples/route.server.ts'), /runtime\/server/)

const result = build()
assert.equal(result.status, 0, result.stdout + result.stderr)
await serve('start', async (base) => {
  const body = async (path, tag = 'p', headers) => new RegExp(`<${tag}>(.*?)</${tag}>`, 's').exec((await (await fetch(base + path, { headers })).text()).split('</head>')[1])?.[1].replaceAll(/<!--.*?-->/g, '')
  const renew = async (search) => (await fetch(base + '/api/renovar?' + search, { method: 'POST', headers: { cookie: 'eu=ana' } }))
  const notes = async (id, eu) => (await (await fetch(base + '/nota/' + id, { headers: { cookie: 'eu=' + eu } })).text()).replaceAll(/<!--.*?-->/g, '')
  const [one, again, two] = [await notes(1, 'ana'), await notes(1, 'bia'), await notes(2, 'ana')]
  const parts = (html) => /<title>(.*?)<\/title>[\s\S]*<div>\s*<section title="nota">\s*<s>([\d.]+)<\/s>[\s\S]*?<p>nota (\d) ([\d.]+)<\/p>\s*[\s\S]*?<\/section>[\s\S]*?<u>(.*?)<\/u>/.exec(html)?.slice(1) ?? html
  const [title, box, id, number, person] = parts(one)
  assert.deepEqual([title, id, person], ['Nota 1', '1', 'ana'])
  assert.deepEqual(parts(again), ['Nota 1', box, '1', number, 'bia'])
  assert.deepEqual([parts(two)[0], parts(two)[1], parts(two)[2]], ['Nota 2', box, '2'])
  assert.notEqual(parts(two)[3], number)
  const guide = await fetch(base + '/guia/sul')
  assert.match(guide.headers.get('x-tessurix-cache'), /^(SSG|HIT)$/)
  const shown = (await guide.text()).replaceAll(/<!--.*?-->/g, '')
  assert.match(shown, /<title>sul em Guias<\/title>/)
  assert.match(shown, /<aside>[\s\S]*<em>ao lado<\/em>[\s\S]*<\/aside>[\s\S]*<p><b>sul<\/b>0\.\d+/)
  const numbers = await body('/')
  assert.match(numbers, /^\d+\/\d+\/\d+\/u\d+$/)
  assert.equal(await body('/'), numbers)
  assert.equal(await body('/', 'i'), '3 8 6 15 z')
  const whole = await fetch(base + '/')
  assert.deepEqual(whole.headers.getSetCookie(), ['visita=1; Path=/; Max-Age=60'])
  assert.match((await whole.text()).replaceAll(/<!--.*?-->/g, ''), /<section title="caixa">[\s\S]*<b>1\|visita=1\|\/\|false<\/b>/)
  // The first page comes from the build, and the memory of this process starts empty.
  await renew('tag=produtos')
  const [product, total, old, user] = (await body('/')).split('/')
  const answer = await renew('tag=produtos')
  assert.deepEqual(answer.headers.getSetCookie(), ['feito=sim; Path=/; HttpOnly'])
  const { ok, eu, vistos } = await answer.json()
  assert.deepEqual([ok, eu, vistos.includes('/')], [true, 'ana', true])
  const [product2, total2, old2, user2] = (await body('/')).split('/')
  assert(product2 !== product && total2 !== total && old2 === old && user2 === user)
  await renew('tag=usuario-u')
  assert.notEqual((await body('/')).split('/')[3], user)
  const post = await body('/post/um')
  assert.match(post, /^um:\d+$/)
  assert.match(await (await fetch(base + '/post/um')).text(), /<title>Post um<\/title>/)
  await renew('path=' + encodeURIComponent('/post/[slug]'))
  const renewed = await body('/post/um')
  assert.notEqual(renewed, post)
  await renew('tag=post-um')
  assert.equal(await body('/post/um'), renewed, 'the product inside has another tag')
  const search = await body('/busca?q=a&q=b')
  assert.match(search, /^\[(&quot;|")a(&quot;|"),(&quot;|")b(&quot;|")\]:/)
  assert.equal(await body('/busca?q=a&q=b'), search, 'the same address has the same answer')
  assert.match(await body('/busca?q=c'), /^(&quot;|")c(&quot;|"):/)
  assert.match(await (await fetch(base + '/busca?q=a&q=b')).text(), /<title>Busca a\+b<\/title>/)
  const photos = (await (await fetch(base + '/fotos?de=rio')).text()).replaceAll(/<!--.*?-->/g, '')
  assert.match(photos, /<p>RIO<\/p><b>ana eva<\/b>/)
  const css = (id) => (new RegExp('<img(?=[^>]* id="' + id + '")[^>]*? style="([^"]*)"').exec(photos)?.[1] ?? '').split(';').filter(Boolean)
  for (const [id, ...list] of [['a', 'max-width:100%', 'height:auto'], ['b', 'position:absolute', 'object-fit:cover', 'object-position:top'], ['c', 'width:100%', 'height:auto', 'color:red'], ['d'], ['e', 'position:absolute', 'object-fit:contain'], ['f', 'max-width:100%', 'height:auto', 'color:blue']])
    assert(list.length ? list.every((item) => css(id).includes(item)) : !css(id).length, id + ' ' + css(id) + photos)
  // Forms of the server start closed.
  const wall = await (await fetch(base + '/mural/azul')).text()
  const action = (text) => wall.split('<form').find((part) => part.includes(text)).match(/action="([^"]+)"/)[1]
  const fields = new FormData()
  fields.append('texto', 'oi')
  assert.equal((await fetch(base + '/mural/azul' + action('>criar<'), { method: 'POST', body: fields, headers: { origin: base } })).status, 403)
  const closed = await fetch(base + '/painel?x=1', { redirect: 'manual' })
  assert.deepEqual([closed.status, closed.headers.get('location')], [307, '/entrar?x=1&de=%2Fpainel'])
  assert.equal(await body('/painel', 'p', { cookie: 'sessao=1' }), 'painel')
  assert.match(await (await fetch(base + '/velha')).text(), /<p>de (<!--.*?-->)*velha/)
  const hello = await fetch(base + '/api/renovar')
  assert.deepEqual([hello.status, await hello.text()], [201, 'ola /api/renovar0'])
  assert.deepEqual(await (await fetch(base + '/api/simples')).json(), { url: '/api/simples' })
})
for (const path of ['src/pages/mural/[sala]/index.server.tsx', 'src/components/remover.tsx', 'src/pages/quadro/[sala]/index.server.tsx', 'src/components/caixa.tsx', 'src/pages/api/actions/lib-fichas.server.ts']) await writeFile(join(app, path), (await read(path)).replaceAll('() => false', '() => true'))
assert.equal(build().status, 0)
await serve('start', async (base) => {
  const open = async () => (await (await fetch(base + '/mural/azul')).text()).replaceAll(/<!--.*?-->/g, '')
  const send = async (label, fields = {}) => {
    const part = (await open()).split('<form').find((text) => text.includes('>' + label + '<'))
    const own = new RegExp('<button[^>]*formaction="([^"]+)"[^>]*>' + label).exec(part)?.[1]
    const body = new FormData()
    for (const [name, value] of Object.entries(fields)) body.append(name, value)
    return fetch(base + '/mural/azul' + (own ?? /action="([^"]+)"/.exec(part)[1]), { method: 'POST', body, redirect: 'manual', headers: { origin: base, cookie: 'quem=eu' } })
  }
  assert.equal((await send('criar', { texto: 'oi' })).status, 303)
  assert.match(await open(), /<li>azul-7-ANA-eu-oi/)
  await send('direto')
  assert.match(await open(), /<li>direto/)
  await send('remover direto')
  assert.doesNotMatch(await open(), /<li>direto/)
  await send('limpar')
  assert.doesNotMatch(await open(), /<li>azul-7/)
  // Actions that a component of the server gives to one of the browser.
  const browser = await launchBrowser()
  try {
    const page = await browser.newPage()
    await page.goto(base + '/quadro/sul')
    await page.waitForFunction(() => performance.getEntriesByName('tessurix:boot').length)
    const shows = (text) => page.waitForFunction((text) => document.querySelector('#vistos').textContent === text, text, { timeout: 5000 }).catch(async () => assert.equal(await page.textContent('#vistos'), text))
    await page.waitForFunction(() => document.querySelector('#ultimo')?.textContent === 'fim0', null, { timeout: 5000 })
    await page.click('#marcar')
    await shows('suln1')
    await page.waitForFunction(() => document.querySelector('output').textContent === '1970-n1')
    await page.click('#direto')
    await shows('suln1,sulz')
    await page.click('#outro')
    await shows('suln1')
    await page.click('#marcar')
    await shows('suln1,suln1')
    // Actions that return elements.
    for (const [id, text] of [['buscar', 'longe'], ['mostrar', 'sulperto']]) {
      await page.click('#' + id)
      await page.waitForFunction((text) => document.querySelector('#ficha b')?.textContent === text, text, { timeout: 5000 })
      await page.waitForFunction(() => (document.querySelector('#ficha .contador').click(), Number(document.querySelector('#ficha .contador').textContent) > 0), null, { timeout: 5000 })
    }
    for (const total of [1, 2]) {
      await page.click('#conversar')
      await page.waitForFunction((total) => document.querySelectorAll('#falas b').length === total, total, { timeout: 5000 })
    }
  } finally {
    await browser.close()
  }
})
await rm(root, { recursive: true, force: true })
console.log('OK migration of the server: "use cache", unstable_cache, proxy, next/server and next/headers')
