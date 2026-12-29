// The versions 5 and 6 of pretty-bytes. They round where the one of today cuts, and leave a size below 1 as it is.
import type { Options as OptionsOfToday } from './pretty-bytes.js'

export type Options = Omit<OptionsOfToday, 'nonBreakingSpace' | 'fixedWidth'>

function write(number: number, options: Options | undefined, kilo: string): string {
  if (!Number.isFinite(number)) throw TypeError(`Expected a finite number, got ${typeof number}: ${number}`)
  const { bits, binary, space = true, signed, locale, minimumFractionDigits, maximumFractionDigits } = { ...options }
  const size = Math.abs(number)
  const power = size < 1 ? 0 : Math.min(Math.floor(binary ? Math.log(size) / Math.log(1024) : Math.log10(size) / 3), 8)
  const digits = minimumFractionDigits === undefined && maximumFractionDigits === undefined ? undefined : { ...(maximumFractionDigits !== undefined && { maximumFractionDigits }), ...(minimumFractionDigits !== undefined && { minimumFractionDigits }) }
  let value = size / (binary ? 1024 : 1000) ** power
  if (size >= 1 && !digits) value = Number(value.toPrecision(3))
  const known = typeof locale === 'string' || Array.isArray(locale)
  const text = known || locale === true || digits ? value.toLocaleString(known ? (locale as string) : undefined, digits) : String(value)
  const prefix = power ? (power > 1 ? 'MGTPEZY'[power - 2] : binary && !bits ? kilo : 'k') + (binary ? 'i' : '') : ''
  const sign = number < 0 ? '-' : signed ? (number ? '+' : ' ') : ''
  return sign + (signed && !number ? '0' : text) + (space ? ' ' : '') + prefix + (bits ? (power ? 'bit' : 'b') : 'B')
}
/** The version 5, with kiB. */
export default function prettyBytes(number: number, options?: Options): string {
  return write(number, options, 'k')
}
/** The version 6, with KiB. */
export function prettyBytes6(number: number, options?: Options): string {
  return write(number, options, 'K')
}
