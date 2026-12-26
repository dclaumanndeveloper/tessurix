// A site in the style of shadcn/ui, converted and running in a browser: asChild, <Dialog> inside server components, forwardRef,
// react-markdown with components, nuqs with its adapter for Next.js, numbered icons and generateViewport.
import assert from 'node:assert/strict'
import { mkdir, readFile, rm, writeFile } from 'node:fs/promises'
import { spawnSync } from 'node:child_process'
import { dirname, join } from 'node:path'
import { installedApp, launchBrowser } from './tools/installed-app.mjs'

const own = { 'radix-ui': '^1.4.3', 'class-variance-authority': '^0.7.1', clsx: '^2.1.1', nuqs: '^2.8.1', 'react-markdown': '^10.1.0' }
const { app, root, cli, build, serve, remove } = await installedApp('componentes', { '@tessurix/react': '', react: '^19', 'react-dom': '^19', '@types/react': '^19', '@types/react-dom': '^19', ...own })
const next = join(root, 'next-componentes')
const files = {
  'app/layout.tsx': `import type { Metadata } from "next"
import { Button } from "@/components/ui/button"
import { Dialog, DialogContent, DialogTitle, DialogTrigger } from "@/components/ui/dialog"
import Link from "next/link"
import { NuqsAdapter } from "nuqs/adapters/next/app"
export const metadata: Metadata = { title: "Loja" }
export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="pt-BR">
      <body>
        <Button asChild><Link href="/">Início</Link></Button>
        <Dialog>
          <DialogTrigger asChild><Button>Menu</Button></DialogTrigger>
          <DialogContent><DialogTitle>Menu</DialogTitle></DialogContent>
        </Dialog>
        <NuqsAdapter>{children}</NuqsAdapter>
      </body>
    </html>
  )
}`,
  'app/page.tsx': `import Link from "next/link"
import { Button } from "@/components/ui/button"
import { Badge } from "@/components/ui/badge"
import { Caixa, Rotulo } from "@/components/ui/caixa"
import { Abrir } from "@/components/abrir"
import { dinheiro, lista } from "@/lib/dados"
import { Filtro } from "@/components/filtro"
import { Menu } from "./menu"
import { Conta } from "./conta"
const cores = ["azul", "verde"]
export default async function Page() {
  const itens = await lista()
  const total = itens.length
  return (
    <main>
      <Badge variant="outline" className="p-1" title="t">Novo</Badge>
      <Caixa className="caixa" aria-label="lista"><Rotulo htmlFor="x">Nome</Rotulo></Caixa>
      <ul>
        {itens.map((item) => (
          <li key={item.id}>
            <Button asChild variant="outline" size={item.preco > 1 ? "sm" : "default"}>
              <Link href={\`/itens/\${item.id}\`} title={item.nome}>{item.nome} {dinheiro(item.preco)}</Link>
            </Button>
          </li>
        ))}
      </ul>
      <Button asChild><Link href="/itens/a">{total} itens: {cores.map((cor) => <i key={cor}>{cor}</i>)}</Link></Button>
      <Filtro /><Menu /><Conta id="a" /><Conta />
      <Abrir titulo="ajuda"><p id="dentro">Conteúdo</p></Abrir>
    </main>
  )
}`,
  'app/menu.tsx': `import { Dialog, DialogContent, DialogTitle, DialogTrigger } from "@/components/ui/dialog"
import { Button } from "@/components/ui/button"
import { lista } from "@/lib/dados"
export async function Menu() {
  const itens = await lista()
  const nomes = itens.map((i) => i.nome)
  return (
    <Dialog>
      <DialogTrigger asChild><Button>Lista</Button></DialogTrigger>
      <DialogContent><DialogTitle>Lista</DialogTitle>
        <ul id="lista">{itens.map((item) => <li key={item.id}>{item.nome}</li>)}</ul>
        <ol>{nomes.map((nome) => <li key={nome}>{nome}</li>)}</ol>
        {itens.length > 0 && <hr />}
      </DialogContent>
    </Dialog>
  )
}`,
  'app/conta.tsx': `import { Dialog, DialogContent, DialogTitle, DialogTrigger } from "@/components/ui/dialog"
import { Button } from "@/components/ui/button"
import { lista, dinheiro } from "@/lib/dados"
export async function Conta({ id }: { id?: string }) {
  const item = (await lista()).find((i) => i.id === id)
  const extras = item ? undefined : ["um"]
  return (
    <Dialog>
      <DialogTrigger asChild><Button title={item ? item.nome : "sem"}>Conta {id}</Button></DialogTrigger>
      <DialogContent><DialogTitle>Conta</DialogTitle>
        {item ? <p id="conta" title={dinheiro(item.preco)}>{item.nome}</p> : <p id="vazia">Vazia {extras?.map((x) => <b key={x}>{x}</b>)}</p>}
        {item && <i>{dinheiro(item.preco)}</i>}
      </DialogContent>
    </Dialog>
  )
}`,
  'app/icon.tsx': `import { ImageResponse } from "next/og"
export const size = { width: 16, height: 16 }
export default function Icon() { return new ImageResponse(<div style={{ display: "flex", width: "100%", height: "100%", background: "red" }} />, size) }`,
  'app/icon2.tsx': `import { ImageResponse } from "next/og"
export const size = { width: 48, height: 48 }
export default function Icon() { return new ImageResponse(<div style={{ display: "flex", width: "100%", height: "100%", background: "blue" }} />, size) }`,
  'app/itens/[id]/page.tsx': `import { notFound } from "next/navigation"
import { Dialog, DialogContent, DialogDescription, DialogTitle, DialogTrigger } from "@/components/ui/dialog"
import { Button } from "@/components/ui/button"
import { dinheiro, lista } from "@/lib/dados"
import type { Viewport } from "next"
export async function generateViewport({ params }: { params: Promise<{ id: string }> }): Promise<Viewport> {
  const { id } = await params
  return { themeColor: id === "a" ? "#111111" : "#222222", width: "device-width", maximumScale: 1 }
}
export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  const item = (await lista()).find((i) => i.id === id)
  if (!item) notFound()
  return (
    <main>
      <h1>{item.nome}</h1>
      <Dialog>
        <DialogTrigger asChild><Button variant="outline">Comprar {item.nome}</Button></DialogTrigger>
        <DialogContent className="max-w-sm">
          <DialogTitle>Comprar</DialogTitle>
          <DialogDescription>{dinheiro(item.preco)}</DialogDescription>
          {item.preco > 1 && <p id="caro">Caro</p>}
        </DialogContent>
      </Dialog>
    </main>
  )
}`,
  'app/texto/page.tsx': `import Markdown from "react-markdown"
import Link from "next/link"
const texto = \`# Oi

[ver](/)\`
export default function Texto() {
  return <article><Markdown components={{ a: ({ href, children }) => <Link href={href ?? "/"} className="link">{children}</Link> }}>{texto}</Markdown></article>
}`,
  'app/abas/page.tsx': `import { Tabs } from "radix-ui"
import { Dialog, DialogContent, DialogTitle, DialogTrigger } from "@/components/ui/dialog"
import { Button } from "@/components/ui/button"
import { lista } from "@/lib/dados"
async function Tabela({ caro }: { caro?: boolean }) {
  const itens = await lista()
  return <ul>{itens.filter((i) => !caro || i.preco > 1).map((i) => <li key={i.id}>{i.nome}</li>)}</ul>
}
export default function Page() {
  return (
    <Tabs.Root defaultValue="um">
      <Tabs.List><Tabs.Trigger value="um">Um</Tabs.Trigger><Tabs.Trigger value="dois">Dois</Tabs.Trigger></Tabs.List>
      <Tabs.Content value="um"><Tabela /><Tabela /></Tabs.Content>
      <Tabs.Content value="dois">
        <Tabela caro />
        <Dialog><DialogTrigger asChild><Button>Abrir</Button></DialogTrigger><DialogContent><DialogTitle>Todos</DialogTitle><Tabela /></DialogContent></Dialog>
      </Tabs.Content>
    </Tabs.Root>
  )
}
`,
  'components/abrir.tsx': `import { Dialog, DialogContent, DialogTitle, DialogTrigger } from "@/components/ui/dialog"
import { Button } from "@/components/ui/button"
export function Abrir({ titulo, children }: { titulo: string; children: React.ReactNode }) {
  return (
    <Dialog>
      <DialogTrigger asChild><Button size="sm">Ver {titulo}</Button></DialogTrigger>
      <DialogContent><DialogTitle>{titulo.toUpperCase()}</DialogTitle>{children}</DialogContent>
    </Dialog>
  )
}`,
  'components/filtro.tsx': `"use client"
import { useQueryState } from "nuqs"
export function Filtro() {
  const [q, mudar] = useQueryState("q", { defaultValue: "" })
  return <p><input aria-label="filtro" value={q} onChange={(e) => mudar(e.target.value || null)} /><b id="q">{q}</b></p>
}`,
  'components/ui/badge.tsx': `import * as React from "react"
import { cva, type VariantProps } from "class-variance-authority"
import { cn } from "@/lib/utils"
const badgeVariants = cva("rounded", { variants: { variant: { default: "bg-primary", outline: "border" } }, defaultVariants: { variant: "default" } })
export interface BadgeProps extends React.HTMLAttributes<HTMLDivElement>, VariantProps<typeof badgeVariants> {}
function Badge({ className, variant, ...props }: BadgeProps) {
  return <div className={cn(badgeVariants({ variant }), className)} {...props} />
}
export { Badge, badgeVariants }`,
  'components/ui/caixa.tsx': `import * as React from "react"
export function Caixa(props: React.ComponentProps<"section">) { return <section {...props} /> }
export const Rotulo = React.forwardRef<HTMLLabelElement, React.ComponentPropsWithoutRef<"label">>(({ className, ...props }, ref) => <label ref={ref} className={className} {...props} />)
Rotulo.displayName = "Rotulo"`,
  'components/ui/button.tsx': `import * as React from "react"
import { cva, type VariantProps } from "class-variance-authority"
import { Slot } from "radix-ui"

import { cn } from "@/lib/utils"

const buttonVariants = cva("inline-flex items-center", {
  variants: { variant: { default: "bg-primary", outline: "border" }, size: { default: "h-9 px-4", sm: "h-8 px-3" } },
  defaultVariants: { variant: "default", size: "default" },
})

function Button({ className, variant = "default", size = "default", asChild = false, ...props }: React.ComponentProps<"button"> & VariantProps<typeof buttonVariants> & { asChild?: boolean }) {
  const Comp = asChild ? Slot.Root : "button"
  return <Comp data-slot="button" data-variant={variant} className={cn(buttonVariants({ variant, size, className }))} {...props} />
}

export { Button, buttonVariants }`,
  'components/ui/dialog.tsx': `"use client"

import * as React from "react"
import { Dialog as DialogPrimitive } from "radix-ui"

import { cn } from "@/lib/utils"
import { Button } from "@/components/ui/button"

function Dialog({ ...props }: React.ComponentProps<typeof DialogPrimitive.Root>) {
  return <DialogPrimitive.Root data-slot="dialog" {...props} />
}
function DialogTrigger({ ...props }: React.ComponentProps<typeof DialogPrimitive.Trigger>) {
  return <DialogPrimitive.Trigger data-slot="dialog-trigger" {...props} />
}
function DialogContent({ className, children, showCloseButton = true, ...props }: React.ComponentProps<typeof DialogPrimitive.Content> & { showCloseButton?: boolean }) {
  return (
    <DialogPrimitive.Portal>
      <DialogPrimitive.Overlay className="fixed inset-0" />
      <DialogPrimitive.Content data-slot="dialog-content" className={cn("fixed top-4 left-4", className)} {...props}>
        {children}
        {showCloseButton && <DialogPrimitive.Close asChild><Button variant="outline" size="sm"><span className="sr-only">Fechar</span></Button></DialogPrimitive.Close>}
      </DialogPrimitive.Content>
    </DialogPrimitive.Portal>
  )
}
function DialogTitle({ className, ...props }: React.ComponentProps<typeof DialogPrimitive.Title>) {
  return <DialogPrimitive.Title className={cn("text-lg", className)} {...props} />
}
function DialogDescription({ className, ...props }: React.ComponentProps<typeof DialogPrimitive.Description>) {
  return <DialogPrimitive.Description className={cn("text-sm", className)} {...props} />
}
export { Dialog, DialogTrigger, DialogContent, DialogTitle, DialogDescription }`,
  'lib/dados.ts': `import "server-only"
export type Item = { id: string; nome: string; preco: number; custo: string }
export async function lista(): Promise<Item[]> { return [{ id: "a", nome: "Caneta", preco: 2, custo: "segredo-1" }, { id: "b", nome: "Lápis", preco: 1, custo: "segredo-2" }] }
export function dinheiro(valor: number) { return "R$ " + valor.toFixed(2) }`,
  'lib/utils.ts': `import { clsx, type ClassValue } from "clsx"
export const cn = (...list: ClassValue[]) => clsx(list)`,
}
const browser = await launchBrowser()
try {
  files['package.json'] = JSON.stringify({ name: 'componentes', dependencies: { next: '16', react: '19', 'react-dom': '19', ...own } })
  files['tsconfig.json'] = JSON.stringify({ compilerOptions: { jsx: 'preserve', paths: { '@/*': ['./*'] } } })
  for (const [path, text] of Object.entries(files)) {
    await mkdir(dirname(join(next, path)), { recursive: true })
    await writeFile(join(next, path), text)
  }
  await rm(join(app, 'src/pages/index.tsx'), { force: true })
  const done = spawnSync(process.execPath, [cli, 'migrate-next', next, '--write', '.', '--force'], { cwd: app, encoding: 'utf8' })
  assert.equal(done.status, 0, done.stdout + done.stderr)
  const read = (path) => readFile(join(app, path), 'utf8')
  const report = await read('MIGRACAO-NEXT.md')
  assert.doesNotMatch(report, /icon2|generateViewport|sem equivalente|asChild/)
  // Only what a whole value needs is asked to the person, at the line of the original file.
  assert.doesNotMatch(report, /segurança/)
  const home = await read('src/pages/index.server.tsx')
  // Without a component of the browser, the part is drawn only on the server.
  assert.match(home, /const PageButton = reactComponent\(PageButtonView\)/)
  assert.match(home, /<PageButton size=\{item\.preco > 1 \? "sm" : "default"\} href=\{`\/itens\/\$\{item\.id\}`\}/)
  // The browser receives the fields that the part shows, and not the item.
  assert.match(await read('src/app/menu.tsx'), /itens\.map\(\(\{ id, nome \}\) => \(\{ id, nome \}\)\)/)
  assert.match(await read('src/app/conta.tsx'), /text=\{item \? item\.nome : undefined\}/)
  assert.match(await read('src/components/ui/badge.tsx'), /interface BadgeProps extends Attrs, VariantProps<typeof badgeVariants> \{\n {2}className\?: string/)
  const made = build()
  assert.equal(made.status, 0, made.stdout + made.stderr)
  await serve('start', async (base, log) => {
    const html = await (await fetch(base)).text()
    assert.match(html, /<a [^>]*data-slot="button"[^>]*href="\/itens\/a"/)
    assert.match(html, /<section class="caixa" aria-label="lista"><label for="x">Nome<\/label><\/section>/)
    assert.deepEqual([...html.matchAll(/rel="icon" type="image\/png" sizes="(\w+)"/g)].map(([, size]) => size), ['16x16', '48x48'])
    assert.doesNotMatch(html, /segredo/)
    const item = await (await fetch(base + '/itens/b')).text()
    assert.match(item, /name="theme-color" content="#222222"/)
    assert.match(item, /name="viewport" content="width=device-width,initial-scale=1,maximum-scale=1"/)
    assert.equal((await fetch(base + '/itens/zz')).status, 404)
    assert.match(await (await fetch(base + '/texto')).text(), /<h1>Oi<\/h1>\s*<p><a [^>]*class="link"[^>]*>ver<\/a>/)

    const page = await browser.newPage({ locale: 'pt-BR' })
    const errors = []
    page.on('pageerror', (error) => errors.push(String(error)))
    page.on('console', (message) => message.type() === 'error' && !message.location().url.endsWith('/favicon.ico') && errors.push(message.text()))
    await page.goto(base)
    await page.waitForFunction(() => performance.getEntriesByName('tessurix:boot').length)
    const dialog = async (name) => {
      await page.getByRole('button', { name }).click()
      const shown = page.getByRole('dialog')
      await shown.waitFor()
      const text = await shown.textContent()
      await page.keyboard.press('Escape')
      await shown.waitFor({ state: 'detached' })
      return text
    }
    assert.equal(await dialog('Menu'), 'MenuFechar')
    assert.equal(await dialog('Lista'), 'ListaCanetaLápisCanetaLápisFechar')
    assert.equal(await dialog('Conta a'), 'ContaCanetaR$ 2.00Fechar')
    assert.equal(await dialog('Ver ajuda'), 'AJUDAConteúdoFechar')
    // The adapter for Next.js reads next/navigation, which is the one of Tessurix.
    await page.getByLabel('filtro').fill('abc')
    await page.waitForFunction(() => location.search === '?q=abc' && document.querySelector('#q').textContent === 'abc')
    await page.getByRole('link', { name: /Caneta/ }).click()
    await page.getByRole('heading', { name: 'Caneta' }).waitFor()
    assert.equal(await dialog('Comprar Caneta'), 'ComprarR$ 2.00CaroFechar')
    // What waits for data on the server goes inside the component of the browser, already drawn.
    await page.goto(base + '/abas')
    await page.waitForFunction(() => performance.getEntriesByName('tessurix:boot').length)
    const panel = () => page.getByRole('tabpanel').textContent()
    assert.equal(await panel(), 'CanetaLápisCanetaLápis')
    await page.getByRole('tab', { name: 'Dois' }).click()
    await page.getByRole('button', { name: 'Abrir' }).waitFor()
    assert.equal(await panel(), 'CanetaAbrir')
    assert.equal(await dialog('Abrir'), 'TodosCanetaLápisFechar')
    await page.getByRole('tab', { name: 'Um' }).click()
    await page.waitForFunction(() => document.querySelector('[role=tabpanel][data-state=active]').textContent === 'CanetaLápisCanetaLápis')
    assert.deepEqual(errors, [], log())
  })
  console.log('Components: asChild, compound components, forwardRef, Markdown, the adapter of nuqs, numbered icons and generateViewport')
} finally {
  await browser.close()
  await remove()
}
