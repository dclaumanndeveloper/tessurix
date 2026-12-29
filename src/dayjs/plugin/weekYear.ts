import { type Inside, plugin } from '../index.js'
declare module '../index.js' {
  interface Dayjs {
    weekYear(): number
  }
}
/** The year that the week belongs to. It needs the plugin weekOfYear. */
export default plugin((proto) => {
  Object.assign(proto, {
    weekYear(this: Inside & { week(): number }) {
      const week = this.week()
      if (week === 1 && this.month() === 11) return this.year() + 1
      return this.year() - Number(this.month() === 0 && week >= 52)
    },
  })
})
