// The e-mails: the elements in signals and in React, the classes, Markdown, the text, and the conversion from React Email and Resend.
import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { once } from 'node:events'
import { mkdir, readdir, readFile, rm, writeFile } from 'node:fs/promises'
import { createServer } from 'node:http'
import { dirname, join } from 'node:path'
import * as mail from './dist/email.js'
import { h, signal } from './ssr/renderer.mjs'
import { installedApp } from './tools/installed-app.mjs'
import { ownPackages } from './tools/next-own.mjs'

const { Body, Button, Column, Container, Head, Heading, Html, Markdown, Preview, Raw, render, Row, Section, Tailwind, Text } = mail
const body = (html) => html.slice(html.indexOf('.dtd">') + 6)
{
  // Each element as the mail programs expect it.
  assert.equal(body(await render(h(Text, { style: 'margin-top: 0; color: red' }, 'a & b'))), '<p style="font-size:14px;line-height:24px;margin-top:0;color:red;margin-bottom:16px">a &amp; b</p>')
  assert.equal(
    body(await render(h(Section, { style: { padding: 8, color: 'red' }, class: 'x' }, h(Row, null, h(Column, { align: 'right' }, 1))))),
    '<table align="center" width="100%" border="0" cellpadding="0" cellspacing="0" role="presentation" class="x" style="color:red"><tbody><tr><td style="padding:8px"><table align="center" width="100%" border="0" cellpadding="0" cellspacing="0" role="presentation"><tbody style="width:100%"><tr style="width:100%"><td align="right" data-id="__react-email-column">1</td></tr></tbody></table></td></tr></tbody></table>',
  )
  const button = await render(h(Button, { href: 'https://a.b/?c=1&d=2', style: { padding: '12px 20px' } }, 'Ir'))
  assert.match(button, /<!--\[if mso\]><i style="mso-font-width:500%;mso-text-raise:18px" hidden>&#8202;&#8202;<\/i><!\[endif\]-->/)
  assert.match(button, /href="https:\/\/a\.b\/\?c=1&amp;d=2" style="line-height:100%;.*mso-padding-alt:0px;.*padding-bottom:12px/)
  assert.equal(body(await render(h(Heading, { as: 'h2', mt: 4, mx: '1em' }, 'T'))), '<h2 style="margin-left:1em;margin-right:1em;margin-top:4px">T</h2>')
  // A signal gives its value, and the title goes in the head.
  assert.match(await render(h(Html, { lang: 'pt-BR' }, h(Head), h(Body, null, h(Preview, null, 'Oi'), signal('valor'), h(Raw, { html: '<!--[if mso]>x<![endif]-->' })))), /<html dir="ltr" lang="pt-BR">.*<title>Oi<\/title><\/head><body.*>valor<!--\[if mso\]>x<!/)
  await assert.rejects(render({ [Symbol.for('tessurix.element')]: true, island: 'x' }), /no JavaScript/)

  // The classes, in elements, in components and in async components.
  const Late = async () => {
    await new Promise((done) => setTimeout(done, 5))
    return h('a', { class: 'text-[#ff0000] sm:p-8 minha', style: { color: 'blue', margin: 0 } }, 'x')
  }
  const view = (...items) => h(Html, null, h(Head), h(Body, { class: 'bg-white/50' }, ...items))
  const html = await render(h(Tailwind, { theme: '@theme { --color-marca: #0af }' }, view(h(Container, { class: 'px-4 mx-auto sm:px-8' }, h(Late)), h(Text, { class: 'mt-0 text-marca' }, 'y'))))
  assert.match(html, /<a class="sm_p-8 minha" style="color:blue;margin:0">x<\/a>/)
  assert.match(html, /<td class="sm_px-8" style="padding-right:1rem;padding-left:1rem">/)
  assert.match(html, /<p style="font-size:14px;line-height:24px;margin-top:0px;color:rgb\(0,170,255\);margin-bottom:16px">y/)
  assert.match(html, /background-color:rgb\(255,255,255,0\.5\)/)
  assert.match(html, /<style>.*@media \(min-width:40rem\)\{\.sm_p-8\{padding:2rem!important\} \}/)
  await assert.rejects(render(h(Tailwind, null, h('a', { class: 'hover:p-1' }))), /Put <Head \/> inside <Tailwind>.*hover:p-1/)
  assert.match(await render(h(Tailwind, { config: { presets: [mail.pixelBasedPreset] } }, h('a', { class: 'p-4 text-sm' }))), /padding:16px;font-size:14px;line-height:20px/)

  // Markdown, the text and the lines to read.
  assert.equal(body(await render(h(Markdown, { markdownCustomStyles: { link: { color: 'red' }, bold: {} } }, '**a** [b](https://c.d)\n\n- [x] e\n'))), '<div data-id="react-email-markdown"><p><strong>a</strong> <a href="https://c.d" target="_blank" style="color:red">b</a></p>\n<ul>\n<li>☑ e</li>\n</ul>\n</div>')
  assert.equal(await render(view(h(Preview, null, 'some'), h(Heading, null, 'Olá'), h('a', { href: 'https://a.b' }, 'c')), { plainText: true }), 'OLÁ\n\nc https://a.b')
  assert.match(await render(view(h(Text, null, 'a ', h('b', null, 'b'))), { pretty: true }), /\n {12}<p style="[^"]*">a <b>b<\/b><\/p>\n/)
}
{
  const output = new Map([
    ['src/a.tsx', "import { Html, Text } from '@react-email/components'\nimport { Button } from '@react-email/button'\n"],
    ['src/b.server.ts', "import { Resend } from 'resend'\nconst go = async () => { await new Resend().batch.send([{ react: View(), to }]) }\n"],
  ])
  assert.deepEqual([...ownPackages(output)].sort(), ['@react-email/button', '@react-email/components', '@react-email/render'])
  assert.equal(output.get('src/a.tsx'), "import { Html, Text } from '@tessurix/react/email'\nimport { Button } from '@tessurix/react/email'\n")
  assert.equal(output.get('src/b.server.ts'), "import { render as renderEmail } from '@tessurix/react/email'\nimport { Resend } from 'resend'\nconst go = async () => { await new Resend().batch.send([{ html: await renderEmail(View()), to }]) }\n")
  // What has no equivalent keeps all of the packages.
  const other = new Map([['src/a.tsx', "import { CodeBlock } from '@react-email/components'\nimport { render } from '@react-email/render'\n"]])
  const text = other.get('src/a.tsx')
  assert.deepEqual([[...ownPackages(other)], other.get('src/a.tsx')], [[], text])
}

const { app, root, cli, put, build, serve, remove } = await installedApp('emails', { '@tessurix/react': '', react: '19.3.1', 'react-dom': '19.3.1', '@types/react': '19.3.4', '@types/react-dom': '19.3.0', resend: '^6' })
const project = {
  'tsconfig.json': JSON.stringify({ compilerOptions: { jsx: 'preserve', paths: { '@/*': ['./*'] } } }),
  'package.json': JSON.stringify({ name: 'loja', dependencies: { next: '16.5.3', react: '^19', 'react-dom': '^19', resend: '^6', '@react-email/components': '^1.0.0', '@react-email/render': '^2.0.0' }, devDependencies: { 'react-email': '^6' } }),
  'emails/boas-vindas.tsx': `import { Body, Button, Container, Head, Heading, Html, Img, Preview, Tailwind, Text, type TailwindConfig } from "@react-email/components"
import { Rodape } from "./rodape"
const config = { theme: { extend: { colors: { marca: "#00aaff" } } } } satisfies TailwindConfig
export default function BoasVindas({ nome }: { nome: string }) {
  return <Html lang="pt-BR"><Tailwind config={config}><Head /><Body className="bg-white font-sans"><Preview>Sua conta</Preview>
    <Container className="mx-auto p-5 sm:p-10"><Img src="https://loja.example/logo.png" alt="Loja" width="40" /><Heading className="text-marca">Olá, {nome}</Heading>
    <Text>Sua conta está <strong>pronta</strong>.</Text><Button href="https://loja.example/entrar" className="rounded bg-marca px-5 py-3 text-white hover:underline">Entrar</Button></Container><Rodape /></Body></Tailwind></Html>
}
`,
  'emails/rodape.tsx': 'import { Hr, Text } from "@react-email/components"\nexport const Rodape = () => <><Hr /><Text className="text-xs">Loja</Text></>\n',
  'app/api/enviar/route.ts': `import { Resend } from "resend"
import BoasVindas from "@/emails/boas-vindas"
const resend = new Resend(process.env.CHAVE)
export async function POST(request: Request) {
  const { nome, para } = await request.json()
  const { data, error } = await resend.emails.send({ from: "loja@loja.example", to: para, subject: "Oi", react: BoasVindas({ nome }) })
  return Response.json({ data, error })
}
`,
  'app/api/ver/route.tsx': `import { render } from "@react-email/render"
import BoasVindas from "@/emails/boas-vindas"
export async function GET(request: Request) {
  const texto = new URL(request.url).searchParams.has("texto")
  return new Response(await render(<BoasVindas nome="Ana" />, { plainText: texto }), { headers: { "content-type": "text/html; charset=utf-8" } })
}
`,
  'app/layout.tsx': 'export default function RootLayout({ children }: { children: React.ReactNode }) { return <html lang="pt-BR"><body>{children}</body></html> }',
  'app/page.tsx': 'export default function Home() { return <h1>Loja</h1> }',
}
const sent = []
const service = createServer(async (request, response) => {
  let text = ''
  for await (const part of request) text += part
  sent.push(JSON.parse(text))
  response.setHeader('content-type', 'application/json')
  response.end('{"id":"1"}')
}).listen(0, '127.0.0.1')
await once(service, 'listening')
const env = { CHAVE: 're_teste', RESEND_BASE_URL: 'http://127.0.0.1:' + service.address().port }
const text = 'OLÁ, ANA\n\nSua conta está pronta.\n\nEntrar https://loja.example/entrar\n\n----------------------------------------\n\nLoja'
const visit = async (base, log) => {
  const page = await fetch(base + '/api/ver')
  const html = await page.text()
  assert.equal(page.status, 200, html + log())
  assert.match(html, /^<!DOCTYPE html PUBLIC .*<html[^>]* lang="pt-BR"/)
  assert.match(html, /<title>Sua conta<\/title>/)
  assert.match(html, /<h1[^>]* style="color:rgb\(0,170,255\)"[^>]*>Olá, (?:<!-- -->)?Ana<\/h1>/)
  assert.match(html, /\.hover_underline:hover\{text-decoration-line:underline!important\}/)
  assert.match(html, /class="sm_p-10"/)
  assert.doesNotMatch(html, /rel="preload"|className|var\(|oklch/)
  assert.equal(await (await fetch(base + '/api/ver?texto')).text(), text)
}
const send = async (base) => {
  const answer = await (await fetch(base + '/api/enviar', { method: 'POST', body: JSON.stringify({ nome: '<Bia>', para: 'bia@a.example' }), headers: { origin: base } })).json()
  assert.deepEqual(answer, { data: { id: '1' }, error: null })
  const [{ html, react, to }] = sent.splice(0)
  assert.deepEqual([react, to], [undefined, 'bia@a.example'])
  assert.match(html, /Olá, (?:<!-- -->)?&lt;Bia&gt;/)
}

try {
  const next = join(root, 'next')
  for (const [path, text] of Object.entries(project)) {
    await mkdir(dirname(join(next, path)), { recursive: true })
    await writeFile(join(next, path), text)
  }
  const empty = async () => {
    for (const path of await readdir(join(app, 'src'))) if (path !== 'tessurix.d.ts') await rm(join(app, 'src', path), { recursive: true })
  }
  await empty()
  const run = spawnSync(process.execPath, [cli, 'migrate-next', next, '--write', app, '--force'], { cwd: app, encoding: 'utf8' })
  assert.equal(run.status, 0, run.stdout + run.stderr)
  const { dependencies, devDependencies } = JSON.parse(await readFile(join(app, 'package.json'), 'utf8'))
  // What stays is the command that shows the e-mails, which no file imports.
  assert.deepEqual(Object.keys({ ...dependencies, ...devDependencies }).filter((name) => /react-email/.test(name)), ['react-email'])
  let made = build()
  assert.equal(made.status, 0, made.stdout + made.stderr + (await readFile(join(app, 'MIGRACAO-NEXT.md'), 'utf8')))
  const both = async (base, log) => {
    await visit(base, log)
    await send(base)
  }
  await serve('start', both, env)
  await serve('dev', both, env)

  // The same with signals, without React.
  await empty()
  await put('src/style.css', "@import 'tailwindcss';\n")
  await put('src/pages/index.tsx', "import { h } from '@tessurix/runtime'\nexport default () => <h1>Loja</h1>\n")
  await put(
    'src/emails/boas-vindas.tsx',
    `import { type Child, h } from '@tessurix/runtime'
import { Body, Button, Container, Head, Heading, Hr, Html, Img, Preview, Tailwind, Text } from '@tessurix/runtime/email'
const theme = '@theme { --color-marca: #00aaff }'
const Rodape = ({ children }: { children?: Child }) => <footer><Hr /><Text class="text-xs">{children}</Text></footer>
export const BoasVindas = ({ nome }: { nome: string }) => (
  <Html lang="pt-BR">
    <Tailwind theme={theme}>
      <Head />
      <Body class="bg-white font-sans">
        <Preview>Sua conta</Preview>
        <Container class="mx-auto p-5 sm:p-10">
          <Img src="https://loja.example/logo.png" alt="Loja" width="40" />
          <Heading class="text-marca">Olá, {nome}</Heading>
          <Text>Sua conta está <strong>pronta</strong>.</Text>
          <Button href="https://loja.example/entrar" class="rounded bg-marca px-5 py-3 text-white hover:underline">Entrar</Button>
        </Container>
        <Rodape>Loja</Rodape>
      </Body>
    </Tailwind>
  </Html>
)
`,
  )
  await put(
    'src/pages/api/ver.server.ts',
    `import { render } from '@tessurix/runtime/email'
import { BoasVindas } from '../../emails/boas-vindas'
export const GET = async (request: Request) =>
  new Response(await render(BoasVindas({ nome: 'Ana' }), { plainText: new URL(request.url).searchParams.has('texto') }), { headers: { 'content-type': 'text/html; charset=utf-8' } })
`,
  )
  made = build()
  assert.equal(made.status, 0, made.stdout + made.stderr)
  await serve('start', visit)
  await serve('dev', visit)
} finally {
  service.close()
  await remove()
}
console.log('E-mails: elementos, classes, Markdown, texto e conversão ok')
