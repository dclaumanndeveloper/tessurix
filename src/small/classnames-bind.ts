// classNames.bind(styles): the names of a CSS module.
import { type ArgumentArray, type Binding, join } from './classnames.js'

export type { Argument, ArgumentArray, Binding, Mapping, ReadonlyArgumentArray, Value } from './classnames.js'
export default function classNames(this: Binding | undefined | void, ...list: ArgumentArray): string {
  return join(this || undefined, list)
}
