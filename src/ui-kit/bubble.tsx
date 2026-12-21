import { h, type Attrs, type Child } from '../runtime.js'
import { uiComponent } from '../runtime.js'
function renderBubble({
  children,
  own = false,
  variant = 'default',
  actions,
}: {
  children: Child
  own?: boolean
  variant?: 'default' | 'outline' | 'plain'
  actions?: Child
}) {
  return (
    <div class={'tx-bubble ' + (own ? 'tx-own' : '')} data-variant={variant}>
      {children}
      {actions && <div class="tx-row">{actions}</div>}
    </div>
  )
}
export const Bubble = uiComponent('bubble', renderBubble)
