import { h, type Attrs, type Child } from '../runtime.js'
import { uiComponent } from '../runtime.js'
function renderMessage({
  author,
  children,
  time,
  avatar,
  actions,
  attachments,
  own = false,
  busy = false,
}: {
  author: string
  children: Child
  time?: string
  avatar?: Child
  actions?: Child
  attachments?: Child
  own?: boolean
  busy?: boolean
}) {
  return (
    <article aria-label={author} aria-busy={busy} class="tx-stack">
      <div class="tx-row">
        {avatar}
        <strong>{author}</strong>
        {time && <time>{time}</time>}
      </div>
      {attachments}
      <div class={'tx-bubble ' + (own ? 'tx-own' : '')}>{children}</div>
      {actions && <div class="tx-row">{actions}</div>}
    </article>
  )
}
export const Message = uiComponent('message', renderMessage)
