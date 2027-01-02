// The parts of Radix UI, which shadcn/ui is made of: the conversion of the imports, and how they behave in the browser.
import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { mkdir, readFile, readdir, rm, writeFile } from 'node:fs/promises'
import { dirname, join } from 'node:path'
import axe from 'axe-core'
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
const left = new Map([['a.tsx', "import { createTabsScope, Tabs } from '@radix-ui/react-tabs'"], ['b.tsx', "import * as T from '@radix-ui/react-tabs'\nconst a = T.Root"], ['c.tsx', "import * as T from '@radix-ui/react-tabs'\nconst { Root, ...others } = T"]])
assert.deepEqual([[...ownPackages(left)], [...left.values()].some((text) => text.includes('tessurix'))], [[], false])

// What opens over the page changes all together: Esc in a Drawer of the original would also close an own Dialog.
const dialog = "import { Dialog } from '@radix-ui/react-dialog'\nimport { Slot } from '@radix-ui/react-slot'"
const changed = (other) => [...ownPackages(new Map([['a.tsx', dialog], ['b.tsx', other]]))].sort()
const slot = '@radix-ui/react-slot'
for (const slug of ['popover', 'select', 'dropdown-menu', 'toast']) assert.deepEqual(changed(`import * as P from '@radix-ui/react-${slug}'\nexport const A = P.Root`), ['@radix-ui/react-dialog', '@radix-ui/react-' + slug, slot].sort())
assert.deepEqual(changed("import { Drawer } from 'vaul'"), ['@radix-ui/react-dialog', slot, 'vaul'])
assert.deepEqual(changed("import { Tabs, Select } from 'radix-ui'"), ['@radix-ui/react-dialog', slot, 'radix-ui'])
for (const other of ["import * as L from '@radix-ui/react-dismissable-layer'", "import { Drawer, novidade } from 'vaul'", "import { createSelectScope } from '@radix-ui/react-select'", "import { Tabs, unstable_OneTimePasswordField } from 'radix-ui'"]) assert.deepEqual(changed(other), [slot], other)

const packages = ['radix-ui', 'clsx', 'class-variance-authority', ...['slot', 'label', 'avatar', 'switch', 'checkbox', 'radio-group', 'accordion', 'progress', 'toggle-group', 'direction', 'dialog', 'alert-dialog', 'popover', 'tooltip', 'hover-card', 'dropdown-menu', 'context-menu', 'menubar', 'select', 'scroll-area', 'slider', 'toast', 'navigation-menu', 'form'].map((slug) => '@radix-ui/react-' + slug)]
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
  'components/ui/camadas.tsx': `"use client"
import * as React from "react"
import * as DialogPrimitive from "@radix-ui/react-dialog"
import * as AlertDialogPrimitive from "@radix-ui/react-alert-dialog"
import * as PopoverPrimitive from "@radix-ui/react-popover"
import * as TooltipPrimitive from "@radix-ui/react-tooltip"
import * as HoverCardPrimitive from "@radix-ui/react-hover-card"
import { cn } from "@/lib/utils"
const Dialog = DialogPrimitive.Root
const DialogTrigger = DialogPrimitive.Trigger
${forwarded('DialogPrimitive', 'Overlay', 'DialogOverlay')}
const DialogContent = React.forwardRef<React.ElementRef<typeof DialogPrimitive.Content>, React.ComponentPropsWithoutRef<typeof DialogPrimitive.Content>>(({ className, children, ...props }, ref) => <DialogPrimitive.Portal><DialogOverlay /><DialogPrimitive.Content ref={ref} className={cn("janela", className)} {...props}>{children}<DialogPrimitive.Close>Fechar</DialogPrimitive.Close></DialogPrimitive.Content></DialogPrimitive.Portal>)
${forwarded('DialogPrimitive', 'Title', 'DialogTitle')}
${forwarded('DialogPrimitive', 'Description', 'DialogDescription')}
function AlertDialog(props: React.ComponentProps<typeof AlertDialogPrimitive.Root>) { return <AlertDialogPrimitive.Root data-slot="alert-dialog" {...props} /> }
const AlertDialogTrigger = AlertDialogPrimitive.Trigger
const AlertDialogContent = (props: React.ComponentProps<typeof AlertDialogPrimitive.Content>) => <AlertDialogPrimitive.Portal><AlertDialogPrimitive.Overlay className="DialogOverlay" /><AlertDialogPrimitive.Content className="janela" {...props} /></AlertDialogPrimitive.Portal>
const { Title: AlertDialogTitle, Description: AlertDialogDescription, Action: AlertDialogAction, Cancel: AlertDialogCancel } = AlertDialogPrimitive
const Popover = PopoverPrimitive.Root
const PopoverTrigger = PopoverPrimitive.Trigger
const PopoverContent = React.forwardRef<React.ElementRef<typeof PopoverPrimitive.Content>, React.ComponentPropsWithoutRef<typeof PopoverPrimitive.Content>>(({ className, align = "center", sideOffset = 4, ...props }, ref) => <PopoverPrimitive.Portal><PopoverPrimitive.Content ref={ref} align={align} sideOffset={sideOffset} className={cn("solta", className)} {...props} /></PopoverPrimitive.Portal>)
const Tooltip = ({ dica, children, ...props }: React.ComponentProps<typeof TooltipPrimitive.Root> & { dica: string }) => <TooltipPrimitive.Provider delayDuration={0}><TooltipPrimitive.Root {...props}><TooltipPrimitive.Trigger asChild>{children}</TooltipPrimitive.Trigger><TooltipPrimitive.Portal><TooltipPrimitive.Content sideOffset={4} className="dica">{dica}<TooltipPrimitive.Arrow /></TooltipPrimitive.Content></TooltipPrimitive.Portal></TooltipPrimitive.Root></TooltipPrimitive.Provider>
const HoverCard = HoverCardPrimitive.Root
const HoverCardTrigger = HoverCardPrimitive.Trigger
${forwarded('HoverCardPrimitive', 'Content', 'HoverCardContent')}
export { Dialog, DialogTrigger, DialogOverlay, DialogContent, DialogTitle, DialogDescription, AlertDialog, AlertDialogTrigger, AlertDialogContent, AlertDialogTitle, AlertDialogDescription, AlertDialogAction, AlertDialogCancel, Popover, PopoverTrigger, PopoverContent, Tooltip, HoverCard, HoverCardTrigger, HoverCardContent }`,
  'components/janelas.tsx': `"use client"
import { useState } from "react"
import * as DialogRaw from "@radix-ui/react-dialog"
import * as DropdownMenuRaw from "@radix-ui/react-dropdown-menu"
import * as PopoverRaw from "@radix-ui/react-popover"
import { Button } from "@/components/ui/button"
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogTitle, AlertDialogTrigger, Dialog, DialogContent, DialogDescription, DialogTitle, DialogTrigger, HoverCard, HoverCardContent, HoverCardTrigger, Popover, PopoverContent, PopoverTrigger, Tooltip } from "@/components/ui/camadas"
export function Janelas() {
  const [apagado, apaga] = useState("nada")
  return <div style={{ height: 2000 }}>
    <Dialog modal open={false}><DialogRaw.Portal forceMount><DialogRaw.Overlay forceMount hidden data-testid="closed-dialog-overlay" /></DialogRaw.Portal></Dialog>
    <Popover modal open={false}><PopoverRaw.Portal forceMount><PopoverRaw.Content forceMount hidden aria-label="FechadoPopover">FechadoPopover</PopoverRaw.Content></PopoverRaw.Portal></Popover>
    <DropdownMenuRaw.Root modal open={false}><DropdownMenuRaw.Portal forceMount><DropdownMenuRaw.Content forceMount hidden aria-label="FechadoMenu">FechadoMenu</DropdownMenuRaw.Content></DropdownMenuRaw.Portal></DropdownMenuRaw.Root>
    <Dialog><DialogTrigger asChild><Button>Editar</Button></DialogTrigger><DialogContent><DialogTitle>Perfil</DialogTitle><DialogDescription>Mude o nome.</DialogDescription><input aria-label="Nome" />
      <Popover><PopoverTrigger>Cor</PopoverTrigger><PopoverContent aria-label="Cores"><button>Azul</button></PopoverContent></Popover>
    </DialogContent></Dialog>
    <AlertDialog><AlertDialogTrigger>Apagar</AlertDialogTrigger><AlertDialogContent><AlertDialogTitle>Apagar tudo?</AlertDialogTitle><AlertDialogDescription>Nao tem volta.</AlertDialogDescription><AlertDialogAction onClick={() => apaga("tudo")}>Sim</AlertDialogAction><AlertDialogCancel>Nao</AlertDialogCancel></AlertDialogContent></AlertDialog>
    <output>{apagado}</output>
    <Tooltip dica="Salva agora"><button>Salvar</button></Tooltip>
    <HoverCard openDelay={0} closeDelay={0}><HoverCardTrigger href="#ana">Ana</HoverCardTrigger><HoverCardContent>Ana, desde 2020</HoverCardContent></HoverCard>
    <Popover><PopoverTrigger id="canto" style={{ position: "fixed", right: 0, bottom: 0 }}>Canto</PopoverTrigger><PopoverContent>No canto</PopoverContent></Popover>
  </div>
}`,
  'components/ui/menus.tsx': `"use client"
import * as React from "react"
import * as DropdownMenuPrimitive from "@radix-ui/react-dropdown-menu"
import * as ContextMenuPrimitive from "@radix-ui/react-context-menu"
import * as MenubarPrimitive from "@radix-ui/react-menubar"
import * as NavigationMenuPrimitive from "@radix-ui/react-navigation-menu"
import { cn } from "@/lib/utils"
const DropdownMenu = DropdownMenuPrimitive.Root
const DropdownMenuTrigger = DropdownMenuPrimitive.Trigger
const DropdownMenuContent = React.forwardRef<React.ElementRef<typeof DropdownMenuPrimitive.Content>, React.ComponentPropsWithoutRef<typeof DropdownMenuPrimitive.Content>>(({ className, sideOffset = 4, ...props }, ref) => <DropdownMenuPrimitive.Portal><DropdownMenuPrimitive.Content ref={ref} sideOffset={sideOffset} className={cn("menu", className)} {...props} /></DropdownMenuPrimitive.Portal>)
const DropdownMenuItem = React.forwardRef<React.ElementRef<typeof DropdownMenuPrimitive.Item>, React.ComponentPropsWithoutRef<typeof DropdownMenuPrimitive.Item> & { inset?: boolean }>(({ className, inset, ...props }, ref) => <DropdownMenuPrimitive.Item ref={ref} className={cn("item", inset && "recuo", className)} {...props} />)
const DropdownMenuCheckboxItem = React.forwardRef<React.ElementRef<typeof DropdownMenuPrimitive.CheckboxItem>, React.ComponentPropsWithoutRef<typeof DropdownMenuPrimitive.CheckboxItem>>(({ children, checked, ...props }, ref) => <DropdownMenuPrimitive.CheckboxItem ref={ref} checked={checked} {...props}><DropdownMenuPrimitive.ItemIndicator>+</DropdownMenuPrimitive.ItemIndicator>{children}</DropdownMenuPrimitive.CheckboxItem>)
${forwarded('DropdownMenuPrimitive', 'SubContent', 'DropdownMenuSubContent')}
const { Sub: DropdownMenuSub, SubTrigger: DropdownMenuSubTrigger, Label: DropdownMenuLabel, Separator: DropdownMenuSeparator, RadioGroup: DropdownMenuRadioGroup, RadioItem: DropdownMenuRadioItem } = DropdownMenuPrimitive
const ContextMenu = ContextMenuPrimitive.Root
const ContextMenuTrigger = ContextMenuPrimitive.Trigger
const ContextMenuContent = (props: React.ComponentProps<typeof ContextMenuPrimitive.Content>) => <ContextMenuPrimitive.Portal><ContextMenuPrimitive.Content className="menu" {...props} /></ContextMenuPrimitive.Portal>
const ContextMenuItem = ContextMenuPrimitive.Item
${forwarded('MenubarPrimitive', 'Root', 'Menubar')}
const MenubarMenu = ({ ...props }: React.ComponentProps<typeof MenubarPrimitive.Menu>) => <MenubarPrimitive.Menu {...props} />
const MenubarTrigger = MenubarPrimitive.Trigger
const MenubarContent = ({ align = "start", ...props }: React.ComponentProps<typeof MenubarPrimitive.Content>) => <MenubarPrimitive.Portal><MenubarPrimitive.Content className="menu" align={align} {...props} /></MenubarPrimitive.Portal>
const MenubarItem = MenubarPrimitive.Item
const NavigationMenu = React.forwardRef<React.ElementRef<typeof NavigationMenuPrimitive.Root>, React.ComponentPropsWithoutRef<typeof NavigationMenuPrimitive.Root>>(({ children, ...props }, ref) => <NavigationMenuPrimitive.Root ref={ref} {...props}>{children}<div><NavigationMenuPrimitive.Viewport className="vista" /></div></NavigationMenuPrimitive.Root>)
const { List: NavigationMenuList, Item: NavigationMenuItem, Trigger: NavigationMenuTrigger, Content: NavigationMenuContent, Link: NavigationMenuLink } = NavigationMenuPrimitive
export { DropdownMenu, DropdownMenuTrigger, DropdownMenuContent, DropdownMenuItem, DropdownMenuCheckboxItem, DropdownMenuSub, DropdownMenuSubTrigger, DropdownMenuSubContent, DropdownMenuLabel, DropdownMenuSeparator, DropdownMenuRadioGroup, DropdownMenuRadioItem, ContextMenu, ContextMenuTrigger, ContextMenuContent, ContextMenuItem, Menubar, MenubarMenu, MenubarTrigger, MenubarContent, MenubarItem, NavigationMenu, NavigationMenuList, NavigationMenuItem, NavigationMenuTrigger, NavigationMenuContent, NavigationMenuLink }`,
  'components/ui/controles.tsx': `"use client"
import * as React from "react"
import * as SelectPrimitive from "@radix-ui/react-select"
import * as SliderPrimitive from "@radix-ui/react-slider"
import * as ScrollAreaPrimitive from "@radix-ui/react-scroll-area"
import * as ToastPrimitives from "@radix-ui/react-toast"
import * as FormPrimitive from "@radix-ui/react-form"
import { Toolbar } from "radix-ui"
import { cn } from "@/lib/utils"
const Select = SelectPrimitive.Root
const SelectValue = SelectPrimitive.Value
const SelectTrigger = React.forwardRef<React.ElementRef<typeof SelectPrimitive.Trigger>, React.ComponentPropsWithoutRef<typeof SelectPrimitive.Trigger>>(({ className, children, ...props }, ref) => <SelectPrimitive.Trigger ref={ref} className={cn("campo", className)} {...props}>{children}<SelectPrimitive.Icon asChild><i>v</i></SelectPrimitive.Icon></SelectPrimitive.Trigger>)
const SelectContent = React.forwardRef<React.ElementRef<typeof SelectPrimitive.Content>, React.ComponentPropsWithoutRef<typeof SelectPrimitive.Content>>(({ className, children, position = "popper", ...props }, ref) => <SelectPrimitive.Portal><SelectPrimitive.Content ref={ref} className={cn("lista-aberta", className)} position={position} {...props}><SelectPrimitive.ScrollUpButton>cima</SelectPrimitive.ScrollUpButton><SelectPrimitive.Viewport>{children}</SelectPrimitive.Viewport><SelectPrimitive.ScrollDownButton>baixo</SelectPrimitive.ScrollDownButton></SelectPrimitive.Content></SelectPrimitive.Portal>)
const SelectItem = React.forwardRef<React.ElementRef<typeof SelectPrimitive.Item>, React.ComponentPropsWithoutRef<typeof SelectPrimitive.Item>>(({ children, ...props }, ref) => <SelectPrimitive.Item ref={ref} className="item" {...props}><SelectPrimitive.ItemIndicator>*</SelectPrimitive.ItemIndicator><SelectPrimitive.ItemText>{children}</SelectPrimitive.ItemText></SelectPrimitive.Item>)
const { Group: SelectGroup, Label: SelectLabel, Separator: SelectSeparator } = SelectPrimitive
function Slider({ defaultValue, name, ...props }: React.ComponentProps<typeof SliderPrimitive.Root>) { return <SliderPrimitive.Root className="regua" defaultValue={defaultValue} name={name} {...props}><SliderPrimitive.Track className="trilho"><SliderPrimitive.Range className="cheia" /></SliderPrimitive.Track>{(defaultValue ?? [0]).map((_, i) => <SliderPrimitive.Thumb key={i} className="pino" aria-label={"Preco " + (i + 1)} />)}</SliderPrimitive.Root> }
const ScrollArea = React.forwardRef<React.ElementRef<typeof ScrollAreaPrimitive.Root>, React.ComponentPropsWithoutRef<typeof ScrollAreaPrimitive.Root>>(({ children, ...props }, ref) => <ScrollAreaPrimitive.Root ref={ref} className="rolagem" {...props}><ScrollAreaPrimitive.Viewport className="dentro-rolagem">{children}</ScrollAreaPrimitive.Viewport><ScrollAreaPrimitive.ScrollAreaScrollbar orientation="vertical" className="barra"><ScrollAreaPrimitive.ScrollAreaThumb className="polegar" /></ScrollAreaPrimitive.ScrollAreaScrollbar><ScrollAreaPrimitive.Corner /></ScrollAreaPrimitive.Root>)
const ToastProvider = ToastPrimitives.Provider
${forwarded('ToastPrimitives', 'Viewport', 'ToastViewport')}
${forwarded('ToastPrimitives', 'Root', 'Toast')}
const { Title: ToastTitle, Description: ToastDescription, Action: ToastAction, Close: ToastClose } = ToastPrimitives
const { Root: Form, Field: FormField, Label: FormLabel, Control: FormControl, Message: FormMessage, Submit: FormSubmit } = FormPrimitive
export type ToastProps = React.ComponentPropsWithoutRef<typeof Toast>
export type ToastActionElement = React.ReactElement<typeof ToastAction>
export { Select, SelectValue, SelectTrigger, SelectContent, SelectItem, SelectGroup, SelectLabel, SelectSeparator, Slider, ScrollArea, ToastProvider, ToastViewport, Toast, ToastTitle, ToastDescription, ToastAction, ToastClose, Form, FormField, FormLabel, FormControl, FormMessage, FormSubmit, Toolbar }`,
  'components/menus.tsx': `"use client"
import { useState } from "react"
import { Dialog, DialogContent, DialogDescription, DialogTitle, DialogTrigger } from "@/components/ui/camadas"
import { ContextMenu, ContextMenuContent, ContextMenuItem, ContextMenuTrigger, DropdownMenu, DropdownMenuCheckboxItem, DropdownMenuContent, DropdownMenuItem, DropdownMenuLabel, DropdownMenuRadioGroup, DropdownMenuRadioItem, DropdownMenuSeparator, DropdownMenuSub, DropdownMenuSubContent, DropdownMenuSubTrigger, DropdownMenuTrigger, Menubar, MenubarContent, MenubarItem, MenubarMenu, MenubarTrigger, NavigationMenu, NavigationMenuContent, NavigationMenuItem, NavigationMenuLink, NavigationMenuList, NavigationMenuTrigger } from "@/components/ui/menus"
import { Form, FormControl, FormField, FormLabel, FormMessage, FormSubmit, ScrollArea, Select, SelectContent, SelectGroup, SelectItem, SelectLabel, SelectSeparator, SelectTrigger, SelectValue, Slider, Toast, ToastAction, ToastClose, ToastDescription, ToastProvider, ToastTitle, ToastViewport, Toolbar } from "@/components/ui/controles"
export function Menus() {
  const [feito, faz] = useState("nada")
  const [grade, mudaGrade] = useState(false)
  const [tema, mudaTema] = useState("claro")
  const [aviso, avisa] = useState(false)
  return <ToastProvider duration={60000}>
    <DropdownMenu><DropdownMenuTrigger>Conta</DropdownMenuTrigger><DropdownMenuContent>
      <DropdownMenuLabel>Ana</DropdownMenuLabel><DropdownMenuSeparator />
      <DropdownMenuItem onSelect={() => faz("perfil")}>Perfil</DropdownMenuItem><DropdownMenuItem disabled>Cobranca</DropdownMenuItem>
      <DropdownMenuCheckboxItem checked={grade} onCheckedChange={mudaGrade}>Grade</DropdownMenuCheckboxItem>
      <DropdownMenuRadioGroup value={tema} onValueChange={mudaTema}><DropdownMenuRadioItem value="claro">Claro</DropdownMenuRadioItem><DropdownMenuRadioItem value="escuro">Escuro</DropdownMenuRadioItem></DropdownMenuRadioGroup>
      <DropdownMenuSub><DropdownMenuSubTrigger>Convidar</DropdownMenuSubTrigger><DropdownMenuSubContent><DropdownMenuItem onSelect={() => faz("email")}>Por email</DropdownMenuItem></DropdownMenuSubContent></DropdownMenuSub>
    </DropdownMenuContent></DropdownMenu>
    <output>{feito}</output>
    <ContextMenu><ContextMenuTrigger className="solta">Area</ContextMenuTrigger><ContextMenuContent><ContextMenuItem onSelect={() => faz("copia")}>Copiar</ContextMenuItem></ContextMenuContent></ContextMenu>
    <Menubar aria-label="Barra"><MenubarMenu><MenubarTrigger>Arquivo</MenubarTrigger><MenubarContent><MenubarItem>Novo</MenubarItem></MenubarContent></MenubarMenu><MenubarMenu><MenubarTrigger>Exibir</MenubarTrigger><MenubarContent><MenubarItem>Zoom</MenubarItem></MenubarContent></MenubarMenu></Menubar>
    <NavigationMenu aria-label="Site"><NavigationMenuList><NavigationMenuItem><NavigationMenuTrigger>Produtos</NavigationMenuTrigger><NavigationMenuContent><NavigationMenuLink href="#mesa">Mesas</NavigationMenuLink></NavigationMenuContent></NavigationMenuItem><NavigationMenuItem><NavigationMenuLink href="#sobre" active>Sobre</NavigationMenuLink></NavigationMenuItem></NavigationMenuList></NavigationMenu>
    <form id="dados" onSubmit={(e) => { e.preventDefault(); faz(new URLSearchParams(new FormData(e.currentTarget) as never).toString()) }}>
      <Select name="fruta" defaultValue="uva"><SelectTrigger aria-label="Fruta"><SelectValue placeholder="Escolha" /></SelectTrigger><SelectContent><SelectGroup><SelectLabel>Doces</SelectLabel><SelectItem value="uva">Uva</SelectItem><SelectItem value="manga">Manga</SelectItem></SelectGroup><SelectSeparator /><SelectItem value="caju" disabled>Caju</SelectItem><SelectItem value="limao">Limao</SelectItem></SelectContent></Select>
      <Slider name="preco" defaultValue={[20, 80]} step={10} minStepsBetweenThumbs={1} /><button>Mandar</button>
    </form>
    <Dialog><DialogTrigger>Filtro</DialogTrigger><DialogContent><DialogTitle>Filtro</DialogTitle><DialogDescription>Escolha um.</DialogDescription><Select><SelectTrigger aria-label="Cidade"><SelectValue placeholder="Cidade" /></SelectTrigger><SelectContent position="item-aligned"><SelectItem value="a">Recife</SelectItem><SelectItem value="b">Natal</SelectItem></SelectContent></Select></DialogContent></Dialog>
    <Form aria-label="Cadastro" onSubmit={(e) => { e.preventDefault(); faz("cadastro") }}><FormField name="email"><FormLabel>Email</FormLabel><FormControl asChild><input type="email" required /></FormControl><FormMessage match="valueMissing">Falta o email</FormMessage><FormMessage match={(valor) => valor.endsWith("@x.test")}>Outro dominio</FormMessage></FormField><FormSubmit>Cadastrar</FormSubmit></Form>
    <Toolbar.Root aria-label="Texto"><Toolbar.Button>Desfazer</Toolbar.Button><Toolbar.ToggleGroup type="multiple" aria-label="Estilo"><Toolbar.ToggleItem value="n">Negrito</Toolbar.ToggleItem></Toolbar.ToggleGroup><Toolbar.Link href="#ajuda">Ajuda</Toolbar.Link></Toolbar.Root>
    <ScrollArea type="always"><div style={{ height: 1000 }}>Longo</div></ScrollArea>
    <button onClick={() => avisa(true)}>Avisar</button>
    <Toast open={aviso} onOpenChange={avisa}><ToastTitle>Salvo</ToastTitle><ToastDescription>Tudo certo</ToastDescription><ToastAction altText="Desfazer agora" onClick={() => faz("desfeito")}>Voltar</ToastAction><ToastClose aria-label="Fechar aviso">x</ToastClose></Toast><ToastViewport />
  </ToastProvider>
}`,
  'app/menus/page.tsx': 'import { Menus } from "@/components/menus"\nexport default function Pagina() { return <main><Menus /></main> }',
  'app/camadas/page.tsx': 'import { Janelas } from "@/components/janelas"\nexport default function Camadas() { return <main><Janelas /></main> }',
  'app/layout.tsx': `import "./globals.css"
export const metadata = { title: "Painel" }
export default function Root({ children }: { children: React.ReactNode }) { return <html lang="pt-BR"><body>{children}</body></html> }`,
  'app/globals.css': 'button,a{display:inline-block;min-width:24px;min-height:24px}.DialogOverlay{position:fixed;inset:0}.janela{position:fixed;top:100px;left:100px;width:300px;background:#fff}.janela[data-state=closed]{animation:some .2s}@keyframes some{to{opacity:0}}.solta{display:block;width:200px;height:80px}.menu,.lista-aberta{width:150px;background:#fff}.regua{position:relative;display:block;width:200px;height:20px}.trilho{position:relative;display:block;height:4px}.cheia{position:absolute;height:100%}.pino{display:block;width:24px;height:24px}.rolagem{width:200px;height:100px}.dentro-rolagem{height:100%}.barra{width:10px}.dica{height:20px}.dentro{height:40px}.sanfona{overflow:hidden}.sanfona[data-state=open]{animation:abre .2s linear}.sanfona[data-state=closed]{animation:fecha .2s linear}@keyframes abre{from{height:0}to{height:var(--radix-accordion-content-height)}}@keyframes fecha{from{height:var(--radix-accordion-content-height)}to{height:0}}',
  'app/page.tsx': `import Link from "next/link"
import { Button } from "@/components/ui/button"
import { Tela } from "@/components/tela"
export default function Home() { return <main><Button asChild variant="link" className="x"><Link href="/outra">Outra</Link></Button><Tela /></main> }`,
  'app/outra/page.tsx': 'export default function Outra() { return <h1>Outra</h1> }',
  'public/foto.svg': '<svg xmlns="http://www.w3.org/2000/svg" width="4" height="4"/>',
}
async function checkAxe(page, label) {
  await page.evaluate(axe.source)
  const violations = await page.evaluate(async () =>
    (
      await window.axe.run(document, {
        runOnly: { type: 'tag', values: ['wcag2a', 'wcag2aa', 'wcag21aa', 'wcag22aa'] },
      })
    ).violations.map((v) => ({ id: v.id, impact: v.impact, nodes: v.nodes.length, target: v.nodes[0]?.target, summary: v.nodes[0]?.failureSummary?.slice(0, 140) })),
  )
  assert.deepEqual(violations, [], label + ': ' + JSON.stringify(violations))
}
/** What opens over the page: who has the focus, what the screen reader sees and where each one is. */
async function layers(address, log) {
  const errors = []
  const page = await browser.newPage({ viewport: { width: 800, height: 600 } })
  page.on('pageerror', (error) => errors.push(String(error)))
  page.on('console', (message) => !/favicon/.test(message.location().url) && errors.push(message.text()))
  await page.goto(address + '/camadas')
  await page.waitForFunction(() => performance.getEntriesByName('tessurix:boot').length)
  const button = (name) => page.getByRole('button', { name })
  const at = (name) => page.waitForFunction((name) => (document.activeElement?.getAttribute('aria-label') ?? document.activeElement?.textContent) === name, name)
  const press = (key) => page.keyboard.press(key)
  const main = page.locator('main')

  await page.waitForFunction(() => Object.keys(document.querySelector('main button')).some((key) => key.startsWith('__react')))
  // Closed forceMount modals must not lock scroll, block pointer events, hide siblings, or insert focus guards.
  assert.deepEqual(await page.evaluate(() => [document.body.style.pointerEvents, document.body.hasAttribute('data-scroll-locked'), getComputedStyle(document.body).overflow, document.querySelectorAll('[aria-hidden="true"],[data-radix-focus-guard]').length]), ['', false, 'visible', 0])
  assert.equal(await page.locator('[data-testid="closed-dialog-overlay"]').count(), 1)
  await checkAxe(page, 'camadas-idle')
  await button('Editar').click()
  await at('Nome')
  const dialog = page.getByRole('dialog', { name: 'Perfil' })
  assert.match(await dialog.ariaSnapshot(), /heading "Perfil" \[level=2\]\n.*paragraph: Mude o nome\.\n.*textbox "Nome"\n.*button "Cor"\n.*button "Fechar"/)
  assert.equal(await dialog.evaluate((el) => document.getElementById(el.getAttribute('aria-describedby')).textContent), 'Mude o nome.')
  await checkAxe(page, 'camadas-dialog')
  // The page behind: out of the screen reader, of the mouse and of the scroll.
  assert.equal(await main.evaluate((el) => el.closest('[aria-hidden=true]') !== null), true)
  assert.equal(await page.getByRole('button', { name: 'Apagar' }).count(), 0)
  await page.mouse.move(700, 500)
  await page.mouse.wheel(0, 300)
  await page.waitForTimeout(100)
  assert.equal(await page.evaluate(() => scrollY), 0)
  // Tab goes around the dialog.
  for (const name of ['Cor', 'Fechar', 'Nome']) {
    await press('Tab')
    await at(name)
  }
  await press('Shift+Tab')
  await at('Fechar')
  // One layer at a time.
  await button('Cor').click()
  await at('Azul')
  await press('Escape')
  await at('Cor')
  assert.equal(await dialog.count(), 1)
  // It waits for the animation of the CSS, and only then the focus goes back.
  await press('Escape')
  assert.equal(await page.locator('.janela').getAttribute('data-state'), 'closed')
  await at('Editar')
  assert.equal(await page.locator('.janela').count(), 0)
  assert.deepEqual(await page.evaluate(() => [document.body.style.pointerEvents, getComputedStyle(document.body).overflow, document.querySelectorAll('[aria-hidden],[data-radix-focus-guard]').length]), ['', 'visible', 0])
  await button('Editar').click()
  await at('Nome')
  await page.waitForTimeout(50)
  await page.mouse.click(700, 500)
  await at('Editar')

  await button('Apagar').click()
  await at('Nao')
  const alert = page.getByRole('alertdialog', { name: 'Apagar tudo?' })
  await page.mouse.click(700, 500)
  assert.equal(await alert.count(), 1)
  await button('Sim').click()
  await at('Apagar')
  assert.equal(await page.locator('output').textContent(), 'tudo')
  await page.locator('.janela').waitFor({ state: 'detached' })

  // The description of the button is there for the focus and for the mouse.
  await press('Tab')
  await at('Salvar')
  assert.equal(await page.getByRole('tooltip').textContent(), 'Salva agora')
  assert.equal(await button('Salvar').evaluate((el) => document.getElementById(el.getAttribute('aria-describedby')).textContent), 'Salva agora')
  await press('Escape')
  await page.getByRole('tooltip').waitFor({ state: 'detached' })
  await page.getByRole('link', { name: 'Ana' }).hover()
  await page.locator('.HoverCardContent').waitFor()
  await page.mouse.move(700, 500)
  await page.locator('.HoverCardContent').waitFor({ state: 'detached' })

  // Without space below and at the right, it goes up and to the left.
  await button('Canto').click()
  const box = await page.locator('.solta').boundingBox()
  const corner = await button('Canto').boundingBox()
  assert.equal(await page.locator('.solta').getAttribute('data-side'), 'top')
  assert.deepEqual([box.x + box.width, box.y + box.height + 4], [corner.x + corner.width, corner.y])
  await page.waitForTimeout(50)
  await page.mouse.click(700, 100)
  await page.locator('.solta').waitFor({ state: 'detached' })
  assert.deepEqual(errors, [], log())
  await page.close()
}
/** The menus, the list of choices, the notices and the controls: the keyboard and what the screen reader sees. */
async function menus(address, log) {
  const errors = []
  const page = await browser.newPage({ viewport: { width: 800, height: 900 } })
  page.on('pageerror', (error) => errors.push(String(error)))
  page.on('console', (message) => !/favicon/.test(message.location().url) && errors.push(message.text()))
  const html = await (await fetch(address + '/menus')).text()
  // Before the JavaScript arrives, the value already goes with the form.
  assert.match(html, /<select [^>]*name="fruta"/)
  assert.match(html, /<select [^>]*name="fruta"[\s\S]*?<option[^>]*value="uva"/)
  await page.goto(address + '/menus')
  await page.waitForFunction(() => performance.getEntriesByName('tessurix:boot').length && Object.keys(document.querySelector('main button')).some((key) => key.startsWith('__react')))
  await checkAxe(page, 'menus-idle')
  const press = (key) => page.keyboard.press(key)
  const at = (name) => page.waitForFunction((name) => (document.activeElement?.getAttribute('aria-label') ?? document.activeElement?.textContent) === name, name)
  const done = (text) => page.waitForFunction((text) => document.querySelector('output').textContent === text, text)
  const button = (name) => page.getByRole('button', { name, exact: true })
  const gone = () => page.waitForFunction(() => !document.querySelector('.menu,.lista-aberta,.janela') && !document.querySelector('[data-radix-focus-guard]') && document.body.style.pointerEvents === '')

  const account = button('Conta')
  await account.focus()
  await press('ArrowDown')
  await at('Perfil')
  assert.equal(
    await page.getByRole('menu', { name: 'Conta' }).ariaSnapshot(),
    `- menu "Conta":
  - text: Ana
  - separator
  - menuitem "Perfil"
  - menuitem "Cobranca" [disabled]
  - menuitemcheckbox "Grade"
  - group:
    - menuitemradio "Claro" [checked]
    - menuitemradio "Escuro"
  - menuitem "Convidar"`,
  )
  // The disabled one is out of the way, and the letters find the others.
  await press('ArrowDown')
  await at('Grade')
  await press('Enter')
  await gone()
  await at('Conta')
  await press('Enter')
  await at('Perfil')
  assert.equal(await page.getByRole('menuitemcheckbox').getAttribute('aria-checked'), 'true')
  await page.keyboard.type('es')
  await at('Escuro')
  await press('Tab')
  await at('Escuro')
  await press('ArrowDown')
  await at('Convidar')
  await press('ArrowRight')
  await at('Por email')
  await press('ArrowLeft')
  await at('Convidar')
  await press('ArrowRight')
  await at('Por email')
  await press('Enter')
  await done('email')
  await gone()
  await at('Conta')

  await page.locator('.solta').click({ button: 'right', position: { x: 30, y: 20 } })
  const area = await page.locator('.solta').boundingBox()
  await page.waitForFunction(() => document.querySelector('.menu')?.getBoundingClientRect().y >= 0)
  const menu = await page.locator('.menu').boundingBox()
  assert.deepEqual([menu.x, menu.y], [area.x + 32, area.y + 20])
  await page.getByRole('menuitem', { name: 'Copiar' }).click()
  await done('copia')
  await gone()

  // The arrows go from one menu of the bar to the next one, that opens too.
  await page.getByRole('menubar').getByRole('menuitem', { name: 'Arquivo' }).focus()
  await press('ArrowDown')
  await at('Novo')
  await press('ArrowRight')
  await at('Zoom')
  await press('Escape')
  await at('Exibir')
  await gone()

  assert.match(await page.getByRole('navigation', { name: 'Site' }).ariaSnapshot(), /list:\n.*listitem:\n.*button "Produtos"\n.*listitem:\n.*link "Sobre"/)
  await button('Produtos').focus()
  await press('Enter')
  await press('Tab')
  await at('Mesas')
  await page.getByRole('button', { name: 'Produtos', expanded: true }).waitFor()
  await press('Escape')
  await at('Produtos')
  await page.getByRole('button', { name: 'Produtos', expanded: false }).waitFor()

  const fruit = page.getByRole('combobox', { name: 'Fruta' })
  assert.equal(await fruit.locator('span').textContent(), 'Uva')
  await fruit.focus()
  await press('Enter')
  await at('*Uva')
  assert.equal(await page.getByRole('listbox').ariaSnapshot(), '- listbox:\n  - group "Doces":\n    - text: Doces\n    - option "Uva" [selected]\n    - option "Manga"\n  - option "Caju" [disabled]\n  - option "Limao"')
  // The rest of the page waits, except for the notices.
  assert.deepEqual([await account.count(), await page.getByRole('region', { name: 'Notifications (F8)' }).count()], [0, 1])
  await press('End')
  await at('Limao')
  await press('ArrowUp')
  await at('Manga')
  await press('Enter')
  await gone()
  await at('Fruta')
  assert.equal(await fruit.locator('span').textContent(), 'Manga')
  // Closed, the letters choose.
  await press('l')
  await page.waitForFunction(() => document.querySelector('.campo span').textContent === 'Limao')
  const thumb = page.getByRole('slider', { name: 'Preco 1' })
  await thumb.focus()
  await press('ArrowRight')
  await press('ArrowUp')
  assert.deepEqual(await thumb.evaluate((el) => ['aria-valuenow', 'aria-valuemin', 'aria-valuemax'].map((name) => el.getAttribute(name))), ['40', '0', '100'])
  await button('Mandar').click()
  await done('fruta=limao&preco%5B%5D=40&preco%5B%5D=80')

  // One layer at a time, also with a list inside of a dialog.
  await button('Filtro').click()
  await at('Cidade')
  await press('ArrowDown')
  await at('Recife')
  await press('Escape')
  await at('Cidade')
  assert.equal(await page.getByRole('dialog', { name: 'Filtro' }).count(), 1)
  await page.getByRole('combobox', { name: 'Cidade' }).click()
  await page.getByRole('option', { name: 'Natal' }).click()
  await page.waitForFunction(() => document.querySelector('.janela .campo span').textContent === 'Natal')
  await press('Escape')
  await gone()

  const email = page.getByRole('textbox', { name: 'Email' })
  await button('Cadastrar').click()
  await at('')
  await page.waitForFunction(() => {
    const field = document.activeElement
    return field.hasAttribute('data-invalid') && document.getElementById(field.getAttribute('aria-describedby'))?.textContent === 'Falta o email'
  })
  await email.fill('ana@y.test')
  await button('Cadastrar').click()
  await done('cadastro')

  // One stop of the Tab key.
  await button('Desfazer').focus()
  await press('ArrowRight')
  await at('Negrito')
  await press('Space')
  await page.getByRole('button', { name: 'Negrito', pressed: true }).waitFor()
  await press('ArrowRight')
  await at('Ajuda')

  await page.locator('.dentro-rolagem').evaluate((el) => (el.scrollTop = 450))
  await page.waitForFunction(() => {
    const [bar, thumb] = ['.barra', '.polegar'].map((name) => document.querySelector(name)?.getBoundingClientRect())
    return thumb && Math.abs(thumb.y + thumb.height / 2 - bar.y - bar.height / 2) < 1
  })

  await button('Avisar').click()
  const notices = page.getByRole('region', { name: 'Notifications (F8)' })
  await notices.getByText('Tudo certo').waitFor()
  // The text for the screen reader, that hears also what the button does.
  await page.locator('[role=status]').filter({ hasText: 'Desfazer agora' }).waitFor({ state: 'attached' })
  await press('F8')
  await press('Tab')
  await press('Tab')
  await at('Voltar')
  await press('Enter')
  await done('desfeito')
  await notices.getByText('Tudo certo').waitFor({ state: 'detached' })
  assert.deepEqual(errors, [], log())
  await page.close()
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
  await checkAxe(page, 'home-idle')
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
  await serve('start', async (address, log) => {
    await checked(address, log)
    await layers(address, log)
    await menus(address, log)
  })
} finally {
  await browser.close()
  await remove()
}
console.log('The parts of Radix UI passed')
