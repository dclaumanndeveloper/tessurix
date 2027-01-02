import { h, type Child } from '../runtime.js'
import { uiComponent } from '../runtime.js'
function renderInputGroup({
  children,
  label,
  prefix,
  suffix,
  orientation = 'horizontal',
}: {
  children: Child
  label: string
  prefix?: Child
  suffix?: Child
  orientation?: 'horizontal' | 'vertical'
}) {
  return (
    // biome-ignore lint/a11y/useSemanticElements: styled input adornment container, not a fieldset
    <div
      role="group"
      aria-label={label}
      class={(orientation === 'horizontal' ? 'tx-row' : 'tx-stack') + ' tx-input-group'}
    >
      {prefix}
      {children}
      {suffix}
    </div>
  )
}
export const InputGroup = uiComponent('input-group', renderInputGroup)
