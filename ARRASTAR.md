# Arrastar e soltar

`@tessurix/runtime/drag` arrasta elementos com o mouse, o dedo e o teclado: listas que mudam de ordem, quadros com colunas e áreas de soltar. Não usa pacotes externos.

## Listas

```tsx
import { h, List, signal } from '@tessurix/runtime'
import { useSortable } from '@tessurix/runtime/drag'

export default function Tarefas() {
  const tarefas = signal([{ id: 1, nome: 'Pagar' }, { id: 2, nome: 'Enviar' }])
  const lista = useSortable(tarefas, { onChange: (novas) => console.log(novas) })
  return <List as="ul" each={tarefas} by={(tarefa) => tarefa.id}>
    {(tarefa) => <li ref={lista.item(tarefa.id)}>{tarefa.nome}</li>}
  </List>
}
```

O sinal muda sozinho quando o visitante solta o item. Os outros abrem espaço com uma animação, e a página rola quando o item chega perto da borda.

Com o teclado, Espaço pega e solta, as setas movem e Esc cancela. O leitor de tela anuncia cada passo, em português quando a página tem `<html lang="pt-BR">` e em inglês nas outras. Para outros textos, use `accessibility`.

## Quadros

As listas de um mesmo `useDrag()` trocam itens entre si:

```tsx
const quadro = useDrag({ copy: true, sensors: sortSensors, collisionDetection: closestCorners })
const fazer = quadro.sortable(tarefasFazer, { name: 'fazer' })
const feitas = quadro.sortable(tarefasFeitas, { name: 'feitas' })

<div ref={feitas.ref}>
  <List as="ul" each={tarefasFeitas} by={(tarefa) => tarefa.id}>
    {(tarefa) => <li ref={feitas.item(tarefa.id)}>{tarefa.nome}</li>}
  </List>
</div>
```

O `ref` da lista permite soltar nela quando está vazia. Esc devolve os itens para onde estavam. `copy: true` arrasta uma cópia do elemento, que não é cortada por colunas com rolagem.

## Arrastar para uma área

```tsx
const { draggable, droppable, active } = useDrag({
  onDragEnd: ({ active, over }) => over && mover(active.id, over.id),
})

<div ref={draggable('foto', { handle: '.alca' })}><span class="alca">⠿</span> Foto</div>
<div ref={droppable('album')}>Álbum</div>
```

| Opção | O que faz |
|---|---|
| `handle` | O seletor da parte que começa o movimento. Sem ela, é o elemento todo |
| `disabled` | `true` ou um sinal: o elemento não sai do lugar, ou a área não recebe |
| `data` | Um dado seu, que chega nos eventos em `active.data.current` |
| `sensors` | O que começa o movimento. `sortSensors` só começa depois de alguns pixels, e os cliques nos botões do item continuam |
| `collisionDetection` | Como achar a área: `rectIntersection`, `closestCenter`, `closestCorners`, `pointerWithin` ou uma função sua |
| `modifiers` | Limites do movimento, como `restrictToVerticalAxis`, `restrictToParentElement` e `createSnapModifier(20)` |
| `strategy` | Como os itens abrem espaço: `rectSortingStrategy` em grades e `verticalListSortingStrategy` em listas com alturas diferentes |
| `dropAnimation` | A animação de soltar a cópia. `null` tira |

No CSS, `[data-dragging]` é o elemento que se move, `[data-over]` é a área embaixo dele e `[data-drag-copy]` é a cópia. No celular, ponha `touch-action: none` no elemento ou na alça, para o dedo não rolar a página.

Quando o visitante pede menos movimento no sistema, os itens mudam de lugar sem animar.

## Em React

`@tessurix/react/drag` tem os nomes dos quatro pacotes do dnd-kit: `DndContext`, `DragOverlay`, `useDraggable`, `useDroppable`, `useSensors`, `SortableContext`, `useSortable`, `arrayMove`, `CSS`, `restrictToVerticalAxis` e os outros.

```tsx
import { arrayMove, CSS, DndContext, SortableContext, useSortable } from '@tessurix/react/drag'
```

`tessurix migrate-next` troca os pacotes:

| Pacote | Versões |
|---|---|
| `@dnd-kit/core` | 6 em diante |
| `@dnd-kit/sortable` | 7 em diante |
| `@dnd-kit/modifiers` | 6 em diante |
| `@dnd-kit/utilities` | 3 em diante |

Diferenças dos originais:

- A página não cresce sem fim quando o item é levado além da borda: a rolagem automática para no fim do conteúdo.
- Os textos do leitor de tela saem em português nas páginas em português.

`@dnd-kit/react`, a versão nova com outros nomes, continua como pacote. Os quatro pacotes também ficam no projeto quando a versão de um deles é mais antiga, quando o código usa um nome sem equivalente ou com `require()`.
