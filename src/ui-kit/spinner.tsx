import { h, type Attrs, type Child } from '../runtime.js'
import { uiComponent } from '../runtime.js'
function renderSpinner({
  label = 'Carregando',
  showLabel = true,
}: {
  label?: string
  showLabel?: boolean
}) {
  return (
    <span role="status" class="tx-row">
      <span aria-hidden="true" class="tx-spinner" />
      <span class={showLabel ? '' : 'sr-only'}>{label}</span>
    </span>
  )
}
export const Spinner = uiComponent('spinner', renderSpinner)
