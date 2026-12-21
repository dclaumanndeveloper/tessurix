import { h, type Attrs, type Child } from '../runtime.js'
import { uiComponent } from '../runtime.js'
function renderSkeleton({
  label = 'Carregando',
  shape = 'line',
  count = 1,
}: {
  label?: string
  shape?: 'line' | 'circle' | 'panel'
  count?: number
}) {
  return (
    <div role="status" class="tx-stack">
      <span class="sr-only">{label}</span>
      {Array.from({ length: count }, () => (
        <div data-shape={shape} class="tx-skeleton" />
      ))}
    </div>
  )
}
export const Skeleton = uiComponent('skeleton', renderSkeleton)
