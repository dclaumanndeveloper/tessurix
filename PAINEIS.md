# Comandos, gaveta, código e calendário

O `cmdk`, o `vaul`, o `input-otp` e o `react-day-picker`, que o shadcn/ui usa em `command`, `drawer`, `input-otp` e `calendar`, com código próprio e sem pacote externo. Os nomes, as propriedades, os atributos e as classes são os mesmos. `migrate-next` faz a troca.

Precisam de React, como os originais. Em um projeto sem React, use `command`, `drawer`, `input-otp` e `calendar` de `@tessurix/ui`.

| Pacote | No Tessurix |
|---|---|
| `cmdk` | `Command`, com as partes `Input`, `List`, `Item`, `Group`, `Separator`, `Empty`, `Loading` e `Dialog`, `defaultFilter` e `useCommandState`, de `@tessurix/react/command` |
| `vaul` | `Drawer`, com `Root`, `NestedRoot`, `Trigger`, `Portal`, `Overlay`, `Content`, `Handle`, `Title`, `Description` e `Close`, de `@tessurix/react/drawer`. O CSS vai junto |
| `input-otp` | `OTPInput`, `OTPInputContext` e os padrões `REGEXP_ONLY_*`, de `@tessurix/react/otp` |
| `react-day-picker` 9 e 10 | `DayPicker`, `useDayPicker`, os componentes, os formatos, os textos e `DateLib`, de `@tessurix/react/calendar` |
| `react-day-picker/locale` | 79 idiomas, de `@tessurix/react/calendar-locale` |
| `react-day-picker/style.css` | `@tessurix/react/calendar.css` |
| `@date-fns/tz` | `TZDate`, `tz`, `tzOffset`, `tzName` e `tzScan`, de `@tessurix/runtime/date-zone` |

## Paleta de comandos

```tsx
import { Command } from '@tessurix/react/command'

export function Busca({ abrir }: { abrir: (pagina: string) => void }) {
  return (
    <Command label="Buscar uma página">
      <Command.Input placeholder="O que você procura?" />
      <Command.List>
        <Command.Empty>Nada encontrado</Command.Empty>
        <Command.Group heading="Páginas">
          <Command.Item onSelect={abrir}>Agenda</Command.Item>
          <Command.Item onSelect={abrir} keywords={['fatura']}>Pagamentos</Command.Item>
        </Command.Group>
      </Command.List>
    </Command>
  )
}
```

## Gaveta

```tsx
import { Drawer } from '@tessurix/react/drawer'

export function Meta() {
  return (
    <Drawer.Root>
      <Drawer.Trigger>Abrir</Drawer.Trigger>
      <Drawer.Portal>
        <Drawer.Overlay className="fixed inset-0 bg-black/40" />
        <Drawer.Content className="fixed inset-x-0 bottom-0 rounded-t-xl bg-white p-6">
          <Drawer.Handle />
          <Drawer.Title>Meta do dia</Drawer.Title>
          <Drawer.Description>Quantos passos?</Drawer.Description>
        </Drawer.Content>
      </Drawer.Portal>
    </Drawer.Root>
  )
}
```

`direction` muda o lado. `snapPoints` cria paradas no meio do caminho.

## Calendário

```tsx
import { useState } from 'react'
import { type DateRange, DayPicker } from '@tessurix/react/calendar'
import { ptBR } from '@tessurix/react/calendar-locale'

export function Viagem() {
  const [dias, setDias] = useState<DateRange | undefined>()
  return <DayPicker mode="range" numberOfMonths={2} locale={ptBR} selected={dias} onSelect={setDias} disabled={{ before: new Date() }} />
}
```

Sem o seu próprio visual, importe o CSS em `src/style.css`:

```css
@import '@tessurix/react/calendar.css';
```

Os nomes que só existiam na versão 9 continuam valendo, como `fromYear`, `Button` e `formatMonthCaption`.

## Teclado e leitor de tela

- **Comandos:** o foco fica no campo, e as setas, Home e End mudam o item. O campo é um `combobox`, e o leitor de tela ouve o item escolhido desde que a lista abre. Um item desativado é pulado.
- **Gaveta:** Esc fecha, Tab não sai dela, e ao fechar o foco volta para o botão. O resto da página fica escondido do leitor de tela.
- **Código:** é um campo só, com `autocomplete="one-time-code"`. O celular oferece o código que chegou por SMS. Dê a ele um `aria-label`.
- **Calendário:** só um dia entra no caminho do Tab. As setas mudam o dia, Home e End vão ao começo e ao fim da semana, Page Up e Page Down mudam o mês e, com Shift, o ano. O mês que aparece é lido em voz alta, no idioma de `locale`.

## Tamanho e tempo

Sem o React, comprimido com gzip:

| O que a página importa | Pacote | Tessurix |
|---|---|---|
| `Command` | 24,5 KB | 11,9 KB |
| `Drawer` | 29,0 KB | 14,3 KB |
| `OTPInput` | 4,0 KB | 2,9 KB |
| `DayPicker` | 20,6 KB | 16,4 KB |
| Os quatro e o `Dialog` | 57,3 KB | 36,4 KB |

Dois meses com um período escolhido e dias desativados são desenhados no servidor em 2,0 ms, contra 3,3 ms. Com `timeZone`, em 15 ms, contra 52 ms.

## Em um projeto do Next.js

`migrate-next` troca os imports, também o do CSS, e tira os pacotes do `package.json`. Os arquivos do shadcn/ui continuam como estão. Um pacote fica inteiro quando o projeto usa dele:

- um nome que não existe aqui, ou `require()`;
- um calendário de outro povo, como `react-day-picker/persian` ou `/hijri`;
- um destes 16 idiomas: `af`, `az`, `be`, `beTarask`, `bg`, `bn`, `cy`, `gd`, `hi`, `hy`, `kk`, `kn`, `lb`, `lt`, `nn` e `oc`;
- `react-day-picker/style.module.css`. O Tessurix não lê um CSS module que vem de um pacote: use `style.css`;
- o `react-day-picker` 8 ou mais antigo, que tem outros nomes.

O `vaul` muda junto com os [componentes do Radix UI](PRIMITIVAS.md) que abrem sobre a página, ou fica junto com eles.

## O que é diferente

- **Comandos:** ao apagar a busca, os itens voltam à ordem da página. O primeiro resultado é o escolhido, e se o escolhido some, passa a ser o primeiro da lista.
- **Gaveta:** ao abrir, o foco vai para o painel. No `vaul`, ele fica fora, e o Tab anda pela página escondida. Com `modal={false}`, o resto da página continua disponível também para o leitor de tela. Com `defaultOpen`, ela já aparece aberta.
- **Calendário:** um `Dropdown` seu não recebe `components` e `classNames`, como na versão 10. Leia de `useDayPicker()`.
- **Fusos:** `TZDate` acerta as horas em datas antigas, de quando o fuso tinha segundos, como em Lisboa antes de 1912.
