import { h, type Attrs, type Child } from '../runtime.js'
import { uiComponent } from '../runtime.js'
function renderTooltip({
  id,
  trigger,
  children,
  delay = 300,
  side = 'bottom',
}: {
  id: string
  trigger: string
  children: Child
  delay?: number
  side?: 'top' | 'bottom' | 'left' | 'right'
}) {
  function setup(el: HTMLElement) {
    const btn = el.querySelector('button')!,
      tip = el.querySelector<HTMLElement>('[role=tooltip]')!
    let timer: ReturnType<typeof setTimeout>
    const controller = new AbortController(),
      opts = { signal: controller.signal }
    function open() {
      clearTimeout(timer)
      if (!tip.matches(':popover-open')) tip.showPopover()
    }
    function close() {
      clearTimeout(timer)
      if (tip.matches(':popover-open')) tip.hidePopover()
    }
    el.addEventListener(
      'pointerenter',
      () => {
        clearTimeout(timer)
        timer = setTimeout(open, delay)
      },
      opts,
    )
    el.addEventListener(
      'pointerleave',
      () => {
        if (!el.matches(':focus-within')) close()
      },
      opts,
    )
    btn.addEventListener('focus', open, opts)
    btn.addEventListener('blur', close, opts)
    btn.addEventListener(
      'keydown',
      (e) => {
        if (e.key === 'Escape') close()
      },
      opts,
    )
    return () => {
      clearTimeout(timer)
      controller.abort()
    }
  }
  return (
    <div class="tx-anchor" ref={setup}>
      <button type="button" class="tx-btn outline" aria-describedby={id}>
        {trigger}
      </button>
      <div id={id} popover="auto" data-side={side} role="tooltip" class="tx-panel tx-float">
        {children}
      </div>
    </div>
  )
}
export const Tooltip = uiComponent('tooltip', renderTooltip)
