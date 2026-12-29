import { type Attrs, type Binding, type Child, createContext, h, isBinding, type Primitive } from '../runtime.js'
import { boxOf, classOf, type Drawing, type Icon as AnyIcon, iconFrom, type IconNode, isNamed, lineOf, type Look, type LucideIconData, partsOf } from './draw.js'

export type { IconNode, LucideIconData, LucideIconNode } from './draw.js'
type Text = string | number | Binding
/** The names that React gives to the attributes of a line. */
type ReactNames = 'strokeLinecap' | 'strokeLinejoin' | 'strokeDasharray' | 'strokeDashoffset' | 'strokeMiterlimit' | 'strokeOpacity' | 'fillOpacity' | 'fillRule' | 'vectorEffect'
export interface LucideProps extends Omit<Attrs, 'size' | 'color' | 'class' | 'children'>, Partial<Record<ReactNames, Text>> {
  /** 24 when nothing says another one. */
  size?: Text | undefined
  color?: string | Binding | undefined
  strokeWidth?: Text | undefined
  /** The line keeps its width when size changes. */
  absoluteStrokeWidth?: boolean | undefined
  /** The line keeps its width when anything changes the size, such as CSS. */
  nonScalingStroke?: boolean | undefined
  class?: string | Binding | undefined
  className?: string | Binding | undefined
  children?: Child
}
export type LucideIcon = (props: LucideProps) => HTMLElement

const usual = /* @__PURE__ */ createContext<Look>({})
/** The look of the icons that view draws: withIcons({ size: 16 }, () => <Menu />). A property of an icon wins. */
export const withIcons = <R>(look: Look, view: () => R): R => usual.provide({ ...usual.use(), ...look }, view)

/** The same as run(…values), again each time that one of them changes. */
function joined(values: unknown[], run: (...values: unknown[]) => Primitive): Primitive | Binding {
  if (!values.some(isBinding)) return run(...values)
  return {
    subscribe(render) {
      const now = [...values]
      let ready = false
      const stops = values.map((value, at) =>
        isBinding(value)
          ? value.subscribe((next) => {
              now[at] = next
              if (ready) render(run(...now))
            })
          : undefined,
      )
      ready = true
      render(run(...now))
      return () => {
        for (const stop of stops) stop?.()
      }
    },
  }
}
/** strokeWidth -> stroke-width */
export const attribute = (name: string) => (/^(stroke|fill|clip)[A-Z]|^vectorEffect$/.test(name) ? name.replace(/[A-Z]/g, (letter) => '-' + letter.toLowerCase()) : name)

function draw(icon: AnyIcon, { size, color, width, height, strokeWidth, absoluteStrokeWidth, nonScalingStroke, class: own, className, children, ...rest }: LucideProps): HTMLElement {
  const look = usual.use()
  const wide = width ?? size ?? look.size ?? 24
  const line = strokeWidth ?? look.strokeWidth ?? 2
  const absolute = absoluteStrokeWidth ?? look.absoluteStrokeWidth
  const still = nonScalingStroke ?? look.nonScalingStroke ? { 'vector-effect': 'non-scaling-stroke' } : undefined
  const parts = (nodes: IconNode): Child[] => nodes.map(([tag, attrs, inner]) => h(tag, { ...still, ...attrs } as Attrs, ...parts(inner ?? [])))
  return h(
    'svg',
    {
      xmlns: 'http://www.w3.org/2000/svg',
      width: wide,
      height: height ?? size ?? look.size ?? 24,
      viewBox: boxOf(icon),
      fill: 'none',
      stroke: (color ?? look.color) || 'currentColor',
      'stroke-width': joined([wide, line], (wide, line) => lineOf(icon, wide, line, absolute)),
      'stroke-linecap': 'round',
      'stroke-linejoin': 'round',
      class: joined([own, className], (...names) => classOf(icon, look.className, ...names)),
      ...(isNamed(rest) ? {} : { 'aria-hidden': 'true' }),
      ...Object.fromEntries(Object.entries(rest).map(([name, value]) => [attribute(name), value])),
    } as Attrs,
    ...parts(partsOf(icon)),
    children,
  )
}
/** A component from one of the drawings of this package. */
export const icon = (drawing: Drawing): LucideIcon => (props) => draw(drawing, props ?? {})
/** An icon of yours, or of another set: createLucideIcon('Casa', [['path', { d: 'M3 9h18' }]]). */
export function createLucideIcon(name: string | LucideIconData, node?: IconNode, aliases?: readonly string[]): LucideIcon {
  const data = iconFrom(name, node, aliases)
  return (props) => draw(data, props ?? {})
}
/** Draws an icon without a component of its own: <Icon iconNode={bacon} />. */
export function Icon({ iconNode = [], icon = { node: iconNode }, ...props }: LucideProps & { iconNode?: IconNode; icon?: LucideIconData }): HTMLElement {
  return draw(icon, props)
}
