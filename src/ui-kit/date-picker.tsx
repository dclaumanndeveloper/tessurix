import { uiComponent } from '../runtime.js'
import { h, type Attrs } from '../runtime.js'
import { Calendar, type CalendarProps } from './calendar.js'
function renderDatePicker({
  label,
  range = false,
  calendar,
  endValue,
  onRangeChange,
  ...props
}: Attrs & {
  label: string
  range?: boolean
  calendar?: Omit<CalendarProps, 'label'> & { id: string }
  endValue?: string
  onRangeChange?: (from: string, to: string) => void
}) {
  if (calendar) {
    const { id, onSelectionChange, ...options } = calendar
    const mode = range ? 'range' : (calendar.mode ?? 'single')
    let trigger: HTMLElement
    return (
      <div class="tx-anchor">
        <button
          type="button"
          class="tx-btn outline"
          disabled={props.disabled}
          popovertarget={id}
          aria-haspopup="dialog"
          ref={(el) => {
            trigger = el
          }}
        >
          {label}{' '}
          <span>
            {(calendar.selected ?? [calendar.value, calendar.endValue]).filter(Boolean).join(' – ')}
          </span>
        </button>
        <div
          id={id}
          role="dialog"
          aria-label={label}
          class="tx-panel tx-picker"
          popover="auto"
          ref={(el) => {
            const focus = () => {
              if (el.matches(':popover-open'))
                el.querySelector<HTMLElement>('[data-date][tabindex="0"]')?.focus()
            }
            el.addEventListener('toggle', focus)
            return () => el.removeEventListener('toggle', focus)
          }}
        >
          <Calendar
            {...options}
            label={label}
            mode={mode}
            onSelectionChange={(dates) => {
              trigger.querySelector('span')!.textContent = dates.join(' – ')
              if (mode === 'single' || (mode === 'range' && dates.length === 2)) {
                ;(trigger.nextElementSibling as HTMLElement).hidePopover()
                trigger.focus()
                if (mode === 'range') onRangeChange?.(dates[0]!, dates[1]!)
              }
              onSelectionChange?.(dates)
            }}
          />
        </div>
      </div>
    )
  }
  if (!range)
    return (
      <label class="tx-field">
        {label}
        <input {...props} class="tx-input" type="date" />
      </label>
    )
  function change(event: Event) {
    const parent = (event.currentTarget as HTMLElement).closest('fieldset')!
    const [start, end] = Array.from(parent.querySelectorAll('input'))
    if (!start || !end) return
    end.min = start.value || String(props.min ?? '')
    if (start.validity.valid && end.validity.valid) onRangeChange?.(start.value, end.value)
    props.onChange?.(event)
  }
  return (
    <fieldset class="tx-stack">
      <legend>{label}</legend>
      <label class="tx-field">
        Início
        <input {...props} class="tx-input" type="date" onChange={change} />
      </label>
      <label class="tx-field">
        Fim
        <input
          type="date"
          name={props.name ? props.name + 'End' : undefined}
          class="tx-input"
          disabled={props.disabled}
          required={props.required}
          min={(props.value as Exclude<Attrs['value'], readonly string[]>) ?? props.min}
          max={props.max}
          value={endValue}
          onChange={change}
        />
      </label>
    </fieldset>
  )
}

export const DatePicker = uiComponent('date-picker', renderDatePicker)
