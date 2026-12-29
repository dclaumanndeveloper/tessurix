# Funções pequenas

Pacotes que fazem uma coisa só, como `classnames`, `p-limit`, `qs` e `nookies`, com código próprio, os mesmos nomes e as mesmas opções. Só o que você importa vai para a página. `migrate-next` faz a troca.

Cada um tem o seu endereço, com o nome do pacote: `@tessurix/runtime/small/<nome>`. Os que usam React ficam em `@tessurix/react/small/<nome>`.

```ts
import cn from '@tessurix/runtime/small/classnames'
import pLimit from '@tessurix/runtime/small/p-limit'
import { LRUCache } from '@tessurix/runtime/small/lru-cache'

const limite = pLimit(3)
const precos = new LRUCache<string, number>({ max: 500, ttl: 60_000 })
```

## Os pacotes

Tamanho do uso comum, sem o React, comprimido com gzip:

| Pacote | Versões | No Tessurix, em `small/` | Pacote | Tessurix |
|---|---|---|---|---|
| `classnames` | 2 | `classnames`, `classnames-bind`, `classnames-dedupe` | 0,8 KB | 0,3 KB |
| `tiny-invariant` | 1 | `tiny-invariant` | 0,2 KB | 0,1 KB |
| `fast-deep-equal` | 3 | `fast-deep-equal` | 0,7 KB | 0,5 KB |
| `react-fast-compare` | 3 | `react-fast-compare` | 1,1 KB | 0,8 KB |
| `mitt` | 3 | `mitt` | 0,2 KB | 0,2 KB |
| `eventemitter3` | 4 e 5 | `eventemitter3` | 1,3 KB | 0,5 KB |
| `p-limit` | 3 a 7 | `p-limit` | 0,8 KB | 0,6 KB |
| `p-retry` | 7, e 4 a 6 em `p-retry-classic` | `p-retry` | 1,8 KB | 1,6 KB |
| `change-case` | 5 | `change-case`, `change-case-keys` | 0,7 KB | 0,6 KB |
| `pretty-bytes` | 7, e 5 e 6 em `pretty-bytes-classic` | `pretty-bytes` | 1,4 KB | 1,2 KB |
| `filesize` | 11, e 10 em `filesize-classic` | `filesize` | 3,0 KB | 1,7 KB |
| `idb-keyval` | 5 e 6 | `idb-keyval` | 0,4 KB | 0,4 KB |
| `ulid` | 2 e 3 | `ulid` | 0,9 KB | 0,6 KB |
| `@paralleldrive/cuid2` | 2 e 3 | `cuid2` | 12,1 KB | 1,0 KB |
| `cookie` | 1 e 2, e 0 em `cookie-classic` | `cookie` | 1,1 KB | 1,0 KB |
| `nookies` | 2 | `nookies` | 3,0 KB | 1,7 KB |
| `cookies-next` | 5 e 6, e 2 a 4 em `cookies-next-classic` | `cookies-next`, `cookies-next-client`, `cookies-next-server`. Os hooks ficam no pacote de React | 5,9 KB | 1,9 KB |
| `universal-cookie` | 7 e 8 | `universal-cookie` | 2,3 KB | 1,6 KB |
| `react-cookie` | 7 e 8 | `cookies`, no pacote de React | 4,0 KB | 2,0 KB |
| `query-string` | 10, e 7 a 9 em `query-string-classic` | `query-string` | 3,7 KB | 2,5 KB |
| `qs` | 6 | `qs` | 19,6 KB | 5,5 KB |
| `copy-to-clipboard` | 4, e 3 em `copy-to-clipboard-classic` | `copy-to-clipboard` | 1,5 KB | 1,0 KB |
| `react-copy-to-clipboard` | 5 | `copy-to-clipboard`, no pacote de React | 2,9 KB | 1,0 KB |
| `file-saver` | 2 | `file-saver` | 1,5 KB | 0,4 KB |
| `reading-time` | 1 | `reading-time`, `reading-time-stream` | só no servidor | 0,4 KB |
| `timeago.js` | 4 | `timeago`, `timeago-languages` | 0,7 KB | 0,9 KB |
| `react-timeago` | 7 e 8 | `timeago`, `timeago-strings`, no pacote de React | 1,0 KB | 0,8 KB |
| `currency.js` | 2 | `currency` | 1,3 KB | 0,9 KB |
| `lru-cache` | 8 a 11, 7 em `lru-cache-7`, e 4 a 6 em `lru-cache-classic` | `lru-cache` | 6,5 KB | 4,8 KB |
| `node-cache` | 5 | `node-cache` | 3,5 KB | 2,0 KB |
| `tinycolor2` | 1 | `tinycolor` | 5,3 KB | 4,4 KB |

`idb-keyval` e `timeago.js` ficam um pouco maiores do que os originais, cerca de 0,1 KB ou menos.

## Já existe no framework

Em um projeto novo, comece por estes, que já fazem parte do Tessurix:

- Cookies no servidor: `cookies()`. No navegador: [`Cookies`](MIUDOS.md#cookies-no-navegador).
- Classes: [`clsx` e `cva`](ESTADO.md).
- Identificadores: [`v7` e `nanoid`](MIUDOS.md#identificadores).
- Datas relativas: [Datas](DATAS.md).

## Em um projeto do Next.js

`migrate-next` troca os imports, também os de endereços como `classnames/bind`, `cookies-next/client` e `react-timeago/lib/language-strings/pt-br`, e tira os pacotes do `package.json`, com os seus `@types`. Ele olha a versão que o projeto declara. O pacote fica quando:

- o projeto o usa com `require()`;
- o projeto usa um nome que não está aqui;
- a versão é mais antiga do que as da tabela, como `change-case` 4.

## O que muda

Cada função foi comparada com a original, com milhares de valores sorteados, e as da página também no Chromium. As respostas são iguais nas versões da tabela, menos nestes casos raros:

- `pretty-bytes` 5 e 6, com um mínimo de casas decimais maior do que o máximo.
- `cookie` 1, em `serialize()` com um prazo fora do que uma data aceita: aqui dá erro, como na versão 2.
- `query-string` 8, que dá erro em um endereço sem domínio e com `#`. Aqui funciona.
- `react-cookie` 8 dá erro sem `<CookiesProvider>`. Aqui os componentes dividem os mesmos cookies, como na versão 7.
- Quem declara uma versão antiga de `qs` 6 ou `node-cache` 5 recebe o comportamento da mais nova dessa linha.
