import { type Inside, plugin } from '../index.js'
declare module '../index.js' {
  interface Dayjs {
    isLeapYear(): boolean
  }
}
export default plugin((proto) => {
  Object.assign(proto, {
    isLeapYear(this: Inside) {
      return (this.$y % 4 === 0 && this.$y % 100 !== 0) || this.$y % 400 === 0
    },
  })
})
