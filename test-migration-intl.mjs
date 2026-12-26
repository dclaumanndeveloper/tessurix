// migrate-next with next-intl: a project like the examples of the package, converted, checked, built and used in two languages.
import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { installedApp, launchBrowser } from './tools/installed-app.mjs'

const config = { compilerOptions: { baseUrl: '.', paths: { '@/*': ['./src/*'] }, strict: true, jsx: 'preserve', resolveJsonModule: true } }
const dependencies = { next: '16.5.3', react: '19.2.0', 'react-dom': '19.2.0', 'next-intl': '4.17.5' }
const texts = (value) => JSON.stringify(value, null, 2)
const full = {
  'package.json': texts({ name: 'textos', dependencies }),
  'tsconfig.json': texts(config),
  'next.config.ts': `import type { NextConfig } from 'next'
import createNextIntlPlugin from 'next-intl/plugin'

const withNextIntl = createNextIntlPlugin('./src/i18n/request.ts')
const nextConfig: NextConfig = { reactStrictMode: true }
export default withNextIntl(nextConfig)
`,
  'global.d.ts': `import { formats } from '@/i18n/request'
import { routing } from '@/i18n/routing'
import messages from './messages/en.json'

declare module 'next-intl' {
  interface AppConfig {
    Locale: (typeof routing.locales)[number]
    Messages: typeof messages
    Formats: typeof formats
  }
}
`,
  'messages/en.json': texts({
    Layout: { title: 'Shop', about: 'About us', item: 'Item', change: 'Change language', en: 'English', de: 'Deutsch' },
    Home: { title: 'Hello, {name}!', text: 'Read the <link>docs</link>', soon: 'Now {now, date, short}' },
    About: { title: 'About', count: '{n, plural, =0 {No people} one {# person} other {# people}}' },
    Counter: { label: 'Count: {n, number}', add: 'Add' },
    NotFound: { title: 'Page not found' },
    Error: { title: 'It failed' },
  }),
  'messages/de.json': texts({
    Layout: { title: 'Laden', about: 'Über uns', item: 'Artikel', change: 'Sprache wechseln', en: 'English', de: 'Deutsch' },
    Home: { title: 'Hallo, {name}!', text: 'Lies die <link>Doku</link>', soon: 'Jetzt {now, date, short}' },
    About: { title: 'Über', count: '{n, plural, =0 {Niemand} one {# Person} other {# Personen}}' },
    Counter: { label: 'Zähler: {n, number}', add: 'Mehr' },
    NotFound: { title: 'Seite nicht gefunden' },
    Error: { title: 'Es ging schief' },
  }),
  'src/i18n/routing.ts': `import { defineRouting } from 'next-intl/routing'

export const routing = defineRouting({
  // The languages of the site
  locales: ['en', 'de'],
  defaultLocale: 'en',
  localePrefix: 'as-needed',
  pathnames: {
    '/': '/',
    '/about': { en: '/about', de: '/ueber' },
    '/items/[id]': { en: '/items/[id]', de: '/artikel/[id]' },
  },
})
`,
  'src/i18n/navigation.ts': `import { createNavigation } from 'next-intl/navigation'
import { routing } from './routing'

export const { Link, getPathname, redirect, usePathname, useRouter } = createNavigation(routing)
`,
  'src/i18n/request.ts': `import { type Formats, hasLocale, IntlErrorCode } from 'next-intl'
import { getRequestConfig } from 'next-intl/server'
import { routing } from './routing'

export const formats = { dateTime: { short: { day: 'numeric', month: 'short', year: 'numeric' } } } satisfies Formats

export default getRequestConfig(async ({ requestLocale }) => {
  const requested = await requestLocale
  const locale = hasLocale(routing.locales, requested) ? requested : routing.defaultLocale
  return {
    locale,
    formats,
    timeZone: 'UTC',
    now: new Date('2026-01-02T03:04:05Z'),
    onError: (error) => { if (error.code !== IntlErrorCode.MISSING_MESSAGE) throw error },
    messages: (await import(\`../../messages/\${locale}.json\`)).default,
  }
})
`,
  'src/middleware.ts': `import createMiddleware from 'next-intl/middleware'
import { routing } from './i18n/routing'

export default createMiddleware(routing)
export const config = { matcher: '/((?!api|_next|_vercel|.*\\\\..*).*)' }
`,
  'src/app/[locale]/layout.tsx': `import type { Metadata } from 'next'
import { hasLocale, type Locale, NextIntlClientProvider } from 'next-intl'
import { getTranslations, setRequestLocale } from 'next-intl/server'
import { notFound } from 'next/navigation'
import type { ReactNode } from 'react'
import Navigation from '@/components/Navigation'
import { routing } from '@/i18n/routing'

type Props = { children: ReactNode; params: Promise<{ locale: string }> }

export function generateStaticParams() {
  return routing.locales.map((locale) => ({ locale }))
}
export async function generateMetadata({ params }: Omit<Props, 'children'>): Promise<Metadata> {
  const { locale } = await params
  const t = await getTranslations({ locale: locale as Locale, namespace: 'Layout' })
  return { title: t('title') }
}
export default async function LocaleLayout({ children, params }: Props) {
  const { locale } = await params
  if (!hasLocale(routing.locales, locale)) notFound()
  // Enable static rendering
  setRequestLocale(locale)
  return (
    <html lang={locale}>
      <body>
        <NextIntlClientProvider>
          <Navigation />
          {children}
        </NextIntlClientProvider>
      </body>
    </html>
  )
}
`,
  'src/app/[locale]/page.tsx': `import { type Locale, useFormatter, useNow, useTranslations } from 'next-intl'
import { setRequestLocale } from 'next-intl/server'
import { use } from 'react'
import Counter from '@/components/Counter'
import Title from '@/components/Title'
import { Link } from '@/i18n/navigation'

export default function Page({ params }: { params: Promise<{ locale: Locale }> }) {
  const { locale } = use(params)
  setRequestLocale(locale)
  const t = useTranslations('Home')
  const format = useFormatter()
  const now = useNow()
  return (
    <main>
      <Title>{t('title', { name: 'Ana' })}</Title>
      <p id="rich">{t.rich('text', { link: (chunks) => <Link className="doc" href="/about">{chunks}</Link> })}</p>
      <p id="when">{t('soon', { now })} {format.number(1234.5)}</p>
      <Link href={{ pathname: '/items/[id]', params: { id: '7' }, query: { from: 'home' } }}>7</Link>
      <Counter />
    </main>
  )
}
`,
  'src/app/[locale]/about/page.tsx': `import { getFormatter, getTranslations } from 'next-intl/server'

export default async function About() {
  const [t, format] = await Promise.all([getTranslations('About'), getFormatter()])
  return <main><h1>{t('title')}</h1><p>{[0, 1, 5].map((n) => t('count', { n })).join(', ')}</p><i>{format.list(['a', 'b'], { type: 'conjunction' })}</i></main>
}
`,
  'src/app/[locale]/items/[id]/page.tsx': `import { getLocale } from 'next-intl/server'
import { redirect } from '@/i18n/navigation'

export default async function Item({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  if (id === 'old') redirect({ href: '/about', locale: await getLocale() })
  if (id === 'english') redirect({ href: { pathname: '/items/[id]', params: { id: '1' } }, locale: 'en' })
  return <main><h1>#{id}</h1></main>
}
`,
  'src/app/[locale]/not-found.tsx': `import { useTranslations } from 'next-intl'
export default function NotFound() {
  const t = useTranslations('NotFound')
  return <h1>{t('title')}</h1>
}
`,
  'src/app/[locale]/[...rest]/page.tsx': `import { notFound } from 'next/navigation'
export default function CatchAll() {
  notFound()
}
`,
  'src/app/[locale]/error.tsx': `'use client'
import { useTranslations } from 'next-intl'
export default function Failure({ reset }: { error: Error; reset(): void }) {
  const t = useTranslations('Error')
  return <button onClick={reset}>{t('title')}</button>
}
`,
  'src/app/api/link/route.ts': `import { getTranslations } from 'next-intl/server'
import { getPathname } from '@/i18n/navigation'
export async function GET() {
  const t = await getTranslations({ locale: 'de', namespace: 'Layout' })
  return Response.json([getPathname({ locale: 'de', href: '/about' }), getPathname({ locale: 'en', href: '/' }), t('about')])
}
`,
  'src/components/Title.tsx': `import { useLocale } from 'next-intl'
import type { ReactNode } from 'react'
export default function Title({ children }: { children: ReactNode }) {
  return <h1 data-locale={useLocale()}>{children}</h1>
}
`,
  'src/components/Navigation.tsx': `import { useTranslations } from 'next-intl'
import LocaleSwitcher from './LocaleSwitcher'
import NavigationLink from './NavigationLink'
export default function Navigation() {
  const t = useTranslations('Layout')
  return <nav><NavigationLink href="/">{t('title')}</NavigationLink><NavigationLink href="/about">{t('about')}</NavigationLink><LocaleSwitcher /></nav>
}
`,
  'src/components/NavigationLink.tsx': `'use client'
import { useSelectedLayoutSegment } from 'next/navigation'
import type { ComponentProps } from 'react'
import { Link } from '@/i18n/navigation'
export default function NavigationLink({ href, ...rest }: ComponentProps<typeof Link>) {
  const segment = useSelectedLayoutSegment()
  const isActive = (segment ? '/' + segment : '/') === href
  return <Link aria-current={isActive ? 'page' : undefined} href={href} {...rest} />
}
`,
  'src/components/LocaleSwitcher.tsx': `'use client'
import { type Locale, useLocale, useTranslations } from 'next-intl'
import { useParams } from 'next/navigation'
import { type ChangeEvent, useTransition } from 'react'
import { usePathname, useRouter } from '@/i18n/navigation'
import { routing } from '@/i18n/routing'
export default function LocaleSwitcher() {
  const t = useTranslations('Layout')
  const locale = useLocale()
  const router = useRouter()
  const [isPending, startTransition] = useTransition()
  const pathname = usePathname()
  const params = useParams()
  function onChange(event: ChangeEvent<HTMLSelectElement>) {
    const nextLocale = event.target.value as Locale
    startTransition(() => {
      router.replace(
        // @ts-expect-error -- TypeScript will validate that only known \`params\`
        // are used in combination with a given \`pathname\`.
        { pathname, params },
        { locale: nextLocale },
      )
    })
  }
  return <label>{t('change')}<select id="language" data-page={pathname} disabled={isPending} onChange={onChange} value={locale}>{routing.locales.map((cur) => <option key={cur} value={cur}>{t(cur)}</option>)}</select></label>
}
`,
  'src/components/Counter.tsx': `'use client'
import { useTranslations } from 'next-intl'
import { useState } from 'react'
export default function Counter() {
  const t = useTranslations('Counter')
  const [n, set] = useState(1000)
  return <p id="counter"><b>{t('label', { n })}</b><button onClick={() => set(n + 1)}>{t('add')}</button></p>
}
`,
}
// Without languages in the address: the one of a cookie.
const cookie = {
  'package.json': texts({ name: 'biscoito', dependencies }),
  'tsconfig.json': texts({ compilerOptions: { ...config.compilerOptions, paths: { '@/*': ['./*'] } } }),
  'next.config.mjs': `import createNextIntlPlugin from 'next-intl/plugin'\nexport default createNextIntlPlugin()({})\n`,
  'messages/pt.json': texts({ Home: { title: 'Olá' } }),
  'messages/en.json': texts({ Home: { title: 'Hello' } }),
  'i18n/request.ts': `import { cookies } from 'next/headers'
import { getRequestConfig } from 'next-intl/server'
export default getRequestConfig(async () => {
  const locale = (await cookies()).get('idioma')?.value ?? 'pt'
  return { locale, messages: (await import(\`../messages/\${locale}.json\`)).default }
})
`,
  'proxy.ts': `import createMiddleware from 'next-intl/middleware'
import { type NextRequest } from 'next/server'
const handleI18n = createMiddleware({ locales: ['pt', 'en'], defaultLocale: 'pt', localePrefix: 'never' })
export default function proxy(request: NextRequest) {
  const response = handleI18n(request)
  response.headers.set('x-pagina', request.nextUrl.pathname)
  return response
}
`,
  'app/layout.tsx': `import { NextIntlClientProvider } from 'next-intl'
import { getLocale, getMessages } from 'next-intl/server'
export default async function Layout({ children }: { children: React.ReactNode }) {
  const locale = await getLocale()
  const messages = await getMessages()
  return <html lang={locale}><body><NextIntlClientProvider locale={locale} messages={messages}>{children}</NextIntlClientProvider></body></html>
}
`,
  'app/page.tsx': `import { useTranslations } from 'next-intl'
export default function Page() { return <h1>{useTranslations('Home')('title')}</h1> }
`,
}

async function convert(name, files, check) {
  const next = await mkdtemp(join(tmpdir(), 'tessurix-next-intl-'))
  const made = await installedApp(name, { '@tessurix/react': '', react: '^19', 'react-dom': '^19', '@types/react': '^19', '@types/react-dom': '^19' })
  try {
    for (const [path, text] of Object.entries(files)) {
      await mkdir(dirname(join(next, path)), { recursive: true })
      await writeFile(join(next, path), text)
    }
    const done = spawnSync(process.execPath, [made.cli, 'migrate-next', next, '--write', '.'], { cwd: made.app, encoding: 'utf8' })
    assert.equal(done.status, 0, done.stdout + done.stderr)
    const read = (path) => readFile(join(made.app, path), 'utf8')
    await check({ ...made, read, report: await read('MIGRACAO-NEXT.md') })
  } finally {
    await rm(next, { recursive: true })
    await made.remove()
  }
}
const has = (text, ...parts) => parts.forEach((part) => assert(text.includes(part), part + '\n' + text))
const plain = (html) => html.replace(/<!--.*?-->| data-prefetch="\w+"|<style.*?<\/style>/gs, '')

await convert('textos', full, async ({ read, report, build, serve }) => {
  if (process.env.SHOW) for (const path of ['src/pages/_intl.server.ts', 'src/pages/_routes.server.ts', 'src/i18n/routing.ts', 'src/intl-types.d.ts', 'src/pages/[locale]/_layout.server.tsx', 'src/pages/[locale]/index.server.tsx', 'src/pages/[locale]/items/[id]/index.server.tsx', 'src/components/LocaleSwitcher.tsx']) console.log('--- ' + path + '\n' + (await read(path)))
  if (process.env.SHOW) console.log(report)
  has(await read('src/i18n/routing.ts'), 'as const satisfies I18n', "prefix: 'as-needed'", "cookie: 'NEXT_LOCALE'")
  has(await read('src/pages/_routes.server.ts'), 'export const i18n = routing')
  await assert.rejects(read('src/i18n/navigation.ts'))
  await assert.rejects(read('src/pages/_middleware.server.ts'))
  assert.doesNotMatch(await read('src/pages/[locale]/_layout.server.tsx'), /RequestLocale|next-intl/)
  assert.doesNotMatch(await read('package.json'), /next-intl/)
  // Nothing of this project needs a hand.
  assert.doesNotMatch(report, /sem equivalente|só existe|next-intl/)
  const done = build()
  assert.equal(done.status, 0, done.stdout + done.stderr)
  await serve('start', async (base, log) => {
    const page = async (path, status = 200) => {
      const answer = await fetch(base + path, { redirect: 'manual' })
      assert.equal(answer.status, status, path + log())
      return plain(await answer.text())
    }
    const goes = async (path, to) => assert.equal((await fetch(base + path, { redirect: 'manual' })).headers.get('location'), to, path)
    has(await page('/'), '<html lang="en"', '<title>Shop</title>', '<h1 data-locale="en">Hello, Ana!</h1>', '<p id="rich">Read the <a class="doc" href="/about">docs</a></p>', 'Now Jan 2, 2026 1,234.5', 'href="/items/7?from=home"', 'Count: 1,000')
    has(await page('/de'), '<html lang="de"', '<title>Laden</title>', 'Hallo, Ana!', 'href="/de/ueber">Doku</a>', '2. Jan. 2026 1.234,5', 'href="/de/artikel/7?from=home"', 'Zähler: 1.000')
    has(await page('/about'), 'No people, 1 person, 5 people', '<i>a and b</i>')
    has(await page('/de/ueber'), 'Niemand, 1 Person, 5 Personen', '<i>a und b</i>')
    has(await page('/de/nada', 404), 'Seite nicht gefunden')
    await goes('/de/about', '/de/ueber')
    await goes('/de/artikel/old', '/de/ueber')
    await goes('/de/artikel/english', '/items/1')
    assert.deepEqual(await (await fetch(base + '/api/link')).json(), ['/de/ueber', '/', 'Über uns'])
    const browser = await launchBrowser()
    try {
      const view = await browser.newPage({ locale: 'en-US' })
      const problems = []
      view.on('pageerror', (error) => problems.push(error.stack))
      view.on('console', (item) => item.type() === 'error' && !item.location().url.endsWith('/favicon.ico') && problems.push(item.text() + item.location().url))
      await view.goto(base + '/items/3')
      await view.waitForFunction(() => performance.getEntriesByName('tessurix:boot').length, null, { timeout: 15000 }).catch((error) => Promise.reject(Error(error.message + problems + log())))
      await view.evaluate(() => (window.kept = true))
      assert.equal(await view.locator('#language').getAttribute('data-page'), '/items/[id]')
      await view.locator('#language').selectOption('de')
      await view.waitForURL(base + '/de/artikel/3')
      await view.locator('label', { hasText: 'Sprache wechseln' }).waitFor()
      await view.locator('nav a', { hasText: 'Laden' }).click()
      await view.waitForURL(base + '/de')
      await view.locator('#counter button').click()
      await view.locator('#counter b', { hasText: 'Zähler: 1.001' }).waitFor()
      assert.equal(await view.evaluate(() => window.kept), true)
      assert.deepEqual(problems, [])
    } finally {
      await browser.close()
    }
  })
})

await convert('biscoito', cookie, async ({ read, report, build, serve }) => {
  has(report, "localePrefix: 'never'")
  assert.doesNotMatch(await read('src/pages/_routes.server.ts'), /export const i18n/)
  const done = build()
  assert.equal(done.status, 0, done.stdout + done.stderr)
  await serve('start', async (base, log) => {
    const first = await fetch(base + '/')
    has(plain(await first.text()) + log(), '<html lang="pt"', '<h1>Olá</h1>')
    assert.equal(first.headers.get('x-pagina'), '/')
    has(plain(await (await fetch(base + '/', { headers: { cookie: 'idioma=en' } })).text()), '<html lang="en"', '<h1>Hello</h1>')
  })
})
// One address for all the languages, with the folder [locale].
const never = {
  ...cookie,
  'i18n/request.ts': `import { getRequestConfig } from 'next-intl/server'
import { hasLocale } from 'next-intl'
import { routing } from './routing'
export default getRequestConfig(async ({ requestLocale }) => {
  const asked = await requestLocale
  const locale = hasLocale(routing.locales, asked) ? asked : routing.defaultLocale
  return { locale, messages: (await import(\`../messages/\${locale}.json\`)).default }
})
`,
  'i18n/routing.ts': `import { defineRouting } from 'next-intl/routing'
export const routing = defineRouting({ locales: ['pt', 'en'], defaultLocale: 'pt', localePrefix: { mode: 'never', prefixes: { en: '/ingles' } } })
`,
  'i18n/navigation.ts': `import { createNavigation } from 'next-intl/navigation'
import { routing } from './routing'
export const { Link, redirect, usePathname, useRouter, getPathname } = createNavigation(routing)
`,
  'proxy.ts': `import createMiddleware from 'next-intl/middleware'
import { routing } from './i18n/routing'
export default createMiddleware(routing)
export const config = { matcher: ['/((?!api|_next|.*\\\\..*).*)'] }
`,
  'app/[locale]/layout.tsx': cookie['app/layout.tsx'],
  'app/[locale]/page.tsx': `import { useTranslations } from 'next-intl'
import { Link } from '../../i18n/navigation'
export default function Page() { return <h1>{useTranslations('Home')('title')} <Link href="/" locale="en">English</Link></h1> }
`,
}
for (const path of ['app/layout.tsx', 'app/page.tsx']) delete never[path]
await convert('sem-prefixo', never, async ({ read, build, serve }) => {
  has(await read('src/i18n/routing.ts'), "prefix: 'never'", "prefixes: { en: '/ingles' }")
  const done = build()
  assert.equal(done.status, 0, done.stdout + done.stderr)
  await serve('start', async (base, log) => {
    has(plain(await (await fetch(base + '/')).text()) + log(), '<html lang="pt"', '<h1>Olá', 'href="/ingles"')
    const chosen = await fetch(base + '/ingles', { redirect: 'manual' })
    assert.deepEqual([chosen.headers.get('location'), /^[^;]*/.exec(chosen.headers.get('set-cookie'))[0]], ['/', 'NEXT_LOCALE=en'])
    has(plain(await (await fetch(base + '/', { headers: { cookie: 'NEXT_LOCALE=en' } })).text()), '<html lang="en"', '<h1>Hello')
  })
})
// Texts written in the components.
const inline = (format) => ({
  ...never,
  'next.config.ts': `import createNextIntlPlugin from 'next-intl/plugin'
const withNextIntl = createNextIntlPlugin({ experimental: { srcPath: './', extract: true, messages: { path: './messages', format: '${format}', locales: 'infer', sourceLocale: 'pt' } } })
export default withNextIntl({})
`,
  'i18n/request.ts': never['i18n/request.ts'].replace('.json', '.' + format),
  'i18n/routing.ts': `import { defineRouting } from 'next-intl/routing'
export const routing = defineRouting({ locales: ['pt', 'en'], defaultLocale: 'pt' })
`,
  'app/[locale]/page.tsx': `import { getExtracted } from 'next-intl/server'
import { useExtracted } from 'next-intl'
import Soma from '../../components/soma'
export async function generateMetadata() { const t = await getExtracted('Pagina'); return { title: t('Loja') } }
function Texto() {
  const t = useExtracted()
  return <p>{t.rich('Leia os <b>termos</b>', { b: (partes) => <b>{partes}</b> })}</p>
}
export default async function Page() {
  const [t] = await Promise.all([getExtracted(), null])
  return <main><h1>{t('Olá, {nome}!', { nome: 'Bia' })}</h1><Texto /><Soma /></main>
}
`,
  'components/soma.tsx': `'use client'
import { useExtracted } from 'next-intl'
import { useMemo, useState } from 'react'
export default function Soma() {
  const t = useExtracted()
  const [n, setN] = useState(1)
  const nome = useMemo(() => t({ id: 'soma.nome', message: 'Mais', description: 'Botão' }), [t])
  return <button type="button" onClick={() => setN(n + 1)}>{nome} {t({ message: '{n, plural, one {# item} other {# itens}}', values: { n } })}</button>
}
`,
})
const known = {}
for (const format of ['json', 'po']) {
  const project = inline(format)
  for (const path of ['messages/pt.json', 'messages/en.json']) delete project[path]
  const { keyOf } = await import('./tools/extract-messages.mjs')
  assert.equal(keyOf('Look ma, no keys!'), 'VgH3tb')
  known.pt = [[keyOf('Olá, {nome}!'), 'Olá, {nome}!'], [keyOf('Texto que saiu'), 'Texto que saiu'], ['soma.nome', 'Mais']]
  known.en = [[keyOf('Olá, {nome}!'), 'Hello, {nome}!'], [keyOf('Texto que saiu'), 'Gone text'], ['soma.nome', 'Add']]
  for (const [locale, list] of Object.entries(known))
    project['messages/' + locale + '.' + format] = format === 'json'
      ? texts(Object.fromEntries(list.map(([key, text]) => (key === 'soma.nome' ? ['soma', { nome: text }] : [key, text]))))
      : 'msgid ""\nmsgstr ""\n"Language: ' + locale + '\\n"\n\n' + list.map(([key, text], i) => `#: app/page.tsx\nmsgctxt "${key}"\nmsgid "${known.pt[i][1]}"\nmsgstr ""\n"${text}"\n`).join('\n')
  await convert('escritos-' + format, project, async ({ read, build, serve }) => {
    const done = build()
    assert.equal(done.status, 0, done.stdout + done.stderr)
    has(done.stdout, '3 textos sem tradução em en')
    const [pt, en] = [JSON.parse(await read('src/messages/pt.json')), JSON.parse(await read('src/messages/en.json'))]
    const plural = '{n, plural, one {# item} other {# itens}}'
    assert.deepEqual(pt, { [keyOf('Olá, {nome}!')]: 'Olá, {nome}!', soma: { nome: 'Mais' }, [keyOf(plural)]: plural, Pagina: { [keyOf('Loja')]: 'Loja' }, [keyOf('Leia os <b>termos</b>')]: 'Leia os <b>termos</b>' })
    assert.deepEqual([en[keyOf('Olá, {nome}!')], en.soma.nome, en.Pagina[keyOf('Loja')], en[keyOf('Texto que saiu')]], ['Hello, {nome}!', 'Add', '', undefined])
    await serve('start', async (base, log) => {
      has(plain(await (await fetch(base + '/en')).text()) + log(), '<h1>Hello, Bia!</h1>', '<p>Leia os <b>termos</b></p>', 'Add 1 item', '<title>Loja</title>')
      const browser = await launchBrowser()
      try {
        const page = await browser.newPage({ locale: 'pt-BR' })
        await page.goto(base + '/pt')
        await page.waitForFunction(() => performance.getEntriesByName('tessurix:boot').length)
        await page.click('button')
        await page.waitForFunction(() => document.querySelector('button').textContent === 'Mais 2 itens')
      } finally {
        await browser.close()
      }
    })
  })
}
console.log('migrate-next with next-intl: texts, languages in the address, navigation, types and cookie')
