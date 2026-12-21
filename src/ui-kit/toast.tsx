import { h, type Attrs, type Child } from '../runtime.js'
import { uiComponent } from '../runtime.js'
function renderToast({
  children,
  onDismiss,
  action,
  duration = 0,
  variant = 'default',
}: {
  children: Child
  onDismiss?: () => void
  action?: Child
  duration?: number
  variant?: 'default' | 'destructive'
}) {
  function setup(el: HTMLElement) {
    let timer: ReturnType<typeof setTimeout> | undefined
    function dismiss() {
      clearTimeout(timer)
      if (el.hidden) return
      el.hidden = true
      onDismiss?.()
    }
    const pause = () => clearTimeout(timer)
    const resume = () => {
      pause()
      if (duration > 0 && !el.matches(':hover,:focus-within'))
        timer = setTimeout(dismiss, Math.max(5000, duration))
    }
    const controller = new AbortController(),
      opts = { signal: controller.signal }
    el.querySelector('[data-dismiss]')!.addEventListener('click', dismiss, opts)
    el.addEventListener('pointerenter', pause, opts)
    el.addEventListener('pointerleave', resume, opts)
    el.addEventListener('focusin', pause, opts)
    el.addEventListener(
      'focusout',
      () =>
        queueMicrotask(() => {
          if (!controller.signal.aborted) resume()
        }),
      opts,
    )
    el.addEventListener(
      'keydown',
      (e) => {
        if (e.key === 'Escape') dismiss()
      },
      opts,
    )
    resume()
    return () => {
      pause()
      controller.abort()
    }
  }
  return (
    <div class="tx-panel tx-row" ref={setup}>
      <span role={variant === 'destructive' ? 'alert' : 'status'}>{children}</span>
      {action}
      <button data-dismiss="" type="button" class="tx-btn ghost" aria-label="Dispensar">
        ×
      </button>
    </div>
  )
}
export const Toast = uiComponent('toast', renderToast)
