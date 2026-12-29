// The size of a file for people: 1337 is '1.34 kB'. The options of the pretty-bytes package.
export type Options = {
  /** With + in front of what is not negative. */
  readonly signed?: boolean
  /** true: the language of the machine. */
  readonly locale?: boolean | string | readonly string[]
  readonly bits?: boolean
  /** By 1024, with KiB. */
  readonly binary?: boolean
  readonly minimumFractionDigits?: number
  readonly maximumFractionDigits?: number
  readonly space?: boolean
  readonly nonBreakingSpace?: boolean
  readonly fixedWidth?: number
}
type Digits = { minimumFractionDigits?: number; maximumFractionDigits?: number; roundingMode?: string }

/** All the digits, without e+21 or e-7. */
const plain = (value: number): string => {
  if (value >= 1e-6 && value < 1e21) return String(value)
  const [digits = '', power = '0'] = value.toExponential().split('e')
  const all = digits.replace('.', '')
  const point = Number(power) + 1
  if (point > 0) return all.length > point ? all.slice(0, point) + '.' + all.slice(point) : all.padEnd(point, '0')
  return /[1-9]/.test(all) ? '0.' + '0'.repeat(-point) + all : '0'
}
const write = (value: number, locale: Options['locale'], digits: Digits | undefined): string => {
  if (typeof locale === 'string' || Array.isArray(locale) || locale === true) {
    const languages = locale === true ? undefined : (locale as string)
    if (digits) return value.toLocaleString(languages, digits as Intl.NumberFormatOptions)
    const text = plain(value)
    const maximumFractionDigits = text.split('.')[1]?.length ?? 0
    return maximumFractionDigits > 100 ? text : value.toLocaleString(languages, { maximumFractionDigits })
  }
  return digits ? value.toLocaleString('en-US', { ...digits, useGrouping: false } as Intl.NumberFormatOptions) : plain(value)
}
const digitsOf = (options: Options): Digits | undefined => {
  const digits: Digits = { roundingMode: 'trunc' }
  for (const name of ['minimumFractionDigits', 'maximumFractionDigits'] as const) {
    const value = options[name]
    if (value === undefined) continue
    if (!Number.isInteger(value) || value < 0 || value > 100) throw TypeError(`Expected ${name} to be an integer between 0 and 100, got ${typeof value}: ${value}`)
    digits[name] = value
  }
  const { minimumFractionDigits: least, maximumFractionDigits: most } = digits
  if (least === undefined && most === undefined) return
  if ((least as number) > (most as number)) throw RangeError(`Expected minimumFractionDigits (${least}) to not be greater than maximumFractionDigits (${most})`)
  return digits
}
/** A bigint can be larger than the numbers that Math.log10() knows. */
const log10 = (value: number | bigint): number => {
  if (typeof value === 'number') return Math.log10(value)
  const text = value.toString()
  return text.length + Math.log10(Number('0.' + text.slice(0, 15)))
}

export default function prettyBytes(number: number | bigint, options?: Options): string {
  if (typeof number !== 'bigint' && !Number.isFinite(number)) throw TypeError(`Expected a finite number, got ${typeof number}: ${number}`)
  const { bits, binary, space = true, nonBreakingSpace, signed, locale, fixedWidth } = { ...options }
  if (fixedWidth !== undefined && !(Number.isSafeInteger(fixedWidth) && fixedWidth >= 0)) throw TypeError(`Expected fixedWidth to be a non-negative integer, got ${typeof fixedWidth}: ${fixedWidth}`)
  const digits = digitsOf({ ...options })
  const sign = number < 0 ? '-' : signed ? (number ? '+' : ' ') : ''
  const size = number < 0 ? -number : number
  const base = binary ? 1024 : 1000
  let power = size >= 1 ? Math.min(Math.floor(binary ? (typeof size === 'number' ? Math.log(size) : log10(size) * Math.log(10)) / Math.log(base) : log10(size) / 3), 8) : 0
  const step = base ** power
  let value: number
  let text: string
  if (typeof size === 'number' || size <= Number.MAX_SAFE_INTEGER) value = Number(size) / step
  else {
    const whole = BigInt(base) ** BigInt(power)
    value = Number(size / whole) + Number(size % whole) / step
  }
  if (Number.isFinite(value)) {
    // The logarithm of 1000 may be a little more than 3.
    if (value < 1 && power) {
      value *= base
      power--
    }
    if (!digits) {
      value = Number(value.toPrecision(Math.max(3, Math.floor(value).toString().length)))
      if (value >= base && power < 8) {
        value /= base
        power++
      }
    }
    text = write(value, locale, digits)
  } else {
    const whole = BigInt(base) ** BigInt(power)
    text = ((size as bigint) / whole).toString()
    if (digits) {
      const least = digits.minimumFractionDigits ?? 0
      const most = Math.max(digits.maximumFractionDigits ?? 3, least)
      const rest = ((((size as bigint) % whole) * 10n ** BigInt(most)) / whole).toString().padStart(most, '0').replace(/0+$/, '').padEnd(least, '0')
      if (rest) text += '.' + rest
    }
  }
  const prefix = power ? ((binary || bits) && power === 1 ? (binary && !bits ? 'K' : 'k') : 'kMGTPEZY'[power - 1]) + (binary ? 'i' : '') : ''
  const unit = prefix + (bits ? (power ? 'bit' : 'b') : 'B')
  return (sign + text + (space ? (nonBreakingSpace ? '\u00a0' : ' ') : '') + unit).padStart(fixedWidth ?? 0)
}
