# E-mails

`@tessurix/runtime/email` escreve e-mails em TSX. Os elementos saem no HTML que o Gmail, o Outlook e os outros programas aceitam: tabelas no lugar de `flex` e estilos em cada elemento. Funciona só no servidor.

```tsx
// src/emails/boas-vindas.tsx
import { h } from '@tessurix/runtime'
import { Body, Button, Container, Head, Heading, Html, Preview, Tailwind, Text } from '@tessurix/runtime/email'

export const BoasVindas = ({ nome }: { nome: string }) => (
  <Html lang="pt-BR">
    <Tailwind>
      <Head />
      <Body class="bg-white font-sans">
        <Preview>Sua conta está pronta</Preview>
        <Container class="mx-auto p-5 sm:p-10">
          <Heading class="text-xl">Olá, {nome}</Heading>
          <Text>Entre para começar.</Text>
          <Button href="https://loja.example/entrar" class="rounded bg-black px-5 py-3 text-white">Entrar</Button>
        </Container>
      </Body>
    </Tailwind>
  </Html>
)
```

## Enviar

`render` devolve o HTML. Entregue a quem envia, como o Resend, o Nodemailer ou o Amazon SES:

```ts
// src/pages/api/conta.server.ts
import { render } from '@tessurix/runtime/email'
import { BoasVindas } from '../../emails/boas-vindas'

export const POST = async (request: Request) => {
  const { nome, para } = await request.json()
  const email = () => BoasVindas({ nome })
  await resend.emails.send({
    from: 'loja@loja.example',
    to: para,
    subject: 'Bem-vindo',
    html: await render(email()),
    text: await render(email(), { plainText: true }),
  })
  return Response.json({ enviado: true })
}
```

| Opção | Para que serve |
|---|---|
| `plainText: true` | O texto do e-mail, sem HTML. Títulos em maiúsculas, listas, tabelas e endereços dos links |
| `htmlToTextOptions` | A largura das linhas, seletores e formatos do texto |
| `pretty: true` | Um elemento por linha, para ler |

`toPlainText(html)` faz o mesmo com um HTML que já existe.

Para ver um e-mail enquanto escreve, devolva `new Response(await render(BoasVindas({ nome: 'Ana' })), { headers: { 'content-type': 'text/html' } })` em uma rota e abra o endereço.

## Elementos

| Elemento | O que faz |
|---|---|
| `Html`, `Head`, `Body` | O documento. `Head` já leva a codificação |
| `Preview` | O texto que aparece ao lado do assunto, antes de abrir |
| `Container` | A largura do e-mail: no máximo 37,5em, no centro |
| `Section`, `Row`, `Column` | Blocos e colunas |
| `Heading`, `Text`, `Link`, `Img`, `Hr`, `CodeInline` | O conteúdo. As imagens precisam do endereço completo |
| `Button` | Um link com espaço em volta, também no Outlook |
| `Font` | Uma fonte da web, com as que a substituem |
| `Markdown` | Um texto em Markdown, com `markdownCustomStyles` para o estilo de cada elemento |
| `StyleSheet` | CSS dentro de `Head` |
| `Raw` | HTML sem mudanças, como os comentários condicionais do Outlook |

Componentes assíncronos funcionam. Ilhas não: um e-mail não tem JavaScript, e `render` avisa com um erro.

## Classes do Tailwind

Dentro de `Tailwind`, as classes viram o `style` de cada elemento, com cores em `rgb` e contas resolvidas. As que dependem da tela ou do mouse, como `sm:` e `hover:`, vão para um `<style>` no `Head`. Por isso, `Head` fica dentro de `Tailwind`.

```tsx
<Tailwind theme="@theme { --color-marca: #0af }" utility="@utility cartao { padding: 8px }">
```

`config` recebe um `tailwind.config`. `config={{ presets: [pixelBasedPreset] }}` troca `rem` por pixels, que mais programas entendem.

O build usa a cópia do Tailwind que já vem com o Tessurix. Em um teste que roda sem o build, instale o pacote `tailwindcss`.

## React Email

`@tessurix/react/email` tem os mesmos nomes de `react-email`, `@react-email/components` e `@react-email/render`, para componentes React. `migrate-next` troca os imports e remove os pacotes. No Resend, `react: <BoasVindas />` vira `html: await render(<BoasVindas />)`, porque o Resend procura o pacote do React Email para desenhar.

Diferenças:

- `pretty` separa as linhas de um jeito próprio, sem o Prettier.
- Em Markdown, as caixas de `- [x]` saem como ☑ e ☐, porque os programas de e-mail retiram os campos.
- As classes também entram em componentes com `memo`.
- `CodeBlock`, os temas dele, `inlineStyles`, `sanitizeStyleSheet` e `setupTailwind` não existem. Um projeto que os usa continua com os pacotes.
- O pacote `react-email`, com a prévia `email dev`, fica no projeto quando está instalado. É uma ferramenta à parte, que nenhum arquivo importa.
