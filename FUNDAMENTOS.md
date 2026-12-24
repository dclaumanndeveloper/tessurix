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

Sem essa liberação a página responde normalmente e o navegador bloqueia o recurso, com o motivo no console. O atributo `style` é permitido por padrão. Para bloqueá-lo, use `'style-src-attr': ["'none'"]`. Folhas de estilo embutidas no HTML continuam bloqueadas. Para scripts, veja `Script` em [APLICACOES.md](APLICACOES.md).

## Redirecionamentos

`redirect('/caminho?consulta=1')` aceita caminhos locais. Para sair do site, declare as origens exatas:

```ts
export const redirectOrigins = ['https://checkout.exemplo.com']
```

A lista vale para `redirect` em páginas, layouts e handlers, para `Response.redirect` em handlers e para o mapa `redirects`. Uma origem ausente da lista causa erro 500 e a origem recusada aparece no log. As mesmas origens entram em `form-action`, porque o navegador também aplica essa regra ao redirecionamento que segue um formulário.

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

`List` renderiza as linhas no servidor e depois atualiza, move e remove os mesmos elementos por chave. O estado criado em cada linha é mantido. Use linhas imutáveis, chaves únicas e um elemento raiz por linha. `keyedList` continua disponível em `ref` para listas criadas no navegador e para virtualização.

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
