// The icons of Radix for React, with the names and the HTML of @radix-ui/react-icons.
import { createElement, type ForwardRefExoticComponent, forwardRef, type RefAttributes, type SVGAttributes } from 'react'

export type RadixPart = string | readonly [tag: string, attributes: Readonly<Record<string, string>>]
export interface IconProps extends SVGAttributes<SVGElement> {
  children?: never
  color?: string
}
export type RadixIcon = ForwardRefExoticComponent<IconProps & RefAttributes<SVGSVGElement>>

export const icon = (...parts: RadixPart[]): RadixIcon =>
  forwardRef(({ color = 'currentColor', ...props }, ref) =>
    createElement(
      'svg',
      { width: '15', height: '15', viewBox: '0 0 15 15', fill: 'none', xmlns: 'http://www.w3.org/2000/svg', ...props, ref },
      ...parts.map((part) => {
        const [tag, { 'fill-rule': fillRule, 'clip-rule': clipRule, ...attrs }] = typeof part === 'string' ? (['path', { d: part, 'fill-rule': 'evenodd', 'clip-rule': 'evenodd' }] as const) : part
        return createElement(tag, { ...attrs, fillRule, clipRule, fill: color })
      }),
    ),
  )
