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
| `dropdown-menu`, `context-menu`, `menubar` | `Trigger`, `Content`, `Item`, `CheckboxItem`, `RadioItem`, `Sub` e as outras; `Menu` no `menubar` |
| `select` | `Trigger`, `Value`, `Content`, `Viewport`, `Item`, `ItemText` e as outras, com `position` igual a `item-aligned` ou `popper`. O valor vai com o formulário |
| `navigation-menu` | `List`, `Item`, `Trigger`, `Content`, `Link`, `Indicator`, `Viewport`, `Sub` |
| `toast` | `Provider`, `Viewport`, `Title`, `Description`, `Action`, `Close` |
| `slider`, `scroll-area` | `Track`, `Range`, `Thumb`; `Viewport`, `Scrollbar`, `Thumb`, `Corner` |
| `toolbar`, `form` | `Button`, `Link`, `ToggleGroup`; `Field`, `Label`, `Control`, `Message`, `ValidityState`, `Submit` |

Cada endereço exporta também o nome completo, como `DialogContent`, e os tipos, como `DialogContentProps`.

São os 33 componentes do pacote `radix-ui`. Ficam de fora só `unstable_DismissableLayer`, `unstable_OneTimePasswordField` e `unstable_PasswordToggleField`, que ele ainda chama de instáveis.

## Tamanho

JavaScript comprimido que cada um acrescenta à página, sem contar o React:

| Componentes | Radix UI | Tessurix |
|---|---|---|
| `slot`, `label`, `separator`, `avatar`, `tabs`, `switch` e `radio-group` | 16,6 KB | 6,9 KB |
| `accordion` | 11,1 KB | 3,1 KB |
| `dialog` | 20,3 KB | 8,1 KB |
| `popover` | 31,9 KB | 12,4 KB |
| `tooltip` | 24,1 KB | 10,1 KB |
| `dropdown-menu` | 38,5 KB | 16,8 KB |
| `select` | 39,1 KB | 17,4 KB |
| `navigation-menu` | 17,4 KB | 7,8 KB |
| `toast` | 17,6 KB | 6,5 KB |
| `slider` | 13,5 KB | 5,4 KB |
| `scroll-area` | 9,5 KB | 4,4 KB |
| `toolbar` | 11,5 KB | 3,7 KB |
| `form` | 6,9 KB | 3,2 KB |
| `dialog`, `alert-dialog`, `popover`, `tooltip`, `hover-card`, `dropdown-menu` e `select` | 56,2 KB | 27,8 KB |
| Todos os 33 | 90,6 KB | 50,4 KB |

## Em um projeto do Next.js

`migrate-next` troca os imports de `@radix-ui/react-*` e do pacote `radix-ui`, e tira do `package.json` os que saíram de todos os arquivos.

Um pacote continua inteiro quando o projeto usa dele um nome que não existe aqui. Com o pacote `radix-ui`, isso vale para todos os componentes juntos.

O que abre sobre a página é trocado junto ou não é trocado: `dialog`, `alert-dialog`, `popover`, `hover-card`, `tooltip`, os menus, `select`, `navigation-menu`, `toast` e o `Drawer` do `vaul`. Se o projeto usa `@radix-ui/react-dismissable-layer` diretamente, todos eles continuam no pacote.

## O que é diferente

- Um `Dialog` aberto sem `Trigger` devolve o foco para onde ele estava. No original, o foco se perde.
- `createDialogScope`, `createTabsScope` e os outros `create*Scope` não existem. Eles servem para escrever outra biblioteca por cima do Radix. Quem os importa continua com o pacote.
- `loopFocus` do `Popover` não existe. O TypeScript aponta o erro.
- Não misture, uma dentro da outra, peças que abrem sobre a página vindas dos dois lugares. Com um `Dialog` do original dentro de um próprio, a tecla Esc fecha os dois. `migrate-next` cuida disso: veja acima.
- Uma âncora dentro de um `<iframe>` com o conteúdo fora dele não é posicionada.
- No `form`, cada função de `match` roda uma vez por validação. No original, roda duas.
