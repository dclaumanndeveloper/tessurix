# Ícones

`@tessurix/icons` traz os 2.212 desenhos do [Lucide](https://lucide.dev/icons) como componentes, com e sem React. Os nomes são os do `lucide-react`, incluindo os antigos: `House`, `HouseIcon`, `LucideHouse` e `Home` são o mesmo ícone.

```bash
pnpm add @tessurix/icons@alpha
```

## Em uma página do Tessurix

```tsx
import { h } from '@tessurix/runtime'
import { House, Trash2 } from '@tessurix/icons'

export default function Page() {
  return (
    <main>
      <House />
      <Trash2 size={16} color="crimson" strokeWidth={1.5} class="icone" aria-label="Apagar" />
    </main>
  )
}
```

Em uma página do servidor, o ícone é só HTML: nada dele vai para o JavaScript da página.

`size`, `color`, `strokeWidth` e `class` aceitam um signal:

```tsx
const tamanho = signal(20)

<Bell size={tamanho} onClick={() => tamanho.set(32)} />
```

## Em um componente React

```tsx
import { House } from '@tessurix/icons/react'
```

## Opções

| Propriedade | Efeito | Padrão |
|---|---|---|
| `size` | Largura e altura | `24` |
| `color` | Cor da linha | `currentColor` |
| `strokeWidth` | Espessura da linha | `2` |
| `absoluteStrokeWidth` | A linha mantém a espessura quando `size` muda | `false` |
| `nonScalingStroke` | A linha mantém a espessura também quando o CSS muda o tamanho | `false` |

As outras propriedades vão para o `<svg>`. Sem `aria-label`, `title` ou `role`, o ícone recebe `aria-hidden="true"`: para o leitor de tela, é só um enfeite.

Para mudar o padrão de vários ícones:

```tsx
// Tessurix: a tela é passada como função
{withIcons({ size: 16, strokeWidth: 1.5 }, () => <Menu />)}

// React
<LucideProvider size={16} strokeWidth={1.5}><Menu /></LucideProvider>
```

## Ícone escolhido pelo nome

No servidor, use `icons`. A página recebe só o HTML do ícone escolhido:

```tsx
import { icons } from '@tessurix/icons'

const Icone = icons[item.icone as keyof typeof icons]
```

No navegador, `icons` levaria todos os desenhos. Em React, `DynamicIcon` baixa só o grupo de 64 ícones que tem o nome pedido:

```tsx
import { DynamicIcon } from '@tessurix/icons/react/dynamic'

<DynamicIcon name="house" size={20} fallback={() => <span />} />
```

## Ícones do Radix

Os 318 desenhos de `@radix-ui/react-icons`, com os mesmos nomes, estão em um endereço à parte:

```tsx
import { SunIcon } from '@tessurix/icons/radix'

// Em um componente React
import { SunIcon } from '@tessurix/icons/react/radix'
```

`color` pinta o desenho, e as outras propriedades vão para o `<svg>`. O tamanho é de 15 por 15: mude com `width` e `height` ou pelo CSS. Como no original, eles não recebem `aria-hidden` sozinhos.

## Ícones seus

```tsx
import { createLucideIcon } from '@tessurix/icons'

const Logo = createLucideIcon('Logo', [['path', { d: 'M3 12h18' }], ['circle', { cx: 12, cy: 12, r: 9 }]])
```

Um arquivo `.svg` também vira componente, sem pacote nenhum: `import Logo from './logo.svg?component'`.

## Tamanho

Os ícones que a página não usa ficam de fora. Medido com esbuild, minificado e com gzip, sem contar o React nem o runtime:

| Ícones na página | `lucide-react` 1.96 | `@tessurix/icons/react` | `@tessurix/icons` |
|---|---|---|---|
| 1 | 1.929 bytes | 1.016 bytes | 1.147 bytes |
| 10 | 2.659 bytes | 1.579 bytes | 1.716 bytes |
| 20 | 3.528 bytes | 2.256 bytes | 2.395 bytes |

## Vindo do `lucide-react`

`migrate-next` troca os imports sozinho, inclusive `lucide-react/icons/house` e `lucide-react/dynamic`. As páginas do servidor recebem a versão sem React, e os componentes de cliente, a versão com React. Um módulo sem JSX usado pelos dois lados, como a lista de itens de um menu, vira dois arquivos: `itens.ts` e `itens.react.ts`.

- Um nome que o Lucide 1 retirou, como `Github`, continua vindo do `lucide-react`, e o relatório avisa. Os outros nomes do mesmo arquivo são trocados.
- Em um projeto com `lucide-react` 0, alguns ícones mudam um pouco de desenho, porque foram refeitos no Lucide 1. O relatório também avisa.
- `LucideProvider` em uma página do servidor só alcança os componentes React. Use `withIcons` para os outros.

`@radix-ui/react-icons` também é trocado, do mesmo jeito.

## Atualizar os desenhos

Para quem mantém o Tessurix:

```bash
pnpm icons:update 1.96.0
```

Sem a versão, usa a mais nova. O comando baixa o Lucide do npm, confere a integridade, lê os arquivos como texto, sem executar nada deles, e mostra o que é novo, o que foi redesenhado e os nomes que saíram.

## Licença

O código é do Tessurix, com a licença Apache-2.0. Os desenhos são do Lucide, com a licença ISC, e em parte do Feather, com a licença MIT. Os dois textos vão no pacote, em `LICENSE-lucide.txt`. Os desenhos do Radix têm a licença MIT, em `LICENSE-radix.txt`.
