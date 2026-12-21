import { uiComponent } from '../runtime.js'
import { h, type Attrs, type Child } from '../runtime.js'

const renderTextarea = ({
  class: cls = '',
  children,
  ...props
}: Omit<Attrs, 'value' | 'children'> & { children?: string }): HTMLElement => (
  <textarea {...props} class={'tx-input ' + cls}>
    {children}
  </textarea>
)

export const Textarea = uiComponent('textarea', renderTextarea)
