# Tessurix 0.3.0-alpha.1 · desenvolvimento full-stack

A Fase 2 acrescenta rotas HTTP, componentes de cliente dentro de páginas de servidor, renderização paralela, páginas estáticas parametrizadas e formulários progressivos. A API é própria do Tessurix. A migração de componentes React Server Components exige adaptação. O cliente usa HTML renderizado pelo servidor e módulos ES com propriedades JSON.

## Executar os exemplos

Use Node 24 e pnpm 11.3.0. Na raiz do projeto extraído ou no repositório, execute `pnpm install --frozen-lockfile` e `pnpm dev`. Abra [/phase](http://127.0.0.1:4173/phase). O ZIP da Fase 2 inclui os exemplos. O comando de criação de um projeto novo entrega a página mínima.

| Arquivo em src/pages | Convenção |
| --- | --- |
| index.tsx | Página hidratada inteira |
| phase/index.server.tsx | Página renderizada no servidor em /phase |
| phase/counter.client.tsx | Componente interativo usado por uma página de servidor |
| phase/optional/[[name]].server.tsx | Último parâmetro opcional |
| api/phase/[...parts].server.ts | Endpoint com um ou mais segmentos |
| phase/docs/[[...slug]].server.tsx | Zero ou mais segmentos em um array |
| phase/items/[id].server.tsx | Parâmetro obrigatório, pré-geração e ISR |
| phase/parallel/_slot-summary.server.tsx | Painel executado em paralelo com a página |
| phase/parallel/_loading.server.tsx | Estado de carregamento durante a resposta |
| phase/limits/_error.server.tsx | Tratamento de falha no segmento |
| phase/limits/_not-found.server.tsx | Página de recurso ausente |
| _routes.server.ts | Ações, caminhos protegidos, redirects e rewrites |

As rotas literais têm precedência sobre parâmetros. Parâmetros opcionais e sequências são terminais. Caminhos malformados, barras codificadas dentro de parâmetros e segmentos de travessia são recusados. O roteador aceita letras Unicode em valores dinâmicos. Os nomes de arquivos de rota usam letras ASCII, números, sublinhado e hífen.

## Servidor e cliente

Um módulo .client.tsx exporta uma função padrão. Importe-a em .server.tsx e passe apenas dados que possam ser enviados ao navegador. As propriedades são públicas no HTML. Use strings, números finitos, booleanos, null, listas e objetos JSON. Eventos e sinais devem ser criados pelo próprio componente. O mesmo módulo pode ser usado várias vezes, com estados independentes. Componentes de cliente podem ser aninhados e receber elementos do servidor, conforme [FUNDAMENTOS.md](FUNDAMENTOS.md). Cada componente deve produzir uma raiz HTML.

Os arquivos _slot-nome.server.tsx são executados concorrentemente. A resposta inicial contém o estado de carregamento e os blocos chegam por ordem de conclusão. O nome main é reservado para o conteúdo principal. O layout de servidor usa _layout.server.tsx. Em páginas com streaming explícito também é possível usar `export const stream = true` e exportar um gerador assíncrono de blocos TSX. Na navegação SPA, o navegador ativa os componentes de cada bloco assim que ele chega. Consulte a [Fase 6](FASE-6.md) para os casos em que a navegação usa o HTML completo.

Em uma rota de destino, `export const interceptFrom = '/phase'` abre o destino em diálogo quando o link é seguido a partir desse caminho exato. Escape ou Voltar restaura o conteúdo anterior e seu estado. Um acesso direto ou recarga mostra a página completa. Também é possível declarar uma lista de origens e parâmetros dinâmicos. A interceptação cobre um diálogo por vez.

## Handlers HTTP

Use src/pages/api/nome.server.ts ou src/pages/api/nome/route.server.ts. Exporte funções GET, POST, PUT, PATCH, DELETE, HEAD e OPTIONS. Cada uma recebe um Request e um RouteContext, e devolve Response ou Promise<Response>. HEAD herda GET quando omitido. OPTIONS anuncia Allow automaticamente. Um método não implementado retorna 405. O corpo pode ser lido e devolvido como stream. Limites de tamanho, validação de conteúdo e autorização de operações de negócio pertencem ao handler.

~~~ts
import type { RouteContext } from '@tessurix/runtime'

export function GET(request: Request, {params, cookies}: RouteContext) {
  const idioma = cookies.get('idioma') ?? 'pt-BR'
  return Response.json({params, idioma})
}
~~~

O contexto oferece cookies.get, cookies.set, cookies.delete e redirect. O cookie padrão usa HttpOnly e SameSite=Lax. A origem HTTPS ativa Secure. Redirecionamentos usam caminhos locais canônicos ou origens declaradas em `redirectOrigins`. Em _routes.server.ts, exporte mapas `redirects` para redirecionamentos 307 e `rewrites` para reescrita interna. A sessão é avaliada no destino reescrito. A configuração de identidade usa `protectedPaths`. Em uma página de servidor dinâmica, ServerProps disponibiliza cookies, redirect e notFound. Faça decisões que alterem o status ou cabeçalhos antes de iniciar um fluxo. Uma falha após o primeiro bloco precisa ser indicada no conteúdo.

## SSG, ISR e invalidação

~~~ts
export const revalidate = 300
export const tags = ['itens']
export function generateStaticParams() {
  return [{id:'um'}, {id:'dois'}]
}
~~~

A geração de páginas públicas usa apenas parâmetros de rota. Cookies, identidade e query não participam da geração. `prerender` ou `generateStaticParams` sem TTL, na página e nos dados em cache que ela lê, produzem SSG. Com revalidate, outros parâmetros podem ser gerados sob demanda. Use `dynamicParams = false` para restringir a lista. As tags podem ser constantes ou calculadas a partir dos parâmetros.

Em uma ação autorizada ou handler, aguarde `revalidatePath('/phase/items/um')` ou `revalidateTag('itens')`. No callback run de ações, esses métodos estão no quarto argumento. O Redis compartilha as versões de invalidação para caminhos dinâmicos e tags. Sem Redis, a invalidação é local ao processo. Os marcadores no Redis expiram após 30 dias. O cache local limita a retenção de entradas dinâmicas. O ISR fixo sem tag mantém a janela local de até um segundo e a estratégia de servir a versão anterior durante a regeneração.

## Ações e formulários

A declaração em [src/pages/_routes.server.ts](src/pages/_routes.server.ts) contém um exemplo de preferência. Para aceitar formulários nativos, declare form(URLSearchParams), authorize, validate, run e um caminho local success. O método POST aceita application/x-www-form-urlencoded, com limite de 16 KiB e verificação de origem. Um envio válido devolve 303. A política de referência mudou para same-origin para permitir que o navegador informe a origem em formulários locais. A chamada JSON conserva a exigência de X-Tessurix-Action.

~~~tsx
<form method="post" action="/_actions/preference" data-enhance="">
  <button name="color" value="verde" type="submit">Usar verde</button>
  <span role="status" />
</form>
~~~

Com JavaScript, data-enhance habilita envio assíncrono e troca de página sem recarregar o documento. Sem JavaScript, o navegador faz o POST e segue o redirecionamento. Não use a autorização pública do exemplo para modificar dados privados.

## Verificação

- `pnpm test:phase2` compila e verifica contratos HTTP, hidratação, streaming, cache, modal e formulários com e sem JavaScript.
- `pnpm test:infra` testa dois processos e um Redis descartável.
- `pnpm test:all` inclui a suíte de regressão, navegadores, leitores disponíveis, instalação temporária e empacotamento local da Vercel.
- Os resultados ficam em [test-results.json](test-results.json) e [ui-a11y-results.json](ui-a11y-results.json). A matriz axe cobre as galerias de UI. A nova página /phase tem testes funcionais próprios.


## Resultado da rodada local em 21 de dezembro de 2026

O comando pnpm test:all terminou com código zero. As 20 etapas executáveis passaram. A etapa Safari foi marcada como indisponível em Windows. Não foi executado VoiceOver. No NVDA passaram 31 verificações em cada um dos navegadores Edge e Firefox. As duas galerias tiveram 45 varreduras sem violações reportadas pelo axe. Os testes dos novos fluxos da Fase 2 passaram em Edge, Firefox e WebKit.

A validação do ZIP em diretório temporário usou instalação offline com cache preenchido e lockfile congelado, compilação e requisições locais para conferir os módulos interativos, o handler PUT, o POST de formulário, o ISR e o streaming. O adaptador Vercel foi testado localmente. Não houve publicação ou teste de carga externo.
