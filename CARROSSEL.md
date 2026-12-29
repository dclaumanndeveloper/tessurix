# Carrossel e painéis

O `embla-carousel-react`, o `embla-carousel-autoplay` e o `react-resizable-panels`, que o shadcn/ui usa em `carousel` e `resizable`, com código próprio e sem pacote externo. Os nomes, as propriedades e os atributos são os mesmos. `migrate-next` faz a troca.

Os painéis e o hook do carrossel precisam de React, como os originais. Em um projeto sem React, use `carousel` e `resizable` de `@tessurix/ui`.

| Pacote | No Tessurix |
|---|---|
| `embla-carousel-react` 8 | `useEmblaCarousel`, de `@tessurix/react/carousel` |
| `embla-carousel` 8 | `EmblaCarousel`, sem React, de `@tessurix/runtime/carousel` |
| `embla-carousel-autoplay` 8 | `Autoplay`, de `@tessurix/runtime/carousel-autoplay` |
| `react-resizable-panels` 4 | `Group`, `Panel`, `Separator`, `SeparatorOverlay` e os hooks, de `@tessurix/react/panels` |
| `react-resizable-panels` 2 e 3 | `PanelGroup`, `Panel` e `PanelResizeHandle`, de `@tessurix/react/panels-classic` |

## Carrossel

```tsx
import { useEmblaCarousel } from '@tessurix/react/carousel'
import { Autoplay } from '@tessurix/runtime/carousel-autoplay'

export function Fotos({ fotos }: { fotos: string[] }) {
  const [ref, api] = useEmblaCarousel({ loop: true }, [Autoplay({ delay: 4000 })])
  return (
    <section aria-roledescription="carrossel" aria-label="Fotos">
      <div ref={ref} style={{ overflow: 'hidden' }}>
        <div style={{ display: 'flex' }}>
          {fotos.map((foto) => <img key={foto} src={foto} alt="" style={{ flex: '0 0 100%' }} />)}
        </div>
      </div>
      <button onClick={() => api?.scrollPrev()}>Anterior</button>
      <button onClick={() => api?.scrollNext()}>Próxima</button>
    </section>
  )
}
```

Todas as opções do Embla 8 funcionam, como `align`, `axis`, `breakpoints`, `containScroll`, `dragFree`, `slidesToScroll` e `startIndex`, com os métodos e os eventos da API. Plugins escritos no projeto também.

Sem React, `EmblaCarousel(elemento, opções, plugins)` devolve a mesma API.

## Painéis

```tsx
import { Group, Panel, Separator } from '@tessurix/react/panels'

export function Editor() {
  return (
    <Group orientation="horizontal">
      <Panel id="arquivos" defaultSize="25" minSize="160px" collapsible>Arquivos</Panel>
      <Separator aria-label="Largura dos arquivos" />
      <Panel id="texto">Texto</Panel>
    </Group>
  )
}
```

O tamanho muda com o mouse, com o dedo e com as setas, `Home`, `End` e `Enter`. `useDefaultLayout` guarda as medidas entre as visitas.

`panels-classic` existe para quem já usa a versão 3: as propriedades são as dela, com `direction`, `autoSaveId` e tamanhos em porcentagem. Em código novo, use `panels`.

Três diferenças em relação à versão 3 original, todas em casos em que ela falha:

- Soltar o mouse fora do `<body>` termina o arraste. No original, ele continua preso.
- `Enter`, que fecha e abre um painel, também chama `onLayout`, `onCollapse` e `onExpand`.
- Um segundo dedo na tela não atrapalha um arraste que já começou.

## Tamanho

Sem o React, comprimido com gzip:

| O que a página importa | Pacote | Tessurix |
|---|---|---|
| `useEmblaCarousel` | 7,9 KB | 6,0 KB |
| `useEmblaCarousel` e `Autoplay` | 8,6 KB | 6,7 KB |
| Painéis da versão 4 | 18,1 KB | 13,3 KB |
| Painéis da versão 3 | 9,2 KB | 6,4 KB |

## Em um projeto do Next.js

`migrate-next` troca os imports e tira os pacotes do `package.json`. Para os painéis, ele olha a versão que o projeto declara. O pacote fica quando:

- o projeto usa outro plugin do Embla, como `embla-carousel-fade`, ou outra biblioteca que pede o Embla;
- o projeto usa a grade, as abas ou as janelas da versão 4 dos painéis: `Grid`, `Cell`, `Gridline` e `Workspace`;
- os painéis são da versão 0 ou 1, ou o Embla é anterior ao 8.
