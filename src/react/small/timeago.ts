// '5 minutes ago' that changes with the time: the component and the formatters of the react-timeago package.
import { type ComponentType, createElement, type ReactElement, type ReactNode, useEffect, useState } from 'react'

export type Unit = 'second' | 'minute' | 'hour' | 'day' | 'week' | 'month' | 'year'
export type Suffix = 'ago' | 'from now'
export type Formatter = (value: number, unit: Unit, suffix: Suffix, epochMilliseconds: number, nextFormatter: Formatter, now: () => number) => ReactNode
type StringOrFn = string | ((value: number, millisDelta: number) => string)
type Words = 'prefixAgo' | 'prefixFromNow' | 'suffixAgo' | 'suffixFromNow' | Unit | `${Unit}s`
export type L10nsStrings = { [Key in Words]?: null | undefined | StringOrFn } & {
  /** What comes between the words. Without it, a space. */
  wordSeparator?: null | undefined | string
  /** The signs from 0 to 9. */
  numbers?: null | undefined | string[]
}
export type IntlFormatterOptions = Readonly<{ locale?: undefined | string; localeMatcher?: 'lookup' | 'best fit'; numberingSystem?: string; style?: 'long' | 'short' | 'narrow'; numeric?: 'always' | 'auto' }>
export type Props = Readonly<{
  /** With false, the text stays as it is. */
  live?: boolean
  /** In seconds. */
  minPeriod?: number
  maxPeriod?: number
  // biome-ignore lint/suspicious/noExplicitAny: any component that takes a title and children.
  component?: string | ComponentType<any>
  title?: string
  formatter?: Formatter
  date: string | number | Date
  now?: () => number
  // biome-ignore lint/suspicious/noExplicitAny: the rest goes to the element.
  [name: string]: any
}>

/** Also the dates that the browser does not know, from the numbers in them. */
export function dateParser(date: string | number | Date): Date {
  const parsed = new Date(date)
  const numbers = Number.isNaN(parsed.valueOf()) ? String(date).match(/\d+/g) : null
  if (!numbers || numbers.length < 3) return parsed
  const [year, month, ...rest] = numbers.map(Number) as [number, number, ...number[]]
  return new Date(Date.UTC(year, month - 1, ...(rest as [number])))
}
export const defaultFormatter: Formatter = (value, unit, suffix) => `${value} ${unit}${value === 1 ? '' : 's'} ${suffix}`
/** The words of the browser, in all the languages that it knows. */
export function makeIntlFormatter({ locale, ...options }: IntlFormatterOptions): Formatter {
  return (value, unit, suffix) => new Intl.RelativeTimeFormat(locale, { style: 'long', numeric: 'auto', ...options }).format(suffix === 'ago' ? -value : value, unit)
}
export function buildFormatter(strings: L10nsStrings): Formatter {
  return (seconds, name, suffix, date, _next, now) => {
    const distance = now() - date
    const noWeeks = name === 'week' && !strings.week && !strings.weeks
    const value = noWeeks ? Math.round(Math.abs(distance) / 86400000) : seconds
    const unit = noWeeks ? 'day' : name
    const write = (word: StringOrFn) => {
      const number = strings.numbers?.length === 10 ? String(value).replace(/\d/g, (digit) => strings.numbers?.[Number(digit)] as string) : String(value)
      return (typeof word === 'function' ? word(value, distance) : word).replace(/%d/g, number)
    }
    const one = strings[unit]
    const many = strings[`${unit}s`]
    const ago = suffix === 'ago'
    const words = [ago ? strings.prefixAgo : strings.prefixFromNow, (value > 1 ? many || one : one || many) || `%d ${unit}`, ago ? strings.suffixAgo : strings.suffixFromNow]
    return words
      .filter((word) => !!word)
      .map((word) => write(word as StringOrFn))
      .join(strings.wordSeparator ?? ' ')
  }
}

/** Each unit in seconds, from the longest to the shortest. */
const units: [Unit, number][] = [
  ['year', 31536000],
  ['month', 2592000],
  ['week', 604800],
  ['day', 86400],
  ['hour', 3600],
  ['minute', 60],
  ['second', 1],
]
const clock = () => Date.now()

export default function TimeAgo({ date, formatter, component = 'time', live = true, minPeriod = 0, maxPeriod = 604800, title, now = clock, ...rest }: Props): null | ReactElement {
  const [time, setTime] = useState(now)
  const parsed = dateParser(date)
  const then = parsed.valueOf()
  const seconds = Math.round(Math.abs(time - then) / 1000)
  useEffect(() => {
    if (!live) return
    if (!then) {
      console.warn('[react-timeago] Invalid Date provided')
      return
    }
    // The text of seconds changes each second, and the one of hours each hour.
    const period = Math.min(Math.max(seconds < 60 ? 1 : seconds < 3600 ? 60 : seconds < 86400 ? 3600 : 604800, minPeriod), maxPeriod)
    if (!period) return
    const timer = setTimeout(() => setTime(now()), period * 1000)
    return () => clearTimeout(timer)
  }, [date, live, maxPeriod, minPeriod, now, time])
  useEffect(() => setTime(now()), [date])
  if (!then) return null

  const [unit, size] = units.find(([, size]) => seconds >= size) ?? ['second', 1]
  const value = Math.round(seconds / size)
  const suffix = then < time ? 'ago' : 'from now'
  const next: Formatter = (a = value, b = unit, c = suffix, d = then, e = defaultFormatter, f = now) => defaultFormatter(a, b, c, d, e, f)
  let content: ReactNode
  try {
    content = formatter?.(value, unit, suffix, then, next, now)
  } catch (error) {
    console.error('[react-timeago] Formatter threw an error:', error)
  }
  return createElement(
    component,
    { ...rest, ...(component === 'time' && { dateTime: parsed.toISOString() }), title: title === undefined ? (typeof date === 'string' ? date : parsed.toISOString().slice(0, 16).replace('T', ' ')) : title },
    content || defaultFormatter(value, unit, suffix, then, next, now),
  )
}
