import { type ILocale, type Inside, plugin } from '../index.js'
/** The dates change in place, as the ones of Moment.js. */
export default plugin((proto) => {
  const { startOf, add, locale, daysInMonth, isSame, isBefore, isAfter } = proto
  const become = (date: Inside, other: Inside) => {
    date.$d = other.toDate()
    date.init()
    return date
  }
  Object.assign(proto, {
    $g(this: Inside, input: number | undefined, field: '$y', unit: string) {
      return input === undefined ? this[field] : this.$set(unit, input)
    },
    set(this: Inside, unit: string, value: number) {
      return this.$set(unit, value)
    },
    startOf(this: Inside, unit?: string, start?: boolean) {
      return become(this, startOf.call(this, unit, start))
    },
    add(this: Inside, value: unknown, unit?: string) {
      return become(this, add.call(this, value, unit))
    },
    locale(this: Inside, preset?: string, object?: Partial<ILocale>) {
      if (!preset) return this.$L
      this.$L = (locale as (preset: string, object?: Partial<ILocale>) => Inside).call(this, preset, object).$L
      return this
    },
    daysInMonth(this: Inside) {
      return daysInMonth.call(this.clone())
    },
    isSame(this: Inside, date?: unknown, unit?: string) {
      return isSame.call(this.clone(), date, unit)
    },
    isBefore(this: Inside, date?: unknown, unit?: string) {
      return isBefore.call(this.clone(), date, unit)
    },
    isAfter(this: Inside, date?: unknown, unit?: string) {
      return isAfter.call(this.clone(), date, unit)
    },
  })
})
