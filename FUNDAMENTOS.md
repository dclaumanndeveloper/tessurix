# Fundamentos para aplicações reais

Contratos de HTML, layouts, redirecionamentos, listas, composição e erros. Os casos desta página são verificados por `pnpm test:foundations` em um aplicativo independente, instalado a partir dos pacotes gerados.

## HTML, SVG e endereços

O TSX aceita os elementos de conteúdo do HTML e os elementos comuns do SVG, com os nomes de atributos do próprio padrão (`class`, `colspan`, `stroke-width`, `viewBox`). `script`, `style`, `link`, `meta`, `base`, `object`, `embed` e `template` são recusados pela verificação de tipos.

Links aceitam `https:`, `mailto:`, `tel:`, âncoras e caminhos locais. Endereços `javascript:` e `vbscript:` são removidos do elemento, com aviso no console. `data:` só é aceito em imagem, áudio e vídeo. Formulários enviam somente para caminhos locais.

## Origens externas

A política de segurança (CSP) continua restrita à própria origem. Imagens, vídeos, iframes e APIs externas precisam ser liberados em `src/pages/_routes.server.ts`:

```ts
export const csp = {
  'img-src': ['https://cdn.exemplo.com'],
  'frame-src': ['https://player.exemplo.com'],
  'connect-src': ['https://api.exemplo.com'],
}
```

Sem essa liberação a página responde normalmente e o navegador bloqueia o recurso, com o motivo no console. O atributo `style` é permitido por padrão. Para bloqueá-lo, use `'style-src-attr': ["'none'"]`. Folhas de estilo embutidas no HTML continuam bloqueadas, exceto a vazia, que bibliotecas de CSS preenchem por código. Para scripts, veja `Script` em [APLICACOES.md](APLICACOES.md).

## Redirecionamentos

`redirect('/caminho?consulta=1')` aceita caminhos locais. Para sair do site, declare as origens exatas:

```ts
export const redirectOrigins = ['https://checkout.exemplo.com']
```

A lista vale para `redirect` em páginas, layouts e handlers, para `Response.redirect` em handlers e para o mapa `redirects`. Uma origem ausente da lista causa erro 500 e a origem recusada aparece no log. As mesmas origens entram em `form-action`, porque o navegador também aplica essa regra ao redirecionamento que segue um formulário.

## Regras de endereço

`redirects`, `rewrites` e `headers` em `_routes.server.ts` aceitam a sintaxe do `next.config.js`, como lista ou função:

```ts
import type { HeaderRule, Redirect, Rewrites } from '@tessurix/runtime'

export const redirects: Redirect[] = [
  { source: '/blog-antigo/:slug*', destination: '/blog/:slug*', permanent: true },
]
export const rewrites: Rewrites = {
  fallback: [{ source: '/:path*', destination: 'https://antigo.exemplo.com/:path*' }],
}
export const headers: HeaderRule[] = [
  { source: '/docs/:path*', headers: [{ key: 'X-Robots-Tag', value: 'noindex' }] },
]
```

- `has` e `missing` testam `header`, `cookie`, `query` e `host`. Um grupo `(?<nome>…)` em `value` vira `:nome` no destino.
- Uma lista em `rewrites` vale depois dos arquivos e páginas fixas e antes das rotas dinâmicas. `beforeFiles`, `afterFiles` e `fallback` escolhem o momento.
- Uma reescrita para outra origem responde por este servidor, com qualquer método. Os cookies do Tessurix não são enviados, e a CSP da resposta é a do outro servidor.
- Redirecionamentos rodam antes do middleware. Reescritas são escolhidas antes dele, que recebe o endereço final. Por isso `protectedPaths` e `matcher` devem usar o endereço de destino.
- As regras não valem para `/_tessurix/`, `/_actions/` e `/auth/`, exceto `headers`. Um parâmetro com `..` ou uma barra codificada não combina com nenhuma regra.
- Com `basePath`, uma regra com `basePath: false` compara o endereço inteiro e não acrescenta o prefixo ao destino. Uma reescrita assim precisa levar a outro servidor. Essas regras rodam antes das outras.
- O domínio do destino é fixo. `locale: false` compara o endereço com o [idioma](IDIOMAS.md). Uma regra errada interrompe o build.
- Objetos como `{ '/antigo': '/novo' }` continuam funcionando.

## Handlers prontos no build

A resposta de `GET` pode ser feita uma vez e enviada a todos:

```ts
import type { RouteContext } from '@tessurix/runtime'

export const revalidate = 3600
export const generateStaticParams = () => [{ id: '1' }, { id: '2' }]

export async function GET(_: Request, { params }: RouteContext) {
  return Response.json(await buscarProduto(params.id))
}
```

- `prerender = true` faz a resposta no build. `revalidate` a refaz depois desse número de segundos, e `revalidatePath` e `revalidateTag` a qualquer momento.
- `generateStaticParams` escolhe os endereços feitos no build. Os outros respondem a cada requisição ou, com `revalidate`, ficam guardados depois da primeira. `dynamicParams = false` responde 404.
- `Request` chega sem cabeçalhos e sem consulta. Usar `cookies` interrompe o build, porque a resposta é a mesma para todos.
- `POST` e os demais métodos continuam respondendo a cada requisição.

## Páginas prontas no build

Uma página `.server.tsx` responde a cada visita, a não ser que ela tenha `prerender = true`. Para o build decidir, escreva em `_routes.server.ts`, ou em uma só página:

```ts
export const prerender = 'auto'
```

- O build faz cada página de endereço fixo e espera por arquivos, bancos e outros sites. Ela fica pronta se não ler nada do visitante: `query`, `cookies()`, `headers()`, `user`, `nonce`, `connection()` ou `fetch` com `cache: 'no-store'`.
- Um dado de `cache()` ou de `fetch` com prazo refaz a página no mesmo prazo. `revalidatePath` e `revalidateTag` também a refazem.
- `prerender = false` deixa a página dinâmica. Em um layout, vale para as páginas abaixo dele. Use quando um banco muda sem passar por `cache()`.
- Uma página com parâmetros entra se ela ou os layouts dela têm `generateStaticParams`. Cada função recebe em `params` os valores dos layouts de fora. Um endereço fora da lista é feito na primeira visita e guardado, ou responde 404 com `dynamicParams = false`.
- Se a página falha no build, ele avisa e a deixa dinâmica. Em `tessurix dev`, toda página é feita a cada visita. Com `cacheComponents`, vale a regra dele.
- O build mostra `○` para as páginas prontas e `ƒ` para as dinâmicas.

## Site estático

`tessurix build --export pasta` grava o site em arquivos, para qualquer hospedagem estática. A pasta padrão é `out`. `/a/b` vira `a/b.html`, e `_not-found` vira `404.html`. Páginas dinâmicas precisam de `generateStaticParams`, e páginas `.server.tsx`, de `prerender = true`. Um handler `GET` com `prerender = true` ou `generateStaticParams` também vira arquivo. O comando lista o que precisa de um servidor, como ações e middleware, e não substitui uma pasta que ele não criou. A CSP vai no HTML, sem `frame-ancestors`, que só funciona em cabeçalho.

## Layouts

```tsx
import { h, type LayoutProps } from '@tessurix/runtime'
import Menu from './menu.client.js'

export default async function Layout({ children, params, user, cookies, redirect }: LayoutProps) {
  if (!cookies?.get('sessao')) redirect?.('/entrar')
  return <section><Menu /><h2>{String(params.id)}</h2>{children}</section>
}
```

- O layout é executado a cada requisição, pode ser assíncrono e recebe `params`, `query`, `user`, `locale`, `cookies`, `notFound` e `redirect`. Em páginas estáticas ele roda no build ou na regeneração, sem dados da requisição.
- Componentes `.client.tsx` funcionam no layout e também em volta de `children`.
- Na navegação, o layout e o estado dos componentes são mantidos enquanto o HTML dele for igual. Se os dados mudarem o HTML, o layout é substituído. Evite horários e valores aleatórios no layout.
- O layout e a página são executados ao mesmo tempo. Um redirecionamento no layout prevalece na resposta, mas não impede a execução da página. Proteja leituras e gravações também na página, ou use `protectedPaths`.

## Listas

```tsx
const pedidos = signal<readonly Pedido[]>(iniciais)
<List each={pedidos} by={(p) => p.id} class="pedidos">
  {(pedido, bind) => <li>{bind((p) => p.cliente)}</li>}
</List>
```

`List` renderiza as linhas no servidor e depois atualiza, move e remove os mesmos elementos por chave. O estado criado em cada linha é mantido. Ao reordenar, só saem do lugar as linhas fora de ordem, então as outras mantêm o foco e a rolagem. Use linhas imutáveis, chaves únicas e um elemento raiz por linha. `keyedList` continua disponível em `ref` para listas criadas no navegador e para virtualização.

## Composição de componentes interativos

Um `.client.tsx` pode usar outro `.client.tsx` e pode receber elementos do servidor em `children` ou em outra propriedade direta, como `icon={<svg/>}`. O HTML recebido é reutilizado, sem ir para o JavaScript.

- As demais propriedades precisam ser JSON. Funções e elementos dentro de objetos causam erro ao renderizar.
- Cada propriedade com elementos pode aparecer uma vez no componente.
- Conteúdo oculto na primeira renderização também é enviado ao navegador. Não o use para esconder dados privados.

## Erros

Em desenvolvimento, a página mostra a mensagem, o arquivo e a linha. Falhas de compilação aparecem no navegador e somem quando o arquivo é corrigido.

Em produção, a resposta não contém a causa. O servidor grava em stderr o identificador `X-Request-Id`, o padrão da rota, a mensagem e o stack com os caminhos de `src/`. A mensagem de uma exceção pode conter dados da aplicação. Use `TESSURIX_ERRORS=off` para desativar essa saída. Os eventos JSON e as métricas continuam sem mensagem e sem stack.

## Mudanças em relação à 0.6.0-alpha.5

- `redirect` aceita consulta e âncora.
- Um arquivo ausente lido pela aplicação (`ENOENT`) passa a responder 500. Antes respondia 404.
- `Attrs` ganhou nomes como `size` e `loading`. Componentes que redefinem esses nomes com outro tipo devem usar `Omit<Attrs, 'loading'>`.
- Navegador e servidor usam a mesma regra de atributos. Propriedades desconhecidas repassadas a um elemento viram atributos, em vez de serem ignoradas.
