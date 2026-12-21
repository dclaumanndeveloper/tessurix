import { uiComponent } from '../runtime.js'
import { h, type Attrs, type Child } from '../runtime.js'
function renderSlider({
  label,
  range,
  orientation = 'horizontal',
  onValuesChange,
  ...props
}: Attrs & {
  label: string
  range?: [number, number]
  orientation?: 'horizontal' | 'vertical'
  onValuesChange?: (values: number[]) => void
}) {
  function change(event: Event) {
    const input = event.currentTarget as HTMLInputElement
    const nodes = Array.from(input.closest('[data-slider]')!.querySelectorAll('input'))
    if (nodes.length === 2) {
      nodes[0]!.max = nodes[1]!.value
      nodes[1]!.min = nodes[0]!.value
    }
    props.onInput?.(event)
    onValuesChange?.(nodes.map((el) => el.valueAsNumber))
  }
  return (
    <div data-slider={orientation} class="tx-stack">
      {(range ?? [props.value]).map((v, i) => (
        <label class="tx-field">
          {label}
          {range ? (i ? ' máximo' : ' mínimo') : null}
          <input
            {...props}
            id={i && props.id ? props.id + '-end' : props.id}
            value={v}
            min={i && range ? range[0] : props.min}
            max={!i && range ? range[1] : props.max}
            type="range"
            class="tx-range"
            onInput={change}
          />
        </label>
      ))}
    </div>
  )
}

export const Slider = uiComponent('slider', renderSlider)
