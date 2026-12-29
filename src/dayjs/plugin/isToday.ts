import { type Inside, plugin } from '../index.js'
declare module '../index.js' {
  interface Dayjs {
    isToday(): boolean
  }
}
export default plugin((proto, dayjs) => {
  Object.assign(proto, {
    isToday(this: Inside) {
      const day = 'YYYY-MM-DD'
      return this.format(day) === dayjs().format(day)
    },
  })
})
