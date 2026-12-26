# Idiomas

`i18n` em `src/pages/_routes.server.ts` dá um endereço a cada idioma, escolhe o idioma da primeira visita e mantém os links no idioma da página. Não precisa de pacote externo nem de middleware.

```ts
import type { I18n } from '@tessurix/runtime'

export const site = { origin: 'https://exemplo.com' }
export const i18n: I18n = {
  locales: ['pt-BR', 'en', 'fr'],
  defaultLocale: 'pt-BR',
}
```

As páginas ficam em `src/pages/[locale]/`:

```tsx
// src/pages/[locale]/sobre.server.tsx: /sobre, /en/sobre e /fr/sobre
import { h, type ServerProps } from '@tessurix/runtime'

export const prerender = true
export default function Sobre({ locale }: ServerProps) {
  return <h1>{locale === 'en' ? 'About' : locale === 'fr' ? 'À propos' : 'Sobre'}</h1>
}
```

| Opção | Efeito |
| --- | --- |
| `locales`, `defaultLocale` | Idiomas do site. Também valem para `site.locales` e `site.defaultLocale` |
| `prefix` | `'as-needed'` (padrão): o idioma padrão não tem prefixo. `'always'`: todos têm. `'never'`: nenhum tem |
| `prefixes` | Outro começo de endereço para um idioma: `{ 'pt-BR': '/br', 'de-AT': '/eu/at' }` |
| `param` | Nome da pasta. Com `param: 'lang'`, as páginas ficam em `src/pages/[lang]/` |
| `detect` | `false` não escolhe o idioma da primeira visita |
| `cookie` | Nome do cookie com o idioma escolhido, ou `false`. Padrão: `'locale'` |
| `domains` | Um domínio para cada idioma |
| `pathnames` | Um endereço traduzido para cada página |

## Endereços

- Cada página tem um só endereço. `/pt-BR/sobre` leva a `/sobre`, e `/FR/sobre` leva a `/fr/sobre`.
- Uma página fora de `[locale]`, como `src/pages/admin.server.tsx`, os arquivos de `public` e os endereços de `/api/` não têm idioma.
- Uma página com `prerender` é feita em todos os idiomas. `generateStaticParams` pode omitir o idioma: `[{ id: '1' }]` vale para todos.
- `canonical`, `hreflang` e `sitemap.xml` usam o endereço que o visitante vê.

## Endereços traduzidos

```ts
pathnames: {
  '/sobre': { en: '/about', fr: '/a-propos' },
  '/blog/[slug]': { en: '/news/[slug]' },
}
```

A chave é a pasta da página, e é ela que você escreve em `Link`, `redirect()`, `navigate()`, `redirects` e no `matcher`. O visitante vê o endereço do idioma dele: `/en/about`. O endereço antigo, como `/en/sobre`, leva ao certo. Os dois lados precisam dos mesmos parâmetros. Um idioma que falta usa a pasta.

## Prefixos com outro nome

Com `prefixes: { 'pt-BR': '/br' }`, o visitante vê `/br/sobre`, e a página continua a receber `pt-BR` em `locale`. `/pt-BR/sobre` leva ao endereço certo.

## Um endereço para todos os idiomas

Com `prefix: 'never'`, `/sobre` abre no idioma do cookie, ou no do navegador na primeira visita. As páginas continuam em `src/pages/[locale]/`.

- Um link para outro idioma, como `<Link href="/sobre" locale="en">`, leva a `/en/sobre`. O servidor grava o cookie e volta para `/sobre`, em um documento novo.
- `revalidatePath('/sobre')` vale para todos os idiomas.
- Uma página fora de `[locale]` usa o idioma padrão.
- Um cache compartilhado, como o de uma CDN, não guarda essas páginas, porque o endereço não diz o idioma. O cache do servidor continua, com uma cópia para cada idioma.
- Os buscadores só veem um idioma por endereço, e não há `hreflang`. Para aparecer em vários idiomas na busca, use outro `prefix`.
- Precisa de um servidor: `--export` recusa. Com `detect: false` ou `cookie: false`, a escolha do visitante não é guardada.

## Primeira visita

Em `/`, o servidor usa o cookie e depois o `Accept-Language` do navegador. Com `prefix: 'always'`, isso vale para qualquer endereço sem idioma. Um clique dentro do site nunca troca o idioma sozinho.

Um link para o idioma padrão na página inicial, como `<Link href="/" locale="pt-BR">`, grava o cookie. Trocar de idioma por qualquer link do site também grava, quando a página abre sem carregar o documento. A próxima visita mantém a escolha.

## Links

`Link`, `Form`, `navigate()`, `prefetch()` e `redirect()` ficam no idioma da página:

```tsx
<Link href="/sobre">Sobre</Link>                    // em /fr, leva a /fr/sobre
<Link href="/sobre" locale="en">English</Link>      // outro idioma
<Link href="/sobre" locale={false}>Sobre</Link>     // exatamente como está escrito
```

O mesmo vale para `Link`, `Form` e `useRouter()` de `@tessurix/react`. Um `<a>` comum não muda.

| Função | Resultado |
| --- | --- |
| `getLocale()` | Idioma da página, no servidor e no navegador |
| `useLocale()` | O mesmo dentro de um componente do navegador, e acompanha a navegação |
| `getLocales()` | Lista de idiomas |
| `localePath('/sobre', 'en')` | `/en/sobre`. Sem o segundo argumento, usa o idioma atual |
| `pageOf('/en/news/oi')` | `/blog/[slug]`, com `pathnames`. Sem eles, o endereço sem o idioma |
| `localeOf('/en/sobre')`, `withoutLocale('/en/sobre')` | `en` e `/sobre`. `localeOf('/sobre', '')` devolve `''` quando o endereço não diz o idioma |
| `matchLocale(acceptLanguage, locales, padrao)` | O melhor idioma para um cabeçalho, só no servidor |

O resultado de `cache()` é o mesmo para todos os visitantes. Um `Link` dentro dele precisa receber o idioma por argumento, em `locale`. Sem isso, há um erro em vez de um link para o idioma errado.

## Textos

Para plurais, datas, números e textos com elementos, use [`@tessurix/runtime/intl`](TEXTOS.md). Para poucos textos simples, `createTranslator` lê os textos de um objeto e usa o idioma padrão quando falta uma chave:

```ts
import { createTranslator } from '@tessurix/runtime'

const t = createTranslator({ 'pt-BR': { ola: 'Olá, {nome}' }, en: { ola: 'Hello, {nome}' } }, 'pt-BR')
t(locale, 'ola', { nome: 'Bia' })
```

Usado só em arquivos `.server`, o objeto não vai para o navegador.

## Regras e proteção

`redirects`, `rewrites`, `headers`, `protectedPaths` e o `matcher` do middleware usam o endereço sem idioma e valem em todos. O destino recebe o idioma do visitante. Com `locale: false`, a regra compara o endereço inteiro e não muda o destino. O middleware recebe o idioma em `context.locale`.

## Domínios

```ts
domains: [
  { domain: 'exemplo.com.br', defaultLocale: 'pt-BR' },
  { domain: 'exemplo.com', defaultLocale: 'en', locales: ['fr'] },
]
```

`getDomains()` traz esta lista. Todo idioma precisa de um domínio. Um idioma pedido no domínio errado leva ao certo. Links para um idioma de outro domínio são endereços completos. `http: true` serve para testar com domínios locais. Em um endereço fora da lista, como o de uma prévia, os idiomas usam prefixo.

## Só o idioma do documento

Um projeto que já cuida dos endereços, por exemplo no middleware, pode usar só `site.localeParam`: com `localeParam: 'lang'`, `<html lang>` e `locale` vêm da pasta `[lang]`, com qualquer idioma válido.

## Exportação

`tessurix build --export` grava cada idioma em seus arquivos. A escolha da primeira visita e `domains` precisam de um servidor.
