# Tabelas e listas longas

O `@tanstack/react-table` 8, o `@tanstack/react-virtual`, o `react-window` e o `react-virtuoso`, com código próprio e sem pacote externo. Os nomes, as propriedades, os tipos e os atributos são os mesmos. `migrate-next` faz a troca.

| Pacote | No Tessurix |
|---|---|
| `@tanstack/react-table` 8 | `useReactTable`, `flexRender` e os modelos de linha, de `@tessurix/react/table-classic` |
| `@tanstack/table-core` 8 | `createTable`, sem React, de `@tessurix/runtime/table-classic` |
| `@tanstack/react-virtual` 3 | `useVirtualizer` e `useWindowVirtualizer`, de `@tessurix/react/virtual` |
| `@tanstack/virtual-core` 3 | `Virtualizer`, sem React, de `@tessurix/runtime/virtual` |
| `react-window` 2 | `List`, `Grid` e os hooks, de `@tessurix/react/window` |
| `react-window` 1 | `FixedSizeList`, `VariableSizeList`, `FixedSizeGrid` e `VariableSizeGrid`, de `@tessurix/react/window-classic` |
| `react-virtuoso` 4 | `Virtuoso`, `GroupedVirtuoso`, `TableVirtuoso` e `VirtuosoGrid`, de `@tessurix/react/virtuoso` |

Em um projeto sem React, use `data-table` de `@tessurix/ui`, que é feito com o mesmo código de tabela.

## Tabela

```tsx
import { type ColumnDef, flexRender, getCoreRowModel, getSortedRowModel, useReactTable } from '@tessurix/react/table-classic'

type Pedido = { id: number; cliente: string; total: number }
const colunas: ColumnDef<Pedido>[] = [
  { accessorKey: 'cliente', header: 'Cliente' },
  { accessorKey: 'total', header: 'Total', cell: ({ row }) => `R$ ${row.original.total.toFixed(2)}` },
]

export function Pedidos({ pedidos }: { pedidos: Pedido[] }) {
  const tabela = useReactTable({ data: pedidos, columns: colunas, getCoreRowModel: getCoreRowModel(), getSortedRowModel: getSortedRowModel() })
  return (
    <table>
      <thead>
        {tabela.getHeaderGroups().map((grupo) => (
          <tr key={grupo.id}>
            {grupo.headers.map((titulo) => (
              <th key={titulo.id}>
                <button onClick={titulo.column.getToggleSortingHandler()}>{flexRender(titulo.column.columnDef.header, titulo.getContext())}</button>
              </th>
            ))}
          </tr>
        ))}
      </thead>
      <tbody>
        {tabela.getRowModel().rows.map((linha) => (
          <tr key={linha.id}>{linha.getVisibleCells().map((celula) => <td key={celula.id}>{flexRender(celula.column.columnDef.cell, celula.getContext())}</td>)}</tr>
        ))}
      </tbody>
    </table>
  )
}
```

Ordenação, filtros, busca com nota, valores únicos, grupos, soma por grupo, linhas que abrem, seleção, colunas e linhas presas, largura, ordem e páginas funcionam como na versão 8. Os tipos que o projeto acrescenta com `declare module` também, com o novo nome do módulo.

## Lista longa

`Virtuoso` mede cada linha sozinho e só desenha as que aparecem:

```tsx
import { Virtuoso } from '@tessurix/react/virtuoso'

export function Conversa({ mensagens }: { mensagens: { id: string; texto: string }[] }) {
  return (
    <Virtuoso
      style={{ height: 400 }}
      data={mensagens}
      initialTopMostItemIndex={mensagens.length - 1}
      followOutput="smooth"
      itemContent={(_, mensagem) => <p>{mensagem.texto}</p>}
    />
  )
}
```

Com `useVirtualizer`, o HTML é todo seu. Com `react-window`, a altura das linhas vem de você, e o código é o menor dos três.

## O que muda

O mesmo código rodou com o pacote e com o módulo próprio no Chromium, em milhares de sequências sorteadas de rolagem, saltos e mudança de dados. A tabela, o `react-virtual` e o `react-window` deram o mesmo resultado em todas.

No `Virtuoso`, cerca de 1 em cada 200 comparações termina com outra posição, quase sempre com várias opções de início juntas ou linhas acrescentadas antes das que já foram medidas. Estas diferenças são de propósito:

- A lista vai para `initialTopMostItemIndex` um quadro depois de medir, e não quatro.
- Uma lista que rola com a página chega ao fim de verdade. O original para antes quando há conteúdo acima dela.
- Uma grade com `restoreStateFrom` volta para onde estava. O original às vezes fica em branco.
- `fixedItemHeight` já vale no HTML do servidor.
- Uma propriedade retirada volta ao valor padrão.
- `rangeChanged` e `totalListHeightChanged` podem ser chamados menos vezes no caminho até a mesma posição.

Os avisos que os pacotes escrevem no console durante o desenvolvimento não existem aqui, e a opção `debug` do `react-virtual` não faz nada. O Safari do iPhone ainda não foi testado.

## Tamanho

Sem o React, comprimido com gzip:

| O que a página importa | Pacote | Tessurix |
|---|---|---|
| `useReactTable` com filtro, ordem e páginas | 14,4 KB | 11,4 KB |
| `useVirtualizer` | 13,7 KB | 9,9 KB |
| `List`, do `react-window` 2 | 6,5 KB | 5,0 KB |
| `FixedSizeList`, do `react-window` 1 | 3,3 KB | 2,1 KB |
| `Virtuoso` | 21,7 KB | 11,5 KB |
| `VirtuosoGrid` | 21,7 KB | 7,1 KB |

## Em um projeto do Next.js

`migrate-next` troca os imports e tira os pacotes do `package.json`, com `@types/react-window`. Para o `react-window`, ele olha a versão que o projeto declara. O pacote fica quando:

- a tabela é da versão 9, que tem outra forma de montar a tabela, ou é anterior à 8;
- outra biblioteca do projeto pede o mesmo pacote;
- o projeto usa um nome que não está aqui, como `memo` ou `debounce` de `@tanstack/react-virtual`.
