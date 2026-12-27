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
| `global-not-found` | `_global-not-found.server.tsx`, na raiz de `src/pages` | Pronto |
| `retry()` e `reset()` da tela de erro | `navigate()` pede a parte que falhou outra vez, e os layouts ficam | Pronto |
| `route` | `route.server.ts` ou `api/*.server.ts` | Pronto |
| `route` com `force-static`, `revalidate` ou `generateStaticParams` | `prerender`, `revalidate` e `generateStaticParams` no handler | Pronto |
| `middleware`, `proxy` | `_middleware.server.ts`. Muda os cabeçalhos da requisição e responde com outra página ou outro servidor. `matcher` com os mesmos padrões e condições | Pronto |
| Rotas dinâmicas, opcionais e grupos | `[id]`, `[...resto]`, `[[...resto]]`, `(grupo)` | Pronto |
| Rotas paralelas | `_slot-nome.server.tsx`, ou a pasta `_slot-nome/` com páginas | Pronto: o layout escolhe o lugar de cada região, que aceita layout, erro e carregamento próprios |
| `default` | `_default.server.tsx` | Pronto |
| Rotas interceptadas | `(.)`, `(..)`, `(..)(..)` e `(...)` em `_slot-nome/` ou na pasta da página. `interceptFrom` abre um diálogo pronto | Pronto |
| `template` | `_template` | Pronto |
| `error.digest` | `errorId` em `_error`, o mesmo do registro e do cabeçalho `X-Request-Id` | Pronto |
| `global-error` | `_error` na raiz, mostrado sem o layout que falhou | Pronto |
| `instrumentation` | `_instrumentation.server.ts` | Pronto |
| `instrumentation-client` | `_instrumentation.client.ts` | Pronto |
| `mdx-components` e MDX | `.mdx` em `src/pages`, `src/mdx-components.tsx`. Em componentes React, `.react.mdx` e `src/mdx-components.react.tsx` | Pronto |
| `@clerk/nextjs` | `migrate-next` converte. Testado com um pacote de mesma forma e com a versão 7, sem uma conta real | Pronto |
| `velite` e outros geradores antes do build | `tessurix.generate` no `package.json` | Pronto |
| `next-mdx-remote` | `compileMDX` e `MDXRemote` de `@tessurix/runtime/mdx`, no servidor. No navegador, o próprio pacote | Pronto |
| `public` | `public` | Pronto |
| `src` | `src` | Pronto |

## Metadados

| Next.js | Tessurix | Situação |
| --- | --- | --- |
| `metadata`, `generateMetadata` | O mesmo nome, em páginas e layouts | Pronto: `site.origin` no lugar de `metadataBase` |
| Metadados enviados depois da página, `htmlLimitedBots` | O mesmo comportamento e o mesmo nome | Pronto |
| `viewport`, `generateViewport` | `generateViewport`, ou `viewport`, `themeColor` e `colorScheme` em `metadata` e `generateMetadata` | Pronto |
| `manifest` | `_manifest.server.ts` ou `site.manifest` | Pronto |
| `robots`, `sitemap` | `_robots.server.ts` e `_sitemap.server.ts`, em qualquer pasta. Sem eles, gerados, com `site.robots`, `site.disallow` e `sitemap()`, inclusive imagens, vídeos e idiomas | Pronto |
| `generateSitemaps` | `generateSitemaps`. No sitemap gerado, divisão automática acima de 50 mil endereços | Pronto |
| `opengraph-image`, `twitter-image`, `ImageResponse` | `_opengraph-image.server.tsx`, `_twitter-image.server.tsx`, `ImageResponse`, ou `openGraphImage` na página. Imagens prontas: `_opengraph-image.png` e `.alt.txt` | Pronto: HTML com CSS em `style` e emojis. O atributo experimental `tw` não existe |
| `generateImageMetadata` | O mesmo nome, na página ou no ícone | Pronto |
| `icon`, `apple-icon` | `icons` em `metadata`, `_icon.server.tsx`, `_apple-icon.server.tsx`, `_icon.svg`, `_apple-icon.png` | Pronto: HTML ou SVG, no build ou por página |

## Funções do servidor

| Next.js | Tessurix | Situação |
| --- | --- | --- |
| `after` | `after` | Pronto |
| `cookies`, `headers` | `cookies`, `headers` | Pronto |
| `draftMode` | `draftMode` | Pronto |
| `notFound`, `redirect`, `forbidden`, `unauthorized` | Os mesmos nomes | Pronto |
| `redirect(endereço, 'replace')` | O mesmo, nas ações | Pronto |
| `permanentRedirect` | `permanentRedirect` | Pronto |
| `generateStaticParams`, em páginas e layouts | `generateStaticParams` | Pronto |
| `use cache`, `unstable_cache` | `cache()` | Pronto. O conversor escreve `cache()` a partir dos dois |
| `cache` do React | `remember()` | Pronto. `cache` importado de `react` no servidor também roda uma vez por página |
| `cacheTag`, `revalidatePath`, `updateTag` | `tags` ou `cacheTag`, `revalidatePath` com `'page'` e `'layout'`, `updateTag` | Pronto |
| `revalidateTag` com perfil | `revalidateTag` | Pronto: `'max'`, os nomes de `life` ou `{ expire }` |
| `cacheLife` | `life`, `cacheLife`, ou `revalidate` e `stale` em segundos | Pronto: perfis próprios em `cacheLife` |
| `refresh` | O mesmo nome | Pronto |
| Página estática quando não lê a requisição | `prerender = 'auto'` em `_routes.server.ts` | Pronto. O conversor já escreve |
| `connection`, `unstable_noStore` | `connection` e `io` | Pronto |
| `userAgent` | `userAgent` | Pronto |
| `fetch` com opções de cache | As mesmas opções: `cache`, `next.revalidate` e `next.tags` | Pronto |
| `NextRequest`, `NextResponse` | `Request` e `Response` da Web, ou `AppRequest` e `AppResponse` com cookies e endereço, em `@tessurix/runtime/server` | Pronto |
| `unstable_rethrow` | O mesmo nome | Pronto |
| `experimental_taintObjectReference`, `experimental_taintUniqueValue` | `taintObjectReference`, `taintUniqueValue` | Pronto |
| `use cache: private` | `privateCache()` | Pronto: o navegador guarda o `Defer` que a usa. Em desenvolvimento, nada fica guardado no servidor |
| `use cache: remote` | `cache()` com Redis ou `cacheHandler` | Pronto |
| `cacheComponents`, `io` | Os mesmos nomes, com `Defer` no lugar de `Suspense` | Pronto: o build descobre a parte estática |
| Estado mantido com `<Activity>`, `bfcacheId` | Automático com `cacheComponents` | Pronto: três páginas, como no Next.js. Elas ficam fora do documento, e não escondidas nele |
| `partialPrefetching` | `partialPrefetching` | Pronto: a parte estática é por endereço, e não por rota |
| `prefetch()` e `navigation()` de `next/cache` | `navigation()` | Pronto. `prefetch()` não se aplica: a parte estática nunca roda o que é do visitante |
| `ensureStatic`, `instant` e `prefetch` em páginas e layouts | Os mesmos nomes | Pronto: `instant` avisa no build e no indicador de desenvolvimento |
| `next/root-params` | `useParams()`, em qualquer componente do servidor | Pronto |
| Pages Router: `_app`, `getServerSideProps`, `getStaticProps`, `getStaticPaths`, `getInitialProps` | `pagesApp()` e `servePage()`: [PAGES.md](PAGES.md) | Pronto. `migrate-next` converte. `getInitialProps` roda só no servidor |
| `next/router`, `next/head`, `next/error` | `@tessurix/react/router`, `head` e `error` | Pronto |
| Rotas de API com `(req, res)` | `nodeHandlers()` de `@tessurix/runtime/node` | Pronto |
| `setPreviewData`, `clearPreviewData`, `context.previewData` | Os mesmos nomes | Pronto |
| `shallow` e `history.pushState` com `useSearchParams` | `navigate(endereço, { shallow: true })` e `<Link shallow>` | Pronto |
| Internacionalização: `app/[lang]` com middleware, ou `i18n` do Pages Router com `domains` e `locale` em `Link` | `i18n` em `_routes.server.ts`: [IDIOMAS.md](IDIOMAS.md) | Pronto. `migrate-next` converte o guia do App Router, com `app/[lang]`, `proxy` e dicionários em JSON |
| Login com NextAuth (pacote à parte no Next.js) | `createAuth` em `@tessurix/runtime/auth`: [LOGIN.md](LOGIN.md) | Pronto: mais de 80 provedores, Apple, senha, link por e-mail e passkeys. Testado com provedores simulados. `oidc()` e `oauth()` aceitam os demais. `migrate-next` converte projetos com as versões 4 e 5 |
| Textos com `next-i18next` (pacote à parte no Next.js) | O mesmo pacote, nos dois roteadores | Pronto: conversão com `migrate-next` |
| Textos com `next-intl` (pacote à parte no Next.js) | `defineIntl`, `useTranslations` e `useFormatter` em `@tessurix/runtime/intl`: [TEXTOS.md](TEXTOS.md) | Pronto: mensagens ICU, chaves conferidas, `pathnames`, `useExtracted` e conversão |
| Ações do servidor | `defineAction` e `Form`, ou `@tessurix/react/actions` | Pronto |
| Ação dentro de um componente do servidor, `bind` e `formAction` em botões | `formAction()` e `with()`, com valores cifrados | Pronto |
| Ação passada como propriedade a um componente do cliente | `clientAction()` e `with()` | Pronto |
| `Date`, `Map`, `Set`, `BigInt` e bytes nas propriedades, nos argumentos e nas respostas | Os mesmos valores | Pronto |
| Promessa como propriedade, lida com `use()` | O mesmo código | Pronto |
| JSX devolvido por uma ação do servidor | O mesmo código. Não pode voltar dentro de outro elemento | Pronto |
| `NEXT_SERVER_ACTIONS_ENCRYPTION_KEY` | `TESSURIX_ACTION_KEY` | Pronto |

## Componentes e navegação

| Next.js | Tessurix | Situação |
| --- | --- | --- |
| `Link` | `Link`, com `href` em texto ou objeto, `replace`, `prefetch`, `scroll`, `onNavigate` e `transitionTypes` | Pronto |
| `Image` | `Image`, também com imagens importadas | Pronto |
| `getImageProps` | `getImageProps` | Pronto |
| `Form` | `Form`, com ação ou caminho | Pronto. `prefetch` prepara a página com `cacheComponents` |
| `Script` | `Script`, com `src` ou código, e `loadScript()` no lugar de `onLoad` | Pronto. O código embutido usa hash na CSP, sem `'unsafe-inline'` |
| `new Worker(new URL('./tarefa.ts', import.meta.url))` | O mesmo código, no navegador e no servidor | Pronto |
| `new URL('./arquivo', import.meta.url)` | O mesmo código, também em pacotes | Pronto. Durante o desenho de um componente no servidor, o endereço é o do arquivo no disco |
| `next/font/local` | `localFont`, com vários arquivos, `fallback` e `declarations` | Pronto |
| `next/font/google` | `googleFont` | Pronto |
| `usePathname`, `useSearchParams`, `useParams`, `useRouter` | Os mesmos nomes, como sinais, e `navigate()`. Em React, `@tessurix/react/navigation` | Pronto |
| `useOffline` | `useOffline`, como sinal, e `data-offline`. Em React, `@tessurix/react/navigation` | Pronto |
| `router.prefetch` | `prefetch()`, com `kind` e `onInvalidate` | Pronto |
| `catchError` | `errorBoundary`. Em React, `catchError` em `@tessurix/react/error` | Pronto |
| `useServerInsertedHTML`, `ServerInsertedHTMLContext` | Os mesmos nomes em `@tessurix/react/navigation` | Pronto |
| `useSuspenseQuery` e outras consultas com `<Suspense>` no servidor | O mesmo código em uma ilha React | Pronto: o HTML já leva os dados |
| `@next/third-parties` | Os mesmos nomes em `@tessurix/runtime` e `@tessurix/react/google` | Pronto |
| `useLinkStatus` | Atributo `data-pending` no link. Em React, `@tessurix/react/link` | Pronto |
| `useSelectedLayoutSegment`, `useSelectedLayoutSegments` | Os mesmos nomes, como sinais. Em React, `@tessurix/react/navigation` | Pronto |
| `useReportWebVitals` | `reportWebVitals` em `_instrumentation.client.ts`, também para páginas abertas sem recarregar | Pronto |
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
| `assetPrefix` | `assetPrefix` | Pronto |
| `images` | `remote` com `*` e `**`, `maxBytes`, `maxAge`, `maxRedirects`, `maxDiskBytes`, `qualities`, `formats`, `widths`, `allowSVG` e `allowLocalIP` | Pronto: os redirecionamentos também são conferidos |
| `imgOptConcurrency`, `imgOptOperationCache`, `imgOptMaxInputPixels`, `imgOptSequentialRead`, `imgOptTimeoutInSeconds` | `images.sharp`, com `concurrency`, `cache`, `maxPixels`, `sequentialRead` e `timeout` | Pronto |
| `imgOptMozjpeg`, `imgOptSafeMode` | As versões saem em WebP e AVIF, nunca em JPEG. O decodificador é sempre o do `sharp` | Não se aplica |
| `images.loaderFile` | `src/image-loader.ts` | Pronto |
| `images.contentSecurityPolicy`, `contentDispositionType` | Valores fixos e mais restritos que os do Next.js | Não se aplica |
| `images.path`, `disableStaticImages` | A CDN recebe o mesmo endereço do servidor | Não se aplica |
| `compress` | `compress` | Pronto |
| `experimental.inlineCss` | `inlineCss`, ligado por padrão | Pronto |
| `NEXT_PUBLIC_` | `PUBLIC_` | Pronto |
| `env`, `compiler.define`, `compiler.defineServer` | `tessurix.compiler.define` e `defineServer` no `package.json` | Pronto |
| `styled-jsx`: `<style jsx>`, `global`, `css`, `css.global`, `css.resolve` | Os mesmos, em componentes do Tessurix e do React, resolvidos no build | Pronto. Um valor que muda em um seletor ou em `@media` não é aceito |
| `compiler.removeConsole`, `reactRemoveProperties`, `styledComponents`, `emotion`, `relay` | Os mesmos nomes em `tessurix.compiler` | Pronto, sem `minify` e `transpileTemplateLiterals` do `styledComponents`, que só diminuem o código |
| `experimentalDecorators`, `emitDecoratorMetadata` | As mesmas opções do `tsconfig.json` | Pronto |
| `compiler.runAfterProductionCompile` | Um script `postbuild` no `package.json` | Não se aplica |
| `runtime = 'edge'` | Toda rota roda no Node.js, que tem as mesmas funções da Web | Não se aplica: o Next.js também está retirando esse ambiente |
| `.env.local`, `.env.production` e os demais, com `$NOME` | Os mesmos arquivos, na mesma ordem | Pronto |
| `loadEnvConfig` de `@next/env` | `loadEnvironment` de `@tessurix/cli/env` | Pronto |
| Servidor próprio, `next({ dev })` | `application({ dev })` de `@tessurix/cli/server` | Pronto |
| Multi-Zones | `basePath` em cada aplicação e `rewrites` na principal | Pronto |
| Vários domínios (multi-tenant) | `rewrite` no middleware | Pronto |
| Aplicativo instalável (PWA), `serwist`, `next-pwa` | `site.manifest` e `src/pages/_service-worker.ts`, com a lista de arquivos do build | Pronto |
| `.next/cache` no CI | `node_modules/.cache/tessurix`, e `.vercel/cache/tessurix` na Vercel | Pronto |
| `experimental.sri` | `sri` | Pronto |
| `next/experimental/testing/server` | `middlewareMatches` e `runMiddleware` em `@tessurix/runtime/testing` | Pronto |
| `strategy="worker"` em `Script` | Não funciona no App Router do Next.js | Não se aplica |
| `typedRoutes` | `typedRoutes` | Pronto |
| `sassOptions` | `tessurix.sass` no `package.json` | Pronto |
| Tailwind e CSS Modules | Tailwind 4 e CSS Modules | Pronto |
| `cacheHandler`, `cacheHandlers` | Memória, Redis ou `cacheHandler`, que também aceita a classe e o objeto escritos para o Next.js | Pronto |
| `adapterPath` | `tessurix build --adapter`, que também entrega `outputs`, `routing` e `config` no formato do Next.js | Pronto: uma só função responde a todas as rotas, e o que `modifyConfig` muda só chega ao próprio adaptador |
| `experimental.staleTimes` | `staleTimes` | Pronto: desligado por padrão |
| `serverActions.allowedOrigins` | `allowedOrigins` | Pronto |
| `serverActions.bodySizeLimit` | `maxBytes` em cada ação | Pronto |
| `cacheMaxMemorySize`, `expireTime`, `skipTrailingSlashRedirect` | Os mesmos nomes | Pronto |
| `productionBrowserSourceMaps` | `browserSourceMaps` | Pronto |
| `images.unoptimized` | `images.unoptimized` | Pronto |
| `images.localPatterns` | `images.local`, para imagens feitas por um handler. As de `public/` são redimensionadas no build | Pronto |
| `logging` | `logging` | Pronto |
| `allowedDevOrigins` | `tessurix.devHosts` no `package.json` | Pronto |
| `next dev --experimental-https` | `tessurix dev --https`, ou `--https-key` e `--https-cert` | Pronto |
| `maxDuration`, `preferredRegion` | Os mesmos nomes em páginas, layouts, handlers e `_routes.server.ts`, na Vercel | Pronto |
| `serverExternalPackages` | `tessurix.external` no `package.json`. Pacotes com código nativo ou WebAssembly entram sozinhos, também os que só outro pacote usa | Pronto: com código nativo, para a Vercel, o build precisa rodar em Linux x64 |
| `transpilePackages`, `optimizePackageImports` | Todo pacote passa pelo build, só com o que é usado | Não se aplica |
| `deploymentId`, `generateBuildId` | Arquivos com hash no nome, e `TESSURIX_PREVIOUS` para manter os da versão anterior | Pronto |
| `poweredByHeader` | O cabeçalho nunca é enviado | Não se aplica |
| `distDir`, `devIndicators` | `tessurix.distDir` no `package.json`, sempre dentro do projeto, e `devIndicators` | Pronto |
| `crossOrigin`, `generateEtags`, `reactStrictMode` | Os mesmos nomes | Pronto |
| `typescript.ignoreBuildErrors`, `typescript.tsconfigPath` | `tessurix.typescript` no `package.json` | Pronto |
| `outputHashSalt`, `NEXT_HASH_SALT` | `tessurix.hashSalt` no `package.json` e `TESSURIX_HASH_SALT` | Pronto |
| `agentRules` | `tessurix.agentRules` no `package.json`, e `--no-agents-md` ao criar | Pronto |
| `experimental.webVitalsAttribution` | `attribution` sempre chega em LCP, CLS e INP | Pronto |
| `experimental.authInterrupts` | `forbidden()` e `unauthorized()` funcionam sem opção | Pronto |
| `instrumentationInject`, `instrumentationClientInject` | `import` em `_instrumentation.server.ts` e `_instrumentation.client.ts` | Pronto |
| `pageExtensions` | Os nomes dos arquivos dizem o que é página. `tessurix.mdx.md` aceita `.md` | Não se aplica |
| `proxyClientMaxBodySize` | O corpo passa ao outro servidor sem ficar na memória | Não se aplica |
| `skipProxyUrlNormalize` | O middleware recebe o mesmo endereço no carregamento e na navegação. Só os cabeçalhos `X-Tessurix-*` mudam | Não se aplica |
| `httpAgentOptions` | O `fetch` é o do Node. `setGlobalDispatcher()` do `undici` troca o agente | Não se aplica |
| `cssChunking`, `useLightningcss` | Um só arquivo de CSS, dentro do documento quando é pequeno | Não se aplica |
| `experimental.prefetchInlining` | Cada link faz uma requisição só | Não se aplica |
| `supportsImmutableAssets` | Todo arquivo com hash no nome já é imutável | Não se aplica |
| `useTypeScriptCli`, TypeScript 7 no build | `tessurix.typescript.native`, com o 5.9 instalado ao lado | Pronto |
| `staticGeneration*`, `onDemandEntries`, `reactMaxHeadersLength`, `incrementalCacheHandlerPath`, `enablePrerenderSourceMaps`, `mdxRs`, `appDir`, `urlImports`, `exportPathMap` | Ajustes internos, ou opções retiradas do Next.js | Não se aplica |
| `agentFeedback`, `agentUpgrade` | Relatos e avisos de versão do próprio Next.js, sem telemetria aqui | Não se aplica |
| `serverComponentsHmrCache` | O mesmo nome | Pronto |
| `exposeTestingApiInProductionBuild`, `instant()` do Playwright | `exposeTestingApi` e `instant()` em `@tessurix/runtime/playwright` | Pronto |
| `goRoutes`, `route.go`, `proxy.go` | Experimento em outra linguagem. `rewrites` leva a um servidor em Go | Não se aplica |
| `next/experimental/image-optimizer-transform` | Peça para quem hospeda o Next.js. Aqui, use `sharp` direto | Não se aplica |
| `reactCompiler` | `tessurix.reactCompiler` no `package.json`, para as ilhas React. Componentes Tessurix não têm nova renderização para evitar | Pronto |
| `turbopack.rules`, `webpack` com loaders, SVGR | `tessurix.loaders` no `package.json`, e `?component` ou `?react` em SVG. Um loader não produz CSS nem emite arquivos | Pronto |
| `with { type: 'text' }`, `with { type: 'bytes' }` e `with { turbopackLoader }` | As mesmas palavras | Pronto |
| `import.meta.glob` | O mesmo nome, com `eager`, `import`, `query`, `base` e `caseSensitive`, também fora de `src` | Pronto |
| `import.meta.env` | `DEV`, `PROD`, `MODE`, `BASE_URL` e `SSR` | Pronto |
| Comentários `webpackIgnore`, `turbopackIgnore` e `turbopackOptional` | Os mesmos | Pronto |
| `turbopack.resolveAlias`, `paths` e `baseUrl` | `paths` e `baseUrl` no `tsconfig.json` | Pronto |
| `turbopack.resolveExtensions` | `moduleSuffixes` no `tsconfig.json`. `migrate-next` já escolhe os arquivos | Pronto |
| `postcss.config.*` | O mesmo arquivo. O Tailwind não precisa dele | Pronto |
| `babel.config.*`, `.babelrc` | O mesmo arquivo, para os arquivos de `src` | Pronto |
| `browserslist` | O mesmo nome, a partir de Chrome 89 e Safari 15 | Pronto |
| Plugins de `webpack` e as demais opções de `turbopack*` |  | Não se aplica |

## Linha de comando e agentes

| Next.js | Tessurix | Situação |
| --- | --- | --- |
| `next dev`, `next build`, `next start`, com `[directory]`, `-p` e `-H` | `tessurix dev`, `build` e `start`, com as mesmas opções. `-H` começa em `127.0.0.1` | Pronto |
| `--experimental-https*` | `--https`, `--https-key` e `--https-cert` | Pronto |
| `--experimental-https-ca` | `NODE_EXTRA_CA_CERTS` do Node | Pronto |
| `--keepAliveTimeout` | `--keep-alive-timeout` | Pronto |
| `--no-mangling`, `--profile` | Os mesmos nomes | Pronto |
| `next info` | `tessurix info` | Pronto |
| `next typegen` | `tessurix typegen` | Pronto |
| `next analyze`, `--analyze`, `--snapshot`, `analyze export` | `tessurix analyze`, com `--snapshot` e `--json`. A página abre sem servidor | Pronto |
| `next upgrade` | `tessurix upgrade`, com `--revision` e `--dry-run`. Não altera o código | Pronto |
| `next experimental-request-insights`, `requestInsights` | `tessurix requests`: tempo, cache e cada `fetch` | Pronto |
| Servidor MCP em `/_next/mcp` | `/_tessurix/mcp`, sem instalar nada | Pronto. `compile_route` e `get_compilation_issues` não se aplicam: cada edição já compila tudo, e `get_errors` mostra o resultado |
| `create-next-app` | `create-tessurix`, com `--api`, `--react`, `--react-compiler`, `--no-linter` e `--no-agents-md` | Pronto: TypeScript, Tailwind e Biome já vêm |
| `--debug-prerender`, `--debug-build-paths` | O build sempre mostra o arquivo e a linha em `src/`, e cada edição em `dev` faz o build inteiro | Não se aplica |
| `--experimental-cpu-prof`, `--experimental-upload-trace` | `NODE_OPTIONS=--cpu-prof` do Node | Não se aplica |
| `--experimental-build-mode` | `--build-mode`, com `compile` e `generate`. O nome do Next.js também vale | Pronto: as variáveis `PUBLIC_` são as da compilação |
| `--experimental-app-only` | Todas as páginas ficam em uma pasta só | Não se aplica |
| `--turbopack`, `--webpack`, `--experimental-new-server`, `next telemetry` | Um só compilador e um só servidor, sem telemetria | Não se aplica |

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

### Página com parte estática e região do visitante

`pnpm bench:partial` monta a mesma página nos dois frameworks: 200 itens em cache e uma região que lê um cookie e espera 20 ms. O Next.js usa `cacheComponents`. Tempos em ms, e "lista" é o tempo até os itens chegarem.

Node 24.24.0, Intel(R) Xeon(R) Processor @ 2.10GHz com 4 núcleos, Next.js 16.5.3, 8 rodadas.

| Servidor | Paralelas | Lista p50 | Lista p95 | Fim p50 | Páginas/s |
| --- | ---: | ---: | ---: | ---: | ---: |
| Tessurix | 1 | 0,79 | 1,23 | 21,08 | 47 |
| Tessurix sem `cacheComponents` | 1 | 0,82 | 1,08 | 21,07 | 47 |
| Next.js | 1 | 1,67 | 2,32 | 25,65 | 38 |
| Tessurix | 32 | 1,02 | 3,84 | 21,14 | 1464 |
| Tessurix sem `cacheComponents` | 32 | 1,18 | 4,50 | 21,05 | 1473 |
| Next.js | 32 | 30,30 | 262,47 | 241,29 | 124 |

Nesta página, `cacheComponents` quase não muda o tempo do Tessurix, porque os itens já estavam em cache e o `Defer` já enviava o resto depois. Com 32 conexões e espera de 20 ms, o máximo possível é 1600 páginas/s.
