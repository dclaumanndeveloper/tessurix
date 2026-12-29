import { type Inside, plugin } from '../index.js'
declare module '../index.js' {
  interface Dayjs {
    week(): number
    week(value: number): Dayjs
  }
}
interface WithWeek extends Inside {
  week(value?: number | null): number
}
/** The week of the year, with the first day and the first week of the language. */
export default plugin((proto, dayjs) => {
  Object.assign(proto, {
    week(this: WithWeek, week: number | null = null): number | Inside {
      if (week !== null) return this.add((week - this.week()) * 7, 'day')
      const first = this.$locale().yearStart || 1
      if (this.month() === 11 && this.date() > 25 && dayjs(this).startOf('year').add(1, 'year').date(first).isBefore(dayjs(this).endOf('week'))) return 1
      const start = dayjs(this).startOf('year').date(first).startOf('week').subtract(1, 'millisecond')
      const weeks = this.diff(start, 'week', true)
      return weeks < 0 ? (dayjs(this).startOf('week') as WithWeek).week() : Math.ceil(weeks)
    },
    weeks(this: WithWeek, week: number | null = null) {
      return this.week(week)
    },
  })
})
