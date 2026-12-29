// Content that goes from side to side without an end: the component of the react-fast-marquee package. It is also in the HTML of the server.
import { Children, type CSSProperties, createElement, Fragment, type ReactElement, type ReactNode, type Ref, useCallback, useEffect, useRef, useState } from 'react'

export interface MarqueeProps {
  style?: CSSProperties | undefined
  className?: string | undefined
  /** Repeats the content until there is no empty space. */
  autoFill?: boolean | undefined
  play?: boolean | undefined
  pauseOnHover?: boolean | undefined
  pauseOnClick?: boolean | undefined
  direction?: 'left' | 'right' | 'up' | 'down' | undefined
  /** Pixels in each second. */
  speed?: number | undefined
  /** In seconds. */
  delay?: number | undefined
  /** 0 has no end. */
  loop?: number | undefined
  gradient?: boolean | undefined
  gradientColor?: string | undefined
  gradientWidth?: number | string | undefined
  onFinish?: (() => void) | undefined
  onCycleComplete?: (() => void) | undefined
  onMount?: (() => void) | undefined
  children?: ReactNode
  ref?: Ref<HTMLDivElement> | undefined
}
const css = `.rfm-marquee-container{overflow-x:hidden;display:flex;flex-direction:row;position:relative;width:var(--width);transform:var(--transform)}
.rfm-marquee-container:hover div{animation-play-state:var(--pause-on-hover)}.rfm-marquee-container:active div{animation-play-state:var(--pause-on-click)}
.rfm-overlay{position:absolute;width:100%;height:100%}
.rfm-overlay::before,.rfm-overlay::after{background:linear-gradient(to right,var(--gradient-color),rgba(255,255,255,0));content:"";height:100%;position:absolute;width:var(--gradient-width);z-index:2;pointer-events:none;touch-action:none;top:0}
.rfm-overlay::after{right:0;transform:rotateZ(180deg)}.rfm-overlay::before{left:0}
.rfm-marquee{flex:0 0 auto;min-width:var(--min-width);z-index:1;display:flex;flex-direction:row;align-items:center;animation:rfm-scroll var(--duration) linear var(--delay) var(--iteration-count);animation-play-state:var(--play);animation-direction:var(--direction)}
@keyframes rfm-scroll{0%{transform:translateX(0%)}100%{transform:translateX(-100%)}}
.rfm-initial-child-container{flex:0 0 auto;display:flex;min-width:auto;flex-direction:row;align-items:center}.rfm-child{transform:var(--transform)}`
const running = (paused: boolean) => (paused ? 'paused' : 'running')

export function Marquee({ style, className = '', autoFill = false, play = true, pauseOnHover = false, pauseOnClick = false, direction = 'left', speed = 50, delay = 0, loop = 0, gradient = false, gradientColor = 'white', gradientWidth = 200, onFinish, onCycleComplete, onMount, children, ref }: MarqueeProps): ReactElement {
  const [[room, size], setSizes] = useState<readonly [number, number]>([0, 0])
  const container = useRef<HTMLDivElement>(null)
  const content = useRef<HTMLDivElement>(null)
  const upright = direction === 'up' || direction === 'down'
  const measure = useCallback(() => {
    if (!container.current || !content.current) return
    const [box, own] = [container.current, content.current].map((node) => node.getBoundingClientRect()[upright ? 'height' : 'width']) as [number, number]
    setSizes((before) => (before[0] === box && before[1] === own ? before : [box, own]))
  }, [upright])
  useEffect(() => {
    measure()
    const watch = new ResizeObserver(measure)
    for (const node of [container.current, content.current]) if (node) watch.observe(node)
    return () => watch.disconnect()
  }, [measure])
  useEffect(measure, [children, measure])
  useEffect(() => {
    onMount?.()
  }, [])

  const times = autoFill && room && size ? Math.max(1, Math.ceil(room / size)) : 1
  const duration = (autoFill ? size * times : Math.max(size, room)) / speed
  const turn = (up: number) => (upright ? `rotate(${direction === 'up' ? up : -up}deg)` : 'none')
  const place = (node: HTMLDivElement | null) => {
    container.current = node
    if (typeof ref === 'function') ref(node)
    else if (ref) ref.current = node
  }
  const vars = (values: Record<string, string>) => values as CSSProperties
  const items = Children.map(children, (child) => createElement('div', { style: vars({ '--transform': turn(90) }), className: 'rfm-child' }, child))
  const copies = (count: number) => Array.from({ length: count }, (_, key) => createElement(Fragment, { key }, items))
  const line = {
    className: 'rfm-marquee',
    style: vars({
      '--play': running(!play),
      '--direction': direction === 'left' ? 'normal' : 'reverse',
      '--duration': duration + 's',
      '--delay': delay + 's',
      '--iteration-count': loop ? String(loop) : 'infinite',
      '--min-width': autoFill ? 'auto' : '100%',
    }),
  }
  return createElement(
    'div',
    {
      ref: place,
      className: 'rfm-marquee-container ' + className,
      style: { ...style, ...vars({ '--pause-on-hover': running(!play || pauseOnHover), '--pause-on-click': running(!play || pauseOnHover || pauseOnClick), '--width': upright ? '100vh' : '100%', '--transform': turn(-90) }) },
    },
    createElement('style', { href: 'tx-marquee', precedence: 'tessurix' }, css),
    gradient && createElement('div', { className: 'rfm-overlay', style: vars({ '--gradient-color': gradientColor, '--gradient-width': typeof gradientWidth === 'number' ? gradientWidth + 'px' : gradientWidth }) }),
    createElement('div', { ...line, onAnimationIteration: onCycleComplete, onAnimationEnd: onFinish }, createElement('div', { className: 'rfm-initial-child-container', ref: content }, items), copies(times - 1)),
    createElement('div', line, copies(times)),
  )
}
export { Marquee as default }
