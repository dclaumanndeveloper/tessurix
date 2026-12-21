import { uiComponent } from '../runtime.js'
import { h, type Attrs, type Child } from '../runtime.js'

const renderField = ({
  id,
  label,
  hint,
  error,
  children,
}: {
  id: string
  label: string
  hint?: string
  error?: string
  children: Child
}): HTMLElement => (
  <div
    class="tx-field"
    ref={(el) => {
      const control = Array.from(el.querySelectorAll('[id]')).find((node) => node.id === id)
      if (!control) return
      const ids = new Set((control.getAttribute('aria-describedby') ?? '').split(/\s+/).filter(Boolean))
      if (hint) ids.add(id + '-hint')
      if (error) {
        ids.add(id + '-error')
        control.setAttribute('aria-invalid', 'true')
      }
      if (ids.size) control.setAttribute('aria-describedby', [...ids].join(' '))
    }}
  >
    <label for={id}>{label}</label>
    {children}
    {hint && <span id={id + '-hint'}>{hint}</span>}
    {error && (
      <span id={id + '-error'} role="alert">
        {error}
      </span>
    )}
  </div>
)

export const Field = uiComponent('field', renderField)
