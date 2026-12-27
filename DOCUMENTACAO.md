# Site de documentação

`@tessurix/runtime/docs` transforma uma pasta de textos `.md` e `.mdx` em um site de documentação: menu pelos arquivos, busca, temas, idiomas e textos para agentes de IA. O leitor recebe HTML pronto.

| Módulo | O que tem |
| --- | --- |
| `@tessurix/runtime/docs` | Textos, menu, busca, `llms.txt` e a imagem de cada página |
| `@tessurix/runtime/docs-ui` | Layouts, a página e os componentes dos textos |
| `@tessurix/runtime/docs-client` | O que a tela faz no navegador |
| `@tessurix/runtime/docs.css` | As cores e os estilos |

## Começar

1. Ligue os textos no `package.json` e instale os dois pacotes que o build usa. Nenhum deles vai para o navegador.

```json
{ "tessurix": { "mdx": { "docs": true, "remarkPlugins": ["remark-gfm"] } } }
```

```bash
pnpm add -D shiki remark-gfm
```

2. Diga onde ficam os textos:

```ts
// src/lib/docs.ts
import { createDocs } from '@tessurix/runtime/docs'

export const docs = createDocs({
  baseUrl: '/docs',
  files: import.meta.glob('../../content/docs/**/*.{md,mdx,json}', { eager: true }),
})
```

3. Escreva o layout e a página:

```tsx
// src/pages/_layout.server.tsx
import { h, type LayoutProps } from '@tessurix/runtime'
import { RootProvider } from '@tessurix/runtime/docs-ui'

export default function Layout({ children }: LayoutProps) {
  return <RootProvider>{children}</RootProvider>
}
```

```tsx
// src/pages/docs/_layout.server.tsx
import { h, type LayoutProps } from '@tessurix/runtime'
import { DocsLayout } from '@tessurix/runtime/docs-ui'
import { docs } from '../../lib/docs.js'

export default function Layout({ children }: LayoutProps) {
  return (
    <DocsLayout tree={docs.getPageTree()} nav={{ title: 'Meu manual' }}>
      {children}
    </DocsLayout>
  )
}
```

```tsx
// src/pages/docs/[[...slug]].server.tsx
import { h, notFound, type ServerProps } from '@tessurix/runtime'
import { createRelativeLink, docsComponents, DocsBody, DocsDescription, DocsPage, DocsTitle } from '@tessurix/runtime/docs-ui'
import { docs } from '../../lib/docs.js'

export const staticParams = () => docs.generateParams()

export default function Page({ params }: ServerProps<{ slug?: string[] }>) {
  const page = docs.getPage(params.slug)
  if (!page) notFound()
  const { body: Text, toc, title, description } = page.data
  return (
    <DocsPage toc={toc}>
      <DocsTitle>{title}</DocsTitle>
      <DocsDescription>{description}</DocsDescription>
      <DocsBody>
        <Text components={{ ...docsComponents, a: createRelativeLink(docs, page) }} />
      </DocsBody>
    </DocsPage>
  )
}
```

4. Ligue a busca, o navegador e os estilos:

```ts
// src/pages/api/search.server.ts
import { createSearch } from '@tessurix/runtime/docs'
import { docs } from '../../lib/docs.js'

export const { GET } = createSearch(docs)
```

```ts
// src/pages/_instrumentation.client.ts
import { startDocs } from '@tessurix/runtime/docs-client'

startDocs()
```

```css
/* src/style.css */
@import 'tailwindcss';
@import '@tessurix/runtime/docs.css';
```

O Tailwind não é obrigatório. As cores são variáveis, como `--color-fd-primary` e `--color-fd-background`: escreva outras em `src/style.css`.

## Os textos

O nome do arquivo é o endereço: `api/rotas.mdx` fica em `/docs/api/rotas`, e `index.mdx`, na raiz da pasta. Uma pasta entre parênteses organiza sem aparecer no endereço.

```mdx
---
title: Instalar
description: Os primeiros passos
icon: Book
---

Veja o [guia](./guia.mdx).
```

`schema` em `createDocs` confere esses valores com Zod, Valibot ou ArkType. O tipo deles chega em `page.data`.

| No texto | O que aparece |
| --- | --- |
| ` ```ts title="a.ts" {1} lineNumbers /palavra/ ` | Código com título, linha marcada, números e palavra marcada |
| `// [!code ++]`, `// [!code --]`, `// [!code highlight]` | Linhas que entraram, saíram ou importam |
| ` ```js tab="Um" `, um depois do outro | Abas |
| ` ```npm ` | O comando em npm, pnpm, yarn e bun |
| `> [!WARNING]` ou `:::note[Título]` | Aviso |
| `## Título [#endereco]` | Um endereço escolhido |
| `<include>./parte.mdx</include>` | Outro texto, ou um arquivo de código |
| `![Tela](./tela.png)` | A imagem, publicada com o tamanho certo |

Componentes prontos em `docsComponents`: `Accordion`, `Banner`, `Callout`, `Card`, `Files`, `ImageZoom`, `InlineTOC`, `Steps`, `Tabs`, `TypeTable` e as partes de cada um. Junte os seus: `components={{ ...docsComponents, Aviso }}`.

Uma imagem de outro site aparece sem tamanho reservado: o build não a baixa.

## O menu

Sem nada, segue os nomes dos arquivos. `meta.json` em uma pasta muda a ordem e o nome:

```json
{
  "title": "Manual",
  "pages": ["index", "---Começo---", "instalar", "...", "[Site](https://exemplo.dev)", "!rascunho"]
}
```

| Em `pages` | O que faz |
| --- | --- |
| `"---Texto---"` | Um título entre as páginas |
| `"..."` | O que não foi citado. `"z...a"` inverte a ordem |
| `"...pasta"` | As páginas da pasta, sem a pasta |
| `"!nome"` | Deixa fora de `"..."` |
| `"[Texto](endereço)"` | Um endereço qualquer |

`"root": true` faz da pasta uma aba do menu. `defaultOpen`, `collapsible`, `icon` e `description` também valem.

`icon` em `createDocs` desenha os ícones. Com o pacote `lucide`, é `icon: iconsOf(icons)`.

## A busca

`Ctrl K` abre. Ela ignora acentos, aceita uma letra errada e leva ao título certo dentro da página. Não usa nenhum serviço.

Em um site sem servidor, exponha `staticGET` no lugar de `GET` e escreva `<RootProvider search={{ options: { type: 'static' } }}>`: o navegador baixa o índice na primeira busca.

`createSearch(docs, { index })` muda o que ela sabe de cada página. Devolva `undefined` para deixar uma fora.

## Idiomas

```ts
import { createDocs, english, portuguese } from '@tessurix/runtime/docs'

export const docs = createDocs({
  files: import.meta.glob('../../content/docs/**/*.{mdx,json}', { eager: true }),
  i18n: {
    languages: ['pt', 'en'],
    defaultLanguage: 'pt',
    hideLocale: 'default-locale',
    names: { pt: 'Português', en: 'English' },
  },
  labels: { pt: portuguese, en: english },
})
```

`guia.mdx` é o texto em português, e `guia.en.mdx`, o em inglês. Com `parser: 'dir'`, são as pastas `pt/` e `en/`. Uma página sem tradução aparece no idioma padrão.

As páginas ficam em `src/pages/[lang]/docs/`, com `docs.getPage(slug, lang)` e `docs.getPageTree(lang)`. Escreva também `i18n` em `_routes.server.ts`, com `param: 'lang'`: é ele que escolhe o idioma da visita. Veja [Idiomas](IDIOMAS.md).

| `hideLocale`, aqui | `prefix`, em `_routes.server.ts` |
| --- | --- |
| `'never'`, o padrão | `'always'` |
| `'default-locale'` | `'as-needed'`, o padrão |
| `'always'` | `'never'` |

## Para agentes de IA

```ts
// src/pages/llms.txt/route.server.ts
import { llms } from '@tessurix/runtime/docs'
import { docs } from '../../lib/docs.js'

export const GET = () => new Response(llms(docs).index())
```

`index()` lista as páginas, `full()` traz todos os textos, e `serve(caminho)` responde os dois e também `/docs/guia.md`. `isMarkdownPreferred(request)` diz se quem pediu prefere Markdown.

## A imagem de cada página

`docsImage({ title, description, site })` devolve a imagem que as redes sociais mostram.

## Vindo do Fumadocs

`tessurix migrate-next` converte `fumadocs-core`, `fumadocs-ui` e `fumadocs-mdx`: os textos, `source.config.ts`, os layouts, a busca, os idiomas e o `llms.txt`. O projeto que `create-fumadocs-app` cria foi convertido sem nenhuma mudança à mão.

O relatório avisa sobre o que precisa de você:

- Os layouts `notebook`, `flux` e `glass` viram o layout comum.
- Os textos prontos de `translations().preset()`. Escreva em `labels`.
- As cores de outro tema. Escreva as variáveis `--color-fd-*`.
- Uma janela de busca própria, OpenAPI, `dynamic-codeblock` e serviços como Algolia e Orama Cloud não têm equivalente.
