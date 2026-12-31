# Cache, entrega e desenvolvimento

Cache de dados e de componentes, regiões adiadas, compressão, ciclo de desenvolvimento e comparação com o Next.js. `pnpm test:cache` e `pnpm test:delivery` verificam os contratos desta página, o segundo em um aplicativo instalado a partir dos pacotes gerados.

## Cache de dados

```ts
// src/lib/produtos.server.ts
import { cache } from '@tessurix/runtime'

export const produtos = cache(async (categoria: string) => banco.produtos(categoria), {
  key: 'produtos',
  revalidate: 60,
  tags: (categoria) => ['produtos', 'categoria:' + categoria],
})
```

- O resultado é guardado por `key` e argumentos. Leituras simultâneas esperam a mesma execução. Erros não são guardados.
- **O resultado é compartilhado entre todos os visitantes.** Passe como argumento tudo o que o altera, como a conta ou o idioma. Não leia cookies ou sessão dentro da função.
- Depois de `revalidate` segundos, o valor antigo ainda é enviado por até `stale` segundos (padrão: o mesmo prazo), enquanto um novo é produzido. Passado esse tempo, a leitura espera. Sem `revalidate`, o valor só muda por tag.
- `revalidateTag('produtos')`, em handlers e ações, descarta o valor. A leitura seguinte já traz o novo.
- `revalidateTag('produtos', 'max')` ainda envia o valor e as páginas antigas enquanto os novos são produzidos, sem ninguém esperar. O perfil é um nome de `life` ou `{ expire: 60 }`, em segundos, com limite de 30 dias. Passado o prazo, a leitura espera. Um processo que ainda não tem a página também espera por ela.
- `revalidatePath('/produtos/7')` refaz a página e os dados de `cache()` que ela lê. `revalidatePath('/produtos/[id]', 'page')` vale para todos os endereços da página, e `revalidatePath('/painel', 'layout')` para tudo o que está abaixo dela. Outra página que usa os mesmos dados continua como está.
- `revalidatePath`, `revalidateTag`, `updateTag` e `refresh` estão em `@tessurix/runtime` e valem em handlers, ações e em qualquer função que eles chamem. A resposta espera por elas, com ou sem `await`. Com `await updateTag('produtos')`, a leitura seguinte na mesma função já vê a mudança.
- Argumentos aceitam textos, números, booleanos, `null`, datas, listas, objetos simples, `Map`, `Set` e bytes, como `Uint8Array`. O retorno aceita os mesmos tipos. Cada leitura recebe uma cópia. Instâncias de classes voltam como objetos simples.
- Se uma função em cache lê outra, as tags da interna também atualizam a externa.
- Duas funções diferentes não podem usar a mesma `key`.

`life` escolhe um par pronto de `revalidate` e `stale`: `default`, `seconds`, `minutes`, `hours`, `days`, `weeks` ou `max`. Por exemplo, `cache(ler, { key: 'lista', life: 'hours' })` renova após 1 hora e ainda usa o valor antigo por até 1 dia enquanto busca o novo.

`cacheLife` em `_routes.server.ts` cria outros nomes ou troca os prontos, em segundos:

```ts
export const cacheLife = { blog: { revalidate: 900, stale: 86400 } }
```

`default` é renovado a cada 15 minutos, ou antes se uma função em cache lida por dentro pedir um prazo menor.

### Tags e prazo que dependem do resultado

`cacheTag()` e `cacheLife()` funcionam dentro de uma função de `cache()`, inclusive nas funções que ela chama:

```ts
import { cache, cacheLife, cacheTag } from '@tessurix/runtime'

export const artigo = cache(async (endereco: string) => {
  const artigo = await db.artigo(endereco)
  cacheTag('artigo:' + artigo.id, 'autor:' + artigo.autorId)
  cacheLife(artigo.publicado ? 'days' : { revalidate: 10, stale: 60 })
  return artigo
}, { key: 'artigo' })
```

As tags se somam às de `tags`. O prazo troca o das opções, e vale a última chamada. Fora de `cache()`, as duas causam um erro. Dentro de `privateCache()`, `cacheLife({ stale: 60 })` escolhe o tempo no navegador.

### Páginas estáticas e ISR

Uma página guardada herda as tags dos dados que leu: `revalidateTag('produtos')` atualiza os dados e as páginas que os usam, sem repetir as tags em `tags`. O prazo da página é o menor entre o `revalidate` dela e o dos dados que leu. Valem as tags encontradas no build e em cada nova geração.

### `fetch`

No servidor, `fetch` aceita as opções de cache do Next.js e usa o mesmo cache:

```ts
await fetch(url, { cache: 'force-cache' })
await fetch(url, { next: { revalidate: 60, tags: ['produtos'] } })
```

- Sem opções, a resposta não é guardada entre visitas. `revalidate: false` guarda sem prazo, e `0` ou `cache: 'no-store'` não guarda.
- Endereço, método, cabeçalhos e corpo separam as respostas. Um cabeçalho `authorization` diferente nunca recebe a resposta de outro. Só o status 200 é guardado.
- Depois do prazo, a resposta antiga é enviada por até 30 dias enquanto a nova é buscada. `revalidateTag` e o modo de rascunho funcionam como em `cache()`.
- Opções que se contradizem, como `no-store` com `revalidate: 60`, são ignoradas com um aviso no terminal.
- Dentro da mesma página, `GET` iguais viram uma só requisição, também entre layout, componentes e `Defer`. Passe um `signal` para repetir a requisição. Isso não acontece em handlers e ações.

### Componentes

```tsx
export const Menu = cache(async ({ idioma }: { idioma: string }) => <nav>…</nav>, { key: 'menu', revalidate: 3600 })
// na página: <Menu idioma="pt" />
```

O HTML do componente é guardado. Componentes `.client.tsx` funcionam dentro dele.

Um componente em cache pode receber `children` e outros elementos. Só o HTML em volta é guardado, e o que ele recebeu é desenhado a cada vez, até quando depende do visitante:

```tsx
const Moldura = cache(async ({ titulo, children }: { titulo: string; children?: Child }) => <section><h2>{titulo}</h2>{children}</section>, { key: 'moldura' })
// na página: <Moldura titulo="Conta"><Saldo /></Moldura>
```

Repasse os elementos sem ler o que há dentro deles. Funções não são aceitas como propriedade.

### Onde fica

Sem Redis, cada processo tem o seu cache, com limite de 64 MiB. Com `TESSURIX_REDIS_URL`, o cache é compartilhado e uma invalidação feita em outro processo aparece em até um segundo. Se o Redis ficar indisponível, as funções são executadas a cada leitura. Uma nova versão do aplicativo começa com o cache vazio. Um resultado acima de 8 MiB não é guardado.

## Regiões adiadas

```tsx
<main>
  <h1>Painel</h1>
  <Defer fallback={<p>Carregando pedidos</p>}>{() => <Pedidos />}</Defer>
  <Resumo />
  <Defer fallback={<p>Carregando vendas</p>}>{() => <Vendas />}</Defer>
</main>
```

A página e os layouts são enviados primeiro. Cada região entra no lugar dela quando fica pronta, em qualquer ordem, e pode conter outras. A página já responde a cliques antes da última região. Combine com `cache()` para ter várias partes estáticas e dinâmicas na mesma página.

- O conteúdo é uma função. Vale em `.server.tsx`, inclusive na navegação sem recarregar.
- Status, metadados, cookies e redirecionamentos são decididos antes da primeira região. Dentro dela, `redirect` conta como falha, e `notFound`, `forbidden` e `unauthorized` mostram a tela correspondente.
- Uma falha mostra `_error.server.tsx` só naquela região.
- Em páginas estáticas, ISR, componentes em cache e layouts, a região faz parte do HTML e a página espera por ela.
- Sem JavaScript, o texto alternativo permanece e as regiões aparecem no fim da página.

## Compressão

Páginas, dados, scripts e estilos a partir de 1 KiB saem em Brotli ou gzip, conforme o navegador. Quando um proxy ou CDN já comprime, desligue com `export const compress = false` em `_routes.server.ts`, ou com `TESSURIX_COMPRESS=0`, que não altera o projeto. Em desenvolvimento ela fica desligada. Na Vercel a opção é ignorada. Como em qualquer servidor com compressão, evite repetir na mesma resposta um segredo e um texto enviado pelo visitante. `text/event-stream` e respostas com `no-transform` não são alterados.

`/style.css` passou a ter ETag: o navegador guarda o arquivo e só confirma se mudou.

## CSS na página

Em produção, o CSS do projeto e o das fontes saem dentro do documento quando somam até 40 × 1024 caracteres. O primeiro conteúdo aparece sem esperar por outro pedido. A CSP continua sem `'unsafe-inline'`: ela libera só o hash desse CSS. Nas navegações internas o servidor envia o link, porque a página já tem o CSS. Quando esse CSS é pelo menos metade de uma página gerada a cada pedido, o servidor o comprime uma vez só, ao iniciar, e emenda o resto em gzip. Nas outras páginas, ele comprime tudo em Brotli, que fica menor.

O arquivo separado continua em uso quando o CSS da página ainda passa do limite, tem um `url()` relativo ou `@import`, ou quando `headers` ou o middleware escrevem outra `Content-Security-Policy`. Se um proxy troca a CSP depois do servidor, desligue com `export const inlineCss = false` em `_routes.server.ts`.

Quando as duas folhas ficam externas, o servidor entrega `/_tessurix-style.css` com o CSS do projeto seguido das fontes. O arquivo fica no mesmo diretório de `/style.css` para manter os endereços relativos. Os arquivos originais continuam disponíveis. Páginas com `stylesheet = false` recebem só as fontes. Sem fontes configuradas, o navegador continua usando `/style.css`. Em desenvolvimento as folhas ficam separadas para permitir a atualização ao editar.

### JavaScript em páginas de leitura

Ao abrir diretamente uma página de produção sem links, formulários, ilhas ou scripts adicionais, o navegador pode receber no HTML apenas o módulo que restaura o tema e acompanha a conexão. O servidor inclui o hash do módulo na CSP. Isso aumenta um pouco o HTML e evita o pedido de `/_tessurix/navigation.js`. Os bytes do módulo se repetem em cada abertura direta, mesmo com o cache aquecido.

A navegação interna mantém o módulo completo já carregado. O Tessurix também mantém a inicialização completa no desenvolvimento, com service worker, instrumentação do cliente, `assetPrefix`, `crossOrigin`, mapa de integridade, nonce, CSP personalizada ou CSS crítico manual com folha pendente. Se um proxy altera a CSP depois do servidor, preserve os hashes enviados.

### CSS automático por rota

Em produção, quando a folha completa passa do limite, o servidor procura regras de classes simples que não aparecem no HTML da rota. Por exemplo, pode retirar `.produto{padding:1rem}` de uma página de leitura. Uma lista como `.produto,.livro` fica inteira se qualquer uma das classes aparecer. O servidor mantém a ordem das regras, os seletores complexos, as variáveis, as animações e as fontes. Uma palavra no texto também pode fazer a regra ficar.

Se o resultado couber em 40 × 1024 caracteres com as fontes, a página recebe esse CSS no HTML, com o hash na CSP. Isso vale para todo o documento, inclusive abaixo da primeira tela e sem JavaScript. A folha completa é pedida quando o visitante aponta, toca ou dá foco a um link interno com prefetch por intenção. A antecipação respeita a economia de dados e redes 2G. Sem antecipação, o pedido começa na primeira navegação interna, em paralelo com o próximo documento. A troca espera a folha carregar, o que pode atrasar esse primeiro clique em uma rede lenta. As visitas seguintes reutilizam a folha.

O cálculo usa o HTML completo de páginas renderizadas no servidor. Páginas com ilhas, scripts adicionais, regiões independentes ou streaming mantêm o carregamento habitual. O mesmo vale no desenvolvimento, com outra CSP, com endereços relativos, com `@import` ou com `inlineCss = false`. Se código externo acrescenta classes depois que a página abre, use `export const criticalCss = false` nessa página para manter a folha completa.

### CSS crítico manual

Se a folha completa passa do limite, uma página de texto pode declarar as regras que precisa para exibir o conteúdo inicial. Em `src/pages/leitura.server.tsx`, por exemplo, exporte uma string com as mesmas regras que já estão em `src/style.css`.

```tsx
import { h } from '@tessurix/runtime'

export const criticalCss = `
  body { margin: 0; font: 18px/1.5 system-ui }
  main { max-width: 38rem; margin: auto; padding: 24px }
`

export default function Leitura() {
  return <main>Guia de leitura</main>
}
```

O Tessurix usa o texto que você fornece. Inclua o layout, o tema, as medidas e as regras responsivas visíveis na primeira tela. Se faltar uma regra, a página pode mudar de posição quando a folha completa entrar. Confira o CLS e o LCP em diferentes larguras antes de ativar em outras páginas.

Em produção, o HTML traz essas regras e as declarações das fontes com um hash na CSP. O navegador começa a baixar a folha completa com `preload`. O módulo de navegação ativa a folha e remove o trecho inicial quando ela estiver pronta. Sem JavaScript, o navegador aplica a folha completa por `noscript`. As navegações internas reutilizam a folha completa.

A opção não substitui o CSS pequeno já embutido. O caminho habitual continua em uso no desenvolvimento, com `inlineCss = false`, com `stylesheet = false`, com outra CSP ou quando o trecho inicial contém `@import`, endereços relativos ou passa de 40 × 1024 caracteres com as fontes.

### Medir com o Lighthouse

Com Chrome e o comando `lighthouse` no PATH, rode `pnpm bench:critical`. O benchmark cria páginas de produção com o mesmo texto e 2.500 regras adicionais, alterna a ordem do Tessurix com folha completa, CSS manual, CSS automático e do Next.js e grava as amostras em `critical-results.json`. São sete rodadas por página no perfil móvel padrão, com LCP, FCP e TBT em milissegundos e CLS sem unidade. A coluna `cssBytes` conta os bytes transferidos em pedidos de CSS separados. A coluna `jsBytes` conta os pedidos de scripts em bytes e `totalBytes` soma todas as transferências, inclusive o HTML com CSS e JavaScript embutidos. Use `ROUNDS` para escolher outra quantidade, no mínimo três, e `LIGHTHOUSE` para indicar o executável.

## Desenvolvimento

`tessurix dev` reaproveita os pacotes cujos arquivos não mudaram e verifica os tipos em outro processo. A página mostra a edição sem esperar por eles. **Um erro de tipo não segura mais a versão anterior:** ele aparece no terminal e em um painel no navegador até ser corrigido. `tessurix build` continua recusando o projeto.

Do salvamento até o servidor responder com a edição, em Linux, na mesma máquina e na mesma sessão. Medianas de 8 edições (antes) e 12 edições (agora):

| Aplicativo | Antes | Agora |
| --- | ---: | ---: |
| 1 rota | 1,56 s | 0,45 s |
| 60 rotas | 2,64 s | 0,93 s |

Depois disso, `tessurix dev` passou a compilar cada página só quando alguém a abre. Em um projeto com 70 páginas e rotas, convertido do Next.js, com medianas de 8 edições:

| | Antes | Agora |
| --- | ---: | ---: |
| Primeira página aberta | 7,4 s | 2,5 s |
| Edição com 1 página em uso | 3,4 s | 1,7 s |
| Edição com 12 páginas em uso | 3,4 s | 2,0 s |
| Primeira visita a outra página | 0,01 a 0,06 s | 0,14 a 0,43 s |
| Memória do servidor e do compilador | 201 MB | cerca de 310 MB |

No Next.js, a mesma edição leva cerca de 0,17 s, porque ele troca só o arquivo mudado sem abrir o servidor de novo.

O navegador consulta o servidor a cada 0,3 s, tempo que não está na tabela. As versões antigas criadas por `dev` são apagadas. `tessurix build` também reaproveita os pacotes, em [outra pasta](FERRAMENTAS.md).

## Build

Um projeto com 70 páginas e rotas, convertido do Next.js 16.3.3, em Linux com 4 núcleos e Node 22. Medianas de 5 builds, e de 3 com um arquivo mudado:

| Build | Tessurix antes | Tessurix agora | Next.js |
| --- | ---: | ---: | ---: |
| Sem cache | 18,8 s | 8,3 s | 16,4 s |
| Com cache, nada mudou | 18,8 s | 3,5 s | 4,6 s |
| Com cache, um componente mudou | 19,0 s | 4,5 s | 5,8 s |

Os dois conferem os tipos em todos os builds. Sem cache, as páginas são compiladas juntas, e um pacote que várias usam é lido uma vez só. O maior uso de memória desse build caiu de 2,6 GB para 1,6 GB.

## Comparação com o Next.js

`pnpm bench:latency` compila as duas aplicações de referência (`journal` e `workspace`) e alterna os servidores na mesma máquina, com o mesmo Redis e a mesma sessão. O resultado completo fica em `latency-results.json`.

Node 24.24.0, Intel(R) Xeon(R) Processor @ 2.30GHz com 4 núcleos, Next.js 16.5.3. Tempos em ms, com o corpo inteiro.

| Rota | Codificação | Paralelas | Tessurix p50 | Next.js p50 | Tessurix p95 | Next.js p95 | Tessurix p99 | Next.js p99 |
| --- | --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| API privada SaaS | gzip | 1 | 0,36 | 1,07 | 0,53 | 1,39 | 0,81 | 2,44 |
| API privada SaaS | gzip | 16 | 1,55 | 10,44 | 2,58 | 17,47 | 8,24 | 22,15 |
| API privada SaaS | nenhuma | 1 | 0,34 | 0,86 | 0,54 | 1,08 | 0,94 | 1,61 |
| API privada SaaS | nenhuma | 16 | 1,61 | 8,26 | 2,60 | 14,29 | 3,58 | 16,41 |
| artigo ISR | gzip | 1 | 0,36 | 0,89 | 0,54 | 1,23 | 0,78 | 1,80 |
| artigo ISR | gzip | 16 | 1,66 | 8,58 | 3,04 | 13,02 | 9,37 | 20,33 |
| artigo ISR | nenhuma | 1 | 0,30 | 0,62 | 0,46 | 0,83 | 0,74 | 1,28 |
| artigo ISR | nenhuma | 16 | 1,77 | 7,47 | 3,32 | 14,41 | 8,96 | 17,52 |
| formulário SaaS | gzip | 1 | 0,47 | 0,81 | 0,65 | 1,08 | 0,88 | 1,59 |
| formulário SaaS | gzip | 16 | 2,86 | 7,68 | 4,54 | 11,83 | 11,37 | 14,29 |
| formulário SaaS | nenhuma | 1 | 0,16 | 0,56 | 0,31 | 0,70 | 0,59 | 0,96 |
| formulário SaaS | nenhuma | 16 | 1,74 | 6,72 | 2,82 | 12,85 | 6,82 | 14,90 |

- Cada linha tem de 1.800 a 4.800 amostras por servidor. Uma execução anterior completa deu p95 menor para o Tessurix nas mesmas 12 linhas.
- São aplicações pequenas, em loopback, sem TLS, banco ou CDN. O resultado não prevê o comportamento de um produto em produção.
- As respostas não têm o mesmo tamanho: a página do Next.js inclui os dados do React. O Next.js comprime também respostas pequenas, o Tessurix não.
- A medição anterior, em `FASE-5.md`, tinha 100 amostras por rota, em um Core i5-1334U, e mostrou p95 pior no Tessurix. Ela não foi repetida naquela máquina.
- O primeiro acesso `STALE` relatado antes é esperado: um HTML gerado há mais tempo que `revalidate` já nasce vencido e é renovado nessa visita.

## Página de texto comparada com o Next.js

`node bench-next/content.mjs` monta a mesma página nos dois: texto em MDX, fonte Inter do Google, imagem de 1600 x 900, um botão interativo e `basePath`. O Next.js 16.5.3 usa `@next/mdx`, `next/font/google` e `next/image`. Rede de 1,6 Mbit/s com 150 ms de espera e CPU quatro vezes mais lenta. Medianas de 8 visitas sem cache, em ordem alternada, no Chromium:

| | Tessurix | Next.js |
| --- | --- | --- |
| Primeiro conteúdo | 396 ms | 544 ms |
| Maior conteúdo (LCP) | 396 ms | 1176 ms |
| O botão responde | 713 ms | 1791 ms |
| Movimento da página (CLS) | 0,0014 | 0,002 |
| JavaScript recebido | 10,9 kB | 145,2 kB |
| Total recebido | 97,3 kB | 232,8 kB |

O Next.js está na configuração padrão, com o CSS em um arquivo separado. Ele também pode embutir o CSS com `experimental.inlineCss`, o que não foi medido.
