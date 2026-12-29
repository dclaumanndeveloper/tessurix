// The case of a name: camelCase, kebab-case and the others of the change-case package.
export type Locale = string[] | string | false | undefined
export interface Options {
  /** With false, toLowerCase() in place of the one of the language. */
  locale?: Locale
  split?: (value: string) => string[]
  /** 'version2' becomes two words. */
  separateNumbers?: boolean
  delimiter?: string
  /** The signs that stay at the start, such as '_'. */
  prefixCharacters?: string
  suffixCharacters?: string
}
export interface PascalCaseOptions extends Options {
  /** 'version 1 2' is Version12, and not Version1_2. */
  mergeAmbiguousCharacters?: boolean
}

export function split(value: string): string[] {
  const words = value
    .trim()
    .replace(/([\p{Ll}\d])(\p{Lu})/gu, '$1\0$2')
    .replace(/(\p{Lu})(\p{Lu}\p{Ll})/gu, '$1\0$2')
    .replace(/[^\p{L}\d]+/giu, '\0')
    .split('\0')
  // A sign at the start or at the end leaves an empty word there.
  return words.slice(words[0] ? 0 : 1, words.at(-1) ? undefined : -1)
}
export function splitSeparateNumbers(value: string): string[] {
  return split(value).flatMap((word) => word.split(/(?<=\d)(?=\p{Ll})|(?<=\p{L})(?=\d)/u))
}

type Change = (word: string, at: number) => string
function convert(input: string, options: Options | undefined, delimiter: string, change: (lower: (word: string) => string, upper: (word: string) => string) => Change): string {
  const { locale, prefixCharacters = '', suffixCharacters = '' } = options ?? {}
  let start = 0
  let end = input.length
  while (start < end && prefixCharacters.includes(input.charAt(start))) start++
  while (end > start && suffixCharacters.includes(input.charAt(end - 1))) end--
  const words = (options?.split ?? (options?.separateNumbers ? splitSeparateNumbers : split))(input.slice(start, end))
  const each = locale === false ? change((word) => word.toLowerCase(), (word) => word.toUpperCase()) : change((word) => word.toLocaleLowerCase(locale), (word) => word.toLocaleUpperCase(locale))
  return input.slice(0, start) + words.map((word, at) => each(word, at)).join(options?.delimiter ?? delimiter) + input.slice(end)
}
type Cases = Parameters<typeof convert>[3]
const small: Cases = (lower) => lower
const capital: Cases = (lower, upper) => (word) => upper(word[0] as string) + lower(word.slice(1))
/** Two numbers side by side would be another number, so a line stays between them. */
const joined: Cases = (lower, upper) => (word, at) => (at && /^\d/.test(word) ? '_' + word[0] : upper(word[0] as string)) + lower(word.slice(1))
const pascal = (options?: PascalCaseOptions) => (options?.mergeAmbiguousCharacters ? capital : joined)

export function noCase(input: string, options?: Options): string {
  return convert(input, options, ' ', small)
}
export function camelCase(input: string, options?: PascalCaseOptions): string {
  return convert(input, options, '', (lower, upper) => {
    const next = pascal(options)(lower, upper)
    return (word, at) => (at ? next(word, at) : lower(word))
  })
}
export function pascalCase(input: string, options?: PascalCaseOptions): string {
  return convert(input, options, '', pascal(options))
}
export function pascalSnakeCase(input: string, options?: Options): string {
  return convert(input, options, '_', capital)
}
export function capitalCase(input: string, options?: Options): string {
  return convert(input, options, ' ', capital)
}
export function constantCase(input: string, options?: Options): string {
  return convert(input, options, '_', (_, upper) => upper)
}
export function dotCase(input: string, options?: Options): string {
  return convert(input, options, '.', small)
}
export function kebabCase(input: string, options?: Options): string {
  return convert(input, options, '-', small)
}
export function pathCase(input: string, options?: Options): string {
  return convert(input, options, '/', small)
}
export function sentenceCase(input: string, options?: Options): string {
  return convert(input, options, ' ', (lower, upper) => {
    const first = capital(lower, upper)
    return (word, at) => (at ? lower(word) : first(word, at))
  })
}
export function snakeCase(input: string, options?: Options): string {
  return convert(input, options, '_', small)
}
export function trainCase(input: string, options?: Options): string {
  return convert(input, options, '-', capital)
}
