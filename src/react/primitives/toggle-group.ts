import { createElement } from 'react'
import { type Direction, el, type Of, type Orientation, part, type Part, parts, type Props, useControlled, useDirection } from './base.js'
import { useRoving, useRovingItem } from './roving.js'
import { Toggle } from './toggle.js'

interface Group {
  single: boolean
  value: string[]
  set: (item: string, pressed: boolean) => void
  disabled: boolean
  rovingFocus: boolean
}
const [provide, useGroup] = /* @__PURE__ */ parts<Group>('ToggleGroup')

interface Shared extends Omit<Of<'div'>, 'defaultValue' | 'dir'> {
  disabled?: boolean | undefined
  /** false: the Tab key goes through every item. */
  rovingFocus?: boolean | undefined
  loop?: boolean | undefined
  orientation?: Orientation | undefined
  dir?: Direction | undefined
}
export interface ToggleGroupSingleProps extends Shared {
  type: 'single'
  value?: string | undefined
  defaultValue?: string | undefined
  onValueChange?(value: string): void
}
export interface ToggleGroupMultipleProps extends Shared {
  type: 'multiple'
  value?: string[] | undefined
  defaultValue?: string[] | undefined
  onValueChange?(value: string[]): void
}
const Roving = ({ options, ...props }: Props) => {
  const [own, around] = useRoving(options, props)
  return around(el('div', own))
}
export const ToggleGroup: Part<ToggleGroupSingleProps | ToggleGroupMultipleProps> = /* @__PURE__ */ part(
  'ToggleGroup',
  ({ type, value: given, defaultValue, onValueChange, disabled = false, rovingFocus = true, orientation, dir, loop = true, ...props }) => {
    const single = type === 'single'
    if (!single && type !== 'multiple') throw Error('Missing prop `type` expected on `ToggleGroup`')
    const [value, setValue] = useControlled<string | string[]>(given, defaultValue ?? (single ? '' : []), onValueChange as ((value: string | string[]) => void) | undefined)
    const direction = useDirection(dir)
    const own = { role: single ? 'radiogroup' : 'toolbar', dir: direction, ...props }
    const set = (item: string, pressed: boolean) =>
      setValue(single ? (pressed ? item : '') : (before) => (pressed ? [...before, item] : (before as string[]).filter((one) => one !== item)))
    return provide(
      { single, value: single ? (value ? [value as string] : []) : (value as string[]), set, disabled, rovingFocus },
      rovingFocus ? createElement(Roving, { ...own, options: { orientation, dir: direction, loop } }) : el('div', own),
    )
  },
)
export interface ToggleGroupItemProps extends Omit<Of<'button'>, 'defaultChecked'> {
  value: string
}
const RovingToggle = ({ value: _, ...props }: Props) => createElement(Toggle, useRovingItem({ focusable: !props.disabled, active: props.pressed }, props))
export const ToggleGroupItem: Part<ToggleGroupItemProps> = /* @__PURE__ */ part('ToggleGroupItem', ({ value, ...props }) => {
  const group = useGroup('ToggleGroupItem')
  const pressed = group.value.includes(value)
  const disabled = group.disabled || props.disabled
  return createElement<Props>(group.rovingFocus ? RovingToggle : Toggle, {
    ...(group.single && { role: 'radio', 'aria-checked': pressed, 'aria-pressed': undefined }),
    ...props,
    pressed,
    disabled,
    onPressedChange: (now: boolean) => group.set(value, now),
  })
})
export { ToggleGroup as Root, ToggleGroupItem as Item }
