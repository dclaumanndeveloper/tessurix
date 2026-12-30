// The icons of Tabler without React. The drawings are in tabler.json, from the project of Tabler. See LICENSE-tabler.txt.
import { type Binding, type Child, h } from '../runtime.js'
import { elements, joined, native, type Part, type SvgProps, type Text } from './native.js'
import { type TablerDrawing, tablerParts } from './tabler-parts.js'

export type IconNode = readonly Part[]
export interface IconProps extends Omit<SvgProps, 'stroke'> {
  /** 24 when nothing says another one. */
  size?: Text | undefined
  color?: string | Binding | undefined
  /** The width of the line, which is 2. */
  stroke?: Text | undefined
  /** Becomes a <title> inside the icon. */
  title?: string | Binding | undefined
  children?: Child
}
export type TablerIcon = (props: IconProps) => HTMLElement
export type Icon = TablerIcon

const draw =
  (filled: boolean, name: string, node: () => IconNode): TablerIcon =>
  ({ color = 'currentColor', size = 24, stroke = 2, title, class: own, className, children, ...rest } = {}) =>
    h(
      'svg',
      native({
        xmlns: 'http://www.w3.org/2000/svg',
        width: size,
        height: size,
        viewBox: '0 0 24 24',
        ...(filled ? { fill: color, stroke: 'none' } : { fill: 'none', stroke: color, 'stroke-width': stroke, 'stroke-linecap': 'round', 'stroke-linejoin': 'round' }),
        // Some parts are painted with currentColor.
        color: joined([color], (color) => (color === 'currentColor' ? null : (color as string))),
        class: joined([own, className], (...names) => ['tabler-icon', 'tabler-icon-' + name, ...names].filter(Boolean).join(' ')),
        ...rest,
      }),
      title ? h('title', {}, title) : null,
      ...elements(node()),
      children,
    )
export const icon = ([name, filled, parts]: TablerDrawing): TablerIcon => draw(!!filled, name, () => tablerParts(parts))
/** An icon of yours: createReactComponent('outline', 'casa', 'Casa', [['path', { d: 'M3 9h18' }]]). The name is the one of the original package. */
export const createReactComponent = (type: 'outline' | 'filled', iconName: string, _iconNamePascal: string, iconNode: IconNode): TablerIcon => draw(type === 'filled', iconName, () => iconNode)
