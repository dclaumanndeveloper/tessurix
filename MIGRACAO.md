# Migração do Next.js

O Tessurix não implementa a API do Next.js. O comando `migrate-next` converte os padrões mais frequentes do App Router e do Pages Router e lista o que precisa de decisão. O projeto original não é alterado.

## Passo a passo

```sh
pnpm create tessurix@latest novo-app
cd novo-app
pnpm install
pnpm exec tessurix migrate-next ../app-next --write .
pnpm install
pnpm exec tessurix build
```

1. Leia `MIGRACAO-NEXT.md`, criado no destino. Cada item tem arquivo, linha e orientação.
2. Escreva `authorize` nas rotas de `src/pages/api/actions/`. Faça o mesmo em cada `formAction()` e `clientAction()`. Até lá todas as ações respondem 403.
3. Corrija os erros do build. Eles costumam repetir os itens da lista.
4. Teste cada página no navegador. A conversão não garante o mesmo comportamento.

Para apenas listar as rotas, use `pnpm exec tessurix migrate-next ../app-next`. O comando recusa substituir arquivos de um destino já editado. `--force` libera a substituição.

## O que é convertido

| Next.js | Tessurix |
|---|---|
| `app/**/page.tsx`, `layout`, `loading`, `error`, `not-found` | `src/pages/**` com os nomes do Tessurix |
| `forbidden`, `unauthorized`, `global-not-found` | `_forbidden`, `_unauthorized` e `_global-not-found`, na raiz |
| `compiler`, `env`, decoradores do `tsconfig.json` | `tessurix.compiler` no `package.json` e as mesmas opções no `tsconfig.json`. Um valor calculado fica no relatório |
| Arquivos `.d.ts` do projeto | Os mesmos, sem os tipos do Next.js |
| `"use client"` | Componente React mantido, com uma ilha em `src/pages/react/` |
| Componente de um pacote em um componente do servidor | Uma ilha quando o pacote o marca com `"use client"`, também em `<Tabs.Root>`. Os outros só geram HTML. Instale os pacotes do projeto Next.js antes de converter |
| `asChild`, `<Dialog>` com suas partes, funções que devolvem elementos, em um componente do servidor | Um componente React em um arquivo ao lado, como `home-dialog.tsx`. Um componente que espera por dados é passado a ele já desenhado. Com um objeto inteiro nas propriedades, o relatório pede para passar só os campos usados |
| `<Card.Content>` de um pacote, ou uma propriedade com um valor de um arquivo `"use client"`, como `theme={theme}`, em um componente do servidor | Um componente React em um arquivo ao lado, que recebe `children` do servidor |
| `{...mantineHtmlProps}` em `<html>` e componentes no `<head>` | `site.html`, com os atributos que o pacote escreve, e o começo do layout |
| `forwardRef`, `Slot` e `<Comp>` com a tag em uma variável | Componente React mantido, desenhado só no servidor quando nada nele roda no navegador |
| `cache` do React | `remember()` |
| `geist/font/sans` e outros pacotes de fontes | `localFont()` em `site.fonts`, com os arquivos em `public/fonts` |
| Lista ou contador em memória, em um arquivo do servidor | O arquivo vira `.server.ts`, com uma cópia para o site inteiro |
| Pacotes que importam `next/navigation`, `next/link`, `next/headers`, `next/server` e outros | Sem mudança: recebem os equivalentes do Tessurix |
| `"use server"` em um arquivo | Módulo `.server.ts`, rota com `authorize` e chamada para o componente |
| `"use server"` dentro de um componente do servidor | `formAction` fora do componente, com os valores usados em `with()` e as funções que a ação chama dentro dela |
| Ação passada como propriedade a um componente do cliente | `clientAction`, com `authorize` |
| `<form action={acao}>`, `formAction={acao}` e `acao.bind(null, id)` no servidor | `Form` e `formAction`, com `authorize` |
| `metadata`, `generateMetadata`, `generateStaticParams` | Metadados e parâmetros da página |
| `opengraph-image.tsx`, `twitter-image.tsx`, `icon.tsx`, `apple-icon.tsx` | Os mesmos nomes, com `_` na frente e `.server.tsx` |
| `opengraph-image.png`, `opengraph-image.alt.txt`, `icon.svg` e as demais imagens | O mesmo arquivo, com `_` na frente |
| `ImageResponse` | O mesmo nome em `@tessurix/runtime` |
| `next/link`, `next/image`, `next/form`, `next/navigation` | `Link`, `Image`, `Form`, `redirect`, `notFound` |
| `next/dynamic` | `dynamic` |
| `route.ts` | Handler com `Request` e `Response` |
| `Suspense` | `Defer` |
| Página estática ou dinâmica, escolhida pelo build | `prerender = 'auto'` em `_routes.server.ts`. `force-dynamic` e `revalidate = 0` viram `prerender = false` |
| `next-mdx-remote/rsc` | `@tessurix/runtime/mdx`. No navegador, `next-mdx-remote` continua e pede `'unsafe-eval'` na CSP: confira o relatório |
| `instrumentation.ts` e `instrumentation-client.ts`, como os do Sentry | `_instrumentation.server.ts`, com `requestErrors()`, e `_instrumentation.client.ts`, com `onNavigationStart` |
| `global-error.tsx` | `_error` na raiz, se não houver `app/error.tsx` |
| Componentes de `@react-pdf/renderer`, `@react-email/*` e `react-dom/server` | Continuam em React, porque o pacote recebe os elementos |
| Serviços que o navegador chama | `csp` em `_routes.server.ts`, com as origens dos pacotes conhecidos, dos endereços escritos no código e das variáveis `PUBLIC_*_URL`, `_HOST` e `_DSN` |
| `process.env.SEGREDO` em um arquivo dos dois lados, como o `env.ts` do `@t3-oss/env-nextjs` | A leitura só acontece no servidor. `NEXT_PUBLIC_` vira `PUBLIC_` |
| `import 'pacote/style.css'` | `@import` em `src/style.css` |
| `<style jsx>` e `styled-jsx/css` | Os mesmos, resolvidos no build. `StyleRegistry` não é mais necessário |
| Comandos do `package.json`, como `db:push`, `seed` e `typecheck` | Os mesmos, com os arquivos que eles rodam e os endereços novos. Os do Next.js, do ESLint, do Storybook, do Jest e do Vitest ficam no relatório |
| `drizzle.config.ts` e configurações de outras ferramentas, `docker-compose.yml` | O mesmo arquivo, com `./db/schema.ts` trocado por `./src/db/schema.ts`. Um padrão como `./db/schema/*.ts` leva também o que nenhuma página usa |
| Testes que o Node ou o `tsx` rodam com `--test` | Os mesmos, com os `import` corrigidos |
| `Content-Security-Policy` com nonce em `middleware.ts` ou `proxy.ts` | A mesma. Os scripts do Tessurix recebem o nonce de cada resposta |
| `defaultValue` em `<input>`, `<textarea>` e `<select>` de uma página do servidor | `value` |
| Ação passada como propriedade a um componente do servidor | A mesma propriedade, com o tipo `FormAction` |
| `metadataBase` com `http://localhost` | `TESSURIX_ORIGIN`, com esse endereço quando ela não existe |
| `allowBuilds` e `onlyBuiltDependencies` do pnpm | Somados ao `pnpm-workspace.yaml` do destino |
| Testes do Jest e do Vitest, histórias e testes do Cypress | Não são copiados. O relatório diz o que fazer com cada um |
| Componente do cliente que usa `Children` | Ilha com `{ children: 'list' }` |
| `cacheComponents` | O mesmo nome em `_routes.server.ts`. Suas páginas precisam de `Defer` nos mesmos lugares de `Suspense` |
| `"use cache"`, `"use cache: remote"`, `unstable_cache` | `cache()` com `key`, prazo e tags. Em uma função dentro de outra, os valores de fora entram na lista de argumentos |
| `"use cache: private"` | `privateCache()` |
| `sitemap.ts`, `robots.ts`, `manifest.ts` | `_sitemap.server.ts`, `_robots.server.ts`, `_manifest.server.ts`. Os arquivos `.xml`, `.txt` e `.json` vão para `public/` |
| `use(promessa)` em um componente do servidor | `await` |
| `next/legacy/image`, e `layout`, `objectFit` e `objectPosition` | `Image` com `fill` e `style` |
| `cacheLife`, `cacheTag`, `revalidatePath`, `revalidateTag`, `updateTag`, `refresh` | Os mesmos nomes em `@tessurix/runtime`. `cacheLife` do `next.config` vai para `_routes.server.ts` |
| `middleware.ts` ou `proxy.ts`, com `config.matcher` | `src/pages/_middleware.server.ts`, com `matcher` |
| `NextRequest`, `NextResponse` | `AppRequest` e `AppResponse`, de `@tessurix/runtime/server`. `nextUrl` vira `address`. Quando o arquivo só usa `json`, ficam `Request` e `Response` |
| `cookies().get('x')?.value` | `cookies().get('x')` |
| `params` e `searchParams` | Valores na página: `params` e `query`, que `searchValues(query)` lê como objeto. Os componentes que recebem as promessas continuam com elas |
| Página que passa `props` inteiro a uma função | `pageProps(page)`, com os nomes e as promessas do Next.js |
| Página com `"use client"` que lê `use(params)` ou `use(searchParams)` | Componente mantido, com `pageView()` na ilha |
| Prisma | `schema.prisma`, migrações e `prisma.config.ts` nos mesmos lugares, com o cliente em `src/generated/`. `prisma generate` roda a cada instalação. Bancos `.db` do seu computador não são copiados |
| `@serwist/next`, `@serwist/turbopack` | O seu `sw.ts` vira `src/pages/_service-worker.ts`, publicado em `/sw.js` com a lista de arquivos do build |
| `next-pwa`, `@ducanh2912/next-pwa` | Um `_service-worker.ts` que guarda os arquivos do build e mostra a página sem rede. `runtimeCaching` fica para você conferir |
| `next-sitemap` | O sitemap do Tessurix, com `siteUrl` em `site.origin` e `exclude` como `sitemap = false` em cada página |
| `registerApolloClient`, `PreloadQuery` | `remember()`, com um cliente por requisição. `PreloadQuery` só mostra os filhos: a consulta roda no servidor quando eles são desenhados |
| `@clerk/nextjs` | O mesmo pacote. `ClerkProvider` e os botões viram ilhas, e `<Show>`, `<SignedIn>`, `<SignedOut>` e `<Protect>` ficam em `src/clerk.server.tsx`, desenhados no servidor. As chaves vão no `.env`, com `PUBLIC_` no lugar de `NEXT_PUBLIC_`. O modo sem chaves do Clerk não funciona |
| `zustand`, `nuqs`, `next-themes`, `nextjs-toploader`, `clsx`, `class-variance-authority` | Os módulos próprios do Tessurix, com os mesmos nomes: [Estado, endereço, tema e progresso](ESTADO.md). Os pacotes saem do `package.json` |
| `@tanstack/react-query`, `@tanstack/react-query-devtools`, `swr` | Os módulos próprios, com os mesmos nomes: [Consultas no navegador](CONSULTAS.md). O pacote fica quando outro precisa dele, como o tRPC |
| `react-hook-form`, `@hookform/resolvers`, `@hookform/error-message` | Os módulos próprios, com os mesmos nomes: [Formulários no navegador](FORMULARIOS.md). O pacote fica quando outra biblioteca precisa dele |
| `usehooks-ts`, `use-debounce`, `react-intersection-observer`, `react-hotkeys-hook`, `react-dropzone` | Os módulos próprios, com os mesmos nomes: [Utilitários do navegador](NAVEGADOR.md) |
| `uuid`, `nanoid`, `js-cookie`, `ms`, `slugify`, `dotenv`, `react-textarea-autosize`, `tw-animate-css`, `tailwindcss-animate` | O código próprio, com os mesmos nomes: [Identificadores, cookies, texto, .env e campos](MIUDOS.md). O pacote fica quando o projeto o usa com `require()` ou por um endereço interno |
| `classnames`, `tiny-invariant`, `fast-deep-equal`, `react-fast-compare`, `mitt`, `eventemitter3`, `p-limit`, `p-retry`, `change-case`, `pretty-bytes`, `filesize`, `idb-keyval`, `ulid`, `@paralleldrive/cuid2`, `cookie`, `nookies`, `cookies-next`, `universal-cookie`, `react-cookie`, `query-string`, `qs`, `copy-to-clipboard`, `react-copy-to-clipboard`, `file-saver`, `reading-time`, `timeago.js`, `react-timeago`, `currency.js`, `lru-cache`, `node-cache`, `tinycolor2` | O código próprio, com os mesmos nomes: [Funções pequenas](FUNCOES.md). O guia diz quais versões e quando o pacote fica |
| `react-error-boundary`, `react-loading-skeleton`, `react-spinners`, `react-countup`, `react-type-animation`, `react-fast-marquee`, `react-infinite-scroll-component`, `react-otp-input`, `react-use-measure`, `react-wrap-balancer`, `react-responsive`, `react-idle-timer`, `react-to-print`, `react-remove-scroll`, `focus-trap-react`, `react-modal`, `react-tooltip`, `react-transition-group`, `react-helmet-async`, `@uidotdev/usehooks`, `react-use`, `ahooks`, `react-scroll`, `@marsidev/react-turnstile`, `react-google-recaptcha`, `react-share`, `canvas-confetti`, `react-confetti`, `react-signature-canvas` | O código próprio, com os mesmos nomes: [Componentes pequenos](PECAS.md). O guia diz quais versões, o que muda e quando o pacote fica |
| `@reduxjs/toolkit`, `redux`, `redux-thunk`, `reselect`, `react-redux`, `immer`, `use-immer`, `jotai`, `superjson`, `lodash`, `lodash-es` e os pacotes com uma função, como `lodash.debounce` | O código próprio, com os mesmos nomes: [Lojas e dados](LOJAS.md). A família do Redux e o Immer ficam quando o projeto usa RTK Query. `lodash` fica quando o projeto usa `_(lista)`, `_.chain` ou `lodash/fp` |
| `react-number-format` 5, `react-colorful`, `imask` e `react-imask` 7, `react-datepicker` 7 a 9, `react-image-crop` 10 a 12, `react-easy-crop` 5 e 6, `formik` 2, `@tanstack/react-form` 1 e `@tanstack/react-store`, com o CSS | O código próprio, com os mesmos nomes e classes: [Máscaras, cores, datas, recortes e formulários](CAMPOS.md). O guia diz quando o pacote fica |
| `date-fns` 3 ou mais novo, com `date-fns/locale`, e `dayjs`, com os plugins e os idiomas | O código próprio, com os mesmos nomes: [Datas](DATAS.md). O pacote fica quando o projeto usa um idioma que não está aqui, `date-fns/fp` ou outro pacote que o pede |
| `sonner`, `react-hot-toast` | Os módulos próprios, com os mesmos nomes, atributos e variáveis de CSS: [Avisos na tela](AVISOS.md). O pacote fica quando outra biblioteca também abre avisos com ele |
| `cmdk`, `vaul`, `input-otp`, `react-day-picker` 9 ou mais novo, com o CSS e os idiomas, e `@date-fns/tz` | Os módulos próprios, com os mesmos nomes, atributos e classes: [Comandos, gaveta, código e calendário](PAINEIS.md). O guia diz quando o pacote fica |
| `embla-carousel-react`, `embla-carousel` e `embla-carousel-autoplay` 8, e `react-resizable-panels` 2, 3 e 4 | Os módulos próprios, com os mesmos nomes e atributos: [Carrossel e painéis](CARROSSEL.md). O guia diz quando o pacote fica |
| `@tanstack/react-table` 8, `@tanstack/react-virtual` 3, `react-window` 1 e 2, `react-virtuoso` 4 | Os módulos próprios, com os mesmos nomes e tipos: [Tabelas e listas longas](TABELAS.md). A versão 9 da tabela fica no pacote |
| `@radix-ui/react-*`, `radix-ui` | Os módulos próprios, com os mesmos nomes: [Componentes do Radix UI](PRIMITIVAS.md) |
| `lucide-react`, `@radix-ui/react-icons`, `@heroicons/react`, `@tabler/icons-react`, `@tabler/icons` 1, `@phosphor-icons/react`, `phosphor-react` | O pacote próprio, com os mesmos nomes e desenhos: [Ícones](ICONES.md). Um nome que o conjunto não tem mais continua no pacote original |
| `motion`, `framer-motion`, `@formkit/auto-animate` | O módulo próprio, com os mesmos nomes: [Animações](ANIMACOES.md) |
| `@dnd-kit/core`, `sortable`, `utilities`, `modifiers` | O módulo próprio, com os mesmos nomes: [Arrastar e soltar](ARRASTAR.md) |
| `react-email`, `@react-email/components`, `@react-email/render` e os pacotes de cada elemento | O módulo próprio, com os mesmos nomes: [E-mails](EMAIL.md). No Resend, `react:` vira `html: await render(…)` |
| `@ai-sdk/react`, e o que a tela usa de `ai` | O módulo próprio, com os mesmos nomes: [Conversa com IA](CONVERSA.md). As rotas continuam com o pacote `ai` |
| `@t3-oss/env-nextjs`, `@t3-oss/env-core` | `createEnv`, de `@tessurix/runtime/env`, com as mesmas opções. `import './src/env'` no `next.config` passa para `src/pages/_routes.server.ts` |
| Arquivos `"use server"` dentro de um pacote | Só as funções que o navegador usa respondem, em `/api/_tessurix`. Como no Next.js, o pacote decide quem pode chamar |
| `velite` | `src/velite.config.ts`, com os dados em `src/.velite/` e o comando em `tessurix.generate` |
| `fumadocs-core`, `fumadocs-ui`, `fumadocs-mdx` | O módulo próprio, com os mesmos componentes: [Site de documentação](DOCUMENTACAO.md) |
| `contentlayer`, `nextra` | Não são convertidos. O relatório avisa |
| `iron-session` e outros pacotes que recebem `cookies()` | `cookieStore()` |
| `partialPrefetching`, `ensureStatic`, `instant`, `prefetch`, `navigation()` | Os mesmos nomes |
| `next-i18next` | O mesmo pacote. No servidor, `useT()` vira `await readT()`, de `src/i18next.server.tsx`, e o provedor vira ilha. `next-i18next.config.js` e `public/locales` acompanham o servidor em `tessurix.files` |
| `next/root-params` | `useParams()`. Em `generateStaticParams`, use o parâmetro que a função recebe |
| `<Link prefetch>` | `prefetch="full"` |
| `className`, `htmlFor`, `style` com objeto | Atributos HTML |
| Rotas paralelas em `@nome` e `default` | `_slot-nome/` e `_default.server.tsx`. O layout recebe as regiões com o mesmo nome |
| Rotas interceptadas em `(.)foto`, `(..)foto` e `(...)foto` | As mesmas pastas, com `index.server.tsx` |
| Sass, `sassOptions` e `assetPrefix` | Os mesmos arquivos, `tessurix.sass` no `package.json` e `assetPrefix` |
| Tailwind 3 com `@tailwind` | Tailwind 4 |
| `postcss.config`, `babel.config`, `.babelrc` e `browserslist` | Os mesmos, com os pacotes que usam. Uma configuração que só tem o que o build já faz é retirada |
| `resolveExtensions` | A conversão usa o arquivo escolhido por ele. Para os próximos, use `moduleSuffixes` |
| `NEXT_PUBLIC_` | `PUBLIC_`. Os arquivos `.env` não são copiados, só os de exemplo: copie-os e troque o prefixo |
| `route.ts` com `dynamic = 'force-static'` | `prerender = true` |
| `experimental.sri` | `sri` em `_routes.server.ts` |
| `redirects`, `rewrites` e `headers` do `next.config` | As mesmas funções em `_routes.server.ts`, quando não usam outros valores do arquivo |
| `after`, `cookies`, `draftMode`, `forbidden`, `headers`, `permanentRedirect`, `unauthorized`, `userAgent` | Os mesmos nomes em `@tessurix/runtime` |
| `getImageProps`, `useOffline`, `catchError`, `unstable_rethrow`, `useServerInsertedHTML` e as funções `experimental_taint*` | Os nomes correspondentes em `@tessurix/runtime` ou `@tessurix/react` |
| `cacheMaxMemorySize`, `expireTime`, `htmlLimitedBots`, `logging`, `productionBrowserSourceMaps`, `skipTrailingSlashRedirect`, `staleTimes`, `allowedOrigins`, `images` | Opções em `_routes.server.ts`, quando o valor está escrito no arquivo |
| `maxDuration` e `preferredRegion` | Os mesmos nomes |
| `@next/third-parties/google` | Os mesmos nomes, com as origens em `csp` |
| `crossOrigin`, `generateEtags`, `reactStrictMode`, `compress` | Os mesmos nomes em `_routes.server.ts` |
| `outputHashSalt`, `serverExternalPackages`, `typescript.ignoreBuildErrors`, `agentRules`, `reactCompiler` | `tessurix.hashSalt`, `external`, `typescript`, `agentRules` e `reactCompiler` no `package.json` |
| `turbopack.rules` e as regras simples de `webpack` | `tessurix.loaders` no `package.json`. O resto de `webpack` aparece no relatório |
| `import.meta.glob`, `import.meta.env`, `with { turbopackLoader }` e os comentários de `import()` | Os mesmos. Quando os arquivos mudam de nome na conversão, `import.meta.glob` vira uma lista, e o relatório avisa |
| `@svgr/webpack` | `import Marca from './marca.svg?component'` nas páginas e `?react` nos componentes React |
| `distDir`, `devIndicators` | `tessurix.distDir` no `package.json` e `devIndicators` |
| `allowedDevOrigins` | `tessurix.devHosts` no `package.json` |
| Arquivos lidos de `process.cwd()` | `tessurix.files` no `package.json` |

### NextAuth

As versões 4 e 5 são convertidas para [`createAuth()`](LOGIN.md), sem pacote externo.

| NextAuth | Projeto criado |
|---|---|
| `NextAuth()`, `authOptions`, `getServerSession` | `createAuth()` e `auth()` |
| `next-auth/providers/*` | A função de mesmo nome, como `apple()` e `keycloak()` |
| Resend, SendGrid, Postmark, Mailgun, Forward Email e Loops | A função de mesmo nome. Com `sendVerificationRequest`, `emailLink({ send })` |
| Nodemailer | `emailLink({ send })` com o pacote `nodemailer` |
| `signIn('passkey')` de `next-auth/webauthn` | `signInWithPasskey()` e `createPasskey()` |
| `Credentials` | `credentials()`. `fields` sai de `credentials` ou do que `authorize` lê |
| `auth` como middleware, `callbacks.authorized` e `auth((request) => …)` | `_middleware.server.ts` com a mesma regra |
| `next-auth/react` | `@tessurix/react/session` |
| Tipos em `declare module 'next-auth'` | `src/auth-types.d.ts` |

O relatório lista o que não tem par: Azure DevOps, Bungie, Instagram, NetSuite, Osso e Passage, `withAuth`, `callbacks.redirect`, `pages.signOut`, `cookies` e `logger`. Um projeto que protege páginas com `next-auth/middleware` só compila depois que você escreve a regra. Adaptadores `@auth/*-adapter` são mantidos, mas não foram testados. Defina `AUTH_SECRET` e confira os endereços de retorno em cada provedor.

### Pages Router

Cada arquivo de `pages/` é separado em dois: a tela vai para `src/views/`, e os dados para `src/pages/`, só no servidor. O resultado usa [uma aplicação React para todas as páginas](PAGES.md), então o estado do `_app` continua entre elas.

| Pages Router | Projeto criado |
|---|---|
| `getServerSideProps`, `getStaticProps`, `getStaticPaths`, `getInitialProps` | As mesmas funções, em `servePage()` |
| Página sem dados | Pronta no build |
| `revalidate` no resultado, `fallback: false` | `export const revalidate` e `dynamicParams = false` |
| `_app`, `404`, `500`, `_error` | `pagesApp()`, `_not-found` e `_error` |
| `<html className>`, `data-*` e `<link>` do `<head>` | `site.html` e `metadata.links`, quando o valor está escrito no arquivo |
| `<script dangerouslySetInnerHTML>`, no `<head>` ou no `<body>`, e JSON-LD | `Script`, com o código aceito pela CSP por hash |
| `import foto from './foto.png'`, `style` e `href` com objeto | Os mesmos, sem mudança |
| `_document` | `<html lang>`, partes fixas do `<head>` e do `<body>` |
| `pages/api/*` | `nodeHandlers()`. Com `runtime: 'edge'`, um handler com `Request` |
| `next/router`, `next/head`, `next/script`, `next/error`, `next/app` | Os módulos correspondentes de `@tessurix/react` |
| `i18n` do `next.config` | `i18n` em `_routes.server.ts` e as páginas em `[locale]/` |
| `pages/` e `app/` juntos | Dois grupos, `(pages)` e `(app)`, cada um com seu layout |

Diferenças para conferir:

- `getInitialProps` roda sempre no servidor. No Next.js, roda no navegador depois do primeiro acesso.
- `router.isFallback` é sempre `false`.
- `revalidate` é um só valor por página. O relatório avisa quando ele muda com o resultado.
- Textos em MDX de `pages/` viram `src/views/<página>.react.mdx`, desenhados por React. `getStaticProps` exportado dentro de um texto fica no relatório.
- `_document.getInitialProps`, AMP e `next/config` ficam no relatório ou para você.

### Idiomas

Um projeto com `app/[lang]`, `proxy` e dicionários em JSON é convertido e continua com as mesmas regras. `<html lang={lang}>` vira `site.localeParam`. Depois, você pode trocar o `proxy` e o prefixo escrito nos links por [`i18n`](IDIOMAS.md).

Um projeto com `next-intl` é convertido inteiro: `getRequestConfig` vira `src/pages/_intl.server.ts`, `defineRouting` vira `i18n`, com `pathnames` e domínios, e o middleware sai, porque `i18n` faz o trabalho dele. `Link`, `redirect` e `useRouter` de `createNavigation` vêm de `@tessurix/runtime/intl` e `@tessurix/react/intl`. O cookie continua `NEXT_LOCALE`, então a escolha dos visitantes se mantém. Isso inclui `localePrefix: 'never'` e prefixos com outro nome. `useExtracted` também, com os catálogos em JSON ou em PO, que passam para JSON. Veja [Textos](TEXTOS.md).

### Login

O projeto convertido traz o próprio login, então `_routes.server.ts` recebe `accounts = false`. Isso libera `/login`, `/conta`, `/auth/*` e `/api/me`, que as contas internas do Tessurix usariam.

### O que fica para você

Ficam para você: o restante do `next.config` e pacotes com `"use server"` em CommonJS ou dentro de uma função. [Os outros funcionam](REACT.md#limites).

## Resultado em dois projetos

Medido com dois exemplos mantidos pela Vercel: `blog-starter`, um site de conteúdo, e o projeto final do curso `next-learn/dashboard`, um painel com login e PostgreSQL. São exemplos públicos de outros autores, não produtos em operação.

| | blog-starter | next-learn/dashboard |
|---|---|---|
| Arquivos lidos | 23 | 40 |
| Convertidos sem pendência | 21 | 35 |
| Itens no relatório | 8 | 12 |
| Build logo após a conversão | Passa | Falha no login e na ação do menu, ambos listados |

No blog, foi preciso mover para `public/` o script que escolhe o tema antes da pintura. As fontes e alguns links do `<head>` são opcionais. Depois desta medição, o conversor passou a tratar scripts embutidos e links do `<head>`.

No painel, as mudanças manuais foram estas:

- login reescrito com uma tabela de sessões e `bcrypt`, no lugar do NextAuth, que na época não era convertido;
- `_middleware.server.ts` no lugar de `proxy.ts`, que na época não era convertido;
- um handler para sair e o formulário correspondente no menu;
- `authorize` nas ações das faturas;
- liberação do script de instalação do `bcrypt` no pnpm.

Depois disso o painel passou no navegador por login certo e errado, página protegida, busca, paginação, criação com erro e com sucesso, edição, exclusão, páginas de erro e saída.

`pnpm test:migration` converte dois projetos menores, escritos para o teste, e confere o resultado.

## Limites conhecidos

- Este guia ainda não foi validado por terceiros. Se você migrar um projeto, [abra uma issue](https://github.com/dclaumanndeveloper/tessurix/issues) com o que faltou, sem dados privados.
- O estado de um componente React do App Router se perde ao mudar de página, exceto em layouts mantidos e em ilhas com `persist`.
- Classes do Tailwind que mudaram de tamanho entre as versões 3 e 4 precisam de conferência visual.
