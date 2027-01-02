import { h, type Child } from '../runtime.js'
import { uiComponent } from '../runtime.js'
function renderPopover({
  id,
  trigger,
  children,
  side = 'bottom',
  onOpenChange,
}: {
  id: string
  trigger: string
  children: Child
  side?: 'top' | 'bottom' | 'left' | 'right'
  onOpenChange?: (open: boolean) => void
}) {
  return (
    <div class="tx-anchor">
      <button
        type="button"
        class="tx-btn outline"
        popovertarget={id}
        aria-controls={id}
        aria-expanded="false"
      >
        {trigger}
      </button>
      {/* biome-ignore lint/a11y/useSemanticElements: popover panel container, not a form fieldset */}
      <div
        id={id}
        popover="auto"
        data-side={side}
        role="group"
        aria-label={trigger}
        class="tx-panel tx-float"
        ref={(el) => {
          const sync = () => {
            const open = el.matches(':popover-open')
            el.previousElementSibling?.setAttribute('aria-expanded', String(open))
            onOpenChange?.(open)
          }
          el.addEventListener('toggle', sync)
          return () => el.removeEventListener('toggle', sync)
        }}
      >
        {children}
      </div>
    </div>
  )
}
export const Popover = uiComponent('popover', renderPopover)
