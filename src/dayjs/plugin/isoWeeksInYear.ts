import { type Inside, plugin } from '../index.js'
declare module '../index.js' {
  interface Dayjs {
    isoWeeksInYear(): number
  }
}
/** 52 or 53. It needs the plugin isLeapYear. */
export default plugin((proto) => {
  Object.assign(proto, {
    isoWeeksInYear(this: Inside & { isLeapYear(): boolean }) {
      const last = this.endOf('year').day()
      return last === 4 || (last === 5 && this.isLeapYear()) ? 53 : 52
    },
  })
})
