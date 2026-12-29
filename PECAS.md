# Componentes pequenos

29 pacotes de React que muitos projetos do Next.js instalam, como `react-tooltip`, `react-modal`, `react-helmet-async`, `react-share` e `canvas-confetti`, com código próprio, os mesmos nomes e as mesmas opções. Só o que você importa vai para a página. `migrate-next` faz a troca.

```tsx
import { ClipLoader } from '@tessurix/react/small/spinners'
import { Tooltip } from '@tessurix/react/small/tooltip'
import confetti from '@tessurix/runtime/small/confetti'
```

## Os pacotes

Tamanho do uso comum, sem o React, comprimido com gzip:

| Pacote | Versões | No Tessurix, em `small/` | Pacote | Tessurix |
|---|---|---|---|---|
| `react-error-boundary` | 4 a 6 | `error-boundary` | 0,6 KB | 0,6 KB |
| `react-loading-skeleton` | 3 | `loading-skeleton`, e o CSS em `@tessurix/react/skeleton.css` | 0,8 KB | 0,7 KB |
| `react-spinners` | 0.11 em diante | `spinners` | 0,9 KB | 1,0 KB |
| `react-countup` | 6 | `countup` | 5,0 KB | 2,9 KB |
| `react-type-animation` | 3 | `type-animation` | 3,3 KB | 1,0 KB |
| `react-fast-marquee` | 1 | `marquee` | 2,1 KB | 1,4 KB |
| `react-infinite-scroll-component` | 7, e 5 e 6 em `infinite-scroll-classic` | `infinite-scroll` | 2,1 KB | 2,4 KB |
| `react-otp-input` | 3 | `otp-input` | 1,4 KB | 1,2 KB |
| `react-use-measure` | 2 | `use-measure` | 1,2 KB | 0,7 KB |
| `react-wrap-balancer` | 1 | `wrap-balancer` | 1,0 KB | 0,9 KB |
| `react-responsive` | 9 e 10 | `responsive` | 2,8 KB | 1,2 KB |
| `react-idle-timer` | 5 | `idle-timer` | 6,2 KB | 3,2 KB |
| `react-to-print` | 3 | `to-print` | 3,7 KB | 2,2 KB |
| `react-remove-scroll` | 2 | `remove-scroll` | 4,4 KB | 2,2 KB |
| `focus-trap-react` | 9 a 12 | `focus-trap` | 9,7 KB | 4,1 KB |
| `react-modal` | 3 | `modal` | 8,9 KB | 2,8 KB |
| `react-tooltip` | 5 e 6 | `tooltip` | 16,2 KB | 7,6 KB |
| `react-transition-group` | 4 | `transition-group` | 3,4 KB | 2,1 KB |
| `react-helmet-async` | 3 | `helmet` | 7,0 KB | 2,2 KB |
| `@uidotdev/usehooks` | 2 | `usehooks` | 0,5 KB | 0,7 KB |
| `react-use` | 17 | `react-use` | 0,8 KB | 0,8 KB |
| `ahooks` | 3 | `ahooks` | 5,9 KB | 3,3 KB |
| `react-scroll` | 1 | `scroll` | 8,6 KB | 2,9 KB |
| `@marsidev/react-turnstile` | 0 e 1 | `turnstile` | 2,8 KB | 2,2 KB |
| `react-google-recaptcha` | 2 e 3 | `recaptcha` | 4,4 KB | 1,1 KB |
| `react-share` | 4 a 6 | `share` | 7,2 KB | 2,4 KB |
| `canvas-confetti` | 1 | `confetti`, no pacote `@tessurix/runtime` | 4,3 KB | 3,1 KB |
| `react-confetti` | 6 | `confetti` | 3,5 KB | 1,8 KB |
| `react-signature-canvas` | 1 | `signature` | 6,6 KB | 3,5 KB |

Ao todo, 125,2 KB passam a 62,3 KB. Quatro ficam um pouco maiores do que os originais, cerca de 0,3 KB ou menos.

De `react-use` e de `ahooks`, estão aqui os hooks mais usados. Quando o projeto usa outro, o pacote fica.

## Em um projeto do Next.js

`migrate-next` troca os imports, os de CSS também, e tira os pacotes do `package.json`, com os seus `@types`. O pacote fica quando:

- o projeto o usa com `require()`;
- o projeto usa um nome que não está aqui;
- a versão é mais antiga do que as da tabela, como `react-spinners` 0.10, `react-helmet-async` 2 ou `react-tooltip` 4.

A política de segurança da página recebe os endereços do reCAPTCHA e do Turnstile, e `worker-src blob:` para o `canvas-confetti`. Sem essa regra, os confetes são desenhados na própria página.

## O que muda

Cada componente foi comparado com o original no servidor e no Chromium. Estas são as diferenças que ficaram:

- **Servidor:** os hooks de `@uidotdev/usehooks`, de `react-use` e de `ahooks` que leem o navegador dão um valor inicial no servidor. Alguns originais dão erro. Os que leem o que está guardado, o tamanho da janela ou o endereço dão esse mesmo valor enquanto o React assume a página, e logo depois o do navegador. Assim, o React não reclama de um texto diferente.
- `react-fast-marquee`: o texto já vem no HTML do servidor. No original, ele só aparece depois.
- `react-spinners`: o `GridLoader` tem tempos fixos, e não sorteados, para o servidor e o navegador desenharem o mesmo.
- `react-type-animation`: com um `splitter` próprio, apaga até a parte que muda, e não algumas letras a mais.
- `react-tooltip`: em `middlewares`, só `offset`, `flip` e `shift`.
- `react-helmet-async`: `HelmetData` existe só para o código continuar a compilar. O servidor do Tessurix já põe as tags no `<head>`.
- `react-idle-timer`: uma aba nova conhece as que já estão abertas, e a aba líder é escolhida com Web Locks.
- `react-transition-group`: funciona sem `nodeRef` no React 19. O original dá erro.
- `react-modal`: `setAppElement('#__next')` esconde a página inteira dos leitores de tela, menos os diálogos, porque esse elemento não existe no Tessurix.
- `react-share`: as versões 4 e 5 usam os endereços da versão 6. `EmailShareButton` também chama `onClick`.
- `react-scroll`: um movimento novo na mesma caixa substitui o anterior.
- `canvas-confetti`: todos os `<canvas>` dividem um worker.
- `react-google-recaptcha`: `asyncScriptOnLoad` é chamado antes de o desafio aparecer.
- `react-signature-canvas`: `getTrimmedCanvas()` funciona também nos builds em que o original dá erro.
- `react-to-print`: copia também os estilos que o código da página criou.
- `ahooks`: `useLongPress` usa só eventos de ponteiro, e `useCountDown` não precisa do Day.js.
