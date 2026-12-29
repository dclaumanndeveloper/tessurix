# Tessurix UI · acessibilidade e cobertura funcional

Rodada local de 21 de dezembro de 2026, Windows. Os 67 exemplos estão em [/ui](http://127.0.0.1:4173/ui) e a página de composição avançada está em [/ui-advanced](http://127.0.0.1:4173/ui-advanced). Dados de execução em [ui-a11y-results.json](ui-a11y-results.json) e [nvda-results.json](nvda-results.json).

## Resultados

Na rodada final da Fase 2, o NVDA passou nos 31 passos de cada navegador durante a execução em lote. O teste do seletor Radix agora verifica o retorno do foco antes de acionar o próximo botão. Veja [test-results.json](test-results.json).

| Ambiente | Resultado | Alcance |
| --- | --- | --- |
| Firefox 162.0.1 do Playwright | Passou | `/ui` e `/ui-advanced`: SSR sem JS, teclado, foco, temas, hidratação, recarga, interações, agrupamento/edição/remoto da tabela, Radix Select, Recharts e largura de 320 px |
| Edge 158.0.4370.61 | Passou | Mesma suíte |
| WebKit 27.2 do Playwright no Windows | Passou | Mesma suíte |
| axe-core | 0 violações reportadas nas 45 varreduras (36 em `/ui` e 9 em `/ui-advanced`) | Claro, escuro e alto contraste em cada navegador. Regras com tags wcag2a, wcag2aa, wcag21aa e wcag22aa |
| NVDA 2026.3.2 em português | 31/31 Firefox e 31/31 Edge (`/ui`) | Identificação de texto esperado na fila de fala antes da síntese (não reexecutado em `/ui-advanced`) |
| Guidepup virtual | 67 exemplos percorridos e 7 rótulos verificados | Leitura simulada em JSDOM do HTML inicial |
| Safari e VoiceOver | Não executados | Requerem ambiente Apple. A suíte de Safari foi preparada, mas ainda não validada no macOS |

O [WebKit do Playwright](https://playwright.dev/docs/browsers) e o Firefox instrumentado não equivalem aos binários comerciais de Safari e Firefox. As varreduras analisaram o estado da galeria `/ui` após as interações programadas e o estado de `/ui-advanced`. Em cada tema o axe analisou a galeria e repetiu a análise com submenu, calendário e gaveta abertos separadamente, além da análise de `/ui-advanced` nos três temas. Outras combinações de propriedades e fluxos ainda precisam de revisão. O resultado não certifica conformidade WCAG.

O teste de NVDA usa um perfil portátil isolado, sintetizador silencioso, título temporário único na página e uma extensão de teste restrita aos termos esperados. Ele não grava áudio ou texto livre da área de trabalho. Os 31 passos por navegador incluem busca, botão, interruptor, abertura e fechamento do diálogo, retorno ao acionador, abas, seleção, rádio, volume, descrição do projeto, notas, OTP, departamento, equipe, comandos, submenu e retorno por Escape, data, separador de painéis, seleção personalizada, gaveta e preferências. Cada verificação testa a presença do trecho esperado, sem comparar a frase completa, a pronúncia ou a qualidade subjetiva do anúncio.

## Reprodução

~~~sh
pnpm install --frozen-lockfile
pnpm exec playwright install firefox webkit
pnpm test:browsers
pnpm test:ui
~~~

O conjunto usa Edge instalado. No Windows, com o NVDA portátil oficial em `.tessurix/nvda-a11y/portable/nvda.exe`, feche uma sessão anterior do NVDA antes de usar `pnpm test:nvda`. Execute o teste em um desktop ocioso, pois ele abre navegadores com foco. O teste não altera o perfil pessoal do NVDA.

No macOS com Safari e automação remota habilitada, `pnpm test:safari` abre o Safari por WebDriver e verifica a galeria, diálogo, foco, abas, combobox e axe nos três temas. A leitura humana com VoiceOver é uma etapa adicional. Verifique o anúncio de rótulos e estados, a navegação pelas linhas da tabela, os erros de formulário e a devolução de foco após Escape.

Após rodar a matriz e o NVDA, execute `node tools/ui-report.mjs` para consolidar os últimos arquivos de resultado. O script não executa testes.

## Cobertura funcional

A [galeria TSX](src/pages/ui.tsx) contém 67 exemplos. As [implementações](src/ui-kit) usam a API do Tessurix. A comparação com o [catálogo shadcn/ui](https://ui.shadcn.com/docs/components) distingue a presença de um componente da cobertura de suas variantes.

| Família | Recursos disponíveis | Limites e verificações pendentes |
| --- | --- | --- |
| Calendar e DatePicker | Grade renderizada no SSR e na hidratação, seleção única, múltipla ou intervalo, 1 a 12 meses, início da semana, localização, datas bloqueadas, `modifiers`, `modifierClasses`, `renderDay`, teclado e campos de formulário. DatePicker aceita calendar para abrir um painel ou usa campos nativos | Coberto sem JS no teste automatizado. Outras combinações de localizações e intervalos complexos exigem revisão adicional |
| Select e Combobox | Opções agrupadas, busca, seleção múltipla e renderOption via custom. Interoperabilidade com `@radix-ui/react-select` demonstrada via `reactView` em `/ui-advanced` | O modo personalizado nativo usa combobox editável e exige id e onSelect. A composição Radix depende da camada `src/interop.ts` com React |
| DropdownMenu, ContextMenu e Menubar | Submenus recursivos, itens marcáveis, grupos de rádio, separadores, atalhos, setas, Escape e busca pela inicial | Abertura por clique ou teclado. Faltam comportamentos avançados de ponteiro e posicionamento dos submenus |
| Sidebar | Modos icon, offcanvas e none, painel modal móvel, Ctrl ou Cmd + B com escopo por painel proprietário (validado com 2 painéis em `/ui-advanced`) e persistenceKey opcional | O aplicativo fornece o conteúdo recolhido em icons |
| Drawer e Resizable | Pontos percentuais, arraste pela alça, setas, Home e End. Painéis múltiplos com tamanhos percentuais | Sem física de inércia da gaveta. Testar gestos em tela tátil real |
| InputOTP | Grupos configuráveis, máscara, seleção e colagem normalizada com um campo acessível | Validar preenchimento automático em aparelhos físicos |
| DataTable | O código próprio que segue o TanStack Table 8 para ordenação, busca e paginação. Seleção, visibilidade, `renderCell`, `onModelChange`, `groupBy` com colapso acessível, edição inline (`editable` e `onEdit`) e modo `remote` com `AbortSignal` e descarte de respostas fora de ordem | Seleção é limpa ao mudar busca ou ordenação no modo remoto. Ações em lote e reconciliação de conflitos no servidor exigem integração da aplicação |
| Chart | Chart.js, plugins, onReady, séries, legenda, tooltip, alternativa em tabela e slot `plot` para renderizadores externos (ex.: Recharts `ComposedChart` em `/ui-advanced`) | O gráfico Recharts é renderizado via `reactView` no navegador com a tabela HTML servindo de fallback no SSR |
| Composição | `controlled(state, view)` com hidratação e restauração de foco (`focusSnapshot`), `reactView` em `src/interop.ts` com `react` tipado para React 19 + Recharts v2, Button com asChild como função, Toggle com controlled e Dialog/AlertDialog/Sheet/Drawer com open ligado a signal.bind e onOpenChange | A API de estado controlado ainda não é uniforme em todo o catálogo |

As verificações cobrem cenários representativos. Não existe uma comparação automatizada de cada variante com o componente correspondente da referência.
