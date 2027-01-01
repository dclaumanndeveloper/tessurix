// clientAction(): functions of the server in the props of islands, and the values that JSON does not have.
import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { mkdir, rm, writeFile } from 'node:fs/promises'
import { dirname, join } from 'node:path'
import { installedApp, launchBrowser } from './tools/installed-app.mjs'
import { pack, unpack } from './dist/runtime.js'

{
  const through = (value) => {
    const body = new FormData()
    const text = JSON.stringify(pack(value, body))
    return unpack(JSON.parse(text), body)
  }
  const value = {
    texto: '$', nada: null, falta: undefined, data: new Date(5), mapa: new Map([[{ a: 1 }, new Set([1n, 'x'])]]),
    numeros: [NaN, Infinity, -Infinity, -0, 1.5], bytes: new Uint8Array([0, 255, 7]), reais: new Float64Array([1.5, 2]), cru: new Uint8Array([1, 2]).buffer,
    $: 'Date', v: 3, lista: [undefined, [{ $: 'Map' }]],
  }
  assert.deepStrictEqual(through(value), value)
  // assert of Node 22 says that two invalid dates are different.
  const bad = through(new Date(NaN))
  assert(bad instanceof Date && Number.isNaN(bad.getTime()))
  // A part of a larger buffer goes alone.
  assert.deepStrictEqual(through(Buffer.from('oi').subarray(1)), new Uint8Array([105]))
  assert.deepEqual(through({ toJSON: () => ({ ok: new Date(1) }) }), { ok: new Date(1) })
  assert.equal(Object.getPrototypeOf(through(JSON.parse('{"__proto__":{"a":1}}'))), Object.prototype)
  const form = new FormData()
  form.append('1.a', 'x')
  form.append('1.a', new File(['oi'], 'a.txt'))
  const [again, file, empty] = through([form, new File(['tchau'], 'b.txt'), new FormData()])
  assert.deepEqual([again.getAll('1.a')[0], again.getAll('1.a')[1].name, await file.text(), file.name, [...empty].length], ['x', 'a.txt', 'tchau', 'b.txt', 0])
  assert.throws(() => pack(new File([], 'a')), /navegador/)
  assert.throws(() => pack(() => {}), /Funções/)
  const body = new FormData()
  body.append('0.a', '1')
  for (const bad of [{ $: 'Action', v: 'tx' }, { $: 'eval', v: '' }, { $: 'BigInt', v: '9'.repeat(1001) }, { $: 'Map', v: 3 }, { $: 'File', v: '0' }, { $: 'File', v: '7' }, { $: 'constructor' }]) assert.throws(() => unpack(bad, body), undefined, bad.$)
  // The same part only arrives once.
  assert.deepEqual(unpack([{ $: 'FormData', v: '0' }, { $: 'FormData', v: '0' }], body).map((item) => [...item].length), [1, 0])
}

const { app, build, serve, remove } = await installedApp('acoes', { '@tessurix/react': '', react: '^19', 'react-dom': '^19', '@types/react': '^19', '@types/react-dom': '^19' })
const files = {
  'src/lib/lista.server.ts': `
import { clientAction, cookies, notFound, redirect, revalidatePath } from '@tessurix/runtime'
export const lista: string[] = ['um', 'dois']
export const guardar = clientAction(async (dono: string, texto: string, quando: Date) => {
  lista.push([dono, texto, quando.getUTCFullYear()].join('/'))
  revalidatePath('/')
  return { quando: new Date(quando.getTime() + 1), nomes: new Map([[dono, new Set([texto])]]) }
}, { key: 'guardar', authorize: () => true })
export const enviar = clientAction(async (prefixo: string, antes: string, form: FormData) => {
  const arquivo = form.get('arquivo') as File
  return antes + prefixo + form.get('texto') + (await arquivo.text())
}, { key: 'enviar', authorize: () => true })
export const apagar = clientAction((item: string) => { lista.splice(lista.indexOf(item), 1); revalidatePath('/') }, { key: 'apagar', authorize: () => true })
export const sair = clientAction(async (como: string) => { if (como === 'nada') notFound(); if (como === 'cookie') { cookies().set('cor', 'azul'); return como } redirect('/outra?de=' + como) }, { key: 'sair', authorize: () => true })
export const fechada = clientAction(() => { lista.push('nunca') }, { key: 'fechada', authorize: ({ user }) => user === 'ninguem' })
`,
  'src/pages/react/painel.client.tsx': `
/** @jsxRuntime automatic */
/** @jsxImportSource react */
import { reactComponent } from '@tessurix/react'
import { memo, useActionState, useState, useTransition } from 'react'
let drawn = 0
const Filho = memo(({ aoApagar }: { aoApagar: () => Promise<void> }) => { drawn++; return <button id="apagar" onClick={() => aoApagar()}>apagar</button> })
type Props = {
  itens: string[]
  desde: Date
  nomes: Map<string, bigint>
  guardar: (texto: string, quando: Date) => Promise<{ quando: Date; nomes: Map<string, Set<string>> }>
  enviar: (antes: string, form: FormData) => Promise<string>
  acoes: { sair: (como: string) => Promise<string | undefined>; fechada: () => Promise<void> }
  apagar: () => Promise<void>
}
function Painel({ itens, desde, nomes, guardar, enviar, acoes, apagar }: Props) {
  const [saida, mudar] = useState('')
  const [estado, acao, espera] = useActionState(enviar, 'E:')
  const [, start] = useTransition()
  const tenta = (run: () => Promise<unknown>) => start(async () => { try { mudar(String(await run())) } catch (error) { mudar((error as Error).message) } })
  return <section>
    <p id="itens">{itens.join(',')}</p><i id="desde">{desde.getUTCFullYear()} {String(nomes.get('a'))}</i><output>{saida}</output>
    <button id="guardar" onClick={() => tenta(async () => { const r = await guardar('novo', new Date(Date.UTC(2001, 1))); return r.quando.toISOString() + [...r.nomes.get('bia')!] })}>guardar</button>
    <button id="cookie" onClick={() => tenta(() => acoes.sair('cookie'))}>cookie</button>
    <button id="nada" onClick={() => tenta(() => acoes.sair('nada'))}>nada</button>
    <button id="fechada" onClick={() => tenta(() => acoes.fechada())}>fechada</button>
    <button id="desenhos" onClick={() => mudar('desenhos ' + drawn)}>desenhos</button>
    <button id="sair" onClick={() => tenta(() => acoes.sair('react'))}>sair</button>
    <Filho aoApagar={apagar} />
    <form action={acao}><input name="texto" defaultValue="t" /><input type="file" name="arquivo" /><button id="enviar" disabled={espera}>enviar</button><b id="estado">{estado}</b></form>
  </section>
}
export default reactComponent(Painel)
`,
  'src/pages/sinal.client.tsx': `
/** @jsx h */
import { h, signal } from '@tessurix/runtime'
export default function Sinal({ guardar, em }: { guardar: (dono: string, texto: string, quando: Date) => Promise<{ quando: Date }>; em: Date }) {
  const texto = signal('sinal ' + em.getUTCFullYear())
  return <button id="sinal" onClick={async () => { const { quando } = await guardar('leo', 's', em); texto.set('feito ' + quando.getUTCMilliseconds()) }}>{texto}</button>
}
`,
  'src/pages/simples.client.tsx': `
/** @jsx h */
import { h } from '@tessurix/runtime'
export default function Simples({ a }: { a: string }) { return <u>{a}</u> }
`,
  'src/pages/index.server.tsx': `
/** @jsx h */
import { h, Form, cookies } from '@tessurix/runtime'
import { apagar, enviar, fechada, guardar, lista, sair } from '../lib/lista.server.js'
import Painel from './react/painel.client.js'
import Sinal from './sinal.client.js'
export default async function Inicio() {
  return <main>
    <em id="cor">{cookies().get('cor') ?? 'sem cor'}</em>
    <Painel itens={lista} desde={new Date(0)} nomes={new Map([['a', 10n]])} guardar={guardar.with('bia')} enviar={enviar.with('segredo-')} acoes={{ sair, fechada }} apagar={apagar.with('um')} />
    <Sinal guardar={guardar} em={new Date(0)} />
    <Form id="semjs" action={apagar.with('dois')}><button>sem JS</button><button formaction={sair.with('botao')}>botão</button></Form>
  </main>
}
`,
  'src/pages/outra.server.tsx': `
/** @jsx h */
import { h, type ServerProps } from '@tessurix/runtime'
import Simples from './simples.client.js'
export default function Outra({ query }: ServerProps) { return <h1>outra {query.get('de')} <Simples a="b" /></h1> }
`,
}
try {
  await rm(join(app, 'src/pages/index.tsx'), { force: true })
  for (const [path, text] of Object.entries(files)) {
    await mkdir(dirname(join(app, path)), { recursive: true })
    await writeFile(join(app, path), text.trimStart())
  }
  const done = build()
  assert.equal(done.status, 0, done.stdout + done.stderr)
  await serve('start', async (base, log) => {
    const html = await (await fetch(base + '/')).text()
    assert(!html.includes('segredo') && html.replaceAll('<!-- -->', '').includes('1970 10') && html.includes('sinal 1970'), html)
    // The arguments of the call only reach what was declared with clientAction(), from this site.
    const props = JSON.parse(/data-props="([^"]*itens[^"]*)"/.exec(html)[1].replaceAll('&quot;', '"').replaceAll('&#34;', '"'))
    const call = (name, args, headers = {}) => {
      const body = new FormData()
      body.append('call', typeof args === 'string' ? args : JSON.stringify({ args }))
      return fetch(base + '/?_action=' + name, { method: 'POST', body, headers: { origin: base, 'x-tessurix-action': '1', 'x-tessurix-call': '1', ...headers } })
    }
    const { v: leave } = props.acoes.sair
    assert.equal(props.acoes.sair.$, 'Action')
    assert.deepEqual(await (await call(leave, ['x'])).json(), { redirect: '/outra?de=x', replace: false })
    assert.equal((await call(leave, ['x'], { origin: 'https://fora.example' })).status, 403)
    assert.equal((await call(props.acoes.fechada.v, [])).status, 403)
    assert.equal((await call(props.guardar.v.replace(/^(.{40})(.)/, (_, start, letter) => start + (letter === 'A' ? 'B' : 'A')), ['a'])).status, 404)
    // A valid token from '/' cannot be replayed on '/outra', and bare unsigned tokens are refused.
    const replay = new FormData()
    replay.append('call', JSON.stringify({ args: ['x'] }))
    assert.equal((await fetch(base + '/outra?_action=' + leave, { method: 'POST', body: replay, headers: { origin: base, 'x-tessurix-action': '1', 'x-tessurix-call': '1' } })).status, 404)
    const bareId = createHash('sha256').update('sair').digest('hex').slice(0, 24)
    assert.equal((await call('tx-' + bareId, ['x'])).status, 404)
    for (const bad of ['{', '{"args":1}', '{"args":[{"$":"Action","v":"x"}]}', '{"args":' + '['.repeat(200000) + '}']) assert.equal((await call(leave, bad)).status, 400)
    const browser = await launchBrowser()
    try {
      const plain = await browser.newPage({ javaScriptEnabled: false })
      await plain.goto(base + '/')
      await plain.click('text=sem JS')
      assert.equal(await plain.textContent('#itens'), 'um')
      await plain.click('text=botão')
      assert.equal(new URL(plain.url()).search, '?de=botao')
      const page = await browser.newPage()
      const problems = []
      const asked = []
      page.on('pageerror', (error) => problems.push(error.stack))
      if (process.env.DEBUG_TX) page.on('response', async (r) => console.log(r.status(), r.url(), r.headers()['content-type'], (await r.text()).slice(-300))), page.on('console', (m) => console.log('C', m.text()))
      page.on('request', (request) => asked.push(new URL(request.url()).pathname))
      const ready = () => page.waitForFunction(() => performance.getEntriesByName('tessurix:boot').length, null, { timeout: 10000 }).catch((error) => Promise.reject(Error(error.message + problems + log() + asked)))
      await page.goto(base + '/outra')
      await ready()
      await page.waitForLoadState('networkidle')
      const before = new Set(asked)
      await page.goto(base + '/?a=1')
      await ready()
      const shows = async (text) => {
        await page.waitForFunction((text) => document.querySelector('output').textContent === text, text, { timeout: 5000 }).catch(async () => assert.equal(await page.textContent('output'), text, log() + problems))
      }
      await page.click('#guardar')
      await shows('2001-02-01T00:00:00.001Znovo')
      assert.equal(await page.textContent('#itens'), 'um,bia/novo/2001')
      // The actions stayed the same, so what depends on them was not drawn again.
      await page.click('#desenhos')
      await shows('desenhos 1')
      await page.click('#cookie')
      await shows('cookie')
      assert.equal(await page.textContent('#cor'), 'azul')
      await page.click('#nada')
      await shows('A ação do servidor falhou: 404')
      await page.click('#fechada')
      await shows('A ação do servidor falhou: 403')
      await page.setInputFiles('input[type=file]', { name: 'a.txt', mimeType: 'text/plain', buffer: Buffer.from('!') })
      await page.click('#enviar')
      await page.waitForFunction(() => document.querySelector('#estado').textContent === 'E:segredo-t!')
      await page.click('#apagar')
      await page.waitForFunction(() => document.querySelector('#itens').textContent === 'bia/novo/2001')
      await page.click('#sinal')
      await page.waitForFunction(() => document.querySelector('#itens').textContent.endsWith('leo/s/1970'))
      assert.equal(new URL(page.url()).search, '?a=1')
      await page.click('#sair')
      await page.waitForFunction(() => document.querySelector('h1')?.textContent === 'outra react b')
      assert.deepEqual(problems, [])
      // Only the page with these values asks for the file that reads them.
      const [reader] = [...new Set(asked)].filter((path) => !before.has(path) && /^\/_tessurix\/[a-f0-9]{24}\.js$/.test(path))
      assert(reader, 'reader')
    } finally {
      await browser.close()
    }
  })
  // Files alone cannot answer an action.
  for (const name of ['index', 'outra']) await rm(join(app, 'src/pages/' + name + '.server.tsx'))
  await writeFile(join(app, 'src/pages/index.server.tsx'), `/** @jsx h */
import { h } from '@tessurix/runtime'
import { guardar } from '../lib/lista.server.js'
import Sinal from './sinal.client.js'
export const prerender = true
export default function Inicio() { return <Sinal guardar={guardar} em={new Date(0)} /> }
`)
  const out = build({}, '--export')
  assert.notEqual(out.status, 0)
  assert.match(out.stdout + out.stderr, /precisam de um servidor/)
} finally {
  await remove()
}
console.log('clientAction: islands of React and signals, forms, dates, Map, files, redirect, cookies and refused calls')
