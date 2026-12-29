import { type Inside, type InsideFactory, type OpUnitType, plugin, type UnitTypeLongPlural } from '../index.js'
export type DurationUnitsObjectType = Partial<Record<Exclude<UnitTypeLongPlural, 'dates'> | 'weeks', number>>
export type DurationUnitType = Exclude<OpUnitType, 'date' | 'dates'>
export type CreateDurationType = ((units: DurationUnitsObjectType) => Duration) & ((time: number, unit?: DurationUnitType) => Duration) & ((ISO_8601: string) => Duration)
export type AddDurationType = CreateDurationType & ((duration: Duration) => Duration)
declare module '../index.js' {
  interface Dayjs {
    add(duration: Duration): Dayjs
    subtract(duration: Duration): Dayjs
  }
  interface DayjsFactory {
    duration: CreateDurationType
    isDuration(value: unknown): value is Duration
  }
}
type Units = 'years' | 'months' | 'days' | 'hours' | 'minutes' | 'seconds' | 'milliseconds' | 'weeks'
const day = 864e5
const lengths: Record<Units, number> = { years: day * 365, months: (day * 365) / 12, days: day, hours: 36e5, minutes: 6e4, seconds: 1000, milliseconds: 1, weeks: day * 7 }
const largest = ['years', 'months', 'days', 'hours', 'minutes', 'seconds'] as const
const written = /^(-|\+)?P(?:([-+]?[0-9,.]*)Y)?(?:([-+]?[0-9,.]*)M)?(?:([-+]?[0-9,.]*)W)?(?:([-+]?[0-9,.]*)D)?(?:T(?:([-+]?[0-9,.]*)H)?(?:([-+]?[0-9,.]*)M)?(?:([-+]?[0-9,.]*)S)?)?$/
const letters = /\[([^\]]+)]|YYYY|YY|Y|M{1,2}|D{1,2}|H{1,2}|m{1,2}|s{1,2}|SSS/g
let dayjs: InsideFactory
const unitOf = (unit?: string) => `${dayjs().$utils().p(unit)}s` as Units
const pad = (value: unknown, length: number) => String(dayjs().$utils().s(value, length, '0'))
export class Duration {
  $d: Partial<Record<Units, number>> = {}
  $l: string
  $ms = Number.NaN
  constructor(input?: unknown, unit?: string, locale?: string) {
    this.$l = locale ?? dayjs.locale()
    if (unit) this.#from((input as number) * lengths[unitOf(unit)])
    else if (input === undefined || typeof input === 'number') this.#from(input ?? 0)
    else if (typeof input === 'object') {
      for (const [name, value] of Object.entries(input ?? {})) this.$d[unitOf(name)] = value
      this.#sum()
    } else if (typeof input === 'string') {
      const found = written.exec(input)
      if (!found) return
      const at = (index: number) => Number(found[index] ?? 0)
      this.$d = { years: at(2), months: at(3), weeks: at(4), days: at(5), hours: at(6), minutes: at(7), seconds: at(8) }
      this.#sum()
    }
  }
  #sum() {
    this.$ms = 0
    for (const [unit, value] of Object.entries(this.$d)) this.$ms += (value || 0) * lengths[unit as Units]
  }
  #from(time: number) {
    this.$ms = time
    let rest = time
    for (const unit of largest) {
      this.$d[unit] = Math.trunc(rest / lengths[unit])
      rest %= lengths[unit]
    }
    this.$d.milliseconds = rest
  }
  toISOString(): string {
    const at = this.$d
    const seconds = at.milliseconds ? Math.round(((at.seconds || 0) + at.milliseconds / 1000) * 1000) / 1000 : at.seconds || 0
    let negative = false
    const part = (value: number | undefined, letter: string) => {
      if (!value) return ''
      negative ||= value < 0
      return Math.abs(value) + letter
    }
    const date = part(at.years, 'Y') + part(at.months, 'M') + part((Number(at.days) || 0) + (at.weeks || 0) * 7, 'D')
    const time = part(at.hours, 'H') + part(at.minutes, 'M') + part(seconds, 'S')
    return date || time ? `${negative ? '-' : ''}P${date}${time && `T${time}`}` : 'P0D'
  }
  toJSON(): string {
    return this.toISOString()
  }
  format(template?: string): string {
    const at = this.$d
    const values: Record<string, number | undefined> = { Y: at.years, M: at.months, D: at.days, H: at.hours, m: at.minutes, s: at.seconds, S: at.milliseconds }
    return (template || 'YYYY-MM-DDTHH:mm:ss').replace(letters, (match, plain?: string) => plain || (match.length === 1 ? String(values[match]) : pad(values[match[0] as string], match.length)))
  }
  as(unit: DurationUnitType): number {
    return this.$ms / lengths[unitOf(unit)]
  }
  get(unit: DurationUnitType): number {
    const name = unitOf(unit)
    return (name === 'milliseconds' ? this.$ms % 1000 : name === 'weeks' ? Math.trunc(this.$ms / lengths.weeks) : this.$d[name]) || 0
  }
  #plus(input: unknown, unit: string | undefined, sign: number) {
    const other = unit ? (input as number) * lengths[unitOf(unit)] : (input instanceof Duration ? input : new Duration(input, undefined, this.$l)).$ms
    return new Duration(this.$ms + other * sign, undefined, this.$l)
  }
  add(time: number, unit?: DurationUnitType): Duration
  add(duration: Duration | DurationUnitsObjectType | string): Duration
  add(input: unknown, unit?: string): Duration {
    return this.#plus(input, unit, 1)
  }
  subtract(time: number, unit?: DurationUnitType): Duration
  subtract(duration: Duration | DurationUnitsObjectType | string): Duration
  subtract(input: unknown, unit?: string): Duration {
    return this.#plus(input, unit, -1)
  }
  locale(name: string): Duration {
    const other = this.clone()
    other.$l = name
    return other
  }
  clone(): Duration {
    return new Duration(this.$ms, undefined, this.$l)
  }
  /** In words. It needs the plugin relativeTime. */
  humanize(withSuffix?: boolean): string {
    // One reading of the clock: with two, 90 minutes are sometimes 89.99, and one hour less.
    const now = dayjs()
    return (now.add(this.$ms, 'ms').locale(this.$l) as Inside & { from(date: unknown, without: boolean): string }).from(now, !withSuffix)
  }
  valueOf(): number {
    return this.asMilliseconds()
  }
  milliseconds(): number {
    return this.get('milliseconds')
  }
  asMilliseconds(): number {
    return this.as('milliseconds')
  }
  seconds(): number {
    return this.get('seconds')
  }
  asSeconds(): number {
    return this.as('seconds')
  }
  minutes(): number {
    return this.get('minutes')
  }
  asMinutes(): number {
    return this.as('minutes')
  }
  hours(): number {
    return this.get('hours')
  }
  asHours(): number {
    return this.as('hours')
  }
  days(): number {
    return this.get('days')
  }
  asDays(): number {
    return this.as('days')
  }
  weeks(): number {
    return this.get('weeks')
  }
  asWeeks(): number {
    return this.as('weeks')
  }
  months(): number {
    return this.get('months')
  }
  asMonths(): number {
    return this.as('months')
  }
  years(): number {
    return this.get('years')
  }
  asYears(): number {
    return this.as('years')
  }
}
/** dayjs.duration(90, 'minutes') */
export default plugin((proto, factory) => {
  dayjs = factory
  const { add, subtract } = proto
  Object.assign(dayjs, { duration: (input?: unknown, unit?: string) => new Duration(input, unit), isDuration: (value: unknown) => value instanceof Duration })
  const move = (date: Inside, by: Duration, sign: number) => [...largest, 'milliseconds' as const].reduce((now, unit) => now.add(by.get(unit) * sign, unit), date)
  proto.add = function (value, unit) {
    return value instanceof Duration ? move(this, value, 1) : add.call(this, value, unit)
  }
  proto.subtract = function (value, unit) {
    return value instanceof Duration ? move(this, value, -1) : subtract.call(this, value, unit)
  }
})
