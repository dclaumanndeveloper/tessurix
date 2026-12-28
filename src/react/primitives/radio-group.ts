import { createElement, Fragment, type FunctionComponent, type KeyboardEvent, type ReactNode, type Ref, useEffect, useRef, useState } from 'react'
import { attribute, type Direction, el, type Of, on, type Orientation, part, type Part, parts, Presence, type Props, useControlled, useDirection, useLast, useRefs } from './base.js'
import { type Field, FieldInput, type FieldInputProps, onReset, stateOf, useField, useFieldButton, useFieldset, useFirst } from './field.js'
import { useRoving, useRovingItem } from './roving.js'

interface Group {
  name?: string | undefined
  form?: string | undefined
  required: boolean
  disabled: boolean
  value: string | null
  initial: string | null
  select: (value: string) => void
  orientation: Orientation | undefined
}
const [provide, useGroup] = /* @__PURE__ */ parts<Group>('RadioGroup')
const [provideItem, useItem] = /* @__PURE__ */ parts<Field & { choose: () => void }>('RadioGroupItem')

export interface RadioGroupProps extends Omit<Of<'div'>, 'defaultValue' | 'dir'> {
  name?: string | undefined
  form?: string | undefined
  required?: boolean | undefined
  disabled?: boolean | undefined
  orientation?: Orientation | undefined
  dir?: Direction | undefined
  loop?: boolean | undefined
  value?: string | null | undefined
  defaultValue?: string | undefined
  onValueChange?(value: string): void
}
export const RadioGroup: Part<RadioGroupProps> = /* @__PURE__ */ part(
  'RadioGroup',
  ({ name, form, value: given, defaultValue, onValueChange, required = false, disabled: off = false, orientation, dir, loop = true, ...props }) => {
    const direction = useDirection(dir)
    const [value, select] = useControlled<string | null>(given, defaultValue ?? null, onValueChange as ((value: string | null) => void) | undefined)
    const initial = useFirst<string | null>(given, defaultValue ?? null)
    const [root, setRoot] = useState<HTMLElement | null>(null)
    const disabled = useFieldset(root) || off
    const reset = useLast(() => select(initial))
    useEffect(() => {
      const owner = form ? root?.ownerDocument.getElementById(form) : root?.closest('form')
      if (owner instanceof HTMLFormElement) return onReset(owner, reset)
    }, [root, form, reset])
    const [own, around] = useRoving(
      { dir: direction, loop },
      {
        role: 'radiogroup',
        'aria-required': required,
        'aria-orientation': orientation,
        'data-orientation': orientation,
        'aria-disabled': disabled || undefined,
        'data-disabled': attribute(disabled),
        dir: direction,
        ...props,
        ref: useRefs(props.ref as Ref<HTMLElement>, setRoot),
      },
    )
    return provide({ name, form, required, disabled, value, initial, select, orientation }, around(el('div', own)))
  },
)
interface RadioGroupItemProviderProps {
  value: string
  disabled?: boolean | undefined
  children?: ReactNode
}
const RadioGroupItemProvider: FunctionComponent<RadioGroupItemProviderProps> = /* @__PURE__ */ part('RadioGroupItemProvider', ({ value, disabled, children }) => {
  const { select, name, form, required, ...group } = useGroup('RadioGroupItemProvider')
  const field = useField({ name, form, required, value, checked: group.value === value, initial: group.initial === value, disabled: group.disabled || disabled })
  return provideItem({ ...field, choose: () => select(value) }, children)
})
type RadioGroupItemTriggerProps = Omit<Of<'button'>, 'value'>
const RadioGroupItemTrigger: Part<RadioGroupItemTriggerProps> = /* @__PURE__ */ part('RadioGroupItemTrigger', ({ onKeyDown, ref, ...props }) => {
  const { orientation } = useGroup('RadioGroupItemTrigger')
  const field = useItem('RadioGroupItemTrigger')
  const checked = field.checked === true
  const button = useRef<HTMLButtonElement>(null)
  const own: Props = {
    'data-orientation': orientation,
    ...props,
    ref: useRefs(ref, button),
    // Enter sends the form in a native radio, and does not choose it.
    onKeyDown: on<KeyboardEvent<HTMLButtonElement>>(onKeyDown, (event) => {
      if (event.key === 'Enter') event.preventDefault()
    }),
  }
  const pressed = useFieldButton(field, 'radio', () => (checked ? undefined : { asked: true, run: field.choose }), own)
  return el(
    'button',
    // The arrows also choose, as in the browser. Home and End only move the focus.
    useRovingItem({ focusable: !field.disabled, active: checked, onArrive: (intent) => (intent === 'prev' || intent === 'next') && button.current?.click() }, pressed),
  )
})
type RadioGroupItemBubbleInputProps = FieldInputProps
const RadioGroupItemBubbleInput: Part<RadioGroupItemBubbleInputProps> = /* @__PURE__ */ part('RadioGroupItemBubbleInput', (props) => createElement(FieldInput, { ...props, field: useItem('RadioGroupItemBubbleInput'), type: 'radio' }))
const Input = () => (useItem('RadioGroupItem').inForm ? createElement(RadioGroupItemBubbleInput) : null)

export interface RadioGroupItemProps extends Omit<Of<'button'>, 'value'> {
  value: string
}
export const RadioGroupItem: Part<RadioGroupItemProps> = /* @__PURE__ */ part('RadioGroupItem', ({ value, disabled, ...props }) =>
  createElement(RadioGroupItemProvider, { value, disabled }, createElement(Fragment, null, createElement(RadioGroupItemTrigger, props), createElement(Input))),
)
export interface RadioGroupIndicatorProps extends Of<'span'> {
  forceMount?: true | undefined
}
export const RadioGroupIndicator: Part<RadioGroupIndicatorProps> = /* @__PURE__ */ part('RadioGroupIndicator', ({ forceMount, ...props }) => {
  const { checked, disabled } = useItem('RadioGroupIndicator')
  return createElement(Presence, { present: forceMount || checked === true, children: el('span', { 'data-state': stateOf(checked), 'data-disabled': attribute(disabled), ...props }) })
})
export {
  RadioGroup as Root, RadioGroupIndicator as Indicator, RadioGroupItem as Item, RadioGroupItemBubbleInput as unstable_ItemBubbleInput, RadioGroupItemBubbleInput as unstable_RadioGroupItemBubbleInput,
  RadioGroupItemProvider as unstable_ItemProvider, RadioGroupItemProvider as unstable_RadioGroupItemProvider, RadioGroupItemTrigger as unstable_ItemTrigger, RadioGroupItemTrigger as unstable_RadioGroupItemTrigger,
}
export type { RadioGroupItemProviderProps as unstable_RadioGroupItemProviderProps, RadioGroupItemTriggerProps as unstable_RadioGroupItemTriggerProps, RadioGroupItemBubbleInputProps as unstable_RadioGroupItemBubbleInputProps }
