import { h, type Attrs, type Child } from '../runtime.js'
import { uiComponent } from '../runtime.js'
function renderAspectRatio({
  children,
  ratio = 'video',
}: {
  children: Child
  ratio?: 'video' | 'square' | 'photo' | number
}) {
  if (typeof ratio === 'number' && (!Number.isFinite(ratio) || ratio <= 0))
    throw Error('Invalid aspect ratio')
  return (
    <div
      class={
        'tx-ratio ' +
        (ratio === 'video' ? 'aspect-video' : ratio === 'square' ? 'aspect-square' : 'aspect-[4/3]')
      }
      ref={(el) => {
        if (typeof ratio === 'number') el.style.aspectRatio = String(ratio)
      }}
    >
      {children}
    </div>
  )
}
export const AspectRatio = uiComponent('aspect-ratio', renderAspectRatio)
