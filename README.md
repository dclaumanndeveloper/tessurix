# Tessurix

Framework TypeScript com TSX, renderização no servidor, módulos ES e atualização direta do DOM. Licença [Apache-2.0](LICENSE). Copyright 2026 Diego Ramos Claumann.

Para incidentes de segurança, siga a [política de relato privado](SECURITY.md).

## Prévia 0.6.0-alpha.12

Para criar um projeto, use Node 22.18 ou mais novo, 24 ou 26:

```sh
pnpm create tessurix@latest meu-app
cd meu-app
pnpm install
pnpm dev
```

| Guia | Assunto |
|---|---|
| [Fundamentos](FUNDAMENTOS.md) | HTML, layouts, listas, erros e origens externas |
| [Aplicações](APLICACOES.md) | Estado, rotas, formulários, middleware, variáveis e metadados |
| [Login](LOGIN.md) | Provedores, senha, link por e-mail, passkeys e sessões |
| [Idiomas](IDIOMAS.md) | Endereço por idioma, primeira visita, links e domínios |
| [Textos](TEXTOS.md) | Traduções, plurais, datas e números, no lugar do next-intl |
| [Desempenho](DESEMPENHO.md) | Cache, regiões adiadas e compressão |
| [Paridade](PARIDADE.md) | Cada função do Next.js e sua situação no Tessurix |
| [Ferramentas](FERRAMENTAS.md) | Biome, testes, OpenTelemetry e registro de erros |
| [React](REACT.md) | Componentes React dentro do Tessurix |
| [Aplicação React](PAGES.md) | O equivalente do Pages Router |
| [Migração](MIGRACAO.md) | Conversão de um projeto Next.js |
| [Estado](ESTADO.md) | Estado compartilhado e guardado, estado no endereço, tema, barra de progresso e classes |
| [Consultas](CONSULTAS.md) | Dados no navegador com cache, novas tentativas, páginas e mudanças que aparecem antes da resposta |
| [Formulários](FORMULARIOS.md) | Campos com regras, erros enquanto se digita, linhas que entram e saem, e esquemas do Zod, Valibot e Yup |
| [Utilitários do navegador](NAVEGADOR.md) | Dados guardados, atalhos, consultas de mídia, o que está visível, espera e arquivos |
| [Identificadores, cookies, texto, .env e campos](MIUDOS.md) | `uuid`, `nanoid`, `js-cookie`, `ms`, `slugify`, `dotenv`, o campo que cresce e as classes de animação, com código próprio |
| [Funções pequenas](FUNCOES.md) | `classnames`, `p-limit`, `qs`, `nookies`, `lru-cache` e mais 26 pacotes de uma função, com código próprio |
| [Componentes pequenos](PECAS.md) | `react-tooltip`, `react-modal`, `react-share`, `react-use`, `canvas-confetti` e mais 24 pacotes de React, com código próprio |
| [Lojas e dados](LOJAS.md) | Redux Toolkit, `react-redux`, Jotai, Immer, superjson e lodash, com código próprio |
| [Máscaras, cores, datas, recortes e formulários](CAMPOS.md) | `react-number-format`, `react-colorful`, IMask, `react-datepicker`, `react-image-crop`, `react-easy-crop`, Formik e TanStack Form, com código próprio |
| [Avisos na tela](AVISOS.md) | Os avisos do `sonner` e do `react-hot-toast`, com código próprio |
| [Comandos, gaveta, código e calendário](PAINEIS.md) | O que o shadcn/ui usa de `cmdk`, `vaul`, `input-otp` e `react-day-picker`, com código próprio |
| [Carrossel e painéis](CARROSSEL.md) | O que o shadcn/ui usa do Embla e de `react-resizable-panels`, com código próprio |
| [Tabelas e listas longas](TABELAS.md) | O que o TanStack Table 8, o TanStack Virtual, o `react-window` e o `react-virtuoso` fazem, com código próprio |
| [Datas](DATAS.md) | As contas, os formatos e os idiomas de `date-fns` e de Day.js, com código próprio |
| [Componentes do Radix UI](PRIMITIVAS.md) | As peças do shadcn/ui em React, com código próprio |
| [Ícones](ICONES.md) | Os desenhos do Lucide, do Radix, do Heroicons, do Tabler e do Phosphor como componentes, com e sem React |
| [Animações](ANIMACOES.md) | Entrada e saída, gestos, molas, mudança de lugar, listas e rolagem |
| [Arrastar e soltar](ARRASTAR.md) | Listas, quadros e áreas de soltar, com mouse, dedo e teclado |
| [E-mails](EMAIL.md) | E-mails em TSX, com Tailwind, Markdown e versão em texto |
| [Conversa com IA](CONVERSA.md) | Respostas em fluxo, ferramentas, anexos e a rota do servidor |
| [Site de documentação](DOCUMENTACAO.md) | Textos em Markdown com menu, busca, temas, idiomas e `llms.txt` |
| [Bibliotecas](BIBLIOTECAS.md) | As mais usadas com o Next.js: quais funcionam e o equivalente de cada uma |
| [Suporte](SUPORTE.md) | Versões, depreciação e Node |

O Tessurix não é compatível com a API do Next.js. Um projeto Next.js precisa ser convertido.

Para testar o código-fonte, use Node 24, pnpm 11.3.0 e Rust. Em um checkout limpo execute os comandos abaixo.

```sh
pnpm install --frozen-lockfile
pnpm release:pack
pnpm alpha:check
pnpm create:local meu-app
cd meu-app
pnpm dev
```

Abra http://127.0.0.1:4173. No aplicativo criado, use `pnpm exec tessurix-ui list` para listar componentes, `pnpm build` e `pnpm start` para servir o build ou `pnpm build:vercel` para gerar a saída da Vercel. Os projetos usam pnpm por padrão.

Esta prévia tem API própria. Componentes React e shadcn/ui podem exigir adaptação. A CLI de migração cria um inventário. Revise as [limitações](SUPORTE.md), a [matriz de componentes](UI-PARIDADE.md) e os [critérios de lançamento](LANCAMENTO.md) antes de avaliar o uso em produção.

A [Fase 6](FASE-6.md) descreve a pré-renderização parcial com `staticShell`, o streaming na navegação interna e os modais com origens dinâmicas.

Veja a [Fase 5](FASE-5.md) para o inventário de migração do Next.js e as aplicações de referência. O [comparativo da UI](UI-PARIDADE.md) mostra diferenças de imports por componente.

Consulte a [Fase 4](FASE-4.md) para logs, métricas, limites, verificações de saúde e operação. Veja a [política de suporte e migração](SUPORTE.md).

A [Fase 3](FASE-3.md) traz SEO, rotas por idioma, Image, fontes locais, Link, hidratação seletiva e cache HTTP. Após executar `pnpm dev`, abra [/seo/pt-BR](http://127.0.0.1:4173/seo/pt-BR). Configure a origem pública antes de publicar.

Veja a [Fase 2](FASE-2.md) para handlers HTTP, rotas dinâmicas, componentes interativos em páginas de servidor, cache e formulários. O guia da versão 0.3 substitui as restrições da versão anterior nas seções históricas de benchmark.

## Execução

Ambiente testado com Node 24.22, pnpm 11.3.0, Rust 1.99 e Edge no Windows. Na raiz, rode:

~~~sh
pnpm install --frozen-lockfile
pnpm run dev
~~~

Abra http://127.0.0.1:4173. O modo dev acompanha src e troca a página após um build válido. CSS preserva os sinais em memória. Alterações TSX remontam a página e restauram [sinais compatíveis](FASE-6.md) em desenvolvimento. O build do repositório usa Rust e o modo dev usa esbuild. Veja [distribuição e instalação da prévia](FASE-1.md). pnpm test executa testes Rust, valida os tipos, gera dist e usa Playwright com Edge, Firefox e WebKit.

## Primeiro componente

Em src/pages/index.tsx, substitua App pelo exemplo abaixo e preserve os imports.

~~~tsx
export default function App(): HTMLElement {
  const total = signal(0)
  return <Card>
    <p role="status">{total.bind(n => String(n))}</p>
    <Button onClick={() => total.set(total.get() + 1)}>Somar</Button>
  </Card>
}
~~~

Importe h em cada módulo TSX e use extensões .js nos imports relativos. O componente executa na montagem. get() lê um valor instantâneo. bind() registra uma atualização de texto ou de disabled. mount retorna a função de desmontagem. Chame-a ao remover a interface.

## Tessurix UI

Acesse [a galeria local](http://127.0.0.1:4173/ui) para buscar 67 componentes, experimentar os temas e copiar comandos. A biblioteca vem no framework. Use os exports de `src/ui.tsx` ou importe o módulo individual em `src/ui-kit`. A CLI copia os fontes quando você quiser personalizá-los.

~~~tsx
import { h } from '../runtime.js'
import { Button, Field, Input } from '../ui.js'

export default function Cadastro() {
  return <form method="post">
    <Field id="email" label="E-mail" hint="Usaremos este endereço para contato">
      <Input id="email" name="email" type="email" autocomplete="email"
        aria-describedby="email-hint" required />
    </Field>
    <Button type="submit">Enviar</Button>
  </form>
}
~~~

O exemplo ilustra a interface. Configure a submissão e validação no servidor antes de receber dados. Para erros de campo, use `error` no Field e `aria-invalid="true"` e `aria-describedby="email-error"` no controle. Use IDs únicos para cada instância de abas, popovers, menus e caixas de combinação.

### CLI local

~~~sh
pnpm tessurix doctor
pnpm tessurix list --json
pnpm tessurix init
pnpm tessurix add button field input --dry-run
pnpm tessurix add button field input
pnpm tessurix add --all
pnpm tessurix theme dark
pnpm tessurix theme system
pnpm test:ui
~~~

`init` grava o manifesto de caminhos padrão em tessurix-ui.json. `add` copia arquivos independentes para src/components/ui. Em src/pages importe, por exemplo, `import { Button } from '../components/ui/button.js'` para usar sua cópia. Alterar uma cópia não modifica a biblioteca interna. A CLI recusa substituir alterações sem --force. O código de saída é 0 em sucesso e 1 em erro. Use --cwd para indicar a raiz de outro projeto Tessurix e --json para automação. A CLI não requer um registro público.

### Estilos e temas

O build compila Tailwind CSS 4 por padrão nos caminhos Rust e portátil. Edite src/style.css para tokens, variantes e estilos de componentes. src/base.css contém a camada base. Utilize classes completas em TSX para que o Tailwind consiga encontrá-las. Não há CDN. Execute pnpm styles para refazer somente o CSS após um build.

O padrão acompanha o sistema. `pnpm tessurix theme` aceita system, dark, light e contrast e altera o padrão do projeto no CSS. O seletor da galeria salva a preferência local no navegador. A opção Sistema remove a escolha explícita e volta ao padrão do projeto. Recompile depois de alterações nos arquivos.

### Cobertura

O catálogo segue as categorias do [shadcn/ui](https://ui.shadcn.com/docs/components) com API própria. Veja [exemplos TSX](src/pages/ui.tsx), [fontes](src/ui-kit) e [resultados de acessibilidade](ACESSIBILIDADE-UI.md). Todos os componentes aceitam className e rootId e expõem data-slot na raiz. Um id existente tem preferência sobre rootId. A CLI resolve dependências locais ao copiar componentes compostos, por exemplo Command e Combobox. Chart usa chart.js e DataTable usa @tanstack/table-core. O framework inclui ambos. Se copiar os componentes para outro projeto, instale as bibliotecas correspondentes com pnpm.

- Button oferece tamanhos e variantes, além de loading. Badge, Alert e Card aceitam variantes ou conteúdo adicional. A imagem de Avatar usa caminho local e iniciais de reserva.
- Combobox oferece busca sem distinção de acentos, keywords, grupos, opções desativadas, nome de formulário e múltiplos valores. Use onValuesChange para obter a lista. No Command o campo é limpo depois da seleção. Select usa optgroup e opções desativadas.
- DataTable oferece pageSize, seleção por página, filtro, ordenação, visibilidade de colunas, renderCell e onSelectionChange. Também aceita `groupBy` (grupos recolhíveis), `editable` + `onEdit` (edição inline preservando foco) e `remote` (paginação, busca e ordenação sob demanda com `AbortSignal` e descarte de respostas fora de ordem). Os índices locais se referem às linhas originais.
- Calendar usa datas ISO YYYY-MM-DD, renderiza a grade no SSR e aceita locale, min, max, disabledDates, `modifiers`, `modifierClasses` e `renderDay`. Setas mudam o dia, PageUp e PageDown mudam o mês e Enter seleciona. DatePicker com range oferece dois campos nativos interligados.
- Tabs aceita orientação vertical e horizontal, ativação manual ou automática, índice inicial e abas desativadas. ToggleGroup oferece seleção single e multiple. Carousel tem teclado, gestos e autoplay opcional em milissegundos. Resizable aceita setas e ponteiro.
- Chart usa Chart.js com tipos bar, area, line, pie, radar e radial, legenda, dicas, tabela HTML para leitura sem o gráfico e slot `plot` para renderizadores alternativos. Sonner oferece notify, dismissNotice e notifyPromise. O questionário aceita várias etapas, múltiplas opções, resposta livre e etapas opcionais.
- Composição avançada em [src/pages/ui-advanced.tsx](src/pages/ui-advanced.tsx) (`/ui-advanced`): múltiplos `Sidebar` com atalho `Ctrl/Cmd+B` com escopo por painel, `controlled()` com hidratação e restauração de foco (`focusSnapshot`), `reactView()`/`react()` em `src/interop.ts` integrando `@radix-ui/react-select` e `recharts` dentro de `Chart.plot`, e `DataTable` agrupado/editável e remoto. A declaração ambiente em `src/types/lodash.d.ts` tipa `DebouncedFunc` sem `any` para compatibilidade estrita com os `.d.ts` do Recharts.
- Para verificar a galeria e `/ui-advanced` use `pnpm test:ui`. Para a matriz completa consulte [ACESSIBILIDADE-UI.md](ACESSIBILIDADE-UI.md).

## Compilação e limites

O CLI Rust percorre src, copia HTML e CSS e transforma TS/TSX em módulos JavaScript com chamadas h. Oxc fornece parser, análise semântica, transformação JSX clássica e emissão. tsc 5.9.3 verifica tipos separadamente. O runtime cria elementos reais sem React ou DOM virtual.

O runtime compartilha atributos permitidos, eventos, referências e descarte com o adaptador SSR. As páginas SSR usam um adaptador TSX com esbuild após a compilação do Rust. Veja os contratos de HTML, layouts, redirecionamentos, listas, composição e erros em [FUNDAMENTOS.md](FUNDAMENTOS.md). Estado no cliente, rotas, formulários, variáveis, metadados e imagens estão em [APLICACOES.md](APLICACOES.md). Cache de dados, regiões adiadas, compressão e a comparação de latência estão em [DESEMPENHO.md](DESEMPENHO.md). Use nomes de arquivo distintos para evitar colisões de saída entre .ts e .tsx. O build não remove arquivos antigos de dist.

O tempo exibido pelo CLI inclui leitura, transformação e escrita. Exclui Cargo, inicialização e tsc. Para medir em modo otimizado, rode cargo run --release --manifest-path compiler/Cargo.toml. Compare projetos equivalentes e separe tempo de build do custo de atualização no navegador.

Skills usadas do repositório dclaumanndeveloper/mega-skills: typescript-strict-typing, design-system-and-component-library, interactive-data-tables-and-grids, react-component-composition, accessibility-audit-and-remediation e delivery-verification (base inicial em e6d7af1).


## Benchmark local

Execute `pnpm run bench` para gerar benchmark.json. O React é usado apenas para comparação. O teste no Edge usa builds minificados, React em produção e o contador real do Tessurix. Confere 21 estados do DOM com isEqualNode. Após cinco rodadas de aquecimento, alterna a ordem por 30 rodadas e informa medianas.

A montagem inclui a criação de 100 raízes independentes no DOM, com flushSync no React para concluir a renderização. A atualização usa 1.000 cliques programáticos em um contador, aguardando uma microtarefa por clique. Não mede pintura, carregamento ou compilação. O tamanho gzip inclui aplicação e runtime, sem CSS. Resultados dependem da máquina e do cenário.

## Listas e memória

Rode `pnpm run bench:list` para gerar benchmark-list.json. Em cada tamanho, seis execuções por framework em páginas novas, ordem alternada, produção minificada, aquecimento de 200 linhas. Cada pedido apresenta ID, cliente, total e status. Sem virtualização. A sequência monta a lista, edita 10% dos status, inverte a ordem por ID, exclui 20%, filtra pelo final do nome e desmonta. A validação de todas as células ocorre fora do cronômetro. Tempos em ms incluem cálculo de layout via offsetHeight, sem aguardar pintura. A desmontagem inclui reposição dos dados iniciais.

O Tessurix reconcilia por ID e usa bindings por célula. A implementação anterior está em bench-list/tessurix-before.js e as amostras originais em benchmark-list-before.json. O React usa memo, key por ID e flushSync. A comparação avalia essas implementações, sem exigir preservação da identidade dos nós.

Memória incremental após GC em relação à página com o framework carregado e dados iniciais. Em samples, subtraia baseline de mount.heap para usedSize (JS) e embedderHeapUsedSize (heap nativo do embedder), em bytes. Essas métricas não representam RAM total ou pico. afterMiB mede JS após desmontar e repor os dados. Uma rodada não diagnostica vazamentos.


## Listas por chave

Use um contêiner vazio e dados imutáveis. O terceiro argumento recebe a linha inicial e uma função para vincular valores que mudam. Cada chave deve ser única. A verificação de duplicatas cobre a janela montada.

~~~ts
import { h, keyedList } from './runtime.js'

type Order = { id: number, status: string }
const viewport = document.createElement('div')
const host = document.createElement('ul')
host.style.margin = '0'
viewport.append(host)
document.body.append(viewport)
const list = keyedList(host, (r: Order) => r.id, (initial, bind) => {
  const li = h('li', null, initial.id, ' ', bind(r => r.status))
  li.style.height = '26px'
  return li
}, { viewport, height: 520, rowHeight: 26, overscan: 4 })
list.set([{id: 1, status: 'Aberto'}])
list.set([{id: 1, status: 'Pago'}])
// Ao desmontar fora de mount, chame list.dispose()
~~~

Omita o último argumento para manter a lista completa. A virtualização exige altura fixa sem margens verticais nas linhas. Ao sair da janela, a linha perde estado local e foco. Mantenha dados editáveis no modelo. Busca nativa e leitura assistiva alcançam somente as linhas montadas.

Execute pnpm bench:virtual para repetir as operações em janela de 20 linhas com até quatro extras por lado. O React e o Tessurix usam o mesmo cálculo visibleRange. O teste verifica o início, meio e fim fora do tempo medido. O heap inclui apenas o incremento sobre a página com dados carregados. Valores abaixo de 1 ms são sensíveis à resolução do relógio.

## Servidor experimental

server.mjs carrega as páginas TSX do manifesto e registra /api/pedidos em createApp. As páginas são árvores de elementos permitidos com texto escapado. GET e HEAD são aceitos. A API de exemplo contém apenas dados fictícios públicos. A autenticação multiusuário protege /conta e /api/me. O servidor usa uma lista explícita de arquivos públicos. Não publique dist ou .tessurix como diretórios públicos.

## Metas de compatibilidade

- Interface: ampliar atributos e eventos, formulários, contexto, efeitos, referências, fragments, portais, limites de erro e carregamento assíncrono. Validar ciclo de vida e acessibilidade em cada recurso.
- Aplicações: ampliar a composição de componentes assíncronos, a navegação e a invalidação de cache distribuído. Testar HTML inicial sem JS e interações após hidratação.
- Segurança: separar módulos cliente e servidor no compilador, validar entradas, aplicar autorização por operação e testar isolamento de cache entre usuários antes de servir dados privados.
- Desempenho: comparar em produção com React e Next.js em cenários equivalentes. Incluir primeira pintura, latência de interação, memória e custos de servidor. O benchmark de SSR está descrito abaixo.


## Roteamento por arquivos e hidratação

As páginas compartilhadas em src/pages exportam um componente padrão síncrono. Para execução exclusiva no servidor use a convenção .server.tsx descrita abaixo. O servidor e o navegador executam o componente com os mesmos parâmetros. Mantenha o primeiro resultado determinístico e não coloque segredos nesses módulos. O tipo HTMLElement nas páginas segue o JSX do runtime local. No modo SSR os elementos são descritores, portanto use TSX declarativo e evite APIs de DOM durante o render.

| Arquivo | URL | Comportamento |
|---|---|---|
| index.tsx | / | Contador com signals |
| pedidos/index.tsx | /pedidos?titulo=Hoje | Título opcional escapado |
| pedidos/[id].tsx | /pedidos/2 | Aceita IDs 1 e 2. Outros retornam 404 |
| benchmark.tsx | /benchmark | Mil pedidos e botão de teste |

Um segmento [nome] captura letras ASCII, números, sublinhado e hífen. Páginas estáticas têm prioridade. O build rejeita padrões duplicados. A propriedade params contém segmentos decodificados e query é URLSearchParams. Exporte title para o título, stylesheet=false para omitir o CSS global e exists(props) síncrono para validar a existência do registro. A primeira visita carrega o documento completo. Os links internos usam a navegação SPA.

O compilador Rust transforma TSX, depois ssr/build.mjs usa esbuild para criar pares de módulos de servidor e navegador e .tessurix/routes.json. Reinicie o servidor após cada build. O navegador recebe o HTML com texto escapado, os parâmetros e o script da rota. A hidratação associa onClick e signals de texto ou disabled aos nós existentes. Inconsistências estruturais geram erro. O adaptador aceita apenas as tags de ssr/renderer.mjs e os atributos explícitos de ssr/renderer.mjs para links, formulários, ações e texto. Em páginas hidratáveis, evite funções de renderização assíncronas e listas imperativas durante o SSR.

## Comparação com Next.js

Rode pnpm bench:next. A rotina gera ambos os builds e inicia servidores temporários em portas locais. Next.js usa o App Router, webpack, force-dynamic e um Client Component pré-renderizado. Tessurix monta /benchmark por requisição. Os dois exibem mil pedidos gerados em memória e o mesmo contador sem CSS adicional. O teste compara texto e contagem das linhas com JavaScript desativado.

Em cada framework, duas navegações de aquecimento e doze medidas em ordem alternada, cada uma em novo contexto do Edge com janela 1280 x 800. Servidores aquecidos, sem limitação de CPU ou rede. Medianas em ms a partir do início da navegação. ttfb é responseStart, fcp é a primeira pintura de conteúdo, ready marca o fim da associação de eventos no Tessurix e useLayoutEffect no Next. O teste espera ready e fcp e dispara um clique programático. confirmed registra a mudança do DOM, clickMs mede apenas o intervalo desde o clique. Não equivale a INP ou à próxima pintura. htmlBytes e jsBytes usam decodedBodySize, sem compressão, para o documento e scripts externos carregados. O arquivo benchmark-next.json contém todas as amostras. Os resultados não incluem TLS, rede externa, banco de dados ou cache de CDN.

Mega Skills aplicadas nesta etapa: frontend-routing-and-navigation e react-nextjs-performance.


## Laboratório full-stack

Abra http://127.0.0.1:4173/lab após pnpm dev. Use o endereço 127.0.0.1 para a origem local das ações. A página reúne os exemplos abaixo.

| Arquivo em src/pages/lab | Recurso | Contrato |
|---|---|---|
| index.server.tsx | SSG | prerender=true grava o HTML no build. Se a página lê dados com prazo, é renovada nesse prazo |
| catalogo/index.server.tsx | ISR | revalidate=60 atualiza a cópia pública em memória após 60 segundos |
| _layout.server.tsx e catalogo/_layout.server.tsx | Layouts | Cada função recebe children e os dados da requisição, e deve inserir children uma única vez |
| relatorio.server.tsx | Componente de servidor | Aguarda OrderSummary, que usa node:fs para ler orders.txt |
| fluxo.server.tsx | Streaming | stream=true e gerador async com yield de blocos TSX completos |
| acao.tsx | Ação | action('favorite', {id:1}) envia JSON e atualiza o estado da interface |

### Servidor e navegador

O sufixo .server.tsx exclui o módulo da hidratação. O build rejeita a importação de módulos .server.js em bundles de navegador. O modelo do Tessurix entrega HTML e usa componentes assíncronos por composição com await. Não implementa o protocolo React Flight. Em uma página server-only, eventos locais não são hidratados. Use uma página compartilhada para associar eventos. A entrega progressiva ocorre no carregamento de documento. Na SPA a troca espera o HTML completo.

O navegador carrega um script compartilhado de navegação e, quando aplicável, um módulo por página. Intercepta links internos, cancela requisições superadas, conserva layouts ancestrais em comum, atualiza título, move o foco para h1 e trata voltar e avançar. Links com modificadores, destino explícito e download seguem a navegação do navegador. Em falha a SPA tenta carregar o documento normalmente.

### Ações do servidor

Registre no mapa actions de actions.server.mjs as funções authorize(req), validate(input) e run(input,req,res). A rota POST /_actions/nome exige o cabeçalho X-Tessurix-Action, origem e host esperados, application/json e corpo de até 16 KiB. Em outro domínio configure origin em createApp com a origem exata. A ação favorite é pública e alterna um cookie HttpOnly SameSite=Strict local entre dois IDs permitidos e zero. Não concede privilégios. Para dados privados implemente autenticação, autorização por recurso e validação de negócio. Não há banco de dados ou proteção contra repetição. Não use a ação pública para dados privados.

### Cache e regeneração

SSG e ISR aceitam páginas públicas de servidor com caminhos fixos ou parametrizados. A geração recebe params, query vazia e nenhuma identidade ou cookie. Não use esses modos com personalização. Em produção mantenha o build e o servidor na mesma versão. Os documentos usam Cache-Control no-store no navegador. X-Tessurix-Cache distingue SSG, HIT e STALE. No ISR local a primeira leitura vencida devolve o HTML anterior e inicia uma regeneração por processo. Em erro a última cópia continua disponível e novas tentativas são espaçadas em pelo menos um segundo. O modo em memória não coordena processos. O Redis é opcional. Não há CDN, limite máximo de obsolescência em falhas ou invalidação por ação. Reiniciar restaura a cópia do build. Para voltar ao SSR por requisição remova prerender e revalidate, recompile e reinicie.

### Comparação adicional

pnpm bench:next também mede em fullstack as medianas de 12 amostras após duas rodadas de aquecimento. SSG, ISR e relatório medem a leitura HTTP completa sem compressão via Node. O streaming mede a chegada do h1 e a conclusão do corpo com espera simulada de 120 ms. A SPA mede o clique até a mudança de h1 com o mesmo nó nav, sem prefetch. A ação mede o clique até a confirmação no DOM após gravar um cookie. A inicialização do navegador fica fora dessas duas medições. O teste não mede o custo de regenerar uma página expirada ou ambientes distribuídos. A versão anterior está em benchmark-next-before.json.

Mega Skills aplicadas: frontend-routing-and-navigation, react-nextjs-performance e cache-strategy-and-invalidation.


## Contas, MFA e SSO do framework

createApp instala por padrão X-Request-Id, gerenciamento de sessões, login e logout, proteção de /conta e /api/me e a integração OIDC. Não é preciso copiar middleware de server.mjs. Para restringir outras rotas e seus descendentes, passe protectedPaths. O usuário autenticado fica em ctx.user nas rotas protegidas. Autorizações de negócio por recurso continuam sendo responsabilidade da aplicação.

~~~js
import {createApp} from './tessurix-server.mjs'
const app = createApp({
  protectedPaths: ['/api/perfil'],
  api: {'/api/perfil': (_, ctx) => ({nome: ctx.user})}
})
app.listen(4173, '127.0.0.1')
~~~

Rode pnpm build antes de iniciar um servidor próprio para que os módulos da tela de login estejam disponíveis.

Quando o projeto tem o próprio login, escreva `export const accounts = false` em `src/pages/_routes.server.ts`. As contas do framework saem, e `/login`, `/conta`, `/auth/*` e `/api/me` ficam livres para as suas páginas. Não combine com `protectedPaths` nem com `TESSURIX_SSO`.

### Provisionar usuários locais

1. No terminal privado rode pnpm auth:init ana. Repita para cada nome distinto. Use uma senha de 14 a 256 caracteres.
2. Cadastre a chave exibida uma única vez no aplicativo autenticador como TOTP de 6 dígitos, SHA-1 e período de 30 segundos. Confirme o código antes de salvar. Não compartilhe o terminal, a chave ou os registros de conta.
3. Reinicie todas as instâncias com os mesmos registros. Acesse /login. O login local exige nome, senha e TOTP. Uma diferença de um intervalo é tolerada. O mesmo intervalo por usuário só pode ser consumido uma vez. Em múltiplas instâncias use Redis compartilhado.

Arquivos .tessurix/users/*.json guardam salt, verificador scrypt e segredo TOTP cifrado com AES-256-GCM por material derivado da senha. Restrinja o acesso a esses arquivos e não os publique. Também é possível injetar o array de registros via TESSURIX_ACCOUNTS ou identity.accounts. Um registro único em TESSURIX_ACCOUNT precisa conter o fator cadastrado. Sem contas, o login local retorna 503. Sem cadastro de MFA não existe acesso por senha apenas. A antiga conta .tessurix/account.json não é carregada automaticamente. Reprovisione cada identidade antes da migração. Os nomes são sensíveis a maiúsculas.

Não há cadastro aberto, códigos de recuperação, recuperação por e-mail ou papéis administrativos. Para redefinir o fator perdido, o operador precisa confirmar a identidade por um canal confiável, revogar o registro antigo em todas as instâncias e reprovisionar. Alterar o registro invalida a versão da sessão. O limite local aplica cinco tentativas por minuto por endereço de socket e identidade, incluindo sucessos. Nomes desconhecidos compartilham um limite no mesmo endereço.

Cookies de sessão usam HttpOnly e SameSite=Strict, com Secure e prefixo __Host- quando TESSURIX_ORIGIN usa HTTPS. Tempo máximo de 8 horas e inatividade de 30 minutos. O login substitui a sessão apresentada. O logout encerra a sessão local, sem desconectar o provedor externo. Mantenha a mesma configuração, chaves e namespace Redis em todas as instâncias.

### Conectar um provedor OIDC

Configure TESSURIX_ORIGIN com a origem HTTPS exata sem barra final, por exemplo https://app.example.org. Registre https://app.example.org/auth/callback no provedor. Configure TESSURIX_SSO via gerenciador de segredos com o JSON abaixo ou passe identity.sso no servidor. Os valores são ilustrativos. O adaptador requer discovery, client_secret_basic, PKCE S256 e emissão de ID Token com acr. Use um valor acr que o provedor configure e documente como MFA obrigatório.

~~~json
{
  "issuer": "https://id.example.org",
  "clientId": "cliente-do-projeto",
  "clientSecret": "injetar-no-servidor",
  "acr": "nivel-mfa-do-provedor",
  "subjects": {"identificador-sub-no-provedor": "ana"}
}
~~~

O endpoint /auth/sso inicia Authorization Code com PKCE. O callback valida state, nonce, assinatura, emissor, audience, acr e a associação explícita de sub com o usuário. A transação dura cinco minutos e só pode ser usada uma vez. Não há associação automática por e-mail ou criação automática de usuários. A configuração é para um provedor por aplicação. Sem configuração, SSO não permite acesso. Somente o provedor sintético de loopback em NODE_ENV=test pode usar HTTP.

## Operação com Redis

- pnpm dev usa memória quando TESSURIX_REDIS_URL está ausente. Para várias instâncias, compartilhe a mesma URL de Redis, TESSURIX_CACHE_NAMESPACE, conta e artefato de build. Prefira rediss:// fora da máquina local. Use Redis 7 ou 8 com suporte a EVAL e GETEX. Instâncias com builds diferentes podem ter chaves de cache diferentes.
- pnpm dev:redis, pnpm test:infra e pnpm bench:redis criam Redis temporário em loopback com porta e senha aleatórias. Esses comandos usam o executável indicado por TESSURIX_REDIS_BIN, um port local em .tessurix/redis-port no Windows ou Docker com redis:7-alpine. Ele não persiste sessões ao encerrar. pnpm test:infra cria duas instâncias isoladas e usa uma conta descartável.
- O ISR público usa uma chave por namespace, rota, código e HTML do build. Uma concessão de 15 segundos limita a regeneração a um produtor enquanto válida. A publicação confere o identificador da concessão para rejeitar uma escrita atrasada. O valor expira após o maior prazo entre 24 horas e três intervalos de regeneração. Se Redis estiver indisponível, o ISR serve o último HIT público local ou, na ausência dele, o HTML do build com BYPASS. A autenticação não migra para memória na falha. Rotas protegidas com cookie não verificável retornam 503. X-Tessurix-Cache indica SSG, HIT, STALE ou BYPASS.
- Para remover a dependência de Redis, retire TESSURIX_REDIS_URL e reinicie. Isso troca o domínio de sessões e exige novo login. Não há sincronização entre duas instâncias em modo local. O teste distribuído cobre dois processos na mesma máquina, sem réplica, failover ou teste de perda de rede entre hosts.

## Compilação incremental e carga

pnpm bench:compiler usa o executável Rust release em uma cópia temporária das entradas, verifica o conteúdo emitido e mede 15 rodadas por situação. O índice .tessurix/compiler-index.json depende da entrada, do caminho, do compilador e do Cargo.lock. Cada saída é conferida antes do reuso. Para reconstruir use cargo run --release --manifest-path compiler/Cargo.toml -- --full. O índice não elimina tsc e esbuild. benchmark-compiler.json registra tempos internos e de processo. Se o executável original baseline não estiver disponível, o script compara a opção --full do binário atual.

pnpm bench:redis repete a comparação no Edge, depois executa carga HTTP local em processos separados, com conexões persistentes e sem compressão. O Tessurix usa Redis no ISR e o Next.js usa seu cache de produção padrão. Cada cenário aquece uma vez por cliente e processa três lotes de 128 respostas, alternando a ordem. Concorrência fechada de 1, 8 e 32 clientes. Os cenários são SSR de mil linhas e ISR de catálogo. O gerador verifica status e conteúdo, usa prazo de 10 segundos e interrompe a emissão após três erros. A tabela mostra a mediana da vazão e dos percentis de cada lote. O JSON contém amostras, contagem de estados de cache e atraso do event loop do gerador. O p99 com 128 respostas por lote é sensível a ruído. Esta bateria curta é separada da carga sustentada descrita abaixo.

Mega Skills utilizadas nesta etapa: authentication-and-session-management, cache-strategy-and-invalidation, application-profiling e load-and-capacity-testing.

## Segurança e carga sustentada

pnpm test inclui as verificações OIDC sintéticas, MFA e autorização do framework. pnpm test:security acrescenta dois processos e um Redis descartável. As verificações são de comportamento com fixtures locais e não representam auditoria independente. O provedor é um simulador de teste sem senhas reais. security-results.json lista as verificações OIDC e locais. Redis verifica rotação, logout entre processos, rejeição de códigos repetidos, expiração, limitação e indisponibilidade. Falhas de asserção encerram os comandos com código diferente de zero.

pnpm bench:next e pnpm bench:sustained acionam a bateria com Redis e Next em produção. Cada servidor recebe 90 segundos de carga fechada após aquecimento, isoladamente, com 16 clientes em loopback e quatro contas sintéticas. Metade das leituras usa a página SSR de mil pedidos, um quarto o catálogo ISR e um quarto /api/me com validação do nome exato. As quatro sessões são obtidas por senha e TOTP no Tessurix antes do cronômetro. O handler do Next usa o mesmo verificador do Tessurix e o mesmo Redis para medir o custo de servir a sessão em pilhas web diferentes. Não mede a velocidade de emissão de credenciais nem serviços SSO de terceiros. O ISR do Next usa seu cache de produção. As sessões são sintéticas, sem acesso a contas de usuários do projeto.

benchmark-sustained.json guarda vazão, p50, p95, p99, cache, atraso do gerador e nove janelas de dez segundos. Qualquer erro HTTP, timeout ou divergência de usuário interrompe a rodada. O benchmark-next.json inclui também a comparação de navegador e os lotes curtos. O ensaio dura minutos, sem rede externa, e não caracteriza estabilidade por horas. Mega Skills aplicadas: authentication-and-session-management, load-and-capacity-testing e security-testing-automation.

## ISR distribuído e teste de uma hora

Com Redis, cada processo guarda por rota pública fixa o último HIT por até um segundo. O prazo é limitado pela validade restante calculada no Redis e começa antes da consulta. Alterações externas no Redis podem levar até um segundo para aparecer em outros processos. Leituras concorrentes compartilham a consulta em andamento. Uma resposta STALE não renova o prazo local. O middleware continua precedendo a resolução da rota. Não há cache compartilhado de sessão ou HTML privado.

- `pnpm bench:smoke` verifica o cenário por 15 segundos.
- `pnpm bench:hour` recompila e aquece os servidores, depois aplica carga simultânea por 3.600 segundos. Cada execução substitui os arquivos do mesmo cenário. Acompanhe `benchmark-isr-hour.jsonl` e aguarde o encerramento bem-sucedido para usar `benchmark-isr-hour.json`.
- `node tools/report-isr.mjs` valida a hora gravada e gera `benchmark-isr-hour.html` para abrir localmente.
- Após o build, `node tools/redis.mjs tools/profile-isr.mjs` mede três séries curtas de 3.000 leituras do cache aquecido, sem HTTP. O resultado serve para localizar custos internos.

Cada servidor recebe 16 clientes persistentes em loopback, com geradores separados. O cenário mantém a proporção de 50% SSR, 25% ISR e 25% sessão do teste de 90 segundos. Os dois servidores disputam a mesma CPU e recebem votessurixs diferentes porque cada cliente aguarda a resposta antes da próxima requisição. O catálogo revalida a cada 60 segundos. Versões distintas são identificadas pela data no HTML. STALE conta respostas e pode ocorrer várias vezes durante uma única regeneração.

O p95 do ISR inclui leituras válidas e vencidas. Mede a resposta HTTP completa, sem medir separadamente a duração do trabalho em segundo plano. Os percentis da hora vêm dos histogramas globais de respostas válidas. Falhas são contabilizadas à parte. As janelas registram também o atraso do event loop do gerador. Evite executar outras cargas durante o ensaio.

## Duas rodadas separadas de uma hora

Use `pnpm bench:solo` no Windows com pwsh, Node 24, Redis nativo de teste e as dependências fixadas no lockfile. O comando gera os builds, executa primeiro o Tessurix e depois o Next.js por 3.600 segundos cada. Para a segunda rodada, uma instância temporária do Tessurix emite quatro sessões sintéticas e encerra antes do início do Next.js. Cada rodada recebe um Redis novo. O gerador e a mistura de rotas são os mesmos de `pnpm bench:hour`.

- `benchmark-solo-Tessurix.json` e `benchmark-solo-Next.json` guardam amostras de recursos, histogramas resumidos por rota, janelas e regenerações. Os JSONL registram progresso e eventos. Execuções posteriores substituem os arquivos da mesma modalidade.
- `node tools/report-solo.mjs` verifica duração, ordem, amostragem e contagens e recria `benchmark-solo.html` e `benchmark-solo.json`.
- O coletor consulta os processos do servidor e do Redis a cada segundo. CPU média usa a diferença do tempo acumulado de CPU dividida pelo intervalo e pelo número de processadores lógicos. O custo por requisição usa a vazão global. A memória é o conjunto residente do Windows em MiB. Os picos são amostrais. Gerador e compilação ficam fora dessas medidas.
- O preload de teste instrumenta somente em memória a produção e publicação no Redis pelo Tessurix e o método handleRevalidate do Next.js 16.5.3. A gravação do log ocorre depois do cronômetro. A medição inclui a espera pelo cache e exclui a espera pelo primeiro acesso após expiração. Ao trocar de versão do Next.js, valide novamente os pontos de instrumentação. As implementações de cache são diferentes.

## Tessurix na Vercel

O projeto contém `vercel.json` e produz [Build Output API v3](https://vercel.com/docs/build-output-api/primitives) em `.vercel/output`. Os módulos com hash ficam na saída estática. A função Node.js 24 atende páginas, CSS, API, ações e streaming. O servidor usa [waitUntil](https://vercel.com/docs/functions/functions-api-reference/vercel-functions-package#waituntil) para acompanhar o ISR após o envio da resposta, dentro do limite de duração da função.

- Para testar, rode `pnpm test:vercel`. O teste usa loopback e um contexto simulado da Vercel. Para verificar o modo remoto localmente use `node tools/build-vercel.mjs --portable` e depois `node test-vercel.mjs`.
- Para importar o projeto, use a raiz e o preset Other. O build configurado usa pnpm com o lockfile. Na Vercel com VERCEL=1 a transpilação usa esbuild. Para gerar o pacote local com Rust, execute `pnpm build:vercel` com Cargo instalado. A saída pode ser usada em deploy prebuilt. O compilador não roda dentro da função.
- Configure `TESSURIX_ORIGIN` com a origem HTTPS exata sem barra final para o domínio que recebe ações. Na ausência dessa variável a função usa VERCEL_URL. Ações vindas de outro domínio são recusadas. Para aliases de produção configure a origem canônica.
- Use `TESSURIX_REDIS_URL` com Redis externo via TLS e `TESSURIX_CACHE_NAMESPACE` separado por ambiente. Sem Redis o ISR é local à instância. Com contas ou SSO configurados, a função exige Redis. Forneça contas por `TESSURIX_ACCOUNTS` e OIDC por `TESSURIX_SSO` nas variáveis privadas. Não publique arquivos de usuários.
- Na migração de Lume, troque o prefixo LUME_ por TESSURIX_, migre contas locais de .lume/users para .tessurix/users se existirem e recompile cliente e servidor juntos. Cookies e chaves Redis mudaram de nome. O login deve ser refeito. Relatórios anteriores preservam os arquivos brutos originais.

## Latência HTTP sob carga mista

O roteador usa uma fila FIFO por instância para iniciar uma renderização SSR dinâmica sem streaming por ciclo do event loop. Entre dois inícios, o processo pode atender leituras de rede, inclusive respostas ISR, SSG e sessões. Carregamentos assíncronos já iniciados podem continuar em paralelo. Se a resposta foi destruída enquanto aguardava, o roteador descarta o trabalho antes de chamar a página. A fila não altera a expiração do cache, os controles de acesso ou a produção do HTML.

Essa escolha pode aumentar a espera de páginas SSR dinâmicas sob concorrência. Observe o p95 de SSR e a vazão geral junto com o p95 HTTP do ISR. Para comparar a versão anterior, consulte `baseline-isr-http/benchmark-solo.html`. Os resultados medidos em horários diferentes podem refletir outras cargas e a frequência da CPU.


