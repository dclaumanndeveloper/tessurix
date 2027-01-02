import { h, type Child } from '../runtime.js'
import { uiComponent } from '../runtime.js'
function renderButtonGroup({
  label,
  children,
  orientation = 'horizontal',
}: {
  label: string
  children: Child
  orientation?: 'horizontal' | 'vertical'
}) {
  return (
    // biome-ignore lint/a11y/useSemanticElements: visual button group container, not a form fieldset
    <div role="group" aria-label={label} class={orientation === 'horizontal' ? 'tx-row' : 'tx-stack'}>
      {children}
    </div>
  )
}
export const ButtonGroup = uiComponent('button-group', renderButtonGroup)
