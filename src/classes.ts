// Names of classes from conditions, and the variants of a component.
export type ClassValue = string | number | bigint | boolean | null | undefined | ClassValue[] | { [name: string]: unknown }
export type ClassArray = ClassValue[]
export type ClassDictionary = Record<string, unknown>

/** clsx('a', aberta && 'b', { c: ativa }, ['d']) → 'a b c d', with only what is true. */
export function clsx(...values: ClassValue[]): string {
  let text = ''
  const add = (part: string) => {
    if (part) text += (text && ' ') + part
  }
  for (const value of values) {
    if (!value || value === true) continue
    if (Array.isArray(value)) add(clsx(...value))
    else if (typeof value === 'object') {
      for (const name in value) if (value[name]) add(name)
    } else add(String(value))
  }
  return text
}
export default clsx
export const cx: typeof clsx = clsx

type Schema = Record<string, Record<string, ClassValue>>
/** Variants named true and false receive a boolean. */
type Choice<Name> = Name extends 'true' | 'false' ? boolean : Name
type Own = { class?: ClassValue; className?: never } | { class?: never; className?: ClassValue }
type Chosen<T extends Schema> = { [Name in keyof T]?: Choice<keyof T[Name]> | null | undefined }
type Several<T extends Schema> = { [Name in keyof T]?: Choice<keyof T[Name]> | Choice<keyof T[Name]>[] | undefined }
type Config<T> = T extends Schema
  ? {
      variants?: T
      defaultVariants?: Chosen<T>
      /** Classes for a combination. A list accepts any of its values. */
      compoundVariants?: ((Chosen<T> | Several<T>) & Own)[]
    }
  : never
type Props<T> = T extends Schema ? Chosen<T> & Own : Own
type Present<T> = T extends undefined ? never : T
/** The variants that cva() accepts, for the props of the component. */
// biome-ignore lint/suspicious/noExplicitAny: any function of cva()
export type VariantProps<T extends (...args: any) => unknown> = Omit<Present<Parameters<T>[0]>, 'class' | 'className'>

/** The classes of a component for each size, color or state. */
export function cva<T>(base?: ClassValue, config?: Config<T>): (props?: Props<T>) => string {
  const { variants, defaultVariants, compoundVariants } = (config ?? {}) as { variants?: Schema; defaultVariants?: Record<string, unknown>; compoundVariants?: Record<string, unknown>[] }
  return (props) => {
    const given = (props ?? {}) as Record<string, unknown>
    const own = [given.class, given.className] as ClassValue[]
    if (!variants) return clsx(base, own)
    const chosen: Record<string, unknown> = { ...defaultVariants }
    for (const name in given) if (given[name] !== undefined) chosen[name] = given[name]
    // null turns the variant off, also when it has a default.
    const parts = Object.entries(variants).map(([name, options]) => (given[name] === null ? undefined : options[String((given[name] === '' ? undefined : given[name]) ?? defaultVariants?.[name])]))
    const joined = compoundVariants?.map(({ class: one, className: other, ...wanted }) =>
      Object.entries(wanted).every(([name, value]) => (Array.isArray(value) ? value.includes(chosen[name]) : value === chosen[name])) ? ([one, other] as ClassValue[]) : undefined,
    )
    return clsx(base, parts, joined, own)
  }
}
