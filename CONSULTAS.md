# Consultas no navegador

Prefira ler os dados no servidor: a página chega pronta e nada extra roda no navegador. Uma consulta serve para dados que mudam enquanto a página está aberta, listas que carregam aos poucos e alterações que aparecem antes da resposta.

`@tessurix/runtime/query` guarda as respostas, junta pedidos iguais, tenta de novo quando a rede falha e atualiza os dados quando o visitante volta à aba. Todas as ilhas da página usam o mesmo cache. O módulo não depende de nenhum pacote.

## Ler

```tsx
// src/pages/tarefas.client.tsx
import { useQuery } from '@tessurix/runtime/query'

interface Tarefa { id: number; texto: string }
export default function Tarefas({ primeiras }: { primeiras: Tarefa[] }) {
  const tarefas = useQuery({
    queryKey: ['tarefas'],
    queryFn: async (): Promise<Tarefa[]> => (await fetch('/api/tarefas')).json(),
    initialData: primeiras,
    staleTime: 60_000,
  })
  return <p>{tarefas.bind(({ data }) => `${data?.length ?? 0} tarefas`)}</p>
}
```

`useQuery` devolve um sinal com `data`, `error`, `isPending`, `isFetching` e `refetch`. Com `initialData`, o HTML do servidor já traz a lista, e o navegador só pede de novo depois de `staleTime`.

Passe uma função quando a chave depende de um sinal. Uma chave nova busca dados novos:

```ts
const busca = useQuery(() => ({ queryKey: ['busca', termo.get()], queryFn: () => procurar(termo.get()) }))
```

| Opção | Padrão | Para que serve |
|---|---|---|
| `staleTime` | 0 | Por quanto tempo a resposta vale sem novo pedido |
| `gcTime` | 5 minutos | Por quanto tempo fica guardada sem uso |
| `retry`, `retryDelay` | 3 tentativas, com espera crescente | O que fazer quando o pedido falha |
| `refetchInterval` | Desligado | Pedir de novo a cada tantos milissegundos |
| `refetchOnWindowFocus`, `refetchOnReconnect` | Ligados | Atualizar quando a aba ou a rede volta |
| `enabled` | `true` | Esperar uma condição |
| `select` | Nada | Escolher uma parte dos dados |
| `placeholderData` | Nada | O que mostrar enquanto a resposta não chega. `keepPreviousData` mantém a anterior |

## Mudar

```ts
import { queryClient, useMutation } from '@tessurix/runtime/query'

const nova = useMutation({
  mutationFn: (texto: string) => fetch('/api/tarefas', { method: 'POST', body: JSON.stringify({ texto }) }),
  onSettled: () => queryClient().invalidateQueries({ queryKey: ['tarefas'] }),
})
nova.mutate('Comprar pão')
```

`nova.state` é um sinal com `status`, `error` e `isPending`. Para mostrar a mudança antes da resposta, escreva em `onMutate` com `setQueryData`, devolva o valor de antes e recupere-o em `onError`.

## Muitas páginas

`useInfiniteQuery` junta páginas para "carregar mais". Os dados ficam em `data.pages`, e `fetchNextPage()` pede a próxima. `useIsFetching()` conta os pedidos em andamento.

`streamedQuery({ streamFn })` serve para respostas em partes, como as de um modelo de IA: `data` cresce a cada parte.

## Painel de desenvolvimento

`showQueryTools(queryClient())`, de `@tessurix/runtime/query-tools`, mostra as consultas da página, com botões para buscar, invalidar, reiniciar e remover. Em React, `<ReactQueryDevtools />` só aparece em `tessurix dev`.

## Em React

| Módulo | Nomes |
|---|---|
| `@tessurix/react/query` | Os do TanStack Query 5: `QueryClientProvider`, `useQuery`, `useSuspenseQuery`, `useInfiniteQuery`, `useQueries`, `useMutation`, `HydrationBoundary`, `dehydrate` e os outros |
| `@tessurix/react/query-tools` | `ReactQueryDevtools` e `ReactQueryDevtoolsPanel` |
| `@tessurix/react/swr` | Os do SWR 2: `useSWR`, `SWRConfig`, `useSWRConfig`, `useSWRInfinite`, `useSWRMutation`, `useSWRSubscription`, `useSWRImmutable`, `mutate` e `preload` |

Aqui `useSWR` e os outros são exportações com nome, e não padrão. No servidor, use `preloadOnServer` no lugar de `preload` para começar um pedido e entregá-lo em `cacheData`.

Cada ilha hidrata sozinha. O primeiro desenho dela usa os dados que o servidor tinha, mesmo que outra ilha já tenha recebido dados mais novos, e logo depois mostra os atuais.

## Vindo do Next.js

`tessurix migrate-next` troca `@tanstack/react-query`, `@tanstack/query-core`, `@tanstack/react-query-devtools` e `swr` por esses módulos, e os pacotes saem do `package.json`. O pacote original continua no projeto quando:

- outro pacote usa o mesmo cliente, como tRPC, `@tanstack/react-query-next-experimental` ou os que guardam o cache no disco;
- o código usa um nome sem equivalente: `QueriesObserver`, `timeoutManager` ou um middleware do SWR importado pelo nome;
- o código usa `require()`, ou `import * as` com um nome sem equivalente.
