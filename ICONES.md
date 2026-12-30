# Ícones

`@tessurix/icons` traz os desenhos de cinco conjuntos como componentes, com e sem React. Os nomes são os dos pacotes originais.

| Conjunto | Desenhos | Tessurix | React |
|---|---|---|---|
| [Lucide](https://lucide.dev/icons) | 2.212 | `@tessurix/icons` | `@tessurix/icons/react` |
| [Radix](#ícones-do-radix) | 318 | `@tessurix/icons/radix` | `@tessurix/icons/react/radix` |
| [Heroicons](#heroicons) | 1.288 | `@tessurix/icons/heroicons/24/outline` | `@tessurix/icons/react/heroicons/24/outline` |
| [Tabler](#tabler) | 7.096 | `@tessurix/icons/tabler` | `@tessurix/icons/react/tabler` |
| [Phosphor](#phosphor) | 1.512, em 6 espessuras | `@tessurix/icons/phosphor` | `@tessurix/icons/react/phosphor` |

O começo deste guia usa o Lucide. Nele valem também os nomes antigos: `House`, `HouseIcon`, `LucideHouse` e `Home` são o mesmo ícone.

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

## Heroicons

O endereço tem o tamanho e o estilo, como no original: `24/outline`, `24/solid`, `20/solid` e `16/solid`.

```tsx
import { BellIcon } from '@tessurix/icons/heroicons/24/outline'

<BellIcon class="sino" title="Avisos" titleId="avisos" />
```

Os 460 desenhos da versão 1, com os nomes dela, estão em `heroicons/outline` e `heroicons/solid`.

## Tabler

```tsx
import { IconHome, IconHomeFilled } from '@tessurix/icons/tabler'

<IconHome size={20} stroke={1.5} color="crimson" />
```

`stroke` é a espessura da linha. `createReactComponent` cria um ícone seu, `icons` tem todos, e `tabler/icons-list` traz só os nomes. Para escolher pelo nome no navegador, `tabler/dynamic-imports` baixa só o grupo de 64 ícones que tem o pedido:

```tsx
import dynamicImports from '@tessurix/icons/react/tabler/dynamic-imports'

const Casa = lazy(dynamicImports['home'])
```

## Phosphor

```tsx
import { House } from '@tessurix/icons/phosphor'

<House size={32} weight="duotone" alt="Início" />
```

`weight` é `thin`, `light`, `regular`, `bold`, `fill` ou `duotone`, e `mirrored` vira o desenho para o outro lado. Sem `size`, o ícone tem o tamanho do texto. Para mudar o padrão de vários:

```tsx
// Tessurix: a tela é passada como função
{withIcons({ size: 20, weight: 'bold' }, () => <House />)}

// React
<IconContext.Provider value={{ size: 20, weight: 'bold' }}><House /></IconContext.Provider>
```

Em React, `react/phosphor/ssr` tem os mesmos ícones sem ler o `IconContext`, e `IconBase` desenha um ícone seu.

Nos três conjuntos, sem React, as propriedades aceitam um signal, inclusive `weight`.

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

Com os outros conjuntos, também em React:

| Conjunto | Ícones | Original | `@tessurix/icons/react` | `@tessurix/icons` |
|---|---|---|---|---|
| Heroicons 2.2 | 1 | 444 bytes | 574 bytes | 691 bytes |
| | 20 | 3.098 bytes | 2.659 bytes | 2.793 bytes |
| Tabler 3.64 | 1 | 767 bytes | 573 bytes | 759 bytes |
| | 20 | 2.281 bytes | 1.878 bytes | 2.072 bytes |
| Phosphor 2.1 | 1 | 1.044 bytes | 1.094 bytes | 1.405 bytes |
| | 20 | 16.848 bytes | 15.862 bytes | 16.167 bytes |

No Phosphor, quase tudo é desenho: cada ícone leva as seis espessuras, como no original. Em uma página do servidor, vai só o HTML da espessura usada.

## Vindo do `lucide-react`

`migrate-next` troca os imports sozinho, inclusive `lucide-react/icons/house` e `lucide-react/dynamic`. As páginas do servidor recebem a versão sem React, e os componentes de cliente, a versão com React. Um módulo sem JSX usado pelos dois lados, como a lista de itens de um menu, vira dois arquivos: `itens.ts` e `itens.react.ts`.

- Um nome que o Lucide 1 retirou, como `Github`, continua vindo do `lucide-react`, e o relatório avisa. Os outros nomes do mesmo arquivo são trocados.
- Em um projeto com `lucide-react` 0, alguns ícones mudam um pouco de desenho, porque foram refeitos no Lucide 1. O relatório também avisa.
- `LucideProvider` em uma página do servidor só alcança os componentes React. Use `withIcons` para os outros.

## Vindo dos outros conjuntos

`migrate-next` troca do mesmo jeito `@radix-ui/react-icons`, `@heroicons/react` 1 e 2, `@tabler/icons-react`, `@tabler/icons` 1, `@phosphor-icons/react` e `phosphor-react`, inclusive os endereços de um ícone só, como `@heroicons/react/24/outline/HomeIcon`. Os arquivos `.svg` de `@tabler/icons` continuam nele.

- O HTML é igual ao das versões atuais dos originais. Quem vem do Tabler 1 ou 2 ou do `phosphor-react` recebe os desenhos novos, e o relatório avisa. No Tabler, a classe `icon-tabler` agora é `tabler-icon`.
- Os nomes que o `phosphor-react` tinha e o Phosphor 2 mudou, como `Activity`, são ligados ao desenho novo.
- `IconContext`, `IconBase` e `SSRBase` do Phosphor só existem em React. Em uma página do servidor, use `withIcons`.
- No editor, os nomes do Tabler e do Phosphor não mostram a prévia do desenho.
- `__iconNode`, dos arquivos de um ícone só do Tabler, não existe aqui.

## Atualizar os desenhos

Para quem mantém o Tessurix:

```bash
pnpm icons:update 1.96.0
```

Sem a versão, usa a mais nova. O comando baixa o Lucide do npm, confere a integridade, lê os arquivos como texto, sem executar nada deles, e mostra o que é novo, o que foi redesenhado e os nomes que saíram.

`pnpm icons:sets` faz o mesmo com o Heroicons, o Tabler e o Phosphor. Para um só, com uma versão: `pnpm icons:sets tabler 3.64.0`.

## Licença

O código é do Tessurix, com a licença Apache-2.0. Os desenhos são do Lucide, com a licença ISC, e em parte do Feather, com a licença MIT. Os dois textos vão no pacote, em `LICENSE-lucide.txt`. Os desenhos do Radix, do Heroicons, do Tabler e do Phosphor têm a licença MIT, nos arquivos `LICENSE-radix.txt`, `LICENSE-heroicons.txt`, `LICENSE-tabler.txt` e `LICENSE-phosphor.txt`.
