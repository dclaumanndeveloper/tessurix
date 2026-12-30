// The texts of lodash.
import { type Any, emojiParts, isInLoop, isObject, isRegExp, isWide, lettersOf, type None, sizeOf, toString as text, textOf, toInteger } from './lodash-lang.js'

const range = (value: unknown, length: number) => Math.min(Math.max(toInteger(value), 0), length)
const special: Record<string, string> = { Æ: 'Ae', æ: 'ae', Ð: 'D', ð: 'd', Đ: 'D', đ: 'd', Ø: 'O', ø: 'o', Þ: 'Th', þ: 'th', ß: 'ss', Ħ: 'H', ħ: 'h', ı: 'i', ĸ: 'k', Ŀ: 'L', Ł: 'L', ŀ: 'l', ł: 'l', Ŋ: 'N', ŋ: 'n', Ŧ: 'T', ŧ: 't', Ĳ: 'IJ', ĳ: 'ij', Œ: 'Oe', œ: 'oe', ŉ: "'n", ſ: 's' }
/** ação → acao */
export function deburr(string?: string): string {
  return text(string)
    .replace(/[\xc0-\xd6\xd8-\xf6\xf8-\u017f]/g, (letter) => special[letter] ?? letter.normalize('NFD').charAt(0))
    .replace(/[\u0300-\u036f\ufe20-\ufe2f\u20d0-\u20ff]/g, '')
}
let parts: RegExp | undefined
/** The words with letters of more languages, numbers in order (1st) and emojis. */
function wordsRule(): RegExp {
  const lower = 'a-z\\xdf-\\xf6\\xf8-\\xff'
  const upper = 'A-Z\\xc0-\\xd6\\xd8-\\xde'
  const stop = '\\xac\\xb1\\xd7\\xf7\\x00-\\x2f\\x3a-\\x40\\x5b-\\x60\\x7b-\\xbf\\u2000-\\u206f \\t\\x0b\\f\\xa0\\ufeff\\n\\r\\u1680\\u180e\\u3000'
  const other = `[^\\ud800-\\udfff${stop}\\d\\u2700-\\u27bf${lower}${upper}]`
  const small = `(?:[${lower}]|${other})`
  const big = `(?:[${upper}]|${other})`
  const tail = "(?:['\u2019](?:d|ll|m|re|s|t|ve))?"
  const loud = tail.replace(/\(\?:d.*ve\)/, (all) => all.toUpperCase())
  const { flag, pair } = emojiParts
  const mark = `(?:[\\u0300-\\u036f\\ufe20-\\ufe2f\\u20d0-\\u20ff]|${emojiParts.skin})?`
  return new RegExp(
    [
      `[${upper}]?[${lower}]+${tail}(?=[${stop}]|[${upper}]|$)`,
      `${big}+${loud}(?=[${stop}]|[${upper}]${small}|$)`,
      `[${upper}]?${small}+${tail}`,
      `[${upper}]+${loud}`,
      '\\d*(?:1ST|2ND|3RD|(?![123])\\dTH)(?=\\b|[a-z_])',
      '\\d*(?:1st|2nd|3rd|(?![123])\\dth)(?=\\b|[A-Z_])',
      '\\d+',
      `(?:[\\u2700-\\u27bf]|${flag}|${pair})[\\ufe0e\\ufe0f]?${mark}(?:\\u200d(?:[^\\ud800-\\udfff]|${flag}|${pair})[\\ufe0e\\ufe0f]?${mark})*`,
    ].join('|'),
    'g',
  )
}
export function words(string?: string, pattern?: RegExp | string): string[]
export function words(string: string, index: string | number, guard: object): string[]
export function words(string?: Any, pattern?: Any, guard?: Any): string[] {
  const all = text(string)
  if (pattern !== undefined && !guard) return all.match(pattern) ?? []
  if (!/[a-z][A-Z]|[A-Z]{2}[a-z]|[0-9][a-zA-Z]|[a-zA-Z][0-9]|[^a-zA-Z0-9 ]/.test(all)) return all.match(/[a-zA-Z0-9]+/g) ?? []
  parts ??= wordsRule()
  return all.match(parts) ?? []
}
const simpleWords = (string: Any): string[] => words(deburr(string).replace(/['\u2019]/g, ''))
const firstLetter = (string: Any, upper: boolean): string => {
  const all = text(string)
  const letter = isWide(all) ? (lettersOf(all)[0] ?? '') : all.charAt(0)
  return (upper ? letter.toUpperCase() : letter.toLowerCase()) + all.slice(letter.length)
}
export function upperFirst(string?: string): string {
  return firstLetter(string, true)
}
export function lowerFirst(string?: string): string {
  return firstLetter(string, false)
}
export function capitalize(string?: string): string {
  return firstLetter(text(string).toLowerCase(), true)
}
export function camelCase(string?: string): string {
  return simpleWords(string)
    .map((word, at) => (at ? capitalize(word) : word.toLowerCase()))
    .join('')
}
export function kebabCase(string?: string): string {
  return simpleWords(string).join('-').toLowerCase()
}
export function snakeCase(string?: string): string {
  return simpleWords(string).join('_').toLowerCase()
}
export function lowerCase(string?: string): string {
  return simpleWords(string).join(' ').toLowerCase()
}
export function upperCase(string?: string): string {
  return simpleWords(string).join(' ').toUpperCase()
}
export function startCase(string?: string): string {
  return simpleWords(string).map(upperFirst).join(' ')
}
export function toLower(string?: string): string {
  return text(string).toLowerCase()
}
export function toUpper(string?: string): string {
  return text(string).toUpperCase()
}

export function endsWith(string?: string, target?: string, position?: number): boolean {
  const all = text(string)
  return all.endsWith(textOf(target), position === undefined ? all.length : range(position, all.length))
}
export function startsWith(string?: string, target?: string, position?: number): boolean {
  const all = text(string)
  return all.startsWith(textOf(target), position == null ? 0 : range(position, all.length))
}
const signs: Record<string, string> = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }
const escaped = (string?: string): string => text(string).replace(/[&<>"']/g, (sign) => signs[sign] as string)
const unescaped = (string?: string): string => text(string).replace(/&(?:amp|lt|gt|quot|#39);/g, (code) => Object.keys(signs).find((sign) => signs[sign] === code) as string)
export { escaped as escape, unescaped as unescape }
export function escapeRegExp(string?: string): string {
  return text(string).replace(/[\\^$.*+?()[\]{}|]/g, '\\$&')
}

function filling(length: number, chars: Any): string {
  const sign = chars === undefined ? ' ' : textOf(chars)
  if (!sign || length < 1) return ''
  const all = sign.repeat(Math.ceil(length / sizeOf(sign)))
  return isWide(sign) ? lettersOf(all).slice(0, length).join('') : all.slice(0, length)
}
/** What is missing until the length. */
function missing(string: string, length: Any): number {
  const wanted = toInteger(length)
  return wanted ? Math.max(wanted - sizeOf(string), 0) : 0
}
export function pad(string?: string, length?: number, chars?: string): string {
  const all = text(string)
  const rest = missing(all, length) / 2
  return rest ? filling(Math.floor(rest), chars) + all + filling(Math.ceil(rest), chars) : all
}
export function padEnd(string?: string, length?: number, chars?: string): string {
  const all = text(string)
  return all + filling(missing(all, length), chars)
}
export function padStart(string?: string, length?: number, chars?: string): string {
  const all = text(string)
  return filling(missing(all, length), chars) + all
}
/** Also in map(), which gives the place as the second value. */
function whole(string: string, radix?: number): number
function whole(string: Any, radix?: Any, guard?: Any): number {
  return Number.parseInt(text(string).trimStart(), guard || radix == null ? 0 : +radix || 0)
}
export { whole as parseInt }
export function repeat(string?: string, n?: number): string
export function repeat(string: string, index: string | number, guard: object): string
export function repeat(string?: Any, n?: Any, guard?: Any): string {
  const times = (guard ? isInLoop(string, n, guard) : n === undefined) ? 1 : toInteger(n)
  const all = text(string)
  return !all || times < 1 || times > Number.MAX_SAFE_INTEGER ? '' : all.repeat(times)
}
type Replace = string | ((match: string, ...parts: Any[]) => string)
export function replace(string: string, pattern: RegExp | string, replacement: Replace): string
export function replace(pattern: RegExp | string, replacement: Replace): string
export function replace(...values: Any[]): string {
  const all = text(values[0])
  return values.length < 3 ? all : all.replace(values[1], values[2])
}
export function split(string: string | None, separator?: RegExp | string, limit?: number): string[]
export function split(string: string | None, index: string | number, guard: object): string[]
export function split(string: Any, separator?: Any, limit?: Any): string[] {
  if (limit && typeof limit !== 'number' && isInLoop(string, separator, limit)) separator = limit = undefined
  const count = limit === undefined ? 4294967295 : limit >>> 0
  if (!count) return []
  const all = text(string)
  if (all && separator != null && !isRegExp(separator)) {
    separator = textOf(separator)
    if (!separator && isWide(all)) return lettersOf(all).slice(0, count)
  }
  return all.split(separator, count)
}
function trimmed(string: Any, chars: Any, guard: Any, start: boolean, end: boolean): string {
  const all = text(string)
  if (guard || chars === undefined) return start && end ? all.trim() : start ? all.trimStart() : all.trimEnd()
  const signs = lettersOf(textOf(chars))
  if (!all || !signs.length) return all
  const letters = lettersOf(all)
  let [from, to] = [0, letters.length]
  while (start && from < to && signs.includes(letters[from] as string)) from++
  while (end && to > from && signs.includes(letters[to - 1] as string)) to--
  return letters.slice(from, to).join('')
}
export function trim(string?: string, chars?: string): string
export function trim(string: string, index: string | number, guard: object): string
export function trim(string?: Any, chars?: Any, guard?: Any): string {
  return trimmed(string, chars, guard, true, true)
}
export function trimEnd(string?: string, chars?: string): string
export function trimEnd(string: string, index: string | number, guard: object): string
export function trimEnd(string?: Any, chars?: Any, guard?: Any): string {
  return trimmed(string, chars, guard, false, true)
}
export function trimStart(string?: string, chars?: string): string
export function trimStart(string: string, index: string | number, guard: object): string
export function trimStart(string?: Any, chars?: Any, guard?: Any): string {
  return trimmed(string, chars, guard, true, false)
}
export interface TruncateOptions {
  /** With the sign of the end. The default is 30. */
  length?: number
  /** The default is '...'. */
  omission?: string
  /** Where the text can stop, such as ' '. */
  separator?: string | RegExp
}
export function truncate(string?: string, options?: TruncateOptions): string {
  const { length: wanted, omission: sign, separator } = (isObject(options) ? options : {}) as TruncateOptions
  const length = options && 'length' in Object(options) ? toInteger(wanted) : 30
  const omission = options && 'omission' in Object(options) ? textOf(sign) : '...'
  const all = text(string)
  const letters = isWide(all) ? lettersOf(all) : undefined
  if (length >= (letters ?? all).length) return all
  const size = length - sizeOf(omission)
  if (size < 1) return omission
  let result = letters ? letters.slice(0, size).join('') : all.slice(0, size)
  if (separator === undefined) return result + omission
  const end = letters ? result.length : size
  if (isRegExp(separator)) {
    if (all.slice(end).search(separator)) {
      const rule = new RegExp(separator.source, separator.global ? separator.flags : `${separator.flags}g`)
      const last = [...result.matchAll(rule)].at(-1)
      result = result.slice(0, last ? last.index : end)
    }
  } else if (all.indexOf(textOf(separator), end) !== end) {
    const at = result.lastIndexOf(separator)
    if (at > -1) result = result.slice(0, at)
  }
  return result + omission
}
let last = 0
export function uniqueId(prefix?: string): string {
  last++
  return text(prefix) + last
}
