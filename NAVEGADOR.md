# Utilitários do navegador

`@tessurix/runtime/helpers` e `@tessurix/runtime/drop` resolvem o que quase toda página precisa do navegador, sem pacotes externos. Só o que você importa vai para a página.

O servidor não conhece o navegador do visitante. Por isso, no HTML e no primeiro desenho, cada valor é o inicial. O valor real aparece logo depois, sem erro de hidratação.

## Em componentes do Tessurix

| Função | O que faz |
|---|---|
| `useStored(nome, inicial)` | Um sinal guardado em `localStorage`, ou na aba com `{ area: 'session' }`. Acompanha as outras abas e ilhas. `remove()` apaga |
| `useMedia('(min-width: 600px)')` | A consulta de mídia vale agora? |
| `useWindowSize()`, `useSize()` | O tamanho da janela e o de um elemento |
| `useInView({ once: true })` | O elemento está visível? |
| `useShortcut('mod+k', abrir)` | Atalho de teclado. `mod` é Command no macOS e Control nos outros |
| `useClickOutside(fechar)` | Um `ref` que avisa dos cliques fora do elemento |
| `useDebounced(sinal, 300)` | Outro sinal, que só muda quando o primeiro para de mudar |
| `useInterval`, `useTimeout` | Param sozinhos quando o componente sai da página |
| `useDrop(opções)` | Um lugar para soltar, colar ou escolher arquivos |

```tsx
import { h, signal } from '@tessurix/runtime'
import { useClickOutside, useShortcut, useStored } from '@tessurix/runtime/helpers'

export default function Busca() {
  const aberta = signal(false)
  const ultima = useStored('ultima-busca', '')
  useShortcut('mod+k', () => aberta.set(true), { preventDefault: true })
  return <div ref={useClickOutside(() => aberta.set(false))}>
    {aberta.bind((sim) => (sim ? 'Procurando' : 'Feche ou abra com mod+k'))}
    <p>Última busca: {ultima}</p>
  </div>
}
```

Fora de componentes há `debounce`, `throttle`, `observe`, `shortcut`, `isHotkeyPressed`, `watchMedia`, `watchSize`, `copyText`, `lockScroll` e `loadScript`.

### Atalhos

Separe alternativas com vírgula, como em `'mod+k, /'`, e teclas em sequência com `>`, como em `'g>h'`. Os atalhos não valem enquanto o visitante escreve em um campo. Para valer, use `enableOnFormTags: true`.

### Arquivos

```tsx
import { useDrop } from '@tessurix/runtime/drop'

const { state, root, input } = useDrop({
  accept: { 'image/*': ['.png', '.jpg'] },
  maxSize: 5 * 1024 * 1024,
  onDrop: (aceitos, recusados) => enviar(aceitos),
})
<div {...root}><input {...input} />{state.bind(({ isDragActive }) => (isDragActive ? 'Solte aqui' : 'Arraste ou clique'))}</div>
```

Pastas são abertas, e cada arquivo tem o seu caminho em `path`. Tipo e tamanho são conferidos só no navegador: confira de novo no servidor.

## Em React

`@tessurix/react/helpers` tem os nomes de quatro pacotes, e `@tessurix/react/drop` os do `react-dropzone`:

| Pacote | Versões |
|---|---|
| `usehooks-ts` | 3 |
| `use-debounce` | 6 em diante |
| `react-intersection-observer` | 9 em diante |
| `react-hotkeys-hook` | 4 em diante |
| `react-dropzone` | 12 em diante |

Diferenças dos originais, todas de propósito:

- `useLocalStorage`, `useMediaQuery` e os outros não causam erro de hidratação, e `initializeWithValue` deixou de ser necessário.
- `useDebounceCallback` espera mesmo com uma função escrita dentro do componente, e esquece a chamada quando ele sai da página.
- `useDarkMode` mantém a escolha do visitante. O original volta à do sistema a cada visita.
- `useInView` avisa uma vez por mudança, também com um `ref` escrito dentro do componente.
- `Dropzone` é uma exportação com nome, e não padrão.
- O tipo de um arquivo que o navegador não reconhece vem de uma lista com as extensões mais comuns.

`tessurix migrate-next` faz a troca. O pacote continua no projeto quando a versão é mais antiga, quando o código usa um nome sem equivalente, com `import * as` ou com `require()`.
