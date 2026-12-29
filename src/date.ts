// Math, text and reading of dates, with the names and the results of date-fns 4. Nothing here changes the date that it receives.
import { type Day, enUS, type FirstWeekContainsDate, type FormatDistanceToken, type FormatPart, type Locale, type LocaleDayPeriod, type LocaleUnit, type LocaleWidth, type Month, type Quarter } from './date-words.js'

export type { Day, Era, FirstWeekContainsDate, FormatDistanceToken, FormatPart, FormatRelativeToken, Locale, LocaleDayPeriod, LocaleUnit, LocaleWidth, Month, Quarter } from './date-words.js'

export type DateArg<D extends Date = Date> = D | number | string
/** Makes the date of another class, as one with a time zone. */
export type ContextFn<D extends Date = Date> = (value: DateArg<Date>) => D
export interface ContextOptions<D extends Date = Date> {
  in?: ContextFn<D> | undefined
}
export interface LocalizedOptions {
  locale?: Pick<Locale, 'options'> & Partial<Locale>
}
export interface WeekOptions {
  weekStartsOn?: Day | undefined
}
export interface FirstWeekContainsDateOptions {
  firstWeekContainsDate?: FirstWeekContainsDate | undefined
}
export interface WeekLocaleOptions<D extends Date = Date> extends ContextOptions<D>, WeekOptions, FirstWeekContainsDateOptions, LocalizedOptions {}
export type RoundingMethod = 'ceil' | 'floor' | 'round' | 'trunc'
export interface RoundingOptions {
  roundingMethod?: RoundingMethod | undefined
}
export interface Interval<Start extends DateArg = DateArg, End extends DateArg = DateArg> {
  start: Start
  end: End
}
export interface NormalizedInterval<D extends Date = Date> {
  start: D
  end: D
}
export interface StepOptions {
  step?: number | undefined
}
export type DurationUnit = 'years' | 'months' | 'weeks' | 'days' | 'hours' | 'minutes' | 'seconds'
export type Duration = Partial<Record<DurationUnit, number>>
export type DateValues = Partial<Record<'year' | 'month' | 'date' | 'hours' | 'minutes' | 'seconds' | 'milliseconds', number>>
export type DefaultOptions = WeekOptions & FirstWeekContainsDateOptions & { locale?: Locale | undefined }
type In<D extends Date> = ContextOptions<D> | undefined
type Source<D extends Date> = ContextFn<D> | DateArg<D> | null | undefined

export const daysInWeek = 7
export const daysInYear = 365.2425
export const maxTime = 8.64e15
export const minTime = -maxTime
export const millisecondsInWeek = 604800000
export const millisecondsInDay = 86400000
export const millisecondsInHour = 3600000
export const millisecondsInMinute = 60000
export const millisecondsInSecond = 1000
export const minutesInYear = 525600
export const minutesInMonth = 43200
export const minutesInDay = 1440
export const minutesInHour = 60
export const monthsInQuarter = 3
export const monthsInYear = 12
export const quartersInYear = 4
export const secondsInHour = 3600
export const secondsInMinute = 60
export const secondsInDay = 86400
export const secondsInWeek = 604800
export const secondsInYear = 31556952
export const secondsInMonth = 2629746
export const secondsInQuarter = 7889238
/** Where a class of dates says how to make another of its own. */
export const constructFromSymbol = /* @__PURE__ */ Symbol.for('constructDateFrom')

/** A date of the same class as the first, or that the function makes. */
export function constructFrom<D extends Date = Date>(source: Source<D>, value: DateArg<Date>): D {
  if (typeof source === 'function') return source(value)
  if (source && typeof source === 'object') {
    const make = (source as unknown as Record<symbol, ((value: DateArg<Date>) => D) | undefined>)[constructFromSymbol]
    if (make) return make.call(source, value)
    if (source instanceof Date) return new (source.constructor as new (value: DateArg<Date>) => D)(value)
  }
  return new Date(value) as D
}
export const constructNow = <D extends Date = Date>(source?: Source<D>): D => constructFrom(source, Date.now())
export const toDate = <D extends Date = Date>(date: DateArg<D>, context?: ContextFn<D> | null): D => constructFrom<D>(context || date, date)

// The dates of a question, all of the same class.
function alike<D extends Date>(options: In<D>, ...dates: DateArg<Date>[]): D[] {
  const source = options?.in || (dates.find((date) => typeof date === 'object') as D | undefined)
  return dates.map((date) => constructFrom<D>(source, date))
}
const pair = <D extends Date>(options: In<D>, first: DateArg<Date>, second: DateArg<Date>) => alike<D>(options, first, second) as [D, D]
const time = (date: DateArg<Date>) => constructFrom(date as Source<Date>, date).getTime()
const midnight = <D extends Date>(date: D): D => {
  date.setHours(0, 0, 0, 0)
  return date
}
/** Returns the date after the change that comes with it. */
const after = <D extends Date>(date: D, _change: number): D => date
const lastMoment = <D extends Date>(date: D): D => {
  date.setHours(23, 59, 59, 999)
  return date
}
// Midnight of a day of the calendar, in the class of the source.
const dayAt = <D extends Date>(source: Source<D>, year: number, month: number, day: number): D => {
  const date = constructFrom(source, 0)
  date.setFullYear(year, month, day)
  return midnight(date)
}
const invalid = () => new RangeError('Invalid time value')
const zeros = (value: number, size: number) => (value < 0 ? '-' : '') + String(Math.abs(value)).padStart(size, '0')
const whole = (value: number, method: RoundingMethod = 'trunc') => Math[method](value) + 0
// How far the clock of the place is from UTC, with the seconds of the old time zones.
const offset = (date: Date) => {
  const utc = new Date(Date.UTC(date.getFullYear(), date.getMonth(), date.getDate(), date.getHours(), date.getMinutes(), date.getSeconds(), date.getMilliseconds()))
  utc.setUTCFullYear(date.getFullYear())
  return date.getTime() - utc.getTime()
}

let defaults: DefaultOptions = {}
export const getDefaultOptions = (): DefaultOptions => ({ ...defaults })
/** The language and the first day of the week for who doesn't say them. On the server, they count for every request. */
export function setDefaultOptions(options: DefaultOptions): void {
  defaults = Object.fromEntries(Object.entries({ ...defaults, ...options }).filter(([, value]) => value !== undefined))
}
type WithWeek = (WeekOptions & FirstWeekContainsDateOptions & LocalizedOptions) | undefined
const firstDay = (options: WithWeek): Day => options?.weekStartsOn ?? options?.locale?.options?.weekStartsOn ?? defaults.weekStartsOn ?? defaults.locale?.options?.weekStartsOn ?? 0
const firstWeek = (options: WithWeek): FirstWeekContainsDate => options?.firstWeekContainsDate ?? options?.locale?.options?.firstWeekContainsDate ?? defaults.firstWeekContainsDate ?? defaults.locale?.options?.firstWeekContainsDate ?? 1
const languageOf = (options: LocalizedOptions | undefined) => (options?.locale ?? defaults.locale ?? enUS) as Locale

// The parts of a date
export const getTime = (date: DateArg<Date>): number => time(date)
export const getUnixTime = (date: DateArg<Date>): number => Math.trunc(time(date) / 1000)
export const fromUnixTime = <D extends Date = Date>(seconds: number, options?: ContextOptions<D>): D => toDate<D>(seconds * 1000, options?.in)
export const getMilliseconds = (date: DateArg<Date>): number => toDate(date).getMilliseconds()
export const getSeconds = (date: DateArg<Date>): number => toDate(date).getSeconds()
export const getMinutes = (date: DateArg<Date>, options?: ContextOptions): number => toDate(date, options?.in).getMinutes()
export const getHours = (date: DateArg<Date>, options?: ContextOptions): number => toDate(date, options?.in).getHours()
export const getDate = (date: DateArg<Date>, options?: ContextOptions): number => toDate(date, options?.in).getDate()
export const getDay = (date: DateArg<Date>, options?: ContextOptions): Day => toDate(date, options?.in).getDay() as Day
export const getISODay = (date: DateArg<Date>, options?: ContextOptions): number => getDay(date, options) || (Number.isNaN(getDay(date, options)) ? Number.NaN : 7)
export const getMonth = (date: DateArg<Date>, options?: ContextOptions): number => toDate(date, options?.in).getMonth()
export const getQuarter = (date: DateArg<Date>, options?: ContextOptions): number => Math.trunc(getMonth(date, options) / 3) + 1
export const getYear = (date: DateArg<Date>, options?: ContextOptions): number => toDate(date, options?.in).getFullYear()
export const getDecade = (date: DateArg<Date>, options?: ContextOptions): number => Math.floor(getYear(date, options) / 10) * 10
export const getDayOfYear = (date: DateArg<Date>, options?: ContextOptions): number => {
  const day = toDate(date, options?.in)
  return differenceInCalendarDays(day, startOfYear(day)) + 1
}
export function getDaysInMonth(date: DateArg<Date>, options?: ContextOptions): number {
  const day = toDate(date, options?.in)
  return dayAt(day, day.getFullYear(), day.getMonth() + 1, 0).getDate()
}
const leap = (year: number) => year % 400 === 0 || (year % 4 === 0 && year % 100 !== 0)
export const isLeapYear = (date: DateArg<Date>, options?: ContextOptions): boolean => leap(getYear(date, options))
export const getDaysInYear = (date: DateArg<Date>, options?: ContextOptions): number => (Number.isNaN(getYear(date, options)) ? Number.NaN : isLeapYear(date, options) ? 366 : 365)

/** The year that the week of the date belongs to. */
export function getWeekYear(date: DateArg<Date>, options?: WeekLocaleOptions): number {
  const day = toDate(date, options?.in)
  const year = day.getFullYear()
  const start = (of: number) => startOfWeek(dayAt(options?.in || date, of, 0, firstWeek(options)), options).getTime()
  return day.getTime() >= start(year + 1) ? year + 1 : day.getTime() >= start(year) ? year : year - 1
}
const iso = { weekStartsOn: 1, firstWeekContainsDate: 4 } as const
export const getISOWeekYear = (date: DateArg<Date>, options?: ContextOptions): number => getWeekYear(toDate(date, options?.in), iso)
export function getWeek(date: DateArg<Date>, options?: WeekLocaleOptions): number {
  const day = toDate(date, options?.in)
  return Math.round((startOfWeek(day, options).getTime() - startOfWeekYear(day, options).getTime()) / millisecondsInWeek) + 1
}
export const getISOWeek = (date: DateArg<Date>, options?: ContextOptions): number => getWeek(toDate(date, options?.in), iso)
export function getISOWeeksInYear(date: DateArg<Date>, options?: ContextOptions): number {
  const start = startOfISOWeekYear(date, options)
  return Math.round((startOfISOWeekYear(addWeeks(start, 60)).getTime() - start.getTime()) / millisecondsInWeek)
}
export function getWeekOfMonth(date: DateArg<Date>, options?: WeekLocaleOptions): number {
  const day = getDate(date, options)
  const before = (firstDay(options) - getDay(startOfMonth(date, options)) + 7) % 7 || 7
  return Math.ceil((day - before) / 7) + 1
}
export function getWeeksInMonth(date: DateArg<Date>, options?: WeekLocaleOptions): number {
  const day = toDate(date, options?.in)
  return differenceInCalendarWeeks(lastDayOfMonth(day, options), startOfMonth(day, options), options) + 1
}

// The start and the end of each part
function moved<D extends Date>(date: DateArg<D>, options: In<D>, change: (date: D) => unknown): D {
  const day = toDate<D>(date, options?.in)
  change(day)
  return day
}
export const startOfSecond = <D extends Date = Date>(date: DateArg<D>, options?: ContextOptions<D>): D => moved(date, options, (day) => day.setMilliseconds(0))
export const startOfMinute = <D extends Date = Date>(date: DateArg<D>, options?: ContextOptions<D>): D => moved(date, options, (day) => day.setSeconds(0, 0))
export const startOfHour = <D extends Date = Date>(date: DateArg<D>, options?: ContextOptions<D>): D => moved(date, options, (day) => day.setMinutes(0, 0, 0))
export const startOfDay = <D extends Date = Date>(date: DateArg<D>, options?: ContextOptions<D>): D => moved(date, options, midnight)
const weekDays = (day: Date, first: Day) => (day.getDay() - first + 7) % 7
export const startOfWeek = <D extends Date = Date>(date: DateArg<D>, options?: WeekLocaleOptions<D>): D => moved(date, options, (day) => midnight(after(day, day.setDate(day.getDate() - weekDays(day, firstDay(options))))))
export const startOfISOWeek = <D extends Date = Date>(date: DateArg<D>, options?: ContextOptions<D>): D => startOfWeek(date, { ...options, weekStartsOn: 1 })
export const startOfMonth = <D extends Date = Date>(date: DateArg<D>, options?: ContextOptions<D>): D => moved(date, options, (day) => midnight(after(day, day.setDate(1))))
export const startOfQuarter = <D extends Date = Date>(date: DateArg<D>, options?: ContextOptions<D>): D => moved(date, options, (day) => midnight(after(day, day.setMonth(day.getMonth() - (day.getMonth() % 3), 1))))
export const startOfYear = <D extends Date = Date>(date: DateArg<D>, options?: ContextOptions<D>): D => moved(date, options, (day) => midnight(after(day, day.setFullYear(day.getFullYear(), 0, 1))))
export const startOfDecade = <D extends Date = Date>(date: DateArg<D>, options?: ContextOptions<D>): D => moved(date, options, (day) => midnight(after(day, day.setFullYear(getDecade(day), 0, 1))))
export const startOfWeekYear = <D extends Date = Date>(date: DateArg<D>, options?: WeekLocaleOptions<D>): D => startOfWeek(dayAt<D>(options?.in || date, getWeekYear(date, options), 0, firstWeek(options)), options)
export const startOfISOWeekYear = <D extends Date = Date>(date: DateArg<D>, options?: ContextOptions<D>): D => startOfWeek(dayAt<D>(options?.in || date, getISOWeekYear(date, options), 0, 4), iso)
export const endOfSecond = <D extends Date = Date>(date: DateArg<D>, options?: ContextOptions<D>): D => moved(date, options, (day) => day.setMilliseconds(999))
export const endOfMinute = <D extends Date = Date>(date: DateArg<D>, options?: ContextOptions<D>): D => moved(date, options, (day) => day.setSeconds(59, 999))
export const endOfHour = <D extends Date = Date>(date: DateArg<D>, options?: ContextOptions<D>): D => moved(date, options, (day) => day.setMinutes(59, 59, 999))
export const endOfDay = <D extends Date = Date>(date: DateArg<D>, options?: ContextOptions<D>): D => moved(date, options, lastMoment)
export const lastDayOfWeek = <D extends Date = Date>(date: DateArg<D>, options?: WeekLocaleOptions<D>): D => moved(date, options, (day) => midnight(day).setDate(day.getDate() + 6 - weekDays(day, firstDay(options))))
export const lastDayOfISOWeek = <D extends Date = Date>(date: DateArg<D>, options?: ContextOptions<D>): D => lastDayOfWeek(date, { ...options, weekStartsOn: 1 })
export const lastDayOfMonth = <D extends Date = Date>(date: DateArg<D>, options?: ContextOptions<D>): D => moved(date, options, (day) => midnight(after(day, day.setMonth(day.getMonth() + 1, 0))))
export const lastDayOfQuarter = <D extends Date = Date>(date: DateArg<D>, options?: ContextOptions<D>): D => moved(date, options, (day) => midnight(after(day, day.setMonth(day.getMonth() - (day.getMonth() % 3) + 3, 0))))
export const lastDayOfYear = <D extends Date = Date>(date: DateArg<D>, options?: ContextOptions<D>): D => moved(date, options, (day) => midnight(after(day, day.setFullYear(day.getFullYear(), 11, 31))))
export const lastDayOfDecade = <D extends Date = Date>(date: DateArg<D>, options?: ContextOptions<D>): D => moved(date, options, (day) => midnight(after(day, day.setFullYear(getDecade(day) + 9, 11, 31))))
export const lastDayOfISOWeekYear = <D extends Date = Date>(date: DateArg<D>, options?: ContextOptions<D>): D => moved<D>(startOfWeek(dayAt<D>(options?.in || date, getISOWeekYear(date, options) + 1, 0, 4), iso), undefined, (day) => day.setDate(day.getDate() - 1))
export const endOfWeek = <D extends Date = Date>(date: DateArg<D>, options?: WeekLocaleOptions<D>): D => endOfDay<D>(lastDayOfWeek(date, options))
export const endOfISOWeek = <D extends Date = Date>(date: DateArg<D>, options?: ContextOptions<D>): D => endOfDay<D>(lastDayOfISOWeek(date, options))
export const endOfMonth = <D extends Date = Date>(date: DateArg<D>, options?: ContextOptions<D>): D => endOfDay<D>(lastDayOfMonth(date, options))
export const endOfQuarter = <D extends Date = Date>(date: DateArg<D>, options?: ContextOptions<D>): D => endOfDay<D>(lastDayOfQuarter(date, options))
export const endOfYear = <D extends Date = Date>(date: DateArg<D>, options?: ContextOptions<D>): D => endOfDay<D>(lastDayOfYear(date, options))
export const endOfDecade = <D extends Date = Date>(date: DateArg<D>, options?: ContextOptions<D>): D => endOfDay<D>(lastDayOfDecade(date, options))
export const endOfISOWeekYear = <D extends Date = Date>(date: DateArg<D>, options?: ContextOptions<D>): D => moved<D>(startOfWeek(dayAt<D>(options?.in || date, getISOWeekYear(date, options) + 1, 0, 4), iso), undefined, (day) => day.setMilliseconds(-1))
const today = <D extends Date>(options: In<D>, days: number): D => {
  const now = constructNow<D>(options?.in)
  return dayAt<D>(options?.in, now.getFullYear(), now.getMonth(), now.getDate() + days)
}
export const startOfToday = <D extends Date = Date>(options?: ContextOptions<D>): D => today(options, 0)
export const startOfTomorrow = <D extends Date = Date>(options?: ContextOptions<D>): D => today(options, 1)
export const startOfYesterday = <D extends Date = Date>(options?: ContextOptions<D>): D => today(options, -1)
export const endOfToday = <D extends Date = Date>(options?: ContextOptions<D>): D => lastMoment(today(options, 0))
export const endOfTomorrow = <D extends Date = Date>(options?: ContextOptions<D>): D => lastMoment(today(options, 1))
export const endOfYesterday = <D extends Date = Date>(options?: ContextOptions<D>): D => lastMoment(today(options, -1))

// More and less
export function addDays<D extends Date = Date>(date: DateArg<D>, amount: number, options?: ContextOptions<D>): D {
  if (Number.isNaN(Number(amount))) return constructFrom<D>(options?.in || date, Number.NaN)
  return moved(date, options, (day) => amount && day.setDate(day.getDate() + amount))
}
export const addWeeks = <D extends Date = Date>(date: DateArg<D>, amount: number, options?: ContextOptions<D>): D => addDays(date, amount * 7, options)
/** A month later, and its last day when it doesn't have the same one. */
export function addMonths<D extends Date = Date>(date: DateArg<D>, amount: number, options?: ContextOptions<D>): D {
  if (Number.isNaN(Number(amount))) return constructFrom<D>(options?.in || date, Number.NaN)
  return moved(date, options, (day) => {
    if (!amount) return
    const last = constructFrom<D>(options?.in || date, day.getTime())
    last.setMonth(day.getMonth() + amount + 1, 0)
    day.setFullYear(last.getFullYear(), last.getMonth(), Math.min(day.getDate(), last.getDate()))
  })
}
export const addQuarters = <D extends Date = Date>(date: DateArg<D>, amount: number, options?: ContextOptions<D>): D => addMonths(date, amount * 3, options)
export const addYears = <D extends Date = Date>(date: DateArg<D>, amount: number, options?: ContextOptions<D>): D => addMonths(date, amount * 12, options)
export const addMilliseconds = <D extends Date = Date>(date: DateArg<D>, amount: number, options?: ContextOptions<D>): D => constructFrom<D>(options?.in || date, time(date) + amount)
export const addSeconds = <D extends Date = Date>(date: DateArg<D>, amount: number, options?: ContextOptions<D>): D => addMilliseconds(date, amount * 1000, options)
export const addMinutes = <D extends Date = Date>(date: DateArg<D>, amount: number, options?: ContextOptions<D>): D => addMilliseconds(date, amount * millisecondsInMinute, options)
export const addHours = <D extends Date = Date>(date: DateArg<D>, amount: number, options?: ContextOptions<D>): D => addMilliseconds(date, amount * millisecondsInHour, options)
export const addISOWeekYears = <D extends Date = Date>(date: DateArg<D>, amount: number, options?: ContextOptions<D>): D => setISOWeekYear(date, getISOWeekYear(date, options) + amount, options)
/** The days from Monday to Friday. */
export function addBusinessDays<D extends Date = Date>(date: DateArg<D>, amount: number, options?: ContextOptions<D>): D {
  const day = toDate<D>(date, options?.in)
  if (Number.isNaN(Number(amount))) return constructFrom<D>(options?.in, Number.NaN)
  const started = isWeekend(day)
  const hours = day.getHours()
  const sign = amount < 0 ? -1 : 1
  const walk = (days: number) => day.setDate(day.getDate() + days)
  walk(Math.trunc(amount / 5) * 7)
  for (let rest = Math.abs(amount % 5); rest > 0; ) {
    walk(sign)
    if (!isWeekend(day)) rest--
  }
  if (started && amount && isWeekend(day)) walk(day.getDay() === 6 ? (sign < 0 ? 2 : -1) : sign < 0 ? 1 : -2)
  day.setHours(hours)
  return day
}
export function add<D extends Date = Date>(date: DateArg<D>, duration: Duration, options?: ContextOptions<D>): D {
  const { years = 0, months = 0, weeks = 0, days = 0, hours = 0, minutes = 0, seconds = 0 } = duration
  const day = addDays<D>(addMonths(date, months + years * 12, options), days + weeks * 7)
  return constructFrom<D>(options?.in || date, day.getTime() + (seconds + (minutes + hours * 60) * 60) * 1000)
}
export const sub = <D extends Date = Date>(date: DateArg<D>, duration: Duration, options?: ContextOptions<D>): D => add(date, Object.fromEntries(Object.entries(duration).map(([unit, value]) => [unit, value === undefined ? value : -value])), options)
export const subMilliseconds = <D extends Date = Date>(date: DateArg<D>, amount: number, options?: ContextOptions<D>): D => addMilliseconds(date, -amount, options)
export const subSeconds = <D extends Date = Date>(date: DateArg<D>, amount: number, options?: ContextOptions<D>): D => addSeconds(date, -amount, options)
export const subMinutes = <D extends Date = Date>(date: DateArg<D>, amount: number, options?: ContextOptions<D>): D => addMinutes(date, -amount, options)
export const subHours = <D extends Date = Date>(date: DateArg<D>, amount: number, options?: ContextOptions<D>): D => addHours(date, -amount, options)
export const subDays = <D extends Date = Date>(date: DateArg<D>, amount: number, options?: ContextOptions<D>): D => addDays(date, -amount, options)
export const subBusinessDays = <D extends Date = Date>(date: DateArg<D>, amount: number, options?: ContextOptions<D>): D => addBusinessDays(date, -amount, options)
export const subWeeks = <D extends Date = Date>(date: DateArg<D>, amount: number, options?: ContextOptions<D>): D => addWeeks(date, -amount, options)
export const subMonths = <D extends Date = Date>(date: DateArg<D>, amount: number, options?: ContextOptions<D>): D => addMonths(date, -amount, options)
export const subQuarters = <D extends Date = Date>(date: DateArg<D>, amount: number, options?: ContextOptions<D>): D => addQuarters(date, -amount, options)
export const subYears = <D extends Date = Date>(date: DateArg<D>, amount: number, options?: ContextOptions<D>): D => addYears(date, -amount, options)
export const subISOWeekYears = <D extends Date = Date>(date: DateArg<D>, amount: number, options?: ContextOptions<D>): D => addISOWeekYears(date, -amount, options)
export const nextDay = <D extends Date = Date>(date: DateArg<D>, day: Day, options?: ContextOptions<D>): D => addDays(date, day - getDay(date, options) + (day > getDay(date, options) ? 0 : 7), options)
export const previousDay = <D extends Date = Date>(date: DateArg<D>, day: Day, options?: ContextOptions<D>): D => addDays(date, day - getDay(date, options) - (day < getDay(date, options) ? 0 : 7), options)
export const nextSunday = <D extends Date = Date>(date: DateArg<D>, options?: ContextOptions<D>): D => nextDay(date, 0, options)
export const nextMonday = <D extends Date = Date>(date: DateArg<D>, options?: ContextOptions<D>): D => nextDay(date, 1, options)
export const nextTuesday = <D extends Date = Date>(date: DateArg<D>, options?: ContextOptions<D>): D => nextDay(date, 2, options)
export const nextWednesday = <D extends Date = Date>(date: DateArg<D>, options?: ContextOptions<D>): D => nextDay(date, 3, options)
export const nextThursday = <D extends Date = Date>(date: DateArg<D>, options?: ContextOptions<D>): D => nextDay(date, 4, options)
export const nextFriday = <D extends Date = Date>(date: DateArg<D>, options?: ContextOptions<D>): D => nextDay(date, 5, options)
export const nextSaturday = <D extends Date = Date>(date: DateArg<D>, options?: ContextOptions<D>): D => nextDay(date, 6, options)
export const previousSunday = <D extends Date = Date>(date: DateArg<D>, options?: ContextOptions<D>): D => previousDay(date, 0, options)
export const previousMonday = <D extends Date = Date>(date: DateArg<D>, options?: ContextOptions<D>): D => previousDay(date, 1, options)
export const previousTuesday = <D extends Date = Date>(date: DateArg<D>, options?: ContextOptions<D>): D => previousDay(date, 2, options)
export const previousWednesday = <D extends Date = Date>(date: DateArg<D>, options?: ContextOptions<D>): D => previousDay(date, 3, options)
export const previousThursday = <D extends Date = Date>(date: DateArg<D>, options?: ContextOptions<D>): D => previousDay(date, 4, options)
export const previousFriday = <D extends Date = Date>(date: DateArg<D>, options?: ContextOptions<D>): D => previousDay(date, 5, options)
export const previousSaturday = <D extends Date = Date>(date: DateArg<D>, options?: ContextOptions<D>): D => previousDay(date, 6, options)

// Another value for a part
export const setMilliseconds = <D extends Date = Date>(date: DateArg<D>, value: number, options?: ContextOptions<D>): D => moved(date, options, (day) => day.setMilliseconds(value))
export const setSeconds = <D extends Date = Date>(date: DateArg<D>, value: number, options?: ContextOptions<D>): D => moved(date, options, (day) => day.setSeconds(value))
export const setMinutes = <D extends Date = Date>(date: DateArg<D>, value: number, options?: ContextOptions<D>): D => moved(date, options, (day) => day.setMinutes(value))
export const setHours = <D extends Date = Date>(date: DateArg<D>, value: number, options?: ContextOptions<D>): D => moved(date, options, (day) => day.setHours(value))
export const setDate = <D extends Date = Date>(date: DateArg<D>, value: number, options?: ContextOptions<D>): D => moved(date, options, (day) => day.setDate(value))
export const setDayOfYear = <D extends Date = Date>(date: DateArg<D>, value: number, options?: ContextOptions<D>): D => moved(date, options, (day) => after(day, day.setMonth(0)).setDate(value))
export function setDay<D extends Date = Date>(date: DateArg<D>, value: number, options?: WeekLocaleOptions<D>): D {
  const first = firstDay(options)
  const place = weekDays(toDate(date, options?.in), first)
  return addDays(date, (value < 0 || value > 6 ? value : (value + 7 - first) % 7) - place, options)
}
export const setISODay = <D extends Date = Date>(date: DateArg<D>, value: number, options?: ContextOptions<D>): D => addDays(date, value - getISODay(date, options), options)
export const setWeek = <D extends Date = Date>(date: DateArg<D>, value: number, options?: WeekLocaleOptions<D>): D => moved(date, options, (day) => day.setDate(day.getDate() - (getWeek(day, options) - value) * 7))
export const setISOWeek = <D extends Date = Date>(date: DateArg<D>, value: number, options?: ContextOptions<D>): D => moved(date, options, (day) => day.setDate(day.getDate() - (getISOWeek(day) - value) * 7))
export function setWeekYear<D extends Date = Date>(date: DateArg<D>, value: number, options?: WeekLocaleOptions<D>): D {
  const days = differenceInCalendarDays(toDate(date, options?.in), startOfWeekYear(date, options), options)
  return moved<D>(startOfWeekYear(dayAt<D>(options?.in || date, value, 0, firstWeek(options)), options), undefined, (day) => day.setDate(day.getDate() + days))
}
export function setISOWeekYear<D extends Date = Date>(date: DateArg<D>, value: number, options?: ContextOptions<D>): D {
  const days = differenceInCalendarDays(toDate(date, options?.in), startOfISOWeekYear(date, options))
  return moved<D>(startOfISOWeekYear(dayAt<D>(options?.in || date, value, 0, 4)), undefined, (day) => day.setDate(day.getDate() + days))
}
export const setMonth = <D extends Date = Date>(date: DateArg<D>, value: number, options?: ContextOptions<D>): D =>
  moved(date, options, (day) => day.setMonth(value, Math.min(day.getDate(), getDaysInMonth(dayAt<D>(options?.in || date, day.getFullYear(), value, 15)))))
export const setQuarter = <D extends Date = Date>(date: DateArg<D>, value: number, options?: ContextOptions<D>): D => setMonth(date, getMonth(date, options) + (value - getQuarter(date, options)) * 3, options)
export const setYear = <D extends Date = Date>(date: DateArg<D>, value: number, options?: ContextOptions<D>): D => moved(date, options, (day) => Number.isNaN(day.getTime()) || day.setFullYear(value))
export function set<D extends Date = Date>(date: DateArg<D>, values: DateValues, options?: ContextOptions<D>): D {
  let day = toDate<D>(date, options?.in)
  if (Number.isNaN(day.getTime())) return constructFrom<D>(options?.in || date, Number.NaN)
  const change = (value: number | undefined, how: (value: number) => unknown) => value != null && how(value)
  change(values.year, (value) => day.setFullYear(value))
  change(values.month, (value) => {
    day = setMonth<D>(day, value)
  })
  change(values.date, (value) => day.setDate(value))
  change(values.hours, (value) => day.setHours(value))
  change(values.minutes, (value) => day.setMinutes(value))
  change(values.seconds, (value) => day.setSeconds(value))
  change(values.milliseconds, (value) => day.setMilliseconds(value))
  return day
}
export function roundToNearestMinutes<D extends Date = Date>(date: DateArg<D>, options?: ContextOptions<D> & RoundingOptions & { nearestTo?: number }): D {
  const step = options?.nearestTo ?? 1
  if (step < 1 || step > 30) return constructFrom<D>(date, Number.NaN)
  return moved(date, options, (day) => day.setMinutes(whole((day.getMinutes() + day.getSeconds() / 60 + day.getMilliseconds() / 1000 / 60) / step, options?.roundingMethod ?? 'round') * step, 0, 0))
}
export function roundToNearestHours<D extends Date = Date>(date: DateArg<D>, options?: ContextOptions<D> & RoundingOptions & { nearestTo?: number }): D {
  const step = options?.nearestTo ?? 1
  if (step < 1 || step > 12) return constructFrom<D>(options?.in || date, Number.NaN)
  return moved(date, options, (day) => day.setHours(whole((day.getHours() + day.getMinutes() / 60 + day.getSeconds() / 60 / 60 + day.getMilliseconds() / 1000 / 60 / 60) / step, options?.roundingMethod ?? 'round') * step, 0, 0, 0))
}

// Questions about one date
export const isDate = (value: unknown): value is Date => value instanceof Date || (typeof value === 'object' && Object.prototype.toString.call(value) === '[object Date]')
export const isValid = (value: unknown): boolean => (isDate(value) || typeof value === 'number') && !Number.isNaN(time(value))
export function isExists(year: number, month: number, day: number): boolean {
  const date = new Date(year, month, day)
  return date.getFullYear() === year && date.getMonth() === month && date.getDate() === day
}
export const isPast = (date: DateArg<Date>): boolean => time(date) < Date.now()
export const isFuture = (date: DateArg<Date>): boolean => time(date) > Date.now()
export const isWeekend = (date: DateArg<Date>, options?: ContextOptions): boolean => getDay(date, options) % 6 === 0
export const isSunday = (date: DateArg<Date>, options?: ContextOptions): boolean => getDay(date, options) === 0
export const isMonday = (date: DateArg<Date>, options?: ContextOptions): boolean => getDay(date, options) === 1
export const isTuesday = (date: DateArg<Date>, options?: ContextOptions): boolean => getDay(date, options) === 2
export const isWednesday = (date: DateArg<Date>, options?: ContextOptions): boolean => getDay(date, options) === 3
export const isThursday = (date: DateArg<Date>, options?: ContextOptions): boolean => getDay(date, options) === 4
export const isFriday = (date: DateArg<Date>, options?: ContextOptions): boolean => getDay(date, options) === 5
export const isSaturday = (date: DateArg<Date>, options?: ContextOptions): boolean => getDay(date, options) === 6
export const isFirstDayOfMonth = (date: DateArg<Date>, options?: ContextOptions): boolean => getDate(date, options) === 1
export const isLastDayOfMonth = (date: DateArg<Date>, options?: ContextOptions): boolean => getDate(date, options) === getDaysInMonth(date, options)

// Two dates or more
export const isAfter = (date: DateArg<Date>, other: DateArg<Date>): boolean => time(date) > time(other)
export const isBefore = (date: DateArg<Date>, other: DateArg<Date>): boolean => time(date) < time(other)
export const isEqual = (date: DateArg<Date>, other: DateArg<Date>): boolean => time(date) === time(other)
export const compareAsc = (first: DateArg<Date>, second: DateArg<Date>): number => Math.sign(time(first) - time(second))
export const compareDesc = (first: DateArg<Date>, second: DateArg<Date>): number => compareAsc(second, first) + 0
type Start = (date: Date, options?: WeekLocaleOptions) => Date
const same = (first: DateArg<Date>, second: DateArg<Date>, start: Start, options?: WeekLocaleOptions) => {
  const [a, b] = pair(options, first, second)
  return start(a, options).getTime() === start(b, options).getTime()
}
export const isSameSecond = (first: DateArg<Date>, second: DateArg<Date>): boolean => same(first, second, startOfSecond)
export const isSameMinute = (first: DateArg<Date>, second: DateArg<Date>): boolean => same(first, second, startOfMinute)
export const isSameHour = (first: DateArg<Date>, second: DateArg<Date>, options?: ContextOptions): boolean => same(first, second, startOfHour, options)
export const isSameDay = (first: DateArg<Date>, second: DateArg<Date>, options?: ContextOptions): boolean => same(first, second, startOfDay, options)
export const isSameWeek = (first: DateArg<Date>, second: DateArg<Date>, options?: WeekLocaleOptions): boolean => same(first, second, startOfWeek, options)
export const isSameISOWeek = (first: DateArg<Date>, second: DateArg<Date>, options?: ContextOptions): boolean => same(first, second, startOfISOWeek, options)
export const isSameMonth = (first: DateArg<Date>, second: DateArg<Date>, options?: ContextOptions): boolean => same(first, second, startOfMonth, options)
export const isSameQuarter = (first: DateArg<Date>, second: DateArg<Date>, options?: ContextOptions): boolean => same(first, second, startOfQuarter, options)
export const isSameYear = (first: DateArg<Date>, second: DateArg<Date>, options?: ContextOptions): boolean => same(first, second, startOfYear, options)
export const isSameISOWeekYear = (first: DateArg<Date>, second: DateArg<Date>, options?: ContextOptions): boolean => same(first, second, startOfISOWeekYear, options)
const near = (date: DateArg<Date>, days: number, start: Start, options?: WeekLocaleOptions) => {
  const source = options?.in || date
  return same(constructFrom(source, date), addDays(constructNow(source), days), start, options && { ...options, in: undefined })
}
export const isThisSecond = (date: DateArg<Date>): boolean => near(date, 0, startOfSecond)
export const isThisMinute = (date: DateArg<Date>): boolean => near(date, 0, startOfMinute)
export const isThisHour = (date: DateArg<Date>, options?: ContextOptions): boolean => near(date, 0, startOfHour, options)
export const isToday = (date: DateArg<Date>, options?: ContextOptions): boolean => near(date, 0, startOfDay, options)
export const isTomorrow = (date: DateArg<Date>, options?: ContextOptions): boolean => near(date, 1, startOfDay, options)
export const isYesterday = (date: DateArg<Date>, options?: ContextOptions): boolean => near(date, -1, startOfDay, options)
export const isThisWeek = (date: DateArg<Date>, options?: WeekLocaleOptions): boolean => near(date, 0, startOfWeek, options)
export const isThisISOWeek = (date: DateArg<Date>, options?: ContextOptions): boolean => near(date, 0, startOfISOWeek, options)
export const isThisMonth = (date: DateArg<Date>, options?: ContextOptions): boolean => near(date, 0, startOfMonth, options)
export const isThisQuarter = (date: DateArg<Date>, options?: ContextOptions): boolean => near(date, 0, startOfQuarter, options)
export const isThisYear = (date: DateArg<Date>, options?: ContextOptions): boolean => near(date, 0, startOfYear, options)
function extreme<D extends Date>(dates: Iterable<DateArg<D>>, options: In<D>, side: 1 | -1): D {
  let context: Source<D> = options?.in
  let found: number | undefined
  for (const date of dates) {
    if (!context && typeof date === 'object') context = date
    const value = time(date)
    if (found === undefined || (value - found) * side > 0 || Number.isNaN(value)) found = value
  }
  return constructFrom<D>(context, found ?? Number.NaN)
}
export const max = <D extends Date = Date>(dates: DateArg<D>[], options?: ContextOptions<D>): D => extreme(dates, options, 1)
export const min = <D extends Date = Date>(dates: DateArg<D>[], options?: ContextOptions<D>): D => extreme(dates, options, -1)
export const clamp = <D extends Date = Date>(date: DateArg<D>, interval: Interval<DateArg<D>, DateArg<D>>, options?: ContextOptions<D>): D => {
  const [day, start, end] = alike<D>(options, date, interval.start, interval.end) as [D, D, D]
  return min<D>([max<D>([day, start], options), end], options)
}
export function closestIndexTo(date: DateArg<Date>, dates: DateArg<Date>[]): number | undefined {
  const to = time(date)
  if (Number.isNaN(to)) return Number.NaN
  let index: number | undefined
  let least = Number.POSITIVE_INFINITY
  dates.forEach((other, at) => {
    const distance = Math.abs(to - time(other))
    if (Number.isNaN(distance)) {
      index = Number.NaN
      least = Number.NaN
    } else if (index === undefined || distance < least) {
      index = at
      least = distance
    }
  })
  return index
}
export function closestTo<D extends Date = Date>(date: DateArg<D>, dates: DateArg<D>[], options?: ContextOptions<D>): D | undefined {
  const [to, ...others] = alike<D>(options, date, ...dates) as [D, ...D[]]
  const index = closestIndexTo(to, others)
  return Number.isNaN(index) ? constructFrom<D>(to, Number.NaN) : index === undefined ? undefined : others[index]
}

// How much there is between two dates
const calendar = (first: DateArg<Date>, second: DateArg<Date>, start: Start, size: number, options?: WeekLocaleOptions) => {
  const [a, b] = pair(options, first, second).map((date) => {
    const day = start(date, options)
    return day.getTime() - offset(day)
  }) as [number, number]
  return Math.round((a - b) / size)
}
export const differenceInMilliseconds = (later: DateArg<Date>, earlier: DateArg<Date>): number => time(later) - time(earlier)
export const differenceInSeconds = (later: DateArg<Date>, earlier: DateArg<Date>, options?: RoundingOptions): number => whole((time(later) - time(earlier)) / 1000, options?.roundingMethod)
export const differenceInMinutes = (later: DateArg<Date>, earlier: DateArg<Date>, options?: RoundingOptions): number => whole((time(later) - time(earlier)) / millisecondsInMinute, options?.roundingMethod)
export const differenceInHours = (later: DateArg<Date>, earlier: DateArg<Date>, options?: RoundingOptions & ContextOptions): number => whole((time(later) - time(earlier)) / millisecondsInHour, options?.roundingMethod)
export const differenceInCalendarDays = (later: DateArg<Date>, earlier: DateArg<Date>, options?: ContextOptions): number => calendar(later, earlier, startOfDay, millisecondsInDay, options)
export const differenceInCalendarWeeks = (later: DateArg<Date>, earlier: DateArg<Date>, options?: WeekLocaleOptions): number => calendar(later, earlier, startOfWeek, millisecondsInWeek, options)
export const differenceInCalendarISOWeeks = (later: DateArg<Date>, earlier: DateArg<Date>, options?: ContextOptions): number => calendar(later, earlier, startOfISOWeek, millisecondsInWeek, options)
export function differenceInCalendarMonths(later: DateArg<Date>, earlier: DateArg<Date>, options?: ContextOptions): number {
  const [a, b] = pair(options, later, earlier)
  return (a.getFullYear() - b.getFullYear()) * 12 + a.getMonth() - b.getMonth()
}
export function differenceInCalendarQuarters(later: DateArg<Date>, earlier: DateArg<Date>, options?: ContextOptions): number {
  const [a, b] = pair(options, later, earlier)
  return (a.getFullYear() - b.getFullYear()) * 4 + getQuarter(a) - getQuarter(b)
}
export function differenceInCalendarYears(later: DateArg<Date>, earlier: DateArg<Date>, options?: ContextOptions): number {
  const [a, b] = pair(options, later, earlier)
  return a.getFullYear() - b.getFullYear()
}
export function differenceInCalendarISOWeekYears(later: DateArg<Date>, earlier: DateArg<Date>, options?: ContextOptions): number {
  const [a, b] = pair(options, later, earlier)
  return getISOWeekYear(a) - getISOWeekYear(b)
}
// By the clock, so that a day of 23 or 25 hours counts as one.
const clock = (date: Date) => date.getTime() - offset(date)
/** Counts `amount` back from the later date, and one less if it passed the other. */
const full = (sign: number, amount: number, passed: boolean) => (sign && (amount - Number(passed)) * sign) || (Number.isNaN(sign) ? Number.NaN : 0)
export function differenceInDays(later: DateArg<Date>, earlier: DateArg<Date>, options?: ContextOptions): number {
  const [a, b] = pair(options, later, earlier)
  const sign = Math.sign(clock(a) - clock(b))
  const days = Math.abs(differenceInCalendarDays(a, b))
  a.setDate(a.getDate() - sign * days)
  return full(sign, days, Math.sign(clock(a) - clock(b)) === -sign)
}
export const differenceInWeeks = (later: DateArg<Date>, earlier: DateArg<Date>, options?: RoundingOptions & ContextOptions): number => whole(differenceInDays(later, earlier, options) / 7, options?.roundingMethod)
export function differenceInBusinessDays(later: DateArg<Date>, earlier: DateArg<Date>, options?: ContextOptions): number {
  const [a, b] = pair(options, later, earlier)
  const days = differenceInCalendarDays(a, b)
  if (Number.isNaN(days)) return Number.NaN
  const sign = days < 0 ? -1 : 1
  let result = Math.trunc(days / 7) * 5
  for (let rest = days % 7, day = b.getDay(); rest; rest -= sign, day = (day + sign + 7) % 7) if (day % 6) result += sign
  return result || 0
}
export function differenceInMonths(later: DateArg<Date>, earlier: DateArg<Date>, options?: ContextOptions): number {
  const [a, moving, b] = alike(options, later, later, earlier) as [Date, Date, Date]
  const sign = compareAsc(moving, b)
  const months = Math.abs(differenceInCalendarMonths(moving, b))
  if (months < 1) return 0
  if (moving.getMonth() === 1 && moving.getDate() > 27) moving.setDate(30)
  moving.setMonth(moving.getMonth() - sign * months)
  return full(sign, months, compareAsc(moving, b) === -sign && !(months === 1 && sign === 1 && isLastDayOfMonth(a)))
}
export const differenceInQuarters = (later: DateArg<Date>, earlier: DateArg<Date>, options?: RoundingOptions & ContextOptions): number => whole(differenceInMonths(later, earlier, options) / 3, options?.roundingMethod)
export function differenceInYears(later: DateArg<Date>, earlier: DateArg<Date>, options?: ContextOptions): number {
  const [a, b] = pair(options, later, earlier)
  const sign = compareAsc(a, b)
  const years = Math.abs(a.getFullYear() - b.getFullYear())
  a.setFullYear(1584)
  b.setFullYear(1584)
  return full(sign, years, compareAsc(a, b) === -sign)
}
export function differenceInISOWeekYears(later: DateArg<Date>, earlier: DateArg<Date>, options?: ContextOptions): number {
  const [a, b] = pair(options, later, earlier)
  const sign = compareAsc(a, b)
  const years = Math.abs(differenceInCalendarISOWeekYears(a, b))
  return full(sign, years, compareAsc(subISOWeekYears(a, sign * years, options), b) === -sign)
}

// Intervals
export function interval<D extends Date = Date>(start: DateArg<D>, end: DateArg<D>, options?: ContextOptions<D> & { assertPositive?: boolean }): NormalizedInterval<D> {
  const [from, to] = pair<D>(options, start, end)
  if (Number.isNaN(from.getTime())) throw new TypeError('Start date is invalid')
  if (Number.isNaN(to.getTime())) throw new TypeError('End date is invalid')
  if (options?.assertPositive && from.getTime() > to.getTime()) throw new TypeError('End date must be after start date')
  return { start: from, end: to }
}
const ends = (interval: Interval, context?: ContextFn | undefined) => [toDate(interval.start, context).getTime(), toDate(interval.end, context).getTime()].sort((a, b) => a - b) as [number, number]
export function isWithinInterval(date: DateArg<Date>, interval: Interval, options?: ContextOptions): boolean {
  const [start, end] = ends(interval, options?.in)
  return time(date) >= start && time(date) <= end
}
export function areIntervalsOverlapping(first: Interval, second: Interval, options?: ContextOptions & { inclusive?: boolean }): boolean {
  const [a, b] = ends(first, options?.in)
  const [c, d] = ends(second, options?.in)
  return options?.inclusive ? a <= d && c <= b : a < d && c < b
}
export function getOverlappingDaysInIntervals(first: Interval, second: Interval): number {
  const [a, b] = ends(first)
  const [c, d] = ends(second)
  return a < d && c < b ? Math.ceil((clock(new Date(Math.min(b, d))) - clock(new Date(Math.max(a, c)))) / millisecondsInDay) : 0
}
export function intervalToDuration(interval: Interval, options?: ContextOptions): Duration {
  const [start, end] = pair(options, interval.start, interval.end)
  const duration: Duration = {}
  let from = start
  const take = (unit: DurationUnit, count: (later: Date, earlier: Date) => number) => {
    const value = count(end, from)
    if (value) duration[unit] = value
    from = add(from, { [unit]: value })
  }
  take('years', differenceInYears)
  take('months', differenceInMonths)
  take('days', differenceInDays)
  take('hours', differenceInHours)
  take('minutes', differenceInMinutes)
  take('seconds', differenceInSeconds)
  return duration
}
function each<D extends Date>(interval: Interval, options: (ContextOptions<D> & StepOptions) | undefined, start: (date: D) => D, next: (date: D, step: number) => unknown, end = (date: D) => date): D[] {
  const [from, to] = pair<D>(options, interval.start, interval.end)
  const backwards = from.getTime() > to.getTime()
  const step = options?.step ?? 1
  const last = end(backwards ? from : to).getTime()
  const dates: D[] = []
  if (!step) return dates
  for (const date = start(backwards ? to : from); date.getTime() <= last; next(date, Math.abs(step))) dates.push(constructFrom<D>(from, date))
  return backwards === step < 0 ? dates : dates.reverse()
}
export const eachMinuteOfInterval = <D extends Date = Date>(interval: Interval, options?: ContextOptions<D> & StepOptions): D[] =>
  each<D>({ start: startOfMinute<D>(pair<D>(options, interval.start, interval.end)[0]), end: interval.end }, options, (date) => date, (date, step) => date.setTime(date.getTime() + step * millisecondsInMinute))
export const eachHourOfInterval = <D extends Date = Date>(interval: Interval, options?: ContextOptions<D> & StepOptions): D[] => each<D>(interval, options, (date) => startOfHour<D>(date), (date, step) => date.setHours(date.getHours() + step))
export const eachDayOfInterval = <D extends Date = Date>(interval: Interval, options?: ContextOptions<D> & StepOptions): D[] => each<D>(interval, options, midnight, (date, step) => midnight(after(date, date.setDate(date.getDate() + step))))
const weekOf = <D extends Date>(options?: WeekLocaleOptions<D>) => (date: D): D => startOfWeek<D>(date, { ...options, in: undefined })
export const eachWeekOfInterval = <D extends Date = Date>(interval: Interval, options?: WeekLocaleOptions<D> & StepOptions): D[] =>
  each<D>(interval, options, weekOf<D>(options), (date, step) => midnight(after(date, date.setDate(date.getDate() + step * 7))), weekOf<D>(options))
export const eachMonthOfInterval = <D extends Date = Date>(interval: Interval, options?: ContextOptions<D> & StepOptions): D[] => each<D>(interval, options, (date) => startOfMonth<D>(date), (date, step) => date.setMonth(date.getMonth() + step))
export const eachQuarterOfInterval = <D extends Date = Date>(interval: Interval, options?: ContextOptions<D> & StepOptions): D[] => each<D>(interval, options, (date) => startOfQuarter<D>(date), (date, step) => date.setMonth(date.getMonth() + step * 3), (date) => startOfQuarter<D>(date))
export const eachYearOfInterval = <D extends Date = Date>(interval: Interval, options?: ContextOptions<D> & StepOptions): D[] => each<D>(interval, options, (date) => startOfYear<D>(date), (date, step) => date.setFullYear(date.getFullYear() + step))
export const eachWeekendOfInterval = <D extends Date = Date>(interval: Interval, options?: ContextOptions<D>): D[] => eachDayOfInterval<D>(interval, options).filter((date) => isWeekend(date))
export const eachWeekendOfMonth = <D extends Date = Date>(date: DateArg<D>, options?: ContextOptions<D>): D[] => eachWeekendOfInterval<D>({ start: startOfMonth(date, options), end: endOfMonth(date, options) }, options)
export const eachWeekendOfYear = <D extends Date = Date>(date: DateArg<D>, options?: ContextOptions<D>): D[] => eachWeekendOfInterval<D>({ start: startOfYear(date, options), end: endOfYear(date, options) }, options)

// One unit in another
export const daysToWeeks = (days: number): number => whole(days / 7)
export const hoursToMilliseconds = (hours: number): number => Math.trunc(hours * millisecondsInHour)
export const hoursToMinutes = (hours: number): number => Math.trunc(hours * 60)
export const hoursToSeconds = (hours: number): number => Math.trunc(hours * 3600)
export const millisecondsToHours = (value: number): number => Math.trunc(value / millisecondsInHour)
export const millisecondsToMinutes = (value: number): number => Math.trunc(value / millisecondsInMinute)
export const millisecondsToSeconds = (value: number): number => Math.trunc(value / 1000)
export const minutesToHours = (minutes: number): number => Math.trunc(minutes / 60)
export const minutesToMilliseconds = (minutes: number): number => Math.trunc(minutes * millisecondsInMinute)
export const minutesToSeconds = (minutes: number): number => Math.trunc(minutes * 60)
export const monthsToQuarters = (months: number): number => Math.trunc(months / 3)
export const monthsToYears = (months: number): number => Math.trunc(months / 12)
export const quartersToMonths = (quarters: number): number => Math.trunc(quarters * 3)
export const quartersToYears = (quarters: number): number => Math.trunc(quarters / 4)
export const secondsToHours = (seconds: number): number => Math.trunc(seconds / 3600)
export const secondsToMilliseconds = (seconds: number): number => seconds * 1000
export const secondsToMinutes = (seconds: number): number => Math.trunc(seconds / 60)
export const weeksToDays = (weeks: number): number => Math.trunc(weeks * 7)
export const yearsToDays = (years: number): number => Math.trunc(years * daysInYear)
export const yearsToMonths = (years: number): number => Math.trunc(years * 12)
export const yearsToQuarters = (years: number): number => Math.trunc(years * 4)
export function milliseconds({ years = 0, months = 0, weeks = 0, days = 0, hours = 0, minutes = 0, seconds = 0 }: Duration): number {
  return Math.trunc(((years * daysInYear + months * (daysInYear / 12) + weeks * 7 + days) * 24 * 60 * 60 + hours * 60 * 60 + minutes * 60 + seconds) * 1000)
}

// A date as text
const zone = (minutes: number, between: string, short?: 'hours' | 'plain') => {
  const all = Math.abs(minutes)
  const rest = all % 60
  return (minutes > 0 ? '-' : '+') + zeros(Math.trunc(all / 60), short === 'plain' ? 1 : 2) + (short && !rest ? '' : between + zeros(rest, 2))
}
interface Resolved {
  weekStartsOn: Day
  firstWeekContainsDate: FirstWeekContainsDate
  locale: Locale
}
const resolved = (options: WithWeek): Resolved => ({ weekStartsOn: firstDay(options), firstWeekContainsDate: firstWeek(options), locale: languageOf(options) })
const periodOf = (hours: number, letter: string): LocaleDayPeriod => {
  if (letter === 'B') return hours >= 17 ? 'evening' : hours >= 12 ? 'afternoon' : hours >= 4 ? 'morning' : 'night'
  if (letter === 'b' && hours % 12 === 0) return hours ? 'noon' : 'midnight'
  return hours >= 12 ? 'pm' : 'am'
}
// The number that a letter stands for, and what it counts.
const numbers: Record<string, [unit: LocaleUnit, value: (date: Date, options: Resolved) => number]> = {
  y: ['year', (date) => (date.getFullYear() > 0 ? date.getFullYear() : 1 - date.getFullYear())],
  Y: [
    'year',
    (date, options) => {
      const year = getWeekYear(date, options)
      return year > 0 ? year : 1 - year
    },
  ],
  R: ['year', (date) => getISOWeekYear(date)],
  u: ['year', (date) => date.getFullYear()],
  Q: ['quarter', (date) => getQuarter(date)],
  q: ['quarter', (date) => getQuarter(date)],
  M: ['month', (date) => date.getMonth() + 1],
  L: ['month', (date) => date.getMonth() + 1],
  w: ['week', getWeek],
  I: ['week', (date) => getISOWeek(date)],
  d: ['date', (date) => date.getDate()],
  D: ['dayOfYear', (date) => getDayOfYear(date)],
  e: ['day', (date, { weekStartsOn }) => weekDays(date, weekStartsOn) + 1],
  c: ['day', (date, { weekStartsOn }) => weekDays(date, weekStartsOn) + 1],
  i: ['day', (date) => date.getDay() || 7],
  h: ['hour', (date) => date.getHours() % 12 || 12],
  H: ['hour', (date) => date.getHours()],
  K: ['hour', (date) => date.getHours() % 12],
  k: ['hour', (date) => date.getHours() || 24],
  m: ['minute', (date) => date.getMinutes()],
  s: ['second', (date) => date.getSeconds()],
  t: ['second', (date) => Math.trunc(date.getTime() / 1000)],
  T: ['second', (date) => date.getTime()],
}
const widthOf = (size: number): LocaleWidth => (size < 4 ? 'abbreviated' : size === 5 ? 'narrow' : 'wide')
function piece(date: Date, token: string, options: Resolved): string {
  const letter = token[0] as string
  const size = token.length
  const { localize } = options.locale
  const context = letter === 'q' || letter === 'L' || letter === 'c' ? 'standalone' : 'formatting'
  if ('Eeci'.includes(letter) && (letter === 'E' || (size > 2 && token[1] !== 'o'))) return localize.day(date.getDay() as Day, { width: size === 6 ? 'short' : widthOf(size), context })
  if (letter === 'G') return localize.era(date.getFullYear() > 0 ? 1 : 0, { width: widthOf(size) })
  if ('abB'.includes(letter)) {
    const text = localize.dayPeriod(periodOf(date.getHours(), letter), { width: widthOf(size), context })
    return size === 3 && letter !== 'B' ? text.toLowerCase() : text
  }
  if (letter === 'S') return zeros(Math.trunc(date.getMilliseconds() * 10 ** (size - 3)), size)
  if ('XxOz'.includes(letter)) {
    const minutes = date.getTimezoneOffset()
    if (letter === 'O' || letter === 'z') return `GMT${zone(minutes, ':', size < 4 ? 'plain' : undefined)}`
    return letter === 'X' && !minutes ? 'Z' : zone(minutes, size === 3 || size > 4 ? ':' : '', size === 1 ? 'hours' : undefined)
  }
  const [unit, count] = numbers[letter] as (typeof numbers)[string]
  const value = count(date, options)
  if (token[1] === 'o') return localize.ordinalNumber(value, { unit })
  if (size > 2 && unit === 'month') return localize.month((value - 1) as Month, { width: widthOf(size), context })
  if (size > 2 && unit === 'quarter') return localize.quarter(value as Quarter, { width: widthOf(size), context })
  return zeros(size === 2 && (letter === 'y' || letter === 'Y') ? value % 100 : value, size)
}
const quoted = (text: string) => (text === "''" ? "'" : text.replace(/^'([\s\S]*?)'?$/, '$1').replace(/''/g, "'"))
const letters = /[a-zA-Z]/
const unknown = (letter: string) => new RangeError(`Format string contains an unescaped latin alphabet character \`${letter}\``)
/** Changes P and p, of the date and the time as each language writes them, for their letters. */
const longTokens = (text: string, { formatLong }: Locale): string =>
  (text.match(/P+p+|P+|p+|''|'(''|[^'])+('|$)|./g) ?? [])
    .map((token) => {
      if (!/^p/i.test(token)) return token
      const width = (letter: RegExp): { width: 'short' | 'medium' | 'long' | 'full' } => ({ width: (['short', 'medium', 'long'] as const)[(token.match(letter)?.length ?? 0) - 1] ?? 'full' })
      const date = () => formatLong.date(width(/P/g))
      const hour = () => formatLong.time(width(/p/g))
      return token.startsWith('p') ? hour() : token.endsWith('P') ? date() : formatLong.dateTime(width(/P/g)).replace('{{date}}', date()).replace('{{time}}', hour())
    })
    .join('')
const tokensOf = (text: string) => text.match(/[yYQqMLwIdDecihHKkms]o|(\w)\1*|''|'(''|[^'])+('|$)|./g) ?? []
interface UnicodeTokens {
  /** Accepts Y as the year of the week. Who writes YYYY almost always wants yyyy. */
  useAdditionalWeekYearTokens?: boolean
  /** Accepts D as the day of the year. Who writes DD almost always wants dd. */
  useAdditionalDayOfYearTokens?: boolean
}
function careful(token: string, text: string, input: unknown, options: UnicodeTokens | undefined) {
  const year = /^Y+$/.test(token) && !options?.useAdditionalWeekYearTokens
  if (!year && (!/^D+$/.test(token) || options?.useAdditionalDayOfYearTokens)) return
  const message = `Use \`${token.toLowerCase()}\` instead of \`${token}\` (in \`${text}\`) for ${year ? 'years' : 'days of the month'} in \`${input}\``
  console.warn(message)
  if (/^(DD?|YY|YYYY)$/.test(token)) throw new RangeError(message)
}
export interface FormatOptions extends WeekLocaleOptions, UnicodeTokens {}
// A screen writes many dates in few formats, so each one is read once.
const formats = /* @__PURE__ */ new WeakMap<Locale, Map<string, FormatPart[]>>()
function partsOf(text: string, language: Locale): FormatPart[] {
  let known = formats.get(language)
  if (!known) formats.set(language, (known = new Map()))
  let parts = known.get(text)
  if (parts) return parts
  parts = tokensOf(longTokens(text, language)).map((token): FormatPart => {
    const letter = token[0] as string
    if (letter === "'") return { isToken: false, value: quoted(token) }
    if ('GyYRuQqMLwIdDEeciabBhHKkmsSXxOztT'.includes(letter)) return { isToken: true, value: token }
    if (letters.test(letter)) throw unknown(letter)
    return { isToken: false, value: token }
  })
  if (known.size > 99) known.clear()
  known.set(text, parts)
  return parts
}
/** Writes the date: `format(date, 'dd/MM/yyyy HH:mm')`. */
export function format(date: DateArg<Date>, text: string, options?: FormatOptions): string {
  const day = toDate(date, options?.in)
  if (!isValid(day)) throw invalid()
  const settings = resolved(options)
  let parts = partsOf(text, settings.locale)
  parts = settings.locale.localize.preprocessor?.(day, parts.slice()) ?? parts
  return parts
    .map(({ isToken, value }) => {
      if (!isToken) return value
      careful(value, text, date, options)
      return piece(day, value, settings)
    })
    .join('')
}
export { format as formatDate }
/** Only the numbers, without a language. */
export function lightFormat(date: DateArg<Date>, text: string): string {
  const day = toDate(date)
  if (!isValid(day)) throw invalid()
  return (text.match(/(\w)\1*|''|'(''|[^'])+('|$)|./g) ?? [])
    .map((token) => {
      const letter = token[0] as string
      const size = token.length
      if (letter === "'") return quoted(token)
      if (letter === 'S') return zeros(Math.trunc(day.getMilliseconds() * 10 ** (size - 3)), size)
      if (letter === 'a') {
        const period = day.getHours() >= 12 ? 'pm' : 'am'
        return size < 3 ? period.toUpperCase() : size === 3 ? period : size === 5 ? (period[0] as string) : `${period[0]}.m.`
      }
      if (letter === 'M') return zeros(day.getMonth() + 1, Math.min(size, 2))
      const year = day.getFullYear() > 0 ? day.getFullYear() : 1 - day.getFullYear()
      const value = { y: size === 2 ? year % 100 : year, d: day.getDate(), h: day.getHours() % 12 || 12, H: day.getHours(), m: day.getMinutes(), s: day.getSeconds() }[letter]
      if (value !== undefined) return zeros(value, size)
      if (letters.test(letter)) throw unknown(letter)
      return token
    })
    .join('')
}
export interface ISOFormatOptions extends ContextOptions {
  format?: 'extended' | 'basic'
  representation?: 'complete' | 'date' | 'time'
}
function isoParts(date: DateArg<Date>, options: ISOFormatOptions | undefined, between: string, withZone: boolean) {
  const day = toDate(date, options?.in)
  if (!isValid(day)) throw invalid()
  const basic = options?.format === 'basic'
  const two = (values: number[], mark: string) => values.map((value) => zeros(value, 2)).join(basic ? '' : mark)
  const parts: string[] = []
  const what = options?.representation ?? 'complete'
  if (what !== 'time') parts.push(zeros(day.getFullYear(), 4) + (basic ? '' : '-') + two([day.getMonth() + 1, day.getDate()], '-'))
  if (what !== 'date') parts.push(two([day.getHours(), day.getMinutes(), day.getSeconds()], ':') + (withZone ? (day.getTimezoneOffset() ? zone(day.getTimezoneOffset(), ':') : 'Z') : ''))
  return parts.join(between)
}
export const formatISO = (date: DateArg<Date>, options?: ISOFormatOptions): string => isoParts(date, options, 'T', true)
export const formatISO9075 = (date: DateArg<Date>, options?: ISOFormatOptions): string => isoParts(date, options, ' ', false)
export function formatRFC3339(date: DateArg<Date>, options?: ContextOptions & { fractionDigits?: 0 | 1 | 2 | 3 }): string {
  const day = toDate(date, options?.in)
  if (!isValid(day)) throw invalid()
  const digits = options?.fractionDigits ?? 0
  const two = (value: number) => zeros(value, 2)
  const part = digits > 0 ? `.${zeros(Math.trunc(day.getMilliseconds() * 10 ** (digits - 3)), digits)}` : ''
  const minutes = day.getTimezoneOffset()
  return `${day.getFullYear()}-${two(day.getMonth() + 1)}-${two(day.getDate())}T${two(day.getHours())}:${two(day.getMinutes())}:${two(day.getSeconds())}${part}${minutes ? zone(minutes, ':') : 'Z'}`
}
export function formatRFC7231(date: DateArg<Date>): string {
  const day = toDate(date)
  if (!isValid(day)) throw invalid()
  const { day: name, month } = { day: enUS.localize.day(day.getUTCDay() as Day, { width: 'abbreviated' }), month: enUS.localize.month(day.getUTCMonth() as Month, { width: 'abbreviated' }) }
  const two = (value: number) => zeros(value, 2)
  return `${name}, ${two(day.getUTCDate())} ${month} ${day.getUTCFullYear()} ${two(day.getUTCHours())}:${two(day.getUTCMinutes())}:${two(day.getUTCSeconds())} GMT`
}
export const formatISODuration = ({ years = 0, months = 0, days = 0, hours = 0, minutes = 0, seconds = 0 }: Duration): string => `P${years}Y${months}M${days}DT${hours}H${minutes}M${seconds}S`
export interface FormatDurationOptions extends LocalizedOptions {
  format?: DurationUnit[]
  zero?: boolean
  delimiter?: string
}
export function formatDuration(duration: Duration, options?: FormatDurationOptions): string {
  const { formatDistance: write } = languageOf(options)
  const units = options?.format ?? ['years', 'months', 'weeks', 'days', 'hours', 'minutes', 'seconds']
  return units
    .filter((unit) => duration[unit] !== undefined && (options?.zero || duration[unit]))
    .map((unit) => write(`x${(unit[0] as string).toUpperCase()}${unit.slice(1)}` as FormatDistanceToken, duration[unit] as number))
    .join(options?.delimiter ?? ' ')
}
export interface FormatDistanceOptions extends ContextOptions, LocalizedOptions {
  addSuffix?: boolean | undefined
  includeSeconds?: boolean | undefined
}
// The two dates from the earliest, and how the language writes how far they are.
function apart(later: DateArg<Date>, earlier: DateArg<Date>, options: FormatDistanceOptions | undefined) {
  const comparison = compareAsc(later, earlier) as -1 | 0 | 1
  if (Number.isNaN(comparison)) throw invalid()
  const [start, end] = comparison > 0 ? pair(options, earlier, later) : pair(options, later, earlier)
  const write = (token: FormatDistanceToken, count: number) => languageOf(options).formatDistance(token, count, { ...options, addSuffix: Boolean(options?.addSuffix), comparison })
  return { start, end, write }
}
/** How far two dates are: `about 2 hours`, `3 days ago`. */
export function formatDistance(later: DateArg<Date>, earlier: DateArg<Date>, options?: FormatDistanceOptions): string {
  const { start, end, write } = apart(later, earlier, options)
  const seconds = differenceInSeconds(end, start)
  const minutes = Math.round((seconds - (offset(end) - offset(start)) / 1000) / 60)
  if (minutes < 2) {
    if (!options?.includeSeconds) return minutes ? write('xMinutes', minutes) : write('lessThanXMinutes', 1)
    for (const limit of [5, 10, 20]) if (seconds < limit) return write('lessThanXSeconds', limit)
    return seconds < 40 ? write('halfAMinute', 0) : write(seconds < 60 ? 'lessThanXMinutes' : 'xMinutes', 1)
  }
  if (minutes < 45) return write('xMinutes', minutes)
  if (minutes < 90) return write('aboutXHours', 1)
  if (minutes < minutesInDay) return write('aboutXHours', Math.round(minutes / 60))
  if (minutes < 2520) return write('xDays', 1)
  if (minutes < minutesInMonth) return write('xDays', Math.round(minutes / minutesInDay))
  if (minutes < minutesInMonth * 2) return write('aboutXMonths', Math.round(minutes / minutesInMonth))
  const months = differenceInMonths(end, start)
  if (months < 12) return write('xMonths', Math.round(minutes / minutesInMonth))
  const years = Math.trunc(months / 12)
  return months % 12 < 3 ? write('aboutXYears', years) : months % 12 < 9 ? write('overXYears', years) : write('almostXYears', years + 1)
}
export type FormatDistanceStrictUnit = 'second' | 'minute' | 'hour' | 'day' | 'month' | 'year'
export interface FormatDistanceStrictOptions extends ContextOptions, LocalizedOptions, RoundingOptions {
  addSuffix?: boolean | undefined
  unit?: FormatDistanceStrictUnit | undefined
}
/** The same without `about`. */
export function formatDistanceStrict(later: DateArg<Date>, earlier: DateArg<Date>, options?: FormatDistanceStrictOptions): string {
  const { start, end, write } = apart(later, earlier, options)
  const round = (value: number) => whole(value, options?.roundingMethod ?? 'round')
  const time = end.getTime() - start.getTime()
  const minutes = time / millisecondsInMinute
  const local = (time - (offset(end) - offset(start))) / millisecondsInMinute
  const unit = options?.unit ?? (minutes < 1 ? 'second' : minutes < 60 ? 'minute' : minutes < minutesInDay ? 'hour' : local < minutesInMonth ? 'day' : local < minutesInYear ? 'month' : 'year')
  if (unit === 'second') return write('xSeconds', round(time / 1000))
  if (unit === 'minute') return write('xMinutes', round(minutes))
  if (unit === 'hour') return write('xHours', round(minutes / 60))
  if (unit === 'day') return write('xDays', round(local / minutesInDay))
  if (unit === 'year') return write('xYears', round(local / minutesInYear))
  const months = round(local / minutesInMonth)
  return months === 12 && options?.unit !== 'month' ? write('xYears', 1) : write('xMonths', months)
}
export const formatDistanceToNow = (date: DateArg<Date>, options?: FormatDistanceOptions): string => formatDistance(date, constructNow(date), options)
export const formatDistanceToNowStrict = (date: DateArg<Date>, options?: FormatDistanceStrictOptions): string => formatDistanceStrict(date, constructNow(date), options)
/** The day near another: `yesterday at 5:00 PM`. */
export function formatRelative(date: DateArg<Date>, base: DateArg<Date>, options?: ContextOptions & LocalizedOptions & WeekOptions): string {
  const [day, near] = pair(options, date, base)
  const days = differenceInCalendarDays(day, near)
  if (Number.isNaN(days)) throw invalid()
  const settings = { locale: languageOf(options), weekStartsOn: firstDay(options) }
  const token = days < -6 || days > 6 ? 'other' : days < -1 ? 'lastWeek' : days < 0 ? 'yesterday' : days < 1 ? 'today' : days < 2 ? 'tomorrow' : 'nextWeek'
  return format(day, settings.locale.formatRelative(token, day, near, settings), settings)
}
export function intlFormat(date: DateArg<Date>, format?: Intl.DateTimeFormatOptions | { locale?: Intl.LocalesArgument }, options?: { locale?: Intl.LocalesArgument }): string {
  const language = format && 'locale' in format
  return new Intl.DateTimeFormat((language ? format : options)?.locale, language ? undefined : (format as Intl.DateTimeFormatOptions)).format(toDate(date))
}
export type IntlFormatDistanceUnit = 'second' | 'minute' | 'hour' | 'day' | 'week' | 'month' | 'quarter' | 'year'
export interface IntlFormatDistanceOptions extends ContextOptions, Intl.RelativeTimeFormatOptions {
  unit?: IntlFormatDistanceUnit
  locale?: Intl.LocalesArgument
}
/** With the words of the browser: `in 2 hours`, `tomorrow`. */
export function intlFormatDistance(later: DateArg<Date>, earlier: DateArg<Date>, options?: IntlFormatDistanceOptions): string {
  const [a, b] = pair(options, later, earlier)
  const count: Record<IntlFormatDistanceUnit, (later: Date, earlier: Date) => number> = {
    second: differenceInSeconds,
    minute: differenceInMinutes,
    hour: differenceInHours,
    day: differenceInCalendarDays,
    week: differenceInCalendarWeeks,
    month: differenceInCalendarMonths,
    quarter: differenceInCalendarQuarters,
    year: differenceInCalendarYears,
  }
  const seconds = Math.abs(differenceInSeconds(a, b))
  const days = Math.abs(differenceInCalendarDays(a, b))
  let unit = options?.unit
  if (!unit) {
    if (seconds < secondsInMinute) unit = 'second'
    else if (seconds < secondsInHour) unit = 'minute'
    else if (seconds < secondsInDay && days < 1) unit = 'hour'
    else if (seconds < secondsInWeek && days && days < 7) unit = 'day'
    else if (seconds < secondsInMonth) unit = 'week'
    else if (seconds < secondsInQuarter) unit = 'month'
    else unit = seconds < secondsInYear && differenceInCalendarQuarters(a, b) < 4 ? 'quarter' : 'year'
  }
  return new Intl.RelativeTimeFormat(options?.locale, { numeric: 'auto', ...options }).format(count[unit](a, b), unit)
}

// Text as a date
/** Reads ISO 8601. Without a time zone in the text, it is the time of the place. */
export function parseISO<D extends Date = Date>(text: string, options?: ContextOptions<D> & { additionalDigits?: 0 | 1 | 2 }): D {
  const failed = () => constructFrom<D>(options?.in, Number.NaN)
  const more = options?.additionalDigits ?? 2
  const pieces = text.split(/[T ]/)
  if (pieces.length > 2) return failed()
  let [date = '', hours] = pieces
  if (date.includes(':')) return failed()
  if (/[Z ]/i.test(date)) {
    date = text.split(/[Z ]/i)[0] as string
    hours = text.slice(date.length)
  }
  const found = new RegExp(`^(?:(\\d{4}|[+-]\\d{${4 + more}})|(\\d{2}|[+-]\\d{${2 + more}})$)`).exec(date)
  if (!found) return failed()
  const year = found[1] ? Number.parseInt(found[1], 10) : Number.parseInt(found[2] as string, 10) * 100
  const parts = /^-?(?:(\d{3})|(\d{2})(?:-?(\d{2}))?|W(\d{2})(?:-?(\d))?|)$/.exec(date.slice(found[0].length))
  if (!parts) return failed()
  const [dayOfYear, month, day, week, weekDay] = parts.slice(1).map((part) => (part ? Number.parseInt(part, 10) : 1)) as [number, number, number, number, number]
  const utc = new Date(0)
  if (parts[4]) {
    if (week < 1 || week > 53 || weekDay < 1 || weekDay > 7) return failed()
    utc.setUTCFullYear(year, 0, 4)
    utc.setUTCDate(utc.getUTCDate() + (week - 1) * 7 + weekDay - (utc.getUTCDay() || 7))
  } else {
    const size = month === 2 ? (leap(year) ? 29 : 28) : [4, 6, 9, 11].includes(month) ? 30 : 31
    if (month < 1 || month > 12 || day < 1 || day > size || dayOfYear < 1 || dayOfYear > (leap(year) ? 366 : 365)) return failed()
    utc.setUTCFullYear(year, month - 1, Math.max(dayOfYear, day))
  }
  const place = hours && /([Z+-].*)$/.exec(hours)?.[1]
  const clockText = place ? (hours as string).replace(place, '') : hours
  if (clockText) {
    const numbers = /^(\d{2}(?:[.,]\d*)?)(?::?(\d{2}(?:[.,]\d*)?))?(?::?(\d{2}(?:[.,]\d*)?))?$/.exec(clockText)
    if (!numbers) return failed()
    const [hour, minute, second] = numbers.slice(1).map((part) => Number.parseFloat((part ?? '0').replace(',', '.')) || 0) as [number, number, number]
    if (hour === 24 ? minute || second : hour >= 25 || minute >= 60 || second >= 60) return failed()
    utc.setTime(utc.getTime() + hour * millisecondsInHour + minute * millisecondsInMinute + second * 1000)
  }
  if (place) {
    const [, sign, hour, minute = '0'] = /^([+-])(\d{2})(?::?(\d{2}))?$/.exec(place) ?? []
    if (Number(minute) > 59) return failed()
    return toDate<D>(utc.getTime() + (hour && place !== 'Z' ? (sign === '+' ? -1 : 1) * (Number(hour) * millisecondsInHour + Number(minute) * millisecondsInMinute) : 0), options?.in)
  }
  const result = toDate<D>(0, options?.in)
  result.setFullYear(utc.getUTCFullYear(), utc.getUTCMonth(), utc.getUTCDate())
  result.setHours(utc.getUTCHours(), utc.getUTCMinutes(), utc.getUTCSeconds(), utc.getUTCMilliseconds())
  return result
}
/** Reads the dates that come in JSON, with or without a time zone. */
export function parseJSON<D extends Date = Date>(text: string, options?: ContextOptions<D>): D {
  const parts = /(\d{4})-(\d{2})-(\d{2})[T ](\d{2}):(\d{2}):(\d{2})(?:\.(\d{0,7}))?(?:Z|(.)(\d{2}):?(\d{2})?)?/.exec(text)
  if (!parts) return toDate<D>(Number.NaN, options?.in)
  const at = (index: number) => Number(parts[index] ?? 0)
  const sign = parts[8] === '-' ? -1 : 1
  return toDate<D>(Date.UTC(at(1), at(2) - 1, at(3), at(4) - at(9) * sign, at(5) - at(10) * sign, at(6), Number(`${parts[7] || '0'}00`.slice(0, 3))), options?.in)
}

interface Found {
  value: number
  rest: string
}
type Flags = { era?: number; stamp?: boolean }
interface Reader {
  /** The ones with a bigger number are placed first. */
  order: number
  /** The letters that can't be in the same text. Without them, no other can. */
  clash?: string
  read: (text: string, token: string, options: Resolved) => Found | null | undefined
  range?: [number, number]
  check?: (date: Date, value: number, token: string) => boolean
  set: (date: Date, value: number, flags: Flags, options: Resolved, token: string) => Date | number
}
const start = (pattern: RegExp, text: string): Found | null => {
  const found = pattern.exec(text)?.[0]
  return found === undefined ? null : { value: Number.parseInt(found, 10), rest: text.slice(found.length) }
}
const digits = (size: number, sign = '') => new RegExp(`^${sign}\\d{1,${size}}`)
const changed = (found: Found | null | undefined, change: (value: number) => number) => found && { ...found, value: change(found.value) }
// With one letter, only what the number can be. With `o`, the ordinal of the language. With more, that many digits.
const number =
  (pattern: RegExp, unit: LocaleUnit): Reader['read'] =>
  (text, token, { locale }) =>
    token[1] === 'o' ? locale.match.ordinalNumber(text, { unit }) : start(token.length === 1 ? pattern : digits(token.length), text)
const named = (kind: 'era' | 'quarter' | 'month' | 'day' | 'dayPeriod', text: string, size: number, { locale }: Resolved) => {
  const widths: LocaleWidth[] = kind === 'day' ? ['wide', 'abbreviated', 'short', 'narrow'] : ['wide', 'abbreviated', 'narrow']
  const read = locale.match[kind] as (text: string, options: { width: LocaleWidth; context: string }) => { value: unknown; rest: string } | null
  for (const width of size === 5 ? widths.slice(-1) : size === 6 && kind === 'day' ? widths.slice(2) : size < 4 ? widths.slice(1) : widths) {
    const found = read(text, { width, context: 'formatting' })
    if (found) return found as Found
  }
}
const word =
  (kind: 'quarter' | 'month' | 'day', from: number, other: Reader['read'], change = (value: number) => value): Reader['read'] =>
  (text, token, options) =>
    token.length >= from && token[1] !== 'o' ? changed(named(kind, text, token.length, options), change) : other(text, token, options)
const century = (value: number, year: number) => {
  const now = year > 0 ? year : 1 - year
  const end = now + 50
  const result = now <= 50 ? value || 100 : value + Math.trunc(end / 100) * 100 - (value >= end % 100 ? 100 : 0)
  return year > 0 ? result : 1 - result
}
const yearFrom = (value: number, token: string, flags: Flags, now: number) => (/^(yy|YY)$/.test(token) ? century(value, now) : flags.era === 0 ? 1 - value : value)
const startOn = (date: Date, year: number, month = 0, day = 1) => {
  date.setFullYear(year, month, day)
  return midnight(date)
}
const positive: Reader['check'] = (_, value, token) => value > 0 || /^(yy|YY)$/.test(token)
const signedYear: Reader['read'] = (text, token) => start(digits(token.length === 1 ? 4 : token.length, '-?'), text)
const makeReaders = (): Record<string, Reader> => {
  const quarter: Omit<Reader, 'clash'> = {
    order: 120,
    read: word('quarter', 3, number(/^\d/, 'quarter')),
    range: [1, 4],
    set: (date, value) => {
      date.setMonth((value - 1) * 3, 1)
      return midnight(date)
    },
  }
  const month: Omit<Reader, 'clash'> = {
    order: 110,
    read: word('month', 3, (text, token, options) => changed(number(/^(1[0-2]|0?\d)/, 'month')(text, token, options), (value) => value - 1)),
    range: [0, 11],
    set: (date, value) => {
      date.setMonth(value, 1)
      return midnight(date)
    },
  }
  const localDay: Omit<Reader, 'clash'> = {
    order: 90,
    read: word('day', 3, (text, token, options) => changed(number(/^\d/, 'day')(text, token, options), (value) => ((value + options.weekStartsOn + 6) % 7) + Math.floor((value - 1) / 7) * 7)),
    range: [0, 6],
    set: (date, value, _, options) => midnight(setDay(date, value, options)),
  }
  const dayPeriod: Omit<Reader, 'clash'> = {
    order: 80,
    read: (text, token, options) => {
      const found = named('dayPeriod', text, token.length, options)
      const hours: Record<string, number> = { morning: 4, pm: 12, noon: 12, afternoon: 12, evening: 17 }
      return found && { ...found, value: hours[found.value] ?? 0 }
    },
    set: (date, value) => date.setHours(value, 0, 0, 0),
  }
  const zoned = (colon: string): Omit<Reader, 'clash'> => ({
    order: 10,
    read: (text, token) => {
      const size = token.length
      const mark = size === 3 || size > 4 ? ':' : ''
      const found = new RegExp(`^([+-])(\\d{2})${size === 1 ? '(\\d{2})?' : `${mark}(\\d{2})`}${size === 4 || size === 5 ? `(${mark}(\\d{2}))?` : ''}${colon}`).exec(text)
      if (!found) return null
      const [all, sign, hours = 0, minutes = 0, , seconds = 0] = found
      return { value: all === 'Z' ? 0 : (sign === '+' ? 1 : -1) * (Number(hours) * millisecondsInHour + Number(minutes) * millisecondsInMinute + Number(seconds) * 1000), rest: text.slice(all.length) }
    },
    set: (date, value, flags) => (flags.stamp ? date : constructFrom(date, date.getTime() - offset(date) - value)),
  })
  const stamp = (order: number, size: number): Reader => ({
    order,
    read: (text) => start(/^-?\d+/, text),
    set: (date, value, flags) => {
      flags.stamp = true
      return constructFrom(date, value * size)
    },
  })
  const afternoon = (date: Date, value: number) => (date.getHours() >= 12 && value < 12 ? value + 12 : value)
  return {
    G: {
      order: 140,
      clash: 'RutT',
      read: (text, token, options) => named('era', text, token.length, options),
      set: (date, value, flags) => {
        flags.era = value
        return startOn(date, value)
      },
    },
    y: { order: 130, clash: 'YRuwIiectT', read: number(/^\d{1,4}/, 'year'), check: positive, set: (date, value, flags, _, token) => startOn(date, yearFrom(value, token, flags, date.getFullYear())) },
    Y: {
      order: 130,
      clash: 'yRuQqMLIdDitT',
      read: number(/^\d{1,4}/, 'year'),
      check: positive,
      set: (date, value, flags, options, token) => startOfWeek(startOn(date, yearFrom(value, token, flags, getWeekYear(date, options)), 0, options.firstWeekContainsDate), options),
    },
    R: { order: 130, clash: 'GyYuQqMLwdDectT', read: signedYear, set: (date, value) => startOfWeek(dayAt(date, value, 0, 4), iso) },
    u: { order: 130, clash: 'GyYRwIiectT', read: signedYear, set: (date, value) => startOn(date, value) },
    Q: { ...quarter, clash: 'YRqMLwIdDiectT' },
    q: { ...quarter, clash: 'YRQMLwIdDiectT' },
    M: { ...month, clash: 'YRqQLwIDiectT' },
    L: { ...month, clash: 'YRqQMwIDiectT' },
    w: { order: 100, clash: 'yRuqQMLIdDitT', read: number(/^(5[0-3]|[0-4]?\d)/, 'week'), range: [1, 53], set: (date, value, _, options) => startOfWeek(setWeek(date, value, options), options) },
    I: { order: 100, clash: 'yYuqQMLwdDectT', read: number(/^(5[0-3]|[0-4]?\d)/, 'week'), range: [1, 53], set: (date, value) => startOfISOWeek(setISOWeek(date, value)) },
    d: {
      order: 91,
      clash: 'YRqQwIDiectT',
      read: number(/^(3[0-1]|[0-2]?\d)/, 'date'),
      check: (date, value) => value >= 1 && value <= getDaysInMonth(date),
      set: (date, value) => {
        date.setDate(value)
        return midnight(date)
      },
    },
    D: {
      order: 90,
      clash: 'YRqQMLwIdEiectT',
      read: (text, token, options) => number(/^(36[0-6]|3[0-5]\d|[0-2]?\d?\d)/, 'date')(text, token === 'DD' ? 'D' : token, options),
      check: (date, value) => value >= 1 && value <= getDaysInYear(date),
      set: (date, value) => {
        date.setMonth(0, value)
        return midnight(date)
      },
    },
    E: { ...localDay, clash: 'DiectT', read: word('day', 1, () => null) },
    e: { ...localDay, clash: 'yRuqQMLIdDEictT' },
    c: { ...localDay, clash: 'yRuqQMLIdDEietT' },
    i: { order: 90, clash: 'yYuqQMLwdDEectT', read: word('day', 3, number(/^\d/, 'day'), (value) => value || 7), range: [1, 7], set: (date, value) => midnight(setISODay(date, value)) },
    a: { ...dayPeriod, clash: 'bBHktT' },
    b: { ...dayPeriod, clash: 'aBHktT' },
    B: { ...dayPeriod, clash: 'abtT' },
    h: { order: 70, clash: 'HKktT', read: number(/^(1[0-2]|0?\d)/, 'hour'), range: [1, 12], set: (date, value) => date.setHours(value === 12 && date.getHours() < 12 ? 0 : afternoon(date, value), 0, 0, 0) },
    H: { order: 70, clash: 'abhKktT', read: number(/^(2[0-3]|[0-1]?\d)/, 'hour'), range: [0, 23], set: (date, value) => date.setHours(value, 0, 0, 0) },
    K: { order: 70, clash: 'hHktT', read: number(/^(1[0-1]|0?\d)/, 'hour'), range: [0, 11], set: (date, value) => date.setHours(afternoon(date, value), 0, 0, 0) },
    k: { order: 70, clash: 'abhHKtT', read: number(/^(2[0-4]|[0-1]?\d)/, 'hour'), range: [1, 24], set: (date, value) => date.setHours(value % 24, 0, 0, 0) },
    m: { order: 60, clash: 'tT', read: number(/^[0-5]?\d/, 'minute'), range: [0, 59], set: (date, value) => date.setMinutes(value, 0, 0) },
    s: { order: 50, clash: 'tT', read: number(/^[0-5]?\d/, 'second'), range: [0, 59], set: (date, value) => date.setSeconds(value, 0) },
    S: { order: 30, clash: 'tT', read: (text, token) => changed(start(digits(token.length), text), (value) => Math.trunc(value * 10 ** (3 - token.length))), set: (date, value) => date.setMilliseconds(value) },
    X: { ...zoned('|^Z'), clash: 'tTx' },
    x: { ...zoned('|^Z'), clash: 'tTX' },
    t: stamp(40, 1000),
    T: stamp(20, 1),
  }
}
let readers: Record<string, Reader> | undefined
export interface ParseOptions<D extends Date = Date> extends WeekLocaleOptions<D>, UnicodeTokens {}
/** Reads a date from a text with the letters of `format`. What the text doesn't say comes from the reference. */
export function parse<D extends Date = Date>(text: string, format: string, reference: DateArg<D>, options?: ParseOptions<D>): D {
  const source = options?.in || reference
  const failed = () => constructFrom<D>(source, Number.NaN)
  if (!format) return text ? failed() : toDate<D>(reference, options?.in)
  readers ??= makeReaders()
  const settings = resolved(options)
  const used: string[] = []
  const found: { reader: Reader; value: number; token: string }[] = []
  let rest = text
  for (const token of tokensOf(longTokens(format, settings.locale))) {
    careful(token, format, text, options)
    const letter = token[0] as string
    const reader = readers[letter]
    if (reader) {
      const clash = reader.clash === undefined ? used[0] : used.find((other) => other[0] === letter || reader.clash?.includes(other[0] as string))
      if (clash) throw new RangeError(`The format string mustn't contain \`${clash}\` and \`${token}\` at the same time`)
      used.push(token)
      const part = reader.read(rest, token, settings)
      if (!part) return failed()
      found.push({ reader, value: part.value, token })
      rest = part.rest
      continue
    }
    if (letters.test(letter)) throw unknown(letter)
    const same = letter === "'" ? quoted(token) : token
    if (!rest.startsWith(same)) return failed()
    rest = rest.slice(same.length)
  }
  if (/\S/.test(rest)) return failed()
  let date: Date = toDate<D>(reference, options?.in)
  if (Number.isNaN(date.getTime())) return failed()
  const flags: Flags = {}
  const done = new Set<number>()
  for (const { reader, value, token } of found.sort((a, b) => b.reader.order - a.reader.order)) {
    // The day of the month and the one of the week are the same place: the first that comes is the one that counts.
    const place = Math.floor(reader.order / 10)
    if (done.has(place)) continue
    done.add(place)
    if (reader.range && !(value >= reader.range[0] && value <= reader.range[1])) return failed()
    if (reader.check && !reader.check(date, value, token)) return failed()
    const result = reader.set(date, value, flags, settings, token)
    if (typeof result === 'object') date = result
  }
  if (flags.stamp || done.has(1)) return constructFrom<D>(date as D, date.getTime())
  // The same reading of the clock, in the class of the reference.
  const result = constructFrom<D>(source, 0)
  result.setFullYear(date.getFullYear(), date.getMonth(), date.getDate())
  result.setHours(date.getHours(), date.getMinutes(), date.getSeconds(), date.getMilliseconds())
  return result
}
export const isMatch = (text: string, format: string, options?: ParseOptions): boolean => isValid(parse(text, format, new Date(), options))
/** The same reading of the clock in a date of another class. */
export function transpose<D extends Date>(date: Date, target: ContextFn<D> | D | (new (value: number) => D)): D {
  const make = target as new (value: number) => D
  const result = typeof target === 'function' && target.prototype?.constructor === target ? new make(0) : constructFrom<D>(target as D, 0)
  result.setFullYear(date.getFullYear(), date.getMonth(), date.getDate())
  result.setHours(date.getHours(), date.getMinutes(), date.getSeconds(), date.getMilliseconds())
  return result
}
