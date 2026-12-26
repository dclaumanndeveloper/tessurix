// Forms that sites of Next.js use every day: style and href as objects, imported images, <html> attributes and inline scripts.
import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises'
import { createHash } from 'node:crypto'
import { createRequire } from 'node:module'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { installedApp, launchBrowser } from './tools/installed-app.mjs'

const rt = (names) => `import { ${names} } from '@tessurix/runtime'\n`
const sharp = createRequire(import.meta.url)('sharp')
const has = (text, ...parts) => parts.forEach((part) => assert(text.includes(part), part + '\n' + text.replace(/<style data-tx-css>[\s\S]*?<\/style>/, '')))
const picture = await sharp({ create: { width: 200, height: 100, channels: 3, background: '#c00' } }).png().toBuffer()
const react = { '@tessurix/react': '', react: '^19', 'react-dom': '^19', '@types/react': '^19', '@types/react-dom': '^19' }

const site = await installedApp('formas', react)
const browser = await launchBrowser()
try {
  const { put, build, serve } = site
  await rm(join(site.app, 'src/pages/index.tsx'), { force: true })
  await put('src/pages/_routes.server.ts', `export const site = {
  origin: 'https://site.example',
  html: { class: 'fonte "x"', 'data-tema': 'claro', style: { colorScheme: 'light' }, translate: false },
  metadata: { title: 'Formas', links: [{ rel: 'preconnect', href: 'https://cdn.example', crossOrigin: 'anonymous' }, { rel: 'alternate', hrefLang: 'en', href: '/en' }] },
}
`)
  await put('src/pages/_layout.server.tsx', rt('h, Link, Script, type LayoutProps') + `export default ({ children }: LayoutProps) => <div>
  <Script>{"document.documentElement.dataset.tema = 'escuro'; window.ordem = [document.querySelector('h1') === null]"}</Script>
  <nav><Link href="/">Início</Link> <Link href={{ pathname: '/itens/[id]', query: { id: 'a b', cor: ['azul', 'verde'] }, hash: 'fim' }}>Item</Link></nav>
  {children}
  <Script strategy="lazyOnload">{'window.tarde = document.readyState'}</Script>
</div>
`)
  await put('src/imagens/.keep', '')
  await put('public/aberta.png', '')
  await writeFile(join(site.app, 'src/imagens/foto grande.png'), picture)
  await writeFile(join(site.app, 'public/aberta.png'), picture)
  await put('src/pages/index.server.tsx', rt('h, Image, Script, type Style') + `import foto from '../imagens/foto grande.png'
import aberta from '../../public/aberta.png'
import Ilha from './ilha.client.js'
import Sinal from './sinal.client.js'
import Caixa from './caixa.client.js'
const caixa: Style = { marginTop: 8, lineHeight: 1.5, '--cor': 'red', WebkitLineClamp: 2, msFlex: 1, opacity: 0, padding: 0, color: undefined, border: null }
const visitante = '<script>window.invasao = 1</' + 'script>'
export default () => <main>
  <h1 style={caixa}>Início</h1>
  <p id="texto" style="color:red">texto</p>
  <Image id="inteira" src={foto} alt="Inteira" />
  <Image id="menor" src={foto} alt="Menor" width={50} style={{ borderRadius: 4 }} />
  <span style="position:relative"><Image id="cheia" src={foto} alt="Cheia" fill /></span>
  <p id="aberta">{[aberta.src, aberta.width, aberta.height].join(' ')}</p>
  <Script type="application/ld+json">{JSON.stringify({ nome: visitante })}</Script>
  <Caixa><Ilha /></Caixa><Sinal />
</main>
`)
  await put('src/pages/ilha.client.tsx', `/** @jsxRuntime automatic */
/** @jsxImportSource react */
import { reactComponent } from '@tessurix/react'
import { Image } from '@tessurix/react/image'
import { useState } from 'react'
import foto from '../imagens/foto grande.png'
export default reactComponent(() => { const [n, mudar] = useState(0); return <div><Image id="react" src={foto} alt="React" height={20} /><button onClick={() => mudar(n + 1)}>{foto.width} {n}</button></div> })
`)
  // Children that are another component of React with its own state.
  await put('src/pages/caixa.client.tsx', `/** @jsxRuntime automatic */\n/** @jsxImportSource react */
import { reactComponent } from '@tessurix/react'
import { useId, useState, type ReactNode } from 'react'
export default reactComponent(({ children }: { children?: ReactNode }) => { const [cor] = useState('azul'); const id = useId(); return <section id={id} data-cor={cor}>{children}</section> })
`)
  await put('src/pages/sinal.client.tsx', rt('h, signal, computed') + `import foto from '../imagens/foto grande.png'
export default function Sinal() {
  const largura = signal(10)
  return <button id="sinal" style={computed(() => ({ width: largura.get(), backgroundColor: 'red' }))} onClick={() => largura.set(foto.width)}>{foto.src}</button>
}
`)
  await put('src/pages/itens/[id].server.tsx', rt('h, Script, type ServerProps') + `export default ({ params }: ServerProps<{ id: string }>) => <main><h1>{params.id}</h1><Script>{'window.item = ' + JSON.stringify(params.id)}</Script></main>\n`)
  // Text that did not go through Script stays blocked, even with a copy of a mark.
  await put('src/pages/injetado.server.tsx', `import { reactComponent } from '@tessurix/react'\n` + rt('h, Script') + `const Html = reactComponent('div')
export default () => <main><h1>Texto</h1><Script>{'window.bom = 1'}</Script><Html dangerouslySetInnerHTML={{ __html: '<script data-tx-script data-tx-code="AAAAAAAAAAAAAAAAAAAAAAAA">window.invasao = 1</' + 'script>' }} /></main>
`)
  await put('src/pages/espera.server.tsx', rt('h, Defer, Script') + `const Lento = async () => { await new Promise((pronto) => setTimeout(pronto, 50)); return <p id="lento">chegou</p> }
export default () => <main><h1>Espera</h1><Script>{'window.antes = 1'}</Script><Defer fallback="...">{() => <Lento />}</Defer></main>
`)
  const done = build()
  assert.equal(done.status, 0, done.stdout + done.stderr)
  await serve('start', async (base, log) => {
    const answer = await fetch(base)
    const html = await answer.text()
    has(html, '<html lang="pt-BR" dir="ltr" class="fonte &quot;x&quot;" data-tema="claro" style="color-scheme:light">',
      'rel="preconnect" crossorigin="anonymous" href="https://cdn.example/"', 'hreflang="en"',
      '<h1 style="margin-top:8px;line-height:1.5;--cor:red;-webkit-line-clamp:2;-ms-flex:1;opacity:0;padding:0">',
      'href="/itens/a%20b?cor=azul&amp;cor=verde#fim"', '/aberta.png 200 100', '"nome":"\\u003cscript>window.invasao = 1\\u003c/script>"')
    const tag = (id) => html.match(new RegExp('<img[^>]* id="' + id + '"[^>]*>|<img id="' + id + '"[^>]*>'))?.[0] ?? assert.fail(id + '\n' + html)
    has(tag('inteira'), 'width="200"', 'height="100"')
    has(tag('menor'), 'width="50"', 'height="25"', 'border-radius:4px')
    has(tag('react'), 'width="40"', 'height="20"')
    assert(!/ (width|height)="/.test(tag('cheia')), tag('cheia'))
    const [address] = html.match(/\/_media\/foto-grande\.[a-f0-9]{12}\.png/) ?? assert.fail(html)
    const file = await fetch(base + address)
    assert.equal(file.status, 200)
    assert.match(file.headers.get('cache-control'), /immutable/)
    assert.deepEqual(Buffer.from(await file.arrayBuffer()), picture)
    // The policy has the hash of each code, and nothing that opens it to others.
    const policy = answer.headers.get('content-security-policy')
    assert.equal(policy.match(/script-src [^;]*/)[0].match(/'sha256-/g).length, 2, policy)
    assert(!policy.match(/script-src [^;]*/)[0].includes('unsafe'), policy)

    const page = await browser.newPage({ locale: 'pt-BR' })
    const errors = []
    page.on('pageerror', (error) => errors.push(String(error)))
    page.on('console', (message) => message.type() === 'error' && !/favicon/.test(message.location().url) && errors.push(message.text() + ' ' + message.location().url))
    await page.goto(base)
    await page.waitForFunction(() => performance.getEntriesByName('tessurix:boot').length && window.tarde)
    assert.deepEqual(await page.evaluate(() => [document.documentElement.dataset.tema, window.ordem, window.tarde, window.invasao]), ['escuro', [true], 'complete', undefined], log())
    await page.getByRole('button', { name: '200 0' }).click()
    await page.getByRole('button', { name: '200 1' }).waitFor()
    const signal = page.locator('#sinal')
    assert.equal(await signal.evaluate((el) => el.style.cssText), 'width: 10px; background-color: red;')
    await signal.click()
    assert.equal(await signal.evaluate((el) => el.style.width), '200px')
    assert.equal(await signal.textContent(), address)
    for (const id of ['inteira', 'menor', 'react']) assert(await page.locator('#' + id).evaluate((el) => el.decode().then(() => el.naturalWidth > 0)), id)
    // The page has its own inline code, so it opens with a full load and the code runs.
    await page.getByRole('link', { name: 'Item' }).click()
    await page.waitForFunction(() => window.item === 'a b')
    // The layout stays, and its code does not make the next page load again.
    await page.evaluate(() => (window.mesma = true))
    await page.getByRole('link', { name: 'Início' }).click()
    await page.getByRole('heading', { name: 'Início' }).waitFor()
    assert.equal(await page.evaluate(() => window.mesma), true)
    assert.deepEqual(errors, [])
    // In the stream, the policy goes before the first part.
    await page.goto(base + '/espera')
    await page.locator('#lento').waitFor()
    assert.equal(await page.evaluate(() => window.antes), 1)
    assert.deepEqual(errors, [])
    await page.goto(base + '/injetado')
    assert.deepEqual(await page.evaluate(() => [window.bom, window.invasao]), [1, undefined])
    assert(errors.some((text) => /Content Security Policy/.test(text)), errors.join('\n'))
    await page.close()
  })
  // The export writes the same policy in the document.
  for (const file of ['espera', 'injetado', 'itens/[id]']) await rm(join(site.app, 'src/pages', file + '.server.tsx'))
  await put('src/pages/index.server.tsx', rt('h, Script') + `export const prerender = true\nexport default () => <main><h1>Início</h1><Script>{'window.fixa = 1'}</Script></main>\n`)
  const out = build({}, '--export')
  assert.equal(out.status, 0, out.stdout + out.stderr)
  has(await readFile(join(site.app, 'out/index.html'), 'utf8'), "'sha256-" + createHash('sha256').update('window.fixa = 1').digest('base64') + "'")
  // A value that the document cannot have.
  await put('src/pages/_routes.server.ts', `export const site = { html: { onload: 'x()' } }\n`)
  const wrong = build()
  assert.notEqual(wrong.status, 0)
  has(wrong.stdout + wrong.stderr, 'site.html does not accept onload')
  await site.remove()
  await migration()
  console.log('Common forms: style, href, images, <html> and inline scripts passed')
} finally {
  await browser.close()
  await site.remove()
}

// ---------- The same forms in a project of Next.js ----------
async function migration() {
  const { app, cli, build, serve, remove } = await installedApp('formas-next', { ...react, clsx: '^2' })
  const next = await mkdtemp(join(tmpdir(), 'tessurix-next-'))
  try {
    await rm(join(app, 'src/pages/index.tsx'), { force: true })
    const files = {
      'package.json': '{ "dependencies": { "next": "16.0.0", "react": "19.0.0", "clsx": "2.1.1" } }',
      'tsconfig.json': '{ "compilerOptions": { "paths": { "@/*": ["./src/*"] } } }',
      'src/app/layout.tsx': `import type { Metadata, Viewport } from 'next'
import clsx from 'clsx'
import Script from 'next/script'
const origem = process.env.ORIGEM ?? 'https://loja.example'
export const metadata: Metadata = { metadataBase: new URL(origem), title: 'Loja', alternates: { canonical: '/' } }
export const viewport: Viewport = { themeColor: 'white' }
export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="pt-BR" className={clsx('claro', 'grande')} data-modo="loja" suppressHydrationWarning>
      <head>
        <meta charSet="utf-8" />
        <link rel="preconnect" href="https://cdn.example" crossOrigin="" />
        <script dangerouslySetInnerHTML={{ __html: "document.documentElement.dataset.tema = 'escuro'" }} />
      </head>
      <body className="corpo">
        {children}
        <Script id="contagem" strategy="afterInteractive">{\`window.contagem = [1]\`}</Script>
        <Script id="outra" dangerouslySetInnerHTML={{ __html: 'window.outra = 1' }} />
      </body>
    </html>
  )
}
`,
      'src/app/page.tsx': `import Image, { type StaticImageData } from 'next/image'
import Link from 'next/link'
import foto from '@/imagens/foto.png'
import aberta from '../../public/aberta.png'
import Cartao from '@/components/cartao'
const estilo: React.CSSProperties = { marginTop: 8 }
const lista: StaticImageData[] = [foto, aberta]
export default function Home() {
  const largura = 30
  const dados = { '@type': 'WebSite', name: 'Loja' }
  return (
    <main>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(dados) }} />
      <h1 style={estilo}>Loja</h1>
      <p style={{ width: largura, color: 'red' }}>texto</p>
      <p style={{ ...estilo, fontSize: 12 }}>junto</p>
      {lista.map((item) => <Image key={item.src} src={item} alt="Foto" />)}
      <Link href={{ pathname: '/itens', query: { cor: 'azul' } }}>Itens</Link>
      <Cartao imagem={foto} />
    </main>
  )
}
`,
      'src/app/itens/page.tsx': "export default function Itens() { return <h1>Itens</h1> }",
      'src/components/cartao.tsx': `'use client'
import Image, { type ImageProps, type StaticImageData } from 'next/image'
import { useState } from 'react'
const tamanho: ImageProps['width'] = 40
export default function Cartao({ imagem }: { imagem: StaticImageData }) {
  const [n, mudar] = useState(0)
  return <button style={{ padding: 4 }} onClick={() => mudar(n + 1)}><Image id="cartao" src={imagem} alt="Cartão" width={tamanho} />{n}</button>
}
`,
      'src/imagens/foto.png': picture,
      'public/aberta.png': picture,
    }
    for (const [path, text] of Object.entries(files)) {
      await mkdir(dirname(join(next, path)), { recursive: true })
      await writeFile(join(next, path), text)
    }
    const moved = spawnSync(process.execPath, [cli, 'migrate-next', next, '--write', '.', '--force'], { cwd: app, encoding: 'utf8' })
    assert.equal(moved.status, 0, moved.stdout + moved.stderr)
    const report = await readFile(join(app, 'MIGRACAO-NEXT.md'), 'utf8').catch(() => moved.stdout)
    assert(!report.includes('- [ ]'), report)
    const config = await readFile(join(app, 'src/pages/_routes.server.ts'), 'utf8')
    has(config, "const origem = process.env.ORIGEM ?? 'https://loja.example'", 'origin: new URL(origem).origin', "class: 'claro grande'", "'data-modo': 'loja'")
    const done = build()
    assert.equal(done.status, 0, config + done.stdout + done.stderr)
    await serve('start', async (base, log) => {
      const html = await (await fetch(base)).text()
      has(html, 'class="claro grande" data-modo="loja"', 'rel="preconnect"', 'margin-top:8px;font-size:12px', 'width:30px', 'href="/itens?cor=azul"', 'src="/aberta.png"', '"@type":"WebSite"', 'content="white"')
      const page = await browser.newPage({ locale: 'pt-BR' })
      const errors = []
      page.on('pageerror', (error) => errors.push(String(error)))
      page.on('console', (message) => message.type() === 'error' && !/favicon/.test(message.location().url) && errors.push(message.text()))
      await page.goto(base)
      await page.waitForFunction(() => performance.getEntriesByName('tessurix:boot').length)
      assert.deepEqual(await page.evaluate(() => [document.documentElement.dataset.tema, window.contagem, window.outra]), ['escuro', [1], 1], log())
      await page.getByRole('button').click()
      await page.getByRole('button', { name: '1' }).waitFor()
      assert.deepEqual(errors, [])
      await page.close()
    })
  } finally {
    await remove()
    await rm(next, { recursive: true, force: true })
  }
}
