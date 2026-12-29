// The size of a file for people: 265318 is '265.32 kB'. The options of the filesize package.
export interface FilesizeOptions {
  bits?: boolean
  /** Fills the decimals with 0. */
  pad?: boolean
  /** 2: by 1024. 10: by 1000. */
  base?: number
  round?: number
  /** true: the language of the machine. */
  locale?: string | boolean
  localeOptions?: Intl.NumberFormatOptions
  separator?: string
  spacer?: string
  symbols?: Record<string, string>
  standard?: 'si' | 'iec' | 'jedec' | ''
  output?: 'string' | 'array' | 'object' | 'exponent'
  fullform?: boolean
  fullforms?: string[]
  /** Always this unit: 2 is for MB. */
  exponent?: number
  roundingMethod?: 'round' | 'floor' | 'ceil'
  precision?: number
}
export interface FilesizeObject {
  value: number | string
  symbol: string
  exponent: number
  unit: string
}
export type FilesizeArray = [number | string, string]
// biome-ignore lint/complexity/noBannedTypes: the type of the package.
export type FilesizeReturn<T extends FilesizeOptions = {}> = T['output'] extends 'array' ? FilesizeArray : T['output'] extends 'object' ? FilesizeObject : T['output'] extends 'exponent' ? number : string

const letters = ['', 'K', 'M', 'G', 'T', 'P', 'E', 'Z', 'Y']
const decimalNames = ['', 'kilo', 'mega', 'giga', 'tera', 'peta', 'exa', 'zetta', 'yotta']
const binaryNames = ['', 'kibi', 'mebi', 'gibi', 'tebi', 'pebi', 'exbi', 'zebi', 'yobi']
const checkPrecision = (precision: number) => {
  const digits = typeof precision === 'number' ? Math.floor(precision) : 0
  if (!(digits >= 1 && digits <= 100)) throw TypeError('Invalid precision')
  return digits
}
/** Without the errors of the binary numbers: 1.005 * 100 is 100.5. */
function roundTo(value: number, places: number, exponent: number, change: (value: number) => number): number {
  if (!(places < 0 || (exponent > 0 && places > 0))) return change(value)
  const size = 10 ** places
  const scaled = value * size
  const near = [Math.round(scaled), Math.floor(scaled) + 0.5].find((one) => Math.abs(scaled - one) <= 4 * Number.EPSILON * Math.abs(scaled))
  return change(near ?? scaled) / size
}
const formats = /* @__PURE__ */ new Map<string, Intl.NumberFormat>()
/** To make a format is slow, and a list of files asks for the same one many times. */
function inLanguage(value: number | string, locale: string | true, options: Intl.NumberFormatOptions): string {
  if (typeof value === 'string') return value
  const key = locale + JSON.stringify(options)
  let format = formats.get(key)
  if (!format) {
    if (formats.size > 99) formats.clear()
    format = new Intl.NumberFormat(locale === true ? undefined : locale, options)
    formats.set(key, format)
  }
  return format.format(value)
}
const isPower = (value: number | string) => String(value).includes('e')

// biome-ignore lint/complexity/noBannedTypes: the type of the package.
export function filesize<T extends FilesizeOptions = {}>(arg: number | string | bigint, options?: T): FilesizeReturn<T>
export function filesize(arg: number | string | bigint, options: FilesizeOptions = {}): string | number | FilesizeArray | FilesizeObject {
  const { bits = false, pad = false, base = -1, round: decimals = 2, locale = '', localeOptions = {}, separator = '', spacer = ' ', symbols = {}, standard = '', output = 'string', fullform = false, fullforms = [], roundingMethod = 'round' } = options
  let { precision = 0 } = options
  const asked = Number(options.exponent ?? -1)
  const auto = asked === -1 || Number.isNaN(asked)
  const round = Number.isFinite(decimals) ? Math.floor(decimals) : decimals
  const given = Number(arg)
  if (!Number.isFinite(given)) throw TypeError('Invalid number')
  if (!['round', 'floor', 'ceil'].includes(roundingMethod)) throw TypeError('Invalid rounding method')
  const change = Math[roundingMethod]
  const kind = standard.toLowerCase()
  const binary = kind === 'iec' || kind === 'jedec' || (kind !== 'si' && base === 2)
  const iec = kind === 'iec' || (binary && kind !== 'jedec')
  const step = binary ? 1024 : 1000
  const power = (exponent: number) => (binary ? 2 ** (10 * exponent) : Number(`1e${3 * exponent}`))
  const number = Math.abs(given)
  const size = typeof arg === 'bigint' ? (arg < 0n ? -arg : arg) : undefined

  let exponent = Math.max(0, Math.floor(asked))
  if (auto && size !== undefined) {
    exponent = 0
    while (exponent < 8 && size >= BigInt(step) ** BigInt(exponent + 1)) exponent++
  } else if (auto) {
    exponent = number ? Math.max(0, Math.floor(Math.log(number) / Math.log(step))) : 0
    if (exponent > 0 && exponent < 9 && number < power(exponent)) exponent--
  }
  if (exponent > 8) {
    if (precision > 0) precision = checkPrecision(precision) + 8 - exponent
    exponent = 8
  }
  const inBits = (value: number) => {
    if (!bits) return value
    if (!auto || value * 8 < step || exponent > 7) return value * 8
    exponent++
    return (value * 8) / step
  }
  let value: number | string = 0
  if (!number && auto) value = precision > 0 ? (0).toPrecision(checkPrecision(precision)) : pad && round > 0 && !locale ? (0).toFixed(round) : 0
  else {
    const exact = inBits(size !== undefined && size > Number.MAX_SAFE_INTEGER ? Number((size * 10n ** 16n) / BigInt(step) ** BigInt(exponent)) / 1e16 : number / power(exponent))
    const places = Math.floor(precision) - 1 - Math.floor(Math.log10(exact))
    value = roundTo(exact, precision > 0 ? (auto ? Math.max(0, places) : Math.min(20, places)) : Math.max(0, round), exponent, change)
    if (value === step && exponent < 8 && auto) {
      value = 1
      exponent++
    }
    if (precision > 0) {
      const digits = checkPrecision(precision)
      let text = value.toPrecision(digits)
      if (text.includes('e') && exponent < 8 && auto) {
        exponent++
        const unit = exponent
        const next = inBits(number / power(unit))
        exponent = unit
        text = (change === Math.round ? next : roundTo(next, Math.max(0, digits - 1 - Math.floor(Math.log10(next))), exponent, change)).toPrecision(digits)
      }
      value = text
    }
    if (given < 0) value = value === 0 ? '-0' : typeof value === 'string' ? '-' + value : -value
  }
  if (output === 'exponent') return exponent

  const unit = !binary && exponent === 1 ? (bits ? 'kbit' : 'kB') : letters[exponent] + (iec && exponent ? 'i' : '') + (bits ? 'bit' : 'B')
  const plural = Math.abs(Number.parseFloat(value as string)) === 1 ? '' : 's'
  const symbol = fullform === true ? fullforms[exponent] || (iec ? binaryNames : decimalNames)[exponent] + (bits ? 'bit' : 'byte') + plural : symbols[unit] || unit
  // The zero with precision already has all of its digits.
  const text = write(value, pad && !(number === 0 && auto && precision > 0))
  if (output === 'array') return [text, symbol]
  if (output === 'object') return { value: text, symbol, exponent, unit }
  if (output !== 'string') throw TypeError(`Invalid output: ${output}`)
  return `${text}${spacer}${symbol}`

  function write(from: number | string, fill: boolean): number | string {
    const minusZero = from === '-0'
    if (locale) {
      const known = typeof from === 'string' && (Number(from) !== 0 || minusZero) ? Number.parseFloat(from) : from
      const free = locale === true || (!localeOptions.style && !localeOptions.notation)
      const long = (round > 3 || typeof from === 'string') && free && typeof known === 'number' && Math.round(known * 1000) / 1000 !== known
      return inLanguage(known, locale, {
        ...(long && !(locale === true && fill && round > 0) && { maximumFractionDigits: 20 }),
        ...(locale !== true && localeOptions),
        ...(fill && round > 0 && { minimumFractionDigits: round, maximumFractionDigits: round }),
      })
    }
    let result = from
    if (separator && fill && round > 0 && !minusZero) {
      const scale = 10 ** round
      const scaled = Number(result) * scale
      const nearest = Math.round(scaled) / scale
      result = nearest === Number(result) ? nearest : change(scaled) / scale
    }
    if (isPower(result)) result = Number(result).toLocaleString('en-US', { useGrouping: false, maximumFractionDigits: 20 })
    if (separator) result = String(result).replace('.', separator)
    if (!fill || !(round > 0)) return result
    const mark = separator || '.'
    const [whole = '', rest = ''] = String(result).split(mark)
    return whole + mark + rest.padEnd(round, '0')
  }
}
/** The same options for many sizes. */
// biome-ignore lint/complexity/noBannedTypes: the type of the package.
export function partial<T extends FilesizeOptions = {}>(options: T = {} as T): (arg: number | string | bigint) => FilesizeReturn<T> {
  // A copy, so a change from outside later does not come in.
  const { localeOptions = {}, symbols = {}, fullforms = [] } = options
  const copy = { ...options, ...structuredClone({ localeOptions, symbols, fullforms }) }
  return (arg) => filesize<T>(arg, copy)
}
