import { h, type Attrs, type Child } from '../runtime.js'
import { uiComponent } from '../runtime.js'
function renderAlert({
  title,
  children,
  urgent = false,
  variant = 'default',
  icon,
  action,
}: {
  title: string
  children: Child
  urgent?: boolean
  variant?: 'default' | 'destructive'
  icon?: Child
  action?: Child
}) {
  return (
    <div class="tx-panel" data-variant={variant} role={urgent ? 'alert' : 'status'}>
      {icon}
      <strong>{title}</strong>
      <div>{children}</div>
      {action}
    </div>
  )
}
export const Alert = uiComponent('alert', renderAlert)
