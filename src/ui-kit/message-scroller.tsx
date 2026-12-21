import { uiComponent } from '../runtime.js'
import { h, type Attrs, type Child } from '../runtime.js'

const renderMessageScroller = ({
  children,
  label = 'Mensagens',
}: {
  children: Child
  label?: string
}): HTMLElement => (
  <div
    role="log"
    aria-label={label}
    tabindex={0}
    class="tx-scroll tx-stack"
    ref={(el) => {
      let follow = true
      const update = () => {
        follow = el.scrollHeight - el.scrollTop - el.clientHeight < 24
      }
      const scroll = () => {
        if (follow) el.scrollTop = el.scrollHeight
      }
      const obs = new MutationObserver(scroll)
      obs.observe(el, { childList: true, subtree: true, characterData: true })
      el.addEventListener('scroll', update)
      queueMicrotask(scroll)
      return () => {
        obs.disconnect()
        el.removeEventListener('scroll', update)
      }
    }}
  >
    {children}
  </div>
)

export const MessageScroller = uiComponent('message-scroller', renderMessageScroller)
