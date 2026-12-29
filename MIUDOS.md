# Identificadores, cookies, texto, .env e campos

Os pacotes pequenos que quase todo projeto instala, com código próprio, os mesmos nomes e as mesmas opções. Só o que você importa vai para a página. `migrate-next` faz a troca. Os pacotes de uma função, como `classnames` e `p-limit`, estão em [Funções pequenas](FUNCOES.md).

| Pacote | No Tessurix |
|---|---|
| `uuid` | `v1`, `v3`, `v4`, `v5`, `v6`, `v7`, `parse`, `stringify`, `validate`, `version`, `NIL`, `MAX`, `v1ToV6` e `v6ToV1`, de `@tessurix/runtime/id` |
| `nanoid` | `nanoid`, `customAlphabet`, `customRandom`, `random` e `urlAlphabet`, de `@tessurix/runtime/id`. Os de `nanoid/non-secure` são `quickId` e `quickAlphabet` |
| `js-cookie` | `Cookies`, de `@tessurix/runtime/cookies` |
| `ms` e `slugify` | `ms` e `slugify`, de `@tessurix/runtime/text` |
| `dotenv` | `config`, `parse` e `populate`, de `@tessurix/runtime/dotenv`, e `import '@tessurix/runtime/dotenv/config'` |
| `react-textarea-autosize` | `TextareaAutosize`, de `@tessurix/react/textarea` |
| `tw-animate-css` | `@import '@tessurix/runtime/animate.css'` |
| `tailwindcss-animate` | O mesmo, e depois `@import '@tessurix/runtime/animate-classic.css'` |

## Identificadores

```ts
import { customAlphabet, nanoid, v5, v7 } from '@tessurix/runtime/id'

const chave = v7()                                       // em ordem de criação, bom para o banco
const sempreIgual = v5('https://exemplo.com', v5.URL)    // o mesmo texto dá o mesmo valor
const curto = nanoid(10)
const cupom = customAlphabet('ABCDEFGHJKLMNPQRSTUVWXYZ23456789', 8)()
```

`quickId` e `quickAlphabet` usam `Math.random`. Servem para a chave de um elemento, nunca para um segredo ou um convite.

## Cookies no navegador

```ts
import { Cookies } from '@tessurix/runtime/cookies'

Cookies.set('tema', 'escuro', { expires: 30, sameSite: 'lax' })   // 30 dias
Cookies.get('tema')
Cookies.remove('tema')
```

No servidor, use `cookies()`. O cookie da sessão deve ser `httpOnly`, e o JavaScript da página não o vê.

## Texto

```ts
import { ms, slugify } from '@tessurix/runtime/text'

ms('2 days')                                                      // 172800000
ms(90000, { long: true })                                         // '2 minutes'
slugify('Olá, São Paulo', { lower: true, strict: true })          // 'ola-sao-paulo'
```

## Arquivos .env

O Tessurix já lê os arquivos `.env` do site. Este módulo é para um programa que roda sozinho, como o que põe os primeiros dados no banco:

```ts
import '@tessurix/runtime/dotenv/config'
```

O que a máquina já tem não muda, a menos que você passe `override: true` a `config()`. Ele não escreve nada na tela sem `debug`.

## Campo que cresce com o texto

```tsx
'use client'
import { TextareaAutosize } from '@tessurix/react/textarea'

export function Recado() {
  return <TextareaAutosize aria-label="Recado" minRows={2} maxRows={6} />
}
```

Depois de `maxRows`, aparece a barra de rolagem. O elemento usado para medir fica fora do teclado e do leitor de tela.

## Classes de animação

```css
@import 'tailwindcss';
@import '@tessurix/runtime/animate.css';
```

```html
<div class="animate-in fade-in zoom-in-95 slide-in-from-top-2 duration-300">Aberto</div>
```

São as classes que o shadcn/ui usa: `animate-in` e `animate-out` com `fade`, `zoom`, `spin`, `slide`, `blur` e `shadow`, e também `animate-accordion-down`, `animate-collapsible-down` e `animate-caret-blink`. O que o tema do projeto define com o mesmo nome vale mais.

Em um projeto que vem de `tailwindcss-animate`, `animate-classic.css` mantém os tamanhos dele: em `slide-in-from-top-10`, 10 é `2.5rem`, e não 10%.

## O que continua no pacote original

- Um endereço interno do pacote, como `uuid/v4`, e `require()`. Nesse caso o pacote fica no projeto inteiro.
- `dotenv`, quando um comando do `package.json` usa `dotenv/config`.
- `tw-animate-css/prefix`, e `tailwindcss-animate` usado fora da lista `plugins`.
- As versões antigas: `js-cookie` antes da 3, `nanoid` antes da 3 e `react-textarea-autosize` antes da 8.
