# Datas

As contas e os textos de datas, com código próprio e os nomes que você já conhece. Há dois jeitos: funções soltas, como em date-fns, e um objeto com métodos, como em Day.js. `migrate-next` troca os dois pacotes.

| Pacote | No Tessurix |
|---|---|
| `date-fns`, `date-fns/addDays`, `date-fns/constants` | `@tessurix/runtime/date` |
| `date-fns/locale`, `date-fns/locale/pt-BR` | `@tessurix/runtime/date-locale`, com 79 idiomas |
| `dayjs` | `@tessurix/runtime/dayjs` |
| `dayjs/plugin/utc` | `@tessurix/runtime/dayjs/plugin/utc`, e assim os 37 plugins |
| `dayjs/locale/pt-br` | `@tessurix/runtime/dayjs/locale/pt-br`, e assim os 143 idiomas |

Só para mostrar uma data na língua do visitante, `getFormatter` e `useFormatter` bastam, e não levam nomes de meses para a página: veja [Idiomas](IDIOMAS.md).

## Funções

```ts
import { addDays, format, formatDistanceToNow, isBefore, parse } from '@tessurix/runtime/date'
import { ptBR } from '@tessurix/runtime/date-locale'

const vence = addDays(new Date(), 30)
format(vence, "d 'de' MMMM 'de' yyyy", { locale: ptBR })
formatDistanceToNow(vence, { locale: ptBR, addSuffix: true })   // em cerca de 1 mês
const lida = parse('31/01/2026', 'dd/MM/yyyy', new Date())
isBefore(lida, vence)
```

Nenhuma função muda a data que recebe. Só as que você importa vão para a página. Um idioma daqui também serve para um componente que recebe o de date-fns, como um calendário.

## Objeto

```ts
import dayjs from '@tessurix/runtime/dayjs'
import relativeTime from '@tessurix/runtime/dayjs/plugin/relativeTime'
import timezone from '@tessurix/runtime/dayjs/plugin/timezone'
import utc from '@tessurix/runtime/dayjs/plugin/utc'
import '@tessurix/runtime/dayjs/locale/pt-br'

dayjs.extend(utc)
dayjs.extend(timezone)
dayjs.extend(relativeTime)
dayjs.locale('pt-br')

dayjs('2026-02-10T12:00:00Z').tz('America/Sao_Paulo').format('DD [de] MMMM, HH:mm')
dayjs('2026-02-10').fromNow()
```

`dayjs.locale()` vale para o processo inteiro. No servidor, que atende pessoas de línguas diferentes, use `.locale('pt-br')` em cada data.

## O servidor e o navegador têm fusos diferentes

`format(new Date(), 'HH:mm')` dá uma hora no servidor e outra na página. Em um componente que aparece nos dois, diga o fuso com `.tz(…)`, ou mostre a hora depois que a página abre.

Para contas em um fuso, `TZDate` e `tz()` de `@tessurix/runtime/date-zone` fazem o mesmo que `@date-fns/tz`:

```ts
import { addDays } from '@tessurix/runtime/date'
import { TZDate } from '@tessurix/runtime/date-zone'

addDays(new TZDate(2026, 1, 10, 9, 0, 'America/Sao_Paulo'), 1).toISOString()
```

## Tamanho e tempo

Medidos com esbuild e gzip, contra date-fns 4.4 e Day.js 1.11:

| O que a página usa | Antes | Agora |
|---|---:|---:|
| `format`, `parseISO`, `addDays`, `differenceInDays`, `startOfMonth`, `isSameDay` | 6,9 KB | 5,6 KB |
| `format`, `parse` e mais 4 | 10,1 KB | 7,6 KB |
| `dayjs` | 3,4 KB | 2,8 KB |
| `dayjs` com `utc` e `timezone` | 5,0 KB | 4,1 KB |
| `dayjs` com português e `relativeTime` | 4,4 KB | 3,8 KB |

`format` de date-fns é cerca de 3 vezes mais rápido, porque lê cada formato uma vez só. O de Day.js é 2 vezes mais rápido, e `.tz(…)`, mais de 10. As outras contas levam o mesmo tempo.

## O que muda em relação aos originais

Os resultados foram comparados em centenas de milhares de datas, em vários fusos. São diferentes nestes casos, em que o original erra:

- `eachMonthOfInterval`, `eachYearOfInterval` e `eachWeekOfInterval`, quando começam em um dia sem meia-noite, por causa do horário de verão. O original deixa todas as datas à 1h, e aqui só aquela fica assim.
- `humanize()` de uma duração do Day.js lê o relógio uma vez só. No original são duas, e 90 minutos às vezes viram "uma hora" em vez de "2 horas".
- A semana ISO de uma data com `.tz(…)`, que no Day.js às vezes é a anterior.
- `add({ days: 2 })` do Day.js, com `objectSupport`, funciona em qualquer ordem de plugins.

## O que continua no pacote original

- As versões de `date-fns` antes da 3.
- Os idiomas `af`, `az`, `be`, `beTarask`, `bg`, `bn`, `cy`, `gd`, `hi`, `hy`, `kk`, `kn`, `lb`, `lt`, `nn` e `oc` de `date-fns`. Os do Day.js estão todos aqui.
- `date-fns/fp`, e os tipos das opções de cada função, como `AddDaysOptions`.
- O pacote que outro pacote do projeto pede, como `date-fns` com `date-fns-tz`, e `dayjs` com `antd`.
- Um idioma do Day.js com o nome em uma variável: `` import(`dayjs/locale/${idioma}.js`) ``. Escreva cada idioma, e ele também é convertido.
- `require()`.
