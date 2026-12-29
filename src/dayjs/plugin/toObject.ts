import { type Inside, plugin } from '../index.js'
declare module '../index.js' {
  interface Dayjs {
    toObject(): { years: number; months: number; date: number; hours: number; minutes: number; seconds: number; milliseconds: number }
  }
}
export default plugin((proto) => {
  Object.assign(proto, {
    toObject(this: Inside) {
      return { years: this.$y, months: this.$M, date: this.$D, hours: this.$H, minutes: this.$m, seconds: this.$s, milliseconds: this.$ms }
    },
  })
})
