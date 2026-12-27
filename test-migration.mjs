// tessurix migrate-next --write: a small Next.js project becomes an app that builds and works.
import assert from 'node:assert/strict'
import { mkdir, readFile, rm, stat, writeFile } from 'node:fs/promises'
import { dirname, join } from 'node:path'
import { spawnSync } from 'node:child_process'
import sharp from 'sharp'
import { fontMirror, installedApp, launchBrowser } from './tools/installed-app.mjs'

const own = JSON.parse(await readFile('package.json', 'utf8')).devDependencies
const { app, root, cli, build, serve } = await installedApp('migracao', {
  '@tessurix/react': '',
  '@mdx-js/mdx': '^3.1.1',
  sass: '^2.3.0',
  ...Object.fromEntries(['react', 'react-dom', '@types/react', '@types/react-dom', '@types/node'].map((name) => [name, own[name]])),
})
const files = {
  'package.json': JSON.stringify({ dependencies: { next: 'latest', react: '^19', clsx: '^2.1.1' }, devDependencies: { tailwindcss: '^3.4.0', sass: '^2.3.0', '@types/node': '^24' } }),
  'tsconfig.json': '{ "compilerOptions": { "paths": { "@/*": ["./*"] } } } // comentário',
  'next.config.ts': `import path from 'node:path'
import type { NextConfig } from 'next'
const config: NextConfig = {
  images: { remotePatterns: [new URL('https://fotos.example/loja/**'), { protocol: 'https', hostname: '**.cdn.example' }], domains: ['antigo.example'], deviceSizes: [640, 1200], imageSizes: [64], minimumCacheTTL: 60 * 60, dangerouslyAllowSVG: true, loaderFile: './x.js' },
  cacheMaxMemorySize: 10 * 1024 * 1024,
  expireTime: 3600,
  htmlLimitedBots: /MeuRobo|Outro/i,
  distDir: 'saida/site',
  crossOrigin: 'anonymous',
  generateEtags: false,
  reactStrictMode: true,
  agentRules: false,
  outputHashSalt: 'sal',
  serverExternalPackages: ['pacote-nativo'],
  typescript: { ignoreBuildErrors: false, tsconfigPath: 'outro.json' },
  instrumentationInject: ['./lib/rastro.js'],
  cacheComponents: true,
  partialPrefetching: true,
  devIndicators: { position: 'top-right' },
  productionBrowserSourceMaps: true,
  allowedDevOrigins: ['*.tunel.example'],
  logging: { fetches: { fullUrl: true }, incomingRequests: { ignore: [/^\\/saude/] }, browserToTerminal: 'warn' },
  experimental: { imgOptConcurrency: 2, imgOptMaxInputPixels: 9_000_000, imgOptMozjpeg: true, sri: { algorithm: 'sha512' }, staleTimes: { dynamic: 0, static: 60 }, serverActions: { allowedOrigins: ['proxy.example'], bodySizeLimit: '2mb' } },
  sassOptions: { includePaths: [path.join(process.cwd(), 'estilos')], additionalData: '$folga: 9px;' },
  async redirects() {
    return [{ source: '/antigo/:id', destination: '/produtos/:id', permanent: true }]
  },
  headers: async () => [{ source: '/:path*', headers: [{ key: 'X-Loja', value: 'sim' }] }],
}
export default config`,
  'middleware.ts': 'export function middleware() {}',
  'app/guia/page.mdx': `import Contador from '@/components/contador'
import Link from 'next/link'

export const metadata = { title: 'Guia' }

# Guia

Texto **forte**. <Link href="/">Início</Link>

<Contador passo={2} />
`,
  'mdx-components.tsx': `import type { MDXComponents } from 'mdx/types'
const components: MDXComponents = { h1: ({ children }: { children?: React.ReactNode }) => <h1 className="guia">{children}</h1> }
export function useMDXComponents(): MDXComponents {
  return components
}`,
  'textos/sobre.md': 'Texto lido do disco',
  '.env.example': 'NEXT_PUBLIC_NOME=loja\nSEGREDO=\n',
  'public/foto.svg': '<svg xmlns="http://www.w3.org/2000/svg" width="10" height="10"/>',
  'tailwind.config.ts': `export default { content: [], theme: { extend: { colors: { marca: '#123456' } } }, plugins: [] }`,
  'app/globals.css': '@tailwind base;\n@tailwind components;\n@tailwind utilities;\n.titulo { letter-spacing: 1px; }\n',
  'estilos/_cores.scss': '$azul: rgb(1, 2, 3);\n',
  'app/_partes.scss': '.parte { padding: 9px; }\n',
  'app/extra.scss': "@use 'cores';\n@use './partes';\n.extra { color: cores.$azul; margin: $folga; .x { margin: 0 } }\n",
  'app/quadro/layout.tsx': `import { Aba } from '@/components/aba'
export default function Quadro({ children, equipe }: { children: React.ReactNode; equipe: React.ReactNode }) { return <div><Aba /><aside>{equipe}</aside>{children}</div> }`,
  'app/quadro/page.tsx': `import s from './quadro.module.scss'\nexport default function Page() { return <h1 className={s.titulo}>Quadro</h1> }`,
  'app/quadro/quadro.module.scss': "@use 'cores';\n.titulo { color: cores.$azul; padding: $folga }\n",
  'app/tela/page.tsx': `import type { Viewport } from 'next'
export const viewport: Viewport = { colorScheme: 'dark', userScalable: false }
export default function Page() { return <h1>Tela</h1> }`,
  'app/avulsa/layout.tsx': `export const maxDuration = 120
export default function Layout({ children }: { children: React.ReactNode }) { return <>{children}</> }`,
  'app/avulsa/page.tsx': `export const preferredRegion = 'gru1'
import { experimental_taintUniqueValue } from 'react'
import { notFound, unstable_rethrow } from 'next/navigation'
import Image, { getImageProps } from 'next/image'
import Aviso from '@/components/aviso'
experimental_taintUniqueValue('Não envie', globalThis, 'chave-secreta')
export default function Page() {
  try { if (process.env.NUNCA) notFound() } catch (e) { unstable_rethrow(e) }
  const { props } = getImageProps({ src: '/foto.svg', alt: 'solta', width: 10, height: 10 })
  return <main><img {...props} /><Image src="/foto.svg" alt="crua" width={10} height={10} unoptimized decoding="sync" /><Aviso /></main>
}`,
  'components/aviso.tsx': `'use client'
import Link from 'next/link'
import { useOffline } from 'next/offline'
import { sendGAEvent, YouTubeEmbed } from '@next/third-parties/google'
import { catchError, type ErrorInfo } from 'next/error'
const Limite = catchError((_props: object, { error, reset }: ErrorInfo) => <button onClick={reset}>{(error as Error).message}</button>)
function Quebra(): React.ReactNode { throw Error('caiu no navegador') }
export default function Aviso() {
  const fora = useOffline()
  return <p id="aviso">{fora ? 'fora' : 'dentro'} <Link href="/" replace onNavigate={(e) => e.preventDefault()}>Parado</Link><button onClick={() => sendGAEvent('event', 'medido', { value: 1 })}>Medir</button><YouTubeEmbed videoid="ogfYd705cRs" height={90} playlabel="Vídeo" /><Limite>{fora && <Quebra />}</Limite></p>
}`,
  'app/quadro/default.tsx': `export default function Default() { return <h1>Quadro padrão</h1> }`,
  'app/quadro/@equipe/layout.tsx': `export default function Equipe({ children }: { children: React.ReactNode }) { return <section>{children}</section> }`,
  'app/quadro/@equipe/(..)recados/page.tsx': `import { Aba } from '@/components/aba'\nexport default function Page() { return <h2>Recados aqui <Aba /></h2> }`,
  'app/quadro/@equipe/default.tsx': `export default function Default() { return null }`,
  'app/quadro/@equipe/pessoa/[id]/page.tsx': `export default async function Page({ params }: { params: Promise<{ id: string }> }) { return <h2>Pessoa {(await params).id}</h2> }`,
  'components/aba.tsx': `'use client'
import { useSelectedLayoutSegment } from 'next/navigation'
export function Aba() { return <i id="aba">{useSelectedLayoutSegment('equipe') ?? 'nada'}</i> }`,
  'app/layout.tsx': `import './globals.css'
import './extra.scss'
import type { Metadata, Viewport } from 'next'
import { Inter } from 'next/font/google'
import { GoogleAnalytics } from '@next/third-parties/google'
import { NOME } from '@/lib/nome'
const inter = Inter({ subsets: ['latin'], variable: '--fonte' })
export const metadata: Metadata = {
  title: { template: '%s | Loja', default: NOME },
  metadataBase: new URL('https://loja.example/x'),
  verification: { google: 'codigo' },
  icons: { icon: [{ url: '/foto.svg', type: 'image/svg+xml' }] },
}
export const viewport: Viewport = { themeColor: 'navy', width: 900 }
export default function Root({ children }: { children: React.ReactNode }) {
  return <html lang="pt-BR"><body className={inter.className}>{children}</body><GoogleAnalytics gaId="G-XYZ" /></html>
}`,
  'app/page.tsx': `import { Suspense } from 'react'
import Link from 'next/link'
import Form from 'next/form'
import Image from 'next/image'
import { Cartao } from '@/components/cartao'
import Contador, { type Passo } from '@/components/contador'
import estilos from '@/components/cartao.module.css'
import { ler } from '@/lib/textos'
const passo: Passo = 2
async function Lento() {
  return <p id="lento">{await ler('sobre')}</p>
}
export default function Page() {
  return (
    <>
      <h1 className="titulo text-marca" style={{ marginTop: 4, lineHeight: 2 }}>Início</h1>
      <Link href="/produtos/7?cor=azul" className="link" prefetch={false} scroll={false}>Produto</Link>
      <Form action="/produtos/7" className="busca" prefetch={false} replace><input name="cor" /></Form>
      <Image src="/foto.svg" alt="Foto" width={10} height={10} className="foto" quality={80} />
      <div id="html" dangerouslySetInnerHTML={{ __html: '<b>pronto</b>' }} />
      <Cartao titulo="servidor" className={estilos.caixa} />
      <Contador passo={passo}><em>filho</em></Contador>
      <Suspense key="x" fallback={<p>Aguarde</p>}><Lento /></Suspense>
      <Suspense><input tabIndex={3} defaultValue="v" readOnly /></Suspense>
    </>
  )
}`,
  'app/produtos/[id]/page.tsx': `import { notFound } from 'next/navigation'
import type { Metadata } from 'next'
type Props = { params: Promise<{ id: string }>; searchParams: Promise<{ cor?: string }> }
export const dynamic = 'force-dynamic'
export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { id } = await params
  return { title: 'Produto ' + id, openGraph: { images: ['/foto.svg'] } }
}
export default async function Page({ params, searchParams }: Props) {
  const { id } = await params
  const { cor } = await searchParams
  if (id === '0') notFound()
  if (id === '9') throw Error('segredo do banco')
  return <p id="produto">{id} {cor}</p>
}`,
  'app/produtos/template.tsx': `export default function Template({ children }: { children: React.ReactNode }) { return <section className="modelo">{children}</section> }`,
  'app/produtos/not-found.tsx': `export default function NotFound() { return <p>Produto não encontrado</p> }`,
  'app/produtos/error.tsx': `'use client'
export default function Erro({ error, reset }: { error: Error; reset: () => void }) {
  return <button type="button" onClick={() => reset()}>Tentar de novo: {error.message}</button>
}`,
  'app/recados/layout.tsx': `import type { Metadata, ResolvingMetadata } from 'next'
export async function generateMetadata(_: unknown, parent: ResolvingMetadata): Promise<Metadata> {
  const images = (await parent).openGraph?.images || []
  return { title: { default: 'Mural', template: '%s | Mural' }, category: 'n' + images.length, alternates: { types: { 'application/rss+xml': '/rss' } } }
}
export default function Layout({ children }: { children: React.ReactNode }) { return <>{children}</> }`,
  'app/recados/page.tsx': `import { Formulario } from '@/components/formulario'
import { recados } from '@/lib/recados'
export const metadata = { title: 'Recados' }
export default function Page() {
  return <main><ul>{recados.map((r) => <li key={r}>{r}</li>)}</ul><Formulario id="a1" /></main>
}`,
  'app/api/hora/route.ts': `export const maxDuration = 30
import { NextResponse, type NextRequest } from 'next/server'
export async function GET(request: NextRequest) {
  return NextResponse.json({ q: new URL(request.url).searchParams.get('q') })
}`,
  'app/api/pronto/route.ts': `export const dynamic = 'force-static'
export async function GET() {
  return Response.json({ pronto: true })
}`,
  'app/antigo.ts': 'export const semUso = 1',
  'app/recados/opengraph-image.png': Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==', 'base64'),
  'app/recados/opengraph-image.alt.txt': 'O mural',
  'app/produtos/[id]/opengraph-image.tsx': `import { ImageResponse } from 'next/og'
import { NOME } from '@/lib/nome'
export const runtime = 'nodejs'
export const alt = 'Produto'
export const size = { width: 200, height: 100 }
export const contentType = 'image/png'
export default async function Image({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  return new ImageResponse(
    <div style={{ display: 'flex', width: '100%', height: '100%', background: id === '7' ? 'blue' : 'red', color: 'white', fontSize: 20 }}>{NOME} {id}</div>,
    { ...size },
  )
}`,
  'app/quadro/icon.tsx': `import { ImageResponse } from 'next/og'
export const size = { width: 48, height: 48 }
export default function Icon() {
  return new ImageResponse(<div style={{ width: '100%', height: '100%', backgroundColor: 'lime' }} />, size)
}`,
  'app/cartaz/route.tsx': `import { ImageResponse } from 'next/og'
export async function GET() {
  return new ImageResponse(<div style={{ width: '100%', height: '100%', background: 'red' }} />, { width: 30, height: 20 })
}`,
  'components/cartao.tsx': `export function Cartao({ titulo, className }: { titulo: string; className?: string }) {
  return <section className={className}><label htmlFor="n">{titulo}</label><svg strokeWidth="2" viewBox="0 0 1 1" /></section>
}`,
  'components/cartao.module.css': '.caixa { padding: 7px; }',
  'components/contador.tsx': `"use client"
import { useState } from 'react'
import { usePathname } from 'next/navigation'
import { Cartao } from './cartao'
export type Passo = number
export default function Contador({ passo, children }: { passo: Passo; children: React.ReactNode }) {
  const [n, set] = useState(0)
  return <div id="contador"><button type="button" onClick={() => set(n + passo)}>soma {n}</button><i>{usePathname()}</i><Cartao titulo="cliente" />{children}</div>
}`,
  'components/formulario.tsx': `import { useActionState } from 'react'
import { enviar, type Estado } from '@/lib/acoes'
export function Formulario({ id }: { id: string }) {
  const [estado, acao] = useActionState(enviar.bind(null, id), {} as Estado)
  return <form action={acao}><input name="texto" aria-label="texto" /><button type="submit">Enviar</button><output>{estado.erro}</output></form>
}`,
  'components/mapa.tsx': `"use client"
export function Mapa({ nome }: { nome: string }) { return <u id={nome}>mapa {nome}</u> }`,
  'components/abas.tsx': `"use client"
import dynamic from 'next/dynamic'
const Mapa = dynamic(() => import('./mapa').then((m) => m.Mapa), { loading: () => <p>Carregando</p> })
export default function Abas() { return <Mapa nome="dentro" /> }`,
  'app/tarde/page.tsx': `import dynamic from 'next/dynamic'
const Mapa = dynamic(() => import('@/components/mapa').then((m) => m.Mapa))
const Abas = dynamic(() => import('@/components/abas'))
export default function Page() { return <main><Mapa nome="fora" /><Abas /></main> }`,
  'lib/acoes.ts': `'use server'
import { revalidatePath } from 'next/cache'
import { redirect } from 'next/navigation'
import { recados } from './recados'
export type Estado = { erro?: string }
export async function enviar(id: string, _antes: Estado, form: FormData): Promise<Estado> {
  const texto = String(form.get('texto'))
  if (!texto) return { erro: 'Escreva algo' }
  recados.push(id + ':' + texto)
  revalidatePath('/recados')
  if (texto === 'ir') redirect('/')
  return { erro: 'Salvo ' + texto }
}`,
  'lib/recados.ts': `import { EventEmitter } from 'node:events'
export const recados: string[] = ['primeiro']
export const avisos = new EventEmitter()`,
  'app/etapas/[lingua]/page.tsx': `import { Suspense } from 'react'
import Link from 'next/link'
import { navigation as espera } from 'next/cache'
import { lingua } from 'next/root-params'
export const prefetch = 'partial'
export const instant = false
export const ensureStatic = 'prefetch'
export function generateStaticParams() { return [{ lingua: 'pt' }] }
async function Depois() { await espera(); return <b>depois</b> }
export default async function Page() {
  return <main><h1>{await lingua()}</h1><Link href="/agora" prefetch>Agora</Link><Suspense fallback={null}><Depois /></Suspense></main>
}
`,
  'app/agora/page.tsx': `import { Suspense } from 'react'
import { io } from 'next/cache'
import { connection } from 'next/server'
async function Hora() { await io(); return <time>{Date.now()}</time> }
async function Vez() { await connection(); return <b>vez</b> }
async function Fixo() { 'use cache'; return <i>fixo</i> }
export default function Page() { return <main><h1>Agora</h1><Suspense fallback={<p>...</p>}><Hora /></Suspense><Suspense><Vez /></Suspense><Fixo /></main> }`,
  'lib/nome.ts': `export const NOME = 'Loja'`,
  'lib/textos.ts': `import fs from 'fs'
import path from 'path'
export const ler = async (nome: string) => fs.readFileSync(path.join(process.cwd(), 'textos', nome + '.md'), 'utf8')`,
}
const next = join(root, 'antigo')
for (const [path, text] of Object.entries(files)) {
  await mkdir(dirname(join(next, path)), { recursive: true })
  await writeFile(join(next, path), text)
}
const ready = (page) => page.waitForFunction(() => performance.getEntriesByName('tessurix:boot').length)
const migrate = (...args) => spawnSync(process.execPath, [cli, 'migrate-next', next, '--write', '.', ...args], { cwd: app, encoding: 'utf8' })
const read = (path) => readFile(join(app, path), 'utf8')

const first = migrate()
assert.equal(first.status, 0, first.stderr)
await assert.rejects(stat(join(app, 'src/pages/index.tsx')), 'the starter page leaves')
const report = await read('MIGRACAO-NEXT.md')
for (const expected of ['next.config.ts', 'app/antigo.ts', 'autorização']) assert.ok(report.includes(expected), expected)
assert(!report.includes('Confira o peso de Inter'), report)
assert.match(await read('src/pages/_routes.server.ts'), /googleFont\(\{ family: 'Inter', weight: '100\.\.900', subsets: \['latin'\] \}\)/)
assert.match(await read('src/pages/guia/index.mdx'), /from '\.\.\/react\/contador\.client\.js'[\s\S]*from '@tessurix\/runtime'/)
const settings = await read('src/pages/_routes.server.ts')
for (const line of ['cacheMaxMemorySize = 10485760', 'expireTime = 3600', 'htmlLimitedBots = /MeuRobo|Outro/i', 'browserSourceMaps = true', "allowedOrigins = ['https://proxy.example']", 'staleTimes = { dynamic: 0, static: 60 }', "logging = { fetches: true, requests: { ignore: [/^\\/saude/] }, browser: 'warn' }"])
  assert(settings.includes('export const ' + line + '\n'), line)
assert.deepEqual(JSON.parse(await read('package.json')).tessurix.devHosts, ['*.tunel.example'])
assert(settings.includes('export const cacheComponents = true\n'))
assert(settings.includes('export const partialPrefetching = true\n'))
{
  const stages = await read('src/pages/etapas/[lingua]/index.server.tsx').catch(() => read('src/pages/etapas/[lingua].server.tsx'))
  for (const text of ["prefetch = 'partial'", 'instant = false', "ensureStatic = 'prefetch'", 'navigation as espera', 'prefetch="full"', "useParams().get()['lingua']"]) assert(stages.includes(text), text)
}
const now = await read('src/pages/agora/index.server.tsx')
assert.match(now, /import \{[^}]*connection[^}]*io[^}]*\} from '@tessurix\/runtime'|import \{[^}]*io[^}]*connection[^}]*\} from '@tessurix\/runtime'/)
assert.match(now, /const Fixo = cache\(async \(\)\s*=> \{ return <i>fixo<\/i> \}, \{ key: 'app\/agora\/page#Fixo', life: 'default' \}\)/)
assert.match(await read('src/pages/_middleware.server.ts'), /export default middleware\(\(\) => \{\}\)/)
{
  const { distDir, hashSalt, external, agentRules, typescript } = JSON.parse(await read('package.json')).tessurix
  assert.deepEqual([distDir, hashSalt, external, agentRules, typescript], ['saida/site', 'sal', ['pacote-nativo'], false, undefined])
  const rules = await read('src/pages/_routes.server.ts')
  assert.match(rules, /export const crossOrigin = 'anonymous'\n/)
  assert.match(rules, /export const sri = \{ algorithm: 'sha512' \}\n/)
  assert.match(rules, /export const generateEtags = false\n/)
  assert(rules.includes("export const images = { remote: ['https://fotos.example/loja/**', 'https://**.cdn.example/', 'https://antigo.example/'], maxAge: 3600, allowSVG: true, sharp: { concurrency: 2, maxPixels: 9000000 }, widths: [64, 640, 1200] }\n"), rules)
  assert.doesNotMatch(rules, /reactStrictMode/)
  for (const text of ['typescript.tsconfigPath', 'instrumentationInject: importe', 'images.loaderFile']) assert.ok(report.includes(text), text)
}
assert(settings.includes("export const devIndicators = { position: 'top-right' }\n"))
assert.match(settings, /csp = \{ 'script-src': \['https:\/\/www\.googletagmanager\.com'\].*'frame-src': \['https:\/\/www\.youtube-nocookie\.com'\]/)
assert.match(await read('src/pages/_layout.server.tsx'), /<GoogleAnalytics gaId="G-XYZ" \/><\/div>/)
for (const [path, line] of [['avulsa/_layout.server.tsx', 'maxDuration = 120'], ['avulsa/index.server.tsx', "preferredRegion = 'gru1'"], ['api/hora/route.server.ts', 'maxDuration = 30']])
  assert((await read('src/pages/' + path)).includes('export const ' + line), path)
const home = await read('src/pages/index.server.tsx')
assert.match(home, /style="margin-top:4px;line-height:2"/)
assert.match(home, /prefetch="none"/)
assert.match(home, /scroll=\{false\}[\s\S]*<Form action="\/produtos\/7" class="busca" prefetch=\{false\} replace>/)
assert.match(home, /quality=\{80\}/)
assert.doesNotMatch(home, /Suspense|className="titulo/)
assert.match(await read('src/components/cartao.react.tsx'), /className=.*htmlFor/s)
assert.match(await read('src/components/cartao.tsx'), /class=.* for=.*stroke-width/s)
assert.match(await read('.env.example'), /^PUBLIC_NOME/m)
assert.deepEqual(JSON.parse(await read('package.json')).tessurix.files.sort(), ['tailwind.config.ts', 'textos'])
assert.equal(JSON.parse(await read('package.json')).dependencies.next, undefined)
// A second run never replaces work already done.
await writeFile(join(app, 'src/pages/index.server.tsx'), home + '// editado\n')
const again = migrate()
assert.equal(again.status, 1)
assert.match(again.stderr, /--force/)
assert.match(await read('src/pages/index.server.tsx'), /editado/)
const inside = spawnSync(process.execPath, [cli, 'migrate-next', app, '--write', '.'], { cwd: app, encoding: 'utf8' })
assert.equal(inside.status, 1)

const mirror = await fontMirror()
let result = build({ TESSURIX_GOOGLE_FONTS: mirror.url })
mirror.stop()
assert.equal(result.status, 0, result.stdout + result.stderr)
const browser = await launchBrowser()
const send = (base) => {
  const body = new FormData()
  body.append('call', JSON.stringify({ name: 'enviar', args: [{ value: 'x' }, { value: {} }, { form: true }] }))
  body.append('2.texto', 'direto')
  return (headers) => fetch(base + '/api/actions/lib-acoes', { method: 'POST', body, headers })
}
await serve('start', async (base) => {
  assert.equal((await send(base)({ 'x-tessurix-action': '1' })).status, 403, 'actions start closed')
  const moved = await fetch(base + '/antigo/7', { redirect: 'manual' })
  assert.deepEqual([moved.status, moved.headers.get('location')], [308, '/produtos/7'], 'rules of next.config')
  const late = (await (await fetch(base + '/tarde')).text()).replaceAll(/<!--.*?-->/g, '')
  const pictured = (await (await fetch(base + '/recados')).text()).split('</head>')[0]
  assert.match(pictured, /og:image" content="https:\/\/loja\.example\/_tessurix\/icon\/[a-f0-9]+\.png"[\s\S]*og:image:alt" content="O mural"/, 'opengraph-image.png')
  for (const name of ['dentro', 'fora']) assert.match(late, new RegExp('<u id="' + name + '">mapa ' + name + '</u>'), 'next/dynamic')
  const head = async (path) => (await (await fetch(base + path)).text()).split('</head>')[0]
  const wall = await head('/recados')
  for (const part of ['<title>Recados | Mural</title>', 'name="category" content="n0"', 'type="application/rss+xml" href="https://loja.example/rss"', 'site-verification" content="codigo"', 'rel="icon" type="image/svg+xml" href="/foto.svg"']) assert(wall.includes(part), part)
  assert.match(await head('/produtos/7'), /<title>Produto 7 \| Loja<\/title>.*og:image" content="https:\/\/loja\.example\/_tessurix\/og[^"]*".*og:image:alt" content="Produto"/s)
  const drawn = async (address) => {
    const res = await fetch(base + address.replaceAll('&amp;', '&'))
    assert.equal(res.headers.get('content-type'), 'image/png', address)
    const { data, info } = await sharp(Buffer.from(await res.arrayBuffer())).removeAlpha().raw().toBuffer({ resolveWithObject: true })
    return [info.width, info.height, ...data.subarray(-3)].join()
  }
  assert.equal(await drawn(/og:image" content="https:\/\/loja\.example([^"]+)"/.exec(await head('/produtos/7'))[1]), '200,100,0,0,255')
  assert.equal(await drawn(/rel="icon" type="image\/png" sizes="48x48" href="([^"]+)"/.exec(await head('/quadro'))[1]), '48,48,0,255,0')
  assert.equal(await drawn('/cartaz'), '30,20,255,0,0')
  assert.equal((await fetch(base + '/')).headers.get('x-loja'), 'sim')
  const guide = await (await fetch(base + '/guia')).text()
  assert.match(guide, /<title>Guia[\s\S]*<h1 class="guia">Guia<\/h1>[\s\S]*<strong>forte<\/strong>/)
  assert.match(await (await fetch(base + '/_tessurix/region?name=equipe&path=/recados&from=/quadro')).text(), /<section><h2>Recados aqui/)
  assert.match(await (await fetch(base + '/quadro')).text(), /<i id="aba">nada<\/i>[\s\S]*Quadro<\/h1>/)
  assert.match(await (await fetch(base + '/quadro/pessoa/7')).text(), /<i id="aba">pessoa<\/i>[\s\S]*<aside><div class="contents" data-tx-region="equipe"><section><h2>Pessoa (<!--sep-->)?7[\s\S]*<\/aside>[\s\S]*Quadro padrão<\/h1>/)
  const tela = await (await fetch(base + '/tela')).text()
  assert.match(tela, /name="viewport" content="width=900,initial-scale=1,user-scalable=no"/)
  assert.match(tela, /name="theme-color" content="navy"><meta data-tx-head name="color-scheme" content="dark">/)
  const sheet = await (await fetch(base + '/style.css')).text()
  assert.match(sheet, /\.parte \{\s*padding: 9px/)
  assert.match(sheet, /\.extra \{\s*color: rgb\(1, 2, 3\)/)
  assert.match(sheet, /_titulo\{color:#010203;padding:9px\}/)
  assert.match(await (await fetch(base + '/produtos/7')).text(), /<section class="modelo">[\s\S]*id="produto"/)
})
const route = 'src/pages/api/actions/lib-acoes.server.ts'
await writeFile(join(app, route), (await read(route)).replace('() => false', "(name) => name === 'enviar'"))
result = build()
assert.equal(result.status, 0, result.stdout + result.stderr)
await serve('start', async (base) => {
  const page = await browser.newPage()
  page.setDefaultTimeout(10000)
  const problems = []
  page.on('pageerror', (error) => problems.push(String(error)))
  page.on('console', (message) => message.type() === 'error' && !/favicon|status of (404|500)/.test(message.text()) && problems.push(message.text()))
  await page.route(/googletagmanager|ytimg|youtube-nocookie/, (route) => route.fulfill({ contentType: 'text/javascript', body: '' }))
  await page.goto(base + '/avulsa')
  // The server already sent the texts, so only this says that the buttons work.
  await ready(page)
  assert.deepEqual(await page.locator('main > img').evaluateAll((all) => all.map((el) => [el.alt, el.getAttribute('src'), el.decoding])), [['solta', '/foto.svg', 'async'], ['crua', '/foto.svg', 'sync']])
  await page.locator('#aviso', { hasText: 'dentro' }).waitFor()
  await page.getByRole('button', { name: 'Medir' }).click()
  assert.deepEqual(await page.evaluate(() => globalThis.dataLayer.map((item) => item[0] + ' ' + (typeof item[1] === 'string' ? item[1] : ''))), ['js ', 'config G-XYZ', 'event medido'])
  await page.getByRole('link', { name: 'Vídeo' }).click()
  await page.locator('iframe[title=Vídeo]').waitFor()
  await page.getByRole('link', { name: 'Parado' }).click()
  assert.equal(new URL(page.url()).pathname, '/avulsa')
  await page.goto(base)
  await ready(page)
  assert.equal(await page.title(), 'Loja')
  assert.equal(await page.locator('#lento').innerText(), 'Texto lido do disco')
  assert.equal(await page.locator('#html b').innerText(), 'pronto')
  assert.equal(await page.getAttribute('input[readonly]', 'tabindex'), '3')
  assert.equal(await page.locator('h1').evaluate((el) => getComputedStyle(el).color), 'rgb(18, 52, 86)')
  assert.equal(await page.locator('h1').evaluate((el) => getComputedStyle(el).marginTop), '4px')
  assert.equal(await page.locator('section').first().evaluate((el) => getComputedStyle(el).padding), '7px')
  await page.getByRole('button', { name: 'soma 0' }).click()
  await page.getByRole('button', { name: 'soma 2' }).waitFor()
  assert.match(await page.innerText('#contador'), /cliente[\s\S]*filho/)
  await page.getByRole('link', { name: 'Produto' }).click()
  await page.waitForURL('**/produtos/7?cor=azul')
  assert.equal(await page.innerText('#produto'), '7 azul')
  assert.equal(await page.title(), 'Produto 7 | Loja')
  const missing = await page.goto(base + '/produtos/0')
  assert.equal(missing.status(), 404)
  await page.getByText('Produto não encontrado').waitFor()
  const failed = await page.goto(base + '/produtos/9')
  assert.doesNotMatch(await failed.text(), /segredo do banco/)
  await page.getByRole('button', { name: /Tentar de novo/ }).waitFor()
  assert.deepEqual(await (await fetch(base + '/api/hora?q=1')).json(), { q: '1' })
  assert.equal((await fetch(base + '/api/pronto')).headers.get('x-tessurix-cache'), 'SSG')

  await page.goto(base + '/recados')
  await page.getByRole('button', { name: 'Enviar' }).click()
  await page.getByText('Escreva algo').waitFor()
  await page.fill('[name=texto]', 'novo')
  await page.getByRole('button', { name: 'Enviar' }).click()
  await page.getByText('a1:novo').waitFor()
  await page.getByText('Salvo novo').waitFor()
  await page.fill('[name=texto]', 'ir')
  await page.getByRole('button', { name: 'Enviar' }).click()
  await page.waitForURL(base + '/')
  // Closed to other sites, unknown names and large bodies.
  const post = send(base)
  assert.equal((await post({})).status, 403)
  const other = new FormData()
  other.append('call', JSON.stringify({ name: 'constructor', args: [] }))
  assert.equal((await fetch(base + '/api/actions/lib-acoes', { method: 'POST', body: other, headers: { 'x-tessurix-action': '1' } })).status, 404)
  const big = new FormData()
  big.append('call', 'x'.repeat(1100000))
  assert.equal((await fetch(base + '/api/actions/lib-acoes', { method: 'POST', body: big, headers: { 'x-tessurix-action': '1' } })).status, 413)
  assert.equal((await fetch(base + '/api/actions/lib-acoes', { method: 'POST', body: 'x', headers: { 'x-tessurix-action': '1' } })).status, 400)
  assert.deepEqual(problems, [])
})
await browser.close()
await rm(root, { recursive: true, force: true })
console.log('OK migration: a Next.js project converted, built and used in the browser')
