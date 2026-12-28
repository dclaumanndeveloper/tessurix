import type { CSSProperties } from 'react'
import { el, type Of, part, type Part } from './base.js'

export const VISUALLY_HIDDEN_STYLES: Readonly<CSSProperties> = {
  position: 'absolute', border: 0, width: 1, height: 1, padding: 0, margin: -1, overflow: 'hidden', clip: 'rect(0, 0, 0, 0)', whiteSpace: 'nowrap', wordWrap: 'normal',
}
export type VisuallyHiddenProps = Of<'span'>
/** Only for the screen reader. */
export const VisuallyHidden: Part<VisuallyHiddenProps> = /* @__PURE__ */ part('VisuallyHidden', ({ style, ...props }) => el('span', { ...props, style: { ...VISUALLY_HIDDEN_STYLES, ...style } }))
export { VisuallyHidden as Root }
