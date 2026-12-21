import { h, type Attrs, type Child } from '../runtime.js'
import { uiComponent } from '../runtime.js'
function renderItem({
  title,
  children,
  media,
  action,
  href,
  variant = 'outline',
}: {
  title: string
  children?: Child
  media?: Child
  action?: Child
  href?: string
  variant?: 'outline' | 'muted' | 'default'
}) {
  return (
    <article class="tx-panel tx-row" data-variant={variant}>
      {media}
      <div class="flex-1">
        {href ? <a href={href}>{title}</a> : <strong>{title}</strong>}
        <div>{children}</div>
      </div>
      {action}
    </article>
  )
}
export const Item = uiComponent('item', renderItem)
