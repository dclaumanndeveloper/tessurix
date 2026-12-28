# Aplicações completas

Estado no cliente, rotas, formulários, variáveis, scripts, metadados e imagens. `pnpm test:applications` cria um site de conteúdo e um SaaS em pastas independentes, instala os pacotes gerados e verifica os contratos desta página no navegador. São aplicações de teste escritas para esse fim, não produtos em uso. A saída para a Vercel é conferida por arquivo, sem publicação na plataforma.

## Interface e estado

```tsx
import { h, Fragment, signal, computed, effect, batch } from '@tessurix/runtime'

export default function Carrinho() {
  const preco = signal(10)
  const quantidade = signal(2)
  const total = computed(() => preco.get() * quantidade.get())
  effect(() => {
    document.title = 'Total ' + total.get()
    return () => {} // executado antes da próxima vez e na saída
  })
  return <>
    <p class={total.bind((v) => (v > 50 ? 'caro' : 'barato'))}>{total}</p>
    <button onClick={() => quantidade.set(quantidade.get() + 1)}>mais</button>
  </>
}
```

- `<>…</>` exige importar `h` e `Fragment`.
- `{sinal}` atualiza o texto. Qualquer atributo aceita um sinal ou `sinal.bind(fn)`. O valor `null` remove o atributo. Eventos, `ref` e `method` não são reativos.
- `computed` só recalcula quando um sinal lido muda. `batch` agrupa alterações e `untrack` lê sem criar dependência.
- `effect` não roda no servidor. No navegador ele começa depois que o componente entra na página e termina com ela.
- `createContext(padrão)` oferece `provide(valor, () => tela)` e `use()`. O TSX avalia os filhos antes do pai, por isso a tela é passada como função. Em um componente assíncrono, chame `use()` antes do primeiro `await`.
- `errorBoundary(() => tela, (erro, tentar) => alternativa)` cobre a montagem, os sinais e os efeitos da tela, inclusive componentes assíncronos no servidor. Erros em eventos de clique ou digitação não passam por ele.
- Em páginas e layouts `.server.tsx`, um componente pode ser assíncrono e usado como `<Pedidos />`. A página espera todos eles. Para enviar partes antes, use `Defer`, descrito em [DESEMPENHO.md](DESEMPENHO.md), `_slot-*`, `_loading` ou `stream`.
- Não há portais. Para diálogos e menus, use os componentes da biblioteca, que recorrem a `dialog` e `popover` do navegador.

## Código carregado depois

```tsx
import { h, dynamic } from '@tessurix/runtime'

const Mapa = dynamic(() => import('../components/mapa.js'), {
  loading: ({ error, retry }) => (error ? <button onClick={retry}>Tentar de novo</button> : <p>Carregando</p>),
})
```

O código de cada página já é separado. Use `dynamic()` para o que pesa e poucos abrem, como um editor. Chame-o fora dos componentes. O servidor envia o HTML do componente, e o navegador baixa o código quando ele aparece, sem trocar os elementos que já estão na tela. Com `ssr: false`, o servidor envia só `loading`, para bibliotecas que usam `window` ao carregar. Sem `loading`, uma falha no download vai para o `errorBoundary` mais próximo. Em React, use `@tessurix/react/dynamic`.

## Workers e arquivos ao lado do código

```tsx
const worker = new Worker(new URL('../lib/soma.worker.ts', import.meta.url), { type: 'module' })
const texto = await fetch(new URL('./dados.txt', import.meta.url)).then((r) => r.text())
```

O build faz um arquivo para cada worker, com tudo que ele importa, e publica os outros arquivos com o hash do conteúdo no endereço. Escreva o caminho por extenso, sem variáveis. Crie o worker em um efeito ou evento.

No servidor, `readFile(new URL('./modelo.txt', import.meta.url))` e o `fetch` do mesmo endereço leem o arquivo, que acompanha o servidor também na Vercel e em `--standalone`. `new Worker(…)` de `node:worker_threads` funciona do mesmo jeito. Pacotes que leem os próprios arquivos assim, como o `@react-pdf/renderer`, não precisam de configuração.

## Módulos do servidor

Um módulo `.server.ts` importado por páginas, handlers ou ações é carregado uma vez por processo. Um pool de banco criado nele é o mesmo em todas as rotas. Dois módulos que importam um ao outro ficam no mesmo arquivo e podem ter mais de uma cópia: não guarde estado neles. O mesmo vale para um `.server.tsx` que desenha ilhas ou componentes React: cada página leva a sua cópia dele.

## Rotas

| Arquivo em `src/pages` | Endereço |
| --- | --- |
| `(site)/sobre.server.tsx` | `/sobre`, com o layout de `(site)` |
| `feed.xml/route.server.ts` | `/feed.xml` |
| `webhook/route.server.ts` | `/webhook` |
| `api/pedidos.server.ts` | `/api/pedidos` |

- Pastas entre parênteses organizam arquivos, layouts e telas de erro sem mudar o endereço.
- Fora de `api/`, somente `route.server.ts` responde a requisições. O build recusa uma página e um handler no mesmo endereço.
- Um parâmetro aceita qualquer texto de até 512 caracteres, exceto barras, caracteres de controle, `.` e `..`. O valor chega decodificado: valide-o antes de usar.

### Middleware

```ts
// src/pages/_middleware.server.ts
import type { MiddlewareContext } from '@tessurix/runtime'

export const matcher = ['/painel/[[...resto]]']
export default async function middleware(request: Request, ctx: MiddlewareContext) {
  const conta = await sessao(ctx.cookies.get('sessao'))
  if (!conta) return ctx.redirect('/entrar')
  ctx.locals.conta = conta
}
```

- Cada item do `matcher` segue as pastas, como `/painel/[[...resto]]`, ou as regras de redirecionamento, como `/painel/:resto*` e `/((?!api|entrar).*)`. Para exigir um cabeçalho, cookie ou parâmetro, use `{ source, has, missing }`, com o tipo `Matcher`.
- Roda antes de páginas, handlers e ações dos caminhos do `matcher`. Sem `matcher`, vale para todos. Arquivos públicos e o JavaScript da página não passam por ele.
- Retornar uma `Response` encerra a requisição. `rewrite('/outra')` responde com outra página sem mudar o endereço, e `headers` entra na resposta final. `rewrite('https://…')` responde com outro servidor, que precisa estar em `redirectOrigins`.
- O que o middleware muda em `request.headers` é o que páginas, handlers e o outro servidor leem.
- `locals` chega a páginas, layouts, handlers e ações. Declare os campos com `declare module '@tessurix/runtime' { interface Locals { conta?: string } }`.
- Páginas desses caminhos não são guardadas pela CDN.

Quando o middleware precisa de cookies na resposta ou de um endereço editável, use `middleware()` de `@tessurix/runtime/server`:

```ts
// src/pages/_middleware.server.ts
import { AppResponse, middleware } from '@tessurix/runtime/server'

export const matcher = ['/painel/:resto*']
export default middleware((request, event) => {
  if (!request.cookies.has('sessao')) {
    const entrar = request.address.clone()
    entrar.pathname = '/entrar'
    return AppResponse.redirect(entrar)
  }
  const headers = new Headers(request.headers)
  headers.set('x-caminho', request.address.pathname)
  const resposta = AppResponse.next({ request: { headers } })
  resposta.cookies.set('visita', '1', { maxAge: 3600 })
  event.waitUntil(registrar(request.address.pathname))
  return resposta
})
```

- `AppRequest` é uma `Request` com `address`, uma `URL` com `clone()`, e `cookies`, com `get`, `getAll`, `has`, `set` e `delete`. `get` devolve `{ name, value }`.
- `AppResponse` é uma `Response` com `cookies`. `redirect` responde com 307, e `json` funciona como em `Response`. `next` e `rewrite` seguem para a página.
- `next({ request: { headers } })` define todos os cabeçalhos que a página recebe, inclusive `cookie`. A página da mesma requisição já vê os cookies de `resposta.cookies`.
- Os cookies de `AppResponse` não ganham `HttpOnly`, `Secure` nem `SameSite` sozinhos: declare-os em cookies de sessão.
- Em handlers, `export const GET = handler((request, { params }) => …)`, do mesmo módulo, entrega a `AppRequest`.

### Requisição em qualquer função

`headers()` e `cookies()` leem a requisição atual em qualquer função do servidor, sem passar propriedades. `userAgent()` informa navegador, sistema, tipo de aparelho e se é um robô:

```ts
import { headers, userAgent } from '@tessurix/runtime'

export const idioma = () => headers().get('accept-language')
export const noCelular = () => userAgent().device.type === 'mobile'
```

`cookies()` tem `get`, `getAll`, `has`, `set` e `delete`. `get` devolve o texto do cookie:

```ts
cookies().set('tema', 'escuro', { maxAge: 31536000, httpOnly: false })
cookies().set({ name: 'sessao', value: codigo, domain: 'site.example', sameSite: 'strict', priority: 'high' })
cookies().delete('sessao', { domain: 'site.example' })
```

Sem opções, o cookie vale para o site inteiro, com `HttpOnly`, `SameSite=Lax` e, em HTTPS, `Secure`. `expires`, `secure` e `partitioned` também são aceitos. `SameSite=None` e `partitioned` exigem HTTPS.

Pacotes como o `iron-session` pedem os cookies no formato `{ name, value }`. Para eles, use `cookieStore()`, de `@tessurix/runtime/server`: `getIronSession(cookieStore(), opcoes)`. Nela, um cookie escrito sem `httpOnly: true` pode ser lido pelo JavaScript da página, como no Next.js.

Páginas estáticas, páginas com `revalidate` e funções em `cache()` são iguais para todos os visitantes. Nelas, as três causam um erro em vez de guardar os dados de uma pessoa para as outras. O visitante pode alterar o `User-Agent`: não o use para segurança.

`permanentRedirect()` responde com 308. `redirect()` continua temporário. Em uma ação, `redirect('/projetos', 'replace')` tira o formulário do histórico: voltar não o abre de novo.

`_error.server.tsx` recebe `errorId`, com o tipo `ErrorProps`. É o mesmo código do registro do servidor, de `onRequestError` e do cabeçalho `X-Request-Id`:

```tsx
import { h, type ErrorProps } from '@tessurix/runtime'

export default function Erro({ errorId }: ErrorProps) {
  return <main><h1>Algo deu errado</h1><p>Informe o código {errorId} ao suporte.</p><a href="">Tentar de novo</a></main>
}
```

`<a href="">` abre a página outra vez. Em uma ilha, `navigate()` sem endereço busca só a parte que falhou, e os layouts continuam com o seu estado.

### Endereço desconhecido

`_not-found.server.tsx` aparece dentro dos layouts, quando nenhuma rota atende o endereço ou quando a página chama `notFound()`. Para mostrar outra tela, sem os layouts, nos endereços que nenhuma rota atende, crie `src/pages/_global-not-found.server.tsx`. Ela tem o seu próprio `metadata`, e `notFound()` continua em `_not-found`.

### Acesso negado

`unauthorized()` responde com status 401 e a tela `_unauthorized.server.tsx` mais próxima. `forbidden()` responde com 403 e `_forbidden.server.tsx`. As duas funcionam em páginas, componentes, handlers, ações e no middleware. Dentro de `Defer` a tela aparece no lugar da região, mas o status já foi enviado.

### Depois da resposta

```ts
import { after } from '@tessurix/runtime'

after(() => registrarVisita(id))
```

A tarefa começa quando a resposta termina, mesmo com erro ou redirecionamento, e o visitante não espera. Uma falha vai para o log e para `onRequestError`, sem nova tentativa. Ao encerrar, o servidor espera pelas tarefas até o limite de encerramento. Depois delas, o processo termina, mesmo com uma conexão do banco aberta. Se o projeto escuta `SIGTERM` ou `SIGINT` para fechar algo dele, o processo só termina quando não houver mais nada aberto. Na Vercel é usado `waitUntil`. Em páginas geradas no build, a tarefa roda no build e a cada regeneração.

### Rascunhos

```ts
// src/pages/api/rascunho.server.ts
import { draftMode, forbidden, redirect } from '@tessurix/runtime'

export function GET(request: Request) {
  const { searchParams } = new URL(request.url)
  if (searchParams.get('segredo') !== process.env.SEGREDO_CMS) forbidden()
  draftMode().enable()
  redirect('/noticias')
}
```

`enable()` envia um cookie que ninguém consegue criar sem a chave do build. Com ele, páginas estáticas e `cache()` são lidos de novo a cada visita, sem alterar o que os outros visitantes recebem. Leia `draftMode().isEnabled` para escolher o conteúdo. `disable()` apaga o cookie, e um novo build encerra todos os rascunhos. Proteja o endereço, como no exemplo. Com `(req, res)`, `setPreviewData()` também guarda dados para a prévia: veja [Pages](PAGES.md).

## Formulários e ações

```tsx
import { h, Form, defineAction, type ServerProps } from '@tessurix/runtime'

export const actions = {
  criar: defineAction({
    maxBytes: 5_000_000,
    authorize: ({ locals }) => !!locals.conta,
    parse(form, invalid) {
      const nome = String(form.get('nome') ?? '').trim()
      if (nome.length < 3) invalid({ nome: 'Use ao menos 3 letras' })
      return { nome, anexo: form.get('anexo') as File }
    },
    async run({ nome, anexo }, { redirect }) {
      const id = await salvar(nome, anexo)
      redirect('/projetos/' + id)
    },
  }),
}
export default function Novo({ action }: ServerProps) {
  return <Form<typeof actions> action="criar">
    <input name="nome" value={action?.values.nome} aria-invalid={action?.errors.nome ? 'true' : undefined} />
    <p>{action?.errors.nome}</p>
    <input name="anexo" type="file" />
    <button>Criar</button>
  </Form>
}
```

### Ações em qualquer componente

`actions` pertence a uma página. Para um botão no layout, em uma lista ou em um componente usado por várias páginas, declare a ação com `formAction`, fora do componente e em um arquivo do servidor:

```tsx
import { h, Form, formAction, revalidatePath } from '@tessurix/runtime'

const apagar = formAction(
  async (id: string, form: FormData) => {
    await banco.apagar(id, form.get('motivo'))
    revalidatePath('/projetos')
  },
  { key: 'projetos/apagar', authorize: ({ locals }) => !!locals.conta },
)
export function Projeto({ id, nome }: { id: string; nome: string }) {
  return <Form action={apagar.with(id)}>{nome} <input name="motivo" /> <button>Apagar</button></Form>
}
```

- `with()` envia valores do servidor junto com o formulário. Eles vão cifrados: o visitante não lê nem altera, mas pode repetir um envio que já recebeu. Prefira um identificador a um objeto inteiro. O limite é de cerca de 4 KB.
- `key` identifica a ação e precisa ser única no projeto.
- `authorize` é obrigatório. A ação responde no endereço de qualquer página, então a proteção da página em que o formulário aparece não vale para ela: confira o usuário em `authorize`.
- `<button formaction={outra.with(id)}>`, dentro do mesmo `Form`, envia para outra ação.
- Depois do envio a página volta com dados novos. O retorno da função é ignorado. Para mostrar erros por campo, use `defineAction`.
- Os valores são fechados com um segredo criado a cada build. Para que um formulário aberto antes de uma publicação continue valendo depois dela, defina `TESSURIX_ACTION_KEY` com um texto longo e aleatório, igual em todas as instâncias.

### Regras das ações da página

- `authorize`, `parse` e `run` são obrigatórios. O tipo de `run` vem do retorno de `parse`. As ações só existem em `.server.tsx`.
- Um erro com a lista `issues`, como os do Zod, vira mensagens por campo. `invalid` também está no contexto de `run`, para regras que dependem do banco.
- Com erro, a página volta com status 422 e `action` preenchido. Senhas e campos com nome de segredo não voltam em `values`. Arquivos precisam ser escolhidos de novo.
- Sem retorno em `run`, o navegador volta à página com dados novos. Com retorno, o valor chega em `action.data`.
- Funciona sem JavaScript. Com JavaScript, o envio não recarrega o documento, o layout mantém seu estado e o foco vai para o primeiro campo inválido. `enhance={false}` desliga esse modo.
- Sem JavaScript, a consulta do endereço (`?pagina=2`) não é enviada com o formulário. Use um campo oculto se precisar dela.
- O limite padrão é de 1 MiB para a requisição inteira, mantida em memória. Acima dele a resposta é 413. Envie arquivos grandes direto ao armazenamento.
- A origem da requisição é conferida. Outras falhas disparam `tessurix:form-error`, com `detail.status`.

### Busca

Com um caminho em `action`, `Form` abre a página com os campos na consulta, sem recarregar o documento:

```tsx
<Form action="/busca">
  <input name="q" />
  <button>Buscar</button>
</Form>
```

Isso abre `/busca?q=…`, e a página lê `query`. `action=""` usa a página atual. `replace` troca a entrada do histórico, e `scroll={false}` mantém a rolagem e o foco. O formulário tem `data-pending` enquanto a página chega. Um botão com `formAction` escolhe outro endereço, e `formMethod` ou `formTarget` devolvem o envio ao navegador. Sem JavaScript, funciona como um formulário comum.

Com `cacheComponents`, a parte estática da página de destino é preparada quando o formulário aparece na tela, e o envio a mostra na hora. `prefetch={false}` desliga.

`scroll={false}` também existe em `Link` e em `navigate()`. Em componentes React, use `Form` de `@tessurix/react/form`.

## Variáveis de ambiente

`tessurix` lê estes arquivos na raiz do projeto. O primeiro que define um nome vence, e as variáveis já definidas no processo vencem todos:

1. `.env.development.local`, `.env.production.local` ou `.env.test.local`
2. `.env.local`, que os testes não leem
3. `.env.development`, `.env.production` ou `.env.test`
4. `.env`

`tessurix dev` usa `development`, `tessurix test` usa `test`, e `build` e `start` usam `production`. Os comandos também definem `NODE_ENV` com esse nome, se ele não existir. Um valor pode usar outro com `$NOME`, `${NOME}` ou `${NOME:-padrão}`. Escreva `\$` para um cifrão comum.

Ferramentas que rodam fora dos comandos, como a do banco de dados, leem os mesmos arquivos:

```ts
import { loadEnvironment } from '@tessurix/cli/env'

loadEnvironment()
```

No código do navegador só existem nomes com o prefixo `PUBLIC_`, escritos por extenso como `process.env.PUBLIC_NOME`, com o valor do momento do build. Qualquer outro nome interrompe o build. `tessurix dev` percebe quando esses arquivos mudam.

Um módulo usado nos dois lados pode ler um nome privado onde só o servidor chega. O navegador recebe `undefined`:

```ts
export const chave = typeof window === 'undefined' ? process.env.CHAVE : undefined
```

### Conferir as variáveis

`createEnv` confere os nomes que o projeto precisa e devolve os valores com seus tipos:

```ts
// src/env.ts
import { createEnv, flag, number, oneOf, text, url } from '@tessurix/runtime/env'

export const env = createEnv({
  server: { BANCO: url(), PORTA_SMTP: number({ default: 587 }), MODO: oneOf(['teste', 'real']), AVISOS: flag({ optional: true }) },
  client: { PUBLIC_NOME: text() },
  publicEnv: { PUBLIC_NOME: process.env.PUBLIC_NOME },
})
```

Importe o arquivo na configuração. Assim, `build` e `start` param quando falta algo, com todos os nomes de uma vez e sem mostrar os valores:

```ts
// src/pages/_routes.server.ts
import '../env.js'
```

Uma ilha pode importar o mesmo `env`: ler um nome de `server` no navegador é um erro. No lugar de `text()` e dos outros, também vão esquemas do Zod, Valibot e ArkType. Um nome sem valor, como `BANCO=`, conta como faltando.

`extends: [vercel()]` traz os nomes que a hospedagem escreve. Há também `netlify`, `railway`, `render`, `fly`, `coolify`, `neonVercel`, `supabaseVercel`, `upstashRedis` e `uploadthing`. As opções são as do `t3-env`: `shared`, `skipValidation`, `createFinalSchema`, `onValidationError` e as outras.

## Scripts e CSP

```ts
export const csp = { 'script-src': ['https://metricas.exemplo.com'] }
```

```tsx
<Script>{'window.fila = []'}</Script>
<Script src="https://metricas.exemplo.com/m.js" async />
```

O código escrito em `Script` funciona também em páginas estáticas, sem `'unsafe-inline'` e sem `nonce`: a política da resposta leva o hash dele. Dentro de `Defer`, que chega depois do cabeçalho, o servidor usa um valor que muda a cada resposta. Só vale o que passou por `Script`. Um `<script>` que chegue no conteúdo de um visitante continua bloqueado.

- O código é seu: não escreva nele textos de visitantes sem `JSON.stringify`.
- No começo do layout, o código roda antes da primeira pintura. Serve para escolher o tema.
- `<Script type="application/ld+json">{JSON.stringify(dados)}</Script>` escreve dados estruturados. O sinal `<` é trocado por um código, com o mesmo valor.
- Dentro de `Defer`, use `src`: a política já foi enviada quando essa parte chega.
- Uma página aceita até 32 códigos diferentes.
- `"'unsafe-eval'"` e `"'wasm-unsafe-eval'"` em `script-src` permitem `eval` e WebAssembly no navegador. Use só quando um pacote exigir, porque enfraquecem a proteção contra código injetado.
- Com `"'nonce'"` em `script-src`, `<Script nonce={nonce}>` também funciona. `nonce` chega nas propriedades de páginas e layouts, muda a cada resposta e deixa a página dinâmica.

`Script` existe apenas em `.server.tsx`. Ao navegar para uma página com script embutido ou ainda não carregado, o documento é carregado por inteiro.

### Integridade dos scripts

```ts
export const sri = { algorithm: 'sha384' }
```

O build calcula o hash de cada script, e o navegador recusa um arquivo que mudou no caminho, como em uma CDN. Vale também para os scripts das próximas páginas e para os que outros scripts importam. Aceita `sha256`, `sha384` e `sha512`. Navegadores que não conhecem `integrity` em mapas de importação carregam os scripts sem essa conferência.

## Estilo e `<html>`

`style` aceita texto ou um objeto, com os nomes do CSS ou os do JavaScript:

```tsx
<p style={{ fontSize: 20, lineHeight: 1.5, '--cor': 'red' }}>Oi</p>
```

Um número vale em pixels, menos nas propriedades sem unidade, como no React. Um sinal também pode dar o objeto: `style={computed(() => ({ width: n.get() }))}`. Os tipos são `CSSProperties`, o objeto, e `Style`, que também aceita texto.

`site.html` em `_routes.server.ts` escreve atributos em `<html>`: `{ class: 'escuro', 'data-tema': 'loja' }`. Aceita `class`, `style`, `id`, `translate`, `prefix` e `data-*`. O idioma e a direção continuam em `defaultLocale` e `dir`.

## Metadados

O tipo `Metadata` aceita todas as chaves do Next.js, mais `canonical`, `dir`, `themeColor`, `colorScheme`, `viewport` e `jsonLd`. Uma chave desconhecida em `metadata` interrompe o build. Em `generateMetadata` ela gera um aviso.

- Layouts também aceitam `metadata` e `generateMetadata`. A página completa o que os layouts definem, e cada chave é substituída por inteiro, como no Next.js.
- `title` aceita um texto ou `{ default, template, absolute }`. O `template` vale para as páginas dentro do layout.
- Quando `generateMetadata` demora mais que a página, o título e as tags são enviados depois dela. Robôs que só leem o `<head>`, como os de redes sociais, esperam e recebem tudo junto. `htmlLimitedBots`, uma expressão regular em `_routes.server.ts`, troca a lista desses robôs. Com `/.*/`, todos esperam.
- Nesses metadados, `redirect()` e `notFound()` funcionam depois que a página já apareceu, com a resposta 200.
- `generateMetadata(props, parent)` recebe em `parent` uma promessa com os metadados dos níveis acima.
- `links` acrescenta outros `<link>`: `[{ rel: 'preconnect', href: 'https://cdn.exemplo.com' }]`. Uma folha de estilo de outro site também precisa da origem em `csp`.
- Endereços relativos usam `site.origin`, no lugar de `metadataBase`. `./` parte do endereço da página.
- `openGraph.title` de um layout vale mais que o `title` da página. Para trocar, defina `openGraph.title` na página.
- `generateViewport({ params })`, em uma página ou layout, devolve os campos de `viewport` junto com `themeColor` e `colorScheme`. O tipo é `PageViewport`.
- `viewport` recebe `width`, `height`, `initialScale`, `minimumScale`, `maximumScale`, `userScalable`, `viewportFit` e `interactiveWidget`. Os campos da página completam os do site, e o padrão é `width=device-width,initial-scale=1`. `themeColor` aceita uma cor ou uma lista de `{ color, media }`.
- `export async function sitemap()` em `_routes.server.ts` acrescenta endereços vindos de dados. O resultado vale por uma hora ou até `revalidatePath('/sitemap.xml')`. Cada item aceita `images`, `alternates` por idioma e `videos`, com os nomes do formato do Google: `title`, `thumbnail_loc`, `description`, `duration` e os demais. Acima de 50 mil endereços, `/sitemap.xml` vira um índice de `/sitemap/1.xml` e seguintes.
- `site.robots` em `_routes.server.ts` acrescenta regras por robô ao `/robots.txt`: `{ rules: [{ userAgent: 'Googlebot', allow: '/', disallow: '/busca', crawlDelay: 5, other: { 'Request-Rate': '10/1m' } }], sitemap, host }`. Os caminhos privados e `site.disallow` entram nas regras de todos os robôs.
- `site.manifest` em `_routes.server.ts` cria `/manifest.webmanifest` e o endereço dele em todas as páginas.
- `robots.txt` e `sitemap.xml` em `public/` tomam o lugar dos gerados.

Para dizer você mesmo o conteúdo inteiro, use arquivos em `src/pages`, como no Next.js:

```ts
// src/pages/_sitemap.server.ts responde em /sitemap.xml
import type { Sitemap } from '@tessurix/runtime'

export const revalidate = 3600
export default async function sitemap(): Promise<Sitemap> {
  return [{ path: '/sobre' }, { url: 'https://blog.example.com/', priority: 0.5 }]
}
```

- `_robots.server.ts` devolve `Robots` e `_manifest.server.ts` devolve `WebManifest`. Os dois só valem na raiz. `_sitemap.server.ts` vale em qualquer pasta: `src/pages/produtos/_sitemap.server.ts` responde em `/produtos/sitemap.xml`.
- Só entra o que a função devolve. As páginas do site e os caminhos privados não são acrescentados.
- `path` é um endereço do site e precisa de `site.origin`. `url` é um endereço completo.
- `export const generateSitemaps = async () => [{ id: 0 }, { id: 1 }]` divide a lista. A função recebe `{ id }`, e os endereços são `/produtos/sitemap/0.xml` e `/produtos/sitemap/1.xml`. Cada um aceita 50 mil endereços.
- A resposta fica pronta no build. `revalidate` a refaz depois de um tempo, e `prerender = false` a faz a cada acesso.

### Imagens e ícones

`_opengraph-image.server.tsx` desenha a imagem das páginas da pasta e das pastas de dentro. O arquivo mais próximo ganha:

```tsx
import { h, ImageResponse, type ServerProps } from '@tessurix/runtime'

export const alt = 'Artigo'
export const size = { width: 1200, height: 630 }

export default async function Imagem({ params }: ServerProps) {
  return new ImageResponse(
    <div style="display:flex;align-items:center;width:100%;height:100%;padding:60px;background:#0f172a;color:white;font-size:72px">
      {String(params.slug)}
    </div>,
    size,
  )
}
```

- Um arquivo pronto usa o mesmo nome: `_opengraph-image.png`, `_twitter-image.jpg`, `_icon.svg`, `_icon.ico` ou `_apple-icon.png`. O texto alternativo vai em `_opengraph-image.alt.txt`. Vários ícones levam um número, como `_icon1.png` e `_icon2.png`. O limite é 8 MB para Open Graph e 5 MB para Twitter.
- A função recebe as propriedades da página. Ela pode devolver uma `ImageResponse`, HTML ou um `<svg>`.
- `_twitter-image.server.tsx`, `_icon.server.tsx` e `_apple-icon.server.tsx` seguem as mesmas regras. Sem `size`, os ícones têm 32 e 180 pixels de lado. Vários ícones também levam um número, como `_icon1.server.tsx`, menos em uma pasta com parâmetro, que usa `generateImageMetadata`. Um ícone dentro de uma pasta com parâmetro, como `[slug]`, é desenhado para cada página.
- `export function openGraphImage(props)` faz o mesmo para uma só página, no arquivo dela.
- `export function generateImageMetadata(props)` devolve `[{ id, alt, size }]` quando há mais de uma imagem. O desenho roda uma vez para cada item e recebe `id`.
- `ImageResponse` também funciona em handlers. Para escrever HTML em um handler, use o nome `route.server.tsx`.
- O CSS vai em `style`: blocos, flexbox, posição, margens, bordas, sombras, gradientes, transformações e texto. `display: grid`, `calc()` e gradientes cônicos interrompem o desenho com uma mensagem.
- Emojis viram desenhos do Twemoji, baixados de `cdn.jsdelivr.net` quando a imagem é feita. `emoji: 'openmoji'`, `'blobmoji'` ou `'noto'` troca o conjunto. `emoji: (codigo) => '/emoji/' + codigo + '.svg'` usa arquivos de `public/`, e `emoji: false` usa a fonte do sistema. Se o desenho não chegar em 5 segundos, a fonte do sistema entra no lugar.
- `debug: true` mostra o contorno de cada caixa.
- `fonts` recebe `[{ name, data, weight, style }]`, em TTF, OTF, WOFF ou WOFF2. As fontes de `public/fonts` já são conhecidas pelo nome da família. Sem nenhuma, o texto usa Inter, que acompanha o pacote só no peso normal.
- Em páginas estáticas o PNG sai no build. Nas demais, sob demanda, com o prazo de `revalidate`. Páginas protegidas não têm imagem.

## Regiões com páginas

`_slot-nome.server.tsx` mostra uma região ao lado de todas as páginas da pasta. Quando ela muda com o endereço, use uma pasta com páginas:

```text
src/pages/painel/index.server.tsx
src/pages/painel/visitas.server.tsx
src/pages/painel/_default.server.tsx
src/pages/painel/_slot-equipe/index.server.tsx
src/pages/painel/_slot-equipe/membro/[id].server.tsx
src/pages/painel/_slot-equipe/_default.server.tsx
```

- Em `/painel/membro/7`, a região mostra `membro/[id]` e o lugar da página mostra `painel/_default.server.tsx`.
- Em `/painel/visitas`, a região não tem página. Ao chegar por um link, ela continua como estava, com o estado dos componentes. Ao abrir o endereço direto, mostra `_slot-equipe/_default.server.tsx`.
- Sem `_default` na região, o build aponta o endereço que ficou sem conteúdo. Uma página da região sem `_default` na pasta não cria um endereço.
- Uma região aceita `_layout`, `_error` e `_loading` em qualquer pasta dela. Devolver `null` a deixa vazia.

O layout da pasta recebe cada região em uma propriedade com o nome dela e escolhe onde ela aparece:

```tsx
import { h, type LayoutProps } from '@tessurix/runtime'

export default function Painel({ children, equipe }: LayoutProps & { equipe: HTMLElement }) {
  return (
    <div class="painel">
      <main>{children}</main>
      <aside>{equipe}</aside>
    </div>
  )
}
```

Coloque cada região uma só vez. A que o layout não usa aparece depois da página, em `<div data-parallel="equipe">`. Com a região no layout, o início da página espera por ela; `_loading` na região envia o restante antes.

Em componentes de um layout, `useSelectedLayoutSegment()` devolve a parte ativa do endereço abaixo dele, e `useSelectedLayoutSegments('equipe')` devolve as partes ativas de uma região. Importe de `@tessurix/runtime`, que devolve sinais, ou de `@tessurix/react/navigation` em componentes React.

## Rotas interceptadas

Um link pode abrir outro endereço dentro da página atual, como uma foto em um modal acima da galeria. Quem abre o endereço direto, ou recarrega, vê a página inteira:

```text
src/pages/foto/[id].server.tsx
src/pages/galeria/_layout.server.tsx
src/pages/galeria/index.server.tsx
src/pages/galeria/_slot-modal/(..)foto/[id].server.tsx
```

- `(.)` procura o endereço no mesmo nível, `(..)` um nível acima, `(..)(..)` dois e `(...)` na raiz. `_slot-modal` e grupos como `(site)` não contam como nível.
- O link precisa estar em uma página da pasta. Vindo de outro lugar, ele abre a página inteira.
- Sem a região, como em `galeria/(..)foto/[id].server.tsx`, o conteúdo entra no lugar da página e o layout continua.
- O endereço, o título de `metadata` e `useParams()` passam a ser os da foto. Voltar fecha, com o estado e a rolagem da galeria, e Avançar abre de novo. Para um botão de fechar, use `history.back()` ou um link para a galeria.
- Várias regiões podem ficar abertas ao mesmo tempo. Ir para outra página fecha todas. No Next.js, é preciso criar uma página vazia na região para isso.
- Uma região que só tem essas pastas dispensa `_default`. `_layout`, `_error` e `_loading` funcionam nelas, mas o conteúdo chega de uma vez, sem mostrar `_loading`.
- O servidor confere o acesso pelo endereço da foto, não pelo da galeria. Só `protectedPaths` vale para os dois. Se o conteúdo é restrito, confira o usuário no próprio arquivo.
- Um site exportado como arquivos não tem servidor, então o link abre a página inteira.

`export const interceptFrom = '/galeria'` na página de destino é um caminho mais curto: ela abre em um `<dialog>` pronto, sem outro arquivo.

## Sass

Instale o compilador com `pnpm add -D sass`. `src/style.scss` entra depois de `src/style.css`, e `*.module.scss` funciona como CSS Modules. As opções ficam no `package.json`:

```json
{ "tessurix": { "sass": { "loadPaths": ["src/estilos"], "additionalData": "$cor: #123456;" } } }
```

`files` lista outras folhas globais no lugar de `src/style.scss`. `implementation` aceita `sass-embedded`. As demais opções vão para o compilador.

## Outros arquivos como módulos

Um SVG vira componente com `?component` no nome:

```tsx
import Marca from './marca.svg?component'

<Marca class="logo" title="Tessurix" />
```

- Em componentes React, use `?react`. `&icon` no fim troca as medidas por `1em`, o tamanho do texto em volta.
- `title` escreve o nome do desenho para leitores de tela. As demais propriedades vão para o `<svg>`.
- Sem `?`, o nome traz a imagem para `<Image>`, como as outras.
- Os `id` recebem um prefixo, para dois desenhos não se misturarem. As classes de um `<style>` vão para cada elemento. Um `<style>` com outros seletores, ou um `<script>`, para o build com uma explicação.

Os demais formatos passam por loaders do webpack, instalados no projeto:

```json
{
  "tessurix": {
    "loaders": {
      "*.yaml": ["yaml-loader"],
      "*.md": { "loaders": ["html-loader", "markdown-loader"], "as": "*.js" },
      "*.frase": { "loaders": [{ "loader": "./loaders/frase.cjs", "options": { "idioma": "pt" } }], "as": "*.json" }
    }
  }
}
```

- As regras têm a forma de `turbopack.rules`, do Next.js. A lista roda do último para o primeiro.
- `as` diz o que sai do último loader: `*.js`, `*.jsx`, `*.ts`, `*.tsx`, `*.json` ou `*.txt`. No lugar dele, `type` aceita `ecmascript`, `typescript`, `json`, `text`, `raw`, `bytes` e, sem loaders, `asset`, que publica o arquivo e entrega o endereço.
- `condition` escolhe os arquivos: `browser`, `node`, `foreign` (de um pacote), `development` e `production`, ou `{ "path": … }`, `{ "content": … }` e `{ "query": … }`. `all`, `any` e `not` combinam condições. Uma expressão regular vai entre barras: `"/^src\\/dados/"`.
- Uma regra que cobre `.ts` ou `.tsx` recebe o código como você o escreveu.
- Em desenvolvimento, a página muda quando o arquivo, o loader ou o que ele leu com `addDependency()` muda.
- `emitFile()`, `loadModule()` e `importModule()` não existem aqui, e o resultado não pode ser CSS. Para estilos, use Sass ou CSS.
- O tipo do módulo é `any` até você o declarar em um `.d.ts` de `src`.

Para um import só, escreva a regra nele. As palavras são as do Turbopack:

```ts
import termos from './termos.txt' with { type: 'text' }
import dados from './dados.csv' with { turbopackLoader: './loaders/csv.cjs', turbopackLoaderOptions: '{"separador":";"}', turbopackAs: '*.js' }
```

`type: 'bytes'` entrega um `Uint8Array`. `turbopackModuleType` equivale a `type`.

## Vários arquivos de uma vez

`import.meta.glob` importa os arquivos de um padrão, no servidor e no navegador:

```tsx
const textos = import.meta.glob<{ default: () => HTMLElement; metadata: { title: string } }>('/content/*.mdx')
const fichas = import.meta.glob<Ficha>(['./fichas/*.json', '!**/rascunho-*'], { eager: true, import: 'default' })

const { default: Texto } = await textos['/content/ola.mdx']!()
```

- `./` e `../` partem do arquivo, e `/` da raiz do projeto. As chaves têm a forma do padrão, em ordem. `!` tira arquivos da lista.
- Sem `eager`, cada valor é uma função que carrega o arquivo quando é chamada. Com `eager: true`, tudo já vem pronto.
- `import` escolhe um nome do módulo. `query: '?raw'` traz o texto do arquivo, e outras consultas chegam às regras de `tessurix.loaders`. `base` troca a pasta de onde partem os padrões e as chaves. `caseSensitive: false` ignora maiúsculas.
- O padrão e as opções são lidos no build, então precisam estar escritos no lugar.
- O próprio arquivo, os `.d.ts` e as pastas `node_modules` e `.tessurix` ficam de fora. Em desenvolvimento, um arquivo novo entra sozinho, também fora de `src`.
- `tessurix.globRoot` no `package.json` dá outra pasta a `/`, como `"src"`.

## O ambiente do build

`import.meta.env` tem `DEV`, `PROD`, `MODE`, `BASE_URL` e `SSR`, com os valores fixos de cada build. O que está dentro de `if (import.meta.env.DEV)` não vai para a produção. `BASE_URL` é o `basePath` com uma barra no fim. As suas variáveis continuam em `process.env.PUBLIC_NOME`.

## Imports que o build não acompanha

```ts
const plugin = await import(/* turbopackIgnore: true */ endereco)
const extra = await import(/* turbopackOptional: true */ 'pacote-opcional')
```

O primeiro fica como está, e é resolvido quando o código roda. `webpackIgnore` faz o mesmo. O segundo não para o build se o módulo não existir: a chamada falha com `MODULE_NOT_FOUND`. Valem também em `require()`, e `turbopackIgnore` em `new URL()` e `new Worker()`.

## PostCSS, Babel e navegadores

O build lê estes arquivos na raiz do projeto. Instale os plugins que eles usam: o Tessurix não traz nenhum.

| Arquivo | O que faz |
| --- | --- |
| `postcss.config.*`, `.postcssrc*` ou `postcss` no `package.json` | Os plugins mudam `src/style.css`, o Sass e os CSS Modules. Os que estão antes de `@tailwindcss/postcss` na lista rodam antes do Tailwind, e os outros, depois |
| `babel.config.*`, `.babelrc*` ou `babel` no `package.json` | Os plugins mudam cada arquivo de `src/`, também em `tessurix test`. `next/babel` e os presets `env`, `react` e `typescript` não são usados, porque o build já faz o trabalho deles |
| `browserslist` no `package.json` ou `.browserslistrc` | Os navegadores para os quais o build escreve o JavaScript e o CSS |

```json
{ "browserslist": ["chrome >= 100", "safari >= 15.4"] }
```

- `tailwindcss`, `@tailwindcss/postcss` e `postcss-import` na lista não precisam de pacote: o build já faz o trabalho deles.
- Sem `browserslist`, o build escreve para Chrome 111, Edge 111, Firefox 111 e Safari 16.4. As páginas funcionam a partir de Chrome 89, Edge 89, Firefox 89 e Safari 15. Se o projeto pede um navegador mais antigo, o build avisa e usa esses números.
- Consultas como `> 0.5%` ou `last 2 versions` precisam do pacote `browserslist`. Nomes com versão, como no exemplo, não precisam.
- O Babel roda em cada arquivo e deixa o build mais lento.

`moduleSuffixes`, no `tsconfig.json`, escolhe o arquivo pelo fim do nome. Com `[".web", ""]`, `./botao.js` usa `botao.web.tsx`, se ele existir. É o lugar de `turbopack.resolveExtensions`.

## Caminhos curtos

`paths` no `tsconfig.json` dá nomes às pastas. Projetos novos já trazem `@/` para `src`:

```tsx
import { formatarPreco } from '@/lib/preco'
import foto from '@/imagens/foto.png'
```

Vale em páginas, ilhas, estilos, imagens e testes. `baseUrl` também funciona.

## Opções do compilador

`tessurix.compiler`, no `package.json`, muda o código durante o build. As opções têm os nomes de `compiler` no Next.js:

```json
{
  "tessurix": {
    "compiler": {
      "define": { "VERSAO": "1.2.3", "process.env.LOJA": { "env": "LOJA_DO_BUILD", "default": "Centro" } },
      "removeConsole": { "exclude": ["error"] },
      "styledComponents": true
    }
  }
}
```

| Opção | Efeito |
|---|---|
| `define`, `defineServer` | Troca um nome por um valor. `defineServer` vale só no servidor. `{ "env", "default" }` lê uma variável durante o build |
| `removeConsole` | Tira as chamadas de `console`. `exclude` mantém algumas, e `production: true` deixa todas em desenvolvimento |
| `reactRemoveProperties` | Tira `data-test*` dos elementos, ou os nomes de `properties` |
| `styledComponents` | Classes iguais no servidor e no navegador, com nomes legíveis em desenvolvimento, e a propriedade `css` |
| `emotion` | Nomes legíveis e um componente usado como seletor de outro |
| `relay` | `` graphql`…` `` usa os arquivos que o `relay-compiler` escreveu em `artifactDirectory` |

O que está em `define` vai para o código do navegador: não ponha segredos. `experimentalDecorators` e `emitDecoratorMetadata` do `tsconfig.json` também valem.

## Imagens

- `import foto from './foto.png'` traz `{ src, width, height }`, e `<Image src={foto} alt="…" />` dispensa as medidas. Com só `width` ou só `height`, a outra segue a proporção. Vale em páginas e em ilhas, para png, jpg, webp, avif, gif, svg, ico e bmp. O arquivo pode ficar em qualquer pasta de `src`, e o navegador o guarda por um ano, porque o endereço leva o hash do conteúdo. O tipo é `StaticImage`.
- `fill` ocupa o elemento pai, que precisa de uma posição, como `relative`, e dispensa `width` e `height`. `fit="contain"` mostra a imagem inteira.
- `placeholder="blur"` mostra uma cópia pequena das imagens de `public/` até a original chegar.
- `images.formats: ['image/avif', 'image/webp']` em `_routes.server.ts` acrescenta AVIF, enviado só a quem aceita. O build fica mais lento, e por isso o padrão é WebP.
- `quality` usa o valor mais próximo de `images.qualities`. O padrão é `[75]`. Em imagens de `public/`, exporte `images.qualities`: o build grava cada tamanho em cada qualidade da lista, então uma lista longa deixa o build maior. Sem a lista, `quality` não altera essas imagens.
- `images.widths: [320, 640, 1280]` troca as larguras geradas para imagens de `public/` e remotas.
- `unoptimized` envia o arquivo original. `export const images = { unoptimized: true }` faz isso no site inteiro.
- `blurDataURL` ou `placeholder="data:image/…"` usa uma prévia sua. A origem `data:` precisa estar em `csp['img-src']`.
- `getImageProps()` devolve os atributos em `props`, para usar em `<picture>` ou em um elemento próprio. Os outros atributos de `<img>`, como `decoding`, `id` e `title`, também são aceitos em `Image`.
- `loader` escreve o endereço de cada largura em um serviço próprio: `<Image loader={({ src, width, quality }) => …} />`. A origem precisa estar em `csp['img-src']`.

## Scripts por etapa

`<Script src="…" strategy="lazyOnload" />` carrega depois da página e das imagens, inclusive em navegações, sem recarregar o documento. `afterInteractive` não bloqueia a página, e `beforeInteractive` fica onde foi escrito e sempre roda antes de a página ficar interativa. Em componentes do navegador, `await loadScript('https://…')` carrega o arquivo uma única vez e espera ele rodar. As origens precisam estar em `csp['script-src']`.

### Google e YouTube

`GoogleAnalytics`, `GoogleTagManager`, `GoogleMapsEmbed` e `YouTubeEmbed` têm as mesmas opções de `@next/third-parties/google`, sem outro pacote:

```tsx
import { GoogleAnalytics, h, type LayoutProps, YouTubeEmbed } from '@tessurix/runtime'

export default function Layout({ children }: LayoutProps) {
  return <div>{children}<GoogleAnalytics gaId="G-XYZ" /></div>
}
```

- As tags carregam depois da página e das imagens, sem script embutido e sem `nonce`. No navegador, envie eventos com `sendGAEvent('event', 'comprou', { value: 10 })` ou `sendGTMEvent({ event: 'comprou' })`.
- O player do YouTube só carrega com o clique. Sem JavaScript, o link abre o vídeo.
- `GoogleAnalytics` e `GoogleTagManager` ficam em páginas e layouts `.server.tsx`. Em React, os outros vêm de `@tessurix/react/google`.
- Tags de terceiros criadas dentro do Tag Manager podem pedir outras origens ou script embutido, que a CSP bloqueia até você liberar.

Libere só o que usar em `_routes.server.ts`:

```ts
export const csp = {
  // Analytics e Tag Manager
  'script-src': ['https://www.googletagmanager.com'],
  'connect-src': ['https://www.googletagmanager.com', 'https://*.google-analytics.com', 'https://*.google.com'],
  // i.ytimg.com é a capa dos vídeos
  'img-src': ['https://www.googletagmanager.com', 'https://*.google-analytics.com', 'https://i.ytimg.com'],
  // Mapa e vídeo
  'frame-src': ['https://www.google.com', 'https://www.youtube-nocookie.com'],
}
```

## Navegação

`usePathname()`, `useSearchParams()`, `useParams()`, `useSelectedLayoutSegment()` e `useSelectedLayoutSegments()` devolvem sinais que seguem o endereço:

```tsx
import { h, usePathname } from '@tessurix/runtime'

export default function Menu() {
  const caminho = usePathname()
  return <a href="/produtos" class={caminho.bind((c) => (c === '/produtos' ? 'ativo' : ''))}>Produtos</a>
}
```

Chame-os no corpo do componente. Em um `.client.tsx` dentro do layout, o menu muda a cada navegação e mantém seu estado. O servidor já envia o valor certo. Uma página guardada não conhece a consulta: ela chega vazia e muda quando o componente inicia. Em componentes do servidor o valor é o do momento da resposta. No lugar de `useRouter()`, use `navigate()`.

- `_template.server.tsx` funciona como um layout, mas começa de novo a cada endereço.
- O link que está sendo aberto recebe `data-pending`. Use `a[data-pending]` no CSS para mostrar o andamento.
- `export const viewTransitions = true` em `_routes.server.ts` anima a troca de página nos navegadores compatíveis. Personalize com `::view-transition-old` e `::view-transition-new`. Quem prefere menos movimento não vê a animação.
- `replace` em `Link` troca o endereço atual no histórico. `transitionTypes={['avancar']}` dá nomes à transição, usados no CSS com `:active-view-transition-type(avancar)`.
- `onNavigate` em `Link` roda antes de uma navegação sem recarregar, em componentes do navegador. `event.detail.url` é o destino, e `event.preventDefault()` cancela. Não roda em uma nova aba.
- `prefetch('/caminho')` prepara uma página antes do clique. Com `{ full: true }`, traz também os dados do visitante.
- `export const staleTimes = { dynamic: 30, static: 300 }` em `_routes.server.ts` guarda no navegador as páginas visitadas ou preparadas, por esse tempo em segundos. Sem essa opção cada visita consulta o servidor. Enviar um formulário ou uma ação descarta tudo o que foi guardado.
- `export const generateEtags = false` em `_routes.server.ts` tira o `ETag` das páginas. Com ele, que é o padrão, uma página igual para todos volta com 304 quando não mudou. Páginas com dados do visitante nunca ficam no navegador.
- `export const crossOrigin = 'anonymous'` põe `crossorigin` em todos os `<script>`. Também aceita `'use-credentials'`.
- `export const skipTrailingSlashRedirect = true` responde `/pagina` e `/pagina/` sem redirecionar.
- `/pagina/` redireciona com 308 para `/pagina`. Com `export const trailingSlash = true` em `_routes.server.ts` é o contrário: links, redirecionamentos, sitemap e canonical terminam com barra. Continue escrevendo os endereços sem ela, e `path` também chega sem ela. Arquivos, `/api/` e `.well-known` não mudam. `--export` grava `pagina/index.html`.

### Sem conexão

Quando a rede cai, a página aberta continua na tela. A navegação ou o formulário que estava em andamento espera e segue quando a conexão volta, sem perder o que foi digitado. `useOffline()` devolve um sinal, e `<html>` recebe `data-offline` para o CSS. Para abrir ou recarregar o site sem rede, use um service worker.

### Aplicativo instalável

`site.manifest` permite instalar o site. O service worker fica em `src/pages/_service-worker.ts`:

```ts
/// <reference lib="webworker" />
declare const self: ServiceWorkerGlobalScope & { __SW_MANIFEST: { url: string; revision: string | null }[] }

const arquivos = self.__SW_MANIFEST
const nome = 'site-' + arquivos.at(-1)?.revision

self.addEventListener('install', (event) => {
  event.waitUntil(caches.open(nome).then((cache) => cache.addAll(arquivos.map(({ url }) => url))))
})
self.addEventListener('fetch', (event) => {
  if (event.request.mode === 'navigate')
    event.respondWith(fetch(event.request).catch(async () => (await caches.match('/sem-rede')) ?? Response.error()))
})
export {}
```

```ts
// src/pages/_routes.server.ts
export const serviceWorker = { precache: ['/sem-rede'] }
```

- O build publica o arquivo em `/sw.js`, e o navegador o registra depois que a página carrega. Com `register: false`, o registro é seu.
- O arquivo pode importar módulos do projeto e pacotes, como `serwist` e os do Workbox. `self.__WB_MANIFEST` é a mesma lista.
- `self.__SW_MANIFEST` tem o código do navegador, o CSS, os arquivos de `public/` com até 2 MB e as páginas de `precache`. `revision` muda quando o conteúdo muda.
- `/sem-rede` é uma página sua, igual para todos.
- Em desenvolvimento ele é compilado, mas não é registrado: um arquivo guardado esconderia as suas edições.
- Quem prefere um arquivo pronto pode deixá-lo em `public/sw.js` e registrá-lo em `_instrumentation.client.ts`.

Notificações usam `pushManager` do navegador e um handler que guarda a inscrição. O envio precisa de um pacote como `web-push`.

## CSS Modules

`import estilos from './cartao.module.css'` devolve os nomes das classes. Todos os módulos entram em `/style.css`. `@apply` do Tailwind não funciona neles.

Em `url()`, nos módulos e em `src/style.css`, `/fundo.png` aponta para `public/` e `./fundo.png` para um arquivo ao lado. O build publica o arquivo em `/_media/` com o conteúdo no nome. O mesmo vale para fontes e imagens de um pacote importado com `@import 'pacote/style.css'`.

## Estilo dentro do componente

`<style jsx>` vale só para os elementos do componente em que está. Ele fica direto dentro do primeiro elemento:

```tsx
import { h, signal } from '@tessurix/runtime'

export default function Luz() {
  const cor = signal('gold')
  return (
    <div>
      <p>Luz</p>
      <button onClick={() => cor.set('tomato')}>Trocar</button>
      <style jsx>{`
        p { color: ${cor.get()} }
        button:hover { text-decoration: underline }
      `}</style>
    </div>
  )
}
```

- O build tira o texto do componente e o põe em `/style.css`. O navegador não recebe um programa de estilos, e a CSP não muda.
- Um valor que muda vira uma variável de CSS. Ele pode ficar no valor de uma propriedade, ou escolher entre textos fixos, como `${aberta ? 'opacity: 1' : ''}`. Em um seletor ou em `@media`, use uma constante: o build avisa.
- `<style jsx global>` vale na página toda enquanto o componente está nela. `:global(.nome)` solta um pedaço do seletor.
- `css` guarda o texto em outro arquivo, `css.global` guarda um global, e `css.resolve` devolve `{ className, styles }` para passar a outro componente.
- Em componentes React é igual, com os nomes do `styled-jsx`.

## Dados que não podem ir ao navegador

`taintObjectReference(mensagem, objeto)` e `taintUniqueValue(mensagem, dono, valor)` fazem a página falhar se o objeto ou o texto for passado a um componente do navegador. `process.env` é sempre recusado. A proteção cobre o próprio objeto e o valor inteiro: uma cópia ou um pedaço dele passa. Escolha os campos enviados e use estas funções como segunda barreira.

## Outras opções do servidor

Exporte em `src/pages/_routes.server.ts`:

| Opção | Efeito |
|---|---|
| `allowedOrigins = ['https://proxy.exemplo.com']` | Aceita formulários, ações e handlers enviados por outra origem sua. `https://*.exemplo.com` aceita subdomínios |
| `cacheMaxMemorySize = 50_000_000` | Limite, em bytes, dos dados guardados em memória. `0` não guarda |
| `expireTime = 86400` | Por quantos segundos uma CDN pode usar uma página antiga enquanto busca a nova. Desconta o tempo de `cdn` |
| `browserSourceMaps = true` | Publica os mapas do código do navegador. Quem visita o site consegue ler o código original |

## Imagens remotas

```ts
export const images = { remote: ['https://cdn.exemplo.com/fotos/'], maxBytes: 5_000_000, maxAge: 86400 }
```

`Image` com um endereço dessa lista recebe versões em WebP de 320 a 1920 pixels. O servidor recusa outros endereços, SVG, arquivos acima de `maxBytes` (padrão de 10 MiB) e imagens acima de 40 megapixels.

- Um endereço sem `*` vale para tudo o que começa com ele. `https://**.exemplo.com/fotos/**` usa `**` para qualquer quantidade de partes, e `*` para uma só. Um `?v=1` no fim exige essa busca.
- `local: ['/api/foto/**']` redimensiona imagens feitas por um handler do próprio site. O servidor as pede sem os cookies do visitante.
- `maxAge` é o tempo mínimo em cache. Se a origem informar mais em `Cache-Control`, vale o dela. Depois do prazo, o visitante recebe a versão antiga enquanto a nova é feita.
- `sharp` ajusta quem redimensiona: `concurrency` (tarefas por imagem), `maxPixels` (padrão de 40 milhões), `timeout` em segundos (padrão 7), `cache: false` para gastar menos memória e `sequentialRead`.
- `maxRedirects` (padrão 3) limita os redirecionamentos da origem. Nenhum pode levar a um endereço da rede interna.
- `allowLocalIP: true` permite origens da rede interna, como um servidor de arquivos ao lado. `localhost` ou um IP escrito em `remote` já é aceito.
- `allowSVG: true` entrega SVG da origem como está, sem deixar que ele rode scripts. Sem isso, `Image` aponta direto para a origem.
- As versões ficam em memória, com limite de 64 MiB por processo, e em `.tessurix/resized`, com limite de `maxDiskBytes` (padrão de 512 MiB; `0` desliga). `TESSURIX_IMAGES_DIR` escolhe outra pasta. No pacote de `--standalone`, defina essa variável para guardar em disco.

Para usar um serviço de imagens no site inteiro, exporte a função em `src/image-loader.ts`:

```ts
import type { ImageLoader } from '@tessurix/runtime'

const loader: ImageLoader = ({ src, width, quality }) => `https://imagens.exemplo.com${src}?w=${width}&q=${quality ?? 75}`
export default loader
```

## Textos em MDX

```bash
pnpm add -D @mdx-js/mdx
```

Um arquivo `.mdx` em `src/pages` é uma página do servidor, gerada no build. Ele aceita `export const metadata`, layouts, componentes e `props`, com `params` e `path`:

```mdx
import Contador from './contador.client.js'

export const metadata = { title: 'Guia' }

# Guia

Texto **forte**.

<Contador inicio={3} />
```

- Fora de `src/pages`, importe o texto como componente: `import Aviso from '../textos/aviso.mdx'`. Também funciona por nome: ``await import(`../../textos/${nome}.mdx`)``.
- `src/mdx-components.tsx`, opcional, troca os elementos de todos os textos com `export function useMDXComponents()`. Em um só lugar, use `<Aviso components={{ h1: Titulo }} />`.
- Dentro de um componente React, o arquivo se chama `aviso.react.mdx`. Ele aceita componentes React com estado, e `src/mdx-components.react.tsx` troca os elementos dele. Um `.react.mdx` nunca é uma página: a página o importa.
- Plugins vão no `package.json`: `"tessurix": { "mdx": { "remarkPlugins": ["remark-gfm"], "rehypePlugins": [["rehype-slug", {}]] } }`.
- Arquivos `.md` podem ser importados. Com `"mdx": { "md": true }`, também viram páginas.
- Para ler dados da requisição, escreva `export const prerender = false`.

### Textos que vêm de um banco ou de outro site

```tsx
import { h } from '@tessurix/runtime'
import { compileMDX } from '@tessurix/runtime/mdx'
import Contador from './contador.client.js'

export default async function Post() {
  const { content, frontmatter } = await compileMDX<{ titulo: string }>({
    source: await buscarTexto(),
    components: { Contador },
    options: { parseFrontmatter: true },
  })
  return <article><h1>{frontmatter.titulo}</h1>{content}</article>
}
```

- `<MDXRemote source={texto} components={{ Contador }} />` faz o mesmo quando você não precisa do `frontmatter`. Os dois só funcionam no servidor, e as ilhas continuam vivas no navegador.
- `parseFrontmatter` lê os valores entre duas linhas `---` e usa o pacote `yaml`: `pnpm add -D yaml`.
- Expressões como `{nome}` são retiradas do texto. Com `blockJS: false` elas rodam **no servidor**, com os valores de `scope`. `blockDangerousJS`, ligado por padrão, recusa os caminhos mais comuns para sair do texto, mas não isola o código: use `blockJS: false` só com textos de quem você confia.
- `import` e `export` no texto são ignorados.

### Textos preparados por outro programa

Programas como `velite` e `graphql-codegen` escrevem arquivos do projeto. Liste-os no `package.json`:

```json
{
  "tessurix": {
    "generate": [
      "graphql-codegen",
      { "run": "velite build --config src/velite.config.ts --clean", "watch": "velite build --config src/velite.config.ts --watch" }
    ]
  }
}
```

- Cada comando roda, em ordem, antes de `tessurix build`, `dev`, `test` e `analyze`. Se um falhar, o build para.
- `watch`, opcional, continua ligado durante o `tessurix dev` e termina com ele.
- O primeiro nome é um comando de um pacote do seu `package.json`, ou `node arquivo.mjs`. Não há shell: `&&` e `|` não funcionam.
- Escreva os arquivos dentro de `src/`, ponha a pasta no `.gitignore` e importe-os pelo caminho: `import { posts } from '../.velite/index.js'`.
- O MDX compilado pelo `velite` usa `import * as runtime from '@tessurix/runtime/jsx-runtime'` no lugar de `react/jsx-runtime`. As ilhas dentro do texto funcionam.

## Fontes

```ts
import { googleFont, localFont } from '@tessurix/runtime'

export const site = {
  fonts: [
    googleFont({ family: 'Inter', weight: '100..900', variable: '--fonte-texto' }),
    localFont({
      family: 'Titulo',
      src: [{ path: '/fonts/titulo.woff2' }, { path: '/fonts/titulo-negrito.woff2', weight: 700 }],
    }),
  ],
}
```

O build baixa as fontes do Google e o site as entrega: o navegador do visitante não fala com o Google. A primeira carga traz só os `subsets` pedidos, por padrão `latin`; as outras partes chegam quando o texto precisa. Fontes variáveis usam uma faixa em `weight`, e as demais, um número ou uma lista.

`fallback: ['Arial', 'system-ui']` escolhe as fontes de reserva, e `declarations: { 'ascent-override': '90%' }` acrescenta descritores ao `@font-face` de uma fonte local.

Cada família ganha uma reserva com as mesmas medidas, chamada `Inter Fallback`, para o texto não se mover quando a fonte chega. A `variable` já inclui as duas: use `font-family: var(--fonte-texto), sans-serif`. Sem ela, escreva `font-family: 'Inter', 'Inter Fallback', sans-serif`. Em fontes com serifa, informe `fallback: 'Times New Roman'`.

Os arquivos baixados ficam em `.tessurix-releases/fonts`, ou na pasta de `distDir`. Se a rede exigir proxy, defina `NODE_USE_ENV_PROXY=1`. `TESSURIX_GOOGLE_FONTS` troca o endereço por um espelho.

## Endereços conferidos

`export const typedRoutes = true` em `_routes.server.ts` grava `src/tessurix-routes.d.ts` com os endereços do projeto. `Link`, `navigate()` e `redirect()` passam a recusar um caminho que não existe, no editor e no build. Endereços externos, `#parte` e `?busca` continuam livres. Para um texto montado em tempo de execução, use `endereco as Route`. O `<a>` comum não é conferido. Cada parte é comparada: com `/item/[id]`, `/item/7/fotos` é recusado.

## Aplicativo dentro de um endereço

```ts
export const basePath = '/loja'
```

Com `basePath` em `_routes.server.ts`, o aplicativo responde só em `/loja`. Continue escrevendo os endereços sem o prefixo: `Link`, `<a>`, `Image`, `navigate()`, `redirect()`, regras, sitemap e metadados o recebem sozinhos, e `path` e `usePathname()` chegam sem ele. `url()` em `src/style.css` também. Um caso fica com você: em `fetch()` use `basePath + '/api/…'`, importado de `@tessurix/runtime`. Em componentes React, use `Link` e `Image`: um `<a>` comum não recebe o prefixo. `/_tessurix/live` e `/_tessurix/ready` também respondem na raiz, para a verificação do servidor. A troca exige novo build.

## Várias aplicações no mesmo domínio

Cada aplicação cuida de uma parte do site e tem o próprio build. A aplicação que fica em `/blog` usa `basePath` e aceita formulários enviados pelo domínio do site:

```ts
// blog/src/pages/_routes.server.ts
export const basePath = '/blog'
export const allowedOrigins = ['https://loja.exemplo.com']
```

A principal entrega a ela esses endereços:

```ts
// loja/src/pages/_routes.server.ts
import type { Rewrites } from '@tessurix/runtime'

export const rewrites: Rewrites = [
  { source: '/blog/:path*', destination: process.env.BLOG + '/blog/:path*' },
]
```

Dentro de uma aplicação, a navegação não recarrega o documento. De uma para a outra, recarrega. Para sair de `/blog`, escreva o endereço completo, como `https://loja.exemplo.com/`, porque os outros recebem o prefixo.

## Vários domínios na mesma aplicação

O middleware escolhe a pasta pelo domínio, e o endereço que o visitante vê não muda:

```ts
// src/pages/_middleware.server.ts
import type { MiddlewareContext } from '@tessurix/runtime'

export default function middleware(request: Request, { rewrite }: MiddlewareContext) {
  const loja = /^([\w-]+)\.exemplo\.com$/.exec(request.headers.get('host') ?? '')?.[1]
  const { pathname, search } = new URL(request.url)
  if (loja && loja !== 'www') rewrite('/lojas/' + loja + pathname.replace(/\/$/, '') + search)
}
```

As páginas ficam em `src/pages/lojas/[loja]/` e recebem `params.loja`. `generateStaticParams` e `revalidate` guardam cada loja separada. Para formulários e ações, use `allowedOrigins = ['https://*.exemplo.com']`. Confira a loja em `authorize`, porque `/lojas/ana` também abre pelo endereço direto.

## Arquivos em uma CDN

```ts
export const assetPrefix = 'https://cdn.exemplo.com'
```

Com `assetPrefix` em `_routes.server.ts`, os scripts, as fontes geradas e o CSS passam a vir desse endereço. Configure a CDN para buscar no aplicativo o que ela não tiver, mantendo o caminho. Os endereços mudam com o conteúdo, então ela pode guardar tudo por um ano. A origem entra sozinha na CSP. Arquivos de `public/` e imagens continuam no aplicativo, e `tessurix dev` ignora a opção.

## Parte estática descoberta no build

Com `cacheComponents`, o build separa em cada página o que é igual para todos do que depende da requisição. O servidor envia a primeira parte na hora, e cada região chega quando fica pronta.

```ts
// src/pages/_routes.server.ts
export const cacheComponents = true
```

```tsx
import { h, cache, cookies, Defer } from '@tessurix/runtime'

const Produtos = cache(async () => <Lista itens={await db.produtos()} />, { key: 'produtos', life: 'hours', tags: ['produtos'] })

export default function Loja() {
  return (
    <main>
      <h1>Loja</h1>
      <Produtos />
      <Defer fallback={<p>Carregando a conta</p>}>{() => <Conta nome={cookies().get('nome')} />}</Defer>
    </main>
  )
}
```

O título, os produtos e o texto de espera ficam prontos no build. `Conta` roda em cada acesso. Não é preciso exportar `prerender` nem `staticShell`.

**O que fica fora da parte estática:** `cookies()`, `headers()`, `connection()`, `after()`, `user`, `query`, `locals`, `useSearchParams()`, `fetch` sem cache, `cache()` que vale menos de cinco minutos e toda leitura de banco ou arquivo sem `cache()`. Um valor que muda a cada vez, como `Date.now()` ou `Math.random()`, também fica fora. Para um banco que responde sem promessas, chame `await io()` antes da leitura.

Coloque essas leituras em um `Defer`, ou use `_loading.server.tsx`. Um `Defer` que não depende da requisição entra na parte estática, sem mostrar o texto de espera. Se a leitura ficar fora de um `Defer`, a página continua funcionando, inteira em cada acesso, e o build mostra o motivo:

```
[tessurix] /conta não tem parte estática: cookies() fora de <Defer>
```

- Uma propriedade lida na assinatura conta como leitura. Troque `({ user }) =>` por `(props) =>` e leia `props.user` dentro do `Defer`. `query`, `locals` e `cookies` só contam quando são usados.
- Em `[id]`, `generateStaticParams` escolhe os endereços preparados no build. Os outros são preparados depois da primeira visita.
- `revalidateTag`, `revalidatePath` e o prazo de `cache()` renovam a parte estática.
- O código fora dos `Defer` roda de novo quando a página tem regiões, para chegar até elas. Mantenha-o sem efeitos.
- Nos layouts, cada `Defer` é atualizado sozinho na navegação. O resto do layout continua na tela, com o estado dos componentes.
- Se a parte estática mudar sem que uma tag avise, o navegador pede a página de novo, completa.
- Sem JavaScript, o visitante vê a parte estática e os textos de espera.
- `prerender`, `revalidate`, `cdn`, `stream`, `identity` e `staticShell` continuam valendo na página que os exporta.
- Metadados que leem a requisição, ou dados sem `cache()`, chegam depois da parte estática. Um `nonce` lido no layout deixa a página inteira dinâmica.

## Páginas prontas antes do clique

Com `cacheComponents`, um link traz a parte estática da página quando o visitante aponta para ele. No clique, ela aparece na hora. O servidor confirma que a versão é a atual e envia só as regiões que faltam. Se a versão mudou, a nova toma o lugar.

Para preparar todos os links que estão na tela:

```ts
// src/pages/_routes.server.ts
export const cacheComponents = true
export const partialPrefetching = true
```

| `prefetch` em `Link` | O que faz |
| --- | --- |
| `auto`, o padrão | `intent`, ou `visible` com `partialPrefetching` |
| `intent` | Prepara quando o visitante aponta para o link |
| `visible` | Prepara quando o link aparece na tela |
| `full` | Como `visible`, e traz também as regiões com `privateCache()` |
| `navigation` | Como `full`, e traz também o que espera por `navigation()` |
| `none` | Não prepara |

Uma página sem parte estática só é preparada com `full`. Nesse caso ela vem inteira e vale por 5 minutos.

`prefetch('/pagina', { kind, onInvalidate })` faz o mesmo no código do navegador, com `kind` igual a `'shell'`, `'full'` ou `'navigation'`. `onInvalidate` roda uma vez, quando o que chegou envelhece e vale preparar de novo.

Use `navigation()` para deixar uma região cara fora do `full`:

```tsx
<Defer fallback={<p>Carregando…</p>}>
  {async () => {
    await navigation()
    return <Comentarios itens={await buscarComentarios()} />
  }}
</Defer>
```

Cada página ou layout pode exportar:

- `prefetch = 'force-disabled'`: nenhum link prepara a página.
- `ensureStatic = 'navigation'`: o build falha se alguma parte depender da requisição. `'prefetch'` limita `full` à parte estática. `false` proíbe os dois.
- `instant = false`: o build e o indicador de desenvolvimento não avisam que a página não tem parte estática.

Nada é preparado em desenvolvimento, sem conexão ou com economia de dados.

## Páginas que mantêm o estado

Com `cacheComponents`, as três últimas páginas continuam vivas depois que o visitante sai delas.

- **Voltar e avançar** mostram a página como estava: componentes, campos, `<details>`, vídeos e rolagem. Nada é pedido ao servidor.
- **Um link** para a mesma página busca os dados de novo e mantém o estado. Um componente continua quando recebe as mesmas propriedades.
- Depois de uma ação ou de um formulário, os dados são buscados de novo também ao voltar.
- Na saída, cada `effect()` é limpo. Na volta, ele roda de novo. O mesmo vale para `useEffect` e `useLayoutEffect` em React 19.2 ou mais novo.

Para um componente começar do zero na volta, limpe o estado na saída:

```tsx
const aberto = signal(false)
effect(() => () => aberto.set(false))
```

Em React, use a limpeza de `useLayoutEffect`, ou `key={useRouter().bfcacheId}`: ele muda a cada visita por link e fica igual ao voltar.

A página que saiu não fica no documento. Seletores, `id` e CSS dela não afetam a página atual. Um `<iframe>` recarrega na volta.

O estado também sobrevive à troca de usuário. Ao sair da conta, abra o endereço com `location.href`, que recarrega a página.

## Dados de um só visitante

`remember()` evita repetir uma leitura enquanto uma página é montada. O layout, `metadata` e os componentes recebem o mesmo resultado para os mesmos argumentos, e nada fica guardado para outro visitante:

```ts
import { remember } from '@tessurix/runtime'

export const usuario = remember(async (id: string) => banco.usuario(id))
```

Os argumentos são comparados como em `===`: um objeto novo é outro argumento. Fora de uma página, como em uma ação, a função roda sempre.

`privateCache()` lê dados que dependem do visitante. A função pode usar `cookies()` e `headers()`, roda uma vez por requisição para cada grupo de argumentos e nunca fica guardada no servidor.

```tsx
import { h, cookies, Defer, privateCache } from '@tessurix/runtime'

const sugestoes = privateCache(async (produto: string) => db.sugestoes(produto, cookies().get('sessao')), { stale: 60 })

export default function Produto({ params }: ServerProps<{ id: string }>) {
  return (
    <main>
      <h1>Produto {params.id}</h1>
      <Defer fallback={<p>Carregando sugestões</p>}>{async () => <Lista itens={await sugestoes(params.id)} />}</Defer>
    </main>
  )
}
```

Com `cacheComponents`, o navegador guarda o `Defer` por `stale` segundos. Ao voltar ao mesmo endereço nesse prazo, o servidor não roda a região de novo. Sem `stale`, o prazo é de 5 minutos.

- O `Defer` é guardado inteiro, com o menor `stale` das funções que ele usa. Deixe em outro `Defer` o que precisa estar sempre atual.
- Um `Defer` com `connection()`, `io()`, `fetch` sem cache fora da função, ou com outro `Defer` ainda pendente dentro dele, não é guardado.
- Uma ação, um formulário, a atualização da página e o recarregamento descartam o que foi guardado.
- `stale: Infinity` só evita repetir a leitura na mesma requisição.
- `privateCache()` não funciona dentro de `cache()` nem em páginas com `prerender` ou `revalidate`.

## Cache em outro armazenamento

O cache fica na memória, ou no Redis de `TESSURIX_REDIS_URL`. Para usar outro serviço, exporte `cacheHandler` em `_routes.server.ts`:

```ts
import type { CacheHandler } from '@tessurix/runtime'

export const cacheHandler: CacheHandler = {
  get: (chave) => armazenamento.ler(chave),
  set: (chave, valor, { ttl }) => armazenamento.gravar(chave, valor, ttl),
}
```

Os valores são `Uint8Array`, e `ttl` é em segundos. Páginas guardadas, `cache()`, `fetch` e as invalidações usam esse armazenamento, então vários servidores compartilham tudo. Prazos e tags são conferidos pelo Tessurix. Sem uma operação atômica, dois servidores podem às vezes renovar o mesmo conteúdo. Se `get` falhar ou passar de 1,5 segundo, o conteúdo é produzido de novo. As sessões continuam na memória ou no Redis.

`cacheHandler` também aceita o que você escreveu para o Next.js, sem mudanças: a classe de `cacheHandler` ou um objeto de `cacheHandlers`. O Tessurix só pede que guardem e devolvam os valores, por isso `revalidateTag` e `updateTags` não são chamados:

```ts
export { default as cacheHandler } from '../cache-handler.js'
```

## Adaptadores de hospedagem

`tessurix build --adapter ./adaptador.ts` grava a pasta de `--standalone` e chama o seu módulo, para preparar o envio a um serviço:

```ts
export default {
  name: 'meu-servico',
  async onBuildComplete({ outputDir, routes, basePath, immutable }) {},
}
```

`outputDir` roda com `node server.mjs`. `routes` traz `kind`, `path` e os endereços gerados no build em `prerendered`. `immutable` lista os scripts que uma CDN pode guardar para sempre. Também chegam `buildId`, `projectDir`, `assetPrefix` e `trailingSlash`. 

Um adaptador escrito para o Next.js recebe no mesmo objeto `outputs`, `routing`, `config`, `repoRoot`, `distDir` e `nextVersion`, no formato da versão 16. Todas as rotas usam o mesmo arquivo, que exporta `handler(req, res, { waitUntil })`. Redirecionamentos, `rewrites` e o middleware rodam dentro dele, então as listas deles em `routing` ficam vazias e `fallback` leva o resto à mesma função. `prerenders` também fica vazio, porque a função guarda as páginas prontas. `modifyConfig` é chamado, mas o que ele muda não altera o build.

## Servidor em uma pasta

`tessurix build --standalone pasta` grava um servidor que roda sem o `node_modules` do projeto. A pasta padrão é `standalone`. Ela leva as páginas, `public/`, os arquivos de `tessurix.files` e só os pacotes com código nativo que forem usados.

```dockerfile
FROM node:24-slim
WORKDIR /app
COPY standalone ./
ENV HOST=0.0.0.0 PORT=3000
USER node
CMD ["node", "server.mjs"]
```

Faça o build no mesmo sistema do contêiner quando houver pacotes nativos, como `sharp`. O arquivo `.env` não é copiado: configure `TESSURIX_ORIGIN` e as demais variáveis no servidor.

## Servidor próprio

Para usar WebSocket ou outro framework na mesma porta, coloque a aplicação dentro do seu servidor:

```ts
import { createServer } from 'node:http'
import { application } from '@tessurix/cli/server'

const dev = process.argv.includes('--dev')
const app = await application({ dev, origin: 'http://127.0.0.1:3000' })
const server = createServer((req, res) => app.handle(req, res))
server.listen(3000, '127.0.0.1')
```

- Sem `dev`, ele usa o último `tessurix build`. Com `dev`, compila e recarrega como `tessurix dev`.
- `origin` é o endereço que os visitantes usam. `TESSURIX_ORIGIN` vence essa opção.
- Escreva cabeçalhos seus antes de chamar `app.handle`.
- Sem `dev`, a pasta atual do processo passa a ser a do build. Para ler arquivos seus, use `import.meta.dirname`.
- Ao encerrar, feche o seu servidor e espere `app.close()`.
- `--standalone` e a Vercel não usam esse arquivo.

## Vercel

Exporte `maxDuration`, em segundos, e `preferredRegion`, como `'gru1'` ou uma lista:

- em uma página ou handler, para aquele endereço, inclusive as ações da página;
- em um layout, para as páginas abaixo dele;
- em `_routes.server.ts`, para o site inteiro.

Vale o valor mais próximo da página. Cada combinação diferente cria uma função com os mesmos arquivos, e rotas com os mesmos valores dividem a mesma função. Funções separadas não dividem a memória: com `cache()` ou revalidação, use Redis. Em uma reescrita, vale o endereço pedido pelo visitante, e não o de destino.

Pacotes com código nativo vão junto com a função quando o build roda em Linux x64. Pacotes com WebAssembly, e os que leem os próprios arquivos, como `pino`, também rodam a partir de `node_modules`, sem configuração. Se outro pacote não funcionar dentro do pacote do servidor, liste-o no `package.json`: `"tessurix": { "external": ["nome-do-pacote"] }`. Isso vale também fora da Vercel.

As imagens remotas usam o serviço da plataforma, que tem cobrança própria. Imagens desenhadas sob demanda precisam que o build rode em Linux x64, como o da Vercel. Em outro sistema, o empacotamento lista as páginas que ficam sem imagem. O corpo de uma requisição é limitado pela plataforma, independentemente de `maxBytes`.
