// Each class once, and the last word about it counts: ('a', { a: false }) is ''.
import { type ArgumentArray, hasText, type Mapping } from './classnames.js'

export type { Argument, ArgumentArray, Mapping, ReadonlyArgumentArray, Value } from './classnames.js'
function collect(found: Record<string, boolean>, list: Iterable<unknown>): void {
  for (const item of list) {
    if (!item) continue
    if (typeof item === 'string') for (const name of item.split(/\s+/)) found[name] = true
    else if (typeof item === 'number') found[item] = true
    else if (typeof item !== 'object') continue
    else if (Array.isArray(item)) collect(found, item)
    else if (hasText(item)) found[item.toString()] = true
    else for (const name of Object.keys(item)) found[name] = !!(item as Mapping)[name]
  }
}
export default function classNames(...list: ArgumentArray): string {
  const found: Record<string, boolean> = Object.create(null)
  collect(found, list)
  return Object.keys(found)
    .filter((name) => found[name])
    .join(' ')
}
