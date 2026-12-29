import { type Dayjs, type Inside, plugin } from '../index.js'
interface Pick {
  (dates: [Dayjs, ...Dayjs[]]): Dayjs
  (noDates: never[]): null
  (maybeDates: Dayjs[]): Dayjs | null
  (...dates: [Dayjs, ...Dayjs[]]): Dayjs
  (...noDates: never[]): null
  (...maybeDates: Dayjs[]): Dayjs | null
}
declare module '../index.js' {
  interface DayjsFactory {
    max: Pick
    min: Pick
  }
}
/** The last and the first of the dates. One that is not valid wins. */
export default plugin((_, dayjs) => {
  const pick =
    (method: 'isAfter' | 'isBefore') =>
    (...args: unknown[]): Inside | null => {
      const dates = ((args.length === 1 && Array.isArray(args[0]) ? args[0] : args) as (Inside | undefined)[]).filter((date) => date) as Inside[]
      let found = dates[0] ?? null
      for (const date of dates.slice(1)) if (!date.isValid() || date[method](found)) found = date
      return found
    }
  Object.assign(dayjs, { max: pick('isAfter'), min: pick('isBefore') })
})
