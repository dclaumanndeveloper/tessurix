import { createElement, Fragment, type FunctionComponent, type KeyboardEvent, type ReactNode } from 'react'
import { attribute, type Change, el, type Of, on, part, type Part, parts, Presence, useControlled } from './base.js'
import { type Checked, type Field, FieldInput, type FieldInputProps, stateOf, useField, useFieldButton, useFirst, useReset } from './field.js'

export type CheckedState = Checked
const [provide, useCheckbox] = /* @__PURE__ */ parts<Field & { set: Change<Checked> }>('Checkbox')

interface CheckboxProviderProps {
  checked?: CheckedState | undefined
  defaultChecked?: CheckedState | undefined
  onCheckedChange?(checked: CheckedState): void
  required?: boolean | undefined
  disabled?: boolean | undefined
  name?: string | undefined
  form?: string | undefined
  value?: string | number | readonly string[] | undefined
  children?: ReactNode
}
const CheckboxProvider: FunctionComponent<CheckboxProviderProps> = /* @__PURE__ */ part('CheckboxProvider', ({ checked: given, defaultChecked = false, onCheckedChange, children, ...options }) => {
  const [checked, set] = useControlled<Checked>(given, defaultChecked, onCheckedChange)
  const field = useField({ ...options, checked, initial: useFirst<Checked>(given, defaultChecked) })
  return provide({ ...field, set }, children)
})
type CheckboxTriggerProps = Omit<Of<'button'>, keyof CheckboxProviderProps> & { children?: ReactNode }
const CheckboxTrigger: Part<CheckboxTriggerProps> = /* @__PURE__ */ part('CheckboxTrigger', ({ onKeyDown, ...props }) => {
  const field = useCheckbox('CheckboxTrigger')
  const { checked, set } = field
  useReset(field, () => set(field.initial))
  const next = (before: Checked) => before === 'indeterminate' || !before
  return el(
    'button',
    useFieldButton(field, 'checkbox', () => ({ asked: next(checked), run: () => set(next) }), {
      'aria-required': field.required,
      ...props,
      // Only the space marks a checkbox.
      onKeyDown: on<KeyboardEvent<HTMLButtonElement>>(onKeyDown, (event) => {
        if (event.key === 'Enter') event.preventDefault()
      }),
    }),
  )
})
type CheckboxBubbleInputProps = FieldInputProps
const CheckboxBubbleInput: Part<CheckboxBubbleInputProps> = /* @__PURE__ */ part('CheckboxBubbleInput', (props) => createElement(FieldInput, { ...props, field: useCheckbox('CheckboxBubbleInput'), type: 'checkbox' }))
const Input = () => (useCheckbox('Checkbox').inForm ? createElement(CheckboxBubbleInput) : null)

export interface CheckboxProps extends Omit<Of<'button'>, 'checked' | 'defaultChecked'> {
  checked?: CheckedState | undefined
  defaultChecked?: CheckedState | undefined
  required?: boolean | undefined
  onCheckedChange?(checked: CheckedState): void
}
export const Checkbox: Part<CheckboxProps> = /* @__PURE__ */ part('Checkbox', ({ checked, defaultChecked, onCheckedChange, required, disabled, name, form, value, ...props }) =>
  createElement(CheckboxProvider, { checked, defaultChecked, onCheckedChange, required, disabled, name, form, value } as CheckboxProviderProps, createElement(Fragment, null, createElement(CheckboxTrigger, props), createElement(Input))),
)
export interface CheckboxIndicatorProps extends Of<'span'> {
  forceMount?: true | undefined
}
export const CheckboxIndicator: Part<CheckboxIndicatorProps> = /* @__PURE__ */ part('CheckboxIndicator', ({ forceMount, ...props }) => {
  const { checked, disabled } = useCheckbox('CheckboxIndicator')
  return createElement(Presence, { present: forceMount || !!checked, children: el('span', { 'data-state': stateOf(checked), 'data-disabled': attribute(disabled), ...props, style: { pointerEvents: 'none', ...props.style } }) })
})
export {
  Checkbox as Root, CheckboxBubbleInput as unstable_BubbleInput, CheckboxBubbleInput as unstable_CheckboxBubbleInput, CheckboxIndicator as Indicator, CheckboxProvider as unstable_CheckboxProvider, CheckboxProvider as unstable_Provider,
  CheckboxTrigger as unstable_CheckboxTrigger, CheckboxTrigger as unstable_Trigger,
}
export type { CheckboxProviderProps as unstable_CheckboxProviderProps, CheckboxTriggerProps as unstable_CheckboxTriggerProps, CheckboxBubbleInputProps as unstable_CheckboxBubbleInputProps }
