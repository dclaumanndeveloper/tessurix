import { h, type Attrs, type Child } from '../runtime.js'
import { uiComponent } from '../runtime.js'
import { Combobox, type ComboboxProps } from './combobox.js'
function renderSelect({
  custom,
  label,
  options,
  value,
  placeholder,
  ...props
}: Attrs & {
  custom?: Omit<ComboboxProps, 'options' | 'label'>
  label: string
  options: (string | { label: string; value: string; disabled?: boolean; group?: string })[]
}) {
  if (custom) return <Combobox {...custom} options={options} label={label} />
  const entries = options.map((o) =>
    typeof o === 'string' ? { label: o, value: o, group: '', disabled: false } : o,
  )
  const groups = new Map<string, typeof entries>()
  for (const entry of entries) {
    const key = entry.group ?? ''
    if (!groups.has(key)) groups.set(key, [])
    groups.get(key)!.push(entry)
  }
  function option(o: (typeof entries)[number]) {
    return (
      <option value={o.value} selected={value === o.value} disabled={o.disabled}>
        {o.label}
      </option>
    )
  }
  return (
    <label class="tx-field">
      {label}
      <select {...props} class={'tx-input tx-select ' + (props.class ?? '')}>
        {placeholder && (
          <option value="" selected={value === undefined} disabled>
            {placeholder}
          </option>
        )}
        {Array.from(groups, ([group, items]) =>
          group ? <optgroup label={group}>{items.map(option)}</optgroup> : items.map(option),
        )}
      </select>
    </label>
  )
}
export const Select = uiComponent('select', renderSelect)
