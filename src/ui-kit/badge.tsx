import { uiComponent } from '../runtime.js'
import { h, type Attrs, type Child } from '../runtime.js'
const renderBadge = ({
  variant = 'outline',
  class: cls = '',
  ...props
}: Attrs & { variant?: 'default' | 'outline' | 'secondary' | 'destructive' | 'ghost' | 'link' }) => (
  <span {...props} data-variant={variant} class={'badge tx-badge ' + cls} />
)

export const Badge = uiComponent('badge', renderBadge)
