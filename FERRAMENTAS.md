# Lint, testes e observabilidade

O Tessurix procura usar o que o Node já oferece. Os testes usam `node:test`, e a instrumentação não acrescenta dependências ao projeto. `pnpm test:tooling` verifica esta página em um aplicativo instalado.

## Biome

O Biome é o lint e o formatador padrão. Projetos novos trazem `biome.json` e dois comandos:

```sh
pnpm lint
pnpm format
```

O primeiro aponta problemas. O segundo formata, ordena os imports e aplica as correções seguras. Em um projeto existente, instale `@biomejs/biome` e copie o `biome.json` de um projeto novo. A opção `jsxRuntime: "reactClassic"` é necessária para o Biome entender que `h` está em uso. As cópias da UI em `src/components/ui` ficam de fora.

## Testes

Crie arquivos `.test.ts` ou `.test.tsx` em `src/`:

```tsx
import { h } from '@tessurix/runtime'
import { assert, renderToString, test } from '@tessurix/runtime/testing'
import { Saudacao } from './saudacao.js'

test('mostra o nome', async () => {
  assert.match(await renderToString(<Saudacao nome="Ana" />), /Olá, Ana/)
})
```

```sh
pnpm test
pnpm exec tessurix test saudacao
pnpm exec tessurix test --test-reporter=dot
```

- Os argumentos escolhem os arquivos por parte do caminho. Os que começam com `--` vão para o Node.
- `renderToString` devolve o HTML que o servidor geraria e espera componentes assíncronos. Para eventos, veja [Cliques e eventos](#cliques-e-eventos).
- O comando lê `.env.test.local`, `.env.test` e `.env`, e define `NODE_ENV=test`. `.env.local` fica de fora, para o resultado ser o mesmo em toda máquina.
- `tessurix test` não verifica tipos. `tessurix build` verifica, inclusive nos arquivos de teste.
- Importar módulos `node:` em TypeScript exige `@types/node` no projeto. `test` e `assert` de `@tessurix/runtime/testing` não exigem.

### Cliques e eventos

Um arquivo `.client.test.tsx` abre componentes em um navegador simulado. Instale o `jsdom` com `pnpm add -D jsdom`:

```tsx
import { h } from '@tessurix/runtime'
import { assert, open, test } from '@tessurix/runtime/testing'
import Contador from './contador.client.js'

test('soma', async () => {
  const view = await open(() => <Contador inicio={2} />, { path: '/loja/sul', params: { loja: 'sul' } })
  await view.click('button', 'Somar')
  await view.fill(view.field('Nome'), 'Ana')
  await view.press('Enter')
  await view.wait(() => assert.match(view.text(), /Ana/))
})
```

- `get(seletor, texto)` falha e mostra o HTML quando não acha. `find` devolve `undefined`, `all` devolve a lista e `field` acha um campo pelo rótulo.
- `click`, `fill` e `press` esperam o componente terminar de mudar. Use `wait` para o que demora, como um `fetch`.
- Um elemento do React abre com o React: `open(<Lista />)`, com `/** @jsxImportSource react */` no começo do arquivo.
- `path` e `params` são o que `usePathname`, `useSearchParams` e `useParams` leem. O `fetch` é o do Node, e você pode trocar `globalThis.fetch` no teste.
- O componente fecha no fim de cada teste. `renderToString` e o middleware ficam nos arquivos sem `.client`.
- O `jsdom` não desenha a página: tamanhos são sempre zero. Para isso, e para testar o site inteiro, use o Playwright.

### Vitest

Se o projeto já usa o Vitest, ele também abre ilhas e componentes React. Instale `vitest` e `jsdom`, e crie `vitest.config.ts`:

```ts
import { defineConfig } from 'vitest/config'
export default defineConfig({ test: { environment: 'jsdom' }, resolve: { tsconfigPaths: true } })
```

```tsx
import { expect, test } from 'vitest'
import { h, mount, signal } from '@tessurix/runtime'

test('soma', () => {
  const vezes = signal(1)
  mount(document.body, () => <button onClick={() => vezes.set(vezes.get() + 1)}>{vezes}</button>)
  document.querySelector('button')?.click()
  expect(document.body.textContent).toBe('2')
})
```

`@testing-library/react` e `msw` funcionam do mesmo jeito que em um projeto Next.js. Troque `next/navigation` por `@tessurix/react/navigation` em `vi.mock()`. `<style jsx>` é tirado pelo build do Tessurix, e não pelo Vitest: nesses testes ele aparece como um elemento comum. Não use `@vitejs/plugin-react`, que troca o JSX do Tessurix.

### Middleware

```ts
import { assert, middlewareMatches, runMiddleware, test } from '@tessurix/runtime/testing'
import * as middleware from './pages/_middleware.server.js'

test('o painel exige sessão', async () => {
  assert.equal(middlewareMatches(middleware, '/painel'), true)
  assert.equal(middlewareMatches(middleware, '/sobre'), false)
  const { redirect } = await runMiddleware(middleware, '/painel')
  assert.equal(redirect, '/entrar')
})
```

As duas funções aceitam `{ method, headers, cookies }`. `runMiddleware` devolve `response`, `redirect`, `rewrite`, `headers`, `locals` e `request`, com os cabeçalhos que a página receberia. Ela não consulta `redirectOrigins`.

### Cache no CI

`tessurix build` reaproveita o que não mudou desde o build anterior, guardado em `node_modules/.cache/tessurix`. Guarde essa pasta entre as execuções para acelerar o próximo build. Na Vercel ela fica em `.vercel/cache/tessurix`, que o serviço já guarda sozinho. Guarde também o cache do gerenciador de pacotes e, com `googleFont`, a pasta `.tessurix-releases/fonts`, que evita baixar as fontes de novo.

### O que aparece antes dos dados

Com `cacheComponents`, `instant()` segura os dados de cada visita enquanto o teste do Playwright confere a parte que aparece na hora:

```ts
import { expect, test } from '@playwright/test'
import { instant } from '@tessurix/runtime/playwright'

test('o painel aparece na hora', async ({ page }) => {
  await page.goto('/')
  await instant(page, async () => {
    await page.getByRole('link', { name: 'Painel' }).click()
    await expect(page.getByRole('heading', { name: 'Painel' })).toBeVisible()
  })
  await expect(page.getByText('Pedidos de hoje')).toBeVisible()
})
```

- Para conferir a primeira visita, faça `page.goto()` dentro da função e passe `{ baseURL }` como terceiro argumento.
- Uma página sem parte estática não aparece dentro de `instant()`, e o teste falha por tempo.
- Funciona em `tessurix dev`. Para testar o build, exporte `exposeTestingApi = true` em `_routes.server.ts` só no servidor de teste, por exemplo `process.env.TESTE === '1'`. Deixe desligado no site publicado.

## Instrumentação

`src/pages/_instrumentation.server.ts` é opcional. `register` termina antes de o servidor carregar as páginas, e não roda durante o build:

```ts
import type { RequestErrorHandler } from '@tessurix/runtime'

export async function register() {
  // executada uma vez, quando o servidor inicia
}
export const onRequestError: RequestErrorHandler = async (error, { id, method, route, type }) => {
  await enviarParaMonitoramento({ error, id, method, route, type })
}
```

`route` é o padrão, como `/pedidos/:id`, sem os valores. `type` diz o que rodava: `render`, `route`, `action` ou `middleware`. `path` e `headers` trazem o endereço completo e os cabeçalhos, com cookies e outros dados do visitante. `revalidate: 'stale'` marca uma página ou um `cache()` que falhou ao se atualizar sem ninguém esperando. Nesse caso `id` fica vazio.

O erro pode conter dados da aplicação: remova o que for privado antes de enviar. Uma falha nessa função não altera a resposta. `id` é o mesmo do cabeçalho `X-Request-Id`.

Uma função que recebe os três valores do Next.js, como a do Sentry, funciona com `requestErrors`:

```ts
import * as Sentry from '@sentry/nextjs'
import { requestErrors } from '@tessurix/runtime/server'

export const onRequestError = requestErrors(Sentry.captureRequestError)
```

### Navegador

`src/pages/_instrumentation.client.ts` roda antes de a página ficar interativa:

```ts
import type { NavigationStart, WebVital } from '@tessurix/runtime'

export const reportWebVitals = (valor: WebVital) => navigator.sendBeacon('/api/medidas', JSON.stringify(valor))
export const onNavigationStart: NavigationStart = (url, tipo) => console.log(tipo, url)
```

As duas funções são opcionais, e o código de medição só entra no pacote do navegador quando `reportWebVitals` existe. Ela recebe TTFB, FCP, LCP, CLS e INP de cada visita:

- LCP, CLS e INP chegam quando o visitante interage ou esconde a página. Se ele voltar e o valor crescer, chegam de novo com o mesmo `id`. `delta` é a diferença, então some os `delta` de cada `id`.
- Páginas abertas sem recarregar também são medidas, com `navigationType: 'soft-navigation'`, nos navegadores que oferecem essa medição. Hoje são os baseados no Chromium. `navigationURL` diz qual página foi medida.
- `rating` classifica o valor, `attribution` aponta o elemento responsável e `entries` traz os registros do navegador.

### OpenTelemetry

Instale o SDK de sua escolha e entregue a API ao Tessurix:

```ts
import { context, propagation, trace } from '@opentelemetry/api'
import { NodeSDK } from '@opentelemetry/sdk-node'

export const tracing = { trace, context, propagation }
export function register() {
  new NodeSDK().start()
}
```

- Cada requisição gera um span de servidor, com método, rota, status, cache e o ID da requisição. O span continua o `traceparent` recebido.
- Spans criados nas páginas, ações e handlers são filhos dele.
- Falhas marcam o span como erro. `TESSURIX_ERRORS=off` deixa a mensagem da exceção fora do span.
- As rotas de prontidão, `/_tessurix/live` e `/_tessurix/ready`, não geram spans.
- Bibliotecas que alteram outros módulos ao carregar, como as instrumentações automáticas, precisam começar antes do servidor. Use `NODE_OPTIONS="--import ./telemetria.mjs"`.

O contrato foi conferido com `@opentelemetry/sdk-trace` 3.2. O teste automático usa um simulador, para o repositório não depender do SDK.

## Servidor de desenvolvimento

```bash
pnpm exec tessurix dev --port 4000 --hostname 0.0.0.0
```

- Com `--hostname 0.0.0.0`, o terminal mostra o endereço para abrir o site no celular, na mesma rede. Só use isso em uma rede de confiança.
- Para outros nomes, como os de um túnel, liste-os no `package.json`: `"tessurix": { "devHosts": ["*.tunel.exemplo.com"] }`.
- `--https` abre com HTTPS e cria o certificado, sem instalar nada. Na primeira vez, o terminal mostra o comando para o navegador confiar nele, que só você executa. A chave da autoridade não é guardada, então ela não pode assinar outros sites. O certificado dura 800 dias e é refeito quando falta um endereço, por exemplo ao mudar de rede com `--hostname 0.0.0.0`.
- `--https-key chave.pem --https-cert certificado.pem` usa um certificado seu.
- `tessurix start` aceita `--port` e `--hostname`.

Cada página é compilada na primeira visita. O servidor continua o mesmo, então o que o projeto guarda na memória não se perde ao navegar. Ao salvar um arquivo, `tessurix dev` compila de novo as 12 páginas e rotas de API usadas por último, e as outras esperam a próxima visita. O erro de uma página que ninguém abriu só aparece quando ela é aberta, como no Next.js. `tessurix build` confere todas. `/sitemap.xml` abre todas as páginas, porque depende do que cada uma diz. Com `_service-worker.ts`, todas são compiladas no começo.

No canto da página, um indicador mostra se a rota é estática ou dinâmica e quando há compilação. Com `cacheComponents`, uma faixa amarela marca a página que não mostra nada antes dos dados, e o console diz o que a segura. Um clique esconde até recarregar. Em `_routes.server.ts`, `export const devIndicators = false` remove, e `{ position: 'top-right' }` muda o canto. Ele não existe em produção.

Os builds ficam em `.tessurix-releases`. Para outra pasta dentro do projeto, use `"tessurix": { "distDir": "build" }` no `package.json` e inclua a pasta no `.gitignore`.

Quando um arquivo muda, a página é redesenhada com as respostas que os `fetch` dela já tinham, para não repetir chamadas lentas ou pagas. Recarregar a página busca tudo de novo. `export const serverComponentsHmrCache = false` em `_routes.server.ts` desliga.

O que aparece no terminal é escolhido em `_routes.server.ts`, e vale só no desenvolvimento:

```ts
export const logging = { requests: { ignore: [/^\/saude/] }, fetches: true, browser: 'warn' }
```

`requests: true` mostra todas as requisições. `fetches` mostra as chamadas feitas pelo servidor, com `(cache)` nas que não saíram dele. `browser` traz o console do navegador: `'error'`, `'warn'` ou `true` para tudo, com o arquivo e a linha em `src/`.

## Agentes de código

Com `tessurix dev` aberto, um agente lê os erros, as rotas e as requisições pelo Model Context Protocol, sem instalar nada. Em `.mcp.json`:

```json
{ "mcpServers": { "tessurix": { "type": "http", "url": "http://127.0.0.1:4173/_tessurix/mcp" } } }
```

| Ferramenta | O que devolve |
| --- | --- |
| `get_errors` | Erros do build, dos tipos, do servidor e das páginas abertas, com o arquivo e a linha em `src/` |
| `get_routes` | Páginas e endereços de API, com o arquivo, os layouts e o tipo. `unbuilt` é a página que ninguém abriu ainda |
| `get_page_metadata` | O mesmo para um endereço, ou para as páginas abertas no navegador |
| `get_requests` | As últimas requisições, com tempo, cache e cada `fetch` feito para elas |
| `get_logs` | O arquivo com tudo o que saiu no terminal e no console do navegador |
| `get_project_metadata` | Pasta, versões e onde está o guia desta versão |

Nada muda o projeto, e só programas deste computador recebem resposta, mesmo com `--hostname 0.0.0.0`. Em produção o endereço não existe.

## Outros comandos

- `tessurix requests` mostra no terminal as últimas requisições de `tessurix dev` e os `fetch` de cada uma. `--route /blog/[id]`, `--limit` e `--json` escolhem o que aparece. Com `--https`, use a ferramenta do agente.
- `tessurix analyze` mostra quanto JavaScript cada página pode carregar e grava uma página com o conteúdo de cada arquivo. `--snapshot antes` guarda com um nome, para comparar. Não cria uma versão do site.
- `tessurix typegen` grava os tipos de `typedRoutes` sem fazer o build. Use antes do `tsc` em um projeto recém-clonado.
- `tessurix info` mostra as versões, para um relato de problema. Não inclui caminhos nem variáveis.
- `tessurix upgrade` põe todos os pacotes `@tessurix` na versão mais nova do mesmo canal. `--revision` escolhe outra, e `--dry-run` só mostra os comandos.
- Todos aceitam a pasta do projeto: `tessurix build apps/site`.
- `tessurix build --no-mangling` mantém os nomes no código do navegador, e `--profile` usa a versão do React que o `Profiler` mede. Os dois deixam o site mais pesado.
- `tessurix build --build-mode compile` compila sem rodar o código das páginas, para uma máquina sem acesso ao banco. Depois, `--build-mode generate` faz as páginas prontas a partir desse build, sem compilar de novo. Entre os dois, `tessurix start` já funciona: cada página é feita na primeira visita. Repita `generate` quantas vezes quiser. As variáveis `PUBLIC_` ficam com o valor da compilação. `--export`, `--standalone` e `--adapter` vão junto de `generate`.
- `tessurix build --no-cache` faz tudo de novo. O cache confere o conteúdo de cada arquivo usado, as opções, as variáveis `PUBLIC_`, os pacotes instalados e a versão do Node. Use a opção quando um plugin do Babel ou um loader seu lê algo que o build não vê, como um arquivo que ele abre sozinho.
- `tessurix start` usa o código que o build já deixou compilado em `.tessurix/compiled`, dentro da pasta do build, e grava ali o que faltar. `NODE_DISABLE_COMPILE_CACHE=1` desliga isso.
- `tessurix start --keep-alive-timeout 65000` mantém as conexões por mais tempo que o balanceador à frente dele, em milissegundos.

## Opções do build

Ficam em `"tessurix"`, no `package.json`:

- `"typescript": { "tsconfigPath": "tsconfig.build.json" }` escolhe outro arquivo da raiz para conferir os tipos. Com `"ignoreBuildErrors": true` o build não confere, e um erro de tipo pode chegar à produção.
- `"typescript": { "native": true }` confere os tipos com o TypeScript 7, no build e em `tessurix dev`. Veja [TypeScript 7](#typescript-7).
- `"hashSalt": "2"` muda o nome de todos os scripts e a versão do CSS, sem mudar o código. Serve para descartar o que uma CDN guardou. `TESSURIX_HASH_SALT` no ambiente do build se soma a ele.
- `"agentRules": false` impede `tessurix dev` de escrever em `AGENTS.md`. O bloco diz aos agentes de código onde está o guia da versão instalada, em `node_modules/@tessurix/cli/docs/`. O resto do arquivo não muda.

## TypeScript 7

O TypeScript 7 confere os tipos várias vezes mais rápido. O padrão continua sendo o 5.9, que o build também usa para ler o código e por isso precisa ficar instalado. Para usar os dois, instale o 7 com outro nome, o mesmo que o Next.js usa:

```bash
pnpm add -D @typescript/native@npm:typescript@^7
```

```json
{ "tessurix": { "typescript": { "native": true } } }
```

O build ganha menos que a conferência, porque ela já roda ao mesmo tempo que a compilação. Em um projeto com 70 páginas e rotas, um build sem cache foi de 11,1 s para 9,8 s, e um com um componente mudado, de 4,7 s para 3,5 s.

- O 7 não aceita mais `baseUrl`, `moduleResolution: "node"`, `target: "ES5"`, `esModuleInterop: false` e outras opções antigas do `tsconfig.json`. O build para, mostra cada uma e diz como voltar ao 5.9.
- Alguns erros mudam de texto ou de linha, e um código que passa no 5.9 pode ter um erro no 7.
- O comando `tsc` do projeto passa a ser o do 7. Fora do build, ele não carrega os pacotes `@types` sozinho: acrescente `"types": ["node"]` ao `tsconfig.json`, com os que o projeto usa.
