import { h, type Attrs, type Child } from '../runtime.js'
import { uiComponent } from '../runtime.js'
function renderRadioGroup({
  name,
  label,
  options,
  value,
  onChange,
  disabled = false,
  required,
  orientation = 'vertical',
}: {
  name: string
  label: string
  options: (string | { label: string; value: string; disabled?: boolean })[]
  value?: string
  onChange?: (v: string) => void
  disabled?: boolean
  required?: boolean
  orientation?: 'horizontal' | 'vertical'
}) {
  return (
    <fieldset disabled={disabled} class={orientation === 'vertical' ? 'tx-stack' : 'tx-row'}>
      <legend>{label}</legend>
      {options.map((option) => {
        const o = typeof option === 'string' ? { value: option, label: option, disabled: false } : option
        return (
          <label class="tx-row">
            <input
              type="radio"
              name={name}
              value={o.value}
              checked={value === o.value}
              disabled={o.disabled}
              required={required}
              onChange={() => onChange?.(o.value)}
            />
            {o.label}
          </label>
        )
      })}
    </fieldset>
  )
}
export const RadioGroup = uiComponent('radio-group', renderRadioGroup)
