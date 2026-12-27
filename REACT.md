# React no Tessurix

`@tessurix/react` permite usar componentes e bibliotecas React em um projeto Tessurix. O pacote é opcional: um projeto sem ele não instala nem envia React ao navegador. `pnpm test:react` verifica os contratos desta página em um aplicativo instalado.

```sh
pnpm add @tessurix/react react react-dom
pnpm add -D @types/react @types/react-dom
```

## Um componente interativo

Arquivos escritos para React começam com dois comentários, que dizem ao TypeScript qual JSX usar:

```tsx
/** @jsxRuntime automatic */
/** @jsxImportSource react */
import { useState } from 'react'

export function Contador({ inicio }: { inicio: number }) {
  const [n, setN] = useState(inicio)
  return <button type="button" onClick={() => setN(n + 1)}>{n}</button>
}
```

A ponte fica em um arquivo `.client.tsx` dentro de `src/pages`:

```tsx
import { reactComponent } from '@tessurix/react'
import { Contador } from '../components/contador.js'

export default reactComponent(Contador)
```

A página usa `<Contador inicio={2} />` como qualquer componente de cliente. O servidor envia o HTML pronto e o navegador hidrata. As propriedades precisam ser JSON ou elementos.

Em uma página `.server.tsx`, `reactComponent` fora de um arquivo `.client.tsx` gera somente HTML, sem JavaScript. Com o nome de uma tag, como `reactComponent('div')`, a página pode usar `dangerouslySetInnerHTML`. O conteúdo não é tratado: use apenas HTML confiável.

## Páginas inteiras em React

Um componente que espera `params` e `searchParams` como promessas, como uma página do Next.js com `"use client"`, vira uma ilha com `pageView`:

```tsx
// src/pages/react/cliente.client.tsx
import { pageView, reactComponent } from '@tessurix/react'
import Cliente from '../../components/cliente.js'

export default reactComponent(pageView(Cliente))
```

```tsx
// src/pages/cliente/[id]/index.server.tsx
import { h, searchValues, type ServerProps } from '@tessurix/runtime'
import Cliente from '../../react/cliente.client.js'

export default function Page({ params, query }: ServerProps) {
  return <Cliente params={params} query={searchValues(query)} />
}
```

`use(params)` responde na hora, sem mostrar o conteúdo de espera.

## Componentes que contam os filhos

Os filhos de uma ilha chegam como um só bloco. Para um carrossel ou uma lista de passos, que usa `Children.map` ou `Children.count`, peça um item para cada filho:

```tsx
export default reactComponent(Carrossel, { children: 'list' })
```

`cloneElement` sobre esses itens não muda as propriedades do que a página desenhou, porque ele já é HTML.

## React Compiler

O compilador guarda sozinho o que `useMemo`, `useCallback` e `memo` guardariam. Ele é opcional:

```sh
pnpm add -D babel-plugin-react-compiler @babel/core@7
```

```json
{ "tessurix": { "reactCompiler": true } }
```

Só passam por ele os arquivos do projeto escritos para React. `{ "compilationMode": "annotation" }` compila apenas as funções com `'use memo'`, e `'use no memo'` deixa uma de fora. Componentes do Tessurix não precisam dele: um sinal muda só o texto ou o atributo que o usa.

`import Marca from './marca.svg?react'` traz um SVG como componente React, sem o SVGR. Veja `APLICACOES.md`.

## Navegação, links e imagens

| Import | Conteúdo |
|---|---|
| `@tessurix/react/navigation` | `useRouter`, `usePathname`, `useSearchParams`, `useParams`, `useOffline`, `useServerInsertedHTML`, `ServerInsertedHTMLContext` |
| `@tessurix/react/link` | `Link`, com navegação sem recarregar, e `useLinkStatus` |
| `@tessurix/react/form` | `Form` de busca, com navegação sem recarregar |
| `@tessurix/react/dynamic` | `dynamic`, com `ssr` e `loading`, para código carregado depois |
| `@tessurix/react/image` | `Image` e `getImageProps`, com os tamanhos gerados pelo Tessurix |
| `@tessurix/react/error` | `catchError`, para tratar um erro dentro do componente |

Os nomes lembram o Next.js para facilitar a conversão, mas os contratos são os do Tessurix.

Para uma aplicação toda em React, com `_app`, `getServerSideProps` e `useRouter().query`, veja [PAGES.md](PAGES.md).

### Erros dentro do componente

```tsx
import { catchError, type ErrorInfo } from '@tessurix/react/error'

const Limite = catchError(({ titulo }: { titulo: string }, { reset }: ErrorInfo) => (
  <p>{titulo} <button onClick={reset}>Tentar de novo</button></p>
))
```

`<Limite titulo="Não foi possível abrir o gráfico"><Grafico /></Limite>` mostra o aviso no lugar do gráfico. `retry` também busca os dados da página outra vez.

### CSS em JavaScript

Bibliotecas como `styled-components` funcionam com `useServerInsertedHTML`, com o mesmo registro usado no Next.js. O CSS chega com o HTML do servidor. A CSP aceita só esse CSS, por hash, sem `'unsafe-inline'`. Um registro no layout, em volta de `children`, vale para os componentes das páginas também.

O Emotion também funciona sem registro. Na mesma região, o CSS dele chega em um só `<style>`.

Pacotes que escrevem CSS ou scripts na página, como `sonner`, `next-themes` e os componentes do Radix, funcionam sem `'unsafe-inline'`:

- `<style>` e `<script>` escritos no código de um componente React entram na CSP por hash. O script do `next-themes` roda antes da primeira pintura.
- Um `<style>` que o código cria no navegador tem as regras aplicadas uma a uma. O texto aparece em `textContent`, mas não no HTML da página.
- O mesmo elemento vindo do HTML de um visitante, inclusive quando um pacote o transforma em elemento React, continua bloqueado.
- `createElement(tipo, …)` com o nome em uma variável, e propriedades passadas só com `{...props}` em `createElement`, também ficam bloqueados. Escreva `<style>` direto no código.

## Ações do servidor

```ts
// src/lib/recados.server.ts
import { revalidatePath } from '@tessurix/react/actions-server'
export async function salvar(form: FormData) {
  await banco.inserir(String(form.get('texto')))
  revalidatePath('/recados')
}
```

```ts
// src/pages/api/recados.server.ts
import { actionHandler } from '@tessurix/react/actions-server'
import * as acoes from '../../lib/recados.server.js'
export const POST = actionHandler(acoes, { authorize: (nome, contexto) => contexto.user !== null })
```

```ts
// src/lib/recados.ts, usado pelo componente
import { serverAction } from '@tessurix/react/actions'
import type * as acoes from './recados.server.js'
export const salvar = serverAction<typeof acoes.salvar>('/api/recados', 'salvar')
```

Cada função exportada vira um endereço público, por isso `authorize` é obrigatório. Os argumentos chegam do navegador e podem ter sido alterados: valide todos dentro da ação. O limite padrão é de 1 MiB por chamada.

### Ação recebida como propriedade

Um componente do servidor também pode entregar a ação a uma ilha, sem arquivo de rota:

```tsx
// src/pages/recados.server.tsx
import { clientAction, h, revalidatePath } from '@tessurix/runtime'
import Recado from './recado.client.js'

const apagar = clientAction(
  async (id: string, motivo: string) => {
    await banco.apagar(id, motivo)
    revalidatePath('/recados')
  },
  { key: 'apagar-recado', authorize: ({ user }) => user !== null },
)

export default async function Recados() {
  const recados = await banco.listar()
  return <ul>{recados.map((recado) => <Recado texto={recado.texto} data={recado.data} aoApagar={apagar.with(recado.id)} />)}</ul>
}
```

Na ilha, `aoApagar` é uma função comum: `await aoApagar('repetido')`. Funciona em `<form action>`, em `useActionState` e em ilhas com sinais. O visitante não lê nem muda os valores de `with()`. Os outros argumentos vêm do navegador e precisam de validação. A mesma ação também serve em `Form` de uma página do servidor.

### Valores

As propriedades das ilhas, os argumentos das ações e as respostas aceitam `Date`, `Map`, `Set`, `BigInt`, `undefined`, `ArrayBuffer` e vetores de bytes, além de JSON. Arquivos e `FormData` vão só do navegador para o servidor. O navegador baixa o leitor desses valores só nas páginas que os usam nas propriedades.

### Elementos

Uma ação pode devolver elementos, sozinhos ou dentro de listas e objetos. O servidor desenha o HTML, e as ilhas que estiverem nele começam a funcionar quando ele entra na página:

```tsx
// src/pages/busca.server.tsx
const buscar = clientAction(async (texto: string) => <Resultado item={await banco.buscar(texto)} />, {
  key: 'buscar',
  authorize: () => true,
})
export default () => <Busca buscar={buscar} />
```

```tsx
// src/pages/busca.client.tsx
export default reactComponent(({ buscar }: { buscar: (texto: string) => Promise<ReactNode> }) => {
  const [resultado, setResultado] = useState<ReactNode>(null)
  return <><button onClick={async () => setResultado(await buscar('mesa'))}>Buscar</button>{resultado}</>
})
```

- O navegador não baixa o código dos componentes do servidor.
- Em `useActionState`, os elementos do estado anterior voltam na resposta como estavam. Eles não podem ir dentro de outro elemento: devolva uma lista, como `[...antes, <Fala />]`.
- A resposta chega inteira: a ação espera pelos componentes assíncronos.
- Em uma ilha com sinais, mostre a resposta com `controlled(sinal, (item) => item)`.

### Promessas

Uma propriedade também pode ser uma promessa. A página não espera por ela, e o componente a lê com `use()`:

```tsx
// src/pages/produto.server.tsx
export default async function Produto() {
  return <Avaliacoes lista={banco.avaliacoes()} />
}
```

```tsx
// src/pages/avaliacoes.client.tsx
function Lista({ lista }: { lista: Promise<Avaliacao[]> }) {
  return use(lista).map((item) => <p key={item.id}>{item.texto}</p>)
}
export default reactComponent(({ lista }: { lista: Promise<Avaliacao[]> }) => (
  <Suspense fallback="Carregando…"><Lista lista={lista} /></Suspense>
))
```

O visitante vê o `fallback`, já pode usar o resto do componente e recebe o valor na mesma resposta. Em uma página guardada, o HTML já sai completo. Quando a página se atualiza, o conteúdo anterior fica na tela até o novo valor chegar.

- Sem `<Suspense>` em volta de `use()`, a página espera pela promessa.
- Se a promessa falha, o navegador recebe um erro genérico, que um limite de erro do React pode tratar. O erro original fica só no servidor.
- Uma promessa em `children` é tratada como conteúdo. Nas outras propriedades ela é um dado e não pode trazer elementos: para isso, passe `<Componente />`.
- Em uma ilha com sinais, use `lista.then()` dentro de um `effect`.

### Consultas com `<Suspense>`

Um componente também pode pedir os dados enquanto é desenhado, com `useSuspenseQuery()` do Apollo ou do TanStack Query, por exemplo. O servidor espera pela resposta, e o HTML já sai com ela. Se a biblioteca usa `useServerInsertedHTML()` para levar os dados ao navegador, como o `ApolloNextAppProvider`, ele não pede de novo.

- Para a página não esperar, ponha a ilha dentro de `Defer`: o visitante vê o `fallback` e recebe o resto na mesma resposta.
- O servidor espera até 10 segundos. Depois disso, ou se a consulta falhar, ele envia o `fallback` do `<Suspense>`, e o navegador tenta de novo.
- Em uma navegação interna o conteúdo chega pronto, e o navegador busca os dados outra vez para a biblioteca.
- Com `cacheComponents`, um `fetch` sem cache nesse componente fica fora da parte estática, como nos componentes do servidor.

## Limites

- Não há React Server Components. Pacotes que importam `next/navigation`, `next/link`, `next/image`, `next/dynamic`, `next/script`, `next/form`, `next/head`, `next/router`, `next/headers`, `next/cache`, `next/server`, `next/web-vitals` ou `next/constants` recebem os equivalentes do Tessurix. Um pacote que chama `next/font` não tem equivalente.
- Um pacote pode trazer arquivos com `"use server"` no topo, como o do Clerk. O navegador chama as funções que usa em `/api/_tessurix`, e o pacote decide quem pode chamar, como no Next.js. O arquivo precisa ser um módulo ES: em CommonJS o build para com um erro. Um `"use server"` escrito dentro de uma função do pacote não vira ação.
- Um contexto React passa de uma ilha para as que estão nos filhos dela, inclusive do layout para as páginas, como no Next.js. Cada ilha ainda é uma raiz React separada: um evento não sobe de uma ilha para a de fora, e um limite de erro só cobre a ilha em que está.
- Um módulo com estado, como uma store ou `createContext`, é o mesmo em todas as ilhas. Um módulo só com funções e constantes simples pode ter uma cópia em cada arquivo.
- Os filhos recebidos de uma página Tessurix aparecem uma única vez dentro do componente.
- Formulários com função em `action` precisam de JavaScript. Para funcionar sem ele, use `defineAction` e `Form`.
- Quando a mesma página recebe dados novos (uma ação, `router.refresh()`, outra consulta no endereço), as ilhas React recebem as propriedades e os filhos novos e mantêm o estado, o foco e os campos. Para começar de novo, mude a `key` do componente. Enquanto uma região `Defer` espera, ela continua mostrando os dados anteriores. Ao navegar para outra página, ilhas dentro de um layout que imprime `path` começam de novo.
- Páginas guardadas no build são geradas sem os parâmetros da busca. `useSearchParams` recebe o valor depois da hidratação.
- Em desenvolvimento as ilhas rodam no Strict Mode do React, que repete os efeitos para mostrar os que não se limpam. `export const reactStrictMode = false` em `_routes.server.ts` desliga.
- React e ReactDOM são enviados uma vez e compartilhados pelas ilhas. Só as páginas com ilhas React carregam o arquivo.
