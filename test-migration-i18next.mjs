// migrate-next: next-i18next, with a package that has its shape and the real i18next. In the App Router useT() and <I18nProvider> have a version
// for the server, and the language comes from the folder. In the Pages Router the texts are read from public/ while the site runs.
import assert from 'node:assert/strict'
import { cp, mkdir, readFile, rm, writeFile } from 'node:fs/promises'
import { spawnSync } from 'node:child_process'
import { dirname, join } from 'node:path'
import { installedApp, launchBrowser } from './tools/installed-app.mjs'

const { app, root, cli, put, build, serve, remove } = await installedApp('migracao-i18next', {
  '@tessurix/react': '', react: '^19', 'react-dom': '^19', '@types/react': '^19', '@types/react-dom': '^19', '@types/node': '^24', i18next: '^26', 'react-i18next': '^17',
})
const texts = {
  'public/locales/pt/common.json': '{"titulo":"Padaria","rodape":"Feito aqui"}',
  'public/locales/pt/home.json': '{"ola":"Olá, {{nome}}","paes_one":"{{count}} pão","paes_other":"{{count}} pães","rico":"Muito <b>bom</b>","sobre":"Sobre nós"}',
  'public/locales/en/common.json': '{"titulo":"Bakery","rodape":"Made here"}',
  'public/locales/en/home.json': '{"ola":"Hello, {{nome}}","paes_one":"{{count}} loaf","paes_other":"{{count}} loaves","rico":"Very <b>good</b>","sobre":"About us"}',
}
const shared = {
  'package.json': JSON.stringify({ name: 'padaria', dependencies: { next: '^16', react: '^19', 'react-dom': '^19', 'next-i18next': '^16', i18next: '^26', 'react-i18next': '^17' } }),
  'tsconfig.json': JSON.stringify({ compilerOptions: { jsx: 'preserve', strict: true, paths: { '@/*': ['./*'] } } }),
  ...texts,
}
const counter = (from) => `'use client'
import { useState } from 'react'
import { useT } from '${from}'
export function Conta() { const [n, setN] = useState(1); const { t } = useT('home'); return <button id="conta" onClick={() => setN(n + 1)}>{t('paes', { count: n })}</button> }`
/** provider: how the layout writes <I18nProvider>. */
const appRouter = (provider) => ({
  ...shared,
  'i18n.config.ts': `import { defineConfig } from 'next-i18next'
export default defineConfig({ supportedLngs: ['pt', 'en'], fallbackLng: 'pt', ns: ['common', 'home'], resourceLoader: (lng, ns) => import(\`./public/locales/\${lng}/\${ns}.json\`) })`,
  'i18n.server.ts': `import { initServerI18next } from 'next-i18next/server'
import i18nConfig from './i18n.config'
export const { getT, getResources, generateI18nStaticParams } = initServerI18next(i18nConfig)`,
  'components/conta.tsx': counter('next-i18next/client'),
  'components/footer.tsx': `import { useT } from 'next-i18next/client'
export function Footer() { const { t } = useT('common'); return <footer>{t('rodape')}</footer> }`,
  'components/troca.tsx': `'use client'
import { useChangeLanguage, useT } from 'next-i18next/client'
export function Troca() { const muda = useChangeLanguage(); const { i18n } = useT(); return <button id="troca" onClick={() => muda(i18n.language === 'pt' ? 'en' : 'pt')}>{i18n.language}</button> }`,
  'app/[lng]/layout.tsx': `import { I18nProvider } from 'next-i18next/client'
import Link from 'next/link'
import { getT, getResources, generateI18nStaticParams } from '@/i18n.server'
import { Footer } from '@/components/footer'
import { Troca } from '@/components/troca'
export async function generateStaticParams() { return generateI18nStaticParams() }
export async function generateMetadata() { const { t } = await getT(); return { title: t('titulo') } }
export default async function Layout({ children, params }: { children: React.ReactNode; params: Promise<{ lng: string }> }) {
  const { lng } = await params
  const { i18n } = await getT()
  const resources = getResources(i18n)
  return <html lang={lng}><body data-n={Object.keys(resources).length}><${provider}><nav><Link href={\`/\${lng}\`}>Home</Link> <Link href={\`/\${lng}/sobre\`}>Sobre</Link></nav>{children}<Troca /><Footer /></I18nProvider></body></html>
}`,
  'app/[lng]/page.tsx': `import { Trans } from 'next-i18next/client'
import { getT } from '@/i18n.server'
import { Conta } from '@/components/conta'
export default async function Page() {
  const { t, lng } = await getT('home')
  return <main><h1>{t('ola', { nome: 'Ana' })}</h1><p id="paes">{t('paes', { count: 3 })} {lng}</p><p id="rico"><Trans t={t} i18nKey="rico" components={{ b: <strong /> }} /></p><Conta /></main>
}`,
  'app/[lng]/sobre/page.tsx': `import { getT } from '@/i18n.server'
export default async function Sobre() { const { t } = await getT(['home']); return <h1>{t('sobre')}</h1> }`,
})
const pagesRouter = {
  ...shared,
  'next-i18next.config.js': "module.exports = { i18n: { defaultLocale: 'pt', locales: ['pt', 'en'] } }",
  'next.config.js': "const { i18n } = require('./next-i18next.config')\nmodule.exports = { i18n, reactStrictMode: true }",
  'components/topo.tsx': `import Link from 'next/link'
import { useRouter } from 'next/router'
import { useTranslation } from 'next-i18next/pages'
export function Topo() { const { t } = useTranslation('common'); const r = useRouter(); return <header><b id="titulo">{t('titulo')}</b> <Link href="/sobre">Sobre</Link> <Link href={r.asPath} locale={r.locale === 'pt' ? 'en' : 'pt'}>Trocar</Link></header> }`,
  'pages/_app.tsx': `import type { AppProps } from 'next/app'
import { appWithTranslation } from 'next-i18next/pages'
import { Topo } from '../components/topo'
function App({ Component, pageProps }: AppProps) { return <><Topo /><Component {...pageProps} /></> }
export default appWithTranslation(App)`,
  'pages/index.tsx': `import { useState } from 'react'
import type { GetStaticProps } from 'next'
import { Trans, useTranslation } from 'next-i18next/pages'
import { serverSideTranslations } from 'next-i18next/pages/serverSideTranslations'
export const getStaticProps: GetStaticProps = async ({ locale }) => ({ props: { ...(await serverSideTranslations(locale ?? 'pt', ['common', 'home'])) } })
export default function Home() { const { t } = useTranslation('home'); const [n, setN] = useState(1); return <main><h1>{t('ola', { nome: 'Ana' })}</h1><button id="conta" onClick={() => setN(n + 1)}>{t('paes', { count: n })}</button><p id="rico"><Trans t={t} i18nKey="rico" components={{ b: <strong /> }} /></p></main> }`,
  'pages/sobre.tsx': `import type { GetServerSideProps } from 'next'
import { useTranslation } from 'next-i18next/pages'
import { serverSideTranslations } from 'next-i18next/pages/serverSideTranslations'
export const getServerSideProps: GetServerSideProps = async ({ locale }) => ({ props: { ...(await serverSideTranslations(locale!, ['common', 'home'])) } })
export default function Sobre() { const { t } = useTranslation('home'); return <h1>{t('sobre')}</h1> }`,
}
const at = (name) => ({ types: `./${name}.d.ts`, default: `./${name}.js` })
const library = {
  'package.json': JSON.stringify({
    name: 'next-i18next', version: '16.0.0', type: 'module',
    exports: { '.': at('index'), './server': at('server'), './client': { 'react-server': { types: './client.d.ts', default: './client.react-server.js' }, ...at('client') }, './pages': at('pages'), './pages/serverSideTranslations': at('translations') },
    peerDependencies: { next: '*', react: '*', i18next: '*', 'react-i18next': '*' },
  }),
  'index.js': 'export const defineConfig = (config) => config',
  'index.d.ts': `export interface I18nConfig { supportedLngs: string[]; fallbackLng: string; ns: string[]; defaultNS?: string; localePath?: string; localeStructure?: string; localeExtension?: string; resourceLoader(lng: string, ns: string): Promise<unknown> }
export declare function defineConfig(config: I18nConfig): I18nConfig`,
  'server.js': `import { createInstance } from 'i18next'
import { cookies, headers } from 'next/headers'
const registry = globalThis[Symbol.for('next-i18next.server')] ??= { state: null }
async function shared() {
  const { config } = registry.state
  return registry.state.ready ??= (async () => {
    const resources = {}
    for (const lng of config.supportedLngs) for (const ns of config.ns) (resources[lng] ??= {})[ns] = (await config.resourceLoader(lng, ns)).default
    const i18n = createInstance()
    await i18n.init({ ...config, resources, interpolation: { escapeValue: false } })
    return i18n
  })()
}
export async function getT(ns, options = {}) {
  const { config } = registry.state
  // Only the page knows the folder of its address.
  const lng = options.lng ?? (await (await import('next/root-params')).lng?.()) ?? (await headers()).get('x-lng') ?? (await cookies()).get('i18next')?.value ?? config.fallbackLng
  const i18n = await shared()
  return { t: i18n.getFixedT(lng, ns, options.keyPrefix), i18n, lng }
}
export function getResources(i18n, names = i18n.options.ns, languages = i18n.options.supportedLngs.filter((lng) => lng !== 'cimode')) {
  return Object.fromEntries(languages.map((lng) => [lng, Object.fromEntries(names.map((ns) => [ns, i18n.getResourceBundle(lng, ns)]))]))
}
export function initServerI18next(config) {
  registry.state ??= { config: { defaultNS: 'common', localePath: '/locales', localeStructure: '{{lng}}/{{ns}}', localeExtension: 'json', ...config } }
  return { getT, getResources, generateI18nStaticParams: () => config.supportedLngs.map((lng) => ({ lng })) }
}`,
  'server.d.ts': `import type { i18n, Resource, TFunction } from 'i18next'
import type { I18nConfig } from './index.js'
export declare function getT(ns?: string | string[], options?: { lng?: string; keyPrefix?: string }): Promise<{ t: TFunction; i18n: i18n; lng: string }>
export declare function getResources(i18n: i18n, names?: string[], languages?: string[]): Resource
export declare function initServerI18next(config: I18nConfig): { getT: typeof getT; getResources: typeof getResources; generateI18nStaticParams(): { lng: string }[] }`,
  'client.react-server.js': `export { Trans } from 'react-i18next/TransWithoutContext'
export { useChangeLanguage } from './client.js'
export function useT() { throw Error('the version of the server') }
export function I18nProvider() { throw Error('the version of the server') }`,
  'client.js': `'use client'
import { createElement, useEffect, useState } from 'react'
import { createInstance } from 'i18next'
import { I18nextProvider, initReactI18next, Trans, useTranslation } from 'react-i18next'
import { useRouter } from 'next/navigation'
export { Trans, useTranslation as useT }
export function I18nProvider({ children, language, resources, defaultNS = 'common', fallbackLng }) {
  const [i18n] = useState(() => {
    const made = createInstance()
    made.use(initReactI18next).init({ lng: language, resources, defaultNS, fallbackLng: fallbackLng ?? language, interpolation: { escapeValue: false }, react: { useSuspense: false } })
    return made
  })
  useEffect(() => { if (i18n.language !== language) i18n.changeLanguage(language) }, [i18n, language, resources])
  return createElement(I18nextProvider, { i18n }, children)
}
export function useChangeLanguage() {
  const { i18n } = useTranslation()
  const router = useRouter()
  return async (lng) => {
    document.cookie = 'i18next=' + lng + ';path=/'
    if (i18n.getDataByLanguage(lng)) await i18n.changeLanguage(lng)
    router.refresh()
  }
}`,
  'client.d.ts': `import type { ReactNode, JSX } from 'react'
import type { Resource } from 'i18next'
export { Trans, useTranslation as useT } from 'react-i18next'
export interface I18nProviderProps { children: ReactNode; language: string; resources?: Resource; supportedLngs?: string[]; defaultNS?: string; fallbackLng?: string; localePath?: string; localeStructure?: string; localeExtension?: string }
export declare function I18nProvider(props: Omit<I18nProviderProps, 'language'> & { language?: string }): JSX.Element
export declare function useChangeLanguage(): (lng: string) => Promise<void>`,
  'pages.js': `import { createElement, useMemo } from 'react'
import { createInstance } from 'i18next'
import { I18nextProvider, initReactI18next, Trans, useTranslation } from 'react-i18next'
export { Trans, useTranslation }
export const appWithTranslation = (App) => function Translated(props) {
  const { locale } = props.router
  const texts = props.pageProps?._nextI18Next
  const i18n = useMemo(() => {
    if (!process.browser && typeof window === 'undefined' && !texts) throw Error('no texts')
    const made = createInstance()
    made.use(initReactI18next).init({ lng: locale, resources: texts?.store, defaultNS: 'common', interpolation: { escapeValue: false }, react: { useSuspense: false } })
    return made
  }, [locale, texts])
  return createElement(I18nextProvider, { i18n }, createElement(App, { key: locale, ...props }))
}`,
  'pages.d.ts': `import type { ComponentType, JSX } from 'react'
import type { AppProps } from 'next/app'
export { Trans, useTranslation } from 'react-i18next'
export declare function appWithTranslation<Props extends AppProps>(App: ComponentType<Props>): ComponentType<Omit<Props, keyof AppProps> & AppProps>`,
  'translations.js': `import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { pathToFileURL } from 'node:url'
export async function serverSideTranslations(locale, names) {
  // While the site runs, from its folder.
  const { i18n } = (await import(/* webpackIgnore: true */ pathToFileURL(resolve('./next-i18next.config.js')).href)).default
  if (!i18n.locales.includes(locale)) throw Error('language ' + locale)
  const texts = Object.fromEntries(names.map((ns) => [ns, JSON.parse(readFileSync(resolve('./public/locales', locale, ns + '.json'), 'utf8'))]))
  return { _nextI18Next: { store: { [locale]: texts } } }
}`,
  'translations.d.ts': 'export declare function serverSideTranslations(locale: string, names: string[]): Promise<Record<string, unknown>>',
}
const write = async (folder, list) => {
  for (const [name, text] of Object.entries(list)) {
    await mkdir(dirname(join(folder, name)), { recursive: true })
    await writeFile(join(folder, name), text)
  }
}
/** Converts the project in place of the last one, and builds it. Returns what the build shows. */
async function convert(name, files) {
  const next = join(root, name)
  await write(next, files)
  await write(join(next, 'node_modules/next-i18next'), library)
  for (const folder of ['src', 'public', 'next-i18next.config.js']) await rm(join(app, folder), { recursive: true, force: true })
  await cp(join(root, 'start'), join(app, 'src'), { recursive: true })
  const wrote = spawnSync(process.execPath, [cli, 'migrate-next', next, '--write', '.', '--force'], { cwd: app, encoding: 'utf8' })
  assert.equal(wrote.status, 0, wrote.stdout + wrote.stderr)
  assert.match(await readFile(join(app, 'MIGRACAO-NEXT.md'), 'utf8'), /\. 0 itens para conferir/)
  const made = build()
  assert.equal(made.status, 0, made.stdout + made.stderr)
  return made.stdout
}
const browser = await launchBrowser()
const visit = (run) => async (base, log) => {
  const page = await browser.newPage({ locale: 'pt-BR' })
  const problems = []
  page.on('pageerror', (error) => problems.push(String(error)))
  page.on('console', (message) => message.type() === 'error' && !message.location().url.endsWith('/favicon.ico') && problems.push(message.text()))
  const open = async (path) => {
    await page.goto(base + path)
    await page.waitForFunction(() => performance.getEntriesByName('tessurix:boot').length)
  }
  const link = (name) => page.getByRole('link', { name, exact: true }).click()
  const heading = (name) => page.getByRole('heading', { name, exact: true }).waitFor()
  try {
    await run({ base, page, open, link, heading, text: (id) => page.locator(id).textContent() })
  } catch (error) {
    error.message += '\n' + problems.join('\n') + log()
    throw error
  }
  assert.deepEqual(problems, [])
  await page.close()
}
/** bare: the provider received only the language of the page. */
const inFolders = (bare) => visit(async ({ base, page, open, link, heading, text }) => {
  const html = await (await fetch(base + '/en')).text()
  assert.match(html, /<html lang="en"/)
  assert.match(html, /<title>Bakery<\/title>/)
  assert.match(html, /1 loaf[\s\S]*Made here/)
  await open('/pt')
  await heading('Olá, Ana')
  assert.deepEqual([await text('#paes'), await page.locator('#rico').innerHTML().then((all) => all.includes('<strong>bom</strong>')), await text('footer'), await text('#troca')], ['3 pães pt', true, 'Feito aqui', 'pt'])
  await page.locator('#conta').click()
  await page.locator('#conta', { hasText: '2 pães' }).waitFor()
  await link('Sobre')
  await heading('Sobre nós')
  if (bare) return
  // The address keeps the language of the server. The components of the browser change, and so do the ones that arrive later.
  await page.locator('#troca').click()
  await page.locator('#troca', { hasText: 'en' }).waitFor()
  await link('Home')
  await heading('Olá, Ana')
  await page.locator('#conta', { hasText: '1 loaf' }).waitFor()
})
try {
  for (const [name, text] of Object.entries(library)) await put('node_modules/next-i18next/' + name, text)
  await rm(join(app, 'src/pages/index.tsx'), { force: true })
  await cp(join(app, 'src'), join(root, 'start'), { recursive: true })
  for (const [name, provider] of [['pastas', 'I18nProvider language={lng} resources={resources}'], ['vazio', 'I18nProvider']]) {
    // The layout lists the languages, so its pages are made in the build.
    assert.match(await convert(name, appRouter(provider)), /○ \/\[lng\] .*\n○ \/\[lng\]\/sobre /)
    assert.match(await readFile(join(app, 'src/components/footer.tsx'), 'utf8'), /export async function Footer\(\) \{ const \{ t \} = await readT\('common'\)/)
    await serve('start', inFolders(name === 'vazio'))
    await serve('dev', inFolders(name === 'vazio'))
  }
  await convert('paginas', pagesRouter)
  assert.match(await readFile(join(app, 'next-i18next.config.js'), 'utf8'), /^export default \{ i18n/)
  assert.deepEqual(JSON.parse(await readFile(join(app, 'package.json'), 'utf8')).tessurix.files, ['next-i18next.config.js', 'public/locales'])
  const pages = visit(async ({ base, page, open, link, heading, text }) => {
    await open('/')
    await heading('Olá, Ana')
    assert.equal(await text('#titulo'), 'Padaria')
    await page.locator('#conta').click()
    await page.locator('#conta', { hasText: '2 pães' }).waitFor()
    await link('Sobre')
    await heading('Sobre nós')
    await link('Trocar')
    await heading('About us')
    assert.deepEqual([page.url(), await text('#titulo')], [base + '/en/sobre', 'Bakery'])
    await open('/en')
    await heading('Hello, Ana')
  })
  await serve('start', pages)
  await serve('dev', pages)
  console.log('PASS next-i18next: texts of the server and of the browser, languages of the layout, provider without a language, change of language and Pages Router')
} finally {
  await browser.close()
  await remove()
}
