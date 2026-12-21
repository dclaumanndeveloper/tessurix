import { uiComponent } from '../runtime.js'
import { h, type Attrs, type Child } from '../runtime.js'
const renderCard = ({
  class: cls = '',
  size = 'default',
  heading,
  description,
  action,
  footer,
  children,
  ...props
}: Attrs & {
  size?: 'sm' | 'default'
  heading?: Child
  description?: Child
  action?: Child
  footer?: Child
}) => (
  <section {...props} data-size={size} class={'card tx-card ' + cls}>
    {(heading || action) && (
      <header class="tx-row">
        {heading && <h2>{heading}</h2>}
        {action}
      </header>
    )}
    {description && <p>{description}</p>}
    {children}
    {footer && <footer>{footer}</footer>}
  </section>
)

export const Card = uiComponent('card', renderCard)
