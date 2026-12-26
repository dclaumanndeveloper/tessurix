// Drag and drop: the rules of the lists, the conversion from dnd-kit, and the same page in React and with signals.
import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { mkdir, readdir, readFile, rm, writeFile } from 'node:fs/promises'
import { dirname, join } from 'node:path'
import { arrayMove, arraySwap, CSS, closestCenter, createSnapModifier, DroppableContainers, getFirstCollision, pointerWithin, rectIntersection, rectSortingStrategy, restrictToParentElement, verticalListSortingStrategy } from './dist/drag.js'
import { installedApp, launchBrowser } from './tools/installed-app.mjs'
import { ownPackages, sharedPackages } from './tools/next-own.mjs'

const rect = (left, top, width, height) => ({ left, top, width, height, right: left + width, bottom: top + height })
assert.deepEqual([arrayMove(['a', 'b', 'c'], 0, 2), arrayMove(['a', 'b', 'c'], 2, -3), arraySwap(['a', 'b', 'c'], 0, 2)], [['b', 'c', 'a'], ['c', 'a', 'b'], ['c', 'b', 'a']])
assert.equal(CSS.Transform.toString({ x: 1.6, y: 0, scaleX: 1, scaleY: 0.5 }), 'translate3d(2px, 0px, 0) scaleX(1) scaleY(0.5)')
{
  const rects = [rect(0, 0, 100, 40), rect(0, 50, 100, 60), rect(0, 120, 100, 20)]
  const move = (strategy, index) => {
    const { x, y } = strategy({ rects, activeNodeRect: null, activeIndex: 0, overIndex: 2, index })
    return [x, y]
  }
  assert.deepEqual([0, 1, 2].map((i) => move(verticalListSortingStrategy, i)), [[0, 100], [0, -50], [0, -50]])
  assert.deepEqual([0, 1, 2].map((i) => move(rectSortingStrategy, i)), [[0, 120], [0, -50], [0, -70]])
  const places = new DroppableContainers(rects.map((_, id) => [id, { id, disabled: id === 1 }]))
  const find = (detect, collisionRect, pointerCoordinates = null) => getFirstCollision(detect({ collisionRect, pointerCoordinates, droppableRects: new Map(rects.entries()), droppableContainers: places.getEnabled() }), 'id')
  assert.deepEqual([find(closestCenter, rect(0, 60, 100, 40)), find(rectIntersection, rect(0, 30, 100, 40)), find(rectIntersection, rect(300, 0, 1, 1)), find(pointerWithin, rect(0, 0, 1, 1), { x: 5, y: 130 }), find(pointerWithin, rect(0, 0, 1, 1))], [2, 0, null, 2, null])
  assert.equal(createSnapModifier(20)({ transform: { x: 21, y: 0 } }).x, 40)
  assert.deepEqual(restrictToParentElement({ transform: { x: -10, y: 500, scaleX: 1, scaleY: 1 }, draggingNodeRect: rects[1], containerNodeRect: rect(0, 0, 100, 140) }), { x: 0, y: 30, scaleX: 1, scaleY: 1 })
}
{
  const output = new Map([['src/a.client.tsx', "import { DndContext, type DragEndEvent } from '@dnd-kit/core'\nimport { arrayMove, useSortable } from '@dnd-kit/sortable'\nimport { CSS } from '@dnd-kit/utilities'\nimport { restrictToVerticalAxis } from '@dnd-kit/modifiers'\n"]])
  assert.deepEqual([...ownPackages(output)].sort(), ['@dnd-kit/core', '@dnd-kit/modifiers', '@dnd-kit/sortable', '@dnd-kit/utilities'])
  assert.equal(output.get('src/a.client.tsx'), "import { DndContext } from '@tessurix/react/drag'\nimport type { DragEndEvent } from '@tessurix/react/drag'\nimport { arrayMove, useSortable } from '@tessurix/react/drag'\nimport { CSS } from '@tessurix/react/drag'\nimport { restrictToVerticalAxis } from '@tessurix/react/drag'\n")
  // The parts share one state: with one of them kept, all stay.
  assert.deepEqual([...ownPackages(new Map([['src/a.client.tsx', "import { DndContext } from '@dnd-kit/core'\nimport { useSortable } from '@dnd-kit/sortable'\n"]]), sharedPackages('.', { '@dnd-kit/core': '^5.0.0' }))], [])
}

const { app, root, cli, put, build, serve, remove } = await installedApp('arrastar', { '@tessurix/react': '', react: '19.3.1', 'react-dom': '19.3.1', '@types/react': '19.3.4', '@types/react-dom': '19.3.0' })
const project = {
  'tsconfig.json': JSON.stringify({ compilerOptions: { jsx: 'preserve', paths: { '@/*': ['./*'] } } }),
  'package.json': JSON.stringify({ name: 'loja', dependencies: { next: '16.5.3', react: '^19', 'react-dom': '^19', '@dnd-kit/core': '^6.3.1', '@dnd-kit/sortable': '^10.0.0', '@dnd-kit/utilities': '^3.2.2', '@dnd-kit/modifiers': '^9.0.0' } }),
  'components/tela.tsx': `"use client"
import { type ReactNode, useState } from "react"
import { closestCenter, closestCorners, DndContext, type DragEndEvent, DragOverlay, type DragOverEvent, KeyboardSensor, PointerSensor, type UniqueIdentifier, useDraggable, useDroppable, useSensor, useSensors } from "@dnd-kit/core"
import { arrayMove, SortableContext, sortableKeyboardCoordinates, useSortable, verticalListSortingStrategy } from "@dnd-kit/sortable"
import { restrictToVerticalAxis } from "@dnd-kit/modifiers"
import { CSS } from "@dnd-kit/utilities"
function Carta() {
  const { attributes, listeners, setNodeRef, transform } = useDraggable({ id: "carta" })
  return <div id="carta" ref={setNodeRef} style={{ width: 60, height: 30, touchAction: "none", transform: CSS.Translate.toString(transform) }} {...listeners} {...attributes}>carta</div>
}
function Cesta() {
  const { isOver, setNodeRef } = useDroppable({ id: "cesta" })
  return <div id="cesta" ref={setNodeRef} data-over={isOver ? "" : undefined} style={{ marginLeft: 200, width: 100, height: 60 }}>cesta</div>
}
function Item({ id, children }: { id: string; children?: ReactNode }) {
  const { attributes, listeners, setNodeRef, transform, transition } = useSortable({ id })
  return <li id={id} ref={setNodeRef} style={{ height: 30, width: 150, transform: CSS.Transform.toString(transform), transition }} {...attributes} {...listeners}>{id}{children}</li>
}
function Coluna({ id, itens }: { id: string; itens: string[] }) {
  const { setNodeRef } = useDroppable({ id })
  return <SortableContext items={itens} strategy={verticalListSortingStrategy}><ul id={id} ref={setNodeRef} style={{ width: 160, minHeight: 60 }}>{itens.map((item) => <Item key={item} id={item} />)}</ul></SortableContext>
}
export function Tela() {
  const [solta, setSolta] = useState("nada")
  const [cliques, setCliques] = useState(0)
  const [nomes, setNomes] = useState(["ana", "bia", "caio"])
  const [quadro, setQuadro] = useState<Record<string, string[]>>({ fazer: ["um", "dois"], feito: [] })
  const [ativo, setAtivo] = useState<UniqueIdentifier | null>(null)
  const sensores = useSensors(useSensor(PointerSensor, { activationConstraint: { distance: 4 } }), useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }))
  const onde = (id: UniqueIdentifier) => (id in quadro ? String(id) : Object.keys(quadro).find((nome) => quadro[nome]!.includes(String(id))))
  function ordena({ active, over }: DragEndEvent) {
    if (over && active.id !== over.id) setNomes((n) => arrayMove(n, n.indexOf(String(active.id)), n.indexOf(String(over.id))))
  }
  function passa({ active, over }: DragOverEvent) {
    const [de, para] = [onde(active.id), over && onde(over.id)]
    if (de && para && de !== para) setQuadro((q) => ({ ...q, [de]: q[de]!.filter((i) => i !== active.id), [para]: [...q[para]!, String(active.id)] }))
  }
  return <section><DndContext onDragEnd={({ active, over }) => setSolta(active.id + " em " + (over?.id ?? "nada"))}><Carta /><Cesta /></DndContext><p id="solta">{solta}</p>
    <DndContext sensors={sensores} collisionDetection={closestCenter} modifiers={[restrictToVerticalAxis]} onDragEnd={ordena}><SortableContext items={nomes} strategy={verticalListSortingStrategy}><ol id="lista">{nomes.map((nome) => <Item key={nome} id={nome}>{nome === "ana" && <button id="clica" onClick={() => setCliques((c) => c + 1)}>+</button>}</Item>)}</ol></SortableContext></DndContext><p id="cliques">{cliques}</p>
    <DndContext sensors={sensores} collisionDetection={closestCorners} onDragStart={({ active }) => setAtivo(active.id)} onDragOver={passa} onDragEnd={() => setAtivo(null)} onDragCancel={() => setAtivo(null)}><div style={{ display: "flex", gap: 40 }}>{Object.entries(quadro).map(([id, itens]) => <Coluna key={id} id={id} itens={itens} />)}</div><DragOverlay>{ativo && <b data-drag-copy="">{ativo}</b>}</DragOverlay></DndContext></section>
}
`,
  'app/layout.tsx': 'export default function RootLayout({ children }: { children: React.ReactNode }) { return <html lang="pt-BR"><body>{children}</body></html> }',
  'app/page.tsx': 'import { Tela } from "@/components/tela"\nexport default function Home() { return <main><h1 id="titulo">Tela</h1><Tela /></main> }',
}

const browser = await launchBrowser()
const visit = async (address, log) => {
  const errors = []
  const context = await browser.newContext({ locale: 'pt-BR', viewport: { width: 800, height: 600 }, hasTouch: true })
  const page = await context.newPage()
  page.on('pageerror', (error) => errors.push(String(error)))
  page.on('console', (message) => /error|warning/.test(message.type()) && !/favicon\.ico/.test(message.location().url) && errors.push(message.text()))
  const until = async (what, wanted, ...args) => {
    const end = Date.now() + 8000
    let now
    while (Date.now() < end) if (JSON.stringify((now = await page.evaluate(what, ...args))) === JSON.stringify(wanted)) return
    assert.fail(`${JSON.stringify(now)} ≠ ${JSON.stringify(wanted)} ${what}\n${errors.join('\n')}${log()}`)
  }
  const text = (id, wanted) => until((id) => document.getElementById(id)?.textContent, wanted, id)
  const order = (id, ...wanted) => until((id) => [...document.getElementById(id).children].map((el) => el.id), wanted, id)
  const center = async (id) => {
    const { x, y, width, height } = await page.locator('#' + id).boundingBox()
    return [x + width / 2, y + height / 2]
  }
  const drag = async (id, to, { drop = true, by = [0, 0] } = {}) => {
    const [x, y] = await center(id)
    const [left, top] = await center(to)
    await page.mouse.move(x, y)
    await page.mouse.down()
    await page.mouse.move(x + 6, y + 6, { steps: 2 })
    await page.mouse.move(left + by[0], top + by[1], { steps: 6 })
    if (drop) await page.mouse.up()
  }
  const quiet = async () => {
    // The click that ends a movement is not for the element.
    await page.waitForTimeout(100)
    await until(() => document.getAnimations().length + document.querySelectorAll('[data-drag-copy]').length, 0)
  }
  await page.goto(address)
  await page.waitForFunction(() => performance.getEntriesByName('tessurix:boot').length)
  await until(() => document.getElementById('carta').getAttribute('role'), 'button')
  // The role comes from the server. The instructions only show when the component is ready.
  await until(() => /espaço/.test(document.getElementById(document.getElementById('carta').getAttribute('aria-describedby'))?.textContent ?? ''), true)

  // From one place to another, and out of all.
  await drag('carta', 'cesta', { drop: false })
  await until(() => document.getElementById('cesta').hasAttribute('data-over'), true)
  await until(() => [...document.querySelectorAll('[role=status]')].some((el) => el.textContent === 'Item carta sobre cesta.'), true)
  await page.mouse.up()
  await text('solta', 'carta em cesta')
  await quiet()
  await drag('carta', 'cesta', { by: [300, 300] })
  await text('solta', 'carta em nada')
  // With the keyboard, 25 pixels each time.
  await page.focus('#carta')
  await page.keyboard.press('Space')
  for (let i = 0; i < 9; i++) await page.keyboard.press('ArrowRight', { delay: 20 })
  await page.keyboard.press('ArrowDown')
  await page.keyboard.press('Enter')
  await text('solta', 'carta em cesta')
  // With a finger.
  const touch = await context.newCDPSession(page)
  const send = (type, ...points) => touch.send('Input.dispatchTouchEvent', { type, touchPoints: points.map(([x, y]) => ({ x, y })) })
  const [x, y] = await center('carta')
  await send('touchStart', [x, y])
  await send('touchMove', [x + 20, y + 5])
  await send('touchMove', [x + 40, y + 200])
  await send('touchEnd')
  await text('solta', 'carta em nada')

  // A list: the others make room, and the order changes at the end.
  await drag('ana', 'caio', { drop: false })
  await until(() => new DOMMatrix(getComputedStyle(document.getElementById('bia')).transform).f, -30)
  await order('lista', 'ana', 'bia', 'caio')
  await page.mouse.up()
  await order('lista', 'bia', 'caio', 'ana')
  await quiet()
  await until(() => ['ana', 'bia', 'caio'].map((id) => document.getElementById(id).getBoundingClientRect()).map(({ x, y }, _, all) => [x - all[0].x, y - all[0].y]), [[0, 0], [0, -60], [0, -30]])
  await page.click('#clica')
  await text('cliques', '1')
  await order('lista', 'bia', 'caio', 'ana')
  await page.focus('#bia')
  await page.keyboard.press('Space')
  await page.waitForTimeout(50)
  await page.keyboard.press('ArrowDown')
  await until(() => new DOMMatrix(getComputedStyle(document.getElementById('caio')).transform).f, -30)
  await page.keyboard.press('Space')
  await order('lista', 'caio', 'bia', 'ana')
  await until(() => document.activeElement.id, 'bia')
  await quiet()
  await drag('ana', 'caio', { drop: false })
  await page.keyboard.press('Escape')
  await page.mouse.up()
  await quiet()
  await order('lista', 'caio', 'bia', 'ana')

  // A board: from one list to an empty one, with a copy that follows the pointer.
  await drag('um', 'feito', { drop: false })
  await order('feito', 'um')
  await order('fazer', 'dois')
  await until(() => document.querySelectorAll('[data-drag-copy]').length, 1)
  await page.mouse.up()
  await quiet()
  await order('feito', 'um')
  if (await page.locator('#extra').count()) {
    await text('extra', 'feito: um')
    // Esc gives back what went to another list.
    await drag('dois', 'feito', { drop: false })
    await order('fazer')
    // The copy is where the pointer is.
    const [copy, target] = [await page.locator('[data-drag-copy]').boundingBox(), await center('feito')]
    assert(Math.abs(copy.x + copy.width / 2 - target[0]) < 2, JSON.stringify([copy, target]))
    await page.keyboard.press('Escape')
    await page.mouse.up()
    await order('fazer', 'dois')
    await order('feito', 'um')
    await quiet()
    // From one list to the other with the keyboard.
    await page.focus('#um')
    await page.keyboard.press('Space')
    await page.waitForTimeout(100)
    await page.keyboard.press('ArrowLeft')
    await order('feito')
    await page.keyboard.press('Space')
    await until(() => document.activeElement.id, 'um')
    await quiet()
    // Only its handle starts it, while it is not off.
    await drag('peca', 'cesta', { by: [0, 0] })
    await text('solta2', '')
    await drag('pega', 'peca', { by: [80, 0] })
    await text('solta2', 'peca')
    await quiet()
    assert.deepEqual(await page.evaluate(() => [document.getElementById('peca').getAttribute('role'), document.getElementById('pega').getAttribute('aria-roledescription')]), [null, 'peça'])
    await page.click('#trava')
    await until(() => document.getElementById('pega').getAttribute('aria-disabled'), 'true')
    await drag('pega', 'peca', { by: [80, 0] })
    await text('solta2', 'peca')
  }
  assert.deepEqual(errors, [])
  await context.close()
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
  const { dependencies } = JSON.parse(await readFile(join(app, 'package.json'), 'utf8'))
  assert.deepEqual(Object.keys(dependencies).filter((name) => /dnd-kit/.test(name)), [])
  let made = build()
  assert.equal(made.status, 0, made.stdout + made.stderr + (await readFile(join(app, 'MIGRACAO-NEXT.md'), 'utf8')))
  await serve('start', visit)
  await serve('dev', visit)

  // The same with signals, where the lists change by themselves.
  await empty()
  await put('src/style.css', "@import 'tailwindcss';\n")
  await put('src/pages/index.server.tsx', `import { h } from '@tessurix/runtime'
import Tela from './tela.client.js'
export default function Home() { return <main><h1 id="titulo">Tela</h1><Tela /></main> }`)
  await put('src/pages/tela.client.tsx', `import { h, List, signal } from '@tessurix/runtime'
import { closestCorners, restrictToVerticalAxis, sortSensors, useDrag, useSortable } from '@tessurix/runtime/drag'
export default function Tela() {
  const solta = signal('nada')
  const cliques = signal(0)
  const mudou = signal('')
  const solta2 = signal('')
  const nomes = signal(['ana', 'bia', 'caio'])
  const { draggable, droppable } = useDrag({ onDragEnd: ({ active, over }) => solta.set(active.id + ' em ' + (over?.id ?? 'nada')) })
  const lista = useSortable(nomes, { modifiers: [restrictToVerticalAxis] })
  const quadro = useDrag({ copy: true, sensors: sortSensors, collisionDetection: closestCorners })
  const colunas = [{ id: 'fazer', itens: signal(['um', 'dois']) }, { id: 'feito', itens: signal<string[]>([]) }].map((coluna) => ({ ...coluna, ...quadro.sortable(coluna.itens, { name: coluna.id, onChange: (itens) => mudou.set(coluna.id + ': ' + itens.join()) }) }))
  const travada = signal(false)
  const outra = useDrag({ onDragEnd: ({ active }) => solta2.set(solta2.get() + active.id) })
  return <section><div id="carta" ref={draggable('carta')} style="width: 60px; height: 30px; touch-action: none">carta</div><div id="cesta" ref={droppable('cesta')} style="margin-left: 200px; width: 100px; height: 60px">cesta</div><p id="solta">{solta}</p>
    <List as="ol" id="lista" each={nomes} by={(nome) => nome}>{(nome) => <li id={nome} ref={lista.item(nome)} style="height: 30px; width: 150px">{nome}{nome === 'ana' && <button id="clica" onClick={() => cliques.set(cliques.get() + 1)}>+</button>}</li>}</List><p id="cliques">{cliques}</p>
    <div style="display: flex; gap: 40px">{colunas.map(({ id, itens, ref, item }) => <div ref={ref} style="width: 160px"><List as="ul" id={id} each={itens} by={(nome) => nome} style="min-height: 60px">{(nome) => <li id={nome} ref={item(nome)} style="height: 30px; width: 150px">{nome}</li>}</List></div>)}</div><p id="extra">{mudou}</p>
    <div id="peca" ref={outra.draggable('peca', { handle: '#pega', disabled: travada, roleDescription: 'peça' })} style="width: 200px; height: 30px"><button id="pega">pega</button></div><p id="solta2">{solta2}</p><button id="trava" onClick={() => travada.set(true)}>travar</button></section>
}`)
  made = build()
  assert.equal(made.status, 0, made.stdout + made.stderr)
  await serve('start', visit)
  await serve('dev', visit)
} finally {
  await browser.close()
  await remove()
}
console.log('Drag and drop, in React and with signals, passed')
