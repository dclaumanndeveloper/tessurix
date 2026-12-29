// Money without the mistakes of the binary numbers. The names of the currency.js package.
export type Any = number | string | Currency
export type Format = (currency?: Currency, opts?: Options) => string
export interface Options {
  symbol?: string
  separator?: string
  decimal?: string
  errorOnInvalid?: boolean
  precision?: number
  increment?: number
  /** Groups of India: 12,34,567. */
  useVedic?: boolean
  pattern?: string
  negativePattern?: string
  format?: Format
  fromCents?: boolean
}
export interface Constructor {
  (value: Any, opts?: Options): Currency
  new (value: Any, opts?: Options): Currency
}
type Settings = Required<Options> & { groups: RegExp }

const defaults = { symbol: '$', separator: ',', decimal: '.', errorOnInvalid: false, precision: 2, pattern: '!#', negativePattern: '-!#', format: write, fromCents: false }

function read(value: unknown, settings: Settings, round = true): number {
  const { decimal, errorOnInvalid, precision, fromCents } = settings
  if (value instanceof Currency && fromCents) return value.intValue
  let number: number | string = 0
  if (typeof value === 'number') number = value
  else if (value instanceof Currency) number = value.value
  else if (typeof value === 'string')
    number =
      value
        // In accounting, (1.99) is -1.99.
        .replace(/\((.*)\)/, '-$1')
        .replace(new RegExp('[^-\\d' + decimal + ']', 'g'), '')
        .replace(new RegExp('\\' + decimal, 'g'), '.') || 0
  else if (errorOnInvalid) throw Error('Invalid Input')
  // Four digits more are enough to round 1.005 to 1.01.
  if (!fromCents) number = ((number as number) * 10 ** precision).toFixed(4)
  return round ? Math.round(number as number) : (number as number)
}
function write(currency?: Currency, settings?: Options): string {
  const { pattern, negativePattern, symbol, separator, decimal, groups } = settings as Settings
  const [whole = '', cents] = String(currency).replace(/^-/, '').split('.')
  return ((currency as Currency).value >= 0 ? pattern : negativePattern).replace('!', symbol).replace('#', whole.replace(groups, '$1' + separator) + (cents ? decimal + cents : ''))
}

class Currency {
  readonly intValue: number
  readonly value: number
  /** @internal */ readonly s: Settings
  /** @internal */ readonly p: number

  constructor(value: Any, options?: Options) {
    const settings = { ...defaults, ...options } as Settings
    const precision = 10 ** settings.precision
    settings.increment ||= 1 / precision
    settings.groups = settings.useVedic ? /(\d)(?=(\d\d)+\d\b)/g : /(\d)(?=(\d{3})+\b)/g
    this.intValue = read(value, settings)
    this.value = this.intValue / precision
    this.s = settings
    this.p = precision
  }
  /** The same settings with another number of cents. */
  private next(cents: number): Currency {
    return new Currency(cents / (this.s.fromCents ? 1 : this.p), this.s)
  }
  add(number: Any): Currency {
    return this.next(this.intValue + read(number, this.s))
  }
  subtract(number: Any): Currency {
    return this.next(this.intValue - read(number, this.s))
  }
  multiply(number: Any): Currency {
    return this.next(this.intValue * (number as number))
  }
  divide(number: Any): Currency {
    return new Currency(this.intValue / read(number, this.s, false), this.s)
  }
  /** Equal parts. The cents that are left go to the first ones. */
  distribute(count: number): Currency[] {
    const { intValue, s, p } = this
    const unit = s.fromCents ? 1 : p
    const part = Math[intValue >= 0 ? 'floor' : 'ceil'](intValue / count)
    let left = Math.abs(intValue - part * count)
    const list: Currency[] = []
    for (let at = count; at !== 0; at--) {
      const item = new Currency(part / unit, s)
      list.push(left-- > 0 ? item[intValue >= 0 ? 'add' : 'subtract'](1 / unit) : item)
    }
    return list
  }
  dollars(): number {
    return ~~this.value
  }
  cents(): number {
    return ~~(this.intValue % this.p)
  }
  format(options?: Options | Format): string {
    if (typeof options === 'function') return options(this, this.s)
    return this.s.format(this, { ...this.s, ...options })
  }
  toString(): string {
    const { increment, precision } = this.s
    return (Math.round(this.intValue / this.p / increment) * increment).toFixed(precision)
  }
  toJSON(): number {
    return this.value
  }
}
export type { Currency }

function create(value: Any, options?: Options): Currency {
  return new Currency(value, options)
}
/** currency(1) and new currency(1) are the same. */
const currency = /* @__PURE__ */ Object.assign(create, { prototype: Currency.prototype }) as unknown as Constructor
export default currency
