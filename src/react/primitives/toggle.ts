import type { MouseEvent } from 'react'
import { attribute, el, type Of, on, part, type Part, useControlled } from './base.js'

export interface ToggleProps extends Of<'button'> {
  pressed?: boolean | undefined
  defaultPressed?: boolean | undefined
  onPressedChange?: ((pressed: boolean) => void) | undefined
}
export const Toggle: Part<ToggleProps> = /* @__PURE__ */ part('Toggle', ({ pressed: given, defaultPressed = false, onPressedChange, ...props }) => {
  const [pressed, setPressed] = useControlled(given, defaultPressed, onPressedChange)
  return el('button', {
    type: 'button',
    'aria-pressed': pressed,
    'data-state': pressed ? 'on' : 'off',
    'data-disabled': attribute(props.disabled),
    ...props,
    onClick: on<MouseEvent<HTMLButtonElement>>(props.onClick, () => {
      if (!props.disabled) setPressed(!pressed)
    }),
  })
})
export { Toggle as Root }
