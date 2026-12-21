# Tessurix UI · verificação do catálogo e da API

Referência consultada em [All Components](https://ui.shadcn.com/docs/components). Os 66 componentes possuem módulo, exportação pública e entrada na CLI. Adicionais na CLI incluem sonner.

A amostra de imports documentados encontrou diferenças de nomes em 52 componentes. Em 11 os nomes da amostra existem. Outros 3 exigem análise manual. A comparação usa identificadores de exemplos, sem inferir equivalência de propriedades, eventos, teclado ou aparência. Uma diferença pode refletir um recurso implementado por props. Não é uma contagem de funcionalidades ausentes.

O Accordion usa items, defaultOpen e onChange. Dialog recebe trigger, title e children. Select recebe options e pode usar o Combobox. Consumidores de APIs compostas precisam adaptar a implementação. Data Table e Date Picker são exemplos de composição no site. Typography reúne padrões tipográficos.

As referências locais estão em tools/shadcn-catalog.json e tools/shadcn-imports.json. Atualize ambas antes de comparar com outra revisão do site. Execute node tools/check-ui-api.mjs após o build.

| Componente | Exports Tessurix | Nomes da amostra sem export homônimo |
| --- | --- | --- |
| [accordion](https://ui.shadcn.com/docs/components/base/accordion) | Accordion | AccordionContent, AccordionItem, AccordionTrigger |
| [alert](https://ui.shadcn.com/docs/components/base/alert) | Alert | AlertAction, AlertDescription, AlertTitle |
| [alert-dialog](https://ui.shadcn.com/docs/components/base/alert-dialog) | AlertDialog | AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle, AlertDialogTrigger |
| [aspect-ratio](https://ui.shadcn.com/docs/components/base/aspect-ratio) | AspectRatio | Nenhum na amostra |
| [attachment](https://ui.shadcn.com/docs/components/base/attachment) | Attachment | AttachmentAction, AttachmentActions, AttachmentContent, AttachmentDescription, AttachmentMedia, AttachmentTitle |
| [avatar](https://ui.shadcn.com/docs/components/base/avatar) | Avatar | AvatarBadge, AvatarFallback, AvatarImage |
| [badge](https://ui.shadcn.com/docs/components/base/badge) | Badge | Nenhum na amostra |
| [breadcrumb](https://ui.shadcn.com/docs/components/base/breadcrumb) | Breadcrumb | BreadcrumbItem, BreadcrumbLink, BreadcrumbList, BreadcrumbPage, BreadcrumbSeparator |
| [bubble](https://ui.shadcn.com/docs/components/base/bubble) | Bubble | BubbleContent, BubbleReactions |
| [button](https://ui.shadcn.com/docs/components/base/button) | Button | Nenhum na amostra |
| [button-group](https://ui.shadcn.com/docs/components/base/button-group) | ButtonGroup | ButtonGroupSeparator, ButtonGroupText |
| [calendar](https://ui.shadcn.com/docs/components/base/calendar) | Calendar | Nenhum na amostra |
| [card](https://ui.shadcn.com/docs/components/base/card) | Card | CardAction, CardContent, CardDescription, CardFooter, CardHeader, CardTitle |
| [carousel](https://ui.shadcn.com/docs/components/base/carousel) | Carousel | CarouselContent, CarouselItem, CarouselNext, CarouselPrevious |
| [chart](https://ui.shadcn.com/docs/components/base/chart) | Chart | ChartContainer, ChartTooltipContent, ChartTooltip, ChartLegend, ChartLegendContent |
| [checkbox](https://ui.shadcn.com/docs/components/base/checkbox) | Checkbox | Field |
| [code-block](https://ui.shadcn.com/docs/components/base/code-block) | CodeBlock | CodeBlockActions, CodeBlockContent, CodeBlockCopyButton, CodeBlockFooter, CodeBlockHeader, CodeBlockLine, CodeBlockTitle |
| [collapsible](https://ui.shadcn.com/docs/components/base/collapsible) | Collapsible | CollapsibleContent, CollapsibleTrigger |
| [combobox](https://ui.shadcn.com/docs/components/base/combobox) | Combobox | ComboboxContent, ComboboxEmpty, ComboboxInput, ComboboxItem, ComboboxList, ComboboxChip, ComboboxChips, ComboboxChipsInput, ComboboxValue |
| [command](https://ui.shadcn.com/docs/components/base/command) | Command | Calculator, Calendar, CommandDialog, CommandEmpty, CommandGroup, CommandInput, CommandItem, CommandList, CommandSeparator, CommandShortcut |
| [context-menu](https://ui.shadcn.com/docs/components/base/context-menu) | ContextMenu | ContextMenuCheckboxItem, ContextMenuContent, ContextMenuItem, ContextMenuTrigger |
| [data-table](https://ui.shadcn.com/docs/components/base/data-table) | DataTable | Revisão manual |
| [date-picker](https://ui.shadcn.com/docs/components/base/date-picker) | DatePicker | Revisão manual |
| [dialog](https://ui.shadcn.com/docs/components/base/dialog) | Dialog | DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogTrigger |
| [direction](https://ui.shadcn.com/docs/components/base/direction) | Direction | DirectionProvider |
| [drawer](https://ui.shadcn.com/docs/components/base/drawer) | Drawer | DrawerClose, DrawerContent, DrawerDescription, DrawerFooter, DrawerHeader, DrawerTitle, DrawerTrigger |
| [dropdown-menu](https://ui.shadcn.com/docs/components/base/dropdown-menu) | DropdownMenu | DropdownMenuContent, DropdownMenuGroup, DropdownMenuItem, DropdownMenuLabel, DropdownMenuSeparator, DropdownMenuTrigger |
| [empty](https://ui.shadcn.com/docs/components/base/empty) | Empty | EmptyContent, EmptyDescription, EmptyHeader, EmptyMedia, EmptyTitle |
| [field](https://ui.shadcn.com/docs/components/base/field) | Field | FieldContent, FieldDescription, FieldError, FieldGroup, FieldLabel, FieldLegend, FieldSeparator, FieldSet, FieldTitle |
| [hover-card](https://ui.shadcn.com/docs/components/base/hover-card) | HoverCard | Avatar, AvatarFallback, HoverCardContent, HoverCardTrigger |
| [input](https://ui.shadcn.com/docs/components/base/input) | Input | Field, FieldDescription |
| [input-group](https://ui.shadcn.com/docs/components/base/input-group) | InputGroup | InputGroupAddon, InputGroupButton, InputGroupInput, InputGroupText, InputGroupTextarea |
| [input-otp](https://ui.shadcn.com/docs/components/base/input-otp) | InputOTP | InputOTPGroup, InputOTPSeparator, InputOTPSlot |
| [item](https://ui.shadcn.com/docs/components/base/item) | Item | ItemActions, ItemContent, ItemDescription, ItemMedia, ItemTitle |
| [kbd](https://ui.shadcn.com/docs/components/base/kbd) | Kbd | KbdGroup |
| [label](https://ui.shadcn.com/docs/components/base/label) | Label | Nenhum na amostra |
| [marker](https://ui.shadcn.com/docs/components/base/marker) | Marker | MarkerContent, MarkerIcon |
| [menubar](https://ui.shadcn.com/docs/components/base/menubar) | Menubar | MenubarCheckboxItem, MenubarContent, MenubarGroup, MenubarItem, MenubarMenu, MenubarSeparator, MenubarShortcut, MenubarTrigger |
| [message](https://ui.shadcn.com/docs/components/base/message) | Message | MessageAvatar, MessageContent |
| [message-scroller](https://ui.shadcn.com/docs/components/base/message-scroller) | MessageScroller | MessageScrollerButton, MessageScrollerContent, MessageScrollerItem, MessageScrollerProvider, MessageScrollerViewport |
| [native-select](https://ui.shadcn.com/docs/components/base/native-select) | NativeSelect | NativeSelectOption, NativeSelectOptGroup |
| [navigation-menu](https://ui.shadcn.com/docs/components/base/navigation-menu) | NavigationMenu | NavigationMenuContent, NavigationMenuItem, NavigationMenuLink, NavigationMenuList, NavigationMenuTrigger |
| [pagination](https://ui.shadcn.com/docs/components/base/pagination) | Pagination | PaginationContent, PaginationEllipsis, PaginationItem, PaginationLink, PaginationNext, PaginationPrevious |
| [popover](https://ui.shadcn.com/docs/components/base/popover) | Popover | PopoverContent, PopoverDescription, PopoverHeader, PopoverTitle, PopoverTrigger |
| [progress](https://ui.shadcn.com/docs/components/base/progress) | Progress | ProgressLabel, ProgressValue |
| [questionnaire](https://ui.shadcn.com/docs/components/base/questionnaire) | Questionnaire | QuestionnaireActions, QuestionnaireChoice, QuestionnaireChoices, QuestionnaireDescription, QuestionnaireError, QuestionnaireInput, QuestionnaireItem, QuestionnaireNext, QuestionnairePrevious, QuestionnaireProgress, QuestionnaireSkip, QuestionnaireSubmit, QuestionnaireTitle |
| [radio-group](https://ui.shadcn.com/docs/components/base/radio-group) | RadioGroup | RadioGroupItem |
| [resizable](https://ui.shadcn.com/docs/components/base/resizable) | Resizable | ResizableHandle, ResizablePanel, ResizablePanelGroup |
| [scroll-area](https://ui.shadcn.com/docs/components/base/scroll-area) | ScrollArea | ScrollBar |
| [select](https://ui.shadcn.com/docs/components/base/select) | Select | SelectContent, SelectGroup, SelectItem, SelectTrigger, SelectValue |
| [separator](https://ui.shadcn.com/docs/components/base/separator) | Separator | Nenhum na amostra |
| [sheet](https://ui.shadcn.com/docs/components/base/sheet) | Sheet | SheetClose, SheetContent, SheetDescription, SheetFooter, SheetHeader, SheetTitle, SheetTrigger |
| [sidebar](https://ui.shadcn.com/docs/components/base/sidebar) | Sidebar | SidebarProvider, SidebarTrigger, SidebarContent, SidebarFooter, SidebarGroup, SidebarHeader |
| [skeleton](https://ui.shadcn.com/docs/components/base/skeleton) | Skeleton | Nenhum na amostra |
| [slider](https://ui.shadcn.com/docs/components/base/slider) | Slider | Nenhum na amostra |
| [spinner](https://ui.shadcn.com/docs/components/base/spinner) | Spinner | Item, ItemContent |
| [switch](https://ui.shadcn.com/docs/components/base/switch) | Switch | Nenhum na amostra |
| [table](https://ui.shadcn.com/docs/components/base/table) | Table | TableBody, TableCaption, TableCell, TableHead, TableHeader, TableRow |
| [tabs](https://ui.shadcn.com/docs/components/base/tabs) | Tabs | Card, CardContent, TabsContent, TabsList, TabsTrigger |
| [textarea](https://ui.shadcn.com/docs/components/base/textarea) | Textarea | Nenhum na amostra |
| [toast](https://ui.shadcn.com/docs/components/base/toast) | Toast | Toaster |
| [toggle](https://ui.shadcn.com/docs/components/base/toggle) | Toggle | Nenhum na amostra |
| [toggle-group](https://ui.shadcn.com/docs/components/base/toggle-group) | ToggleGroup | ToggleGroupItem |
| [tooltip](https://ui.shadcn.com/docs/components/base/tooltip) | Tooltip | TooltipContent, TooltipTrigger |
| [trace](https://ui.shadcn.com/docs/components/base/trace) | Trace | TraceIcon, TraceLine, TraceTitle, TraceCollapsible, TraceCollapsibleContent, TraceCollapsibleTrigger |
| [typography](https://ui.shadcn.com/docs/components/base/typography) | Typography | Revisão manual |
