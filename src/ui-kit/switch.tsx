import { uiComponent } from '../runtime.js'
import { h, type Attrs, type Child } from '../runtime.js'

const renderSwitch = ({ label, ...props }: Attrs & { label: string }): HTMLElement => (
  <label class="tx-row">
    <input {...props} type="checkbox" role="switch" class="tx-switch" />
    {label}
  </label>
)

export const Switch = uiComponent('switch', renderSwitch)
