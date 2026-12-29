import { type Inside, plugin } from '../index.js'
declare module '../index.js' {
  interface Dayjs {
    weekday(): number
    weekday(value: number): Dayjs
  }
}
/** The day of the week, from the first day of the language. */
export default plugin((proto) => {
  Object.assign(proto, {
    weekday(this: Inside, value?: number) {
      const day = (this.$W + 7 - (this.$locale().weekStart || 0)) % 7
      return value === undefined ? day : this.subtract(day, 'day').add(value, 'day')
    },
  })
})
