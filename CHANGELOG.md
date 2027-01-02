# Histórico do Tessurix

## 0.6.0-alpha.13

- Correção: restaurada a instalação de `firefox` e `webkit` do Playwright no job `verify (windows-latest)` em `.github/workflows/release.yml` para `test-phase2.mjs`.
- Correção: `test-login.mjs` remove a credencial virtual CDP criada durante tentativa recusada com `AccountNotLinked`, mantendo o comportamento anti-enumeração de `askDevice()` e tornando o login seguinte determinístico.
- Correção: `remarkInclude()` em `ssr/mdx-docs.mjs` preserva `file` em `txPath` e `found.files` mantendo `realpath()` para confinamento de segurança, `.git`/`.env*` e leitura — corrigindo caminhos curtos 8.3 (`RUNNER~1`) no Windows.

## 0.6.0-alpha.12

- Correção: `lateChildren()` usa `complete(html, true)` em `ssr/renderer.mjs` para preservar entradas em `tessurix.waits` durante a resolução de componentes filhos aninhados com `<Suspense>`.
- Correção: regra `@media(prefers-reduced-motion:reduce)` minificada e sincronizada entre `src/react/tooltip.css` e `src/react/small/tooltip.ts` (paridade validada por `test-own-parts.mjs`).

## 0.6.0-alpha.11

- Segurança (Fase 1 e Fase 2): `pinnedGet()` com DNS fixado e sub-redes IPv6 completas em `ssr/images.mjs` (fechando SSRF/DNS rebinding em `remoteImages` e `picture()`); teto de 10 MB para `data:` URIs; endurecimento da denylist `withoutDanger` e validação de `scope` em `compileMDX`; allowlist de tags/atributos em `head` e assinatura HMAC em `<template data-tx-heads>`; validação de `data-video`, `data-google` e `lazyScripts()` em `ssr/navigation.mjs`; neutralização em `src/react/server.ts`; proteção CSRF via `Sec-Fetch-Site`/`Referer` em `endpoint()`; `Permissions-Policy`, `X-Frame-Options: DENY` e `HSTS` em HTTPS; proteção contra prototype pollution em `unset()` e `invertBy()`; e confinamento via `realpath()` (bloqueando `.git` e `.env*`) em `remarkInclude`.
- Autenticação: consumo único server-side de desafios passkey; vínculo de `Flow.uId` a sessão recente antes de vincular OAuth; `Cache-Control: no-store` direto nos endpoints sensíveis de `src/auth/index.ts`; normalização e teto por IP no rate-limit de credenciais (`TESSURIX_TRUST_PROXY=1`); remoção de enumeração de e-mail em `askDevice()`; suporte à rotação de `AUTH_SECRET` em `byLink()`; e ticket de uso único em `form_post` sem expor `code`/`state`/`user` na URL.
- Cache e confiabilidade: despejo incondicional de 60 s em `tessurix.waits`; LRU O(1) por hash em `compress`, `tagOf`, `inline`, `route-css`, `images` e cotas separadas para rotas dinâmicas; `Vary: Sec-Fetch-Dest` em páginas `page.cdn`; Lua `expire`/`unlock` atômicos, contador de geração em `sharedPage` e serialização em `handlerStore`; `id` SHA-256 calculado antes de `initialize()`; cancelamento por `AbortController` e limpeza de `coder` no streaming; escrita atômica no `build-cache`, reaquisição atômica de `lock()` e prerender paralelo (concorrência 4).
- UI, acessibilidade e estado: `@media (prefers-reduced-motion: reduce)` em `animate.css`, `calendar.css`, `image-crop.css` e `tooltip.css`; `Tooltip` (`popover="manual"`, `Escape` global e grace delay de 150 ms) e `DropdownMenu` (toggle sem reabrir e `aria-controls` em submenus); correções em `toast.ts`, `trap.ts`, `layer.ts`, `modal.ts`, `navigation.mjs` (`WeakMap`), `chat.ts` e `query.ts`; fallback de `<option>` no SSR de `Select`; `rAF` em `place.ts`; tratamento de `QuotaExceededError` em `persist()`; guarda de navegação em `search.ts`; tree-shaking de `chart.js`; e reabilitação das 6 regras `a11y/*` no Biome em `src/ui-kit/`.
- Build, CI, licenças e release: `--locked` nos comandos `cargo`, `rust-toolchain.toml`, `.github/dependabot.yml`, gerador de SBOM CycloneDX 1.5 (`tools/sbom.mjs`), job `supply-chain` no CI, `--ignore-scripts` em instalações globais de `pnpm`, watchdog de timeout multiplataforma em `tools/test-all.mjs`, cobertura ampliada em `test-safari.mjs`, `NOTICE` completo (incluindo `LGPL-3.0-or-later`/`MPL-2.0`/clean-room), alinhamento de `LANCAMENTO.md`/`SUPORTE.md`/`REVISAO-LANCAMENTO.md` com runbook de rollback npm e fail-closed em `tools/package-vercel.mjs` sem `--allow-missing-sharp`.

## 0.6.0-alpha.10

- Segurança: `formAction()` e `clientAction()` vinculam o token ao caminho canônico da rota e rejeitam tokens sem selo, impedindo que uma ação protegida seja chamada por outra rota.
- Segurança: o roteamento de idiomas e o servidor rejeitam redirecionamentos protocol-relative (`//` e `/\`).
- Segurança: `tessurix upgrade` valida estritamente os nomes `@tessurix/*` antes de chamar o gerenciador de pacotes no Windows.
- Correção: modais fechados com `forceMount` em `Popover`, `DropdownMenu`/`ContextMenu` e `DialogOverlay` não travam mais rolagem, cliques ou leitores de tela.
- Licença e entrega: `@tessurix/server` passa a declarar `Apache-2.0 AND OFL-1.1` pela fonte Inter embutida (`ssr/inter.woff2` e `ssr/inter-LICENSE.txt`); o workflow de release valida o digest SHA-256 do manifesto fora de banda e exige `npm >= 11.21.0`; e `test:tooling` inclui as 12 suítes que faltavam.

- Páginas de leitura sem links, formulários ou ilhas podem abrir em produção sem baixar o módulo de navegação. O HTML inclui um módulo menor que restaura o tema e acompanha a conexão.
- Páginas de servidor sem ilhas ou scripts extras podem receber automaticamente o CSS da rota no HTML. Quando a seleção cabe no limite, a folha completa só é baixada quando há intenção de navegar ou começa a primeira navegação interna. Use `export const criticalCss = false` na página para desligar a seleção automática.
- Páginas com folhas grandes podem exportar `criticalCss` para exibir o conteúdo inicial enquanto a folha completa é baixada. O comando `pnpm bench:critical` compara as duas formas com o Next.js no Lighthouse móvel.
- Em produção, quando o CSS do projeto e o das fontes ficam fora do HTML, o navegador pede uma única folha de estilos. Páginas com `stylesheet = false` continuam recebendo só as fontes.
- `tessurix build` guarda no cache o TypeScript já compilado pelo Node, e cada processo do build o carrega em um terço do tempo. Em um projeto com 70 páginas e rotas, o build com um componente mudado foi de 3,5 s para 3,1 s.
- No servidor, as páginas dividem um arquivo só com o React, em vez de cada uma levar a sua cópia. No mesmo projeto, o build sem cache foi de 7,7 s para 6,4 s, e com um componente mudado, de 3,4 s para 2,7 s. O servidor inicia em 0,9 s, e não em 1,4 s, com 178 MB, e não 216 MB. A ordem em que os módulos rodam e os contextos de cada página não mudam.
- O navegador baixa menos JavaScript: cada arquivo pede ao pedaço comum só o que usa. Antes, com duas ou mais ilhas em React, o runtime inteiro ia junto. Em um projeto convertido do Next.js, uma página comum foi de 127 KB para 106 KB transferidos, e a inicial, de 172 KB para 142 KB.
- Com `SIGTERM` ou `SIGINT`, o servidor termina logo depois das respostas e das tarefas de `after()`, como no Next.js. Antes, uma conexão ociosa do banco segurava o processo até expirar, muitas vezes por mais tempo do que o Docker espera. Se o projeto também escuta o sinal, o processo espera o que ele faz.
- `tessurix dev` compila cada página na primeira visita, dentro do servidor que já está aberto, e uma edição só compila de novo as páginas em uso. Em um projeto com 70 páginas e rotas, ver uma edição passou de 3,4 s para 1,7 s. O erro de uma página aparece quando ela é aberta, sem parar as outras. `tessurix build` continua conferindo todas.
- Correção: `tessurix build` podia ficar parado para sempre depois de conferir os tipos, em cerca de 1 a cada 600 vezes com a máquina ocupada. Um defeito do Node 24 às vezes impede um processo de terminar. O build agora percebe que o trabalho acabou, encerra esse processo em 3 segundos e continua.
- `List` e `keyedList` movem só as linhas fora de ordem. Trocar duas linhas em uma lista de 1.000 movia 997 e agora move 2: com o layout, de 27,5 ms para 1,1 ms no Chromium. As linhas que ficam no lugar não perdem mais o foco, a rolagem interna nem o conteúdo de um `iframe`.
- O servidor responde mais rápido às páginas prontas: não mede de novo um texto que já está comprimido. Em uma página simples, foi de 9,9 mil para 16,3 mil respostas por segundo.
- Nas páginas feitas a cada visita, o CSS que vai dentro do documento é comprimido uma vez só, quando o servidor inicia, e emendado em cada resposta. Vale quando ele é pelo menos metade da página. Em uma página simples, foi de 1,9 mil para 2,6 mil respostas por segundo.
- O servidor inicia mais rápido: o build guarda o código já compilado pelo Node em `.tessurix/compiled`, e `tessurix start` não o compila de novo. Em um projeto com 70 páginas e rotas, o início foi de 0,89 s para 0,52 s. Sem permissão de escrita ou com `NODE_DISABLE_COMPILE_CACHE=1`, ele só inicia como antes.
- No servidor, as páginas dividem uma cópia só do `zod`, em vez de cada uma levar a sua. No mesmo projeto, o build sem cache foi de 5,7 s para 4,7 s, os arquivos do servidor foram de 14 MB para 5,5 MB, a memória ao iniciar foi de 186 MB para 124 MB, e o início, de 0,54 s para 0,34 s. Como no Next.js, o que `z.config()` define vale para todas as páginas.
- `@tessurix/icons`: os [ícones](ICONES.md) do Lucide com código próprio, com e sem React, os mesmos nomes do `lucide-react` e cerca de um terço a menos de JavaScript com 20 ícones na página. `migrate-next` faz a troca.
- `@tessurix/react/primitives`: os 33 [componentes do Radix UI](PRIMITIVAS.md), que formam o shadcn/ui, com código próprio e os mesmos nomes. O `Dialog` vai de 20,3 KB para 8,1 KB comprimidos, e o `Select` de 39,1 KB para 17,4 KB. `migrate-next` faz a troca.
- [Código próprio](MIUDOS.md) no lugar de `uuid`, `nanoid`, `js-cookie`, `ms`, `slugify`, `dotenv`, `react-textarea-autosize`, `tw-animate-css` e `tailwindcss-animate`, com os mesmos nomes. `migrate-next` faz a troca e tira os pacotes, com os seus `@types`.
- [Datas](DATAS.md) com código próprio no lugar de `date-fns` e de Day.js, com os idiomas e os plugins. `migrate-next` faz a troca.
- `@tessurix/react/toaster` e `@tessurix/react/hot-toast`: os [avisos](AVISOS.md) do `sonner` e do `react-hot-toast` com código próprio, os mesmos nomes e o mesmo visual. Um botão que só abre um aviso leva 1,3 KB, e não 4,5 KB, com o `sonner`. `migrate-next` faz a troca.
- `@tessurix/react/command`, `drawer`, `otp` e `calendar`: a [paleta de comandos, a gaveta, o código e o calendário](PAINEIS.md) de `cmdk`, `vaul`, `input-otp` e `react-day-picker` com código próprio e os mesmos nomes. Juntos, vão de 57,3 KB para 36,4 KB comprimidos. `@tessurix/runtime/date-zone` faz o mesmo com `@date-fns/tz`. `migrate-next` faz a troca.
- [Carrossel e painéis](CARROSSEL.md) com código próprio no lugar de `embla-carousel-react`, `embla-carousel-autoplay` e `react-resizable-panels`, das versões 2 a 4, com os mesmos nomes. O carrossel vai de 7,9 KB para 6,0 KB comprimidos, e os painéis da versão 4, de 18,1 KB para 13,3 KB. `migrate-next` faz a troca.
- `@tessurix/icons/radix` e `@tessurix/icons/react/radix`: os 318 [ícones do Radix](ICONES.md#ícones-do-radix), com os nomes de `@radix-ui/react-icons`. `migrate-next` faz a troca.
- [Heroicons, Tabler e Phosphor](ICONES.md#heroicons) em `@tessurix/icons`, com e sem React: 9.896 desenhos, com os nomes de `@heroicons/react` 1 e 2, `@tabler/icons-react` e `@phosphor-icons/react`. `migrate-next` faz a troca.
- [Tabelas e listas longas](TABELAS.md) com código próprio no lugar de `@tanstack/react-table` 8, `@tanstack/react-virtual`, `react-window` 1 e 2 e `react-virtuoso`, com os mesmos nomes e tipos. O `Virtuoso` vai de 21,7 KB para 11,5 KB comprimidos, e a tabela, de 14,4 KB para 11,4 KB. `migrate-next` faz a troca.
- `data-table` de `@tessurix/ui` usa esse código, e o pacote não instala mais `@tanstack/table-core`.
- [Funções pequenas](FUNCOES.md): código próprio no lugar de 31 pacotes de uma função, como `classnames`, `p-limit`, `qs`, `nookies`, `cookies-next` e `lru-cache`, com os mesmos nomes. `qs` vai de 19,6 KB para 5,5 KB comprimidos, e `@paralleldrive/cuid2`, de 12,1 KB para 1,0 KB. `migrate-next` faz a troca, também nas versões mais antigas.
- [Componentes pequenos](PECAS.md): código próprio no lugar de 29 pacotes de React, como `react-tooltip`, `react-modal`, `react-helmet-async`, `react-share`, `react-use` e `canvas-confetti`, com os mesmos nomes. Juntos, vão de 125,2 KB para 62,3 KB comprimidos. `migrate-next` faz a troca.
- [Lojas e dados](LOJAS.md): código próprio no lugar de `@reduxjs/toolkit` 2, `redux`, `react-redux`, `reselect`, `jotai`, `immer`, `use-immer`, `superjson` e `lodash`, com os mesmos nomes e tipos. Cinco funções de `lodash` vão de 9,7 KB para 4,4 KB comprimidos, e uma mudança na loja do Redux Toolkit leva um terço a menos de tempo. `migrate-next` faz a troca. RTK Query ainda usa o pacote.
- [Máscaras, cores, datas, recortes e formulários](CAMPOS.md): código próprio no lugar de `react-number-format`, `react-colorful`, `imask`, `react-imask`, `react-datepicker`, `react-image-crop`, `react-easy-crop` e `formik`, com os mesmos nomes, tipos e classes. Juntos, vão de 98,2 KB para 68,3 KB comprimidos, e trocar de mês no calendário, de 7,5 ms para 1,5 ms. `migrate-next` faz a troca, também do CSS.
- [TanStack Form](CAMPOS.md#tanstack-form): código próprio no lugar de `@tanstack/react-form` 1, `@tanstack/form-core`, `@tanstack/react-form-nextjs`, `@tanstack/store` e `@tanstack/react-store`, com os mesmos nomes e tipos. `useForm` vai de 16,7 KB para 12,4 KB comprimidos. `migrate-next` faz a troca.
- Correção: os componentes que abrem perto de um botão, como `Popover` e `Select`, não causam mais o erro `ResizeObserver loop` quando mudam de tamanho.
- `migrate-next` troca `zustand` também em projetos com `zustand/middleware/immer`.
- A política de segurança aceita o `<style href precedence>` que o React 19 escreve no HTML do servidor, quando o código é do projeto. Antes, o navegador o recusava, e o estilo só entrava com a página pronta.
- Um `Dialog` de `@tessurix/react/primitives` sem `Trigger` devolve o foco para onde ele estava. No original, o foco se perde.

## 0.6.0-alpha.9

- `tessurix build` ficou mais rápido. Os tipos são conferidos ao mesmo tempo que a compilação, as páginas são compiladas juntas e o build não espera mais 2 segundos por uma conexão aberta. Um erro de tipo continua parando o build, antes de qualquer página rodar.
- `"tessurix": { "typescript": { "native": true } }` confere os tipos com o TypeScript 7, instalado ao lado do 5.9, que continua sendo o padrão. Veja [TypeScript 7](FERRAMENTAS.md#typescript-7).
- `tessurix build` reaproveita o que não mudou desde o build anterior. `--no-cache` faz tudo de novo. Veja [Ferramentas](FERRAMENTAS.md).
- `tessurix build` sem cache compila as páginas do servidor juntas e lê uma vez só os pacotes que elas dividem. Em um projeto com 70 páginas e rotas, foi de 10,5 s para 8,3 s, com 1 GB a menos de memória. Com erros em várias páginas, mostra todos de uma vez.
- Correção: `tessurix dev` quase não reaproveitava os pacotes do build anterior, e refazia todos a cada edição.
- O build espera as tarefas de `after()` das páginas prontas, por até 30 segundos. Antes, elas paravam depois de 2.

## 0.6.0-alpha.8

- Correção: `<textarea value>` e `<select value>` em uma página do servidor saíam sem o valor. Salvar o formulário apagava o texto. `value` agora vira o conteúdo do `<textarea>` e marca a opção do `<select>`, que aceita uma lista com `multiple`.
- Correção: `tessurix dev`, `build` e `start` definem `NODE_ENV`, também para o código que lê `process.env` inteiro. Antes, um projeto podia achar que estava em desenvolvimento no site publicado.
- Correção: com uma CSP escrita no middleware, os scripts do Tessurix recebem o nonce da resposta, também com `'strict-dynamic'`. Os hashes não desligam mais `'unsafe-inline'`.
- Correção: as páginas de 404, 401, 403 e erro têm o idioma, o título, as fontes e os ícones do site, e um endereço que não existe responde dentro do layout da raiz, como no Next.js.
- O servidor usa menos memória e inicia mais rápido: os source maps ficam em arquivos ao lado do código. Em um projeto de teste com 60 rotas, no Node 22, a memória em uso caiu de 83 para 37 MB. Os erros continuam apontando para `src/`.
- `getSession()` e `getProviders()` em `@tessurix/runtime/session` e `@tessurix/react/session`, e o endereço `/api/auth/providers`, como no Auth.js. `createAuth` aceita adaptadores que devolvem `PromiseLike`.
- `migrate-next` [leva os comandos do `package.json`](MIGRACAO.md), os arquivos que eles rodam, `drizzle.config.ts` e outras configurações, as migrações, o `docker-compose.yml` e os testes do Node, com os endereços novos. O relatório diz o que ficou para trás.
- `migrate-next` converte ações passadas a componentes do servidor, nomes que colidem com `h` e `query`, constantes de `next.config` usadas em `headers()`, `NEXT_PUBLIC_` em esquemas de variáveis, `metadataBase` com `localhost` e as permissões de build do pnpm. `revalidate` sai das páginas que leem o visitante, com um aviso.
- `download` aceita `true` em `<a>`, e `twitter:card` também sai quando a página só tem `openGraph`.

## 0.6.0-alpha.7

- `@tessurix/runtime/fields` e `resolvers`: [formulários no navegador](FORMULARIOS.md) com regras, listas e esquemas do Zod, Valibot, Yup e outros, sem pacotes externos. `@tessurix/react/fields` tem os nomes do React Hook Form 7, e `migrate-next` faz a troca.
- `@tessurix/runtime/helpers` e `drop`: [utilitários do navegador](NAVEGADOR.md) para dados guardados, atalhos, consultas de mídia, espera, o que está visível e arquivos. `migrate-next` troca `usehooks-ts`, `use-debounce`, `react-intersection-observer`, `react-hotkeys-hook` e `react-dropzone`.
- `@tessurix/runtime/motion`: [animações](ANIMACOES.md) de entrada e saída, gestos, molas, mudança de lugar, listas e rolagem, sem pacotes externos. `@tessurix/react/motion` tem os nomes do Motion, e `migrate-next` troca `motion`, `framer-motion` e `@formkit/auto-animate`.
- `@tessurix/runtime/drag`: [arrastar e soltar](ARRASTAR.md) em listas, quadros e áreas, com mouse, dedo e teclado, sem pacotes externos. `@tessurix/react/drag` tem os nomes do dnd-kit, e `migrate-next` troca os quatro pacotes dele.
- `@tessurix/runtime/env`: `createEnv` [confere as variáveis de ambiente](APLICACOES.md) no build e ao iniciar, com tipos. `migrate-next` troca o `t3-env`.
- `@tessurix/runtime/email`: [e-mails em TSX](EMAIL.md) com os elementos que os programas de e-mail aceitam, classes do Tailwind, Markdown e versão em texto. `@tessurix/react/email` tem os nomes do React Email, e `migrate-next` faz a troca.
- `@tessurix/runtime/chat`: [conversa com IA](CONVERSA.md) em sinais, com ferramentas, dados e anexos, e `chatResponse` para a rota. `@tessurix/react/chat` tem os nomes de `@ai-sdk/react`, e `migrate-next` faz a troca.
- `@tessurix/runtime/docs`: [site de documentação](DOCUMENTACAO.md) com textos em Markdown, menu pelos arquivos, busca, temas, idiomas e `llms.txt`. `migrate-next` converte projetos com Fumadocs.
- `import.meta.glob`, `import.meta.env`, `with { type: 'text' }`, `with { turbopackLoader }` e os comentários `turbopackIgnore` e `turbopackOptional`: [vários arquivos de uma vez](APLICACOES.md), também fora de `src`. `tessurix.loaders` aceita `type` sem loaders, e `asset`.
- `postcss.config`, `babel.config`, `.babelrc`, `browserslist` e `moduleSuffixes`: [o build lê as configurações do projeto](APLICACOES.md), também em `tessurix test`. `migrate-next` leva as que o projeto usa. Sem `browserslist`, o JavaScript e o CSS são escritos para Chrome 111, Firefox 111 e Safari 16.4.
- Correção: `type: 'bytes'` em `tessurix.loaders` usava uma função que o Node 24 não tem.
- `migrate-next` converte `RouteContext`, `revalidate` em rotas e o `<body>` com `flex` ou `grid`, como o do `create-next-app`: os elementos que o Tessurix põe em volta das páginas não mudam mais o layout.
- Correção: uma pasta com nome de arquivo, como `llms.mdx/`, e `route.server.tsx` em uma rota com `[...caminho]` paravam o build.
- `tessurix build --build-mode compile` e `generate`: [compila em uma máquina e faz as páginas em outra](FERRAMENTAS.md), como `--experimental-build-mode` do Next.js.
- `tessurix test` abre ilhas e componentes React em [arquivos `.client.test.tsx`](FERRAMENTAS.md#cliques-e-eventos), só com o `jsdom`.
- `images.sharp` limita o tempo, a memória e os pixels de cada imagem remota. Por padrão, o redimensionamento para depois de 7 segundos.
- `migrate-next` mantém no projeto as versões antigas dos pacotes que ele troca, como `zustand` 4 e TanStack Query 4.

## 0.6.0-alpha.6

- `@tessurix/runtime/store`, `search`, `theme`, `progress` e `classes`, com as versões para React em `@tessurix/react`: [estado compartilhado, estado no endereço, tema, barra de progresso e classes](ESTADO.md), sem pacotes externos.
- `migrate-next` troca `zustand`, `nuqs`, `next-themes`, `nextjs-toploader`, `clsx` e `class-variance-authority` por esses módulos.
- `@tessurix/runtime/query`: [consultas no navegador](CONSULTAS.md) com cache, novas tentativas, páginas, mudanças otimistas e respostas em partes, sem pacotes externos. `@tessurix/react/query` e `@tessurix/react/swr` têm os nomes do TanStack Query 5 e do SWR 2, e `migrate-next` faz a troca.
- O evento `tessurix:route` avisa também o fim da navegação, com `phase: 'end'`.
- `<style jsx>`, `css`, `css.global` e `css.resolve`, em componentes do Tessurix e do React. O build os transforma em CSS comum: nada roda no navegador. `migrate-next` mantém os do `styled-jsx`.
- `url('./fundo.png')` em `src/style.css`, em CSS Modules e nas folhas dos pacotes publica o arquivo. As fontes do KaTeX, por exemplo, apareciam com erro 404. Com `basePath`, o prefixo entra sozinho.
- Imagens importadas de um pacote, como `import marca from 'pacote/marca.png'`.
- `migrate-next` converte `import 'swiper/css'`, os componentes passados a `@portabletext/react` por uma constante, o `StyleRegistry` do `styled-jsx` e as origens `ws` do Socket.IO. Testes e histórias aparecem no relatório com o que fazer.
- Correção: `__dirname`, dependências opcionais que não foram instaladas e pacotes com partes em C++, como `sharp` 0.35, `firebase-admin`, `knex` e `typeorm`, impediam o build ou o início do servidor.
- [Bibliotecas](BIBLIOTECAS.md): as mais usadas com o Next.js, com a situação de cada uma e o equivalente do Tessurix.
- `src/pages/_global-not-found.server.tsx`: a tela dos endereços que nenhuma rota atende, sem os layouts.
- `tessurix.compiler` no `package.json`, com as opções de `compiler` do Next.js: `define`, `defineServer`, `removeConsole`, `reactRemoveProperties`, `styledComponents`, `emotion` e `relay`. `experimentalDecorators` e `emitDecoratorMetadata` também valem.
- Uma navegação que termina na tela de erro ou de página não encontrada mantém os layouts e o estado deles, sem recarregar o documento.
- `setPreviewData()`, `clearPreviewData()` e `previewData` em `nodeHandlers()`, `getStaticProps` e `getServerSideProps`. Os dados vão cifrados no cookie.
- `cacheHandler` aceita a classe e o objeto escritos para o Next.js. `tessurix build --adapter` entrega também o formato dos adaptadores do Next.js.
- `migrate-next` converte `forbidden`, `unauthorized`, `global-not-found`, `compiler`, `env`, decoradores e os arquivos `.d.ts` do projeto. `retry()` e `reset()` não recarregam mais a página.
- Correção: em uma página com regiões que chegam depois, um `Script` com `beforeInteractive` podia rodar depois de a página ficar interativa.
- `tessurix.loaders` no `package.json` usa loaders do webpack em arquivos do projeto, como YAML, GraphQL e Markdown, com as regras de `turbopack.rules`. `migrate-next` converte essas regras e as mais comuns de `webpack`.
- `import Marca from './marca.svg?component'` traz um SVG como componente, sem pacote externo. `?react` faz o mesmo para React, no lugar do SVGR, e `&icon` usa o tamanho do texto. `migrate-next` converte projetos com `@svgr/webpack`.
- `paths` e `baseUrl` do `tsconfig.json` valem em páginas, ilhas, estilos, imagens e testes. Projetos novos já trazem `@/`.
- Correção: uma ilha importada sem a extensão, como `./ilha.client`, aparecia na página e nunca respondia, sem aviso.
- `<animate>` e os outros elementos de animação e de filtro do SVG.
- `migrate-next` converte projetos com `next-i18next`, do App Router e do Pages Router: `useT()` e `<I18nProvider>` no servidor, `Trans`, `getT()`, `createProxy()`, `appWithTranslation` e `serverSideTranslations`.
- `generateStaticParams` em layouts, com os parâmetros dos layouts de fora. Com `prerender = 'auto'`, páginas com parâmetros são feitas no build, e os endereços fora da lista, na primeira visita. `dynamicParams = false` também vale em um layout.
- Correção: um arquivo `.server.tsx` importado por um layout, com um provedor React em volta dos filhos, fazia a página falhar ou perder o contexto.
- Correção: uma ilha que chegava por um link depois de uma mudança no contexto, como a do idioma, mostrava um erro de hidratação no console.
- `process.browser` nos pacotes, com o mesmo valor que tem no Next.js.
- Consultas com `<Suspense>` em componentes React, como `useSuspenseQuery()` do Apollo e do TanStack Query: o servidor espera pelos dados e o HTML já sai com eles. Antes, sem um `<Suspense>` no componente, a região falhava. `ServerInsertedHTMLContext` leva os dados ao navegador.
- Service worker do projeto em `src/pages/_service-worker.ts`, publicado em `/sw.js` com a lista de arquivos do build. `serviceWorker = { register, precache }` em `_routes.server.ts`.
- `cookieStore()` em `@tessurix/runtime/server`, para pacotes que pedem os cookies no formato `{ name, value }`, como o `iron-session`.
- Correção: arquivos de `public/` com espaços, acentos, `@` ou extensões desconhecidas, e a pasta `.well-known`, eram ignorados sem aviso.
- Correção: `Script` com código dentro de `Defer` era bloqueado pela CSP.
- Correção: uma promessa que uma ilha guarda em um contexto, como as consultas pendentes de `HydrationBoundary` do TanStack Query, nunca chegava à ilha que a lia.
- `migrate-next` converte projetos com `@clerk/nextjs`: `ClerkProvider`, `<Show>`, `clerkMiddleware()`, `auth()`, os botões com o seu próprio elemento e a `csp` da instância.
- Pacotes escritos para o Next.js: arquivos `"use server"` do pacote respondem ao navegador em `/api/_tessurix`, os erros de `redirect()` e `notFound()` do Next.js valem no servidor, os cabeçalhos `x-middleware-*` de `NextResponse` são lidos e os tipos de `next/server` existem.
- Nomes de parâmetros com hífen, como `[[...sign-in]]`. As portas em `csp` aceitam `:*`.
- Correção: `headers()` chamado no middleware escondia da página os cabeçalhos que ele mudava depois.
- Correção: em desenvolvimento, `request.url` no middleware e nas rotas usava `127.0.0.1` mesmo com a página aberta em `localhost`.
- Correção: um componente React que pede um script ou um `preload` desmontava o HTML do servidor com `cacheComponents` ou com `<Activity>`.
- Correção: ilhas que chegavam em uma atualização da página começavam com o contexto da primeira visita.
- `tessurix.generate` no `package.json`: comandos que escrevem arquivos antes de cada build, como `velite` e `graphql-codegen`. `watch` acompanha o `tessurix dev`.
- `@tessurix/runtime/jsx-runtime`, para MDX já compilado por outro programa. `migrate-next` converte projetos com `velite`.
- Arquivos `.js` em `src/` podem ser importados pelas páginas. Antes só `.ts` e `.tsx` entravam no build.
- Rotas podem começar com `~`, como `/~offline`.
- `migrate-next` converte `serwist`, `next-pwa`, `next-sitemap`, `iron-session` e o Apollo com `registerApolloClient`.
- `migrate-next` converte projetos com MUI, Mantine, Ant Design, Chakra UI e HeroUI: partes como `<Card.Content>` e `<Alert.Root>` em páginas do servidor, o tema que vem de um arquivo `"use client"`, `{...mantineHtmlProps}` em `<html>` e componentes no `<head>`, como `<ColorSchemeScript>`.
- Correção: com um registro de estilos no layout, como o do MUI, do Ant Design ou do `styled-components`, o CSS dos componentes da página não vinha no HTML. Agora vem, e a página aparece pronta antes do JavaScript.
- O Emotion funciona sem registro, como no Chakra UI. O CSS dele chega em um só `<style>` por região, aceito pela CSP por hash.
- Em `reactComponent()`, os componentes do MUI aceitam `component="h1"` e os atributos desse elemento.
- `migrate-next` leva o Prisma: `schema.prisma`, as migrações, o `prisma.config.ts` e o cliente gerado, com `prisma generate` a cada instalação.
- Páginas do Next.js com `"use client"` que leem `params` e `searchParams` com `use()` funcionam depois da conversão, com `pageView()`. Páginas que passam todas as propriedades adiante usam `pageProps()`.
- `migrate-next` leva para dentro da ação as funções do componente que ela chama.
- Correção: `router.push('/x')` seguido de `router.refresh()` ficava na mesma página. Agora abre `/x` com dados novos.
- Correção: o código embutido em `Script`, de `@tessurix/react`, era bloqueado pela CSP. A política agora leva o hash dele.
- Um pacote com código nativo que só outro pacote usa, como o `libsql` do `@prisma/adapter-libsql`, roda a partir de `node_modules` sem configuração, também com `--standalone` e na Vercel.
- `import './arquivo.ts'`, com a extensão, funciona em todos os arquivos do projeto.
- Pacotes que escrevem `JSX.Element` nos tipos, como os do `@dnd-kit`, passam na verificação ao lado dos componentes do Tessurix.
- Correção: em desenvolvimento, abrir uma página React por um link mostrava um aviso de hidratação por causa do foco no título.
- `new Worker(new URL('./tarefa.ts', import.meta.url))` e `new URL('./arquivo', import.meta.url)`, no navegador e no servidor. Pacotes que leem os próprios arquivos assim, como `@react-pdf/renderer`, funcionam sem configuração.
- `migrate-next` converte `instrumentation.ts`, `instrumentation-client.ts` e `global-error.tsx`. `requestErrors()` adapta funções como `Sentry.captureRequestError`.
- `migrate-next` mantém em React os componentes que vão para um e-mail ou um PDF.
- `migrate-next` escreve em `csp` as origens dos serviços que o navegador chama. `worker-src` também aceita origens e `blob:`.
- Um módulo dos dois lados pode ler uma variável privada com `typeof window === 'undefined' ? process.env.NOME : undefined`. `migrate-next` escreve assim em arquivos como o `env.ts` do `@t3-oss/env-nextjs`.
- `prerender = 'auto'`: o build faz a página e só a deixa dinâmica se ela ler algo da requisição, como no Next.js. `migrate-next` já escreve.
- `accounts = false` libera `/login`, `/conta`, `/auth/*` e `/api/me` para o projeto. `migrate-next` já escreve. Correção: páginas e handlers em `/auth/` respondiam 404 mesmo sem SSO.
- `@tessurix/runtime/mdx`, com `compileMDX` e `MDXRemote`, para textos em MDX que vêm de um banco ou de outro site. `migrate-next` converte `next-mdx-remote/rsc`.
- `reactComponent(Componente, { children: 'list' })`, para componentes React que contam ou separam os filhos. `migrate-next` percebe o uso de `Children`.
- `'unsafe-eval'` e `'wasm-unsafe-eval'` em `csp`, quando um pacote exigir.
- `migrate-next` leva o CSS importado de pacotes para `src/style.css` e deixa como dados os textos em MDX que o projeto lê do disco.
- Correção: o primeiro clique em um `checkbox` de uma ilha era desfeito. Os cliques agora vão direto ao componente assim que ele inicia, sem repetição. O que chega antes do código continua guardado, também em campos do React.
- Um erro fora de uma requisição, como uma promessa que ninguém espera, aparece no log e não fecha mais o servidor.
- Pacotes com WebAssembly, como o PGlite, e outros que leem os próprios arquivos, como `pino` e `jsdom`, rodam a partir de `node_modules` sem configuração. Um pacote que usa outro desses recebe a mesma cópia.
- Uma navegação para `/pagina?` mostra o endereço sem o `?`.
- Pacotes que importam `next/headers`, `next/cache`, `next/server`, `next/web-vitals`, `next/constants` ou `next/package.json` recebem os equivalentes do Tessurix, também em CommonJS e no middleware.
- `remember()`: uma leitura roda uma vez por página para os mesmos argumentos, como `cache` do React. `cache` do React, em arquivos do servidor e em pacotes, faz o mesmo. `migrate-next` converte.
- `migrate-next` leva as fontes de pacotes como `geist/font/sans` para `site.fonts`, com as fontes de reserva escritas em `fallback`. O middleware que um pacote cria, como `export default guard({ … })`, passa a receber `address` e `cookies` sem mudança sua.
- `migrate-next` escreve como `.server.ts` os arquivos do servidor que guardam algo em memória, para a lista ou o contador ser o mesmo nas páginas e nas ações.
- `serverAction()` mantém o tipo da função, e os hooks do `next-safe-action` reconhecem os campos e a resposta.
- Correção: com um provedor React no layout, os componentes da página perdiam o estado quando uma ação ou `router.refresh()` trazia dados novos.
- Correção: o `export default` de um pacote em CommonJS, como `nextjs-toploader`, chegava como objeto, e não como o componente.
- `migrate-next` converte sites no estilo do shadcn/ui: `asChild`, componentes compostos como `<Dialog>` e `<Tabs.Root>`, `forwardRef` e `components` do `react-markdown` em componentes do servidor. Cada parte vira um componente React ao lado da página. O que lê o servidor continua no servidor, e o navegador recebe só os campos que a parte mostra.
- Pacotes que importam `next/navigation`, `next/link`, `next/image`, `next/dynamic`, `next/script`, `next/form`, `next/head` ou `next/router`, como `nuqs/adapters/next/app`, recebem os equivalentes do Tessurix.
- `generateViewport` em páginas e layouts, com o tipo `PageViewport`.
- Ícones desenhados por código com número, como `_icon1.server.tsx` e `_icon2.server.tsx`.
- Correção: `migrate-next` podia juntar duas linhas quando o último `import` de um arquivo saía, e perdia `className` no tipo de componentes com `React.ComponentProps`.
- `<style>` e `<script>` de componentes React e de pacotes, como `next-themes`, `sonner` e Radix, funcionam com a CSP padrão, sem `'unsafe-inline'`. Os que vêm de um visitante continuam bloqueados, agora também quando imitam o CSS de `useServerInsertedHTML()`.
- `migrate-next` leva ao navegador os componentes que um pacote marca com `"use client"`. Antes, um `ThemeProvider` ou um `Toaster` importado direto no layout só gerava HTML. Também aceita `import * as Tabs`.
- Correção: uma ilha dentro de um componente React sem ilha impedia a página de iniciar quando recebia um contexto dele.
- Contextos React passam de uma ilha para as que estão nos filhos dela: um provedor no layout chega às páginas, às regiões e ao que é enviado depois, no servidor e no navegador, sem perder o estado na navegação.
- Módulos com estado, como stores e pacotes, têm uma única cópia no navegador, também com `import()` e com `_instrumentation.client.ts`. Antes, cada ilha tinha a sua. O código que duas ilhas usam chega uma vez só.
- `style` aceita um objeto e `href` de `Link` aceita `{ pathname, query, hash }`, também com sinais e em `Image`.
- `import foto from './foto.png'` em páginas e ilhas, com largura e altura prontas.
- `Script` com código funciona em qualquer página, inclusive estática, por hash na CSP. Antes exigia `nonce`.
- `site.html` para atributos de `<html>`, e `metadata.links` para outros `<link>`.
- `migrate-next` usa essas formas: mantém imagens importadas, objetos em `style` e `href`, converte `<script>` embutido, JSON-LD, classes de `<html>` e links do `<head>`, e aceita `metadataBase` com uma expressão, `Viewport` e `React.CSSProperties`.
- Correção: um componente React com estado, dentro dos filhos de outro componente React, falhava no servidor.
- Correção: em páginas enviadas em partes, o CSS de `useServerInsertedHTML()` não entrava na CSP.
- `_sitemap.server.ts`, com `generateSitemaps`, `_robots.server.ts` e `_manifest.server.ts` em `src/pages`. `migrate-next` converte `sitemap.ts`, `robots.ts` e `manifest.ts`, que antes ficavam para você.
- Correção: `robots.txt` e `sitemap.xml` de `public/` eram ignorados. Agora tomam o lugar dos gerados.
- `useExtracted()` e `getExtracted()`: o texto fica no componente, e o build o leva para os arquivos de cada idioma, com as mesmas chaves do `next-intl`. Configuração em `tessurix.extract`. `migrate-next` converte, também com catálogos em PO.
- `migrate-next` converte `"use cache"` em `generateMetadata` com `parent` e em páginas e layouts que repassam todas as propriedades, em funções internas que desenham `children` e em arquivos que exportam por nome.
- `.react.mdx`: textos em MDX como componentes de React, com `src/mdx-components.react.tsx`. `migrate-next` converte as páginas em MDX de `pages/` e os textos importados por componentes React.
- `useRouter()` de `@tessurix/react/router` tem `domainLocales` e `isLocaleDomain`, e `getDomains()` traz os domínios de `i18n`. `redirect` de `getServerSideProps` aceita `basePath: false`.
- Correção: hooks na página 404 ou 500 de `servePage()` podiam falhar no servidor, com o status 500.
- Correção: `redirect()` depois do início da página não usava `basePath` nem `trailingSlash`.
- `i18n.prefix: 'never'`: um endereço para todos os idiomas, com a escolha no cookie. `i18n.prefixes`: outro começo de endereço, como `/br` para `pt-BR`. `migrate-next` converte os dois de `next-intl`.
- Correção: `sitemap.xml` repetia uma página quando `sitemap()` escrevia o endereço dela sem o prefixo do idioma padrão.
- `searchValues(query)`: a consulta como objeto, com uma lista quando o nome se repete.
- `migrate-next` converte páginas `"use cache"` que leem `searchParams`, `use()` com promessas em componentes do servidor, `next/legacy/image`, e `layout`, `objectFit` e `objectPosition` em `next/image`, que antes eram retirados sem aviso.
- As páginas de `createAuth()` escritas em `pages` abrem no idioma do visitante. Correção: com `i18n`, `middleware` podia redirecionar a página de entrada para ela mesma.
- Fora de uma página, `getLocale()` usa o idioma que o visitante escolheu, guardado no cookie de `i18n`.
- Ações do servidor podem devolver elementos, com as ilhas deles funcionando, também como estado de `useActionState`. `migrate-next` aceita arquivos `"use server"` com JSX.
- Promessas como propriedade de ilhas: a página não espera, e o componente lê o valor com `use()` quando ele chega. **Mudou:** uma promessa de elementos em uma propriedade que não seja `children` precisa vir de um componente, como `<Icone />`, e não da chamada de uma função assíncrona.
- `clientAction()`: uma ação do servidor passada como propriedade a uma ilha, em React ou com sinais, com valores cifrados em `with()`. `migrate-next` converte as que antes ficavam para você.
- Propriedades de ilhas, argumentos e respostas de ações aceitam `Date`, `Map`, `Set`, `BigInt` e bytes. **Mudou:** uma data em uma propriedade chegava como texto e agora chega como `Date`. `undefined` e `NaN` também se mantêm nas ações.
- Login no estilo do NextAuth, sem pacote externo: `createAuth()` em `@tessurix/runtime/auth`, com Google, GitHub, Microsoft, GitLab, Discord, qualquer provedor OpenID Connect ou OAuth 2, senha e link por e-mail. `useSession`, `signIn` e `signOut` em `@tessurix/runtime/session` e `@tessurix/react/session`. Guia em `LOGIN.md`.
- Login com Apple, passkeys e mais de 80 provedores prontos, e link por e-mail com Resend, SendGrid, Postmark, Mailgun, Forward Email e Loops. `migrate-next` converte todos eles e `next-auth/webauthn`.
- `i18n` em `_routes.server.ts`: um endereço por idioma, escolha na primeira visita, `Link` e `redirect()` no idioma da página, domínios, `useLocale()` e `matchLocale()`. [IDIOMAS.md](IDIOMAS.md).
- Textos no estilo do `next-intl`, sem pacote externo: mensagens ICU, plurais, datas, números e chaves conferidas pelo TypeScript, em `@tessurix/runtime/intl` e `@tessurix/react/intl`. [TEXTOS.md](TEXTOS.md).
- `i18n.pathnames`: um endereço traduzido para cada página. Trocar de idioma por um link grava a escolha no cookie.
- `redirect()` para outro idioma vai direto ao endereço final, sem um passo a mais.
- `migrate-next` converte projetos com `next-intl`.
- Correção: um elemento do projeto com `data-page`, `data-layout`, `data-region`, `data-outlet` ou `data-island` podia impedir a página de iniciar. **Mudou:** os atributos internos agora são `data-tx-page`, `data-tx-layout` e assim por diante.
- Equivalente do Pages Router: uma aplicação React para todas as páginas, com `_app`, `getServerSideProps`, `getStaticProps`, `useRouter`, `Head` e `Script`. [PAGES.md](PAGES.md).
- `migrate-next` converte projetos com `pages/`, também junto com `app/`, com `i18n`, NextAuth e rotas de API.
- `nodeHandlers()` em `@tessurix/runtime/node`: handlers com `(req, res)`.
- `persist` e `prepare` em ilhas: a ilha continua na próxima página, com o mesmo estado.
- `navigate()` e `Link` do React com `shallow`: mudam só o endereço. `Link` do React com `as`, `legacyBehavior` e `passHref`.
- Correção: uma ilha com `import()` podia não iniciar, conforme o nome do arquivo importado.
- `site.localeParam`: o idioma do documento vem de uma pasta como `[lang]`, sem uma lista de idiomas.
- `migrate-next` converte o guia de internacionalização do Next.js, `import()` de JSON e layouts raiz dentro de pastas.
- `import 'server-only'` interrompe o build quando o módulo chega ao navegador, sem instalar o pacote.
- Correção: arquivos JSON de `src/` podem ser importados, também com `import()`.
- Correção: um endereço mudado em `request.address` não leva mais uma barra final ao redirecionamento.
- `cacheTag()` e `cacheLife()` dentro de uma função de `cache()`, quando a tag ou o prazo dependem do que ela leu. `life: 'default'`.
- Um componente de `cache()` ou `privateCache()` pode receber `children` e outros elementos. `cache()` aceita `Map`, `Set` e bytes como argumentos.
- `revalidatePath` também renova os dados que a página leu e aceita `'page'` e `'layout'`, com `[slug]` no endereço.
- `revalidatePath`, `revalidateTag`, `updateTag` e `refresh` em `@tessurix/runtime`, para usar em qualquer função chamada por um handler ou ação.
- `@tessurix/runtime/server`: `AppRequest`, `AppResponse`, `middleware()` e `handler()`, com cookies e endereço editável.
- `formAction()`: uma ação em qualquer componente do servidor, com valores cifrados em `with()` e `formaction` em botões. `TESSURIX_ACTION_KEY` mantém os formulários abertos válidos entre publicações.
- `migrate-next` converte ações declaradas dentro de componentes e formulários do servidor.
- `callbacks.authorized` e `middleware` em `createAuth()`, para proteger várias páginas com uma regra. `SessionUser` para os tipos da sessão.
- `migrate-next` converte projetos com NextAuth 4 e 5.
- No middleware, `rewrite('/outra?a=1')` troca também a consulta.
- `migrate-next` converte `"use cache"`, `unstable_cache`, `next/cache`, `middleware.ts`, `proxy.ts`, `NextRequest`, `NextResponse` e a leitura de cookies. Uma página que repassa `params` ou `searchParams` como promessa agora compila.
- Correção: `@tessurix/react/actions-server` compila em projetos sem `@types/node`.
- Correção: depois do build, revalidar uma página antes da primeira visita ainda enviava o arquivo do build.
- Handlers `GET` prontos no build, com `prerender`, `revalidate` e `generateStaticParams`.
- `.env.development`, `.env.production`, `.env.test` e as versões `.local`, com `$NOME` dentro dos valores. `tessurix dev` percebe quando eles mudam. **Mudou:** `tessurix test` não lê mais `.env.local`, e um `$` comum em um valor precisa ser escrito `\$`.
- `loadEnvironment()` em `@tessurix/cli/env`, para ferramentas fora dos comandos.
- `application()` em `@tessurix/cli/server`: a aplicação dentro de um servidor seu, com WebSocket ou outro framework.
- Com `cacheComponents`, `Form` prepara a página de destino antes do envio. `prefetch={false}` desliga.
- Um link para outra aplicação do mesmo domínio, separada por `basePath`, abre o documento dela. Antes, uma página sem JavaScript dessa aplicação podia aparecer com o CSS da atual.
- Guias: várias aplicações no mesmo domínio, vários domínios na mesma aplicação e aplicativo instalável.
- `sri` confere a integridade de todos os scripts.
- `middlewareMatches` e `runMiddleware` para testar o middleware.
- Com `cacheComponents`, um link traz a parte estática da página antes do clique, também para quem tem cookies. No clique ela aparece na hora. O servidor confirma a versão e envia só o que falta.
- `partialPrefetching` prepara todos os links visíveis. `<Link prefetch="full">` e `prefetch(caminho, { full: true })` trazem também os dados do visitante. `navigation()` deixa uma região para depois do clique.
- Quando a página recebe dados novos, os componentes React recebem as propriedades e os filhos novos sem perder o estado. Com outra `key`, começam de novo. Uma região `Defer` mostra os dados anteriores até os novos chegarem.
- Páginas iguais para todos têm `ETag`: ao reabrir uma, o navegador só confirma se ela mudou. `generateEtags = false` desliga.
- `images.remote` aceita `*` e `**`, e segue redirecionamentos sem sair para a rede interna. `images.local`, `allowSVG`, `src/image-loader.ts` e versões guardadas em disco.
- O middleware muda os cabeçalhos da requisição e pode responder com outro servidor.
- `localFont` aceita vários arquivos, uma lista em `fallback` e `declarations`.
- `tessurix info`, `typegen`, `analyze`, `requests` e `upgrade`. `build` mostra as rotas e aceita `--no-mangling` e `--profile`. Os comandos aceitam a pasta do projeto.
- Um agente de código lê erros, rotas e requisições de `tessurix dev` em `/_tessurix/mcp`.
- `create-tessurix` aceita `--api`, `--react`, `--react-compiler` e `--no-linter`.
- `tessurix.reactCompiler` liga o React Compiler nas ilhas React.
- `instant()` em `@tessurix/runtime/playwright`: o teste vê o que aparece antes de os dados chegarem.
- Em desenvolvimento, salvar um arquivo redesenha a página com as respostas que `fetch` já tinha. `serverComponentsHmrCache = false` desliga.
- `crossOrigin`, `reactStrictMode` (ligado em desenvolvimento), `tessurix.typescript` e `tessurix.hashSalt`.
- `tessurix dev` escreve em `AGENTS.md` onde os agentes de código encontram o guia da versão instalada. `tessurix.agentRules` desliga.
- `prefetch`, `ensureStatic` e `instant` em páginas e layouts, como no Next.js.
- Com `cacheComponents`, as três últimas páginas continuam vivas ao sair delas: componentes, campos, `<details>` e rolagem voltam como estavam. Voltar e avançar não pedem nada ao servidor. Os efeitos param na saída e rodam de novo na volta, em Tessurix e em React.
- Mudar só a consulta do endereço, como `?pagina=2`, mantém o estado dos componentes da página.
- `useRouter().bfcacheId` em `@tessurix/react/navigation`.
- Os metadados que demoram, ou que dependem da requisição, não seguram mais a página: o título e as tags chegam depois dela. Robôs que só leem o `<head>` continuam recebendo tudo junto, e `htmlLimitedBots` troca a lista deles.
- `redirect()` dentro de `Defer` agora leva ao novo endereço, em vez de mostrar uma falha.
- `privateCache()`: dados de um só visitante, lidos uma vez por requisição. Com `cacheComponents`, o navegador guarda o `Defer` que os usa pelo tempo de `stale`.
- `cacheComponents` em `_routes.server.ts`: o build descobre a parte da página que é igual para todos, inclusive nos layouts, e a envia antes do resto. `io()` e `connection()` marcam o que depende da requisição.
- Sem conexão, a página fica na tela, e navegações e formulários esperam a rede voltar. `useOffline()` e `data-offline` mostram o estado.
- `prefetch()`, `replace`, `transitionTypes` e `onNavigate` em `Link`, e `staleTimes` para guardar páginas no navegador.
- `Image` com `unoptimized`, `overrideSrc`, `blurDataURL` e os demais atributos de `<img>`. `getImageProps()`.
- `taintObjectReference`, `taintUniqueValue` e `unstable_rethrow`. `process.env` não pode mais ser passado a um componente do navegador.
- React: `catchError`, `useOffline`, `getImageProps`, `router.prefetch` real e `useServerInsertedHTML`, para CSS em JavaScript sem `'unsafe-inline'`.
- `allowedOrigins`, `cacheMaxMemorySize`, `expireTime`, `browserSourceMaps`, `skipTrailingSlashRedirect` e `images.unoptimized` em `_routes.server.ts`. Na Vercel, `maxDuration` e `preferredRegion` para o site, um layout, uma página ou um handler.
- `GoogleAnalytics`, `GoogleTagManager`, `GoogleMapsEmbed` e `YouTubeEmbed`, com `sendGAEvent` e `sendGTMEvent`.
- `tessurix dev --https` com certificado próprio, indicador de rota com `devIndicators` e pasta de builds em `distDir`.
- `tessurix dev` com `--port`, `--hostname`, HTTPS, acesso pela rede local e `logging` de requisições, `fetch` e console do navegador.
- Pacotes com código nativo e os de `tessurix.external` funcionam no pacote da Vercel, com build em Linux x64.
- `onLoad` e `onError` de uma imagem funcionam mesmo quando ela chega antes do código da página.
- `attribution` em LCP, CLS e INP.
- `cookies()` com `getAll`, `has`, `domain`, `expires`, `secure`, `priority` e `partitioned`.
- `matcher` aceita os padrões das regras, como `/((?!api).*)`, e condições em `has` e `missing`.
- `site.robots` com regras por robô, e vídeos no sitemap.
- `_opengraph-image.png`, `_icon.svg` e outras imagens prontas em `src/pages`, com `.alt.txt`.
- `ImageResponse` desenha emojis e aceita `debug`.
- `onRequestError` recebe o endereço, os cabeçalhos e o tipo do que falhou, e também sabe das atualizações em segundo plano.
- `prefetch()` com `kind` e `onInvalidate`, e `<Link prefetch="navigation">`.
- `reportWebVitals` mede também as páginas abertas sem recarregar, com `navigationType`, `navigationURL`, `delta` e `entries`. `back_forward` agora se chama `back-forward`, e um valor que cresce depois chega de novo com o mesmo `id`.
- `_error` recebe `errorId`, para encontrar a falha no registro.
- `redirect(endereço, 'replace')` em uma ação ocupa o lugar do formulário no histórico.
- `useLinkStatus` em `@tessurix/react/link`.
- `tessurix migrate-next` converte essas funções e opções.
- O build do servidor usa a versão em módulos dos pacotes, como o do navegador. Corrige pacotes como `styled-components`, que chegavam sem a exportação padrão.
- A CSP padrão aceita um `<style>` vazio, pelo hash dele.
- HTML e SVG comuns, links externos, `mailto:`, âncoras e imagens externas em páginas. Esquemas perigosos são bloqueados.
- Layouts assíncronos com dados da requisição e componentes interativos, mantidos na navegação.
- Redirecionamento externo com lista de origens (`redirectOrigins`) e origens adicionais na CSP (`csp`).
- `List` com renderização no servidor. `keyedList` disponível em páginas e componentes de cliente.
- Componentes de cliente aninhados e com `children` do servidor.
- Erros com arquivo e linha no terminal e, em desenvolvimento, no navegador.
- CSP padrão passa a permitir o atributo `style`. Veja [FUNDAMENTOS.md](FUNDAMENTOS.md) para os contratos e mudanças.
- Fragmentos, atributos reativos, `computed`, `effect`, `batch`, contexto e `errorBoundary`. Componentes assíncronos em páginas de servidor. Veja [APLICACOES.md](APLICACOES.md).
- Pastas de grupo `(nome)`, `route.server.ts` em qualquer pasta, parâmetros com qualquer texto e `_middleware.server.ts`.
- Ações declaradas na página com `defineAction` e `Form`, envio de arquivos, erros por campo e atualização da tela.
- Variáveis `PUBLIC_` no navegador, com recusa das demais, e leitura de `.env`.
- `Script` com nonce, metadados tipados, `openGraphImage`, `sitemap` a partir de dados, CSS Modules e imagens remotas.
- Módulos `.server` importados pelo projeto passam a existir uma vez por processo, em vez de uma cópia por rota.
- Corrigido: um caminho protegido escrito com `%` podia chegar sem login a uma página com parâmetro de vários segmentos.
- Mudança: `_middleware.server.ts`, `route.server.ts` fora de `api/` e pastas entre parênteses têm significado próprio. Chaves desconhecidas em `metadata` interrompem o build.

- `cache()` para dados e componentes, com chave, prazo e tags, em memória ou Redis. Páginas guardadas herdam as tags do que leram. Veja [DESEMPENHO.md](DESEMPENHO.md).
- `Defer` para várias regiões dinâmicas na mesma página, enviadas quando ficam prontas.
- Compressão opcional com `compress`, e ETag em `/style.css`.
- `tessurix dev` reaproveita o que não mudou e verifica os tipos em paralelo.
- `@tessurix/react`, pacote opcional para usar componentes React com HTML do servidor e hidratação. Veja [REACT.md](REACT.md).
- `tessurix migrate-next <projeto> --write <destino>` converte um projeto Next.js e lista o que falta. Veja [MIGRACAO.md](MIGRACAO.md).
- Biome como lint e formatador padrão do framework e dos projetos novos, com `pnpm lint` e `pnpm format`.
- `tessurix test` com `renderToString`, e `_instrumentation.server.ts` com `register`, `tracing` e `onRequestError`. Veja [FERRAMENTAS.md](FERRAMENTAS.md).
- Suporte a Node 22.18 ou mais novo, 24 e 26. Política de versões em [SUPORTE.md](SUPORTE.md).
- Menos dependências: projetos novos deixam de instalar `@vercel/functions`, `otpauth`, `ioredis` e `openid-client`. Os dois primeiros saíram do framework.
- `redirects`, `rewrites` e `headers` com os padrões do Next.js, inclusive reescrita para outro servidor. Veja [FUNDAMENTOS.md](FUNDAMENTOS.md).
- `after()`, `draftMode()`, `forbidden()`, `unauthorized()` e `site.manifest`. Veja [APLICACOES.md](APLICACOES.md).
- `headers()`, `cookies()`, `userAgent()` e `permanentRedirect()` em qualquer função do servidor. `life` em `cache()`. Sitemap dividido, com imagens e idiomas.
- Páginas e textos em MDX, com `src/mdx-components.tsx` e plugins de remark e rehype.
- `googleFont` baixa fontes do Google no build. Toda fonte ganha uma reserva com as mesmas medidas.
- `typedRoutes` confere os endereços de `Link`, `navigate()` e `redirect()`.
- Mudança: a compressão fica ligada por padrão em produção, como no Next.js. `compress = false` desliga.
- Em produção, o CSS de até 40 KiB vai dentro do documento, liberado por hash na CSP. `inlineCss = false` desliga.
- Rotas interceptadas com as pastas `(.)`, `(..)`, `(..)(..)` e `(...)`, em uma região ou no lugar da página. O conversor mantém essas pastas.
- `dynamic()` carrega o código de um componente quando ele aparece, com o HTML do servidor. Também em `@tessurix/react/dynamic`. O conversor leva `next/dynamic`.
- `typedRoutes` compara cada parte do endereço: `/item/a/b` é recusado onde só existe `/item/[id]`.
- `cacheHandler` guarda páginas e dados em outro armazenamento, e `tessurix build --adapter` prepara o resultado para um serviço de hospedagem.
- `usePathname`, `useSearchParams`, `useParams`, `useSelectedLayoutSegment` e `useSelectedLayoutSegments` em `@tessurix/runtime`, como sinais, sem React.
- `trailingSlash`, e `basePath: false` em `redirects`, `rewrites` e `headers`.
- `quality` em imagens de `public/`, com `images.qualities`. Mudança: um valor fora da lista usa o mais próximo, em vez de interromper a página.
- `fetch` no servidor aceita `cache`, `next.revalidate` e `next.tags`, como no Next.js, e `GET` iguais da mesma página viram uma só requisição.
- `Form` com um caminho em `action` abre a página de busca sem recarregar o documento, e `@tessurix/react/form` faz o mesmo em React. `scroll={false}` em `Link`, `Form` e `navigate()`. O conversor leva `next/form`.
- Mudança: uma página guardada é renovada no menor prazo entre o dela e o dos dados que leu. Antes valia só o da página.
- `revalidateTag(tag, perfil)` envia o conteúdo antigo enquanto o novo é produzido.
- `viewport`, `colorScheme` e `themeColor` por condição em `metadata`. Perfis próprios em `cacheLife`. `images.widths` e `loader` em `Image`.
- Regiões com páginas próprias em `_slot-nome/`, com `_default.server.tsx`, que continuam na tela quando o novo endereço não tem conteúdo para elas. O layout escolhe onde cada região aparece. Veja [APLICACOES.md](APLICACOES.md#regiões-com-páginas).
- `generateImageMetadata` para várias imagens por página, e ícones desenhados em `_icon.server.tsx` e `_apple-icon.server.tsx`.
- `useSelectedLayoutSegment` e `useSelectedLayoutSegments` em `@tessurix/react/navigation`.
- `assetPrefix` para servir scripts, fontes geradas e CSS por uma CDN.
- Sass em `src/style.scss` e `*.module.scss`, com o pacote `sass` do projeto. O conversor leva os arquivos e `sassOptions`.
- Corrigido: `typedRoutes` com `@tessurix/react` interrompia o build. `useRouter()` agora aceita os endereços tipados.
- `basePath` coloca o aplicativo dentro de um endereço, como `/loja`.
- `tessurix build --standalone` grava uma pasta com o servidor e só o que ele usa.
- `Image` com `fill`, `placeholder="blur"`, `quality` e AVIF. `Script` com `strategy`, e `loadScript()`.
- `_template.server.tsx`, `_instrumentation.client.ts` com web vitals, `viewTransitions` e `data-pending` no link em andamento.
- `/pagina/` redireciona para `/pagina`, em vez de responder 404.
- Um clique feito antes de o código do componente chegar não se perde mais: ele é repetido quando o componente fica pronto. Os componentes de uma página agora são baixados ao mesmo tempo.
- `tessurix build --export` grava o site em arquivos.
- `notFound()` e `redirect()` funcionam em handlers. Dentro de `Defer`, `notFound()` mostra `_not-found` em vez da tela de erro.
- Corrigido: com um `_not-found` ou uma rota `[...resto]` na raiz, `/style.css` respondia com a página em vez do estilo.
- [PARIDADE.md](PARIDADE.md) lista cada função do Next.js e o que falta.
- Mudança: para usar `TESSURIX_REDIS_URL`, instale `ioredis`. Para usar `TESSURIX_SSO`, instale `openid-client`. O servidor não inicia sem eles e informa o comando. Projetos existentes já os têm.
- `tessurix.files` no `package.json` leva pastas de dados para o build.
- Corrigido: aplicações instaladas rodavam as bibliotecas com `NODE_ENV` de desenvolvimento também em produção.
- Corrigido: a página de erro do `tessurix dev` podia não recarregar quando a correção ficava pronta muito rápido.
- Mudança: arquivos `*.test.ts` e `*.test.tsx` em `src/pages` deixam de ser rotas.
- Mudança: em desenvolvimento, um erro de tipo aparece no navegador mas não impede a edição de ser exibida. O build continua recusando.
- `ImageResponse` desenha HTML com CSS em PNG, sem dependência nova. `_opengraph-image.server.tsx` e `_twitter-image.server.tsx` valem para a pasta e as de dentro, e ícones aceitam HTML e parâmetros. O conversor leva esses arquivos.
- `route.server.tsx`, para handlers com HTML.
- `metadata` aceita todas as chaves do Next.js, também em layouts, com `title.template` e `generateMetadata(props, parent)`.
- Na Vercel e em `--standalone`, imagens desenhadas sob demanda passam a funcionar.
- Corrigido: fontes WOFF2 de `public/fonts` apareciam como quadrados em imagens quando não estavam instaladas no sistema.

## 0.6.0-alpha.5

- Publicação dos seis pacotes na mesma versão. A 0.6.0-alpha.4 foi interrompida depois do envio de `@tessurix/runtime`.
- Espera pelo processamento do npm antes de confirmar cada envio, com o gerador publicado após todas as bibliotecas.
- Tag `latest` do npm atualizada para o alpha mais recente enquanto não houver versão estável.

## 0.6.0-alpha.4

- Navegação progressiva com hidratação dos painéis durante a resposta e cancelamento ao mudar de página.
- Pré-renderização parcial de conteúdo público com `staticShell` em páginas de servidor.
- Modais com múltiplas origens e parâmetros dinâmicos em `interceptFrom`.
- Restauração de sinais simples compatíveis após edições TSX em desenvolvimento.
- Publicação da linha alpha pelo GitHub Actions com autenticação OIDC.

## 0.6.0-alpha.3

- Gerador com configuração do pnpm e versão fixa do esbuild.

## 0.6.0-alpha.2

- Licença Apache-2.0 e identificação do repositório nos seis pacotes.
- Adaptador da Vercel no projeto gerado, incluindo teste da função empacotada.
- Inspeção dos arquivos de distribuição e geração de hashes SHA-256 por pnpm alpha:check.
- Melhoria dos diagnósticos de foco no teste de acessibilidade do NVDA.

## 0.6.0-alpha.1

- Inventário de aplicações App Router pela CLI com tessurix migrate-next.
- Referências de conteúdo e orçamentos com ISR, validação de formulários e controle de acesso por sessão.
- Comparação local com Next.js, incluindo axe, cache, isolamento, bytes de JavaScript e latência.
- Matriz de componentes e nomes de imports do shadcn/ui. Veja [FASE-5.md](FASE-5.md) e [UI-PARIDADE.md](UI-PARIDADE.md).

## 0.5.0-alpha.1

- Logs estruturados, métricas locais, identificação de versão, prontidão, prazo HTTP e drenagem de conexões.
- Entrega de módulos estáticos no adaptador da Vercel e comparação das respostas de referência entre os builds Rust e portátil.
- Verificação da cobertura do catálogo oficial de componentes e remoção do override de Redux Toolkit.
- Consulte [FASE-4.md](FASE-4.md) e [SUPORTE.md](SUPORTE.md) para atualizar e revisar os novos limites.

## 0.4.0-alpha.1

- Metadados dinâmicos, Open Graph, canonical, idiomas, robots.txt e sitemap.xml.
- Imagens WebP responsivas, fontes locais e arquivos públicos na CLI e na função da Vercel.
- Pré-busca de páginas públicas, cache HTTP com ETag e hidratação seletiva.
- Recompile o projeto para gerar o manifesto de arquivos públicos. Consulte [FASE-3.md](FASE-3.md).

## 0.3.0-alpha.1

- Handlers de API com Request e Response, métodos HTTP, streams e cookies.
- Parâmetros opcionais, catch-all, painéis paralelos, interceptação por diálogo e estados por segmento.
- Componentes .client.tsx dentro de páginas .server.tsx com hidratação independente.
- Pré-geração com parâmetros e invalidação por caminho e tag, inclusive entre instâncias com Redis.
- Formulários POST progressivos com validação de origem e política de referência same-origin.
- Novos testes funcionais, de distribuição e de compatibilidade com o adaptador Vercel.

## 0.2.0-alpha.1

Prévia local para desenvolvedores. Veja [instalação, contratos e limites](FASE-1.md).

- Distribuição em cinco pacotes do framework e um criador de projetos. O projeto inicial dispensa o código da demonstração, Next.js e React.
- CLI com desenvolvimento, compilação, inicialização e retorno à versão anterior. O servidor de desenvolvimento troca CSS e módulos de página após um build válido.
- Módulos de página identificados pelo conteúdo e divisão dos imports dinâmicos. O teste de arquitetura limita a entrada do contador a 8 KiB em gzip.
- A hidratação lê a identidade declarada pela página. O compilador deixou de depender dos nomes das páginas de conta.
- A tabela remota monta células TSX com descarte dos efeitos e bloqueia a edição de linhas antigas durante a consulta.
- Testes de instalação isolada, falha de compilação, rollback e atualização local. Fluxo de CI para Windows e Linux com geração de artefatos em tags versionadas.

Os pacotes ainda não foram publicados. A licença pública e o registro de distribuição ainda precisam ser definidos pelo titular.

