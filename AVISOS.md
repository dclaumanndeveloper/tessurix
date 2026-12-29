# Avisos na tela

Os avisos do `sonner` e do `react-hot-toast`, em React, com código próprio, os mesmos nomes e as mesmas opções. `migrate-next` faz a troca. Em um projeto novo sem React, use o `sonner` e o `toast` de `@tessurix/ui`.

| Pacote | No Tessurix |
|---|---|
| `sonner` | `Toaster`, `toast` e `useSonner`, de `@tessurix/react/toaster`. O CSS vai junto: `sonner/dist/styles.css` não é preciso |
| `react-hot-toast` | `toast`, `Toaster`, `ToastBar`, `ToastIcon`, `useToaster` e `useToasterStore`, de `@tessurix/react/hot-toast` |
| `react-hot-toast/headless` | `toast`, `useToaster` e `useToasterStore`, do mesmo lugar |

## Como o sonner

Um `Toaster` no layout, e `toast` em qualquer componente do navegador:

```tsx
import { Toaster } from '@tessurix/react/toaster'

export function Avisos() {
  return <Toaster richColors closeButton position="bottom-right" containerAriaLabel="Avisos" />
}
```

```tsx
import { toast } from '@tessurix/react/toaster'

toast('Pedido apagado', { action: { label: 'Desfazer', onClick: desfazer } })
toast.promise(enviar(), {
  loading: 'Enviando',
  success: (dados) => 'Recebido por ' + dados.nome,
  error: (erro) => 'Não foi: ' + erro.message,
})
```

O mesmo `id` troca o aviso que já está aberto. `toast.dismiss(id)` fecha um, e `toast.dismiss()`, todos.

## Como o react-hot-toast

```tsx
import toast, { Toaster } from '@tessurix/react/hot-toast'

toast.success('Salvo')
```

`useToaster()` dá a lista, o tempo e a posição de cada aviso, sem nenhum visual, para você desenhar o seu.

## Teclado e leitor de tela

- Os avisos ficam em uma região com `aria-live="polite"`: o leitor de tela os lê sem interromper.
- No `sonner`, Alt+T leva o foco aos avisos e os abre. Tab passa por eles, Esc recolhe, e ao sair o foco volta para onde estava. `hotkey` muda as teclas.
- O tempo para com o mouse em cima, com o foco do teclado neles e com a aba escondida.
- Com menos movimento pedido no sistema, nada desliza.
- Traduza os textos que só o leitor de tela lê: `containerAriaLabel` e `toastOptions={{ closeButtonAriaLabel: 'Fechar aviso' }}`.

Um aviso que some não serve para o que a pessoa precisa ler com calma. Para um erro importante, use `duration: Infinity` ou um texto na própria página.

## Tamanho

Sem o React, comprimido com gzip:

| O que a página importa | Pacote | Tessurix |
|---|---|---|
| `Toaster` e `toast` do `sonner` | 9,6 KB | 8,2 KB |
| Só o `toast` do `sonner` | 4,5 KB | 1,3 KB |
| `Toaster` e `toast` do `react-hot-toast` | 4,7 KB | 3,6 KB |
| Só o `toast` do `react-hot-toast` | 3,5 KB | 0,9 KB |

A segunda linha é a que mais se repete: cada página com um botão que avisa leva só o `toast`.

## Em um projeto do Next.js

`migrate-next` troca os imports, tira o `@import` do CSS e tira os pacotes do `package.json`. As classes, os atributos `data-sonner-*` e as variáveis de CSS, como `--normal-bg`, têm os mesmos nomes, então o seu CSS continua valendo.

Um pacote fica inteiro quando o projeto usa dele um nome que não existe aqui, usa `require()`, ou tem outra biblioteca que também abre avisos com ele. A lista é uma só: metade em cada lugar deixaria avisos sem aparecer.

## O que é diferente

- Um aviso criado antes de o `Toaster` entrar na página aparece quando ele entra. No `sonner`, ele se perde.
- Depois de fechar um aviso com o teclado, o foco vai para a lista dos que sobraram. No `sonner`, ele se perde e Esc para de funcionar.
- No `sonner`, arrastar um aviso às vezes seleciona o texto dele, e o arrasto trava. Aqui não.
- Com o foco do teclado nos avisos, o tempo deles para. No `sonner`, só com o mouse ou Alt+T.
- As classes geradas do `react-hot-toast`, como `go2072408551`, não existem. Use `className` e `containerClassName`.
- As versões antigas, `react-hot-toast` antes da 2 e `sonner` antes da 1, não são trocadas.
