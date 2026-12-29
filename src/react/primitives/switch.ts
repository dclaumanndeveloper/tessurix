import { createElement, Fragment, type FunctionComponent, type ReactNode } from 'react'
import { attribute, type Change, el, type Of, part, type Part, parts, useControlled } from './base.js'
import { type Field, FieldInput, type FieldInputProps, stateOf, useField, useFieldButton, useFirst, useReset } from './field.js'

const [provide, useSwitch] = /* @__PURE__ */ parts<Field & { set: Change<boolean> }>('Switch')

interface SwitchProviderProps {
  checked?: boolean | undefined
  defaultChecked?: boolean | undefined
  onCheckedChange?(checked: boolean): void
  required?: boolean | undefined
  disabled?: boolean | undefined
  name?: string | undefined
  form?: string | undefined
  value?: string | number | readonly string[] | undefined
  children?: ReactNode
}
const SwitchProvider: FunctionComponent<SwitchProviderProps> = /* @__PURE__ */ part('SwitchProvider', ({ checked: given, defaultChecked = false, onCheckedChange, children, ...options }) => {
  const [checked, set] = useControlled(given, defaultChecked, onCheckedChange)
  const field = useField({ ...options, checked, initial: useFirst(given, defaultChecked) })
  return provide({ ...field, set }, children)
})
type SwitchTriggerProps = Omit<Of<'button'>, keyof SwitchProviderProps> & { children?: ReactNode }
const SwitchTrigger: Part<SwitchTriggerProps> = /* @__PURE__ */ part('SwitchTrigger', (props) => {
  const field = useSwitch('SwitchTrigger')
  const { checked, set } = field
  useReset(field, () => set(field.initial === true))
  return el('button', useFieldButton(field, 'switch', () => ({ asked: !checked, run: () => set((before) => !before) }), { 'aria-required': field.required, ...props }))
})
type SwitchBubbleInputProps = FieldInputProps
const SwitchBubbleInput: Part<SwitchBubbleInputProps> = /* @__PURE__ */ part('SwitchBubbleInput', (props) => createElement(FieldInput, { ...props, field: useSwitch('SwitchBubbleInput'), type: 'checkbox' }))
const Input = () => (useSwitch('Switch').inForm ? createElement(SwitchBubbleInput) : null)

export interface SwitchProps extends Omit<Of<'button'>, 'checked' | 'defaultChecked'> {
  checked?: boolean | undefined
  defaultChecked?: boolean | undefined
  required?: boolean | undefined
  onCheckedChange?(checked: boolean): void
}
export const Switch: Part<SwitchProps> = /* @__PURE__ */ part('Switch', ({ checked, defaultChecked, onCheckedChange, required, disabled, name, form, value, ...props }) =>
  createElement(SwitchProvider, { checked, defaultChecked, onCheckedChange, required, disabled, name, form, value } as SwitchProviderProps, createElement(Fragment, null, createElement(SwitchTrigger, props), createElement(Input))),
)
export type SwitchThumbProps = Of<'span'>
export const SwitchThumb: Part<SwitchThumbProps> = /* @__PURE__ */ part('SwitchThumb', (props) => {
  const { checked, disabled } = useSwitch('SwitchThumb')
  return el('span', { 'data-state': stateOf(checked), 'data-disabled': attribute(disabled), ...props })
})
export {
  Switch as Root, SwitchBubbleInput as unstable_BubbleInput, SwitchBubbleInput as unstable_SwitchBubbleInput, SwitchProvider as unstable_Provider, SwitchProvider as unstable_SwitchProvider, SwitchThumb as Thumb,
  SwitchTrigger as unstable_SwitchTrigger, SwitchTrigger as unstable_Trigger,
}
export type { SwitchProviderProps as unstable_SwitchProviderProps, SwitchTriggerProps as unstable_SwitchTriggerProps, SwitchBubbleInputProps as unstable_SwitchBubbleInputProps }
