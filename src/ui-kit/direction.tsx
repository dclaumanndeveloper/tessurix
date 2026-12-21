import { uiComponent } from '../runtime.js'
import { h, type Attrs, type Child } from '../runtime.js'

const renderDirection = ({
  dir,
  children,
}: {
  dir: 'rtl' | 'ltr' | 'auto'
  children: Child
}): HTMLElement => <div dir={dir}>{children}</div>

export const Direction = uiComponent('direction', renderDirection)
