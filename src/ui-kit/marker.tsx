import { h, type Attrs, type Child } from '../runtime.js'
import { uiComponent } from '../runtime.js'
function renderMarker({
  label,
  children,
  variant = 'status',
  busy = false,
}: {
  label: string
  children?: Child
  variant?: 'status' | 'note' | 'row' | 'separator'
  busy?: boolean
}) {
  return (
    <div
      class={'tx-row tx-marker ' + (variant === 'row' ? 'tx-panel' : '')}
      role={variant === 'status' ? 'status' : variant === 'separator' ? 'separator' : 'note'}
      aria-label={variant === 'separator' ? label : undefined}
    >
      {variant === 'separator' && <hr class="flex-1 tx-rule" />}
      {busy && <span class="tx-spinner" aria-hidden="true" />}
      <span>{label}</span>
      {children}
      {variant === 'separator' && <hr class="flex-1 tx-rule" />}
    </div>
  )
}
export const Marker = uiComponent('marker', renderMarker)
