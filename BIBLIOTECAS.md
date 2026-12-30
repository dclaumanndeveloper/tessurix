# Bibliotecas do Next.js

As bibliotecas mais usadas em projetos Next.js, uma por uma: se funcionam no Tessurix, se já existe um equivalente próprio e o que falta para criar um.

**Como foi testado.** Cada biblioteca entrou em um projeto Next.js pequeno, que foi convertido com `migrate-next`, compilado com `tessurix build` e aberto no Chromium. O teste confere o HTML do servidor, a tela depois de um clique, a chegada por um link e o console sem erros. Serviços com conta, como Clerk, Stripe e OpenAI, foram testados até a chamada: nenhum foi usado com uma conta real.

**Colunas.** *Funciona* quer dizer sem mudança no pacote; *Convertido*, que `migrate-next` troca o pacote pelo código próprio. *Próprio* é o que o Tessurix já traz, sem pacote externo. *Plano* diz se vale criar um equivalente e o esforço: pequeno (um arquivo), médio (um módulo com testes) ou grande (várias etapas).

## Interface

| Biblioteca | Funciona | Próprio | Plano |
|---|---|---|---|
| shadcn/ui, Radix UI | Convertido: os 33 componentes | [Componentes do Radix UI](PRIMITIVAS.md), em React, e `@tessurix/ui`, com signals | Pronto |
| Headless UI | Sim | `@tessurix/ui`, com mais de 60 componentes | Pronto, com outros nomes |
| MUI, Mantine, Ant Design, Chakra UI, HeroUI | Sim | `@tessurix/ui` cobre os componentes, não o visual de cada uma | Não. São sistemas de design completos |
| sonner, react-hot-toast | Convertidos | [Avisos na tela](AVISOS.md), em React, e `sonner` e `toast`, com signals | Pronto |
| react-toastify | Sim | [Avisos na tela](AVISOS.md) | Pronto, com outros nomes |
| cmdk, vaul, input-otp, react-day-picker | Convertidos | [Comandos, gaveta, código e calendário](PAINEIS.md), em React, e `command`, `drawer`, `input-otp`, `calendar` e `date-picker`, com signals | Pronto |
| embla-carousel, embla-carousel-react, embla-carousel-autoplay | Convertidos. Os outros plugins continuam como pacotes | [Carrossel](CARROSSEL.md), com e sem React, e `carousel`, com signals | Pronto |
| swiper | Sim. `import 'swiper/css'` também | `carousel` | Pronto, com outros nomes |
| react-resizable-panels | Convertido, das versões 2 a 4. A grade e as abas da versão 4 continuam como pacote | [Painéis](CARROSSEL.md#painéis), em React, e `resizable`, com signals | Pronto |
| react-select, downshift | Sim | `select` e `combobox` | Pronto |
| Floating UI | Sim | O posicionamento de `popover`, `tooltip` e dos menus | Pronto nos componentes |
| Recharts, Chart.js | Sim | `chart` | Pronto |
| D3, Leaflet, three, react-three-fiber | Sim | Não | Não. São motores de desenho |
| lucide-react, @radix-ui/react-icons, @heroicons/react, @tabler/icons-react, @phosphor-icons/react, phosphor-react | Convertidos | [Ícones](ICONES.md), com os mesmos desenhos e nomes | Pronto |
| Font Awesome, react-icons | Sim | `import Icone from './icone.svg?component'` | Não. O valor é o desenho dos ícones |
| Motion, auto-animate | Convertidos | [Animações](ANIMACOES.md) | Pronto |
| react-spring | Sim | [Animações](ANIMACOES.md) | Pronto, com outros nomes |
| GSAP, lottie-react | Sim | [Animações](ANIMACOES.md) e transições entre páginas | Não. Continuam externos |
| dnd-kit | Convertido. `@dnd-kit/react` continua como pacote | [Arrastar e soltar](ARRASTAR.md) | Pronto |
| Tiptap, Lexical | Sim | Não | Não. Um editor é um produto à parte |
| Monaco | Convertido, não aberto: o editor vem de uma CDN que o ambiente do teste bloqueia | Não | Não |
| react-dropzone | Convertido | [Arquivos](NAVEGADOR.md) e `attachment` | Pronto |
| react-player | Sim | `YouTubeEmbed` | Não |
| react-intersection-observer, react-hotkeys-hook, usehooks-ts, use-debounce | Convertidos | [Utilitários do navegador](NAVEGADOR.md) | Pronto |
| react-use | Sim | [Utilitários do navegador](NAVEGADOR.md) | Pronto, com outros nomes |
| nextjs-toploader, nprogress | Convertido. `nprogress` chamado direto continua | [Barra de progresso](ESTADO.md) | Pronto |
| next-themes | Convertido | [Tema](ESTADO.md) | Pronto |
| clsx, cva | Convertidos | [Classes](ESTADO.md) | Pronto |
| tw-animate-css, tailwindcss-animate | Convertidos | [Classes de animação](MIUDOS.md) | Pronto |
| react-textarea-autosize | Convertido | [Campo que cresce](MIUDOS.md) | Pronto |
| tailwind-merge | Sim | Não | Não. É uma tabela das classes do Tailwind |

## Dados e estado

| Biblioteca | Funciona | Próprio | Plano |
|---|---|---|---|
| uuid, nanoid, js-cookie, ms, slugify, dotenv | Convertidos | [Identificadores, cookies, texto e .env](MIUDOS.md) | Pronto |
| classnames, p-limit, p-retry, qs, query-string, nookies, cookies-next, react-cookie, lru-cache, node-cache, idb-keyval, file-saver e mais 19 | Convertidos | [Funções pequenas](FUNCOES.md) | Pronto |
| react-tooltip, react-modal, react-helmet-async, react-share, react-use, ahooks, react-scroll, canvas-confetti, react-spinners e mais 20 | Convertidos. De `react-use` e de `ahooks`, os hooks mais usados | [Componentes pequenos](PECAS.md) | Pronto |
| Zustand | Convertido | [Estado compartilhado](ESTADO.md) | Pronto |
| Redux Toolkit, react-redux, reselect, Jotai, Immer | Convertidos. Com RTK Query, a família do Redux continua como pacote | [Lojas e dados](LOJAS.md) | Pronto |
| Valtio, MobX | Sim | `signal`, `computed`, `effect` e [lojas](ESTADO.md) | Pronto |
| lodash | Convertido, menos `_(lista)`, `_.chain` e `lodash/fp` | [Lojas e dados](LOJAS.md#lodash) | Pronto |
| XState | Sim | Não | Não |
| SWR, TanStack Query | Convertidos. TanStack Query continua quando outro pacote usa o mesmo cliente, como o tRPC | [Consultas](CONSULTAS.md) | Pronto |
| Apollo, urql, graphql-request | Sim | Não | Não. São clientes de GraphQL |
| axios, ky | Sim | `fetch` | Não |
| tRPC, next-safe-action | Sim | `action`, `clientAction` e `callServer`, com tipos dos dois lados | Pronto |
| nuqs | Convertido | [Estado no endereço](ESTADO.md) | Pronto |
| React Hook Form | Convertido, com os resolvedores | [Formulários](FORMULARIOS.md) | Pronto |
| Formik | Convertido | [Máscaras, cores, datas, recortes e formulários](CAMPOS.md) | Pronto |
| TanStack Form | Sim | [Formulários](FORMULARIOS.md) e [os mesmos nomes](CAMPOS.md#tanstack-form) | Pronto |
| react-number-format, IMask, react-colorful, react-datepicker, react-image-crop, react-easy-crop | Convertidos | [Máscaras, cores, datas, recortes e formulários](CAMPOS.md) | Pronto |
| Zod, Valibot, Yup | Sim | Não | Não. Elas já funcionam com `Form` e com os [resolvedores](FORMULARIOS.md) |
| TanStack Table | A versão 8, convertida. A 9 continua como pacote | [Tabelas](TABELAS.md), com e sem React, e `data-table`, com signals | Pronto |
| TanStack Virtual, react-window, react-virtuoso | Convertidos | [Listas longas](TABELAS.md#lista-longa), em React, e `List` com altura virtual, com signals | Pronto |
| date-fns, Day.js | Convertidos | [Datas](DATAS.md) | Pronto |
| Luxon, Moment | Sim | `getFormatter` e `useFormatter` | Pronto para mostrar datas. As contas continuam no pacote |
| Socket.IO no navegador | Sim. A `csp` recebe também a origem `ws` | `EventSource` e rotas com fluxo | Não |
| superjson | Convertido | [Lojas e dados](LOJAS.md). Datas, `Map`, `Set` e outros valores já passam às ilhas | Pronto |

## Servidor

| Biblioteca | Funciona | Próprio | Plano |
|---|---|---|---|
| NextAuth (Auth.js) | Sim | [Login](LOGIN.md), com provedores, senha, link por e-mail e passkeys | Pronto |
| Better Auth, iron-session, Clerk | Sim | [Login](LOGIN.md) | Pronto |
| bcryptjs, jose, jsonwebtoken | Sim | O [login](LOGIN.md) assina as sessões. A senha é conferida pelo código do projeto, com o bcryptjs ou com o `scrypt` do Node | Pronto para as sessões |
| Prisma, Drizzle, Kysely, Knex, TypeORM, Mongoose | Sim | Não | Não. Um ORM é um produto à parte |
| pg, mysql2, better-sqlite3, libsql, PGlite, MongoDB, ioredis, Upstash | Sim | Não | Não. São os clientes dos bancos |
| Supabase, Firebase, firebase-admin | Sim | Não | Não. São serviços |
| Sanity, Contentful, Prismic, Portable Text | Sim | Não | Não. São serviços |
| Stripe, S3, UploadThing, Vercel Blob | Sim | Não | Não. São serviços |
| AI SDK (tela) | Convertido. Com `experimental_useRealtime` ou `MCPAppRenderer`, continua como pacote | [Conversa com IA](CONVERSA.md), `message` e `message-scroller` | Pronto |
| AI SDK (servidor), OpenAI, Anthropic | Sim | A rota, com `chatResponse` | Não. São os clientes dos modelos |
| Nodemailer, Resend | Sim | O login envia e-mails | Não |
| React Email | Convertido. Com `CodeBlock`, continua como pacote | [E-mails](EMAIL.md) | Pronto |
| React PDF | Sim | Não | Não. Um gerador de PDF é um produto à parte |
| BullMQ, Inngest | Sim | `after` | Não. Filas pedem um serviço à parte |
| Hono | Sim | `handler` | Pronto |
| Winston, Pino, Sentry | Sim | `_instrumentation.server.ts` e `requestErrors` | Pronto |
| sharp | Sim | `Image` | Pronto |
| t3-env | Convertido | [`createEnv`](APLICACOES.md) | Pronto |

## Conteúdo, SEO e idiomas

| Biblioteca | Funciona | Próprio | Plano |
|---|---|---|---|
| next-seo, next-sitemap | Convertidos | Metadados, `_sitemap.server.ts` e `_robots.server.ts` | Pronto |
| next-intl | Convertido | [Textos](TEXTOS.md) | Pronto |
| next-i18next | Sim | [Textos](TEXTOS.md) | Pronto |
| next-mdx-remote, gray-matter, react-markdown | Sim | `@tessurix/runtime/mdx` | Pronto |
| Shiki, react-syntax-highlighter, KaTeX | Sim. As fontes do KaTeX são publicadas pelo build | `code-block` | Não |
| Velite | Sim | `tessurix.generate` | Pronto |
| Fumadocs | Convertido | [Site de documentação](DOCUMENTACAO.md) | Pronto |
| Nextra, Contentlayer | **Não**. São ligados aos componentes de servidor do React | [Site de documentação](DOCUMENTACAO.md), que lê os mesmos textos | Escreva as páginas com ele |
| next-pwa, Serwist | Convertidos | `_service-worker.ts` | Pronto |
| Vercel Analytics, Speed Insights, Flags, PostHog | Sim | `GoogleAnalytics` e `GoogleTagManager` | Não. São serviços |

## Estilo

| Biblioteca | Funciona | Próprio | Plano |
|---|---|---|---|
| Tailwind CSS | Sim | Já vem no projeto | Pronto |
| styled-jsx | Convertido | `<style jsx>`, `css.global` e `css.resolve`, resolvidos no build | Pronto |
| styled-components, Emotion | Sim | `<style jsx>` e CSS Modules | Pronto |
| Sass | Sim | `tessurix.sass` | Pronto |
| Geist e outras fontes | Sim | `localFont` e `googleFont` | Pronto |

## Testes e ferramentas

| Biblioteca | Funciona | Próprio | Plano |
|---|---|---|---|
| Vitest, Testing Library, MSW | Sim, em componentes React e em ilhas do Tessurix. Veja [Ferramentas](FERRAMENTAS.md) | `tessurix test`, no servidor e em ilhas, com `open()` | Pronto |
| Jest | Não testado. `next/jest` não existe no Tessurix | `tessurix test` | Use o Vitest |
| Playwright | Sim. É o que os testes do próprio Tessurix usam | `instant()` em `@tessurix/runtime/playwright` | Pronto |
| Cypress | Não testado. Ele só abre o site | Não | Não |
| Storybook | Não testado. `@storybook/nextjs` não serve: use `@storybook/react-vite` nos componentes React | Não | Grande |
| ESLint com `eslint-config-next` | Não se aplica | Biome, já configurado no projeto | Pronto |

## O que muda ao usar um pacote React

Um componente React funciona dentro de uma ilha e leva o React ao navegador. Um equivalente próprio usa sinais e não leva. O que já está pronto está em [Estado, endereço, tema e progresso](ESTADO.md). Por isso a ordem dos próximos é a dos pacotes que aparecem em quase todo projeto: consultas, formulários e animações.
