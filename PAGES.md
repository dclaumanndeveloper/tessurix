# Uma aplicação React para todas as páginas

Este modo é o equivalente do Pages Router do Next.js: um `_app` que mantém o estado entre as páginas, `getServerSideProps`, `getStaticProps`, `useRouter` com `query` e `events`, `Head` e rotas de API com `(req, res)`. `migrate-next` cria estes arquivos a partir de `pages/`.

Em um projeto novo, prefira páginas do servidor com ilhas: elas enviam menos JavaScript. Use este modo quando a aplicação já é toda em React.

## A aplicação

```tsx
// src/pages/react/pages.client.tsx
import { reactComponent } from '@tessurix/react'
import { pagesApp } from '@tessurix/react/pages'
import App from '../../views/_app.js'

const app = pagesApp({
  App,
  pages: {
    '/': () => import('../../views/index.js'),
    '/blog/[slug]': () => import('../../views/blog.js'),
  },
})
export const persist = true
export const prepare = app.prepare
export default reactComponent(app.Pages)
```

`App` recebe `Component`, `pageProps` e `router`. `Common`, opcional, é desenhado antes dele em todas as páginas. O navegador só baixa o código da página que abre.

`persist` e `prepare` servem para qualquer ilha. Com `persist`, a ilha passa para a próxima página que também a tenha. `prepare(props)` roda antes de ela começar e antes de receber novas props.

Uma página pode ser um texto em MDX: `'/guia': () => import('../../views/guia.react.mdx')`.

## As páginas

```tsx
// src/pages/blog/[slug].server.tsx
import { pathsOf, servePage } from '@tessurix/react/pages-server'
import Page from '../../views/blog.js'
import Pages from '../react/pages.client.js'

const getStaticProps = async ({ params }) => ({ props: { post: await ler(params.slug) } })
const getStaticPaths = async () => ({ paths: ['/blog/um'], fallback: false })

export const prerender = true
export const revalidate = 60
export const dynamicParams = false
export const generateStaticParams = () => pathsOf('/blog/[slug]', getStaticPaths)
export default servePage({ page: '/blog/[slug]', Pages, Page, getStaticProps })
```

| Função | Quando roda |
| --- | --- |
| `getStaticProps` | No build e a cada `revalidate`. O prazo vem de `export const revalidate`, e não do resultado |
| `getServerSideProps` | A cada visita, com `req`, `res`, `params`, `query`, `resolvedUrl` e o idioma |
| `Page.getInitialProps`, `App.getInitialProps` | No servidor, também quando o visitante navega. `App` entra em `servePage({ App })` |

As três aceitam `props`, `redirect` e `notFound`. `basePath: false` em `redirect` leva a outra aplicação do mesmo domínio. Os tipos têm os mesmos nomes do Next.js, em `@tessurix/react/pages-server`.

## Roteador

`@tessurix/react/router` tem `useRouter`, `withRouter` e `Router`, com `pathname`, `query`, `asPath`, `isReady`, `locale`, `push`, `replace`, `prefetch`, `back`, `reload`, `beforePopState` e `events`. Com domínios em `i18n`, `domainLocales` e `isLocaleDomain` também. `isFallback` é sempre `false`, porque o servidor espera a página ficar pronta.

`shallow: true` muda só o endereço, sem pedir a página ao servidor. O mesmo existe fora deste modo, em `navigate('/lista?pagina=2', { shallow: true })` e em `<Link shallow>` de `@tessurix/react/link`. `useSearchParams()` e `usePathname()` acompanham.

## Outros componentes

| Módulo | Conteúdo |
| --- | --- |
| `@tessurix/react/head` | `Head`, em qualquer componente React. `key` evita repetições |
| `@tessurix/react/script` | `Script`, com `strategy`, `onLoad`, `onReady` e `onError`. Scripts de outros sites precisam de `csp` |
| `@tessurix/react/error` | `StatusPage`, a página simples com um código |
| `@tessurix/react/link` | `as`, `shallow`, `legacyBehavior` e `passHref` |

## Rotas com `(req, res)`

```ts
// src/pages/api/ola.server.ts
import { nodeHandlers } from '@tessurix/runtime/node'

export const { GET, HEAD, POST, PUT, PATCH, DELETE, OPTIONS } = nodeHandlers((req, res) => {
  res.status(200).json({ nome: req.body.nome })
})
```

`req` tem `query`, `cookies` e `body`. `res` tem `status`, `json`, `send`, `redirect`, `revalidate`, `setDraftMode`, `setPreviewData` e `clearPreviewData`. O segundo argumento é o `config` do Next.js: `{ api: { bodyParser: { sizeLimit: '1mb' } } }`, ou `bodyParser: false` para ler o corpo como stream. Funciona com bibliotecas escritas para o `http` do Node.

Uma requisição que muda dados e vem de outro site recebe 403. As que não têm `Origin`, como webhooks, passam.

### Prévia

`res.setPreviewData({ id }, { maxAge, path })` liga o modo de rascunho e guarda até 2 KB para a prévia, cifrados em um cookie. Enquanto ele durar, `getStaticProps` e `getServerSideProps` recebem `preview: true` e `previewData`, a página não usa o que está guardado, e `req` tem os mesmos dois campos. `clearPreviewData({ path })` encerra a prévia. Confira um segredo antes de ligar.
