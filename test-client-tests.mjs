// tessurix test opens components in a page: *.client.test.tsx, with the runtime of the browser and React.
import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { readFile, rm } from 'node:fs/promises'
import { join } from 'node:path'
import { installedApp } from './tools/installed-app.mjs'

const own = JSON.parse(await readFile('package.json', 'utf8')).devDependencies
const { app, cli, put, build, remove } = await installedApp('testes', { '@tessurix/react': '', react: own.react, 'react-dom': own['react-dom'], '@types/react': own['@types/react'], '@types/react-dom': own['@types/react-dom'], jsdom: own.jsdom })
const run = (...args) => {
  const env = { ...process.env }
  // Set by node --test, and it changes how a nested runner reports.
  delete env.NODE_TEST_CONTEXT
  const result = spawnSync(process.execPath, [cli, 'test', ...args], { cwd: app, env, encoding: 'utf8', windowsHide: true })
  return { status: result.status, text: result.stdout + result.stderr }
}
const testing = "import { assert, open, test } from '@tessurix/runtime/testing'\n"
const react = '/** @jsxRuntime automatic */\n/** @jsxImportSource react */\n'
try {
  await put('src/pages/contador.module.css', '.caixa { padding: 1px }')
  await put('src/pages/contador.client.tsx', `import { computed, effect, h, signal, useParams, usePathname } from '@tessurix/runtime'
import styles from './contador.module.css'
export const fechados: string[] = []
export default function Contador({ inicio = 0 }: { inicio?: number }) {
  const vezes = signal(inicio)
  const nome = signal('')
  const lugar = usePathname()
  const largura = signal(0)
  const loja = useParams<{ loja?: string }>()
  effect(() => {
    const fim = new AbortController()
    window.addEventListener('resize', () => largura.set(largura.get() + 1), { signal: fim.signal })
    return () => { fim.abort(); fechados.push('sim') }
  })
  return <section class={styles.caixa}>
    <button onClick={() => vezes.set(vezes.get() + 1)}>Somar</button>
    <output>{vezes}</output> <i>{largura}</i> <small>{lugar}</small> <b>{computed(() => loja.get().loja ?? '')}</b>
    <form onSubmit={(e) => { e.preventDefault(); nome.set(String(new FormData(e.currentTarget as HTMLFormElement).get('nome'))) }}>
      <label>Nome <input name="nome"/></label><button>Enviar</button>
    </form>
    <p>{nome}</p>
  </section>
}
`)
  await put('src/pages/contador.client.test.tsx', "import { h } from '@tessurix/runtime'\n" + testing + `import Contador, { fechados } from './contador.client.js'
test('conta e envia', async () => {
  const view = await open(() => <Contador inicio={2} />, { path: '/loja?x=1', params: { loja: 'sul' } })
  await view.click('button', 'Somar')
  assert.equal(view.get('output').textContent, '3')
  assert.equal(view.get('small').textContent, '/loja')
  assert.equal(view.get('b').textContent, 'sul')
  window.dispatchEvent(new Event('resize'))
  assert.equal(view.get('i').textContent, '1')
  await view.fill(view.field('Nome'), 'Ana')
  await view.press('Enter')
  assert.equal(view.get('p').textContent, 'Ana')
  assert.equal(view.find('table'), undefined)
  assert.throws(() => view.get('table'), /Nada na página para table/)
})
test('fecha no fim do teste', () => {
  assert.deepEqual(fechados, ['sim'])
  assert.equal(document.body.children.length, 0)
})
test('mais de um arquivo no mesmo endereço', async () => {
  const pedidos: string[] = []
  const antes = globalThis.fetch
  globalThis.fetch = async (endereco) => { pedidos.push(String(endereco)); return Response.json({ ok: true }) }
  assert.deepEqual(await (await fetch('/api/x')).json(), { ok: true })
  globalThis.fetch = antes
  assert.deepEqual(pedidos, ['/api/x'])
  localStorage.setItem('a', '1')
  assert.equal(window.localStorage.getItem('a'), '1')
  assert.equal(matchMedia('(max-width: 1px)').matches, false)
})
`)
  await put('src/pages/lista.client.tsx', react + `import { useEffect, useState } from 'react'
import { useSearchParams } from '@tessurix/react/navigation'
export default function Lista() {
  const [itens, setItens] = useState<string[]>([])
  const [texto, setTexto] = useState('')
  const [pronto, setPronto] = useState(false)
  const busca = useSearchParams()
  useEffect(() => { const chega = () => setPronto(true); window.addEventListener('chega', chega); return () => window.removeEventListener('chega', chega) }, [])
  return <><input aria-label="Item" value={texto} onChange={(e) => setTexto(e.target.value)} />
    <button onClick={() => { setItens([...itens, texto]); setTexto('') }}>Incluir</button>
    <ul>{itens.map((item) => <li key={item}>{item}</li>)}</ul><b>{pronto ? 'pronto ' + busca.get('q') : 'espere'}</b></>
}
`)
  await put('src/pages/lista.client.test.tsx', react + testing + `import Lista from './lista.client.js'
test('React', async () => {
  const view = await open(<Lista />, { path: '/?q=abc' })
  assert.equal(view.get('b').textContent, 'espere')
  for (const item of ['um', 'dois']) {
    await view.fill(view.field('Item'), item)
    await view.click('button', /incluir/i)
  }
  assert.deepEqual(view.all('li').map((item) => item.textContent), ['um', 'dois'])
  assert.equal(view.field('Item').value, '')
  setTimeout(() => window.dispatchEvent(new Event('chega')), 30)
  await view.wait(() => assert.equal(view.get('b').textContent, 'pronto abc'))
})
`)
  await put('src/servidor.test.tsx', `import { h } from '@tessurix/runtime'
import { assert, renderToString, test } from '@tessurix/runtime/testing'
test('sem página', async () => { assert.equal(typeof document, 'undefined'); assert.equal(await renderToString(<p>oi</p>), '<p>oi</p>') })
`)
  const all = run()
  assert.equal(all.status, 0, all.text)
  assert.match(all.text, /pass 5/)
  assert.doesNotMatch(all.text, /not wrapped in act|Not implemented/)
  // The types are checked, and the tests are not part of the site.
  const made = build()
  assert.equal(made.status, 0, made.stdout + made.stderr)
  await put('src/errado.client.test.tsx', testing + "import { renderToString } from '@tessurix/runtime/testing'\ntest('servidor', async () => { await renderToString('a') })\ntest('espera', async () => { const view = await open(() => 'nada'); await view.wait(() => view.get('b'), { timeout: 50 }) })\n")
  const wrong = run('errado')
  assert.equal(wrong.status, 1)
  assert.match(wrong.text, /renderToString é do servidor/)
  assert.match(wrong.text, /Nada na página para b:\n\s*nada/)
  await rm(join(app, 'node_modules/jsdom'), { recursive: true, force: true })
  assert.match(run('contador').text, /pnpm add -D jsdom/)
} finally {
  await remove()
}
console.log('OK client tests: signals, React, forms, waits, cleanup and errors')
