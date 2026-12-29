// Dates with a time zone, with the names and the results of @date-fns/tz. The rules of the zones come from Intl, and nothing of them is in the page.
import { type ContextFn, constructFromSymbol, type DateArg } from './date.js'

export { constructFromSymbol }

const writers: Record<string, Intl.DateTimeFormat | null> = {}
/** The answers of Intl, which take long. Since 1980, every clock changes at the start of a minute. */
const known = new Map<string, number>()
const minutes = (text: string): number => {
  const [, sign, hours, rest = 0, seconds = 0] = /([+-])(\d\d):?(\d\d)?(?::(\d\d))?/.exec(text) || []
  return hours ? (sign === '-' ? -1 : 1) * (+hours * 60 + +rest + +seconds / 60) : 0
}
/** How many minutes the clock of the zone is ahead of UTC at that moment. NaN when the zone or the date isn't valid. */
export function tzOffset(timeZone: string | undefined, date: Date): number {
  const zone = timeZone || ''
  if (writers[zone] === undefined)
    try {
      writers[zone] = new Intl.DateTimeFormat('en-US', { timeZone: timeZone || undefined, timeZoneName: 'longOffset' })
    } catch {
      writers[zone] = null
    }
  const writer = writers[zone]
  // An old browser doesn't know the zones that are only an offset, as +03:00.
  if (!writer) return /[+-]\d\d/.test(zone) ? minutes(zone) : Number.NaN
  const time = +date
  if (Number.isNaN(time)) return time
  const ask = () => minutes(writer.format(time).split('GMT')[1] || '')
  // The old changes came at any second.
  if (time < 315532800000) return ask()
  const near = `${zone} ${Math.floor(time / 60000)}`
  let offset = known.get(near)
  if (offset === undefined) {
    offset = ask()
    if (known.size > 5000) known.clear()
    known.set(near, offset)
  }
  return offset
}

export type TZNameFormat = 'short' | 'long' | 'shortOffset' | 'longOffset' | 'shortGeneric' | 'longGeneric'
/** The name of the zone at that moment, in English. */
export const tzName = (timeZone: string, date: Date, format: TZNameFormat = 'long'): string =>
  new Intl.DateTimeFormat('en-US', { hour: 'numeric', timeZone, timeZoneName: format }).format(date).split(/\s/g).slice(2).join(' ')

export interface TZChange {
  /** The moment of the change. */
  date: Date
  /** How many minutes the clock moved. */
  change: number
  /** The offset from then on, in minutes. */
  offset: number
}
export interface TZChangeInterval {
  start: Date
  end: Date
}
/** The changes of the clock between two dates, as the start and the end of daylight saving time. */
export function tzScan(timeZone: string, interval: TZChangeInterval): TZChange[] {
  const found: TZChange[] = []
  // Each step is only opened in smaller ones when the clock is different at its end.
  const look = (from: Date, end: number, [step, ...smaller]: ('Month' | 'Date' | 'Hours')[]) => {
    const at = new Date(from)
    let last = tzOffset(timeZone, at)
    while (+at < end) {
      const before = new Date(at)
      if (step === 'Month') at.setUTCMonth(at.getUTCMonth() + 1)
      else if (step === 'Date') at.setUTCDate(at.getUTCDate() + 1)
      else at.setUTCHours(at.getUTCHours() + 1)
      const offset = tzOffset(timeZone, at)
      if (offset !== last) {
        if (smaller.length) look(before, +at, smaller)
        else found.push({ date: new Date(at), change: offset - last, offset })
      }
      last = offset
    }
  }
  const start = new Date(interval.start)
  const end = new Date(interval.end)
  look(new Date(start.setUTCSeconds(0, 0)), end.setUTCSeconds(0, 0), ['Month', 'Date', 'Hours'])
  return found
}

const day = 86400000
const ahead = (zone: string | undefined, time: number) => Math.round(tzOffset(zone, new Date(time)) * 60) * 1000
/** The moment when the clock of the zone shows that time. A time that the clock jumped goes forward, and one that it showed twice is the first. */
function moment(zone: string | undefined, clock: number): number {
  const before = ahead(zone, clock - day)
  const after = ahead(zone, clock + day)
  for (const offset of [before, after]) if (ahead(zone, clock - offset) === offset) return clock - offset
  // Two changes in the same days, or the time that doesn't exist.
  const near = ahead(zone, clock - before)
  return ahead(zone, clock - near) === near && near !== before && near !== after ? clock - near : clock - before
}

type Set = (...values: number[]) => number
const native = Date.prototype as unknown as Record<string, Set>
/** A date whose getters and setters are the ones of the clock of a zone. */
export class TZDateMini extends Date {
  readonly timeZone: string | undefined
  // What the clock of the zone shows, kept in the UTC fields.
  protected declare readonly internal: Date
  constructor()
  constructor(date: Date | string | number, timeZone?: string)
  constructor(year: number, month: number, timeZone?: string)
  constructor(year: number, month: number, date: number, timeZone?: string)
  constructor(year: number, month: number, date: number, hours: number, timeZone?: string)
  constructor(year: number, month: number, date: number, hours: number, minutes: number, timeZone?: string)
  constructor(year: number, month: number, date: number, hours: number, minutes: number, seconds: number, timeZone?: string)
  constructor(year: number, month: number, date: number, hours: number, minutes: number, seconds: number, ms: number, timeZone?: string)
  constructor(...given: unknown[]) {
    super()
    const parts = [...given]
    this.timeZone = parts.length > 1 && typeof parts.at(-1) === 'string' ? (parts.pop() as string) : undefined
    Object.defineProperty(this, 'internal', { value: new Date(), writable: true })
    const [first] = parts
    if (!parts.length) this.setTime(Date.now())
    else if (typeof first === 'number' && typeof parts[1] === 'number') this.setTime(moment(this.timeZone, Date.UTC(...(parts as [number, number]))))
    else this.setTime(+new Date(first as number))
  }
  static tz(tz: string): TZDateMini
  static tz(tz: string, date: Date | string | number): TZDateMini
  static tz(tz: string, year: number, month: number, ...rest: number[]): TZDateMini
  static tz(tz: string, ...parts: unknown[]): TZDateMini {
    // biome-ignore lint/complexity/noThisInStatic: the class that was called
    const Class = this as unknown as new (...parts: unknown[]) => TZDateMini
    return new Class(...(parts.length ? parts : [Date.now()]), tz)
  }
  /** The same moment in the clock of another zone. */
  withTimeZone(timeZone: string): this {
    const Class = this.constructor as new (time: number, timeZone: string) => this
    return new Class(+this, timeZone)
  }
  override getTimezoneOffset(): number {
    return Math.trunc(-tzOffset(this.timeZone, this)) + 0
  }
  override setTime(time: number): number {
    super.setTime(time)
    this.internal.setTime(+this + ahead(this.timeZone, +this))
    if (Number.isNaN(+this.internal)) super.setTime(Number.NaN)
    return +this
  }
  [constructFromSymbol](date: DateArg): this {
    const Class = this.constructor as new (time: number, timeZone: string | undefined) => this
    return new Class(+new Date(date), this.timeZone)
  }
}
for (const name of Object.getOwnPropertyNames(native)) {
  const utc = name.replace(/^(get|set)(?!UTC)/, '$1UTC')
  if (utc === name || !native[utc]) continue
  const own = (method: string, value: (this: TZDateMini, ...values: number[]) => number) => Object.defineProperty(TZDateMini.prototype, method, { value, writable: true, configurable: true })
  const change = native[utc]
  if (name.startsWith('get'))
    own(name, function () {
      return change.call(this.internal)
    })
  else {
    own(name, function (...values) {
      return this.setTime(moment(this.timeZone, change.apply(this.internal, values)))
    })
    own(utc, function (...values) {
      return this.setTime(change.apply(this, values))
    })
  }
}

/** As TZDateMini, and the texts of the date are also the ones of the zone. */
export class TZDate extends TZDateMini {
  declare static tz: {
    (tz: string): TZDate
    (tz: string, date: Date | string | number): TZDate
    (tz: string, year: number, month: number, ...rest: number[]): TZDate
  }
  #offset(between = ''): string {
    const offset = this.getTimezoneOffset()
    const two = (value: number) => String(value).padStart(2, '0')
    return (offset > 0 ? '-' : '+') + two(Math.floor(Math.abs(offset) / 60)) + between + two(Math.abs(offset) % 60)
  }
  override toISOString(): string {
    return this.internal.toISOString().slice(0, -1) + this.#offset(':')
  }
  override toDateString(): string {
    const [name, date, month, year] = this.internal.toUTCString().split(' ')
    return `${name?.slice(0, -1)} ${month} ${date} ${year}`
  }
  override toTimeString(): string {
    return `${this.internal.toUTCString().split(' ')[4]} GMT${this.#offset()} (${tzName(this.timeZone as string, this)})`
  }
  override toString(): string {
    return this.toDateString() + ' ' + this.toTimeString()
  }
  override toLocaleString(locales?: Intl.LocalesArgument, options?: Intl.DateTimeFormatOptions): string {
    return super.toLocaleString(locales, { ...options, timeZone: options?.timeZone || this.timeZone })
  }
  override toLocaleDateString(locales?: Intl.LocalesArgument, options?: Intl.DateTimeFormatOptions): string {
    return super.toLocaleDateString(locales, { ...options, timeZone: options?.timeZone || this.timeZone })
  }
  override toLocaleTimeString(locales?: Intl.LocalesArgument, options?: Intl.DateTimeFormatOptions): string {
    return super.toLocaleTimeString(locales, { ...options, timeZone: options?.timeZone || this.timeZone })
  }
}

/** For the option `in` of the functions of dates: they count in the clock of that zone. */
export const tz =
  (timeZone: string): ContextFn<TZDate> =>
  (value) =>
    TZDate.tz(timeZone, +new Date(value))
