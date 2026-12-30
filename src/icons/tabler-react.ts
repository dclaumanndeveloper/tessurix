// The icons of Tabler for React, with the names and the HTML of @tabler/icons-react.
import { type ComponentPropsWithoutRef, createElement, type ForwardRefExoticComponent, forwardRef, type FunctionComponent, type RefAttributes } from 'react'
import type { Part } from './native.js'
import { type TablerDrawing, tablerParts } from './tabler-parts.js'

export type IconNode = readonly Part[]
export interface IconProps extends Partial<Omit<ComponentPropsWithoutRef<'svg'>, 'stroke'>> {
  /** 24 when nothing says another one. */
  size?: string | number | undefined
  /** The width of the line, which is 2. */
  stroke?: string | number | undefined
  /** Becomes a <title> inside the icon. */
  title?: string | undefined
}
export type Icon = FunctionComponent<IconProps>
export type TablerIcon = ForwardRefExoticComponent<IconProps & RefAttributes<SVGSVGElement>>

function draw(filled: boolean, name: string, title: string, node: () => IconNode): TablerIcon {
  const View: TablerIcon = forwardRef(({ color = 'currentColor', size = 24, stroke = 2, title, className, children, ...rest }, ref) =>
    createElement(
      'svg',
      {
        ref,
        xmlns: 'http://www.w3.org/2000/svg',
        width: size,
        height: size,
        viewBox: '0 0 24 24',
        ...(filled ? { fill: color, stroke: 'none' } : { fill: 'none', stroke: color, strokeWidth: stroke, strokeLinecap: 'round', strokeLinejoin: 'round' }),
        // Some parts are painted with currentColor.
        color: color === 'currentColor' ? undefined : color,
        className: ['tabler-icon', 'tabler-icon-' + name, className].filter(Boolean).join(' '),
        ...rest,
      },
      title ? createElement('title', null, title) : null,
      ...node().map(([tag, attrs]) => createElement(tag, attrs)),
      children,
    ),
  )
  View.displayName = title
  return View
}
export const icon = ([name, filled, parts]: TablerDrawing): TablerIcon => draw(!!filled, name, name.replace(/(^|-)(\w)/g, (_, __, letter: string) => letter.toUpperCase()), () => tablerParts(parts))
/** An icon of yours: createReactComponent('outline', 'casa', 'Casa', [['path', { d: 'M3 9h18' }]]). */
export const createReactComponent = (type: 'outline' | 'filled', iconName: string, iconNamePascal: string, iconNode: IconNode): TablerIcon => draw(type === 'filled', iconName, iconNamePascal, () => iconNode)
