// The table of TanStack Table 8 with the files of shadcn/ui, and the long lists of TanStack Virtual, react-window 1 and 2 and react-virtuoso, in a converted project.
import assert from 'node:assert/strict'
import { mkdir, readdir, readFile, rm, writeFile } from 'node:fs/promises'
import { spawnSync } from 'node:child_process'
import { dirname, join } from 'node:path'
import { ownPackages, sharedPackages } from './tools/next-own.mjs'
import { installedApp, launchBrowser } from './tools/installed-app.mjs'

{
  const change = (text, dependencies) => {
    const files = new Map([['a.tsx', text]])
    const gone = ownPackages(files, sharedPackages('.', dependencies), dependencies)
    return [[...gone].sort(), files.get('a.tsx')]
  }
  const table = "import { type ColumnDef, useReactTable } from '@tanstack/react-table'\ndeclare module '@tanstack/react-table' {\n  interface ColumnMeta<TData, TValue> { align?: string }\n}"
  assert.deepEqual(change(table, { '@tanstack/react-table': '^8.21.3' }), [
    ['@tanstack/react-table'],
    "import type { ColumnDef } from '@tessurix/react/table-classic'\nimport { useReactTable } from '@tessurix/react/table-classic'\ndeclare module '@tessurix/react/table-classic' {\n  interface ColumnMeta<TData, TValue> { align?: string }\n}",
  ])
  // The version 9 has another way to make a table. "latest" is that one, when nothing is installed.
  for (const version of ['^9.3.0', 'latest']) assert.deepEqual(change(table, { '@tanstack/react-table': version }), [[], table])
  // Another package that takes the table of the project.
  const core = "import { createTable } from '@tanstack/table-core'"
  assert.deepEqual(change(core, { '@tanstack/table-core': '8.21.3' }), [['@tanstack/table-core'], "import { createTable } from '@tessurix/runtime/table-classic'"])
  const lists = (version, names) => change(`import { ${names} } from 'react-window'\nconst later = () => import('react-window')`, { 'react-window': version })
  const to = (names, place) => [['react-window'], `import { ${names} } from '${place}'\nconst later = () => import('${place}')`]
  assert.deepEqual(lists('^2.5.0', 'Grid, List'), to('Grid, List', '@tessurix/react/window'))
  assert.deepEqual(lists('^1.8.11', 'FixedSizeList, areEqual'), to('FixedSizeList, areEqual', '@tessurix/react/window-classic'))
  assert.deepEqual(lists('^2.5.0', 'FixedSizeList')[0], [])
  assert.deepEqual(change("import { useVirtualizer } from '@tanstack/react-virtual'\nimport { Virtuoso } from 'react-virtuoso'", { '@tanstack/react-virtual': '^3.13.0', 'react-virtuoso': '^4.12.0' }), [
    ['@tanstack/react-virtual', 'react-virtuoso'],
    "import { useVirtualizer } from '@tessurix/react/virtual'\nimport { Virtuoso } from '@tessurix/react/virtuoso'",
  ])
}

const names = ['@tanstack/react-table', '@tanstack/react-virtual', 'react-window', '@types/react-window', 'react-virtuoso']
const { app, root, cli, build, serve, remove } = await installedApp('listas', { '@tessurix/react': '', react: '^19', 'react-dom': '^19', '@types/react': '^19', '@types/react-dom': '^19', '@types/node': '^24' })
const packages = (list) => JSON.stringify({ name: 'estoque', scripts: { dev: 'next dev', build: 'next build' }, dependencies: { next: '16.5.3', react: '^19', 'react-dom': '^19', '@tanstack/react-table': '^8.21.3', '@tanstack/react-virtual': '^3.13.12', 'react-virtuoso': '^4.12.0', ...list } })
const project = {
  'tsconfig.json': JSON.stringify({ compilerOptions: { jsx: 'preserve', strict: true, paths: { '@/*': ['./*'] } } }),
  'package.json': packages({ 'react-window': '^2.2.0' }),
  'lib/itens.ts': `export type Item = { id: number; nome: string; preco: number; grupo: "Papel" | "Tinta" }
export const itens: Item[] = Array.from({ length: 25 }, (_, i) => ({ id: i + 1, nome: "Item " + String(i + 1).padStart(2, "0"), preco: ((i * 7) % 25) + 1, grupo: i % 2 ? "Tinta" : "Papel" }))`,
  'components/data-table.tsx': `"use client"
import * as React from "react"
import { type ColumnDef, type ColumnFiltersState, type RowData, type SortingState, type VisibilityState, flexRender, getCoreRowModel, getFilteredRowModel, getPaginationRowModel, getSortedRowModel, useReactTable } from "@tanstack/react-table"
declare module "@tanstack/react-table" {
  interface ColumnMeta<TData extends RowData, TValue> { align?: "left" | "right" }
}
export function DataTable<TData, TValue>({ columns, data }: { columns: ColumnDef<TData, TValue>[]; data: TData[] }) {
  const [sorting, setSorting] = React.useState<SortingState>([])
  const [columnFilters, setColumnFilters] = React.useState<ColumnFiltersState>([])
  const [columnVisibility, setColumnVisibility] = React.useState<VisibilityState>({})
  const [rowSelection, setRowSelection] = React.useState({})
  const table = useReactTable({
    data, columns, onSortingChange: setSorting, onColumnFiltersChange: setColumnFilters, getCoreRowModel: getCoreRowModel(), getPaginationRowModel: getPaginationRowModel(), getSortedRowModel: getSortedRowModel(), getFilteredRowModel: getFilteredRowModel(),
    onColumnVisibilityChange: setColumnVisibility, onRowSelectionChange: setRowSelection, state: { sorting, columnFilters, columnVisibility, rowSelection },
  })
  return <div id="tabela">
    <input aria-label="Filtrar nomes" value={(table.getColumn("nome")?.getFilterValue() as string) ?? ""} onChange={(event) => table.getColumn("nome")?.setFilterValue(event.target.value)} />
    {table.getAllColumns().filter((column) => column.getCanHide()).map((column) => <label key={column.id}><input type="checkbox" checked={column.getIsVisible()} onChange={(event) => column.toggleVisibility(event.target.checked)} />{column.id}</label>)}
    <table><thead>{table.getHeaderGroups().map((group) => <tr key={group.id}>{group.headers.map((header) => <th key={header.id} style={{ textAlign: header.column.columnDef.meta?.align }}>{header.isPlaceholder ? null : flexRender(header.column.columnDef.header, header.getContext())}</th>)}</tr>)}</thead>
      <tbody>{table.getRowModel().rows?.length ? table.getRowModel().rows.map((row) => <tr key={row.id} data-state={row.getIsSelected() && "selected"}>{row.getVisibleCells().map((cell) => <td key={cell.id}>{flexRender(cell.column.columnDef.cell, cell.getContext())}</td>)}</tr>) : <tr><td colSpan={columns.length}>Sem resultados.</td></tr>}</tbody></table>
    <output id="escolhidas">{table.getFilteredSelectedRowModel().rows.length} de {table.getFilteredRowModel().rows.length}, página {table.getState().pagination.pageIndex + 1} de {table.getPageCount()}</output>
    <button onClick={() => table.previousPage()} disabled={!table.getCanPreviousPage()}>Anterior</button><button onClick={() => table.nextPage()} disabled={!table.getCanNextPage()}>Próxima</button>
  </div>
}`,
  'components/colunas.tsx': `"use client"
import { type ColumnDef, createColumnHelper } from "@tanstack/react-table"
import type { Item } from "@/lib/itens"
const helper = createColumnHelper<Item>()
export const colunas: ColumnDef<Item, any>[] = [
  { id: "marcar", header: ({ table }) => <input type="checkbox" aria-label="Marcar todas" checked={table.getIsAllPageRowsSelected()} onChange={(event) => table.toggleAllPageRowsSelected(event.target.checked)} />, cell: ({ row }) => <input type="checkbox" aria-label="Marcar" checked={row.getIsSelected()} onChange={(event) => row.toggleSelected(event.target.checked)} />, enableSorting: false, enableHiding: false },
  { accessorKey: "nome", header: "Nome" },
  helper.accessor("preco", { header: ({ column }) => <button onClick={() => column.toggleSorting(column.getIsSorted() === "asc")}>Preço</button>, cell: (info) => "R$ " + info.getValue().toFixed(2), meta: { align: "right" } }),
  helper.accessor((item) => item.grupo.toUpperCase(), { id: "grupo", header: "Grupo" }),
]`,
  'components/janela.tsx': `"use client"
import { type CSSProperties } from "react"
import { List, type RowComponentProps, useListRef } from "react-window"
function Linha({ index, style, nomes }: RowComponentProps<{ nomes: string[] }>) { return <div style={style as CSSProperties} data-linha={index}>{nomes[index]}</div> }
export function Janela() {
  const lista = useListRef(null)
  const nomes = Array.from({ length: 1000 }, (_, i) => "Linha " + i)
  return <div><button id="ir" onClick={() => lista.current?.scrollToRow({ index: 500, align: "start" })}>Ir</button><List id="janela" listRef={lista} rowComponent={Linha} rowCount={1000} rowHeight={20} rowProps={{ nomes }} style={{ height: 200 }} /></div>
}`,
  'components/listas.tsx': `"use client"
import * as React from "react"
import { useVirtualizer } from "@tanstack/react-virtual"
import { GroupedVirtuoso, TableVirtuoso, Virtuoso, VirtuosoGrid, type VirtuosoHandle } from "react-virtuoso"
export function Virtual() {
  const pai = React.useRef<HTMLDivElement>(null)
  const linhas = useVirtualizer({ count: 10000, getScrollElement: () => pai.current, estimateSize: () => 35, overscan: 5 })
  return <div><button id="longe" onClick={() => linhas.scrollToIndex(9000)}>Longe</button><div id="virtual" ref={pai} style={{ height: 200, overflow: "auto" }}><div style={{ height: linhas.getTotalSize(), position: "relative" }}>
    {linhas.getVirtualItems().map((linha) => <div key={linha.key} data-index={linha.index} ref={linhas.measureElement} style={{ position: "absolute", top: 0, width: "100%", transform: \`translateY(\${linha.start}px)\` }}><div style={{ height: 30 + (linha.index % 3) * 10 }}>Registro {linha.index}</div></div>)}
  </div></div></div>
}
export function Conversa() {
  const [avisos, setAvisos] = React.useState(() => Array.from({ length: 60 }, (_, i) => "Mensagem " + i))
  const lista = React.useRef<VirtuosoHandle>(null)
  const [noFim, setNoFim] = React.useState(false)
  return <div><button id="falar" onClick={() => setAvisos((all) => [...all, "Mensagem " + all.length])}>Falar</button><button id="topo" onClick={() => lista.current?.scrollToIndex(0)}>Topo</button>
    <Virtuoso ref={lista} id="conversa" style={{ height: 200 }} data={avisos} initialTopMostItemIndex={avisos.length - 1} followOutput="auto" atBottomStateChange={setNoFim} itemContent={(index, texto) => <p style={{ margin: 0, height: 24 + (index % 4) * 12 }}>{texto}</p>} components={{ Header: () => <b>Início</b> }} /><output id="fim">{String(noFim)}</output></div>
}
export function Outras() {
  return <div><GroupedVirtuoso id="grupos" style={{ height: 150 }} groupCounts={[20, 30]} groupContent={(index) => <div style={{ height: 20, background: "white" }}>Grupo {index}</div>} itemContent={(index) => <div style={{ height: 25 }}>Pessoa {index}</div>} />
    <TableVirtuoso id="pagamentos" style={{ height: 150 }} data={Array.from({ length: 500 }, (_, i) => ({ valor: i }))} fixedHeaderContent={() => <tr><th style={{ background: "white" }}>Valor</th></tr>} itemContent={(_, pago) => <td>R$ {pago.valor}</td>} />
    <VirtuosoGrid id="fotos" style={{ height: 150, width: 320 }} totalCount={400} listClassName="grade" itemClassName="foto" itemContent={(index) => <span>Foto {index}</span>} /></div>
}`,
  'app/style.css': 'body { margin: 0 } .grade { display: flex; flex-wrap: wrap } .foto { width: 100px; height: 50px }',
  'app/layout.tsx': 'import "./style.css"\nexport const metadata = { title: "Estoque" }\nexport default function Root({ children }: { children: React.ReactNode }) { return <html lang="pt-BR"><body>{children}</body></html> }',
  'app/page.tsx': 'import { DataTable } from "@/components/data-table"\nimport { colunas } from "@/components/colunas"\nimport { Janela } from "@/components/janela"\nimport { Conversa, Outras, Virtual } from "@/components/listas"\nimport { Tabela } from "@/components/tabela"\nexport default function Home() { return <main><Tabela /><Virtual /><Janela /><Conversa /><Outras /></main> }',
  'components/tabela.tsx': '"use client"\nimport { DataTable } from "./data-table"\nimport { colunas } from "./colunas"\nimport { itens } from "@/lib/itens"\nexport function Tabela() { return <DataTable columns={colunas} data={itens} /> }',
}
project['app/page.tsx'] = project['app/page.tsx'].replace(/import \{ (DataTable|colunas) .*\n/g, '')
// The version 1 of react-window.
const classic = {
  'package.json': packages({ 'react-window': '^1.8.11', '@types/react-window': '^1.8.8' }),
  'components/janela.tsx': `"use client"
import * as React from "react"
import { areEqual, FixedSizeList as List, type ListChildComponentProps } from "react-window"
const Linha = React.memo(({ index, style, data }: ListChildComponentProps<string[]>) => <div style={style} data-linha={index}>{data[index]}</div>, areEqual)
export function Janela() {
  const lista = React.useRef<List<string[]>>(null)
  const [nomes] = React.useState(() => Array.from({ length: 1000 }, (_, i) => "Linha " + i))
  return <div><button id="ir" onClick={() => lista.current?.scrollToItem(500, "start")}>Ir</button><div id="janela"><List ref={lista} height={200} width="100%" itemCount={1000} itemSize={20} itemData={nomes}>{Linha}</List></div></div>
}`,
}
const old = join(root, 'antigo')
async function convert(files) {
  for (const [path, text] of Object.entries(files)) {
    await mkdir(dirname(join(old, path)), { recursive: true })
    await writeFile(join(old, path), text)
  }
  for (const path of await readdir(join(app, 'src'))) if (path !== 'tessurix.d.ts') await rm(join(app, 'src', path), { recursive: true })
  const said = spawnSync(process.execPath, [cli, 'migrate-next', old, '--write', app, '--force'], { cwd: app, encoding: 'utf8' })
  assert.equal(said.status, 0, said.stdout + said.stderr)
  for (const item of await readdir(join(app, 'src'), { recursive: true, withFileTypes: true })) if (item.isFile()) assert.doesNotMatch(await readFile(join(item.parentPath, item.name), 'utf8'), /['"](@tanstack|react-window|react-virtuoso)/)
  const { dependencies, devDependencies } = JSON.parse(await readFile(join(app, 'package.json'), 'utf8'))
  assert.deepEqual(names.filter((name) => dependencies[name] || devDependencies?.[name]), [])
  await writeFile(join(app, 'src/pages/botao.tsx'), "import { h, signal } from '@tessurix/runtime'\nimport { Button } from '@tessurix/ui'\nexport default function Page() { const vezes = signal(0); return <main><Button onClick={() => vezes.set(vezes.get() + 1)}>{vezes}</Button></main> }\n")
  const types = spawnSync(process.execPath, [join(app, 'node_modules/typescript/bin/tsc'), '--noEmit', '-p', '.'], { cwd: app, encoding: 'utf8' })
  assert.equal(types.stdout, '')
  const made = build()
  assert.equal(made.status, 0, made.stdout + made.stderr)
}

const browser = await launchBrowser()
async function visit(address, errors) {
  const page = await (await browser.newContext({ viewport: { width: 1000, height: 900 } })).newPage()
  page.on('pageerror', (error) => errors.push(String(error)))
  page.on('console', (message) => message.type() === 'error' && !message.location().url.endsWith('/favicon.ico') && errors.push(message.text()))
  await page.goto(address)
  await page.waitForFunction(() => ['#ir', '#longe', '#falar', '#tabela input'].every((name) => Object.keys(document.querySelector(name)).some((key) => key.startsWith('__react'))))
  return page
}
const shows = (page, id, wanted) => page.waitForFunction(([id, wanted]) => document.querySelector(id).textContent === wanted, [id, wanted], { timeout: 5000 })
/** The text at the top or at the bottom of a list. */
const sees = (page, id, text, place = 'top') =>
  page.waitForFunction(
    ([id, text, place]) => {
      const box = document.querySelector(id).getBoundingClientRect()
      return document.elementFromPoint(box.x + 20, place === 'top' ? box.y + 5 : box.bottom - 5)?.textContent === text
    },
    [id, text, place],
    { timeout: 5000 },
  )
/** react-window, which looks the same in both versions. */
async function rows(page) {
  await page.locator('#janela').scrollIntoViewIfNeeded()
  await sees(page, '#janela', 'Linha 0')
  assert.ok((await page.locator('[data-linha]').count()) < 20)
  await page.click('#ir')
  await sees(page, '#janela', 'Linha 500')
  assert.ok((await page.locator('[data-linha]').count()) < 20)
}
try {
  await convert(project)
  await serve('start', async (address) => {
    const errors = []
    const html = await (await fetch(address)).text()
    // The table is already in the HTML of the server, and the grid of photos waits for its measures.
    assert.match(html, /<td>Item 01<\/td><td>R\$ (<!-- -->)?1\.00<\/td><td>PAPEL<\/td>/)
    assert.match(html, /<th style="text-align:right"><button>Preço<\/button>/)
    // A page that takes only a button from the UI does not load the code of its table.
    const files = await Promise.all([...new Set((await (await fetch(address + '/botao')).text()).match(/\/[\w./-]+\.js/g))].map(async (path) => (await fetch(address + path)).text()))
    assert.ok(files.length && files.every((text) => !/getIsAllPageRowsSelected|import"[^"]*"/.test(text)), files.map((text) => text.length).join())
    const page = await visit(address, errors)

    const cells = (at) => page.locator('#tabela tbody tr').evaluateAll((all, at) => all.map((row) => row.cells[at].textContent), at)
    await shows(page, '#escolhidas', '0 de 25, página 1 de 3')
    assert.equal((await cells(1)).length, 10)
    const price = page.getByRole('button', { name: 'Preço' })
    await price.click()
    await page.waitForFunction(() => document.querySelector('#tabela tbody tr').cells[2].textContent === 'R$ 1.00')
    assert.deepEqual((await cells(2)).slice(0, 3), ['R$ 1.00', 'R$ 2.00', 'R$ 3.00'])
    await price.click()
    await page.waitForFunction(() => document.querySelector('#tabela tbody tr').cells[2].textContent === 'R$ 25.00')
    await page.getByRole('button', { name: 'Próxima' }).click()
    await shows(page, '#escolhidas', '0 de 25, página 2 de 3')
    assert.equal((await cells(2))[0], 'R$ 15.00')
    await page.getByLabel('Marcar todas').check()
    await shows(page, '#escolhidas', '10 de 25, página 2 de 3')
    // The filter goes back to the first page.
    await page.getByLabel('Filtrar nomes').fill('item 2')
    await page.waitForFunction(() => document.querySelector('#escolhidas').textContent.endsWith(' de 6, página 1 de 1'))
    await page.getByLabel('grupo', { exact: true }).uncheck()
    await page.waitForFunction(() => document.querySelector('#tabela tbody tr').cells.length === 3)
    await page.getByLabel('Filtrar nomes').fill('nada')
    await page.waitForFunction(() => document.querySelector('#tabela tbody').textContent === 'Sem resultados.')

    await page.locator('#virtual').scrollIntoViewIfNeeded()
    await sees(page, '#virtual', 'Registro 0')
    await page.click('#longe')
    await page.waitForFunction(() => [...document.querySelectorAll('#virtual [data-index]')].some((row) => row.textContent === 'Registro 9000'))
    assert.ok((await page.locator('#virtual [data-index]').count()) < 25)

    await rows(page)

    // A conversation starts at the end and follows it, until the reader goes away.
    await page.locator('#conversa').scrollIntoViewIfNeeded()
    await sees(page, '#conversa', 'Mensagem 59', 'bottom')
    await shows(page, '#fim', 'true')
    await page.click('#falar')
    await sees(page, '#conversa', 'Mensagem 60', 'bottom')
    await page.click('#topo')
    await page.waitForFunction(() => document.querySelector('#conversa [data-item-index="0"]'))
    await shows(page, '#fim', 'false')
    // The jump takes a moment to end, and until then the list still follows. The original does the same.
    await page.waitForTimeout(400)
    await page.click('#falar')
    await page.waitForTimeout(300)
    assert.ok(await page.evaluate(() => document.querySelector('#conversa').scrollTop < 100))

    await page.locator('#fotos').scrollIntoViewIfNeeded()
    await sees(page, '#grupos', 'Grupo 0')
    await page.evaluate(() => (document.querySelector('#grupos').scrollTop = 900))
    await sees(page, '#grupos', 'Grupo 1')
    await page.evaluate(() => (document.querySelector('#pagamentos').closest('[data-virtuoso-scroller]').scrollTop = 4000))
    await page.waitForFunction(() => Number(document.querySelector('#pagamentos tbody tr[data-index]')?.dataset.index) > 50)
    await page.evaluate(() => (document.querySelector('#fotos').scrollTop = 2000))
    await sees(page, '#fotos', 'Foto 120')
    assert.deepEqual(errors, [])
    await page.context().close()
  })

  await convert(classic)
  await serve('start', async (address) => {
    const errors = []
    const page = await visit(address, errors)
    await rows(page)
    assert.deepEqual(errors, [])
    await page.context().close()
  })
} finally {
  await browser.close()
  await remove()
}
console.log('OK own lists: TanStack Table 8 and Virtual, react-window 1 and 2 and react-virtuoso, converted from shadcn/ui')
