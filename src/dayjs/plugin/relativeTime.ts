import { type ConfigType, type ILocale, type Inside, plugin } from '../index.js'
export interface RelativeTimeThreshold {
  l: string
  r?: number
  d?: string
}
export interface RelativeTimeOptions {
  rounding?: (value: number) => number
  thresholds?: RelativeTimeThreshold[]
}
declare module '../index.js' {
  interface Dayjs {
    fromNow(withoutSuffix?: boolean): string
    from(compared: ConfigType, withoutSuffix?: boolean): string
    toNow(withoutSuffix?: boolean): string
    to(compared: ConfigType, withoutSuffix?: boolean): string
  }
}
const english: NonNullable<ILocale['relativeTime']> = { future: 'in %s', past: '%s ago', s: 'a few seconds', m: 'a minute', mm: '%d minutes', h: 'an hour', hh: '%d hours', d: 'a day', dd: '%d days', M: 'a month', MM: '%d months', y: 'a year', yy: '%d years' }
/** l: the words, r: up to how many, d: of which unit (the one before, when it has none). */
const steps: RelativeTimeThreshold[] = [
  { l: 's', r: 44, d: 'second' },
  { l: 'm', r: 89 },
  { l: 'mm', r: 44, d: 'minute' },
  { l: 'h', r: 89 },
  { l: 'hh', r: 21, d: 'hour' },
  { l: 'd', r: 35 },
  { l: 'dd', r: 25, d: 'day' },
  { l: 'M', r: 45 },
  { l: 'MM', r: 10, d: 'month' },
  { l: 'y', r: 17 },
  { l: 'yy', d: 'year' },
]
interface Relative extends Inside {
  fromToBase(input: unknown, withoutSuffix: boolean | undefined, date: Inside, isFrom?: boolean, post?: (text: string) => string): string
  from(date: unknown, withoutSuffix?: boolean): string
  to(date: unknown, withoutSuffix?: boolean): string
}
/** 2 hours ago */
export default plugin<RelativeTimeOptions>((proto, dayjs, option) => {
  const { thresholds = steps, rounding = Math.round } = option || {}
  dayjs.en.relativeTime = english
  const now = (date: Inside) => (date.$u ? (dayjs as unknown as { utc(): Inside }).utc() : dayjs())
  Object.assign(proto, {
    fromToBase(input: unknown, withoutSuffix: boolean | undefined, date: Inside, isFrom?: boolean, post?: (text: string) => string) {
      const words = date.$locale().relativeTime || english
      let result = 0
      let text = ''
      for (const [index, step] of thresholds.entries()) {
        if (step.d) result = isFrom ? dayjs(input).diff(date, step.d, true) : date.diff(input, step.d, true)
        const amount = rounding(Math.abs(result))
        // One that is not a number goes to the end.
        if (step.r && !(amount <= step.r)) continue
        // 1 minutes is a minute
        const { l: name } = (amount <= 1 && thresholds[index - 1]) || step
        const shown = post ? post(String(amount)) : amount
        const found = words[name]
        text = typeof found === 'function' ? found(shown, !!withoutSuffix, name, result > 0) : (found as string).replace('%d', String(shown))
        break
      }
      if (withoutSuffix) return text
      const around = words[result > 0 ? 'future' : 'past'] as string | ((text: string) => string)
      return typeof around === 'function' ? around(text) : around.replace('%s', text)
    },
    to(this: Relative, input: unknown, withoutSuffix?: boolean) {
      return this.fromToBase(input, withoutSuffix, this, true)
    },
    from(this: Relative, input: unknown, withoutSuffix?: boolean) {
      return this.fromToBase(input, withoutSuffix, this)
    },
    toNow(this: Relative, withoutSuffix?: boolean) {
      return this.to(now(this), withoutSuffix)
    },
    fromNow(this: Relative, withoutSuffix?: boolean) {
      return this.from(now(this), withoutSuffix)
    },
  })
})
