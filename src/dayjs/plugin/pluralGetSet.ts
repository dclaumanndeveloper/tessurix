import { type Dayjs, plugin } from '../index.js'
type Units = 'years' | 'months' | 'dates' | 'weeks' | 'days' | 'hours' | 'minutes' | 'seconds' | 'milliseconds'
interface GetSet {
  (): number
  (value: number): Dayjs
}
declare module '../index.js' {
  interface Dayjs extends Record<Units, GetSet> {}
}
/** .years() as .year() */
export default plugin((proto) => {
  const names = proto as unknown as Record<string, unknown>
  for (const unit of ['millisecond', 'second', 'minute', 'hour', 'day', 'week', 'isoWeek', 'month', 'quarter', 'year', 'date']) names[`${unit}s`] = names[unit]
})
