import { Children, cloneElement, createElement, Fragment, type FunctionComponent, type ReactElement, type ReactNode } from 'react'
import { part, type Props } from './base.js'
import { VisuallyHidden } from './visually-hidden.js'

export interface AccessibleIconProps {
  children?: ReactNode
  /** What the screen reader says in the place of the icon. */
  label: string
}
export const AccessibleIcon: FunctionComponent<AccessibleIconProps> = /* @__PURE__ */ part('AccessibleIcon', ({ children, label }) =>
  createElement(Fragment, null, cloneElement(Children.only(children) as ReactElement<Props>, { 'aria-hidden': 'true', focusable: 'false' }), createElement(VisuallyHidden, null, label)),
)
export { AccessibleIcon as Root }
