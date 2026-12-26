// Texts with the ICU syntax, src/pages/_intl.server.ts and what the browser receives.
import assert from 'node:assert/strict'
import { installedApp, launchBrowser } from './tools/installed-app.mjs'
const { createTranslator, createFormatter, hasLocale } = await import('./dist/intl.js')

// ---------- Messages ----------
const errors = []
const make = (messages, more = {}) => createTranslator({ locale: 'pt-BR', timeZone: 'America/Sao_Paulo', messages, onError: (error) => errors.push(error.code), ...more })
// Intl writes spaces that do not break.
const say = (text, values, more, formats) => make({ a: text }, more)('a', values, formats).replace(/[\u00a0\u202f]/g, ' ')
const none = (code, run) => {
  errors.length = 0
  const result = run()
  assert.deepEqual(errors, [code])
  return result
}
assert.equal(say('Olá'), 'Olá')
assert.equal(say('Olá, {nome}!', { nome: 'Bia' }), 'Olá, Bia!')
assert.equal(say("It's '{'{x}'}' and ''this''", { x: 1 }), "It's {1} and 'this'")
assert.equal(say("'{a} {b}'"), '{a} {b}')
const items = '{n, plural, =0 {vazio} one {# item} other {# itens}}'
assert.equal(say(items, { n: 0 }), 'vazio')
assert.equal(say(items, { n: 1 }), '1 item')
assert.equal(say(items, { n: 1234 }), '1.234 itens')
assert.equal(say('{n, plural, offset:1 =0 {ninguém} =1 {você} one {você e mais #} other {você e mais #}}', { n: 3 }), 'você e mais 2')
assert.equal(say('{n, selectordinal, one {#st} two {#nd} few {#rd} other {#th}}', { n: 22 }, { locale: 'en' }), '22nd')
assert.equal(say('{n, plural, few {# książki} many {# książek} other {#}}', { n: 5 }, { locale: 'pl' }), '5 książek')
assert.equal(say('{who, select, eu {meu} other {de {who}}}', { who: 'Ana' }), 'de Ana')
// As in ICU, # belongs to the closest choice.
assert.equal(say('{n, plural, other {# {who, select, other {# de {who}}}}}', { n: 2, who: 'Ana' }), '2 # de Ana')
assert.equal(say('{n, number}', { n: 1234.5 }), '1.234,5')
assert.equal(say('{n, number, percent}', { n: 0.25 }), '25%')
assert.equal(say('{n, number, ::currency/BRL}', { n: 9.9 }), 'R$ 9,90')
assert.equal(say('{n, number, ::.00}', { n: 2 }), '2,00')
assert.equal(say('{n, number, ::compact-short}', { n: 12000 }, { locale: 'en' }), '12K')
assert.equal(say('{n, number, ::percent scale/100}', { n: 0.5 }), '5.000%')
assert.equal(say('{n, number, preco}', { n: 5 }, { formats: { number: { preco: { style: 'currency', currency: 'USD' } } } }), 'US$ 5,00')
const moment = new Date('2026-03-04T02:05:06Z')
assert.equal(say('{d, date, short}', { d: moment }), '03/03/26')
assert.equal(say('{d, date, ::yyyyMMdd}', { d: moment }), '03/03/2026')
assert.equal(say('{d, time, short}', { d: moment }), '23:05')
assert.equal(say('{d, date, mes}', { d: moment }, {}, { dateTime: { mes: { month: 'long' } } }), 'março')
// Tags
const rich = make({ a: 'Leia <b>os <i>termos</i></b> <c>agora</c>', plain: 'a < b' })
assert.equal(rich.markup('a', { b: (x) => `[${x}]`, i: (x) => `/${x}/`, c: () => '' }), 'Leia [os /termos/] ')
assert.equal(rich('plain'), 'a < b')
const parts = rich.rich('a', { b: (inside) => ({ b: inside }), i: (inside) => ({ i: inside }), c: (inside) => inside })
assert.deepEqual(parts, ['Leia ', { b: ['os ', { i: 'termos' }] }, ' agora'])
// Addresses, lists and mistakes
const deep = make({ Cart: { items: { title: 'Itens' }, list: ['a', 'b'] } }, { namespace: 'Cart' })
assert.equal(deep('items.title'), 'Itens')
assert.deepEqual(deep.raw('list'), ['a', 'b'])
assert.deepEqual([deep.has('items.title'), deep.has('nada'), deep.has('constructor')], [true, false, false])
assert.equal(none('MISSING_MESSAGE', () => deep('nada')), 'Cart.nada')
assert.equal(none('INSUFFICIENT_PATH', () => deep('items')), 'Cart.items')
assert.equal(none('FORMATTING_ERROR', () => say('{x}')), 'a')
assert.equal(none('MISSING_FORMAT', () => say('{x, number, nada}', { x: 1 })), 'a')
for (const text of ['{', '{x', '{x, nada}', '{n, plural, one {1}}', '<b>x', '<b>x</i>', 'x}']) none('INVALID_MESSAGE', () => say(text, { x: 1, n: 1, b: (x) => x }))
assert.equal(none('MISSING_MESSAGE', () => make({}, { getMessageFallback: ({ key, error }) => key + '/' + error.code })('x')), 'x/MISSING_MESSAGE')
none('MISSING_MESSAGE', () => make(undefined)('x'))

// ---------- Formatter ----------
const format = createFormatter({ locale: 'en', timeZone: 'UTC', now: moment, formats: { dateTime: { day: { day: 'numeric', month: 'short' } }, list: { and: { type: 'conjunction' } } }, onError: (error) => errors.push(error.code) })
assert.equal(format.dateTime(moment, 'day'), 'Mar 4')
assert.equal(format.dateTime(moment, 'day', { year: 'numeric' }), 'Mar 4, 2026')
assert.match(format.dateTimeRange(moment, new Date('2026-03-06T00:00:00Z'), 'day'), /^Mar 4\s–\s6$/)
assert.equal(format.number(1234.5), '1,234.5')
const ago = (seconds) => new Date(moment.getTime() - seconds * 1000)
assert.equal(format.relativeTime(ago(7200)), '2 hours ago')
assert.equal(format.relativeTime(ago(0)), 'now')
assert.equal(format.relativeTime(ago(86400 * 3), { unit: 'hours', style: 'narrow' }), '72h ago')
assert.equal(format.relativeTime(ago(86400 * 400)), '1 year ago')
assert.equal(format.list(['a', 'b', 'c'], 'and'), 'a, b, and c')
const element = {}
assert.deepEqual(format.list([element, element]), [element, ' and ', element])
assert.equal(format.displayName('BR', { type: 'region' }), 'Brazil')
none('MISSING_FORMAT', () => format.number(1, 'nada'))
assert.equal(hasLocale(['en'], 'en') && !hasLocale(['en'], 'pt'), true)

// ---------- An installed project ----------
// ---------- Texts written in the components ----------
{
  const { makeExtractor } = await import('./dist/intl.js')
  const t = makeExtractor({ locale: 'pt-BR' }, (value) => value)
  assert.equal(t('Olá, {nome}!', { nome: 'Bia' }), 'Olá, Bia!')
  assert.equal(t({ id: 'x', message: '{n, number}', values: { n: 1234 } }), '1.234')
  assert.equal(t.markup('<b>{nome}</b>', { nome: 'Bia', b: (text) => '[' + text + ']' }), '[Bia]')
  assert.deepEqual(t.rich('a <b>c</b>', { b: (text) => ({ text }) }), ['a ', { text: 'c' }])

  const { extractFile, extractMessages, keyOf } = await import('./tools/extract-messages.mjs')
  const { mkdir, mkdtemp, readFile, rm, symlink, writeFile } = await import('node:fs/promises')
  const { tmpdir } = await import('node:os')
  const { dirname, join, resolve } = await import('node:path')
  const home = await mkdtemp(join(tmpdir(), 'tessurix-textos-'))
  const [root, stage] = [join(home, 'root'), join(home, 'stage')]
  const put = async (path, text) => {
    await mkdir(dirname(path), { recursive: true })
    await writeFile(path, typeof text === 'string' ? text : JSON.stringify(text, null, 2) + '\n')
  }
  const extracted = async () => {
    const { missing, write } = await extractMessages(root, stage)
    await write()
    return missing
  }
  const read = async (path) => JSON.parse(await readFile(path, 'utf8'))
  const head = "import { useExtracted, type Extractor } from '@tessurix/runtime/intl'\n"
  try {
    await mkdir(join(root, 'node_modules'), { recursive: true })
    await symlink(resolve('node_modules/typescript'), join(root, 'node_modules/typescript'), 'junction')
    await put(join(root, 'package.json'), { tessurix: { extract: { sourceLocale: 'pt', locales: ['en', 'fr'] } } })
    await put(join(stage, 'src/a.tsx'), head + `const Outro = (t: (x: string) => string) => t('fica')
export function A({ n }: { n: number }) {
  const t = useExtracted('Loja.Topo')
  return [t(
    'Um ' +
    'texto', { n }), t({
    message: 'Dentro {a}',
    description: 'x',
    values: { a: t('Aninhado') },
  }), ['x'].map((t) => t.length), Outro]
}
`)
    assert.deepEqual(await extracted(), [{ locale: 'en', count: 3 }, { locale: 'fr', count: 3 }])
    const keys = ['Um texto', 'Dentro {a}', 'Aninhado'].map(keyOf)
    const group = (values) => ({ Loja: { Topo: Object.fromEntries(keys.map((key, i) => [key, values[i]])) } })
    assert.deepEqual(await read(join(root, 'src/messages/pt.json')), group(['Um texto', 'Dentro {a}', 'Aninhado']))
    assert.deepEqual(await read(join(root, 'src/messages/en.json')), group(['', '', '']))
    assert.deepEqual(await read(join(stage, 'src/messages/en.json')), group(['Um texto', 'Dentro {a}', 'Aninhado']))
    const code = await readFile(join(stage, 'src/a.tsx'), 'utf8')
    assert.match(code, /import \{ useTranslations as useExtracted, type Extractor \}/)
    assert.match(code, /t\('fica'\)[\s\S]*\["x"\]|\['x'\]\.map\(\(t\) => t\.length\)/)
    assert.equal(code.split('\n').findIndex((line) => line.includes("['x'].map")), 10)
    for (const key of keys) assert(code.includes(JSON.stringify(key)), code)
    assert(!/Um |Dentro|Aninhado|descri/.test(code), code)

    // A text that left takes its translations. What a person wrote stays, and so does the look of the file.
    await put(join(root, 'src/messages/pt.json'), { ...group(['Um texto', 'Dentro {a}', 'Aninhado']), titulo: 'Título' })
    const own = '{"titulo":"Title", "Loja":{"Topo":{"' + keys[0] + '":"A text"}}}'
    await put(join(root, 'src/messages/en.json'), own)
    await put(join(stage, 'src/a.tsx'), head + "export function A() { const t = useExtracted('Loja.Topo'); return t('Um texto') }\n")
    assert.deepEqual(await extracted(), [{ locale: 'fr', count: 1 }])
    assert.deepEqual(await read(join(root, 'src/messages/pt.json')), { Loja: { Topo: { [keys[0]]: 'Um texto' } }, titulo: 'Título' })
    assert.equal(await readFile(join(root, 'src/messages/en.json'), 'utf8'), own)

    const wrong = (body, reason) => assert.throws(() => extractFile(head + 'export function A(x: string) {\n' + body + '\n}', 'src/b.tsx'), reason)
    wrong('const t = useExtracted(); return t(x)', /src\/b\.tsx:3:36 O texto precisa/)
    wrong('const t = useExtracted(); return t("a " + x)', /O texto precisa/)
    wrong('const t = useExtracted(); return A(t)', /mesmo arquivo/)
    wrong('const t = useExtracted(x); return t("a")', /O grupo/)
    wrong('return useExtracted()("a")', /Guarde/)
    assert.equal(extractFile("import { useExtracted } from './meu.js'\nuseExtracted()", 'src/c.ts'), undefined)
    await put(join(stage, 'src/b.tsx'), head + "export function B() { const t = useExtracted(); return t({ id: 'Loja.Topo." + keys[0] + "', message: 'Outro' }) }\n")
    await put(join(stage, 'src/a.tsx'), head + "export function A() { const t = useExtracted('Loja.Topo'); return t('Um texto') }\n")
    await assert.rejects(extracted(), /já tem outro texto em src\/a\.tsx:2/)
  } finally {
    await rm(home, { recursive: true, force: true })
  }
}

const site = await installedApp('intl', { '@tessurix/react': 'pack', react: '^19.0.0', 'react-dom': '^19.0.0', '@types/react': '^19.0.0', '@types/react-dom': '^19.0.0' })
const { app, put, build, serve } = site
const texts = (own) => JSON.stringify(own)
try {
  await put('src/pages/_routes.server.ts', `export const i18n = { locales: ['pt-BR', 'en'], defaultLocale: 'pt-BR' }\n`)
  await put('src/messages/pt-BR.json', texts({ Home: { title: 'Início', hi: 'Olá, {nome}', terms: 'Leia os <a>termos</a>' }, Cart: { items, sub: { ok: "Certo '</script>'" } }, Secret: { x: 'só no servidor' }, Meta: { title: 'Loja' } }))
  await put('src/messages/en.json', texts({ Home: { title: 'Home', hi: 'Hello, {nome}', terms: 'Read the <a>terms</a>' }, Cart: { items: '{n, plural, one {# item} other {# items}}', sub: { ok: 'Right' } }, Secret: { x: 'server only' }, Meta: { title: 'Shop' } }))
  await put('src/pages/_intl.server.ts', `import { defineIntl } from '@tessurix/runtime/intl'
export default defineIntl(async ({ requestLocale }) => {
  const locale = (await requestLocale) ?? 'pt-BR'
  return { locale, timeZone: 'America/Sao_Paulo', now: new Date(), messages: (await import(\`../messages/\${locale}.json\`)).default }
})
`)
  await put('src/intl.d.ts', `import type messages from './messages/en.json'
declare module '@tessurix/runtime/intl' {
  interface AppIntl { Messages: typeof messages; Locale: 'pt-BR' | 'en' }
}
`)
  await put('src/pages/[locale]/_layout.server.tsx', `/** @jsx h */
import { h, Link, type LayoutProps } from '@tessurix/runtime'
import { getTranslations, IntlProvider, useTranslations } from '@tessurix/runtime/intl'
import Menu from './Menu.client.js'
export async function generateMetadata() {
  const t = await getTranslations('Meta')
  return { title: { default: t('title'), template: '%s | ' + t('title') } }
}
export default function Layout({ children }: LayoutProps) {
  const t = useTranslations('Home')
  return <div><IntlProvider namespaces={['Cart', 'Home.title']}><header>{t('title')}</header><Menu /><Link href="/" locale="en">en</Link><Link href="/outra">outra</Link>{children}</IntlProvider></div>
}
`)
  await put('src/pages/[locale]/Menu.client.tsx', `/** @jsxRuntime automatic */
/** @jsxImportSource react */
import { reactComponent } from '@tessurix/react'
import { useFormatter, useLocale, useNow, useTranslations } from '@tessurix/react/intl'
import { useState } from 'react'
export default reactComponent(() => {
  const t = useTranslations('Cart')
  const now = useNow()
  const format = useFormatter()
  const [n, add] = useState(1)
  return <button id="menu" onClick={() => add(n + 1)}>{t('items', { n })} {useLocale()} {format.relativeTime(new Date(now.getTime() - 7200000), now)} {t.rich('sub.ok')}</button>
})
`)
  await put('src/pages/[locale]/index.server.tsx', `/** @jsx h */
import { h } from '@tessurix/runtime'
import { useFormatter, useLocale, useTranslations } from '@tessurix/runtime/intl'
import Box from './Box.client.js'
export const prerender = true
export const generateStaticParams = () => [{ locale: 'pt-BR' }, { locale: 'en' }]
export default function Home() {
  const t = useTranslations('Home')
  const format = useFormatter()
  return <main><h1>{t('hi', { nome: 'Bia' })}</h1><p id="rich">{t.rich('terms', { a: (x) => <a href="/outra">{x}</a> })}</p><i>{format.number(1234.5)}</i><b>{useLocale()}</b><em>{useTranslations('Secret')('x')}</em><Box /></main>
}
`)
  await put('src/pages/[locale]/Box.client.tsx', `/** @jsx h */
import { computed, h, signal } from '@tessurix/runtime'
import { useTranslations } from '@tessurix/runtime/intl'
export default function Box() {
  const t = useTranslations()
  const n = signal(1)
  return <button id="box" onClick={() => n.set(n.get() + 1)}>{t('Home.title')} {computed(() => t('Cart.items', { n: n.get() }))}</button>
}
`)
  await put('src/pages/[locale]/outra.server.tsx', `/** @jsx h */
import { h } from '@tessurix/runtime'
import { getLocale, getTranslations } from '@tessurix/runtime/intl'
export async function generateMetadata({ locale }: { locale: string }) {
  return { title: (await getTranslations({ locale, namespace: 'Home' }))('title') }
}
export default async function Other() {
  const [t, en] = await Promise.all([getTranslations('Home'), getTranslations({ locale: 'en', namespace: 'Home' })])
  return <main><h1>{t('title')} {en('title')} {await getLocale()}</h1></main>
}
`)
  await put('src/pages/api/oi.server.ts', `import { getTranslations } from '@tessurix/runtime/intl'
export async function GET(request: Request) {
  const locale = new URL(request.url).searchParams.get('l') ?? undefined
  const t = await getTranslations({ locale, namespace: 'Home' })
  return Response.json({ text: t('title') })
}
`)
  await put('src/pages/index.server.tsx', '')
  await import('node:fs/promises').then(({ rm }) => Promise.all(['index.server.tsx', 'index.tsx'].map((name) => rm(app + '/src/pages/' + name, { force: true }))))
  let done = build()
  assert.equal(done.status, 0, done.stdout + done.stderr)
  const browser = await launchBrowser()
  try {
    await serve('start', async (base, log) => {
      const html = await (await fetch(base + '/')).text()
      assert.match(html, /<html lang="pt-BR"/)
      assert.match(html, /<title>Loja<\/title>/)
      assert.match(html, /<h1>Olá, Bia<\/h1><p id="rich">Leia os (<!--sep-->)?<a href="\/outra">termos<\/a><\/p><i>1\.234,5<\/i><b>pt-BR<\/b><em>só no servidor<\/em>/)
      const sent = JSON.parse(/<script type="application\/json" data-tx-intl(?:="")? data-now="\d+">(.*?)<\/script>/.exec(html)[1])
      assert.deepEqual(Object.keys(sent.messages), ['Cart', 'Home'])
      assert.deepEqual(sent.messages.Home, { title: 'Início' })
      assert.equal(sent.timeZone, 'America/Sao_Paulo')
      const en = await (await fetch(base + '/en')).text()
      assert.match(en, /<html lang="en"[\s\S]*<h1>Hello, Bia<\/h1>[\s\S]*<i>1,234\.5<\/i>/)
      const other = await (await fetch(base + '/outra')).text()
      assert.match(other, /<title>Início \| Loja<\/title>/)
      assert.match(other.replaceAll('<!--sep-->', ''), /<h1>Início Home pt-BR<\/h1>/)
      assert.deepEqual(await (await fetch(base + '/api/oi')).json(), { text: 'Início' })
      assert.deepEqual(await (await fetch(base + '/api/oi?l=en')).json(), { text: 'Home' })

      const page = await browser.newPage({ locale: 'pt-BR' })
      const problems = []
      page.on('pageerror', (error) => problems.push(String(error)))
      page.on('console', (message) => message.type() === 'error' && !message.location().url.endsWith('/favicon.ico') && problems.push(message.text() + ' ' + message.location().url))
      await page.goto(base + '/')
      await page.waitForFunction(() => performance.getEntriesByName('tessurix:boot').length)
      assert.equal(await page.textContent('#menu'), '1 item pt-BR há 2 horas Certo </script>')
      await page.click('#menu')
      assert.match(await page.textContent('#menu'), /^2 itens/)
      await page.click('#box')
      assert.equal(await page.textContent('#box'), 'Início 2 itens')
      // The layout is the same, although the moment changed, so the state stays.
      await page.click('text=outra')
      await page.waitForFunction(() => document.querySelector('h1').textContent.startsWith('Início'))
      assert.match(await page.textContent('#menu'), /^2 itens/)
      await page.click('a:text-is("en")')
      await page.waitForFunction(() => document.querySelector('#menu').textContent.startsWith('1 item en 2 hours ago Right'))
      await page.waitForFunction(() => document.querySelector('#box')?.textContent === 'Home 1 item')
      await page.click('#box')
      assert.equal(await page.textContent('#box'), 'Home 2 items')
      assert.deepEqual(problems, [], log())
      await page.close()
    })
    // The language of a cookie, without any language in the address, and the shared part of cacheComponents.
    await put('src/pages/_routes.server.ts', 'export const cacheComponents = true\n')
    await put('src/pages/_intl.server.ts', `import { cookies } from '@tessurix/runtime'
import { defineIntl, hasLocale } from '@tessurix/runtime/intl'
export default defineIntl(async ({ locale: asked }) => {
  const chosen = asked ?? cookies().get('lingua')
  const locale = hasLocale(['pt-BR', 'en'], chosen) ? chosen : 'pt-BR'
  return { locale, messages: (await import(\`../messages/\${locale}.json\`)).default }
})
`)
    const fs = await import('node:fs/promises')
    await fs.rename(app + '/src/pages/[locale]', app + '/src/pages/loja')
    for (const name of ['index', 'outra']) {
      const path = 'src/pages/loja/' + name + '.server.tsx'
      await put(path, (await fs.readFile(app + '/' + path, 'utf8')).replace(/export const (prerender|generateStaticParams).*\n/g, ''))
    }
    await put('src/pages/loja/_layout.server.tsx', (await fs.readFile(app + '/src/pages/loja/_layout.server.tsx', 'utf8')).replace(/<Link.*<\/Link>/, ''))
    done = build()
    assert.equal(done.status, 0, done.stdout + done.stderr)
    await serve('start', async (base) => {
      const get = async (lingua) => (await fetch(base + '/loja', { headers: lingua ? { cookie: 'lingua=' + lingua } : {} })).text()
      for (const _ of [1, 2]) {
        assert.match(await get('en'), /<html lang="en"[\s\S]*<h1>Hello, Bia/)
        assert.match(await get(), /<html lang="pt-BR"[\s\S]*<h1>Olá, Bia/)
      }
    })
    // Without the cookie, the shared part has the texts.
    await put('src/pages/_intl.server.ts', `import { defineIntl } from '@tessurix/runtime/intl'
export default defineIntl(async () => ({ locale: 'en', messages: (await import('../messages/en.json')).default }))
`)
    done = build()
    assert.equal(done.status, 0, done.stdout + done.stderr)
    await serve('start', async (base) => {
      const answer = await fetch(base + '/loja')
      assert.equal(answer.headers.get('x-tessurix-cache'), 'SSG')
      assert.match(await answer.text(), /<html lang="en"[\s\S]*<h1>Hello, Bia/)
    })
    // A wrong address does not compile.
    await put('src/pages/errado.server.tsx', `/** @jsx h */
import { h } from '@tessurix/runtime'
import { useTranslations } from '@tessurix/runtime/intl'
export default () => <main>{useTranslations('Home')('nada')}</main>
`)
    done = build()
    assert.notEqual(done.status, 0)
    assert.match(done.stdout + done.stderr, /nada/)
  } finally {
    await browser.close()
  }
} finally {
  await site.remove()
}
console.log('intl ok')
