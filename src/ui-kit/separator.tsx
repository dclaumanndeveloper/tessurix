import { uiComponent } from '../runtime.js'
import { h, type Attrs, type Child } from '../runtime.js'
const renderSeparator = ({
  orientation = 'horizontal',
  decorative = true,
}: {
  orientation?: 'horizontal' | 'vertical'
  decorative?: boolean
}) => (
  <hr
    class="tx-rule"
    data-orientation={orientation}
    role={decorative ? 'none' : 'separator'}
    aria-orientation={decorative ? undefined : orientation}
  />
)

export const Separator = uiComponent('separator', renderSeparator)
