# Paridade com o Next.js

O objetivo do Tessurix é substituir o Next.js com todas as suas funções e desempenho melhor. Esta página mostra o que já existe e o que falta, com base na documentação do Next.js 16.5.3 (App Router).

- **Pronto:** existe um equivalente, coberto por testes do projeto.
- **Parcial:** o caso comum funciona e a diferença está descrita.
- **Falta:** ainda não existe.
- **Não se aplica:** a função serve a uma parte interna do Next.js, do React ou do Turbopack.

A API é própria. O código do Next.js não roda sem conversão: [MIGRACAO.md](MIGRACAO.md) descreve o conversor.

## Arquivos e rotas

| Next.js | Tessurix | Situação |
| --- | --- | --- |
| `page`, `layout`, `loading`, `error`, `not-found` | `index` e demais páginas, `_layout`, `_loading`, `_error`, `_not-found` | Pronto |
| `forbidden`, `unauthorized` | `_forbidden`, `_unauthorized` | Pronto |
| `route` | `route.server.ts` ou `api/*.server.ts` | Pronto |
| `middleware`, `proxy` | `_middleware.server.ts` | Pronto |
| Rotas dinâmicas, opcionais e grupos | `[id]`, `[...resto]`, `[[...resto]]`, `(grupo)` | Pronto |
| Rotas paralelas | `_slot-nome.server.tsx` | Parcial: um arquivo por região, sem navegação própria |
| `default` | | Falta |
| Rotas interceptadas | | Falta |
| `template` | | Falta |
| `global-error` | `_error` na raiz | Parcial: um erro no layout da raiz usa a página padrão |
| `instrumentation` | `_instrumentation.server.ts` | Pronto |
| `instrumentation-client` | | Falta |
| `mdx-components` e MDX | | Falta |
| `public` | `public` | Pronto |
| `src` | `src` | Pronto |

## Metadados

| Next.js | Tessurix | Situação |
| --- | --- | --- |
| `metadata`, `generateMetadata` | O mesmo nome | Parcial: as chaves estão em [APLICACOES.md](APLICACOES.md) |
| `generateViewport` | `themeColor` em `metadata` | Parcial: a largura da tela é fixa |
| `manifest` | `site.manifest` | Pronto |
| `robots`, `sitemap` | Gerados, com `site.disallow` e `sitemap()` | Pronto |
| `generateSitemaps` | | Falta |
| `opengraph-image`, `ImageResponse` | `openGraphImage` com SVG | Parcial: recebe SVG, sem layout com CSS |
| `generateImageMetadata` | | Falta |
| `icon`, `apple-icon` | `icons` em `metadata` | Parcial: sem ícone gerado por código |

## Funções do servidor

| Next.js | Tessurix | Situação |
| --- | --- | --- |
| `after` | `after` | Pronto |
| `cookies`, `headers` | `cookies` nas propriedades, `Request` em handlers e middleware | Parcial: uma página não lê os cabeçalhos da requisição |
| `draftMode` | `draftMode` | Pronto |
| `notFound`, `redirect`, `forbidden`, `unauthorized` | Os mesmos nomes | Pronto |
| `permanentRedirect` | `redirects` com `permanent` | Parcial: `redirect()` em uma página é temporário |
| `generateStaticParams` | `generateStaticParams` | Pronto |
| `use cache`, `unstable_cache` | `cache()` | Pronto |
| `cacheTag`, `revalidateTag`, `revalidatePath` | `tags`, `revalidateTag`, `revalidatePath` | Pronto |
| `cacheLife` | `revalidate` em segundos | Parcial: sem perfis com nome |
| `updateTag`, `refresh` | | Falta |
| `connection`, `unstable_noStore` | Páginas são dinâmicas por padrão | Não se aplica |
| `userAgent` | | Falta |
| `fetch` com opções de cache | `cache()` em volta do `fetch` | Parcial |
| `NextRequest`, `NextResponse` | `Request` e `Response` da Web | Pronto |
| Ações do servidor | `defineAction` e `Form`, ou `@tessurix/react/actions` | Pronto |

## Componentes e navegação

| Next.js | Tessurix | Situação |
| --- | --- | --- |
| `Link` | `Link` | Pronto |
| `Image` | `Image` | Parcial: WebP com qualidade 75, sem AVIF, `placeholder` ou `fill` |
| `Form` | `Form` | Parcial: envia ações, sem navegação de busca no cliente |
| `Script` | `Script` | Parcial: sem `strategy` e `onLoad` |
| `next/font/local` | `localFont` | Parcial: sem ajuste automático da fonte reserva |
| `next/font/google` | | Falta |
| `usePathname`, `useSearchParams`, `useParams`, `useRouter` | `@tessurix/react/navigation` | Parcial: só em componentes React |
| `useLinkStatus`, `useSelectedLayoutSegment` | | Falta |
| `useReportWebVitals` | | Falta |
| `next/dynamic` | O código já é dividido por página | Parcial: sem carregamento sob demanda dentro da página |
| `Suspense` com streaming | `Defer` | Pronto |
| Transições de página | | Falta |

## Configuração

| Next.js | Tessurix | Situação |
| --- | --- | --- |
| `redirects`, `rewrites`, `headers` | Os mesmos nomes em `_routes.server.ts` | Pronto |
| `output: 'export'` | `tessurix build --export` | Pronto |
| `output: 'standalone'` | | Falta: a produção usa o projeto com `node_modules` |
| `basePath`, `assetPrefix`, `trailingSlash` | | Falta |
| `images` | `images.remote`, `maxBytes`, `maxAge` | Parcial |
| `compress` | `compress` | Pronto |
| `env`, `NEXT_PUBLIC_` | `PUBLIC_` | Pronto |
| `typedRoutes` | | Falta |
| `sassOptions` | | Falta |
| Tailwind e CSS Modules | Tailwind 4 e CSS Modules | Pronto |
| `cacheHandlers` | Memória ou Redis | Parcial: sem adaptador próprio |
| `adapterPath` | Node e Vercel | Parcial |
| `webpack`, `turbopack*`, `reactCompiler` | | Não se aplica |

## Desempenho das funções desta etapa

`pnpm bench:parity` cria o mesmo aplicativo nos dois frameworks, com 51 redirecionamentos, 2 reescritas e 1 regra de cabeçalho, e alterna os servidores na mesma máquina. Tempos em ms.

Node 24.24.0, Intel(R) Xeon(R) Processor @ 2.30GHz com 4 núcleos, Next.js 16.5.3, 10 rodadas.

| Caso | Paralelas | Tessurix p50 | Next.js p50 | Tessurix p95 | Next.js p95 |
| --- | ---: | ---: | ---: | ---: | ---: |
| página dinâmica | 1 | 0,39 | 2,05 | 0,63 | 2,69 |
| página dinâmica | 16 | 3,74 | 26,75 | 5,18 | 45,70 |
| redirecionamento, 51 regras | 1 | 0,17 | 0,20 | 0,27 | 0,38 |
| redirecionamento, 51 regras | 16 | 1,72 | 1,80 | 3,45 | 4,08 |
| reescrita interna | 1 | 0,38 | 2,03 | 0,62 | 4,16 |
| reescrita interna | 16 | 4,05 | 28,61 | 6,23 | 41,77 |
| reescrita para outro servidor | 1 | 0,45 | 0,54 | 0,75 | 0,79 |
| reescrita para outro servidor | 16 | 4,10 | 4,32 | 6,33 | 7,42 |
| handler com `after()` | 1 | 0,35 | 0,78 | 0,57 | 1,01 |
| handler com `after()` | 16 | 3,15 | 10,87 | 6,15 | 19,38 |

As duas aplicações são mínimas e rodam em loopback. Redirecionamentos e reescritas para outro servidor ficaram perto do Next.js, e a diferença pode mudar em outra máquina. As demais medições estão em [DESEMPENHO.md](DESEMPENHO.md).
