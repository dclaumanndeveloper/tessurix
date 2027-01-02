// The queries of the browser that Tessurix has in place of TanStack Query and SWR, and the conversion to them.
import assert from 'node:assert/strict'
import { mkdir, readdir, readFile, rm, writeFile } from 'node:fs/promises'
import { spawnSync } from 'node:child_process'
import { dirname, join, resolve } from 'node:path'
import ts from 'typescript'
import { environmentManager, hydrate, dehydrate, InfiniteQueryObserver, MutationObserver, notifyManager, onlineManager, QueryClient, QueryObserver, streamedQuery } from './dist/query.js'
import { own, ownPackages, sharedPackages } from './tools/next-own.mjs'
import { installedApp, launchBrowser } from './tools/installed-app.mjs'

const wait = (time) => new Promise((done) => setTimeout(done, time))
{
  // Every name that the converter writes exists where it says. With '*', it is the whole module, and with '', an import without names, which may have no place.
  const places = new Map()
  for (const table of Object.values(own)) for (const [name, [place, other]] of Object.entries(table)) if (place && !place.endsWith('.css')) places.set(place, (places.get(place) ?? new Set()).add(other ?? name))
  const fileOf = (place) => resolve(place.replace('@tessurix/runtime', 'src').replace('@tessurix/react', 'src/react').replace('dotenv/config', 'dotenv-config').replace(/dayjs$/, 'dayjs/index') + '.ts')
  const program = ts.createProgram([...places.keys()].map(fileOf), { module: ts.ModuleKind.ESNext, moduleResolution: ts.ModuleResolutionKind.Bundler, target: ts.ScriptTarget.ESNext, skipLibCheck: true, noResolve: false })
  const checker = program.getTypeChecker()
  for (const [place, names] of places) {
    const found = new Set(checker.getExportsOfModule(checker.getSymbolAtLocation(program.getSourceFile(fileOf(place)))).map(({ name }) => name))
    assert.deepEqual([...names].filter((name) => name !== '*' && name && !found.has(name)), [], place)
  }
}
{
  // Cancelling during retry backoff resolves immediately without waiting for retryDelay.
  const client = new QueryClient({ defaultOptions: { queries: { retry: 3, retryDelay: 60_000 } } })
  let calls = 0
  const started = Date.now()
  const run = client.fetchQuery({
    queryKey: ['backoff-cancel'],
    queryFn: async () => {
      calls++
      throw Error('falha')
    },
  })
  await wait(20)
  await client.cancelQueries({ queryKey: ['backoff-cancel'] })
  await assert.rejects(run)
  assert.equal(calls, 1)
  assert(Date.now() - started < 1000, 'cancel must clear retry backoff timer promptly')

  // Unsubscribing a QueryObserver listener before microtask flush prevents stale callback execution.
  const obs = new QueryObserver(client, { queryKey: ['obs-unsub'], enabled: false })
  let notified = 0
  const stop = obs.subscribe(() => notified++)
  client.setQueryData(['obs-unsub'], 'novo')
  stop()
  await wait(5)
  assert.equal(notified, 0)

  // Double unmount() must not corrupt #mounted so a subsequent mount() still subscribes.
  const reconnectClient = new QueryClient()
  reconnectClient.unmount()
  reconnectClient.unmount()
  reconnectClient.mount()
  let hits = 0
  const obs2 = new QueryObserver(reconnectClient, {
    queryKey: ['remount-wake'],
    queryFn: async () => ++hits,
    staleTime: 0,
    refetchOnReconnect: true,
  })
  const unsub = obs2.subscribe(() => {})
  for (let n = 0; n < 50 && hits < 1; n++) await wait(5)
  assert.equal(hits, 1)
  onlineManager.setOnline(false)
  onlineManager.setOnline(true)
  for (let n = 0; n < 50 && hits < 2; n++) await wait(5)
  assert.equal(hits, 2)
  unsub()
  reconnectClient.unmount()
}
{
  // One request for many, new tries, and data that stays while it is new.
  const client = new QueryClient({ defaultOptions: { queries: { retryDelay: 1 } } })
  let asked = 0
  const options = { queryKey: ['a', { y: 1, x: 2 }], queryFn: async () => (++asked < 3 ? Promise.reject(Error('no')) : { n: asked, list: [{ id: 1 }] }), retry: 3, staleTime: 1000 }
  const [first, second] = await Promise.all([client.fetchQuery(options), client.fetchQuery({ ...options, queryKey: ['a', { x: 2, y: 1 }] })])
  assert.deepEqual([asked, first, first === second], [3, { n: 3, list: [{ id: 1 }] }, true])
  await client.fetchQuery(options)
  assert.equal(asked, 3)
  await client.invalidateQueries({ queryKey: ['a'] })
  const next = await client.fetchQuery(options)
  assert.equal(asked, 4)
  // What did not change is the same object.
  assert.equal(next.list, first.list)

  environmentManager.setIsServer(() => false)
  const seen = []
  const pages = new InfiniteQueryObserver(client, { queryKey: ['p'], queryFn: ({ pageParam }) => 'p' + pageParam, initialPageParam: 1, getNextPageParam: (_last, all) => (all.length < 2 ? all.length + 1 : undefined) })
  const stop = pages.subscribe((now) => seen.push(now.data?.pages.join() ?? now.status))
  await wait(20)
  await pages.fetchNextPage()
  await wait(5)
  assert.deepEqual([seen.at(-1), pages.getCurrentResult().hasNextPage], ['p1,p2', false])
  stop()

  // The data of before comes back when the change fails.
  client.setQueryData(['lista'], ['um'])
  const change = new MutationObserver(client, {
    mutationFn: async () => Promise.reject(Error('fail')),
    onMutate: (item) => {
      const before = client.getQueryData(['lista'])
      client.setQueryData(['lista'], (now) => [...now, item])
      return before
    },
    onError: (_error, _item, before) => client.setQueryData(['lista'], before),
  })
  const promise = assert.rejects(change.mutate('dois'), /fail/)
  await Promise.resolve()
  assert.deepEqual(client.getQueryData(['lista']), ['um', 'dois'])
  await promise
  assert.deepEqual(client.getQueryData(['lista']), ['um'])

  // An answer in parts.
  const parts = []
  const stream = new QueryObserver(client, {
    queryKey: ['chat'],
    queryFn: streamedQuery({
      streamFn: async function* () {
        for (const part of ['a', 'b', 'c']) {
          await wait(5)
          yield part
        }
      },
    }),
  })
  const leave = stream.subscribe(({ data, fetchStatus }) => parts.push((data ?? []).join('') + ':' + fetchStatus))
  await wait(60)
  assert.deepEqual(parts, [':fetching', 'a:fetching', 'ab:fetching', 'abc:fetching', 'abc:idle'])
  leave()
  environmentManager.setIsServer(() => true)

  // From the server to the browser, also with an answer that is still on its way.
  const server = new QueryClient()
  await server.prefetchQuery({ queryKey: ['x'], queryFn: () => 1 })
  void server.prefetchQuery({ queryKey: ['y'], queryFn: () => wait(5).then(() => 2) })
  const browser = new QueryClient()
  hydrate(browser, dehydrate(server, { shouldDehydrateQuery: () => true }))
  assert.equal(browser.getQueryData(['x']), 1)
  await wait(20)
  assert.equal(browser.getQueryData(['y']), 2)
  notifyManager.setScheduler(queueMicrotask)
  const quick = []
  const end = new QueryObserver(browser, { queryKey: ['z'], queryFn: () => 3 }).subscribe(({ data }) => quick.push(data))
  await wait(5)
  end()
  notifyManager.setScheduler((run) => setTimeout(run))
  assert.equal(quick.at(-1), 3)
  for (const each of [client, server, browser]) each.clear()
}
{
  const convert = (text, kept, path = 'a.tsx') => {
    const files = new Map([[path, text]])
    const gone = ownPackages(files, kept)
    return [files.get(path), [...gone].sort()]
  }
  assert.deepEqual(convert("import { useQuery, type UseQueryResult } from '@tanstack/react-query'\nimport useSWR, { type SWRConfiguration } from 'swr'\nimport busca from 'swr/infinite'\nconst Ver = lazy(() => import('@tanstack/react-query-devtools'))\ndeclare module '@tanstack/react-query' { interface Register { defaultError: Falha } }"), [
    "import { useQuery } from '@tessurix/react/query'\nimport type { UseQueryResult } from '@tessurix/react/query'\nimport { useSWR } from '@tessurix/react/swr'\nimport type { SWRConfiguration } from '@tessurix/react/swr'\nimport { useSWRInfinite as busca } from '@tessurix/react/swr'\nconst Ver = lazy(() => import('@tessurix/react/query-tools'))\ndeclare module '@tessurix/react/query' { interface Register { defaultError: Falha } }",
    ['@tanstack/react-query', '@tanstack/react-query-devtools', 'swr'],
  ])
  assert.equal(convert("import { preload } from 'swr'", undefined, 'src/pages/a.server.tsx')[0], "import { preloadOnServer as preload } from '@tessurix/react/swr'")
  // One of them that stays keeps the others, because they share the client.
  const text = "import { QueriesObserver } from '@tanstack/query-core'\nimport { useQuery } from '@tanstack/react-query'"
  assert.deepEqual(convert(text), [text, []])
  const other = "import { useQuery } from '@tanstack/react-query'"
  assert.deepEqual(convert(other, new Set(['@tanstack/react-query'])), [other, []])
}

const libraries = { '@tessurix/react': '', react: '^19', 'react-dom': '^19', '@types/react': '^19', '@types/react-dom': '^19', '@types/node': '^24' }
const { app, root, cli, put, build, serve, remove } = await installedApp('consultas-proprias', libraries)
const names = ['@tanstack/react-query', '@tanstack/react-query-devtools', 'swr']
const data = `let itens = ['um', 'dois']
export async function lista(espera = 0) { await new Promise((pronto) => setTimeout(pronto, espera)); return [...itens] }
export function poe(item: string) { if (item === 'erro') throw new Error('recusado'); itens = [...itens, item]; return itens }`
const project = {
  'tsconfig.json': JSON.stringify({ compilerOptions: { jsx: 'preserve', paths: { '@/*': ['./*'] } } }),
  'package.json': JSON.stringify({ name: 'loja', dependencies: { next: '16.5.3', react: '^19', 'react-dom': '^19', '@tanstack/react-query': '^5', swr: '^2' }, devDependencies: { '@tanstack/react-query-devtools': '^5' } }),
  'lib/dados.ts': data,
  'lib/cliente.ts': `import { QueryClient, defaultShouldDehydrateQuery, isServer, environmentManager } from "@tanstack/react-query"
const novo = () => new QueryClient({ defaultOptions: { queries: { staleTime: 60_000 }, dehydrate: { shouldDehydrateQuery: (query) => defaultShouldDehydrateQuery(query) || query.state.status === "pending" } } })
let unico: QueryClient | undefined
export function pegaCliente() { if (isServer || environmentManager.isServer()) return novo(); return (unico ??= novo()) }`,
  'lib/consultas.ts': `import { infiniteQueryOptions, queryOptions } from "@tanstack/react-query"
const base = () => (typeof window === "undefined" ? "" : location.origin)
export const itens = queryOptions({ queryKey: ["itens"], queryFn: async (): Promise<string[]> => (await fetch(base() + "/api/itens")).json() })
export const paginas = infiniteQueryOptions({ queryKey: ["paginas"], queryFn: async ({ pageParam }) => ({ texto: "p" + pageParam, proxima: pageParam < 3 ? pageParam + 1 : null }), initialPageParam: 1, getNextPageParam: (ultima) => ultima.proxima })`,
  'app/api/itens/route.ts': `import { lista, poe } from "@/lib/dados"
export const dynamic = "force-dynamic"
export async function GET() { return Response.json(await lista()) }
export async function POST(request: Request) { await new Promise((pronto) => setTimeout(pronto, 60)); try { return Response.json(poe(await request.json())) } catch { return new Response("recusado", { status: 400 }) } }`,
  'app/provedores.tsx': `"use client"
import { QueryClientProvider } from "@tanstack/react-query"
import { ReactQueryDevtools } from "@tanstack/react-query-devtools"
import { SWRConfig } from "swr"
import { pegaCliente } from "@/lib/cliente"
export function Provedores({ children }: { children: React.ReactNode }) { return <QueryClientProvider client={pegaCliente()}><SWRConfig value={{ fetcher: (url: string) => fetch(url).then((r) => r.json()) }}>{children}</SWRConfig><ReactQueryDevtools initialIsOpen={false} /></QueryClientProvider> }`,
  'app/layout.tsx': `import Link from "next/link"
import { Provedores } from "./provedores"
export const metadata = { title: "Consultas" }
export default function Root({ children }: { children: React.ReactNode }) { return <html lang="pt-BR"><body><Provedores><Link href="/">Início</Link> <Link href="/tardio">Tardio</Link> <Link href="/swr">SWR</Link>{children}</Provedores></body></html> }`,
  'components/itens.tsx': `"use client"
import { useInfiniteQuery, useIsFetching, useMutation, useQuery, useQueryClient, useSuspenseQuery } from "@tanstack/react-query"
import { itens, paginas } from "@/lib/consultas"
export function Itens() {
  const cliente = useQueryClient(), { data, isPending } = useQuery(itens)
  const novo = useMutation({
    mutationFn: async (item: string) => { const r = await fetch("/api/itens", { method: "POST", body: JSON.stringify(item) }); if (!r.ok) throw new Error(await r.text()) },
    onMutate: async (item) => { await cliente.cancelQueries(itens); const antes = cliente.getQueryData(itens.queryKey); cliente.setQueryData(itens.queryKey, (agora) => [...(agora ?? []), item + "?"]); return { antes } },
    onError: (_erro, _item, contexto) => cliente.setQueryData(itens.queryKey, contexto?.antes),
    onSettled: () => cliente.invalidateQueries({ queryKey: itens.queryKey }),
  })
  return <section><p id="itens">{isPending ? "carregando" : data?.join()}</p><button id="poe" onClick={() => novo.mutate("três")}>pôr</button><button id="erro" onClick={() => novo.mutate("erro")}>erro</button><output id="estado">{novo.error?.message ?? novo.status}</output></section>
}
export function Total() { const { data } = useSuspenseQuery({ ...itens, select: (todos) => todos.length }); const pede = useIsFetching(); return <p id="total">{data + " itens" + (pede ? "…" : "")}</p> }
export function Paginas() { const { data, fetchNextPage, hasNextPage } = useInfiniteQuery(paginas); return <section><p id="paginas">{data?.pages.map((pagina) => pagina.texto).join()}</p><button id="mais" disabled={!hasNextPage} onClick={() => fetchNextPage()}>mais</button></section> }`,
  'app/page.tsx': `import { HydrationBoundary, dehydrate } from "@tanstack/react-query"
import { Itens, Paginas, Total } from "@/components/itens"
import { pegaCliente } from "@/lib/cliente"
import { itens } from "@/lib/consultas"
import { lista } from "@/lib/dados"
export const dynamic = "force-dynamic"
export default async function Home() { const cliente = pegaCliente(); await cliente.prefetchQuery({ ...itens, queryFn: () => lista() }); return <main><h1>Início</h1><HydrationBoundary state={dehydrate(cliente)}><Itens /><Total /></HydrationBoundary><Paginas /></main> }`,
  'app/tardio/page.tsx': `import { Suspense } from "react"
import { HydrationBoundary, dehydrate } from "@tanstack/react-query"
import { Total } from "@/components/itens"
import { pegaCliente } from "@/lib/cliente"
import { itens } from "@/lib/consultas"
import { lista } from "@/lib/dados"
export const dynamic = "force-dynamic"
export default function Tardio() { const cliente = pegaCliente(); void cliente.prefetchQuery({ ...itens, queryFn: () => lista(300) }); return <main><h1>Tardio</h1><HydrationBoundary state={dehydrate(cliente)}><Suspense fallback={<p>esperando</p>}><Total /></Suspense></HydrationBoundary></main> }`,
  'components/swr.tsx': `"use client"
import useSWR, { useSWRConfig, type SWRConfiguration } from "swr"
import useSWRInfinite from "swr/infinite"
import useSWRMutation from "swr/mutation"
const opcoes: SWRConfiguration = { revalidateOnFocus: false }
export function Lista({ id }: { id: string }) { const { data, isLoading } = useSWR<string[]>("/api/itens", opcoes); return <p id={id}>{isLoading && !data ? "carregando" : data?.join()}</p> }
export function Muda() {
  const { mutate } = useSWRConfig()
  const { trigger, isMutating, error } = useSWRMutation("/api/itens", async (url: string, { arg }: { arg: string }) => { const r = await fetch(url, { method: "POST", body: JSON.stringify(arg) }); if (!r.ok) throw new Error(await r.text()); return r.json() as Promise<string[]> })
  return <section><button id="poe" disabled={isMutating} onClick={() => trigger("quatro", { optimisticData: (agora: string[] = []) => [...agora, "quatro?"] })}>pôr</button><button id="erro" onClick={() => trigger("erro").catch(() => {})}>erro</button><button id="local" onClick={() => mutate("/api/itens", ["local"], { revalidate: false })}>local</button><output id="estado">{error?.message ?? "bem"}</output></section>
}
export function Paginas() { const { data, size, setSize } = useSWRInfinite((i: number, antes: string | null) => (antes === "x2" ? null : ["x", i]), ([, i]: [string, number]) => "x" + i); return <section><p id="paginas">{data?.join()}</p><button id="mais" onClick={() => setSize(size + 1)}>mais</button></section> }`,
  'app/swr/page.tsx': `import { SWRConfig, preload } from "swr"
import { Lista, Muda, Paginas } from "@/components/swr"
import { lista } from "@/lib/dados"
export const dynamic = "force-dynamic"
export default async function Swr() { return <main><h1>SWR</h1><SWRConfig value={{ fallback: { "/api/itens": await lista() } }}><Lista id="pronta" /></SWRConfig><SWRConfig value={{ cacheData: preload("/api/itens", () => lista(200)) }}><Lista id="enviada" /></SWRConfig><Muda /><Paginas /></main> }`,
}
const browser = await launchBrowser()
const ready = (page) => page.waitForFunction(() => performance.getEntriesByName('tessurix:boot').length)
async function open(run, log) {
  const errors = []
  const context = await browser.newContext({ locale: 'pt-BR' })
  const page = await context.newPage()
  page.on('pageerror', (error) => errors.push(String(error)))
  page.on('console', (message) => /error|warning/.test(message.type()) && !/favicon\.ico|\/api\/itens/.test(message.location().url) && errors.push(message.text()))
  const text = (id, wanted) => page.waitForFunction(([id, wanted]) => document.getElementById(id)?.textContent === wanted, [id, wanted]).catch(async () => assert.fail(id + ': ' + wanted + ' ≠ ' + (await page.locator('#' + id).textContent()) + '\n' + errors.join('\n') + log()))
  await run(page, text)
  assert.deepEqual(errors, [], log())
  await context.close()
}
const plain = async (response) => (await response.text()).replaceAll(/<!--.*?-->/g, '')
/** The parts of the first page, which are the same in React and with signals. */
const queries = async (address, log) => {
  const html = await plain(await fetch(address))
  assert.match(html, /id="itens">um,dois<.*id="total">2 itens</s)
  await open(async (page, text) => {
    const asked = []
    page.on('request', (request) => request.url().endsWith('/api/itens') && asked.push(request.method()))
    await page.goto(address)
    await ready(page)
    await text('paginas', 'p1')
    // What the server sent is new, so nothing asks for it again.
    assert.deepEqual(asked, [])
    await page.click('#poe')
    await text('itens', 'um,dois,três?')
    await text('total', '3 itens…').catch(() => {})
    await text('itens', 'um,dois,três')
    await text('total', '3 itens')
    await text('estado', 'success')
    assert.deepEqual(asked, ['POST', 'GET'])
    await page.click('#erro')
    await text('itens', 'um,dois,três,erro?')
    await text('estado', 'recusado')
    await text('itens', 'um,dois,três')
    await page.click('#mais')
    await text('paginas', 'p1,p2')
    await page.click('#mais')
    await text('paginas', 'p1,p2,p3')
    assert.equal(await page.locator('#mais').isDisabled(), true)
  }, log)
}
try {
  const next = join(root, 'next')
  for (const [path, text] of Object.entries(project)) {
    await mkdir(dirname(join(next, path)), { recursive: true })
    await writeFile(join(next, path), text)
  }
  // Only the converter reads them, to know what runs in the browser.
  for (const [name, index] of [
    ['@tanstack/react-query', "export { HydrationBoundary } from './parts.js'\nexport { QueryClientProvider } from './parts.js'\n"],
    ['@tanstack/react-query-devtools', "'use client'\nexport function ReactQueryDevtools() {}\n"],
    ['swr', "export { SWRConfig } from './parts.js'\n"],
  ]) {
    const folder = join(next, 'node_modules', name)
    await mkdir(folder, { recursive: true })
    await writeFile(join(folder, 'package.json'), JSON.stringify({ name, version: '1.0.0', type: 'module', main: 'index.js' }))
    await writeFile(join(folder, 'index.js'), index)
    await writeFile(join(folder, 'parts.js'), "'use client'\nexport function HydrationBoundary() {}\nexport function QueryClientProvider() {}\nexport function SWRConfig() {}\n")
  }
  await mkdir(join(next, 'node_modules/@trpc/tanstack-react-query'), { recursive: true })
  await writeFile(join(next, 'node_modules/@trpc/tanstack-react-query/package.json'), JSON.stringify({ peerDependencies: { '@tanstack/react-query': '^5', react: '^19' } }))
  assert.deepEqual([...sharedPackages(next, { '@trpc/tanstack-react-query': '', swr: '' })], ['@tanstack/react-query'])
  // The same before the project is installed.
  assert.deepEqual([...sharedPackages(app, { '@tanstack/react-query-next-experimental': '', '@tanstack/react-query-devtools': '' })], ['@tanstack/react-query'])
  const empty = async () => {
    for (const path of await readdir(join(app, 'src'))) if (path !== 'tessurix.d.ts') await rm(join(app, 'src', path), { recursive: true })
  }
  await empty()
  const run = spawnSync(process.execPath, [cli, 'migrate-next', next, '--write', app, '--force'], { cwd: app, encoding: 'utf8' })
  assert.equal(run.status, 0, run.stdout + run.stderr)
  const { dependencies, devDependencies } = JSON.parse(await readFile(join(app, 'package.json'), 'utf8'))
  for (const name of names) assert(!(name in dependencies) && !(name in devDependencies), name + '\n' + run.stdout)
  let made = build()
  assert.equal(made.status, 0, made.stdout + made.stderr + (await readFile(join(app, 'MIGRACAO-NEXT.md'), 'utf8')))
  await serve('start', queries)
  await serve('start', async (address, log) => {
    await open(async (page, text) => {
      await page.goto(address + '/tardio')
      await text('total', '2 itens')
      await ready(page)
      await page.getByRole('link', { name: 'SWR' }).click()
      await text('pronta', 'um,dois')
      await text('enviada', 'um,dois')
      await text('paginas', 'x0')
      await page.click('#poe')
      await text('pronta', 'um,dois,quatro?')
      await text('pronta', 'um,dois,quatro')
      await text('enviada', 'um,dois,quatro')
      await page.click('#erro')
      await text('estado', 'recusado')
      await page.click('#mais')
      await text('paginas', 'x0,x1')
      await page.click('#mais')
      await page.click('#mais')
      await text('paginas', 'x0,x1,x2')
      await page.click('#local')
      await text('pronta', 'local')
      await text('enviada', 'local')
      assert.equal(await page.locator('[data-tx-queries]').count(), 0)
    }, log)
    // The page does not wait for what goes in parts.
    const html = await plain(await fetch(address + '/swr'))
    assert.match(html, /id="pronta">um,dois,quatro</)
  })
  await serve('dev', async (address, log) => {
    await open(async (page) => {
      await page.goto(address)
      await ready(page)
      const tools = page.locator('[data-tx-queries]')
      await tools.getByRole('button', { name: /^Consultas \d/ }).click()
      await tools.getByRole('button', { name: /\["itens"\]/ }).click()
      await tools.getByText('"dois"').waitFor()
      await tools.getByRole('button', { name: 'Invalidar' }).click()
      await tools.getByRole('button', { name: 'Fechar' }).click()
      await tools.getByRole('button', { name: /^Consultas \d/ }).waitFor()
    }, log)
  })

  // The same with signals.
  await empty()
  await put('src/style.css', "@import 'tailwindcss';\n")
  await put('src/dados.ts', data)
  await put('src/pages/api/itens.server.ts', `import { lista, poe } from '../../dados.js'
export const GET = async () => Response.json(await lista())
export const POST = async (request: Request) => { await new Promise((pronto) => setTimeout(pronto, 60)); try { return Response.json(poe(await request.json())) } catch { return new Response('recusado', { status: 400 }) } }`)
  await put('src/consultas.ts', `import type { InfiniteData } from '@tessurix/runtime/query'
export const itens = { queryKey: ['itens'], staleTime: 60_000, queryFn: async (): Promise<string[]> => (await fetch('/api/itens')).json() }
export type Paginas = InfiniteData<{ texto: string; proxima: number | null }>
export const paginas = { queryKey: ['paginas'], initialPageParam: 1, queryFn: async ({ pageParam }: { pageParam: number }) => ({ texto: 'p' + pageParam, proxima: pageParam < 3 ? pageParam + 1 : null }), getNextPageParam: (ultima: { proxima: number | null }) => ultima.proxima }`)
  await put('src/pages/index.server.tsx', `import { h } from '@tessurix/runtime'
import { lista } from '../dados.js'
import Itens from './itens.client.js'
import Paginas from './paginas.client.js'
import Total from './total.client.js'
export const prerender = false
export default async function Home() { const primeiros = await lista(); return <main><h1>Início</h1><Itens primeiros={primeiros} /><Total primeiros={primeiros} /><Paginas /></main> }`)
  await put('src/pages/itens.client.tsx', `import { h } from '@tessurix/runtime'
import { queryClient, useMutation, useQuery } from '@tessurix/runtime/query'
import { itens } from '../consultas.js'
export default function Itens({ primeiros }: { primeiros: string[] }) {
  const lista = useQuery({ ...itens, initialData: primeiros })
  const novo = useMutation({
    mutationFn: async (item: string) => { const r = await fetch('/api/itens', { method: 'POST', body: JSON.stringify(item) }); if (!r.ok) throw new Error(await r.text()) },
    onMutate: (item) => { const cliente = queryClient(); const antes = cliente.getQueryData<string[]>(itens.queryKey); cliente.setQueryData<string[]>(itens.queryKey, (agora) => [...(agora ?? []), item + '?']); return antes },
    onError: (_erro, _item, antes) => void queryClient().setQueryData(itens.queryKey, antes),
    onSettled: () => queryClient().invalidateQueries({ queryKey: itens.queryKey }),
  })
  return <section><p id="itens">{lista.bind(({ data }) => data?.join() ?? 'carregando')}</p><button id="poe" onClick={() => novo.mutate('três')}>pôr</button><button id="erro" onClick={() => novo.mutate('erro')}>erro</button><output id="estado">{novo.state.bind(({ error, status }) => error?.message ?? status)}</output></section>
}`)
  await put('src/pages/total.client.tsx', `import { h } from '@tessurix/runtime'
import { useIsFetching, useQuery } from '@tessurix/runtime/query'
import { itens } from '../consultas.js'
export default function Total({ primeiros }: { primeiros: string[] }) { const lista = useQuery({ ...itens, initialData: primeiros }); const pede = useIsFetching(); return <p id="total">{lista.bind(({ data }) => (data?.length ?? 0) + ' itens')}{pede.bind((quantas) => (quantas ? '…' : ''))}</p> }`)
  await put('src/pages/paginas.client.tsx', `import { h } from '@tessurix/runtime'
import { useInfiniteQuery } from '@tessurix/runtime/query'
import { paginas } from '../consultas.js'
export default function Paginas() { const todas = useInfiniteQuery(paginas); return <section><p id="paginas">{todas.bind(({ data }) => data?.pages.map((pagina) => pagina.texto).join() ?? '')}</p><button id="mais" disabled={todas.bind(({ hasNextPage }) => !hasNextPage)} onClick={() => todas.get().fetchNextPage()}>mais</button></section> }`)
  made = build()
  assert.equal(made.status, 0, made.stdout + made.stderr)
  await serve('start', queries)
} finally {
  await browser.close()
  await remove()
}
console.log('Queries of the browser, in React, with SWR and with signals passed')
