import { h, type Attrs, type Child } from '../runtime.js'
import { uiComponent } from '../runtime.js'
function renderEmpty({
  title,
  children,
  media,
  action,
}: {
  title: string
  children?: Child
  media?: Child
  action?: Child
}) {
  return (
    <div class="tx-empty tx-stack">
      {media}
      <strong>{title}</strong>
      <div>{children}</div>
      {action}
    </div>
  )
}
export const Empty = uiComponent('empty', renderEmpty)
