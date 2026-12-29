import { createElement, type KeyboardEvent } from 'react'
import { type Direction, el, type Of, on, type Orientation, part, type Part, parts, type Props, useDirection } from './base.js'
import { useRoving, useRovingItem } from './roving.js'
import { Separator, type SeparatorProps } from './separator.js'
import { ToggleGroup, ToggleGroupItem, type ToggleGroupItemProps, type ToggleGroupMultipleProps, type ToggleGroupSingleProps } from './toggle-group.js'

const [provide, useToolbar] = /* @__PURE__ */ parts<{ orientation: Orientation; dir: Direction }>('Toolbar')

export interface ToolbarProps extends Omit<Of<'div'>, 'dir'> {
  orientation?: Orientation | undefined
  /** After the last item, the first one. */
  loop?: boolean | undefined
  dir?: Direction | undefined
}
export const Toolbar: Part<ToolbarProps> = /* @__PURE__ */ part('Toolbar', ({ orientation = 'horizontal', dir, loop = true, ...props }) => {
  const direction = useDirection(dir)
  const [roving, around] = useRoving({ orientation, dir: direction, loop }, { role: 'toolbar', 'aria-orientation': orientation, dir: direction, ...props })
  return provide({ orientation, dir: direction }, around(el('div', roving)))
})
export type ToolbarSeparatorProps = SeparatorProps
export const ToolbarSeparator: Part<ToolbarSeparatorProps> = /* @__PURE__ */ part('ToolbarSeparator', (props) =>
  createElement(Separator, { orientation: useToolbar('ToolbarSeparator').orientation === 'horizontal' ? 'vertical' : 'horizontal', ...props }),
)
export type ToolbarButtonProps = Of<'button'>
export const ToolbarButton: Part<ToolbarButtonProps> = /* @__PURE__ */ part('ToolbarButton', (props) => el('button', useRovingItem({ focusable: !props.disabled, active: false }, { type: 'button', ...props })))
export type ToolbarLinkProps = Of<'a'>
export const ToolbarLink: Part<ToolbarLinkProps> = /* @__PURE__ */ part('ToolbarLink', (props) =>
  el(
    'a',
    useRovingItem(
      { focusable: true, active: false },
      { ...props, onKeyDown: on(props.onKeyDown, (event: KeyboardEvent<HTMLAnchorElement>) => event.key === ' ' && event.target === event.currentTarget && event.currentTarget.click()) },
    ),
  ),
)
export type ToolbarToggleGroupSingleProps = ToggleGroupSingleProps
export type ToolbarToggleGroupMultipleProps = ToggleGroupMultipleProps
export const ToolbarToggleGroup: Part<ToolbarToggleGroupSingleProps | ToolbarToggleGroupMultipleProps> = /* @__PURE__ */ part('ToolbarToggleGroup', (props) => {
  const { orientation, dir } = useToolbar('ToolbarToggleGroup')
  // Its items already belong to the toolbar.
  return createElement(ToggleGroup as Part<Props>, { 'data-orientation': orientation, dir, ...props, rovingFocus: false })
})
export type ToolbarToggleItemProps = ToggleGroupItemProps
export const ToolbarToggleItem: Part<ToolbarToggleItemProps> = /* @__PURE__ */ part('ToolbarToggleItem', (props) => createElement(ToolbarButton, { asChild: true }, createElement(ToggleGroupItem, props)))
export { Toolbar as Root, ToolbarButton as Button, ToolbarLink as Link, ToolbarSeparator as Separator, ToolbarToggleGroup as ToggleGroup, ToolbarToggleItem as ToggleItem }
