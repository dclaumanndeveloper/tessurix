import { createElement } from 'react'
import { el, type Of, part, type Part } from './base.js'

export interface AspectRatioProps extends Of<'div'> {
  /** Width divided by height, such as 16 / 9. */
  ratio?: number | undefined
}
export const AspectRatio: Part<AspectRatioProps> = /* @__PURE__ */ part('AspectRatio', ({ ratio = 1, style, ...props }) =>
  createElement(
    'div',
    { style: { position: 'relative', width: '100%', paddingBottom: `${100 / ratio}%` }, 'data-radix-aspect-ratio-wrapper': '' },
    el('div', { ...props, style: { ...style, position: 'absolute', top: 0, right: 0, bottom: 0, left: 0 } }),
  ),
)
export { AspectRatio as Root }
