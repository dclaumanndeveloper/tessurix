import { h, type Child } from '../runtime.js'
import { uiComponent } from '../runtime.js'
function renderResizable({
  first,
  second,
  panels = [first, second],
  orientation = 'horizontal',
  initial = 50,
  sizes,
  min = Math.min(20, 50 / panels.length),
  max = 100 - min,
  onResize,
  onSizesChange,
}: {
  first?: Child
  second?: Child
  panels?: Child[]
  orientation?: 'horizontal' | 'vertical'
  initial?: number
  sizes?: number[]
  min?: number
  max?: number
  onResize?: (size: number) => void
  onSizesChange?: (sizes: number[]) => void
}) {
  const vertical = orientation === 'vertical'
  const values =
    sizes?.slice() ??
    (panels.length === 2 ? [initial, 100 - initial] : panels.map(() => 100 / panels.length))
  if (
    values.length !== panels.length ||
    values.length < 2 ||
    values.some((v) => !(v >= min && v <= max)) ||
    Math.abs(values.reduce((a, b) => a + b, 0) - 100) > 0.001
  )
    throw Error('Invalid panel sizes')
  function setup(root: HTMLElement) {
    const handles = Array.from(root.querySelectorAll<HTMLElement>(':scope > [role=separator]'))
    const sign = !vertical && getComputedStyle(root).direction === 'rtl' ? -1 : 1
    function limits(i: number) {
      const sum = values[i]! + values[i + 1]!
      return { low: Math.max(min, sum - max), high: Math.min(max, sum - min), sum }
    }
    function draw() {
      root.style[vertical ? 'gridTemplateRows' : 'gridTemplateColumns'] = values
        .map((n) => 'minmax(0,' + n + 'fr)')
        .join(' 24px ')
      handles.forEach((el, i) => {
        const { low, high } = limits(i)
        for (const [key, v] of Object.entries({ min: low, max: high, now: values[i]! }))
          el.setAttribute('aria-value' + key, String(+v.toFixed(3)))
      })
    }
    draw()
    const clean = handles.map((el, i) => {
      function set(n: number) {
        const { low, high, sum } = limits(i)
        values[i] = Math.max(low, Math.min(high, n))
        values[i + 1] = sum - values[i]!
        draw()
        onResize?.(values[0]!)
        onSizesChange?.([...values])
      }
      function key(e: KeyboardEvent) {
        const step = (e.shiftKey ? 10 : 1) * sign
        const keys: Record<string, number> = {
          Home: 0,
          End: 100,
          [vertical ? 'ArrowDown' : 'ArrowRight']: values[i]! + step,
          [vertical ? 'ArrowUp' : 'ArrowLeft']: values[i]! - step,
        }
        if (Object.hasOwn(keys, e.key)) {
          e.preventDefault()
          set(keys[e.key]!)
        }
      }
      let origin = 0,
        start = 0
      const coord = (e: PointerEvent) => (vertical ? e.clientY : e.clientX)
      function down(e: PointerEvent) {
        origin = coord(e)
        start = values[i]!
        el.setPointerCapture(e.pointerId)
      }
      function move(e: PointerEvent) {
        if (el.hasPointerCapture(e.pointerId))
          set(
            start +
              (sign * 100 * (coord(e) - origin)) /
                Math.max(1, (vertical ? root.clientHeight : root.clientWidth) - 24 * handles.length),
          )
      }
      el.addEventListener('keydown', key)
      el.addEventListener('pointerdown', down)
      el.addEventListener('pointermove', move)
      return () => {
        el.removeEventListener('keydown', key)
        el.removeEventListener('pointerdown', down)
        el.removeEventListener('pointermove', move)
      }
    })
    return () => clean.forEach((f) => f())
  }
  return (
    <div class="tx-split" data-axis={orientation} ref={setup}>
      {panels.map((p, i) => [
        <div>{p}</div>,
        i < panels.length - 1 && (
          // biome-ignore lint/a11y/useSemanticElements: interactive resize handle with role=separator and aria-value*
          <span
            role="separator"
            aria-label={'Tamanho do painel ' + (i + 1)}
            tabindex={0}
            aria-orientation={vertical ? 'horizontal' : 'vertical'}
            aria-valuemin={min}
            aria-valuemax={max}
            aria-valuenow={values[i]}
          />
        ),
      ])}
    </div>
  )
}
export const Resizable = uiComponent('resizable', renderResizable)
