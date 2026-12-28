// The parts of Radix UI, which shadcn/ui is made of: the conversion of the imports, and how they behave in the browser.
import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { mkdir, readFile, readdir, rm, writeFile } from 'node:fs/promises'
import { dirname, join } from 'node:path'
import { ownPackages, partsOfRadix } from './tools/next-own.mjs'
import { installedApp, launchBrowser } from './tools/installed-app.mjs'

// Every value of the table is in its module. The types are in the project below.
const types = []
for (const [slug, names] of Object.entries(partsOfRadix)) {
  const module = await import('./dist/react/primitives/' + slug + '.js')
  for (const name of names) if (!(name in module)) types.push([slug, name])
  for (const name of Object.keys(module)) assert(names.includes(name), slug + ' ' + name)
}
assert(types.every(([, name]) => /Props$|^CheckedState$/.test(name)), types.join(' '))

const shadcn = new Map([
  ['a.tsx', "import * as TabsPrimitive from '@radix-ui/react-tabs'\nimport { Slot, type SlotProps } from '@radix-ui/react-slot'\nexport const A = () => <TabsPrimitive.Root><Slot /></TabsPrimitive.Root>"],
  ['b.tsx', 'import { Separator as SeparatorPrimitive, Slot } from "radix-ui"\nexport const B = (props: React.ComponentProps<typeof SeparatorPrimitive.Root>) => <Slot.Root {...props} />'],
  ['c.ts', "export { Switch } from 'radix-ui'\nexport { Root as Chave } from '@radix-ui/react-switch'\nconst a = import('@radix-ui/react-avatar')"],
])
assert.deepEqual([...ownPackages(shadcn)].sort(), ['@radix-ui/react-avatar', '@radix-ui/react-slot', '@radix-ui/react-switch', '@radix-ui/react-tabs', 'radix-ui'])
const place = '@tessurix/react/primitives/'
assert.deepEqual(
  [...shadcn.values()].map((text) => text.split('\n').filter((line) => line.includes('@tessurix'))),
  [
    [`import * as TabsPrimitive from '${place}tabs'`, `import { Slot } from '${place}slot'`, `import type { SlotProps } from '${place}slot'`],
    [`import * as SeparatorPrimitive from '${place}separator'`, `import * as Slot from '${place}slot'`],
    [`export * as Switch from '${place}switch'`, `export { Root as Chave } from '${place}switch'`, `const a = import('${place}avatar')`],
  ],
)
// createTabsScope is for who writes another library on top of it.
const left = new Map([['a.tsx', "import { createTabsScope, Tabs } from '@radix-ui/react-tabs'"], ['b.tsx', "import * as T from '@radix-ui/react-tabs'\nconst a = T.Root"]])
assert.deepEqual([[...ownPackages(left)], [...left.values()].some((text) => text.includes('tessurix'))], [[], false])

const packages = ['radix-ui', 'clsx', 'class-variance-authority', ...['slot', 'label', 'avatar', 'switch', 'checkbox', 'radio-group', 'accordion', 'progress', 'toggle-group', 'direction'].map((slug) => '@radix-ui/react-' + slug)]
/** The first form of the components of shadcn/ui, with forwardRef. */
const forwarded = (primitive, part, name, extra = '') => `const ${name} = React.forwardRef<React.ElementRef<typeof ${primitive}.${part}>, React.ComponentPropsWithoutRef<typeof ${primitive}.${part}>>(({ className, ...props }, ref) => <${primitive}.${part} ref={ref} className={cn("${name}", className)} {...props}>${extra || '{props.children}'}</${primitive}.${part}>)
${name}.displayName = ${primitive}.${part}.displayName`
const files = {
  'tsconfig.json': JSON.stringify({ compilerOptions: { jsx: 'preserve', strict: true, paths: { '@/*': ['./*'] } } }),
  'package.json': JSON.stringify({ name: 'painel', dependencies: { next: '16.5.3', react: '^19', 'react-dom': '^19', ...Object.fromEntries(packages.map((name) => [name, '^1'])), clsx: '^2', 'class-variance-authority': '^0.7' } }),
  'lib/utils.ts': 'import { clsx, type ClassValue } from "clsx"\nexport function cn(...inputs: ClassValue[]) { return clsx(inputs) }',
  'components/ui/button.tsx': `import * as React from "react"
import { Slot } from "@radix-ui/react-slot"
import { cva, type VariantProps } from "class-variance-authority"
import { cn } from "@/lib/utils"
const buttonVariants = cva("botao", { variants: { variant: { default: "cheio", link: "liga" } }, defaultVariants: { variant: "default" } })
export interface ButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement>, VariantProps<typeof buttonVariants> { asChild?: boolean }
const Button = React.forwardRef<HTMLButtonElement, ButtonProps>(({ className, variant, asChild = false, ...props }, ref) => { const Comp = asChild ? Slot : "button"; return <Comp className={cn(buttonVariants({ variant, className }))} ref={ref} {...props} /> })
Button.displayName = "Button"
export { Button, buttonVariants }`,
  'components/ui/tabs.tsx': `"use client"
import * as React from "react"
import { Tabs as TabsPrimitive } from "radix-ui"
import { cn } from "@/lib/utils"
function Tabs({ className, orientation = "horizontal", ...props }: React.ComponentProps<typeof TabsPrimitive.Root>) { return <TabsPrimitive.Root data-slot="tabs" orientation={orientation} className={cn("Tabs", className)} {...props} /> }
function TabsList({ className, ...props }: React.ComponentProps<typeof TabsPrimitive.List>) { return <TabsPrimitive.List className={cn("lista", className)} {...props} /> }
function TabsTrigger({ className, ...props }: React.ComponentProps<typeof TabsPrimitive.Trigger>) { return <TabsPrimitive.Trigger className={cn("aba", className)} {...props} /> }
function TabsContent({ className, ...props }: React.ComponentProps<typeof TabsPrimitive.Content>) { return <TabsPrimitive.Content className={cn("painel", className)} {...props} /> }
export { Tabs, TabsList, TabsTrigger, TabsContent }`,
  'components/ui/campos.tsx': `"use client"
import * as React from "react"
import * as LabelPrimitive from "@radix-ui/react-label"
import * as SwitchPrimitives from "@radix-ui/react-switch"
import * as CheckboxPrimitive from "@radix-ui/react-checkbox"
import * as RadioGroupPrimitive from "@radix-ui/react-radio-group"
import { Separator as SeparatorPrimitive } from "radix-ui"
import { cn } from "@/lib/utils"
${forwarded('LabelPrimitive', 'Root', 'Label')}
${forwarded('SwitchPrimitives', 'Root', 'Switch', '<SwitchPrimitives.Thumb className="bola" />')}
${forwarded('CheckboxPrimitive', 'Root', 'Checkbox', '<CheckboxPrimitive.Indicator className="marca">ok</CheckboxPrimitive.Indicator>')}
${forwarded('RadioGroupPrimitive', 'Root', 'RadioGroup')}
${forwarded('RadioGroupPrimitive', 'Item', 'RadioGroupItem', '<RadioGroupPrimitive.Indicator className="ponto" />')}
function Separator({ decorative = true, ...props }: React.ComponentProps<typeof SeparatorPrimitive.Root>) { return <SeparatorPrimitive.Root decorative={decorative} {...props} /> }
export { Label, Switch, Checkbox, RadioGroup, RadioGroupItem, Separator }`,
  'components/ui/outros.tsx': `"use client"
import * as React from "react"
import * as AvatarPrimitive from "@radix-ui/react-avatar"
import * as AccordionPrimitive from "@radix-ui/react-accordion"
import * as ProgressPrimitive from "@radix-ui/react-progress"
import * as ToggleGroupPrimitive from "@radix-ui/react-toggle-group"
import { cn } from "@/lib/utils"
${forwarded('AvatarPrimitive', 'Root', 'Avatar')}
${forwarded('AvatarPrimitive', 'Fallback', 'AvatarFallback')}
const AvatarImage = AvatarPrimitive.Image
const Accordion = AccordionPrimitive.Root
${forwarded('AccordionPrimitive', 'Item', 'AccordionItem')}
const AccordionTrigger = React.forwardRef<React.ElementRef<typeof AccordionPrimitive.Trigger>, React.ComponentPropsWithoutRef<typeof AccordionPrimitive.Trigger>>(({ children, ...props }, ref) => <AccordionPrimitive.Header><AccordionPrimitive.Trigger ref={ref} {...props}>{children}</AccordionPrimitive.Trigger></AccordionPrimitive.Header>)
const AccordionContent = React.forwardRef<React.ElementRef<typeof AccordionPrimitive.Content>, React.ComponentPropsWithoutRef<typeof AccordionPrimitive.Content>>(({ children, ...props }, ref) => <AccordionPrimitive.Content ref={ref} className="sanfona" {...props}><div className="dentro">{children}</div></AccordionPrimitive.Content>)
const Progress = React.forwardRef<React.ElementRef<typeof ProgressPrimitive.Root>, React.ComponentPropsWithoutRef<typeof ProgressPrimitive.Root>>(({ value, ...props }, ref) => <ProgressPrimitive.Root ref={ref} value={value} {...props}><ProgressPrimitive.Indicator style={{ transform: \`translateX(-\${100 - (value || 0)}%)\` }} /></ProgressPrimitive.Root>)
const ToggleGroup = React.forwardRef<React.ElementRef<typeof ToggleGroupPrimitive.Root>, React.ComponentPropsWithoutRef<typeof ToggleGroupPrimitive.Root>>(({ className, children, ...props }, ref) => <ToggleGroupPrimitive.Root ref={ref} className={cn("grupo", className)} {...props}>{children}</ToggleGroupPrimitive.Root>)
const ToggleGroupItem = ToggleGroupPrimitive.Item
export { Avatar, AvatarImage, AvatarFallback, Accordion, AccordionItem, AccordionTrigger, AccordionContent, Progress, ToggleGroup, ToggleGroupItem }`,
  'components/tela.tsx': `"use client"
import { useEffect, useRef, useState } from "react"
import { DirectionProvider } from "@radix-ui/react-direction"
import type { CheckedState } from "@radix-ui/react-checkbox"
import { Button } from "@/components/ui/button"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { Checkbox, Label, RadioGroup, RadioGroupItem, Separator, Switch } from "@/components/ui/campos"
import { Accordion, AccordionContent, AccordionItem, AccordionTrigger, Avatar, AvatarFallback, AvatarImage, Progress, ToggleGroup, ToggleGroupItem } from "@/components/ui/outros"
export function Tela() {
  const [enviado, envia] = useState("")
  const [marcado, marca] = useState<CheckedState>("indeterminate")
  const [plano, muda] = useState("a")
  const botao = useRef<HTMLButtonElement>(null)
  useEffect(() => { botao.current?.setAttribute("data-ref", "ok") }, [])
  const abas = (nome: string, extra = {}) => <Tabs defaultValue="um" {...extra}><TabsList aria-label={nome}>{["um", "dois", "tres"].map((aba) => <TabsTrigger key={aba} value={aba} disabled={aba === "dois" && nome === "Conta"}>{nome + " " + aba}</TabsTrigger>)}</TabsList>{["um", "dois", "tres"].map((aba) => <TabsContent key={aba} value={aba}>{"painel " + aba}</TabsContent>)}</Tabs>
  return <div>
    {abas("Conta")}{abas("Manual", { activationMode: "manual", orientation: "vertical" })}
    <DirectionProvider dir="rtl">{abas("Arabe")}</DirectionProvider>
    <Separator /><Separator decorative={false} orientation="vertical" />
    <form onSubmit={(e) => { e.preventDefault(); envia(new URLSearchParams(new FormData(e.currentTarget) as never).toString()) }}>
      <Label htmlFor="aviso">Avisos</Label><Switch id="aviso" name="aviso" ref={botao} />
      <Label htmlFor="termos">Termos</Label><Checkbox id="termos" name="termos" checked={marcado} onCheckedChange={marca} />
      <RadioGroup name="plano" value={plano} onValueChange={muda} aria-label="Plano">{["a", "b", "c"].map((v) => <RadioGroupItem key={v} value={v} aria-label={"Plano " + v} disabled={v === "b"} />)}</RadioGroup>
      <Button type="submit">Enviar</Button><Button type="reset" variant="link">Limpar</Button>
    </form>
    <output>{enviado}</output>
    <Avatar><AvatarImage src="/foto.svg" alt="Foto" /><AvatarFallback>AB</AvatarFallback></Avatar>
    <Avatar><AvatarImage src="/nada.png" alt="Nada" /><AvatarFallback>CD</AvatarFallback></Avatar>
    <Progress value={30} aria-label="Envio" />
    <ToggleGroup type="single" defaultValue="n" aria-label="Estilo"><ToggleGroupItem value="n">N</ToggleGroupItem><ToggleGroupItem value="i">I</ToggleGroupItem></ToggleGroup>
    <Accordion type="single" collapsible>{["1", "2"].map((v) => <AccordionItem key={v} value={v}><AccordionTrigger>{"Pergunta " + v}</AccordionTrigger><AccordionContent>{"Resposta " + v}</AccordionContent></AccordionItem>)}</Accordion>
  </div>
}`,
  'app/layout.tsx': `import "./globals.css"
export const metadata = { title: "Painel" }
export default function Root({ children }: { children: React.ReactNode }) { return <html lang="pt-BR"><body>{children}</body></html> }`,
  'app/globals.css': '.dentro{height:40px}.sanfona{overflow:hidden}.sanfona[data-state=open]{animation:abre .2s linear}.sanfona[data-state=closed]{animation:fecha .2s linear}@keyframes abre{from{height:0}to{height:var(--radix-accordion-content-height)}}@keyframes fecha{from{height:var(--radix-accordion-content-height)}to{height:0}}',
  'app/page.tsx': `import Link from "next/link"
import { Button } from "@/components/ui/button"
import { Tela } from "@/components/tela"
export default function Home() { return <main><Button asChild variant="link" className="x"><Link href="/outra">Outra</Link></Button><Tela /></main> }`,
  'app/outra/page.tsx': 'export default function Outra() { return <h1>Outra</h1> }',
  'public/foto.svg': '<svg xmlns="http://www.w3.org/2000/svg" width="4" height="4"/>',
}
async function checked(address, log) {
  const errors = []
  const page = await browser.newPage()
  page.on('pageerror', (error) => errors.push(String(error)))
  page.on('console', (message) => !/favicon|nada\.png/.test(message.location().url) && errors.push(message.text()))
  const html = (await (await fetch(address)).text()).replaceAll(/<!--.*?-->/g, '')
  assert.match(html, /<a [^>]*class="botao liga x"[^>]*>Outra<\/a>/)
  assert.match(html, /role="tablist"[^>]*aria-orientation="horizontal"/)
  // Before the JavaScript arrives, the values already go with the form.
  assert.match(html, /<input [^>]*type="checkbox"[^>]*name="aviso"/)
  assert.match(html, /<span class="AvatarFallback">AB<\/span>/)
  await page.goto(address)
  await page.waitForFunction(() => performance.getEntriesByName('tessurix:boot').length)
  await page.locator('[data-ref=ok]').waitFor()
  assert.equal(
    (await page.locator('main').ariaSnapshot()).replace('- main:\n', '').replaceAll(/^ {2}/gm, ''),
    `- link "Outra":
  - /url: /outra
- tablist "Conta":
  - tab "Conta um" [selected]
  - tab "Conta dois" [disabled]
  - tab "Conta tres"
- tabpanel "Conta um": painel um
- tablist "Manual":
  - tab "Manual um" [selected]
  - tab "Manual dois"
  - tab "Manual tres"
- tabpanel "Manual um": painel um
- tablist "Arabe":
  - tab "Arabe um" [selected]
  - tab "Arabe dois"
  - tab "Arabe tres"
- tabpanel "Arabe um": painel um
- separator
- text: Avisos
- switch "Avisos"
- text: Termos
- checkbox "Termos" [checked=mixed]: ok
- radiogroup "Plano":
  - radio "Plano a" [checked]
  - radio "Plano b" [disabled]
  - radio "Plano c"
- button "Enviar"
- button "Limpar"
- status
- img "Foto"
- text: CD
- progressbar "Envio"
- radiogroup "Estilo":
  - radio "N" [checked]
  - radio "I"
- heading "Pergunta 1" [level=3]:
  - button "Pergunta 1"
- heading "Pergunta 2" [level=3]:
  - button "Pergunta 2"`,
  )
  const tab = (name) => page.getByRole('tab', { name })
  const at = (name) => page.waitForFunction((name) => (document.activeElement?.getAttribute('aria-label') ?? document.activeElement?.textContent) === name, name)
  const open = async (name, is) => assert.equal(await tab(name).getAttribute('aria-selected'), String(is), name)
  const press = (key) => page.keyboard.press(key)
  // One stop of the Tab key for each group, and the arrows inside it.
  await tab('Conta um').focus()
  await press('ArrowRight')
  await at('Conta tres')
  await open('Conta tres', true)
  assert.equal(await page.getByRole('tabpanel', { name: 'Conta tres' }).textContent(), 'painel tres')
  await press('ArrowRight')
  await at('Conta um')
  await press('Tab')
  await at('painel um')
  await press('Tab')
  await at('Manual um')
  await press('ArrowRight')
  await press('ArrowDown')
  await at('Manual dois')
  await open('Manual dois', false)
  await press('Enter')
  await open('Manual dois', true)
  await press('Shift+Tab')
  await at('painel um')
  await press('Shift+Tab')
  await at('Conta um')
  await tab('Arabe um').click()
  await press('ArrowLeft')
  await at('Arabe dois')
  await press('End')
  await at('Arabe tres')

  const submit = async (wanted) => {
    await page.getByRole('button', { name: 'Enviar' }).click()
    await page.waitForFunction((wanted) => document.querySelector('output').textContent === wanted, wanted)
  }
  await submit('plano=a')
  await page.getByText('Avisos').click()
  await page.getByRole('checkbox').press('Enter')
  await page.getByRole('checkbox').press('Space')
  assert.equal(await page.locator('.marca').textContent(), 'ok')
  await page.getByRole('radio', { name: 'Plano a' }).focus()
  await press('ArrowDown')
  await at('Plano c')
  await submit('aviso=on&termos=on&plano=c')
  await page.getByRole('button', { name: 'Limpar' }).click()
  await page.waitForFunction(() => document.querySelector('#termos').getAttribute('aria-checked') === 'mixed')
  await submit('plano=a')

  // The height of the animation, and the content that waits for it on the way out.
  const answer = page.locator('.sanfona').first()
  const question = page.getByRole('button', { name: 'Pergunta 1' })
  await question.click()
  assert.equal(await question.getAttribute('aria-expanded'), 'true')
  assert.equal(await answer.evaluate((el) => getComputedStyle(el).getPropertyValue('--radix-accordion-content-height')), '40px')
  assert.equal(await page.getByRole('region', { name: 'Pergunta 1' }).count(), 1)
  await press('ArrowDown')
  await at('Pergunta 2')
  await question.click()
  assert.deepEqual(await answer.evaluate((el) => [el.dataset.state, el.hidden, el.textContent]), ['closed', false, 'Resposta 1'])
  await page.waitForFunction(() => document.querySelector('.sanfona').hidden)
  assert.equal(await answer.textContent(), '')

  await page.getByRole('link', { name: 'Outra' }).click()
  await page.getByRole('heading', { name: 'Outra' }).waitFor()
  assert.deepEqual(errors, [], log())
  await page.close()
}
const { app, root, cli, build, serve, remove } = await installedApp('primitivas', { '@tessurix/react': '', react: '^19', 'react-dom': '^19', '@types/react': '^19', '@types/react-dom': '^19', '@types/node': '^24' })
const browser = await launchBrowser()
try {
  const next = join(root, 'next')
  const all = [...Object.entries(files), ...packages.flatMap((name) => [[`node_modules/${name}/package.json`, JSON.stringify({ name, version: '1.0.0', main: 'index.js' })], [`node_modules/${name}/index.js`, /slot|cla/.test(name) ? '' : '"use client"\n']])]
  for (const [path, text] of all) {
    await mkdir(dirname(join(next, path)), { recursive: true })
    await writeFile(join(next, path), text)
  }
  for (const path of await readdir(join(app, 'src'))) if (path !== 'tessurix.d.ts') await rm(join(app, 'src', path), { recursive: true })
  const run = spawnSync(process.execPath, [cli, 'migrate-next', next, '--write', app, '--force'], { cwd: app, encoding: 'utf8' })
  assert.equal(run.status, 0, run.stdout + run.stderr)
  const { dependencies } = JSON.parse(await readFile(join(app, 'package.json'), 'utf8'))
  assert.deepEqual(Object.keys(dependencies).filter((name) => packages.includes(name)), [], run.stdout)
  await writeFile(
    join(app, 'src/tipos.ts'),
    types.map(([slug, name], i) => `import type { ${name} as T${i} } from '${place}${slug}'`).join('\n') + `\nexport type Todos = [${types.map((_, i) => 'T' + i).join(', ')}]\n`,
  )
  const made = build()
  assert.equal(made.status, 0, made.stdout + made.stderr + (await readFile(join(app, 'MIGRACAO-NEXT.md'), 'utf8')))
  await serve('start', checked)
} finally {
  await browser.close()
  await remove()
}
console.log('The parts of Radix UI passed')
