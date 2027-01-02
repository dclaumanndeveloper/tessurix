import { h, type Child } from '../runtime.js'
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
    <section tabindex={0} aria-label={label} class="tx-scroll" data-axis={orientation}>
      {children}
    </section>
  )
}
export const ScrollArea = uiComponent('scroll-area', renderScrollArea)
