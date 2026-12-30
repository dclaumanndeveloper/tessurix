// The icons of Heroicons for React, with the names and the HTML of @heroicons/react.
import { createElement, type ForwardRefExoticComponent, forwardRef, type PropsWithoutRef, type RefAttributes, type SVGProps } from 'react'
import { heroParts, type HeroPart } from './hero-parts.js'

export type Heroicon = ForwardRefExoticComponent<PropsWithoutRef<SVGProps<SVGSVGElement>> & { title?: string | undefined; titleId?: string | undefined } & RefAttributes<SVGSVGElement>>

/** size: of the drawing. line: the width of the line, in the outlined ones. classic: of version 1. */
export const heroicons =
  (size: number, line?: number, classic?: boolean) =>
  (parts: readonly HeroPart[]): Heroicon =>
    forwardRef(({ title, titleId, ...props }, ref) =>
      createElement(
        'svg',
        {
          xmlns: 'http://www.w3.org/2000/svg',
          fill: line ? 'none' : 'currentColor',
          viewBox: `0 0 ${size} ${size}`,
          ...(line ? { strokeWidth: line, stroke: 'currentColor' } : {}),
          'aria-hidden': 'true',
          ref,
          ...(classic ? { title, ...(titleId === undefined ? {} : { titleId }) } : { 'data-slot': 'icon', 'aria-labelledby': titleId }),
          ...props,
        },
        title && !classic ? createElement('title', { id: titleId }, title) : null,
        ...heroParts(parts, line).map(([tag, attrs]) => createElement(tag, attrs)),
      ),
    )
