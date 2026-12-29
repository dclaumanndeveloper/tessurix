// The version 10 of filesize. In a language it keeps at most 3 decimals, and it writes 1 bytes when the 1 is a text.
import type { FilesizeOptions } from './filesize.js'

export type FileSizeOptionsBase = FilesizeOptions
export type FileSizeOptionsArray = FilesizeOptions & { output: 'array' }
export type FileSizeOptionsExponent = FilesizeOptions & { output: 'exponent' }
export type FileSizeOptionsObject = FilesizeOptions & { output: 'object' }
export type FileSizeOptionsString = FilesizeOptions & { output: 'string' }
export type FileSizeReturnObject = { value: string; symbol: string; exponent: number; unit: string }
export type FileSizeReturnArray = [number, string]
export type FileSizeOptionStringOrBase = FileSizeOptionsString | FileSizeOptionsBase
export type FileSizeOptions = FileSizeOptionsArray | FileSizeOptionsExponent | FileSizeOptionsObject | FileSizeOptionStringOrBase | undefined
export type FileSizeReturnType<Options extends FileSizeOptions> = Options extends FileSizeOptionsArray ? FileSizeReturnArray : Options extends FileSizeOptionsExponent ? number : Options extends FileSizeOptionsObject ? FileSizeReturnObject : string

const letters = ['', 'K', 'M', 'G', 'T', 'P', 'E', 'Z', 'Y']
const decimalNames = ['', 'kilo', 'mega', 'giga', 'tera', 'peta', 'exa', 'zetta', 'yotta']
const binaryNames = ['', 'kibi', 'mebi', 'gibi', 'tebi', 'pebi', 'exbi', 'zebi', 'yobi']

export function filesize<Options extends FileSizeOptions = undefined>(arg: number | string | bigint, options?: Options): FileSizeReturnType<Options>
export function filesize(arg: number | string | bigint, options: FilesizeOptions = {}): unknown {
  const { bits = false, pad = false, round = 2, locale = '', localeOptions, separator = '', spacer = ' ', symbols = {}, standard = '', output = 'string', fullform = false, fullforms = [], exponent: asked = -1, roundingMethod = 'round' } = options
  let { precision = 0 } = options
  const binary = standard === 'iec' || standard === 'jedec' || (standard !== 'si' && options.base === 2)
  const iec = standard === 'iec' || (binary && standard !== 'jedec')
  const step = binary ? 1024 : 1000
  const change = Math[roundingMethod]
  const given = Number(arg)
  if (Number.isNaN(given)) throw TypeError('Invalid number')
  if (typeof change !== 'function') throw TypeError('Invalid rounding method')
  const number = Math.abs(given)

  let exponent = asked === -1 || Number.isNaN(asked) ? Math.max(0, Math.floor(Math.log(number) / Math.log(step))) : asked
  if (exponent > 8) {
    if (precision > 0) precision += 8 - exponent
    exponent = 8
  }
  if (output === 'exponent') return exponent
  let result: number | string = 0
  if (number) {
    let exact = number / (binary ? 2 ** (exponent * 10) : 1000 ** exponent)
    if (bits) {
      exact *= 8
      if (exact >= step && exponent < 8) {
        exact /= step
        exponent++
      }
    }
    const scale = 10 ** (exponent > 0 ? round : 0)
    result = change(exact * scale) / scale
    if (result === step && exponent < 8 && asked === -1) {
      result = 1
      exponent++
    }
  }
  const unit = number && !binary && exponent === 1 ? (bits ? 'kbit' : 'kB') : letters[exponent] + (iec && exponent ? 'i' : '') + (bits ? 'bit' : 'B')
  if (given < 0) result = -result
  if (precision > 0) result = (result as number).toPrecision(precision)
  if (locale === true) result = result.toLocaleString()
  else if (locale) result = (result as number).toLocaleString(locale, localeOptions)
  else if (separator) result = String(result).replace('.', separator)
  if (pad && round > 0) {
    const mark = separator || (String(result).match(/\D/g) ?? []).pop() || '.'
    const [whole, rest = ''] = String(result).split(mark)
    result = whole + mark + rest.padEnd(round, '0')
  }
  const symbol = fullform === true ? fullforms[exponent] || (iec ? binaryNames : decimalNames)[exponent] + (bits ? 'bit' : 'byte') + (result === 1 ? '' : 's') : symbols[unit] || unit
  if (output === 'array') return [result, symbol]
  return output === 'object' ? { value: result, symbol, exponent, unit } : result + spacer + symbol
}
/** The same options for many sizes. */
export function partial<Options extends FileSizeOptions = undefined>(options?: Options): (arg: number | string | bigint) => FileSizeReturnType<Options> {
  const copy = { ...options } as Options
  return (arg) => filesize(arg, copy)
}
