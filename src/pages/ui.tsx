import { h, signal, type Child } from '../runtime.js'
import * as UI from '../ui.js'

export const title = 'Componentes · Tessurix UI'
export default function Gallery() {
  const result = signal('Escolha uma ação para ver o resultado.')
  const favorite = signal(false),
    dialogOpen = signal(false)
  const options = ['Design', 'Engenharia', 'Produto']
  const menu = options.map((label, i) =>
    i === 1
      ? {
          label,
          items: [
            { label: 'Notificações', checked: false, keepOpen: true },
            { label: 'Tema', kind: 'label' as const },
            { label: 'Claro', group: 'theme', checked: true },
            { label: 'Escuro', group: 'theme', checked: false },
          ],
        }
      : { label, run: () => result.set(label) },
  )
  const links = [
    { label: 'Início', href: '/' },
    { label: 'Componentes', href: '/ui', current: true },
  ]
  const table = {
    caption: 'Projetos',
    columns: ['Equipe', 'Tarefas'],
    rows: [
      ['Design', 12],
      ['Produto', 8],
      ['Engenharia', 22],
    ],
  }
  const panels = options.map((label, i) => ({ label, title: label, content: 'Projeto ' + (i + 1) }))
  const report = (s: string) => result.set(s)
  const slug = (key: string) => key.replace(/([a-z])([A-Z])/g, '$1-$2').toLowerCase()
  function search(event: Event) {
    const input = event.currentTarget as HTMLInputElement
    const term = input.value.trim().toLowerCase().replaceAll('-', '')
    let count = 0
    for (const item of document.querySelectorAll<HTMLElement>('[data-example]')) {
      item.hidden = !item.dataset.example?.toLowerCase().includes(term)
      if (!item.hidden) count++
    }
    for (const section of document.querySelectorAll<HTMLElement>('[data-group]')) {
      section.hidden = !section.querySelector('[data-example]:not([hidden])')
    }
    report(term ? count + ' componentes encontrados.' : 'Escolha uma ação para ver o resultado.')
  }
  const groups: [string, Record<string, Child>][] = [
    [
      'Controles',
      {
        Button: <UI.Button onClick={() => report('Salvo')}>Salvar</UI.Button>,
        ButtonGroup: (
          <UI.ButtonGroup label="Edição">
            <UI.Button variant="outline" onClick={() => report('Cancelado')}>
              Cancelar
            </UI.Button>
            <UI.Button onClick={() => report('Pronto')}>Aplicar</UI.Button>
          </UI.ButtonGroup>
        ),
        Toggle: (
          <UI.Toggle controlled={favorite.bind((v) => v)} onPressedChange={favorite.set}>
            Favorito
          </UI.Toggle>
        ),
        ToggleGroup: <UI.ToggleGroup label="Filtrar por equipe" options={options} />,
        Checkbox: <UI.Checkbox label="Receber avisos" />,
        Switch: <UI.Switch label="Modo compacto" />,
        RadioGroup: <UI.RadioGroup label="Plano" name="plan" options={['Básico', 'Pro']} />,
        Slider: <UI.Slider label="Volume" min={0} max={100} value={45} />,
        Input: <UI.Input aria-label="Nome" placeholder="Seu nome" />,
        Label: <UI.Label for="project">Nome do projeto</UI.Label>,
        Field: (
          <UI.Field label="Projeto" id="project" hint="Use um nome curto">
            <UI.Input id="project" aria-describedby="project-hint" />
          </UI.Field>
        ),
        Textarea: <UI.Textarea aria-label="Notas" placeholder="Notas" rows={3} />,
        InputGroup: (
          <UI.InputGroup label="Busca">
            <UI.Input aria-label="Localizar" type="search" />
            <UI.Button onClick={() => report('Busca iniciada')}>Buscar</UI.Button>
          </UI.InputGroup>
        ),
        InputOTP: <UI.InputOTP groups={[3, 3]} label="Código de seis dígitos" />,
        NativeSelect: <UI.NativeSelect label="Área" options={options} />,
        Select: (
          <div class="tx-stack">
            <UI.Select label="Departamento" options={options} />
            <UI.Select
              label="Área personalizada"
              options={options}
              custom={{
                id: 'area-custom',
                onSelect: report,
                renderOption: (label) => <strong>{label}</strong>,
              }}
            />
          </div>
        ),
        Combobox: <UI.Combobox id="team" label="Equipe" options={options} onSelect={report} />,
        Command: (
          <UI.Command
            id="cmd"
            label="Comandos"
            options={['Criar', 'Salvar', 'Arquivar']}
            onSelect={report}
          />
        ),
        Calendar: <UI.Calendar label="Início" value="2026-12-20" modifiers={{holiday:s=>s.endsWith('-12-25')}} modifierClasses={{holiday:'underline'}} renderDay={({day,modifiers})=>modifiers.length?<strong>{day}</strong>:day} onSelect={report} />,
        DatePicker: (
          <UI.DatePicker
            label="Prazo"
            range
            calendar={{
              id: 'period',
              value: '2026-12-20',
              numberOfMonths: 2,
              selected: [],
              name: 'prazo',
            }}
          />
        ),
        Attachment: <UI.Attachment label="Anexo" />,
        Questionnaire: (
          <UI.Questionnaire
            title="Pesquisa"
            questions={[
              { label: 'Gostou?', options: ['Sim', 'Não'] },
              {
                label: 'O que melhorar?',
                multiple: true,
                options: ['Layout', 'Atalhos'],
                freeform: true,
                skippable: true,
              },
            ]}
            onComplete={(answers) => report(answers.join(', '))}
          />
        ),
      },
    ],
    [
      'Navegação e camadas',
      {
        Tabs: <UI.Tabs id="teams" label="Projetos" items={panels} />,
        Accordion: <UI.Accordion name="faq" items={panels} />,
        Collapsible: <UI.Collapsible title="Detalhes">Atualizado hoje</UI.Collapsible>,
        Breadcrumb: <UI.Breadcrumb items={links} />,
        NavigationMenu: <UI.NavigationMenu label="Seções" items={links} />,
        Pagination: <UI.Pagination page={2} total={4} href={(n) => '/ui?page=' + n} />,
        Sidebar: (
          <UI.Sidebar label="Projetos recentes">
            <a href="/pedidos">Pedidos</a>
            <a href="/lab">Laboratório</a>
          </UI.Sidebar>
        ),
        Carousel: <UI.Carousel label="Destaques" slides={options} />,
        DropdownMenu: <UI.DropdownMenu label="Escolher área" id="dropdown" items={menu} />,
        Menubar: <UI.Menubar label="Ações" items={menu} />,
        ContextMenu: <UI.ContextMenu label="Menu de contexto" id="context" items={menu} />,
        Dialog: (
          <UI.Dialog
            open={dialogOpen.bind((v) => v)}
            onOpenChange={dialogOpen.set}
            title="Novo projeto"
            trigger="Abrir diálogo"
          >
            Informe os dados do projeto.
          </UI.Dialog>
        ),
        AlertDialog: (
          <UI.AlertDialog
            trigger="Arquivar"
            title="Arquivar projeto?"
            onConfirm={() => report('Arquivado')}
          >
            O projeto poderá ser restaurado.
          </UI.AlertDialog>
        ),
        Drawer: (
          <UI.Drawer trigger="Abrir gaveta" title="Opções">
            Configurações adicionais
          </UI.Drawer>
        ),
        Sheet: (
          <UI.Sheet trigger="Abrir painel" title="Painel">
            Atividade recente
          </UI.Sheet>
        ),
        Tooltip: (
          <UI.Tooltip id="tip" trigger="Ajuda">
            Use a tecla Tab para avançar.
          </UI.Tooltip>
        ),
        Popover: (
          <UI.Popover id="pop" trigger="Preferências">
            <UI.Switch label="Avisos" />
          </UI.Popover>
        ),
        HoverCard: (
          <UI.HoverCard id="hover" trigger="Perfil">
            Equipe de produto
          </UI.HoverCard>
        ),
      },
    ],
    [
      'Dados e conteúdo',
      {
        DataTable: <UI.DataTable {...table} pageSize={2} />,
        Table: <UI.Table {...table} />,
        Chart: (
          <UI.Chart title="Tarefas" values={options.map((name, i) => ({ name, value: 10 + i * 8 }))} />
        ),
        Card: <UI.Card>Uma superfície para conteúdo.</UI.Card>,
        Badge: <UI.Badge>Publicado</UI.Badge>,
        Avatar: <UI.Avatar name="Ana Silva" />,
        Item: <UI.Item title="Tessurix">Biblioteca de interface</UI.Item>,
        Typography: <UI.Typography as="blockquote">Uma interface para todos.</UI.Typography>,
        Kbd: <UI.Kbd>Ctrl + K</UI.Kbd>,
        Separator: <UI.Separator />,
        CodeBlock: <UI.CodeBlock language="Shell" code="pnpm tessurix list" />,
        Resizable: <UI.Resizable panels={['Início', 'Meio', 'Fim']} sizes={[50, 25, 25]} />,
        AspectRatio: (
          <UI.AspectRatio>
            <div class="grid place-items-center h-full rounded-lg bg-primary text-on-primary">
              16 / 9
            </div>
          </UI.AspectRatio>
        ),
        ScrollArea: (
          <UI.ScrollArea label="Histórico">
            {Array.from({ length: 15 }, (_, i) => (
              <p>Revisão {i + 1}</p>
            ))}
          </UI.ScrollArea>
        ),
        Direction: <UI.Direction dir="rtl">مرحبا</UI.Direction>,
        Marker: <UI.Marker label="Ativo" />,
        Bubble: <UI.Bubble own>Enviado</UI.Bubble>,
        Message: (
          <UI.Message author="Ana" time="09:00">
            Bom dia!
          </UI.Message>
        ),
        MessageScroller: (
          <UI.MessageScroller>
            <UI.Bubble>Olá</UI.Bubble>
            <UI.Bubble own>Oi!</UI.Bubble>
          </UI.MessageScroller>
        ),
        Trace: <UI.Trace title="Execução" steps={[{ name: 'Build', detail: 'Concluído' }]} />,
      },
    ],
    [
      'Feedback',
      {
        Progress: <UI.Progress label="Progresso" value={64} />,
        Spinner: <UI.Spinner />,
        Skeleton: <UI.Skeleton />,
        Empty: <UI.Empty title="Nenhum resultado">Ajuste os filtros.</UI.Empty>,
        Alert: <UI.Alert title="Atualização">Alterações salvas.</UI.Alert>,
        Toast: <UI.Toast>Arquivo enviado</UI.Toast>,
        Sonner: (
          <div>
            <UI.Button onClick={() => UI.notify('Projeto criado')}>Notificar</UI.Button>
            <UI.Sonner />
          </div>
        ),
      },
    ],
  ]
  return (
    <main class="tx-gallery">
      <div class="flex flex-wrap gap-4 items-center justify-between">
        <a href="/">✳ Tessurix</a>
        <label class="tx-row">
          Tema
          <select
            class="tx-input"
            ref={(el) => {
              ;(el as HTMLSelectElement).value = document.documentElement.dataset.theme ?? 'system'
            }}
            onChange={(e) => {
              const value = (e.currentTarget as HTMLSelectElement).value
              if (value === 'system') delete document.documentElement.dataset.theme
              else document.documentElement.dataset.theme = value
              try {
                localStorage.setItem('tessurix-theme', value)
              } catch {}
            }}
          >
            <option value="system">Sistema</option>
            <option value="light">Claro</option>
            <option value="dark">Escuro</option>
            <option value="contrast">Alto contraste</option>
          </select>
        </label>
      </div>
      <h1>Componentes</h1>
      <p>
        {groups.reduce((sum, [, entries]) => sum + Object.keys(entries).length, 0)} exemplos em TSX ·
        Tailwind CSS
      </p>
      <div class="tx-toolbar">
        <input
          class="tx-input"
          type="search"
          autocomplete="off"
          aria-label="Filtrar componentes"
          placeholder="Buscar componentes…"
          onInput={search}
        />
        <span class="text-sm text-subtle" role="status">
          {result.bind(String)}
        </span>
      </div>
      {groups.map(([name, entries]) => (
        <section class="mb-10" data-group={name}>
          <h2>{name}</h2>
          <div class="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
            {Object.entries(entries).map(([key, view]) => (
              <article data-example={key} class="tx-example tx-panel">
                <div class="tx-heading">
                  <h3>{key}</h3>
                  <button
                    class="tx-copy"
                    type="button"
                    aria-label={'Copiar comando de ' + key}
                    title={'pnpm tessurix add ' + slug(key)}
                    onClick={async (e) => {
                      const btn = e.currentTarget as HTMLButtonElement
                      const command = 'pnpm tessurix add ' + slug(key)
                      try {
                        await navigator.clipboard.writeText(command)
                        btn.textContent = 'Copiado'
                        report(command + ' copiado.')
                        setTimeout(() => {
                          btn.textContent = 'Copiar CLI'
                        }, 1800)
                      } catch {
                        report(command)
                        btn.textContent = command
                      }
                    }}
                  >
                    Copiar CLI
                  </button>
                </div>
                {view}
              </article>
            ))}
          </div>
        </section>
      ))}
    </main>
  )
}
