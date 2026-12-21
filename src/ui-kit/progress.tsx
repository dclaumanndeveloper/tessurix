import { h, type Attrs, type Child } from '../runtime.js'
import { uiComponent } from '../runtime.js'
function renderProgress({
  label,
  value,
  max = 100,
  showValue = false,
}: {
  label: string
  value?: number
  max?: number
  showValue?: boolean
}) {
  return (
    <label class="tx-field">
      {label}
      {showValue && value !== undefined && (
        <span aria-hidden="true">{Math.round((value / max) * 100)}%</span>
      )}
      <progress value={value} max={max} />
    </label>
  )
}
export const Progress = uiComponent('progress', renderProgress)
