/** `decode-formdata`: the values of a form that arrived on the server, as an object. `items.0.name` is the name of the first item. */

// biome-ignore lint/suspicious/noExplicitAny: the values are of any type
type Any = any
/** What the names alone do not tell: `{ numbers: ['items.$.price'], booleans: ['ok'], arrays: ['items'] }`. */
export interface FormDataInfo {
  arrays?: string[]
  booleans?: string[]
  dates?: string[]
  files?: string[]
  numbers?: string[]
}
export interface FormDataEntry {
  path: string
  input: File | string
  output: boolean | Date | File | null | number | string | undefined
}
export type FormDataTransform = (entry: FormDataEntry) => Any

const DAY = String.raw`\d{4}-(?:0[1-9]|1[0-2])-(?:[12]\d|0[1-9]|3[01])`
const HOUR = String.raw`(?:0\d|1\d|2[0-3])(?::[0-5]\d)`
/** What the fields of type date, datetime-local and time send, without the part that is missing. */
const shapes: [RegExp, (value: string) => string][] = [
  [new RegExp(`^${DAY}$`), (value) => `${value}T00:00:00.000Z`],
  [new RegExp(`^${DAY}T${HOUR}$`), (value) => `${value}:00.000Z`],
  [new RegExp(`^${HOUR}$`), (value) => `1970-01-01T${value}:00.000Z`],
  [new RegExp(`^${HOUR}:[0-5]\\d$`), (value) => `1970-01-01T${value}.000Z`],
]
function dateOf(value: string) {
  const week = /^(\d{4})-W(0[1-9]|[1-4]\d|5[0-3])$/.exec(value)
  if (week) {
    const date = new Date(`${week[1]}-01-01T00:00:00.000Z`)
    date.setUTCDate((Number(week[2]) - 1) * 7 + 1)
    return date
  }
  const shape = shapes.find(([pattern]) => pattern.test(value))
  return new Date(shape ? shape[1](value) : /^\d+$/.test(value) ? Number(value) : value)
}
const numberOf = (value: string) => (/^-?\d*(?:\.\d+)?$/.test(value) ? Number(value) : dateOf(value).getTime())
const readers = { booleans: (value: string) => !['false', 'off', '0'].includes(value), dates: dateOf, numbers: numberOf }

function valueOf(info: FormDataInfo, name: string, input: FormDataEntryValue) {
  for (const kind of ['booleans', 'dates', 'numbers'] as const)
    if (info[kind]?.includes(name) && (kind === 'booleans' || typeof input === 'string')) return !input || input === 'null' ? null : input === 'undefined' ? undefined : readers[kind](input as string)
  return input
}
/** The object at a path. What is missing is made. */
const reach = (values: Any, keys: string[], template: string[]) =>
  keys.reduce((object, key, i) => {
    object[key] ||= template[i + 1] === '$' ? [] : {}
    return object[key]
  }, values)
/** `items.$.ok` -> `items.0.ok`, `items.1.ok`: one for each item that there is. */
function pathsOf(template: string, values: Any, parent = ''): string[] {
  const [first = '', ...rest] = template.split('.$.')
  const path = parent ? `${parent}.${first}` : first
  if (!rest.length) return [path]
  const list = reach(values, path.split('.'), template.split('.'))
  return Array.from({ length: list.length }, (_, i) => (rest.length > 1 ? pathsOf(rest.join('.$.'), values, `${path}.${i}`) : [`${path}.${i}.${rest[0]}`])).flat()
}

export function decode<TOutput extends Record<string, Any> = Record<string, unknown>>(formData: FormData, info: FormDataInfo, transform?: FormDataTransform): TOutput
export function decode<TOutput extends Record<string, Any> = Record<string, unknown>>(formData: FormData, transform?: FormDataTransform): TOutput
export function decode(formData: FormData, second?: FormDataInfo | FormDataTransform, third?: FormDataTransform): Any {
  const [given, transform] = typeof second === 'function' ? [{}, second] : [second ?? {}, third]
  const info: FormDataInfo = Object.fromEntries(Object.entries(given).map(([kind, names]) => [kind, (names as string[] | undefined)?.map((name) => name.replaceAll('[$]', '.$'))]))
  const values: Any = {}
  for (const [path, input] of formData.entries()) {
    const keys = path.replace(/\[(\d+)\]/g, '.$1').split('.')
    const template = keys.join('.').replace(/\.\d+\./g, '.$.').replace(/\.\d+$/, '.$')
    const parts = template.split('.')
    // These names would change every object of the program.
    const bad = keys.findIndex((key) => key === '__proto__' || key === 'prototype' || key === 'constructor')
    const last = keys.length - 1
    let object = values
    for (const [i, key] of keys.slice(0, bad < 0 ? last : Math.min(bad, last)).entries()) {
      object[key] ||= (i < last - 1 ? parts[i + 1] === '$' : info.arrays?.includes(parts.slice(0, -1).join('.'))) ? [] : {}
      object = object[key]
    }
    if (bad >= 0 || (info.files?.includes(template) && !(input && (typeof input === 'string' || input.size)))) continue
    let output = valueOf(info, template, input) as Any
    if (transform) output = transform({ path, input, output })
    const key = keys[last] as string
    if (!info.arrays?.includes(template)) object[key] = output
    else if (object[key]) object[key].push(output)
    else object[key] = [output]
  }
  // A browser sends nothing for an empty list and for a box that is not checked.
  for (const kind of ['arrays', 'booleans'] as const)
    for (const name of info[kind] ?? [])
      for (const path of pathsOf(name, values)) {
        const keys = path.split('.')
        const key = keys.pop() as string
        const parent = reach(values, keys, name.split('.'))
        if (kind === 'arrays') parent[key] ||= []
        else if (parent[key] !== true) parent[key] = false
      }
  return values
}
