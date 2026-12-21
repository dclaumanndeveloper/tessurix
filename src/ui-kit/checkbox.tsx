import { uiComponent } from '../runtime.js'
import { h, type Attrs, type Child } from '../runtime.js'
const renderCheckbox = ({
  label,
  indeterminate = false,
  ref,
  ...props
}: Attrs & { label: string; indeterminate?: boolean }) => (
  <label class="tx-row">
    <input
      {...props}
      type="checkbox"
      ref={(el) => {
        ;(el as HTMLInputElement).indeterminate = indeterminate
        return ref?.(el)
      }}
    />
    {label}
  </label>
)

export const Checkbox = uiComponent('checkbox', renderCheckbox)
