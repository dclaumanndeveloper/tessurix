import { uiComponent } from '../runtime.js'
import { h, type Attrs, type Child } from '../runtime.js'

const renderNativeSelect = ({
  label,
  options,
  value,
  ...props
}: Attrs & { label: string; options: string[] }): HTMLElement => (
  <label class="tx-field">
    {label}
    <select {...props} class="tx-input ">
      {options.map((opt) => (
        <option value={opt} selected={value === opt}>
          {opt}
        </option>
      ))}
    </select>
  </label>
)

export const NativeSelect = uiComponent('native-select', renderNativeSelect)
