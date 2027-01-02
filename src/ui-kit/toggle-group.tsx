import { uiComponent } from '../runtime.js'
import { h } from '../runtime.js'
function renderToggleGroup({
  label,
  options,
  onChange,
  type = 'multiple',
  orientation = 'horizontal',
  value = [],
  disabled = [],
}: {
  label: string
  options: string[]
  onChange?: (values: string[]) => void
  type?: 'single' | 'multiple'
  orientation?: 'horizontal' | 'vertical'
  value?: string[]
  disabled?: string[]
}) {
  const first = options.findIndex((o) => !disabled.includes(o))
  return (
    // biome-ignore lint/a11y/useSemanticElements: visual toggle button toolbar group, not a form fieldset
    <div
      role="group"
      aria-label={label}
      class={orientation === 'vertical' ? 'tx-stack' : 'tx-row'}
      onKeyDown={(e) => {
        const group = e.currentTarget as HTMLElement
        const nodes = Array.from(group.querySelectorAll<HTMLButtonElement>('button:enabled'))
        const delta =
          orientation === 'vertical'
            ? e.key === 'ArrowDown'
              ? 1
              : e.key === 'ArrowUp'
                ? -1
                : 0
            : (e.key === 'ArrowRight' ? 1 : e.key === 'ArrowLeft' ? -1 : 0) *
              (getComputedStyle(group).direction === 'rtl' ? -1 : 1)
        if (!delta && !['Home', 'End'].includes(e.key)) return
        e.preventDefault()
        nodes[
          e.key === 'Home'
            ? 0
            : e.key === 'End'
              ? nodes.length - 1
              : (nodes.indexOf(e.target as HTMLButtonElement) + delta + nodes.length) % nodes.length
        ]?.focus()
      }}
    >
      {options.map((opt, i) => (
        <button
          type="button"
          tabindex={i === first ? 0 : -1}
          disabled={disabled.includes(opt)}
          class="tx-btn outline"
          aria-pressed={value.includes(opt)}
          onFocus={(e) => {
            const btn = e.currentTarget as HTMLElement
            btn
              .parentElement!.querySelectorAll('button')
              .forEach((b) => (b.tabIndex = b === btn ? 0 : -1))
          }}
          onClick={(e) => {
            const b = e.currentTarget as HTMLElement
            const next = b.getAttribute('aria-pressed') !== 'true'
            if (type === 'single')
              b.parentElement!.querySelectorAll('button').forEach((x) =>
                x.setAttribute('aria-pressed', 'false'),
              )
            b.setAttribute('aria-pressed', String(next))
            onChange?.(
              Array.from(
                b.parentElement!.querySelectorAll('[aria-pressed=true]'),
                (n) => n.textContent ?? '',
              ),
            )
          }}
        >
          {opt}
        </button>
      ))}
    </div>
  )
}

export const ToggleGroup = uiComponent('toggle-group', renderToggleGroup)
