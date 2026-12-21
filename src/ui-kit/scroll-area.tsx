import { h, type Attrs, type Child } from '../runtime.js'
import { uiComponent } from '../runtime.js'
function renderScrollArea({
  label,
  children,
  orientation = 'vertical',
}: {
  label: string
  children: Child
  orientation?: 'vertical' | 'horizontal' | 'both'
}) {
  return (
    <div tabindex={0} role="region" aria-label={label} class="tx-scroll" data-axis={orientation}>
      {children}
    </div>
  )
}
export const ScrollArea = uiComponent('scroll-area', renderScrollArea)
