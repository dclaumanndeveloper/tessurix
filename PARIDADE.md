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
| Rotas paralelas | `_slot-nome.server.tsx`, ou a pasta `_slot-nome/` com páginas | Completo: o layout escolhe o lugar de cada região, que aceita layout, erro e carregamento próprios |
| `default` | `_default.server.tsx` | Sim |
| Rotas interceptadas | `(.)`, `(..)`, `(..)(..)` e `(...)` em `_slot-nome/` ou na pasta da página. `interceptFrom` abre um diálogo pronto | Completo |
| `template` | `_template` | Pronto |
| `global-error` | `_error` na raiz, mostrado sem o layout que falhou | Pronto |
| `instrumentation` | `_instrumentation.server.ts` | Pronto |
| `instrumentation-client` | `_instrumentation.client.ts` | Pronto |
| `mdx-components` e MDX | `.mdx` em `src/pages`, `src/mdx-components.tsx` | Pronto |
| `public` | `public` | Pronto |
| `src` | `src` | Pronto |

## Metadados

| Next.js | Tessurix | Situação |
| --- | --- | --- |
| `metadata`, `generateMetadata` | O mesmo nome, em páginas e layouts | Completo: `site.origin` no lugar de `metadataBase` |
| `viewport`, `generateViewport` | `viewport`, `themeColor` e `colorScheme` em `metadata` e `generateMetadata` | Completo |
| `manifest` | `site.manifest` | Pronto |
| `robots`, `sitemap` | Gerados, com `site.disallow` e `sitemap()`, inclusive imagens e idiomas | Pronto |
| `generateSitemaps` | Divisão automática acima de 50 mil endereços | Pronto |
| `opengraph-image`, `twitter-image`, `ImageResponse` | `_opengraph-image.server.tsx`, `_twitter-image.server.tsx`, `ImageResponse`, ou `openGraphImage` na página | Completo: HTML com CSS em `style`. O atributo experimental `tw` não existe |
| `generateImageMetadata` | O mesmo nome, na página ou no ícone | Sim |
| `icon`, `apple-icon` | `icons` em `metadata`, `_icon.server.tsx`, `_apple-icon.server.tsx` | Completo: HTML ou SVG, no build ou por página |

## Funções do servidor

| Next.js | Tessurix | Situação |
| --- | --- | --- |
| `after` | `after` | Pronto |
| `cookies`, `headers` | `cookies`, `headers` | Pronto |
| `draftMode` | `draftMode` | Pronto |
| `notFound`, `redirect`, `forbidden`, `unauthorized` | Os mesmos nomes | Pronto |
| `permanentRedirect` | `permanentRedirect` | Pronto |
| `generateStaticParams` | `generateStaticParams` | Pronto |
| `use cache`, `unstable_cache` | `cache()` | Pronto |
| `cacheTag`, `revalidatePath`, `updateTag` | `tags`, `revalidatePath`, `revalidateTag` | Pronto |
| `revalidateTag` com perfil | `revalidateTag` | Completo: `'max'`, os nomes de `life` ou `{ expire }` |
| `cacheLife` | `life`, ou `revalidate` e `stale` em segundos | Completo: perfis próprios em `cacheLife` |
| `refresh` | Uma ação sem resultado traz a página de novo | Pronto |
| `connection`, `unstable_noStore` | Páginas são dinâmicas por padrão | Não se aplica |
| `userAgent` | `userAgent` | Pronto |
| `fetch` com opções de cache | As mesmas opções: `cache`, `next.revalidate` e `next.tags` | Pronto |
| `NextRequest`, `NextResponse` | `Request` e `Response` da Web | Pronto |
| `unstable_rethrow` | O mesmo nome | Pronto |
| `experimental_taintObjectReference`, `experimental_taintUniqueValue` | `taintObjectReference`, `taintUniqueValue` | Pronto |
| `use cache: private` | A leitura feita na própria página, sem `cache()` | Parcial: não fica guardada no navegador, exceto com `staleTimes` |
| `use cache: remote` | `cache()` com Redis ou `cacheHandler` | Pronto |
| `cacheComponents`, `io` | `staticShell` e `Defer` | Parcial: você escolhe a parte pública, em vez de o build descobri-la |
| Ações do servidor | `defineAction` e `Form`, ou `@tessurix/react/actions` | Pronto |

## Componentes e navegação

| Next.js | Tessurix | Situação |
| --- | --- | --- |
| `Link` | `Link`, com `replace`, `prefetch`, `scroll`, `onNavigate` e `transitionTypes` | Pronto |
| `Image` | `Image` | Parcial: `onLoad` não avisa se a imagem chegou antes do código da página |
| `getImageProps` | `getImageProps` | Pronto |
| `Form` | `Form`, com ação ou caminho | Completo, sem `prefetch`: a página depende do que foi digitado |
| `Script` | `Script`, e `loadScript()` no lugar de `onLoad` | Pronto |
| `next/font/local` | `localFont` | Pronto |
| `next/font/google` | `googleFont` | Pronto |
| `usePathname`, `useSearchParams`, `useParams`, `useRouter` | Os mesmos nomes, como sinais, e `navigate()`. Em React, `@tessurix/react/navigation` | Pronto |
| `useOffline` | `useOffline`, como sinal, e `data-offline`. Em React, `@tessurix/react/navigation` | Pronto |
| `router.prefetch` | `prefetch()` | Pronto |
| `catchError` | `errorBoundary`. Em React, `catchError` em `@tessurix/react/error` | Pronto |
| `useServerInsertedHTML` | O mesmo nome em `@tessurix/react/navigation` | Pronto: um registro por ilha |
| `@next/third-parties` | `Script` com o código do serviço | Parcial: sem componentes prontos |
| `useLinkStatus` | Atributo `data-pending` no link | Pronto |
| `useSelectedLayoutSegment`, `useSelectedLayoutSegments` | Os mesmos nomes, como sinais. Em React, `@tessurix/react/navigation` | Pronto |
| `useReportWebVitals` | `reportWebVitals` em `_instrumentation.client.ts` | Pronto |
| `next/dynamic` | `dynamic`. Em React, `@tessurix/react/dynamic` | Pronto |
| `Suspense` com streaming | `Defer` | Pronto |
| Transições de página | `viewTransitions` | Pronto |

## Configuração

| Next.js | Tessurix | Situação |
| --- | --- | --- |
| `redirects`, `rewrites`, `headers` | Os mesmos nomes em `_routes.server.ts` | Pronto |
| `output: 'export'` | `tessurix build --export` | Pronto |
| `output: 'standalone'` | `tessurix build --standalone` | Pronto |
| `trailingSlash` | `trailingSlash` | Pronto |
| `basePath` | `basePath`, e `basePath: false` nas regras | Pronto |
| `assetPrefix` | `assetPrefix` | Sim |
| `images` | `remote`, `maxBytes`, `maxAge`, `qualities`, `formats`, `widths` | Completo para larguras, formatos e origens |
| `compress` | `compress` | Pronto |
| `experimental.inlineCss` | `inlineCss`, ligado por padrão | Pronto |
| `env`, `NEXT_PUBLIC_` | `PUBLIC_` | Pronto |
| `typedRoutes` | `typedRoutes` | Pronto |
| `sassOptions` | `tessurix.sass` no `package.json` | Sim |
| Tailwind e CSS Modules | Tailwind 4 e CSS Modules | Pronto |
| `cacheHandlers` | Memória, Redis ou `cacheHandler` | Pronto |
| `adapterPath` | `tessurix build --adapter`, com contrato próprio | Pronto |
| `experimental.staleTimes` | `staleTimes` | Pronto: desligado por padrão |
| `serverActions.allowedOrigins` | `allowedOrigins` | Pronto |
| `serverActions.bodySizeLimit` | `maxBytes` em cada ação | Pronto |
| `cacheMaxMemorySize`, `expireTime`, `skipTrailingSlashRedirect` | Os mesmos nomes | Pronto |
| `productionBrowserSourceMaps` | `browserSourceMaps` | Pronto |
| `images.unoptimized` | `images.unoptimized` | Pronto |
| `images.localPatterns`, `dangerouslyAllowSVG` | Só arquivos de `public/` são redimensionados. SVG segue como está | Não se aplica |
| `logging` | `logging` | Parcial: o console do navegador chega sem o arquivo e a linha |
| `allowedDevOrigins` | `tessurix.devHosts` no `package.json` | Pronto |
| `next dev --experimental-https` | `--https-key` e `--https-cert` | Parcial: o certificado não é criado |
| `maxDuration`, `preferredRegion` | Os mesmos nomes, na Vercel | Parcial: valem para a função inteira, não por rota |
| `serverExternalPackages` | Pacotes com código nativo ficam fora do pacote do servidor sozinhos | Parcial: não há lista própria, e na Vercel eles não funcionam |
| `transpilePackages`, `optimizePackageImports` | Todo pacote passa pelo build, só com o que é usado | Não se aplica |
| `deploymentId`, `generateBuildId` | Arquivos com hash no nome, e `TESSURIX_PREVIOUS` para manter os da versão anterior | Pronto |
| `poweredByHeader` | O cabeçalho nunca é enviado | Não se aplica |
| `distDir`, `devIndicators` |  | Falta |
| `webpack`, `turbopack*`, `reactCompiler` |  | Não se aplica |

## Desempenho das funções desta etapa

`pnpm bench:parity` cria o mesmo aplicativo nos dois frameworks, com 51 redirecionamentos, 2 reescritas e 1 regra de cabeçalho, e alterna os servidores na mesma máquina. Tempos em ms.

Node 24.24.0, Intel(R) Xeon(R) Processor @ 2.30GHz com 4 núcleos, Next.js 16.5.3, 10 rodadas.

| Caso | Paralelas | Tessurix p50 | Next.js p50 | Tessurix p95 | Next.js p95 |
| --- | ---: | ---: | ---: | ---: | ---: |
| página dinâmica | 1 | 0,28 | 2,06 | 0,57 | 2,63 |
| página dinâmica | 16 | 2,70 | 27,66 | 4,11 | 43,71 |
| redirecionamento, 51 regras | 1 | 0,11 | 0,19 | 0,18 | 0,40 |
| redirecionamento, 51 regras | 16 | 0,65 | 1,68 | 1,61 | 3,81 |
| reescrita interna | 1 | 0,31 | 2,06 | 0,59 | 2,76 |
| reescrita interna | 16 | 3,00 | 30,39 | 4,49 | 41,36 |
| reescrita para outro servidor | 1 | 0,36 | 0,54 | 0,61 | 0,80 |
| reescrita para outro servidor | 16 | 3,31 | 4,18 | 5,83 | 7,22 |
| handler com `after()` | 1 | 0,24 | 0,85 | 0,47 | 1,09 |
| handler com `after()` | 16 | 2,12 | 10,95 | 4,20 | 19,24 |

As duas aplicações são mínimas e rodam em loopback. A menor vantagem é na reescrita para outro servidor, em que os dois esperam a mesma resposta, e ela pode mudar em outra máquina. As demais medições estão em [DESEMPENHO.md](DESEMPENHO.md).
