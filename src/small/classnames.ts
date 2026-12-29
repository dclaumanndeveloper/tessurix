// The classes of an element, with the names of the classnames package.
export type Value = string | number | boolean | undefined | null
// biome-ignore lint/suspicious/noExplicitAny: any value is good, only its truth counts.
export type Mapping = Record<string, any>
export interface ArgumentArray extends Array<Argument> {}
export interface ReadonlyArgumentArray extends ReadonlyArray<Argument> {}
export type Argument = Value | Mapping | ArgumentArray | ReadonlyArgumentArray
export type Binding = Record<string, string>
export declare namespace classNames {
  export type { Argument, ArgumentArray, Binding, Mapping, ReadonlyArgumentArray, Value }
}

/** An object that says its own text, such as a class with toString(). */
export const hasText = (value: object): boolean => value.toString !== Object.prototype.toString && !value.toString.toString().includes('[native code]')
/** The names, each one changed by the map of the CSS module. */
export function join(names: Binding | undefined, list: Iterable<unknown>): string {
  let text = ''
  const add = (part: unknown) => {
    if (part) text += (text && ' ') + part
  }
  const nameOf = (name: string | number) => names?.[name] || name
  for (const item of list) {
    if (!item) continue
    if (typeof item === 'string' || typeof item === 'number') add(nameOf(item))
    else if (typeof item !== 'object') continue
    else if (Array.isArray(item)) add(join(names, item))
    else if (hasText(item)) add(item.toString())
    else for (const name of Object.keys(item)) if ((item as Mapping)[name]) add(nameOf(name))
  }
  return text
}
/** classNames('a', { b: true }, ['c']) is 'a b c'. */
export default function classNames(...list: ArgumentArray): string {
  return join(undefined, list)
}
