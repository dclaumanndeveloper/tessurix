import { uiComponent } from '../runtime.js'
import { h, type Attrs, type Child } from '../runtime.js'

const renderLabel = ({ ...props }: Attrs): HTMLElement => <label {...props} class="tx-label" />

export const Label = uiComponent('label', renderLabel)
