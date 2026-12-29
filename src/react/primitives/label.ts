import type { MouseEvent } from 'react'
import { el, type Of, part, type Part } from './base.js'

export type LabelProps = Of<'label'>
/** A <label> whose text is not selected by a double click. */
export const Label: Part<LabelProps> = /* @__PURE__ */ part('Label', ({ onMouseDown, ...props }) =>
  el('label', {
    ...props,
    onMouseDown: (event: MouseEvent<HTMLLabelElement>) => {
      if ((event.target as Element).closest('button, input, select, textarea')) return
      onMouseDown?.(event)
      if (!event.defaultPrevented && event.detail > 1) event.preventDefault()
    },
  }),
)
export { Label as Root }
