# Animações

`@tessurix/runtime/motion` anima elementos: entrada e saída, gestos, molas, mudança de lugar e rolagem. Não usa pacotes externos, e só vai para a página o que você importa.

O servidor já desenha o estado inicial, então nada pisca. O navegador roda sozinho as animações de `transform`, `opacity` e `filter`: elas não travam quando a página está ocupada.

## Em componentes do Tessurix

```tsx
import { h, signal } from '@tessurix/runtime'
import { Presence, useMotion } from '@tessurix/runtime/motion'

export default function Aviso() {
  const aberto = signal(false)
  return <div>
    <button {...useMotion({ whileTap: { scale: 0.95 } })} onClick={() => aberto.set(!aberto.get())}>Avisos</button>
    <Presence of={aberto}>
      {() => <p {...useMotion({ initial: { opacity: 0, y: 20 }, animate: { opacity: 1, y: 0 }, exit: { opacity: 0 } })}>Pedido enviado</p>}
    </Presence>
  </div>
}
```

| Função | O que faz |
|---|---|
| `useMotion(opções)` | Os atributos de um elemento que se anima. Com um sinal no lugar das opções, vai para cada estado novo |
| `useMotion(opções, { in: lista })` | O elemento segue as variantes de outro, com `staggerChildren` |
| `<Presence of={sinal}>` | Só tira o elemento da página depois da saída. `initial={false}`: o que já está na página não entra |
| `animateLayout(() => mudar())` | Os elementos com `layout: true` ou `layoutId` vão para o lugar novo, em vez de pular |
| `autoAnimate(lista)` | Uma lista que anima sozinha o que entra, sai e muda de lugar. Use no `ref` |
| `motionValue(0)`, `asSignal(valor)` | Um valor que se move sem desenhar o componente de novo, e o sinal dele |
| `animate(alvo, valores, opções)` | Uma animação ou uma sequência, com `play`, `pause`, `stop`, `time` e `speed` |
| `scroll(função)`, `inView`, `hover`, `press`, `resize` | O que o visitante faz, fora de componentes |

As opções são as mesmas do Motion: `initial`, `animate`, `exit`, `variants`, `transition`, `whileHover`, `whileTap`, `whileFocus`, `whileInView`, `whileDrag`, `drag`, `layout`, `layoutId` e os eventos `on…`.

Para arrastar com um limite e acompanhar a posição:

```tsx
const x = motionValue(0)
<div {...useMotion({ drag: 'x', dragConstraints: { left: 0, right: 100 }, style: { x } })} />
<p>{asSignal(x).bind(Math.round)}</p>
```

Quando o visitante pede menos movimento no sistema, `useMotion` muda de lugar sem animar. As mudanças de cor e de opacidade continuam. Para mudar isso, use `useMotion(opções, { reducedMotion: 'never' })`.

## Em React

`@tessurix/react/motion` tem os nomes do Motion, antes chamado Framer Motion: `motion`, `m`, `AnimatePresence`, `LayoutGroup`, `LazyMotion`, `MotionConfig`, `Reorder`, `useMotionValue`, `useTransform`, `useSpring`, `useScroll`, `useAnimate`, `useInView` e os outros. Tem também `useAutoAnimate`.

```tsx
import { AnimatePresence, motion } from '@tessurix/react/motion'
```

`tessurix migrate-next` troca os pacotes:

| Pacote | Versões |
|---|---|
| `motion`, `framer-motion` | Motion 10 e Framer Motion 7 em diante |
| `@formkit/auto-animate` | Todas |

`motion/react-client` em uma página do servidor vira uma ilha para cada elemento.

Diferenças dos originais:

- Uma mola que recebe um valor novo reage um quadro antes.
- Ao soltar um elemento fora do limite, com `dragElastic`, ele volta com menos balanço.
- `fill` e `stroke` de um SVG partem da cor que está na tela. No original, partem de transparente.
- Não há `AnimateView`, gestos de pinça, `motion/three` nem as peças internas, como `VisualElement`.

O pacote continua no projeto quando a versão é mais antiga, quando o código usa um nome sem equivalente ou com `require()`.
