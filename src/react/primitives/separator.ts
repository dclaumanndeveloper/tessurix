import { el, type Of, type Orientation, part, type Part } from './base.js'

export interface SeparatorProps extends Of<'div'> {
  orientation?: Orientation | undefined
  /** Only for the eyes: the screen reader does not announce it. */
  decorative?: boolean | undefined
}
export const Separator: Part<SeparatorProps> = /* @__PURE__ */ part('Separator', ({ decorative, orientation, ...props }) => {
  const vertical = orientation === 'vertical'
  return el('div', { 'data-orientation': vertical ? 'vertical' : 'horizontal', ...(decorative ? { role: 'none' } : { 'aria-orientation': vertical ? 'vertical' : undefined, role: 'separator' }), ...props })
})
export { Separator as Root }
