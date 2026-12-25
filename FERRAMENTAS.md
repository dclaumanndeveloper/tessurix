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
- `renderToString` devolve o HTML que o servidor geraria e espera componentes assíncronos. Eventos e hidratação precisam de um navegador, com uma ferramenta como o Playwright.
- O comando lê `.env` e `.env.local`, e define `NODE_ENV=test`.
- `tessurix test` não verifica tipos. `tessurix build` verifica, inclusive nos arquivos de teste.
- Importar módulos `node:` em TypeScript exige `@types/node` no projeto. `test` e `assert` de `@tessurix/runtime/testing` não exigem.

## Instrumentação

`src/pages/_instrumentation.server.ts` é opcional. `register` termina antes de o servidor carregar as páginas, e não roda durante o build:

```ts
import type { RequestErrorHandler } from '@tessurix/runtime'

export async function register() {
  // executada uma vez, quando o servidor inicia
}
export const onRequestError: RequestErrorHandler = async (error, { id, method, route }) => {
  await enviarParaMonitoramento({ error, id, method, route })
}
```

`route` é o padrão, como `/pedidos/:id`, sem os valores. O erro pode conter dados da aplicação: remova o que for privado antes de enviar. Uma falha nessa função não altera a resposta. `id` é o mesmo do cabeçalho `X-Request-Id`.

### Navegador

`src/pages/_instrumentation.client.ts` roda antes de a página ficar interativa:

```ts
import type { NavigationStart, WebVital } from '@tessurix/runtime'

export const reportWebVitals = (valor: WebVital) => navigator.sendBeacon('/api/medidas', JSON.stringify(valor))
export const onNavigationStart: NavigationStart = (url, tipo) => console.log(tipo, url)
```

As duas funções são opcionais. `reportWebVitals` recebe TTFB, FCP, LCP, CLS e INP uma vez por documento, com `rating`. LCP, CLS e INP chegam quando o visitante interage ou esconde a página, com o elemento responsável em `attribution`. O código de medição só entra no pacote do navegador quando a função existe.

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
- `--https-key chave.pem --https-cert certificado.pem` abre com HTTPS. O certificado não é criado pelo Tessurix.
- `tessurix start` aceita `--port` e `--hostname`.

O que aparece no terminal é escolhido em `_routes.server.ts`, e vale só no desenvolvimento:

```ts
export const logging = { requests: { ignore: [/^\/saude/] }, fetches: true, browser: 'warn' }
```

`requests: true` mostra todas as requisições. `fetches` mostra as chamadas feitas pelo servidor, com `(cache)` nas que não saíram dele. `browser` traz o console do navegador: `'error'`, `'warn'` ou `true` para tudo, com o arquivo e a linha em `src/`.
