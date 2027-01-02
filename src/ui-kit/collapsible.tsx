import { h, type Child } from '../runtime.js'
import { uiComponent } from '../runtime.js'
function renderCollapsible({
  title,
  children,
  open = false,
  disabled = false,
  onOpenChange,
}: {
  title: string
  children: Child
  open?: boolean
  disabled?: boolean
  onOpenChange?: (open: boolean) => void
}) {
  return (
    <details
      class="tx-disclosure"
      open={open}
      ref={(el) => {
        const listen = () => onOpenChange?.((el as HTMLDetailsElement).open)
        el.addEventListener('toggle', listen)
        return () => el.removeEventListener('toggle', listen)
      }}
    >
      {/* biome-ignore lint/a11y/noStaticElementInteractions: prevents toggling disabled summary */}
      <summary
        aria-disabled={disabled}
        tabindex={disabled ? -1 : 0}
        onClick={(e) => {
          if (disabled) e.preventDefault()
        }}
      >
        {title}
      </summary>
      {children}
    </details>
  )
}
export const Collapsible = uiComponent('collapsible', renderCollapsible)
