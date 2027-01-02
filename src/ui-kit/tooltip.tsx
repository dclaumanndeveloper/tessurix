import { h, type Child } from '../runtime.js'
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
    let leaveTimer: ReturnType<typeof setTimeout>
    const controller = new AbortController(),
      opts = { signal: controller.signal }
    function open() {
      clearTimeout(timer)
      clearTimeout(leaveTimer)
      if (!tip.matches(':popover-open')) tip.showPopover()
    }
    function close() {
      clearTimeout(timer)
      clearTimeout(leaveTimer)
      if (tip.matches(':popover-open')) tip.hidePopover()
    }
    function scheduleClose() {
      clearTimeout(timer)
      clearTimeout(leaveTimer)
      leaveTimer = setTimeout(() => {
        if (!el.matches(':focus-within') && !el.matches(':hover') && !tip.matches(':hover')) close()
      }, 150)
    }
    el.addEventListener(
      'pointerenter',
      () => {
        clearTimeout(leaveTimer)
        if (!tip.matches(':popover-open')) {
          clearTimeout(timer)
          timer = setTimeout(open, delay)
        }
      },
      opts,
    )
    tip.addEventListener(
      'pointerenter',
      () => {
        clearTimeout(leaveTimer)
      },
      opts,
    )
    el.addEventListener('pointerleave', scheduleClose, opts)
    tip.addEventListener('pointerleave', scheduleClose, opts)
    btn.addEventListener('focus', open, opts)
    btn.addEventListener('blur', close, opts)
    document.addEventListener(
      'keydown',
      (e) => {
        if (e.key === 'Escape' && tip.matches(':popover-open')) close()
      },
      opts,
    )
    return () => {
      clearTimeout(timer)
      clearTimeout(leaveTimer)
      controller.abort()
    }
  }
  return (
    <div class="tx-anchor" ref={setup}>
      <button type="button" class="tx-btn outline" aria-describedby={id}>
        {trigger}
      </button>
      <div id={id} popover="manual" data-side={side} role="tooltip" class="tx-panel tx-float">
        {children}
      </div>
    </div>
  )
}
export const Tooltip = uiComponent('tooltip', renderTooltip)
