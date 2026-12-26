// Elements returned by an action: the server draws them, and the component shows them with their islands working.
import assert from 'node:assert/strict'
import { mkdir, rm, writeFile } from 'node:fs/promises'
import { dirname, join } from 'node:path'
import { installedApp, launchBrowser } from './tools/installed-app.mjs'

const { app, build, serve, remove } = await installedApp('desenhos', { '@tessurix/react': '', react: '^19', 'react-dom': '^19', '@types/react': '^19', '@types/react-dom': '^19' })
const react = '/** @jsxRuntime automatic */\n/** @jsxImportSource react */\n'
const files = {
  'src/pages/conta.client.tsx': `${react}import { useEffect, useState } from 'react'
import { reactComponent } from '@tessurix/react'
import { usePathname, useSearchParams } from '@tessurix/react/navigation'
export default reactComponent(function Conta({ nome, vai }: { nome: string; vai: Promise<string> }) {
  const [n, setN] = useState(0)
  const onde = usePathname() + '?' + useSearchParams().toString()
  const [valor, setValor] = useState('')
  useEffect(() => { const vivas = document.body.dataset; vivas.vivas = String(Number(vivas.vivas ?? 0) + 1); void vai.then(setValor); return () => { vivas.vivas = String(Number(vivas.vivas) - 1) } }, [vai])
  return <button className="conta" title={onde} onClick={() => setN(n + 1)}>{nome} {n} {valor}</button>
})
`,
  'src/lib/acoes.server.tsx': `import { clientAction, h } from '@tessurix/runtime'
import Conta from '../pages/conta.client.js'
import Som from '../pages/som.client.js'
async function Lento({ texto }: { texto: string }) { await Promise.resolve(); return <b class="lento">{texto}</b> }
export const cartao = clientAction(async (nome: string) => <article title={nome}>{nome} & <Lento texto="<ok>" /><Conta nome={nome} vai={Promise.resolve('v')} /><Som /></article>, { key: 'cartao', authorize: () => true })
export const falar = clientAction(async (antes: { id: number; ui: HTMLElement }[], form: FormData) => [...antes, { id: antes.length, ui: <Lento texto={String(form.get('texto'))} /> }], { key: 'falar', authorize: () => true })
export const embrulhar = clientAction(async (antes: { ui: HTMLElement }) => <div>{antes.ui}</div>, { key: 'embrulhar', authorize: () => true })
export async function remota(texto: string) { return { data: new Date(0), ui: <Lento texto={texto} /> } }
`,
  'src/pages/api/remotas.server.ts': `import { actionHandler } from '@tessurix/react/actions-server'
import { remota } from '../../lib/acoes.server.js'
export const POST = actionHandler({ remota }, { authorize: () => true })
`,
  'src/pages/som.client.tsx': `import { h, signal } from '@tessurix/runtime'
export default function Som() { const n = signal(0); return <i class="som" onClick={() => n.set(n.get() + 1)}>{n}</i> }
`,
  'src/pages/sinais.client.tsx': `import { controlled, h, signal, type Child } from '@tessurix/runtime'
export default function Sinais({ cartao }: { cartao: (nome: string) => Promise<Child> }) {
  const visto = signal<Child>('nada')
  return <section id="sinais"><button id="pedir" onClick={async () => visto.set(await cartao('sinal'))}>pedir</button>{controlled(visto, (item) => item)}</section>
}
`,
  'src/pages/painel.client.tsx': `${react}import { useActionState, useState, type ReactNode } from 'react'
import { reactComponent } from '@tessurix/react'
import { serverAction } from '@tessurix/react/actions'
import type * as acoes from '../lib/acoes.server.js'
const remota = serverAction<typeof acoes.remota>('/api/remotas', 'remota')
type Fala = { id: number; ui: ReactNode }
type Props = { cartao: (nome: string) => Promise<ReactNode>; falar: (antes: Fala[], form: FormData) => Promise<Fala[]>; embrulhar: (antes: Fala) => Promise<ReactNode> }
export default reactComponent(function Painel({ cartao, falar, embrulhar }: Props) {
  const [lista, setLista] = useState<ReactNode[]>([])
  const [erro, setErro] = useState('')
  const [falas, enviar] = useActionState(falar, [])
  return <main>
    <button id="mais" onClick={async () => { const novo = await cartao('c' + lista.length); setLista((antes) => [...antes, novo]) }}>mais</button>
    <button id="limpar" onClick={() => setLista([])}>limpar</button>
    <button id="remota" onClick={async () => { const { data, ui } = await remota('longe'); setLista([data.getUTCFullYear(), ui]) }}>remota</button>
    <button id="embrulhar" onClick={() => embrulhar(falas[0]!).catch((e: Error) => setErro(e.message))}>embrulhar</button>
    <div id="lista">{lista}</div>
    <form action={enviar}><input name="texto" /><button id="falar">falar</button></form>
    <ol>{falas.map(({ id, ui }) => <li key={id}>{ui}</li>)}</ol><p id="falha">{erro}</p>
  </main>
})
`,
  'src/pages/index.server.tsx': `import { h } from '@tessurix/runtime'
import { cartao, embrulhar, falar } from '../lib/acoes.server.js'
import Painel from './painel.client.js'
import Sinais from './sinais.client.js'
export default function Inicio() { return <div><Painel cartao={cartao} falar={falar} embrulhar={embrulhar} /><Sinais cartao={cartao} /></div> }
`,
}
await rm(join(app, 'src/pages/index.tsx'), { force: true })
for (const [path, text] of Object.entries(files)) {
  await mkdir(dirname(join(app, path)), { recursive: true })
  await writeFile(join(app, path), text)
}
const result = build()
assert.equal(result.status, 0, result.stdout + result.stderr)
await serve('start', async (base, log) => {
  const browser = await launchBrowser()
  try {
    const page = await browser.newPage()
    const problems = []
    page.on('pageerror', (error) => problems.push(error.message))
    page.on('console', (message) => message.type() === 'error' && !message.location().url.endsWith('/favicon.ico') && problems.push(message.text()))
    const shows = (selector, text) =>
      page.waitForFunction(([selector, text]) => [...document.querySelectorAll(selector)].map((el) => el.textContent).join() === text, [selector, text], { timeout: 5000 }).catch(async (error) => assert.fail(selector + ' ' + text + ' ' + error.message + problems + log() + (await page.evaluate(() => document.body.innerHTML))))
    await page.goto(base + '/?q=1')
    await page.waitForFunction(() => performance.getEntriesByName('tessurix:boot').length)
    const answer = page.waitForResponse((response) => response.request().method() === 'POST')
    await page.click('#mais')
    assert.match((await (await answer).json()).value.v, /title="\/\?q=1"/, 'the server draws for the address of the page')
    await shows('#lista .lento', '<ok>')
    await shows('#lista .conta', 'c0 0 v')
    assert.equal(await page.getAttribute('#lista .conta', 'title'), '/?q=1')
    await page.click('#lista .conta')
    await page.click('#lista .som')
    await page.click('#mais')
    await shows('#lista .conta', 'c0 1 v,c1 0 v')
    await shows('#lista .som', '1,0')
    assert.equal(await page.getAttribute('#lista article', 'title'), 'c0')
    await shows('body', await page.textContent('body'))
    assert.equal(await page.evaluate(() => document.body.dataset.vivas), '2')
    await page.click('#limpar')
    await page.waitForFunction(() => document.body.dataset.vivas === '0', null, { timeout: 5000 })
    await page.click('#remota')
    await shows('#lista', '1970longe')
    // The previous state comes back with what it already showed.
    for (const texto of ['a', '<b>']) {
      await page.fill('[name=texto]', texto)
      await page.click('#falar')
      await shows('ol .lento', texto === 'a' ? 'a' : 'a,<b>')
    }
    await page.click('#pedir')
    await shows('#sinais .conta', 'sinal 0 v')
    await page.click('#sinais .som')
    await shows('#sinais .som', '1')
    assert.deepEqual(problems, [])
    await page.click('#embrulhar')
    await page.waitForFunction(() => /falhou: 500/.test(document.querySelector('#falha').textContent), null, { timeout: 5000 })
    assert.match(log(), /can only be returned as it came/)
  } finally {
    await browser.close()
  }
})
await remove()
console.log('OK elements returned by actions, with their islands and as the previous state')
