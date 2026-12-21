import { uiComponent } from '../runtime.js'
import { h, type Attrs, type Child } from '../runtime.js'

const renderInput = ({ class: cls = '', type = 'text', ...props }: Attrs): HTMLElement => (
  <input {...props} type={type} class={'tx-input ' + cls} />
)

export const Input = uiComponent('input', renderInput)
