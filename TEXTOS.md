# Textos

`@tessurix/runtime/intl` traduz textos, plurais, datas e números no idioma da página. Faz o papel do `next-intl`, com a mesma sintaxe de mensagens (ICU) e sem instalar nenhum pacote. O endereço de cada idioma fica em [`i18n`](IDIOMAS.md).

## Começar

1. Escreva um arquivo por idioma:

   ```json
   {
     "Inicio": { "titulo": "Olá, {nome}!", "leia": "Leia os <link>termos</link>" },
     "Carrinho": { "itens": "{n, plural, =0 {Vazio} one {# item} other {# itens}}" }
   }
   ```

2. Crie `src/pages/_intl.server.ts`, que escolhe os textos de cada página:

   ```ts
   import { defineIntl } from '@tessurix/runtime/intl'

   export default defineIntl(async ({ requestLocale }) => {
     const locale = (await requestLocale) ?? 'pt-BR'
     return { locale, messages: (await import(`../messages/${locale}.json`)).default, timeZone: 'America/Sao_Paulo' }
   })
   ```

3. Use nas páginas, nos layouts e nos componentes do servidor:

   ```tsx
   import { h, Link } from '@tessurix/runtime'
   import { useFormatter, useTranslations } from '@tessurix/runtime/intl'

   export default function Inicio() {
     const t = useTranslations('Inicio')
     const format = useFormatter()
     return (
       <main>
         <h1>{t('titulo', { nome: 'Bia' })}</h1>
         <p>{t.rich('leia', { link: (texto) => <Link href="/termos">{texto}</Link> })}</p>
         <p>{format.number(1234.5, { style: 'currency', currency: 'BRL' })}</p>
       </main>
     )
   }
   ```

`requestLocale` é o idioma do endereço, com `i18n` ou `site.localeParam`. Sem nenhum dos dois, escolha você, por exemplo com `cookies()`. O `lang` do documento acompanha a escolha.

## No navegador

Os textos ficam no servidor até você enviar. `IntlProvider`, em um layout ou página, envia só os grupos pedidos:

```tsx
import { IntlProvider } from '@tessurix/runtime/intl'

<IntlProvider namespaces={['Carrinho', 'Inicio.titulo']}>{children}</IntlProvider>
```

Os componentes do cliente usam os mesmos nomes. Em ilhas com sinais, importe de `@tessurix/runtime/intl`. Em componentes React, de `@tessurix/react/intl`. Sem `namespaces`, vão todos os textos da página.

## Funções

| Onde | Funções |
| --- | --- |
| Componentes, no servidor e no navegador | `useTranslations`, `useExtracted`, `useFormatter`, `useLocale`, `useMessages`, `useNow`, `useTimeZone` |
| `generateMetadata`, ações, handlers e funções `async` | `getTranslations`, `getExtracted`, `getFormatter`, `getLocale`, `getMessages`, `getNow`, `getTimeZone` |
| Sem página, como em um teste | `createTranslator`, `createFormatter` |

- `t('chave', valores)` dá um texto, `t.rich` aceita elementos, `t.markup` devolve HTML em texto, `t.raw` devolve o valor sem ler e `t.has` diz se a chave existe.
- `getTranslations({ locale: 'en', namespace: 'Email' })` lê outro idioma. Dentro de `cache()`, o idioma precisa vir assim, porque o resultado é o mesmo para todos.
- `format` tem `dateTime`, `dateTimeRange`, `number`, `relativeTime`, `list` e `displayName`.
- `formats`, em `defineIntl`, dá nomes a estilos: `format.dateTime(data, 'curto')` e `{data, date, curto}` na mensagem.
- `now` é o mesmo momento na página inteira, no servidor e no navegador.
- Uma chave que falta mostra o próprio endereço e chama `onError`. `getMessageFallback` muda o que aparece.
- Um texto com `<`, `{` ou `}` que não é sintaxe usa aspas simples: `'{nome}'`.

## Textos escritos no componente

Com `useExtracted`, o texto fica no código e você não escolhe chaves:

```tsx
import { useExtracted } from '@tessurix/runtime/intl'

export default function Topo({ nome }: { nome: string }) {
  const t = useExtracted()
  return <h1>{t('Olá, {nome}!', { nome })}</h1>
}
```

Diga no `package.json` o idioma dos textos do código:

```json
{ "tessurix": { "extract": { "path": "src/messages", "sourceLocale": "pt-BR", "locales": ["pt-BR", "en"] } } }
```

`tessurix dev` e `tessurix build` procuram os textos e atualizam os arquivos de cada idioma. As chaves são as mesmas do `next-intl`. Sem `locales`, valem os arquivos `.json` que já estão na pasta.

- Um texto novo entra vazio nos outros idiomas. Até a tradução chegar, o visitante vê o texto do código, e o build diz quantos faltam.
- Um texto que muda ganha outra chave. A chave antiga sai de todos os idiomas. O que você escreveu à mão, inclusive com `id`, fica.
- `t({ id: 'carrossel.proximo', message: 'Direita', values, formats })` usa uma chave sua, para o mesmo texto com duas traduções. `description` é uma nota no código.
- `t.rich`, `t.markup` e grupos, com `useExtracted('Topo')`, funcionam como em `useTranslations`. Em funções `async`, use `await getExtracted()`.
- O texto precisa estar escrito na chamada, e `t` não pode ser passada a outra função. O build aponta a linha quando isso acontece.

## Chaves conferidas pelo TypeScript

```ts
// src/intl.d.ts
import type messages from './messages/pt-BR.json'

declare module '@tessurix/runtime/intl' {
  interface AppIntl {
    Messages: typeof messages
    Locale: 'pt-BR' | 'en'
  }
}
```

Uma chave que não existe vira erro do build. Os argumentos de cada mensagem ainda não são conferidos.

## Endereços

| Função | Uso |
| --- | --- |
| `Link`, `useRouter()` | Aceitam `{ pathname: '/blog/[slug]', params: { slug: 'oi' }, query: { pagina: 2 } }` |
| `usePathname()` | A página sem o idioma. Com `pathnames`, a pasta dela, como `/blog/[slug]` |
| `getPathname({ href, locale })` | O endereço em um idioma, para um e-mail ou um sitemap |
| `redirect({ href, locale })`, `permanentRedirect` | No servidor, também para outro idioma |

`usePathname` e `useRouter` são de `@tessurix/react/intl`. Trocar o idioma e continuar na mesma página:

```tsx
const router = useRouter()
const pathname = usePathname()
const params = useParams()
router.replace({ pathname, params }, { locale: 'en' })
```

## Limites

- Um texto lido com `t()` em uma ilha com sinais que continua na página não muda sozinho quando o idioma troca. Componentes React mudam.
- O build procura `useExtracted()` só em `src`. Textos de pacotes instalados ficam de fora.
