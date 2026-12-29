// The command palette of cmdk, the drawer of vaul, the code of input-otp and the calendar of react-day-picker, with the files of shadcn/ui, in a converted project.
import assert from 'node:assert/strict'
import { mkdir, readdir, readFile, rm, writeFile } from 'node:fs/promises'
import { spawnSync } from 'node:child_process'
import { dirname, join } from 'node:path'
import { ownPackages } from './tools/next-own.mjs'
import { installedApp, launchBrowser } from './tools/installed-app.mjs'

{
  const files = new Map([
    ['a.tsx', "import { Command } from 'cmdk'\nimport { Drawer } from 'vaul'\nimport { OTPInput } from 'input-otp'\nconst later = () => import('vaul')"],
    ['b.tsx', "import { DayPicker, type DateRange } from 'react-day-picker'\nimport { ptBR } from 'react-day-picker/locale'\nimport { fr } from 'react-day-picker/locale/fr'\nimport 'react-day-picker/style.css'\nimport { TZDate } from '@date-fns/tz'"],
    ['style.css', '@import "tailwindcss";\n@import "react-day-picker/dist/style.css" layer(base);\n'],
  ])
  assert.deepEqual([...ownPackages(files)].sort(), ['@date-fns/tz', 'cmdk', 'input-otp', 'react-day-picker', 'vaul'])
  const place = '@tessurix/react/'
  assert.equal(files.get('a.tsx'), `import { Command } from '${place}command'\nimport { Drawer } from '${place}drawer'\nimport { OTPInput } from '${place}otp'\nconst later = () => import('${place}drawer')`)
  assert.equal(
    files.get('b.tsx'),
    `import { DayPicker } from '${place}calendar'\nimport type { DateRange } from '${place}calendar'\nimport { ptBR } from '${place}calendar-locale'\nimport { fr } from '${place}calendar-locale'\nimport '${place}calendar.css'\nimport { TZDate } from '@tessurix/runtime/date-zone'`,
  )
  assert.equal(files.get('style.css'), `@import "tailwindcss";\n@import "${place}calendar.css" layer(base);\n`)
  // The calendars of other peoples and the languages without the dates of Tessurix stay, with their CSS.
  for (const line of ["import { DayPicker } from 'react-day-picker/persian'", "import { hy } from 'react-day-picker/locale'", "import styles from 'react-day-picker/style.module.css'"]) {
    const kept = new Map([['a.tsx', "import { DayPicker as Base } from 'react-day-picker'\n" + line], ['style.css', "@import 'react-day-picker/style.css';"]])
    const before = new Map(kept)
    assert.deepEqual([[...ownPackages(kept)], kept], [[], before], line)
  }
}

const names = ['cmdk', 'vaul', 'input-otp', 'react-day-picker', '@date-fns/tz', '@radix-ui/react-dialog']
const { app, root, cli, build, serve, remove } = await installedApp('paineis', { '@tessurix/react': '', react: '^19', 'react-dom': '^19', '@types/react': '^19', '@types/react-dom': '^19', '@types/node': '^24' })
const project = {
  'tsconfig.json': JSON.stringify({ compilerOptions: { jsx: 'preserve', strict: true, paths: { '@/*': ['./*'] } } }),
  'package.json': JSON.stringify({ name: 'agenda', scripts: { dev: 'next dev', build: 'next build' }, dependencies: { next: '16.5.3', react: '^19', 'react-dom': '^19', cmdk: '^1.1.1', vaul: '^1.1.2', 'input-otp': '^1.4.2', 'react-day-picker': '^9.11.1', '@date-fns/tz': '^1.4.1', '@radix-ui/react-dialog': '^1.1' } }),
  'lib/utils.ts': 'export const cn = (...names: (string | false | undefined)[]) => names.filter(Boolean).join(" ")',
  'components/ui/command.tsx': `"use client"
import * as React from "react"
import { Command as CommandPrimitive } from "cmdk"
import { cn } from "@/lib/utils"
import * as DialogPrimitive from "@radix-ui/react-dialog"
function Command({ className, ...props }: React.ComponentProps<typeof CommandPrimitive>) { return <CommandPrimitive data-slot="command" className={cn("command", className)} {...props} /> }
function CommandDialog({ title = "Comandos", children, ...props }: React.ComponentProps<typeof DialogPrimitive.Root> & { title?: string }) {
  return <DialogPrimitive.Root {...props}><DialogPrimitive.Portal><DialogPrimitive.Overlay className="fundo" /><DialogPrimitive.Content className="janela" aria-describedby={undefined}><DialogPrimitive.Title>{title}</DialogPrimitive.Title><Command>{children}</Command></DialogPrimitive.Content></DialogPrimitive.Portal></DialogPrimitive.Root>
}
function CommandInput({ className, ...props }: React.ComponentProps<typeof CommandPrimitive.Input>) { return <div data-slot="command-input-wrapper"><CommandPrimitive.Input className={cn("busca", className)} {...props} /></div> }
function CommandList({ className, ...props }: React.ComponentProps<typeof CommandPrimitive.List>) { return <CommandPrimitive.List className={cn("lista", className)} {...props} /> }
function CommandEmpty({ ...props }: React.ComponentProps<typeof CommandPrimitive.Empty>) { return <CommandPrimitive.Empty className="vazio" {...props} /> }
function CommandGroup({ className, ...props }: React.ComponentProps<typeof CommandPrimitive.Group>) { return <CommandPrimitive.Group className={cn("grupo", className)} {...props} /> }
function CommandSeparator({ className, ...props }: React.ComponentProps<typeof CommandPrimitive.Separator>) { return <CommandPrimitive.Separator className={cn("linha", className)} {...props} /> }
function CommandItem({ className, ...props }: React.ComponentProps<typeof CommandPrimitive.Item>) { return <CommandPrimitive.Item className={cn("item", className)} {...props} /> }
export { Command, CommandDialog, CommandInput, CommandList, CommandEmpty, CommandGroup, CommandItem, CommandSeparator }`,
  'components/ui/drawer.tsx': `"use client"
import * as React from "react"
import { Drawer as DrawerPrimitive } from "vaul"
import { cn } from "@/lib/utils"
function Drawer({ ...props }: React.ComponentProps<typeof DrawerPrimitive.Root>) { return <DrawerPrimitive.Root data-slot="drawer" {...props} /> }
function DrawerTrigger({ ...props }: React.ComponentProps<typeof DrawerPrimitive.Trigger>) { return <DrawerPrimitive.Trigger data-slot="drawer-trigger" {...props} /> }
function DrawerClose({ ...props }: React.ComponentProps<typeof DrawerPrimitive.Close>) { return <DrawerPrimitive.Close data-slot="drawer-close" {...props} /> }
function DrawerContent({ className, children, ...props }: React.ComponentProps<typeof DrawerPrimitive.Content>) {
  return <DrawerPrimitive.Portal data-slot="drawer-portal"><DrawerPrimitive.Overlay className="fundo" /><DrawerPrimitive.Content data-slot="drawer-content" className={cn("gaveta", className)} {...props}><div className="alca" />{children}</DrawerPrimitive.Content></DrawerPrimitive.Portal>
}
function DrawerTitle({ ...props }: React.ComponentProps<typeof DrawerPrimitive.Title>) { return <DrawerPrimitive.Title {...props} /> }
function DrawerDescription({ ...props }: React.ComponentProps<typeof DrawerPrimitive.Description>) { return <DrawerPrimitive.Description {...props} /> }
export { Drawer, DrawerTrigger, DrawerClose, DrawerContent, DrawerTitle, DrawerDescription }`,
  'components/ui/input-otp.tsx': `"use client"
import * as React from "react"
import { OTPInput, OTPInputContext } from "input-otp"
import { cn } from "@/lib/utils"
function InputOTP({ className, containerClassName, ...props }: React.ComponentProps<typeof OTPInput> & { containerClassName?: string }) { return <OTPInput data-slot="input-otp" containerClassName={cn("codigo", containerClassName)} className={className} {...props} /> }
function InputOTPSlot({ index, className, ...props }: React.ComponentProps<"div"> & { index: number }) {
  const inputOTPContext = React.useContext(OTPInputContext)
  const { char, hasFakeCaret, isActive } = inputOTPContext?.slots[index] ?? {}
  return <div data-slot="input-otp-slot" data-active={isActive} className={cn("casa", className)} {...props}>{char}{hasFakeCaret && <i className="cursor" />}</div>
}
export { InputOTP, InputOTPSlot }`,
  'components/ui/calendar.tsx': `"use client"
import * as React from "react"
import { DayPicker, getDefaultClassNames, type DayButton } from "react-day-picker"
import { cn } from "@/lib/utils"
function Calendar({ className, classNames, showOutsideDays = true, captionLayout = "label", formatters, components, ...props }: React.ComponentProps<typeof DayPicker>) {
  const defaultClassNames = getDefaultClassNames()
  return <DayPicker showOutsideDays={showOutsideDays} className={cn("calendario", className)} captionLayout={captionLayout}
    formatters={{ formatMonthDropdown: (date) => date.toLocaleString("pt-BR", { month: "short" }), ...formatters }}
    classNames={{ root: cn("w-fit", defaultClassNames.root), today: cn("hoje", defaultClassNames.today), ...classNames }}
    components={{
      Root: ({ className, rootRef, ...props }) => <div data-slot="calendar" ref={rootRef} className={cn(className)} {...props} />,
      Chevron: ({ orientation }) => <span aria-hidden>{orientation === "left" ? "‹" : orientation === "right" ? "›" : "⌄"}</span>,
      DayButton: CalendarDayButton,
      WeekNumber: ({ children, ...props }) => <td {...props}><div>{children}</div></td>,
      ...components,
    }} {...props} />
}
function CalendarDayButton({ className, day, modifiers, ...props }: React.ComponentProps<typeof DayButton>) {
  const ref = React.useRef<HTMLButtonElement>(null)
  React.useEffect(() => { if (modifiers.focused) ref.current?.focus() }, [modifiers.focused])
  return <button ref={ref} data-date={day.date.toLocaleDateString("en-CA")} data-range-start={modifiers.range_start} data-range-end={modifiers.range_end} data-range-middle={modifiers.range_middle} className={cn("dia", className)} {...props} />
}
export { Calendar, CalendarDayButton }`,
  'components/telas.tsx': `"use client"
import * as React from "react"
import { REGEXP_ONLY_DIGITS } from "input-otp"
import { ptBR } from "react-day-picker/locale"
import { DayPicker, type DateRange } from "react-day-picker"
import "react-day-picker/style.css"
import { TZDate, tzOffset } from "@date-fns/tz"
import { Calendar } from "@/components/ui/calendar"
import { CommandDialog, CommandEmpty, CommandGroup, CommandInput, CommandItem, CommandList, CommandSeparator } from "@/components/ui/command"
import { Drawer, DrawerClose, DrawerContent, DrawerDescription, DrawerTitle, DrawerTrigger } from "@/components/ui/drawer"
import { InputOTP, InputOTPSlot } from "@/components/ui/input-otp"
export function Busca() {
  const [open, setOpen] = React.useState(false)
  const [feito, setFeito] = React.useState("nada")
  const escolhe = (valor: string) => { setFeito(valor); setOpen(false) }
  return <div><button id="busca" onClick={() => setOpen(true)}>Buscar</button><output id="feito">{feito}</output>
    <CommandDialog open={open} onOpenChange={setOpen}><CommandInput placeholder="O que você procura?" /><CommandList>
      <CommandEmpty>Nada encontrado</CommandEmpty>
      <CommandGroup heading="Páginas"><CommandItem onSelect={escolhe}>Agenda</CommandItem><CommandItem onSelect={escolhe} keywords={["fatura"]}>Pagamentos</CommandItem><CommandItem disabled onSelect={escolhe}>Arquivo</CommandItem></CommandGroup>
      <CommandSeparator />
      <CommandGroup heading="Conta"><CommandItem value="sair" onSelect={escolhe}>Sair</CommandItem></CommandGroup>
    </CommandList></CommandDialog></div>
}
export function Gaveta() {
  return <Drawer><DrawerTrigger id="gaveta">Abrir gaveta</DrawerTrigger><DrawerContent><DrawerTitle>Meta do dia</DrawerTitle><DrawerDescription>Quantos passos?</DrawerDescription><p id="puxa">Puxe aqui</p><DrawerClose>Pronto</DrawerClose></DrawerContent></Drawer>
}
export function Codigo() {
  const [fim, setFim] = React.useState("")
  return <div><InputOTP maxLength={6} pattern={REGEXP_ONLY_DIGITS} aria-label="Código" onComplete={setFim}>{[0, 1, 2, 3, 4, 5].map((i) => <InputOTPSlot key={i} index={i} />)}</InputOTP><output id="fim">{fim}</output></div>
}
export function Datas() {
  const [dia, setDia] = React.useState<Date | undefined>(new Date(2026, 4, 12))
  const [viagem, setViagem] = React.useState<DateRange | undefined>()
  return <div>
    <Calendar id="um" mode="single" today={new Date(2026, 4, 20)} defaultMonth={new Date(2026, 4, 1)} selected={dia} onSelect={setDia} locale={ptBR} captionLayout="dropdown" startMonth={new Date(2025, 0)} endMonth={new Date(2027, 11)} disabled={{ dayOfWeek: [0] }} />
    <Calendar id="dois" mode="range" numberOfMonths={2} defaultMonth={new Date(2026, 4, 1)} selected={viagem} onSelect={setViagem} locale={ptBR} />
    <DayPicker id="tres" today={new Date(2026, 4, 20)} />
    <output id="dia">{dia?.toLocaleDateString("en-CA") ?? "nenhum"}</output><output id="viagem">{[viagem?.from, viagem?.to].map((d) => d?.toLocaleDateString("en-CA") ?? "").join("/")}</output>
    <output id="fuso">{new TZDate(2026, 0, 15, "Asia/Tokyo").toISOString()} {tzOffset("America/Sao_Paulo", new Date(0))}</output>
  </div>
}`,
  'app/style.css': `.gaveta { position: fixed; bottom: 0; left: 0; right: 0; height: 300px; background: white; } .fundo { position: fixed; inset: 0; background: rgb(0 0 0 / 40%); } .janela { position: fixed; top: 50px; left: 50px; background: white; } .casa { display: inline-block; width: 30px; height: 40px; }`,
  'app/layout.tsx': 'import "./style.css"\nexport const metadata = { title: "Agenda" }\nexport default function Root({ children }: { children: React.ReactNode }) { return <html lang="pt-BR"><body>{children}</body></html> }',
  'app/page.tsx': 'import { Busca, Codigo, Datas, Gaveta } from "@/components/telas"\nexport default function Home() { return <main><h1>Agenda</h1><Busca /><Gaveta /><Codigo /><Datas /></main> }',
}
const old = join(root, 'antigo')
for (const [path, text] of Object.entries(project)) {
  await mkdir(dirname(join(old, path)), { recursive: true })
  await writeFile(join(old, path), text)
}
for (const path of await readdir(join(app, 'src'))) if (path !== 'tessurix.d.ts') await rm(join(app, 'src', path), { recursive: true })
const said = spawnSync(process.execPath, [cli, 'migrate-next', old, '--write', app, '--force'], { cwd: app, encoding: 'utf8' })
assert.equal(said.status, 0, said.stdout + said.stderr)
for (const item of await readdir(join(app, 'src'), { recursive: true, withFileTypes: true })) if (item.isFile()) assert.doesNotMatch(await readFile(join(item.parentPath, item.name), 'utf8'), /(from|import) ['"](cmdk|vaul|input-otp|react-day-picker|@date-fns|@radix-ui)/)
const { dependencies } = JSON.parse(await readFile(join(app, 'package.json'), 'utf8'))
assert.deepEqual(names.filter((name) => dependencies[name]), [])
const types = spawnSync(process.execPath, [join(app, 'node_modules/typescript/bin/tsc'), '--noEmit', '-p', '.'], { cwd: app, encoding: 'utf8' })
assert.equal(types.stdout, '')
const made = build()
assert.equal(made.status, 0, made.stdout + made.stderr)

const browser = await launchBrowser()
try {
  await serve('start', async (address) => {
    const errors = []
    const open = async (options) => {
      const page = await (await browser.newContext({ viewport: { width: 1000, height: 900 }, ...options })).newPage()
      page.on('pageerror', (error) => errors.push(String(error)))
      page.on('console', (message) => message.type() === 'error' && !message.location().url.endsWith('/favicon.ico') && errors.push(message.text()))
      await page.goto(address)
      // The press only counts after the island is ready.
      await page.waitForFunction(() => ['#busca', '#gaveta', '#dois button'].every((name) => Object.keys(document.querySelector(name)).some((key) => key.startsWith('__react'))))
      return page
    }
    const html = await (await fetch(address)).text()
    assert.match(html, /<table[^>]*role="grid"[^>]*aria-label="maio 2026"|aria-label="maio 2026"[^>]*role="grid"/)
    const page = await open()
    const text = (id) => page.textContent(id)
    const focused = (wanted) => page.waitForFunction((wanted) => (document.activeElement.dataset.date ?? document.activeElement.id) === wanted, wanted, { timeout: 5000 })

    // The palette: the field keeps the focus, and says which item is chosen.
    await page.click('#busca')
    const field = page.getByRole('combobox', { name: '' }).and(page.locator('.busca'))
    await field.waitFor()
    assert.equal(await page.getByRole('dialog', { name: 'Comandos' }).count(), 1)
    const chosen = () => field.evaluate((el) => [document.activeElement === el, el.getAttribute('aria-expanded'), document.getElementById(el.getAttribute('aria-activedescendant'))?.textContent])
    assert.deepEqual(await chosen(), [true, 'true', 'Agenda'])
    assert.deepEqual(await page.getByRole('option').evaluateAll((all) => all.map((el) => [el.textContent, el.ariaSelected, el.ariaDisabled])), [['Agenda', 'true', 'false'], ['Pagamentos', 'false', 'false'], ['Arquivo', 'false', 'true'], ['Sair', 'false', 'false']])
    assert.deepEqual(await page.getByRole('group').evaluateAll((all) => all.map((el) => document.getElementById(el.getAttribute('aria-labelledby')).textContent)), ['Páginas', 'Conta'])
    // The disabled one is jumped.
    await page.keyboard.press('ArrowDown')
    await page.keyboard.press('ArrowDown')
    assert.equal((await chosen())[2], 'Sair')
    await field.fill('fatu')
    await page.waitForFunction(() => document.querySelectorAll('[cmdk-item]').length === 1)
    assert.equal((await chosen())[2], 'Pagamentos')
    await field.fill('zzz')
    await page.getByText('Nada encontrado').waitFor()
    await field.fill('fatu')
    await page.waitForFunction(() => document.querySelector('[cmdk-item]')?.textContent === 'Pagamentos')
    await page.keyboard.press('Enter')
    await field.waitFor({ state: 'detached' })
    assert.equal(await text('#feito'), 'Pagamentos')
    await focused('busca')

    // The drawer: it opens over the page, Esc and a pull close it, and the focus goes back.
    const drawer = page.getByRole('dialog', { name: 'Meta do dia' })
    const still = () => page.waitForFunction(() => Math.round(document.querySelector('.gaveta')?.getBoundingClientRect().top) === 600)
    await page.click('#gaveta')
    await still()
    assert.equal(await drawer.evaluate((el) => document.getElementById(el.getAttribute('aria-describedby')).textContent), 'Quantos passos?')
    assert.equal(await page.getByRole('button', { name: 'Buscar' }).count(), 0)
    for (const key of ['Tab', 'Tab', 'Shift+Tab']) await page.keyboard.press(key)
    assert.ok(await drawer.evaluate((el) => el.contains(document.activeElement)))
    await page.keyboard.press('Escape')
    await drawer.waitFor({ state: 'detached' })
    await focused('gaveta')
    const pull = async (distance) => {
      await page.click('#gaveta')
      await still()
      await page.mouse.move(400, 700)
      await page.mouse.down()
      for (let i = 1; i <= 6; i++) {
        await page.mouse.move(400, 700 + (distance * i) / 6)
        await page.waitForTimeout(60)
      }
      await page.mouse.up()
    }
    await pull(40)
    await still()
    await page.getByRole('button', { name: 'Pronto' }).click()
    await drawer.waitFor({ state: 'detached' })
    await pull(180)
    await drawer.waitFor({ state: 'detached' })

    // The code: one field for the six boxes, which takes only what the pattern says.
    const code = page.getByRole('textbox', { name: 'Código' })
    assert.deepEqual(await code.evaluate((el) => [el.autocomplete, el.inputMode, el.maxLength]), ['one-time-code', 'numeric', 6])
    await code.click()
    await page.keyboard.type('12x3')
    const slots = (wanted) => page.waitForFunction((wanted) => [...document.querySelectorAll('[data-slot=input-otp-slot]')].map((el) => el.textContent + (el.dataset.active === 'true' ? '|' : '')).join() === wanted, wanted, { timeout: 5000 })
    await slots('1,2,3,|,,')
    await page.keyboard.press('ArrowLeft')
    await slots('1,2,3|,,,')
    await page.keyboard.type('9456')
    await slots('1,2,9,4,5,6|')
    await page.waitForFunction(() => document.querySelector('#fim').textContent === '129456', undefined, { timeout: 5000 })

    // The calendar with the keyboard: only one day is in the way of Tab.
    const one = page.locator('#um')
    assert.equal(await text('#fuso'), '2026-01-15T00:00:00.000+09:00 -180')
    assert.equal(await one.evaluate((el) => [...el.querySelectorAll('.dia')].filter((day) => day.tabIndex === 0).map((day) => day.dataset.date).join()), '2026-05-12')
    const day = (date) => one.locator(`[data-date="${date}"]`)
    assert.equal(await day('2026-05-12').getAttribute('aria-label'), 'terça-feira, 12 de maio de 2026, selecionado')
    assert.equal(await day('2026-05-20').getAttribute('aria-label'), 'Hoje, quarta-feira, 20 de maio de 2026')
    assert.deepEqual(await one.locator('td[aria-selected=true]').evaluateAll((all) => all.map((el) => [el.dataset.day, getComputedStyle(el).fontWeight])), [['2026-05-12', '700']])
    assert.ok(await day('2026-05-17').isDisabled())
    await day('2026-05-12').focus()
    for (const [key, date] of [['ArrowRight', '2026-05-13'], ['ArrowDown', '2026-05-20'], ['End', '2026-05-23'], ['ArrowRight', '2026-05-25'], ['PageDown', '2026-06-25'], ['Shift+PageDown', '2027-06-25'], ['Shift+PageUp', '2026-06-25'], ['ArrowUp', '2026-06-18']]) {
      await page.keyboard.press(key)
      await focused(date)
    }
    await page.keyboard.press('Enter')
    assert.equal(await text('#dia'), '2026-06-18')
    // The month that came is read aloud, and the lists change it too.
    assert.equal(await one.getByRole('status').textContent(), 'junho 2026')
    await one.getByRole('combobox', { name: 'Escolha o ano' }).selectOption('2025')
    await one.getByRole('combobox', { name: 'Escolha o mês' }).selectOption('0')
    await page.waitForFunction(() => document.querySelector('#um [role=status]').textContent === 'janeiro 2025')
    assert.equal(await one.getByRole('button', { name: 'Ir para o mês anterior' }).getAttribute('aria-disabled'), 'true')

    // A range that goes from one month to the other.
    const two = page.locator('#dois')
    assert.deepEqual(await two.getByRole('grid').evaluateAll((all) => all.map((el) => [el.ariaLabel, el.ariaMultiSelectable])), [['maio 2026', 'true'], ['junho 2026', 'true']])
    await two.locator('td:not([data-outside]) [data-date="2026-05-30"]').click()
    await two.locator('td:not([data-outside]) [data-date="2026-06-02"]').click()
    assert.equal(await text('#viagem'), '2026-05-30/2026-06-02')
    assert.deepEqual(await two.locator('td:not([data-outside]) .dia').evaluateAll((all) => all.filter((el) => ['rangeStart', 'rangeMiddle', 'rangeEnd'].some((name) => el.dataset[name] === 'true')).map((el) => el.dataset.date)), ['2026-05-30', '2026-05-31', '2026-06-01', '2026-06-02'])
    await two.getByRole('button', { name: 'Ir para o próximo mês' }).click()
    await two.getByRole('grid', { name: 'julho 2026' }).waitFor()

    // Without a choice, the days are text, and today says it.
    assert.deepEqual(await page.locator('#tres td').nth(24).evaluate((el) => [el.ariaLabel, el.children.length, getComputedStyle(el).width, getComputedStyle(el).color]), ['Today, Wednesday, May 20th, 2026', 0, '44px', 'rgb(0, 0, 255)'])

    // The names that a screen reader needs.
    const nameless = await page.evaluate(() => [...document.querySelectorAll('button, input, select')].filter((el) => !(el.ariaLabel || el.textContent.trim() || el.labels?.length)).map((el) => el.outerHTML.slice(0, 120)))
    assert.deepEqual(nameless, [])

    // A finger pulls the drawer, and the page behind stays.
    const phone = await open({ hasTouch: true, isMobile: true, viewport: { width: 390, height: 800 } })
    await phone.tap('#gaveta')
    await phone.waitForFunction(() => Math.round(document.querySelector('.gaveta')?.getBoundingClientRect().top) === 500)
    const finger = await phone.context().newCDPSession(phone).catch(() => undefined)
    if (finger) {
      const touch = (type, y) => finger.send('Input.dispatchTouchEvent', { type, touchPoints: type === 'touchEnd' ? [] : [{ x: 200, y }] })
      await touch('touchStart', 560)
      for (let y = 580; y <= 760; y += 20) {
        await touch('touchMove', y)
        await phone.waitForTimeout(20)
      }
      await touch('touchEnd')
      await phone.waitForSelector('.gaveta', { state: 'detached' })
    }
    assert.deepEqual(errors, [])
  })
} finally {
  await browser.close()
  await remove()
}
console.log('The panels of cmdk, vaul, input-otp and react-day-picker passed')
