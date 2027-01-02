import { uiComponent } from '../runtime.js'
import { h, type Attrs } from '../runtime.js'

const renderSwitch = ({ label, ...props }: Attrs & { label: string }): HTMLElement => (
  <label class="tx-row">
    {/* biome-ignore lint/a11y/useAriaPropsForRole: native checkbox maintains checked state */}
    <input {...props} type="checkbox" role="switch" class="tx-switch" />
    {label}
  </label>
)

export const Switch = uiComponent('switch', renderSwitch)
