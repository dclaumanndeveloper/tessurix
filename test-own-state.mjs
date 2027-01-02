// The packages of state and data: Redux Toolkit, redux, react-redux, reselect, jotai, immer, use-immer, superjson and lodash. Their names, how a project of Next.js changes to them, and a page that uses them all.
import assert from 'node:assert/strict'
import { mkdir, readdir, readFile, rm, writeFile } from 'node:fs/promises'
import { spawnSync } from 'node:child_process'
import { dirname, join } from 'node:path'
import { pathToFileURL } from 'node:url'
import { installedApp, launchBrowser } from './tools/installed-app.mjs'
import { ownPackages, sharedPackages } from './tools/next-own.mjs'
import { stateClassics, stateOwn, stateSince } from './tools/next-state.mjs'
import { createStore, persist } from './dist/store.js'

{
  // persist() handles QuotaExceededError without crashing state updates.
  const store = createStore()(
    persist(
      (set) => ({ count: 0, inc: () => set((s) => ({ count: s.count + 1 })) }),
      {
        name: 'quota-test',
        storage: {
          getItem: () => null,
          setItem: () => {
            throw new DOMException('quota exceeded', 'QuotaExceededError')
          },
          removeItem: () => {},
        },
      },
    ),
  )
  store.getState().inc()
  assert.equal(store.getState().count, 1)
}

const placeOf = (place, kind) => place.replace('@tessurix/runtime/', kind + '/').replace('@tessurix/react/', kind + '/react/')
const load = (place) => import(pathToFileURL(placeOf(place, 'dist') + '.js').href)
{
  // Every name of the table is in its module, as a value or as a type. The files that a module exports again count too.
  const textOf = async (file) => {
    const text = await readFile(file + '.ts', 'utf8')
    const others = await Promise.all([...text.matchAll(/^export (?:type )?\* from '(.*)\.js'/gm)].map(([, path]) => textOf(join(dirname(file), path))))
    return [text, ...others].join('\n')
  }
  const tables = [...Object.values(stateOwn), ...Object.values(stateClassics).flatMap((list) => list.map(([, table]) => table))]
  const modules = new Map()
  for (const [name, [place, other]] of tables.flatMap((table) => Object.entries(table))) {
    if (!modules.has(place)) modules.set(place, { values: await load(place), text: await textOf(placeOf(place, 'src')) })
    const { values, text } = modules.get(place)
    const wanted = other ?? name
    assert.ok(wanted in values || new RegExp(`^export (declare )?(type|interface|class) ${wanted}\\b|^export (type )?\\{[^}]*\\b${wanted}\\b`, 'm').test(text), `${place}: ${wanted}`)
  }
  assert.deepEqual(Object.keys(stateOwn).filter((name) => !/^zustand|^lodash\.|.\//.test(name.replace('@reduxjs/', '')) && stateSince[name] === undefined && name !== 'use-immer'), [])

  const change = (text, dependencies = {}) => {
    const files = new Map([['a.tsx', text]])
    const gone = ownPackages(files, sharedPackages('.', dependencies), dependencies)
    return [[...gone].sort(), files.get('a.tsx')]
  }
  const own = '@tessurix/runtime/small/'
  const inReact = '@tessurix/react/small/'
  for (const [before, after, dependencies] of [
    // The whole lodash, whose name also is the one of what a function does not use.
    ["import _ from 'lodash'\nconst a: _.Dictionary<number> = _.mapValues(b, (_, name) => name.length)", `import * as _ from '${own}lodash'\nconst a: _.Dictionary<number> = _.mapValues(b, (_, name) => name.length)`],
    ["import _, { debounce as later } from 'lodash'\n_.get(a, 'b')", `import * as _ from '${own}lodash'\nimport { debounce as later } from '${own}lodash'\n_.get(a, 'b')`],
    ["import * as _ from 'lodash-es'\nfor (const _ of list) use(_)\n_.uniq(a)", `import * as _ from '${own}lodash'\nfor (const _ of list) use(_)\n_.uniq(a)`],
    ["import debounce from 'lodash/debounce'\nimport isEqual from 'lodash.isequal'\nimport { groupBy, type DebouncedFunc } from 'lodash'", `import { debounce } from '${own}lodash'\nimport { isEqual } from '${own}lodash'\nimport { groupBy } from '${own}lodash'\nimport type { DebouncedFunc } from '${own}lodash'`],
    ["import produce, { type Draft } from 'immer'", `import { produce } from '${own}immer'\nimport type { Draft } from '${own}immer'`, { immer: '^9.0.21' }],
    ["import { atom, useAtom } from 'jotai'\nimport { atomWithStorage } from 'jotai/utils'\nimport { createStore } from 'jotai/vanilla'", `import { atom, useAtom } from '${inReact}jotai'\nimport { atomWithStorage } from '${inReact}jotai-utils'\nimport { createStore } from '${own}jotai'`],
    ["import superjson, { type SuperJSONResult } from 'superjson'", `import superjson from '${own}superjson'\nimport type { SuperJSONResult } from '${own}superjson'`],
    ["import { configureStore, type PayloadAction } from '@reduxjs/toolkit'\nimport { Provider } from 'react-redux'\nimport { useImmer } from 'use-immer'", `import { configureStore } from '${own}redux-toolkit'\nimport type { PayloadAction } from '${own}redux-toolkit'\nimport { Provider } from '${inReact}react-redux'\nimport { useImmer } from '${inReact}use-immer'`],
    ["import { create } from 'zustand'\nimport { immer } from 'zustand/middleware/immer'", `import { create } from '@tessurix/react/store'\nimport { immer } from '${own}zustand-immer'`],
  ])
    assert.equal(change(before, dependencies)[1], after)
  // What stays: a chain, a name that is not here, an older version, and the whole family when one of it stays.
  for (const [text, dependencies] of [
    ["import _ from 'lodash'\n_(list).map(f).value()", {}],
    ["import _ from 'lodash'\n_.chain(list).map(f).value()", {}],
    ["import _ from 'lodash'\n_.partial(f, _, 1)", {}],
    ["import fp from 'lodash/fp'\nimport { get } from 'lodash'", {}],
    ["import { enableES5 } from 'immer'", { immer: '^9.0.0' }],
    ["import { createStore } from 'redux'", { redux: '^4.2.1' }],
    ["import { configureStore } from '@reduxjs/toolkit'\nimport { createApi } from '@reduxjs/toolkit/query/react'\nimport { useSelector } from 'react-redux'\nimport { produce } from 'immer'", {}],
    ["import { create } from 'zustand'\nimport { immer } from 'zustand/middleware/immer'\nimport { createApi } from '@reduxjs/toolkit/query'\nimport { produce } from 'immer'", {}],
    ["import { atom } from 'jotai'", { jotai: '^2.6.0', 'jotai-tanstack-query': '^0.9.0' }],
  ])
    assert.deepEqual(change(text, dependencies), [[], text])
}
{
  // Some answers that are easy to get wrong.
  const _ = await load('@tessurix/runtime/small/lodash')
  assert.deepEqual([_.get({ a: [{ b: 1 }] }, 'a[0].b'), _.camelCase('São João-da_Barra'), _.chunk([1, 2, 3], 2), _.merge({ a: [1, { b: 2 }] }, { a: [3, { c: 4 }] }), _.isEqual(new Map([[1, { a: NaN }]]), new Map([[1, { a: NaN }]])), _.sortBy([{ n: 2 }, { n: 1 }, {}], 'n'), _.template('<% for (const x of l) { %><b><%- x %></b><% } %>')({ l: ['<'] })], [1, 'saoJoaoDaBarra', [[1, 2], [3]], { a: [3, { b: 2, c: 4 }] }, true, [{ n: 1 }, { n: 2 }, {}], '<b>&lt;</b>'])
  const { default: superjson } = await load('@tessurix/runtime/small/superjson')
  const data = { quando: new Date(0), lista: new Set([1n, undefined]), mapa: new Map([['a.b', /x/gi]]), nada: undefined, nan: Number.NaN, site: new URL('https://tessurix.dev/a') }
  data.lista2 = data.lista
  const text = superjson.stringify(data)
  assert.equal(text, '{"json":{"quando":"1970-01-01T00:00:00.000Z","lista":["1",null],"mapa":[["a.b","/x/gi"]],"nada":null,"nan":"NaN","site":"https://tessurix.dev/a","lista2":["1",null]},"meta":{"values":{"quando":["Date"],"lista":["set",{"0":["bigint"],"1":["undefined"]}],"mapa":["map",{"0.1":["regexp"]}],"nada":["undefined"],"nan":["number"],"site":["URL"],"lista2":["set",{"0":["bigint"],"1":["undefined"]}]},"referentialEqualities":{"lista":["lista2"]},"v":1}}')
  const back = superjson.parse(text)
  assert.deepEqual(back, data)
  assert.equal(back.lista, back.lista2)
  const { applyPatches, enableMapSet, enablePatches, isDraft, produce, produceWithPatches } = await load('@tessurix/runtime/small/immer')
  enableMapSet()
  enablePatches()
  const first = { a: { b: [1, 2] }, m: new Map([['x', { n: 1 }]]), z: {} }
  const [next, patches, inverse] = produceWithPatches(first, (draft) => {
    assert.ok(isDraft(draft.a))
    draft.a.b.push(3)
    draft.m.get('x').n++
  })
  assert.deepEqual([next.a.b, next.m.get('x').n, next.z === first.z, Object.isFrozen(next.a.b), first.a.b], [[1, 2, 3], 2, true, true, [1, 2]])
  assert.deepEqual([applyPatches(first, patches), applyPatches(next, inverse), produce(first, () => {}) === first], [next, first, true])
  const { configureStore, createAsyncThunk, createEntityAdapter, createListenerMiddleware, createSlice } = await load('@tessurix/runtime/small/redux-toolkit')
  const notes = createEntityAdapter({ sortComparer: (a, b) => a.n - b.n })
  const search = createAsyncThunk('notes/search', async (n, { rejectWithValue }) => (n ? [{ id: 'c', n }] : rejectWithValue('empty')))
  const slice = createSlice({ name: 'notes', initialState: notes.getInitialState({ error: '' }), reducers: { added: notes.addOne }, extraReducers: (is) => void is.addCase(search.fulfilled, notes.upsertMany).addCase(search.rejected, (state, { payload }) => void (state.error = payload)) })
  const heard = []
  const listener = createListenerMiddleware()
  listener.startListening({ actionCreator: slice.actions.added, effect: async ({ payload }, api) => void heard.push(payload.id, (await api.take(search.fulfilled.match))[0].type) })
  const store = configureStore({ reducer: { notes: slice.reducer }, middleware: (all) => all().prepend(listener.middleware) })
  store.dispatch(slice.actions.added({ id: 'a', n: 9 }))
  await store.dispatch(search(4))
  await store.dispatch(search(0))
  assert.deepEqual([store.getState().notes, await store.dispatch(search(0)).unwrap().catch((error) => error)], [{ ids: ['c', 'a'], entities: { a: { id: 'a', n: 9 }, c: { id: 'c', n: 4 } }, error: 'empty' }, 'empty'])
  await new Promise((done) => setTimeout(done))
  assert.deepEqual(heard, ['a', 'notes/search/fulfilled'])
  assert.throws(() => store.getState().notes.ids.push('x'), TypeError)
}

const versions = { '@reduxjs/toolkit': '^2.17.0', redux: '^5.0.1', 'react-redux': '^9.3.3', reselect: '^5.4.0', jotai: '^2.20.3', immer: '^11.2.26', 'use-immer': '^0.11.0', superjson: '^2.2.7', lodash: '^4.18.1', 'lodash.debounce': '^4.0.8', zustand: '^5.0.0' }
const { app, root, cli, build, serve, remove } = await installedApp('estado', { '@tessurix/react': '', react: '^19', 'react-dom': '^19', '@types/react': '^19', '@types/react-dom': '^19', '@types/node': '^24' })
const project = {
  'tsconfig.json': JSON.stringify({ compilerOptions: { jsx: 'preserve', strict: true, paths: { '@/*': ['./*'] } } }),
  'package.json': JSON.stringify({ name: 'floricultura', scripts: { dev: 'next dev', build: 'next build' }, dependencies: { next: '16.5.3', react: '^19', 'react-dom': '^19', ...versions }, devDependencies: { '@types/lodash': '^4', '@types/lodash.debounce': '^4' } }),
  'app/layout.tsx': 'import { Fornece } from "@/components/fornece"\nexport const metadata = { title: "Floricultura" }\nexport default function Root({ children }: { children: React.ReactNode }) { return <html lang="pt-BR"><body><Fornece>{children}</Fornece></body></html> }',
  'lib/loja.ts': `import { configureStore, createAsyncThunk, createEntityAdapter, createSelector, createSlice, type PayloadAction } from "@reduxjs/toolkit"
import { useDispatch, useSelector } from "react-redux"
export type Flor = { id: string; nome: string; preco: number }
const flores = createEntityAdapter<Flor>({ sortComparer: (a, b) => a.nome.localeCompare(b.nome) })
export const busca = createAsyncThunk("flores/busca", async (nome: string, { rejectWithValue }) => {
  const resposta = await fetch("/api/flores?nome=" + nome)
  if (!resposta.ok) return rejectWithValue("sem " + nome)
  return (await resposta.json()) as Flor[]
})
const parte = createSlice({
  name: "flores",
  initialState: flores.getInitialState({ estado: "parado", desconto: 0 }),
  reducers: { some: flores.removeOne, desconta: (state, { payload }: PayloadAction<number>) => { state.desconto += payload } },
  extraReducers: (casos) => casos
    .addCase(busca.pending, (state) => { state.estado = "buscando" })
    .addCase(busca.fulfilled, (state, { payload }) => { state.estado = "pronto"; flores.upsertMany(state, payload) })
    .addCase(busca.rejected, (state, { payload }) => { state.estado = String(payload) })
})
export const { desconta, some } = parte.actions
export const criaLoja = () => configureStore({ reducer: { flores: parte.reducer } })
export type Loja = ReturnType<typeof criaLoja>
export type Estado = ReturnType<Loja["getState"]>
export const useLoja = useSelector.withTypes<Estado>(), usaEnvio = useDispatch.withTypes<Loja["dispatch"]>()
export const todas = flores.getSelectors((estado: Estado) => estado.flores)
export const total = createSelector([todas.selectAll, (estado: Estado) => estado.flores.desconto], (lista, desconto) => lista.reduce((soma, flor) => soma + flor.preco, 0) - desconto)`,
  'app/api/flores/route.ts': `import { NextResponse } from "next/server"
import _ from "lodash"
const base = [{ id: "1", nome: "Rosa", preco: 10 }, { id: "2", nome: "Cravo", preco: 4 }, { id: "3", nome: "Lírio", preco: 7 }]
export function GET(pedido: Request) {
  const nome = new URL(pedido.url).searchParams.get("nome")
  const lista = nome === "todas" ? base : _.filter(base, { nome: _.capitalize(nome ?? "") })
  return lista.length ? NextResponse.json(lista) : NextResponse.json({ erro: true }, { status: 404 })
}`,
  'app/page.tsx': `import superjson from "superjson"
import { groupBy, mapValues, orderBy } from "lodash"
import { Tela } from "@/components/tela"
export default function Home() {
  const vendas = [{ dia: "seg", n: 2 }, { dia: "ter", n: 5 }, { dia: "seg", n: 1 }]
  const soma = mapValues(groupBy(vendas, "dia"), (lista) => lista.reduce((s, v) => s + v.n, 0))
  return <main><p id="servidor">{JSON.stringify(soma)} {orderBy(vendas, ["n"], ["desc"])[0]!.n}</p><Tela dados={superjson.stringify({ quando: new Date(0), cores: new Set(["azul"]) })} /></main>
}`,
  'components/fornece.tsx': `"use client"
import { useState } from "react"
import { Provider } from "react-redux"
import { Provider as Atomos } from "jotai"
import { criaLoja } from "@/lib/loja"
export function Fornece({ children }: { children: React.ReactNode }) { const [loja] = useState(criaLoja); return <Provider store={loja}><Atomos>{children}</Atomos></Provider> }`,
  'components/tela.tsx': `"use client"
import { Suspense, useEffect, useState } from "react"
import { connect } from "react-redux"
import { atom, useAtom, useAtomValue, useSetAtom } from "jotai"
import { atomWithStorage, selectAtom } from "jotai/utils"
import { produce } from "immer"
import { useImmer } from "use-immer"
import superjson from "superjson"
import debounce from "lodash.debounce"
import { create } from "zustand"
import { immer } from "zustand/middleware/immer"
import { busca, desconta, type Estado, some, todas, total, usaEnvio, useLoja } from "@/lib/loja"
const conta = atom(1), dobro = atom((pega) => pega(conta) * 2), nome = atomWithStorage("nome", "ninguém"), par = selectAtom(conta, (n) => n % 2 === 0)
const lento = atom(async (pega) => { const n = pega(conta); await new Promise((r) => setTimeout(r, 30)); return "lento " + n })
type Vaso = { vaso: { agua: number }; rega: () => void }
const usaVaso = create<Vaso>()(immer((muda) => ({ vaso: { agua: 1 }, rega: () => muda((estado) => { estado.vaso.agua++ }) })))
function Lista() { const lista = useLoja(todas.selectAll), envia = usaEnvio(); return <ul id="flores">{lista.map((flor) => <li key={flor.id} onClick={() => envia(some(flor.id))}>{flor.nome}</li>)}</ul> }
const Total = connect((estado: Estado, { moeda }: { moeda: string }) => ({ texto: moeda + total(estado) }), { desconta })(({ texto, desconta }: { texto: string; desconta: (n: number) => void }) => <button id="total" onClick={() => desconta(1)}>{texto}</button>)
function Lento() { return <i id="lento">{useAtomValue(lento)}</i> }
function Atomos() { const [n, muda] = useAtom(conta), [quem, chama] = useAtom(nome), zera = useSetAtom(conta); return <p><button id="soma" onClick={() => muda((x) => x + 1)}>{n} {useAtomValue(dobro)} {String(useAtomValue(par))}</button><button id="zera" onClick={() => zera(0)}>zera</button><button id="nome" onClick={() => chama("Ana")}>{quem}</button></p> }
export function Tela({ dados }: { dados: string }) {
  const envia = usaEnvio(), estado = useLoja((tudo) => tudo.flores.estado), { quando, cores } = superjson.parse<{ quando: Date; cores: Set<string> }>(dados)
  const [ficha, muda] = useImmer({ dono: { nome: "Bia", tel: [1] } }), [vezes, conta] = useState(0), { vaso, rega } = usaVaso()
  const [depois] = useState(() => debounce(() => conta((n) => n + 1), 20)), [pronta, marca] = useState(false)
  useEffect(() => marca(true), [])
  return <section data-pronta={pronta}>
    <p id="datas">{quando.getTime()} {[...cores].join()}</p>
    <button id="busca" onClick={() => envia(busca("todas"))}>{estado}</button><button id="erra" onClick={() => envia(busca("cacto"))}>erra</button>
    <Lista /><Total moeda="R$ " /><Atomos /><Suspense fallback={<i id="lento">espera</i>}><Lento /></Suspense>
    <button id="ficha" onClick={() => muda((rascunho) => { rascunho.dono.tel.push(2) })}>{JSON.stringify(produce(ficha, (r) => { r.dono.nome = r.dono.nome.toUpperCase() }))}</button>
    <button id="espera" onClick={() => { depois(); depois(); depois() }}>{vezes}</button><button id="rega" onClick={rega}>{vaso.agua}</button>
  </section>
}`,
}
const old = join(root, 'antigo')
for (const [path, text] of Object.entries(project)) {
  await mkdir(dirname(join(old, path)), { recursive: true })
  await writeFile(join(old, path), text)
}
for (const path of await readdir(join(app, 'src'))) if (path !== 'tessurix.d.ts') await rm(join(app, 'src', path), { recursive: true })
const said = spawnSync(process.execPath, [cli, 'migrate-next', old, '--write', app, '--force'], { cwd: app, encoding: 'utf8' })
assert.equal(said.status, 0, said.stdout + said.stderr)
const { dependencies, devDependencies } = JSON.parse(await readFile(join(app, 'package.json'), 'utf8'))
assert.deepEqual(Object.keys({ ...dependencies, ...devDependencies }).filter((name) => name.replace('@types/', '') in versions), [])
const made = build()
assert.equal(made.status, 0, made.stdout + made.stderr)

const browser = await launchBrowser()
try {
  await serve('start', async (address) => {
    const page = await browser.newPage()
    const errors = []
    page.on('pageerror', (error) => errors.push(String(error)))
    page.on('console', (message) => message.type() === 'error' && !/favicon\.ico|\/api\/flores/.test(message.location().url) && errors.push(message.text()))
    const shows = (id, text) => page.waitForFunction(([id, text]) => document.getElementById(id)?.textContent === text, [id, text])
    const html = await (await fetch(address)).text()
    assert.match(html, /R\$ 0/)
    await page.goto(address)
    await page.locator('[data-pronta=true]').waitFor()
    assert.equal(await page.textContent('#servidor'), '{"seg":3,"ter":5} 5')
    assert.equal(await page.textContent('#datas'), '0 azul')
    await shows('lento', 'lento 1')
    await page.click('#busca')
    await shows('busca', 'pronto')
    assert.deepEqual(await page.locator('#flores li').allTextContents(), ['Cravo', 'Lírio', 'Rosa'])
    await shows('total', 'R$ 21')
    await page.click('#total')
    await shows('total', 'R$ 20')
    await page.locator('#flores li').first().click()
    await shows('total', 'R$ 16')
    await page.click('#erra')
    await shows('busca', 'sem cacto')
    await shows('soma', '1 2 false')
    await page.click('#soma')
    await shows('soma', '2 4 true')
    await shows('lento', 'lento 2')
    await page.click('#zera')
    await shows('soma', '0 0 true')
    await page.click('#nome')
    await shows('nome', 'Ana')
    assert.equal(await page.evaluate(() => localStorage.getItem('nome')), '"Ana"')
    await page.click('#ficha')
    await shows('ficha', '{"dono":{"nome":"BIA","tel":[1,2]}}')
    await page.click('#rega')
    await shows('rega', '2')
    await page.click('#espera')
    await shows('espera', '1')
    // The name was saved.
    await page.reload()
    await shows('nome', 'Ana')
    assert.deepEqual(errors, [])
  })
} finally {
  await browser.close()
  await remove()
}
console.log('The packages of state and data passed')
