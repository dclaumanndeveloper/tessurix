# Estado, endereço, tema e progresso

O que a maioria dos projetos instala à parte e o Tessurix já traz. Nada aqui depende de um pacote externo.

Cada parte tem duas entradas. `@tessurix/runtime/…` usa sinais e não leva o React ao navegador. `@tessurix/react/…` é para componentes React e tem os mesmos nomes do pacote que substitui, então só muda o `import`.

| Pacote | Com sinais | Em componentes React |
|---|---|---|
| `zustand` | `@tessurix/runtime/store` | `@tessurix/react/store` |
| `nuqs` | `@tessurix/runtime/search` | `@tessurix/react/search` |
| `next-themes` | `@tessurix/runtime/theme` | `@tessurix/react/theme` |
| `nextjs-toploader`, `nprogress` | `@tessurix/runtime/progress` | `@tessurix/react/progress` |
| `clsx`, `class-variance-authority` | `@tessurix/runtime/classes` | `@tessurix/runtime/classes` |

`migrate-next` troca esses pacotes sozinho e os tira do `package.json`. Se o projeto usa algo de um pacote que não existe aqui, o pacote continua no projeto inteiro. `nprogress` chamado direto pelo projeto não é trocado.

## Estado compartilhado

`signal()` basta para um componente. Quando várias ilhas usam o mesmo estado, crie uma loja:

```ts
// src/loja.ts
import { createStore, persist } from '@tessurix/runtime/store'

interface Loja {
  itens: string[]
  adiciona: (item: string) => void
}
export const loja = createStore<Loja>()(
  persist(
    (set, get) => ({
      itens: [],
      adiciona: (item) => set({ itens: [...get().itens, item] }),
    }),
    { name: 'loja', partialize: ({ itens }) => ({ itens }) },
  ),
)
```

```tsx
// src/pages/carrinho.client.tsx
import { h } from '@tessurix/runtime'
import { useStore } from '@tessurix/runtime/store'
import { loja } from '../loja.js'

export default function Carrinho() {
  const itens = useStore(loja, (agora) => agora.itens)
  return <button onClick={() => loja.getState().adiciona('livro')}>{itens.bind((lista) => lista.length + ' itens')}</button>
}
```

Em React, `create` devolve a loja como um hook: `const itens = useLoja((loja) => loja.itens)`.

| Função | Para que serve |
|---|---|
| `persist` | Guarda o estado em `localStorage`, ou em outro lugar com `createJSONStorage`. `version` e `migrate` tratam o que uma versão antiga guardou |
| `subscribeWithSelector` | `subscribe(parte, aviso)` só avisa quando a parte muda |
| `devtools` | Mostra cada mudança no Redux DevTools. Só funciona em desenvolvimento, a não ser com `enabled` |
| `immer` | `set()` recebe um rascunho para mudar: `set((loja) => { loja.itens.push(item) })`. Vem de `@tessurix/runtime/small/zustand-immer` |
| `combine`, `redux` | Tipos tirados do estado inicial, e estado que só muda por `dispatch` |
| `shallow`, `useShallow` | Compara listas e objetos pelos itens |

O HTML do servidor e a primeira tela usam o estado inicial, e o que estava guardado aparece logo depois. No servidor, a loja é a mesma para todos os visitantes: não ponha nela dados de uma pessoa.

## Estado no endereço

Filtros, abas e páginas ficam na busca do endereço, com tipos. O link copiado abre a mesma tela.

```ts
// src/filtros.ts
import { createLoader, createSerializer, parseAsInteger, parseAsString } from '@tessurix/runtime/search'

export const filtros = { q: parseAsString.withDefault(''), pagina: parseAsInteger.withDefault(1) }
export const leFiltros = createLoader(filtros)
export const href = createSerializer(filtros)
```

```tsx
// No servidor
const { q, pagina } = leFiltros(query)
const proxima = href('/produtos', { q, pagina: pagina + 1 })
```

```tsx
// Em uma ilha
const [estado, muda] = useQueryStates(filtros, { shallow: false })
return <input value={estado.bind(({ q }) => q)} onInput={(event) => muda({ q: (event.target as HTMLInputElement).value, pagina: null }, { limitUrlUpdates: debounce(300) })} />
```

O estado muda na hora, e o endereço, no ritmo de `limitUrlUpdates`. Um valor igual ao padrão sai do endereço, e um valor que não é aceito vira o padrão.

| Opção | Efeito | Padrão |
|---|---|---|
| `shallow: false` | Pede a página de novo ao servidor | Só o navegador muda |
| `history: 'push'` | Cada mudança é um passo do botão Voltar | `replace` |
| `scroll` | Volta ao começo da página | `false` |
| `limitUrlUpdates` | `throttle(ms)` ou `debounce(ms)` | `throttle(50)` |
| `clearOnDefault: false` | Mantém o valor padrão no endereço | `true` |

Há leitores para texto, número, data, `boolean`, listas, valores fixos e JSON (`parseAsJson`, com uma função ou um schema do Zod). Para os seus, use `createParser({ parse, serialize })`. `useQueryState('q')` cuida de um nome só.

## Tema claro e escuro

```tsx
// src/pages/_layout.server.tsx
import { Theme } from '@tessurix/runtime/theme'

export default function Layout({ children }: { children: Child }) {
  return <div><Theme disableTransitionOnChange />{children}</div>
}
```

O tema entra antes da primeira pintura, então a página não pisca. A escolha fica guardada, passa às outras abas, e `system` segue o aparelho. O CSS usa o atributo do `<html>`: `[data-theme='dark']`, ou `.dark` com `attribute="class"`.

```tsx
const { state, setTheme } = useTheme()
return <button onClick={() => setTheme('dark')}>{state.bind(({ resolvedTheme }) => resolvedTheme ?? '')}</button>
```

Em React, use `ThemeProvider` e `useTheme`, com as opções do `next-themes`.

## Barra de progresso

```ts
// src/pages/_instrumentation.client.ts
import { showProgress } from '@tessurix/runtime/progress'

showProgress({ color: '#0a7', delay: 100 })
```

A barra aparece quando uma página demora a chegar. Para outras esperas, chame `progress.start()` e `progress.done()`. Em React, ponha `<ProgressBar />` no layout.

## Classes

`clsx` junta classes e ignora valores vazios. `cva` monta as variantes de um componente:

```ts
import { cva, type VariantProps } from '@tessurix/runtime/classes'

const botao = cva('rounded px-3', {
  variants: { tom: { claro: 'bg-white', forte: 'bg-black text-white' } },
  defaultVariants: { tom: 'claro' },
})
botao({ tom: 'forte', class: 'mt-2' })
```
