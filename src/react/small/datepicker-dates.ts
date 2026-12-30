/** The days, months and hours of the calendar: which ones are off, and how they are written. */
import {
  addDays,
  addHours,
  addMinutes,
  addMonths,
  addQuarters,
  addSeconds,
  addYears,
  differenceInCalendarDays,
  differenceInCalendarMonths,
  differenceInCalendarQuarters,
  differenceInCalendarYears,
  endOfDay,
  endOfMonth,
  endOfYear,
  format,
  getQuarter,
  isAfter,
  isBefore,
  isDate,
  isEqual as equal,
  isSameDay as sameDay,
  isSameMonth as sameMonth,
  isSameQuarter as sameQuarter,
  isSameYear as sameYear,
  isValid as valid,
  isWithinInterval,
  max,
  min,
  parse,
  parseISO,
  setHours,
  setMinutes,
  setMonth,
  setQuarter,
  setSeconds,
  startOfDay,
  startOfMonth,
  startOfWeek,
  startOfYear,
  subMonths,
  subQuarters,
  subYears,
  toDate,
} from '../../date.js'
import type { Locale as FullLocale } from '../../date-locale.js'
import { tzOffset } from '../../date-zone.js'

type Day = 0 | 1 | 2 | 3 | 4 | 5 | 6
type Maybe = Date | null | undefined
/** A language of `date-fns`, or the name given to it in `registerLocale`. */
export type LocaleObj = Pick<FullLocale, 'options' | 'formatLong' | 'localize' | 'match'>
export type Locale = string | LocaleObj
type Interval = { start: Date; end: Date }
export interface Limits {
  minDate?: Date | undefined
  maxDate?: Date | undefined
  excludeDates?: { date: Date; message?: string }[] | Date[] | undefined
  excludeDateIntervals?: Interval[] | undefined
  includeDates?: Date[] | undefined
  includeDateIntervals?: Interval[] | undefined
  filterDate?: ((date: Date) => boolean) | undefined
  disabled?: boolean | undefined
}
export interface TimeLimits {
  minTime?: Date | undefined
  maxTime?: Date | undefined
  excludeTimes?: Date[] | undefined
  includeTimes?: Date[] | undefined
  filterTime?: ((time: Date) => boolean) | undefined
}
export type HighlightDate = Record<string, Date[]>

// ---------- Languages ----------
/** Kept in the window, so that two copies of this module see the same ones. */
const shared = (): { __localeId__?: string | undefined; __localeData__?: Record<string, LocaleObj> } => globalThis as never
export function registerLocale(localeName: string, localeData: LocaleObj): void {
  const place = shared()
  place.__localeData__ ??= {}
  place.__localeData__[localeName] = localeData
}
export function setDefaultLocale(localeName?: string): void {
  shared().__localeId__ = localeName
}
export const getDefaultLocale = (): string | undefined => shared().__localeId__
export const localeOf = (locale?: Locale): FullLocale | undefined => (typeof locale === 'string' ? shared().__localeData__?.[locale] : locale) as FullLocale | undefined
const speaking = (locale: FullLocale | undefined) => (locale ? { locale } : {})
const tokens = { useAdditionalWeekYearTokens: true, useAdditionalDayOfYearTokens: true }

export function formatDate(date: Date, text: string, locale?: Locale): string {
  if (locale === 'en') return format(date, text, tokens)
  const own = locale ? localeOf(locale) : undefined
  if (locale && !own) console.warn(`A locale object was not found for the provided string ["${locale}"].`)
  return format(date, text, { ...tokens, ...speaking(own ?? localeOf(getDefaultLocale())) })
}
export interface Writing {
  dateFormat: string | string[]
  locale?: Locale | undefined
}
export const write = (date: Maybe, { dateFormat, locale }: Writing): string => (date && formatDate(date, (Array.isArray(dateFormat) && dateFormat.length ? dateFormat[0] : dateFormat) as string, locale)) || ''
export const writeRange = (start: Maybe, end: Maybe, how: Writing, separator: string): string => (start || end ? write(start, how) + separator + write(end, how) : '')
export function writeMany(dates: Date[], how: Writing): string {
  const [first, second] = dates
  if (dates.length === 2 && second) return `${write(first, how)}, ${write(second, how)}`
  return write(first, how) + (dates.length > 1 ? ` (+${dates.length - 1})` : '')
}
export const monthName = (month: number, short: boolean, locale?: Locale): string => formatDate(setMonth(new Date(), month), short ? 'LLL' : 'LLLL', locale)
export const quarterName = (quarter: number, locale?: Locale): string => formatDate(setQuarter(new Date(), quarter), 'QQQ', locale)

export function parseDate(value: string, dateFormat: string | string[], locale: Locale | undefined, strict: boolean, near: Date = new Date()): Date | null {
  const own = localeOf(locale) ?? localeOf(getDefaultLocale())
  for (const text of [dateFormat].flat()) {
    const date = parse(value, text, near, { ...tokens, ...speaking(own) })
    if (valid(date) && (!strict || value === formatDate(date, text, locale))) return date
  }
  if (strict || value.length < 8) return null
  const date = new Date(value)
  return valid(date) ? date : null
}
/** The month of a text that is still being written, such as `05/2024`. */
export function monthOfText(value: string, near: Date): Date | null {
  const year = value.match(/\b([12]\d{3})\b/)?.[1]
  if (!year) return null
  const month = value.match(/(?:^|[/\-\s])?(0?[1-9]|1[0-2])(?:[/\-\s]|$)/)?.[1]
  return new Date(Number(year), month ? Number(month) - 1 : near.getMonth(), 1)
}

// ---------- Dates ----------
export function newDate(value?: string | Date | number | null): Date {
  if (value == null) return new Date()
  const date = typeof value === 'string' ? parseISO(value) : toDate(value)
  return valid(date) ? date : new Date()
}
export const safeDate = (date: Maybe): Date | null => (date != null && isDate(date) && valid(date) ? date : null)
/** Two empty dates are the same one. */
const both = (same: (a: Date, b: Date) => boolean) => (a: Maybe, b: Maybe) => (a && b ? same(a, b) : !a && !b)
export const isSameDay = /* @__PURE__ */ both((a, b) => sameDay(a, b))
export const isSameMonth = /* @__PURE__ */ both((a, b) => sameMonth(a, b))
export const isSameQuarter = /* @__PURE__ */ both((a, b) => sameQuarter(a, b))
export const isSameYear = /* @__PURE__ */ both((a, b) => sameYear(a, b))
export const isEqual = /* @__PURE__ */ both((a, b) => equal(a, b))
export const setTime = (date: Date, hour: number, minute: number, second = 0): Date => setHours(setMinutes(setSeconds(date, second), minute), hour)
export const weekOf = (date: Date, locale?: Locale, first?: Day): Date => startOfWeek(date, { ...speaking(localeOf(locale || getDefaultLocale())), ...(first !== undefined && { weekStartsOn: first }) })
export function isDayBefore(date: Date, other: Date): boolean {
  if (!isDate(date) || !isDate(other)) throw new Error('Invalid date received')
  return new Date(date).setHours(0, 0, 0, 0) < new Date(other).setHours(0, 0, 0, 0)
}
/** The day as a key: `05.31.2024`. */
export function keyOf(date: Date): string {
  if (!valid(date)) throw new RangeError('Invalid time value')
  return `${pad(date.getMonth() + 1)}.${pad(date.getDate())}.${date.getFullYear()}`
}
export const pad = (value: number): string => String(value).padStart(2, '0')

// ---------- Time zones ----------
/** The same clock of the time zone, in the time zone of the browser. */
export function toZone(date: Date, zone: string | undefined): Date {
  if (!zone) return date
  const there = new Date(date.getTime() + tzOffset(zone, date) * 60_000)
  const here = new Date(0)
  here.setFullYear(there.getUTCFullYear(), there.getUTCMonth(), there.getUTCDate())
  here.setHours(there.getUTCHours(), there.getUTCMinutes(), there.getUTCSeconds(), there.getUTCMilliseconds())
  return here
}
export function fromZone(date: Date, zone: string | undefined): Date {
  if (!zone) return date
  const clock = new Date(0)
  clock.setUTCFullYear(date.getFullYear(), date.getMonth(), date.getDate())
  clock.setUTCHours(date.getHours(), date.getMinutes(), date.getSeconds(), date.getMilliseconds())
  const at = (guess: number) => clock.getTime() - tzOffset(zone, new Date(guess)) * 60_000
  const first = at(clock.getTime())
  const second = at(first)
  // In the hour that a change skips, neither one gives itself: the later offset.
  return new Date(second === first || at(second) === second ? second : Math.max(first, second))
}

// ---------- What is off ----------
const outside = (day: Date, { minDate, maxDate }: Limits) => (minDate && differenceInCalendarDays(day, minDate) < 0) || (maxDate && differenceInCalendarDays(day, maxDate) > 0) || false
const dateOf = (one: Date | { date: Date }) => (one instanceof Date ? one : one.date)
const listed = (list: Limits['excludeDates'], test: (date: Date) => boolean) => (list as (Date | { date: Date })[] | undefined)?.some((one) => test(dateOf(one))) ?? false
const inside = (day: Date, list: Interval[] | undefined) => list?.some((interval) => isWithinInterval(day, interval)) ?? false
/** The rules that are the same for a day, a month, a quarter and a year. */
const refused = (date: Date, { excludeDates, includeDates, filterDate }: Limits, same: (a: Maybe, b: Maybe) => boolean) =>
  listed(excludeDates, (one) => same(date, one)) || (includeDates && !includeDates.some((one) => same(date, one))) || (filterDate && !filterDate(newDate(date))) || false

export const isDayDisabled = (day: Date, limits: Limits): boolean =>
  limits.disabled || outside(day, limits) || inside(day, limits.excludeDateIntervals) || (limits.includeDateIntervals && !inside(day, limits.includeDateIntervals)) || refused(day, limits, isSameDay)
export const isDayExcluded = (day: Date, { excludeDates, excludeDateIntervals }: Limits): boolean => (excludeDateIntervals?.length ? inside(day, excludeDateIntervals) : listed(excludeDates, (one) => isSameDay(day, one ?? new Date())))
export const isMonthDisabled = (month: Date, limits: Limits): boolean =>
  outside(month, { minDate: limits.minDate && startOfMonth(limits.minDate), maxDate: limits.maxDate && endOfMonth(limits.maxDate) }) || refused(month, limits, isSameMonth)
/** For the keys: the day is also in the limits, and `filterDate` does not count. */
export const isMonthClosed = (date: Date, limits: Limits): boolean => outside(date, limits) || refused(date, { excludeDates: limits.excludeDates, includeDates: limits.includeDates }, isSameMonth)
export const isQuarterDisabled = (quarter: Date, limits: Limits): boolean => limits.disabled || outside(quarter, limits) || refused(quarter, limits, isSameQuarter)
export function isYearDisabled(year: number, limits: Limits): boolean {
  const date = new Date(year, 0, 1)
  return limits.disabled || outside(date, { minDate: limits.minDate && startOfYear(limits.minDate), maxDate: limits.maxDate && endOfYear(limits.maxDate) }) || refused(date, limits, isSameYear)
}

const hidden = (much: (later: Date, earlier: Date) => number, before: boolean) => (to: Date, { minDate, maxDate, includeDates }: Limits) => {
  const gone = (limit: Date) => (before ? much(limit, to) : much(to, limit)) > 0
  const edge = before ? minDate : maxDate
  return (edge && gone(edge)) || (includeDates?.every(gone) ?? false)
}
const noMonthBefore = /* @__PURE__ */ hidden((a, b) => differenceInCalendarMonths(a, b), true)
const noMonthAfter = /* @__PURE__ */ hidden((a, b) => differenceInCalendarMonths(a, b), false)
const noQuarterBefore = /* @__PURE__ */ hidden((a, b) => differenceInCalendarQuarters(a, b), true)
const noQuarterAfter = /* @__PURE__ */ hidden((a, b) => differenceInCalendarQuarters(a, b), false)
const noYearBefore = /* @__PURE__ */ hidden((a, b) => differenceInCalendarYears(a, b), true)
const noYearAfter = /* @__PURE__ */ hidden((a, b) => differenceInCalendarYears(a, b), false)
/** There is nothing to choose before, or after. */
export const ends = {
  monthBefore: (day: Date, limits: Limits): boolean => noMonthBefore(subMonths(day, 1), limits),
  monthAfter: (day: Date, limits: Limits): boolean => noMonthAfter(addMonths(day, 1), limits),
  quarterBefore: (day: Date, limits: Limits): boolean => noQuarterBefore(subQuarters(startOfYear(day), 1), limits),
  quarterAfter: (day: Date, limits: Limits): boolean => noQuarterAfter(addQuarters(endOfYear(day), 1), limits),
  yearBefore: (day: Date, limits: Limits): boolean => noYearBefore(subYears(day, 1), limits),
  yearAfter: (day: Date, limits: Limits): boolean => noYearAfter(addYears(day, 1), limits),
  yearsBefore: (day: Date, { minDate }: Limits, many: number): boolean => Boolean(minDate && minDate.getFullYear() > yearsOf(subYears(day, many), many)[1]),
  yearsAfter: (day: Date, { maxDate }: Limits, many: number): boolean => Boolean(maxDate && maxDate.getFullYear() < yearsOf(addYears(day, many), many)[0]),
}
/** The first and the last year of the page of years. */
export function yearsOf(date: Date, many: number): readonly [number, number] {
  const last = Math.ceil(date.getFullYear() / many) * many
  return [last - many + 1, last]
}
export function firstDate({ minDate, includeDates }: Limits): Date | undefined {
  return includeDates ? min(minDate ? includeDates.filter((date) => differenceInCalendarDays(date, minDate) >= 0) : includeDates) : minDate
}
export function lastDate({ maxDate, includeDates }: Limits): Date | undefined {
  return includeDates ? max(maxDate ? includeDates.filter((date) => differenceInCalendarDays(date, maxDate) <= 0) : includeDates) : maxDate
}

// ---------- Ranges ----------
export function isDayInRange(day: Date, start: Date, end: Date): boolean {
  return isWithinInterval(day, { start: startOfDay(start), end: endOfDay(end) })
}
/** A month or a quarter of the year of `day`, from the ones of `start` to the ones of `end`. */
const partIn = (partOf: (date: Date) => number) => (start: Date, end: Date, part: number, day: Date) => {
  const [first, last, year] = [start.getFullYear(), end.getFullYear(), day.getFullYear()]
  if (first === last && first === year) return partOf(start) <= part && part <= partOf(end)
  return first < last && ((year === first && partOf(start) <= part) || (year === last && partOf(end) >= part) || (year < last && year > first))
}
export const isMonthInRange = /* @__PURE__ */ partIn((date) => date.getMonth())
export const isQuarterInRange = /* @__PURE__ */ partIn((date) => getQuarter(date))
export const isYearInRange = (year: number, start: Maybe, end: Maybe): boolean => Boolean(start && end && valid(start) && valid(end) && start.getFullYear() <= year && end.getFullYear() >= year)

// ---------- Hours ----------
const second = (time: Date) => time.getHours() * 3600 + time.getMinutes() * 60 + time.getSeconds()
export function isTimeOff(time: Date, { minTime, maxTime, excludeTimes, includeTimes, filterTime }: TimeLimits): boolean {
  if (minTime || maxTime) {
    if (!minTime || !maxTime) throw new Error('Both minTime and maxTime props required')
    const [low, now, high] = [second(minTime), second(time), second(maxTime)]
    // The two may come in any order.
    const [first, last] = low <= high ? [low, high] : [high, low]
    if (now < first || now > last) return true
  }
  const at = second(time)
  return excludeTimes?.some((one) => second(one) === at) || (includeTimes && !includeTimes.some((one) => second(one) === at)) || (filterTime && !filterTime(time)) || false
}
const minute = (date: Date) => date.getTime() - date.getSeconds() * 1000 - date.getMilliseconds()
export const isSameMinute = (a: Date, b: Date): boolean => minute(a) === minute(b)
/** 23 or 25 when the clock changes in the day. */
export const hoursOf = (day: Date): number => Math.round((new Date(day.getFullYear(), day.getMonth(), day.getDate(), 24).getTime() - new Date(day.getFullYear(), day.getMonth(), day.getDate()).getTime()) / 3_600_000)
/** The extra hours between one of the list and the next. */
export const between = (start: Date, from: Date, to: Date, extra: Date[]): Date[] =>
  extra.filter((time) => {
    const at = time ? addSeconds(addMinutes(addHours(start, time.getHours()), time.getMinutes()), time.getSeconds()) : start
    return time && isAfter(at, from) && isBefore(at, to)
  })

// ---------- Days with a class ----------
export function highlights(list: (Date | HighlightDate)[] = []): Map<string, string[]> {
  const all = new Map<string, string[]>()
  const add = (date: Date, name: string) => {
    const key = keyOf(date)
    const names = all.get(key)
    if (!names) all.set(key, [name])
    else if (!names.includes(name)) names.push(name)
  }
  for (const one of list)
    if (isDate(one)) add(one, 'react-datepicker__day--highlighted')
    else if (one && typeof one === 'object') {
      const [name, dates] = Object.entries(one)[0] ?? ['', []]
      if (Array.isArray(dates)) for (const date of dates) if (date) add(date, name)
    }
  return all
}
/** The names of the holidays of each day. */
export function holidayNames(list: { date: string; holidayName: string }[] = []): Map<string, string[]> {
  const all = new Map<string, string[]>()
  for (const { date: text, holidayName } of list) {
    const date = parseDate(text, 'yyyy-MM-dd', undefined, false)
    if (!date) continue
    const names = all.get(keyOf(date))
    if (!names) all.set(keyOf(date), [holidayName])
    else if (names.length !== 1 || names[0] !== holidayName) names.push(holidayName)
  }
  return all
}
export { addDays, isDate, valid as isValid }

/** Writes dates, and keeps what it wrote: the same days are drawn again at each move of the pointer. */
export function writer(): (date: Date, text: string, locale?: Locale) => string {
  const kept = new Map<string, string>()
  let last: FullLocale | undefined
  return (date, text, locale) => {
    if (date.constructor !== Date) return formatDate(date, text, locale)
    const now = localeOf(locale) ?? localeOf(getDefaultLocale())
    if (now !== last || kept.size > 400) kept.clear()
    last = now
    const key = `${date.getTime()} ${text}`
    let found = kept.get(key)
    if (found === undefined) kept.set(key, (found = formatDate(date, text, locale)))
    return found
  }
}
