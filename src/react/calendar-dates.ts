// The dates of the calendar: the math that a page may replace, the days that a rule reaches, the texts and what a click selects.
import {
  addDays, addMonths, addWeeks, addYears, differenceInCalendarDays, differenceInCalendarMonths, eachMonthOfInterval, eachYearOfInterval, endOfISOWeek, endOfMonth, endOfWeek, endOfYear, type FirstWeekContainsDate, type FormatOptions, format, getISOWeek, getMonth, getWeek, getYear, type Interval, isAfter, isBefore, isDate, isSameDay, isSameMonth, isSameYear, max, min, setMonth, setYear, startOfDay, startOfISOWeek, startOfMonth, startOfWeek, startOfYear,
} from '../date.js'
import type { Locale as DateLocale, Day as WeekDay } from '../date.js'
import { enUS as english } from '../date-locale.js'
import { TZDate } from '../date-zone.js'

export type { Month as DateFnsMonth } from '../date.js'
export { TZDate }

export type Mode = 'single' | 'multiple' | 'range'
export type Modifiers = Record<string, boolean>
export interface DateAfter {
  after: Date
}
export interface DateBefore {
  before: Date
}
export type DateInterval = DateBefore & DateAfter
export type DateRange = { from: Date | undefined; to?: Date | undefined }
export interface DayOfWeek {
  dayOfWeek: number | number[]
}
/** Which days: all of them, a test, the ones of a list or a range, or the ones before or after a day. */
export type Matcher = boolean | ((date: Date) => boolean) | Date | Date[] | DateRange | DateBefore | DateAfter | DateInterval | DayOfWeek
export type Numerals = 'latn' | 'arab' | 'arabext' | 'deva' | 'geez' | 'beng' | 'guru' | 'gujr' | 'orya' | 'tamldec' | 'telu' | 'knda' | 'mlym' | 'thai' | 'mymr' | 'khmr' | 'laoo' | 'tibt'

// ---------- texts ----------
export interface Labels {
  labelNav: () => string
  labelGrid: (date: Date, options?: DateLibOptions, dateLib?: DateLib) => string
  labelGridcell: (date: Date, modifiers?: Modifiers, options?: DateLibOptions, dateLib?: DateLib) => string
  labelMonthDropdown: (options?: DateLibOptions) => string
  labelYearDropdown: (options?: DateLibOptions) => string
  labelNext: (month?: Date, options?: DateLibOptions) => string
  labelPrevious: (month?: Date, options?: DateLibOptions) => string
  labelDayButton: (date: Date, modifiers: Modifiers, options?: DateLibOptions, dateLib?: DateLib) => string
  labelWeekday: (date: Date, options?: DateLibOptions, dateLib?: DateLib) => string
  labelWeekNumber: (weekNumber: number, options?: DateLibOptions) => string
  labelWeekNumberHeader: (options?: DateLibOptions) => string
}
export type DayPickerLocaleLabels = { [K in keyof Labels]?: string | Labels[K] }
/** A language of dates with what a screen reader says in the calendar. */
export interface DayPickerLocale extends DateLocale {
  labels?: DayPickerLocaleLabels
}
export type Locale = DayPickerLocale

/** Today and a selected day around '%', the week around '#', and then: next month, previous month, choose the month, choose the year, navigation and week number. */
export type CalendarWords = [today: string, selected: string, week: string, next: string, previous: string, month: string, year: string, nav: string, weeks: string]
const put = (text: string, mark: string, value: string | number) => text.split(mark).join(String(value))
const labelsOf = ([today, selected, week, next, previous, month, year, nav, weeks]: CalendarWords) => {
  const labelGridcell: Labels['labelGridcell'] = (date, modifiers, options, dateLib) => {
    const label = (dateLib ?? new DateLib(options)).format(date, 'PPPP')
    return modifiers?.today ? put(today, '%', label) : label
  }
  return {
    labelGridcell,
    labelDayButton: ((date, modifiers, options, dateLib) => {
      const label = labelGridcell(date, modifiers, options, dateLib)
      return modifiers.selected ? put(selected, '%', label) : label
    }) as Labels['labelDayButton'],
    labelGrid: ((date, options, dateLib) => (dateLib ?? new DateLib(options)).formatMonthYear(date)) as Labels['labelGrid'],
    labelWeekday: ((date, options, dateLib) => (dateLib ?? new DateLib(options)).format(date, 'cccc')) as Labels['labelWeekday'],
    labelWeekNumber: ((number) => put(week, '#', number)) as Labels['labelWeekNumber'],
    labelNext: next,
    labelPrevious: previous,
    labelMonthDropdown: month,
    labelYearDropdown: year,
    labelNav: nav,
    labelWeekNumberHeader: weeks,
  }
}
export const withLabels = (locale: DateLocale, words: CalendarWords): DayPickerLocale => ({ ...locale, labels: labelsOf(words) })
/** English, with its labels. */
export const defaultLocale: DayPickerLocale = /* @__PURE__ */ withLabels(english, ['Today, %', '%, selected', 'Week #', 'Go to the Next Month', 'Go to the Previous Month', 'Choose the Month', 'Choose the Year', 'Navigation bar', 'Week Number'])

// ---------- math ----------
export interface DateLibOptions extends FormatOptions {
  /** Another class of dates for today. */
  Date?: typeof Date | undefined
  locale?: DayPickerLocale
  timeZone?: string | undefined
  numerals?: Numerals | undefined
  weekStartsOn?: WeekDay | undefined
  firstWeekContainsDate?: FirstWeekContainsDate | undefined
}
export type MonthYearOrder = 'month-first' | 'year-first'
const yearFirst = /^(?:eu|hu|ja|ko|lt|lv|mn|zh)(?:-|$)/
/** The names of `math` that also take the options of the calendar. */
const plain = { addDays, addMonths, addWeeks, addYears, differenceInCalendarDays, differenceInCalendarMonths, eachMonthOfInterval, endOfISOWeek, endOfMonth, endOfYear, getISOWeek, isAfter, isBefore, isDate, isSameDay, isSameMonth, isSameYear, max, min, setMonth, setYear, startOfDay, startOfISOWeek, startOfMonth, startOfYear }
const withOptions = { endOfWeek, getMonth, getWeek, getYear, startOfWeek }

// biome-ignore lint/suspicious/noExplicitAny: each one has its own arguments
type Math = Record<string, ((...args: any[]) => any) | undefined>
/** All the math of the calendar. A page may replace any of it with the prop `dateLib`, as for another calendar. */
export class DateLib {
  readonly options: DateLibOptions
  readonly overrides: Partial<DateLib> | undefined
  declare today: () => Date
  declare newDate: (year: number, monthIndex: number, date: number) => Date
  declare addDays: (date: Date, amount: number) => Date
  declare addMonths: (date: Date, amount: number) => Date
  declare addWeeks: (date: Date, amount: number) => Date
  declare addYears: (date: Date, amount: number) => Date
  declare differenceInCalendarDays: (dateLeft: Date, dateRight: Date) => number
  declare differenceInCalendarMonths: (dateLeft: Date, dateRight: Date) => number
  declare eachMonthOfInterval: (interval: Interval) => Date[]
  declare eachYearOfInterval: (interval: Interval) => Date[]
  declare endOfBroadcastWeek: (date: Date) => Date
  declare endOfISOWeek: (date: Date) => Date
  declare endOfMonth: (date: Date) => Date
  declare endOfWeek: (date: Date, options?: DateLibOptions) => Date
  declare endOfYear: (date: Date) => Date
  declare format: (date: Date, formatStr: string, options?: FormatOptions) => string
  declare getISOWeek: (date: Date) => number
  declare getMonth: (date: Date, options?: DateLibOptions) => number
  declare getYear: (date: Date, options?: DateLibOptions) => number
  declare getWeek: (date: Date, options?: DateLibOptions) => number
  declare isAfter: (date: Date, dateToCompare: Date) => boolean
  declare isBefore: (date: Date, dateToCompare: Date) => boolean
  declare isDate: (value: unknown) => value is Date
  declare isSameDay: (dateLeft: Date, dateRight: Date) => boolean
  declare isSameMonth: (dateLeft: Date, dateRight: Date) => boolean
  declare isSameYear: (dateLeft: Date, dateRight: Date) => boolean
  declare max: (dates: Date[]) => Date
  declare min: (dates: Date[]) => Date
  declare setMonth: (date: Date, month: number) => Date
  declare setYear: (date: Date, year: number) => Date
  declare startOfBroadcastWeek: (date: Date, dateLib?: DateLib) => Date
  declare startOfDay: (date: Date) => Date
  declare startOfISOWeek: (date: Date) => Date
  declare startOfMonth: (date: Date) => Date
  declare startOfWeek: (date: Date, options?: DateLibOptions) => Date
  declare startOfYear: (date: Date) => Date
  #digits: string[] | undefined

  constructor(options?: DateLibOptions, overrides?: Partial<DateLib>) {
    this.options = { locale: defaultLocale, ...options }
    this.overrides = overrides
    const given = (overrides ?? {}) as Math
    const own = this as unknown as Math
    const all = this.options
    for (const [name, count] of Object.entries(plain)) own[name] = given[name] ? (...args) => given[name]?.(...args) : count
    for (const [name, count] of Object.entries(withOptions)) own[name] = given[name] ? (date) => given[name]?.(date, all) : (date) => count(date, all)
    this.today = () => (given.today ? given.today() : all.timeZone ? TZDate.tz(all.timeZone) : new (all.Date ?? Date)())
    this.newDate = (year, month, date) => (given.newDate ? given.newDate(year, month, date) : all.timeZone ? new TZDate(year, month, date, all.timeZone) : new Date(year, month, date))
    this.format = (date, pattern) => {
      const text = given.format ? given.format(date, pattern, all) : format(date, pattern, all)
      return all.numerals && all.numerals !== 'latn' ? this.formatNumber(text) : text
    }
    this.eachYearOfInterval = (interval) => {
      const years: Date[] = given.eachYearOfInterval ? given.eachYearOfInterval(interval) : eachYearOfInterval(interval)
      const once = new Set(years.map((date) => this.getYear(date)))
      return once.size === years.length ? years : [...once].map((year) => new Date(year, 0, 1))
    }
    // The broadcast month has whole weeks, from the Monday on or before its first day.
    this.startOfBroadcastWeek = (date) => {
      if (given.startOfBroadcastWeek) return given.startOfBroadcastWeek(date, this)
      const first = this.startOfMonth(date)
      return this.addDays(first, -((first.getDay() + 6) % 7))
    }
    this.endOfBroadcastWeek = (date) => {
      if (given.endOfBroadcastWeek) return given.endOfBroadcastWeek(date)
      const fifth = this.addDays(this.startOfBroadcastWeek(date), 34)
      return this.getMonth(fifth) === this.getMonth(date) ? fifth : this.addDays(fifth, -7)
    }
  }
  /** The number in the digits that the calendar uses. */
  formatNumber(value: number | string): string {
    const { numerals = 'latn' } = this.options
    this.#digits ??= Array.from({ length: 10 }, (_, digit) => new Intl.NumberFormat('en-US', { numberingSystem: numerals }).format(digit))
    return String(value).replace(/\d/g, (digit) => this.#digits?.[+digit] || digit)
  }
  getMonthYearOrder(): MonthYearOrder {
    return yearFirst.test(this.options.locale?.code ?? '') ? 'year-first' : 'month-first'
  }
  formatMonthYear(date: Date): string {
    const { locale, timeZone, numerals } = this.options
    if (this.getMonthYearOrder() === 'month-first') return this.format(date, 'LLLL y')
    try {
      return new Intl.DateTimeFormat(locale?.code, { month: 'long', year: 'numeric', timeZone, numberingSystem: numerals }).format(date)
    } catch {
      return this.format(date, 'y LLLL')
    }
  }
}
export const defaultDateLib: DateLib = /* @__PURE__ */ new DateLib()
const own = (options?: DateLibOptions, dateLib?: DateLib) => dateLib ?? (options ? new DateLib(options) : defaultDateLib)

/** The math at noon of the zone: the days don't move with the seconds of an old offset. */
export function atNoon(timeZone: string, weekStartsOn: number | undefined, locale: DayPickerLocale): Partial<DateLib> {
  const first = weekStartsOn ?? locale.options?.weekStartsOn ?? 0
  const at = (year: number, month: number, date: number) => new TZDate(year, month, date, 12, 0, 0, timeZone)
  /** Noon of the day that is so far from the date. */
  const noon = (value: Date | number | string, days = 0, months = 0, date?: number) => {
    const from = new Date(value as number)
    const day = value instanceof Date ? value : from
    return at(day.getFullYear(), day.getMonth() + months, (date ?? day.getDate()) + days)
  }
  const here = (value: Date | number | string) => {
    const day = noon(value)
    return new Date(day.getFullYear(), day.getMonth(), day.getDate())
  }
  const back = (date: Date, start: number) => (noon(date).getDay() - start + 7) % 7
  return {
    today: () => noon(TZDate.tz(timeZone)),
    newDate: at,
    startOfDay: (date) => noon(date),
    startOfWeek: (date, options) => noon(date, -back(date, options?.weekStartsOn ?? first)),
    endOfWeek: (date, options) => noon(date, 6 - back(date, options?.weekStartsOn ?? first)),
    startOfISOWeek: (date) => noon(date, -back(date, 1)),
    endOfISOWeek: (date) => noon(date, 6 - back(date, 1)),
    startOfMonth: (date) => noon(date, 0, 0, 1),
    endOfMonth: (date) => noon(date, 0, 1, 0),
    startOfYear: (date) => at(date.getFullYear(), 0, 1),
    endOfYear: (date) => at(date.getFullYear(), 11, 31),
    addDays: (date, amount) => noon(date, amount),
    addWeeks: (date, amount) => noon(date, amount * 7),
    addMonths: (date, amount) => noon(date, 0, amount),
    addYears: (date, amount) => noon(date, 0, amount * 12),
    eachMonthOfInterval: ({ start, end }) => {
      const from = noon(start)
      const to = noon(end)
      const months = to.getFullYear() * 12 + to.getMonth() - from.getFullYear() * 12 - from.getMonth()
      return Array.from({ length: Math.max(0, months + 1) }, (_, i) => at(from.getFullYear(), from.getMonth() + i, 1))
    },
    eachYearOfInterval: ({ start, end }) => {
      const from = noon(start).getFullYear()
      return Array.from({ length: Math.max(0, noon(end).getFullYear() - from + 1) }, (_, i) => at(from + i, 0, 1))
    },
    getWeek: (date, options) => getWeek(here(date), { weekStartsOn: options?.weekStartsOn ?? (first as WeekDay), firstWeekContainsDate: options?.firstWeekContainsDate ?? locale.options?.firstWeekContainsDate ?? 1 }),
    getISOWeek: (date) => getISOWeek(here(date)),
    differenceInCalendarDays: (left, right) => differenceInCalendarDays(here(left), here(right)),
    differenceInCalendarMonths: (left, right) => differenceInCalendarMonths(here(left), here(right)),
  }
}

// ---------- the calendar ----------
const pad = (value: number, size: number) => String(value).padStart(size, '0')
export class CalendarDay {
  /** It is of the month before or of the month after. */
  readonly outside: boolean
  /** yyyy-MM-dd. */
  readonly isoDate: string
  /** yyyy-MM of the month that shows the day. */
  readonly displayMonthId: string
  /** yyyy-MM of the day. */
  readonly dateMonthId: string
  readonly date: Date
  readonly displayMonth: Date
  readonly dateLib: DateLib
  constructor(date: Date, displayMonth: Date, dateLib: DateLib = defaultDateLib) {
    this.date = date
    this.displayMonth = displayMonth
    this.dateLib = dateLib
    this.outside = Boolean(displayMonth && !dateLib.isSameMonth(date, displayMonth))
    // Three texts for each day: what has no other digits nor another calendar doesn't need the formatter.
    const { numerals = 'latn' } = dateLib.options
    const quick = numerals === 'latn' && !dateLib.overrides?.format && displayMonth && date.getFullYear() > 0 && displayMonth.getFullYear() > 0
    const month = (of: Date) => (quick ? pad(of.getFullYear(), 4) + '-' + pad(of.getMonth() + 1, 2) : dateLib.format(of, 'yyyy-MM'))
    this.dateMonthId = month(date)
    this.displayMonthId = month(displayMonth)
    this.isoDate = quick ? this.dateMonthId + '-' + pad(date.getDate(), 2) : dateLib.format(date, 'yyyy-MM-dd')
  }
  isEqualTo(day: CalendarDay): boolean {
    return this.dateLib.isSameDay(day.date, this.date) && this.dateLib.isSameMonth(day.displayMonth, this.displayMonth)
  }
}
export class CalendarWeek {
  readonly weekNumber: number
  readonly days: CalendarDay[]
  constructor(weekNumber: number, days: CalendarDay[]) {
    this.weekNumber = weekNumber
    this.days = days
  }
}
export class CalendarMonth {
  readonly date: Date
  readonly weeks: CalendarWeek[]
  constructor(month: Date, weeks: CalendarWeek[]) {
    this.date = month
    this.weeks = weeks
  }
}

// ---------- texts of the page ----------
export const formatCaption = (month: Date, options?: DateLibOptions, dateLib?: DateLib): string => own(options, dateLib).formatMonthYear(month)
export const formatDay = (date: Date, options?: DateLibOptions, dateLib?: DateLib): string => own(options, dateLib).format(date, 'd')
export const formatMonthDropdown = (month: Date, dateLib: DateLib = defaultDateLib): string => dateLib.format(month, 'LLLL')
export const formatYearDropdown = (year: Date, dateLib: DateLib = defaultDateLib): string => dateLib.format(year, 'yyyy')
export const formatWeekdayName = (weekday: Date, options?: DateLibOptions, dateLib?: DateLib): string => own(options, dateLib).format(weekday, 'cccccc')
export const formatWeekNumber = (weekNumber: number, dateLib: DateLib = defaultDateLib): string => dateLib.formatNumber((weekNumber < 10 ? '0' : '') + weekNumber.toLocaleString())
export const formatWeekNumberHeader = (): string => ''
const words = /* @__PURE__ */ (() => defaultLocale.labels as Labels)()
export const labelDayButton: Labels['labelDayButton'] = (date, modifiers, options, dateLib) => words.labelDayButton(date, modifiers, options, own(options, dateLib))
export const labelGridcell: Labels['labelGridcell'] = (date, modifiers, options, dateLib) => words.labelGridcell(date, modifiers, options, own(options, dateLib))
export const labelGrid: Labels['labelGrid'] = formatCaption
export const labelWeekday: Labels['labelWeekday'] = (date, options, dateLib) => own(options, dateLib).format(date, 'cccc')
export const labelWeekNumber: Labels['labelWeekNumber'] = (weekNumber) => 'Week ' + weekNumber
export const labelWeekNumberHeader: Labels['labelWeekNumberHeader'] = () => 'Week Number'
export const labelMonthDropdown: Labels['labelMonthDropdown'] = () => 'Choose the Month'
export const labelYearDropdown: Labels['labelYearDropdown'] = () => 'Choose the Year'
export const labelNext: Labels['labelNext'] = () => 'Go to the Next Month'
export const labelPrevious: Labels['labelPrevious'] = () => 'Go to the Previous Month'
export const labelNav: Labels['labelNav'] = () => ''

// ---------- which days ----------
const has = (value: unknown, name: string) => Boolean(value && typeof value === 'object' && name in value)
export const isDateInterval = (matcher: unknown): matcher is DateInterval => has(matcher, 'before') && has(matcher, 'after')
export const isDateRange = (value: unknown): value is DateRange => has(value, 'from')
export const isDateAfterType = (value: unknown): value is DateAfter => has(value, 'after')
export const isDateBeforeType = (value: unknown): value is DateBefore => has(value, 'before')
export const isDayOfWeekType = (value: unknown): value is DayOfWeek => has(value, 'dayOfWeek')
export const isDatesArray = (value: unknown, dateLib: DateLib): value is Date[] => Array.isArray(value) && value.every(dateLib.isDate)

/** The ends don't have to be in order. A range with one end is only that day. */
export function rangeIncludesDate(range: DateRange, date: Date, excludeEnds = false, dateLib: DateLib = defaultDateLib): boolean {
  const { from, to } = range
  if (from && to) {
    const least = excludeEnds ? 1 : 0
    const [start, end] = dateLib.differenceInCalendarDays(to, from) < 0 ? [to, from] : [from, to]
    return dateLib.differenceInCalendarDays(date, start) >= least && dateLib.differenceInCalendarDays(end, date) >= least
  }
  const only = to || from
  return Boolean(!excludeEnds && only && dateLib.isSameDay(only, date))
}
export function dateMatchModifiers(date: Date, matchers: Matcher | Matcher[], dateLib: DateLib = defaultDateLib): boolean {
  const { differenceInCalendarDays: days, isSameDay: same } = dateLib
  return (Array.isArray(matchers) ? matchers : [matchers]).some((matcher: Matcher) => {
    if (typeof matcher === 'boolean') return matcher
    if (typeof matcher === 'function') return matcher(date)
    if (dateLib.isDate(matcher)) return same(date, matcher)
    if (isDatesArray(matcher, dateLib)) return matcher.some((one) => same(date, one))
    if (isDateRange(matcher)) return rangeIncludesDate(matcher, date, false, dateLib)
    if (isDayOfWeekType(matcher)) return [matcher.dayOfWeek].flat().includes(date.getDay())
    const isBefore = isDateBeforeType(matcher) && days(matcher.before, date) > 0
    const isAfter = isDateAfterType(matcher) && days(date, matcher.after) > 0
    // Between the two, or outside them when they are the other way around.
    return isDateInterval(matcher) && dateLib.isAfter(matcher.before, matcher.after) ? isBefore && isAfter : isBefore || isAfter
  })
}
type Closed = { from: Date; to: Date }
const count = (range: Closed, dateLib: DateLib) => dateLib.differenceInCalendarDays(range.to, range.from)
/** One of the first days of the range passes the test. */
function someDay(range: Closed, most: number, test: (date: Date) => boolean, dateLib: DateLib): boolean {
  let date = range.from
  for (let i = 0; i <= most; i++) {
    if (test(date)) return true
    date = dateLib.addDays(date, 1)
  }
  return false
}
export const rangeContainsDayOfWeek = (range: Closed, dayOfWeek: number | number[], dateLib: DateLib = defaultDateLib): boolean =>
  someDay(range, Math.min(count(range, dateLib), 6), (date) => [dayOfWeek].flat().includes(date.getDay()), dateLib)
export const rangeOverlaps = (rangeLeft: Closed, rangeRight: Closed, dateLib: DateLib = defaultDateLib): boolean =>
  [rangeRight.from, rangeRight.to].some((date) => rangeIncludesDate(rangeLeft, date, false, dateLib)) || [rangeLeft.from, rangeLeft.to].some((date) => rangeIncludesDate(rangeRight, date, false, dateLib))
/** Some day of the range is one of those. */
export function rangeContainsModifiers(range: Closed, modifiers: Matcher | Matcher[], dateLib: DateLib = defaultDateLib): boolean {
  const matchers: Matcher[] = Array.isArray(modifiers) ? (modifiers as Matcher[]) : [modifiers]
  const tests = matchers.filter((matcher) => typeof matcher === 'function')
  const quick = matchers.some((matcher) => {
    if (typeof matcher === 'boolean') return matcher
    if (typeof matcher === 'function') return false
    if (dateLib.isDate(matcher)) return rangeIncludesDate(range, matcher, false, dateLib)
    if (isDatesArray(matcher, dateLib)) return matcher.some((date) => rangeIncludesDate(range, date, false, dateLib))
    if (isDateRange(matcher)) return Boolean(matcher.from && matcher.to && rangeOverlaps(range, matcher as Closed, dateLib))
    if (isDayOfWeekType(matcher)) return rangeContainsDayOfWeek(range, matcher.dayOfWeek, dateLib)
    if (isDateInterval(matcher) && dateLib.isAfter(matcher.before, matcher.after)) return rangeOverlaps(range, { from: dateLib.addDays(matcher.after, 1), to: dateLib.addDays(matcher.before, -1) }, dateLib)
    return dateMatchModifiers(range.from, matcher, dateLib) || dateMatchModifiers(range.to, matcher, dateLib)
  })
  return quick || (tests.length > 0 && someDay(range, count(range, dateLib), (date) => tests.some((test) => test(date)), dateLib))
}

/** The range after a click in the day. */
export function addToRange(date: Date, initialRange: DateRange | undefined, min = 0, max = 0, required = false, dateLib: DateLib = defaultDateLib): DateRange | undefined {
  const { from, to } = initialRange || {}
  const { isSameDay: same } = dateLib
  const alone = { from: date, to: min > 0 ? undefined : date }
  let range: DateRange | undefined
  if (!from) {
    if (!to) range = alone
  } else if (!to) {
    if (same(from, date)) range = min === 0 ? { from, to: date } : required ? { from, to: undefined } : undefined
    else range = dateLib.isBefore(date, from) ? { from: date, to: from } : { from, to: date }
  } else if (same(from, date) && same(to, date)) range = required ? { from, to } : undefined
  else if (same(from, date)) range = { from, to: alone.to }
  else if (same(to, date)) range = alone
  else range = dateLib.isBefore(date, from) ? { from: date, to } : { from, to: date }
  if (range?.from && range.to) {
    const days = dateLib.differenceInCalendarDays(range.to, range.from)
    if ((max > 0 && days > max) || (min > 1 && days < min)) range = { from: date, to: undefined }
  }
  return range
}

export const toTimeZone = (date: Date, timeZone: string): Date => (date instanceof TZDate && date.timeZone === timeZone ? date : new TZDate(date, timeZone))
/** The dates of the rules in the clock of the zone. */
export function inZone<M extends Matcher | Matcher[] | undefined>(matcher: M, timeZone: string): M {
  if (Array.isArray(matcher)) return matcher.map((one) => inZone(one, timeZone)) as M
  if (matcher instanceof Date) return toTimeZone(matcher, timeZone) as M
  if (!isDateRange(matcher) && !isDateAfterType(matcher) && !isDateBeforeType(matcher)) return matcher
  return Object.fromEntries(Object.entries(matcher).map(([name, value]) => [name, value instanceof Date ? toTimeZone(value, timeZone) : value])) as M
}
