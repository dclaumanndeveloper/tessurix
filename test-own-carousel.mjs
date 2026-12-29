// The carousel of Embla with its autoplay, the panels of react-resizable-panels 3 and 4 and the icons of Radix, with the files of shadcn/ui, in a converted project.
import assert from 'node:assert/strict'
import { mkdir, readdir, readFile, rm, writeFile } from 'node:fs/promises'
import { spawnSync } from 'node:child_process'
import { dirname, join } from 'node:path'
import { ownPackages, sharedPackages } from './tools/next-own.mjs'
import { installedApp, launchBrowser } from './tools/installed-app.mjs'

{
  const text = "import useEmblaCarousel, { type UseEmblaCarouselType } from 'embla-carousel-react'\nimport Autoplay from 'embla-carousel-autoplay'\nimport type { EmblaOptionsType } from 'embla-carousel'"
  const files = new Map([['a.tsx', text]])
  assert.deepEqual([...ownPackages(files)].sort(), ['embla-carousel', 'embla-carousel-autoplay', 'embla-carousel-react'])
  assert.equal(
    files.get('a.tsx'),
    "import { useEmblaCarousel } from '@tessurix/react/carousel'\nimport type { UseEmblaCarouselType } from '@tessurix/react/carousel'\nimport { Autoplay } from '@tessurix/runtime/carousel-autoplay'\nimport type { EmblaOptionsType } from '@tessurix/runtime/carousel'",
  )
  // Another plugin works only with the engine that it knows.
  const kept = new Map([['a.tsx', text]])
  assert.deepEqual([[...ownPackages(kept, sharedPackages('.', { 'embla-carousel-react': '^8.6.0', 'embla-carousel-fade': '^8.6.0' }))], kept.get('a.tsx')], [[], text])
  // The names of the panels are others from one version to the next, and Panel is in both.
  const panels = (version, names) => {
    const files = new Map([['a.tsx', `import { ${names} } from 'react-resizable-panels'\nconst later = () => import('react-resizable-panels')`]])
    const gone = ownPackages(files, sharedPackages('.', { 'react-resizable-panels': version }), { 'react-resizable-panels': version })
    return [gone.size, /from '([^']*)'/.exec(files.get('a.tsx'))[1], /import\('([^']*)'/.exec(files.get('a.tsx'))[1]]
  }
  assert.deepEqual(panels('^4.2.0', 'Group, Panel'), [1, '@tessurix/react/panels', '@tessurix/react/panels'])
  assert.deepEqual(panels('^3.0.6', 'PanelGroup, Panel'), [1, '@tessurix/react/panels-classic', '@tessurix/react/panels-classic'])
  assert.deepEqual(panels('~2.1.7', 'Panel'), [1, '@tessurix/react/panels-classic', '@tessurix/react/panels-classic'])
  for (const [version, name] of [['^4.2.0', 'Grid'], ['^1.0.10', 'PanelGroup']]) assert.deepEqual(panels(version, name), [0, 'react-resizable-panels', 'react-resizable-panels'])
}

const names = ['embla-carousel', 'embla-carousel-react', 'embla-carousel-autoplay', 'react-resizable-panels', '@radix-ui/react-icons']
const { app, root, cli, build, serve, remove } = await installedApp('carrossel', { '@tessurix/react': '', '@tessurix/icons': '', react: '^19', 'react-dom': '^19', '@types/react': '^19', '@types/react-dom': '^19', '@types/node': '^24' })
const packages = (panels) => JSON.stringify({ name: 'vitrine', scripts: { dev: 'next dev', build: 'next build' }, dependencies: { next: '16.5.3', react: '^19', 'react-dom': '^19', 'embla-carousel-react': '^8.6.0', 'embla-carousel-autoplay': '^8.6.0', 'embla-carousel': '^8.6.0', 'react-resizable-panels': panels, '@radix-ui/react-icons': '^1.3.2' } })
const project = {
  'tsconfig.json': JSON.stringify({ compilerOptions: { jsx: 'preserve', strict: true, paths: { '@/*': ['./*'] } } }),
  'package.json': packages('^4.2.0'),
  'lib/utils.ts': 'export const cn = (...names: (string | false | undefined)[]) => names.filter(Boolean).join(" ")',
  'components/ui/carousel.tsx': `"use client"
import * as React from "react"
import useEmblaCarousel, { type UseEmblaCarouselType } from "embla-carousel-react"
import { ArrowLeftIcon, ArrowRightIcon } from "@radix-ui/react-icons"
import { cn } from "@/lib/utils"
type CarouselApi = UseEmblaCarouselType[1]
type UseCarouselParameters = Parameters<typeof useEmblaCarousel>
type CarouselProps = { opts?: UseCarouselParameters[0]; plugins?: UseCarouselParameters[1]; orientation?: "horizontal" | "vertical"; setApi?: (api: CarouselApi) => void }
type CarouselContextProps = { carouselRef: ReturnType<typeof useEmblaCarousel>[0]; api: ReturnType<typeof useEmblaCarousel>[1]; scrollPrev: () => void; scrollNext: () => void; canScrollPrev: boolean; canScrollNext: boolean } & CarouselProps
const CarouselContext = React.createContext<CarouselContextProps | null>(null)
function useCarousel() {
  const context = React.useContext(CarouselContext)
  if (!context) throw new Error("useCarousel must be used within a <Carousel />")
  return context
}
function Carousel({ orientation = "horizontal", opts, setApi, plugins, className, children, ...props }: React.ComponentProps<"div"> & CarouselProps) {
  const [carouselRef, api] = useEmblaCarousel({ ...opts, axis: orientation === "horizontal" ? "x" : "y" }, plugins)
  const [canScrollPrev, setCanScrollPrev] = React.useState(false)
  const [canScrollNext, setCanScrollNext] = React.useState(false)
  const onSelect = React.useCallback((api: CarouselApi) => { if (!api) return; setCanScrollPrev(api.canScrollPrev()); setCanScrollNext(api.canScrollNext()) }, [])
  const scrollPrev = React.useCallback(() => { api?.scrollPrev() }, [api])
  const scrollNext = React.useCallback(() => { api?.scrollNext() }, [api])
  const handleKeyDown = React.useCallback((event: React.KeyboardEvent<HTMLDivElement>) => {
    if (event.key === "ArrowLeft") { event.preventDefault(); scrollPrev() } else if (event.key === "ArrowRight") { event.preventDefault(); scrollNext() }
  }, [scrollPrev, scrollNext])
  React.useEffect(() => { if (!api || !setApi) return; setApi(api) }, [api, setApi])
  React.useEffect(() => { if (!api) return; onSelect(api); api.on("reInit", onSelect); api.on("select", onSelect); return () => { api?.off("select", onSelect) } }, [api, onSelect])
  return <CarouselContext.Provider value={{ carouselRef, api: api, opts, orientation, scrollPrev, scrollNext, canScrollPrev, canScrollNext }}>
    <div onKeyDownCapture={handleKeyDown} className={cn("relative", className)} role="region" aria-roledescription="carousel" data-slot="carousel" {...props}>{children}</div>
  </CarouselContext.Provider>
}
function CarouselContent({ className, ...props }: React.ComponentProps<"div">) {
  const { carouselRef } = useCarousel()
  return <div ref={carouselRef} className="vista" data-slot="carousel-content"><div className={cn("fila", className)} {...props} /></div>
}
function CarouselItem({ className, ...props }: React.ComponentProps<"div">) { return <div role="group" aria-roledescription="slide" data-slot="carousel-item" className={cn("quadro", className)} {...props} /> }
function CarouselPrevious({ ...props }: React.ComponentProps<"button">) { const { scrollPrev, canScrollPrev } = useCarousel(); return <button disabled={!canScrollPrev} onClick={scrollPrev} {...props}><ArrowLeftIcon /><span>Anterior</span></button> }
function CarouselNext({ ...props }: React.ComponentProps<"button">) { const { scrollNext, canScrollNext } = useCarousel(); return <button disabled={!canScrollNext} onClick={scrollNext} {...props}><ArrowRightIcon /><span>Próximo</span></button> }
export { type CarouselApi, Carousel, CarouselContent, CarouselItem, CarouselPrevious, CarouselNext }`,
  'components/ui/resizable.tsx': `"use client"
import { DragHandleDots2Icon } from "@radix-ui/react-icons"
import * as ResizablePrimitive from "react-resizable-panels"
import { cn } from "@/lib/utils"
function ResizablePanelGroup({ className, ...props }: ResizablePrimitive.GroupProps) { return <ResizablePrimitive.Group data-slot="resizable-panel-group" className={cn("grupo", className)} {...props} /> }
function ResizablePanel({ ...props }: ResizablePrimitive.PanelProps) { return <ResizablePrimitive.Panel data-slot="resizable-panel" {...props} /> }
function ResizableHandle({ withHandle, className, ...props }: ResizablePrimitive.SeparatorProps & { withHandle?: boolean }) { return <ResizablePrimitive.Separator data-slot="resizable-handle" className={cn("alca", className)} {...props}>{withHandle && <DragHandleDots2Icon />}</ResizablePrimitive.Separator> }
export { ResizableHandle, ResizablePanel, ResizablePanelGroup }`,
  'components/telas.tsx': `"use client"
import * as React from "react"
import Autoplay from "embla-carousel-autoplay"
import { usePanelRef } from "react-resizable-panels"
import { Carousel, CarouselContent, CarouselItem, CarouselNext, CarouselPrevious, type CarouselApi } from "@/components/ui/carousel"
import { ResizableHandle, ResizablePanel, ResizablePanelGroup } from "@/components/ui/resizable"
export function Fotos() {
  const [api, setApi] = React.useState<CarouselApi>()
  const [atual, setAtual] = React.useState(0)
  React.useEffect(() => { if (!api) return; setAtual(api.selectedScrollSnap() + 1); api.on("select", () => setAtual(api.selectedScrollSnap() + 1)) }, [api])
  return <div><Carousel id="fotos" setApi={setApi}><CarouselContent>{[1, 2, 3, 4].map((n) => <CarouselItem key={n}>Foto {n}</CarouselItem>)}</CarouselContent><CarouselPrevious /><CarouselNext /></Carousel><output id="atual">{atual} de {api?.scrollSnapList().length ?? 0}</output></div>
}
export function Avisos() {
  const plugin = React.useRef(Autoplay({ delay: 300, stopOnInteraction: true }))
  const [atual, setAtual] = React.useState(0)
  const [api, setApi] = React.useState<CarouselApi>()
  React.useEffect(() => { api?.on("select", () => setAtual(api.selectedScrollSnap())) }, [api])
  return <div><Carousel id="avisos" setApi={setApi} opts={{ loop: true }} plugins={[plugin.current]}><CarouselContent>{[1, 2, 3].map((n) => <CarouselItem key={n}>Aviso {n}</CarouselItem>)}</CarouselContent></Carousel><output id="aviso">{atual}</output><output id="toca">{String(api?.plugins().autoplay?.isPlaying())}</output></div>
}
export function Divisao() {
  const lado = usePanelRef()
  const [medida, setMedida] = React.useState("")
  return <div className="moldura"><button id="fecha" onClick={() => (lado.current?.isCollapsed() ? lado.current.expand() : lado.current?.collapse())}>Fechar</button>
    <ResizablePanelGroup orientation="horizontal" onLayoutChanged={(layout) => setMedida(Object.values(layout).map(Math.round).join("/"))}>
      <ResizablePanel id="menu" panelRef={lado} defaultSize="25" minSize="15" collapsible>Menu</ResizablePanel><ResizableHandle withHandle aria-label="Largura do menu" /><ResizablePanel id="corpo" defaultSize="75">Corpo</ResizablePanel>
    </ResizablePanelGroup><output id="medida">{medida}</output></div>
}`,
  'app/style.css': 'body { margin: 0 } .vista { overflow: hidden; width: 400px } .fila { display: flex } .quadro { flex: 0 0 100%; height: 80px } .moldura { width: 804px } .grupo { height: 200px !important } .alca { width: 4px; background: gray }',
  'app/layout.tsx': 'import "./style.css"\nexport const metadata = { title: "Vitrine" }\nexport default function Root({ children }: { children: React.ReactNode }) { return <html lang="pt-BR"><body>{children}</body></html> }',
  'app/page.tsx': 'import { StarFilledIcon } from "@radix-ui/react-icons"\nimport { Avisos, Divisao, Fotos } from "@/components/telas"\nexport default function Home() { return <main><h1><StarFilledIcon width={20} color="gold" className="estrela" /> Vitrine</h1><Fotos /><Avisos /><Divisao /></main> }',
}
// The file of shadcn/ui for the version 3.
const classic = {
  'package.json': packages('^3.0.6'),
  'components/ui/resizable.tsx': `"use client"
import * as React from "react"
import { DragHandleDots2Icon } from "@radix-ui/react-icons"
import * as ResizablePrimitive from "react-resizable-panels"
import { cn } from "@/lib/utils"
function ResizablePanelGroup({ className, ...props }: React.ComponentProps<typeof ResizablePrimitive.PanelGroup>) { return <ResizablePrimitive.PanelGroup data-slot="resizable-panel-group" className={cn("grupo", className)} {...props} /> }
function ResizablePanel({ ...props }: React.ComponentProps<typeof ResizablePrimitive.Panel>) { return <ResizablePrimitive.Panel data-slot="resizable-panel" {...props} /> }
function ResizableHandle({ withHandle, className, ...props }: React.ComponentProps<typeof ResizablePrimitive.PanelResizeHandle> & { withHandle?: boolean }) { return <ResizablePrimitive.PanelResizeHandle data-slot="resizable-handle" className={cn("alca", className)} {...props}>{withHandle && <DragHandleDots2Icon />}</ResizablePrimitive.PanelResizeHandle> }
export { ResizableHandle, ResizablePanel, ResizablePanelGroup }`,
  'components/telas.tsx': project['components/telas.tsx']
    .replace('{ usePanelRef }', '{ type ImperativePanelHandle }')
    .replace('usePanelRef()', 'React.useRef<ImperativePanelHandle>(null)')
    .replace('orientation="horizontal" onLayoutChanged={(layout) => setMedida(Object.values(layout)', 'direction="horizontal" autoSaveId="divisao" onLayout={(layout) => setMedida(layout')
    .replace('panelRef={lado} defaultSize="25" minSize="15"', 'order={1} ref={lado} defaultSize={25} minSize={15}')
    .replace('defaultSize="75"', 'order={2} defaultSize={75}'),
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
  for (const item of await readdir(join(app, 'src'), { recursive: true, withFileTypes: true })) if (item.isFile()) assert.doesNotMatch(await readFile(join(item.parentPath, item.name), 'utf8'), /['"](embla-carousel|react-resizable-panels|@radix-ui)/)
  const { dependencies } = JSON.parse(await readFile(join(app, 'package.json'), 'utf8'))
  assert.deepEqual(names.filter((name) => dependencies[name]), [])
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
  await page.waitForFunction(() => ['#fotos', '#avisos', '#fecha'].every((name) => Object.keys(document.querySelector(name)).some((key) => key.startsWith('__react'))))
  return page
}
const shows = (page, id, wanted) => page.waitForFunction(([id, wanted]) => document.querySelector(id).textContent === wanted, [id, wanted], { timeout: 5000 })
async function drag(page, from, by) {
  await page.mouse.move(from.x, from.y)
  await page.mouse.down()
  for (let i = 1; i <= 5; i++) {
    await page.mouse.move(from.x + (by * i) / 5, from.y)
    await page.waitForTimeout(20)
  }
  await page.mouse.up()
}
/** The panels, which work the same in both versions. */
async function panels(page) {
  const width = () => page.evaluate(() => Math.round(document.getElementById('menu').getBoundingClientRect().width))
  const wide = (wanted) => page.waitForFunction((wanted) => Math.abs(document.getElementById('menu').getBoundingClientRect().width - wanted) < 1.5, wanted, { timeout: 5000 })
  const handle = page.getByRole('separator', { name: 'Largura do menu' })
  await wide(200)
  const box = await handle.boundingBox()
  await drag(page, { x: box.x + 2, y: box.y + 60 }, 80)
  await wide(280)
  await shows(page, '#medida', '35/65')
  assert.equal(Math.round(await handle.getAttribute('aria-valuenow')), 35)
  // Smaller than the least size it stops, and then it closes.
  await handle.focus()
  await page.keyboard.press('Home')
  await wide(0)
  await page.click('#fecha')
  await page.waitForFunction(() => document.getElementById('menu').getBoundingClientRect().width > 100)
  await page.click('#fecha')
  await wide(0)
  await page.click('#fecha')
  await page.waitForFunction(() => document.getElementById('menu').getBoundingClientRect().width > 100)
  await handle.focus()
  const before = await width()
  await page.keyboard.press('ArrowRight')
  await page.waitForFunction((before) => document.getElementById('menu').getBoundingClientRect().width > before + 20, before)
}
try {
  await convert(project)
  await serve('start', async (address) => {
    const errors = []
    const html = await (await fetch(address)).text()
    // The icon of a page of the server is only HTML, and the panels already have their sizes.
    assert.match(html, /<h1><svg width="20" height="15" viewBox="0 0 15 15" fill="none"[^>]*class="estrela"[^>]*><path d="[^"]+" fill="gold"[^>]*>|<h1><svg[^>]*class="estrela"[^>]*>/)
    assert.match(html, /id="menu"[^>]*style="[^"]*flex-basis:25%/)
    const page = await visit(address, errors)

    // The carousel: buttons, keys and a pull of the pointer, past the half, which counts at any speed.
    const stops = (at) => page.waitForFunction((at) => Math.abs(document.querySelector('#fotos .quadro').getBoundingClientRect().x + at * 400) < 1, at, { timeout: 5000 })
    const photos = page.locator('#fotos')
    await shows(page, '#atual', '1 de 4')
    assert.deepEqual(await photos.locator('button').evaluateAll((all) => all.map((el) => [el.textContent, el.disabled, el.querySelector('svg').getAttribute('width')])), [['Anterior', true, '15'], ['Próximo', false, '15']])
    await photos.getByRole('button', { name: 'Próximo' }).click()
    await shows(page, '#atual', '2 de 4')
    await stops(1)
    await page.keyboard.press('ArrowRight')
    await stops(2)
    const view = await photos.locator('.vista').boundingBox()
    await drag(page, { x: view.x + 340, y: view.y + 40 }, -260)
    await stops(3)
    await shows(page, '#atual', '4 de 4')
    assert.ok(await photos.getByRole('button', { name: 'Próximo' }).isDisabled())
    await drag(page, { x: view.x + 60, y: view.y + 40 }, 260)
    await stops(2)

    // It goes by itself and around, until someone touches it.
    await page.waitForFunction(() => (window.vistos ??= new Set()).add(document.querySelector('#aviso').textContent).size === 3, undefined, { timeout: 8000 })
    const notices = await page.locator('#avisos .vista').boundingBox()
    await page.mouse.move(notices.x + 200, notices.y + 40)
    await page.mouse.down()
    await page.mouse.up()
    const at = await page.textContent('#aviso')
    await page.waitForTimeout(1000)
    assert.equal(await page.textContent('#aviso'), at)

    await panels(page)
    assert.deepEqual(errors, [])
    await page.context().close()
  })

  await convert(classic)
  await serve('start', async (address) => {
    const errors = []
    assert.match(await (await fetch(address)).text(), /data-panel-group-direction="horizontal"/)
    const page = await visit(address, errors)
    await panels(page)
    // The sizes come back with the page.
    const width = await page.evaluate(() => Math.round(document.getElementById('menu').getBoundingClientRect().width))
    await page.waitForFunction((width) => Math.abs(Object.values(JSON.parse(localStorage['react-resizable-panels:divisao'] ?? '{}'))[0]?.layout[0] * 8 - width) < 2, width)
    await page.reload()
    await page.waitForFunction((width) => Math.abs(document.getElementById('menu').getBoundingClientRect().width - width) < 2, width)
    assert.deepEqual(errors, [])
    await page.context().close()
  })
} finally {
  await browser.close()
  await remove()
}
console.log('OK own carousel: Embla with autoplay, panels 3 and 4 and Radix icons, converted from shadcn/ui')
