import { type ConfigType, type Inside, type OpUnitType, plugin } from '../index.js'
type ISOUnitType = OpUnitType | 'isoWeek'
declare module '../index.js' {
  interface Dayjs {
    isoWeekYear(): number
    isoWeek(): number
    isoWeek(value: number): Dayjs
    isoWeekday(): number
    isoWeekday(value: number): Dayjs
    startOf(unit: ISOUnitType): Dayjs
    endOf(unit: ISOUnitType): Dayjs
    isSame(date?: ConfigType, unit?: ISOUnitType): boolean
    isBefore(date?: ConfigType, unit?: ISOUnitType): boolean
    isAfter(date?: ConfigType, unit?: ISOUnitType): boolean
  }
}
interface WithWeek extends Inside {
  isoWeekday(): number
  isoWeek(): number
}
/** The Thursday of the week says the year and the number of the week. */
const thursday = (date: Inside) => date.add(4 - (date.day() || 7), 'day')
export default plugin((proto) => {
  const { startOf } = proto
  Object.assign(proto, {
    isoWeekYear(this: Inside) {
      return thursday(this).year()
    },
    isoWeek(this: WithWeek, week?: number) {
      if (week !== undefined) return this.add((week - this.isoWeek()) * 7, 'day')
      const date = thursday(this)
      return Math.floor((Date.UTC(date.year(), date.month(), date.date()) - Date.UTC(date.year(), 0, 1)) / 6048e5) + 1
    },
    isoWeekday(this: Inside, day?: number) {
      if (day !== undefined) return this.day(this.day() % 7 ? day : day - 7)
      return this.day() || 7
    },
    startOf(this: WithWeek, unit?: string, start = true) {
      if (this.$utils().p(unit) !== 'isoweek') return startOf.call(this, unit, start)
      const monday = this.date() - (this.isoWeekday() - 1)
      return start ? this.date(monday).startOf('day') : this.date(monday + 6).endOf('day')
    },
  })
})
