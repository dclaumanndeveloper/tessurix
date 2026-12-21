import { uiComponent } from '../runtime.js'
import { h, type Attrs, type Child } from '../runtime.js'

const renderToggle = ({
  children,
  pressed = false,
  controlled,
  onPressedChange,
  disabled,
}: {
  children: Child
  controlled?: import('../runtime.js').Binding
  pressed?: boolean
  onPressedChange?: (pressed: boolean) => void
  disabled?: boolean
}): HTMLElement => (
  <button
    type="button"
    class="tx-btn outline"
    disabled={disabled}
    aria-pressed={pressed}
    ref={(el) => controlled?.subscribe((value) => el.setAttribute('aria-pressed', String(value)))}
    onClick={(e) => {
      const btn = e.currentTarget as HTMLElement
      const next = btn.getAttribute('aria-pressed') !== 'true'
      if (!controlled) btn.setAttribute('aria-pressed', String(next))
      onPressedChange?.(next)
    }}
  >
    {children}
  </button>
)

export const Toggle = uiComponent('toggle', renderToggle)
