// The icons of Heroicons without React. The drawings are in heroicons.json, from the project of Heroicons. See LICENSE-heroicons.txt.
import { type Attrs, type Binding, h } from '../runtime.js'
import { heroParts, type HeroPart } from './hero-parts.js'
import { elements, native, type SvgProps } from './native.js'

export interface HeroiconProps extends SvgProps {
  color?: string | Binding | undefined
  /** Becomes a <title> inside the icon. */
  title?: string | Binding | undefined
  /** The id of the <title>, which also names the icon. */
  titleId?: string | undefined
}
export type Heroicon = (props: HeroiconProps) => HTMLElement

/** size: of the drawing. line: the width of the line, in the outlined ones. classic: of version 1. */
export const heroicons =
  (size: number, line?: number, classic?: boolean) =>
  (parts: readonly HeroPart[]): Heroicon =>
  ({ title, titleId, class: own, className, ...rest } = {}) =>
    h(
      'svg',
      native({
        xmlns: 'http://www.w3.org/2000/svg',
        fill: line ? 'none' : 'currentColor',
        viewBox: `0 0 ${size} ${size}`,
        ...(line ? { 'stroke-width': line, stroke: 'currentColor' } : {}),
        'aria-hidden': 'true',
        ...(classic ? { title } : { 'data-slot': 'icon', 'aria-labelledby': titleId }),
        class: own ?? className,
        ...rest,
      }),
      title && !classic ? h('title', { id: titleId } as Attrs, title) : null,
      ...elements(heroParts(parts, line)),
    )
