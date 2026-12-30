# Máscaras, cores, datas e recortes

`react-number-format`, `react-colorful`, IMask, `react-datepicker`, `react-image-crop`, `react-easy-crop` e Formik com código próprio, os mesmos nomes e os mesmos tipos. Só o que você importa vai para a página. `migrate-next` faz a troca.

Em um projeto novo, comece pelos [formulários](FORMULARIOS.md) do Tessurix. Estes módulos servem para quem já conhece os pacotes ou traz um projeto do Next.js.

```tsx
import { NumericFormat } from '@tessurix/react/small/number-format'
import DatePicker from '@tessurix/react/small/datepicker'
import '@tessurix/react/datepicker.css'

<NumericFormat prefix="R$ " thousandSeparator="." decimalSeparator="," decimalScale={2} onValueChange={({ floatValue }) => setValor(floatValue)} />
<DatePicker selected={dia} onChange={setDia} dateFormat="dd/MM/yyyy" />
```

## Os pacotes

Tamanho sem o React, comprimido com gzip:

| Pacote | Versões | No Tessurix | O que foi medido | Pacote | Tessurix |
|---|---|---|---|---|---|
| `react-number-format` | 5 | `react/small/number-format` | `NumericFormat` e `PatternFormat` | 6,8 KB | 5,1 KB |
| `react-colorful` | 5 | `react/small/colorful` | Seletor e campo de cor | 4,1 KB | 3,8 KB |
| `imask`, `react-imask` | 7 | `runtime/small/imask` e `react/small/imask` | `IMaskInput` | 16,8 KB | 13,4 KB |
| `react-datepicker` | 7 a 9 | `react/small/datepicker` e `react/datepicker.css` | Tudo, com as contas de datas | 46,5 KB | 32,9 KB |
| `react-image-crop` | 10 a 12 | `react/small/image-crop` e `react/image-crop.css` | `ReactCrop` | 3,2 KB | 3,0 KB |
| `react-easy-crop` | 5 e 6 | `react/small/easy-crop` e `react/easy-crop.css` | Tudo | 8,1 KB | 5,1 KB |
| `formik` | 2 | `react/small/formik` | `Formik`, `Form` e `Field` | 13,9 KB | 6,6 KB |

Todos na mesma página vão de 98,2 KB para 68,3 KB. O calendário também desenha mais rápido no Chromium: abrir vai de 3,2 ms para 1,3 ms, e trocar de mês, de 7,5 ms para 1,5 ms.

## Datas em português

```ts
import { ptBR } from '@tessurix/runtime/date-locale'
import { registerLocale, setDefaultLocale } from '@tessurix/react/small/datepicker'

registerLocale('pt-BR', ptBR)
setDefaultLocale('pt-BR')
```

Os idiomas são os de [Datas](DATAS.md). As classes de `react-datepicker` são as mesmas, então o CSS do projeto continua valendo.

## Em um projeto do Next.js

`migrate-next` troca os imports, também os de CSS, e tira os pacotes do `package.json`. O pacote fica quando:

- o projeto usa um nome que não está aqui, `require()`, um endereço interno do pacote ou uma versão mais antiga do que as da tabela;
- o projeto usa os arquivos `.scss` de `react-datepicker` ou de `react-image-crop`;
- o projeto usa `Component`, `containCrop` ou `nudgeCrop`, das versões 10 e 11 de `react-image-crop`;
- outro pacote do projeto precisa dele.

`imask` e `react-imask` são trocados juntos ou ficam os dois. `@tanstack/react-form` ainda não tem código próprio e continua como pacote.

## O que muda

Cada módulo foi comparado com o original em milhares de telas e de sequências sorteadas de teclas, cliques e colagens, no servidor e no navegador. As respostas são iguais, menos nestes casos:

- `react-datepicker`: `timeZone` funciona sem instalar `date-fns-tz`.
- Formik: `pop` tira também os erros e os campos visitados da linha que saiu, e `pop` e `remove` devolvem o valor tirado mesmo quando ele é vazio, `0` ou `false`. `onReset` recebe os valores mais novos. `ErrorMessage` acompanha a mudança de `name`.
- IMask: a letra `a` da máscara aceita também as letras que o Unicode ganhou nos últimos anos. Uma máscara dada como classe continua certa quando as opções são enviadas de novo. Não há `globalThis.IMask`.
- `react-easy-crop`: o `nonce` do CSS vem do primeiro `<script nonce>` da página quando a propriedade não é dada.
