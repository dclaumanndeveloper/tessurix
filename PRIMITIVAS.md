# Componentes do Radix UI

`@tessurix/react/primitives` traz as peças do [Radix UI](https://www.radix-ui.com/primitives), que formam o shadcn/ui, com código próprio e sem pacote externo. As partes, as propriedades, os atributos `data-*` e as variáveis de CSS têm os mesmos nomes. Por isso o seu `components/ui` continua igual, e só o endereço do import muda.

```tsx
import * as DialogPrimitive from '@tessurix/react/primitives/dialog'
import { Slot } from '@tessurix/react/primitives/slot'
```

Precisa de React, como o original. Veja [React](REACT.md). Para componentes com signals, sem React, use `@tessurix/ui`.

## O que já existe

| Endereço | Partes |
|---|---|
| `slot`, `label`, `separator`, `aspect-ratio`, `visually-hidden`, `accessible-icon`, `portal`, `direction` | As peças simples. `asChild` funciona em todas |
| `avatar`, `progress` | `Image` e `Fallback`; `Indicator` |
| `tabs` | `List`, `Trigger`, `Content` |
| `accordion`, `collapsible` | `Item`, `Header`, `Trigger`, `Content` |
| `switch`, `checkbox`, `radio-group` | `Thumb`, `Indicator`, `Item`. O valor vai com o formulário também antes de o JavaScript chegar |
| `toggle`, `toggle-group` | `Item` |
| `dialog`, `alert-dialog` | `Trigger`, `Portal`, `Overlay`, `Content`, `Title`, `Description`, `Close`; `Action` e `Cancel` |
| `popover`, `hover-card`, `tooltip` | `Trigger`, `Anchor`, `Portal`, `Content`, `Arrow`; `Provider` no `tooltip` |

Cada endereço exporta também o nome completo, como `DialogContent`, e os tipos, como `DialogContentProps`.

Os menus, `select`, `scroll-area`, `slider`, `toast`, `toolbar`, `navigation-menu` e `form` ainda não têm versão própria. Eles funcionam com o pacote original, ao lado destes.

## Tamanho

JavaScript comprimido que cada um acrescenta à página, sem contar o React:

| Componentes | Radix UI | Tessurix |
|---|---|---|
| `slot`, `label`, `separator`, `avatar`, `tabs`, `switch` e `radio-group` | 16,6 KB | 6,8 KB |
| `accordion` | 11,1 KB | 3,1 KB |
| `dialog` | 20,3 KB | 8,0 KB |
| `popover` | 31,9 KB | 12,4 KB |
| `tooltip` | 24,1 KB | 10,1 KB |
| `dialog`, `alert-dialog`, `popover`, `tooltip` e `hover-card` | 38,9 KB | 16,5 KB |

## Em um projeto do Next.js

`migrate-next` troca os imports de `@radix-ui/react-*` e do pacote `radix-ui`, e tira do `package.json` os que saíram de todos os arquivos.

Um pacote continua inteiro quando o projeto usa dele um nome que não existe aqui. Com o pacote `radix-ui`, isso vale para todos os componentes juntos: se o projeto também usa `Select` ou `DropdownMenu` por ele, nada é trocado.

`dialog`, `alert-dialog`, `popover`, `hover-card` e `tooltip` são trocados juntos ou não são trocados. Se o projeto usa um menu, `select`, `toast` ou `navigation-menu` do pacote original, ou o `vaul`, os cinco continuam no pacote.

## O que é diferente

- `createDialogScope`, `createTabsScope` e os outros `create*Scope` não existem. Eles servem para escrever outra biblioteca por cima do Radix. Quem os importa continua com o pacote.
- `loopFocus` do `Popover` não existe. O TypeScript aponta o erro.
- Não misture, uma dentro da outra, peças que abrem sobre a página vindas dos dois lugares. Com um `Select` do pacote original dentro de um `Dialog` próprio, a tecla Esc fecha os dois. `migrate-next` cuida disso: veja acima.
- Uma âncora dentro de um `<iframe>` com o conteúdo fora dele não é posicionada.
