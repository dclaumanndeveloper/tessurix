// The date of Day.js, with the same names. Its plugins and languages are in ./plugin and ./locale.
export type ConfigType = ConfigTypeMap[keyof ConfigTypeMap]
export interface ConfigTypeMap {
  default: string | number | Date | Dayjs | null | undefined
}
export interface FormatObject {
  locale?: string
  format?: string
  utc?: boolean
}
export type OptionType = FormatObject | string | string[]
export type UnitTypeShort = 'd' | 'D' | 'M' | 'y' | 'h' | 'm' | 's' | 'ms'
export type UnitTypeLong = 'millisecond' | 'second' | 'minute' | 'hour' | 'day' | 'month' | 'year' | 'date'
export type UnitTypeLongPlural = 'milliseconds' | 'seconds' | 'minutes' | 'hours' | 'days' | 'months' | 'years' | 'dates'
export type UnitType = UnitTypeLong | UnitTypeLongPlural | UnitTypeShort
export type OpUnitType = UnitType | 'week' | 'weeks' | 'w'
export type QUnitType = UnitType | 'quarter' | 'quarters' | 'Q'
export type ManipulateType = Exclude<OpUnitType, 'date' | 'dates'>
export interface Dayjs {
  clone(): Dayjs
  isValid(): boolean
  year(): number
  year(value: number): Dayjs
  month(): number
  month(value: number): Dayjs
  date(): number
  date(value: number): Dayjs
  day(): 0 | 1 | 2 | 3 | 4 | 5 | 6
  day(value: number): Dayjs
  hour(): number
  hour(value: number): Dayjs
  minute(): number
  minute(value: number): Dayjs
  second(): number
  second(value: number): Dayjs
  millisecond(): number
  millisecond(value: number): Dayjs
  set(unit: UnitType, value: number): Dayjs
  get(unit: UnitType): number
  add(value: number, unit?: ManipulateType): Dayjs
  subtract(value: number, unit?: ManipulateType): Dayjs
  startOf(unit: OpUnitType): Dayjs
  endOf(unit: OpUnitType): Dayjs
  format(template?: string): string
  diff(date?: ConfigType, unit?: QUnitType | OpUnitType, float?: boolean): number
  valueOf(): number
  unix(): number
  daysInMonth(): number
  toDate(): Date
  toJSON(): string
  toISOString(): string
  toString(): string
  utcOffset(): number
  isBefore(date?: ConfigType, unit?: OpUnitType): boolean
  isSame(date?: ConfigType, unit?: OpUnitType): boolean
  isAfter(date?: ConfigType, unit?: OpUnitType): boolean
  locale(): string
  locale(preset: string | ILocale, object?: Partial<ILocale>): Dayjs
}
type Relative = string | ((value: number | string, withoutSuffix: boolean, key: string, isFuture: boolean) => string)
type Names = string[] | (((date: Dayjs, template: string) => string) & { s?: string[]; f?: string[] })
export interface ILocale {
  name: string
  weekdays?: string[]
  weekdaysShort?: string[]
  weekdaysMin?: string[]
  months?: Names
  monthsShort?: Names
  weekStart?: number
  yearStart?: number
  ordinal?: (value: number, period?: string) => number | string
  formats?: Partial<Record<string, string>>
  relativeTime?: Partial<Record<string, Relative>>
  meridiem?: (hour: number, minute: number, isLowercase?: boolean) => string
  invalidDate?: string
  calendar?: Record<string, unknown>
  preparse?: (text: string) => string
  postformat?: (text: string) => string
}
interface DayjsClass {
  new (config?: unknown): Dayjs
  prototype: Dayjs
}
export type PluginFunc<T = unknown> = (option: T, c: DayjsClass, d: DayjsFactory) => void
/** What dayjs has besides the call. Each plugin adds its names here. */
export interface DayjsFactory {
  (date?: ConfigType): Dayjs
  (date?: ConfigType, format?: OptionType, strict?: boolean): Dayjs
  (date?: ConfigType, format?: OptionType, locale?: string, strict?: boolean): Dayjs
  extend<T = unknown>(plugin: PluginFunc<T>, option?: T): DayjsFactory
  locale(preset?: string | ILocale | null, object?: Partial<ILocale> | null, isLocal?: boolean): string
  isDayjs(value: unknown): value is Dayjs
  unix(seconds: number): Dayjs
  Ls: Record<string, ILocale>
}

/** The inside of a date, as the plugins see it. */
export interface Inside {
  $L: string
  $d: Date
  $x: { $timezone?: string | undefined; $localOffset?: number }
  $u?: boolean | undefined
  $offset?: number | undefined
  $y: number
  $M: number
  $D: number
  $W: number
  $H: number
  $m: number
  $s: number
  $ms: number
  init(): void
  parse(config: Config): void
  $utils(): typeof tools
  $locale(): ILocale
  $g(input: number | undefined, field: '$y' | '$M' | '$D' | '$W' | '$H' | '$m' | '$s' | '$ms', unit: string): unknown
  $set(unit: string, value: number): Inside
  set(unit: string, value: number): Inside
  get(unit: string): number
  year(): number
  year(value: number): Inside
  month(): number
  month(value: number): Inside
  date(): number
  date(value: number): Inside
  day(): number
  day(value: number): Inside
  clone(): Inside
  add(value: unknown, unit?: string): Inside
  subtract(value: unknown, unit?: string): Inside
  startOf(unit?: string, start?: boolean): Inside
  endOf(unit?: string): Inside
  format(template?: string): string
  diff(date?: unknown, unit?: string, float?: boolean): number
  utcOffset(): number
  isValid(): boolean
  isSame(date?: unknown, unit?: string): boolean
  isBefore(date?: unknown, unit?: string): boolean
  isAfter(date?: unknown, unit?: string): boolean
  daysInMonth(): number
  toDate(type?: string): Date
  valueOf(): number
  toISOString(): string
  toString(): string
  locale(): string
  locale(preset?: string | ILocale | undefined, object?: Partial<ILocale>): Inside
}
export interface Config {
  date?: unknown
  args?: unknown[]
  utc?: boolean | undefined
  locale?: string | undefined
  x?: Inside['$x']
  $offset?: number | undefined
}
/** dayjs(…) and the names that the plugins use. */
export interface InsideFactory {
  (date?: unknown, config?: unknown, locale?: unknown, strict?: unknown): Inside
  locale(preset?: string | ILocale | null, object?: Partial<ILocale> | null, isLocal?: boolean): string
  unix(seconds: number): Inside
  Ls: Record<string, ILocale>
  en: ILocale
  p: Record<string, boolean>
}
/** A plugin written with the inside of the date. */
export const plugin = <T = unknown>(change: (proto: Inside, dayjs: InsideFactory, option: T | undefined, create: new (config: Config) => Inside) => void): PluginFunc<T> => (option, c, d) =>
  change(c.prototype as unknown as Inside, d as unknown as InsideFactory, option, c as unknown as new (config: Config) => Inside)

const Second = 1000
const Minute = 60 * Second
const Hour = 60 * Minute
const Day = 24 * Hour
export const defaultFormat = 'YYYY-MM-DDTHH:mm:ssZ'
const invalid = 'Invalid Date'
const written = /^(\d{4})[-/]?(\d{1,2})?[-/]?(\d{0,2})[Tt\s]*(\d{1,2})?:?(\d{1,2})?:?(\d{1,2})?[.:]?(\d+)?$/
const letters = /\[([^\]]+)]|YYYY|YY|M{1,4}|D{1,2}|d{1,4}|H{1,2}|h{1,2}|a|A|m{1,2}|s{1,2}|Z{1,2}|SSS/g
const shorts: Record<string, string> = { M: 'month', y: 'year', w: 'week', d: 'day', D: 'date', h: 'hour', m: 'minute', s: 'second', ms: 'millisecond', Q: 'quarter' }
const setters: Record<string, string> = { day: 'Date', date: 'Date', month: 'Month', year: 'FullYear', hour: 'Hours', minute: 'Minutes', second: 'Seconds', millisecond: 'Milliseconds' }
const lengths: Record<string, number> = { week: 7 * Day, day: Day, hour: Hour, minute: Minute, second: Second }

/** The number with the zeros before it. It is the number itself when it has the size already. */
const pad = (value: unknown, length: number, fill: string) => {
  const text = String(value)
  return !text || text.length >= length ? (value as string) : text.padStart(length, fill)
}
const whole = (value: number) => (value < 0 ? Math.ceil(value) || 0 : Math.floor(value))
const months = (a: Inside, b: Inside): number => {
  if (a.date() < b.date()) return -months(b, a)
  const all = (b.year() - a.year()) * 12 + (b.month() - a.month())
  const anchor = a.clone().add(all, 'month')
  const rest = b.valueOf() - anchor.valueOf()
  const other = a
    .clone()
    .add(all + (rest < 0 ? -1 : 1), 'month')
    .valueOf()
  return -(all + rest / (rest < 0 ? anchor.valueOf() - other : other - anchor.valueOf())) || 0
}

let current = 'en'
/** [1st] */
export const english = (value: number): string => {
  const ends = ['th', 'st', 'nd', 'rd']
  const rest = value % 100
  return `[${value}${ends[(rest - 20) % 10] || ends[rest] || ends[0]}]`
}
const languages: Record<string, ILocale> = {
  en: {
    name: 'en',
    weekdays: 'Sunday_Monday_Tuesday_Wednesday_Thursday_Friday_Saturday'.split('_'),
    months: 'January_February_March_April_May_June_July_August_September_October_November_December'.split('_'),
    ordinal: english,
  },
}
function language(preset?: string | ILocale | null, object?: Partial<ILocale> | null, isLocal?: boolean): string {
  if (!preset) return current
  let found: string | undefined
  if (typeof preset === 'string') {
    const name = preset.toLowerCase()
    if (object) languages[name] = object as ILocale
    if (languages[name]) found = name
    // pt-br without its language is pt
    else if (name.includes('-')) return language(preset.split('-')[0])
  } else {
    found = preset.name
    languages[found] = preset
  }
  if (!isLocal && found) current = found
  return found || (isLocal ? '' : current)
}

const isDayjs = (value: unknown): value is Dayjs => value instanceof Moment || !!(value as { $isDayjsObject?: boolean } | null)?.$isDayjsObject
const create = (...args: unknown[]): Inside => {
  const [date, config] = args
  if (isDayjs(date)) return date.clone() as unknown as Inside
  return new Moment({ ...(typeof config === 'object' && config), date, args }) as unknown as Inside
}
/** A date with the language and the zone of another one. */
const like = (date: unknown, from: Inside) => create(date, { locale: from.$L, utc: from.$u, x: from.$x, $offset: from.$offset })
const tools = { s: pad, z: zone, m: months, a: whole, p: (unit?: unknown) => shorts[unit as string] || String(unit || '').toLowerCase().replace(/s$/, ''), u: (value: unknown): value is undefined => value === undefined, l: language, i: isDayjs, w: like }
function zone(date: Inside) {
  const minutes = date.utcOffset()
  const all = Math.abs(minutes)
  return `${minutes >= 0 ? '+' : '-'}${pad(Math.floor(all / 60), 2, '0')}:${pad(all % 60, 2, '0')}`
}
function read({ date, utc }: Config): Date {
  if (date === null) return new Date(Number.NaN)
  if (date === undefined) return new Date()
  if (typeof date === 'string' && !/Z$/i.test(date)) {
    const found = written.exec(date)
    if (found) {
      const at = (index: number, other: number) => Number(found[index] || other)
      const parts = [Number(found[1]), Number(found[2]) - 1 || 0, at(3, 1), at(4, 0), at(5, 0), at(6, 0), Number((found[7] || '0').slice(0, 3))] as const
      return utc ? new Date(Date.UTC(...parts)) : new Date(...parts)
    }
  }
  return new Date(date as string)
}
const nameAt = (names: Names | undefined, index: number, date: Inside, template: string, full?: Names, length?: number): string =>
  (names && (typeof names === 'function' ? names(date as unknown as Dayjs, template) : names[index])) || (full as string[])[index]?.slice(0, length) || ''

class Moment {
  declare $L: string
  declare $d: Date
  declare $x: Inside['$x']
  declare $u?: boolean
  declare $offset?: number
  declare $y: number
  declare $M: number
  declare $D: number
  declare $W: number
  declare $H: number
  declare $m: number
  declare $s: number
  declare $ms: number
  // They are put on the prototype below.
  declare year: Inside['year']
  declare month: Inside['month']
  declare date: Inside['date']
  declare day: Inside['day']
  constructor(config: Config) {
    this.$L = language(config.locale, null, true)
    this.parse(config)
    this.$x = this.$x || config.x || {}
  }
  parse(config: Config): void {
    this.$d = read(config)
    this.init()
  }
  init(): void {
    const date = this.$d
    this.$y = date.getFullYear()
    this.$M = date.getMonth()
    this.$D = date.getDate()
    this.$W = date.getDay()
    this.$H = date.getHours()
    this.$m = date.getMinutes()
    this.$s = date.getSeconds()
    this.$ms = date.getMilliseconds()
  }
  $utils(): typeof tools {
    return tools
  }
  isValid(): boolean {
    return !Number.isNaN(this.$d.getTime())
  }
  isSame(date?: unknown, unit?: string): boolean {
    const other = create(date).valueOf()
    return this.startOf(unit).valueOf() <= other && other <= this.endOf(unit).valueOf()
  }
  isAfter(date?: unknown, unit?: string): boolean {
    return create(date).valueOf() < this.startOf(unit).valueOf()
  }
  isBefore(date?: unknown, unit?: string): boolean {
    return this.endOf(unit).valueOf() < create(date).valueOf()
  }
  $g(input: number | undefined, field: '$y' | '$M' | '$D' | '$W' | '$H' | '$m' | '$s' | '$ms', unit: string): unknown {
    return input === undefined ? this[field] : this.set(unit, input)
  }
  unix(): number {
    return Math.floor(this.valueOf() / 1000)
  }
  valueOf(): number {
    return this.$d.getTime()
  }
  startOf(unit?: string, start = true): Inside {
    const name = tools.p(unit)
    const day = (date: number, month: number) => {
      const found = like(this.$u ? Date.UTC(this.$y, month, date) : new Date(this.$y, month, date), this as Inside)
      return start ? found : found.endOf('day')
    }
    const time = (method: string, from: number) => {
      const date = (this as Inside).toDate('s')
      const values = (start ? [0, 0, 0, 0] : [23, 59, 59, 999]).slice(from)
      return like((date as unknown as Record<string, (...values: number[]) => number>)[`set${this.$u ? 'UTC' : ''}${method}`]?.(...values), this as Inside)
    }
    if (name === 'year') return start ? day(1, 0) : day(31, 11)
    if (name === 'month') return start ? day(1, this.$M) : day(0, this.$M + 1)
    if (name === 'week') {
      const first = this.$locale().weekStart || 0
      const gap = (this.$W < first ? this.$W + 7 : this.$W) - first
      return day(start ? this.$D - gap : this.$D + 6 - gap, this.$M)
    }
    if (name === 'day' || name === 'date') return time('Hours', 0)
    if (name === 'hour') return time('Minutes', 1)
    if (name === 'minute') return time('Seconds', 2)
    if (name === 'second') return time('Milliseconds', 3)
    return this.clone()
  }
  endOf(unit?: string): Inside {
    return this.startOf(unit, false)
  }
  $set(unit: string, value: number): Inside {
    const name = tools.p(unit)
    const change = (date: Inside | Moment, to: number) => {
      const method = setters[name]
      if (method) (date.$d as unknown as Record<string, (value: number) => void>)[`set${this.$u ? 'UTC' : ''}${method}`]?.(to)
    }
    if (name === 'month' || name === 'year') {
      const date = this.clone().set('date', 1)
      change(date, value)
      date.init()
      this.$d = date.set('date', Math.min(this.$D, date.daysInMonth())).$d
    } else change(this, name === 'day' ? this.$D + (value - this.$W) : value)
    this.init()
    return this as unknown as Inside
  }
  set(unit: string, value: number): Inside {
    return this.clone().$set(unit, value)
  }
  get(unit: string): number {
    return (this as unknown as Record<ReturnType<typeof tools.p>, 'x'> & { x: () => number })[tools.p(unit) as 'x']()
  }
  add(value: unknown, unit?: string): Inside {
    const amount = Number(value)
    const name = tools.p(unit)
    if (name === 'month') return this.set('month', this.$M + amount)
    if (name === 'year') return this.set('year', this.$y + amount)
    if (name === 'day' || name === 'week') {
      const date = create(this)
      return like(date.date(date.date() + Math.round((name === 'week' ? 7 : 1) * amount)), this as Inside)
    }
    return like(this.$d.getTime() + amount * (lengths[name] || 1), this as Inside)
  }
  subtract(value: unknown, unit?: string): Inside {
    return this.add((value as number) * -1, unit)
  }
  format(template?: string): string {
    const words = this.$locale()
    if (!this.isValid()) return words.invalidDate || invalid
    const text = template || defaultFormat
    const date = this as unknown as Inside
    const two = (value: number) => pad(value, 2, '0')
    return text.replace(letters, (match, plain?: string) => {
      if (plain) return plain
      switch (match) {
        case 'YY':
          return String(this.$y).slice(-2)
        case 'YYYY':
          return pad(this.$y, 4, '0')
        case 'M':
          return String(this.$M + 1)
        case 'MM':
          return two(this.$M + 1)
        case 'MMM':
          return nameAt(words.monthsShort, this.$M, date, text, words.months, 3)
        case 'MMMM':
          return nameAt(words.months, this.$M, date, text)
        case 'D':
          return String(this.$D)
        case 'DD':
          return two(this.$D)
        case 'd':
          return String(this.$W)
        case 'dd':
          return nameAt(words.weekdaysMin, this.$W, date, text, words.weekdays, 2)
        case 'ddd':
          return nameAt(words.weekdaysShort, this.$W, date, text, words.weekdays, 3)
        case 'dddd':
          return words.weekdays?.[this.$W] ?? ''
        case 'H':
          return String(this.$H)
        case 'HH':
          return two(this.$H)
        case 'h':
          return String(this.$H % 12 || 12)
        case 'hh':
          return two(this.$H % 12 || 12)
        case 'a':
        case 'A': {
          const small = match === 'a'
          if (words.meridiem) return words.meridiem(this.$H, this.$m, small)
          const half = this.$H < 12 ? 'AM' : 'PM'
          return small ? half.toLowerCase() : half
        }
        case 'm':
          return String(this.$m)
        case 'mm':
          return two(this.$m)
        case 's':
          return String(this.$s)
        case 'ss':
          return two(this.$s)
        case 'SSS':
          return pad(this.$ms, 3, '0')
        case 'Z':
          return zone(date)
        default:
          return zone(date).replace(':', '')
      }
    })
  }
  utcOffset(): number {
    // -0 is not an offset
    return -Math.round(this.$d.getTimezoneOffset() / 15) * 15 + 0
  }
  diff(date?: unknown, unit?: string, float?: boolean): number {
    const name = tools.p(unit)
    const other = create(date)
    let result = this.valueOf() - other.valueOf()
    if (name === 'year' || name === 'quarter' || name === 'month') result = months(this as unknown as Inside, other) / (name === 'year' ? 12 : name === 'quarter' ? 3 : 1)
    else if (name === 'week' || name === 'day') result = (result - (other.utcOffset() - this.utcOffset()) * Minute) / (lengths[name] as number)
    else result /= lengths[name] || 1
    return float ? result : whole(result)
  }
  daysInMonth(): number {
    return this.endOf('month').$D
  }
  $locale(): ILocale {
    return languages[this.$L] as ILocale
  }
  locale(preset?: string | ILocale, object?: Partial<ILocale>): string | Inside {
    if (!preset) return this.$L
    const date = this.clone()
    date.$L = language(preset, object, true) || date.$L
    return date
  }
  clone(): Inside {
    return like(this.$d, this as unknown as Inside)
  }
  toDate(): Date {
    return new Date(this.valueOf())
  }
  toJSON(): string | null {
    return this.isValid() ? this.toISOString() : null
  }
  toISOString(): string {
    return this.$d.toISOString()
  }
  toString(): string {
    return this.$d.toUTCString()
  }
}
const proto = Moment.prototype as unknown as Record<string, unknown>
proto.$isDayjsObject = true
for (const [unit, field] of Object.entries({ millisecond: '$ms', second: '$s', minute: '$m', hour: '$H', day: '$W', month: '$M', year: '$y', date: '$D' } as const))
  proto[unit] = function (this: Inside, input?: number) {
    return this.$g(input, field, unit)
  }

const factory = Object.assign(create, {
  prototype: Moment.prototype,
  extend(added: PluginFunc & { $i?: boolean }, option?: unknown) {
    if (!added.$i) {
      added(option, Moment as unknown as DayjsClass, dayjs)
      added.$i = true
    }
    return dayjs
  },
  locale: language,
  isDayjs,
  unix: (seconds: number) => create(seconds * 1000),
  en: languages.en,
  Ls: languages,
  p: {},
})
const dayjs = factory as unknown as DayjsFactory
type Itself = Dayjs
type Config_ = ConfigType
type Option_ = OptionType
type Unit_ = UnitType
type Op_ = OpUnitType
type Quarter_ = QUnitType
type Change_ = ManipulateType
type Plugin_<T = unknown> = PluginFunc<T>
type Short_ = UnitTypeShort
type Long_ = UnitTypeLong
type Plural_ = UnitTypeLongPlural
type Object_ = FormatObject
// dayjs.Dayjs and the other types under the name.
declare namespace dayjs {
  export type Dayjs = Itself
  export type ConfigType = Config_
  export type OptionType = Option_
  export type FormatObject = Object_
  export type UnitType = Unit_
  export type UnitTypeShort = Short_
  export type UnitTypeLong = Long_
  export type UnitTypeLongPlural = Plural_
  export type OpUnitType = Op_
  export type QUnitType = Quarter_
  export type ManipulateType = Change_
  export type PluginFunc<T = unknown> = Plugin_<T>
}
export default dayjs
