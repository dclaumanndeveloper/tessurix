// tessurix migrate-next --write: the internationalization guide of Next.js.
import assert from 'node:assert/strict'
import { mkdir, readFile, writeFile } from 'node:fs/promises'
import { dirname, join } from 'node:path'
import { spawnSync } from 'node:child_process'
import { installedApp } from './tools/installed-app.mjs'

const { app, root, cli, build, serve, remove } = await installedApp('migracao-idiomas', { '@tessurix/react': '' })
const files = {
  'package.json': JSON.stringify({ dependencies: { next: 'latest', react: '^19', negotiator: '^1.0.0', '@formatjs/intl-localematcher': '^0.8.0' }, devDependencies: { '@types/negotiator': '^0.6.4' } }),
  'tsconfig.json': '{ "compilerOptions": { "paths": { "@/*": ["./*"] } } }',
  'next.config.ts': 'export default {}',
  'i18n-config.ts': `export const i18n = { defaultLocale: 'en', locales: ['en', 'nl'] } as const
export type Locale = (typeof i18n)['locales'][number]
`,
  'proxy.ts': `import { NextResponse } from 'next/server'
import type { NextRequest } from 'next/server'
import { match } from '@formatjs/intl-localematcher'
import Negotiator from 'negotiator'
import { i18n } from './i18n-config'

function getLocale(request: NextRequest): string {
  const headers: Record<string, string> = {}
  request.headers.forEach((value, key) => (headers[key] = value))
  const locales = [...i18n.locales]
  const languages = new Negotiator({ headers }).languages(locales)
  return match(languages, locales, i18n.defaultLocale)
}

export function proxy(request: NextRequest) {
  const { pathname } = request.nextUrl
  const pathnameHasLocale = i18n.locales.some((locale) => pathname.startsWith(\`/\${locale}/\`) || pathname === \`/\${locale}\`)
  if (pathnameHasLocale) return
  const locale = getLocale(request)
  request.nextUrl.pathname = \`/\${locale}\${pathname}\`
  return NextResponse.redirect(request.nextUrl)
}

export const config = { matcher: ['/((?!_next).*)'] }
`,
  'dictionaries/en.json': '{ "products": { "cart": "Add to Cart" } }',
  'dictionaries/nl.json': '{ "products": { "cart": "Toevoegen aan Winkelwagen" } }',
  'app/[lang]/dictionaries.ts': `import 'server-only'

const dictionaries = {
  en: () => import('../../dictionaries/en.json').then((module) => module.default),
  nl: () => import('../../dictionaries/nl.json').then((module) => module.default),
}

export type Locale = keyof typeof dictionaries

export const hasLocale = (locale: string): locale is Locale => locale in dictionaries

export const getDictionary = async (locale: Locale) => dictionaries[locale]()
`,
  'app/[lang]/raiz.ts': `import { lang } from 'next/root-params'
export const idioma = async () => 'raiz ' + (await lang())
`,
  'app/[lang]/layout.tsx': `import type { Metadata } from 'next'
import { i18n } from '@/i18n-config'

export const metadata: Metadata = { title: 'Loja' }

export async function generateStaticParams() {
  return i18n.locales.map((locale) => ({ lang: locale }))
}

export default async function RootLayout({ children, params }: LayoutProps<'/[lang]'>) {
  const { lang } = await params
  return (
    <html lang={lang}>
      <body>{children}</body>
    </html>
  )
}
`,
  'app/[lang]/page.tsx': `import Link from 'next/link'
import { notFound } from 'next/navigation'
import { getDictionary, hasLocale } from './dictionaries'
import { idioma } from './raiz'
import Trocar from './trocar'

export default async function Page({ params }: PageProps<'/[lang]'>) {
  const { lang } = await params
  if (!hasLocale(lang)) notFound()
  const dict = await getDictionary(lang)
  return (
    <main>
      <button>{dict.products.cart}</button>
      <i>{await idioma()}</i>
      <Link href={\`/\${lang}/sobre\`}>Sobre</Link>
      <Trocar />
    </main>
  )
}
`,
  'app/[lang]/trocar.tsx': `'use client'
import Link from 'next/link'
import { usePathname } from 'next/navigation'
import { i18n, type Locale } from '../../i18n-config'
import textos from '../../dictionaries/en.json'

export default function Trocar() {
  const pathname = usePathname()
  const para = (locale: Locale) => {
    const partes = pathname.split('/')
    partes[1] = locale
    return partes.join('/')
  }
  return <ul title={textos.products.cart}>{i18n.locales.map((locale) => <li key={locale}><Link href={para(locale)}>{locale}</Link></li>)}</ul>
}
`,
  'app/[lang]/sobre/page.tsx': `export default async function Page({ params }: { params: Promise<{ lang: string }> }) {
  const { lang } = await params
  const textos = (await import(\`../../../dictionaries/\${lang}.json\`)).default
  return <h1>Sobre {lang} {textos.products.cart}</h1>
}
`,
}
const has = (text, ...parts) => parts.forEach((part) => assert(text.includes(part), part + '\n' + text))
try {
  for (const [path, text] of Object.entries(files)) {
    await mkdir(dirname(join(root, 'next', path)), { recursive: true })
    await writeFile(join(root, 'next', path), text)
  }
  const migrated = spawnSync(process.execPath, [cli, 'migrate-next', join(root, 'next'), '--write'], { cwd: app, encoding: 'utf8' })
  assert.equal(migrated.status, 0, migrated.stdout + migrated.stderr)
  const report = await readFile(join(app, 'MIGRACAO.md'), 'utf8').catch(() => migrated.stdout)
  if (process.env.VER) console.log(report)
  const installed = spawnSync(process.execPath, [process.env.npm_execpath, 'install', '--ignore-scripts', '--no-frozen-lockfile', '--prefer-offline'], { cwd: app, encoding: 'utf8' })
  assert.equal(installed.status, 0, installed.stdout + installed.stderr)
  const result = build()
  assert.equal(result.status, 0, result.stdout + result.stderr)
  await serve('start', async (base) => {
    const get = async (path, headers = {}) => {
      const answer = await fetch(base + path, { redirect: 'manual', headers })
      return { status: answer.status, to: answer.headers.get('location')?.replace(base, ''), html: (await answer.text()).replace(/<!--.*?-->/g, '') }
    }
    assert.deepEqual([(await get('/', { 'accept-language': 'nl-BE,en;q=0.5' })).to, (await get('/sobre')).to], ['/nl', '/en/sobre'])
    has((await get('/nl')).html, '<html lang="nl"', 'Toevoegen aan Winkelwagen', 'raiz nl', 'href="/nl/sobre"', '<title>Loja</title>', 'href="/en"', 'title="Add to Cart"')
    has((await get('/en/sobre')).html, '<html lang="en"', 'Sobre en Add to Cart')
  })
  // 'server-only' keeps a module out of the browser.
  const client = join(app, 'src/pages/react/segredo.client.tsx')
  await writeFile(client, "import {h} from '@tessurix/runtime'\nimport 'server-only'\nexport default function S(){return <b/>}\n")
  const refused = build()
  assert.notEqual(refused.status, 0)
  has(refused.stdout + refused.stderr, "imports 'server-only'")
  console.log('Migration of the internationalization guide of Next.js')
} finally {
  await remove()
}
