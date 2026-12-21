import { uiComponent } from '../runtime.js'
import { h } from '../runtime.js'
import { Combobox } from './combobox.js'
function renderCommand(props: Parameters<typeof Combobox>[0]) {
  return <Combobox {...props} resetOnSelect />
}

export const Command = uiComponent('command', renderCommand)
