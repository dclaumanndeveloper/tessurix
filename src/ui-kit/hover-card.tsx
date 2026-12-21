import { h, type Attrs, type Child } from '../runtime.js'
import { uiComponent } from '../runtime.js'
function renderHoverCard({
  id,
  trigger,
  children,
  openDelay = 300,
  closeDelay = 150,
}: {
  id: string
  trigger: string
  children: Child
  openDelay?: number
  closeDelay?: number
}) {
  function setup(root: HTMLElement) {
    const card = root.querySelector<HTMLElement>('[popover]')!
    let timer: ReturnType<typeof setTimeout>
    const controller = new AbortController(),
      opts = { signal: controller.signal }
    const open = () => {
      clearTimeout(timer)
      timer = setTimeout(() => {
        if (!card.matches(':popover-open')) card.showPopover()
      }, openDelay)
    }
    const close = () => {
      clearTimeout(timer)
      timer = setTimeout(() => {
        if (!root.matches(':focus-within') && card.matches(':popover-open')) card.hidePopover()
      }, closeDelay)
    }
    root.addEventListener('pointerenter', open, opts)
    root.addEventListener('pointerleave', close, opts)
    root.addEventListener('focusout', close, opts)
    root.addEventListener(
      'keydown',
      (e) => {
        if (e.key === 'Escape') clearTimeout(timer)
      },
      opts,
    )
    root.addEventListener('click', () => clearTimeout(timer), opts)
    return () => {
      controller.abort()
      clearTimeout(timer)
    }
  }
  return (
    <div class="tx-anchor" ref={setup}>
      <button class="tx-btn outline" type="button" popovertarget={id}>
        {trigger}
      </button>
      <div class="tx-panel tx-float" id={id} popover="auto">
        {children}
      </div>
    </div>
  )
}
export const HoverCard = uiComponent('hover-card', renderHoverCard)
