// The icons of Phosphor without React. The drawings are in phosphor.json, from the project of Phosphor. See LICENSE-phosphor.txt.
import { type Attrs, type Binding, type Child, createContext, h, isBinding } from '../runtime.js'
import { joined, native, type SvgProps, type Text } from './native.js'
import { type IconWeight, pathsOf, type Weights } from './phosphor-parts.js'

export type { IconWeight } from './phosphor-parts.js'
export interface IconProps extends Omit<SvgProps, 'alt'> {
  /** Becomes a <title> inside the icon. */
  alt?: string | Binding | undefined
  color?: string | Binding | undefined
  /** 1em when nothing says another one, which is the size of the text. */
  size?: Text | undefined
  weight?: IconWeight | Binding | undefined
  /** Turns the drawing to the other side, for the languages that are read from the right. */
  mirrored?: boolean | Binding | undefined
  children?: Child
}
export type Icon = (props: IconProps) => HTMLElement

const usual = /* @__PURE__ */ createContext<IconProps>({})
/** The look of the icons that view draws: withIcons({ size: 20, weight: 'bold' }, () => <House />). A property of an icon wins. */
export const withIcons = <R>(look: IconProps, view: () => R): R => usual.provide({ ...usual.use(), ...look }, view)

/** With a signal, the same elements stay and change what they draw. */
function pathsFor(weights: Weights, weight: IconWeight | Binding): Child[] {
  if (!isBinding(weight)) return pathsOf(weights, weight).map(([d, opacity]) => h('path', { d, opacity } as Attrs))
  const most = Math.max(...weights.map((paths) => (typeof paths === 'string' ? 1 : paths.length)))
  return Array.from({ length: most }, (_, at) => h('path', { d: joined([weight], (now) => pathsOf(weights, now)[at]?.[0] ?? null), opacity: joined([weight], (now) => pathsOf(weights, now)[at]?.[1] ?? null) } as Attrs))
}
export const icon =
  (weights: Weights): Icon =>
  (props) => {
    const look = usual.use()
    const { alt, color, size, weight, mirrored, class: own, className, children, ...rest } = props ?? {}
    const { alt: _, color: usualColor = 'currentColor', size: usualSize = '1em', weight: usualWeight = 'regular', mirrored: turned = false, class: usualOwn, className: usualClass, children: __, ...more } = look
    const wide = size ?? usualSize
    return h(
      'svg',
      native({
        xmlns: 'http://www.w3.org/2000/svg',
        width: wide,
        height: wide,
        fill: color ?? usualColor,
        viewBox: '0 0 256 256',
        transform: joined([mirrored, turned], (one, other) => (one || other ? 'scale(-1, 1)' : null)),
        class: own ?? className ?? usualOwn ?? usualClass,
        ...more,
        ...rest,
      }),
      alt ? h('title', {}, alt) : null,
      children,
      ...pathsFor(weights, weight ?? usualWeight),
    )
  }
