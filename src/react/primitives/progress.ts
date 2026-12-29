import { el, type Of, part, type Part, parts } from './base.js'

interface State {
  value: number | null
  max: number
}
const [provide, useProgress] = /* @__PURE__ */ parts<State>('Progress')
const dataOf = ({ value, max }: State) => ({ 'data-state': value === null ? 'indeterminate' : value === max ? 'complete' : 'loading', 'data-value': value ?? undefined, 'data-max': max })
const isValid = (value: unknown, max: number): value is number => typeof value === 'number' && value >= 0 && value <= max

export interface ProgressProps extends Of<'div'> {
  /** null while the amount is unknown. */
  value?: number | null | undefined
  max?: number | undefined
  getValueLabel?: ((value: number, max: number) => string) | undefined
}
export const Progress: Part<ProgressProps> = /* @__PURE__ */ part('Progress', ({ value: given = null, max: limit, getValueLabel = (value: number, max: number) => `${Math.round((value / max) * 100)}%`, ...props }) => {
  const max = typeof limit === 'number' && limit > 0 ? limit : 100
  if (limit !== undefined && max !== limit) console.error(`Progress: max is ${limit}, and it must be a number greater than 0. Using 100.`)
  const value = isValid(given, max) ? given : null
  if (value !== given) console.error(`Progress: value is ${given}, and it must be a number from 0 to ${max}, or null.`)
  const state = { value, max }
  return provide(
    state,
    el('div', { 'aria-valuemax': max, 'aria-valuemin': 0, 'aria-valuenow': value ?? undefined, 'aria-valuetext': value === null ? undefined : getValueLabel(value, max), role: 'progressbar', ...dataOf(state), ...props }),
  )
})
export type ProgressIndicatorProps = Of<'div'>
export const ProgressIndicator: Part<ProgressIndicatorProps> = /* @__PURE__ */ part('ProgressIndicator', (props) => el('div', { ...dataOf(useProgress('ProgressIndicator')), ...props }))
export { Progress as Root, ProgressIndicator as Indicator }
