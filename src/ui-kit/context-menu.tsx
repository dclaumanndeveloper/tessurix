import { h, type Attrs, type Child } from '../runtime.js'
import { uiComponent } from '../runtime.js'
import { menuView, type MenuProps } from './dropdown-menu.js'
export const ContextMenu = uiComponent('context-menu', (props: MenuProps) => menuView(props, true))
