import { uiComponent } from '../runtime.js'
import { h, type Attrs } from '../runtime.js'

// biome-ignore lint/a11y/noLabelWithoutControl: primitive forwards for/htmlFor and children from caller
const renderLabel = ({ ...props }: Attrs): HTMLElement => <label {...props} class="tx-label" />

export const Label = uiComponent('label', renderLabel)
