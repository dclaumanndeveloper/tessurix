// The icons of Radix without React. The drawings are in radix.json, from the project of Radix. See LICENSE-radix.txt.
import { type Attrs, type Binding, type Child, h } from '../runtime.js'
import { attribute } from './icon.js'

/** An element of the icon. A text is the d of a <path> with the even-odd rule, as almost all of them. */
export type RadixPart = string | readonly [tag: string, attributes: Readonly<Record<string, string>>]

export interface IconProps extends Omit<Attrs, 'color' | 'class' | 'children'> {
  color?: string | Binding | undefined
  class?: string | Binding | undefined
  className?: string | Binding | undefined
}
export type RadixIcon = (props: IconProps) => HTMLElement

export const icon =
  (...parts: RadixPart[]): RadixIcon =>
  ({ color = 'currentColor', class: own, className, ...rest } = {}) =>
    h(
      'svg',
      {
        width: '15',
        height: '15',
        viewBox: '0 0 15 15',
        fill: 'none',
        xmlns: 'http://www.w3.org/2000/svg',
        ...(own ?? className ? { class: own ?? className } : {}),
        ...Object.fromEntries(Object.entries(rest).map(([name, value]) => [attribute(name), value])),
      } as Attrs,
      ...parts.map((part): Child => {
        const [tag, attrs] = typeof part === 'string' ? (['path', { d: part, 'fill-rule': 'evenodd', 'clip-rule': 'evenodd' }] as const) : part
        return h(tag, { ...attrs, fill: color } as Attrs)
      }),
    )
